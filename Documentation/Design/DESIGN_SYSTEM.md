# MediCare DCMS — Design System Specification (`Ceramic & Deep Cypress`)

> **Version:** 1.0 (Milestone 2 Foundation)  
> **Application:** MediCare Dental Clinic Management System (DCMS)  
> **Stack:** React 19 · TypeScript 5.7 · Tailwind CSS v4 (`@tailwindcss/vite`) · Lucide Icons  
> **Research Basis:** Grounded directly in the existing repository research documents [`Documentation/Research/UI_UX_INSPIRATION.md`](Documentation/Research/UI_UX_INSPIRATION.md) and [`Documentation/Research/COMPETITOR_ANALYSIS.md`](Documentation/Research/COMPETITOR_ANALYSIS.md). *(Note: `DESIGN_RESEARCH.md`, `DESIGN_INSPIRATION_MATRIX.md`, and `DESIGN_DIRECTION.md` were not present in the repository; no duplicate research was performed.)*

---

## 1. Visual Direction — "Ceramic & Deep Cypress"

Dental clinic staff work 8–10 hour shifts in bright, fluorescently lit operatories switching rapidly between appointment calendars, patient medical alerts, FDI dental charts, and billing ledgers. Generic dark SaaS dashboards or overly bright neon-gradient AI layouts cause visual fatigue and slow clinical scanning.

**Ceramic & Deep Cypress** is a domain-specific clinical visual language built on four principles:

1. **Low-Glare Porcelain Canvas & Enamel Surfaces:** Warm-mineral off-white workspace (`#F5F7F6`) paired with pure enamel white cards (`#FFFFFF`) and crisp mineral hairline borders (`#E2E8E6`) — zero glassmorphism blur clutter, minimal soft shadows.
2. **Anchored Deep Cypress Navigation Rail (`#0F2422`):** A deep botanical-surgical dark green-slate rail grounds the workspace and cleanly separates navigation from high-density clinical data without harsh pure black (`#000000`).
3. **Clinical Teal Primary Action (`#0F766E`):** High-contrast, calm medical teal reserved strictly for primary actions, active navigation states, and keyboard focus rings (`>= 5.4:1` contrast against white text).
4. **Safety-First Clinical Semantics:** Color is **never** the sole indicator of meaning. Status pills pair color with indicator dots/icons and explicit text; patient allergies and chronic conditions are highlighted via a persistent crimson start-border strip (`border-inline-start: 4px solid #E11D48`).

---

## 2. Source Files & Architecture

| Layer | File | Purpose |
|---|---|---|
| Fonts & Document Root | `frontend/index.html` | Loads `Plus Jakarta Sans`, `IBM Plex Sans Arabic`, and `JetBrains Mono`; sets clinical favicon and default `dir="ltr"` |
| Tailwind v4 `@theme` & Global CSS | `frontend/src/index.css` | Color palette tokens, font families, radii, elevation shadows, `:root` CSS variables, `[dir="rtl"]` typography, `:focus-visible`, `.dcms-tabular`, `.dcms-card`, `.dcms-safety-strip`, scrollbars, and `@media print` rules |
| Runtime TypeScript Tokens | `frontend/src/design-system/tokens.ts` | Typed JS/TS constants (`COLORS`, `TYPOGRAPHY`, `SPACING`, `LAYOUT`, `BREAKPOINTS`) for charts, SVGs, FDI odontograms, and scripts |
| Reusable UI Primitives | `frontend/src/components/ui/*` | Barrel-exported React component library (`Button`, `FormControls`, `Badge`, `Alert`, `Table`, `Modal`, `Navigation`, `Card`) |
| Controlled Global Shell | `frontend/src/components/Layout.tsx` | Applies Deep Cypress rail, Porcelain canvas, mobile RTL-safe drawer, and accessible Change Password `Modal` without redesigning role pages |
| Interactive Verification Showcase | `frontend/src/pages/DesignSystemPage.tsx` | Admin-protected `/design-system` live component & token catalog with real-time **EN (LTR) / AR (RTL)** toggle |

---

## 3. Color Tokens

### 3.1 Brand & Navigation Rail

| Token (Tailwind v4) | CSS / TS Value | Hex | Clinical Usage |
|---|---|---|---|
| `cypress-950` | `COLORS.brand.cypress950` | `#0A1918` | Modal backdrop tint, rail footer depression |
| `cypress-900` | `--dcms-bg-rail` | `#0F2422` | Primary left/start sidebar rail & mobile top header |
| `cypress-800` | `--dcms-bg-rail-hover` | `#173431` | Rail hover states, rail dividers, dark icon buttons |
| `cypress-700` | `COLORS.brand.cypress700` | `#1F4743` | Rail borders, dark badges |
| `clinical-600` | `--dcms-brand` | `#0F766E` | Primary CTA buttons, active nav pill, focus rings |
| `clinical-700` | `--dcms-brand-hover` | `#0D5D57` | Primary CTA hover, active tab text |
| `clinical-500` | `COLORS.brand.teal500` | `#14B8A6` | Subtle icon highlights on dark rail |
| `clinical-50` / `100` / `200` | `--dcms-brand-soft` | `#F0FDFA` / `#CCFBF1` / `#99F6E4` | Active tab tint, selected row highlight, primary badges |

