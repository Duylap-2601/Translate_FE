import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export type ClayButtonVariant = 'primary' | 'ink';
export type ClayButtonSize = 'sm' | 'md' | 'lg';

/**
 * Landing-local clay pill controls (ADR-007 / ADR-008). `ui/button` is built
 * on `.studio-btn` for workspace forms and toolbars, while landing uses pills.
 */
export const CLAY_BUTTON_BASE =
  'clay-button inline-flex items-center justify-center gap-2 font-bold';

const CLAY_BUTTON_VARIANTS: Record<ClayButtonVariant, string> = {
  primary: 'clay-focus bg-[var(--clay-coral)] text-[var(--px-ink)] hover:bg-[var(--clay-coral-hover)]',
  ink: 'clay-focus-ink bg-[var(--px-ink)] text-[var(--px-surface)] hover:bg-[var(--clay-ink-hover)]',
};

const CLAY_BUTTON_SIZES: Record<ClayButtonSize, string> = {
  sm: 'h-11 px-5 text-sm',
  md: 'h-12 px-6 text-sm',
  lg: 'h-14 px-7 text-base',
};

interface ClayButtonLinkProps {
  to: string;
  variant?: ClayButtonVariant;
  size?: ClayButtonSize;
  className?: string;
  children: ReactNode;
}

export function ClayButtonLink({
  to,
  variant = 'primary',
  size = 'md',
  className,
  children,
}: ClayButtonLinkProps) {
  return (
    <Link
      to={to}
      className={cn(
        CLAY_BUTTON_BASE,
        CLAY_BUTTON_VARIANTS[variant],
        CLAY_BUTTON_SIZES[size],
        className,
      )}
    >
      {children}
    </Link>
  );
}

type ClayButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ClayButtonVariant;
  size?: ClayButtonSize;
};

export function ClayButton({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ClayButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        CLAY_BUTTON_BASE,
        CLAY_BUTTON_VARIANTS[variant],
        CLAY_BUTTON_SIZES[size],
        className,
      )}
      {...props}
    />
  );
}

interface ClayTextLinkProps {
  to: string;
  /** Ink ring inside the coral band; --px-primary fails 3:1 against coral. */
  ring?: 'primary' | 'ink';
  className?: string;
  children: ReactNode;
}

export function ClayTextLink({
  to,
  ring = 'primary',
  className,
  children,
}: ClayTextLinkProps) {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex min-h-11 items-center rounded-full px-2 text-sm font-bold text-[var(--px-ink)] underline decoration-2 underline-offset-4 hover:decoration-4',
        ring === 'ink' ? 'clay-focus-ink' : 'clay-focus',
        className,
      )}
    >
      {children}
    </Link>
  );
}
