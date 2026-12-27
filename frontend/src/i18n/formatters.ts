import type { Language } from './translations';

export function getLocaleForLanguage(lang: Language): string {
  return lang === 'ar' ? 'ar-EG' : 'en-US';
}

function toValidDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnly) {
      const y = Number(dateOnly[1]);
      const m = Number(dateOnly[2]);
      const d = Number(dateOnly[3]);
      const local = new Date(y, m - 1, d);
      return Number.isNaN(local.getTime()) ? null : local;
    }
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(
  value: string | number | Date | null | undefined,
  lang: Language,
  options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
): string {
  const date = toValidDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat(getLocaleForLanguage(lang), options).format(date);
}

export function formatTime(
  value: string | number | Date | null | undefined,
  lang: Language,
  options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }
): string {
  const date = toValidDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat(getLocaleForLanguage(lang), options).format(date);
}

export function formatDateTime(
  value: string | number | Date | null | undefined,
  lang: Language,
  options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }
): string {
  const date = toValidDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat(getLocaleForLanguage(lang), options).format(date);
}

export function formatNumber(
  value: number | null | undefined,
  lang: Language,
  options?: Intl.NumberFormatOptions
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat(getLocaleForLanguage(lang), options).format(value);
}

export function formatCurrency(
  amount: number | null | undefined,
  lang: Language,
  currencyCode = 'EGP'
): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  const safeCode = currencyCode?.trim().toUpperCase() || 'EGP';
  try {
    return new Intl.NumberFormat(getLocaleForLanguage(lang), {
      style: 'currency',
      currency: safeCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  } catch {
    return `${formatNumber(amount, lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${safeCode}`;
  }
}

export function formatPercent(
  value: number | null | undefined,
  lang: Language,
  fractionDigits = 1
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat(getLocaleForLanguage(lang), {
    style: 'percent',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits
  }).format(value / 100);
}

export function formatFileSize(bytes: number, lang: Language): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) {
    return `${formatNumber(bytes, lang)} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${formatNumber(kb, lang, { maximumFractionDigits: 1 })} KB`;
  }
  return `${formatNumber(kb / 1024, lang, { maximumFractionDigits: 2 })} MB`;
}
