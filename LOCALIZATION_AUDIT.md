# MediCare DCMS — Bilingual Localization Audit (`EN` LTR + `AR` RTL)

> **Milestone:** Milestone 3 — Complete Bilingual Localization Foundation  
> **Architecture:** ASP.NET Core 10 Localization (`IStringLocalizer<SharedResource>`, `.resx` satellite assemblies, `RequestLocalizationOptions`, `.AspNetCore.Culture` cookie) + React 19 Centralized i18n (`LanguageProvider`, `translations.ts`, `Intl` culture-aware formatters, synchronous RTL bootstrap)  
> **Scope Boundary:** Complete bilingual foundation, ASP.NET Core backend localization, global layout & navigation, and ALL shared UI components (`components/ui/*`, `Layout.tsx`, `ErrorBoundary.tsx`, `App.tsx`, `DesignSystemPage.tsx`). Individual role pages are intentionally preserved un-redesigned for Milestone 4.

---

## 1. Requirements Compliance Matrix

| # | Requirement | Status | Implementation & Evidence |
|---|---|---|---|
| 1 | Arabic and English language switching | **PASSED** | `LanguageSwitcher` component in `Navigation.tsx` wired into both Desktop Sidebar (`data-testid="language-switcher-rail"`) and Mobile Header (`data-testid="language-switcher-mobile"`) plus `/design-system` surface toggle |
| 2 | Proper RTL and LTR document direction | **PASSED** | Synchronous anti-flash bootstrap script in `frontend/index.html` + `LanguageProvider` sets `document.documentElement.lang` (`en`/`ar`), `dir` (`ltr`/`rtl`), and localized `document.title` |
| 3 | Persistent language preference | **PASSED** | Persisted simultaneously in `localStorage` (`dcms_lang`) AND official ASP.NET Core `.AspNetCore.Culture` cookie (`c=ar-EG\|uic=ar-EG` / `c=en-US\|uic=en-US`) via `POST /api/localization/culture`; verified across hard browser reloads & multi-page navigation |
| 4 | Arabic and English typography | **PASSED** | `Plus Jakarta Sans` for LTR (`en`), `IBM Plex Sans Arabic` applied automatically via `html[dir="rtl"], [dir="rtl"]` in `index.css`, `JetBrains Mono` + `.dcms-tabular` with `dir="ltr"` lock on clinic codes (`PAT-0001`, `#16 · MO`) |
| 5 | Localized validation messages | **PASSED** | Backend: ASP.NET Core `SharedResource.resx` / `SharedResource.ar.resx` + `GlobalExceptionHandler` (`ProblemDetails`, ASP.NET Core Identity codes, domain messages) + FluentValidation built-in Arabic validators + DataAnnotations `InvalidModelStateResponseFactory`. Frontend: localized inline client validation in `Layout.tsx` Change Password modal & `ConfirmReasonModal` |
| 6 | Culture-aware date, time, and number formatting | **PASSED** | Frontend `frontend/src/i18n/formatters.ts` (`Intl.DateTimeFormat` / `Intl.NumberFormat` driven by `en-US` vs `ar-EG`) + Backend `CultureInfo.CurrentCulture` formatting verified in `GET /api/localization/culture` (e.g., `AR: ٩ ديسمبر ٢٠٢٦ \| ٨٤٬٥٠٠٫٥٠ ج.م.` vs `EN: Dec 9, 2026 \| EGP 84,500.50`) |
| 7 | Centralized translation resources | **PASSED** | Backend: `src/DentalClinic.API/Resources/SharedResource.resx` + `SharedResource.ar.resx` (`ar\DentalClinic.API.resources.dll`). Frontend: single typed dictionary `frontend/src/i18n/translations.ts` with compile-time `TranslationDictionary` key parity |
| 8 | No hardcoded duplicated translations | **PASSED** | Eliminated all inline EN/AR ternaries from `DesignSystemPage.tsx`, `Layout.tsx`, and every shared UI primitive (`Badge`, `Table`, `Alert`, `Modal`, `FormControls`, `Navigation`, `Card`, `ErrorBoundary`) |
| 9 | Correct sidebar and global navigation direction | **PASSED** | Left-docked (`x=0, w=256`) in EN LTR and right-docked (`x=1110, w=256` on `1366×768`) in AR RTL; sticky viewport height (`lg:sticky lg:top-0 lg:h-screen`); mobile RTL drawer slides cleanly from the right (`x=104, w=256` on `360×800`); mirrored exit icon (`rtl:rotate-180`) |
| 10 | Correct shared layout behavior in both languages | **PASSED** | All shared controls (brand, nav links, role badges, Change Password button & modal, Sign Out, mobile header, `ErrorBoundary`, `ProtectedRoute`, `PaginationBar`, `AppointmentStatusBadge`, `InvoiceStatusBadge`, `MedicalSafetyBanner`, `ConfirmReasonModal`, `Breadcrumb`, `TabBar`, `SearchInput`, `LoadingState`) verified in EN & AR |
| — | Database values NOT modified for display language | **PASSED** | Stored DB roles (`Admin`, `Doctor`, `Receptionist`, `Accountant`) and numeric domain enums (`AppointmentStatus`, `InvoiceStatus`, `ToothCondition`, etc.) remain 100% invariant; translation occurs strictly at the presentation/API-message layer (verified by xUnit test) |

