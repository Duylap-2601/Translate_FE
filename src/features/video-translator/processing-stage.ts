import type { ProcessingStage, ProcessingStatus } from '@/types/api';

/**
 * Server-driven stage copy (spec "UI Copy" table). The label follows the
 * server's `stage`; it never re-derives the stage from `progress`.
 */
export function stageLabel(
  stage: ProcessingStage | null,
  status: ProcessingStatus,
): string {
  switch (stage) {
    case 'queued':
      return 'Queued for audio extraction...';
    case 'extracting_audio':
      return 'Downloading media & extracting audio...';
    case 'transcribing':
      return 'Transcribing speech (STT)...';
    case 'translating':
      return 'Translating subtitles...';
    case 'persisting':
      return 'Saving segments & overview...';
    case 'completed':
      return 'Processing complete.';
    case 'failed':
      return 'Processing failed.';
    default:
      return status === 'QUEUED' ? 'Queued for audio extraction...' : 'Processing...';
  }
}
