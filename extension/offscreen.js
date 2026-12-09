/**
 * Offscreen document: the only place in MV3 that can run MediaRecorder.
 *
 * Records the captured tab audio and splits it into chunks. Includes a simple
 * energy-based voice activity detector (VAD): silent chunks are dropped so we
 * do not pay for (or wait on) speech-to-text for silence. Speaking triggers a
 * shorter effective chunk, which lowers caption latency.
 */

let recorder = null;
let activeStream = null;
let chunkTimer = null;
let playbackEl = null;
let audioCtx = null;
let analyser = null;
let rmsTimer = null;
let workletNode = null;
let streamAudioCtx = null;
let diagTimer = null;
// Music Mode (D-003 / BR-009): bandpass nodes that filter only the STT feed.
// `playbackEl` always keeps the raw captured stream, so the user still hears
// unfiltered audio.
let bandpassNode = null;
let filterDest = null;
let filterCtx = null;

// Speech detection tuning.
const SILENCE_RMS = 0.006; // below this the chunk is treated as silence
const MAX_CHUNK_MS = 6000; // hard cap even while someone keeps talking
const MIN_SPEECH_MS = 300; // ignore blips shorter than this

let chunkPeakRms = 0;
let chunkSpeechMs = 0;
let chunkStartedAtMs = 0;
// The analyser writes into the *current* chunk's counters. Each recorder gets
// its own object so onstop() reads the values that belonged to its own chunk
// (stop() is async, so a shared global would be reset by the next chunk first).
let activeChunk = null;
// If the VAD wrongly suppresses several chunks in a row, stop trusting it and
// send everything. Captions working is more important than saving a little
// quota on silence.
let consecutiveSuppressed = 0;
const MAX_SUPPRESSED_BEFORE_BYPASS = 2;

function stopEverything() {
  if (chunkTimer) {
    clearInterval(chunkTimer);
    chunkTimer = null;
  }
  if (rmsTimer) {
    clearInterval(rmsTimer);
    rmsTimer = null;
  }
  if (diagTimer) {
    clearInterval(diagTimer);
    diagTimer = null;
  }
  if (workletNode) {
    workletNode.port.onmessage = null;
    workletNode.disconnect();
    workletNode = null;
  }
  if (bandpassNode) {
    try {
      bandpassNode.disconnect();
    } catch {
      /* ignore */
    }
    bandpassNode = null;
  }
  if (filterDest) {
    try {
      filterDest.disconnect();
    } catch {
      /* ignore */
    }
    filterDest = null;
  }
  if (filterCtx) {
    filterCtx.close().catch(() => {});
    filterCtx = null;
  }
  if (streamAudioCtx) {
    streamAudioCtx.close().catch(() => {});
    streamAudioCtx = null;
  }
  if (recorder && recorder.state !== 'inactive') {
    try {
      recorder.stop();
    } catch {
      /* ignore */
    }
  }
  recorder = null;
  if (playbackEl) {
    playbackEl.pause();
    playbackEl.srcObject = null;
    playbackEl = null;
  }
  if (audioCtx) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
  }
  analyser = null;
  activeStream?.getTracks().forEach((t) => t.stop());
  activeStream = null;
}

