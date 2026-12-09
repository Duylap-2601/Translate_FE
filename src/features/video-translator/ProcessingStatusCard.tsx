import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';
import type { ProcessingStage, ProcessingStatus } from '@/types/api';
import { stageLabel } from './processing-stage';

interface ProcessingStatusCardProps {
  status: ProcessingStatus;
  stage: ProcessingStage | null;
  progress: number | null;
}

/**
 * Pending processing surface for a QUEUED/PROCESSING video. The stage label and
 * the percent both come from the server (`stage`, `progress`); the card has no
 * action — retry lives in the FAILED alert only.
 */
export function ProcessingStatusCard({
  status,
  stage,
  progress,
}: ProcessingStatusCardProps) {
  const percent = progress ?? 0;

  return (
    <Card className="border-[#2BC4B8]/35 bg-[#D2F5F2]/40">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Spinner label={stageLabel(stage, status)} />
          <span className="font-mono-time rounded-full bg-[#FAF7ED] px-2.5 py-0.5 text-xs font-bold text-[#144B48]">
            {percent}%
          </span>
        </div>
        <Progress value={percent} />
      </CardContent>
    </Card>
  );
}
