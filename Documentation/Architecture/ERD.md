# Entity-Relationship Diagram (ERD) — Preliminary Design

**Document Status:** Initial Proposal — Pending Approval  
**Database Engine:** Microsoft SQL Server  
**Date:** December 4, 2026  

---

## 1. Domain Entity Overview

Building on the prompt's 19 starter entities and Phase Zero research, the schema organizes **26 normalized tables** across 6 cohesive domains:
1. **Identity, Security & Audit:** `ApplicationUser`, `ApplicationRole`, `ApplicationUserRole`, `RefreshToken`, `AuditLog`.
2. **Clinic Resources & Staff:** `ClinicSettings`, `Operatory`, `Employee`, `Doctor`, `DoctorSchedule`, `DoctorTimeOff`.
3. **Patients & Documents:** `Patient`, `PatientAttachment`.
4. **Scheduling:** `Appointment`.
5. **Clinical, Odontogram & Prescriptions:** `ToothCatalog`, `MedicalRecord`, `MedicalRecordAddendum`, `Diagnosis`, `ToothCondition`, `Prescription`, `PrescriptionItem`.
6. **Procedures, Treatment Plans & Billing:** `Procedure`, `TreatmentPlan`, `TreatmentItem`, `Invoice`, `InvoiceItem`, `Payment`.

---

## 2. Complete Mermaid ERD

```mermaid
erDiagram
    ApplicationUser ||--o{ RefreshToken : "owns"
    ApplicationUser ||--o{ AuditLog : "triggers"
    ApplicationUser ||--o| Doctor : "links 1-to-1"
    ApplicationUser ||--o| Employee : "optional login"
    ApplicationUser }o--o{ ApplicationRole : "assigned via UserRoles"

    ClinicSettings ||--o{ Operatory : "contains"

    Doctor ||--o{ DoctorSchedule : "has weekly"
    Doctor ||--o{ DoctorTimeOff : "takes leave"
    Doctor ||--o{ Appointment : "attends"
    Doctor ||--o{ MedicalRecord : "authors"
    Doctor ||--o{ ToothCondition : "charts"
    Doctor ||--o{ TreatmentPlan : "owns"
    Doctor ||--o{ Prescription : "prescribes"

    Operatory ||--o{ DoctorSchedule : "default chair"
    Operatory ||--o{ Appointment : "hosts"

    Patient ||--o{ PatientAttachment : "has files"
    Patient ||--o{ Appointment : "books"
    Patient ||--o{ MedicalRecord : "has visits"
    Patient ||--o{ ToothCondition : "has chart history"
    Patient ||--o{ TreatmentPlan : "receives"
    Patient ||--o{ Prescription : "receives"
    Patient ||--o{ Invoice : "billed via"

    Appointment |o--o| MedicalRecord : "results in"
    Appointment |o--o| Prescription : "issues"

    MedicalRecord ||--o{ MedicalRecordAddendum : "amended by"
    MedicalRecord ||--o{ Diagnosis : "contains"
    MedicalRecord ||--o{ ToothCondition : "records"
    MedicalRecord |o--o{ Prescription : "links"
    MedicalRecord |o--o{ PatientAttachment : "attaches"

    ToothCatalog ||--o{ ToothCondition : "identifies FDI"
    ToothCatalog ||--o{ Diagnosis : "optional tooth"
    ToothCatalog ||--o{ TreatmentItem : "optional tooth"

    ToothCondition |o--o| ToothCondition : "superseded by"

    Procedure ||--o{ TreatmentItem : "template for"
    Procedure ||--o{ InvoiceItem : "optional catalog ref"

    TreatmentPlan ||--o{ TreatmentItem : "contains"
    TreatmentPlan |o--o{ Invoice : "billed into"
    TreatmentItem |o--o{ Appointment : "scheduled via"
    TreatmentItem |o--o| InvoiceItem : "billed once"

    Prescription ||--o{ PrescriptionItem : "contains"

    Invoice ||--o{ InvoiceItem : "itemized in"
    Invoice ||--o{ Payment : "settled by"
```

---

## 3. Core Relationship Summary

- **1-to-1 Staff Identity:** One `Doctor` strictly maps to one `ApplicationUser` (`Unique` FK). An `Employee` (Receptionist, Accountant, Assistant) optionally maps `1:0..1` to `ApplicationUser` (`Unique Filtered Index` where `UserId IS NOT NULL`).
- **Schedule & Operatory Resource Model:** `Doctor` has multiple `DoctorSchedule` and `DoctorTimeOff` rows. `Appointment` connects `Patient`, `Doctor`, optional `Operatory` (dental chair), and optional `TreatmentItem`.
- **FDI Odontogram & Longitudinal History:** `ToothCatalog` pre-seeds all 52 FDI teeth (`11–48`, `51–85`). `ToothCondition` records surface-level or whole-tooth states per patient and uses `IsCurrent` + `SupersededById` for complete historical tracking without overwriting past chart states.
- **Clinical Immutability:** `MedicalRecord` supports `Draft` → `Finalized`; post-finalization edits go to `MedicalRecordAddendum`.
- **Closed-Loop Treatment-to-Billing:** `TreatmentItem` snapshots `Procedure.DefaultPrice` at plan creation; `InvoiceItem` references `TreatmentItemId` (guarded by a filtered unique index to prevent double billing); `Invoice` aggregates `InvoiceItem`s and receives multiple immutable `Payment` ledger entries.
