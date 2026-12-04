# Technical Inspiration & Architecture Evaluation

**Document Status:** Verified Research Baseline (Phase Zero)  
**Date:** December 4, 2026  

---

## 1. Clean Architecture Evaluation in .NET (2026 Ecosystem)

### 1.1 Reference Templates Compared
- **`jasontaylordev/CleanArchitecture`** (MIT, 20,751★, active .NET 10): Strict `Domain → Application → Infrastructure → Web` dependency rule, `Microsoft.AspNetCore.OpenApi`, EF Core migrations, and `WebApplicationFactory` integration tests.
- **`ardalis/CleanArchitecture`** (MIT, 18,560★, active .NET 10/11): Strong DDD entity encapsulation, `Scalar.AspNetCore`, `Serilog`, `Testcontainers.MsSql`, and `xunit.v3`.
- **Anti-Patterns Observed in Student/Community Clinic Repos:**
  - `adhamdr1/Clinic-System`: Committed `.env` secrets to Git and lacks an OSS license.
  - `HassanHany99/ClinicManagmentAPI`: Committed `bin/`, `obj/`, and `.vs/` artifacts, uses a single project without tests, and lacks a license.
  - `ViolettaNcl/DentalClinic`: Strong CI/security hygiene, but claims Clean Architecture in marketing while putting controllers, EF models, and services inside one `.csproj`.
  - `phamquangvinhfpt/dr-dentist-api`: Over-engineered FullStackHero multi-tenant boilerplate on legacy .NET 7.

### 1.2 Critical Evidence-Based Package Recommendations (Deviation Check vs. Prompt)
Per Section 16 (*"Do not blindly follow this prompt if research reveals a better technical solution"*), research uncovered two major 2025–2026 ecosystem shifts:

1. **Object Mapping — Recommend `Mapster` (MIT) or Typed Mapping Extensions instead of `AutoMapper`:**
   - **Evidence:** `AutoMapper` (v15+) and `MediatR` (v13+) transitioned to a commercial dual-license (RPL-1.5 / Commercial via Lucky Penny Software). Pinning older MIT `AutoMapper` 14.x is unsafe because legacy versions are impacted by **CVE-2026-32933** (high-severity DoS recursion flaw).
   - **Decision:** Use **Mapster** (MIT) or clean static mapping methods in `Application`, and **omit MediatR** in favor of focused Application Services (`IAppointmentService`, `IBillingService`, etc.) to avoid unnecessary indirection and commercial licensing issues.
2. **OpenAPI Documentation & Target Runtime — Recommend `.NET 10 (LTS)` + `Microsoft.AspNetCore.OpenApi` + `Scalar.AspNetCore` / `SwaggerUI`:**
   - **Evidence:** Both `.NET 10.0.403` SDK and `dotnet-ef 10.0.14` are already installed in this workspace (alongside `.NET 8.0.426`). In .NET 10, Microsoft removed Swashbuckle from default templates and provides first-party `Microsoft.AspNetCore.OpenApi` (OpenAPI 3.1). Pairing it with `Scalar.AspNetCore` or `Swashbuckle.AspNetCore.SwaggerUI` (pointing to `/openapi/v1.json`) provides zero-lag modern API exploration.
   - **Fallback:** If DEPI evaluation requires `.NET 8.0`, the exact same architecture works seamlessly on `.NET 8`.

---

## 2. Core Technical Problem Deep-Dives

### 2.1 Appointment Conflict Detection & Concurrency Safety
- **Business Constraints:** Every booking or reschedule must validate:
  1. `EndTime > StartTime` and duration within clinic bounds (e.g., 10–480 minutes).
  2. Doctor exists, is active, and has an active `DoctorSchedule` covering that weekday and `[StartTime, EndTime]` window.
  3. No overlapping approved `DoctorTimeOff` for that doctor.
  4. No overlapping active appointment (`Status NOT IN (Cancelled, NoShow)`) for the same **Doctor** (and same **Operatory**, if an operatory is assigned):
     $$\text{Existing.StartTime} < \text{New.EndTime} \;\land\; \text{Existing.EndTime} > \text{New.StartTime}$$
