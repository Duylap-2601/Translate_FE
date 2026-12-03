import { API_V1_URL, apiClient, apiDelete, apiGet, apiPost } from '@/lib/api-client';
import type {
  ProcessingStatus,
  VideoDetail,
  VideoListResponse,
  VideoSummary,
} from '@/types/api';

export interface UploadVideoPayload {
  file: File;
  title?: string;
  sourceLanguage?: string;
  targetLanguage: string;
  onUploadProgress?: (percent: number) => void;
}

export async function uploadVideo(payload: UploadVideoPayload): Promise<VideoDetail> {
  const formData = new FormData();
  formData.append('file', payload.file);
  if (payload.title?.trim()) {
    formData.append('title', payload.title.trim());
  }
  if (payload.sourceLanguage) {
    formData.append('sourceLanguage', payload.sourceLanguage);
  }
  formData.append('targetLanguage', payload.targetLanguage);

  return apiPost<VideoDetail, FormData>('/videos', formData, {
    timeout: 0,
    onUploadProgress: (event) => {
      if (event.total && payload.onUploadProgress) {
        payload.onUploadProgress(Math.round((event.loaded * 100) / event.total));
      }
    },
  });
}

export async function listVideos(params?: {
  limit?: number;
  offset?: number;
  status?: ProcessingStatus;
}): Promise<VideoListResponse> {
  return apiGet<VideoListResponse>('/videos', { params });
}

export async function getVideo(videoId: string): Promise<VideoDetail> {
  return apiGet<VideoDetail>(`/videos/${videoId}`);
}

export async function deleteVideo(videoId: string): Promise<{ deleted: true }> {
  return apiDelete<{ deleted: true }>(`/videos/${videoId}`);
}

export async function generateVideoVoice(
  videoId: string,
): Promise<{ voiceStatus: ProcessingStatus }> {
  return apiPost<{ voiceStatus: ProcessingStatus }>(`/videos/${videoId}/voice`);
}

// The voice endpoint returns raw mp3 bytes (not the JSON envelope), so fetch it
// as a Blob and let the caller turn it into an object URL.
export async function getVideoVoiceBlob(videoId: string): Promise<Blob> {
  const response = await apiClient.get(`/videos/${videoId}/voice`, {
    responseType: 'blob',
    timeout: 60_000,
  });
  return response.data as Blob;
}

export async function generateVideoSummary(videoId: string): Promise<VideoSummary> {
  return apiPost<VideoSummary>(`/videos/${videoId}/summary`);
}

export function getVideoStreamUrl(videoId: string, token: string): string {
  return `${API_V1_URL}/videos/${videoId}/file?token=${encodeURIComponent(token)}`;
}

export async function retryVideoProcessing(videoId: string): Promise<VideoDetail> {
  return apiPost<VideoDetail>(`/videos/${videoId}/retry`);
}
