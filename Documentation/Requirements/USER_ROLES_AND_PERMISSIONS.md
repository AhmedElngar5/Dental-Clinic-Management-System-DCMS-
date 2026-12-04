# User Roles & Permissions Matrix

**Document Status:** Initial Proposal — Pending Approval  
**Date:** December 4, 2026  

All permissions below are enforced at the **ASP.NET Core Backend Policy & Service Layer**.

---

## 1. Role Definitions

1. **`Admin`:** Clinic owner / system administrator. Full operational, HR, catalog, configuration, and reporting oversight. Cannot silently rewrite finalized clinical records or delete financial payment history.
2. **`Receptionist`:** Front-desk coordinator. Manages patient registration, demographics, appointment calendar, check-ins, and high-level invoice balance lookup for checkout guidance. **Strictly barred from clinical records, diagnoses, odontogram edits, prescriptions, and X-ray content.**
3. **`Doctor`:** Dentist / specialist. Full clinical control for patient examinations, odontogram charting, diagnoses, treatment plans, prescriptions, and medical attachments. **Barred from modifying invoices, recording payments, or altering system configuration.**
4. **`Accountant`:** Finance & billing officer. Manages invoices, records payments, issues receipts/voids, and views financial reports. **Strictly barred from viewing/modifying clinical notes, odontograms, diagnoses, or prescriptions.**

---

## 2. Granular Authorization Matrix

Legend: **C** = Create · **R** = Read · **U** = Update · **D** = Deactivate/Void/Soft-Delete · **Own** = Scoped to self/assigned · **Summary** = Non-clinical header/balance only · **—** = Forbidden (`403 Forbidden`)

| Module / Resource | `Admin` | `Receptionist` | `Doctor` | `Accountant` | Notes & Backend Guardrails |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Users & Roles** | C, R, U, D | — | — | — | Users can read/change their own password & profile (`Own`). |
| **Employees (Staff)** | C, R, U, D | — | — | — | Non-doctor staff profiles managed solely by `Admin`. |
| **Clinic Settings & Operatories** | C, R, U, D | R | R | R | Reference schedules/chairs readable by staff; editable only by `Admin`. |
| **Procedure Catalog (Services & Prices)** | C, R, U, D | R | R | R | Doctors pick procedures for plans; Accountants see pricing; only `Admin` changes base fees. |
| **Doctors (Profiles)** | C, R, U, D | R | R, U (Own bio) | R | Only `Admin` creates doctors or sets active status/specialization. |
| **Doctor Schedules & Time-Off** | C, R, U, D | R | R, C/U (Own Time-Off request) | — | Schedule enforcement validated by booking engine. |
| **Patients (Demographics & Search)** | C, R, U, D | C, R, U | R | R (Summary) | Accountants see patient name/code/phone for billing, not clinical history. |
| **Patients (Medical Alerts/Allergies)** | R | R (Banner only) | C, R, U | — | Receptionists see critical alert banner (safety during check-in) without full clinical notes. |
| **Patient Attachments & X-Rays** | R, D | C, R (ID/Consent docs only) | C, R, D (Own) | — | Clinical `XRay`/`LabReport` files readable strictly by `Doctor` (and `Admin` audit metadata only or clinical review if authorized — **Recommend restricting X-ray file binary downloads strictly to `Doctor` and `Admin`**; confirm in approval). |
| **Appointments** | C, R, U, D | C, R, U, Check-In, Cancel | R (Own/Clinic), Complete, NoShow | R (Billing context) | Doctors mark `Completed`/`NoShow` on assigned visits; Receptionists/Admin create, reschedule, confirm, check in, cancel. |
| **Medical Records & Diagnoses** | R (Audit) | — | C, R, U (Draft Own) + Addendum | — | Receptionists & Accountants receive `403 Forbidden`. Finalized records immutable for all roles. |
| **Dental Chart (Odontogram)** | R (Audit) | — | C, R, U | — | Only `Doctor` can chart/modify tooth conditions and view full clinical chart. |
| **Treatment Plans & Items** | R | R (Status & Approved schedule items) | C, R, U, D (Draft) | R (Approved items for billing) | Receptionist sees approved/unscheduled items to book follow-up visits; Accountant sees items & fees for invoicing. |
| **Prescriptions** | R (Audit) | — | C, R | — | Immutable once created (new prescription or cancel/replace if error). |
| **Invoices** | R, Void (Audit) | R (Balance Summary) | R (Own plan billing status) | C, R, U, Issue, Void | Only `Accountant` (and `Admin` override/void) manages invoice creation/voiding. |
| **Payments** | R | — | — | C, R, Reverse | Financial ledger strictly controlled by `Accountant`; `Admin` has read-only financial oversight. |
| **Dashboard KPIs & Reports** | All Reports | Operational/Appt KPIs | Own Doctor Performance | Revenue & Financial Reports | `GET /api/reports/dashboard` returns role-filtered sections (`null` or omitted fields for unauthorized sections). |
| **Audit Logs** | R | — | — | — | Strictly immutable; readable only by `Admin`. |

---

## 3. Record-Level Clinical Access Policy (Design Decision to Confirm)
- In a single clinic with multiple doctors, should **Doctor A** be able to view the full historical dental chart and prior medical records of a patient treated earlier by **Doctor B**?
  - **Recommended Default (`Yes — Clinic-Wide Clinical Continuity for Assigned/Active Patients`):** In real multi-doctor dental clinics, a patient visiting an endodontist or covering dentist needs their full dental chart, X-rays, allergies, and prior root-canal records visible to the treating doctor. We can enforce that **Doctors can read clinical records for any patient who has an appointment or treatment plan at the clinic**, while **only the authoring Doctor** (or supervising doctor) can edit a `Draft` record or add an addendum to their own record! (Flagged in Questions for Approval.)
