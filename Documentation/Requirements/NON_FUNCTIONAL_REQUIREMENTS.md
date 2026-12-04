# Non-Functional Requirements Specification

**Document Status:** Initial Proposal — Pending Approval  
**Date:** December 4, 2026  

---

## 1. Performance & Scalability
- **NFR-PERF-01:** Standard read APIs (patient search, daily calendar query, dental chart load) must respond in **< 250 ms** at p95 under normal clinic load (up to 50,000 patients and 250,000 appointments).
- **NFR-PERF-02:** All list endpoints (`patients`, `appointments`, `invoices`, `payments`, `audit-logs`) must enforce server-side pagination (default `pageSize = 20`, max `pageSize = 100`) and indexed filtering/sorting.
- **NFR-PERF-03:** All database and I/O operations must be fully asynchronous (`async`/`await`) and propagate `CancellationToken` from HTTP request down to EF Core queries.
- **NFR-PERF-04:** Read-only EF Core queries must use `.AsNoTracking()` and explicit `.Select()` DTO projections to minimize memory overhead.

## 2. Security & Data Privacy
- **NFR-SEC-01 (Authentication):** Passwords hashed via ASP.NET Core Identity PBKDF2 (`PasswordHasher`); policy requires minimum 8 characters with uppercase, lowercase, digit, and special character; account lockout after 5 failed attempts.
- **NFR-SEC-02 (Tokens):** JWT access tokens signed with HS256/RS256 (`>= 256-bit` secret stored via User Secrets / Environment Variables, never in source control), lifetime 15 minutes; refresh tokens cryptographically random (64 bytes), stored SHA-256 hashed, rotated on use with replay detection.
- **NFR-SEC-03 (Authorization):** All authorization policies enforced on the backend via `[Authorize(Roles = ...)]` / policy handlers; never trust client claims or UI hiding alone.
- **NFR-SEC-04 (PII & PHI Redaction):** Structured logs (`Serilog`) must never write patient names, phones, medical records, diagnoses, JWTs, or passwords into log sinks.
- **NFR-SEC-05 (File Upload Defense):** Enforce extension allowlist, binary magic-byte header validation, 10 MB per-file ceiling, randomized server storage filenames, storage outside `wwwroot`, and authenticated download streams (`X-Content-Type-Options: nosniff`).
- **NFR-SEC-06 (Transport & Headers):** Enforce HTTPS redirection and HSTS in production, strict CORS origin allowlist (never `AllowAnyOrigin` with credentials), and security headers.

## 3. Reliability & Data Integrity
- **NFR-REL-01 (Concurrency):** Double-booking prevented via SQL Server transactional `sp_getapplock` + optimistic concurrency (`[Timestamp] byte[] RowVersion`) on mutable entities (`Appointment`, `Invoice`, `TreatmentPlan`, `MedicalRecord`).
- **NFR-REL-02 (Monetary Accuracy):** All financial amounts stored as `decimal(18,2)` with database check constraints; totals computed strictly server-side inside ACID transactions.
- **NFR-REL-03 (Clinical History Preservation):** Completed/finalized `MedicalRecord` entries, historical `ToothCondition` entries, and `Payment` records are preserved non-destructively (soft-delete or superseding/addendum patterns; no silent overwrites).
- **NFR-REL-04 (Error Contract):** Unhandled exceptions caught by global middleware returning RFC 7807 / RFC 9457 `ProblemDetails` JSON without leaking stack traces in production.

## 4. Maintainability, Portability & Testability
- **NFR-MNT-01:** Strict Clean Architecture dependency rule enforced (`Domain` has zero NuGet/project dependencies on outer layers; `Application` depends only on `Domain`; `Infrastructure` and `API` depend inward).
- **NFR-MNT-02:** Frontend-agnostic RESTful JSON API documented via OpenAPI 3.1 + interactive Scalar / Swagger UI.
- **NFR-MNT-03:** Automated verification suite in `DentalClinic.Tests` using **xUnit** covering domain invariants, FluentValidation rules, application handlers, RBAC authorization policies, concurrency edge cases, and end-to-end API integration tests (`WebApplicationFactory`).
