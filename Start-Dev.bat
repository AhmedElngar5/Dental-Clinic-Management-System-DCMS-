@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-Dev.ps1" %*
if errorlevel 1 (
    echo.
    echo [ERROR] Failed to launch DCMS development servers.
    pause
)
