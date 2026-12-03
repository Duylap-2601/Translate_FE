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
        'pixel-inset flex h-9 w-full bg-[#FAF7ED] px-3 py-1.5 text-sm text-[#1E1B24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78] disabled:cursor-not-allowed disabled:bg-[#D6D0BC]',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}
