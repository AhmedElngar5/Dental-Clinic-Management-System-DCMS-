import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  X,
  XCircle
} from 'lucide-react';
import { useLanguage } from '../../i18n';
import { cn } from './cn';

export type AlertVariant = 'info' | 'success' | 'warning' | 'danger';

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
  title?: string;
  dismissible?: boolean;
  onDismiss?: () => void;
  dismissLabel?: string;
}

const ALERT_STYLES: Record<
  AlertVariant,
  { container: string; iconColor: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  info: {
    container: 'bg-enamel-50 border-enamel-200 text-enamel-700',
    iconColor: 'text-enamel-700',
    Icon: Info
  },
  success: {
    container: 'bg-healthy-50 border-healthy-200 text-healthy-700',
    iconColor: 'text-healthy-700',
    Icon: CheckCircle2
  },
  warning: {
    container: 'bg-caution-50 border-caution-200 text-caution-700',
    iconColor: 'text-caution-700',
    Icon: AlertTriangle
  },
  danger: {
    container: 'bg-alert-50 border-alert-200 text-alert-700',
    iconColor: 'text-alert-600',
    Icon: XCircle
  }
};

export function Alert({
  variant = 'info',
  title,
  dismissible = false,
  onDismiss,
  dismissLabel,
  className,
  children,
  ...props
}: AlertProps) {
  const { t } = useLanguage();
  const { container, iconColor, Icon } = ALERT_STYLES[variant];
  const resolvedDismissLabel = dismissLabel ?? t('common.dismissAlert');

  return (
    <div
      role={variant === 'danger' || variant === 'warning' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 px-3.5 py-3 rounded-[10px] border text-sm',
        container,
        className
      )}
      {...props}
    >
      <Icon className={cn('w-4 h-4 shrink-0 mt-0.5', iconColor)} aria-hidden="true" />
      <div className="flex-1 min-w-0">
        {title && <div className="font-semibold leading-snug mb-0.5">{title}</div>}
        <div className="text-xs sm:text-sm leading-relaxed">{children}</div>
      </div>
      {dismissible && onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={resolvedDismissLabel}
          className="shrink-0 w-8 h-8 max-md:w-9 max-md:h-9 -my-1 -me-1 inline-flex items-center justify-center rounded-md opacity-75 hover:opacity-100 hover:bg-black/5 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

/**
 * Persistent high-visibility dental clinical safety banner for allergies,
 * anticoagulants, and chronic conditions (crimson logical-start bar).
 */
export interface MedicalSafetyBannerProps {
  allergies?: string | null;
  chronicConditions?: string | null;
  title?: string;
  allergiesLabel?: string;
  conditionsLabel?: string;
  className?: string;
}

export function MedicalSafetyBanner({
  allergies,
  chronicConditions,
  title,
  allergiesLabel,
  conditionsLabel,
  className
}: MedicalSafetyBannerProps) {
  const { t } = useLanguage();
  if (!allergies && !chronicConditions) return null;

  const resolvedTitle = title ?? t('safety.title');
  const resolvedAllergiesLabel = allergiesLabel ?? t('safety.allergies');
  const resolvedConditionsLabel = conditionsLabel ?? t('safety.chronicConditions');

  return (
    <div
      role="alert"
      className={cn(
        'dcms-safety-strip rounded-[10px] border border-alert-200 bg-alert-50 px-4 py-3 text-alert-700',
        className
      )}
    >
      <div className="flex items-start gap-3">
        <span className="w-8 h-8 rounded-lg bg-alert-600/10 text-alert-600 flex items-center justify-center shrink-0">
          <ShieldAlert className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-xs font-bold ltr:uppercase ltr:tracking-wider text-alert-700">
            {resolvedTitle}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-900">
            {allergies && (
              <div>
                <span className="font-semibold text-alert-700">{resolvedAllergiesLabel}: </span>
                <span>{allergies}</span>
              </div>
            )}
            {chronicConditions && (
              <div>
                <span className="font-semibold text-alert-700">{resolvedConditionsLabel}: </span>
                <span>{chronicConditions}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
