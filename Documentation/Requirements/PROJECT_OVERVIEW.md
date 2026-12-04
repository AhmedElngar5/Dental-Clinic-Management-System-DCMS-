# Project Overview — Dental Clinic Management System (DCMS)

**Document Status:** Initial Proposal — Pending Approval  
**Project:** Digital Egypt Pioneers Initiative (DEPI) Graduation Project  
**Date:** December 4, 2026  

---

## 1. Executive Summary

The **Dental Clinic Management System (DCMS)** is a full-stack web application designed for **one multi-doctor dental clinic** to unify front-desk scheduling, clinical charting, treatment planning, prescription management, billing, and operational analytics in a centralized, role-secured platform.

The backend is built as a RESTful Web API using **ASP.NET Core**, **Clean Architecture**, **Entity Framework Core**, and **Microsoft SQL Server**, kept completely decoupled from any specific frontend framework so either **React + TypeScript** or **Angular** can integrate cleanly via standardized JSON/OpenAPI contracts.

---

## 2. Project Scope & Boundaries

### 2.1 In-Scope (Single-Clinic, Multi-Doctor & Multi-Staff)
- **Centralized Clinic Operations:** Supports one dental clinic with multiple doctors, treatment chairs/operatories, receptionists, accountants, and administrators.
- **Core Modules (10+1):**
  1. Authentication, Role-Based Authorization & Audit Logging.
  2. Clinic Staff / Employee Management (non-doctor employees + doctor accounts).
  3. Patient Management (demographics, medical alerts/allergies, attachments, X-rays, unified visit history).
  4. Doctor Management (specializations, working schedules, time-off, chair assignment, performance metrics).
  5. Appointment Scheduling (concurrency-safe booking, operatory/doctor overlap detection, check-in & status lifecycle).
  6. Medical Records (immutable finalized clinical notes, addenda, diagnoses, X-ray attachments).
  7. **Dental Chart / Odontogram (Differentiator):** Interactive **FDI / ISO 3950** data model covering permanent (`11–48`) and deciduous (`51–85`) teeth, tooth surfaces (`M/O/D/B/L/I`), baseline vs. active pathologies, linked procedures, and longitudinal history.
  8. Treatment Plans (multi-procedure phased plans, tooth/surface mapping, creation-time fee snapshotting, progress tracking).
  9. Prescriptions (multi-medication entries, dosage, frequency, duration, printable history).
  10. Billing & Payments (treatment-linked itemized invoices, partial/full payments, multiple payment methods, `decimal(18,2)` backend calculation, transaction safety).
  11. Dashboard & Analytics (operational KPIs, revenue vs. collections, doctor productivity, monthly/yearly reports).

### 2.2 Future Multi-Branch Readiness (Without SaaS Bloat)
- DCMS is **explicitly single-clinic** (no multi-tenant subscription engine, subdomains, or tenant billing).
- To support future branch expansion cleanly without refactoring core scheduling/billing:
  - A `ClinicSettings` / `ClinicBranch` configuration record and `Operatory` (dental chair/room) table structure physical resources cleanly, allowing an optional `BranchId` foreign key to extend to multi-branch operations later if desired.

### 2.3 Explicitly Out-of-Scope for MVP
- Multi-tenant SaaS onboarding & tenant subscription management.
- Insurance EDI clearinghouse integrations (e.g., US X12 837/CDT claims).
- Full 6-point periodontal probing chart grid and tele-dentistry WebRTC video.
- Dental supply chain inventory / sterilization tracking (evaluated for Phase 2 optional extension).

---

## 3. Stakeholders & System Users

| Role | Primary Goals | Access Boundary |
| :--- | :--- | :--- |
| **Admin** | Configure clinic, manage users/employees/doctors/procedure catalog, oversee all KPIs & audit logs. | Full administrative & oversight access; respects clinical record immutability. |
| **Receptionist** | Register/update patients, manage appointment calendar, check patients in, view basic balance status. | **Blocked** from modifying or viewing confidential clinical diagnoses/notes/X-rays. |
| **Doctor** | Review patient medical alerts & history, chart FDI odontogram, write medical records, create treatment plans & prescriptions. | Clinical access to assigned patients & clinic schedule; **blocked** from modifying invoices/payments or clinic system settings. |
| **Accountant** | Generate invoices from treatment plans, record partial/full payments, print receipts, run financial reports. | Full financial access; **blocked** from creating/modifying clinical diagnoses, odontogram, or prescriptions. |

---

## 4. Workspace & Environment Baseline (Inspected Dec 4, 2026)

- **Workspace Path:** `c:\Users\AHMED\OneDrive\Desktop\project DEPI` (currently empty — 0 files).
- **Installed .NET SDKs:** `.NET 10.0.403` and `.NET 8.0.426`; global tool `dotnet-ef 10.0.14`.
- **Database Engine Available:** Microsoft SQL Server LocalDB (`MSSQLLocalDB`), `sqlcmd` v15.0.1300.359, `SQLWriter` running.
- **Node.js Available:** `v26.13.0` (for future frontend SPA tooling).
- **Git Note:** No `.git` repository exists inside the workspace folder itself (a parent `.git` exists at `C:\Users\AHMED`). A dedicated `git init` + `.gitignore` will be initialized inside the workspace upon Phase 6 approval.
