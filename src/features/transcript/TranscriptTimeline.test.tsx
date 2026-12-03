import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TranscriptTimeline } from './TranscriptTimeline';

describe('TranscriptTimeline', () => {
  it('renders bilingual segments and filters by search query', async () => {
    render(
      <TranscriptTimeline
        segments={[
          {
            id: '1',
            speakerId: null,
            sourceText: 'Hello team, welcome to the standup.',
            translatedText: 'Xin chào cả nhóm, chào mừng đến buổi họp nhanh.',
            startMs: 0,
            endMs: 3000,
          },
          {
            id: '2',
            speakerId: null,
            sourceText: 'Let us review the deployment timeline.',
            translatedText: 'Hãy cùng xem lại lịch trình triển khai.',
            startMs: 3500,
            endMs: 6500,
          },
        ]}
      />,
    );

    expect(
      screen.getByText('Hello team, welcome to the standup.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Hãy cùng xem lại lịch trình triển khai.'),
    ).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/search transcript/i);
    fireEvent.change(searchInput, { target: { value: 'deployment' } });

    await waitFor(() => {
      expect(
        screen.queryByText('Hello team, welcome to the standup.'),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByText('Let us review the deployment timeline.'),
    ).toBeInTheDocument();
  });
});
