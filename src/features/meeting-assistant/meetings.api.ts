import { apiDelete, apiGet, apiPost } from '@/lib/api-client';
import type {
  Meeting,
  MeetingDetail,
  MeetingListItem,
  MeetingSummary,
  TranscriptSegment,
} from '@/types/api';

export interface CreateMeetingPayload {
  title?: string;
  sourceLanguage?: string;
  targetLanguage: string;
}

export interface CreateTabSessionPayload extends CreateMeetingPayload {
  sourceUrl?: string;
}

export async function createMeeting(payload: CreateMeetingPayload): Promise<Meeting> {
  return apiPost<Meeting, CreateMeetingPayload>('/meetings', payload);
}

export async function createTabSession(
  payload: CreateTabSessionPayload,
): Promise<Meeting> {
  return apiPost<Meeting, CreateTabSessionPayload>('/meetings/tab-sessions', payload);
}

export async function listMeetings(): Promise<MeetingListItem[]> {
  return apiGet<MeetingListItem[]>('/meetings');
}

export async function getMeeting(meetingId: string): Promise<MeetingDetail> {
  return apiGet<MeetingDetail>(`/meetings/${meetingId}`);
}

export async function getMeetingTranscript(
  meetingId: string,
): Promise<TranscriptSegment[]> {
  return apiGet<TranscriptSegment[]>(`/meetings/${meetingId}/transcript`);
}

export async function getMeetingSummary(
  meetingId: string,
): Promise<MeetingSummary | null> {
  return apiGet<MeetingSummary | null>(`/meetings/${meetingId}/summary`);
}

export async function startMeeting(meetingId: string): Promise<Meeting> {
  return apiPost<Meeting>(`/meetings/${meetingId}/start`);
}

export async function stopMeeting(meetingId: string): Promise<Meeting> {
  return apiPost<Meeting>(`/meetings/${meetingId}/stop`);
}

export async function deleteMeeting(meetingId: string): Promise<{ deleted: true }> {
  return apiDelete<{ deleted: true }>(`/meetings/${meetingId}`);
}
