/**
 * MAIN-world caption probe.
 *
 * Injected as a `<script src=chrome.runtime.getURL('caption-probe.js')>` tag by
 * the isolated-world content script so it can read the page's player response
 * (the `movie_player` element's `getPlayerResponse()` is only reachable from the
 * page's own JS context). It uses no `chrome.*` API and never logs video data.
 *
 * Contract with `content-script.js`:
 *  - post `{ __linguaflow: 'player-response', playerResponse }` on load and
 *    whenever a `{ __linguaflow: 'request-player-response' }` message arrives.
 */
(function () {
  'use strict';

  function getPlayerResponse() {
    try {
      var player = document.getElementById('movie_player');
      if (player && typeof player.getPlayerResponse === 'function') {
        var response = player.getPlayerResponse();
        if (response && typeof response === 'object') return response;
      }
    } catch (err) {
      /* fall through to the global */
    }
    return window.ytInitialPlayerResponse || null;
  }

  function postPlayerResponse() {
    var playerResponse = getPlayerResponse();
    if (!playerResponse) return;
    try {
      window.postMessage(
        { __linguaflow: 'player-response', playerResponse: playerResponse },
        location.origin,
      );
    } catch (err) {
      /* posting is best-effort; the DOM fallback in the content script covers us */
    }
  }

  window.addEventListener('message', function (event) {
    if (event.source !== window) return;
    var data = event.data;
    if (!data || data.__linguaflow !== 'request-player-response') return;
    postPlayerResponse();
  });

  postPlayerResponse();
})();
