/**
 * Content script: renders a bilingual subtitle overlay on top of the page's
 * video element.
 *
 * Because STT + translation take several seconds, aligning captions to
 * video.currentTime would show them ~10s in the past and flash them off.
 * Instead we display the MOST RECENT line and keep it long enough to read.
 * Partial (source-only) text appears immediately so the viewer sees progress.
 */

const OVERLAY_ID = 'linguaflow-overlay';

// How long a finished line stays on screen before clearing (reading time).
const MIN_LINE_MS = 6000;
// Extra time proportional to text length.
const PER_CHAR_MS = 60;
// Never parse an externally fetched caption body larger than this (F3).
const MAX_CAPTION_TEXT_BYTES = 3 * 1024 * 1024;

let overlay = null;
let statusEl = null;
let lastLineEl = null;
let prevLineEl = null;
let liveEl = null;
let currentFinal = null; // { sourceText, translatedText, shownAt, holdMs }
let previousFinal = null; // last line, shown dimmed above the current one
let hideTimer = null;
const livePartials = new Map(); // chunkId -> { sourceText }
let running = false;

// ---- Synced-caption mode (YouTube CC / LRCLIB), mutually exclusive with live STT
const SYNCED_TICK_MS = 100;
const CAPTION_PROBE_FILE = 'caption-probe.js';
let synced = null; // { source, videoId, cues, activeIndex, paused, tickTimer, video, handlers }
let lastKnownVideoId = readVideoId(location.href);
let probeInjected = false;

function readVideoId(url) {
  try {
    return new URL(url, location.href).searchParams.get('v') || '';
  } catch {
    return '';
  }
}

function currentVideo() {
  const videos = Array.from(document.querySelectorAll('video'));
  return (
    videos
      .filter((v) => v.readyState > 0 && v.getBoundingClientRect().width > 120)
      .sort((a, b) => {
        const area = (v) =>
          v.getBoundingClientRect().width * v.getBoundingClientRect().height;
        return area(b) - area(a);
      })[0] || videos[0] || null
  );
}

function ensureOverlay() {
  if (overlay && document.body.contains(overlay)) return overlay;

  overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;
  overlay.style.cssText = [
    'position:fixed',
    'left:50%',
    'transform:translateX(-50%)',
    'bottom:13%',
    'z-index:2147483647',
    'max-width:min(940px,90vw)',
    'pointer-events:none',
    'display:flex',
    'flex-direction:column',
    'align-items:center',
    'gap:6px',
    'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif',
    'text-align:center',
  ].join(';');

  statusEl = document.createElement('div');
  statusEl.style.cssText =
    'background:rgba(30,27,36,.88);color:#7be0d6;padding:4px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(8px);box-shadow:0 4px 12px rgba(0,0,0,.28);font-size:12px;font-weight:600;display:none';
  statusEl.textContent = '● LinguaFlow listening…';

  prevLineEl = document.createElement('div');
  prevLineEl.style.cssText =
    'background:rgba(20,18,26,.68);color:rgba(250,247,237,.78);padding:6px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.08);backdrop-filter:blur(8px);font-size:15px;line-height:1.35;display:none';

  lastLineEl = document.createElement('div');
  lastLineEl.style.cssText =
    'background:rgba(20,18,26,.9);color:#faf7ed;padding:10px 18px;border-radius:14px;border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(12px);box-shadow:0 14px 32px -8px rgba(0,0,0,.5);font-size:20px;font-weight:600;line-height:1.38;text-shadow:0 1px 2px rgba(0,0,0,.45);display:none';
  lastLineEl.style.transition = 'opacity .15s ease';

  liveEl = document.createElement('div');
  liveEl.style.cssText =
    'background:rgba(33,97,95,.92);color:#faf7ed;padding:7px 14px;border-radius:12px;border:1px solid rgba(210,245,242,.28);backdrop-filter:blur(10px);box-shadow:0 8px 20px -6px rgba(0,0,0,.38);font-size:15px;line-height:1.35;display:none';

  overlay.appendChild(statusEl);
  overlay.appendChild(prevLineEl);
  overlay.appendChild(lastLineEl);
  overlay.appendChild(liveEl);
  document.body.appendChild(overlay);
  updateStatus();
  return overlay;
}

