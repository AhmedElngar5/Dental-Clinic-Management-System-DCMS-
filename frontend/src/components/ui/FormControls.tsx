import React, { createContext, useContext, useId, useState } from 'react';
import { ChevronDown, Eye, EyeOff, Search, X } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { cn } from './cn';

interface FormFieldContextValue {
  controlId: string;
  hasError: boolean;
  describedBy?: string;
}

export const FormFieldContext = createContext<FormFieldContextValue | null>(null);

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
  const autoId = useId();
  const controlId = htmlFor ?? autoId;
  const msgId = `${controlId}-msg`;
  const hasError = Boolean(error);
  const describedBy = error || hint ? msgId : undefined;

  return (
    <FormFieldContext.Provider value={{ controlId, hasError, describedBy }}>
      <div className={cn('space-y-1.5', className)}>
        {label && (
          <label
            htmlFor={controlId}
            className="block text-xs font-semibold text-ink-700 ltr:tracking-[0.01em]"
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
          <p id={msgId} role="alert" className="text-xs font-medium text-alert-700">
            {error}
          </p>
        ) : (
          hint && (
            <p id={msgId} className="text-xs text-ink-500">
              {hint}
            </p>
          )
        )}
      </div>
    </FormFieldContext.Provider>
  );
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  startAdornment?: React.ReactNode;
  endAdornment?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { hasError, startAdornment, endAdornment, id, className, ...props },
  ref
) {
  const fieldCtx = useContext(FormFieldContext);
  const resolvedId = id ?? fieldCtx?.controlId;
  const resolvedError = hasError ?? fieldCtx?.hasError ?? false;
  const describedBy = props['aria-describedby'] ?? fieldCtx?.describedBy;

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
          id={resolvedId}
          aria-invalid={resolvedError || undefined}
          aria-describedby={describedBy}
          className={cn(
            BASE_CONTROL_STYLE,
            resolvedError ? ERROR_CONTROL_STYLE : DEFAULT_BORDER_STYLE,
            'min-h-9 py-2 px-3',
            startAdornment ? 'ps-9' : '',
            endAdornment ? 'pe-10' : '',
            className
          )}
          {...props}
        />
        {endAdornment && (
          <span className="absolute end-1.5 inline-flex items-center text-ink-400">
            {endAdornment}
          </span>
        )}
      </div>
    );
  }

  return (
    <input
      ref={ref}
      id={resolvedId}
      aria-invalid={resolvedError || undefined}
      aria-describedby={describedBy}
      className={cn(
        BASE_CONTROL_STYLE,
        resolvedError ? ERROR_CONTROL_STYLE : DEFAULT_BORDER_STYLE,
        'min-h-9 px-3 py-2',
        className
      )}
      {...props}
    />
  );
});

export interface PasswordInputProps extends Omit<InputProps, 'type' | 'endAdornment'> {
  showLabel?: string;
  hideLabel?: string;
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput({ showLabel, hideLabel, dir = 'ltr', className, ...props }, ref) {
    const { t } = useLanguage();
    const [visible, setVisible] = useState(false);

    const toggleLabel = visible
      ? hideLabel ?? t('login.hidePassword')
      : showLabel ?? t('login.showPassword');

    return (
      <div dir={dir} className="w-full">
        <Input
          ref={ref}
          dir={dir}
          type={visible ? 'text' : 'password'}
          className={className}
          endAdornment={
            <button
              type="button"
              onClick={() => setVisible((prev) => !prev)}
              aria-label={toggleLabel}
              aria-pressed={visible}
              disabled={props.disabled}
              className="w-8 h-8 max-md:w-9 max-md:h-9 rounded-[8px] inline-flex items-center justify-center text-ink-400 hover:text-ink-700 hover:bg-porcelain-100 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {visible ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          }
          {...props}
        />
      </div>
    );
  }
);

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
  selectClassName?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { hasError, id, className, selectClassName, children, ...props },
  ref
) {
  const fieldCtx = useContext(FormFieldContext);
  const resolvedId = id ?? fieldCtx?.controlId;
  const resolvedError = hasError ?? fieldCtx?.hasError ?? false;
  const describedBy = props['aria-describedby'] ?? fieldCtx?.describedBy;

  return (
    <div className={cn('relative w-full', className)}>
      <select
        ref={ref}
        id={resolvedId}
        aria-invalid={resolvedError || undefined}
        aria-describedby={describedBy}
        className={cn(
          BASE_CONTROL_STYLE,
          resolvedError ? ERROR_CONTROL_STYLE : DEFAULT_BORDER_STYLE,
          'appearance-none min-h-9 ps-3 pe-9 py-2 cursor-pointer',
          selectClassName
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
  { hasError, id, rows = 3, className, ...props },
  ref
) {
  const fieldCtx = useContext(FormFieldContext);
  const resolvedId = id ?? fieldCtx?.controlId;
  const resolvedError = hasError ?? fieldCtx?.hasError ?? false;
  const describedBy = props['aria-describedby'] ?? fieldCtx?.describedBy;

  return (
    <textarea
      ref={ref}
      id={resolvedId}
      rows={rows}
      aria-invalid={resolvedError || undefined}
      aria-describedby={describedBy}
      className={cn(
        BASE_CONTROL_STYLE,
        resolvedError ? ERROR_CONTROL_STYLE : DEFAULT_BORDER_STYLE,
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
  { value, onClear, clearLabel, id, className, ...props },
  ref
) {
  const { t } = useLanguage();
  const fieldCtx = useContext(FormFieldContext);
  const resolvedId = id ?? fieldCtx?.controlId;
  const resolvedClearLabel = clearLabel ?? t('common.clearSearch');

  return (
    <div className={cn('relative flex items-center', className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none w-4 h-4 text-ink-400 absolute start-3"
      />
      <input
        ref={ref}
        id={resolvedId}
        type="search"
        value={value}
        className={cn(
          BASE_CONTROL_STYLE,
          DEFAULT_BORDER_STYLE,
          'min-h-9 py-2 ps-9',
          value && onClear ? 'pe-10' : 'pe-3'
        )}
        {...props}
      />
      {value && onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label={resolvedClearLabel}
          className="absolute end-0.5 inline-flex items-center justify-center w-8 h-8 max-md:w-9 max-md:h-9 rounded-md text-ink-400 hover:text-ink-900 hover:bg-porcelain-100 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
});
