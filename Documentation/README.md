# MediCare DCMS — Documentation Hub

All architecture specifications, clinical requirements, design tokens, AI assistant docs, and deployment guides for **MediCare Dental Clinic Management System (DCMS)** are organized below.

---

## 1. Architecture & Technical Design (`Architecture/`)

| Document | Description |
| :--- | :--- |
| [SYSTEM_ARCHITECTURE.md](Architecture/SYSTEM_ARCHITECTURE.md) | Clean Architecture layers, request flow, security middleware, and system boundaries |
| [DATABASE_DESIGN.md](Architecture/DATABASE_DESIGN.md) | SQL Server schema, constraints, indexes, concurrency tokens, and encryption strategy |
| [ERD.md](Architecture/ERD.md) | Entity-Relationship Diagram covering all clinical, scheduling, billing, and Identity tables |
| [API_SPECIFICATION.md](Architecture/API_SPECIFICATION.md) | REST API endpoints, status codes, authentication, and DTO contracts |

## 2. Requirements & Business Rules (`Requirements/`)

| Document | Description |
| :--- | :--- |
| [PROJECT_OVERVIEW.md](Requirements/PROJECT_OVERVIEW.md) | Problem statement, scope, and DEPI graduation project objectives |
| [FUNCTIONAL_REQUIREMENTS.md](Requirements/FUNCTIONAL_REQUIREMENTS.md) | Complete functional workflows across clinical, scheduling, portal, and billing modules |
| [NON_FUNCTIONAL_REQUIREMENTS.md](Requirements/NON_FUNCTIONAL_REQUIREMENTS.md) | Performance, security, localization, reliability, and auditability standards |
| [BUSINESS_RULES.md](Requirements/BUSINESS_RULES.md) | Dental clinic domain invariants (FDI charting, booking conflicts, immutable records, billing math) |
| [USER_ROLES_AND_PERMISSIONS.md](Requirements/USER_ROLES_AND_PERMISSIONS.md) | Role-Based Access Control (RBAC) matrix across `Admin`, `Doctor`, `Receptionist`, `Accountant`, and `Patient` |

## 3. Smart Dental Assistant (`SmartAssistant/`)

| Document | Description |
| :--- | :--- |
| [ARCHITECTURE.md](SmartAssistant/ARCHITECTURE.md) | Hybrid Gemini Interactions API + deterministic fallback architecture and server-side tool execution |
| [FUNCTIONS.md](SmartAssistant/FUNCTIONS.md) | Function-calling catalog (`SearchDentists`, `GetAvailableSlots`, `CreateAppointment`, `GetMyAppointmentStatus`, and read-only Doctor tools) |
| [ROLE_MATRIX.md](SmartAssistant/ROLE_MATRIX.md) | Strict server-side `ClaimsPrincipal` isolation across `Guest`, `Patient`, and `Doctor` modes |
| [SETUP.md](SmartAssistant/SETUP.md) | Local configuration guide using ASP.NET Core User Secrets (`Gemini:ApiKey`) |

## 4. UI/UX Design System (`Design/`)

| Document | Description |
| :--- | :--- |
| [DESIGN_SYSTEM.md](Design/DESIGN_SYSTEM.md) | "Ceramic & Deep Cypress" color tokens, bilingual Arabic RTL / English LTR typography, spacing, and reusable UI primitives |

## 5. Planning & Deployment (`Planning/` & `../deploy/`)

| Document | Description |
| :--- | :--- |
| [DEPLOYMENT_GUIDE.md](Planning/DEPLOYMENT_GUIDE.md) | Production deployment checklist, HTTPS/TLS, SQL Server setup, and environment variables |
| [IMPLEMENTATION_ROADMAP.md](Planning/IMPLEMENTATION_ROADMAP.md) | Project milestones and delivery phases |
| [CLIENT_HANDOVER_GUIDE.md](../deploy/CLIENT_HANDOVER_GUIDE.md) | On-premise / clinic workstation handover and one-click packaging guide |
| [FREE_HOSTING_GUIDE.md](../deploy/FREE_HOSTING_GUIDE.md) | Free ASP.NET Core hosting setup walkthrough (MonsterASP.NET) |

## 6. Research & Inspiration (`Research/`)

| Document | Description |
| :--- | :--- |
| [COMPETITOR_ANALYSIS.md](Research/COMPETITOR_ANALYSIS.md) | Benchmark analysis of commercial dental SaaS platforms |
| [FEATURE_COMPARISON_MATRIX.md](Research/FEATURE_COMPARISON_MATRIX.md) | Feature matrix comparing DCMS capabilities against industry products |
| [UI_UX_INSPIRATION.md](Research/UI_UX_INSPIRATION.md) | Visual and clinical workflow inspiration research |
| [TECHNICAL_INSPIRATION.md](Research/TECHNICAL_INSPIRATION.md) | Backend and frontend engineering patterns evaluated during design |
| [RESEARCH_AND_REFERENCES.md](Research/RESEARCH_AND_REFERENCES.md) | Clinical standards (ISO 3950 / FDI, CDT codes) and technical references |
