@echo off
cd /d "%~dp0\.."
node scripts\restore-db.js
echo.
pause
