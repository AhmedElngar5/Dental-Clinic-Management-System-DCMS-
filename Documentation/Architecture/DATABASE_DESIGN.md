# Database Design & Schema Specification — Preliminary Design

**Document Status:** Initial Proposal — Pending Approval  
**Target RDBMS:** Microsoft SQL Server (EF Core 10 Code-First Migrations)  
**Date:** December 4, 2026  

---

## 1. Design Principles & SQL Server Conventions

1. **Primary Keys:** `int` / `bigint` identity or `uniqueidentifier`? **Decision:** Use **`int` Identity** (or `bigint` for `AuditLog`) for compact clustered indexes and fast joins inside a single clinic (`Guid` `PublicId` exposed only if needed for non-sequential file keys; sequential integers also enable readable invoice/patient codes). *Note: `ApplicationUser` and `ApplicationRole` use `int` (`IdentityUser<int>`, `IdentityRole<int>`) for clean FK consistency.*
2. **Monetary Precision:** All monetary columns strictly use `decimal(18,2)` with SQL `CHECK` constraints (`>= 0`, or `> 0` for positive payments).
3. **Timestamps:** Store all timestamps in UTC (`datetime2(3)`) with explicit clinic timezone conversion (`Africa/Cairo` configurable in `ClinicSettings`) at presentation/schedule-rule boundaries.
4. **Cascade Path Safety (SQL Server Error 1785 Prevention):** Use `ON DELETE NO ACTION` (`DeleteBehavior.Restrict`) across clinical, patient, doctor, and financial foreign keys to prevent SQL Server multiple-cascade-path errors *and* protect clinical/financial audit history. Use `CASCADE` only on strictly owned child collections (`RefreshToken`, `DoctorSchedule`, `DoctorTimeOff`, `MedicalRecordAddendum`, `Diagnosis`, `PrescriptionItem`, `InvoiceItem`).
5. **Optimistic Concurrency:** Critical mutable tables (`Appointment`, `MedicalRecord`, `TreatmentPlan`, `TreatmentItem`, `Invoice`, `Patient`) carry `RowVersion rowversion` (`byte[]` `[Timestamp]`).

---

## 2. Data Dictionary & Table Schemas

### 2.1 Identity, Security & Audit

#### `AspNetUsers` (`ApplicationUser : IdentityUser<int>`)
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `Id` | `int` | PK, Identity | Inherited from `IdentityUser<int>` |
| `UserName` / `Email` | `nvarchar(256)` | Unique Normalized Indexes | Login identity |
| `FullName` | `nvarchar(150)` | Not Null | Display name |
| `IsActive` | `bit` | Not Null, Default `1` | Checked during login & token refresh |
| `CreatedAtUtc` | `datetime2(3)` | Not Null | Audit timestamp |

#### `RefreshTokens` (`RefreshToken`)
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `Id` | `int` | PK, Identity | |
| `UserId` | `int` | FK → `AspNetUsers(Id)` `CASCADE` | |
| `TokenHash` | `nvarchar(128)` | Unique, Not Null | SHA-256 hash of opaque 64-byte token |
| `TokenFamilyId` | `uniqueidentifier` | Not Null | Groups rotated token chain for replay detection |
| `ExpiresAtUtc` | `datetime2(3)` | Not Null | e.g., +7 days |
| `CreatedAtUtc` | `datetime2(3)` | Not Null | |
| `CreatedByIp` | `nvarchar(45)` | Nullable | IPv4/IPv6 |
| `RevokedAtUtc` | `datetime2(3)` | Nullable | Set on logout, rotation, or reuse breach |
| `ReplacedByTokenHash` | `nvarchar(128)` | Nullable | Next token in rotation chain |

