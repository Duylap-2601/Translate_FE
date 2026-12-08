import { ApiClientError } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth.store';
import type { VideoDetail } from '@/types/api';
import {
  abortMultipartUpload,
  completeMultipartUpload,
  initMultipartUpload,
  presignUploadPart,
  uploadVideo,
  type MultipartUploadedPart,
} from './videos.api';

const MAX_CONCURRENT_PARTS = 3;
const PART_UPLOAD_ATTEMPTS = 2;
const MAX_PARTS = 10_000;
const SESSION_PREFIX = 'linguaflow:upload:';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const BASE_RETRY_DELAY_MS = 400;

/**
 * Thrown when the API uses a storage driver that cannot accept browser
 * direct uploads (local disk in development). The caller may fall back to the
 * multipart `POST /videos` route.
 */
export class DirectUploadUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DirectUploadUnavailableError';
  }
}

export interface VideoUploadOptions {
  file: File;
  title?: string;
  sourceLanguage?: string;
  targetLanguage: string;
  /** Receives the percentage and the bytes already sent (for speed display). */
  onProgress?: (percent: number, loadedBytes: number) => void;
  signal?: AbortSignal;
}

interface StoredUploadSession {
  key: string;
  uploadId: string;
  partSize: number;
  parts: MultipartUploadedPart[];
  updatedAt: number;
}

function sessionId(file: File, targetLanguage: string): string {
  const owner = useAuthStore.getState().user?.id ?? 'anonymous';
  return `${owner}|${file.name}|${file.size}|${file.lastModified}|${targetLanguage}`;
}

function readSession(id: string): StoredUploadSession | null {
  try {
    const raw = localStorage.getItem(SESSION_PREFIX + id);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredUploadSession>;
    if (
      typeof parsed.key !== 'string' ||
      typeof parsed.uploadId !== 'string' ||
      typeof parsed.partSize !== 'number' ||
      !Array.isArray(parsed.parts)
    ) {
      return null;
    }
    if (Date.now() - (parsed.updatedAt ?? 0) > SESSION_TTL_MS) {
      localStorage.removeItem(SESSION_PREFIX + id);
      return null;
    }
    return parsed as StoredUploadSession;
  } catch {
    return null;
  }
}

function writeSession(id: string, session: StoredUploadSession): void {
  try {
    localStorage.setItem(SESSION_PREFIX + id, JSON.stringify(session));
  } catch {
    // Private mode or a quota error: resume is best-effort, not required.
  }
}

function clearSession(id: string): void {
  try {
    localStorage.removeItem(SESSION_PREFIX + id);
  } catch {
    // Ignore storage failures.
  }
}

function isExpiredSessionError(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    error.statusCode === 400 &&
    /invalid upload key|upload session is invalid or expired|nosuchupload/i.test(
      error.message,
    )
  );
}

