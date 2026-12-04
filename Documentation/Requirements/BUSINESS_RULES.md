# Business Rules Specification

**Document Status:** Initial Proposal — Pending Approval  
**Date:** December 4, 2026  

---

## 1. Authentication & User Lifecycle Rules
- **BR-01 (Doctor-User Linkage):** Every `Doctor` record must link 1:1 to an active `ApplicationUser` assigned the `Doctor` role. Deactivating the `ApplicationUser` automatically prevents login and blocks new appointments for that doctor.
- **BR-02 (Refresh Token Rotation):** Every refresh token is single-use. Reusing an already-rotated or revoked refresh token immediately revokes all active tokens for that user session family and logs a high-severity `AuditLog` event.
- **BR-03 (Self-Lockout Prevention):** An `Admin` cannot deactivate their own account or strip their own `Admin` role if they are the last active `Admin` in the clinic.

## 2. Doctor Schedule & Appointment Scheduling Rules
- **BR-04 (Valid Duration & Time):** `StartTime` must be strictly earlier than `EndTime`. Duration must be a multiple of 5 minutes between `10` and `480` minutes. Past appointments cannot be newly booked (`StartTime >= UtcNow - 5 min` grace, unless an `Admin` creates a historical backfill flag).
- **BR-05 (Working Hours Validation):** The requested `[StartTime, EndTime]` (converted to Clinic Local Timezone, e.g., `Africa/Cairo`) must fall completely within an active `DoctorSchedule` record for that doctor's `DayOfWeek` (and within clinic operating hours).
- **BR-06 (Time-Off Validation):** An appointment cannot overlap any active/approved `DoctorTimeOff` period for the assigned doctor.
- **BR-07 (No Doctor Double-Booking):** A doctor cannot have two overlapping appointments whose status is active (`Scheduled`, `Confirmed`, `CheckedIn`, `Completed`):
  $$\text{Existing.StartTime} < \text{New.EndTime} \;\land\; \text{Existing.EndTime} > \text{New.StartTime}$$
- **BR-08 (No Operatory/Chair Double-Booking):** When an `OperatoryId` is assigned to an appointment, two active appointments cannot overlap on the same `OperatoryId`.
- **BR-09 (Appointment State Machine):** Allowed transitions:
  - `Scheduled` → `Confirmed`, `CheckedIn`, `Cancelled`, `NoShow`
  - `Confirmed` → `CheckedIn`, `Cancelled`, `NoShow`
  - `CheckedIn` → `Completed`, `Cancelled`
  - `Completed`, `Cancelled`, `NoShow` → **Terminal states** (cannot transition back to active; requires a new appointment).
- **BR-10 (Check-In Prerequisite):** Only `Scheduled` or `Confirmed` appointments on the scheduled appointment date (within configured check-in window) may transition to `CheckedIn`.

## 3. Medical Records & Clinical Immutability Rules
- **BR-11 (Clinical Authorship):** Only a `Doctor` (matching their own `DoctorId` from JWT claims) may create or edit `Draft` medical records, diagnoses, dental chart entries, and prescriptions.
- **BR-12 (Finalization Immutability):** Once a `MedicalRecord` transitions from `Draft` to `Finalized`, its `ChiefComplaint`, `ExaminationFindings`, `ClinicalNotes`, and linked `Diagnoses` become **immutable**. Subsequent corrections or updates must be persisted as timestamped `MedicalRecordAddendum` records.
- **BR-13 (Safe Deletion Guard):** Medical records, diagnoses, and prescriptions cannot be hard-deleted (`DELETE` is unsupported; erroneous drafts may be discarded before finalization, while finalized items can only be amended).

