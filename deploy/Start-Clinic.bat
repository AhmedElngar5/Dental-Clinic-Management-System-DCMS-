@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Setup-And-Run.ps1" %*
if errorlevel 1 (
    echo.
    echo [ERROR] Failed to start DCMS. Check the message above.
    pause
)
