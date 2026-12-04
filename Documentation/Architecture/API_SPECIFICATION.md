# REST API Specification — Preliminary Contract

**Document Status:** Initial Proposal — Pending Approval  
**Base URL:** `/api` (Versioned via headers/docs, standardized JSON `camelCase`)  
**Error Standard:** RFC 9457 `application/problem+json`  
**Date:** December 4, 2026  

---

## 1. Global API Standards

### 1.1 Standard Paginated Response (`PagedResult<T>`)
```json
{
  "items": [],
  "pageNumber": 1,
  "pageSize": 20,
  "totalCount": 142,
  "totalPages": 8
}
```

### 1.2 Standard Error Response (`ProblemDetails`)
```json
{
  "type": "https://tools.ietf.org/html/rfc9110#section-15.5.10",
  "title": "Appointment Scheduling Conflict",
  "status": 409,
  "detail": "Doctor #3 already has an active appointment between 10:00 and 10:30 UTC.",
  "instance": "/api/appointments",
  "traceId": "00-7f9e...",
  "errors": {
    "startAtUtc": ["Selected time slot overlaps an existing booking."]
  }
}
```

---

## 2. Endpoint Contracts by Module

### 2.1 Authentication & Account (`/api/auth`)

| Method | Endpoint | Roles | Request DTO | Response DTO | Rules & Errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Anonymous | `LoginRequest(Email, Password)` | `AuthResponse(AccessToken, RefreshToken, ExpiresAtUtc, UserSummary)` | Validates active account & lockout; rate limited; `401` on bad credentials. |
| `POST` | `/api/auth/refresh-token` | Anonymous | `RefreshTokenRequest(RefreshToken)` | `AuthResponse` | Rotates token; revokes entire family + `401` on reuse/expired/inactive user. |
| `POST` | `/api/auth/logout` | Authenticated | `LogoutRequest(RefreshToken)` | `204 No Content` | Revokes active refresh token + logs audit event. |
| `POST` | `/api/auth/change-password` | Authenticated | `ChangePasswordRequest(CurrentPassword, NewPassword)` | `204 No Content` | Revokes existing refresh tokens; `400` if weak/wrong current password. |

### 2.2 Admin Users, Employees & Clinic Config (`/api/users`, `/api/employees`, `/api/clinic`)

| Method | Endpoint | Roles | Key DTOs & Business Logic |
| :--- | :--- | :--- | :--- |
| `GET/POST/PUT` | `/api/users`, `/api/users/{id}/status`, `/api/users/{id}/reset-password` | `Admin` | Create staff users, toggle `IsActive`, admin password reset (`BR-03` prevents last-admin self-deactivation). |
| `GET/POST/PUT` | `/api/employees`, `/api/employees/{id}` | `Admin` | Manage non-doctor staff (`EmployeeCode`, `JobTitle`, `BaseSalary`, optional `UserId`). |
| `GET/PUT` | `/api/clinic/settings` | `GET`: All Auth / `PUT`: `Admin` | Clinic profile, timezone, default slot minutes, tax %. |
| `GET/POST/PUT` | `/api/clinic/operatories` | `GET`: All Auth / `POST,PUT`: `Admin` | Manage dental chairs/rooms (`RoomCode`, `Name`, `IsActive`). |
| `GET` | `/api/audit-logs` | `Admin` | Paginated, filterable by `userId`, `action`, `entityName`, date range. |

### 2.3 Patients & Attachments (`/api/patients`)

