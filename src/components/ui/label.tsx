import type { LabelHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn('font-pixel block text-xs font-normal text-[#1E1B24]', className)}
      {...props}
    />
  );
}
