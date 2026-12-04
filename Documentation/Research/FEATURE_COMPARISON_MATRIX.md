# Feature Comparison Matrix

**Document Status:** Verified Research Baseline (Phase Zero)  
**Date:** December 4, 2026  

Legend: ✅ Full / Native · 🟡 Partial / Plugin / Basic · ❌ Not Included · 🎯 **DCMS Core Scope** · 💡 **DCMS Phase-2 / Optional**

---

## 1. Module-by-Module Cross-Platform Comparison

| # | Module / Feature | Open Dental | Dentrix | CareStack | Curve Dental | `OpenDentist` (OSS) | `dental-erp` (OSS) | `dr-dentist-api` (OSS) | **DCMS Decision** |
| :-: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | **Patient Demographics & Search** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🎯 **Core (Module 2)** |
| 1b | Medical Alerts / Allergies Banner | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🟡 | 🎯 **Core (High UX Value)** |
| 1c | Patient Attachments & X-Ray Storage | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ | 🟡 | 🎯 **Core (Secure Upload)** |
| 2 | **Doctor Profiles & Specializations** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🎯 **Core (Module 3)** |
| 2b | Working Schedules & Time-Off Management | ✅ | ✅ | ✅ | ✅ | 🟡 | ✅ | 🟡 | 🎯 **Core (Conflict Validation)** |
| 3 | **Appointment Scheduling & Status Lifecycle** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🎯 **Core (Module 4)** |
| 3b | Overlap / Concurrency Double-Book Prevention | ✅ | ✅ | ✅ | ✅ | 🟡 | ✅ | 🟡 | 🎯 **Core (Transaction Safe)** |
| 3c | Dental Chairs / Operatories Resource | ✅ | ✅ | ✅ | ✅ | ✅ | 🟡 | ❌ | 🎯 **Core (Lightweight Operatory)** |
| 3d | Cancellation Waitlist / ASAP Queue | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | 💡 **Phase-2 Optional** |
| 4 | **Calendar Multi-View (Day/Week/Doctor/Chair)** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | 🎯 **Core API Support** |
| 5 | **Medical Records & Progress Notes** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🎯 **Core (Module 5)** |
| 5b | Locked / Immutable Signed Clinical Notes | ✅ | ✅ | ✅ | ✅ | ❌ | 🟡 | ❌ | 🎯 **Core (Addendum Pattern)** |
| 6 | **Dental Chart (Odontogram — FDI ISO 3950)** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | 🎯 **Core Differentiator (Module 6)** |
| 6b | Deciduous (Primary) + Permanent Teeth | ✅ | ✅ | ✅ | ✅ | 🟡 | 🟡 | ❌ | 🎯 **Core (52 FDI Teeth)** |
| 6c | Surface-Level Tracking (`M/O/D/B/L/I`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | 🎯 **Core** |
| 6d | Tooth Historical Change Timeline | ✅ | ✅ | ✅ | ✅ | 🟡 | ✅ | ❌ | 🎯 **Core (Versioned History)** |
| 6e | Periodontal Probing Chart (6-point pocket depth) | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | 💡 **Deferred (High UI Effort)** |
| 7 | **Treatment Planning (Multi-Procedure)** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 🎯 **Core (Module 7)** |
| 7b | Price Snapshotting at Creation Time | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | 🎯 **Core (Financial Integrity)** |
| 7c | Link Procedures to Teeth & Progress Status | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | 🎯 **Core** |
| 8 | **Prescriptions & Medication History** | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ | 🟡 | 🎯 **Core (Module 8)** |
| 9 | **Billing, Invoices & Partial Payments** | ✅ | ✅ | ✅ | ✅ | 🟡 | ✅ | ✅ | 🎯 **Core (Module 9)** |
| 9b | Treatment-Plan-to-Invoice Conversion | ✅ | ✅ | ✅ | ✅ | 🟡 | ✅ | 🟡 | 🎯 **Core** |
| 9c | Printable / PDF Invoice Export | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | 💡 **Core Data / Phase-2 PDF** |
| 9d | Insurance EDI Clearinghouse / Claims | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ **Out of Scope (US/Enterprise)** |
| 10 | **Dental Supplies Inventory & Sterilization** | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ | 💡 **Phase-2 Optional** |
| 11 | **Notifications (Email / WhatsApp Reminders)** | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | 💡 **Phase-2 (Interface Ready)** |
| 12 | **Dashboard & Revenue/Doctor Analytics** | ✅ | ✅ | ✅ | ✅ | 🟡 | ✅ | 🟡 | 🎯 **Core (Module 10)** |
| 13 | **Employee (Non-Doctor Staff) Management** | ✅ | ✅ | ✅ | ✅ | 🟡 | ✅ | 🟡 | 🎯 **Core (Admin Scope)** |
| 14 | **Granular RBAC + Backend Audit Logging** | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | 🎯 **Core (Security Requirement)** |
| 15 | **Multi-Tenant SaaS / Subscription Billing** | ❌ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ | ❌ **Out of Scope (Single Clinic)** |

---

## 2. Classification Summary

### A. Must-Have Core Features (Approved Baseline Scope)
- JWT + Refresh Token Auth, ASP.NET Core Identity, RBAC (`Admin`, `Receptionist`, `Doctor`, `Accountant`), Audit Logging.
- Patient Registry, Medical Alerts/Allergies, Search/Pagination, Secure Attachments/X-Ray Upload.
- Employee Registry + Doctor Profiles, Specializations, Weekly Schedules, Time-Off, Operatory/Chair Assignment.
- Concurrency-safe Appointment Lifecycle (`Scheduled`, `Confirmed`, `CheckedIn`, `Completed`, `Cancelled`, `NoShow`).
- Immutable Clinical Medical Records (Draft -> Finalized + Addenda), Diagnoses, and Prescriptions.
- **Interactive FDI Odontogram Data Model** (52 permanent + primary teeth, `M/O/D/B/L/I` surfaces, baseline vs. diagnosis vs. treatment status, full historical audit).
- Phased Treatment Plans with price snapshotting and item progress tracking.
- Transactional Invoicing & Partial/Full Payment Ledger (`decimal(18,2)`).
- Role-aware Analytics Dashboard (appointments, revenue, outstanding receivables, doctor productivity).

### B. High-Value Differentiators (Low-to-Medium Complexity, High Graduation Impact)
1. **Dental Chairs (`Operatory`) + Conflict Checking** — prevents both double-booking a doctor *and* double-booking a clinic chair.
2. **Medical Alert Flags on Patient Header** — immediately alerts doctors and receptionists to allergies (e.g. Penicillin) or conditions (e.g. Hypertension/Anticoagulants) without digging into historical records.
3. **Closed-Loop Workflow (`Appointment` → `Clinical Record` → `Odontogram` → `Treatment Plan` → `Invoice` → `Payment`)** — eliminates duplicate data entry.
4. **Clean, Non-Destructive Tooth History API** — supports visual "before/after/timeline" odontogram playback on the frontend.

### C. Features Excluded / Deferred (Preventing Scope Creep)
- **US Insurance EDI / Clearinghouses (CDT X12 837 claims)** — irrelevant to local/single-clinic Egyptian/regional context and adds massive regulatory complexity.
- **Multi-Tenant SaaS Infrastructure & Subscription Billing** — explicitly outside project scope (single clinic, though clean `Operatory` / `ClinicBranch` extensibility is preserved).
- **6-Point Periodontal Charting Grid & Tele-Dentistry Video Calling** — high UI/media complexity relative to core graduation deliverables; can be added later without breaking schema.
- **Full Dental Supply Chain / Sterilization Autoclave Logs** — deferred to Phase 2 optional enhancements.
