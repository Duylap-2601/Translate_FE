import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SpinnerProps {
  className?: string;
  label?: string;
}

export function Spinner({ className, label }: SpinnerProps) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-sm text-[#575163]', className)}>
      <Loader2 className="h-4 w-4 animate-spin text-[#2B7A78]" aria-hidden="true" />
      {label ? <span className="text-sm font-medium text-[#3E394A]">{label}</span> : null}
    </span>
  );
}
