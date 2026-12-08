import { Check, ChevronDown, Copy, Download, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEventHandler } from 'react';
import { BilingualSegmentCard } from '@/components/shared/BilingualSegmentCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDebounce } from '@/hooks/useDebounce';
import { formatTimestampMs } from '@/lib/utils';
import type { TranscriptSegment } from '@/types/api';

interface TranscriptTimelineProps {
  segments: TranscriptSegment[];
  activeSegmentId?: string | null;
  onSeek?: (startMs: number) => void;
  onSpeak?: (text: string) => void;
  title?: string;
}

function toSrtTimestamp(ms: number | null | undefined): string {
  const safe = Math.max(0, ms ?? 0);
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

type TranscriptExportScope = 'bilingual' | 'source' | 'translation';

const EXPORT_SCOPES: { value: TranscriptExportScope; label: string }[] = [
  { value: 'bilingual', label: 'Bilingual' },
  { value: 'source', label: 'Source only' },
  { value: 'translation', label: 'Translation only' },
];

function toPlainText(
  segments: TranscriptSegment[],
  scope: TranscriptExportScope,
): string {
  return segments
    .map((segment) => {
      const stamp = `[${formatTimestampMs(segment.startMs)}]`;
      if (scope === 'source') return `${stamp} ${segment.sourceText}`;
      if (scope === 'translation') {
        return segment.translatedText === null
          ? null
          : `${stamp} ${segment.translatedText}`;
      }
      return segment.translatedText === null
        ? `${stamp} ${segment.sourceText}`
        : `${stamp} ${segment.sourceText}\n${segment.translatedText}`;
    })
    .filter((block): block is string => block !== null)
    .join('\n\n');
}

export function TranscriptTimeline({
  segments,
  activeSegmentId,
  onSeek,
  onSpeak,
  title = 'transcript',
}: TranscriptTimelineProps) {
  const [query, setQuery] = useState('');
  const [copiedAll, setCopiedAll] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const triggerId = useId();
  const menuId = `${triggerId}-menu`;
  const menuWrapperRef = useRef<HTMLDivElement>(null);
  const menuItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const debouncedQuery = useDebounce(query, 150).trim().toLowerCase();

  const filtered = useMemo(() => {
    if (!debouncedQuery) return segments;
    return segments.filter(
      (s) =>
        s.sourceText.toLowerCase().includes(debouncedQuery) ||
        (s.translatedText ?? '').toLowerCase().includes(debouncedQuery),
    );
  }, [segments, debouncedQuery]);

  useEffect(() => {
    if (!menuOpen) return;
    menuItemRefs.current[0]?.focus();
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!menuWrapperRef.current?.contains(event.target as Node | null)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [menuOpen]);

  // BR-004: the debounced query can empty the filtered list while the panel is open
  // (type, then open the menu within the 150 ms debounce). An open export menu with
  // nothing to export must not stay open and must never produce an empty file.
  useEffect(() => {
    if (filtered.length === 0) setMenuOpen(false);
  }, [filtered.length]);

  const handleCopyAll = async () => {
    const content = segments
      .map(
        (s) =>
          `[${formatTimestampMs(s.startMs)}] ${s.sourceText}${s.translatedText ? `\n${s.translatedText}` : ''}`,
      )
      .join('\n\n');
    await navigator.clipboard.writeText(content);
    setCopiedAll(true);
    window.setTimeout(() => setCopiedAll(false), 1500);
  };

  const handleExportSrt = () => {
    const srt = segments
      .map((s, index) => {
        const start = toSrtTimestamp(s.startMs);
        const end = toSrtTimestamp(s.endMs ?? (s.startMs ?? 0) + 3000);
        const text = s.translatedText
          ? `${s.translatedText}\n${s.sourceText}`
          : s.sourceText;
        return `${index + 1}\n${start} --> ${end}\n${text}`;
      })
      .join('\n\n');

    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()}.srt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const closeMenu = () => {
    setMenuOpen(false);
    document.getElementById(triggerId)?.focus();
  };

  const handleExportTxt = (scope: TranscriptExportScope) => {
    const blob = new Blob([toPlainText(filtered, scope)], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
    closeMenu();
  };

  const handleMenuKeyDown: KeyboardEventHandler<HTMLDivElement> = (event) => {
    const activeIndex = menuItemRefs.current.findIndex(
      (item) => item === document.activeElement,
    );
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      menuItemRefs.current[(activeIndex + 1) % EXPORT_SCOPES.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const nextIndex = (activeIndex - 1 + EXPORT_SCOPES.length) % EXPORT_SCOPES.length;
      menuItemRefs.current[nextIndex]?.focus();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (activeIndex >= 0) handleExportTxt(EXPORT_SCOPES[activeIndex].value);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu();
    } else if (event.key === 'Tab') {
      setMenuOpen(false);
    }
  };

  const handleTriggerKeyDown: KeyboardEventHandler<HTMLButtonElement> = (event) => {
    if (event.key === 'ArrowDown' && !menuOpen) {
      event.preventDefault();
      setMenuOpen(true);
    }
  };

  if (segments.length === 0) {
    return (
      <EmptyState
        icon={Search}
        title="No transcript segments yet"
        description="Segments appear here once transcription and translation finish."
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#575163]" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search source or translated text..."
            className="pl-9"
            aria-label="Search transcript"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void handleCopyAll()}>
            {copiedAll ? (
              <Check className="h-3.5 w-3.5 text-[#3B8754]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedAll ? 'Copied' : 'Copy all'}
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportSrt}>
            <Download className="h-3.5 w-3.5" />
            Export .srt
          </Button>
          <div className="relative" ref={menuWrapperRef}>
            <Button
              id={triggerId}
              variant="outline"
              size="sm"
              onClick={() => setMenuOpen((open) => !open)}
              onKeyDown={handleTriggerKeyDown}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-controls={menuId}
              disabled={filtered.length === 0}
            >
              <Download className="h-3.5 w-3.5" />
              Export .txt
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            {menuOpen ? (
              <div
                role="menu"
                id={menuId}
                aria-labelledby={triggerId}
                className="pixel-box-sm absolute top-full right-0 z-20 mt-1 w-40"
                onKeyDown={handleMenuKeyDown}
              >
                {EXPORT_SCOPES.map((scope, index) => (
                  <button
                    key={scope.value}
                    ref={(element) => {
                      menuItemRefs.current[index] = element;
                    }}
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className="flex h-9 w-full items-center px-3 text-left text-xs text-[#1E1B24] hover:bg-[#D6D0BC] focus-visible:bg-[#D6D0BC] focus-visible:ring-2 focus-visible:ring-[#2B7A78] focus-visible:outline-none"
                    onClick={() => handleExportTxt(scope.value)}
                  >
                    {scope.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-[#575163]">
          No segments matched &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <div className="max-h-[540px] overflow-y-auto border-2 border-[#1E1B24] bg-[#FAF7ED]">
          {filtered.map((segment) => (
            <BilingualSegmentCard
              key={segment.id}
              segment={segment}
              isActive={activeSegmentId === segment.id}
              onSeek={onSeek}
              onSpeak={onSpeak}
            />
          ))}
        </div>
      )}
    </div>
  );
}