function updateStatus() {
  if (!statusEl) return;
  if (synced) {
    updateSyncedPill();
    return;
  }
  // Always show an indicator while running so the viewer knows it is live.
  statusEl.style.display = running ? 'block' : 'none';
  if (!running) return;
  if (livePartials.size > 0) {
    statusEl.textContent = '● LinguaFlow transcribing…';
    statusEl.style.color = '#ffd166';
  } else {
    statusEl.textContent = '● LinguaFlow listening…';
    statusEl.style.color = '#7be0d6';
  }
}

function renderLive() {
  if (!liveEl) return;
  const entries = Array.from(livePartials.values());
  if (entries.length === 0) {
    liveEl.style.display = 'none';
    updateStatus();
    return;
  }
  liveEl.style.display = 'block';
  liveEl.innerHTML = '';
  const latest = entries.slice(-2);
  for (const entry of latest) {
    if (entry.translatedText) {
      const tr = document.createElement('div');
      tr.style.cssText = 'font-weight:600;color:#fff';
      tr.textContent = entry.translatedText;
      liveEl.appendChild(tr);
    }
    if (entry.sourceText) {
      const src = document.createElement('div');
      src.style.cssText = entry.translatedText
        ? 'font-size:12px;opacity:.85;margin-top:2px'
        : 'font-size:15px';
      src.textContent = entry.sourceText;
      liveEl.appendChild(src);
    }
  }
  updateStatus();
}

