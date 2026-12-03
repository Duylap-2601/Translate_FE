# LinguaFlow Browser Extension (MV3)

Live bilingual subtitles for **YouTube** and **Facebook** videos, using the
LinguaFlow backend you already run.

## How it works

```
tab audio (chrome.tabCapture)
  → offscreen document (MediaRecorder, 8s chunks)
  → service worker (Socket.IO) → POST /meetings/tab-sessions + audio chunks
  → backend: STT → translate → transcript:partial / transcript:final
  → content script overlay synced to video.currentTime
```

It reuses the exact backend pipeline as the Meeting Assistant; the only new
concept is a `TAB` session type.

## Load unpacked (no store, no $5 fee)

1. Start the backend: `cd backend; pnpm start:dev`
2. In Chrome/Edge go to `chrome://extensions`
3. Enable **Developer mode** (top right)
4. Click **Load unpacked** → select this `frontend/extension` folder
5. Open a YouTube video, click the extension icon
6. Set **Backend URL** (default `http://localhost:3000`), sign in with your
   LinguaFlow email/password, pick languages, click **Start subtitles**

## Backend requirements

- `POST /api/v1/auth/extension-token` (email/password → 30-day token;
  override with `JWT_EXTENSION_EXPIRES_IN`)
- `POST /api/v1/meetings/tab-sessions` (creates a `TAB` session)
- Socket.IO namespace `/realtime` (same events as meetings)
- CORS: the extension's requests are same-origin-free (no Origin header sent by
  the service worker fetch), so the current CORS config works. If you ever add
  Origin checks, allow `chrome-extension://<id>`.

## Cost & quota monitoring

The popup shows live usage while captions run:

| Field | Meaning |
| --- | --- |
| **Requests / min** | Audio chunks sent in the last 60s (sliding window). Turns red above 30. |
| **This session (audio)** | Minutes of audio sent since you pressed Start. |
| **All time (audio)** | Total minutes sent by this browser (persisted across restarts). |
| **Chunks sent** | Total chunks sent (all sessions). |
| **Errors** | Number of backend error events, plus the last error message. |

Press **Reset** to clear the counters. This is the number to watch against your
AI provider's documented rate limits (they change, so check their docs; the
extension only measures, it does not know the provider's limits).

## Display behaviour (read this)

STT + translation take a few seconds, so captions **cannot** be perfectly in
sync with the video. Instead of flashing a line for 1 second (unreadable) the
overlay:

- shows a **live source line** the moment speech is transcribed (before the
  translation finishes),
- shows the **newest translated line** large, and the **previous line dimmed**
  above it so you can still read what was just said,
- keeps each line on screen for 6–15 seconds depending on length,
- keeps a small **"● LinguaFlow listening / transcribing"** badge while running
  so you always know it is live.

Expect roughly **4–7s latency** after someone speaks (4s chunk + STT +
translation).

## Chunking & cost

Chunks are 4 seconds (`CHUNK_MS` in `service-worker.js`). Shorter chunks reduce
latency but raise the STT request rate (~15/min at 4s). If you hit a provider's
rate limit, raise `CHUNK_MS` to 6–8s; captions stay readable thanks to the
hold-time behaviour above.

## Known limitations

- Chromium only (Firefox would need a separate build).
- DRM video (Netflix etc.) cannot be captured.
- Facebook occasionally changes DOM; the overlay selector may need updating.
- Subtitles are generated from live audio, so accuracy depends on the STT model.
- Audio is sent to your backend and AI provider — surfacing this to users is
  your responsibility.
