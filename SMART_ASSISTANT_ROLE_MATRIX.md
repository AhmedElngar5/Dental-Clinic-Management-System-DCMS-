# MediCare Smart Dental Assistant — Role & Permission Matrix

This document defines the authoritative **server-side** role modes, function allowlists, data-access boundaries, and UI experiences for the **Role-Aware MediCare Smart Dental Assistant**.

> **Security Invariant:** The active assistant mode (`Guest`, `Patient`, `Doctor`, or `Disabled`) is resolved **exclusively on the ASP.NET Core backend** from the verified JWT `ClaimsPrincipal` (`ICurrentUserService`). Roles, `patientId`, or `dentistId` supplied by frontend JavaScript, request bodies, user prompts, or Gemini function arguments are **never trusted** for authorization.

---

## 1. Role Modes Overview

| MediCare ASP.NET Identity Role | Resolved Assistant Mode | Widget Availability | Allowed Operations |
|---|---|---|---|
| *(Unauthenticated)* | `Guest` | Enabled (`/login`, `/register`) | Public clinic info, dental specialties, active dentist discovery, public availability preview |
| `Patient` (with `patient_id` claim) | `Patient` | Enabled (all patient routes) | Dentist discovery, live slot lookup, guided booking (explicit confirmation required), own appointment status |
| `Doctor` (with `doctor_id` claim) | `Doctor` | Enabled (all doctor routes) | **Read-only** own schedule review, own appointment filters, own appointment details |
| `Admin` | `Disabled` | Hidden / Disabled | No assistant mode approved yet; API returns disabled notice & `/appointments` link with zero tool execution |
| `Receptionist` / `Accountant` | `Disabled` | Hidden / Disabled | No assistant mode approved yet; API returns disabled notice & `/appointments` link with zero tool execution |

---

## 2. Backend Tool Allowlist Matrix

Every tool call (from Gemini or structured UI actions) is checked server-side against the active mode's allowlist in `ChatFunctionRouter` **before execution**. Cross-role calls return `status: "error", code: "tool_not_allowed_for_role"`.

| Function Name | Access Type | `Guest` | `Patient` | `Doctor` | `Disabled` (`Admin`/Other) |
|---|---|---:|---:|---:|---:|
| `SearchDentists` | Read (Public) | **ALLOWED** | **ALLOWED** | DENIED | DENIED |
| `GetAvailableSlots` | Read (Public Availability) | **ALLOWED** | **ALLOWED** | DENIED | DENIED |
| `CreateAppointment` | Write (Explicit Confirmation) | DENIED (`requires_login`) | **ALLOWED** (own `patient_id` only) | DENIED | DENIED |
| `GetMyAppointmentStatus` | Read (Private Patient) | DENIED (`requires_login`) | **ALLOWED** (own `patient_id` only) | DENIED | DENIED |
| `GetMySchedule` | Read-Only (Private Doctor) | DENIED | DENIED | **ALLOWED** (own `doctor_id` only) | DENIED |
| `GetMyAppointments` | Read-Only (Private Doctor) | DENIED | DENIED | **ALLOWED** (own `doctor_id` only) | DENIED |
| `GetMyAppointmentDetails` | Read-Only (Private Doctor) | DENIED | DENIED | **ALLOWED** (own `doctor_id` verified) | DENIED |
| *Any write/status/clinical/admin action by Doctor* | Write | DENIED | DENIED | DENIED | DENIED |

---

## 3. Data Access & Privacy Boundaries

### Guest Mode (`Guest`)
- **May Access:** Active/approved dentist public cards (`FullName`, `Specialization`, `ConsultationFee`, `WorkingDaysSummary`), public open time slots, approved clinic FAQ (`ClinicName`, `Address`, `Phone`, dental specialties/services, registration instructions).
- **Must Not Access:** Inactive dentists, any patient data, any appointment records, any doctor private schedule, booking creation.
- **Booking Redirection:** Any booking request returns `requiresLogin: true` with `/login` and `/register` CTAs.

