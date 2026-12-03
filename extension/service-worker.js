/**
 * MV3 service worker.
 * - Stores auth token + target language (from the popup).
 * - On START: captures the active tab, spins up the offscreen recorder.
 * - Maintains a Socket.IO connection to the LinguaFlow backend, creates a
 *   tab-session, forwards audio chunks, and relays partial/final transcripts
 *   to the content script for overlay rendering.
 */

import { io } from './vendor/socket.io.esm.min.js';

const DEFAULT_API_URL = 'https://translate-be-6cwb.onrender.com';
const WEB_APP_URL = 'https://translate-fe.vercel.app';
// Upper bound per chunk. The offscreen VAD ends a chunk early when speech
// stops, so real latency is usually much lower than this cap. Kept moderate to
// avoid hammering free-tier rate limits during continuous talking.
const CHUNK_MS = 6000;
const RATE_WINDOW_MS = 60_000;

let socket = null;
let session = null; // { meetingId }
let startedAt = 0;
let activeTabId = null;
let videoBaseMs = 0; // video.currentTime when capture started
let pcmFrameCount = 0;
let authPopupWindowId = null;

function resolveApiUrl(stored) {
  const trimmed = (stored || '').trim().replace(/\/$/, '');
  if (!trimmed || trimmed.includes('localhost:3000') || trimmed.includes('127.0.0.1:3000')) {
    return DEFAULT_API_URL;
  }
  return trimmed;
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local
    .get(['apiUrl'])
    .then(({ apiUrl }) => {
      const resolved = resolveApiUrl(apiUrl);
      if (apiUrl !== resolved) {
        return chrome.storage.local.set({ apiUrl: resolved });
      }
    })
    .catch(() => {});
});

/**
 * Read the video's current playback position from the content script.
 * Chunk timestamps are anchored to this so subtitles line up with
 * video.currentTime (e.g. 600s), not wall-clock time since Start.
 */
async function readVideoTimeMs(tabId) {
  try {
    const res = await chrome.tabs.sendMessage(tabId, { type: 'LF_GET_VIDEO_TIME' });
    return typeof res?.timeMs === 'number' ? res.timeMs : 0;
  } catch {
    return 0;
  }
}

// ---- Usage stats -----------------------------------------------------------
// Persisted in chrome.storage because the service worker can be terminated at
// any time. `stamps` is a sliding window of chunk timestamps (last 60s) used to
// compute requests/minute.

const EMPTY_STATS = {
  stamps: [],
  sessionAudioMs: 0,
  sessionChunks: 0,
  sessionStartedAt: 0,
  totalAudioMs: 0,
  totalChunks: 0,
  errors: 0,
  lastError: '',
};

async function readStats() {
  const { lfStats } = await chrome.storage.local.get('lfStats');
  return { ...EMPTY_STATS, ...(lfStats || {}) };
}

async function writeStats(stats) {
  await chrome.storage.local.set({ lfStats: stats });
}

async function recordChunk(audioMs) {
  const stats = await readStats();
  const now = Date.now();
  const stamps = [...stats.stamps, now].filter((t) => now - t <= RATE_WINDOW_MS);
  stats.stamps = stamps;
  stats.sessionAudioMs += Math.max(0, audioMs);
  stats.sessionChunks += 1;
  stats.totalAudioMs += Math.max(0, audioMs);
  stats.totalChunks += 1;
  await writeStats(stats);
}

async function recordError(message) {
  const stats = await readStats();
  stats.errors += 1;
  stats.lastError = String(message).slice(0, 200);
  await writeStats(stats);
}

async function resetSessionStats() {
  const stats = await readStats();
  stats.stamps = [];
  stats.sessionAudioMs = 0;
  stats.sessionChunks = 0;
  stats.sessionStartedAt = Date.now();
  await writeStats(stats);
}

async function getStatsView() {
  const stats = await readStats();
  const now = Date.now();
  const recent = stats.stamps.filter((t) => now - t <= RATE_WINDOW_MS);
  const { lfDiag } = await chrome.storage.local.get('lfDiag');
  const diagFresh = lfDiag && now - lfDiag.at < 5000;
  return {
    requestsPerMin: recent.length,
    sessionAudioMin: +(stats.sessionAudioMs / 60000).toFixed(2),
    sessionChunks: stats.sessionChunks,
    totalAudioMin: +(stats.totalAudioMs / 60000).toFixed(2),
    totalChunks: stats.totalChunks,
    errors: stats.errors,
    lastError: stats.lastError,
    vadState: diagFresh ? lfDiag.vadState : null,
    peakRms: diagFresh ? +(lfDiag.peakRms ?? 0).toFixed(4) : null,
    running: Boolean(session),
  };
}
// ---------------------------------------------------------------------------