---

## 2. Backend ASP.NET Core Localization Architecture

| File | Role |
|---|---|
| `src/DentalClinic.API/SharedResource.cs` | Marker class for `IStringLocalizer<SharedResource>` |
| `src/DentalClinic.API/Resources/SharedResource.resx` | Default/English centralized backend strings (`Error.Title.*`, `Identity.*`, `Msg.*`) |
| `src/DentalClinic.API/Resources/SharedResource.ar.resx` | Arabic centralized backend strings compiled into `ar/DentalClinic.API.resources.dll` |
| `src/DentalClinic.API/Controllers/LocalizationController.cs` | `GET /api/localization/culture` (reports resolved culture, direction, formatted samples) & `POST /api/localization/culture` (validates & writes `.AspNetCore.Culture` cookie) |
| `src/DentalClinic.API/Extensions/ServiceExtensions.cs` | `AddLocalization(ResourcesPath = "Resources")`, `RequestLocalizationOptions` (`en`, `en-US`, `ar`, `ar-EG`, `ApplyCurrentCultureToResponseHeaders = true`, QueryString -> Cookie -> AcceptLanguage), `AddDataAnnotationsLocalization`, localized `ApiBehaviorOptions.InvalidModelStateResponseFactory` |
| `src/DentalClinic.API/Program.cs` | Registers `app.UseRequestLocalization()` immediately before `app.UseExceptionHandler()` so exception handlers execute under the resolved request culture |
| `src/DentalClinic.API/Middleware/GlobalExceptionHandler.cs` | Localizes RFC 7807 `ProblemDetails` titles, details, ASP.NET Core Identity error codes (`PasswordMismatch`, `PasswordTooShort`, etc.), and domain/validation messages via `IStringLocalizer<SharedResource>` |

---

## 3. Shared Component RTL/LTR Static & Visual Audit

Automated scan of physical directional classes (`text-left`, `text-right`, `ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*`, `border-l`, `border-r`) across every shared component:

