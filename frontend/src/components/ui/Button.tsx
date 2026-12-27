import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from './cn';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'success'
  | 'warning';

export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-clinical-600 text-white border border-clinical-600 hover:bg-clinical-700 hover:border-clinical-700 active:bg-clinical-800 shadow-xs',
  secondary:
    'bg-cypress-900 text-white border border-cypress-900 hover:bg-cypress-800 hover:border-cypress-800 shadow-xs',
  outline:
    'bg-white text-ink-900 border border-porcelain-300 hover:bg-porcelain-50 hover:border-ink-400',
  ghost:
    'bg-transparent text-ink-700 border border-transparent hover:bg-porcelain-100 hover:text-ink-950',
  danger:
    'bg-alert-600 text-white border border-alert-600 hover:bg-alert-700 hover:border-alert-700 shadow-xs',
  success:
    'bg-healthy-700 text-white border border-healthy-700 hover:bg-emerald-800 hover:border-emerald-800 shadow-xs',
  warning:
    'bg-caution-700 text-white border border-caution-700 hover:bg-amber-800 hover:border-amber-800 shadow-xs'
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'min-h-7 max-md:min-h-9 px-2.5 py-1 text-xs rounded-[8px] gap-1.5',
  sm: 'min-h-8 max-md:min-h-9 px-3 py-1.5 text-xs rounded-[9px] gap-1.5',
  md: 'min-h-9 px-4 py-2 text-sm rounded-[10px] gap-2',
  lg: 'min-h-11 px-5 py-2.5 text-sm rounded-[11px] gap-2'
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    leftIcon,
    rightIcon,
    fullWidth = false,
    disabled,
    type = 'button',
    className,
    children,
    ...props
  },
  ref
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center font-semibold leading-none whitespace-nowrap transition-colors duration-150 cursor-pointer select-none',
        'disabled:opacity-55 disabled:cursor-not-allowed disabled:pointer-events-none',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && 'w-full',
        className
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0 inline-flex items-center">{leftIcon}</span>
      )}
      {children && <span>{children}</span>}
      {!loading && rightIcon && (
        <span className="shrink-0 inline-flex items-center">{rightIcon}</span>
      )}
    </button>
  );
});

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'outline' | 'ghost' | 'danger' | 'dark';
  size?: 'sm' | 'md';
}

const ICON_BTN_VARIANTS: Record<NonNullable<IconButtonProps['variant']>, string> = {
  outline: 'bg-white text-ink-700 border border-porcelain-300 hover:bg-porcelain-50 hover:text-ink-950',
  ghost: 'bg-transparent text-ink-500 border border-transparent hover:bg-porcelain-100 hover:text-ink-900',
  danger: 'bg-alert-50 text-alert-700 border border-alert-200 hover:bg-alert-600 hover:text-white',
  dark: 'bg-cypress-800 text-porcelain-100 border border-cypress-700 hover:bg-cypress-700 hover:text-white'
};

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant = 'ghost', size = 'md', type = 'button', className, children, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex items-center justify-center rounded-[10px] transition-colors duration-150 cursor-pointer shrink-0',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        size === 'sm' ? 'w-8 h-8 max-md:w-9 max-md:h-9' : 'w-9 h-9',
        ICON_BTN_VARIANTS[variant],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
});
