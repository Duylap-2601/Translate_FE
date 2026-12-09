import type { InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Input({
  className,
  type = 'text',
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        'studio-inset flex h-10 w-full px-3.5 py-2 text-sm text-[#1E1B24] placeholder:text-[#665F73] transition-colors focus-visible:border-[#2B7A78] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78]/25 disabled:cursor-not-allowed disabled:bg-[#EFEBE0] disabled:text-[#575163]',
        className,
      )}
      {...props}
    />
  );
}
