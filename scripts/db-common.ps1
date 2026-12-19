param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("backup", "dev-to-prod", "prod-to-dev")]
  [string]$Mode,

  [switch]$Yes
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$BackupDir = Join-Path $RepoRoot "backups"
if (-not (Test-Path $BackupDir)) {
  New-Item -ItemType Directory -Path $BackupDir | Out-Null
}

function Find-PgTool([string]$ToolName) {
  $cmd = Get-Command $ToolName -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $found = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\$ToolName.exe" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending |
    Select-Object -First 1
  if ($found) { return $found.FullName }
  throw "Could not find $ToolName.exe. Please ensure PostgreSQL client tools are installed and on PATH."
}

function Read-DatabaseUrl([string]$EnvFile) {
  $path = Join-Path $RepoRoot $EnvFile
  if (-not (Test-Path $path)) {
    throw "Environment file not found: $path"
  }
  $match = Select-String -Path $path -Pattern "^STUDYLEA_DATABASE_URL=" | Select-Object -First 1
  if (-not $match) {
    throw "STUDYLEA_DATABASE_URL not found in $EnvFile"
  }
  $raw = $match.Line.Substring("STUDYLEA_DATABASE_URL=".Length).Trim().Trim('"').Trim("'")
  $uri = [System.Uri]$raw
  if ([string]::IsNullOrEmpty($uri.Query)) { return $raw }

  # Strip Prisma-only query parameters (e.g. schema, pgbouncer) that libpq rejects
  $kept = @()
  foreach ($part in $uri.Query.TrimStart("?").Split("&")) {
    if ([string]::IsNullOrWhiteSpace($part)) { continue }
    $key = $part.Split("=")[0].ToLowerInvariant()
    if ($key -ne "schema" -and $key -ne "pgbouncer" -and $key -ne "connection_limit") {
      $kept += $part
    }
  }
  $builder = New-Object System.UriBuilder($uri)
  $builder.Query = ($kept -join "&")
  return $builder.Uri.AbsoluteUri
}

$PgDump = Find-PgTool "pg_dump"
$Psql = Find-PgTool "psql"
$DevUrl = Read-DatabaseUrl ".env.local"
$ProdUrl = Read-DatabaseUrl ".env.production"
$Stamp = Get-Date -Format "yyyyMMdd_HHmmss"

function Invoke-Backup([string]$Label, [string]$Url, [string]$OutFile) {
  Write-Host "Backing up $Label database -> $OutFile" -ForegroundColor Cyan
  & $PgDump --format=plain --no-owner --no-acl --file="$OutFile" "$Url"
  if ($LASTEXITCODE -ne 0) {
    throw "pg_dump failed for $Label (exit code $LASTEXITCODE)."
  }
  Write-Host "  Done: $OutFile" -ForegroundColor Green
}

if ($Mode -eq "backup") {
  $devOut = Join-Path $BackupDir "dev_backup_$Stamp.sql"
  $prodOut = Join-Path $BackupDir "prod_backup_$Stamp.sql"
  Invoke-Backup "DEV (.env.local)" $DevUrl $devOut
  Invoke-Backup "PROD (.env.production)" $ProdUrl $prodOut
  Write-Host "`nAll backups completed successfully." -ForegroundColor Green
  exit 0
}

if ($Mode -eq "dev-to-prod") {
  $sourceLabel = "DEV (.env.local)"
  $targetLabel = "PROD (.env.production)"
  $sourceUrl = $DevUrl
  $targetUrl = $ProdUrl
  $prefix = "dev_to_prod"
  $safetyPrefix = "prod_pre_migrate"
} else {
  $sourceLabel = "PROD (.env.production)"
  $targetLabel = "DEV (.env.local)"
  $sourceUrl = $ProdUrl
  $targetUrl = $DevUrl
  $prefix = "prod_to_dev"
  $safetyPrefix = "dev_pre_migrate"
}

Write-Host "============================================================" -ForegroundColor Yellow
Write-Host " INSERT-ONLY DATA MIGRATION" -ForegroundColor Yellow
Write-Host " Source: $sourceLabel"
Write-Host " Target: $targetLabel"
Write-Host " Mode  : INSERT ... ON CONFLICT DO NOTHING (no deletes/updates)"
Write-Host "============================================================" -ForegroundColor Yellow

if (-not $Yes) {
  $confirm = Read-Host "Type YES to proceed"
  if ($confirm -ne "YES") {
    Write-Host "Cancelled." -ForegroundColor Red
    exit 1
  }
}

$safetyBackup = Join-Path $BackupDir "${safetyPrefix}_$Stamp.sql"
Invoke-Backup "$targetLabel (safety backup)" $targetUrl $safetyBackup

$insertSql = Join-Path $BackupDir "${prefix}_inserts_$Stamp.sql"
Write-Host "Exporting insert-only data from $sourceLabel -> $insertSql" -ForegroundColor Cyan
& $PgDump --data-only --inserts --on-conflict-do-nothing --no-owner --no-acl --exclude-table=_prisma_migrations --file="$insertSql" "$sourceUrl"
if ($LASTEXITCODE -ne 0) {
  throw "pg_dump (data-only) failed for $sourceLabel (exit code $LASTEXITCODE)."
}

Write-Host "Applying inserts to $targetLabel..." -ForegroundColor Cyan
& $Psql -v ON_ERROR_STOP=1 -f "$insertSql" "$targetUrl"
if ($LASTEXITCODE -ne 0) {
  throw "psql import failed on $targetLabel (exit code $LASTEXITCODE). Target safety backup is at: $safetyBackup"
}

Write-Host "`nMigration ($Mode) completed successfully. Only missing records were inserted." -ForegroundColor Green