function clearTimer() {
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function showLine(line) {
  if (!lastLineEl) return;

  // Promote the current line to the dimmed "previous" slot so it stays
  // readable after the next line arrives.
  if (currentFinal) {
    previousFinal = currentFinal;
    if (prevLineEl) {
      prevLineEl.style.display = 'block';
      prevLineEl.innerHTML = '';
      const ptr = document.createElement('div');
      ptr.textContent = previousFinal.translatedText || previousFinal.sourceText || '';
      prevLineEl.appendChild(ptr);
    }
  }

  currentFinal = line;
  lastLineEl.style.display = 'block';
  lastLineEl.innerHTML = '';

  const tr = document.createElement('div');
  tr.textContent = line.translatedText || '';
  const src = document.createElement('div');
  src.textContent = line.sourceText || '';
  src.style.cssText = 'font-size:13px;font-weight:400;color:#d6d0bc;margin-top:4px';

  if (line.translatedText) {
    lastLineEl.appendChild(tr);
    lastLineEl.appendChild(src);
  } else {
    lastLineEl.appendChild(src);
  }

  updateStatus();
  clearTimer();
  hideTimer = window.setTimeout(() => {
    if (currentFinal === line) {
      currentFinal = null;
      previousFinal = null;
      if (lastLineEl) lastLineEl.style.display = 'none';
      if (prevLineEl) prevLineEl.style.display = 'none';
      updateStatus();
    }
  }, line.holdMs);
}

function holdDurationFor(text) {
  return Math.max(MIN_LINE_MS, Math.min(15000, text.length * PER_CHAR_MS));
}

function stopEverything() {
  running = false;
  clearTimer();
  currentFinal = null;
  previousFinal = null;
  livePartials.clear();
  teardownSynced();
  if (overlay) overlay.remove();
  overlay = null;
  statusEl = null;
  lastLineEl = null;
  prevLineEl = null;
  liveEl = null;
}

// ---- Synced caption rendering --------------------------------------------

function startSynced(payload) {
  const cues = Array.isArray(payload?.cues) ? payload.cues : [];
  teardownSynced();
  if (cues.length === 0) return;
  ensureOverlay();
  running = false;
  livePartials.clear();
  if (liveEl) liveEl.style.display = 'none';
  if (lastLineEl) lastLineEl.style.display = 'none';
  if (prevLineEl) prevLineEl.style.display = 'none';

  synced = {
    source: payload.source || 'youtube-cc',
    videoId: payload.videoId || lastKnownVideoId,
    cues: cues.map((cue) => ({
      startMs: Number(cue?.startMs) || 0,
      endMs: Number(cue?.endMs) || 0,
      text: typeof cue?.text === 'string' ? cue.text : '',
      translatedText: typeof cue?.translatedText === 'string' ? cue.translatedText : '',
    })),
    activeIndex: -1,
    paused: false,
    tickTimer: null,
    video: null,
    onSeeked: null,
    onPlay: null,
    onPause: null,
  };
  if (synced.videoId) lastKnownVideoId = synced.videoId;

  attachSyncedVideo();
  renderSynced(true);
  synced.tickTimer = window.setInterval(tickSynced, SYNCED_TICK_MS);
}

function teardownSynced() {
  if (synced) {
    clearInterval(synced.tickTimer);
    detachSyncedVideo();
    synced = null;
  }
  if (lastLineEl) {
    lastLineEl.style.display = 'none';
    lastLineEl.textContent = '';
  }
  if (prevLineEl) {
    prevLineEl.style.display = 'none';
    prevLineEl.textContent = '';
  }
  if (statusEl && !running) statusEl.style.display = 'none';
}

function attachSyncedVideo() {
  if (!synced) return;
  const video = currentVideo();
  if (!video || video === synced.video) return;
  detachSyncedVideo();
  synced.video = video;
  synced.onSeeked = () => renderSynced(true);
  synced.onPlay = () => {
    if (!synced) return;
    synced.paused = false;
    renderSynced(true);
  };
  synced.onPause = () => {
    if (!synced) return;
    synced.paused = true;
    updateSyncedPill();
  };
  video.addEventListener('seeked', synced.onSeeked);
  video.addEventListener('play', synced.onPlay);
  video.addEventListener('pause', synced.onPause);
  synced.paused = video.paused;
}

function detachSyncedVideo() {
  if (synced?.video) {
    const video = synced.video;
    if (synced.onSeeked) video.removeEventListener('seeked', synced.onSeeked);
    if (synced.onPlay) video.removeEventListener('play', synced.onPlay);
    if (synced.onPause) video.removeEventListener('pause', synced.onPause);
  }
  if (synced) {
    synced.video = null;
    synced.onSeeked = null;
    synced.onPlay = null;
    synced.onPause = null;
  }
}

function tickSynced() {
  if (!synced) return;
  const video = currentVideo();
  if (video && video !== synced.video) attachSyncedVideo();
  // Held on pause: keep the active cue frozen (no drift while scrubbing stops).
  if (synced.paused) return;
  renderSynced(false);
}

function cueIndexAt(cues, tMs) {
  let lo = 0;
  let hi = cues.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].startMs <= tMs) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (found < 0) return -1;
  return tMs < cues[found].endMs ? found : -1;
}

function renderSynced(force) {
  if (!synced) return;
  const video = synced.video || currentVideo();
  const tMs = video ? Math.round(video.currentTime * 1000) : 0;
  const index = cueIndexAt(synced.cues, tMs);
  if (!force && index === synced.activeIndex) {
    updateSyncedPill();
    return;
  }
  synced.activeIndex = index;
  renderSyncedCue(index);
  updateSyncedPill();
}

function renderSyncedCue(index) {
  if (!lastLineEl || !synced) return;
  if (index < 0) {
    // Instrumental gap / empty LRC boundary: hide cards, keep a subtle pill.
    lastLineEl.style.display = 'none';
    if (prevLineEl) prevLineEl.style.display = 'none';
    return;
  }
  const cue = synced.cues[index];

  if (prevLineEl) {
    const previous = synced.cues[index - 1];
    if (previous && (previous.translatedText || previous.text)) {
      prevLineEl.style.display = 'block';
      prevLineEl.textContent = previous.translatedText || previous.text;
    } else {
      prevLineEl.style.display = 'none';
    }
  }

  lastLineEl.style.display = 'block';
  lastLineEl.textContent = '';
  const primary = document.createElement('div');
  primary.textContent = cue.translatedText || cue.text;
  lastLineEl.appendChild(primary);
  if (cue.translatedText && cue.text && cue.translatedText !== cue.text) {
    const source = document.createElement('div');
    source.style.cssText = 'font-size:13px;font-weight:400;color:#d6d0bc;margin-top:4px';
    source.textContent = cue.text;
    lastLineEl.appendChild(source);
  }
}

