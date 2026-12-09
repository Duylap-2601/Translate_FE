const DEFAULT_API_URL = 'https://translate-be-6cwb.onrender.com';

const $ = (id) => document.getElementById(id);

const emailEl = $('email');
const passwordEl = $('password');
const sourceEl = $('sourceLanguage');
const targetEl = $('targetLanguage');
const signInBtn = $('signIn');
const googleSignInBtn = $('googleSignIn');
const signOutBtn = $('signOut');
const authStateEl = $('authState');
const loginFormEl = $('loginForm');
const signedInViewEl = $('signedInView');
const signedInEmailEl = $('signedInEmail');
const toggleBtn = $('toggle');
const statusEl = $('status');
const rpmEl = $('stRpm');
const sessionEl = $('stSession');
const totalEl = $('stTotal');
const chunksEl = $('stChunks');
const errorsEl = $('stErrors');
const lastErrorEl = $('stLastError');
const audioEl = $('stAudio');
const resetBtn = $('resetStats');
const captionModeEl = $('captionMode');
const sourcePillEl = $('sourcePill');
const MODES = ['auto', 'speech', 'music'];

/** Map a GET_STATE snapshot to the header pill label (UAC-2). */
function sourcePillText(state) {
  if (!state?.running) return 'Ready';
  const source = state.activeSource;
  if (source === 'youtube-cc' || source === 'YouTube CC') return 'YouTube CC';
  if (source === 'lrclib' || source === 'Synced Lyrics') return 'Synced Lyrics';
  return state.activeMode === 'music' ? 'Live STT · Music' : 'Live STT';
}

let running = false;
let token = '';
let savedEmail = '';
let apiUrl = DEFAULT_API_URL;
let settingsLoaded = false;
let statsTimer = null;
// Set once the user edits the caption-mode select; stops the live state poll
// from reverting their choice while a session runs.
let captionModeDirty = false;

function resolveApiUrl(stored) {
  const trimmed = (stored || '').trim().replace(/\/$/, '');
  if (!trimmed || trimmed.includes('localhost:3000') || trimmed.includes('127.0.0.1:3000')) {
    return DEFAULT_API_URL;
  }
  return trimmed;
}

function setStatus(text) {
  statusEl.textContent = text;
}

function setRunning(next) {
  running = next;
  toggleBtn.textContent = running ? 'Stop subtitles' : 'Start subtitles';
  toggleBtn.classList.toggle('stop', running);
}

/** Switch the auth area between the login form and the "signed in" card. */
function renderAuthUi() {
  const loggedIn = Boolean(token);
  loginFormEl.style.display = loggedIn ? 'none' : 'block';
  signedInViewEl.style.display = loggedIn ? 'block' : 'none';
  if (loggedIn) {
    signedInEmailEl.textContent = savedEmail || 'this account';
    authStateEl.textContent = '';
  }
  toggleBtn.disabled = !loggedIn;
  captionModeEl.disabled = !loggedIn;
}

async function loadSettings() {
  const s = await chrome.storage.local.get([
    'apiUrl',
    'token',
    'email',
    'targetLanguage',
    'sourceLanguage',
    'captionMode',
    'mode',
  ]);
  apiUrl = resolveApiUrl(s.apiUrl);
  if (s.apiUrl !== apiUrl) {
    await chrome.storage.local.set({ apiUrl });
  }
  token = s.token || '';
  savedEmail = s.email || '';
  targetEl.value = s.targetLanguage || 'vi';
  sourceEl.value = s.sourceLanguage || '';
  captionModeEl.value = MODES.includes(s.captionMode)
    ? s.captionMode
    : MODES.includes(s.mode)
      ? s.mode
      : 'auto';
  if (!token && savedEmail) {
    // Convenience: prefill the email so the user only types the password.
    emailEl.value = savedEmail;
  }
  settingsLoaded = true;
  renderAuthUi();
}

/**
 * Persist user choices. `captionMode` is only written when explicitly
 * requested so an unrelated save (language change, etc.) cannot overwrite the
 * mode the user picked. Only writes the token when we actually have one, so a
 * stale in-memory value can never wipe a stored token.
 */
async function saveSettings(includeCaptionMode = false) {
  const payload = {
    apiUrl,
    targetLanguage: targetEl.value,
    sourceLanguage: sourceEl.value,
  };
  if (includeCaptionMode) {
    payload.captionMode = captionModeEl.value;
  }
  if (token) {
    payload.token = token;
    payload.email = savedEmail;
  }
  await chrome.storage.local.set(payload);
}

