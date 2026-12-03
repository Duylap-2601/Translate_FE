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
    'pixel-btn bg-[#2B7A78] text-[#FAF7ED] hover:bg-[#21615F] focus-visible:ring-[#1E1B24] disabled:bg-[#8BB5B3]',
  secondary:
    'pixel-btn bg-[#1E1B24] text-[#FAF7ED] hover:bg-[#332E3D] focus-visible:ring-[#2B7A78] disabled:bg-[#7B7588]',
  outline:
    'pixel-btn bg-[#FAF7ED] text-[#1E1B24] hover:bg-[#D6D0BC] focus-visible:ring-[#2B7A78] disabled:text-[#7B7588]',
  ghost:
    'border-2 border-transparent text-[#1E1B24] hover:border-[#1E1B24] hover:bg-[#D6D0BC] focus-visible:ring-[#2B7A78]',
  danger:
    'pixel-btn bg-[#C94242] text-[#FAF7ED] hover:bg-[#A63232] focus-visible:ring-[#1E1B24] disabled:bg-[#E19A9A]',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-9 px-3.5 text-xs',
  lg: 'h-10 px-4 text-sm',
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
        'font-pixel inline-flex items-center justify-center gap-2 font-normal transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#E6E2D3]',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    />
  );
}
