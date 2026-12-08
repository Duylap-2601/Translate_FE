import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ProcessingStage } from '@/types/api';
import { ProcessingStatusCard } from './ProcessingStatusCard';

function renderCard(
  stage: ProcessingStage | null,
  progress: number | null,
  status: 'QUEUED' | 'PROCESSING' = 'PROCESSING',
) {
  return render(
    <ProcessingStatusCard status={status} stage={stage} progress={progress} />,
  );
}

describe('ProcessingStatusCard', () => {
  it('renders the queued label, 0% and no action', () => {
    renderCard('queued', 0, 'QUEUED');

    expect(screen.getByText('Queued for audio extraction...')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('maps each server stage to its copy with the same geometry', () => {
    const cases: Array<[ProcessingStage, string]> = [
      ['extracting_audio', 'Downloading media & extracting audio...'],
      ['transcribing', 'Transcribing speech (STT)...'],
      ['translating', 'Translating subtitles...'],
      ['persisting', 'Saving segments & overview...'],
    ];

    for (const [stage, label] of cases) {
      const { unmount } = renderCard(stage, 90);

      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByText('90%')).toBeInTheDocument();
      // Label + percent stay in one space-y-3 CardContent with a single bar.
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '90');
      expect(screen.queryByRole('button')).not.toBeInTheDocument();

      unmount();
    }
  });

  it('falls back to Processing... when the server sends no stage', () => {
    renderCard(null, 30, 'PROCESSING');

    expect(screen.getByText('Processing...')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders 0% and an empty bar when progress is null', () => {
    renderCard(null, null, 'QUEUED');

    expect(screen.getByText('0%')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    expect(bar.firstElementChild).toHaveStyle({ width: '0%' });
  });

  it('keeps the card while PROCESSING even at 100%', () => {
    renderCard('persisting', 100);

    expect(screen.getByText('Saving segments & overview...')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });
});
