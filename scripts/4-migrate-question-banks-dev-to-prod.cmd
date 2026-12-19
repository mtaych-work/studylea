@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0\.."

echo ============================================================
echo  MIGRATE QUESTION BANKS ^& QUESTIONS (DEV -^> PROD)
echo  Source: DEV (.env.local)
echo  Target: PROD (.env.production)
echo  Mode  : Insert missing records only (skipDuplicates)
echo ============================================================

if /I NOT "%~1"=="-Yes" if /I NOT "%~1"=="--yes" (
  set /p CONFIRM=Type YES to proceed: 
  if /I NOT "!CONFIRM!"=="YES" (
    echo Cancelled.
    pause
    exit /b 1
  )
)

call npx tsx scripts\migrate-question-banks-dev-to-prod.ts
set EXIT_CODE=%ERRORLEVEL%
if "%~1"=="" pause
exit /b %EXIT_CODE%
