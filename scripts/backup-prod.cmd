@echo off
cd /d "%~dp0\.."
node scripts\backup-db.js prod
echo.
pause
