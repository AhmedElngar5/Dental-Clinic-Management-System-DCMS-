# Research & References — Dental Clinic Management System (DCMS)

**Document Status:** Verified Research Baseline (Phase Zero)  
**Date:** December 4, 2026  
**Scope:** Real-world commercial dental platforms, open-source dental/clinic repositories, clinical standards, and ASP.NET Core security/architecture references.

> **Verification Policy:** All product capabilities, repository metrics, licenses, and technical patterns cited below were directly verified from official documentation, product websites, or public GitHub API/repository inspections on December 4, 2026. Any inferred design takeaways are explicitly marked as **Design Inference**.

---

## 1. Commercial & Enterprise Dental Practice Management Platforms

| Platform | Vendor / Type | Verified Capabilities Relevant to DCMS | Licensing / Pricing Model | Official Verified URLs |
| :--- | :--- | :--- | :--- | :--- |
| **Open Dental** | Open Dental Software (Hybrid desktop + SQL/REST API) | Graphical Odontogram (FDI/Universal/Palmer, permanent & primary teeth, surface codes `M/O/D/B/F/L/I`, historical timeline slider); Treatment Plans (`Active`, `Inactive`, `Saved` snapshots via `treatplan`/`proctp`); Appointments with operatory time blocks & planned appointments; Open XML database schema (`patient`, `procedurelog`, `appointment`, `treatplan`). | Transitioned from GPLv2 (≤ v24.3) to **Proprietary** starting v24.4; MySQL/MariaDB backend with REST API via eConnector. | [opendental.com](https://www.opendental.com/)<br>[Chart Manual](https://www.opendental.com/manual/chart.html)<br>[Treatment Plan Manual](https://www.opendental.com/manual/treatmentplan.html)<br>[Planned Appts](https://www.opendental.com/manual/apptplanned.html)<br>[API Spec](https://www.opendental.com/site/apispecification.html) |
| **Dentrix** | Henry Schein One (Commercial Windows/Enterprise suite) | Tightly integrated 4-module core: **Appointment Book** (color-coded by type/provider/operatory, ASAP waitlist), **Patient Chart** (symbol-based charting, locked clinical notes), **Treatment Planner** (phased multi-visit plans, unscheduled treatment follow-up), **Ledger** (real-time posting from chart completions, aging balances). | Commercial quote-based tiers (Essentials, Pro, Accelerate). | [dentrix.com](https://www.dentrix.com/) |
| **CareStack** | CareStack (Cloud-native All-in-One SaaS) | Cloud scheduling, multi-provider daily huddle dashboard, clinical & perio charting with e-signatures, multi-channel treatment plan presentation, centralized Revenue Cycle Management (RCM) & payment plans, granular provider/clinic KPI analytics. | Commercial SaaS (Essentials from \$829/mo, Intelligence from \$1,299/mo, custom DSO pricing). | [carestack.com](https://carestack.com/) |
| **Curve Dental** | Curve Dental (Cloud-native browser PMS) | Clean browser-first UI, fast general dental/perio charting, multi-phase treatment plans with patient-friendly cost estimates, integrated payment processing, practice KPI dashboards (production, collections, retention). | Commercial SaaS (custom quote-based). | [curvedental.com](https://www.curvedental.com/) |

---

## 2. Open-Source Ecosystems & GitHub Repositories Evaluated

All repositories below were inspected via GitHub API and raw source/schema files on **December 4, 2026**.

### 2.1 ASP.NET Core / C# Clinic & Dental Repositories

| Repository | Stars | License | Last Push | Stack & Observed Structure | Evaluation (Strengths, Flaws & Suitability) | URL |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| **`phamquangvinhfpt/dr-dentist-api`** | 0 | **MIT** | 2025-07-13 | .NET 7, PostgreSQL 16, Redis, SignalR, Hangfire; derived from FullStackHero (`FSH.WebApi.nuspec`); `src/`, `tests/Infrastructure.Test`, `stylecop.json`. | **Strengths:** Strict multi-project Clean Architecture, CI workflow, StyleCop rules.<br>**Flaws:** Targets older .NET 7; heavy multi-tenant boilerplate unnecessary for a single clinic; minimal test suite (`Infrastructure.Test` only). | [GitHub](https://github.com/phamquangvinhfpt/dr-dentist-api) |
| **`adhamdr1/Clinic-System`** | 8 | **None** | 2026-04-20 | .NET 10, SQL Server, EF Core, MediatR CQRS, Hangfire, Redis/RabbitMQ; split into `Core`, `Data`, `Application`, `Infrastructure`, `API`, `Application.Tests`. | **Strengths:** Modern .NET 10 target; clear layer separation + unit test project.<br>**Flaws:** **No LICENSE file** (cannot reuse code safely); **`.env` file committed to repository root** (security anti-pattern); general clinic scope lacking odontogram, treatment plans, and itemized invoices. | [GitHub](https://github.com/adhamdr1/Clinic-System) |
| **`ViolettaNcl/DentalClinic`** | 5 | **MIT** | 2026-11-13 | .NET 10, single `DentalClinic.csproj` (`Controllers`, `Models`, `Data`, `Services`, `Hubs`, `BackgroundJobs`, `HealthChecks`, `DentalClinic.Tests`, Playwright E2E, CodeQL). | **Strengths:** Excellent DevOps/security hygiene (`SECURITY.md`, CodeQL, Playwright, HealthChecks).<br>**Flaws:** Single-project monolith (not multi-layer Clean Architecture); focused on public booking/storefront CRM rather than internal EHR, odontogram, treatment plans, or billing ledger. | [GitHub](https://github.com/ViolettaNcl/DentalClinic) |
| **`HassanHany99/ClinicManagmentAPI`** | 1 | **None** | 2025-10-26 | ASP.NET Core Web API (.NET 8), EF Core, SQL Server; single-project layered layout (`Controllers`, `Services`, `Repositories`, `Unit Of Work`). | **Strengths:** Simple, readable CRUD learning example.<br>**Flaws:** **No LICENSE**; `bin/`, `obj/`, and `.vs/` committed to Git; zero automated tests; no Clean Architecture boundary enforcement. | [GitHub](https://github.com/HassanHany99/ClinicManagmentAPI) |
| **`iamtheaashish/DentalClinicERPSystem`** | 0 | **None** | 2026-09-17 | ASP.NET Core MVC, EF Core, SQL Server, Entra ID OAuth, 2D tooth chart. | **Strengths:** Integrates dental chart concept in .NET.<br>**Flaws:** **No LICENSE**; single-folder MVC layout without Clean Architecture or visible test suite. | [GitHub](https://github.com/iamtheaashish/DentalClinicERPSystem) |

### 2.2 Modern Web Dental PMS, Odontogram Libraries & ERP Modules

| Repository | Stars | License | Last Push | Stack & Observed Structure | Evaluation (Strengths, Flaws & Suitability) | URL |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| **`clawnify/OpenDentist`** | 26 | **MIT** | 2026-12-01 | React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Hono, SQLite (`src/server/schema.sql`). | **Strengths:** Clean modern dental UI/UX; pragmatic schema including `operatories`, `waiting_list`, `tooth_conditions`, `treatment_plan_items`, `lab_cases`.<br>**Flaws:** Uses SQLite `REAL` for money (unsafe for accounting), lacks separate `payments` ledger, lacks role/audit tables and condition history versioning. | [GitHub](https://github.com/clawnify/OpenDentist) |
| **`abinauv/dental-erp`** | 57 | **MIT** | 2026-11-30 | Next.js 16, Prisma ORM, MySQL, Vitest, Playwright visual tests, Docker/Caddy, `TEST_PLAN.md`, `SECURITY.md`. | **Strengths:** Very thorough relational modeling (`DentalChartEntry` with boolean `mesial/distal/occlusal/buccal/lingual` surfaces, `TreatmentPlan`, `Invoice`, `Payment`, `AuditLog`).<br>**Flaws:** 80+ model multi-tenant SaaS schema far exceeds single-clinic scope. | [GitHub](https://github.com/abinauv/dental-erp) |
| **`ZoliQua/React-Advanced-Odontogram`** | 97 | **MIT** | 2026-11-28 | React 18/19, TypeScript, SVG, Vitest + Playwright E2E; supports **FDI (ISO 3950)**, Universal, Palmer, ICDAS, periodontal charting, **HL7 FHIR R4** export/import. | **Strengths:** Best-in-class MIT interactive odontogram component; clean JSON state serialization (`exportStatus`/`importStatus`) and official Angular sibling (`Angular-Advanced-Odontogram`, MIT, 6★).<br>**Recommendation:** Ideal reference for our frontend odontogram data contract. | [React Repo](https://github.com/ZoliQua/React-Advanced-Odontogram)<br>[Angular Repo](https://github.com/ZoliQua/Angular-Advanced-Odontogram) |
| **`dumcep/DentChart`** | 0 | **None** | 2026-05-21 | Repository contains README + PNG/GIF UI screenshots only (no source code published). | **Takeaway:** Useful solely as visual UI inspiration (compact vs. full odontogram views, GDPR anamnesis layout); not a code reference. | [GitHub](https://github.com/dumcep/DentChart) |
| **`OCA/vertical-medical`** | 299 | **AGPL-3.0** | 2026-09-28 | Odoo Community Association Python/XML healthcare modules. | **Flaws:** **AGPL-3.0 copyleft license** requires full source disclosure for network-hosted derivatives; ERP-coupled Python stack incompatible with ASP.NET Core. | [GitHub](https://github.com/OCA/vertical-medical) |
| **`ambientWave/Odoo-Dental-Clinic-Managment-System-With-REST-API`** | 50 | **None** | 2025-09-20 | Python / Odoo custom module + REST wrapper. | **Flaws:** No explicit license; Odoo ERP dependency. | [GitHub](https://github.com/ambientWave/Odoo-Dental-Clinic-Managment-System-With-REST-API) |
| **`Bahmni/openmrs-module-bahmniapps`** | 160 | **MPL-2.0 / NOASSERTION** | 2026-11-29 | OpenMRS/Bahmni frontend medical EHR apps. | **Takeaway:** Gold standard for hospital EHR concepts (immutable clinical encounters), but general medical / hospital scope rather than focused private dental practice. | [GitHub](https://github.com/Bahmni/openmrs-module-bahmniapps) |

### 2.3 Canonical ASP.NET Core Clean Architecture Templates

| Repository | Stars | License | Last Push | Key Architectural Takeaways | URL |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **`jasontaylordev/CleanArchitecture`** | 20,751 | **MIT** | 2026-12-04 | Canonical `Domain -> Application -> Infrastructure -> Web` layout; `.NET 10` support (`Directory.Packages.net10.0.props`), `Microsoft.AspNetCore.OpenApi`, EF Core Identity, xUnit + `WebApplicationFactory` integration tests. | [GitHub](https://github.com/jasontaylordev/CleanArchitecture) |
| **`ardalis/CleanArchitecture`** | 18,560 | **MIT** | 2026-12-04 | Strong DDD patterns (`Core`, `UseCases`, `Infrastructure`, `Web`), `Testcontainers.MsSql`, `Scalar.AspNetCore`, `Serilog.AspNetCore`, `xunit.v3`, `NSubstitute`, `Shouldly`; avoids commercial MediatR via source-generated `Mediator` or explicit handlers. | [GitHub](https://github.com/ardalis/CleanArchitecture) |

---

## 3. Clinical & Engineering Standards Referenced

1. **ISO 3950 / FDI Tooth Numbering & Surface Notation:** Two-digit system (`[Quadrant 1–4 Permanent, 5–8 Deciduous][Position 1–8 / 1–5]`) + standard surfaces **M**esial, **O**cclusal (posterior) / **I**ncisal (anterior), **D**istal, **B**uccal (Facial), **L**ingual (Palatal). Reference: [FDI Notation (Wikipedia)](https://en.wikipedia.org/wiki/FDI_World_Dental_Federation_notation).
2. **OWASP File Upload Security:** Magic-byte binary inspection, extension allowlist, discarded client filenames (server-generated GUIDs), storage outside `wwwroot`, size quotas, and authenticated download streaming. Reference: [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).
3. **.NET 10 OpenAPI & Library Licensing Changes (2025–2026):**
   - `AutoMapper` (v15+) and `MediatR` (v13+) moved to a commercial dual-license (RPL-1.5 / Commercial via Lucky Penny Software), while older MIT `AutoMapper` 14.x builds are affected by `CVE-2026-32933`. **Mapster** (MIT) or explicit typed mapping methods provide a safe MIT alternative.
   - `.NET 10` removes Swashbuckle from default templates in favor of `Microsoft.AspNetCore.OpenApi` (OpenAPI 3.1) paired with **Scalar** or **Swagger UI**.
