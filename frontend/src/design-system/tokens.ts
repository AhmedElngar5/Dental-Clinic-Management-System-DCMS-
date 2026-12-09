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
    teal500: '#14B8A6',
    teal600: '#0F766E',
    teal700: '#0D5D57'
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
    secondary: '#485B58',
    muted: '#6E827F',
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
