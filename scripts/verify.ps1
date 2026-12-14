<#
.SYNOPSIS
  Smoke test for a running iAdult server: health, database migrated, VAPID keys, Tailscale URL, backup folder writable.
  Changes nothing except a temporary file in the backups folder. Exit code 1 if anything fails.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\verify.ps1
  powershell -ExecutionPolicy Bypass -File scripts\verify.ps1 -DataDir C:\iAdultData -Port 8787
#>
param(
  [string]$DataDir,
  [int]$Port = 8787,
  [string]$PublicUrl
)
$repo = Split-Path -Parent $PSScriptRoot
if (-not $DataDir) { $DataDir = if ($env:DATA_DIR) { $env:DATA_DIR } else { Join-Path $repo '.data' } }
if (-not $PublicUrl) {
  $envFile = Join-Path $repo '.env'
  if ($env:PUBLIC_URL) { $PublicUrl = $env:PUBLIC_URL }
  elseif (Test-Path $envFile) {
    $line = Get-Content $envFile | Where-Object { $_ -match '^\s*PUBLIC_URL\s*=\s*https://\S+' } | Select-Object -First 1
    if ($line) { $PublicUrl = ($line -split '=', 2)[1].Trim().Trim('"') }
  }
}
$script:failed = 0
function Check([string]$Name, [scriptblock]$Test) {
  try { $r = & $Test; Write-Host ("  OK    {0}  {1}" -f $Name, $r) -ForegroundColor Green }
  catch { Write-Host ("  FAIL  {0}  {1}" -f $Name, $_.Exception.Message) -ForegroundColor Red; $script:failed++ }
}
Write-Host "iAdult verify  (data: $DataDir)"
$health = $null
Check 'Server healthy' {
  $script:health = Invoke-RestMethod "http://127.0.0.1:$Port/health" -TimeoutSec 5
  if ($script:health.status -ne 'ok') { throw "status is '$($script:health.status)'" }
  "version $($script:health.version), up $($script:health.uptimeSeconds)s"
}
Check 'Database migrated' {
  if (-not $script:health) { throw 'no health response' }
  if (-not $script:health.db.ok -or $script:health.db.migrations -lt 1) { throw 'database not ok or no migrations applied' }
  "$($script:health.db.migrations) migration(s)"
}
Check 'VAPID keys present' {
  $f = Join-Path $DataDir 'keys\vapid.json'
  if (-not (Test-Path $f)) { throw "missing $f" }
  'keys\vapid.json'
}
Check 'Tailscale URL reachable' {
  if (-not $PublicUrl) { throw 'PUBLIC_URL is not set (see docs\TAILSCALE.md)' }
  $r = Invoke-RestMethod "$($PublicUrl.TrimEnd('/'))/health" -TimeoutSec 10
  if ($r.status -ne 'ok') { throw "status '$($r.status)'" }
  $PublicUrl
}
Check 'Backup folder writable' {
  $b = Join-Path $DataDir 'backups'
  New-Item -ItemType Directory -Force $b | Out-Null
  $t = Join-Path $b ".verify-$PID.tmp"
  Set-Content $t 'ok'; Remove-Item $t
  $b
}
Check 'Last backup' {
  if (-not $script:health) { throw 'no health response' }
  if ($script:health.warnings.Count) { throw ($script:health.warnings -join '; ') }
  if ($script:health.lastBackupAt) { $script:health.lastBackupAt } else { 'none yet (first one runs after 03:00)' }
}
if ($failed) { Write-Host "$failed check(s) failed." -ForegroundColor Red; exit 1 }
Write-Host 'All checks passed.' -ForegroundColor Green
