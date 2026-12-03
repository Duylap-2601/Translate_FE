/**
 * Content script injected on the LinguaFlow web app to mirror web sign-in
 * and sign-out events directly into the extension's chrome.storage.local.
 */
window.addEventListener('message', (event) => {
  if (event.source !== window || event.origin !== window.location.origin) {
    return;
  }

  const data = event.data;
  if (!data || data.source !== 'linguaflow-web') {
    return;
  }

  if (data.type === 'LF_WEB_AUTH_SYNC' && typeof data.token === 'string' && data.token) {
    chrome.runtime
      .sendMessage({
        type: 'SYNC_WEB_AUTH',
        token: data.token,
        email: typeof data.email === 'string' ? data.email : '',
        apiUrl: typeof data.apiUrl === 'string' ? data.apiUrl : '',
      })
      .catch(() => {});
    return;
  }

  if (data.type === 'LF_WEB_AUTH_CLEAR') {
    chrome.runtime.sendMessage({ type: 'CLEAR_WEB_AUTH' }).catch(() => {});
  }
});

// Ask the already-open web app to broadcast its current session if signed in.
window.postMessage(
  {
    source: 'linguaflow-extension',
    type: 'LF_EXTENSION_REQUEST_SYNC',
  },
  window.location.origin,
);
