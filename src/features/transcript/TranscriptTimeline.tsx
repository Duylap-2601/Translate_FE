import { Check, Copy, Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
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

export function TranscriptTimeline({
  segments,
  activeSegmentId,
  onSeek,
  onSpeak,
  title = 'transcript',
}: TranscriptTimelineProps) {
  const [query, setQuery] = useState('');
  const [copiedAll, setCopiedAll] = useState(false);
  const debouncedQuery = useDebounce(query, 150).trim().toLowerCase();

  const filtered = useMemo(() => {
    if (!debouncedQuery) return segments;
    return segments.filter(
      (s) =>
        s.sourceText.toLowerCase().includes(debouncedQuery) ||
        (s.translatedText ?? '').toLowerCase().includes(debouncedQuery),
    );
  }, [segments, debouncedQuery]);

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
        <div className="flex items-center gap-2">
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