#### `AuditLogs` (`AuditLog`)
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `Id` | `bigint` | PK, Identity | High-volume append-only table |
| `UserId` | `int` | FK → `AspNetUsers(Id)` `NO ACTION`, Nullable | Nullable for failed anonymous login attempts |
| `Action` | `nvarchar(60)` | Not Null | e.g., `LoginSuccess`, `MedicalRecordFinalized`, `PaymentRecorded` |
| `EntityName` | `nvarchar(80)` | Not Null | Target domain entity |
| `EntityId` | `nvarchar(64)` | Nullable | Primary key string |
| `OldValuesJson` | `nvarchar(max)` | Nullable | Non-PII-scrubbed or minimal audit diff |
| `NewValuesJson` | `nvarchar(max)` | Nullable | |
| `IpAddress` | `nvarchar(45)` | Nullable | |
| `CorrelationId` | `nvarchar(64)` | Nullable | Ties to HTTP trace ID |
| `TimestampUtc` | `datetime2(3)` | Not Null | Indexed descending |

---

### 2.2 Clinic Settings, Staff & Doctors

#### `ClinicSettings` (Single Clinic Profile — Extensible to Branches)
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `Id` | `int` | PK, Identity | Seeded with Id=1 |
| `ClinicName` | `nvarchar(150)` | Not Null | Shown on printable invoices/prescriptions |
| `Phone` / `Email` | `nvarchar(30)` / `nvarchar(150)` | Not Null / Nullable | |
| `Address` | `nvarchar(300)` | Not Null | |
| `TaxRegistrationNumber` | `nvarchar(50)` | Nullable | For clinic receipts |
| `TimeZoneId` | `nvarchar(64)` | Not Null, Default `'Africa/Cairo'` | |
| `DefaultSlotMinutes` | `int` | Not Null, Default `30`, `CHECK (> 0)` | |
| `CurrencyCode` | `nvarchar(10)` | Not Null, Default `'EGP'` | Configurable |
| `DefaultTaxRatePercent` | `decimal(5,2)` | Not Null, Default `0.00` | |

#### `Operatories` (Dental Chairs / Rooms)
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `Id` | `int` | PK, Identity | |
| `ClinicSettingsId` | `int` | FK → `ClinicSettings(Id)` `NO ACTION` | Future branch anchor |
| `Name` | `nvarchar(60)` | Unique, Not Null | e.g., `Room 1 - General`, `Room 2 - Ortho` |
| `RoomCode` | `nvarchar(20)` | Unique, Not Null | e.g., `CHR-01` |
| `IsActive` | `bit` | Not Null, Default `1` | |

#### `Employees` (Non-Doctor Staff)
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `Id` | `int` | PK, Identity | |
| `UserId` | `int` | FK → `AspNetUsers(Id)` `NO ACTION`, Nullable | Filtered Unique Index (`WHERE UserId IS NOT NULL`) |
| `EmployeeCode` | `nvarchar(20)` | Unique, Not Null | e.g., `EMP-001` |
| `FullName` | `nvarchar(150)` | Not Null | |
| `JobTitle` | `nvarchar(80)` | Not Null | e.g., `Receptionist`, `Accountant`, `Dental Assistant` |
| `Phone` | `nvarchar(30)` | Not Null | |
| `Email` | `nvarchar(150)` | Nullable | |
| `HireDate` | `date` | Not Null | |
| `BaseSalary` | `decimal(18,2)` | Not Null, `CHECK (>= 0)` | |
| `IsActive` | `bit` | Not Null, Default `1` | |
| `CreatedAtUtc` / `UpdatedAtUtc` | `datetime2(3)` | Not Null / Nullable | |

#### `Doctors`
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `Id` | `int` | PK, Identity | |
| `UserId` | `int` | FK → `AspNetUsers(Id)` `NO ACTION`, **Unique, Not Null** | Mandatory 1:1 with `ApplicationUser` |
| `DoctorCode` | `nvarchar(20)` | Unique, Not Null | e.g., `DOC-001` |
| `FullName` | `nvarchar(150)` | Not Null | |
| `Specialization` | `nvarchar(100)` | Not Null | e.g., `Endodontics`, `Prosthodontics`, `General Dentistry` |
| `LicenseNumber` | `nvarchar(50)` | Unique, Not Null | Syndicate/Medical license ID |
| `Phone` | `nvarchar(30)` | Not Null | |
| `ConsultationFee` | `decimal(18,2)` | Not Null, `CHECK (>= 0)` | |
| `ColorHex` | `nvarchar(10)` | Not Null, Default `'#0D9488'` | Calendar color coding |
| `IsActive` | `bit` | Not Null, Default `1` | |
| `CreatedAtUtc` / `UpdatedAtUtc` | `datetime2(3)` | Not Null / Nullable | |

