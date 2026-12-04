# Implementation Roadmap — Dental Clinic Management System (DCMS)

**Document Status:** Initial Proposal — Pending Approval  
**Date:** December 4, 2026  

---

## 1. Phased Execution Plan (16 Phases)

| Phase | Milestone Name | Key Deliverables | Exit / Verification Gate |
| :---: | :--- | :--- | :--- |
| **1** | **Research & Competitor Analysis** | 5 Research docs in `Documentation/Research/` with verified URLs & repo evaluations. | Completed (Current Review) |
| **2** | **Requirements Engineering** | Overview, Functional, Non-Functional, RBAC Matrix, Business Rules in `Documentation/Requirements/`. | User Approval |
| **3** | **System Architecture** | Clean Architecture blueprint, package choices, request pipeline (`SYSTEM_ARCHITECTURE.md`). | User Approval |
| **4** | **Database Design & ERD** | 26-table normalized SQL Server schema, Mermaid ERD, cascade-safe FKs, indexes (`DATABASE_DESIGN.md`, `ERD.md`). | User Approval |
| **5** | **API Specification** | Endpoint contracts, DTO shapes, RFC 9457 error semantics (`API_SPECIFICATION.md`). | User Approval |
| **6** | **Solution Setup** | Initialize isolated `.git`, `.gitignore`, `DentalClinic.sln` (4 src + 1 xUnit test project), Serilog, `ProblemDetails`, OpenAPI/Scalar, SQL Server LocalDB connection, initial EF migration & seed data. | `dotnet build` & `dotnet test` pass; `/openapi/v1.json` renders; initial DB migration applies cleanly. |
| **7** | **Authentication & Authorization** | `ApplicationUser`/`ApplicationRole`, JWT + hashed rotated `RefreshToken`, RBAC policies, User/Employee CRUD, `AuditLog` interceptor/service. | Auth unit + integration tests (`401`, `403`, token rotation, replay revocation) pass. |
| **8** | **Patient & Doctor Management** | `Patient` CRUD + medical alerts + search/pagination + secure magic-byte `PatientAttachment` upload/download; `Doctor` profiles, schedules, time-off, `Operatories`, availability slot calculator. | Integration tests verify RBAC isolation (Receptionist blocked from clinical attachments) & file upload traversal/magic-byte rejections. |
| **9** | **Appointment Management** | Booking, reschedule, check-in, completion, cancellation, no-show state machine; `sp_getapplock` + `RowVersion` overlap protection. | Concurrent booking integration test confirms 2 simultaneous requests for same doctor/slot result in 1 `201 Created` and 1 `409 Conflict`. |
| **10** | **Medical Records & Dental Chart (Odontogram)** | `MedicalRecord` (`Draft`/`Finalized`) + `MedicalRecordAddendum` + `Diagnosis`; 52-tooth FDI `ToothCatalog`, `ToothCondition` versioning, `/dental-chart` aggregate & `?asOfUtc=` timeline. | Tests verify finalized record immutability, valid FDI/surface rules, and non-destructive tooth history. |
| **11** | **Treatment Plans & Prescriptions** | `Procedure` catalog, phased `TreatmentPlan` + price-snapshotted `TreatmentItem`s + completion % calculation; `Prescription` + `PrescriptionItem`s. | Tests verify fee snapshot isolation when catalog price changes & progress auto-completion. |
| **12** | **Invoices & Payments** | Treatment-linked `Invoice`, double-billing guard, server-side `decimal(18,2)` totals, transactional partial/full `Payment`s, payment reversal, printable invoice DTO. | Tests verify overpayment rejection, concurrent payment `RowVersion` protection, and double-billing `409` rejection. |
| **13** | **Dashboard & Analytics** | Role-filtered `/reports/dashboard`, `/reports/revenue` (monthly/yearly), `/reports/doctors` using efficient SQL aggregations. | Integration tests verify aggregated totals & role-scoped metric masking. |
| **14** | **Testing & Quality Assurance** | Comprehensive xUnit Unit + `WebApplicationFactory` Integration + Security/RBAC test pass; coverage review & code cleanup. | 100% green `dotnet test`; zero compiler/analyzer warnings on critical paths. |
| **15** | **Frontend Integration** | Finalize React+TS (or Angular) SPA with role dashboards, calendar grid, interactive FDI odontogram (`react-advanced-odontogram`), treatment/invoice UI, and CORS integration. | End-to-end UI workflows verified against live ASP.NET Core API. |
| **16** | **Deployment & Final Documentation** | Production `appsettings` / secrets checklist, Docker/IIS/Azure deployment guide, user manual, final OpenAPI export, graduation presentation artifacts. | Clean release build, reproducible migration script, final demo walkthrough. |

---

## 2. Critical Path & Priority Order

1. **Foundation First (Phases 6–7):** Solution boundaries + Auth/RBAC + Audit + Global Error Handling establish the guardrails before any business module is written.
2. **Core Scheduling Loop (Phases 8–9):** Patients + Doctors + Schedules + Concurrency-Safe Appointments unblock all clinical flows.
3. **Clinical Differentiator (Phases 10–11):** Medical Records + FDI Odontogram + Treatment Plans + Prescriptions represent the core graduation showcase.
4. **Financial Accuracy & Analytics (Phases 12–13):** Invoicing, Payments, and Reporting complete the closed clinical-to-financial loop.
5. **Hardening & UI (Phases 14–16):** Full QA test harness followed by frontend integration and deployment readiness.

---

## 3. Key Project Risks & Mitigations

| Risk | Severity | Mitigation Strategy |
| :--- | :---: | :--- |
| **Double-Booking Race Conditions** | High | Combine SQL `sp_getapplock` (per doctor/operatory) + `RowVersion` + parallel concurrency integration test in Phase 9. |
| **SQL Server Cascade Delete Cycles (Error 1785)** | High | Standardize on `DeleteBehavior.Restrict` across clinical/financial FKs; validate every migration against real `MSSQLLocalDB`. |
| **Frontend Choice Delay** | Medium | Keep backend 100% REST/OpenAPI decoupled; confirm React vs. Angular choice before Phase 15. |
| **Scope Creep (Inventory / WhatsApp / Periodontal 6-Point Grid)** | Medium | Isolate optional enhancements strictly after Phase 14 core verification. |
| **Security Misconfigurations (Secrets in Git / Unsafe File Uploads)** | High | Initialize isolated workspace `.gitignore`, use `dotnet user-secrets` in dev, enforce magic-byte validation + out-of-webroot file storage. |
