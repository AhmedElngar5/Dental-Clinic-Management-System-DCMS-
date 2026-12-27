param(
    [string]$OutputDir = "release\DCMS-Client-Package",
    [string]$ZipPath = "release\DCMS-Client-Release.zip",
    [switch]$SelfContained,
    [switch]$EnableDemoUsers,
    [string]$DemoPassword = "",
    [switch]$AllowInsecureHttpForLocalDemo,
    [string]$RuntimeIdentifier = "win-x64"
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

$fullOut = Join-Path $repoRoot $OutputDir
$fullZip = Join-Path $repoRoot $ZipPath

if (Test-Path $fullOut) {
    Remove-Item -Path $fullOut -Recurse -Force
}
New-Item -ItemType Directory -Path $fullOut | Out-Null

Write-Host "1/4 Publishing ASP.NET Core API (Release)..." -ForegroundColor Cyan
$publishArgs = @(
    "publish", "src\DentalClinic.API\DentalClinic.API.csproj",
    "-c", "Release",
    "-o", $fullOut
)
if ($SelfContained) {
    $publishArgs += @("-r", $RuntimeIdentifier, "--self-contained", "true")
} else {
    $publishArgs += "--no-restore"
}

& dotnet @publishArgs
if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed." }

# Remove development settings from release package
$devJson = Join-Path $fullOut "appsettings.Development.json"
if (Test-Path $devJson) { Remove-Item $devJson -Force }
$httpFile = Join-Path $fullOut "DentalClinic.API.http"
if (Test-Path $httpFile) { Remove-Item $httpFile -Force }

Write-Host "2/4 Building React Frontend (Production)..." -ForegroundColor Cyan
$env:PATH = "C:\Program Files\nodejs;$env:PATH"
# Never bake demo credentials or quick-fill passwords into a published frontend bundle
$env:VITE_ENABLE_DEMO_LOGIN = "false"
Push-Location "frontend"
npm.cmd run build
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Frontend build failed." }
Pop-Location

Write-Host "3/4 Embedding Frontend SPA into wwwroot..." -ForegroundColor Cyan
$wwwroot = Join-Path $fullOut "wwwroot"
New-Item -ItemType Directory -Path $wwwroot -Force | Out-Null
Copy-Item -Path "frontend\dist\*" -Destination $wwwroot -Recurse -Force

$storageDir = Join-Path $fullOut "SecureStorage"
New-Item -ItemType Directory -Path $storageDir -Force | Out-Null

Write-Host "4/4 Copying database script, production template, and guides..." -ForegroundColor Cyan
$sqlDir = Join-Path $fullOut "Database"
New-Item -ItemType Directory -Path $sqlDir -Force | Out-Null
Copy-Item "deploy\migrate.sql" (Join-Path $sqlDir "migrate.sql") -Force
Copy-Item "deploy\appsettings.Production.template.json" (Join-Path $fullOut "appsettings.Production.template.json") -Force
Copy-Item "deploy\Setup-And-Run.ps1" (Join-Path $fullOut "Setup-And-Run.ps1") -Force
Copy-Item "deploy\Start-Clinic.bat" (Join-Path $fullOut "Start-Clinic.bat") -Force
Copy-Item "deploy\CLIENT_HANDOVER_GUIDE.md" (Join-Path $fullOut "CLIENT_HANDOVER_GUIDE.md") -Force
if (Test-Path "deploy\FREE_HOSTING_GUIDE.md") {
    Copy-Item "deploy\FREE_HOSTING_GUIDE.md" (Join-Path $fullOut "FREE_HOSTING_GUIDE.md") -Force
}

if ($EnableDemoUsers) {
    if ([string]::IsNullOrWhiteSpace($DemoPassword) -or $DemoPassword.Length -lt 12) {
        throw "-EnableDemoUsers requires an explicit -DemoPassword parameter (at least 12 characters). Hardcoded demo passwords are prohibited."
    }
    Write-Warning "Demo seeding is enabled in this package. NEVER use demo users with real patient data or expose weak demo Admin accounts publicly."

    $cfg = Get-Content "deploy\appsettings.Production.template.json" -Raw | ConvertFrom-Json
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

    $cfg.ConnectionStrings.DefaultConnection = "REPLACE_WITH_YOUR_SQL_SERVER_CONNECTION_STRING"
    $cfg.Database.AutoMigrateOnStartup = $true
    $cfg.Database.AutoSeedOnStartup = $true
    $cfg.Server.EnableHttpsRedirection = -not $AllowInsecureHttpForLocalDemo
    $cfg.Seed.EnableDemoUsers = $true
    $cfg.Seed | Add-Member -NotePropertyName "DefaultPassword" -NotePropertyValue $DemoPassword -Force
    $cfg | ConvertTo-Json -Depth 10 | Set-Content -Path (Join-Path $fullOut "appsettings.Production.json") -Encoding UTF8
}

if (Test-Path $fullZip) { Remove-Item $fullZip -Force }
Compress-Archive -Path (Join-Path $fullOut "*") -DestinationPath $fullZip -CompressionLevel Optimal

Write-Host "Package ready:" -ForegroundColor Green
Write-Host "  Folder: $fullOut"
Write-Host "  Zip:    $fullZip"
