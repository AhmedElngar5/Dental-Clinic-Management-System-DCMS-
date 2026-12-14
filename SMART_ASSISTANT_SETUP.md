# MediCare Smart Dental Assistant — Setup & Configuration Guide

## 1. Prerequisites

- **.NET 10 SDK** (already configured for `DentalClinic.slnx`)
- **SQL Server / LocalDB** (`(localdb)\MSSQLLocalDB`, database `DentalClinicDb`)
- **Node.js 20+** (for `frontend` Vite React app)
- **Optional:** A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) to activate live LLM reasoning (`EngineMode: "gemini"`).
  > **Note:** MediCare and the Smart Dental Assistant operate **100% end-to-end against SQL Server even without a Gemini API key** via deterministic structured actions and the built-in bilingual (EN + Egyptian Arabic) fallback router (`EngineMode: "fallback"`).

---

## 2. Configuration Structure (`appsettings.json`)

The `Gemini` section in `src/DentalClinic.API/appsettings.json` contains **placeholder values only** (never commit a real API key):

```json
"Gemini": {
  "ApiKey": "",
  "Model": "gemini-3.5-flash-lite",
  "ApiMode": "Interactions",
  "BaseUrl": "https://generativelanguage.googleapis.com",
  "TimeoutSeconds": 25,
  "MaxOutputTokens": 512,
  "MaxConversationTurns": 12,
  "ConversationTtlMinutes": 30,
  "MaxToolRounds": 4,
  "EnableGoogleSearchGrounding": false
}
```

### Key Options

| Key | Default | Description |
|---|---|---|
| `Gemini:ApiKey` | `""` | Google Gemini API key. Loaded from User Secrets or environment variable `Gemini__ApiKey`. |
| `Gemini:Model` | `"gemini-3.5-flash-lite"` | Configurable supported Gemini model name with Interactions API & function-calling support (upgraded from deprecated `gemini-2.5-flash`, which reached shutdown on December 1, 2026). |
| `Gemini:ApiMode` | `"Interactions"` | `"Interactions"` (`POST /v1beta/interactions`, recommended) or `"GenerateContent"` (`POST /v1beta/models/{model}:generateContent`). |
| `Gemini:TimeoutSeconds` | `25` | Per-request timeout (clamped safely to `5–60` seconds). |
| `Gemini:MaxOutputTokens` | `512` | Output token cap (clamped to `128–2048`). |
| `Gemini:MaxConversationTurns` | `12` | Rolling turn window sent to the model. |
| `Gemini:ConversationTtlMinutes` | `30` | Sliding server-side memory TTL for active chat sessions. |
| `Gemini:MaxToolRounds` | `4` | Upper bound on tool-call roundtrips per user turn. |
| `Gemini:EnableGoogleSearchGrounding` | `false` | Intentionally disabled so MediCare answers exclusively from its own SQL Server data and approved clinic knowledge. |

---

## 3. Securely Configuring Your Gemini API Key

### Option A — Local Development (ASP.NET Core User Secrets — Recommended)

User Secrets are already initialized (`UserSecretsId` configured in `src/DentalClinic.API/DentalClinic.API.csproj`):

```powershell
dotnet user-secrets set "Gemini:ApiKey" "<YOUR_GEMINI_API_KEY>" --project src/DentalClinic.API
```

Optional: change the model without touching source code:

```powershell
dotnet user-secrets set "Gemini:Model" "gemini-3.5-flash-lite" --project src/DentalClinic.API
```

Verify User Secrets (kept outside the Git repository under `%APPDATA%\Microsoft\UserSecrets`):

```powershell
dotnet user-secrets list --project src/DentalClinic.API
```

### Option B — Deployment / Environment Variables

Set the environment variable (PowerShell example):

```powershell
$env:Gemini__ApiKey = "<YOUR_GEMINI_API_KEY>"
$env:Gemini__Model = "gemini-3.5-flash-lite"
```

Linux / Docker / CI:

```bash
export Gemini__ApiKey="<YOUR_GEMINI_API_KEY>"
export Gemini__Model="gemini-3.5-flash-lite"
```

---

## 4. Running Locally

### 1. Start the ASP.NET Core API (`http://localhost:5265`)

```powershell
dotnet run --project src/DentalClinic.API --urls "http://localhost:5265"
```

Verify assistant health (never exposes the API key):

```powershell
Invoke-RestMethod http://localhost:5265/api/chat/health
```

Expected response:
```json
{
  "geminiConfigured": true,
  "model": "gemini-3.5-flash-lite",
  "apiMode": "Interactions",
  "fallbackAvailable": true
}
```

### 2. Start the React Frontend (`http://127.0.0.1:5173`)

```powershell
cd frontend
npm run dev
```

Open `http://127.0.0.1:5173` — the **Smart Dental Assistant** floating button appears on `/login`, `/register`, and across every authenticated page in both English (LTR) and Arabic (RTL).

---

## 5. Running Automated Tests

```powershell
dotnet test DentalClinic.slnx
```

Frontend production build & TypeScript check:

```powershell
cd frontend
npm run build
```
