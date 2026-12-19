@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0db-common.ps1" -Mode dev-to-prod %*
set EXIT_CODE=%ERRORLEVEL%
if "%~1"=="" pause
exit /b %EXIT_CODE%
