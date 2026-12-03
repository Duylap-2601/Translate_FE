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
        'h-4 w-full border-2 border-[#1E1B24] bg-[#E6E2D3] p-0.5',
        className,
      )}
    >
      <div
        className="h-full bg-[#2B7A78] transition-all duration-200"
        style={{
          width: `${clamped}%`,
          backgroundImage:
            'repeating-linear-gradient(90deg, #2B7A78 0px, #2B7A78 8px, #21615F 8px, #21615F 10px)',
        }}
      />
    </div>
  );
}