#### `DoctorSchedules` & `DoctorTimeOffs`
- **`DoctorSchedules`:** `Id` (PK), `DoctorId` (FK `CASCADE`), `DayOfWeek` (`tinyint` `CHECK (0..6)`), `StartTime` (`time(0)`), `EndTime` (`time(0)` `CHECK (> StartTime)`), `DefaultOperatoryId` (FK → `Operatories` `NO ACTION`, Nullable), `IsActive` (`bit`).
- **`DoctorTimeOffs`:** `Id` (PK), `DoctorId` (FK `CASCADE`), `StartAtUtc` (`datetime2(3)`), `EndAtUtc` (`datetime2(3)` `CHECK (> StartAtUtc)`), `Reason` (`nvarchar(250)`), `IsApproved` (`bit` default `1`), `CreatedAtUtc`.

---

### 2.3 Patients & Attachments

#### `Patients`
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `Id` | `int` | PK, Identity | |
| `PatientCode` | `nvarchar(20)` | Unique, Not Null | Auto-generated `PAT-0001` |
| `FirstName` / `LastName` | `nvarchar(80)` | Not Null | Indexed for fast search |
| `DateOfBirth` | `date` | Not Null | |
| `Gender` | `tinyint` | Not Null | Enum (`Male=1`, `Female=2`) |
| `Phone` | `nvarchar(30)` | Not Null | Indexed (non-unique to allow family guardians) |
| `AlternatePhone` | `nvarchar(30)` | Nullable | |
| `Email` | `nvarchar(150)` | Nullable | |
| `NationalId` | `nvarchar(30)` | Nullable | Filtered unique index when non-null |
| `Address` | `nvarchar(300)` | Nullable | |
| `EmergencyContactName` / `Phone` | `nvarchar(120)` / `nvarchar(30)` | Nullable | |
| `Allergies` | `nvarchar(500)` | Nullable | Surfaced on alert banner |
| `ChronicConditions` | `nvarchar(500)` | Nullable | e.g., Diabetes, Hypertension, Anticoagulants |
| `MedicalNotes` | `nvarchar(1000)` | Nullable | Baseline intake notes |
| `IsActive` | `bit` | Not Null, Default `1` | Soft deactivation |
| `RowVersion` | `rowversion` | Concurrency token | |
| `CreatedAtUtc` / `UpdatedAtUtc` | `datetime2(3)` | Not Null / Nullable | |

#### `PatientAttachments`
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `Id` | `int` | PK, Identity | |
| `PatientId` | `int` | FK → `Patients(Id)` `NO ACTION` | |
| `MedicalRecordId` | `int` | FK → `MedicalRecords(Id)` `NO ACTION`, Nullable | |
| `UploadedByUserId` | `int` | FK → `AspNetUsers(Id)` `NO ACTION` | |
| `Category` | `tinyint` | Not Null | `XRay`, `Panoramic`, `CBCT`, `LabReport`, `ConsentForm`, `IdDocument`, `Other` |
| `OriginalFileName` | `nvarchar(255)` | Not Null | Sanitized display name only |
| `StoredFileName` | `nvarchar(100)` | Unique, Not Null | Server-generated GUID name outside `wwwroot` |
| `ContentType` | `nvarchar(100)` | Not Null | Verified MIME |
| `FileSizeBytes` | `bigint` | Not Null, `CHECK (> 0 AND <= 10485760)` | Max 10 MB |
| `Notes` | `nvarchar(500)` | Nullable | |
| `IsDeleted` | `bit` | Not Null, Default `0` | Soft-delete |
| `UploadedAtUtc` | `datetime2(3)` | Not Null | |

---

### 2.4 Scheduling

