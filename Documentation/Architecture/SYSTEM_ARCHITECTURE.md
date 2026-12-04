# System Architecture Proposal — Dental Clinic Management System (DCMS)

**Document Status:** Initial Proposal — Pending Approval  
**Date:** December 4, 2026  

---

## 1. Architectural Style & Solution Layout

DCMS adopts a **Modular Clean Architecture** inside a single deployable ASP.NET Core Web API solution (`DentalClinic.sln`). This avoids microservice overhead for a single clinic while enforcing strict separation of concerns, testability, and maintainability.

```text
DentalClinic.sln
│
├── src/
│   ├── DentalClinic.Domain/             # Pure C# domain entities, value objects, enums, domain exceptions & rules
│   │   ├── Common/                      # BaseEntity, AuditableEntity, IConcurrencyEntity, Result/Guard primitives
│   │   ├── Entities/                    # Patient, Doctor, Employee, Appointment, ToothCondition, TreatmentPlan, Invoice, etc.
│   │   ├── Enums/                       # AppointmentStatus, ToothConditionType, InvoiceStatus, PaymentMethod, etc.
│   │   └── Constants/                   # FDI Tooth Catalog definitions, Clinic Roles
│   │
│   ├── DentalClinic.Application/        # Use-case services, DTOs, Interfaces, Validators, Mappings (depends ONLY on Domain)
│   │   ├── Common/                      # PagedResult<T>, QueryParameters, CurrentUser contract, IApplicationDbContext
│   │   ├── Features/                    # Feature folders: Auth, Patients, Doctors, Employees, Appointments, MedicalRecords,
│   │   │                                # DentalChart, TreatmentPlans, Prescriptions, Billing, Reports
│   │   │   └── <Feature>/
│   │   │       ├── DTOs/
│   │   │       ├── Validators/          # FluentValidation validators
│   │   │       └── Services/            # Feature Use-Case Service implementations
│   │   ├── Interfaces/                  # ICurrentUserService, IJwtTokenService, IFileStorageService, IDateTimeProvider, IAuditService
│   │   └── DependencyInjection.cs
│   │
│   ├── DentalClinic.Infrastructure/     # EF Core SQL Server, Identity, Repositories (only where helpful), File Storage, Audit
│   │   ├── Persistence/
│   │   │   ├── ApplicationDbContext.cs
│   │   │   ├── Configurations/          # Fluent API IEntityTypeConfiguration<T> per entity
│   │   │   ├── Interceptors/            # Audit / AuditableEntity save interceptor
│   │   │   ├── Migrations/
│   │   │   └── Seed/                    # ToothCatalog (52 FDI teeth), Roles, Default ClinicSettings, Sample Procedures
│   │   ├── Identity/                    # ApplicationUser, ApplicationRole, JWT & RefreshTokenService
│   │   ├── Services/                    # LocalSecureFileStorageService, SystemDateTimeProvider, AppointmentLockService
│   │   └── DependencyInjection.cs
│   │
│   └── DentalClinic.API/                # HTTP Host, Controllers, Middleware, Filters, OpenAPI
│       ├── Controllers/                 # Thin v1 REST controllers delegating to Application Services
│       ├── Middleware/                  # GlobalExceptionHandler (ProblemDetails), CorrelationIdMiddleware
│       ├── Extensions/                  # Auth/JWT, OpenAPI/Scalar, RateLimiting, Cors extensions
│       ├── Filters/                     # FileUploadSizeFilter / Validation filters
│       └── Program.cs
│
└── tests/
    └── DentalClinic.Tests/              # xUnit test suite
        ├── Unit/                        # Domain invariants, Appointment overlap logic, Billing math, Validators
        └── Integration/                 # WebApplicationFactory + SQL Server/LocalDB API & RBAC & Concurrency tests
```

---

## 2. Key Architectural Decisions & Justification

