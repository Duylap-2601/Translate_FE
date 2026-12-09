import { Badge, type BadgeProps } from '@/components/ui/badge';
import type { MeetingStatus, ProcessingStatus, SegmentStatus } from '@/types/api';

type AnyStatus = ProcessingStatus | MeetingStatus | SegmentStatus | string;

const STATUS_STYLE: Record<string, { label: string; variant: BadgeProps['variant'] }> = {
  QUEUED: { label: 'Queued', variant: 'warning' },
  PROCESSING: { label: 'Processing', variant: 'info' },
  COMPLETED: { label: 'Done', variant: 'success' },
  FAILED: { label: 'Failed', variant: 'danger' },
  SCHEDULED: { label: 'Ready', variant: 'outline' },
  RECORDING: { label: 'Live', variant: 'danger' },
  PARTIAL: { label: 'Partial', variant: 'warning' },
  FINAL: { label: 'Final', variant: 'success' },
};

export function StatusBadge({ status }: { status: AnyStatus | null | undefined }) {
  if (!status) return null;
  const config = STATUS_STYLE[status] ?? { label: status, variant: 'default' as const };
  return (
    <Badge variant={config.variant}>
      {status === 'RECORDING' ? (
        <span className="h-2 w-2 animate-pulse rounded-full bg-[#C94242]" />
      ) : null}
      {config.label}
    </Badge>
  );
}
