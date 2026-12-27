param(
    [string]$ListenUrl = "https://localhost:5001"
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

    $defaultConn = "Server=(localdb)\MSSQLLocalDB;Database=DentalClinicDb;Trusted_Connection=True;MultipleActiveResultSets=true"
    $connInput = Read-Host "SQL Server Connection String [Use Encrypt=True;TrustServerCertificate=False in production; Enter for LocalDB]"
    if (-not [string]::IsNullOrWhiteSpace($connInput)) {
        $cfg.ConnectionStrings.DefaultConnection = $connInput.Trim()
    } else {
        $cfg.ConnectionStrings.DefaultConnection = $defaultConn
    }

    # Generate independent CSPRNG 256-bit JWT signing key & AES-256-GCM data encryption key (proper RNG disposal)
    $jwtBytes = New-Object byte[] 32
    $encBytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $rng.GetBytes($jwtBytes)
        $rng.GetBytes($encBytes)
    }
    finally {
        $rng.Dispose()
    }
    $cfg.Jwt.SigningKey = [System.BitConverter]::ToString($jwtBytes).Replace("-", "")
    $cfg.Security.DataEncryptionKey = [System.Convert]::ToBase64String($encBytes)
    [System.Array]::Clear($jwtBytes, 0, $jwtBytes.Length)
    [System.Array]::Clear($encBytes, 0, $encBytes.Length)

    # Enable automatic migration/seed only for initial bootstrap; keep HTTPS enforced unless explicitly overridden
    $cfg.Database.AutoMigrateOnStartup = $true
    $cfg.Database.AutoSeedOnStartup = $true
    if ($ListenUrl -like "http://*") {
        Write-Warning "Listening over unencrypted HTTP. Use HTTPS (e.g., https://localhost:5001 or IIS TLS) for any real clinic or patient data."
        $cfg.Server.EnableHttpsRedirection = $false
    } else {
        $cfg.Server.EnableHttpsRedirection = $true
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
    Write-Host "CRITICAL: Back up Security.DataEncryptionKey securely offline — losing it makes encrypted clinical records unrecoverable." -ForegroundColor Yellow
    Write-Host "IMPORTANT: After first successful login, clear Seed.InitialAdmin.Password and set Database.AutoSeedOnStartup=false in appsettings.Production.json." -ForegroundColor Yellow
}

$env:ASPNETCORE_ENVIRONMENT = "Production"
$env:ASPNETCORE_URLS = $ListenUrl

Write-Host "Starting Dental Clinic Management System (DCMS) on $ListenUrl ..." -ForegroundColor Cyan
& (Join-Path $PSScriptRoot "DentalClinic.API.exe")
