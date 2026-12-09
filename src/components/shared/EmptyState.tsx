import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CFC7B2] bg-[#F5F1E4] px-6 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#D2F5F2] text-[#2B7A78] shadow-[0_6px_12px_-6px_rgba(30,27,36,0.22),inset_0_2px_2px_rgba(255,255,255,0.7)]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-bold tracking-tight text-[#1E1B24]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#575163]">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
