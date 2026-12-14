# MediCare Smart Dental Assistant — Architecture Guide

## 1. Overview

**MediCare Smart Dental Assistant** (`مساعد ميدي كير الذكي لطب الأسنان`) is a secure, bilingual (English LTR & Arabic RTL / Egyptian Arabic) hybrid AI assistant integrated directly into the existing **MediCare Dental Clinic Management System** (ASP.NET Core 10 + EF Core + SQL Server + React 19 / TypeScript).

It does **not** bypass or duplicate existing domain services, database access, or security rules. Instead, it extends MediCare using a strict **AI-as-Interpreter / Backend-as-Authority** hybrid architecture.

---

## 2. End-to-End Request Flow

```mermaid
flowchart LR
    UI["React Chat Widget (SmartDentalAssistant.tsx)"] -->|POST /api/chat/message| API["ChatController (Rate Limited, Size Capped)"]
    API --> SVC["SmartAssistantService (Hybrid Orchestrator)"]
    SVC -->|Structured UI Action| ROUTER["ChatFunctionRouter (4-Tool Allowlist)"]
    SVC -->|Natural Language Turn| GEM["GeminiChatClient (Interactions / GenerateContent API)"]
    GEM -->|Function Call Request| ROUTER
    SVC -->|Degraded / Unconfigured Fallback| NLU["Bilingual EN/AR NLU Fallback Router"]
    NLU --> ROUTER
    SVC --> STORE["InMemoryChatConversationStore (Owner-Isolated State + Idempotency)"]
    SVC --> KB["DentalKnowledgeBase (5-Min Cached Real Clinic Snapshot)"]
    ROUTER --> DOC["IDoctorService (Existing Domain Service)"]
    ROUTER --> APPT["IAppointmentService (sp_getapplock + 3-Way Conflict Checks)"]
    DOC --> SQL[("SQL Server (DentalClinicDb)")]
    APPT --> SQL
```

---

## 3. Separation of Responsibilities

| Layer | Component | Strict Responsibilities |
|---|---|---|
| **Frontend UI** | `frontend/src/components/SmartDentalAssistant.tsx` | Floating Ceramic & Deep Cypress drawer (RTL/LTR), safe JSX rendering (zero `dangerouslySetInnerHTML`), interactive dentist cards, inline date picker & clickable slot pills, explicit Booking Confirmation Card with client `idempotencyKey`, guest session key (`X-Chat-Session-Key`), and automatic state reset on auth change. |
| **HTTP API** | `src/DentalClinic.API/Controllers/ChatController.cs` | Exposes `GET /api/chat/health`, `POST /api/chat/message` (`[RequestSizeLimit(32_768)]`), and `DELETE /api/chat/conversations/{id}`. Enforces `chat-limit` rate limiting (60 req/min partitioned per JWT hash or guest session) and hashes guest isolation keys. |
| **Orchestrator** | `src/DentalClinic.Application/Features/SmartAssistant/SmartAssistantService.cs` | Handles deterministic UI actions directly (saving AI tokens), enforces hard server-side **prompt-injection defense**, **medical safety diagnosis/prescription guardrails**, **explicit booking confirmation gating**, Gemini multi-turn tool loop (max 4 rounds), and graceful **bilingual EN + Egyptian Arabic fallback**. |
| **AI Client** | `src/DentalClinic.Infrastructure/Services/GeminiChatClient.cs` | Native C# `HttpClient` integration targeting **`gemini-3.5-flash-lite`** via Google Gemini's official synchronous **Interactions API** (`POST /v1beta/interactions`, no `background` mode used) and optional **GenerateContent API** (`POST /v1beta/models/{model}:generateContent`). Sends `x-goog-api-key` header only, disables Google Search grounding (`EnableGoogleSearchGrounding: false`), parses flat & `model_output`/`tool_call` response shapes, enforces bounded timeouts, performs at most one transient retry (`429`/`503`), and never logs secrets. |
| **Tool Router** | `src/DentalClinic.Application/Features/SmartAssistant/ChatFunctionRouter.cs` | Enforces a **strict 4-function allowlist**: `SearchDentists`, `GetAvailableSlots`, `CreateAppointment`, `GetMyAppointmentStatus`. Rejects any non-allowlisted tool (`tool_not_allowed`), resolves `PatientId` strictly from `ICurrentUserService` (`ClaimsPrincipal`), issues expiring `SlotToken`s, enforces explicit confirmation + idempotency, and delegates persistence solely to existing `IDoctorService` & `IAppointmentService`. |
| **Session Store** | `src/DentalClinic.Application/Features/SmartAssistant/InMemoryChatConversationStore.cs` | `IMemoryCache`-backed conversation memory with 30-min sliding TTL, **strict owner verification** (`OwnerUserId` / `OwnerGuestKey` — throws `403 Forbidden` on cross-user access), automatic cleanup of expired slot tokens and booking drafts, and a 15-min booking idempotency cache. |
| **Knowledge Base** | `src/DentalClinic.Application/Features/SmartAssistant/DentalKnowledgeBase.cs` | 5-minute cached read-only snapshot of live `ClinicSettings`, active `Doctor` specializations, and active `Procedure` names from SQL Server, plus bilingual approved clinic FAQ matching. |

---

## 4. Security & Privacy Architecture

1. **Zero Secret Exposure:** `Gemini:ApiKey` lives exclusively in ASP.NET Core User Secrets (local) or environment variables (`Gemini__ApiKey` in deployment). It is never sent to the browser, never placed in query strings, never serialized by `/api/chat/health`, and never logged.
2. **Zero PII Sent to Gemini:**
   - Patient identity (`PatientId`) is resolved strictly from the verified JWT `ClaimsPrincipal` on the server.
   - `GetMyAppointmentStatus` formats the authenticated patient's private appointment summary **server-side** and returns it directly to the user without transmitting private booking details back to Gemini.
   - Medical records, prescriptions, radiographs, and billing records are **never** exposed to the assistant.
3. **Mandatory Confirmation Gate:** Neither Gemini nor a single slot click can persist an appointment directly. Every booking first creates a server-side `PendingBookingDraft` (`Stage = "AwaitingConfirmation"`), and `IAppointmentService.CreateAsync` executes **only** after explicit confirmation (`confirm_booking` action or explicit confirmation text).
4. **Concurrency & Idempotency:** Reusing `IAppointmentService.CreateAsync` inherits SQL Server `sp_getapplock` distributed locking, working-hours enforcement, past-date rejection, 3-way conflict detection, and `AuditLogs` recording. Client `IdempotencyKey` replay protection guarantees double-clicks or network retries never create duplicate appointments.
5. **Cross-User Isolation (IDOR Defense):** Every `ConversationSession` is pinned to the creating `OwnerUserId` (or hashed `OwnerGuestKey`). Attempting to read, post to, or delete another user's `conversationId` immediately returns `HTTP 403 Forbidden`.
6. **Clinical Safety & Scope Boundaries:** Hard server-side guardrails decline medical diagnosis, antibiotic/medication prescriptions, and dosage advice, displaying urgent-care guidance for red-flag symptoms (severe swelling, abscess, bleeding, fever, trauma).
