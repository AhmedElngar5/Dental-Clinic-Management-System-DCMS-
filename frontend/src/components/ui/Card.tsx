import React from 'react';
import { Loader2 } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { cn } from './cn';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const CARD_PADDING = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6'
} as const;

export function Card({ padding = 'md', className, children, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'bg-white border border-porcelain-200 rounded-[14px] shadow-[var(--shadow-surface)]',
        CARD_PADDING[padding],
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface CardHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}

export function CardHeader({ title, subtitle, action, className }: CardHeaderProps) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 mb-4', className)}>
      <div className="min-w-0">
        <h2 className="text-base font-bold text-ink-950 leading-snug">{title}</h2>
        {subtitle && <p className="text-xs text-ink-500 mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </div>
  );
}

export type StatTone = 'clinical' | 'healthy' | 'info' | 'warning' | 'danger' | 'neutral';

const STAT_TONES: Record<StatTone, { iconBg: string; accent: string }> = {
  clinical: { iconBg: 'bg-clinical-50 text-clinical-700 border-clinical-200', accent: 'bg-clinical-600' },
  healthy: { iconBg: 'bg-healthy-50 text-healthy-700 border-healthy-200', accent: 'bg-healthy-700' },
  info: { iconBg: 'bg-enamel-50 text-enamel-700 border-enamel-200', accent: 'bg-enamel-700' },
  warning: { iconBg: 'bg-caution-50 text-caution-700 border-caution-200', accent: 'bg-caution-700' },
  danger: { iconBg: 'bg-alert-50 text-alert-700 border-alert-200', accent: 'bg-alert-600' },
  neutral: { iconBg: 'bg-porcelain-100 text-ink-700 border-porcelain-200', accent: 'bg-ink-500' }
};

export interface StatCardProps {
  label: string;
  value: string | number;
  helper?: string;
  icon?: React.ReactNode;
  tone?: StatTone;
  className?: string;
}

export function StatCard({
  label,
  value,
  helper,
  icon,
  tone = 'clinical',
  className
}: StatCardProps) {
  const palette = STAT_TONES[tone];
  return (
    <div
      className={cn(
        'relative overflow-hidden bg-white border border-porcelain-200 rounded-[14px] p-4 shadow-[var(--shadow-surface)]',
        className
      )}
    >
      <div className={cn('absolute inset-x-0 top-0 h-[3px]', palette.accent)} aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-ink-500 tracking-[0.01em] truncate">
            {label}
          </div>
          <div className="text-[1.625rem] leading-8 font-bold text-ink-950 dcms-tabular mt-1.5">
            {value}
          </div>
          {helper && <div className="text-xs text-ink-500 mt-1 leading-snug">{helper}</div>}
        </div>
        {icon && (
          <div
            className={cn(
              'w-10 h-10 rounded-[10px] border flex items-center justify-center shrink-0',
              palette.iconBg
            )}
          >
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumb?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  breadcrumb,
  actions,
  className
}: PageHeaderProps) {
  return (
    <div className={cn('space-y-2', className)}>
      {breadcrumb}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-ink-950 tracking-tight leading-8">{title}</h1>
          {subtitle && <p className="text-sm text-ink-500 mt-1">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 max-w-full">{actions}</div>}
      </div>
    </div>
  );
}

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'bg-white border border-dashed border-porcelain-300 rounded-[14px] px-6 py-10 text-center flex flex-col items-center justify-center',
        className
      )}
    >
      {icon && (
        <div className="w-11 h-11 rounded-[12px] bg-porcelain-100 text-ink-500 flex items-center justify-center mb-3">
          {icon}
        </div>
      )}
      <h3 className="text-sm font-bold text-ink-900">{title}</h3>
      {description && (
        <p className="text-xs text-ink-500 max-w-md mt-1 leading-relaxed">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingState({
  label,
  className
}: {
  label?: string;
  className?: string;
}) {
  const { t } = useLanguage();
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-center justify-center gap-2.5 py-10 text-sm text-ink-500',
        className
      )}
    >
      <Loader2 className="w-4 h-4 animate-spin text-clinical-600 shrink-0" aria-hidden="true" />
      <span>{label ?? t('common.loading')}</span>
    </div>
  );
}
