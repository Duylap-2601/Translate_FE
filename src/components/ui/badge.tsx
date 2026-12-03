import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type BadgeVariant = 'default' | 'info' | 'success' | 'warning' | 'danger' | 'outline';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variantClasses: Record<BadgeVariant, string> = {
  default: 'bg-[#D6D0BC] text-[#1E1B24]',
  info: 'bg-[#D5ECEA] text-[#174E4C]',
  success: 'bg-[#CDE8D6] text-[#1F5330]',
  warning: 'bg-[#F8E2B4] text-[#6E450A]',
  danger: 'bg-[#F5CECE] text-[#7E2121]',
  outline: 'bg-[#FAF7ED] text-[#1E1B24]',
};

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'font-pixel inline-flex items-center gap-1.5 border-2 border-[#1E1B24] px-2 py-0.5 text-[10px] leading-tight',
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}