- **Concurrency Strategy Evaluated:**
  - *Option A (Optimistic `RowVersion` only):* Fails on **new inserts** (`Appointment` doesn't exist yet, so `RowVersion` alone cannot stop two concurrent `INSERT` statements from creating overlapping bookings!).
  - *Option B (`IsolationLevel.Serializable` Transaction):* Prevents phantom reads, but broad range locks on `Appointments` can cause SQL Server lock escalation and deadlocks (`Error 1205`) under concurrent booking across different doctors.
  - *Option C (**Recommended**): SQL Server Application Lock (`sp_getapplock`) per Doctor inside a Database Transaction + Optimistic `RowVersion` on Updates:*
    - Acquiring an exclusive transactional `sp_getapplock` on resource `"DoctorBooking:{DoctorId}"` (and `"OperatoryBooking:{OperatoryId}"` if provided) inside `BeginTransactionAsync()` serializes concurrent bookings *only for that specific doctor/chair* with zero deadlocks across other doctors, while `[Timestamp] byte[] RowVersion` protects concurrent edits/reschedules on existing rows!

### 2.2 Dental Chart (Odontogram) Data Modeling
- **Comparison of Inspected Models:**
  - `OpenDentist`: Flat `tooth_conditions(patient_id, tooth, surface, condition, recorded_at)` — simple, but mixes history and lacks `DoctorId`, `MedicalRecordId`, or superseding semantics.
  - `dental-erp`: `DentalChartEntry` with 5 boolean columns (`mesial, distal, occlusal, buccal, lingual`) + `condition` + `severity` + `diagnosedDate/resolvedDate` — great surface queryability, lacks `Incisal` distinction and procedure/record foreign keys.
  - `Open Dental`: Splits baseline/historical `procedurelog` (`EO`, `EC`, `C`, `TP`) from graphical tooth state and preserves `proctp` snapshots.
- **Recommended DCMS Hybrid Model:**
  - **Reference Catalog (`Tooth`):** Seeded 52 FDI teeth (`11..48`, `51..85`) with Quadrant, DentitionType (`Permanent`/`Deciduous`), Arch, and `IsPosterior` (determines `O` vs `I`).
  - **Versioned Condition Ledger (`ToothCondition`):** Links `PatientId`, `ToothNumber` (FK to `Tooth`), `MedicalRecordId` (nullable for initial intake charting), `RecordedByDoctorId`, `ConditionType` (`Healthy`, `Caries`, `Filled`, `Crown`, `Bridge`, `Implant`, `RootCanal`, `Fractured`, `Missing`, `Extracted`, `Impacted`, `Sealant`, `Abscess`), surface booleans or normalized surface flags (`Mesial`, `Distal`, `OcclusalOrIncisal`, `BuccalOrFacial`, `LingualOrPalatal`), `Severity`, `IsCurrent` (bool), `SupersededAt`, `SupersededById`, and `Notes`.
  - **Linked Clinical Entities:** `Diagnosis` and `TreatmentItem` carry optional `ToothNumber` + surface fields so the API can return a unified `/api/patients/{id}/dental-chart` aggregate combining: (a) Current Tooth Conditions, (b) Active Diagnoses per tooth, (c) Planned/In-Progress/Completed Procedures per tooth, and (d) Full Chronological Tooth History!

### 2.3 Immutable Medical Records & Clinical History Preservation
- `MedicalRecord` uses `Status` (`Draft` → `Finalized`):
  - While `Draft`, the authoring doctor may refine examination findings and notes.
  - Once `Finalized` (or linked to completed billing/signing), core clinical fields become read-only (`409 Conflict` on `PUT`). Corrections are recorded via an append-only `MedicalRecordAddendum` (linking `MedicalRecordId`, `AuthorDoctorId`, `Note`, `CreatedAt`) so original clinical history is never silently overwritten.

### 2.4 Financial Transactions & Monetary Integrity
- **Monetary Type:** All currency columns in SQL Server strictly use `decimal(18,2)` with check constraints (`>= 0` for prices/totals, `> 0` for positive payments).
- **Double-Billing Prevention:** `InvoiceItem.TreatmentItemId` has a filtered unique index (`WHERE TreatmentItemId IS NOT NULL AND IsVoided = 0`) or transactional verification ensuring a `TreatmentItem` cannot be billed twice across active invoices.
- **Payment Recording Transaction:**
  1. Start SQL transaction (`ReadCommitted`).
  2. Read `Invoice` with current `PaidAmount`, `TotalAmount`, `Status`, and `RowVersion`.
  3. Reject if `Invoice.Status` is `Draft` or `Voided`, or if `PaymentAmount > (TotalAmount - PaidAmount)`.
  4. Insert immutable `Payment` row, recalculate `PaidAmount`, transition `Invoice.Status` (`Issued` → `PartiallyPaid` → `Paid`), write `AuditLog`, and commit (`DbUpdateConcurrencyException` returns `409 Conflict`).

### 2.5 Secure File Uploads (OWASP File Upload Cheat Sheet)
- Validate extension allowlist (`.jpg`, `.jpeg`, `.png`, `.webp`, `.pdf`, `.dcm`) AND verify binary **magic bytes** (`FF D8 FF`, `89 50 4E 47`, `25 50 44 46`, `RIFF....WEBP`, DICOM `DICM` at offset 128).
- Enforce strict Kestrel & endpoint request body size limits (e.g., 10 MB per attachment).
- Never trust `file.FileName` on disk: persist files outside `wwwroot` under a server-generated `Guid` name (`SecureStorage/patients/{patientId}/{guid}.bin`), storing original sanitized display filename and MIME type in `PatientAttachment`.
- Serve files exclusively via an authenticated, role-authorized API stream endpoint (`Content-Disposition: attachment` for PDFs/unknowns, `X-Content-Type-Options: nosniff`).

### 2.6 Authentication, JWT, Refresh Tokens & Audit Security
- Store passwords using ASP.NET Core Identity's PBKDF2 (`PasswordHasher<ApplicationUser>`).
- Short-lived JWT Access Tokens (e.g., 15 minutes) + cryptographically random `RefreshToken` stored **hashed (SHA-256)** in SQL Server with **Refresh Token Rotation** and reuse detection (revoking the token family on replay).
- Structured logging via `Serilog` with PII redaction (never log patient names, phone numbers, diagnoses, JWTs, or file contents).
- Explicit `AuditLog` entries capturing `UserId`, `Action`, `EntityName`, `EntityId`, `OldValuesJson` (sanitized), `NewValuesJson` (sanitized), `IpAddress`, and `TimestampUtc`.
