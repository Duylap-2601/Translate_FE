import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiClientError } from '@/lib/api-client';
import type { VideoDetail } from '@/types/api';

vi.mock('./videos.api', () => ({
  initMultipartUpload: vi.fn(),
  presignUploadPart: vi.fn(),
  completeMultipartUpload: vi.fn(),
  abortMultipartUpload: vi.fn(),
  uploadVideo: vi.fn(),
}));

import { uploadVideoDirect, uploadVideoWithFallback } from './direct-upload';
import {
  abortMultipartUpload,
  completeMultipartUpload,
  initMultipartUpload,
  presignUploadPart,
  uploadVideo,
} from './videos.api';

const init = vi.mocked(initMultipartUpload);
const presign = vi.mocked(presignUploadPart);
const complete = vi.mocked(completeMultipartUpload);
const abort = vi.mocked(abortMultipartUpload);
const legacyUpload = vi.mocked(uploadVideo);

const video = { id: 'v1' } as VideoDetail;
const FIVE_MB = 5 * 1024 * 1024;

function makeFile(bytes = 1024): File {
  return new File([new Uint8Array(bytes)], 'lecture.mp4', {
    type: 'video/mp4',
  });
}

function mockFetch(handler: (url: string) => Promise<Response> | Response) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => handler(String(input)));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function okResponse(etag: string): Response {
  return {
    ok: true,
    status: 200,
    headers: new Headers({ etag }),
  } as Response;
}