#### `Appointments`
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `Id` | `int` | PK, Identity | |
| `PatientId` | `int` | FK → `Patients(Id)` `NO ACTION` | |
| `DoctorId` | `int` | FK → `Doctors(Id)` `NO ACTION` | |
| `OperatoryId` | `int` | FK → `Operatories(Id)` `NO ACTION`, Nullable | |
| `TreatmentItemId` | `int` | FK → `TreatmentItems(Id)` `NO ACTION`, Nullable | Optional plan item link |
| `StartAtUtc` | `datetime2(3)` | Not Null | Indexed `(DoctorId, StartAtUtc, EndAtUtc)` |
| `EndAtUtc` | `datetime2(3)` | Not Null, `CHECK (> StartAtUtc)` | |
| `DurationMinutes` | `int` | Not Null, `CHECK (DurationMinutes BETWEEN 10 AND 480)` | |
| `Status` | `tinyint` | Not Null | `Scheduled=1, Confirmed=2, CheckedIn=3, Completed=4, Cancelled=5, NoShow=6` |
| `VisitType` | `nvarchar(80)` | Not Null | e.g., `Consultation`, `Procedure`, `FollowUp`, `Emergency` |
| `Notes` | `nvarchar(500)` | Nullable | Non-clinical scheduling notes |
| `CancellationReason` | `nvarchar(300)` | Nullable | Required when `Status = Cancelled` |
| `CheckedInAtUtc` / `CompletedAtUtc` | `datetime2(3)` | Nullable | Workflow timestamps |
| `CreatedByUserId` | `int` | FK → `AspNetUsers(Id)` `NO ACTION` | |
| `RowVersion` | `rowversion` | Concurrency token | |
| `CreatedAtUtc` / `UpdatedAtUtc` | `datetime2(3)` | Not Null / Nullable | |

---

### 2.5 Clinical Records, Odontogram & Prescriptions

#### `ToothCatalog` (Seeded Reference Table — 52 FDI ISO 3950 Teeth)
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `ToothNumber` | `tinyint` | PK (Non-Identity) | Valid FDI: `11..18, 21..28, 31..38, 41..48, 51..55, 61..65, 71..75, 81..85` |
| `Quadrant` | `tinyint` | Not Null, `CHECK (Quadrant BETWEEN 1 AND 8)` | `1–4` Permanent, `5–8` Deciduous |
| `PositionInQuadrant` | `tinyint` | Not Null, `CHECK (PositionInQuadrant BETWEEN 1 AND 8)` | |
| `DentitionType` | `tinyint` | Not Null | `Permanent=1, Deciduous=2` |
| `Arch` | `tinyint` | Not Null | `Maxillary=1, Mandibular=2` |
| `Name` | `nvarchar(100)` | Not Null | e.g., `Permanent Mandibular Left First Molar` |
| `IsPosterior` | `bit` | Not Null | Determines Occlusal (`O`) vs Incisal (`I`) |

#### `MedicalRecords`, `MedicalRecordAddenda` & `Diagnoses`
- **`MedicalRecords`:** `Id` (PK), `PatientId` (FK `NO ACTION`), `DoctorId` (FK `NO ACTION`), `AppointmentId` (FK `NO ACTION`, Nullable, Filtered Unique Index when non-null), `VisitDateUtc` (`datetime2(3)`), `ChiefComplaint` (`nvarchar(500)`), `MedicalHistoryUpdate` (`nvarchar(1000)` Nullable), `ExaminationFindings` (`nvarchar(2000)`), `ClinicalNotes` (`nvarchar(4000)` Nullable), `Status` (`tinyint` `Draft=1, Finalized=2`), `FinalizedAtUtc` (`datetime2(3)` Nullable), `RowVersion` (`rowversion`), `CreatedAtUtc`, `UpdatedAtUtc`.
- **`MedicalRecordAddenda`:** `Id` (PK), `MedicalRecordId` (FK `CASCADE`), `AuthorDoctorId` (FK `NO ACTION`), `AddendumNote` (`nvarchar(2000)` Not Null), `CreatedAtUtc` (`datetime2(3)`).
- **`Diagnoses`:** `Id` (PK), `MedicalRecordId` (FK `CASCADE`), `ToothNumber` (FK → `ToothCatalog` `NO ACTION`, Nullable), `Surfaces` (`nvarchar(10)` Nullable, e.g., `MOD`), `Code` (`nvarchar(30)` Nullable), `Description` (`nvarchar(500)` Not Null), `Severity` (`tinyint`: `Mild=1, Moderate=2, Severe=3`), `CreatedAtUtc`.