function pickMimeType() {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

async function toBase64(blob) {
  const buffer = await blob.arrayBuffer();
  return arrayBufferToBase64(buffer);
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

/** Attach an analyser so we can measure loudness while recording. */
function attachAnalyser(stream) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  audioCtx = new Ctx();
  const source = audioCtx.createMediaStreamSource(stream);
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);

  // An offscreen document often starts the context suspended (autoplay
  // policy). While suspended the analyser returns all-128 samples, which would
  // look like permanent silence and block every chunk. Resume it.
  void audioCtx.resume().catch(() => {});

  const buffer = new Uint8Array(analyser.fftSize);
  rmsTimer = setInterval(() => {
    if (!analyser) return;
    analyser.getByteTimeDomainData(buffer);
    let sum = 0;
    for (let i = 0; i < buffer.length; i += 1) {
      const v = (buffer[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / buffer.length);
    // Feed whichever chunk is currently recording.
    if (activeChunk) {
      if (rms > activeChunk.peakRms) activeChunk.peakRms = rms;
      if (rms > SILENCE_RMS) activeChunk.speechMs += 100;
    }
    if (rms > chunkPeakRms) chunkPeakRms = rms;
    if (rms > SILENCE_RMS) chunkSpeechMs += 100;
  }, 100);
}

/** True only when the analyser is actually producing live data. */
function vadIsLive() {
  return Boolean(
    analyser && audioCtx && audioCtx.state === 'running',
  );
}

function startRecording(streamId, chunkMs, startedAt, mode) {
  stopEverything();

  const stream = navigator.mediaDevices.getUserMedia({
    audio: {
      // Chrome-specific constraint object for tab capture.
      mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId },
    },
  });

  return stream.then((s) => {
    activeStream = s;
    const mimeType = pickMimeType();

    // chrome.tabCapture mutes the original tab once we capture its audio.
    // Play the captured stream back through an <audio> element so the user
    // keeps hearing the video while we record it.
    try {
      playbackEl = new Audio();
      playbackEl.srcObject = s;
      playbackEl.muted = false;
      playbackEl.volume = 1;
      void playbackEl.play().catch(() => {
        // Autoplay may be blocked until a user gesture.
      });
    } catch {
      /* playback is best-effort */
    }

    try {
      attachAnalyser(s);
    } catch {
      /* VAD is best-effort; fall back to sending all chunks */
    }

    // Music Mode (D-003 / BR-009): filter the audio that reaches the STT
    // branch only. A bandpass helps STT isolate vocals over instrumental
    // beats; playbackEl above keeps the raw stream so the user hears the
    // music unfiltered.
    let sttStream = s;
    if (mode === 'music') {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        filterCtx = new Ctx();
        const filterSource = filterCtx.createMediaStreamSource(s);
        bandpassNode = filterCtx.createBiquadFilter();
        bandpassNode.type = 'bandpass';
        bandpassNode.frequency.value = 1100;
        bandpassNode.Q.value = 0.55;
        filterDest = filterCtx.createMediaStreamDestination();
        filterSource.connect(bandpassNode);
        bandpassNode.connect(filterDest);
        void filterCtx.resume().catch(() => {});
        sttStream = filterDest.stream;
      } catch {
        // Never lose recording because the filter graph failed; use raw audio.
        sttStream = s;
        bandpassNode = null;
        filterDest = null;
        if (filterCtx) {
          filterCtx.close().catch(() => {});
          filterCtx = null;
        }
      }
    }

    const cycleMs = Math.min(chunkMs || MAX_CHUNK_MS, MAX_CHUNK_MS);

    const makeRecorder = () => {
      const chunks = [];
      // Per-chunk counters captured by this recorder's own onstop closure.
      const chunk = { peakRms: 0, speechMs: 0, startedAtMs: Date.now() };
      activeChunk = chunk;
      chunkStartedAtMs = chunk.startedAtMs;
      chunkPeakRms = 0;
      chunkSpeechMs = 0;

      const candidate = mimeType
        ? new MediaRecorder(sttStream, { mimeType })
        : new MediaRecorder(sttStream);
      recorder = candidate;

      candidate.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      candidate.onstop = async () => {
        // Detach so analyser ticks between stop() and the next recorder do not
        // mutate this chunk's counters.
        if (activeChunk === chunk) activeChunk = null;

        const endMs = Date.now() - startedAt;
        if (chunks.length === 0) return;

        const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
        if (blob.size <= 512) return;

        // Use THIS chunk's counters (not the shared globals, which the next
        // chunk may already have reset). Only drop when VAD is proven live and
        // the whole chunk was silent; otherwise always send.
        const vadLive = vadIsLive();
        const isSilent =
          vadLive && chunk.peakRms <= SILENCE_RMS && chunk.speechMs < MIN_SPEECH_MS;

        // Suppress at most N silent chunks in a row, then send regardless so a
        // miscalibrated VAD can never silence captions completely.
        if (isSilent && consecutiveSuppressed < MAX_SUPPRESSED_BEFORE_BYPASS) {
          consecutiveSuppressed += 1;
          return;
        }
        consecutiveSuppressed = 0;

        const audioBase64 = await toBase64(blob);
        chrome.runtime.sendMessage({
          target: 'background',
          type: 'OFFSCREEN_CHUNK',
          audioBase64,
          endMs,
          speechMs: chunk.speechMs,
          vadLive,
          peakRms: chunk.peakRms,
        });
      };
      candidate.start();
    };

    makeRecorder();

    // Cut early when the speaker stops (short silence) to reduce latency;
    // otherwise fall back to the hard cap. Never cut early based on a VAD that
    // is not actually running.
    chunkTimer = setInterval(() => {
      const elapsed = Date.now() - chunkStartedAtMs;
      const vadLive = vadIsLive();
      const quietNow = vadLive && chunkPeakRms <= SILENCE_RMS;
      const spokenThenPaused =
        vadLive && chunkSpeechMs >= MIN_SPEECH_MS && quietNow && elapsed >= 800;
      const hardCap = elapsed >= cycleMs;

      if (spokenThenPaused || hardCap) {
        if (recorder && recorder.state === 'recording') {
          recorder.stop();
        }
        makeRecorder();
      }
    }, 200);

    // Periodic diagnostic so the popup can show whether audio is being
    // captured at all (helps debug "always listening").
    diagTimer = setInterval(() => {
      chrome.runtime
        .sendMessage({
          target: 'background',
          type: 'OFFSCREEN_DIAG',
          vadState: audioCtx?.state ?? 'none',
          peakRms: chunkPeakRms,
          speechMs: chunkSpeechMs,
        })
        .catch(() => {});
    }, 2000);

    return true;
  });
}

