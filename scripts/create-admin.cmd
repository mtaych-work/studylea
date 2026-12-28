@echo off
setlocal
cd /d "%~dp0\.."

set "ADMIN_EMAIL=%~1"
set "ADMIN_PASSWORD=%~2"
set "ADMIN_NAME=%~3"

if "%ADMIN_EMAIL%"=="" set /p "ADMIN_EMAIL=Admin email: "
if "%ADMIN_PASSWORD%"=="" set /p "ADMIN_PASSWORD=Admin password (min 8 chars): "
if "%ADMIN_NAME%"=="" set /p "ADMIN_NAME=Admin name (optional, press Enter for Admin): "

if "%ADMIN_EMAIL%"=="" (
  echo Error: Email is required.
  pause
  exit /b 1
)

if "%ADMIN_PASSWORD%"=="" (
  echo Error: Password is required.
  pause
  exit /b 1
)

echo.
call npm run db:create-admin -- "%ADMIN_EMAIL%" "%ADMIN_PASSWORD%" "%ADMIN_NAME%"
set "EXIT_CODE=%ERRORLEVEL%"
echo.
if "%~1"=="" pause
exit /b %EXIT_CODE%
