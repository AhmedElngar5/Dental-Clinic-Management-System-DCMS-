# Deployment & Operations Guide

**Phase 16 Deliverable — Dental Clinic Management System (DCMS)**  
**Date:** December 4, 2026  

---

## 1. Production Security Checklist

Before deploying DCMS beyond local `Development`:

1. **Secrets & Keys:**
   - Remove or override `Seed:EnableDemoUsers` (`false` in production).
   - Provide `Jwt:SigningKey` (>= 32 random bytes) via environment variables (`Jwt__SigningKey`), Azure Key Vault, or `dotnet user-secrets`—never in `appsettings.json`.
   - Provide production SQL Server `ConnectionStrings__DefaultConnection` with TLS encryption (`Encrypt=True;TrustServerCertificate=False`).
2. **CORS & Transport:**
   - Configure `Cors:AllowedOrigins` with exact HTTPS production frontend origin(s).
   - Enable HTTPS termination behind IIS / Nginx / Caddy / Azure App Service (`UseHttpsRedirection()` is active outside `Testing`).
3. **File Storage Isolation:**
   - Point `FileStorage:RootPath` to a dedicated persistent volume outside the web application root (`wwwroot`) with regular encrypted backups.
4. **Database Migrations:**
   - Generate and review an idempotent SQL script prior to rollout rather than running automatic startup migrations in production:
     ```powershell
     dotnet ef migrations script --idempotent -p src/DentalClinic.Infrastructure -s src/DentalClinic.API -o deploy/migrate.sql
     ```

---

## 2. Production Build & Publish Commands

### Backend API
```powershell
dotnet publish src/DentalClinic.API/DentalClinic.API.csproj -c Release -o ./publish/api
```

### Frontend SPA
```powershell
cd frontend
npm.cmd ci
npm.cmd run build
# Serve ./frontend/dist behind reverse proxy routing /api/* to the ASP.NET Core API
```

---

## 3. Initial Production Admin Provisioning

In production (`Seed:EnableDemoUsers = false`), `DatabaseSeeder` automatically creates:
- The 4 roles (`Admin`, `Receptionist`, `Doctor`, `Accountant`).
- The 52 ISO 3950 / FDI `ToothCatalog` rows.
- Default `ClinicSettings`, `Operatories`, and dental `Procedures`.

Create the first production `Admin` user securely via an environment-gated bootstrap or initial admin provisioning script with a strong unique password, then manage all staff accounts through `POST /api/users`.
