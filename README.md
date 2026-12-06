# Dental Clinic Management System (DCMS)

**DEPI Graduation Project — Full-Stack Single-Clinic Dental Practice Management Platform**

A production-oriented, single-clinic, multi-doctor Dental Clinic Management System built with **ASP.NET Core (.NET 10 LTS)**, **Clean Architecture**, **Entity Framework Core + SQL Server**, and **React 19 + TypeScript + Tailwind CSS v4**.

---

## Key Capabilities

- **Role-Based Access Control (`Admin`, `Receptionist`, `Doctor`, `Accountant`):** Enforced strictly at the ASP.NET Core backend policy and service layers, with immutable `AuditLog` tracking.
- **JWT + Refresh Token Rotation:** Short-lived JWT access tokens + SHA-256 hashed opaque refresh tokens with automatic replay/reuse family revocation.
- **Patient 360 & Secure File Uploads:** Search/pagination, high-visibility medical alerts/allergies banner, and magic-byte validated X-ray/consent document uploads stored outside `wwwroot`.
- **Concurrency-Safe Scheduling:** Doctor working schedules, time-off blocks, dental chairs/operatories, slot availability calculation, and SQL Server `sp_getapplock` + `RowVersion` double-booking prevention.
- **Interactive FDI / ISO 3950 Odontogram:** 52-tooth permanent (`11–48`) and deciduous (`51–85`) SVG dental chart supporting 5-surface charting (`M/O/I/D/B/L`), non-destructive condition superseding, and `?asOfUtc=` historical snapshots.
- **Immutable Clinical Records & Prescriptions:** `Draft → Finalized` clinical records with append-only `MedicalRecordAddendum` entries, diagnoses, and printable multi-item prescriptions.
- **Treatment Plans & Financial Integrity:** Price-snapshotted `TreatmentItem`s, filtered unique index double-billing guard, `decimal(18,2)` server-side totals, transactional partial/full payments, payment reversals, and printable invoices.

---

## Solution Structure

```text
DentalClinic.slnx
├── src/
│   ├── DentalClinic.Domain/          # Entities, Enums, Domain Exceptions, FDI Tooth Catalog
│   ├── DentalClinic.Application/     # Use-Case Services, DTOs, FluentValidation, Interfaces
│   ├── DentalClinic.Infrastructure/  # EF Core SQL Server, Identity, JWT, Secure File Storage, Seeder
│   └── DentalClinic.API/             # REST Controllers, ProblemDetails Handler, Rate Limiting, OpenAPI/Scalar
├── tests/
│   └── DentalClinic.Tests/           # xUnit Unit + SQL Server WebApplicationFactory Integration Tests
├── frontend/                         # React 19 + TypeScript + Vite + Tailwind CSS v4 SPA
└── Documentation/                    # Research, Requirements, ERD, Database Design, API Spec, Roadmap
```

---

## Quick Start (Local Development)

### Prerequisites
- [.NET 10 SDK](https://dotnet.microsoft.com/) (v10.0+)
- Microsoft SQL Server / LocalDB (`MSSQLLocalDB`)
- Node.js 20+ (for React frontend)

### One-Click Start (Windows)
Double-click [`Start-Dev.bat`](Start-Dev.bat) (or run `powershell -ExecutionPolicy Bypass -File .\Start-Dev.ps1`) to automatically start `MSSQLLocalDB`, install `frontend` npm packages if needed, launch both the Backend API (`http://localhost:5265`) and React Frontend (`http://localhost:5173`), and open the app in your browser.

### 1. Run Backend API (Manual)
```powershell
dotnet restore DentalClinic.slnx
dotnet ef database update -p src/DentalClinic.Infrastructure -s src/DentalClinic.API
dotnet run --project src/DentalClinic.API
```
- API Base URL: `http://localhost:5265`
- OpenAPI Spec: `http://localhost:5265/openapi/v1.json`
- Scalar API Reference UI: `http://localhost:5265/scalar/v1`
- Health Check: `http://localhost:5265/health`

### 2. Run Frontend SPA
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```
- Frontend URL: `http://localhost:5173` (proxies `/api/*` automatically to `http://localhost:5265`).

### 3. Run Automated Tests (Unit + SQL Server Integration)
```powershell
dotnet test DentalClinic.slnx
```

### Development Demo Accounts (`appsettings.Development.json`)
*(Active only when `ASPNETCORE_ENVIRONMENT=Development` and `Seed:EnableDemoUsers=true`)*
- **Admin:** `admin@dentalclinic.local` / `ClinicUser@2026!`
- **Receptionist:** `reception@dentalclinic.local` / `ClinicUser@2026!`
- **Doctor:** `dr.salma@dentalclinic.local` / `ClinicUser@2026!`
- **Accountant:** `accountant@dentalclinic.local` / `ClinicUser@2026!`
