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
    <div className="pixel-inset flex flex-col items-start justify-center px-5 py-7">
      <div className="flex items-center gap-2.5 text-[#2B7A78]">
        <Icon className="h-5 w-5" aria-hidden="true" />
        <h3 className="font-pixel text-xs font-bold text-[#1E1B24]">{title}</h3>
      </div>
      <p className="mt-1.5 max-w-md text-sm text-[#575163]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
