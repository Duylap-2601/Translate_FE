import type { SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'studio-inset flex h-10 w-full px-3.5 py-2 text-sm text-[#1E1B24] transition-colors focus-visible:border-[#2B7A78] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78]/25 disabled:cursor-not-allowed disabled:bg-[#EFEBE0] disabled:text-[#575163]',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}
