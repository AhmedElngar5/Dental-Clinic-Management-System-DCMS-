/**
 * MediCare DCMS — "Ceramic & Deep Cypress" Design System Tokens
 *
 * Single source of truth for runtime JS/TS consumers (charts, SVGs,
 * FDI odontogram fills, responsive checks, and documentation).
 */

export const COLORS = {
  brand: {
    cypress950: '#0A1918',
    cypress900: '#0F2422',
    cypress800: '#173431',
    cypress700: '#1F4743',
    teal50: '#F0FDFA',
    teal100: '#CCFBF1',
    teal200: '#99F6E4',
    teal300: '#5EEAD4',
    teal400: '#2DD4BF',
    teal500: '#14B8A6',
    teal600: '#0F766E',
    teal700: '#0D5D57',
    teal800: '#115E59',
    teal900: '#134E4A'
  },
  surface: {
    canvas: '#F5F7F6',
    card: '#FFFFFF',
    subtle: '#F0F4F3',
    borderSubtle: '#E2E8E6',
    borderStrong: '#C5D0CC'
  },
  ink: {
    primary: '#162624',
    ink800: '#223432',
    ink600: '#3D504D',
    secondary: '#485B58',
    muted: '#5B6F6C',
    ink300: '#9FB0AC',
    inverse: '#F8FAFC'
  },
  semantic: {
    healthy: { fg: '#047857', bg: '#ECFDF5', border: '#A7F3D0', solid: '#10B981' },
    info: { fg: '#1D4ED8', bg: '#EFF6FF', border: '#BFDBFE', solid: '#2563EB' },
    warning: { fg: '#B45309', bg: '#FFFBEB', border: '#FDE68A', solid: '#F59E0B' },
    danger: { fg: '#BE123C', bg: '#FFF1F2', border: '#FECDD3', solid: '#E11D48' },
    endo: { fg: '#6D28D9', bg: '#F5F3FF', border: '#DDD6FE', solid: '#8B5CF6' },
    neutral: { fg: '#475569', bg: '#F1F5F9', border: '#CBD5E1', solid: '#64748B' }
  },
  odontogram: {
    healthy: '#F8FAFC',
    caries: '#EF4444',
    filled: '#2563EB',
    crown: '#F59E0B',
    bridge: '#D97706',
    implant: '#0F766E',
    rootCanal: '#8B5CF6',
    fractured: '#F97316',
    missing: '#94A3B8',
    extracted: '#64748B',
    impacted: '#EC4899',
    sealant: '#06B6D4',
    abscess: '#991B1B'
  }
} as const;

export const ODONTOGRAM_SVG = {
  rootFill: '#FAFCFB',
  rootMissingFill: '#F1F5F9',
  rootStroke: '#94A3B8',
  implantStroke: '#0F766E',
  rootCanalStroke: '#7C3AED',
  abscessFill: '#BE123C',
  crownStroke: '#D97706',
  missingCross: '#334155',
  extractedCross: '#E11D48',
  surfaceStroke: '#475569',
  pickerStroke: '#334155',
  pickerText: '#1E293B',
  surfaceEmpty: '#FFFFFF'
} as const;

/**
 * Picks high-contrast dark or light foreground text for arbitrary hex backgrounds
 * (e.g., admin-configurable doctor calendar colors) using WCAG 2.1 relative luminance.
 */
export function getContrastTextColor(
  hex: string | null | undefined,
  darkText = '#0F1C1B',
  lightText = '#FFFFFF'
): string {
  if (!hex) return lightText;
  const cleaned = hex.trim().replace(/^#/, '');
  const fullHex =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(fullHex)) return lightText;

  const channel = (offset: number) => {
    const v = parseInt(fullHex.slice(offset, offset + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
  const contrastWithWhite = 1.05 / (lum + 0.05);
  const contrastWithDark = (lum + 0.05) / 0.0598; // ~#0F1C1B luminance
  return contrastWithWhite >= contrastWithDark ? lightText : darkText;
}

export const TYPOGRAPHY = {
  families: {
    en: '"Plus Jakarta Sans", "IBM Plex Sans Arabic", system-ui, -apple-system, sans-serif',
    ar: '"IBM Plex Sans Arabic", "Plus Jakarta Sans", "Segoe UI", Tahoma, sans-serif',
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
  },
  scale: {
    pageTitle: { size: '1.5rem', lineHeight: '2rem', weight: 700 },
    sectionTitle: { size: '1rem', lineHeight: '1.5rem', weight: 700 },
    cardTitle: { size: '0.875rem', lineHeight: '1.25rem', weight: 600 },
    body: { size: '0.875rem', lineHeight: '1.375rem', weight: 400 },
    caption: { size: '0.75rem', lineHeight: '1rem', weight: 500 },
    micro: { size: '0.6875rem', lineHeight: '0.95rem', weight: 600 },
    kpi: { size: '1.625rem', lineHeight: '2rem', weight: 700 }
  }
} as const;

export const SPACING = {
  1: '4px',
  2: '8px',
  3: '12px',
  4: '16px',
  5: '20px',
  6: '24px',
  8: '32px',
  10: '40px',
  12: '48px'
} as const;

export const LAYOUT = {
  sidebarWidthPx: 256,
  topBarHeightPx: 56,
  contentMaxWidthPx: 1440,
  minClinicalTouchTargetPx: 36,
  cardRadiusPx: 14,
  controlRadiusPx: 10
} as const;

export const BREAKPOINTS = {
  smallMobile: 360,
  mobile: 390,
  sm: 640,
  tablet: 768,
  lg: 1024,
  desktop: 1280,
  laptop: 1366,
  wideDesktop: 1920
} as const;
