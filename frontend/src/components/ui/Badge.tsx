import React from 'react';
import { useLanguage, type TranslationKey } from '../../i18n';
import { cn } from './cn';

export type BadgeVariant =
  | 'neutral'
  | 'primary'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger'
  | 'endo'
  | 'rail';

export type BadgeSize = 'xs' | 'sm';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  dot?: boolean;
  icon?: React.ReactNode;
}

const BADGE_STYLES: Record<BadgeVariant, { pill: string; dot: string }> = {
  neutral: {
    pill: 'bg-porcelain-100 text-ink-700 border-porcelain-200',
    dot: 'bg-ink-500'
  },
  primary: {
    pill: 'bg-clinical-50 text-clinical-700 border-clinical-200',
    dot: 'bg-clinical-600'
  },
  info: {
    pill: 'bg-enamel-50 text-enamel-700 border-enamel-200',
    dot: 'bg-blue-600'
  },
  success: {
    pill: 'bg-healthy-50 text-healthy-700 border-healthy-200',
    dot: 'bg-emerald-600'
  },
  warning: {
    pill: 'bg-caution-50 text-caution-700 border-caution-200',
    dot: 'bg-amber-600'
  },
  danger: {
    pill: 'bg-alert-50 text-alert-700 border-alert-200',
    dot: 'bg-alert-600'
  },
  endo: {
    pill: 'bg-endo-50 text-endo-700 border-endo-200',
    dot: 'bg-violet-600'
  },
  rail: {
    pill: 'bg-cypress-800 text-clinical-200 border-cypress-700',
    dot: 'bg-clinical-500'
  }
};

export function Badge({
  variant = 'neutral',
  size = 'sm',
  dot = false,
  icon,
  className,
  children,
  ...props
}: BadgeProps) {
  const style = BADGE_STYLES[variant];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap shrink-0 leading-none',
        size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
        style.pill,
        className
      )}
      {...props}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cn('w-1.5 h-1.5 rounded-full shrink-0', style.dot)}
        />
      )}
      {icon && <span className="shrink-0 inline-flex items-center">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

/**
 * Monospace tabular code pill for Patient Codes (PAT-0001), Doctor Codes (DOC-002),
 * Invoice Numbers (INV-2026-0001), and Prescription Numbers (RX-...).
 */
export interface CodePillProps extends React.HTMLAttributes<HTMLSpanElement> {
  code: string;
}

export function CodePill({ code, className, ...props }: CodePillProps) {
  return (
    <span
      dir="ltr"
      className={cn(
        'inline-flex items-center px-2 py-0.5 rounded-[7px] border border-porcelain-200 bg-porcelain-50',
        'font-mono text-xs font-semibold text-ink-900 tracking-tight dcms-tabular whitespace-nowrap shrink-0',
        className
      )}
      {...props}
    >
      {code}
    </span>
  );
}

/**
 * Dental-specific FDI tooth & surface identifier pill (e.g. "#16 · MO" or "#46 · O").
 */
export interface ToothBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  toothNumber: number;
  surfaces?: string | null;
  variant?: BadgeVariant;
}

export function ToothBadge({
  toothNumber,
  surfaces,
  variant = 'primary',
  className,
  ...props
}: ToothBadgeProps) {
  return (
    <Badge variant={variant} size="xs" className={cn('font-mono dcms-tabular', className)} {...props}>
      <span dir="ltr">
        #{toothNumber}
        {surfaces ? ` · ${surfaces}` : ''}
      </span>
    </Badge>
  );
}

const APPOINTMENT_STATUS_MAP: Record<number, { key: TranslationKey; variant: BadgeVariant }> = {
  1: { key: 'status.appointment.1', variant: 'info' },
  2: { key: 'status.appointment.2', variant: 'endo' },
  3: { key: 'status.appointment.3', variant: 'warning' },
  4: { key: 'status.appointment.4', variant: 'success' },
  5: { key: 'status.appointment.5', variant: 'neutral' },
  6: { key: 'status.appointment.6', variant: 'danger' },
  7: { key: 'status.appointment.7', variant: 'danger' }
};

export function AppointmentStatusBadge({ status, className }: { status: number; className?: string }) {
  const { t } = useLanguage();
  const entry = APPOINTMENT_STATUS_MAP[status];
  return (
    <Badge variant={entry?.variant ?? 'neutral'} dot className={className}>
      {entry ? t(entry.key) : t('common.unknown')}
    </Badge>
  );
}

const INVOICE_STATUS_MAP: Record<number, { key: TranslationKey; variant: BadgeVariant }> = {
  1: { key: 'status.invoice.1', variant: 'neutral' },
  2: { key: 'status.invoice.2', variant: 'info' },
  3: { key: 'status.invoice.3', variant: 'warning' },
  4: { key: 'status.invoice.4', variant: 'success' },
  5: { key: 'status.invoice.5', variant: 'danger' }
};

export function InvoiceStatusBadge({ status, className }: { status: number; className?: string }) {
  const { t } = useLanguage();
  const entry = INVOICE_STATUS_MAP[status];
  return (
    <Badge variant={entry?.variant ?? 'neutral'} dot className={className}>
      {entry ? t(entry.key) : t('common.unknown')}
    </Badge>
  );
}