function updateSyncedPill() {
  if (!statusEl || !synced) return;
  const label = synced.source === 'lrclib' ? 'Synced Lyrics' : 'YouTube CC';
  statusEl.style.display = 'block';
  statusEl.textContent = synced.paused ? `● ${label} (paused)` : `● ${label}`;
  statusEl.style.color = synced.paused ? '#fbbf24' : '#4ade80';
}

function applySyncedPatch(payload) {
  if (!synced) return;
  if (payload?.videoId && synced.videoId && payload.videoId !== synced.videoId) return;
  const patches = Array.isArray(payload?.patches) ? payload.patches : [];
  for (const patch of patches) {
    const cue = synced.cues[patch?.index];
    if (cue && typeof patch.translatedText === 'string') {
      cue.translatedText = patch.translatedText;
    }
  }
  renderSynced(true);
}

// ---- Same-origin YouTube caption fetch (BR-003) ---------------------------

async function fetchYtCaption(baseUrl) {
  let url;
  try {
    url = new URL(baseUrl, location.href);
  } catch {
    return { ok: false, error: 'invalid-url' };
  }
  const host = url.hostname.toLowerCase();
  if (host !== 'youtube.com' && !host.endsWith('.youtube.com')) {
    return { ok: false, error: 'host-not-allowed' };
  }
  // Force the JSON caption format so `parseJson3` gets structured cues; the
  // default `srv3`/XML shape would otherwise parse to zero cues.
  url.searchParams.set('fmt', 'json3');
  try {
    const response = await fetch(url.toString(), { credentials: 'include' });
    if (!response.ok) return { ok: false, error: `http-${response.status}` };
    const text = await response.text();
    if (text.length > MAX_CAPTION_TEXT_BYTES) return { ok: false, error: 'too-large' };
    if (!text.trimStart().startsWith('{')) return { ok: false, error: 'not-json' };
    return { ok: true, text };
  } catch (err) {
    return { ok: false, error: String(err?.message ?? err) };
  }
}

// ---- MAIN-world player metadata probe -------------------------------------

function isYoutubeHost() {
  const host = location.hostname.toLowerCase();
  return host === 'youtube.com' || host.endsWith('.youtube.com');
}

function injectCaptionProbe() {
  // The MAIN-world probe (and its web-accessible resource) is YouTube-only.
  if (!isYoutubeHost() || probeInjected) return;
  probeInjected = true;
  try {
    const script = document.createElement('script');
    script.src = chrome.runtime.getURL(CAPTION_PROBE_FILE);
    script.async = false;
    (document.head || document.documentElement).appendChild(script);
    script.remove();
  } catch {
    /* probe is optional; the DOM fallback below still runs */
  }
}

function forwardPlayerResponse(playerResponse) {
  if (!playerResponse || typeof playerResponse !== 'object') return;
  const declaredId = playerResponse.videoDetails?.videoId;
  const currentId = readVideoId(location.href);
  // Drop a stale player response (e.g. the inline-script fallback) that belongs
  // to a different video than the one currently playing.
  if (declaredId && currentId && declaredId !== currentId) return;
  chrome.runtime
    .sendMessage({
      type: 'LF_PAGE_METADATA',
      videoId: declaredId || currentId,
      playerResponse,
    })
    .catch(() => {});
}

function requestPlayerResponse() {
  if (!isYoutubeHost()) return;
  injectCaptionProbe();
  try {
    window.postMessage({ __linguaflow: 'request-player-response' }, location.origin);
  } catch {
    /* ignore */
  }
  const fromDom = readInlinePlayerResponse();
  if (fromDom) forwardPlayerResponse(fromDom);
}

function readInlinePlayerResponse() {
  if (!isYoutubeHost()) return null;
  const scripts = document.querySelectorAll('script:not([src])');
  for (const script of scripts) {
    const text = script.textContent;
    if (!text || text.indexOf('ytInitialPlayerResponse') === -1) continue;
    const eq = text.indexOf('=', text.indexOf('ytInitialPlayerResponse'));
    if (eq === -1) continue;
    const json = extractBalancedJson(text, eq + 1);
    if (!json) continue;
    try {
      return JSON.parse(json);
    } catch {
      /* try the next script tag */
    }
  }
  return null;
}

