# LinguaFlow Browser Extension (MV3)

Bilingual subtitles for **YouTube** (incl. YouTube Music) and **Facebook**
videos, using the LinguaFlow backend you already run.

## How it works — three caption tiers

The service worker picks the cheapest source that can caption the video, so most
YouTube videos cost **zero STT quota**:

| Tier | Source | Cost | Trigger |
| --- | --- | --- | --- |
| **1. YouTube CC** | Existing `timedtext` captions, fetched same-origin by the content script | 0 STT requests (`Chunks sent = 0`) | Manual CC always; auto-CC when `mode !== 'music'` and it passes the `[Music]`-placeholder gate |
| **2. LRCLIB lyrics** | Synced `.lrc` lyrics from `lrclib.net` | 0 STT requests | `music` mode, or `auto` on a `Music`-category video; skipped in `speech` mode |
| **3. Live STT** | `chrome.tabCapture` → offscreen → `/realtime` (Deepgram/Whisper) | STT quota | Facebook, or YouTube with no usable CC/lyrics |

```
YouTube tab ── probe player metadata (MAIN-world caption-probe.js)
              ├─ Tier 1: LF_FETCH_YT_CAPTION (same-origin timedtext?fmt=json3)
              ├─ Tier 2: lrclib.net /api/get then /api/search  (±5 s duration + title/artist overlap)
              └─ Tier 3: chrome.tabCapture → offscreen (MediaRecorder 6 s chunks / PCM)
                          → service worker (Socket.IO) → POST /meetings/tab-sessions
                          → /realtime transcripts → content-script overlay
Tier 1 & Tier 2 translate via POST /api/v1/translation/lines and stream
LF_SYNCED_CUES → LF_SYNCED_PATCH to the overlay, synced to video.currentTime.
```

Tier 1 and Tier 2 **never** start a `TAB` meeting, `/realtime` socket,
`tabCapture`, or the offscreen document — they only call the translation
endpoint. They are torn down and re-evaluated when YouTube does an SPA
navigation (`yt-navigate-finish` / `popstate`) that changes the `v=` param.

### `mode` (Caption Mode)

The popup persists `captionMode` (`auto` | `speech` | `music`, default `auto`)
in `chrome.storage.local`; the service worker reads it on Start:

- **Auto** — YouTube CC first, LRCLIB on Music-category videos, `asr` CC only if
  the lyrics miss, else Live STT.
- **Speech** — YouTube CC only, never LRCLIB, else Live STT.
- **Music** — LRCLIB first, never `asr` CC, else Live STT with a vocal bandpass
  filter and relaxed Deepgram endpointing (`Live STT · Music`).

`mode` is forwarded to the offscreen recorder (`START_STREAMING` /
`START_RECORDING`) and to the backend (`meeting:stream-start`).

## Messages (service worker ↔ popup / content / offscreen)

| Message | Direction | Purpose |
| --- | --- | --- |
| `START_SESSION` / `STOP_SESSION` | Popup → SW | Start/stop the three-tier pipeline |
| `GET_STATE` | Popup → SW | Stats + `activeSource` (`Ready`/`YouTube CC`/`Synced Lyrics`/`Live STT`/`Live STT · Music`) and `activeMode` |
| `LF_GET_PAGE_METADATA` | SW → Content | Ask for `{ videoId, playerResponse }` |
| `LF_PAGE_METADATA` | Content → SW | Proactive/asked player response (probe) |
| `LF_FETCH_YT_CAPTION` | SW → Content | Same-origin `timedtext?fmt=json3` fetch (`.youtube.com` only) |
| `LF_SYNCED_CUES` | SW → Content | Enter synced timeline mode (`source: 'youtube-cc' \| 'lrclib'`) |
| `LF_SYNCED_PATCH` | SW → Content | Progressive translation window `{ index, translatedText }` |
| `LF_GET_VIDEO_TIME` | SW → Content | `video.currentTime` for chunk timestamps / windowing |
| `LF_PAGE_NAVIGATED` | Content → SW | SPA `v=` change → tear down and re-evaluate |
| `START_STREAMING` / `START_RECORDING` | SW → Offscreen | Start Tier 3 capture, carrying `mode` |
| `LF_TRANSCRIPT` / `LF_STATUS` / `LF_ERROR` | SW → Content | Live-STT overlay events |

## Backend requirements

- `POST /api/v1/auth/extension-token` (email/password → 30-day token;
  override with `JWT_EXTENSION_EXPIRES_IN`)