function startPcmStreaming(streamId, mode) {
  stopEverything();

  const stream = navigator.mediaDevices.getUserMedia({
    audio: {
      mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId },
    },
  });

  return stream.then(async (s) => {
    activeStream = s;

    // Keep the captured tab audible to the user while streaming PCM.
    try {
      playbackEl = new Audio();
      playbackEl.srcObject = s;
      playbackEl.muted = false;
      playbackEl.volume = 1;
      void playbackEl.play().catch(() => {});
    } catch {
      /* playback is best-effort */
    }

    const Ctx = window.AudioContext || window.webkitAudioContext;
    streamAudioCtx = new Ctx();
    await streamAudioCtx.audioWorklet.addModule(
      chrome.runtime.getURL('pcm-processor.js'),
    );

    const source = streamAudioCtx.createMediaStreamSource(s);
    workletNode = new AudioWorkletNode(streamAudioCtx, 'pcm-16k-processor');
    const silentGain = streamAudioCtx.createGain();
    silentGain.gain.value = 0;

    let latestPeak = 0;
    workletNode.port.onmessage = (event) => {
      if (!(event.data instanceof ArrayBuffer)) return;
      const samples = new Int16Array(event.data);
      let peak = 0;
      for (let i = 0; i < samples.length; i += 8) {
        const v = Math.abs(samples[i]) / 32768;
        if (v > peak) peak = v;
      }
      if (peak > latestPeak) latestPeak = peak;

      chrome.runtime
        .sendMessage({
          target: 'background',
          type: 'OFFSCREEN_PCM',
          pcmBase64: arrayBufferToBase64(event.data),
        })
        .catch(() => {});
    };

    if (mode === 'music') {
      // Music Mode (D-003 / BR-009): bandpass the STT feed only. playbackEl
      // above still plays the raw captured stream unfiltered.
      bandpassNode = streamAudioCtx.createBiquadFilter();
      bandpassNode.type = 'bandpass';
      bandpassNode.frequency.value = 1100;
      bandpassNode.Q.value = 0.55;
      source.connect(bandpassNode);
      bandpassNode.connect(workletNode);
    } else {
      source.connect(workletNode);
    }
    workletNode.connect(silentGain);
    silentGain.connect(streamAudioCtx.destination);
    await streamAudioCtx.resume().catch(() => {});

    diagTimer = setInterval(() => {
      chrome.runtime
        .sendMessage({
          target: 'background',
          type: 'OFFSCREEN_DIAG',
          vadState: streamAudioCtx?.state ?? 'none',
          peakRms: latestPeak,
          speechMs: latestPeak > SILENCE_RMS ? 1000 : 0,
        })
        .catch(() => {});
      latestPeak = 0;
    }, 2000);

    return true;
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.target !== 'offscreen') return;

  if (message.type === 'START_STREAMING') {
    startPcmStreaming(message.streamId, message.mode)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message ?? err) }));
    return true;
  }

  if (message.type === 'START_RECORDING') {
    startRecording(
      message.streamId,
      message.chunkMs ?? MAX_CHUNK_MS,
      message.startedAt ?? Date.now(),
      message.mode,
    )
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message ?? err) }));
    return true;
  }

  if (message.type === 'STOP_RECORDING') {
    stopEverything();
    sendResponse({ ok: true });
    return true;
  }
});