#### `ToothConditions` (Odontogram State + Longitudinal History)
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `Id` | `int` | PK, Identity | |
| `PatientId` | `int` | FK → `Patients(Id)` `NO ACTION` | |
| `ToothNumber` | `tinyint` | FK → `ToothCatalog(ToothNumber)` `NO ACTION` | FDI tooth |
| `MedicalRecordId` | `int` | FK → `MedicalRecords(Id)` `NO ACTION`, Nullable | Nullable for baseline intake chart |
| `RecordedByDoctorId` | `int` | FK → `Doctors(Id)` `NO ACTION` | |
| `ConditionType` | `tinyint` | Not Null | `Healthy, Caries, Filled, Crown, Bridge, Implant, RootCanal, Fractured, Missing, Extracted, Impacted, Sealant, Abscess` |
| `SurfaceMesial` | `bit` | Not Null, Default `0` | `M` |
| `SurfaceDistal` | `bit` | Not Null, Default `0` | `D` |
| `SurfaceOcclusalIncisal` | `bit` | Not Null, Default `0` | `O` (posterior) / `I` (anterior) |
| `SurfaceBuccalFacial` | `bit` | Not Null, Default `0` | `B` / `F` |
| `SurfaceLingualPalatal` | `bit` | Not Null, Default `0` | `L` / `P` |
| `Severity` | `tinyint` | Nullable | `Mild=1, Moderate=2, Severe=3` |
| `Notes` | `nvarchar(500)` | Nullable | |
| `IsCurrent` | `bit` | Not Null, Default `1` | Filtered index `(PatientId, ToothNumber) WHERE IsCurrent = 1` |
| `RecordedAtUtc` | `datetime2(3)` | Not Null | |
| `SupersededAtUtc` | `datetime2(3)` | Nullable | Set when replaced by newer condition |
| `SupersededById` | `int` | FK → `ToothConditions(Id)` `NO ACTION`, Nullable | Linked list of changes |

#### `Prescriptions` & `PrescriptionItems`
- **`Prescriptions`:** `Id` (PK), `PrescriptionNumber` (`nvarchar(30)` Unique), `PatientId` (FK `NO ACTION`), `DoctorId` (FK `NO ACTION`), `MedicalRecordId` (FK `NO ACTION`, Nullable), `AppointmentId` (FK `NO ACTION`, Nullable), `IssuedAtUtc` (`datetime2(3)`), `Notes` (`nvarchar(500)` Nullable).
- **`PrescriptionItems`:** `Id` (PK), `PrescriptionId` (FK `CASCADE`), `MedicationName` (`nvarchar(150)` Not Null), `Dosage` (`nvarchar(80)` Not Null, e.g., `500mg`), `Frequency` (`nvarchar(100)` Not Null, e.g., `Every 8 hours`), `DurationDays` (`int` `CHECK (> 0)`), `Quantity` (`nvarchar(40)` Nullable), `Instructions` (`nvarchar(300)` Nullable).

---

### 2.6 Procedures, Treatment Plans & Billing

#### `Procedures` (Clinic Service Catalog)
| Column | SQL Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `Id` | `int` | PK, Identity | |
| `Code` | `nvarchar(30)` | Unique, Not Null | e.g., `PR-RES-01` or `D2392` |
| `Name` | `nvarchar(150)` | Not Null | |
| `Category` | `tinyint` | Not Null | `Diagnostic, Preventive, Restorative, Endodontics, Prosthodontics, OralSurgery, Periodontics, Orthodontics` |
| `DefaultDurationMinutes` | `int` | Not Null, `CHECK (> 0)` | |
| `DefaultPrice` | `decimal(18,2)` | Not Null, `CHECK (>= 0)` | |
| `RequiresTooth` | `bit` | Not Null, Default `1` | |
| `RequiresSurface` | `bit` | Not Null, Default `0` | |
| `IsActive` | `bit` | Not Null, Default `1` | |