async function refreshStats() {
  try {
    const s = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
    if (!s) return;
    sourcePillEl.textContent = sourcePillText(s);
    // While running, reflect the effective mode the service worker reports so
    // the select shows what is actually playing (UAC-2); idle keeps the
    // user's stored preference.
    if (!captionModeDirty && s.running && MODES.includes(s.activeMode)) {
      captionModeEl.value = s.activeMode;
    }
    rpmEl.textContent = String(s.requestsPerMin ?? 0);
    rpmEl.style.color = (s.requestsPerMin ?? 0) > 30 ? '#C94242' : '#1E1B24';
    sessionEl.textContent = `${(s.sessionAudioMin ?? 0).toFixed(2)} min`;
    totalEl.textContent = `${(s.totalAudioMin ?? 0).toFixed(2)} min`;
    chunksEl.textContent = String(s.totalChunks ?? 0);
    errorsEl.textContent = String(s.errors ?? 0);
    lastErrorEl.textContent = s.lastError ? `Last: ${s.lastError}` : '';

    // Audio capture health: shows whether sound is actually reaching the VAD.
    if (s.running && s.peakRms !== null && s.peakRms !== undefined) {
      const level = Math.min(100, Math.round((s.peakRms / 0.1) * 100));
      const ok = (s.peakRms ?? 0) > 0.006;
      audioEl.textContent = `${level}% ${ok ? '●' : '·'} (${s.vadState ?? '?'})`;
      audioEl.style.color = ok ? '#1F5330' : '#C94242';
    } else {
      audioEl.textContent = s.running ? 'starting…' : '—';
      audioEl.style.color = '#1E1B24';
    }
  } catch {
    /* ignore */
  }
}

async function refreshState() {
  try {
    const state = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
    setRunning(Boolean(state?.running));
    if (state?.running) setStatus('Captions are running in this tab.');
  } catch {
    /* ignore */
  }
  await refreshStats();
}

resetBtn.addEventListener('click', async () => {
  try {
    await chrome.runtime.sendMessage({ type: 'RESET_STATS' });
    await refreshStats();
  } catch {
    /* ignore */
  }
});

signInBtn.addEventListener('click', async () => {
  const email = emailEl.value.trim();
  setStatus('Signing in...');
  try {
    const res = await fetch(`${apiUrl}/api/v1/auth/extension-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: passwordEl.value }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`${res.status} ${body}`.slice(0, 200));
    }
    const json = await res.json();
    token = json?.data?.token || '';
    if (!token) throw new Error('No token returned');
    savedEmail = email;

    // Persist everything at once so the token survives reopening the popup.
    await chrome.storage.local.set({
      apiUrl,
      token,
      email,
      targetLanguage: targetEl.value,
      sourceLanguage: sourceEl.value,
    });

    passwordEl.value = '';
    renderAuthUi();
    setStatus('Signed in. You can start subtitles now.');
  } catch (err) {
    token = '';
    renderAuthUi();
    setStatus(`Sign-in failed: ${String(err?.message ?? err)}`);
  }
});

googleSignInBtn.addEventListener('click', async () => {
  setStatus('Complete Google sign-in in the popup window...');
  try {
    await chrome.runtime.sendMessage({ type: 'OPEN_GOOGLE_LOGIN' });
  } catch (err) {
    setStatus(`Google sign-in failed: ${String(err?.message ?? err)}`);
  }
});

signOutBtn.addEventListener('click', async () => {
  token = '';
  await chrome.storage.local.remove(['token']);
  passwordEl.value = '';
  if (savedEmail) emailEl.value = savedEmail;
  renderAuthUi();
  setStatus('Signed out.');
});

toggleBtn.addEventListener('click', async () => {
  if (!settingsLoaded) await loadSettings();
  await saveSettings(!running);
  if (!token) {
    setStatus('Sign in first.');
    return;
  }
  if (!running) captionModeDirty = false;
  setStatus(running ? 'Stopping...' : 'Starting...');
  try {
    if (running) {
      const res = await chrome.runtime.sendMessage({ type: 'STOP_SESSION' });
      setRunning(false);
      setStatus(res?.ok ? 'Stopped.' : res?.error || 'Failed to stop.');
    } else {
      const res = await chrome.runtime.sendMessage({ type: 'START_SESSION' });
      if (res?.ok) {
        setRunning(true);
        setStatus('Running. Captions appear on the video.');
      } else {
        setStatus(res?.error || 'Failed to start.');
      }
    }
  } catch (err) {
    setStatus(String(err?.message ?? err));
  }
});

// Dropdown changes persist immediately, without touching the token.
sourceEl.addEventListener('change', () => void saveSettings());
targetEl.addEventListener('change', () => void saveSettings());
captionModeEl.addEventListener('change', () => {
  // Remember that the user chose this mode so the poll cannot revert it.
  captionModeDirty = true;
  void saveSettings(true);
});

// Reflect auth synced from the web app or Google sign-in popup immediately.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes.apiUrl) {
    apiUrl = resolveApiUrl(changes.apiUrl.newValue);
  }
  if (changes.email) {
    savedEmail = changes.email.newValue || '';
  }
  if (changes.captionMode) {
    const next = changes.captionMode.newValue;
    if (!captionModeDirty && MODES.includes(next)) captionModeEl.value = next;
  }
  if (changes.token) {
    token = changes.token.newValue || '';
    renderAuthUi();
    if (token) {
      setStatus('Signed in. You can start subtitles now.');
    }
  } else if (changes.email && token) {
    renderAuthUi();
  }
});

loadSettings().then(refreshState);

// Keep the stats live while the popup is open.
statsTimer = window.setInterval(refreshStats, 1000);
window.addEventListener('unload', () => {
  if (statsTimer) window.clearInterval(statsTimer);
});