| Component / File | Physical Directional Classes | Localized | RTL/LTR Audit Result |
|---|---:|---|---|
| `frontend/src/components/Layout.tsx` | **0** | Yes | Passed — sticky `lg:h-screen`, `max-lg:rtl:translate-x-full` drawer, logical `border-e` & `start-0`, right-aligned LTR-isolated email span, `rtl:rotate-180` Sign Out icon |
| `frontend/src/components/ErrorBoundary.tsx` | **0** | Yes | Passed — sets `dir` dynamically and translates title, fallback message, and Reload CTA |
| `frontend/src/components/ui/Alert.tsx` | **0** | Yes | Passed — `.dcms-safety-strip` (`border-inline-start`) flips to right side in RTL; localized dismiss & safety labels |
| `frontend/src/components/ui/Badge.tsx` | **0** | Yes | Passed — `AppointmentStatusBadge` & `InvoiceStatusBadge` map DB enums via `t()`; `CodePill` & `ToothBadge` lock `dir="ltr"` |
| `frontend/src/components/ui/Button.tsx` | **0** | Yes | Passed — flex ordering reverses icons naturally in RTL |
| `frontend/src/components/ui/Card.tsx` | **0** | Yes | Passed — `StatCard` flex reverses cleanly; `LoadingState` localized |
| `frontend/src/components/ui/FormControls.tsx` | **0** | Yes | Passed — logical `start-3`/`end-3`/`ps-9`/`pe-9`/`ms-1`; `SearchInput` clear label localized |
| `frontend/src/components/ui/Modal.tsx` | **0** | Yes | Passed — header/footer align naturally in RTL; `Modal` close label & `ConfirmReasonModal` labels/errors localized |
| `frontend/src/components/ui/Navigation.tsx` | **0** | Yes | Passed — `LanguageSwitcher`, `Breadcrumb` (`rtl:rotate-180`), `TabBar`, `SidebarBrand`, `SidebarNavItem` all RTL-safe & localized |
| `frontend/src/components/ui/Table.tsx` | **0** | Yes | Passed — logical `text-start`/`text-end`, `PaginationBar` localized counts/buttons + `rtl:rotate-180` chevrons |
| `frontend/src/pages/DesignSystemPage.tsx` | **0** | Yes | Passed — consumes global `useLanguage()`, zero duplicated inline translations, live culture-aware formatting demo |

### RTL/LTR Issues Discovered & Fixed During Milestone 3 Inspection
1. **RTL Email Alignment (`Layout.tsx`):** Applying `dir="ltr"` + `text-start` on the container caused the user email to align left inside the Arabic RTL sidebar. Fixed by inheriting RTL alignment on the container and wrapping only the email text in `<span dir="ltr" className="inline-block">`.
2. **Laptop Viewport Sidebar Fold (`Layout.tsx`):** On `1366×768`, the non-sticky sidebar stretched with main content, pushing the Sign Out button slightly below the fold. Fixed with `lg:sticky lg:top-0 lg:h-screen` and tightened footer spacing so all navigation + language switcher + account buttons stay visible.
3. **Layout Spec Value Alignment (`DesignSystemPage.tsx`):** Same `dir="ltr"` + `text-start` issue on layout dimension cards (`256px`, `56px`, etc.). Fixed with inner `<span dir="ltr">`.

---

## 4. Untouched Individual Role Pages (Scoped for Milestone 4)

Per Milestone 3 instructions, individual role pages were **not redesigned yet**, though all 7 were verified in real Chrome under both `dir="rtl"` and `dir="ltr"` at `1366×768` and `360×800` with **`0px` horizontal overflow** and **0 errors**.

Exact backlog for Milestone 4 (migrating each role page onto the Design System + `useLanguage()` + logical CSS):

| Page / Component | Physical Directional Classes Found | Milestone 4 Action Needed |
|---|---:|---|
| `frontend/src/pages/BillingPage.tsx` | 16 | Replace `text-left`/`text-right` tables & cards with `ui/Table`, `useLanguage()`, and `formatCurrency`/`formatDate` |
| `frontend/src/pages/DashboardPage.tsx` | 15 | Replace legacy `text-left`/`text-right` on Doctor Productivity table (columns touch in RTL) with `ui/Table` & `ui/StatCard` + localized copy |
| `frontend/src/pages/AdminPage.tsx` | 14 | Migrate tabs, forms, and tables to `ui/*` + localized labels/validation |
| `frontend/src/pages/PatientProfilePage.tsx` | 9 | Migrate profile header, `MedicalSafetyBanner`, clinical tabs, and tables to `ui/*` + localized labels |
| `frontend/src/pages/PatientsPage.tsx` | 5 | Migrate search/filter/table/modal to `ui/*` + localized labels |
| `frontend/src/pages/LoginPage.tsx` | 5 | Add `LanguageSwitcher`, migrate inputs/alerts/buttons to `ui/*`, localize labels & errors |
| `frontend/src/pages/AppointmentsPage.tsx` | 3 | Migrate filters, calendar/list, booking & cancel modals to `ui/*` + `formatDateTime` |
| `frontend/src/pages/DoctorsPage.tsx` | 2 | Migrate doctor cards, schedule editor, and time-off dialogs to `ui/*` |
| `frontend/src/components/FdiOdontogram.tsx` | 1 | Convert remaining physical class to logical utility + localize condition legend via `status.toothCondition.*` |