function isClientError(error: unknown): boolean {
  return (
    error instanceof ApiClientError && error.statusCode >= 400 && error.statusCode < 500
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function putPart(url: string, blob: Blob, signal: AbortSignal): Promise<string> {
  let response: Response;
  try {
    // Presigned URLs carry their own auth; sending our bearer token would
    // break the signature. No cookies are needed either.
    response = await fetch(url, {
      method: 'PUT',
      body: blob,
      signal,
      credentials: 'omit',
    });
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') {
      throw error;
    }
    throw new Error(
      'Could not reach object storage. Check that the bucket CORS rules allow PUT from this origin.',
    );
  }

  if (!response.ok) {
    throw new Error(`Storage rejected the part upload (HTTP ${response.status}).`);
  }

  const etag = response.headers.get('etag');
  if (!etag) {
    throw new Error(
      'Storage did not expose the ETag header. Add "ETag" to the bucket CORS expose headers.',
    );
  }

  return etag;
}

/**
 * Upload a file straight from the browser to S3-compatible storage (R2) as an
 * S3 multipart upload: the file never passes through the API, so large files
 * do not hit the API body limit, disk usage, or a proxy timeout.
 *
 * The session (key, upload id, completed parts) is kept in `localStorage` for
 * 24 hours, so selecting the same file again after a failed request, a reload
 * or a network drop resumes from the parts already uploaded.
 */
export async function uploadVideoDirect(
  options: VideoUploadOptions,
  resume = true,
): Promise<VideoDetail> {
  const { file } = options;

  if (file.size === 0) {
    throw new Error('The selected file is empty.');
  }

  const storageId = sessionId(file, options.targetLanguage);
  const restored = resume ? readSession(storageId) : null;

  let session: { key: string; uploadId: string; partSize: number };
  if (restored) {
    session = {
      key: restored.key,
      uploadId: restored.uploadId,
      partSize: restored.partSize,
    };
  } else {
    try {
      session = await initMultipartUpload({
        filename: file.name,
        sizeBytes: file.size,
        contentType: file.type || undefined,
      });
    } catch (error) {
      if (
        error instanceof ApiClientError &&
        error.statusCode === 400 &&
        /direct uploads are not available/i.test(error.message)
      ) {
        throw new DirectUploadUnavailableError(error.message);
      }
      throw error;
    }
  }

  const partSize = Math.max(5 * 1024 * 1024, session.partSize);
  const totalParts = Math.max(1, Math.ceil(file.size / partSize));
  if (totalParts > MAX_PARTS) {
    await abortMultipartUpload({
      key: session.key,
      uploadId: session.uploadId,
    }).catch(() => undefined);
    clearSession(storageId);
    throw new Error('The file is too large to upload.');
  }

  const uploadedParts: MultipartUploadedPart[] = restored
    ? restored.parts.filter((part) => part.partNumber <= totalParts)
    : [];
  const uploadedByPart = new Map(uploadedParts.map((part) => [part.partNumber, part]));
  const partBytes = (partNumber: number) =>
    Math.min(partSize, file.size - (partNumber - 1) * partSize);
  let uploadedBytes = uploadedParts.reduce(
    (total, part) => total + partBytes(part.partNumber),
    0,
  );

  const persist = () => {
    writeSession(storageId, {
      key: session.key,
      uploadId: session.uploadId,
      partSize,
      parts: uploadedParts,
      updatedAt: Date.now(),
    });
  };
  persist();

  const controller = new AbortController();
  const forwardAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener('abort', forwardAbort, { once: true });
    }
  }

  const reportProgress = (done = false) => {
    const percent = done
      ? 100
      : Math.min(99, Math.floor((uploadedBytes / file.size) * 100));
    options.onProgress?.(percent, uploadedBytes);
  };

  let nextPart = 1;
  let fatalError: unknown;
  const takeNextPart = () => {
    while (nextPart <= totalParts && uploadedByPart.has(nextPart)) {
      nextPart += 1;
    }
    if (nextPart > totalParts) {
      return null;
    }
    const partNumber = nextPart;
    nextPart += 1;
    return partNumber;
  };

  const worker = async () => {
    while (!controller.signal.aborted) {
      const partNumber = takeNextPart();
      if (partNumber === null) {
        return;
      }

      const start = (partNumber - 1) * partSize;
      const blob = file.slice(start, Math.min(start + partSize, file.size));
      let lastError: unknown;

      for (let attempt = 1; attempt <= PART_UPLOAD_ATTEMPTS; attempt += 1) {
        try {
          const { url } = await presignUploadPart({
            key: session.key,
            uploadId: session.uploadId,
            partNumber,
          });
          const etag = await putPart(url, blob, controller.signal);
          const part = { partNumber, etag };
          uploadedParts.push(part);
          uploadedByPart.set(partNumber, part);
          uploadedBytes += blob.size;
          persist();
          reportProgress();
          lastError = undefined;
          break;
        } catch (error) {
          lastError = error;
          if (controller.signal.aborted) {
            break;
          }
          if (attempt < PART_UPLOAD_ATTEMPTS) {
            await sleep(BASE_RETRY_DELAY_MS * attempt);
          }
        }
      }

      if (lastError) {
        fatalError = lastError;
        // Stop the other workers from taking more parts before failing.
        controller.abort();
        throw lastError;
      }
    }
  };

  try {
    const results = await Promise.allSettled(
      Array.from({ length: Math.min(MAX_CONCURRENT_PARTS, totalParts) }, () => worker()),
    );
    const failure = results.find((result) => result.status === 'rejected');
    if (failure?.status === 'rejected') {
      controller.abort();
      throw fatalError ?? failure.reason;
    }
    if (controller.signal.aborted) {
      throw new DOMException('Upload cancelled.', 'AbortError');
    }

    uploadedParts.sort((left, right) => left.partNumber - right.partNumber);
    const video = await completeMultipartUpload({
      key: session.key,
      uploadId: session.uploadId,
      parts: uploadedParts,
      filename: file.name,
      title: options.title,
      sourceLanguage: options.sourceLanguage,
      targetLanguage: options.targetLanguage,
    });
    clearSession(storageId);
    reportProgress(true);
    return video;
  } catch (error) {
    controller.abort();

    if (options.signal?.aborted) {
      await abortMultipartUpload({
        key: session.key,
        uploadId: session.uploadId,
      }).catch(() => undefined);
      clearSession(storageId);
      throw error;
    }

    // A client error means the session or the completed object itself is
    // rejected; retrying the same parts cannot help.
    if (isClientError(error)) {
      clearSession(storageId);
    }

    if (restored && resume && isExpiredSessionError(error)) {
      return uploadVideoDirect(options, false);
    }

    // Network/5xx failures keep the session so the next attempt resumes.
    throw error;
  } finally {
    options.signal?.removeEventListener('abort', forwardAbort);
  }
}

/**
 * Prefer the direct-to-bucket path, and fall back to the API multipart route
 * when the driver is local disk (development) or the storage just does not
 * support direct uploads.
 */
export async function uploadVideoWithFallback(
  options: VideoUploadOptions,
): Promise<VideoDetail> {
  try {
    return await uploadVideoDirect(options);
  } catch (error) {
    if (!(error instanceof DirectUploadUnavailableError)) {
      throw error;
    }
    return uploadVideo({ ...options, onUploadProgress: options.onProgress });
  }
}
