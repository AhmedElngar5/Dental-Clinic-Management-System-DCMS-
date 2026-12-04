# Functional Requirements Specification

**Document Status:** Initial Proposal — Pending Approval  
**Date:** December 4, 2026  

Each requirement is uniquely identified (`FR-<MODULE>-<NN>`) with priority (`Must`, `Should`, `Could`).

---

## Module 1: Authentication, Users, Employees & Audit Logging

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-M1-01` | Authenticate users via email/username and password using ASP.NET Core Identity password hashing and issue short-lived JWT access tokens + cryptographically random refresh tokens. | Must |
| `FR-M1-02` | Rotate refresh tokens on `POST /api/auth/refresh-token`, hash tokens at rest (SHA-256), and revoke token families upon replay/reuse detection. | Must |
| `FR-M1-03` | Revoke active refresh tokens on logout (`POST /api/auth/logout`). | Must |
| `FR-M1-04` | Enforce backend role-based authorization policies for `Admin`, `Receptionist`, `Doctor`, and `Accountant`. | Must |
| `FR-M1-05` | Allow `Admin` to create user accounts, assign roles, activate/deactivate accounts, and trigger password resets (plus authenticated users changing their own password). | Must |
| `FR-M1-06` | Allow `Admin` to manage **Employees** (non-doctor staff such as Receptionists, Accountants, Dental Assistants, Nurses) with optional 1:1 link to `ApplicationUser`, job title, employment status, and contact info. | Must |
| `FR-M1-07` | Record immutable `AuditLog` entries for authentication events, user/role changes, finalized medical records, invoice voids, payments, and attachment downloads. | Must |

---

## Module 2: Patient Management

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-M2-01` | Register new patients with unique clinic Patient Code (e.g., `PAT-0001`), full name, date of birth, gender, phone, optional email, address, national ID (optional), and emergency contact. | Must |
| `FR-M2-02` | Maintain patient **Medical Alerts & Allergies** (structured flags/notes e.g., allergies, chronic conditions, blood thinners) surfaced prominently in patient summary responses. | Must |
| `FR-M2-03` | Update patient demographic and contact details (`Receptionist`, `Admin`). | Must |
| `FR-M2-04` | Search, filter (gender, active status, has-alerts, registration date), sort, and paginate patient lists (`pageNumber`, `pageSize`). | Must |
| `FR-M2-05` | Provide a unified **Patient 360 Overview** endpoint returning demographics, alerts, upcoming/past appointments, medical record summaries, active treatment plans, and financial balance summary (filtered by caller role). | Must |
| `FR-M2-06` | Upload, list, download, and soft-delete patient attachments and dental X-rays (`.jpg`, `.png`, `.webp`, `.pdf`, `.dcm`) with category tags (`XRay`, `Panoramic`, `CBCT`, `LabReport`, `ConsentForm`, `Other`) and magic-byte security validation. | Must |

---

## Module 3: Doctor Management & Clinic Resources

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-M3-01` | Create and update Doctor profiles strictly linked `1:1` to an `ApplicationUser` with the `Doctor` role, including specialization, license number, bio, consultation fee, and active flag. | Must |
| `FR-M3-02` | Manage recurring weekly **Doctor Schedules** (day of week, start time, end time, default slot duration, optional default `Operatory`). | Must |
| `FR-M3-03` | Manage **Doctor Time-Off / Leave** periods (start datetime, end datetime, reason, approval/active flag). | Must |
| `FR-M3-04` | Query **Doctor Availability Slots** for a given date/range, subtracting existing appointments and time-off periods. | Must |
| `FR-M3-05` | Manage clinic **Operatories / Chairs** (e.g., Room 1, Room 2, Surgery Suite) and **Clinic Settings** (working hours, clinic metadata). | Should |
| `FR-M3-06` | Provide Doctor-specific appointment lists and performance statistics (completed visits, procedures performed, revenue generated). | Must |

---

## Module 4: Appointment Management

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-M4-01` | Create appointments assigning `Patient`, `Doctor`, optional `Operatory`, optional linked `TreatmentItem`, start date/time (UTC/clinic-aware), duration in minutes, visit reason/type, and notes. | Must |
| `FR-M4-02` | Enforce appointment state transitions: `Scheduled`, `Confirmed`, `CheckedIn`, `Completed`, `Cancelled`, `NoShow`. | Must |
| `FR-M4-03` | Prevent overlapping active appointments for the same `Doctor` (and same `Operatory`, if assigned) using transactional concurrency protection (`sp_getapplock` + `RowVersion`). | Must |
| `FR-M4-04` | Validate appointment times against doctor weekly working schedules and absence of overlapping `DoctorTimeOff`. | Must |
| `FR-M4-05` | Support rescheduling (updating time/doctor/operatory while re-validating conflicts) and cancellation (capturing cancellation reason & actor). | Must |
| `FR-M4-06` | Support calendar queries filtered by date range, doctor, operatory, status, and patient. | Must |

---

