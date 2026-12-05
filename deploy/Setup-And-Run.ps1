param(
    [string]$ListenUrl = "http://localhost:5000"
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$prodConfigPath = Join-Path $PSScriptRoot "appsettings.Production.json"
$templatePath = Join-Path $PSScriptRoot "appsettings.Production.template.json"
$storageDir = Join-Path $PSScriptRoot "SecureStorage"

if (-not (Test-Path $storageDir)) {
    New-Item -ItemType Directory -Path $storageDir | Out-Null
}

if (-not (Test-Path $prodConfigPath)) {
    Write-Host "=== Initial DCMS Production Setup ===" -ForegroundColor Cyan
    if (-not (Test-Path $templatePath)) {
        throw "Missing appsettings.Production.template.json."
    }

    $cfg = Get-Content $templatePath -Raw | ConvertFrom-Json

    $defaultConn = "Server=(localdb)\MSSQLLocalDB;Database=DentalClinicDb;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True"
    $connInput = Read-Host "SQL Server Connection String [Press Enter for LocalDB default]"
    if (-not [string]::IsNullOrWhiteSpace($connInput)) {
        $cfg.ConnectionStrings.DefaultConnection = $connInput.Trim()
    } else {
        $cfg.ConnectionStrings.DefaultConnection = $defaultConn
    }

    # Generate a cryptographically secure 256-bit (64-char hex) JWT signing key locally
    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $cfg.Jwt.SigningKey = [System.BitConverter]::ToString($bytes).Replace("-", "")

    # Enable automatic migration on first startup and HTTP LAN mode when running directly via Kestrel
    $cfg.Database.AutoMigrateOnStartup = $true
    $cfg.Database.AutoSeedOnStartup = $true
    if ($ListenUrl -like "http://*") {
        $cfg.Server.EnableHttpsRedirection = $false
    }

    $adminEmail = Read-Host "Initial Clinic Admin Email (e.g. admin@clinic.com)"
    while ([string]::IsNullOrWhiteSpace($adminEmail)) {
        $adminEmail = Read-Host "Admin email is required"
    }
    $adminName = Read-Host "Initial Admin Full Name [Clinic Administrator]"
    if ([string]::IsNullOrWhiteSpace($adminName)) { $adminName = "Clinic Administrator" }

    $secPwd = Read-Host "Initial Admin Password (8+ chars, upper/lower/digit/symbol)" -AsSecureString
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPwd)
    try {
        $plainPwd = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
    }
    finally {
        [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }

    $cfg.Seed.EnableDemoUsers = $false
    $cfg.Seed.InitialAdmin.Email = $adminEmail.Trim()
    $cfg.Seed.InitialAdmin.FullName = $adminName.Trim()
    $cfg.Seed.InitialAdmin.Password = $plainPwd

    $cfg | ConvertTo-Json -Depth 10 | Set-Content -Path $prodConfigPath -Encoding UTF8
    Write-Host "Saved configuration to appsettings.Production.json." -ForegroundColor Green
    Write-Host "IMPORTANT: After first login, you may clear Seed.InitialAdmin.Password in appsettings.Production.json." -ForegroundColor Yellow
}

$env:ASPNETCORE_ENVIRONMENT = "Production"
$env:ASPNETCORE_URLS = $ListenUrl

Write-Host "Starting Dental Clinic Management System (DCMS) on $ListenUrl ..." -ForegroundColor Cyan
& (Join-Path $PSScriptRoot "DentalClinic.API.exe")