---

## 5. Verification Results (Actual Executed Runs)

- **Backend Build (`dotnet build DentalClinic.slnx`):** **PASSED** (0 warnings, 0 errors; Arabic satellite assembly `ar/DentalClinic.API.resources.dll` generated).
- **Backend Automated xUnit Suite (`dotnet test DentalClinic.slnx`):** **37 / 37 PASSED** (18 unit + 19 SQL Server integration, including 3 new tests in `LocalizationIntegrationTests.cs` covering culture resolution, cookie persistence, unsupported culture 400, Arabic/English login errors, FluentValidation Arabic errors, ASP.NET Core Identity Arabic `PasswordMismatch`, and invariant DB role storage).
- **Frontend Production Build (`npm run build` / `tsc -b && vite build`):** **PASSED** (0 errors; `HardcodedPasswordInProdBundle=False`).
- **Real-Chrome Playwright Localization & RTL/LTR E2E (`verify-localization-m3.mjs`):** **16 / 16 PASSED** — tested EN/AR switching on Desktop & Mobile, `.AspNetCore.Culture` cookie + `localStorage` persistence across hard refresh, live Arabic/English ASP.NET Core Identity validation errors, culture-aware `Intl` date/time/number/currency formatting, all shared UI components, right-docked desktop & mobile RTL navigation drawers, and `0px` horizontal overflow across all 8 routes in both languages and both viewports (`1366×768` & `360×800`).

---

## 6. Post-Redesign Completion Status (Milestones 4–7 Complete)

Every item from the Section 4 backlog has been completed and verified across all 5 viewports (`1920×1080`, `1366×768`, `768×1024`, `390×844`, `360×800`) in both English (LTR) and Arabic (RTL):

| Page / Component | Physical Directional CSS Hits | Legacy Color Hits | Status |
|---|---:|---:|---|
| `BillingPage.tsx` | 0 | 0 | Fully localized (`billing.*`) + Ceramic & Deep Cypress `ui/*` + print invoice |
| `DashboardPage.tsx` | 0 | 0 | Fully localized (Admin, Doctor & Receptionist workspaces) |
| `AdminPage.tsx` | 0 | 0 | Fully localized (Users, Employees, Catalog, Settings, Audit Logs) |
| `PatientProfilePage.tsx` | 0 | 0 | Fully localized (360° Workspace, Records, Plans, Rx Print, Files, Invoices) |
| `PatientsPage.tsx` | 0 | 0 | Fully localized + Medical Safety Screening modal |
| `LoginPage.tsx` | 0 | 0 | Fully localized + pre-login `LanguageSwitcher` + RTL-aligned `dir="ltr"` credential inputs |
| `AppointmentsPage.tsx` | 0 | 0 | Fully localized + Details, Book, Reschedule & audited Cancel modals |
| `DoctorsPage.tsx` | 0 | 0 | Fully localized + Live Open Availability modal + Schedule/Leave modals |
| `FdiOdontogram.tsx` | 0 | 0 | Localized Arabic/English labels & legend with ISO 3950 `dir="ltr"` arch preservation |
| `AccessDeniedPage.tsx` / `NotFoundPage.tsx` / `ErrorBoundary.tsx` | 0 | 0 | Dedicated bilingual 403, 404 & runtime recovery pages |

- **Current Codebase Totals:** `PhysicalDirectionalCssHits = 0`, `LegacyColorClassHits = 0`, `HardcodedPasswordInProdBundle = False`.
- **Cross-App Verification:** Backend xUnit **37 / 37 PASSED** + Chrome Playwright **54 / 54 PASSED** across 4 E2E suites (`verify-cross-app-polish`, `verify-admin-redesign`, `verify-doctor-redesign`, `verify-public-patient-redesign`) covering 120+ viewport-route-language checks.