- `POST /api/v1/translation/lines` (Tier 1/Tier 2 batch translation; requires
  the extension token, rate-limited)
- `POST /api/v1/meetings/tab-sessions` (Tier 3 `TAB` session only)
- Socket.IO namespace `/realtime` (Tier 3 only)
- CORS: the extension's requests are same-origin-free (no Origin header sent by
  the service worker fetch), so the current CORS config works. If you ever add
  Origin checks, allow `chrome-extension://<id>`.
- Client-side fetches: the content script fetches YouTube `timedtext`
  same-origin; the service worker fetches `lrclib.net` (5 s timeout). The
  backend never proxies either.

## Load unpacked (no store, no $5 fee)

1. Start the backend: `cd backend; pnpm start:dev`
2. In Chrome/Edge go to `chrome://extensions`
3. Enable **Developer mode** (top right)
4. Click **Load unpacked** → select this `frontend/extension` folder
5. Open a YouTube video, click the extension icon
6. Set **Backend URL** (default `http://localhost:3000`), sign in with your
   LinguaFlow email/password, pick languages + Mode, click **Start subtitles**

## File map

| File | Role |
| --- | --- |
| `manifest.json` | MV3 manifest (permissions, host matches incl. `music.youtube.com`, web-accessible `caption-probe.js`) |
| `service-worker.js` | Tier dispatch, progressive translation, cache, `/realtime` bridge |
| `caption-probe.js` | MAIN-world player-metadata probe (no `chrome.*`); posts `player-response` |
| `content-script.js` | Overlay renderer, same-origin `timedtext` fetch, SPA-nav teardown |
| `popup.html` / `popup.js` | Popup UI (Mode/Source, stats, auth) |
| `offscreen.html` / `offscreen.js` | Tier 3 recorder + PCM streamer (MediaRecorder / AudioWorklet) |
| `pcm-processor.js` | 16 kHz linear16 AudioWorklet for the Deepgram path |
| `auth-sync-content.js` | Bridging the web app's auth into extension storage |
| `lib/lrc-parser.js` | `.lrc` parser (multi-tag, `[offset]`, enhanced tags, empty-tag endMs) |
| `lib/yt-captions.js` | Track selection, `json3` parsing, ASR quality gate, skip-LLM check |
| `lib/title-sanitizer.js` | Title/artist cleanup + LRCLIB duration/overlap match helpers |

## Cost & quota monitoring

The popup shows live usage while captions run:

| Field | Meaning |
| --- | --- |
| **Source** | Active tier: `Ready`, `YouTube CC`, `Synced Lyrics`, `Live STT`, `Live STT · Music`. |
| **Requests / min** | Audio chunks sent in the last 60s (sliding window). Turns red above 30. |
| **This session (audio)** | Minutes of audio sent since you pressed Start. |
| **All time (audio)** | Total minutes sent by this browser (persisted across restarts). |
| **Chunks sent** | Total chunks sent (all sessions). Tier 1/Tier 2 keep this at 0. |
| **Errors** | Number of backend error events, plus the last (sanitized) error message. |

Press **Reset** to clear the counters.

## Display behaviour (Tier 3, read this)

Live STT + translation take a few seconds, so captions **cannot** be perfectly
in sync with the video. Instead of flashing a line for 1 second (unreadable) the
overlay:

- shows a **live source line** the moment speech is transcribed (before the
  translation finishes),
- shows the **newest translated line** large, and the **previous line dimmed**
  above it so you can still read what was just said,
- keeps each line on screen for 6–15 seconds depending on length,
- keeps a small **"● LinguaFlow listening / transcribing"** badge while running.

Expect roughly **4–7s latency** after someone speaks (chunk + STT + translation).

Tier 1/Tier 2 instead render the exact cue for `video.currentTime` (100 ms tick),
hold it on pause, and clear it during instrumental breaks.

## Chunking & cost

Tier 3 chunks are 6 seconds (`CHUNK_MS` in `service-worker.js`). Shorter chunks
reduce latency but raise the STT request rate; if you hit a provider's rate
limit, raise `CHUNK_MS` to 8–10s.

## Known limitations

- Chromium only (Firefox would need a separate build).
- DRM video (Netflix etc.) cannot be captured.
- Tier 2 depends on `lrclib.net`; a slow/absent match degrades to Tier 3.
- Facebook occasionally changes DOM; the overlay selector may need updating.
- Tier 3 subtitles come from live audio, so accuracy depends on the STT model.
- Audio (Tier 3 only) is sent to your backend and AI provider — surfacing this
  to users is your responsibility.
