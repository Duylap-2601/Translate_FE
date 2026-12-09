import { cn } from '@/lib/utils';

interface ProgressProps {
  value: number;
  className?: string;
}

export function Progress({ value, className }: ProgressProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        'h-2.5 w-full overflow-hidden rounded-full bg-[#E0D9C6] shadow-[inset_0_1px_2px_rgba(30,27,36,0.1)]',
        className,
      )}
    >
      <div
        className="h-full rounded-full bg-gradient-to-r from-[#2B7A78] to-[#2BC4B8] transition-all duration-300 ease-out"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