### 3.2 Ceramic Surfaces & Mineral Inks

| Token (Tailwind v4) | CSS Variable | Hex | Clinical Usage |
|---|---|---|---|
| `porcelain-50` | `--dcms-bg-canvas` | `#F5F7F6` | Main application background canvas |
| `white` | `--dcms-bg-surface` | `#FFFFFF` | Cards, forms, modals, data tables |
| `porcelain-100` | `--dcms-bg-subtle` | `#ECEFED` | Neutral badges, disabled inputs, table hover tint |
| `porcelain-200` | `--dcms-border-subtle` | `#DCE3E0` / `#E2E8E6` | Hairline card borders and table row dividers |
| `porcelain-300` | `--dcms-border-strong` | `#C5D0CC` | Input borders, dashed empty-state borders |
| `ink-950` / `ink-900` | `--dcms-text-primary` | `#0F1C1B` / `#162624` | Page headings, primary table values, KPIs |
| `ink-700` | `--dcms-text-secondary` | `#334745` / `#485B58` | Form labels, clinical notes, body copy |
| `ink-500` / `ink-400` | `--dcms-text-muted` | `#5B6F6C` / `#7E928F` | Secondary metadata, table headers, placeholders |

### 3.3 Semantic Clinical Feedback

| Semantic Group | Background | Border | Foreground / Solid | Usage |
|---|---|---|---|---|
| **Healthy / Completed** (`healthy-*`) | `#ECFDF5` | `#A7F3D0` | `#047857` / `#10B981` | Completed visits, Paid invoices, Success alerts |
| **Enamel / Info** (`enamel-*`) | `#EFF6FF` | `#BFDBFE` | `#1D4ED8` / `#2563EB` | Scheduled appointments, Issued invoices, Info alerts |
| **Caution / Pending** (`caution-*`) | `#FFFBEB` | `#FDE68A` | `#B45309` / `#F59E0B` | Checked-In patients, Partially Paid invoices, Warnings |
| **Alert / Safety** (`alert-*`) | `#FFF1F2` | `#FECDD3` | `#BE123C` / `#E11D48` | Medical allergies, No-Show, Voided invoices, Errors |
| **Endodontic / Confirmed** (`endo-*`) | `#F5F3FF` | `#DDD6FE` | `#6D28D9` / `#8B5CF6` | Confirmed visits, Root canal / endodontic tags |
| **Neutral / Cancelled** (`porcelain-*`) | `#F1F5F9` | `#CBD5E1` | `#475569` / `#64748B` | Drafts, Cancelled appointments, Inactive items |

### 3.4 FDI Odontogram Dental Condition Tokens (`COLORS.odontogram`)

- `healthy`: `#F8FAFC` · `caries`: `#EF4444` · `filled`: `#2563EB` · `crown`: `#F59E0B` · `bridge`: `#D97706`
- `implant`: `#0F766E` · `rootCanal`: `#8B5CF6` · `fractured`: `#F97316` · `missing`: `#94A3B8` · `extracted`: `#64748B`
- `impacted`: `#EC4899` · `sealant`: `#06B6D4` · `abscess`: `#991B1B`

---

## 4. Bilingual Typography System (English LTR + Arabic RTL)

| Role | Font Stack | Applied When |
|---|---|---|
| **English / Default Sans** | `"Plus Jakarta Sans", "IBM Plex Sans Arabic", system-ui, -apple-system, "Segoe UI", sans-serif` | `html` (`dir="ltr"`) |
| **Arabic / RTL Sans** | `"IBM Plex Sans Arabic", "Plus Jakarta Sans", "Segoe UI", Tahoma, sans-serif` | `html[dir="rtl"]`, `[dir="rtl"]` |
| **Clinical Monospace** | `"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` | Patient/Doctor/Invoice codes (`CodePill`), FDI tooth pills (`ToothBadge`) |

### Type Scale (`TYPOGRAPHY.scale`)

