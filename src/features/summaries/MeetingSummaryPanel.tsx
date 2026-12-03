import { Check, CheckSquare, Copy, ListChecks, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import type { MeetingStatus, MeetingSummary } from '@/types/api';

interface MeetingSummaryPanelProps {
  summary: MeetingSummary | null;
  meetingStatus: MeetingStatus;
  hasSegments: boolean;
  onRefresh?: () => void;
}

export function MeetingSummaryPanel({
  summary,
  meetingStatus,
  hasSegments,
  onRefresh,
}: MeetingSummaryPanelProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!summary) return;
    const text = [
      'Overview:',
      summary.overview,
      '',
      'Key points:',
      ...summary.keyPoints.map((kp) => `- ${kp}`),
      '',
      'Action items:',
      ...summary.actionItems.map(
        (ai) => `- ${ai.description}${ai.owner ? ` (@${ai.owner})` : ''}`,
      ),
    ].join('\n');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  if (!summary) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#2B7A78]" />
            Meeting summary
          </CardTitle>
          <CardDescription>
            Overview, key points, and action items generated once the session ends.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {meetingStatus === 'COMPLETED' && hasSegments ? (
            <div className="pixel-box-sm flex flex-col items-start gap-3 bg-[#D5ECEA] p-4">
              <Spinner label="Generating summary..." />
              {onRefresh ? (
                <Button variant="outline" size="sm" onClick={onRefresh}>
                  Check for summary
                </Button>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-[#575163]">
              {meetingStatus === 'COMPLETED'
                ? 'No transcript segments were recorded, so no summary is available.'
                : 'Stop the session to generate the meeting summary and action items.'}
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#2B7A78]" />
            Meeting summary
          </CardTitle>
          <CardDescription>Extracted from the saved meeting transcript.</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => void handleCopy()}>
          {copied ? (
            <Check className="h-3.5 w-3.5 text-[#3B8754]" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="max-w-prose">
          <h4 className="font-pixel text-xs font-bold text-[#1E1B24]">Overview</h4>
          <p className="mt-1.5 text-sm leading-relaxed text-[#3E394A]">
            {summary.overview}
          </p>
        </div>

        <div className="max-w-prose">
          <h4 className="font-pixel flex items-center gap-1.5 text-xs font-bold text-[#1E1B24]">
            <ListChecks className="h-4 w-4 text-[#2B7A78]" />
            Key points
          </h4>
          {summary.keyPoints.length === 0 ? (
            <p className="mt-1.5 text-sm text-[#575163]">No key points listed.</p>
          ) : (
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[#3E394A]">
              {summary.keyPoints.map((point, index) => (
                <li key={index}>{point}</li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h4 className="font-pixel flex items-center gap-1.5 text-xs font-bold text-[#1E1B24]">
            <CheckSquare className="h-4 w-4 text-[#2B7A78]" />
            Action items
          </h4>
          {summary.actionItems.length === 0 ? (
            <p className="mt-1.5 text-sm text-[#575163]">No action items identified.</p>
          ) : (
            <ul className="mt-2 divide-y-2 divide-[#1E1B24] border-2 border-[#1E1B24] bg-[#E6E2D3]">
              {summary.actionItems.map((item, index) => (
                <li
                  key={index}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm text-[#1E1B24]"
                >
                  <span>{item.description}</span>
                  {item.owner ? <Badge variant="info">{item.owner}</Badge> : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
