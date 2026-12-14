# MediCare Smart Dental Assistant — Function Calling & Tool Reference

The assistant enforces **strict server-side per-role function allowlists** defined in `AssistantToolNames` (`src/DentalClinic.Application/Features/SmartAssistant/SmartAssistantModels.cs`) and enforced by `ChatFunctionRouter.cs`:

- **Guest (`AssistantRoleMode.Guest`):** `SearchDentists`, `GetAvailableSlots` (public availability preview only).
- **Patient (`AssistantRoleMode.Patient`):** `SearchDentists`, `GetAvailableSlots`, `CreateAppointment`, `GetMyAppointmentStatus`.
- **Doctor (`AssistantRoleMode.Doctor` — Strictly Read-Only):** `GetMySchedule`, `GetMyAppointments`, `GetMyAppointmentDetails`.
- **Disabled (`Admin`, `Receptionist`, `Accountant`):** Empty allowlist (`[]`).

Any unknown tool is rejected with `tool_not_allowed`, and any cross-role tool call is rejected server-side with `tool_not_allowed_for_role` (or `requires_login` when a Guest attempts booking/personal status). See [SMART_ASSISTANT_ROLE_MATRIX.md](SMART_ASSISTANT_ROLE_MATRIX.md).

---

## 1. `SearchDentists`

**Purpose:** Search active and approved dentists currently registered in MediCare's SQL Server `Doctors` table.

### Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `searchTerm` | `string` | No | Dentist name or keyword (e.g., `"Salma"`, `"Nadia"`). |
| `specialty` | `string` | No | Dental specialty in English or Arabic (mapped via bilingual synonym table: e.g., `"تقويم"` → `"Orthodontics"`, `"عصب"` → `"Endodontics"`, `"جراحة"` → `"Oral Surgery"`). |

### Backend Enforcement
- Calls `IDoctorService.ListAsync(..., isActive: true)` — **inactive/unapproved dentists are strictly excluded**.
- Caps results at 10 records.
- Returns **public professional fields only** (`DentistId`, `DoctorCode`, `FullName`, `Specialization`, `ConsultationFee`, `CurrencyCode`, active `WorkingDaysSummary`). Never exposes `UserId`, private `Phone`, or `LicenseNumber`.
- Saves result list in server-side `ConversationSession.LastDentistResults` to enable natural follow-ups (`"the second one"` / `"التاني"`).

### Sample Tool Response (to Model)
```json
{
  "status": "ok",
  "count": 1,
  "dentists": [
    {
      "index": 1,
      "dentistId": 3,
      "fullName": "Dr. Nadia Samir",
      "specialization": "Orthodontics",
      "consultationFee": 450,
      "currencyCode": "EGP",
      "workingDaysSummary": ["Mon 10:00–18:00", "Tue 10:00–18:00", "Wed 10:00–18:00"]
    }
  ]
}
```

---

## 2. `GetAvailableSlots`

**Purpose:** Retrieve live, genuinely open appointment slots for a selected active dentist on a specific future clinic date.

### Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `dentistId` | `integer` | Yes | Numeric `DentistId` (or inherited from `session.SelectedDentistId`). |
| `date` | `string` | Yes | Clinic date in `YYYY-MM-DD` format. |
| `durationMinutes` | `integer` | No | Optional duration in minutes (default from `ClinicSettings.DefaultAppointmentDurationMinutes`, validated `10..180` in 5-min steps). |

