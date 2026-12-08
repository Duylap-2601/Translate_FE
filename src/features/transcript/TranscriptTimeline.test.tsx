import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { TranscriptTimeline } from './TranscriptTimeline';
import type { TranscriptSegment } from '@/types/api';

const SEGMENTS: TranscriptSegment[] = [
  {
    id: 's1',
    speakerId: null,
    sourceText: 'Hello team',
    translatedText: 'Xin chào cả nhóm',
    startMs: 0,
    endMs: 3000,
  },
  {
    id: 's2',
    speakerId: null,
    sourceText: 'Deployment timeline',
    translatedText: 'Lịch trình triển khai',
    startMs: 3500,
    endMs: 6500,
  },
  {
    id: 's3',
    speakerId: null,
    sourceText: 'Thanks',
    translatedText: null,
    startMs: 7000,
    endMs: 10000,
  },
];

const BILINGUAL_BODY = [
  '[00:00] Hello team\nXin chào cả nhóm',
  '[00:03] Deployment timeline\nLịch trình triển khai',
  '[00:07] Thanks',
].join('\n\n');

const SOURCE_BODY = [
  '[00:00] Hello team',
  '[00:03] Deployment timeline',
  '[00:07] Thanks',
].join('\n\n');

const TRANSLATION_BODY = [
  '[00:00] Xin chào cả nhóm',
  '[00:03] Lịch trình triển khai',
].join('\n\n');

const SRT_BODY = [
  '1\n00:00:00,000 --> 00:00:03,000\nXin chào cả nhóm\nHello team',
  '2\n00:00:03,500 --> 00:00:06,500\nLịch trình triển khai\nDeployment timeline',
  '3\n00:00:07,000 --> 00:00:10,000\nThanks',
].join('\n\n');

interface DownloadCapture {
  createObjectURL: Mock<(blob: Blob) => string>;
  revokeObjectURL: Mock<() => void>;
  click: Mock;
  blobs: Blob[];
  filenames: string[];
  lastBody: () => Promise<string>;
  lastFilename: () => string;
}

function installDownloadCapture(): DownloadCapture {
  const blobs: Blob[] = [];
  const filenames: string[] = [];
  const createObjectURL = vi.fn((blob: Blob) => {
    blobs.push(blob);
    return `blob:mock-${blobs.length}`;
  });
  const revokeObjectURL = vi.fn();
  URL.createObjectURL = createObjectURL as unknown as typeof URL.createObjectURL;
  URL.revokeObjectURL = revokeObjectURL as unknown as typeof URL.revokeObjectURL;
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function (this: HTMLAnchorElement) {
      filenames.push(this.download);
    });

  return {
    createObjectURL,
    revokeObjectURL,
    click,
    blobs,
    filenames,
    async lastBody() {
      const blob = blobs[blobs.length - 1];
      if (!blob) throw new Error('no downloaded blob captured');
      return blob.text();
    },
    lastFilename() {
      const name = filenames[filenames.length - 1];
      if (name === undefined) throw new Error('no download filename captured');
      return name;
    },
  };
}

let capture: DownloadCapture;

beforeEach(() => {
  capture = installDownloadCapture();
});

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

function renderTimeline(
  props: Partial<React.ComponentProps<typeof TranscriptTimeline>> = {},
) {
  return render(<TranscriptTimeline segments={SEGMENTS} {...props} />);
}

