import { useCallback, useEffect, useRef, useState } from 'react';

export type AudioCaptureSource = 'tab' | 'mic';
export type CaptureTransportMode = 'deepgram' | 'chunk';

interface UseAudioCaptureOptions {
  chunkDurationMs?: number;
  onChunk: (chunk: { audioBase64: string; startMs: number; endMs: number }) => void;
  onPcmChunk?: (pcm: ArrayBuffer) => void;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function getPreferredMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

export function useAudioCapture({
  chunkDurationMs = 3000,
  onChunk,
  onPcmChunk,
}: UseAudioCaptureOptions) {
  const [isCapturing, setIsCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [source, setSource] = useState<AudioCaptureSource>('tab');

  const streamRef = useRef<MediaStream | null>(null);
  const audioOnlyStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const timerRef = useRef<number | null>(null);
  const activeRef = useRef(false);
  const startedAtRef = useRef<number>(0);
  const chunkStartMsRef = useRef<number>(0);

  const onChunkRef = useRef(onChunk);
  onChunkRef.current = onChunk;

  const onPcmChunkRef = useRef(onPcmChunk);
  onPcmChunkRef.current = onPcmChunk;

  const stopCapture = useCallback(() => {
    activeRef.current = false;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors during cleanup.
      }
    }
    recorderRef.current = null;

    if (workletNodeRef.current) {
      workletNodeRef.current.port.onmessage = null;
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    audioOnlyStreamRef.current?.getTracks().forEach((track) => track.stop());
    audioOnlyStreamRef.current = null;

    setIsCapturing(false);
  }, []);

  const recordOneCycle = useCallback((audioStream: MediaStream, mimeType: string) => {
    if (!activeRef.current) return;

    const chunks: Blob[] = [];
    const recorder = mimeType
      ? new MediaRecorder(audioStream, { mimeType })
      : new MediaRecorder(audioStream);

    chunkStartMsRef.current = Date.now() - startedAtRef.current;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onstop = () => {
      const endMs = Date.now() - startedAtRef.current;
      const startMs = chunkStartMsRef.current;
      if (chunks.length > 0) {
        const blob = new Blob(chunks, {
          type: mimeType || 'audio/webm',
        });
        if (blob.size > 512) {
          void blobToBase64(blob).then((audioBase64) => {
            onChunkRef.current({ audioBase64, startMs, endMs });
          });
        }
      }
    };

    recorderRef.current = recorder;
    recorder.start();
  }, []);

  const startCapture = useCallback(
    async (
      selectedSource: AudioCaptureSource,
      mode: CaptureTransportMode = 'chunk',
    ) => {
      setCaptureError(null);
      setSource(selectedSource);

      if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
        setCaptureError('Your browser does not support media capture APIs.');
        return false;
      }

      try {
        let rawStream: MediaStream;
        if (selectedSource === 'tab') {
          rawStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
          });
        } else {
          rawStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
            },
          });
        }

        const audioTracks = rawStream.getAudioTracks();
        if (audioTracks.length === 0) {
          rawStream.getTracks().forEach((track) => track.stop());
          setCaptureError(
            selectedSource === 'tab'
              ? 'No audio track was shared. When choosing a browser tab, make sure "Share tab audio" is checked.'
              : 'No microphone audio track was detected.',
          );
          return false;
        }

        const audioStream = new MediaStream(audioTracks);
        streamRef.current = rawStream;
        audioOnlyStreamRef.current = audioStream;

        rawStream.getTracks().forEach((track) => {
          track.onended = () => {
            stopCapture();
          };
        });

        activeRef.current = true;
        startedAtRef.current = Date.now();
        setIsCapturing(true);

        if (
          mode === 'deepgram' &&
          onPcmChunkRef.current &&
          typeof AudioContext !== 'undefined' &&
          typeof AudioWorkletNode !== 'undefined'
        ) {
          const ctx = new AudioContext();
          audioCtxRef.current = ctx;
          await ctx.audioWorklet.addModule('/pcm-processor.js');
          if (!activeRef.current) return false;

          const sourceNode = ctx.createMediaStreamSource(audioStream);
          const workletNode = new AudioWorkletNode(ctx, 'pcm-16k-processor');
          workletNodeRef.current = workletNode;

          // Keep audio graph ticking silently without echoing audio back to speakers.
          const silentGain = ctx.createGain();
          silentGain.gain.value = 0;

          workletNode.port.onmessage = (event) => {
            if (activeRef.current && event.data instanceof ArrayBuffer) {
              onPcmChunkRef.current?.(event.data);
            }
          };

          sourceNode.connect(workletNode);
          workletNode.connect(silentGain);
          silentGain.connect(ctx.destination);
          await ctx.resume().catch(() => {});
          return true;
        }

        const mimeType = getPreferredMimeType();
        recordOneCycle(audioStream, mimeType);
        timerRef.current = window.setInterval(() => {
          if (!activeRef.current) return;
          if (recorderRef.current && recorderRef.current.state === 'recording') {
            recorderRef.current.stop();
          }
          recordOneCycle(audioStream, mimeType);
        }, chunkDurationMs);

        return true;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Audio capture permission was denied or cancelled.';
        setCaptureError(message);
        stopCapture();
        return false;
      }
    },
    [chunkDurationMs, recordOneCycle, stopCapture],
  );

  useEffect(() => {
    return () => {
      stopCapture();
    };
  }, [stopCapture]);

  return {
    isCapturing,
    source,
    captureError,
    startCapture,
    stopCapture,
  };
}
