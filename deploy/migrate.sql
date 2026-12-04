IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [AspNetRoles] (
        [Id] int NOT NULL IDENTITY,
        [Description] nvarchar(max) NULL,
        [Name] nvarchar(256) NULL,
        [NormalizedName] nvarchar(256) NULL,
        [ConcurrencyStamp] nvarchar(max) NULL,
        CONSTRAINT [PK_AspNetRoles] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [AspNetUsers] (
        [Id] int NOT NULL IDENTITY,
        [FullName] nvarchar(max) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [UserName] nvarchar(256) NULL,
        [NormalizedUserName] nvarchar(256) NULL,
        [Email] nvarchar(256) NULL,
        [NormalizedEmail] nvarchar(256) NULL,
        [EmailConfirmed] bit NOT NULL,
        [PasswordHash] nvarchar(max) NULL,
        [SecurityStamp] nvarchar(max) NULL,
        [ConcurrencyStamp] nvarchar(max) NULL,
        [PhoneNumber] nvarchar(max) NULL,
        [PhoneNumberConfirmed] bit NOT NULL,
        [TwoFactorEnabled] bit NOT NULL,
        [LockoutEnd] datetimeoffset NULL,
        [LockoutEnabled] bit NOT NULL,
        [AccessFailedCount] int NOT NULL,
        CONSTRAINT [PK_AspNetUsers] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [ClinicSettings] (
        [Id] int NOT NULL IDENTITY,
        [ClinicName] nvarchar(150) NOT NULL,
        [Phone] nvarchar(30) NOT NULL,
        [Email] nvarchar(150) NULL,
        [Address] nvarchar(300) NOT NULL,
        [TaxRegistrationNumber] nvarchar(50) NULL,
        [TimeZoneId] nvarchar(64) NOT NULL,
        [DefaultSlotMinutes] int NOT NULL,
        [CurrencyCode] nvarchar(10) NOT NULL,
        [DefaultTaxRatePercent] decimal(5,2) NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [UpdatedAtUtc] datetime2 NULL,
        CONSTRAINT [PK_ClinicSettings] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_ClinicSettings_SlotMinutes] CHECK ([DefaultSlotMinutes] > 0 AND [DefaultSlotMinutes] <= 120),
        CONSTRAINT [CK_ClinicSettings_TaxRate] CHECK ([DefaultTaxRatePercent] >= 0 AND [DefaultTaxRatePercent] <= 100)
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [Patients] (
        [Id] int NOT NULL IDENTITY,
        [PatientCode] nvarchar(20) NOT NULL,
        [FirstName] nvarchar(80) NOT NULL,
        [LastName] nvarchar(80) NOT NULL,
        [DateOfBirth] date NOT NULL,
        [Gender] tinyint NOT NULL,
        [Phone] nvarchar(30) NOT NULL,
        [AlternatePhone] nvarchar(30) NULL,
        [Email] nvarchar(150) NULL,
        [NationalId] nvarchar(30) NULL,
        [Address] nvarchar(300) NULL,
        [EmergencyContactName] nvarchar(120) NULL,
        [EmergencyContactPhone] nvarchar(30) NULL,
        [Allergies] nvarchar(500) NULL,
        [ChronicConditions] nvarchar(500) NULL,
        [MedicalNotes] nvarchar(1000) NULL,
        [IsActive] bit NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [UpdatedAtUtc] datetime2 NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_Patients] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [Procedures] (
        [Id] int NOT NULL IDENTITY,
        [Code] nvarchar(30) NOT NULL,
        [Name] nvarchar(150) NOT NULL,
        [Category] tinyint NOT NULL,
        [DefaultDurationMinutes] int NOT NULL,
        [DefaultPrice] decimal(18,2) NOT NULL,
        [RequiresTooth] bit NOT NULL,
        [RequiresSurface] bit NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [UpdatedAtUtc] datetime2 NULL,
        CONSTRAINT [PK_Procedures] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Procedures_Duration] CHECK ([DefaultDurationMinutes] > 0),
        CONSTRAINT [CK_Procedures_Price] CHECK ([DefaultPrice] >= 0)
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [ToothCatalog] (
        [ToothNumber] tinyint NOT NULL,
        [Quadrant] tinyint NOT NULL,
        [PositionInQuadrant] tinyint NOT NULL,
        [DentitionType] tinyint NOT NULL,
        [Arch] tinyint NOT NULL,
        [Name] nvarchar(100) NOT NULL,
        [IsPosterior] bit NOT NULL,
        CONSTRAINT [PK_ToothCatalog] PRIMARY KEY ([ToothNumber]),
        CONSTRAINT [CK_ToothCatalog_Position] CHECK ([PositionInQuadrant] BETWEEN 1 AND 8),
        CONSTRAINT [CK_ToothCatalog_Quadrant] CHECK ([Quadrant] BETWEEN 1 AND 8)
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [AspNetRoleClaims] (
        [Id] int NOT NULL IDENTITY,
        [RoleId] int NOT NULL,
        [ClaimType] nvarchar(max) NULL,
        [ClaimValue] nvarchar(max) NULL,
        CONSTRAINT [PK_AspNetRoleClaims] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_AspNetRoleClaims_AspNetRoles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [AspNetRoles] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [AspNetUserClaims] (
        [Id] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [ClaimType] nvarchar(max) NULL,
        [ClaimValue] nvarchar(max) NULL,
        CONSTRAINT [PK_AspNetUserClaims] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_AspNetUserClaims_AspNetUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [AspNetUserLogins] (
        [LoginProvider] nvarchar(450) NOT NULL,
        [ProviderKey] nvarchar(450) NOT NULL,
        [ProviderDisplayName] nvarchar(max) NULL,
        [UserId] int NOT NULL,
        CONSTRAINT [PK_AspNetUserLogins] PRIMARY KEY ([LoginProvider], [ProviderKey]),
        CONSTRAINT [FK_AspNetUserLogins_AspNetUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [AspNetUserRoles] (
        [UserId] int NOT NULL,
        [RoleId] int NOT NULL,
        CONSTRAINT [PK_AspNetUserRoles] PRIMARY KEY ([UserId], [RoleId]),
        CONSTRAINT [FK_AspNetUserRoles_AspNetRoles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [AspNetRoles] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_AspNetUserRoles_AspNetUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [AspNetUserTokens] (
        [UserId] int NOT NULL,
        [LoginProvider] nvarchar(450) NOT NULL,
        [Name] nvarchar(450) NOT NULL,
        [Value] nvarchar(max) NULL,
        CONSTRAINT [PK_AspNetUserTokens] PRIMARY KEY ([UserId], [LoginProvider], [Name]),
        CONSTRAINT [FK_AspNetUserTokens_AspNetUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [AuditLogs] (
        [Id] bigint NOT NULL IDENTITY,
        [UserId] int NULL,
        [Action] nvarchar(60) NOT NULL,
        [EntityName] nvarchar(80) NOT NULL,
        [EntityId] nvarchar(64) NULL,
        [OldValuesJson] nvarchar(max) NULL,
        [NewValuesJson] nvarchar(max) NULL,
        [IpAddress] nvarchar(45) NULL,
        [CorrelationId] nvarchar(64) NULL,
        [TimestampUtc] datetime2 NOT NULL,
        CONSTRAINT [PK_AuditLogs] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_AuditLogs_AspNetUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [Doctors] (
        [Id] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [DoctorCode] nvarchar(20) NOT NULL,
        [FullName] nvarchar(150) NOT NULL,
        [Specialization] nvarchar(100) NOT NULL,
        [LicenseNumber] nvarchar(50) NOT NULL,
        [Phone] nvarchar(30) NOT NULL,
        [ConsultationFee] decimal(18,2) NOT NULL,
        [ColorHex] nvarchar(10) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [UpdatedAtUtc] datetime2 NULL,
        CONSTRAINT [PK_Doctors] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Doctors_ConsultationFee] CHECK ([ConsultationFee] >= 0),
        CONSTRAINT [FK_Doctors_AspNetUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [Employees] (
        [Id] int NOT NULL IDENTITY,
        [UserId] int NULL,
        [EmployeeCode] nvarchar(20) NOT NULL,
        [FullName] nvarchar(150) NOT NULL,
        [JobTitle] nvarchar(80) NOT NULL,
        [Phone] nvarchar(30) NOT NULL,
        [Email] nvarchar(150) NULL,
        [HireDate] date NOT NULL,
        [BaseSalary] decimal(18,2) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [UpdatedAtUtc] datetime2 NULL,
        CONSTRAINT [PK_Employees] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Employees_BaseSalary] CHECK ([BaseSalary] >= 0),
        CONSTRAINT [FK_Employees_AspNetUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [RefreshTokens] (
        [Id] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [TokenHash] nvarchar(128) NOT NULL,
        [TokenFamilyId] uniqueidentifier NOT NULL,
        [ExpiresAtUtc] datetime2 NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [CreatedByIp] nvarchar(45) NULL,
        [RevokedAtUtc] datetime2 NULL,
        [ReplacedByTokenHash] nvarchar(128) NULL,
        CONSTRAINT [PK_RefreshTokens] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_RefreshTokens_AspNetUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [Operatories] (
        [Id] int NOT NULL IDENTITY,
        [ClinicSettingsId] int NOT NULL,
        [Name] nvarchar(60) NOT NULL,
        [RoomCode] nvarchar(20) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [UpdatedAtUtc] datetime2 NULL,
        CONSTRAINT [PK_Operatories] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Operatories_ClinicSettings_ClinicSettingsId] FOREIGN KEY ([ClinicSettingsId]) REFERENCES [ClinicSettings] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [DoctorTimeOffs] (
        [Id] int NOT NULL IDENTITY,
        [DoctorId] int NOT NULL,
        [StartAtUtc] datetime2 NOT NULL,
        [EndAtUtc] datetime2 NOT NULL,
        [Reason] nvarchar(250) NOT NULL,
        [IsApproved] bit NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        CONSTRAINT [PK_DoctorTimeOffs] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_DoctorTimeOffs_Range] CHECK ([EndAtUtc] > [StartAtUtc]),
        CONSTRAINT [FK_DoctorTimeOffs_Doctors_DoctorId] FOREIGN KEY ([DoctorId]) REFERENCES [Doctors] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [TreatmentPlans] (
        [Id] int NOT NULL IDENTITY,
        [PlanNumber] nvarchar(30) NOT NULL,
        [PatientId] int NOT NULL,
        [DoctorId] int NOT NULL,
        [Title] nvarchar(150) NOT NULL,
        [ClinicalNotes] nvarchar(1000) NULL,
        [Status] tinyint NOT NULL,
        [CompletedAtUtc] datetime2 NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [UpdatedAtUtc] datetime2 NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_TreatmentPlans] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_TreatmentPlans_Doctors_DoctorId] FOREIGN KEY ([DoctorId]) REFERENCES [Doctors] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_TreatmentPlans_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [DoctorSchedules] (
        [Id] int NOT NULL IDENTITY,
        [DoctorId] int NOT NULL,
        [DayOfWeek] int NOT NULL,
        [StartTime] time NOT NULL,
        [EndTime] time NOT NULL,
        [DefaultOperatoryId] int NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_DoctorSchedules] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_DoctorSchedules_DayOfWeek] CHECK ([DayOfWeek] BETWEEN 0 AND 6),
        CONSTRAINT [CK_DoctorSchedules_TimeOrder] CHECK ([EndTime] > [StartTime]),
        CONSTRAINT [FK_DoctorSchedules_Doctors_DoctorId] FOREIGN KEY ([DoctorId]) REFERENCES [Doctors] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_DoctorSchedules_Operatories_DefaultOperatoryId] FOREIGN KEY ([DefaultOperatoryId]) REFERENCES [Operatories] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [Invoices] (
        [Id] int NOT NULL IDENTITY,
        [InvoiceNumber] nvarchar(30) NOT NULL,
        [PatientId] int NOT NULL,
        [TreatmentPlanId] int NULL,
        [IssuedByUserId] int NOT NULL,
        [Status] tinyint NOT NULL,
        [SubTotal] decimal(18,2) NOT NULL,
        [DiscountAmount] decimal(18,2) NOT NULL,
        [TaxAmount] decimal(18,2) NOT NULL,
        [TotalAmount] decimal(18,2) NOT NULL,
        [PaidAmount] decimal(18,2) NOT NULL,
        [IssuedAtUtc] datetime2 NULL,
        [DueDate] date NULL,
        [VoidReason] nvarchar(300) NULL,
        [Notes] nvarchar(500) NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [UpdatedAtUtc] datetime2 NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_Invoices] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Invoices_Discount] CHECK ([DiscountAmount] >= 0),
        CONSTRAINT [CK_Invoices_Paid] CHECK ([PaidAmount] >= 0 AND [PaidAmount] <= [TotalAmount]),
        CONSTRAINT [CK_Invoices_SubTotal] CHECK ([SubTotal] >= 0),
        CONSTRAINT [CK_Invoices_Tax] CHECK ([TaxAmount] >= 0),
        CONSTRAINT [CK_Invoices_Total] CHECK ([TotalAmount] >= 0),
        CONSTRAINT [FK_Invoices_AspNetUsers_IssuedByUserId] FOREIGN KEY ([IssuedByUserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Invoices_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Invoices_TreatmentPlans_TreatmentPlanId] FOREIGN KEY ([TreatmentPlanId]) REFERENCES [TreatmentPlans] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [TreatmentItems] (
        [Id] int NOT NULL IDENTITY,
        [TreatmentPlanId] int NOT NULL,
        [ProcedureId] int NOT NULL,
        [AssignedDoctorId] int NULL,
        [ToothNumber] tinyint NULL,
        [Surfaces] nvarchar(10) NULL,
        [ProcedureNameSnapshot] nvarchar(150) NOT NULL,
        [UnitPrice] decimal(18,2) NOT NULL,
        [DiscountAmount] decimal(18,2) NOT NULL,
        [PriorityOrder] int NOT NULL,
        [Status] tinyint NOT NULL,
        [CompletedAtUtc] datetime2 NULL,
        [Notes] nvarchar(500) NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [UpdatedAtUtc] datetime2 NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_TreatmentItems] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_TreatmentItems_Discount] CHECK ([DiscountAmount] >= 0),
        CONSTRAINT [CK_TreatmentItems_Price] CHECK ([UnitPrice] >= 0),
        CONSTRAINT [FK_TreatmentItems_Doctors_AssignedDoctorId] FOREIGN KEY ([AssignedDoctorId]) REFERENCES [Doctors] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_TreatmentItems_Procedures_ProcedureId] FOREIGN KEY ([ProcedureId]) REFERENCES [Procedures] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_TreatmentItems_ToothCatalog_ToothNumber] FOREIGN KEY ([ToothNumber]) REFERENCES [ToothCatalog] ([ToothNumber]) ON DELETE NO ACTION,
        CONSTRAINT [FK_TreatmentItems_TreatmentPlans_TreatmentPlanId] FOREIGN KEY ([TreatmentPlanId]) REFERENCES [TreatmentPlans] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [Payments] (
        [Id] int NOT NULL IDENTITY,
        [PaymentNumber] nvarchar(30) NOT NULL,
        [InvoiceId] int NOT NULL,
        [RecordedByUserId] int NOT NULL,
        [Amount] decimal(18,2) NOT NULL,
        [PaymentMethod] tinyint NOT NULL,
        [ReferenceNumber] nvarchar(100) NULL,
        [IsReversal] bit NOT NULL,
        [ReversedPaymentId] int NULL,
        [PaidAtUtc] datetime2 NOT NULL,
        [Notes] nvarchar(300) NULL,
        CONSTRAINT [PK_Payments] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Payments_AmountNonZero] CHECK ([Amount] <> 0),
        CONSTRAINT [FK_Payments_AspNetUsers_RecordedByUserId] FOREIGN KEY ([RecordedByUserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Payments_Invoices_InvoiceId] FOREIGN KEY ([InvoiceId]) REFERENCES [Invoices] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Payments_Payments_ReversedPaymentId] FOREIGN KEY ([ReversedPaymentId]) REFERENCES [Payments] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [Appointments] (
        [Id] int NOT NULL IDENTITY,
        [PatientId] int NOT NULL,
        [DoctorId] int NOT NULL,
        [OperatoryId] int NULL,
        [TreatmentItemId] int NULL,
        [StartAtUtc] datetime2 NOT NULL,
        [EndAtUtc] datetime2 NOT NULL,
        [DurationMinutes] int NOT NULL,
        [Status] tinyint NOT NULL,
        [VisitType] nvarchar(80) NOT NULL,
        [Notes] nvarchar(500) NULL,
        [CancellationReason] nvarchar(300) NULL,
        [CheckedInAtUtc] datetime2 NULL,
        [CompletedAtUtc] datetime2 NULL,
        [CreatedByUserId] int NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [UpdatedAtUtc] datetime2 NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_Appointments] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Appointments_Duration] CHECK ([DurationMinutes] BETWEEN 10 AND 480),
        CONSTRAINT [CK_Appointments_TimeRange] CHECK ([EndAtUtc] > [StartAtUtc]),
        CONSTRAINT [FK_Appointments_AspNetUsers_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Appointments_Doctors_DoctorId] FOREIGN KEY ([DoctorId]) REFERENCES [Doctors] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Appointments_Operatories_OperatoryId] FOREIGN KEY ([OperatoryId]) REFERENCES [Operatories] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Appointments_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Appointments_TreatmentItems_TreatmentItemId] FOREIGN KEY ([TreatmentItemId]) REFERENCES [TreatmentItems] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [InvoiceItems] (
        [Id] int NOT NULL IDENTITY,
        [InvoiceId] int NOT NULL,
        [TreatmentItemId] int NULL,
        [ProcedureId] int NULL,
        [Description] nvarchar(200) NOT NULL,
        [Quantity] int NOT NULL,
        [UnitPrice] decimal(18,2) NOT NULL,
        [LineTotal] decimal(18,2) NOT NULL,
        [IsVoided] bit NOT NULL,
        CONSTRAINT [PK_InvoiceItems] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_InvoiceItems_LineTotal] CHECK ([LineTotal] >= 0),
        CONSTRAINT [CK_InvoiceItems_Qty] CHECK ([Quantity] > 0),
        CONSTRAINT [CK_InvoiceItems_UnitPrice] CHECK ([UnitPrice] >= 0),
        CONSTRAINT [FK_InvoiceItems_Invoices_InvoiceId] FOREIGN KEY ([InvoiceId]) REFERENCES [Invoices] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_InvoiceItems_Procedures_ProcedureId] FOREIGN KEY ([ProcedureId]) REFERENCES [Procedures] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_InvoiceItems_TreatmentItems_TreatmentItemId] FOREIGN KEY ([TreatmentItemId]) REFERENCES [TreatmentItems] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [MedicalRecords] (
        [Id] int NOT NULL IDENTITY,
        [PatientId] int NOT NULL,
        [DoctorId] int NOT NULL,
        [AppointmentId] int NULL,
        [VisitDateUtc] datetime2 NOT NULL,
        [ChiefComplaint] nvarchar(500) NOT NULL,
        [MedicalHistoryUpdate] nvarchar(1000) NULL,
        [ExaminationFindings] nvarchar(2000) NOT NULL,
        [ClinicalNotes] nvarchar(4000) NULL,
        [Status] tinyint NOT NULL,
        [FinalizedAtUtc] datetime2 NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        [UpdatedAtUtc] datetime2 NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_MedicalRecords] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_MedicalRecords_Appointments_AppointmentId] FOREIGN KEY ([AppointmentId]) REFERENCES [Appointments] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_MedicalRecords_Doctors_DoctorId] FOREIGN KEY ([DoctorId]) REFERENCES [Doctors] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_MedicalRecords_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [Diagnoses] (
        [Id] int NOT NULL IDENTITY,
        [MedicalRecordId] int NOT NULL,
        [ToothNumber] tinyint NULL,
        [Surfaces] nvarchar(10) NULL,
        [Code] nvarchar(30) NULL,
        [Description] nvarchar(500) NOT NULL,
        [Severity] tinyint NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        CONSTRAINT [PK_Diagnoses] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Diagnoses_MedicalRecords_MedicalRecordId] FOREIGN KEY ([MedicalRecordId]) REFERENCES [MedicalRecords] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_Diagnoses_ToothCatalog_ToothNumber] FOREIGN KEY ([ToothNumber]) REFERENCES [ToothCatalog] ([ToothNumber]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [MedicalRecordAddenda] (
        [Id] int NOT NULL IDENTITY,
        [MedicalRecordId] int NOT NULL,
        [AuthorDoctorId] int NOT NULL,
        [AddendumNote] nvarchar(2000) NOT NULL,
        [CreatedAtUtc] datetime2 NOT NULL,
        CONSTRAINT [PK_MedicalRecordAddenda] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_MedicalRecordAddenda_Doctors_AuthorDoctorId] FOREIGN KEY ([AuthorDoctorId]) REFERENCES [Doctors] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_MedicalRecordAddenda_MedicalRecords_MedicalRecordId] FOREIGN KEY ([MedicalRecordId]) REFERENCES [MedicalRecords] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [PatientAttachments] (
        [Id] int NOT NULL IDENTITY,
        [PatientId] int NOT NULL,
        [MedicalRecordId] int NULL,
        [UploadedByUserId] int NOT NULL,
        [Category] tinyint NOT NULL,
        [OriginalFileName] nvarchar(255) NOT NULL,
        [StoredFileName] nvarchar(100) NOT NULL,
        [ContentType] nvarchar(100) NOT NULL,
        [FileSizeBytes] bigint NOT NULL,
        [Notes] nvarchar(500) NULL,
        [IsDeleted] bit NOT NULL,
        [UploadedAtUtc] datetime2 NOT NULL,
        CONSTRAINT [PK_PatientAttachments] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_PatientAttachments_Size] CHECK ([FileSizeBytes] > 0 AND [FileSizeBytes] <= 10485760),
        CONSTRAINT [FK_PatientAttachments_AspNetUsers_UploadedByUserId] FOREIGN KEY ([UploadedByUserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_PatientAttachments_MedicalRecords_MedicalRecordId] FOREIGN KEY ([MedicalRecordId]) REFERENCES [MedicalRecords] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_PatientAttachments_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [Prescriptions] (
        [Id] int NOT NULL IDENTITY,
        [PrescriptionNumber] nvarchar(30) NOT NULL,
        [PatientId] int NOT NULL,
        [DoctorId] int NOT NULL,
        [MedicalRecordId] int NULL,
        [AppointmentId] int NULL,
        [IssuedAtUtc] datetime2 NOT NULL,
        [Notes] nvarchar(500) NULL,
        CONSTRAINT [PK_Prescriptions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Prescriptions_Appointments_AppointmentId] FOREIGN KEY ([AppointmentId]) REFERENCES [Appointments] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Prescriptions_Doctors_DoctorId] FOREIGN KEY ([DoctorId]) REFERENCES [Doctors] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Prescriptions_MedicalRecords_MedicalRecordId] FOREIGN KEY ([MedicalRecordId]) REFERENCES [MedicalRecords] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Prescriptions_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [ToothConditions] (
        [Id] int NOT NULL IDENTITY,
        [PatientId] int NOT NULL,
        [ToothNumber] tinyint NOT NULL,
        [MedicalRecordId] int NULL,
        [RecordedByDoctorId] int NOT NULL,
        [ConditionType] tinyint NOT NULL,
        [SurfaceMesial] bit NOT NULL,
        [SurfaceDistal] bit NOT NULL,
        [SurfaceOcclusalIncisal] bit NOT NULL,
        [SurfaceBuccalFacial] bit NOT NULL,
        [SurfaceLingualPalatal] bit NOT NULL,
        [Severity] tinyint NULL,
        [Notes] nvarchar(500) NULL,
        [IsCurrent] bit NOT NULL,
        [RecordedAtUtc] datetime2 NOT NULL,
        [SupersededAtUtc] datetime2 NULL,
        [SupersededById] int NULL,
        CONSTRAINT [PK_ToothConditions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_ToothConditions_Doctors_RecordedByDoctorId] FOREIGN KEY ([RecordedByDoctorId]) REFERENCES [Doctors] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ToothConditions_MedicalRecords_MedicalRecordId] FOREIGN KEY ([MedicalRecordId]) REFERENCES [MedicalRecords] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ToothConditions_Patients_PatientId] FOREIGN KEY ([PatientId]) REFERENCES [Patients] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ToothConditions_ToothCatalog_ToothNumber] FOREIGN KEY ([ToothNumber]) REFERENCES [ToothCatalog] ([ToothNumber]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ToothConditions_ToothConditions_SupersededById] FOREIGN KEY ([SupersededById]) REFERENCES [ToothConditions] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE TABLE [PrescriptionItems] (
        [Id] int NOT NULL IDENTITY,
        [PrescriptionId] int NOT NULL,
        [MedicationName] nvarchar(150) NOT NULL,
        [Dosage] nvarchar(80) NOT NULL,
        [Frequency] nvarchar(100) NOT NULL,
        [DurationDays] int NOT NULL,
        [Quantity] nvarchar(40) NULL,
        [Instructions] nvarchar(300) NULL,
        CONSTRAINT [PK_PrescriptionItems] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_PrescriptionItems_Duration] CHECK ([DurationDays] > 0),
        CONSTRAINT [FK_PrescriptionItems_Prescriptions_PrescriptionId] FOREIGN KEY ([PrescriptionId]) REFERENCES [Prescriptions] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Appointments_CreatedByUserId] ON [Appointments] ([CreatedByUserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Appointments_DoctorId_StartAtUtc_EndAtUtc] ON [Appointments] ([DoctorId], [StartAtUtc], [EndAtUtc]) INCLUDE ([Status], [OperatoryId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    EXEC(N'CREATE INDEX [IX_Appointments_OperatoryId_StartAtUtc_EndAtUtc] ON [Appointments] ([OperatoryId], [StartAtUtc], [EndAtUtc]) WHERE [OperatoryId] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Appointments_PatientId_StartAtUtc] ON [Appointments] ([PatientId], [StartAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Appointments_TreatmentItemId] ON [Appointments] ([TreatmentItemId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AspNetRoleClaims_RoleId] ON [AspNetRoleClaims] ([RoleId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [RoleNameIndex] ON [AspNetRoles] ([NormalizedName]) WHERE [NormalizedName] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AspNetUserClaims_UserId] ON [AspNetUserClaims] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AspNetUserLogins_UserId] ON [AspNetUserLogins] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AspNetUserRoles_RoleId] ON [AspNetUserRoles] ([RoleId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [EmailIndex] ON [AspNetUsers] ([NormalizedEmail]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UserNameIndex] ON [AspNetUsers] ([NormalizedUserName]) WHERE [NormalizedUserName] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AuditLogs_EntityName_EntityId] ON [AuditLogs] ([EntityName], [EntityId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AuditLogs_TimestampUtc] ON [AuditLogs] ([TimestampUtc] DESC);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AuditLogs_UserId] ON [AuditLogs] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Diagnoses_MedicalRecordId] ON [Diagnoses] ([MedicalRecordId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Diagnoses_ToothNumber] ON [Diagnoses] ([ToothNumber]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Doctors_DoctorCode] ON [Doctors] ([DoctorCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Doctors_LicenseNumber] ON [Doctors] ([LicenseNumber]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Doctors_UserId] ON [Doctors] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_DoctorSchedules_DefaultOperatoryId] ON [DoctorSchedules] ([DefaultOperatoryId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_DoctorSchedules_DoctorId_DayOfWeek] ON [DoctorSchedules] ([DoctorId], [DayOfWeek]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_DoctorTimeOffs_DoctorId_StartAtUtc_EndAtUtc] ON [DoctorTimeOffs] ([DoctorId], [StartAtUtc], [EndAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Employees_EmployeeCode] ON [Employees] ([EmployeeCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Employees_UserId] ON [Employees] ([UserId]) WHERE [UserId] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_InvoiceItems_InvoiceId] ON [InvoiceItems] ([InvoiceId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_InvoiceItems_ProcedureId] ON [InvoiceItems] ([ProcedureId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_InvoiceItems_TreatmentItemId] ON [InvoiceItems] ([TreatmentItemId]) WHERE [TreatmentItemId] IS NOT NULL AND [IsVoided] = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Invoices_InvoiceNumber] ON [Invoices] ([InvoiceNumber]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Invoices_IssuedByUserId] ON [Invoices] ([IssuedByUserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Invoices_PatientId] ON [Invoices] ([PatientId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Invoices_Status_CreatedAtUtc] ON [Invoices] ([Status], [CreatedAtUtc]) INCLUDE ([TotalAmount], [PaidAmount]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Invoices_TreatmentPlanId] ON [Invoices] ([TreatmentPlanId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_MedicalRecordAddenda_AuthorDoctorId] ON [MedicalRecordAddenda] ([AuthorDoctorId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_MedicalRecordAddenda_MedicalRecordId] ON [MedicalRecordAddenda] ([MedicalRecordId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_MedicalRecords_AppointmentId] ON [MedicalRecords] ([AppointmentId]) WHERE [AppointmentId] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_MedicalRecords_DoctorId] ON [MedicalRecords] ([DoctorId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_MedicalRecords_PatientId_VisitDateUtc] ON [MedicalRecords] ([PatientId], [VisitDateUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Operatories_ClinicSettingsId] ON [Operatories] ([ClinicSettingsId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Operatories_Name] ON [Operatories] ([Name]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Operatories_RoomCode] ON [Operatories] ([RoomCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_PatientAttachments_MedicalRecordId] ON [PatientAttachments] ([MedicalRecordId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_PatientAttachments_PatientId_IsDeleted] ON [PatientAttachments] ([PatientId], [IsDeleted]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_PatientAttachments_StoredFileName] ON [PatientAttachments] ([StoredFileName]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_PatientAttachments_UploadedByUserId] ON [PatientAttachments] ([UploadedByUserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Patients_LastName_FirstName_Phone] ON [Patients] ([LastName], [FirstName], [Phone]) INCLUDE ([PatientCode], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Patients_NationalId] ON [Patients] ([NationalId]) WHERE [NationalId] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Patients_PatientCode] ON [Patients] ([PatientCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Payments_InvoiceId] ON [Payments] ([InvoiceId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Payments_PaidAtUtc] ON [Payments] ([PaidAtUtc] DESC) INCLUDE ([Amount], [PaymentMethod]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Payments_PaymentNumber] ON [Payments] ([PaymentNumber]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Payments_RecordedByUserId] ON [Payments] ([RecordedByUserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Payments_ReversedPaymentId] ON [Payments] ([ReversedPaymentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_PrescriptionItems_PrescriptionId] ON [PrescriptionItems] ([PrescriptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Prescriptions_AppointmentId] ON [Prescriptions] ([AppointmentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Prescriptions_DoctorId] ON [Prescriptions] ([DoctorId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Prescriptions_MedicalRecordId] ON [Prescriptions] ([MedicalRecordId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Prescriptions_PatientId_IssuedAtUtc] ON [Prescriptions] ([PatientId], [IssuedAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Prescriptions_PrescriptionNumber] ON [Prescriptions] ([PrescriptionNumber]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Procedures_Code] ON [Procedures] ([Code]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_RefreshTokens_TokenHash] ON [RefreshTokens] ([TokenHash]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_RefreshTokens_UserId_TokenFamilyId] ON [RefreshTokens] ([UserId], [TokenFamilyId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ToothConditions_MedicalRecordId] ON [ToothConditions] ([MedicalRecordId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    EXEC(N'CREATE INDEX [IX_ToothConditions_PatientId_ToothNumber] ON [ToothConditions] ([PatientId], [ToothNumber]) WHERE [IsCurrent] = 1');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ToothConditions_PatientId_ToothNumber_RecordedAtUtc] ON [ToothConditions] ([PatientId], [ToothNumber], [RecordedAtUtc]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ToothConditions_RecordedByDoctorId] ON [ToothConditions] ([RecordedByDoctorId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ToothConditions_SupersededById] ON [ToothConditions] ([SupersededById]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ToothConditions_ToothNumber] ON [ToothConditions] ([ToothNumber]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_TreatmentItems_AssignedDoctorId] ON [TreatmentItems] ([AssignedDoctorId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_TreatmentItems_ProcedureId] ON [TreatmentItems] ([ProcedureId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_TreatmentItems_ToothNumber] ON [TreatmentItems] ([ToothNumber]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_TreatmentItems_TreatmentPlanId] ON [TreatmentItems] ([TreatmentPlanId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_TreatmentPlans_DoctorId] ON [TreatmentPlans] ([DoctorId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_TreatmentPlans_PatientId_Status] ON [TreatmentPlans] ([PatientId], [Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_TreatmentPlans_PlanNumber] ON [TreatmentPlans] ([PlanNumber]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261204155555_InitialCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261204155555_InitialCreate', N'10.0.15');
END;

COMMIT;
GO