| Token | Size / Line-Height | Weight | Usage |
|---|---|---|---|
| `pageTitle` | `1.5rem` (24px) / `2rem` (32px) | `700` | Main page `<h1>` inside `PageHeader` |
| `kpi` | `1.625rem` (26px) / `2rem` (32px) | `700` + `tabular-nums` | `StatCard` figures |
| `sectionTitle` | `1rem` (16px) / `1.5rem` (24px) | `700` | `CardHeader` and `Modal` titles |
| `cardTitle` | `0.875rem` (14px) / `1.25rem` (20px) | `600` | Empty states, table primary names |
| `body` | `0.875rem` (14px) / `1.375rem` (22px) | `400` | Clinical notes, form inputs, table cells |
| `caption` | `0.75rem` (12px) / `1rem` (16px) | `500–600` | Labels, hints, pagination, table headers |
| `micro` | `0.6875rem` (11px) / `0.95rem` (15px) | `600` | Compact pills (`size="xs"`), rail subtitles |

### Bilingual & Numeric Rules
- Always apply `.dcms-tabular` (`font-variant-numeric: tabular-nums`) to currency amounts, counts, pagination indices, and codes so columns align vertically.
- Always force `dir="ltr"` on `CodePill` and `ToothBadge` (`PAT-0001`, `#16 · MO`) so alphanumeric clinic identifiers never reverse characters inside Arabic RTL sentences.
- Use CSS logical utilities (`ps-*`, `pe-*`, `ms-*`, `me-*`, `start-*`, `end-*`, `text-start`, `text-end`, `border-e`, `rtl:rotate-180`) in all shared components so switching `dir="rtl"` mirrors navigation, form adornments, breadcrumbs, and tables automatically.

---

## 5. Spacing Scale, Layout Dimensions & Breakpoints

### Spacing Scale (4px Base Grid)
`space-1: 4px` · `space-2: 8px` · `space-3: 12px` · `space-4: 16px` · `space-5: 20px` · `space-6: 24px` · `space-8: 32px` · `space-10: 40px` · `space-12: 48px`

### Layout Dimensions (`:root` + `LAYOUT`)
- **Sidebar Rail Width:** `256px` (`--dcms-sidebar-width: 16rem`)
- **Mobile Top Header / Context Bar Height:** `56px` (`--dcms-topbar-height: 3.5rem`)
- **Main Content Max Width:** `1440px` (`--dcms-content-max: 90rem`)
- **Minimum Clinical Touch/Click Target:** `36px` (`--dcms-touch-min: 2.25rem`, `min-h-9`)
- **Corner Radii:** Cards & Modals `14px` (`--radius-card`), Inputs & Buttons `10px` (`--radius-control`), Pills `9999px` (`--radius-pill`)

### Supported Responsive Breakpoints (`BREAKPOINTS`)
- **Small Mobile:** `360px` (`360 × 800`) — slide-out drawer, horizontal table scroll, zero horizontal page overflow
- **Mobile:** `390px` (`390 × 844`) — stacked grids, full-width search/filters
- **Small (`sm`):** `640px` — 2-column KPI cards & form layouts
- **Tablet (`md`):** `768px` (`768 × 1024`) — drawer navigation with multi-column forms/cards
- **Desktop Rail (`lg`):** `1024px` — persistent 256px Deep Cypress left/start sidebar rail
- **Desktop (`xl` / Laptop / Wide):** `1280px` / `1366 × 768` / `1920 × 1080` — 4-column KPI rows, capped cleanly at `1440px` max content width

---

## 6. Reusable Component Inventory (`frontend/src/components/ui`)

Import any component cleanly from the barrel export:

```tsx
import {
  Button, IconButton,
  FormField, Input, Select, Textarea, Checkbox, SearchInput,
  Badge, CodePill, ToothBadge, AppointmentStatusBadge, InvoiceStatusBadge,
  Alert, MedicalSafetyBanner,
  DataTableContainer, Table, TableHead, TableHeaderCell, TableBody, TableRow, TableCell,
  TableEmptyRow, TableLoadingRow, PaginationBar,
  Modal, ConfirmReasonModal,
  DentalMarkIcon, SidebarBrand, SidebarNavItem, TopContextBar, Breadcrumb, TabBar,
  Card, CardHeader, StatCard, PageHeader, EmptyState, LoadingState
} from '../components/ui';
```