## 4. Dental Chart (Odontogram — FDI / ISO 3950) Rules
- **BR-14 (Valid FDI Tooth Codes):** Every `ToothCondition`, tooth-specific `Diagnosis`, and tooth-specific `TreatmentItem` must reference one of the **52 valid FDI codes** (`11–18`, `21–28`, `31–38`, `41–48` for Permanent; `51–55`, `61–65`, `71–75`, `81–85` for Deciduous).
- **BR-15 (Surface Semantics):**
  - Posterior teeth (second digit `4–8` permanent, `4–5` primary) accept surfaces `M, O, D, B, L`.
  - Anterior teeth (second digit `1–3`) accept surfaces `M, I, D, B, L` (`Occlusal` is mapped/validated as `Incisal` for anterior teeth).
  - Whole-tooth conditions (`Healthy`, `Missing`, `Extracted`, `Crown`, `Implant`, `RootCanal`, `Impacted`, `Bridge`) allow null/empty surface flags.
- **BR-16 (Non-Destructive Condition History):** Recording a new `ToothCondition` for an already-charted `(PatientId, ToothNumber, SurfaceMask)` marks prior overlapping active conditions `IsCurrent = false` with `SupersededAt = UtcNow` and `SupersededById`, preserving full longitudinal history.
- **BR-17 (Missing/Extracted Tooth Guard):** A tooth marked currently as `Missing` or `Extracted` rejects new surface-restoration (`Filling`, `Crown`) treatment plans unless a prosthodontic/implant replacement (`Implant`, `Bridge`) is selected or the tooth status is explicitly corrected via an addendum.

## 5. Treatment Plans & Procedures Rules
- **BR-18 (Price Snapshotting):** When a `TreatmentItem` is created, `ProcedureNameSnapshot` and `UnitPrice` are copied from `Procedure.Name` and `Procedure.DefaultPrice` (or explicitly overridden by authorized doctor within clinic rules). Subsequent edits to `Procedure.DefaultPrice` never alter existing `TreatmentItem` prices.
- **BR-19 (Plan Progress Calculation):** A `TreatmentPlan`'s completion percentage is derived automatically from non-cancelled `TreatmentItem`s (`CompletedCount / ActiveItemCount * 100`). When all non-cancelled items reach `Completed`, the plan auto-transitions to `Completed`.
- **BR-20 (Tooth-Requirement Validation):** If `Procedure.RequiresTooth = true`, adding that procedure to a `TreatmentPlan` requires a valid FDI `ToothNumber`.

## 6. Billing, Invoices & Financial Rules
- **BR-21 (Precision & Non-Negativity):** All monetary amounts use `decimal(18,2)`. Unit prices, quantities (`> 0`), discounts (`>= 0`, `<= SubTotal`), and tax (`>= 0`) are validated and summed exclusively on the server.
- **BR-22 (No Double-Billing):** A `TreatmentItem` can appear as an `InvoiceItem` on at most **one** non-voided `Invoice` (`Filtered Unique Index` on `TreatmentItemId WHERE TreatmentItemId IS NOT NULL AND IsVoided = 0`).
- **BR-23 (Payment Bounds):** A `Payment` must have `Amount > 0` and `Amount <= Invoice.BalanceDue`. Overpayments are rejected with `400 Bad Request` / `422 Unprocessable Entity`.
- **BR-24 (Invoice Status Transitions):**
  - `Draft` → `Issued`, `Voided`
  - `Issued` → `PartiallyPaid` (when `0 < PaidAmount < TotalAmount`), `Paid` (when `PaidAmount == TotalAmount`), `Voided` (only if `PaidAmount == 0`)
  - `PartiallyPaid` → `Paid` (when `PaidAmount == TotalAmount`)
  - Payments cannot be posted to `Draft`, `Paid`, or `Voided` invoices.
- **BR-25 (Immutable Financial Ledger):** Posted `Payment` rows are never hard-deleted or silently edited. Errors require a logged reversal/refund entry (`IsReversal = true`) executed inside a transaction that adjusts `PaidAmount` safely.

## 7. File Upload & Attachment Rules
- **BR-26 (Allowlisted Formats & Size):** Only `.jpg`, `.jpeg`, `.png`, `.webp`, `.pdf`, and `.dcm` up to `10 MB` per file are accepted.
- **BR-27 (Magic Byte & Path Safety):** Declared MIME type and extension must match verified binary magic bytes; files are persisted outside `wwwroot` under GUID filenames and served only via authorized download endpoints.