#### `TreatmentPlans` & `TreatmentItems`
- **`TreatmentPlans`:** `Id` (PK), `PlanNumber` (`nvarchar(30)` Unique), `PatientId` (FK `NO ACTION`), `DoctorId` (FK `NO ACTION`), `Title` (`nvarchar(150)` Not Null), `ClinicalNotes` (`nvarchar(1000)` Nullable), `Status` (`tinyint`: `Draft=1, Proposed=2, Approved=3, InProgress=4, Completed=5, Cancelled=6`), `RowVersion` (`rowversion`), `CreatedAtUtc`, `UpdatedAtUtc`, `CompletedAtUtc` (Nullable).
- **`TreatmentItems`:** `Id` (PK), `TreatmentPlanId` (FK `NO ACTION`), `ProcedureId` (FK `NO ACTION`), `AssignedDoctorId` (FK `NO ACTION`, Nullable), `ToothNumber` (FK → `ToothCatalog` `NO ACTION`, Nullable), `Surfaces` (`nvarchar(10)` Nullable), `ProcedureNameSnapshot` (`nvarchar(150)` Not Null), `UnitPrice` (`decimal(18,2)` `CHECK (>= 0)`), `DiscountAmount` (`decimal(18,2)` `CHECK (>= 0)`), `PriorityOrder` (`int` Default `1`), `Status` (`tinyint`: `Planned=1, InProgress=2, Completed=3, Cancelled=4`), `CompletedAtUtc` (Nullable), `Notes` (`nvarchar(500)` Nullable), `RowVersion` (`rowversion`).

#### `Invoices`, `InvoiceItems` & `Payments`
- **`Invoices`:** `Id` (PK), `InvoiceNumber` (`nvarchar(30)` Unique, e.g., `INV-2026-0001`), `PatientId` (FK `NO ACTION`), `TreatmentPlanId` (FK `NO ACTION`, Nullable), `IssuedByUserId` (FK `NO ACTION`), `Status` (`tinyint`: `Draft=1, Issued=2, PartiallyPaid=3, Paid=4, Voided=5`), `SubTotal` (`decimal(18,2)` `CHECK (>= 0)`), `DiscountAmount` (`decimal(18,2)` `CHECK (>= 0)`), `TaxAmount` (`decimal(18,2)` `CHECK (>= 0)`), `TotalAmount` (`decimal(18,2)` `CHECK (>= 0)`), `PaidAmount` (`decimal(18,2)` `CHECK (>= 0)`), `IssuedAtUtc` (`datetime2(3)` Nullable), `DueDate` (`date` Nullable), `VoidReason` (`nvarchar(300)` Nullable), `Notes` (`nvarchar(500)` Nullable), `RowVersion` (`rowversion`), `CreatedAtUtc`.
  - *(Note: `BalanceDue` exposed cleanly as `TotalAmount - PaidAmount` via computed SQL persisted column or domain property + `CHECK (PaidAmount <= TotalAmount)`).*
- **`InvoiceItems`:** `Id` (PK), `InvoiceId` (FK `CASCADE`), `TreatmentItemId` (FK → `TreatmentItems(Id)` `NO ACTION`, Nullable), `ProcedureId` (FK `NO ACTION`, Nullable), `Description` (`nvarchar(200)` Not Null), `Quantity` (`int` `CHECK (> 0)`), `UnitPrice` (`decimal(18,2)` `CHECK (>= 0)`), `LineTotal` (`decimal(18,2)` `CHECK (>= 0)`), `IsVoided` (`bit` Default `0`).
  - **Double-Billing Guard:** Filtered Unique Index `UX_InvoiceItems_TreatmentItemId_Active` on `(TreatmentItemId) WHERE TreatmentItemId IS NOT NULL AND IsVoided = 0`.
