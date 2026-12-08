import { z } from 'zod';

export const ALLOWED_VIDEO_EXTENSIONS = [
  '.mp4',
  '.mov',
  '.mkv',
  '.webm',
  '.avi',
  '.m4v',
  '.mp3',
  '.wav',
  '.m4a',
] as const;

export const MAX_UPLOAD_SIZE_MB = 500;

export const uploadVideoSchema = z.object({
  title: z.string().max(200, 'Title must be at most 200 characters').optional(),
  sourceLanguage: z.string().min(1),
  targetLanguage: z.string().min(1, 'Target language is required'),
});

export type UploadVideoFormValues = z.infer<typeof uploadVideoSchema>;

export function validateMediaFile(
  file: File | null,
  maxSizeMb = MAX_UPLOAD_SIZE_MB,
): string | null {
  if (!file) return 'Please choose a video or audio file to upload.';
  const lower = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasAllowedExt) {
    return `Unsupported file format. Allowed: ${ALLOWED_VIDEO_EXTENSIONS.join(', ')}`;
  }
  const maxBytes = maxSizeMb * 1024 * 1024;
  if (file.size > maxBytes) {
    return `File exceeds the ${maxSizeMb} MB limit.`;
  }
  return null;
}
