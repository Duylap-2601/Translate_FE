/**
 * MV3 service worker.
 * - Stores auth token + target language (from the popup).
 * - On START: probes the page for a YouTube caption track / LRCLIB lyrics
 *   (Tier 1 / Tier 2) and only falls back to live tab-audio STT (Tier 3) when
 *   neither yields captions. Tiers 1/2 never open a `/realtime` socket or
 *   capture tab audio; they call `POST /api/v1/translation/lines` instead.
 * - Tier 3 captures the active tab, spins up the offscreen recorder, maintains
 *   a Socket.IO connection to the LinguaFlow backend, creates a tab-session,
 *   forwards audio chunks, and relays transcripts to the content script.
 */

import { io } from './vendor/socket.io.esm.min.js';
import {
  selectCaptionTrack,
  parseJson3,
  isAcceptableAsrCues,
  shouldSkipLlm,
} from './lib/yt-captions.js';
import {
  sanitizeTitle,
  tokenize,
  withinDurationTolerance,
  tokenOverlapScore,
} from './lib/title-sanitizer.js';
import { parseLrc } from './lib/lrc-parser.js';

const DEFAULT_API_URL = 'https://translate-be-6cwb.onrender.com';
const WEB_APP_URL = 'https://translate-fe.vercel.app';
// Upper bound per chunk. The offscreen VAD ends a chunk early when speech
// stops, so real latency is usually much lower than this cap. Kept moderate to
// avoid hammering free-tier rate limits during continuous talking.
const CHUNK_MS = 6000;
const RATE_WINDOW_MS = 60_000;

// ---- Synced-caption (Tier 1 / Tier 2) tuning -------------------------------
// LRCLIB lookups stay client-side (D-001); a slow/absent response degrades to
// Tier 3 rather than blocking the user.
const LRCLIB_BASE = 'https://lrclib.net/api';
const LRCLIB_TIMEOUT_MS = 5000;
const LRCLIB_DURATION_TOLERANCE_SEC = 5;
const MIN_LRCLIB_OVERLAP = 0.5;
// Progressive translation (BR-007): <=120 lines go out eagerly, longer videos
// translate a 50-line sliding window starting from the current play position.
const EAGER_MAX_LINES = 120;
const TRANSLATE_WINDOW = 50;
// Retry delays for `429`/`5xx` (at most 2 retries).
const RETRY_DELAYS_MS = [2000, 5000];
const METADATA_TIMEOUT_MS = 3000;
// Cap the in-memory translation cache so a long session cannot grow forever.
const TRANSLATION_CACHE_LIMIT = 8;
// Untrusted-body caps (F3): never parse more than this from LRCLIB, and never
// hand more than this many cues to the overlay/backend in the synced path.
const MAX_LRCLIB_BYTES = 1024 * 1024;
const MAX_SYNCED_CUES = 5000;

let socket = null;
let session = null; // { meetingId }
let startedAt = 0;
let activeTabId = null;
let videoBaseMs = 0; // video.currentTime when capture started
let pcmFrameCount = 0;
let authPopupWindowId = null;

// ---- Tier dispatch state ---------------------------------------------------
let activeSource = null; // 'YouTube CC' | 'Synced Lyrics' | 'Live STT' | 'Live STT · Music'
let activeMode = 'auto'; // 'auto' | 'speech' | 'music' (captionMode in effect)
let syncedVideoId = null; // videoId of the active Tier 1 / Tier 2 session
let sessionGeneration = 0; // bumped on start/stop to cancel in-flight work
let lastMetadata = null; // { tabId, videoId, playerResponse, at }
let metadataWaiter = null; // { tabId, resolve }
const translationCache = new Map(); // `${videoId}|${trackKey}|${targetLanguage}` -> string[]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function safeHost(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function readVideoId(url) {
  try {
    return new URL(url).searchParams.get('v') || '';
  } catch {
    return '';
  }
}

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
    running: Boolean(session) || syncedVideoId != null,
    activeSource,
    activeMode,
  };
}
// ---------------------------------------------------------------------------

