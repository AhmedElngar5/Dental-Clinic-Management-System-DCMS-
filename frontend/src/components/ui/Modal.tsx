import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { Alert } from './Alert';
import { Button, IconButton } from './Button';
import { FormField, Textarea } from './FormControls';
import { cn } from './cn';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

// Module-level dialog stack so Escape closes only the topmost open modal
const openModalStack: symbol[] = [];
let activeBodyScrollLocks = 0;
let savedBodyOverflow = '';
let activePrintableModals = 0;

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: ModalSize;
  closeOnBackdrop?: boolean;
  disableClose?: boolean;
  printable?: boolean;
  error?: string | null;
  closeLabel?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const MODAL_SIZE_CLASSES: Record<ModalSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl'
};

export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  closeOnBackdrop = true,
  disableClose = false,
  printable = false,
  error = null,
  closeLabel,
  footer,
  children
}: ModalProps) {
  const { t } = useLanguage();
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const disableCloseRef = useRef(disableClose);
  onCloseRef.current = onClose;
  disableCloseRef.current = disableClose;

  const resolvedCloseLabel = closeLabel ?? t('common.closeDialog');

  useEffect(() => {
    if (!open) return;

    const token = Symbol('dcms-modal');
    openModalStack.push(token);

    if (activeBodyScrollLocks === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeBodyScrollLocks += 1;

    if (printable) {
      activePrintableModals += 1;
      document.body.classList.add('dcms-has-printable-modal');
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // Move focus inside dialog (respecting autoFocus inside children)
    const focusTimer = window.setTimeout(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      if (dialog.contains(document.activeElement)) return;
      const focusable = getFocusableElements(dialog);
      const preferred =
        dialog.querySelector<HTMLElement>('[data-autofocus="true"]') ??
        focusable.find((el) => el.getAttribute('aria-label') !== resolvedCloseLabel) ??
        focusable[0] ??
        dialog;
      preferred.focus();
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (openModalStack[openModalStack.length - 1] !== token) return;

      if (e.key === 'Escape') {
        e.stopPropagation();
        if (!disableCloseRef.current) {
          onCloseRef.current();
        }
        return;
      }

      if (e.key === 'Tab') {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusable = getFocusableElements(dialog);
        if (focusable.length === 0) {
          e.preventDefault();
          dialog.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || !dialog.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (active === last || !dialog.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);

      const idx = openModalStack.lastIndexOf(token);
      if (idx !== -1) openModalStack.splice(idx, 1);

      activeBodyScrollLocks = Math.max(0, activeBodyScrollLocks - 1);
      if (activeBodyScrollLocks === 0) {
        document.body.style.overflow = savedBodyOverflow;
      }

      if (printable) {
        activePrintableModals = Math.max(0, activePrintableModals - 1);
        if (activePrintableModals === 0) {
          document.body.classList.remove('dcms-has-printable-modal');
        }
      }

      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [open, printable, resolvedCloseLabel]);

  if (!open) return null;

  const modalNode = (
    <div
      className={cn(
        'fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-cypress-950/60 backdrop-blur-[2px]',
        printable ? 'dcms-printable-modal' : 'no-print'
      )}
      onMouseDown={(e) => {
        if (!disableClose && closeOnBackdrop && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          'w-full bg-white rounded-[16px] sm:rounded-[14px] border border-porcelain-200 shadow-[var(--shadow-modal)] flex flex-col max-h-[92dvh] sm:max-h-[90vh] overflow-hidden focus:outline-none',
          MODAL_SIZE_CLASSES[size]
        )}
      >
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-porcelain-200 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-bold text-ink-950 leading-snug">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="text-xs text-ink-500 mt-1 leading-relaxed">
                {description}
              </p>
            )}
          </div>
          <IconButton
            label={resolvedCloseLabel}
            variant="ghost"
            size="sm"
            disabled={disableClose}
            onClick={onClose}
            className="no-print"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </IconButton>
        </div>

        <div className="px-4 sm:px-5 py-3.5 sm:py-4 overflow-y-auto flex-1">
          {error && (
            <Alert variant="danger" className="no-print mb-3.5">
              {error}
            </Alert>
          )}
          {children}
        </div>

        {footer && (
          <div className="no-print px-4 sm:px-5 py-3 sm:py-3.5 border-t border-porcelain-200 bg-porcelain-50/70 flex flex-wrap items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}

/**
 * Accessible confirmation modal for destructive, irreversible, or high-impact
 * clinical/administrative actions (replaces direct single-click mutations).
 */
export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: 'danger' | 'warning' | 'primary' | 'success';
  submitting?: boolean;
  error?: string | null;
  children?: React.ReactNode;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel,
  confirmVariant = 'danger',
  submitting = false,
  error = null,
  children
}: ConfirmDialogProps) {
  const { t } = useLanguage();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      disableClose={submitting}
      error={error}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={submitting}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button
            variant={confirmVariant}
            size="sm"
            loading={submitting}
            onClick={() => {
              if (!submitting) void onConfirm();
            }}
          >
            {confirmLabel ?? t('common.confirm')}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}

/**
 * Audited clinical action confirmation modal (e.g., cancel appointment, void invoice,
 * reverse payment) requiring a mandatory reason instead of browser window.prompt().
 */
export interface ConfirmReasonModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void | Promise<void>;
  title: string;
  description?: string;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: 'danger' | 'warning' | 'primary';
  submitting?: boolean;
  error?: string | null;
  minReasonLength?: number;
}

export function ConfirmReasonModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  reasonLabel,
  reasonPlaceholder,
  confirmLabel,
  cancelLabel,
  confirmVariant = 'danger',
  submitting = false,
  error: externalError = null,
  minReasonLength = 3
}: ConfirmReasonModalProps) {
  const { t } = useLanguage();
  const reasonId = useId();
  const formId = useId();
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setValidationError(null);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = reason.trim();
    if (trimmed.length < minReasonLength) {
      setValidationError(t('confirmReason.minLengthError', { min: minReasonLength }));
      return;
    }
    setValidationError(null);
    await onConfirm(trimmed);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      disableClose={submitting}
      error={externalError}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={submitting}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant={confirmVariant}
            size="sm"
            loading={submitting}
          >
            {confirmLabel ?? t('confirmReason.defaultConfirm')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit}>
        <FormField
          label={reasonLabel ?? t('confirmReason.defaultLabel')}
          htmlFor={reasonId}
          required
          error={validationError}
        >
          <Textarea
            id={reasonId}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder={reasonPlaceholder ?? t('confirmReason.defaultPlaceholder')}
            hasError={Boolean(validationError)}
            rows={3}
            disabled={submitting}
            autoFocus
            data-autofocus="true"
          />
        </FormField>
      </form>
    </Modal>
  );
}
