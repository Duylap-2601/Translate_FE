import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'border border-[#21615F] bg-[#2B7A78] text-[#FAF7ED] shadow-[0_6px_14px_-6px_rgba(43,122,120,0.48),inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-[#21615F] hover:shadow-[0_10px_20px_-8px_rgba(43,122,120,0.55)] focus-visible:ring-[#1E1B24] disabled:border-transparent disabled:bg-[#8BB5B3] disabled:shadow-none',
  secondary:
    'border border-[#1E1B24] bg-[#1E1B24] text-[#FAF7ED] shadow-[0_6px_14px_-6px_rgba(30,27,36,0.34),inset_0_1px_0_rgba(255,255,255,0.16)] hover:bg-[#332E3D] focus-visible:ring-[#2B7A78] disabled:border-transparent disabled:bg-[#7B7588] disabled:shadow-none',
  outline:
    'border border-[#918A78] bg-[#FAF7ED] text-[#1E1B24] shadow-[0_2px_6px_-2px_rgba(30,27,36,0.08),inset_0_1px_0_rgba(255,255,255,0.8)] hover:border-[#6F6858] hover:bg-[#F2EDE0] focus-visible:ring-[#2B7A78] disabled:text-[#7B7588] disabled:shadow-none',
  ghost:
    'border border-transparent text-[#3E394A] hover:bg-[#E7E1D1] hover:text-[#1E1B24] focus-visible:ring-[#2B7A78]',
  danger:
    'border border-[#A63232] bg-[#C94242] text-[#FAF7ED] shadow-[0_6px_14px_-6px_rgba(201,66,66,0.42),inset_0_1px_0_rgba(255,255,255,0.2)] hover:bg-[#A63232] focus-visible:ring-[#1E1B24] disabled:border-transparent disabled:bg-[#E19A9A] disabled:shadow-none',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-9 px-4 text-sm',
  lg: 'h-11 px-5 text-sm',
  icon: 'h-8 w-8',
};

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'studio-btn inline-flex items-center justify-center gap-2 font-semibold tracking-tight cursor-pointer disabled:cursor-not-allowed disabled:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--px-canvas)]',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    />
  );
}