| Decision Area | Chosen Approach | Alternative Rejected | Rationale (Evidence-Backed) |
| :--- | :--- | :--- | :--- |
| **Target Runtime** | **.NET 10.0 (LTS)** (with `.NET 8.0` fallback option) | .NET 7 (EOL) / .NET 9 (STS) | `.NET 10.0.403` SDK and `dotnet-ef 10.0.14` are already installed in this environment and supported as LTS through Nov 2028. |
| **Application Layer Pattern** | **Feature-Focused Application Services** (`IAppointmentService`, `IDentalChartService`, `IBillingService`) | Heavy MediatR CQRS | MediatR v13+ became commercially dual-licensed in 2025/2026; furthermore, Section 5 explicitly instructs avoiding unnecessary abstractions. Application services keep debugging linear and clean. |
| **Data Access Abstraction** | **`IApplicationDbContext` (`DbSet<T>` + `ExecuteInTransactionAsync`)** with targeted query/lock helpers | Generic `IRepository<T>` + `IUnitOfWork` over every entity | EF Core *already* implements Unit of Work & Repository (`DbContext`/`DbSet`). Wrapping every table in `GenericRepository<T>` obscures projections, `AsNoTracking()`, and explicit SQL transactions. Targeted domain repositories/lock services are used only where needed (`IAppointmentConcurrencyLock`, etc.). |
| **Object Mapping** | **Mapster (MIT)** + explicit static mapping projections for complex DTOs | AutoMapper | AutoMapper v15+ is commercially dual-licensed and older MIT 14.x versions carry `CVE-2026-32933`. Mapster is MIT-licensed and fast. |
| **OpenAPI / Docs UI** | **`Microsoft.AspNetCore.OpenApi` + `Scalar.AspNetCore` / `SwaggerUI`** | Legacy full Swashbuckle generator | Native OpenAPI 3.1 generation is first-party in .NET 10; pairing with Swagger UI or Scalar gives clean interactive testing. |
| **Appointment Concurrency** | **SQL Server `sp_getapplock` (per Doctor & Operatory) + Optimistic `RowVersion`** | Optimistic-only (fails on concurrent new inserts) or global `Serializable` | `sp_getapplock` serializes concurrent inserts for the *same* doctor/chair inside a transaction with zero cross-doctor deadlocks, while `RowVersion` protects updates. |
| **Financial & Clinical History** | **Server-side decimal calculations, ACID transactions, Append-Only Addenda & Superseded Chart Rows** | Client-computed totals or destructive `PUT` overwrites | Prevents tampering, float rounding bugs, double-billing, and accidental erasure of clinical/financial audit trails. |
| **Frontend Decoupling** | **Framework-Agnostic REST JSON API + CORS + ProblemDetails** | Razor/MVC tightly coupled views | Supports independent React or Angular SPA development (Section 4). |

---

## 3. Request Processing Pipeline (`DentalClinic.API`)

1. **HTTPS & Security Headers** → **CORS Policy** (strict frontend origin).
2. **Correlation ID & Serilog Request Logging** (explicitly scrubbing auth headers & sensitive body fields).
3. **Global Exception Handling Middleware (`IExceptionHandler`)** → Maps domain/validation/concurrency/not-found exceptions into standardized RFC 9457 `ProblemDetails` (`400`, `401`, `403`, `404`, `409`, `422`, `500`).
4. **Rate Limiting** (stricter brute-force throttle on `/api/auth/login` and `/api/auth/refresh-token`).
5. **Authentication (JWT Bearer)** & **Policy-Based Authorization (`Admin`, `Receptionist`, `Doctor`, `Accountant`)**.
6. **Thin Controller Action** → **FluentValidation** (via `ValidationFilter` or service guard) → **Application Service** → **EF Core (`ApplicationDbContext`)** → **JSON Response**.

---

## 4. Frontend Framework Recommendation (Decision Pending User Confirmation)

| Criterion | **React 19 + TypeScript (Vite)** *(Recommended)* | **Angular 19/20 + TypeScript** |
| :--- | :--- | :--- |
| **Odontogram Readiness** | **`react-advanced-odontogram` (MIT, 97★, active Nov 2026)** supports FDI/ISO 3950 + FHIR R4 out of the box. | **`angular-advanced-odontogram` (MIT, 6★)** exists from the same author with JSON compatibility. |
| **UI Component Ecosystem** | `shadcn/ui`, Tailwind CSS, TanStack Query, FullCalendar/Schedule-X — very rapid dashboard & drawer iteration (proven in `OpenDentist`). | Angular Material / PrimeNG, RxJS, Reactive Forms — strong built-in conventions for large strict teams. |
| **DEPI Team Fit** | Usually fastest onboarding and widest talent availability for graduation timelines. | Ideal if the team already prefers Angular CLI, DI, and strict template conventions. |

**Recommendation:** **React + TypeScript (Vite + Tailwind + TanStack Query)** for frontend speed and component richness—while keeping our **ASP.NET Core Web API** 100% framework-neutral so Angular can be swapped in without changing a single backend line.
