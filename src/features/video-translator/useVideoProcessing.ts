import { useEffect, useRef, useState } from 'react';
import { getRealtimeSocket } from '@/lib/socket-client';
import type { RealtimeProcessingProgressPayload, VideoDetail } from '@/types/api';

export interface UseVideoProcessingOptions {
  videoId: string | undefined;
  enabled: boolean;
  onProgress: (payload: RealtimeProcessingProgressPayload) => void;
}

/**
 * Subscribes to `processing:progress` for one video room.
 *
 * The shared realtime socket is never disconnected here; cleanup leaves the
 * room and removes only this hook's listeners. Polling stays the caller's
 * responsibility (BR-011).
 */
export function useVideoProcessing({
  videoId,
  enabled,
  onProgress,
}: UseVideoProcessingOptions): { connected: boolean } {
  const [connected, setConnected] = useState(false);

  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;

  useEffect(() => {
    if (!videoId || !enabled) return;

    const socket = getRealtimeSocket();
    const currentVideoId = videoId;

    const handleConnect = () => {
      setConnected(true);
      socket.emit('video:join', { videoId: currentVideoId });
    };

    const handleDisconnect = () => {
      setConnected(false);
    };

    const handleProgress = (payload: RealtimeProcessingProgressPayload) => {
      if (payload.resourceId !== currentVideoId) return;
      onProgressRef.current(payload);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('processing:progress', handleProgress);

    if (!socket.connected) {
      socket.connect();
    } else {
      handleConnect();
    }

    return () => {
      if (socket.connected) {
        socket.emit('video:leave', { videoId: currentVideoId });
      }
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('processing:progress', handleProgress);
    };
  }, [videoId, enabled]);

  return { connected };
}

function parsedTimestamp(value: string | null): number | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : timestamp;
}

/**
 * Applies a fetched `VideoDetail` without regressing live progress: while both
 * the previous and next details are pending, a lower incoming `progress` keeps
 * the higher previous value and its stage — unless the incoming snapshot is
 * newer, in which case the server wins (e.g. BR-007 resets a failed attempt
 * back to QUEUED/0). Any terminal status always takes the fresh detail.
 *
 * Freshness comes from `progressUpdatedAt`; missing or invalid timestamps on
 * either side fall back to the value comparison (keep the higher previous).
 */
export function mergeFetchedVideo(
  prev: VideoDetail | null,
  next: VideoDetail,
): VideoDetail {
  if (!prev) return next;

  const prevPending = prev.status === 'QUEUED' || prev.status === 'PROCESSING';
  const nextPending = next.status === 'QUEUED' || next.status === 'PROCESSING';

  if (
    prevPending &&
    nextPending &&
    typeof prev.progress === 'number' &&
    typeof next.progress === 'number' &&
    next.progress < prev.progress
  ) {
    const prevAt = parsedTimestamp(prev.progressUpdatedAt);
    const nextAt = parsedTimestamp(next.progressUpdatedAt);

    if (prevAt !== null && nextAt !== null && nextAt > prevAt) {
      return next;
    }

    return { ...next, progress: prev.progress, stage: prev.stage };
  }

  return next;
}
