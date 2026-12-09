import type { HTMLAttributes } from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

type AlertVariant = 'info' | 'success' | 'warning' | 'danger';

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
  title?: string;
}

const variantStyles: Record<AlertVariant, string> = {
  info: 'border-[#2B7A78]/25 bg-[#D2F5F2]/65 text-[#144B48]',
  success: 'border-[#3B8754]/25 bg-[#D8F0DF]/80 text-[#184426]',
  warning: 'border-[#E09F3E]/35 bg-[#FFF0CC]/85 text-[#66410A]',
  danger: 'border-[#C94242]/25 bg-[#FFDFD3]/85 text-[#7E2121]',
};

const icons: Record<AlertVariant, typeof Info> = {
  info: Info,
  success: CheckCircle2,
  warning: TriangleAlert,
  danger: AlertCircle,
};

export function Alert({
  className,
  variant = 'info',
  title,
  children,
  ...props
}: AlertProps) {
  const Icon = icons[variant];

  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm shadow-[0_4px_12px_-6px_rgba(30,27,36,0.1)]',
        variantStyles[variant],
        className,
      )}
      {...props}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 leading-relaxed">
        {title ? <p className="text-sm font-bold tracking-tight">{title}</p> : null}
        <div className={title ? 'mt-1' : undefined}>{children}</div>
      </div>
    </div>
  );
}