function storedSessions(): string[] {
  return Object.keys(localStorage).filter((key) => key.startsWith('linguaflow:upload:'));
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();

  init.mockResolvedValue({
    key: 'videos/u1/lecture.mp4',
    uploadId: 'up1',
    partSize: FIVE_MB,
    expiresInSeconds: 3600,
    maxFileSizeMb: 500,
  });
  presign.mockImplementation(async ({ partNumber }) => ({
    partNumber,
    url: `https://r2.example/part-${partNumber}`,
    expiresInSeconds: 3600,
  }));
  complete.mockResolvedValue(video);
  abort.mockResolvedValue({ aborted: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('uploadVideoDirect', () => {
  it('uploads one part and completes the multipart upload', async () => {
    const fetchMock = mockFetch(() => okResponse('"etag-1"'));
    const progress: number[] = [];

    const result = await uploadVideoDirect({
      file: makeFile(),
      title: 'Lecture',
      targetLanguage: 'vi',
      onProgress: (percent) => progress.push(percent),
    });

    expect(result).toBe(video);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://r2.example/part-1',
      expect.objectContaining({ method: 'PUT', credentials: 'omit' }),
    );
    expect(presign).toHaveBeenCalledWith({
      key: 'videos/u1/lecture.mp4',
      uploadId: 'up1',
      partNumber: 1,
    });
    expect(complete).toHaveBeenCalledWith({
      key: 'videos/u1/lecture.mp4',
      uploadId: 'up1',
      parts: [{ partNumber: 1, etag: '"etag-1"' }],
      filename: 'lecture.mp4',
      title: 'Lecture',
      sourceLanguage: undefined,
      targetLanguage: 'vi',
    });
    expect(progress.at(-1)).toBe(100);
    expect(storedSessions()).toHaveLength(0);
  });

  it('uploads multiple parts and completes with sorted part numbers', async () => {
    mockFetch(async (url) => {
      const partNumber = url.split('-').at(-1);
      return okResponse(`"etag-${partNumber}"`);
    });

    await uploadVideoDirect({
      file: makeFile(FIVE_MB * 2 + 17),
      targetLanguage: 'vi',
    });

    expect(presign).toHaveBeenCalledTimes(3);
    expect(complete).toHaveBeenCalledWith(
      expect.objectContaining({
        parts: [
          { partNumber: 1, etag: '"etag-1"' },
          { partNumber: 2, etag: '"etag-2"' },
          { partNumber: 3, etag: '"etag-3"' },
        ],
      }),
    );
  });

  it('re-presigns and retries a part once before failing', async () => {
    let calls = 0;
    const fetchMock = mockFetch(() => {
      calls += 1;
      return calls === 1
        ? ({ ok: false, status: 500 } as Response)
        : okResponse('"etag-retry"');
    });

    await uploadVideoDirect({
      file: makeFile(),
      targetLanguage: 'vi',
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(presign).toHaveBeenCalledTimes(2);
    expect(complete).toHaveBeenCalledWith(
      expect.objectContaining({
        parts: [{ partNumber: 1, etag: '"etag-retry"' }],
      }),
    );
  });

  it('keeps the uploaded parts for a retry when a part keeps failing', async () => {
    mockFetch(() => ({ ok: false, status: 500 }) as Response);

    await expect(
      uploadVideoDirect({ file: makeFile(), targetLanguage: 'vi' }),
    ).rejects.toThrow(/HTTP 500/);

    expect(abort).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
    expect(storedSessions()).toHaveLength(1);
  });

  it('resumes from the stored session without starting a new upload', async () => {
    const file = makeFile(FIVE_MB + 10);
    mockFetch((url) => {
      const partNumber = url.split('-').at(-1);
      return partNumber === '2'
        ? ({ ok: false, status: 500 } as Response)
        : okResponse('"etag-1"');
    });

    await expect(uploadVideoDirect({ file, targetLanguage: 'vi' })).rejects.toThrow(
      /HTTP 500/,
    );

    expect(storedSessions()).toHaveLength(1);
    expect(presign.mock.calls.map(([input]) => input.partNumber)).toEqual([1, 2, 2]);

    mockFetch((url) => okResponse(`"etag-${url.split('-').at(-1)}"`));
    const result = await uploadVideoDirect({ file, targetLanguage: 'vi' });

    expect(result).toBe(video);
    expect(init).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledWith(
      expect.objectContaining({
        parts: [
          { partNumber: 1, etag: '"etag-1"' },
          { partNumber: 2, etag: '"etag-2"' },
        ],
      }),
    );
    expect(storedSessions()).toHaveLength(0);
  });

  it('aborts and clears the session when the caller cancels', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      uploadVideoDirect({
        file: makeFile(),
        targetLanguage: 'vi',
        signal: controller.signal,
      }),
    ).rejects.toThrow(/cancel/i);

    expect(abort).toHaveBeenCalledWith({
      key: 'videos/u1/lecture.mp4',
      uploadId: 'up1',
    });
    expect(storedSessions()).toHaveLength(0);
  });

  it('explains a missing ETag instead of completing an invalid upload', async () => {
    mockFetch(() => ({ ok: true, status: 200, headers: new Headers() }) as Response);

    await expect(
      uploadVideoDirect({ file: makeFile(), targetLanguage: 'vi' }),
    ).rejects.toThrow(/ETag/);

    expect(complete).not.toHaveBeenCalled();
  });
});

describe('uploadVideoWithFallback', () => {
  it('falls back to the API upload when direct uploads are unavailable', async () => {
    init.mockRejectedValue(
      new ApiClientError(
        'Direct uploads are not available with the current storage driver',
        400,
      ),
    );
    legacyUpload.mockResolvedValue(video);
    const onProgress = vi.fn();

    const result = await uploadVideoWithFallback({
      file: makeFile(),
      targetLanguage: 'vi',
      onProgress,
    });

    expect(result).toBe(video);
    expect(legacyUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        targetLanguage: 'vi',
        onUploadProgress: onProgress,
      }),
    );
  });

  it('does not hide unrelated init errors behind the legacy path', async () => {
    init.mockRejectedValue(new ApiClientError('File exceeds the 500 MB limit', 413));

    await expect(
      uploadVideoWithFallback({ file: makeFile(), targetLanguage: 'vi' }),
    ).rejects.toThrow(/500 MB/);

    expect(legacyUpload).not.toHaveBeenCalled();
  });
});