### Backend Enforcement
1. Parses and validates `YYYY-MM-DD` date against the clinic's configured timezone (`ClinicSettings.TimeZoneId`).
2. Rejects any past date (`status: "error", code: "past_date"`).
3. Verifies dentist exists and `doctor.IsActive == true` (`dentist_not_found` / `dentist_inactive`).
4. Delegates slot generation strictly to `IDoctorService.GetAvailabilityAsync(...)`, which enforces:
   - Doctor's active `DoctorSchedules` (working days & hours)
   - Approved `DoctorTimeOffs`
   - Existing non-cancelled/non-rejected `Appointments` (prevents overlapping bookings)
   - Current time buffer (excludes past slots on today's date)
5. Issues opaque, server-tracked expiring **`SlotToken`**s (`slot_<guid>`, valid for 10 minutes) stored inside the owner-isolated `ConversationSession.OfferedSlots`.

### Sample Tool Response (to Model)
```json
{
  "status": "ok",
  "dentistId": 3,
  "dentistName": "Dr. Nadia Samir",
  "specialty": "Orthodontics",
  "date": "2026-12-22",
  "slotCount": 16,
  "slots": [
    { "index": 1, "slotToken": "slot_7b2f...", "displayTime": "10:00 AM", "durationMinutes": 30 }
  ]
}
```

---

## 3. `CreateAppointment`

**Purpose:** Stage a booking confirmation summary OR persist a real appointment in SQL Server **only after explicit patient confirmation**.

### Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `dentistId` | `integer` | No | Selected dentist ID (falls back to session). |
| `slotToken` | `string` | No | Server-issued `slotToken` from `GetAvailableSlots`. |
| `date` | `string` | No | Fallback `YYYY-MM-DD` (re-verified live against `IDoctorService.GetAvailabilityAsync` — never trusted blindly!). |
| `time` | `string` | No | Fallback local `HH:mm` time (re-verified live). |
| `service` | `string` | No | Dental service / visit reason (e.g., `"Dental Examination"`, `"Orthodontic Treatment"`). |
| `notes` | `string` | No | Optional short scheduling note (truncated safely at 300 chars). |

> **CRITICAL SECURITY RULE:** `patientId` is **NOT** an accepted parameter. Patient identity is resolved exclusively from `ICurrentUserService.PatientId` (verified server-side JWT `ClaimsPrincipal`).

### Backend Enforcement
1. **Authentication & Role Gate:**
   - Unauthenticated visitor → `code: "requires_login"` + `requiresLogin: true`.
   - Non-patient staff role → `code: "patient_role_required"` (directs staff to `/appointments`).
2. **Idempotency Replay Check:** If `explicitUserConfirmation == true` and `clientIdempotencyKey` was already processed for this `PatientId`, immediately returns the original `AppointmentId` (`code: "booked_idempotent"`) with zero duplicate rows.
3. **Mandatory Confirmation Gate:**
   - All Gemini tool calls pass `explicitUserConfirmation: false`.
   - When `explicitUserConfirmation == false`, `ChatFunctionRouter` stages a 10-minute `PendingBookingDraft`, sets `Stage = "AwaitingConfirmation"`, and returns `code: "confirmation_required"` — **zero database rows are created**.
   - Only an explicit confirmation (`confirm_booking` UI button or explicit confirmation message) triggers `explicitUserConfirmation: true`.
4. **Transactional Persistence:** Calls existing `IAppointmentService.CreateAsync(...)`, which acquires a SQL Server `sp_getapplock`, re-validates working hours, operatory availability, and 3-way doctor/patient/operatory overlap conflicts, saves to `dbo.Appointments`, and records an `AppointmentCreated` row in `dbo.AuditLogs`.

---

## 4. `GetMyAppointmentStatus`

**Purpose:** Retrieve the currently authenticated patient's own upcoming/recent dental appointments and live statuses (`Scheduled`, `Confirmed`, `CheckedIn`, `Completed`, `Cancelled`, `NoShow`, `Rejected`).

### Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `includeHistory` | `boolean` | No | Optional flag to include past/completed/cancelled visits. |

> **CRITICAL SECURITY & PRIVACY RULES:**
> - Never accepts `patientId` from arguments or frontend.
> - Enforces `Patient` role & `ClaimsPrincipal` identity (`requires_login` / `patient_role_required`).
> - Queries exclusively `IAppointmentService.ListAsync(..., patientId: ownPatientId)`.
> - Formats the human-readable Arabic/English response **directly on the server** (`DirectUserMessage`), returning it to the user without transmitting private appointment rows back to the Gemini API.

---

## 5. `GetMySchedule` *(Doctor Mode Only — Read-Only)*

**Purpose:** Retrieve the currently authenticated dentist's daily schedule and workload counts for a clinic date (defaults to clinic today).

### Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `date` | `string` | No | Clinic date in `YYYY-MM-DD` format (defaults to clinic today). |

> **SECURITY:** Never accepts `dentistId`/`doctorId` to query another dentist. Doctor identity is resolved exclusively from `_currentUser.DoctorId` (`doctor_id` claim). Any injected foreign `dentistId` returns `doctor_ownership_violation`.

### Backend Enforcement & Output
- Reuses `IAppointmentService.ListAsync(..., doctorId: ownDoctorId)` and `IDoctorService.GetByIdAsync(ownDoctorId)` for working hours.
- Returns `AssistantDoctorScheduleSummary` (total, pending, confirmed, checked-in, completed, cancelled, working hours) and `AssistantDoctorAppointmentItem[]` (time window, status, service, operatory, minimal patient display name).
- Formats the Arabic/English summary **server-side** without transmitting patient names back to Gemini.

---

## 6. `GetMyAppointments` *(Doctor Mode Only — Read-Only)*

**Purpose:** Retrieve the currently authenticated dentist's appointments filtered by `today`, `tomorrow`, `upcoming`, `pending`, `confirmed`, `completed`, or `all`.

### Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `filter` | `string` | No | One of `today`, `tomorrow`, `upcoming`, `pending`, `confirmed`, `completed`, `all` (default: `upcoming`). |
| `date` | `string` | No | Optional explicit `YYYY-MM-DD` clinic date filter. |

### Backend Enforcement & Output
- Strictly scoped to `doctorId: _currentUser.DoctorId.Value` via `IAppointmentService.ListAsync`.
- Rejects any injected foreign `dentistId` (`doctor_ownership_violation`).
- Returns up to 15 read-only `AssistantDoctorAppointmentItem` records and formats the reply server-side.

---

## 7. `GetMyAppointmentDetails` *(Doctor Mode Only — Read-Only)*

**Purpose:** Retrieve read-only scheduling details for a single appointment owned by the authenticated dentist.

### Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `appointmentId` | `integer` | Yes | Numeric `AppointmentId` belonging to the authenticated dentist. |

### Backend Enforcement & Output
- Fetches via `IAppointmentService.GetByIdAsync(appointmentId)`.
- **Explicit Server-Side Ownership Check:** Verifies `appt.DoctorId == ownDoctorId`. If the appointment belongs to another dentist, strictly rejects with `code: "appointment_access_denied"` and returns zero details.
- Returns read-only `AssistantDoctorAppointmentDetail` (patient display name, patient code, date, start/end time, duration, status, service, operatory, booking notes — never medical records or prescriptions) formatted server-side.
