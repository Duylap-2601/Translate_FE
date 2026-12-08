export type ProcessingStatus = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export type ProcessingStage =
  | 'queued'
  | 'extracting_audio'
  | 'transcribing'
  | 'translating'
  | 'persisting'
  | 'completed'
  | 'failed';

export type ProcessingErrorCode =
  | 'MEDIA_EXTRACT_FAILED'
  | 'STT_FAILED'
  | 'TRANSLATION_FAILED'
  | 'PERSIST_FAILED'
  | 'UNKNOWN';

export type MeetingStatus = 'SCHEDULED' | 'RECORDING' | 'COMPLETED' | 'FAILED';

export type SessionType = 'MEETING' | 'TAB';

export type SegmentStatus = 'PARTIAL' | 'FINAL';

export type UsageKind =
  | 'TRANSCRIPTION'
  | 'TRANSLATION'
  | 'TEXT_TO_SPEECH'
  | 'SUMMARY';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface ExtensionTokenResult {
  token: string;
  expiresIn: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TranscriptSegment {
  id: string;
  meetingId?: string | null;
  videoId?: string | null;
  speakerId: string | null;
  sourceText: string;
  translatedText: string | null;
  sourceLanguage?: string | null;
  targetLanguage?: string;
  startMs: number | null;
  endMs: number | null;
  status?: SegmentStatus;
  createdAt?: string;
}

export interface VideoSummary {
  id: string;
  videoId: string;
  overview: string;
  keyPoints: string[];
  createdAt: string;
  updatedAt: string;
}

export interface VideoDetail {
  id: string;
  userId: string;
  title: string;
  durationMs: number | null;
  fileSize: string | null;
  sourceLanguage: string | null;
  targetLanguage: string;
  status: ProcessingStatus;
  errorMessage: string | null;
  voiceStatus: ProcessingStatus | null;
  voiceAudioKey: string | null;
  progress: number | null;
  stage: ProcessingStage | null;
  jobStatus: ProcessingStatus | null;
  errorCode: ProcessingErrorCode | null;
  progressUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  segments?: TranscriptSegment[];
  summary?: VideoSummary | null;
}

export interface VideoListResponse {
  items: VideoDetail[];
  total: number;
  limit: number;
  offset: number;
}

export interface ActionItem {
  description: string;
  owner?: string;
}

export interface MeetingSummary {
  id: string;
  meetingId: string;
  overview: string;
  keyPoints: string[];
  actionItems: ActionItem[];
  createdAt: string;
  updatedAt: string;
}

export interface Meeting {
  id: string;
  userId: string;
  title: string;
  sessionType?: SessionType;
  sourceUrl?: string | null;
  sourceLanguage: string | null;
  targetLanguage: string;
  status: MeetingStatus;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingListItem extends Meeting {
  segmentCount: number;
}

export interface MeetingDetail extends Meeting {
  segments: TranscriptSegment[];
  summary: MeetingSummary | null;
}

export interface UsageSummary {
  totalCostUsd: number;
  totalRecords: number;
  byKind: Record<string, number>;
}

export interface HealthReadyResponse {
  status: 'ok' | 'degraded';
  checks: {
    database: 'up' | 'down';
  };
  timestamp: string;
}

export interface RealtimeTranscriptPartialPayload {
  meetingId: string;
  chunkId: string;
  sourceText: string;
  segments?: Array<{
    sourceText: string;
    startMs: number;
    endMs: number;
  }>;
  startMs: number | null;
  endMs: number | null;
}

export interface RealtimeTranscriptInterimPayload {
  meetingId: string;
  utteranceId: string;
  chunkId: string;
  sourceText: string;
  startMs: number | null;
  endMs: number | null;
}

export interface RealtimeTranslationDeltaPayload {
  meetingId: string;
  utteranceId: string;
  chunkId: string;
  translatedText: string;
}

export interface RealtimeTranscriptFinalPayload {
  id: string;
  meetingId: string;
  chunkId?: string;
  utteranceId?: string;
  sourceText: string;
  translatedText: string;
  startMs: number | null;
  endMs: number | null;
}

export interface RealtimeProcessingProgressPayload {
  resourceId: string;
  jobId: string;
  progress: number;
  stage: ProcessingStage;
  status: ProcessingStatus;
}

export interface RealtimeMeetingStatusPayload {
  status: MeetingStatus;
}

export interface RealtimeErrorPayload {
  message: string;
}
