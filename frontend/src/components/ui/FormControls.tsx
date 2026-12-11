import React, { useId } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { cn } from './cn';

const BASE_CONTROL_STYLE =
  'w-full bg-white text-ink-900 placeholder:text-ink-400 border rounded-[10px] text-sm transition-colors duration-150 ' +
  'focus:outline-none focus:ring-3 disabled:bg-porcelain-100 disabled:text-ink-500 disabled:cursor-not-allowed';

const DEFAULT_BORDER_STYLE =
  'border-porcelain-300 hover:border-ink-400 focus:border-clinical-600 focus:ring-clinical-600/15';

const ERROR_CONTROL_STYLE =
  'border-alert-600 hover:border-alert-700 focus:border-alert-600 focus:ring-alert-600/15';

export interface FormFieldProps {
  label?: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  className?: string;
  children: React.ReactNode;
}

export function FormField({
  label,
  htmlFor,
  required,
  hint,
  error,
  className,
  children
}: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="block text-xs font-semibold text-ink-700 tracking-[0.01em]"
        >
          {label}
          {required && (
            <span className="text-alert-600 ms-1" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-alert-700">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-ink-500">{hint}</p>
      )}
    </div>
  );
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  startAdornment?: React.ReactNode;
  endAdornment?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { hasError, startAdornment, endAdornment, className, ...props },
  ref
) {
  if (startAdornment || endAdornment) {
    return (
      <div className="relative flex items-center">
        {startAdornment && (
          <span className="pointer-events-none absolute start-3 inline-flex items-center text-ink-400">
            {startAdornment}
          </span>
        )}
        <input
          ref={ref}
          aria-invalid={hasError || undefined}
          className={cn(
            BASE_CONTROL_STYLE,
            hasError ? ERROR_CONTROL_STYLE : DEFAULT_BORDER_STYLE,
            'min-h-9 py-2 px-3',
            startAdornment ? 'ps-9' : '',
            endAdornment ? 'pe-9' : '',
            className
          )}
          {...props}
        />
        {endAdornment && (
          <span className="absolute end-2.5 inline-flex items-center text-ink-400">
            {endAdornment}
          </span>
        )}
      </div>
    );
  }

  return (
    <input
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        BASE_CONTROL_STYLE,
        hasError ? ERROR_CONTROL_STYLE : DEFAULT_BORDER_STYLE,
        'min-h-9 px-3 py-2',
        className
      )}
      {...props}
    />
  );
});

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { hasError, className, children, ...props },
  ref
) {
  return (
    <div className={cn('relative w-full', className)}>
      <select
        ref={ref}
        aria-invalid={hasError || undefined}
        className={cn(
          BASE_CONTROL_STYLE,
          hasError ? ERROR_CONTROL_STYLE : DEFAULT_BORDER_STYLE,
          'appearance-none min-h-9 ps-3 pe-9 py-2 cursor-pointer'
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none w-4 h-4 text-ink-400 absolute end-3 top-1/2 -translate-y-1/2"
      />
    </div>
  );
});

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { hasError, rows = 3, className, ...props },
  ref
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={hasError || undefined}
      className={cn(
        BASE_CONTROL_STYLE,
        hasError ? ERROR_CONTROL_STYLE : DEFAULT_BORDER_STYLE,
        'px-3 py-2 resize-y leading-relaxed',
        className
      )}
      {...props}
    />
  );
});

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  description?: string;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, id, className, ...props },
  ref
) {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <label
      htmlFor={inputId}
      className={cn(
        'inline-flex items-start gap-2.5 cursor-pointer select-none text-sm text-ink-900',
        props.disabled && 'opacity-55 cursor-not-allowed',
        className
      )}
    >
      <input
        ref={ref}
        id={inputId}
        type="checkbox"
        className="mt-0.5 w-4 h-4 rounded border-porcelain-300 accent-clinical-600 cursor-pointer shrink-0"
        {...props}
      />
      <span className="leading-snug">
        <span className="font-medium block">{label}</span>
        {description && <span className="text-xs text-ink-500 block mt-0.5">{description}</span>}
      </span>
    </label>
  );
});

export interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  value: string;
  onClear?: () => void;
  clearLabel?: string;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { value, onClear, clearLabel, className, ...props },
  ref
) {
  const { t } = useLanguage();
  const resolvedClearLabel = clearLabel ?? t('common.clearSearch');

  return (
    <div className={cn('relative flex items-center', className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none w-4 h-4 text-ink-400 absolute start-3"
      />
      <input
        ref={ref}
        type="search"
        value={value}
        className={cn(
          BASE_CONTROL_STYLE,
          DEFAULT_BORDER_STYLE,
          'min-h-9 py-2 ps-9',
          value && onClear ? 'pe-9' : 'pe-3'
        )}
        {...props}
      />
      {value && onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label={resolvedClearLabel}
          className="absolute end-2 inline-flex items-center justify-center w-6 h-6 rounded-md text-ink-400 hover:text-ink-900 hover:bg-porcelain-100 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
});
