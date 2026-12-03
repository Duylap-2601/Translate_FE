import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { getRealtimeSocket } from '@/lib/socket-client';
import type {
  MeetingStatus,
  RealtimeErrorPayload,
  RealtimeMeetingStatusPayload,
  RealtimeTranscriptFinalPayload,
  RealtimeTranscriptInterimPayload,
  RealtimeTranscriptPartialPayload,
  RealtimeTranslationDeltaPayload,
  TranscriptSegment,
} from '@/types/api';

interface UseMeetingSocketOptions {
  meetingId: string | undefined;
  onFinalSegment: (segment: TranscriptSegment) => void;
  onStatusChange: (status: MeetingStatus) => void;
}

export interface LivePartial {
  chunkId: string;
  sourceText: string;
  translatedText?: string;
  segments?: Array<{
    sourceText: string;
    startMs: number;
    endMs: number;
  }>;
  startMs: number | null;
  endMs: number | null;
}

export function useMeetingSocket({
  meetingId,
  onFinalSegment,
  onStatusChange,
}: UseMeetingSocketOptions) {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [joined, setJoined] = useState(false);
  const [streamMode, setStreamMode] = useState<'deepgram' | 'chunk' | null>(null);
  const [isTranscribingPartial, setIsTranscribingPartial] = useState(false);
  const [livePartials, setLivePartials] = useState<LivePartial[]>([]);
  const [socketError, setSocketError] = useState<string | null>(null);

  const onFinalRef = useRef(onFinalSegment);
  onFinalRef.current = onFinalSegment;

  const onStatusRef = useRef(onStatusChange);
  onStatusRef.current = onStatusChange;

  useEffect(() => {
    if (!meetingId) return;

    const socket = getRealtimeSocket();
    socketRef.current = socket;

    const handleConnect = () => {
      setConnected(true);
      setSocketError(null);
      socket.emit('meeting:join', { meetingId });
    };

    const handleDisconnect = () => {
      setConnected(false);
      setJoined(false);
    };

    const handleJoined = (payload: { meetingId: string }) => {
      if (payload.meetingId === meetingId) {
        setJoined(true);
      }
    };

    const handlePartial = (payload: RealtimeTranscriptPartialPayload) => {
      if (payload.meetingId !== meetingId) return;
      setLivePartials((prev) => {
        const next = prev.filter((item) => item.chunkId !== payload.chunkId);
        next.push({
          chunkId: payload.chunkId,
          sourceText: payload.sourceText,
          segments: payload.segments,
          startMs: payload.startMs,
          endMs: payload.endMs,
        });
        return next;
      });
    };

    const handleInterim = (payload: RealtimeTranscriptInterimPayload) => {
      if (payload.meetingId !== meetingId) return;
      setLivePartials((prev) => {
        const existing = prev.find((item) => item.chunkId === payload.chunkId);
        const next = prev.filter((item) => item.chunkId !== payload.chunkId);
        next.push({
          chunkId: payload.chunkId,
          sourceText: payload.sourceText,
          translatedText: existing?.translatedText,
          startMs: payload.startMs,
          endMs: payload.endMs,
        });
        return next;
      });
    };

    const handleTranslationDelta = (payload: RealtimeTranslationDeltaPayload) => {
      if (payload.meetingId !== meetingId) return;
      setLivePartials((prev) =>
        prev.map((item) =>
          item.chunkId === payload.chunkId
            ? { ...item, translatedText: payload.translatedText }
            : item,
        ),
      );
    };

    const handleSilence = (payload: { meetingId: string; chunkId: string }) => {
      if (payload.meetingId !== meetingId) return;
      setLivePartials((prev) =>
        prev.filter((item) => item.chunkId !== payload.chunkId),
      );
    };

    const handleFinal = (payload: RealtimeTranscriptFinalPayload) => {
      if (payload.meetingId !== meetingId) return;
      const dropKey = payload.utteranceId ?? payload.chunkId;
      setLivePartials((prev) =>
        dropKey ? prev.filter((item) => item.chunkId !== dropKey) : [],
      );
      onFinalRef.current({
        id: payload.id,
        meetingId: payload.meetingId,
        speakerId: null,
        sourceText: payload.sourceText,
        translatedText: payload.translatedText,
        startMs: payload.startMs,
        endMs: payload.endMs,
        status: 'FINAL',
      });
    };

    const handleStatus = (payload: RealtimeMeetingStatusPayload) => {
      onStatusRef.current(payload.status);
    };

    const handleError = (payload: RealtimeErrorPayload) => {
      setIsTranscribingPartial(false);
      setSocketError(payload.message || 'Realtime connection error');
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('meeting:joined', handleJoined);
    socket.on('transcript:partial', handlePartial);
    socket.on('transcript:interim', handleInterim);
    socket.on('transcript:translation-delta', handleTranslationDelta);
    socket.on('transcript:silence', handleSilence);
    socket.on('transcript:final', handleFinal);
    socket.on('meeting:status', handleStatus);
    socket.on('meeting:error', handleError);

    if (!socket.connected) {
      socket.connect();
    } else {
      handleConnect();
    }

    return () => {
      if (socket.connected) {
        socket.emit('meeting:stream-stop');
        socket.emit('meeting:leave', { meetingId });
      }
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('meeting:joined', handleJoined);
      socket.off('transcript:partial', handlePartial);
      socket.off('transcript:interim', handleInterim);
      socket.off('transcript:translation-delta', handleTranslationDelta);
      socket.off('transcript:silence', handleSilence);
      socket.off('transcript:final', handleFinal);
      socket.off('meeting:status', handleStatus);
      socket.off('meeting:error', handleError);
    };
  }, [meetingId]);

  useEffect(() => {
    setIsTranscribingPartial(livePartials.length > 0);
  }, [livePartials.length]);

  const startStream = useCallback(
    (baseOffsetMs = 0): Promise<'deepgram' | 'chunk'> => {
      const socket = socketRef.current;
      if (!meetingId || !socket?.connected) {
        setStreamMode('chunk');
        return Promise.resolve('chunk');
      }

      return new Promise<'deepgram' | 'chunk'>((resolve) => {
        let settled = false;
        const cleanup = () => {
          socket.off('meeting:stream-ready', onReady);
          socket.off('meeting:stream-unavailable', onUnavailable);
          window.clearTimeout(timer);
        };

        const onReady = (payload: { meetingId: string; mode: 'deepgram' }) => {
          if (settled || payload.meetingId !== meetingId) return;
          settled = true;
          cleanup();
          setStreamMode('deepgram');
          resolve('deepgram');
        };

        const onUnavailable = (payload: { meetingId: string }) => {
          if (settled || payload.meetingId !== meetingId) return;
          settled = true;
          cleanup();
          setStreamMode('chunk');
          resolve('chunk');
        };

        const timer = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          setStreamMode('chunk');
          resolve('chunk');
        }, 1500);

        socket.on('meeting:stream-ready', onReady);
        socket.on('meeting:stream-unavailable', onUnavailable);
        socket.emit('meeting:stream-start', { meetingId, baseOffsetMs });
      });
    },
    [meetingId],
  );

  const stopStream = useCallback(() => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('meeting:stream-stop');
    }
    setStreamMode(null);
    setLivePartials([]);
  }, []);

  const sendPcmChunk = useCallback(
    (pcm: ArrayBuffer) => {
      if (!meetingId || !socketRef.current?.connected) return false;
      socketRef.current.emit('meeting:pcm-chunk', { meetingId, pcm });
      return true;
    },
    [meetingId],
  );

  const sendAudioChunk = useCallback(
    (payload: { audioBase64: string; startMs: number; endMs: number }) => {
      if (!meetingId || !socketRef.current?.connected) return false;
      socketRef.current.emit('meeting:audio-chunk', {
        meetingId,
        ...payload,
      });
      return true;
    },
    [meetingId],
  );

  return {
    connected,
    joined,
    streamMode,
    isTranscribingPartial,
    livePartials,
    socketError,
    clearSocketError: () => setSocketError(null),
    startStream,
    stopStream,
    sendPcmChunk,
    sendAudioChunk,
  };
}
