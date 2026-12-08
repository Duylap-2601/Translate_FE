import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';

import type { RealtimeProcessingProgressPayload, VideoDetail } from '@/types/api';

const hoisted = vi.hoisted(() => ({ socket: undefined as unknown }));

vi.mock('@/lib/socket-client', () => ({
  getRealtimeSocket: () => hoisted.socket,
}));

import { mergeFetchedVideo, useVideoProcessing } from './useVideoProcessing';

type Handler = (...args: unknown[]) => void;

interface FakeSocket {
  connected: boolean;
  connect: Mock<() => void>;
  disconnect: Mock<() => void>;
  emit: Mock<(event: string, payload?: unknown) => void>;
  on: Mock<(event: string, handler: Handler) => void>;
  off: Mock<(event: string, handler: Handler) => void>;
  trigger: (event: string, ...args: unknown[]) => void;
}

function createFakeSocket(): FakeSocket {
  const listeners = new Map<string, Set<Handler>>();
  const socket: FakeSocket = {
    connected: false,
    connect: vi.fn(),
    disconnect: vi.fn(),
    emit: vi.fn(),
    on: vi.fn((event: string, handler: Handler) => {
      const set = listeners.get(event) ?? new Set<Handler>();
      set.add(handler);
      listeners.set(event, set);
    }),
    off: vi.fn((event: string, handler: Handler) => {
      listeners.get(event)?.delete(handler);
    }),
    trigger(event: string, ...args: unknown[]) {
      for (const handler of listeners.get(event) ?? []) {
        handler(...args);
      }
    },
  };
  return socket;
}

function progressPayload(
  resourceId: string,
): RealtimeProcessingProgressPayload {
  return {
    resourceId,
    jobId: 'job-1',
    progress: 30,
    stage: 'transcribing',
    status: 'PROCESSING',
  };
}

function video(overrides: Partial<VideoDetail>): VideoDetail {
  return {
    id: 'v1',
    userId: 'u1',
    title: 'Lecture',
    durationMs: null,
    fileSize: null,
    sourceLanguage: null,
    targetLanguage: 'vi',
    status: 'PROCESSING',
    errorMessage: null,
    voiceStatus: null,
    voiceAudioKey: null,
    progress: 30,
    stage: 'transcribing',
    jobStatus: 'PROCESSING',
    errorCode: null,
    progressUpdatedAt: null,
    createdAt: '2026-12-08T00:00:00.000Z',
    updatedAt: '2026-12-08T00:00:00.000Z',
    ...overrides,
  };
}

let fake: FakeSocket;

beforeEach(() => {
  fake = createFakeSocket();
  hoisted.socket = fake;
});

describe('useVideoProcessing', () => {
  it('connects and joins the video room', () => {
    const onProgress = vi.fn();
    renderHook(() =>
      useVideoProcessing({ videoId: 'v1', enabled: true, onProgress }),
    );

    expect(fake.connect).toHaveBeenCalledTimes(1);
    expect(fake.emit).not.toHaveBeenCalled();

    fake.connected = true;
    fake.trigger('connect');

    expect(fake.emit).toHaveBeenCalledWith('video:join', { videoId: 'v1' });
  });

  it('joins immediately when the shared socket is already connected', () => {
    fake.connected = true;
    const onProgress = vi.fn();
    renderHook(() =>
      useVideoProcessing({ videoId: 'v1', enabled: true, onProgress }),
    );

    expect(fake.connect).not.toHaveBeenCalled();
    expect(fake.emit).toHaveBeenCalledWith('video:join', { videoId: 'v1' });
  });

  it('re-joins on every reconnect', () => {
    const onProgress = vi.fn();
    renderHook(() =>
      useVideoProcessing({ videoId: 'v1', enabled: true, onProgress }),
    );
    fake.connected = true;
    fake.trigger('connect');
    fake.trigger('disconnect');
    fake.trigger('connect');

    expect(fake.emit.mock.calls.filter(([e]) => e === 'video:join')).toHaveLength(
      2,
    );
  });

  it('applies only events for its own video', () => {
    const onProgress = vi.fn();
    renderHook(() =>
      useVideoProcessing({ videoId: 'v1', enabled: true, onProgress }),
    );

    fake.trigger('processing:progress', progressPayload('other-video'));
    expect(onProgress).not.toHaveBeenCalled();

    const own = progressPayload('v1');
    fake.trigger('processing:progress', own);
    expect(onProgress).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenCalledWith(own);
  });

  it('leaves the room and drops its listener on cleanup without disconnecting', () => {
    const onProgress = vi.fn();
    fake.connected = true;
    const { unmount } = renderHook(() =>
      useVideoProcessing({ videoId: 'v1', enabled: true, onProgress }),
    );

    unmount();

    expect(fake.emit).toHaveBeenCalledWith('video:leave', { videoId: 'v1' });
    expect(fake.disconnect).not.toHaveBeenCalled();

    fake.trigger('processing:progress', progressPayload('v1'));
    expect(onProgress).not.toHaveBeenCalled();
  });

  it('stays idle when disabled', () => {
    const onProgress = vi.fn();
    renderHook(() =>
      useVideoProcessing({ videoId: 'v1', enabled: false, onProgress }),
    );

    expect(fake.connect).not.toHaveBeenCalled();
    expect(fake.on).not.toHaveBeenCalled();
  });
});