## Module 5: Medical Records & Diagnoses

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-M5-01` | Create clinical **Medical Records** linked to `Patient`, authoring `Doctor`, and optional `Appointment`, storing chief complaint, medical/dental history update, clinical examination findings, vital/oral notes, and record status (`Draft` / `Finalized`). | Must |
| `FR-M5-02` | Record structured **Diagnoses** inside a medical record with optional ICD/clinical code, description, severity, and optional FDI tooth/surface reference. | Must |
| `FR-M5-03` | Protect finalized clinical records from silent modification; allow doctors to append timestamped **Medical Record Addenda** to finalized records to preserve audit integrity. | Must |
| `FR-M5-04` | Retrieve chronological patient visit & clinical record history (`GET /api/patients/{id}/medical-records`) restricted to authorized clinical roles (`Doctor`, `Admin` audit read). | Must |

---

## Module 6: Dental Chart (Odontogram — Differentiator)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-M6-01` | Seed and validate the canonical **FDI / ISO 3950** tooth catalog covering all 32 permanent teeth (`11–18`, `21–28`, `31–38`, `41–48`) and 20 deciduous teeth (`51–55`, `61–65`, `71–75`, `81–85`). | Must |
| `FR-M6-02` | Record and update individual tooth conditions (`Healthy`, `Caries`, `Filled`, `Crown`, `Bridge`, `Implant`, `RootCanal`, `Fractured`, `Missing`, `Extracted`, `Impacted`, `Sealant`, `Abscess`) with surface flags (`Mesial`, `OcclusalOrIncisal`, `Distal`, `BuccalOrFacial`, `LingualOrPalatal`) and severity. | Must |
| `FR-M6-03` | Maintain non-destructive **tooth condition history**: changing a tooth/surface condition supersedes the previous active condition (`IsCurrent = false`, `SupersededAt`, `SupersededById`) rather than deleting history. | Must |
| `FR-M6-04` | Return a consolidated **Interactive Dental Chart Aggregate** (`GET /api/patients/{id}/dental-chart`) containing all 52 FDI tooth definitions, active conditions, tooth-linked diagnoses, tooth-linked planned/completed procedures, and optional historical snapshot-as-of-date query. | Must |
| `FR-M6-05` | Automatically update tooth condition history (when configured/confirmed) upon completing a tooth-specific `TreatmentItem` (e.g., marking a `Filling` or `Extraction` completed updates the chart state cleanly). | Should |

---

## Module 7: Treatment Plans & Procedures Catalog

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-M7-01` | Maintain a clinic **Procedure Catalog** (`Code`, `Name`, `Category`, `DefaultDurationMinutes`, `DefaultPrice`, `RequiresTooth`, `RequiresSurface`, `IsActive`). | Must |
| `FR-M7-02` | Create multi-item **Treatment Plans** assigned to `Patient` and responsible `Doctor` with plan title, clinical notes, optional priority phasing, and plan status (`Draft`, `Proposed`, `Approved`, `InProgress`, `Completed`, `Cancelled`). | Must |
| `FR-M7-03` | Add multiple `TreatmentItem` rows to a plan, optionally linking `ToothNumber` (FDI), surfaces, priority order, and **snapshotting `UnitPrice` and `ProcedureName` at creation time**. | Must |
| `FR-M7-04` | Track individual `TreatmentItem` progress (`Planned`, `InProgress`, `Completed`, `Cancelled`) and automatically compute overall Treatment Plan completion percentage and status. | Must |

---

## Module 8: Prescriptions

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-M8-01` | Create prescriptions linked to `Patient`, prescribing `Doctor`, and optional `MedicalRecord` / `Appointment`. | Must |
| `FR-M8-02` | Support multiple structured medication items per prescription (`MedicationName`, `Dosage`, `Frequency`, `DurationDays`, `Quantity`, `Route`, `Instructions`). | Must |
| `FR-M8-03` | Retrieve complete patient prescription history and print-ready prescription DTOs. | Must |

---

## Module 9: Billing, Invoices & Payments

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-M9-01` | Create itemized **Invoices** for a patient, optionally generated directly from unbilled `TreatmentItem`s of a `TreatmentPlan` (or standalone consultation items). | Must |
| `FR-M9-02` | Prevent double-billing the same active `TreatmentItem` across non-voided invoices. | Must |
| `FR-M9-03` | Compute `SubTotal`, `DiscountAmount`, `TaxAmount`, `TotalAmount`, `PaidAmount`, and `BalanceDue` strictly on the backend using `decimal(18,2)`. | Must |
| `FR-M9-04` | Record partial or full **Payments** (`Cash`, `CreditCard`, `DebitCard`, `BankTransfer`, `MobileWallet`, `Insurance`) inside atomic database transactions with optimistic concurrency checking. | Must |
| `FR-M9-05` | Reject any payment exceeding `BalanceDue` and automatically update invoice status (`Issued` → `PartiallyPaid` → `Paid`). | Must |
| `FR-M9-06` | Support invoice voiding (only when uncollected or with explicit reversal/refund audit entry) and printable invoice payload endpoints. | Must |

---

## Module 10: Dashboard & Analytics

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-M10-01` | Provide role-filtered clinic dashboard summary KPIs (`GET /api/reports/dashboard`): total patients, new patients (period), today's scheduled/checked-in/completed/cancelled/no-show appointments, total billed revenue, total collected revenue, and outstanding balances. | Must |
| `FR-M10-02` | Provide monthly and yearly revenue & collections time-series reports (`GET /api/reports/revenue`) formatted for frontend chart libraries. | Must |
| `FR-M10-03` | Provide doctor performance analytics (`GET /api/reports/doctors`): appointments handled, no-show/cancellation rates, procedures completed, and billed/collected contribution. | Must |
