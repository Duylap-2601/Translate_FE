import { describe, expect, it } from 'vitest';

import { stageLabel } from './processing-stage';

describe('stageLabel', () => {
  it('maps every server stage to its copy', () => {
    expect(stageLabel('queued', 'QUEUED')).toBe('Queued for audio extraction...');
    expect(stageLabel('extracting_audio', 'PROCESSING')).toBe(
      'Downloading media & extracting audio...',
    );
    expect(stageLabel('transcribing', 'PROCESSING')).toBe(
      'Transcribing speech (STT)...',
    );
    expect(stageLabel('translating', 'PROCESSING')).toBe('Translating subtitles...');
    expect(stageLabel('persisting', 'PROCESSING')).toBe(
      'Saving segments & overview...',
    );
    expect(stageLabel('completed', 'COMPLETED')).toBe('Processing complete.');
    expect(stageLabel('failed', 'FAILED')).toBe('Processing failed.');
  });

  it('falls back by status when the stage is null', () => {
    expect(stageLabel(null, 'PROCESSING')).toBe('Processing...');
    expect(stageLabel(null, 'QUEUED')).toBe('Queued for audio extraction...');
  });

  it('follows the server stage even at a near-complete progress', () => {
    // UAC-2: progress 90 + stage transcribing still renders the transcribing
    // label; the label never re-derives the stage from thresholds.
    expect(stageLabel('transcribing', 'PROCESSING')).toBe(
      'Transcribing speech (STT)...',
    );
  });
});
