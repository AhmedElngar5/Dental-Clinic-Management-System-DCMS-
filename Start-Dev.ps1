param(
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$repoRoot = $PSScriptRoot
Set-Location $repoRoot

# Ensure standard dotnet and Node.js paths are available
$extraPaths = @(
    "C:\Program Files\dotnet",
    "C:\Program Files\nodejs",
    "$env:LOCALAPPDATA\Programs\nodejs"
)
foreach ($p in $extraPaths) {
    if ((Test-Path $p) -and ($env:PATH -notlike "*$p*")) {
        $env:PATH = "$p;$env:PATH"
    }
}

if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
    throw ".NET SDK (dotnet) was not found. Please install .NET 10 SDK or newer."
}
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw "Node.js / npm was not found. Please install Node.js 20+."
}

# Start SQL Server LocalDB if installed
if (Get-Command sqllocaldb -ErrorAction SilentlyContinue) {
    Write-Host "[1/4] Starting SQL Server LocalDB (MSSQLLocalDB)..." -ForegroundColor Cyan
    sqllocaldb start MSSQLLocalDB | Out-Null
}

# Install frontend packages on first run if node_modules is missing
$frontendDir = Join-Path $repoRoot "frontend"
if (-not (Test-Path (Join-Path $frontendDir "node_modules"))) {
    Write-Host "[2/4] Installing frontend npm dependencies (first run)..." -ForegroundColor Cyan
    Push-Location $frontendDir
    npm.cmd install
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw "npm install failed." }
    Pop-Location
} else {
    Write-Host "[2/4] Frontend dependencies already installed." -ForegroundColor DarkGray
}

Write-Host "[3/4] Launching Backend API (http://localhost:5265)..." -ForegroundColor Cyan
$apiCmd = "Set-Location '$repoRoot'; dotnet run --project src/DentalClinic.API --launch-profile http"
Start-Process powershell -ArgumentList "-NoExit", "-NoProfile", "-Command", $apiCmd

Write-Host "[4/4] Launching Frontend SPA (http://localhost:5173)..." -ForegroundColor Cyan
$feCmd = "`$env:PATH = '$env:PATH'; Set-Location '$frontendDir'; npm.cmd run dev"
Start-Process powershell -ArgumentList "-NoExit", "-NoProfile", "-Command", $feCmd

Write-Host ""
Write-Host "DCMS is starting in two terminal windows:" -ForegroundColor Green
Write-Host "  Frontend: http://localhost:5173"
Write-Host "  API:      http://localhost:5265"
Write-Host "  API Docs: http://localhost:5265/scalar/v1"

if (-not $NoBrowser) {
    Start-Sleep -Seconds 4
    Start-Process "http://localhost:5173"
}
