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
        'pixel-inset flex h-9 w-full bg-[#FAF7ED] px-3 py-1.5 text-sm text-[#1E1B24] placeholder:text-[#7B7588] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78] disabled:cursor-not-allowed disabled:bg-[#D6D0BC] disabled:text-[#575163]',
        className,
      )}
      {...props}
    />
  );
}