async function getSettings() {
  const s = await chrome.storage.local.get([
    'apiUrl',
    'token',
    'targetLanguage',
    'sourceLanguage',
  ]);
  return {
    apiUrl: resolveApiUrl(s.apiUrl),
    token: s.token || '',
    targetLanguage: s.targetLanguage || 'vi',
    sourceLanguage: s.sourceLanguage || '',
  };
}

function toContent(tabId, message) {
  if (tabId == null) return;
  chrome.tabs.sendMessage(tabId, message).catch(() => {});
}

async function ensureOffscreen() {
  // createDocument throws if a document already exists; that is fine.
  try {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['USER_MEDIA'],
      justification: 'Record audio of the tab being translated.',
    });
  } catch (err) {
    if (!String(err).includes('single offscreen')) throw err;
  }
}

async function apiFetch(settings, path, options = {}) {
  const res = await fetch(`${settings.apiUrl}/api/v1${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.token}`,
      ...(options.headers || {}),
    },
  });
  if (res.status === 401) {
    // Token expired or rejected: forget it so the popup shows the login form.
    await chrome.storage.local.remove(['token']);
    throw new Error('Session expired. Please sign in again.');
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${res.status} ${body}`.slice(0, 300));
  }
  return (await res.json()).data;
}

async function startSession() {
  const settings = await getSettings();
  if (!settings.token) {
    return { ok: false, error: 'Not signed in. Set your token in the popup.' };
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/youtube\.com|facebook\.com/.test(tab.url)) {
    return { ok: false, error: 'Open a YouTube or Facebook video tab first.' };
  }

  // Create backend session.
  session = await apiFetch(settings, '/meetings/tab-sessions', {
    method: 'POST',
    body: JSON.stringify({
      title: tab.title || 'Tab session',
      sourceUrl: tab.url,
      targetLanguage: settings.targetLanguage,
      ...(settings.sourceLanguage ? { sourceLanguage: settings.sourceLanguage } : {}),
    }),
  });
  await apiFetch(settings, `/meetings/${session.id}/start`, { method: 'POST' });

  pcmFrameCount = 0;

  // Connect socket as the content script's bridge.
  socket = io(`${settings.apiUrl}/realtime`, {
    transports: ['websocket'],
    reconnection: true,
    auth: { token: settings.token },
  });

  const streamReadyPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (mode) => {
      if (settled) return;
      settled = true;
      resolve(mode);
    };
    const timer = setTimeout(() => finish('chunk'), 1500);
    socket.on('meeting:stream-ready', () => {
      clearTimeout(timer);
      finish('deepgram');
    });
    socket.on('meeting:stream-unavailable', () => {
      clearTimeout(timer);
      finish('chunk');
    });
    socket.on('connect', () => {
      socket.emit('meeting:join', { meetingId: session.id });
      socket.emit('meeting:stream-start', {
        meetingId: session.id,
        baseOffsetMs: videoBaseMs,
      });
      toContent(activeTabId, { type: 'LF_STATUS', status: 'connected' });
    });
  });

  socket.on('transcript:partial', (p) => {
    toContent(activeTabId, { type: 'LF_TRANSCRIPT', phase: 'partial', ...p });
  });
  socket.on('transcript:interim', (p) => {
    toContent(activeTabId, { type: 'LF_TRANSCRIPT', phase: 'interim', ...p });
  });
  socket.on('transcript:translation-delta', (p) => {
    toContent(activeTabId, { type: 'LF_TRANSCRIPT', phase: 'delta', ...p });
  });
  socket.on('transcript:final', (p) => {
    toContent(activeTabId, { type: 'LF_TRANSCRIPT', phase: 'final', ...p });
  });
  socket.on('transcript:silence', (p) => {
    toContent(activeTabId, { type: 'LF_TRANSCRIPT', phase: 'silence', ...p });
  });
  socket.on('meeting:error', (p) => {
    const msg = p?.message || 'Backend error';
    void recordError(msg);
    toContent(activeTabId, { type: 'LF_ERROR', message: msg });
  });

  // Capture the tab.
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
  activeTabId = tab.id;
  startedAt = Date.now();
  videoBaseMs = await readVideoTimeMs(tab.id);
  await resetSessionStats();

  const captureMode = await streamReadyPromise;

  await ensureOffscreen();
  if (captureMode === 'deepgram') {
    await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'START_STREAMING',
      streamId,
      startedAt,
    });
  } else {
    await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'START_RECORDING',
      streamId,
      chunkMs: CHUNK_MS,
      startedAt,
    });
  }

  return { ok: true, meetingId: session.id, mode: captureMode };
}

async function stopSession() {
  try {
    socket?.emit('meeting:stream-stop');
    socket?.disconnect();
  } catch {
    /* ignore */
  }
  socket = null;

  await chrome.runtime.sendMessage({ target: 'offscreen', type: 'STOP_RECORDING' }).catch(
    () => {},
  );

  if (session) {
    const settings = await getSettings();
    await apiFetch(settings, `/meetings/${session.id}/stop`, { method: 'POST' }).catch(
      () => {},
    );
    session = null;
  }

  toContent(activeTabId, { type: 'LF_STATUS', status: 'stopped' });
  activeTabId = null;
  return { ok: true };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'START_SESSION') {
    startSession()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: String(err?.message ?? err) }));
    return true;
  }

  if (message?.type === 'STOP_SESSION') {
    stopSession()
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: String(err?.message ?? err) }));
    return true;
  }

  // Raw 16kHz PCM frame relayed from the offscreen AudioWorklet.
  if (message?.target === 'background' && message.type === 'OFFSCREEN_PCM') {
    if (socket?.connected && session && message.pcmBase64) {
      const binary = atob(message.pcmBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      socket.emit('meeting:pcm-chunk', {
        meetingId: session.id,
        pcm: bytes.buffer,
      });
      pcmFrameCount += 1;
      if (pcmFrameCount % 8 === 0) {
        void recordChunk(1024);
      }
    }
    return false;
  }

  // Chunk relayed from the offscreen document.
  if (message?.target === 'background' && message.type === 'OFFSCREEN_CHUNK') {
    if (socket?.connected && session) {
      const meetingId = session.id;
      const audioBase64 = message.audioBase64;
      // Timestamps stay on the video timeline for storage; the overlay shows
      // the most recent line regardless, so a small clock skew is harmless.
      void (async () => {
        const nowVideo = await readVideoTimeMs(activeTabId);
        const endMs =
          nowVideo > 0 ? nowVideo : videoBaseMs + (Date.now() - startedAt);
        socket?.emit('meeting:audio-chunk', {
          meetingId,
          audioBase64,
          startMs: Math.max(0, endMs - CHUNK_MS),
          endMs,
        });
        await recordChunk(CHUNK_MS);
      })();
    }
    return false;
  }

  // Periodic diagnostics from the offscreen recorder (audio capture health).
  if (message?.target === 'background' && message.type === 'OFFSCREEN_DIAG') {
    chrome.storage.local
      .set({
        lfDiag: {
          vadState: message.vadState,
          peakRms: message.peakRms,
          speechMs: message.speechMs,
          at: Date.now(),
        },
      })
      .catch(() => {});
    return false;
  }

  if (message?.type === 'GET_STATE') {
    getStatsView()
      .then((view) =>
        sendResponse({ ...view, meetingId: session?.id ?? null }),
      )
      .catch(() => sendResponse({ running: Boolean(session), meetingId: null }));
    return true;
  }

  if (message?.type === 'OPEN_GOOGLE_LOGIN') {
    chrome.windows
      .create({
        url: `${WEB_APP_URL}/extension-auth`,
        type: 'popup',
        width: 460,
        height: 660,
      })
      .then((win) => {
        authPopupWindowId = win?.id ?? null;
        sendResponse({ ok: true });
      })
      .catch((err) => sendResponse({ ok: false, error: String(err?.message ?? err) }));
    return true;
  }

  if (message?.type === 'SYNC_WEB_AUTH') {
    const nextToken = typeof message.token === 'string' ? message.token : '';
    if (!nextToken) {
      sendResponse({ ok: false });
      return false;
    }
    const nextEmail = typeof message.email === 'string' ? message.email : '';
    const nextApiUrl = resolveApiUrl(message.apiUrl);
    chrome.storage.local
      .set({
        token: nextToken,
        email: nextEmail,
        apiUrl: nextApiUrl,
      })
      .then(async () => {
        if (authPopupWindowId != null && sender?.tab?.windowId === authPopupWindowId) {
          const idToClose = authPopupWindowId;
          authPopupWindowId = null;
          await chrome.windows.remove(idToClose).catch(() => {});
        }
        sendResponse({ ok: true });
      })
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message?.type === 'CLEAR_WEB_AUTH') {
    chrome.storage.local
      .remove(['token'])
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message?.type === 'RESET_STATS') {
    chrome.storage.local
      .set({ lfStats: { ...EMPTY_STATS } })
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
});
