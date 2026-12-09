import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type BadgeVariant = 'default' | 'info' | 'success' | 'warning' | 'danger' | 'outline';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variantClasses: Record<BadgeVariant, string> = {
  default: 'border-[#D4CCB8] bg-[#EFEAE0] text-[#3E394A]',
  info: 'border-[#2B7A78]/25 bg-[#D2F5F2] text-[#144B48]',
  success: 'border-[#3B8754]/25 bg-[#D8F0DF] text-[#1D5430]',
  warning: 'border-[#E09F3E]/35 bg-[#FFF0CC] text-[#734A08]',
  danger: 'border-[#C94242]/25 bg-[#FFDFD3] text-[#7E2121]',
  outline: 'border-[#D4CCB8] bg-[#FAF7ED] text-[#3E394A]',
};

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-tight',
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}