| Method | Endpoint | Roles | Key DTOs & Rules |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/patients` | `Admin, Receptionist, Doctor, Accountant` | Query: `search`, `gender`, `isActive`, `hasMedicalAlerts`, `sortBy`, `pageNumber`, `pageSize`. Returns `PagedResult<PatientSummaryDto>`. |
| `GET` | `/api/patients/{id}` | `Admin, Receptionist, Doctor, Accountant` | Returns `PatientDetailDto`; clinical `MedicalAlerts` shown to `Admin, Receptionist (banner), Doctor`, omitted for `Accountant`. |
| `POST` | `/api/patients` | `Admin, Receptionist` | `CreatePatientRequest` validated with FluentValidation; generates `PAT-xxxx`; `201 Created`. |
| `PUT` | `/api/patients/{id}` | `Admin, Receptionist` | Updates demographics; `RowVersion` check (`409` on stale update); allergies editable by `Doctor, Admin`. |
| `GET` | `/api/patients/{id}/overview` | `Admin, Receptionist, Doctor` | Unified Patient 360 summary (upcoming/past visits, active treatment summary, balance summary; clinical counts masked for `Receptionist`). |
| `GET/POST` | `/api/patients/{id}/attachments` | `GET`: `Doctor, Admin, Receptionist (non-clinical)` / `POST`: `Doctor, Receptionist, Admin` | `multipart/form-data`; validates extension + magic bytes + 10 MB ceiling; stores outside `wwwroot`. |
| `GET/DELETE` | `/api/patients/{id}/attachments/{attachmentId}/download` | `Doctor, Admin` (and `Receptionist` for `IdDocument`/`ConsentForm`) | Streams binary file with verified MIME type and `X-Content-Type-Options: nosniff`; soft delete (`DELETE`). |

### 2.4 Doctors, Schedules & Availability (`/api/doctors`)

| Method | Endpoint | Roles | Key DTOs & Rules |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/doctors` | All Authenticated | Filter by `specialization`, `isActive`, `search`. |
| `GET/POST/PUT` | `/api/doctors`, `/api/doctors/{id}` | `GET`: All Auth / `POST,PUT`: `Admin` | `POST` requires linking an existing or newly created `Doctor`-role user (`1:1` unique check → `409` if already linked). |
| `GET/PUT` | `/api/doctors/{id}/schedules` | `GET`: All Auth / `PUT`: `Admin` | Replace/upsert weekly `DoctorSchedule` blocks validating `EndTime > StartTime` and no duplicate overlapping weekday windows. |
| `GET/POST/DELETE` | `/api/doctors/{id}/time-off` | `GET`: All Auth / `POST,DELETE`: `Admin, Doctor (Own)` | Manage leave ranges (`StartAtUtc < EndAtUtc`); warns/blocks if conflicting scheduled appointments exist (`409`). |
| `GET` | `/api/doctors/{id}/availability` | All Authenticated | Query: `date`, `durationMinutes` → computes open `[Start, End]` slots minus time-off & active appointments. |

### 2.5 Appointments (`/api/appointments`)

| Method | Endpoint | Roles | Request / Response & Validation |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/appointments` | `Admin, Receptionist, Doctor, Accountant` | Filter by `fromUtc`, `toUtc`, `doctorId`, `patientId`, `operatoryId`, `status`, paginated/calendar view. |
| `POST` | `/api/appointments` | `Admin, Receptionist` | `CreateAppointmentRequest(PatientId, DoctorId, OperatoryId?, TreatmentItemId?, StartAtUtc, DurationMinutes, VisitType, Notes?)`. Acquires `sp_getapplock`, validates `BR-04..BR-08`, returns `201` or `409 Conflict` / `422`. |
| `PUT` | `/api/appointments/{id}` | `Admin, Receptionist` | Reschedules/updates appointment using `RowVersion` + `sp_getapplock` re-validation; rejected (`409`) if status is terminal. |
| `PATCH` | `/api/appointments/{id}/status` | `Admin, Receptionist, Doctor` | `UpdateAppointmentStatusRequest(NewStatus, CancellationReason?)`. Enforces `BR-09` state machine & role permissions (`Receptionist`: Confirm/CheckIn/Cancel; `Doctor`: Complete/NoShow on assigned visit). |
| `DELETE` | `/api/appointments/{id}` | `Admin, Receptionist` | Cancels scheduled appointment (soft status transition `Cancelled` with audit trail; never erases completed visits). |

### 2.6 Medical Records & Diagnoses (`/api/medical-records`)

| Method | Endpoint | Roles | Key DTOs & Rules |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/medical-records`, `/api/patients/{id}/medical-records` | `Doctor, Admin (Audit)` | `403` for `Receptionist` & `Accountant`. Chronological clinical history with diagnoses & addenda. |
| `POST` | `/api/medical-records` | `Doctor` | `CreateMedicalRecordRequest(PatientId, AppointmentId?, ChiefComplaint, ExaminationFindings, ClinicalNotes, Diagnoses[], FinalizeNow)`. Links authoring `DoctorId` from JWT. |
| `PUT` | `/api/medical-records/{id}` | `Doctor (Author)` | Allowed **only** while `Status == Draft` (`409` if `Finalized`). Can transition `Draft` → `Finalized`. |
| `POST` | `/api/medical-records/{id}/addenda` | `Doctor` | Appends immutable `MedicalRecordAddendum` to a `Finalized` record (`BR-12`). |