### Patient Mode (`Patient`)
- **May Access:** Public active dentists & open slots, creating appointments for **own `patient_id` only** (strictly after explicit confirmation), viewing **own appointments only**.
- **Must Not Access:** Other patients' appointments or profiles, doctor private schedules, doctor-only tools, admin data, clinical write operations.
- **Privacy Minimization:** `GetMyAppointmentStatus` formats the human-readable summary server-side without sending private booking records back to Gemini.

### Doctor Mode (`Doctor`) — Strictly Read-Only
- **May Access:** Own daily schedule (`GetMySchedule`), own filtered appointments (`today`, `tomorrow`, `upcoming`, `pending`, `confirmed`, `completed` via `GetMyAppointments`), and own appointment details (`GetMyAppointmentDetails`) after server-side check `appointment.DoctorId == ownDoctorId`.
- **Minimal Patient Display Data:** Only authorized patient display name and basic visit scheduling metadata (`ClinicDate`, `StartTime`, `EndTime`, `Status`, `VisitType`, `OperatoryName`, scheduling `Notes`) — **never** full medical histories, radiographs, invoices, or unrelated patients.
- **Must Not Perform:** Booking appointments as a patient, accessing another dentist's schedule or appointments (any `dentistId` argument is ignored/rejected), modifying/cancelling/changing appointment statuses, writing dental records, or prescribing medication.
- **Privacy Minimization:** All 3 doctor read-only tools format their natural-language response **server-side** (`DirectUserMessage`), never transmitting patient names or appointment details to Gemini.

### Disabled Mode (`Admin`, `Receptionist`, `Accountant`)
- **UI:** Floating assistant launcher is not rendered.
- **Backend:** Any direct `POST /api/chat/message` returns `RoleMode: "Disabled"`, runs zero tools, makes zero Gemini API calls, and directs staff to `/appointments`.

---

## 4. Conversation Isolation Rules

1. Every `ConversationSession` stores `OwnerUserId`, `OwnerGuestKey`, and `RoleMode`.
2. Accessing another user's `conversationId` via `POST /api/chat/message` or `DELETE /api/chat/conversations/{id}` returns **`HTTP 403 Forbidden`**.
3. Accessing an authenticated session under a different `RoleMode` (e.g., Patient state reused in Doctor mode) returns **`HTTP 403 Forbidden`**.
4. Upgrading a guest browser session after sign-in clears any previous guest state (`PendingBooking`, `OfferedSlots`, `LastDentistResults`, `GeminiPreviousInteractionId`) and rebinds to the authenticated user & role.
5. Frontend automatically resets `conversationId`, message history, and drafts whenever the authenticated user or role changes (login, logout, account switch).

---

## 5. Role-Specific UI Experience (Shared `SmartDentalAssistant.tsx`)

- **Patient Mode:** Patient welcome message (EN/AR), booking quick chips, interactive dentist cards, date picker & live slot pills, explicit Booking Confirmation Card, booking receipts, and personal appointment status cards.
- **Doctor Mode:** Doctor welcome message (EN/AR), schedule quick chips (`Today's appointments` / `مواعيدي النهارده`, `Upcoming appointments` / `المواعيد القادمة`, `Pending appointments` / `الحجوزات المعلقة`, `Today's schedule summary` / `ملخص جدول اليوم`), daily summary KPI strip (Total / Pending / Confirmed / Completed), doctor appointment cards with one-click "View Details" (`doctor_appointment_details` read-only action), and direct link to `/appointments`. Zero patient booking prompts or dentist-booking cards.
- **Guest Mode:** Public welcome message (EN/AR), public clinic/dentist discovery chips, dentist cards, and Sign In / Register CTAs on booking attempts. Zero personal appointment status controls.
- **Admin / Other Staff:** Assistant launcher hidden.
