import { Check, Copy, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { cn, formatTimestampMs } from '@/lib/utils';
import type { TranscriptSegment } from '@/types/api';

interface BilingualSegmentCardProps {
  segment: TranscriptSegment;
  isActive?: boolean;
  onSeek?: (startMs: number) => void;
  onSpeak?: (text: string) => void;
}

export function BilingualSegmentCard({
  segment,
  isActive = false,
  onSeek,
  onSpeak,
}: BilingualSegmentCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const text = segment.translatedText
      ? `${segment.sourceText}\n${segment.translatedText}`
      : segment.sourceText;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const canSeek = Boolean(onSeek && segment.startMs !== null && segment.startMs !== undefined);

  return (
    <div
      className={cn(
        'group grid grid-cols-1 gap-2 border-b-2 border-[#1E1B24] px-3 py-3 transition-colors last:border-b-0 sm:grid-cols-[7.75rem_1fr_auto] sm:items-start sm:gap-4',
        isActive ? 'bg-[#D5ECEA] border-l-4 border-l-[#2B7A78]' : 'hover:bg-[#EFECE1]',
      )}
    >
      <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-start sm:gap-1">
        {canSeek ? (
          <button
            type="button"
            onClick={() => onSeek?.(segment.startMs ?? 0)}
            className="font-mono-time border border-[#1E1B24] bg-[#FAF7ED] px-1.5 py-0.5 text-xs font-medium text-[#2B7A78] hover:bg-[#D5ECEA] cursor-pointer"
            title="Jump to timestamp"
          >
            {formatTimestampMs(segment.startMs)}
            {segment.endMs !== null ? ` – ${formatTimestampMs(segment.endMs)}` : ''}
          </button>
        ) : (
          <span className="font-mono-time text-xs text-[#575163]">
            {formatTimestampMs(segment.startMs)}
            {segment.endMs !== null ? ` – ${formatTimestampMs(segment.endMs)}` : ''}
          </span>
        )}
        {segment.speakerId ? (
          <span className="font-pixel border border-[#1E1B24] bg-[#D6D0BC] px-1.5 py-0.5 text-[10px] text-[#1E1B24]">
            {segment.speakerId}
          </span>
        ) : null}
      </div>

      <div className="min-w-0 max-w-prose">
        {segment.translatedText ? (
          <>
            <p className="text-sm font-semibold leading-relaxed text-[#1E1B24]">
              {segment.translatedText}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#575163]">
              {segment.sourceText}
            </p>
          </>
        ) : (
          <p className="text-sm leading-relaxed text-[#1E1B24]">{segment.sourceText}</p>
        )}
      </div>

      <div className="flex items-center gap-1 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
        {onSpeak && segment.translatedText ? (
          <button
            type="button"
            onClick={() => onSpeak(segment.translatedText ?? '')}
            className="border border-transparent p-1.5 text-[#575163] hover:border-[#1E1B24] hover:bg-[#FAF7ED] hover:text-[#2B7A78] cursor-pointer"
            title="Read translation aloud"
            aria-label="Read translation aloud"
          >
            <Volume2 className="h-3.5 w-3.5" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={handleCopy}
          className="border border-transparent p-1.5 text-[#575163] hover:border-[#1E1B24] hover:bg-[#FAF7ED] hover:text-[#1E1B24] cursor-pointer"
          title="Copy segment"
          aria-label="Copy segment"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-[#3B8754]" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </div>
  );
}