### 2.7 Dental Chart / Odontogram (`/api/patients/{id}/dental-chart`)

| Method | Endpoint | Roles | Key DTOs & Rules |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/dental-chart/catalog` | All Authenticated | Returns seeded 52 FDI `ToothCatalog` definitions (`11–48`, `51–85`) + condition enum legend. |
| `GET` | `/api/patients/{id}/dental-chart` | `Doctor, Admin (Audit)` | Optional `?asOfUtc=` query for historical state snapshot! Returns current (or historical) `ToothCondition`s, tooth-linked `Diagnosis` list, and `TreatmentItem` status overlays per tooth. |
| `POST` | `/api/patients/{id}/dental-chart/conditions` | `Doctor` | `RecordToothConditionRequest(ToothNumber, ConditionType, Surfaces, Severity?, MedicalRecordId?, Notes?)`. Validates FDI code (`BR-14`) & surface rules (`BR-15`); supersedes prior active condition (`BR-16`). |
| `GET` | `/api/patients/{id}/dental-chart/teeth/{toothNumber}/history` | `Doctor, Admin (Audit)` | Returns full chronological history of conditions, diagnoses, and procedures for that specific FDI tooth. |

### 2.8 Procedures, Treatment Plans & Prescriptions

| Method | Endpoint | Roles | Key DTOs & Rules |
| :--- | :--- | :--- | :--- |
| `GET/POST/PUT` | `/api/procedures` | `GET`: All Auth / `POST,PUT`: `Admin` | Clinic procedure catalog (`Code`, `Name`, `Category`, `DefaultDurationMinutes`, `DefaultPrice`, `RequiresTooth`). |
| `GET/POST/PUT` | `/api/treatment-plans`, `/api/treatment-plans/{id}` | `GET`: `Doctor, Admin, Receptionist (summary), Accountant (items)` / `POST,PUT`: `Doctor` | Creates multi-item plan; snapshots `UnitPrice` & `ProcedureName` (`BR-18`). |
| `PATCH` | `/api/treatment-plans/{planId}/items/{itemId}/status` | `Doctor` | Transitions `TreatmentItem` (`Planned` → `InProgress` → `Completed`/`Cancelled`), updates parent plan % & status (`BR-19`). |
| `GET/POST` | `/api/prescriptions`, `/api/patients/{id}/prescriptions` | `GET`: `Doctor, Admin` / `POST`: `Doctor` | Creates multi-medication prescription (`MedicationName`, `Dosage`, `Frequency`, `DurationDays`, `Instructions`). Immutable once issued. |

### 2.9 Invoices, Payments & Reports

| Method | Endpoint | Roles | Key DTOs & Rules |
| :--- | :--- | :--- | :--- |
| `GET/POST` | `/api/invoices`, `/api/invoices/{id}` | `GET`: `Accountant, Admin, Receptionist (summary), Doctor (own plan)` / `POST`: `Accountant, Admin` | Generates invoice from unbilled `TreatmentItemIds` or custom lines; enforces `BR-22` (no double-billing) and backend totals (`BR-21`). |
| `POST` | `/api/invoices/{id}/issue`, `/api/invoices/{id}/void` | `Accountant, Admin` | `Draft` → `Issued`, or `Voided` (with `VoidReason` if `PaidAmount == 0`). |
| `GET` | `/api/invoices/{id}/printable` | `Accountant, Admin, Receptionist` | Returns complete clinic header + itemized breakdown + payment receipts for print/PDF rendering. |
| `GET/POST` | `/api/payments` | `GET`: `Accountant, Admin` / `POST`: `Accountant` | `CreatePaymentRequest(InvoiceId, Amount, PaymentMethod, ReferenceNumber?, Notes?)`. Transactional; rejects overpayment (`BR-23`); updates `Invoice.PaidAmount` & `Status`. |
| `POST` | `/api/payments/{id}/reverse` | `Accountant, Admin` | Creates compensating reversal entry (`IsReversal = true`) with mandatory reason; never deletes ledger history. |
| `GET` | `/api/reports/dashboard` | All Authenticated (Role-Filtered) | Returns clinic KPIs scoped strictly to caller's role permissions. |
| `GET` | `/api/reports/revenue` | `Admin, Accountant` | Query: `fromDate`, `toDate`, `groupBy=day|month|year` → billed vs. collected series & payment method breakdown. |
| `GET` | `/api/reports/doctors` | `Admin, Doctor (Own)` | Appointment counts, completion/no-show rate, procedures completed, revenue contribution per doctor. |