describe('mergeFetchedVideo', () => {
  it('returns the fetched detail when progress does not regress', () => {
    const prev = video({ progress: 30, stage: 'transcribing' });
    const next = video({ progress: 60, stage: 'translating' });
    expect(mergeFetchedVideo(prev, next)).toBe(next);
    expect(mergeFetchedVideo(null, next)).toBe(next);
  });

  it('keeps the higher live progress and stage while both details are pending', () => {
    const prev = video({ progress: 60, stage: 'translating' });
    const next = video({ progress: 30, stage: 'transcribing' });
    const merged = mergeFetchedVideo(prev, next);
    expect(merged.progress).toBe(60);
    expect(merged.stage).toBe('translating');
  });

  it('takes a newer snapshot that resets progress lower during a retry', () => {
    const prev = video({
      status: 'PROCESSING',
      progress: 85,
      stage: 'translating',
      progressUpdatedAt: '2026-12-08T00:00:10.000Z',
    });
    const next = video({
      status: 'QUEUED',
      progress: 0,
      stage: 'queued',
      jobStatus: 'QUEUED',
      progressUpdatedAt: '2026-12-08T00:00:20.000Z',
    });
    expect(mergeFetchedVideo(prev, next)).toBe(next);
  });

  it('keeps the higher progress when the incoming snapshot is not newer', () => {
    const prev = video({
      progress: 85,
      stage: 'translating',
      progressUpdatedAt: '2026-12-08T00:00:20.000Z',
    });
    const next = video({
      progress: 40,
      stage: 'transcribing',
      progressUpdatedAt: '2026-12-08T00:00:10.000Z',
    });
    const merged = mergeFetchedVideo(prev, next);
    expect(merged.progress).toBe(85);
    expect(merged.stage).toBe('translating');
  });

  it('falls back to value comparison when timestamps are missing or invalid', () => {
    const prev = video({
      progress: 85,
      stage: 'translating',
      progressUpdatedAt: null,
    });
    const next = video({
      progress: 40,
      stage: 'transcribing',
      progressUpdatedAt: 'not-a-date',
    });
    const merged = mergeFetchedVideo(prev, next);
    expect(merged.progress).toBe(85);
    expect(merged.stage).toBe('translating');
  });

  it('takes the lower value of a retry after FAILED', () => {
    const prev = video({
      status: 'FAILED',
      progress: 0,
      stage: 'failed',
      jobStatus: 'FAILED',
      errorCode: 'STT_FAILED',
    });
    const next = video({
      status: 'QUEUED',
      progress: 0,
      stage: 'queued',
      jobStatus: 'QUEUED',
    });
    expect(mergeFetchedVideo(prev, next)).toBe(next);
  });
});
