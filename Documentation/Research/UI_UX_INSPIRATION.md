# UI/UX Inspiration & Original Design Recommendations

**Document Status:** Verified Research Baseline (Phase Zero)  
**Date:** December 4, 2026  

> **Copyright Notice:** No proprietary screenshots, SVGs, or vendor-copyrighted assets are copied. All recommendations below are original design specifications synthesized from usability patterns observed across Open Dental, Dentrix, CareStack, Curve Dental, `OpenDentist`, `DentChart`, and `React-Advanced-Odontogram`.

---

## 1. Key Usability Insights from Industry & Open-Source Systems

1. **Clinical Speed & Zero-Modal Fatigue (Curve Dental & OpenDentist):** Front-desk staff and dentists work under tight 15–30 minute chair intervals. Frequent blocking pop-ups slow intake and scheduling. Slide-over drawers and inline quick-actions outperform nested multi-page forms.
2. **Color + Pattern Accessibility (Dentrix & Dental UI Best Practices):** Dental calendars and odontograms rely heavily on color coding (status, procedure type, existing vs. planned work). Colors must always be paired with text badges, icons, or tooltips for color-vision accessibility and high-glare clinical monitors.
3. **Persistent Safety Banner (OpenDentist & CareStack):** Patient allergies, chronic conditions, and pregnancy/bleeding alerts must stay pinned at the top of the patient workspace across *all* clinical tabs (Odontogram, Medical Records, Prescriptions).
4. **Two-Mode Odontogram Clarity (DentChart & React-Advanced-Odontogram):** Dentists switch between a **Full Arch Adult/Mixed View (32+20 FDI teeth)** with clickable 5-surface crown diagrams (`M/O/D/B/L/I`) and a **Compact Summary / Timeline View** for rapid patient consultation.

---

## 2. Role-Tailored Screen & Layout Recommendations

### 2.1 Admin Dashboard ("Clinic Executive Pulse")
- **KPI Strip (Top Row):** Today's Appointments, Total Active Patients, Monthly Billed Revenue, Monthly Collected Revenue, Outstanding Balances.
- **Charts Row:** Daily/Monthly Revenue vs. Collections bar/area chart; Appointment Status distribution donut (`Completed`, `Cancelled`, `NoShow`, `Scheduled`); Top Doctors by completed procedures & revenue.
- **Operations Panel:** Staff & Doctor roster quick status (active/on-leave today), Audit Log recent security events feed.

### 2.2 Receptionist Workspace ("Front-Desk Command Center")
- **Primary Split Layout:**
  - **Left/Center (70%):** Multi-Doctor / Multi-Operatory **Day & Week Appointment Calendar** (`08:00–22:00` configurable slots) with color-coded status pills (`Scheduled`, `Confirmed`, `CheckedIn`, `Completed`, `Cancelled`, `NoShow`), drag-or-click rescheduling, and "Find Next Available Slot" helper.
  - **Right Rail (30%):** **Live Waiting Room / Patient Queue** showing `Confirmed` arrivals ready for check-in (`CheckedIn` waiting time badge) + quick patient phone/name lookup bar (`Ctrl+K`).
- **Privacy Guardrail:** Receptionists see demographics, appointments, check-in status, and invoice balance summary—**never** clinical diagnoses, clinical notes, or X-ray images.

### 2.3 Doctor Clinical Workspace ("Chairside Hub")
- **Today's Queue Strip:** Chronological list of the doctor's appointments today with one-click **"Open Patient Chart"** button when status is `CheckedIn`.
- **Patient Profile Header (Pinned):** Full name, Age/DOB, Gender, Phone, **High-Visibility Red Medical Alerts Banner** (e.g., *Penicillin Allergy*, *Diabetes*), Last Visit Date.
- **Tabbed Patient Workspace:**
  1. **Overview & Timeline:** Chronological unified feed of visits, clinical records, and active treatment progress.
  2. **Dental Chart (Odontogram):**
     - Top toolbar: Dentition filter (`Permanent 11–48`, `Deciduous 51–85`, `Mixed`), Condition Palette (`Caries`, `Filled`, `Crown`, `Root Canal`, `Missing`, `Implant`, `Fractured`, `Bridge`, `Sealant`), Timeline Snapshot toggle (`Current` vs. `Historical Date`).
     - Center canvas: Interactive anatomical + schematic 5-surface SVG tooth chart (FDI numbered) showing color-coded baseline conditions vs. planned treatments.
     - Right detail drawer: Selected tooth (`#36`) conditions, surface breakdown (`M, O, D, B, L`), linked diagnoses, linked treatment items, and tooth-specific change history.
  3. **Medical Records & X-Rays:** Visit notes (`Chief Complaint`, `Examination`, `Vital/Clinical Findings`, `Diagnosis`), Finalize/Sign toggle + Addenda list, secure lightbox viewer for attached dental X-rays/PDFs.
  4. **Treatment Plans:** Phased/prioritized procedures table (`Tooth`, `Surface`, `Procedure`, `Doctor`, `Snapshotted Fee`, `Status` badge, overall % progress bar, "Ready for Billing" indicator).
  5. **Prescriptions:** Structured medication entry (`Drug Name`, `Dosage`, `Frequency`, `Duration`, `Instructions`) + Printable Prescription preview.

### 2.4 Accountant Workspace ("Financial Ledger & Collections")
- **KPI Strip:** Today's Collections, Monthly Billed vs. Collected, Total Unpaid Balances, Payment Method Breakdown (`Cash`, `Card`, `Bank Transfer`, `Mobile Wallet`).
- **Invoices Queue:** Filterable by `Draft`, `Issued`, `PartiallyPaid`, `Paid`, `Voided` + patient/invoice search.
- **Invoice Detail & Payment Drawer:** Line items linked to completed/accepted `TreatmentItem`s, real-time remaining balance display, "Record Payment" form enforcing `Amount <= BalanceDue`, Payment History receipt table, and Print-ready A4 Invoice view (`@media print` clean layout).

---

## 3. Navigation & Design System Guidelines

- **Information Hierarchy:** Left collapsible sidebar filtered strictly by role permissions + Top contextual breadcrumb + Global Quick Search (`Ctrl+K`) + User profile/role badge.
- **Visual Palette:** Clinical calm neutral background (`#F8FAFC` slate surface, `#FFFFFF` cards) + Medical Teal primary (`#0D9488`) + Semantic clinical badges:
  - Healthy / Completed: Emerald (`#10B981`)
  - Existing / Baseline Dental Work: Cobalt Blue (`#2563EB`)
  - Planned / Pending Pathology: Amber/Crimson (`#EF4444` / `#F59E0B`)
  - Missing / Extracted: Neutral Slate (`#64748B`)
- **Responsive Targets:** Desktop-first (1280px–1920px clinical monitors) with tablet usability (1024px) for chairside iPads/tablets and large click targets (≥ 36px) on odontogram teeth/surfaces.
- **Frontend Framework Note:** UI components remain decoupled from the backend API. Based on research, `react-advanced-odontogram` (MIT) and `angular-advanced-odontogram` (MIT) both support FDI ISO 3950 and clean JSON state hydration—allowing either **React + TypeScript** or **Angular** to consume the exact same REST JSON endpoints.
