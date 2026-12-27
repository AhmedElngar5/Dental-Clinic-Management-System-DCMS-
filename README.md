# MediCare — Dental Clinic Management System (DCMS)

**DEPI Graduation Project — Full-Stack .NET Dental Practice Management Platform**

A production-ready, bilingual (**Arabic RTL / English LTR**), multi-doctor Dental Clinic Management System built with **ASP.NET Core (.NET 10)**, **Clean Architecture**, **Entity Framework Core + SQL Server**, **React 19 + TypeScript + Tailwind CSS v4**, and an integrated **Role-Aware Smart Dental Assistant** powered by **Google Gemini (`gemini-3.5-flash-lite`)**.

> **Live Demo:** [https://dcms205.runasp.net](https://dcms205.runasp.net)

---

## Core Capabilities

- **5-Role Access Control (`Admin`, `Doctor`, `Receptionist`, `Accountant`, `Patient`):** Server-enforced RBAC with least-privilege DTO projections, horizontal patient/doctor ownership checks, and `AuditLog` tracking.
- **Enterprise Security & Encryption:**
  - **AES-256-GCM Authenticated Encryption at Rest** for sensitive clinical fields (`Allergies`, `ChronicConditions`, `MedicalNotes`, `ChiefComplaint`, `ExaminationFindings`, `ClinicalNotes`, `AddendumNote`, `Diagnoses`, `ToothConditions`, `Prescriptions`).
  - **OWASP PBKDF2-HMAC-SHA512** (`210,000` iterations, `IdentityV3`) password hashing + account lockout (`5` attempts / `15` min).
  - **JWT + Opaque SHA-256 Refresh Token Rotation** with family-wide replay detection and `SecurityStamp` validation.
  - Strict **HTTPS/HSTS**, **CSP**, `Permissions-Policy`, `COOP`, `CORP`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and tiered API rate limiting.
- **Role-Aware Smart Dental Assistant (Arabic & English):**
  - Powered by the Gemini Interactions API (`gemini-3.5-flash-lite`) with deterministic fallback and server-side function calling.
  - Adapts strictly by server-verified `ClaimsPrincipal`: **Guest** (clinic info & dentist search), **Patient** (dentist discovery, real slot lookup, confirmed booking persistence, appointment status), and **Doctor** (read-only schedule & daily summary).
- **Interactive FDI / ISO 3950 Odontogram:** 52-tooth permanent (`11–48`) and deciduous (`51–85`) SVG dental chart with 5-surface charting (`M/O/I/D/B/L`), non-color accessibility patterns, non-destructive condition history, and `?asOfUtc=` point-in-time snapshots.
- **Concurrency-Safe Scheduling & Patient Self-Service Portal:** Working hours, time-off blocks, dental chairs/operatories, real-time slot availability, SQL Server `sp_getapplock` + `RowVersion` double-booking prevention, and self-registration/booking portal.
- **Immutable Clinical Records & Prescriptions:** `Draft → Finalized` dental examination records with append-only `MedicalRecordAddendum` entries, diagnoses, magic-byte validated X-ray/attachment uploads stored outside `wwwroot`, and printable prescriptions.
- **Treatment Plans & Billing Integrity:** Price-snapshotted `TreatmentItem`s, filtered unique index double-billing guard, `decimal(18,2)` server-side totals, partial/full payments, payment reversals, voiding, and printable invoices.
- **Bilingual Arabic RTL / English LTR Responsive UI:** Full EN/AR localization (`1,149` frontend keys + `50` backend `.resx` keys), logical RTL CSS layout, code-split `React.lazy` bundles, and responsive Desktop / Tablet / Mobile views.

---

## Repository Structure

```text
Dental-Clinic-Management-System-DCMS-/
├── DentalClinic.slnx                        # .NET 10 solution file
├── Directory.Build.props                    # Shared MSBuild / compiler properties
├── Start-Dev.bat                            # One-click Windows launcher (API + SPA + LocalDB)
├── Start-Dev.ps1                            # PowerShell development startup script
├── .gitignore                               # Excludes build outputs, secrets, local DBs & scratch files
├── README.md                                # Project overview, structure & quick-start guide
│
├── src/                                     # ASP.NET Core (.NET 10) Clean Architecture Backend
│   ├── DentalClinic.Domain/                 # Entities, Enums, Domain Exceptions, FDI 52-Tooth Catalog
│   ├── DentalClinic.Application/            # Feature Services, DTOs, FluentValidation, Smart Assistant Router
│   ├── DentalClinic.Infrastructure/         # EF Core SQL Server, Migrations, AES-256-GCM Encryption, Identity, JWT, Gemini Client, Secure File Storage
│   └── DentalClinic.API/                    # REST Controllers, Security Middleware, Localization (.resx), OpenAPI/Scalar
│
├── frontend/                                # React 19 + TypeScript + Vite 6 + Tailwind CSS v4 SPA
│   ├── index.html                           # CSP-safe SPA entry point
│   ├── public/bootstrap-lang.js             # External anti-flash RTL/LTR language bootstrap script
│   ├── vite.config.ts                       # Vite config & /api dev proxy to localhost:5265
│   └── src/
│       ├── api/                             # Authenticated fetch client, refresh lock & blob downloads
│       ├── components/                      # Layout, FdiOdontogram, SmartDentalAssistant, ErrorBoundary, ui/ design-system primitives
│       ├── context/                         # AuthContext (session lifecycle & cross-tab sync)
│       ├── design-system/                   # Ceramic & Deep Cypress color/typography tokens
│       ├── i18n/                            # LanguageContext, EN/AR translations & locale formatters
│       ├── pages/                           # Lazy-loaded Role Dashboards, Patients, Appointments, Doctors, Billing, Admin, Patient Portal
│       ├── types/                           # TypeScript API contracts
│       └── utils/                           # Shared clinical, date, validation & debounce helpers
│
├── tests/
│   └── DentalClinic.Tests/                  # 65 xUnit Unit + SQL Server WebApplicationFactory Integration Tests
│       ├── Unit/                            # Domain rules, FDI catalog, AES-256-GCM & PBKDF2 hashing, Gemini client
│       └── Integration/                     # End-to-end workflows, RBAC, encryption at rest, localization, role-aware assistant
│
├── deploy/                                  # Production & On-Premise Deployment Toolkit
│   ├── appsettings.Production.template.json # Sanitized production configuration template (no secrets)
│   ├── Setup-And-Run.ps1                    # Production setup & CSPRNG key generation script
│   ├── build-client-package.ps1             # Self-contained release packaging script
│   ├── Start-Clinic.bat                     # Clinic workstation production launcher
│   ├── migrate.sql                          # SQL Server schema deployment script
│   ├── CLIENT_HANDOVER_GUIDE.md             # Client handover & workstation setup guide
│   └── FREE_HOSTING_GUIDE.md                # Free ASP.NET Core cloud hosting guide
│
├── Documentation/                           # Organized Technical & Academic Documentation
│   ├── README.md                            # Complete Documentation Hub index
│   ├── Architecture/                        # System Architecture, Database Design, ERD, API Spec
│   ├── Design/                              # Ceramic & Deep Cypress Design System specification
│   ├── SmartAssistant/                      # AI Assistant Architecture, Functions, Role Matrix & Setup
│   ├── Requirements/                        # Overview, Functional/Non-Functional Reqs, Business Rules, RBAC
│   ├── Planning/                            # Deployment Guide & Implementation Roadmap
│   └── Research/                            # Competitor Analysis, Feature Matrix & References
│
└── Presentation/                            # Graduation Project Presentation Deck
    ├── MediCare_DCMS_Presentation.pdf
    └── MediCare_DCMS_Presentation.pptx
```

---

## Quick Start (Local Development)

### Prerequisites
- [.NET 10 SDK](https://dotnet.microsoft.com/) (`10.0+`)
- Microsoft SQL Server / LocalDB (`MSSQLLocalDB`)
- [Node.js 20+](https://nodejs.org/) (for React frontend)

### Option A — One-Click Start (Windows)
Double-click [`Start-Dev.bat`](Start-Dev.bat) (or run `powershell -ExecutionPolicy Bypass -File .\Start-Dev.ps1`) to start `MSSQLLocalDB`, install `frontend` dependencies if needed, launch both the Backend API (`http://localhost:5265`) and Frontend SPA (`http://localhost:5173`), and open the app in your browser.

### Option B — Manual Start

#### 1. Backend API
```powershell
dotnet restore DentalClinic.slnx
dotnet run --project src/DentalClinic.API/DentalClinic.API.csproj --launch-profile http
```
- **API Base URL:** `http://localhost:5265`
- **Scalar API Reference:** `http://localhost:5265/scalar/v1`
- **Health Check:** `http://localhost:5265/health`

*(Optional — enable live Gemini responses locally via User Secrets without committing keys; see [`Documentation/SmartAssistant/SETUP.md`](Documentation/SmartAssistant/SETUP.md)):*
```powershell
dotnet user-secrets set "Gemini:ApiKey" "<YOUR-GEMINI-API-KEY>" --project src/DentalClinic.API
```

#### 2. Frontend SPA
```powershell
cd frontend
npm install
npm run dev
```
- **Frontend URL:** `http://localhost:5173` (automatically proxies `/api/*` to `http://localhost:5265`).

### 3. Build & Automated Tests
```powershell
# Backend unit + real SQL Server integration tests (65/65 passing)
dotnet test DentalClinic.slnx

# Frontend strict TypeScript check + production bundle
cd frontend
npm run build
```

---

## Development Demo Accounts

When running locally in `Development` with `Seed:EnableDemoUsers = true`, the seeder initializes demo accounts for all 5 roles (`admin@dentalclinic.local`, `dr.salma@dentalclinic.local`, `reception@dentalclinic.local`, `accountant@dentalclinic.local`, `patient@dentalclinic.local`). Check `Seed:DefaultPassword` in your local `src/DentalClinic.API/appsettings.Development.json` (never use demo passwords in production).

---

## Documentation & Presentation

- **Documentation Hub:** [`Documentation/README.md`](Documentation/README.md)
- **Smart Dental Assistant:** [`Documentation/SmartAssistant/ARCHITECTURE.md`](Documentation/SmartAssistant/ARCHITECTURE.md) · [`FUNCTIONS.md`](Documentation/SmartAssistant/FUNCTIONS.md) · [`ROLE_MATRIX.md`](Documentation/SmartAssistant/ROLE_MATRIX.md) · [`SETUP.md`](Documentation/SmartAssistant/SETUP.md)
- **Design System:** [`Documentation/Design/DESIGN_SYSTEM.md`](Documentation/Design/DESIGN_SYSTEM.md)
- **Graduation Presentation:** [`Presentation/MediCare_DCMS_Presentation.pdf`](Presentation/MediCare_DCMS_Presentation.pdf)
