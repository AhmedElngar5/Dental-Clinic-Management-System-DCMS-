import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  formatCurrency as fmtCurrency,
  formatDate as fmtDate,
  formatDateTime as fmtDateTime,
  formatFileSize as fmtFileSize,
  formatNumber as fmtNumber,
  formatPercent as fmtPercent,
  formatTime as fmtTime,
  getLocaleForLanguage
} from './formatters';
import { translate, type Direction, type Language, type TranslationKey } from './translations';

export const LANGUAGE_STORAGE_KEY = 'dcms_lang';
const ASPNET_CULTURE_COOKIE = '.AspNetCore.Culture';

function readCookieLanguage(): Language | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${ASPNET_CULTURE_COOKIE}=`));
  if (!match) return null;
  const decoded = decodeURIComponent(match.split('=').slice(1).join('='));
  if (/uic=ar/i.test(decoded) || /c=ar/i.test(decoded)) return 'ar';
  if (/uic=en/i.test(decoded) || /c=en/i.test(decoded)) return 'en';
  return null;
}

export function getActiveLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (stored === 'ar' || stored === 'en') return stored;
  } catch {
    // ignore storage restrictions
  }
  const fromCookie = readCookieLanguage();
  if (fromCookie) return fromCookie;
  return 'en';
}

export function getActiveLocale(): string {
  return getLocaleForLanguage(getActiveLanguage());
}

function applyDocumentLanguage(lang: Language) {
  if (typeof document === 'undefined') return;
  const dir: Direction = lang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.lang = lang;
  document.documentElement.dir = dir;
  document.title = translate(lang, 'app.pageTitle');
}

let activeCultureSyncController: AbortController | null = null;

async function syncBackendCultureCookie(lang: Language): Promise<void> {
  if (activeCultureSyncController) {
    activeCultureSyncController.abort();
  }
  const controller = new AbortController();
  activeCultureSyncController = controller;
  const culture = lang === 'ar' ? 'ar-EG' : 'en-US';
  try {
    await fetch('/api/localization/culture', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'Accept-Language': culture
      },
      body: JSON.stringify({ culture })
    });
  } catch {
    // Non-fatal: aborted superseded sync or offline fallback; local preference still applies immediately
  } finally {
    if (activeCultureSyncController === controller) {
      activeCultureSyncController = null;
    }
  }
}

export interface LanguageContextValue {
  lang: Language;
  locale: string;
  dir: Direction;
  isRtl: boolean;
  setLanguage: (nextLang: Language) => void;
  toggleLanguage: () => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  formatDate: (
    value: string | number | Date | null | undefined,
    options?: Intl.DateTimeFormatOptions
  ) => string;
  formatTime: (
    value: string | number | Date | null | undefined,
    options?: Intl.DateTimeFormatOptions
  ) => string;
  formatDateTime: (
    value: string | number | Date | null | undefined,
    options?: Intl.DateTimeFormatOptions
  ) => string;
  formatNumber: (value: number | null | undefined, options?: Intl.NumberFormatOptions) => string;
  formatCurrency: (amount: number | null | undefined, currencyCode?: string) => string;
  formatPercent: (value: number | null | undefined, fractionDigits?: number) => string;
  formatFileSize: (bytes: number) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => getActiveLanguage());

  useEffect(() => {
    applyDocumentLanguage(lang);
  }, [lang]);

  const setLanguage = useCallback((nextLang: Language) => {
    setLangState(nextLang);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLang);
    } catch {
      // ignore storage errors
    }
    applyDocumentLanguage(nextLang);
    void syncBackendCultureCookie(nextLang);
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(lang === 'en' ? 'ar' : 'en');
  }, [lang, setLanguage]);

  const value = useMemo<LanguageContextValue>(() => {
    const locale = getLocaleForLanguage(lang);
    const dir: Direction = lang === 'ar' ? 'rtl' : 'ltr';
    return {
      lang,
      locale,
      dir,
      isRtl: lang === 'ar',
      setLanguage,
      toggleLanguage,
      t: (key, params) => translate(lang, key, params),
      formatDate: (v, opts) => fmtDate(v, lang, opts),
      formatTime: (v, opts) => fmtTime(v, lang, opts),
      formatDateTime: (v, opts) => fmtDateTime(v, lang, opts),
      formatNumber: (v, opts) => fmtNumber(v, lang, opts),
      formatCurrency: (amount, code) => fmtCurrency(amount, lang, code),
      formatPercent: (v, digits) => fmtPercent(v, lang, digits),
      formatFileSize: (bytes) => fmtFileSize(bytes, lang)
    };
  }, [lang, setLanguage, toggleLanguage]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (ctx) return ctx;

  // Safe fallback for isolated component rendering outside provider
  const fallbackLang: Language = getActiveLanguage();
  const dir: Direction = fallbackLang === 'ar' ? 'rtl' : 'ltr';
  return {
    lang: fallbackLang,
    locale: getLocaleForLanguage(fallbackLang),
    dir,
    isRtl: fallbackLang === 'ar',
    setLanguage: () => {},
    toggleLanguage: () => {},
    t: (key, params) => translate(fallbackLang, key, params),
    formatDate: (v, opts) => fmtDate(v, fallbackLang, opts),
    formatTime: (v, opts) => fmtTime(v, fallbackLang, opts),
    formatDateTime: (v, opts) => fmtDateTime(v, fallbackLang, opts),
    formatNumber: (v, opts) => fmtNumber(v, fallbackLang, opts),
    formatCurrency: (amount, code) => fmtCurrency(amount, fallbackLang, code),
    formatPercent: (v, digits) => fmtPercent(v, fallbackLang, digits),
    formatFileSize: (bytes) => fmtFileSize(bytes, fallbackLang)
  };
}
