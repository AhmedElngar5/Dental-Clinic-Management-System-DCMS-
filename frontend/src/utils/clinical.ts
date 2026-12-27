import { useEffect, useState } from 'react';
import type { TranslationKey } from '../i18n';
import type { Doctor } from '../types/api';

export const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
export const PHONE_REGEX = /^\+?[0-9\s\-()]{7,20}$/;

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB backend limit

export const DAY_KEYS: TranslationKey[] = [
  'days.0',
  'days.1',
  'days.2',
  'days.3',
  'days.4',
  'days.5',
  'days.6'
];

export interface OpenSlot {
  startAtUtc: string;
  endAtUtc: string;
  suggestedOperatoryId: number | null;
}

export function parseUtc(iso: string): Date {
  return new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`);
}

export function toLocalIsoDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function parseLocalDateOnly(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dt = new Date(year, month - 1, day);
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

export function computeAgeYears(dob: string): number | null {
  const birth = parseLocalDateOnly(dob) ?? new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
  return age >= 0 && age <= 130 ? age : null;
}

export function findNextWorkingDate(doc: Doctor): string {
  const activeDays = new Set(doc.schedules.filter((s) => s.isActive).map((s) => s.dayOfWeek));
  const cursor = new Date();
  cursor.setDate(cursor.getDate() + 1);
  if (activeDays.size === 0) return toLocalIsoDate(cursor);
  for (let i = 0; i < 14; i++) {
    if (activeDays.has(cursor.getDay())) {
      return toLocalIsoDate(cursor);
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return toLocalIsoDate(new Date(Date.now() + 86400000));
}

export function isValidFdiToothNumber(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^\d{2}$/.test(trimmed)) return false;
  const num = Number(trimmed);
  const permanent =
    (num >= 11 && num <= 18) ||
    (num >= 21 && num <= 28) ||
    (num >= 31 && num <= 38) ||
    (num >= 41 && num <= 48);
  const deciduous =
    (num >= 51 && num <= 55) ||
    (num >= 61 && num <= 65) ||
    (num >= 71 && num <= 75) ||
    (num >= 81 && num <= 85);
  return permanent || deciduous;
}

export function translateSpecialty(
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
  spec?: string | null
): string {
  if (!spec) return '';
  const key = `dentalSpecialty.${spec}` as TranslationKey;
  const translated = t(key);
  return translated === key ? spec : translated;
}

export function translateService(
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
  svc: string
): string {
  const key = `dentalService.${svc}` as TranslationKey;
  const translated = t(key);
  return translated === key ? svc : translated;
}

export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}
