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
    'background:rgba(30,27,36,.82);color:#8fd7d4;padding:3px 10px;border-radius:6px;font-size:12px;display:none';
  statusEl.textContent = '● LinguaFlow listening…';

  prevLineEl = document.createElement('div');
  prevLineEl.style.cssText =
    'background:rgba(14,20,24,.62);color:rgba(255,255,255,.72);padding:6px 13px;border-radius:8px;font-size:16px;line-height:1.3;display:none';

  lastLineEl = document.createElement('div');
  lastLineEl.style.cssText =
    'background:rgba(14,20,24,.88);color:#fff;padding:9px 16px;border-radius:10px;font-size:21px;line-height:1.35;text-shadow:0 1px 2px rgba(0,0,0,.6);display:none';
  lastLineEl.style.transition = 'opacity .15s ease';

  liveEl = document.createElement('div');
  liveEl.style.cssText =
    'background:rgba(43,122,120,.92);color:#fff;padding:6px 13px;border-radius:8px;font-size:16px;line-height:1.3;display:none';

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
  // Always show an indicator while running so the viewer knows it is live.
  statusEl.style.display = running ? 'block' : 'none';
  if (!running) return;
  if (livePartials.size > 0) {
    statusEl.textContent = '● LinguaFlow transcribing…';
    statusEl.style.color = '#f8e2b4';
  } else {
    statusEl.textContent = '● LinguaFlow listening…';
    statusEl.style.color = '#8fd7d4';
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
  src.style.cssText = 'font-size:13px;opacity:.72;margin-top:3px';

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
  if (overlay) overlay.remove();
  overlay = null;
  statusEl = null;
  lastLineEl = null;
  prevLineEl = null;
  liveEl = null;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'LF_GET_VIDEO_TIME') {
    const video = currentVideo();
    sendResponse({ timeMs: video ? Math.round(video.currentTime * 1000) : null });
    return false;
  }

  if (message?.type === 'LF_TRANSCRIPT') {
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