function extractBalancedJson(text, start) {
  let i = start;
  while (i < text.length && text[i] !== '{') i += 1;
  if (i >= text.length) return null;
  const begin = i;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(begin, i + 1);
    }
  }
  return null;
}

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || data.__linguaflow !== 'player-response') return;
  forwardPlayerResponse(data.playerResponse || data.payload);
});

// ---- SPA navigation teardown (BR-008) -------------------------------------

function onPossibleNavigation() {
  const nextVideoId = readVideoId(location.href);
  if (nextVideoId === lastKnownVideoId) return;
  const previousVideoId = lastKnownVideoId;
  lastKnownVideoId = nextVideoId;
  stopEverything();
  chrome.runtime
    .sendMessage({
      type: 'LF_PAGE_NAVIGATED',
      url: location.href,
      previousVideoId,
      videoId: nextVideoId,
    })
    .catch(() => {});
  requestPlayerResponse();
}

window.addEventListener('yt-navigate-finish', onPossibleNavigation);
window.addEventListener('popstate', onPossibleNavigation);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'LF_GET_VIDEO_TIME') {
    const video = currentVideo();
    sendResponse({ timeMs: video ? Math.round(video.currentTime * 1000) : null });
    return false;
  }

  if (message?.type === 'LF_GET_PAGE_METADATA') {
    requestPlayerResponse();
    sendResponse({ ok: true });
    return false;
  }

  if (message?.type === 'LF_FETCH_YT_CAPTION') {
    fetchYtCaption(message.baseUrl)
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: String(err?.message ?? err) }));
    return true;
  }

  if (message?.type === 'LF_SYNCED_CUES') {
    startSynced(message);
    sendResponse({ ok: true });
    return false;
  }

  if (message?.type === 'LF_SYNCED_PATCH') {
    applySyncedPatch(message);
    sendResponse({ ok: true });
    return false;
  }

  if (message?.type === 'LF_TRANSCRIPT') {
    teardownSynced();
    ensureOverlay();
    running = true;

    if (message.phase === 'partial' || message.phase === 'interim') {
      const key = message.utteranceId || message.chunkId;
      const existing = livePartials.get(key);
      livePartials.set(key, {
        sourceText: message.sourceText,
        translatedText: existing?.translatedText,
      });
      renderLive();
      return;
    }

    if (message.phase === 'delta') {
      const key = message.utteranceId || message.chunkId;
      const existing = livePartials.get(key) || { sourceText: '' };
      livePartials.set(key, {
        sourceText: existing.sourceText,
        translatedText: message.translatedText,
      });
      renderLive();
      return;
    }

    if (message.phase === 'final') {
      const key = message.utteranceId || message.chunkId;
      if (key) livePartials.delete(key);
      renderLive();
      showLine({
        sourceText: message.sourceText || '',
        translatedText: message.translatedText || '',
        holdMs: holdDurationFor(
          `${message.translatedText || ''} ${message.sourceText || ''}`,
        ),
      });
    }

    if (message.phase === 'silence') {
      // Chunk had no speech. Keep the badge in "listening" state.
      if (message.chunkId) livePartials.delete(message.chunkId);
      renderLive();
      updateStatus();
    }
    return;
  }

  if (message?.type === 'LF_STATUS') {
    if (message.status === 'stopped') {
      stopEverything();
    } else if (message.status === 'connected') {
      teardownSynced();
      running = true;
      ensureOverlay();
      updateStatus();
    }
    return;
  }

  if (message?.type === 'LF_ERROR') {
    ensureOverlay();
    if (lastLineEl) {
      lastLineEl.style.display = 'block';
      lastLineEl.textContent = `LinguaFlow: ${message.message}`;
    }
  }
});

chrome.runtime
  .sendMessage({ type: 'LF_PAGE_READY', url: location.href })
  .catch(() => {});

// Proactively hand the service worker the current player response so it can
// plan Tier 1 / Tier 2 acquisition.
requestPlayerResponse();
