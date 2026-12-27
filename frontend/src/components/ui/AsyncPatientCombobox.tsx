import React, { useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { Loader2, Search, ShieldAlert, X } from 'lucide-react';
import { apiFetch } from '../../api/client';
import { useLanguage } from '../../i18n';
import type { PagedResult, PatientSummary } from '../../types/api';
import { FormFieldContext } from './FormControls';
import { cn } from './cn';

export interface AsyncPatientComboboxProps {
  value: string | number;
  onChange: (patientId: string, patient?: PatientSummary | null) => void;
  selectedLabel?: string;
  placeholder?: string;
  id?: string;
  ariaLabel?: string;
  required?: boolean;
  disabled?: boolean;
  hasError?: boolean;
  className?: string;
}

export function AsyncPatientCombobox({
  value,
  onChange,
  selectedLabel,
  placeholder,
  id,
  ariaLabel,
  required = false,
  disabled = false,
  hasError,
  className
}: AsyncPatientComboboxProps) {
  const { lang, t } = useLanguage();
  const isAr = lang === 'ar';
  const fieldCtx = useContext(FormFieldContext);
  const autoId = useId();
  const inputId = id ?? fieldCtx?.controlId ?? autoId;
  const listboxId = `${inputId}-listbox`;
  const resolvedError = hasError ?? fieldCtx?.hasError ?? false;
  const describedBy = fieldCtx?.describedBy;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  const [query, setQuery] = useState(selectedLabel ?? '');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [options, setOptions] = useState<PatientSummary[]>([]);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const [lastSelectedLabel, setLastSelectedLabel] = useState(selectedLabel ?? '');

  useEffect(() => {
    if (!value) {
      setLastSelectedLabel('');
      if (!open) setQuery('');
      return;
    }
    if (selectedLabel) {
      setLastSelectedLabel(selectedLabel);
      if (!open) setQuery(selectedLabel);
    }
  }, [value, selectedLabel, open]);

  const fetchPatients = useCallback(
    async (searchText: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const reqSeq = ++seqRef.current;

      setLoading(true);
      setFetchError(null);
      try {
        const q = new URLSearchParams({ pageNumber: '1', pageSize: '25' });
        const trimmed = searchText.trim();
        if (trimmed) q.set('search', trimmed);
        const res = await apiFetch<PagedResult<PatientSummary>>(`/api/patients?${q.toString()}`, {
          signal: controller.signal
        });
        if (reqSeq !== seqRef.current) return;
        setOptions(res.items);
        setHighlightedIdx(res.items.length > 0 ? 0 : -1);
      } catch (err) {
        if ((err instanceof DOMException && err.name === 'AbortError') || reqSeq !== seqRef.current) {
          return;
        }
        setOptions([]);
        setFetchError(
          err instanceof Error
            ? err.message
            : isAr
            ? 'تعذر تحميل قائمة المرضى.'
            : 'Could not load patients.'
        );
      } finally {
        if (reqSeq === seqRef.current) {
          setLoading(false);
        }
      }
    },
    [isAr]
  );

  // Debounced server-side lookup while open
  useEffect(() => {
    if (!open || disabled) return;
    const timer = window.setTimeout(() => {
      const searchFor = query === lastSelectedLabel && value ? '' : query;
      void fetchPatients(searchFor);
    }, 250);
    return () => {
      window.clearTimeout(timer);
    };
  }, [open, disabled, query, lastSelectedLabel, value, fetchPatients]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(lastSelectedLabel);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open, lastSelectedLabel]);

  const selectPatient = (patient: PatientSummary) => {
    const label = `${patient.patientCode} — ${patient.fullName}`;
    setLastSelectedLabel(label);
    setQuery(label);
    setOpen(false);
    setHighlightedIdx(-1);
    onChange(String(patient.id), patient);
  };

  const clearSelection = () => {
    setLastSelectedLabel('');
    setQuery('');
    setOptions([]);
    setHighlightedIdx(-1);
    onChange('', null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) => (options.length === 0 ? -1 : (prev + 1) % options.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        options.length === 0 ? -1 : (prev - 1 + options.length) % options.length
      );
    } else if (e.key === 'Enter' && highlightedIdx >= 0 && options[highlightedIdx]) {
      e.preventDefault();
      selectPatient(options[highlightedIdx]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setQuery(lastSelectedLabel);
    }
  };

  const resolvedPlaceholder =
    placeholder ??
    (isAr ? 'ابحث بالاسم أو الكود (PAT-0001) أو الهاتف...' : 'Search by name, code (PAT-0001), or phone...');

  const activeOptionId =
    open && highlightedIdx >= 0 && options[highlightedIdx]
      ? `${listboxId}-opt-${options[highlightedIdx].id}`
      : undefined;

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <div className="relative flex items-center">
        <Search
          aria-hidden="true"
          className="pointer-events-none w-4 h-4 text-ink-400 absolute start-3"
        />
        <input
          id={inputId}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
          aria-invalid={resolvedError || undefined}
          aria-describedby={describedBy}
          required={required && !value}
          disabled={disabled}
          value={query}
          placeholder={resolvedPlaceholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            const nextVal = e.target.value;
            setQuery(nextVal);
            if (!open) setOpen(true);
            if (value && nextVal !== lastSelectedLabel) {
              setLastSelectedLabel('');
              onChange('', null);
            }
          }}
          onKeyDown={handleKeyDown}
          className={cn(
            'w-full bg-white text-ink-900 placeholder:text-ink-400 border rounded-[10px] text-sm min-h-9 py-2 ps-9 transition-colors duration-150',
            'focus:outline-none focus:ring-3 disabled:bg-porcelain-100 disabled:text-ink-500 disabled:cursor-not-allowed',
            resolvedError
              ? 'border-alert-600 hover:border-alert-700 focus:border-alert-600 focus:ring-alert-600/15'
              : 'border-porcelain-300 hover:border-ink-400 focus:border-clinical-600 focus:ring-clinical-600/15',
            query || loading ? 'pe-10' : 'pe-3'
          )}
        />
        {loading ? (
          <Loader2
            aria-hidden="true"
            className="w-4 h-4 animate-spin text-clinical-600 absolute end-2.5 pointer-events-none"
          />
        ) : (
          (query || value) &&
          !disabled && (
            <button
              type="button"
              onClick={clearSelection}
              aria-label={t('common.clearSearch')}
              className="absolute end-0.5 inline-flex items-center justify-center w-8 h-8 max-md:w-9 max-md:h-9 rounded-md text-ink-400 hover:text-ink-900 hover:bg-porcelain-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )
        )}
      </div>

      {open && !disabled && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-40 mt-1.5 w-full max-h-60 overflow-y-auto rounded-[12px] border border-porcelain-200 bg-white shadow-[var(--shadow-elevated)] py-1 text-sm"
        >
          {loading && options.length === 0 ? (
            <li className="px-3 py-3 text-xs text-ink-500 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-clinical-600" aria-hidden="true" />
              <span>{t('common.loading')}</span>
            </li>
          ) : fetchError ? (
            <li className="px-3 py-2.5 text-xs text-alert-700 flex items-center justify-between gap-2">
              <span className="min-w-0">{fetchError}</span>
              <button
                type="button"
                onClick={() => void fetchPatients(query)}
                className="shrink-0 font-semibold underline hover:text-alert-600 cursor-pointer"
              >
                {t('common.refresh')}
              </button>
            </li>
          ) : options.length === 0 ? (
            <li className="px-3 py-3 text-xs text-ink-500">{t('common.noRecords')}</li>
          ) : (
            options.map((p, idx) => {
              const isSelected = String(p.id) === String(value);
              const isHighlighted = idx === highlightedIdx;
              return (
                <li
                  key={p.id}
                  id={`${listboxId}-opt-${p.id}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectPatient(p);
                  }}
                  className={cn(
                    'px-3 py-2 cursor-pointer flex items-center justify-between gap-2 transition-colors',
                    isHighlighted && 'bg-clinical-50',
                    isSelected && 'font-semibold text-clinical-800'
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span dir="ltr" className="font-mono text-xs text-ink-500 shrink-0">
                        {p.patientCode}
                      </span>
                      <span className="truncate text-ink-950">{p.fullName}</span>
                      {p.hasMedicalAlerts && (
                        <ShieldAlert
                          aria-label={t('safety.medicalAlert')}
                          className="w-3.5 h-3.5 text-alert-600 shrink-0"
                        />
                      )}
                    </div>
                    <div dir="ltr" className="text-[11px] text-ink-500 text-start dcms-tabular">
                      {p.phone}
                    </div>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
