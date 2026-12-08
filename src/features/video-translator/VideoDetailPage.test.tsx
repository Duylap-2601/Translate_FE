import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';

import type {
  RealtimeProcessingProgressPayload,
  VideoDetail,
} from '@/types/api';

const hoisted = vi.hoisted(() => ({ socket: undefined as unknown }));

vi.mock('@/lib/socket-client', () => ({
  getRealtimeSocket: () => hoisted.socket,
  disconnectRealtimeSocket: vi.fn(),
}));

vi.mock('./videos.api', () => ({
  getVideo: vi.fn(),
  retryVideoProcessing: vi.fn(),
  getVideoVoiceBlob: vi.fn(),
  generateVideoSummary: vi.fn(),
  generateVideoVoice: vi.fn(),
  getVideoStreamUrl: vi.fn(() => 'blob:stream'),
}));

import { useAuthStore } from '@/stores/auth.store';
import { VideoDetailPage } from './VideoDetailPage';
import { getVideo, retryVideoProcessing } from './videos.api';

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
  return {
    connected: true,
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
}

let socket: FakeSocket;

function video(overrides: Partial<VideoDetail>): VideoDetail {
  return {
    id: 'v1',
    userId: 'u1',
    title: 'Lecture',
    durationMs: 5000,
    fileSize: '1234',
    sourceLanguage: 'en',
    targetLanguage: 'vi',
    status: 'PROCESSING',
    errorMessage: null,
    voiceStatus: null,
    voiceAudioKey: null,
    progress: 10,
    stage: 'extracting_audio',
    jobStatus: 'PROCESSING',
    errorCode: null,
    progressUpdatedAt: '2026-12-08T00:00:00.000Z',
    createdAt: '2026-12-08T00:00:00.000Z',
    updatedAt: '2026-12-08T00:00:00.000Z',
    segments: [],
    summary: null,
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/video-translator/v1']}>
      <Routes>
        <Route path="/video-translator/:videoId" element={<VideoDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Flush the mount-time `getVideo` promise and its state commit. */
async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  socket = createFakeSocket();
  hoisted.socket = socket;
  useAuthStore.setState({
    accessToken: 'test-token',
    refreshToken: 'refresh-token',
    user: null,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('VideoDetailPage processing lifecycle', () => {
  it('polls every 10s while pending and stops after a terminal status', async () => {
    vi.mocked(getVideo).mockResolvedValue(video({}));

    renderPage();
    await settle();
    expect(getVideo).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    // Not the legacy 3 s poll.
    expect(getVideo).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(7000);
    });
    expect(getVideo).toHaveBeenCalledTimes(2);

    vi.mocked(getVideo).mockResolvedValue(
      video({
        status: 'COMPLETED',
        progress: 100,
        stage: 'completed',
        jobStatus: 'COMPLETED',
      }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(getVideo).toHaveBeenCalledTimes(3);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });
    expect(getVideo).toHaveBeenCalledTimes(3);
  });

  it('applies a processing:progress event without an extra getVideo', async () => {
    vi.mocked(getVideo).mockResolvedValue(video({}));

    renderPage();
    await settle();
    expect(
      screen.getByText('Downloading media & extracting audio...'),
    ).toBeInTheDocument();

    await act(async () => {
      socket.trigger('processing:progress', {
        resourceId: 'v1',
        jobId: 'j1',
        progress: 60,
        stage: 'translating',
        status: 'PROCESSING',
      } satisfies RealtimeProcessingProgressPayload);
    });

    expect(screen.getByText('Translating subtitles...')).toBeInTheDocument();
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '60',
    );
    expect(getVideo).toHaveBeenCalledTimes(1);
  });

  it('ignores an event for a different video', async () => {
    vi.mocked(getVideo).mockResolvedValue(video({}));

    renderPage();
    await settle();

    await act(async () => {
      socket.trigger('processing:progress', {
        resourceId: 'other-video',
        jobId: 'j2',
        progress: 60,
        stage: 'translating',
        status: 'PROCESSING',
      } satisfies RealtimeProcessingProgressPayload);
    });

    expect(screen.getByText('10%')).toBeInTheDocument();
    expect(getVideo).toHaveBeenCalledTimes(1);
  });

  it('refetches exactly once on a terminal event', async () => {
    vi.mocked(getVideo).mockResolvedValue(video({}));

    renderPage();
    await settle();
    expect(getVideo).toHaveBeenCalledTimes(1);

    vi.mocked(getVideo).mockResolvedValue(
      video({
        status: 'COMPLETED',
        progress: 100,
        stage: 'completed',
        jobStatus: 'COMPLETED',
      }),
    );
    await act(async () => {
      socket.trigger('processing:progress', {
        resourceId: 'v1',
        jobId: 'j1',
        progress: 100,
        stage: 'completed',
        status: 'COMPLETED',
      } satisfies RealtimeProcessingProgressPayload);
    });
    await settle();

    expect(getVideo).toHaveBeenCalledTimes(2);
  });

  it('does not render Retry while the video is QUEUED or PROCESSING', async () => {
    vi.mocked(getVideo).mockResolvedValue(
      video({ status: 'PROCESSING', progress: 30, stage: 'transcribing' }),
    );

    renderPage();
    await settle();

    expect(
      screen.queryByRole('button', { name: /retry/i }),
    ).not.toBeInTheDocument();
  });

  it('renders Retry while FAILED and surfaces a rejected retry', async () => {
    vi.mocked(getVideo).mockResolvedValue(
      video({
        status: 'FAILED',
        progress: 0,
        stage: 'failed',
        jobStatus: 'FAILED',
        errorMessage: 'STT blew up',
      }),
    );
    vi.mocked(retryVideoProcessing).mockRejectedValue(
      new Error('Video is still processing'),
    );

    renderPage();
    await settle();
    const retry = screen.getByRole('button', { name: /retry/i });
    expect(retry).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(retry);
      await Promise.resolve();
    });

    expect(screen.getByText('Video is still processing')).toBeInTheDocument();
  });

  it('renders the server stage at progress 90 without re-thresholding', async () => {
    vi.mocked(getVideo).mockResolvedValue(
      video({ status: 'PROCESSING', progress: 90, stage: 'transcribing' }),
    );

    renderPage();
    await settle();

    expect(screen.getByText('Transcribing speech (STT)...')).toBeInTheDocument();
    expect(screen.getByText('90%')).toBeInTheDocument();
    expect(
      screen.queryByText('Saving segments & overview...'),
    ).not.toBeInTheDocument();
  });

  it('follows a newer retry snapshot instead of freezing at the old progress', async () => {
    vi.mocked(getVideo).mockResolvedValue(
      video({
        status: 'PROCESSING',
        progress: 85,
        stage: 'translating',
        progressUpdatedAt: '2026-12-08T00:00:10.000Z',
      }),
    );

    renderPage();
    await settle();
    expect(screen.getByText('85%')).toBeInTheDocument();

    vi.mocked(getVideo).mockResolvedValue(
      video({
        status: 'QUEUED',
        progress: 0,
        stage: 'queued',
        jobStatus: 'QUEUED',
        progressUpdatedAt: '2026-12-08T00:00:20.000Z',
      }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    await settle();

    expect(
      screen.getByText('Queued for audio extraction...'),
    ).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();

    vi.mocked(getVideo).mockResolvedValue(
      video({
        status: 'PROCESSING',
        progress: 10,
        stage: 'extracting_audio',
        progressUpdatedAt: '2026-12-08T00:00:30.000Z',
      }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    await settle();

    expect(
      screen.getByText('Downloading media & extracting audio...'),
    ).toBeInTheDocument();
    expect(screen.getByText('10%')).toBeInTheDocument();
  });
});
