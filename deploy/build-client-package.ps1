param(
    [string]$OutputDir = "release\DCMS-Client-Package",
    [string]$ZipPath = "release\DCMS-Client-Release.zip"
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
dotnet publish "src\DentalClinic.API\DentalClinic.API.csproj" -c Release -o $fullOut --no-restore
if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed." }

# Remove development settings from client release package so demo users/dev keys cannot accidentally ship
$devJson = Join-Path $fullOut "appsettings.Development.json"
if (Test-Path $devJson) { Remove-Item $devJson -Force }
$httpFile = Join-Path $fullOut "DentalClinic.API.http"
if (Test-Path $httpFile) { Remove-Item $httpFile -Force }

Write-Host "2/4 Building React Frontend (Production)..." -ForegroundColor Cyan
$env:PATH = "C:\Program Files\nodejs;$env:PATH"
Push-Location "frontend"
npm.cmd run build
if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Frontend build failed." }
Pop-Location

Write-Host "3/4 Embedding Frontend SPA into wwwroot..." -ForegroundColor Cyan
$wwwroot = Join-Path $fullOut "wwwroot"
New-Item -ItemType Directory -Path $wwwroot -Force | Out-Null
Copy-Item -Path "frontend\dist\*" -Destination $wwwroot -Recurse -Force

Write-Host "4/4 Copying database script, production template, and setup guide..." -ForegroundColor Cyan
$sqlDir = Join-Path $fullOut "Database"
New-Item -ItemType Directory -Path $sqlDir -Force | Out-Null
Copy-Item "deploy\migrate.sql" (Join-Path $sqlDir "migrate.sql") -Force
Copy-Item "deploy\appsettings.Production.template.json" (Join-Path $fullOut "appsettings.Production.template.json") -Force
Copy-Item "deploy\Setup-And-Run.ps1" (Join-Path $fullOut "Setup-And-Run.ps1") -Force
Copy-Item "deploy\Start-Clinic.bat" (Join-Path $fullOut "Start-Clinic.bat") -Force
Copy-Item "deploy\CLIENT_HANDOVER_GUIDE.md" (Join-Path $fullOut "CLIENT_HANDOVER_GUIDE.md") -Force

if (Test-Path $fullZip) { Remove-Item $fullZip -Force }
Compress-Archive -Path (Join-Path $fullOut "*") -DestinationPath $fullZip -CompressionLevel Optimal

Write-Host "Client delivery package ready:" -ForegroundColor Green
Write-Host "  Folder: $fullOut"
Write-Host "  Zip:    $fullZip"