const txtTrigger = () => screen.getByRole('button', { name: /export \.txt/i });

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

  it('TC-001 opens a menu with the three scope items in order (AC-2, AC-12)', () => {
    renderTimeline();

    const trigger = txtTrigger();
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('menu', { name: /export \.txt/i });
    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Bilingual',
      'Source only',
      'Translation only',
    ]);
    for (const item of items) {
      expect(item).toHaveAttribute('tabindex', '-1');
    }
    expect(document.activeElement).toBe(items[0]);
    expect(menu).toBeInTheDocument();
  });

  it('TC-002 exports a bilingual body and <slug(title)>.txt filename (AC-3, AC-7)', async () => {
    renderTimeline({ title: 'Standup Notes 2026' });

    fireEvent.click(txtTrigger());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Bilingual' }));

    expect(await capture.lastBody()).toBe(BILINGUAL_BODY);
    expect(capture.lastFilename()).toBe('standup-notes-2026.txt');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('TC-003 exports a source-only body (AC-4)', async () => {
    renderTimeline();

    fireEvent.click(txtTrigger());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Source only' }));

    expect(await capture.lastBody()).toBe(SOURCE_BODY);
    expect(capture.lastFilename()).toBe('transcript.txt');
  });

  it('TC-004 exports a translation-only body and omits untranslated segments (AC-5)', async () => {
    renderTimeline();

    fireEvent.click(txtTrigger());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Translation only' }));

    const body = await capture.lastBody();
    expect(body).toBe(TRANSLATION_BODY);
    expect(body).not.toContain('Thanks');
  });

  it('TC-005 narrows the exported body to the search-filtered segments (AC-6)', async () => {
    renderTimeline();

    fireEvent.change(screen.getByLabelText(/search transcript/i), {
      target: { value: 'deployment' },
    });
    await waitFor(() => {
      expect(screen.queryByText('Hello team')).not.toBeInTheDocument();
    });

    fireEvent.click(txtTrigger());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Bilingual' }));

    const body = await capture.lastBody();
    expect(body).toBe('[00:03] Deployment timeline\nLịch trình triển khai');
    expect(body).not.toContain('Hello team');
    expect(body).not.toContain('Thanks');
  });

  it('TC-006 revokes the object URL after the download starts (AC-9, BR-005)', async () => {
    renderTimeline();

    fireEvent.click(txtTrigger());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Bilingual' }));

    await capture.lastBody();
    expect(capture.createObjectURL).toHaveBeenCalledTimes(1);
    expect(capture.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(capture.revokeObjectURL).toHaveBeenCalledWith('blob:mock-1');
    const order = [
      capture.createObjectURL.mock.invocationCallOrder[0],
      capture.click.mock.invocationCallOrder[0],
      capture.revokeObjectURL.mock.invocationCallOrder[0],
    ];
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('TC-007 disables the trigger on a no-match query without producing a file (AC-10)', async () => {
    renderTimeline();

    fireEvent.change(screen.getByLabelText(/search transcript/i), {
      target: { value: 'zzz-no-match' },
    });
    await waitFor(() => {
      expect(txtTrigger()).toBeDisabled();
    });

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    fireEvent.click(txtTrigger());
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(capture.createObjectURL).not.toHaveBeenCalled();

    expect(screen.getByText(/no segments matched/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy all/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /export \.srt/i })).toBeEnabled();
  });

  it('TC-008 closes with Esc and focus return, closes on outside click, and moves/chooses by keyboard (AC-11)', async () => {
    renderTimeline();

    // ArrowDown opens and focuses the first item.
    fireEvent.keyDown(txtTrigger(), { key: 'ArrowDown' });
    const menu = screen.getByRole('menu', { name: /export \.txt/i });
    const items = screen.getAllByRole('menuitem');
    expect(document.activeElement).toBe(items[0]);

    // ArrowDown moves with wrap-around.
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[2]);
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[0]);

    // ArrowUp moves backwards with wrap-around.
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items[2]);

    // Esc closes and returns focus to the trigger without exporting.
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(txtTrigger()).toHaveFocus();
    expect(capture.createObjectURL).not.toHaveBeenCalled();

    // An outside mousedown closes the menu without exporting.
    fireEvent.click(txtTrigger());
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(capture.createObjectURL).not.toHaveBeenCalled();

    // A menu item can be chosen by keyboard (Enter).
    fireEvent.click(txtTrigger());
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' });
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Enter' });
    expect(await capture.lastBody()).toBe(SOURCE_BODY);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(txtTrigger()).toHaveFocus();
  });

  it('TC-009 keeps the .srt export unchanged and ignores the active query (AC-8)', async () => {
    renderTimeline();

    fireEvent.change(screen.getByLabelText(/search transcript/i), {
      target: { value: 'deployment' },
    });
    await waitFor(() => {
      expect(screen.queryByText('Hello team')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /export \.srt/i }));

    expect(await capture.lastBody()).toBe(SRT_BODY);
    expect(capture.lastFilename()).toBe('transcript.srt');
  });

  it('TC-010 renders with no segments then with segments without crashing (hook order stays stable)', () => {
    const { rerender } = render(<TranscriptTimeline segments={[]} />);

    expect(screen.getByText(/no transcript segments yet/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /export \.txt/i })).not.toBeInTheDocument();

    rerender(<TranscriptTimeline segments={SEGMENTS} title="Standup Notes 2026" />);

    expect(txtTrigger()).toBeEnabled();
    expect(screen.getByRole('button', { name: /export \.srt/i })).toBeInTheDocument();
  });

  it('TC-011 closes an open panel when the query stops matching and exports nothing (BR-004 race)', async () => {
    renderTimeline();

    fireEvent.click(txtTrigger());
    expect(screen.getByRole('menu')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/search transcript/i), {
      target: { value: 'zzz-no-match' },
    });

    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });
    expect(txtTrigger()).toBeDisabled();
    expect(capture.createObjectURL).not.toHaveBeenCalled();
  });
});