| Module | Exports | Key Features & Clinical Safeguards |
|---|---|---|
| `Button.tsx` | `Button`, `IconButton` | 7 variants (`primary`, `secondary`, `outline`, `ghost`, `danger`, `success`, `warning`), 4 sizes (`xs`, `sm`, `md` 36px, `lg` 44px), `loading` spinner + automatic `disabled` & `aria-busy` double-submit protection, `leftIcon`/`rightIcon` |
| `FormControls.tsx` | `FormField`, `Input`, `Select`, `Textarea`, `Checkbox`, `SearchInput` | Consistent clinical teal focus rings, `hasError` + `aria-invalid` + `role="alert"` inline validation errors, RTL-safe logical icon padding (`ps-9`/`pe-9`), clearable search input |
| `Badge.tsx` | `Badge`, `CodePill`, `ToothBadge`, `AppointmentStatusBadge`, `InvoiceStatusBadge` | `whitespace-nowrap shrink-0` prevents wrapping on 360px screens; semantic dots/icons; LTR-locked monospace codes and FDI tooth + surface pills |
| `Alert.tsx` | `Alert`, `MedicalSafetyBanner` | 4 feedback variants (`info`, `success`, `warning`, `danger`) with dismiss support + pinned crimson-strip `MedicalSafetyBanner` for patient allergies/chronic conditions |
| `Table.tsx` | `DataTableContainer`, `Table`, `TableHead`, `TableHeaderCell`, `TableBody`, `TableRow`, `TableCell`, `TableEmptyRow`, `TableLoadingRow`, `PaginationBar` | Horizontal overflow containment, logical `start`/`center`/`end` cell alignment, tabular `numeric` cells, pulse loading skeleton, empty state row, RTL-aware `PaginationBar` |
| `Modal.tsx` | `Modal`, `ConfirmReasonModal` | `role="dialog"`, `aria-modal="true"`, `Escape` key & backdrop close, body scroll lock, `max-h-[90vh]` scroll-safe layout; `ConfirmReasonModal` replaces browser `prompt()` for audited cancellations/voids |
| `Navigation.tsx` | `DentalMarkIcon`, `SidebarBrand`, `SidebarNavItem`, `TopContextBar`, `Breadcrumb`, `TabBar` | Custom clinical tooth SVG mark, Deep Cypress nav links with optional count badge, sticky context header, RTL-flipping breadcrumb chevrons, ARIA `tablist` tabs |
| `Card.tsx` | `Card`, `CardHeader`, `StatCard`, `PageHeader`, `EmptyState`, `LoadingState` | Ceramic cards, subtle top-accent KPI `StatCard` with tabular figures, structured page header, dashed empty states, `aria-live="polite"` loading indicator |

---

## 7. Print & Accessibility Standards

- **Keyboard Accessibility:** Global `:focus-visible` `2px solid #0F766E` ring with `2px` offset across all links, buttons, inputs, and tabbable elements.
- **Clinical Print Output (`@media print`):** Any element with `.no-print` (navigation rail, mobile header, modals, action buttons) is hidden when printing prescriptions or invoices; canvas forces `#FFFFFF` background and crisp `#000000` ink.
- **No Unnecessary Dependencies:** Built purely with React 19, Tailwind CSS v4, and existing `lucide-react` icons (0 added npm packages).

---

## 8. Cross-Application Adoption & Responsive Optimization Status (Milestone 7)

All 12 application views across all 4 authenticated roles (`Admin`, `Doctor`, `Receptionist`, `Accountant`) and Guest/Error surfaces are now **100% unified** on the Ceramic & Deep Cypress design system (`frontend/src/components/ui/*`):
- **Pages Unified:** `LoginPage`, `DashboardPage` (Admin, Doctor, Receptionist workspaces), `AppointmentsPage`, `PatientsPage`, `PatientProfilePage`, `FdiOdontogram`, `DoctorsPage`, `BillingPage`, `AdminPage`, `AccessDeniedPage` (403), `NotFoundPage` (404), `ErrorBoundary`, and `DesignSystemPage`.
- **Static Token & RTL Compliance Scan (`frontend/src/**/*.tsx`):**
  - Physical directional CSS classes (`ml-*`, `mr-*`, `pl-*`, `pr-*`, `text-left`, `text-right`, `border-l-*`, `border-r-*`, `rounded-l-*`, `rounded-r-*`, `space-x-*`): **`0`** across the entire codebase.
  - Legacy non-token colors (`slate-*`, `teal-*`, `rose-*`, `gray-*`): **`0`** across the entire codebase.
- **Shared Component Responsive Refinements Applied:**
  - `FormControls.tsx` (`Select`): Applies caller width utilities (`w-full sm:w-*`) to the outer `relative` wrapper so mobile filter dropdowns stack edge-to-edge cleanly across all toolbars.
  - `Table.tsx` (`TableHeaderCell`, `TableCell`): Responsive `px-3 lg:px-4` padding allows 7-column tables (such as Billing Invoices) to render completely inside `768×1024` tablets without clipping action controls.
  - `FdiOdontogram.tsx`: Responsive tooth tile sizing (`w-7 h-7 lg:w-8 lg:h-8`, `px-0.5 lg:px-1`) allows all 16 permanent teeth per arch (`18–11 | 21–28` & `48–41 | 31–38`) to render side-by-side cleanly on both `768×1024` tablets and `1366×768` / `1920×1080` desktops in EN (LTR) & AR (RTL).
- **Verified Responsive Matrix (Real Chrome, EN LTR & AR RTL):** `1920×1080`, `1366×768`, `768×1024`, `390×844`, and `360×800` — **120+ viewport-route checks passed with `0px` horizontal overflow** and **0 console/page/API errors**.
