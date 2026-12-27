import React, { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { Button, IconButton } from './Button';
import { FormField, Textarea } from './FormControls';
import { cn } from './cn';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: ModalSize;
  closeOnBackdrop?: boolean;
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
  closeLabel,
  footer,
  children
}: ModalProps) {
  const { t } = useLanguage();
  const titleId = useId();
  const descriptionId = useId();
  const resolvedCloseLabel = closeLabel ?? t('common.closeDialog');

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-cypress-950/60 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          'w-full bg-white rounded-[16px] sm:rounded-[14px] border border-porcelain-200 shadow-[var(--shadow-modal)] flex flex-col max-h-[92dvh] sm:max-h-[90vh] overflow-hidden',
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
          <IconButton label={resolvedCloseLabel} variant="ghost" size="sm" onClick={onClose}>
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        <div className="px-4 sm:px-5 py-3.5 sm:py-4 overflow-y-auto flex-1">{children}</div>

        {footer && (
          <div className="px-4 sm:px-5 py-3 sm:py-3.5 border-t border-porcelain-200 bg-porcelain-50/70 flex flex-wrap items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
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
  minReasonLength = 3
}: ConfirmReasonModalProps) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < minReasonLength) {
      setError(t('confirmReason.minLengthError', { min: minReasonLength }));
      return;
    }
    setError(null);
    await onConfirm(trimmed);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={submitting}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form="dcms-confirm-reason-form"
            variant={confirmVariant}
            size="sm"
            loading={submitting}
          >
            {confirmLabel ?? t('confirmReason.defaultConfirm')}
          </Button>
        </>
      }
    >
      <form id="dcms-confirm-reason-form" onSubmit={handleSubmit}>
        <FormField label={reasonLabel ?? t('confirmReason.defaultLabel')} required error={error}>
          <Textarea
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError(null);
            }}
            placeholder={reasonPlaceholder ?? t('confirmReason.defaultPlaceholder')}
            hasError={Boolean(error)}
            rows={3}
            autoFocus
          />
        </FormField>
      </form>
    </Modal>
  );
}