async function getSettings() {
  const s = await chrome.storage.local.get([
    'apiUrl',
    'token',
    'targetLanguage',
    'sourceLanguage',
    'captionMode',
  ]);
  return {
    apiUrl: resolveApiUrl(s.apiUrl),
    token: s.token || '',
    targetLanguage: s.targetLanguage || 'vi',
    sourceLanguage: s.sourceLanguage || '',
    captionMode: ['auto', 'speech', 'music'].includes(s.captionMode) ? s.captionMode : 'auto',
  };
}

function toContent(tabId, message) {
  if (tabId == null) return;
  chrome.tabs.sendMessage(tabId, message).catch(() => {});
}

function setActiveSource(source) {
  activeSource = source;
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

// ---- Tier 1 / Tier 2: synced captions (no STT, no /realtime) ---------------

/**
 * `POST /api/v1/translation/lines` with the retry/backoff policy from the spec:
 * `429`/`5xx` back off 2 s then 5 s (max 2 retries), a `401` clears the stored
 * token and surfaces a signed-out error so the caller can stop the session.
 */
async function postTranslationLines(settings, payload) {
  const url = `${settings.apiUrl}/api/v1/translation/lines`;
  let attempt = 0;
  for (;;) {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.token}`,
        },
        body: JSON.stringify(payload),
      });
    } catch {
      if (attempt >= RETRY_DELAYS_MS.length) {
        throw new Error('Network error contacting the translation service.');
      }
      await sleep(RETRY_DELAYS_MS[attempt]);
      attempt += 1;
      continue;
    }

    if (res.ok) {
      const json = await res.json().catch(() => null);
      return Array.isArray(json?.data?.translations) ? json.data.translations : [];
    }

    if (res.status === 401) {
      await chrome.storage.local.remove(['token']);
      const err = new Error('Session expired. Please sign in again.');
      err.code = 'AUTH_EXPIRED';
      throw err;
    }

    if (res.status === 429 || res.status >= 500) {
      if (attempt >= RETRY_DELAYS_MS.length) {
        throw new Error(`Translation service unavailable (${res.status}).`);
      }
      await sleep(RETRY_DELAYS_MS[attempt]);
      attempt += 1;
      continue;
    }

    const body = await res.text().catch(() => '');
    throw new Error(`${res.status} ${body}`.slice(0, 200));
  }
}

function chunkWindows(total, size) {
  const windows = [];
  for (let start = 0; start < total; start += size) windows.push(start);
  return windows;
}

/** Translate first from the window containing `tMs`, then forward, then earlier. */
function orderedWindows(cues, tMs, size) {
  const total = cues.length;
  let index = 0;
  for (let i = 0; i < total; i += 1) {
    if (cues[i].startMs <= tMs) index = i;
    else break;
  }
  const first = Math.floor(index / size) * size;
  const windows = [];
  for (let start = first; start < total; start += size) windows.push(start);
  for (let start = 0; start < first; start += size) windows.push(start);
  return windows;
}

/**
 * BR-007 progressive translation: stream `LF_SYNCED_PATCH` batches to the
 * overlay, preserving index alignment, and cache the full result in memory
 * keyed `(videoId, trackKey, targetLanguage)`.
 */
async function streamTranslations(settings, options) {
  const { videoId, cues, targetLanguage, sourceLanguage, title, trackKey, generation } = options;
  const total = cues.length;
  if (total === 0) return [];

  const cacheKey = `${videoId}|${trackKey}|${targetLanguage}`;
  const cached = translationCache.get(cacheKey);
  if (cached && cached.length === total) {
    if (generation !== sessionGeneration) return cached;
    toContent(activeTabId, {
      type: 'LF_SYNCED_PATCH',
      videoId,
      patches: cached.map((translatedText, index) => ({ index, translatedText })),
    });
    return cached;
  }

  const lines = cues.map((cue) => cue.text || '');
  const windows =
    total > EAGER_MAX_LINES
      ? orderedWindows(cues, await readVideoTimeMs(activeTabId), TRANSLATE_WINDOW)
      : chunkWindows(total, TRANSLATE_WINDOW);

  const translations = new Array(total).fill('');
  for (const start of windows) {
    if (generation !== sessionGeneration) return translations;
    const end = Math.min(start + TRANSLATE_WINDOW, total);
    const chunk = lines.slice(start, end);
    const result = await postTranslationLines(settings, {
      lines: chunk,
      targetLanguage,
      ...(sourceLanguage ? { sourceLanguage } : {}),
      mode: activeMode === 'music' ? 'music' : 'speech',
      ...(title ? { title } : {}),
    });

    const patches = [];
    for (let i = 0; i < chunk.length; i += 1) {
      const value = typeof result[i] === 'string' ? result[i] : '';
      translations[start + i] = value;
      patches.push({ index: start + i, translatedText: value });
    }
    if (generation !== sessionGeneration) return translations;
    toContent(activeTabId, { type: 'LF_SYNCED_PATCH', videoId, patches });
  }

  if (generation !== sessionGeneration) return translations;
  translationCache.set(cacheKey, translations);
  if (translationCache.size > TRANSLATION_CACHE_LIMIT) {
    translationCache.delete(translationCache.keys().next().value);
  }
  return translations;
}

/**
 * Run progressive translation, keeping the original source cues visible on
 * failure (BR: `429`/`5xx` after retries surface a sanitized popup message).
 */
async function translateIntoOverlay(settings, options) {
  try {
    await streamTranslations(settings, options);
  } catch (err) {
    if (err?.code === 'AUTH_EXPIRED') {
      await recordError(err.message);
      await stopSession();
      return;
    }
    await recordError(String(err?.message ?? err));
  }
}

/**
 * Tier 1 — YouTube CC / TimedText (BR-003, BR-006). Fetch the chosen track
 * same-origin through the content script, parse `json3`, and skip the LLM when
 * the track already matches the target language.
 */
async function tryTier1(settings, tabId, ctx) {
  let fetched;
  try {
    fetched = await chrome.tabs.sendMessage(tabId, {
      type: 'LF_FETCH_YT_CAPTION',
      baseUrl: ctx.track.baseUrl,
    });
  } catch {
    return { ok: false };
  }
  if (!fetched?.ok || typeof fetched.text !== 'string') return { ok: false };

  const cues = parseJson3(fetched.text);
  if (cues.length === 0) return { ok: false };
  if (ctx.kind === 'asr' && !isAcceptableAsrCues(cues)) return { ok: false };

  const payloadCues = cues.slice(0, MAX_SYNCED_CUES).map((cue) => ({
    startMs: cue.startMs,
    endMs: cue.endMs,
    text: cue.text,
  }));

  if (ctx.generation !== sessionGeneration) return { ok: false };
  syncedVideoId = ctx.videoId;
  setActiveSource('YouTube CC');
  toContent(tabId, {
    type: 'LF_SYNCED_CUES',
    source: 'youtube-cc',
    videoId: ctx.videoId,
    cues: payloadCues,
    isAutoGenerated: ctx.kind === 'asr',
  });

  if (shouldSkipLlm(ctx.track.languageCode, settings.targetLanguage)) {
    return { ok: true, source: 'YouTube CC' };
  }

  await translateIntoOverlay(settings, {
    videoId: ctx.videoId,
    cues: payloadCues,
    targetLanguage: settings.targetLanguage,
    sourceLanguage: settings.sourceLanguage || ctx.track.languageCode || '',
    title: ctx.title,
    trackKey: ctx.track.vssId || ctx.track.languageCode || 'cc',
    generation: ctx.generation,
  });
  return { ok: true, source: 'YouTube CC' };
}

async function fetchLrclibJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LRCLIB_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > MAX_LRCLIB_BYTES) return null;
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * BR-004: accept only `syncedLyrics` candidates within ±5 s of the video
 * duration and with normalized title/artist token overlap; pick the smallest
 * duration delta among the valid matches.
 */
function pickLrclibMatch(candidates, ctx) {
  let best = null;
  for (const candidate of candidates) {
    if (!candidate || typeof candidate.syncedLyrics !== 'string' || candidate.syncedLyrics.trim() === '') {
      continue;
    }
    const candidateDuration = Number(candidate.duration);
    if (Number.isFinite(ctx.durationSec)) {
      if (!Number.isFinite(candidateDuration)) continue;
      if (!withinDurationTolerance(ctx.durationSec, candidateDuration, LRCLIB_DURATION_TOLERANCE_SEC)) {
        continue;
      }
    }
    const score = tokenOverlapScore(
      ctx.tokens,
      tokenize(`${candidate.trackName || ''} ${candidate.artistName || ''}`),
    );
    if (score < MIN_LRCLIB_OVERLAP) continue;
    const delta =
      Number.isFinite(ctx.durationSec) && Number.isFinite(candidateDuration)
        ? Math.abs(ctx.durationSec - candidateDuration)
        : 0;
    if (!best || delta < best.delta || (delta === best.delta && score > best.score)) {
      best = { match: candidate, delta, score };
    }
  }
  return best?.match || null;
}

/**
 * Tier 2 — LRCLIB synced lyrics (BR-004). Sanitize the messy title/author, try
 * `/api/get` then `/api/search` (5 s timeout) and parse the matched `.lrc`.
 */
async function tryTier2(settings, tabId, ctx) {
  const cleaned = sanitizeTitle(ctx.title || '', ctx.author || '');
  if (!cleaned.title) return { ok: false };

  const query = new URLSearchParams({ track_name: cleaned.title });
  if (cleaned.artist) query.set('artist_name', cleaned.artist);
  if (Number.isFinite(ctx.durationSec)) query.set('duration', String(Math.round(ctx.durationSec)));

  const direct = await fetchLrclibJson(`${LRCLIB_BASE}/get?${query.toString()}`);
  const firstPass = Array.isArray(direct) ? direct : direct && typeof direct === 'object' ? [direct] : [];
  const matchCtx = { durationSec: ctx.durationSec, tokens: cleaned.tokens };
  let match = pickLrclibMatch(firstPass, matchCtx);

  if (!match) {
    const searchQuery = new URLSearchParams({ track_name: cleaned.title });
    if (cleaned.artist) searchQuery.set('artist_name', cleaned.artist);
    const found = await fetchLrclibJson(`${LRCLIB_BASE}/search?${searchQuery.toString()}`);
    if (Array.isArray(found)) match = pickLrclibMatch(found, matchCtx);
  }
  if (!match) return { ok: false };

  const cues = parseLrc(match.syncedLyrics);
  if (cues.length === 0) return { ok: false };

  const payloadCues = cues.slice(0, MAX_SYNCED_CUES).map((cue) => ({
    startMs: cue.startMs,
    endMs: cue.endMs,
    text: cue.text,
  }));

  if (ctx.generation !== sessionGeneration) return { ok: false };
  syncedVideoId = ctx.videoId;
  setActiveSource('Synced Lyrics');
  toContent(tabId, {
    type: 'LF_SYNCED_CUES',
    source: 'lrclib',
    videoId: ctx.videoId,
    cues: payloadCues,
  });

  await translateIntoOverlay(settings, {
    videoId: ctx.videoId,
    cues: payloadCues,
    targetLanguage: settings.targetLanguage,
    sourceLanguage: settings.sourceLanguage || '',
    title: match.trackName || cleaned.title,
    trackKey: `lrclib:${match.id ?? match.trackName}`,
    generation: ctx.generation,
  });
  return { ok: true, source: 'Synced Lyrics' };
}

/**
 * Request the page metadata from the content script and wait for the
 * `LF_PAGE_METADATA` reply, reusing the proactively delivered response when it
 * is fresh (`LF_GET_PAGE_METADATA` only asks the content script to re-probe).
 */
async function requestPageMetadata(tabId, tabUrl) {
  const videoId = readVideoId(tabUrl || '');
  if (
    lastMetadata &&
    lastMetadata.tabId === tabId &&
    Date.now() - lastMetadata.at < 30000 &&
    (!videoId || lastMetadata.videoId === videoId)
  ) {
    return lastMetadata;
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (metadataWaiter?.tabId === tabId) metadataWaiter = null;
      resolve(null);
    }, METADATA_TIMEOUT_MS);
    metadataWaiter = {
      tabId,
      resolve: (meta) => {
        clearTimeout(timer);
        resolve(meta);
      },
    };
    toContent(tabId, { type: 'LF_GET_PAGE_METADATA' });
  });
}

/**
 * Probe → Tier 1 → Tier 2 selection per the spec flowchart (BR-006 / D-005):
 * manual CC always wins; `auto` on a Music-category video defers to LRCLIB with
 * a quality-gated `asr` fallback; `music` never uses `asr`; `speech` skips
 * LRCLIB entirely.
 */
async function trySyncedTiers(settings, tab, generation) {
  const currentVideoId = readVideoId(tab.url);
  let meta = await requestPageMetadata(tab.id, tab.url);
  if (!meta?.playerResponse) return { ok: false };

  // Reject a player response that declares a different video than the URL we
  // are on (e.g. a stale inline-script fallback after SPA navigation).
  let declaredId = meta.playerResponse.videoDetails?.videoId;
  if (declaredId && currentVideoId && declaredId !== currentVideoId) {
    lastMetadata = null;
    meta = await requestPageMetadata(tab.id, tab.url);
    declaredId = meta?.playerResponse?.videoDetails?.videoId;
    if (!meta?.playerResponse) return { ok: false };
    if (declaredId && currentVideoId && declaredId !== currentVideoId) {
      return { ok: false };
    }
  }

  const playerResponse = meta.playerResponse;
  const videoId = declaredId || meta.videoId || currentVideoId;
  const videoDetails = playerResponse.videoDetails || {};
  const captionTracks = playerResponse.captions?.playerCaptionsTracklistRenderer?.captionTracks;
  const category = playerResponse.microformat?.playerMicroformatRenderer?.category;
  const title = videoDetails.title || tab.title || '';
  const author = videoDetails.author || '';
  const durationSec = Number(videoDetails.lengthSeconds);

  const selection = selectCaptionTrack({ captionTracks, mode: activeMode, category });
  const baseCtx = { videoId, title, author, durationSec, generation };

  if (selection.track) {
    const tier1 = await tryTier1(settings, tab.id, {
      ...baseCtx,
      track: selection.track,
      kind: selection.kind,
    });
    if (tier1.ok) return tier1;
  }

  if (activeMode !== 'speech') {
    const tier2 = await tryTier2(settings, tab.id, baseCtx);
    if (tier2.ok) return tier2;
  }

  if (selection.asrFallback) {
    const fallback = await tryTier1(settings, tab.id, {
      ...baseCtx,
      track: selection.asrFallback,
      kind: 'asr',
    });
    if (fallback.ok) return fallback;
  }

  return { ok: false };
}

// ---- Tier 3: live STT ------------------------------------------------------

async function startLiveSession(settings, tab, generation) {
  if (generation !== sessionGeneration) return { ok: false };

  const superseded = () => generation !== sessionGeneration;
  let ownMeetingId = null;
  let ownSocket = null;

  // Roll back the partial live start when it is cancelled mid-flight: close the
  // meeting we created, release the capture and drop the socket, without
  // touching state that a newer start may already own.
  async function abort() {
    if (ownSocket && socket === ownSocket) {
      try {
        socket.disconnect();
      } catch {
        /* ignore */
      }
      socket = null;
    }
    if (ownMeetingId != null) {
      await chrome.runtime
        .sendMessage({ target: 'offscreen', type: 'STOP_RECORDING' })
        .catch(() => {});
      await apiFetch(settings, `/meetings/${ownMeetingId}/stop`, { method: 'POST' }).catch(
        () => {},
      );
      if (session?.id === ownMeetingId) session = null;
    }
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
  ownMeetingId = session.id;
  if (superseded()) {
    await abort();
    return { ok: false };
  }
  await apiFetch(settings, `/meetings/${ownMeetingId}/start`, { method: 'POST' });
  if (superseded()) {
    await abort();
    return { ok: false };
  }

  const meetingId = ownMeetingId;

  setActiveSource(activeMode === 'music' ? 'Live STT · Music' : 'Live STT');
  pcmFrameCount = 0;

  // Connect socket as the content script's bridge.
  socket = io(`${settings.apiUrl}/realtime`, {
    transports: ['websocket'],
    reconnection: true,
    auth: { token: settings.token },
  });
  ownSocket = socket;

  const streamMode = activeMode === 'music' ? 'music' : 'speech';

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
      socket.emit('meeting:join', { meetingId });
      socket.emit('meeting:stream-start', {
        meetingId,
        baseOffsetMs: videoBaseMs,
        mode: streamMode,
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
  if (superseded()) {
    await abort();
    return { ok: false };
  }
  activeTabId = tab.id;
  startedAt = Date.now();
  videoBaseMs = await readVideoTimeMs(tab.id);
  if (superseded()) {
    await abort();
    return { ok: false };
  }
  await resetSessionStats();
  if (superseded()) {
    await abort();
    return { ok: false };
  }

  const captureMode = await streamReadyPromise;
  if (superseded()) {
    await abort();
    return { ok: false };
  }

  await ensureOffscreen();
  if (superseded()) {
    await abort();
    return { ok: false };
  }
  if (captureMode === 'deepgram') {
    await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'START_STREAMING',
      streamId,
      startedAt,
      mode: streamMode,
    });
  } else {
    await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'START_RECORDING',
      streamId,
      chunkMs: CHUNK_MS,
      startedAt,
      mode: streamMode,
    });
  }
  if (superseded()) {
    await abort();
    return { ok: false };
  }

  if (!session) return { ok: false };
  return { ok: true, meetingId: session.id, mode: captureMode, source: activeSource };
}

// ---- Session lifecycle -----------------------------------------------------

async function beginSession(settings, tab) {
  activeTabId = tab.id;
  activeMode = settings.captionMode;
  sessionGeneration += 1;
  const generation = sessionGeneration;

  const host = safeHost(tab.url);
  const isYoutube = host === 'youtube.com' || host.endsWith('.youtube.com');
  if (isYoutube) {
    const synced = await trySyncedTiers(settings, tab, generation).catch(() => ({ ok: false }));
    if (generation !== sessionGeneration) return { ok: false };
    if (synced.ok) {
      await resetSessionStats();
      return { ok: true, meetingId: null, mode: 'synced', source: synced.source };
    }
  }
  return startLiveSession(settings, tab, generation);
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

  try {
    return await beginSession(settings, tab);
  } catch (err) {
    return { ok: false, error: String(err?.message ?? err) };
  }
}

async function stopSession() {
  sessionGeneration += 1;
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
  activeSource = null;
  syncedVideoId = null;
  return { ok: true };
}

/**
 * BR-008: on YouTube SPA navigation the content script tells us the video
 * changed; tear the stale session down and re-evaluate the tiers for the new
 * video. Same-videoId hash/query tweaks are filtered by the content script.
 */
async function handlePageNavigated(sender, message) {
  const tabId = sender?.tab?.id;
  if (tabId == null) return;
  lastMetadata = null;
  // Cancel any in-flight start (or live session) immediately, even when no
  // session is live yet, so a start-in-flight cannot finish for the old video.
  sessionGeneration += 1;

  if (!session && syncedVideoId == null) return;

  const nextUrl = message?.url || sender?.tab?.url || '';
  const nextVideoId = readVideoId(nextUrl);

  await stopSession();

  // A navigation that is not a video (`no v=` param) stops the current session
  // and starts nothing; Tier 3 additionally needs a `<video>` element.
  if (!nextVideoId) return;

  const settings = await getSettings();
  if (!settings.token) return;
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab) return;
  try {
    await beginSession(settings, tab);
  } catch {
    /* re-evaluation is best-effort */
  }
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

  // Proactive player metadata from the content script (BR-008 probe).
  if (message?.type === 'LF_PAGE_METADATA') {
    const tabId = sender?.tab?.id;
    if (tabId != null) {
      lastMetadata = {
        tabId,
        videoId: message.videoId || readVideoId(sender?.tab?.url || ''),
        playerResponse: message.playerResponse,
        at: Date.now(),
      };
      if (metadataWaiter?.tabId === tabId) {
        const waiter = metadataWaiter;
        metadataWaiter = null;
        waiter.resolve(lastMetadata);
      }
    }
    return false;
  }

  if (message?.type === 'LF_PAGE_NAVIGATED') {
    void handlePageNavigated(sender, message);
    return false;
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