- **`Payments`:** `Id` (PK), `PaymentNumber` (`nvarchar(30)` Unique, e.g., `PAY-2026-0001`), `InvoiceId` (FK `NO ACTION`), `RecordedByUserId` (FK `NO ACTION`), `Amount` (`decimal(18,2)` `CHECK (Amount <> 0)` — positive for payments, negative only for explicit `IsReversal = 1`), `PaymentMethod` (`tinyint`: `Cash=1, CreditCard=2, DebitCard=3, BankTransfer=4, MobileWallet=5, Insurance=6`), `ReferenceNumber` (`nvarchar(100)` Nullable), `IsReversal` (`bit` Default `0`), `ReversedPaymentId` (FK `NO ACTION` Nullable), `PaidAtUtc` (`datetime2(3)`), `Notes` (`nvarchar(300)` Nullable).

---

## 3. Indexing Strategy

| Table | Index Name | Columns & Filter | Purpose |
| :--- | :--- | :--- | :--- |
| `Patients` | `IX_Patients_Search` | `(LastName, FirstName, Phone)` `INCLUDE (PatientCode, IsActive)` | Sub-50ms receptionist patient lookup |
| `Patients` | `UX_Patients_NationalId` | `(NationalId) WHERE NationalId IS NOT NULL` | Unique optional national ID |
| `Appointments` | `IX_Appointments_Doctor_Window` | `(DoctorId, StartAtUtc, EndAtUtc) INCLUDE (Status, OperatoryId)` | Fast overlap detection & doctor calendar |
| `Appointments` | `IX_Appointments_Operatory_Window` | `(OperatoryId, StartAtUtc, EndAtUtc) WHERE OperatoryId IS NOT NULL` | Chair/operatory conflict check |
| `Appointments` | `IX_Appointments_Patient_Date` | `(PatientId, StartAtUtc DESC)` | Patient visit history |
| `ToothConditions` | `IX_ToothConditions_Current` | `(PatientId, ToothNumber) WHERE IsCurrent = 1` | Instant odontogram load |
| `ToothConditions` | `IX_ToothConditions_History` | `(PatientId, ToothNumber, RecordedAtUtc DESC)` | Tooth timeline playback |
| `MedicalRecords` | `IX_MedicalRecords_Patient` | `(PatientId, VisitDateUtc DESC)` | Chronological clinical history |
| `InvoiceItems` | `UX_InvoiceItems_TreatmentItem_Active` | `(TreatmentItemId) WHERE TreatmentItemId IS NOT NULL AND IsVoided = 0` | Guarantees no double-billing |
| `Invoices` | `IX_Invoices_Status_Created` | `(Status, CreatedAtUtc DESC) INCLUDE (TotalAmount, PaidAmount)` | Accountant receivables & KPI reports |
| `Payments` | `IX_Payments_PaidAt` | `(PaidAtUtc DESC) INCLUDE (Amount, PaymentMethod)` | Daily/monthly revenue reporting |
| `AuditLogs` | `IX_AuditLogs_Timestamp` | `(TimestampUtc DESC)` | Admin security audit feed |

---

## 4. Database Migration Strategy

1. **Development:** EF Core Code-First migrations stored in `DentalClinic.Infrastructure/Persistence/Migrations/` using `dotnet ef migrations add <Name> -p src/DentalClinic.Infrastructure -s src/DentalClinic.API`.
2. **Idempotent Seeding:** Startup/CLI idempotent seeder ensures `Roles`, default `ClinicSettings`, 52 `ToothCatalog` FDI rows, sample `Operatories`, sample `Procedures`, and development-only demo accounts (`Admin`, `Doctor`, `Receptionist`, `Accountant` via configuration/secrets, never hardcoded production passwords!).
3. **Production Deployment:** Generate idempotent SQL migration scripts (`dotnet ef migrations script --idempotent`) reviewed prior to execution rather than running blind `Database.Migrate()` inside multi-instance startup hooks.
