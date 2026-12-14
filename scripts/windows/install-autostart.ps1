<#
.SYNOPSIS
  Registers (or removes) a Task Scheduler task that starts the iAdult server hidden.
  Runs at log on; also at startup when this window is elevated (admin). Restarts on failure.
  No third-party service wrapper. Nothing is changed unless you run this script.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\windows\install-autostart.ps1 -WhatIf
  powershell -ExecutionPolicy Bypass -File scripts\windows\install-autostart.ps1
  powershell -ExecutionPolicy Bypass -File scripts\windows\install-autostart.ps1 -Remove
#>
[CmdletBinding(SupportsShouldProcess)]
param(
  [string]$DataDir = 'C:\iAdultData',
  [string]$TaskName = 'iAdult Server',
  [switch]$Remove
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)

if ($Remove) {
  if ($PSCmdlet.ShouldProcess($TaskName, 'Unregister scheduled task')) {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
    Write-Host "Removed task '$TaskName' (if it existed). Data in $DataDir is untouched."
  }
  return
}

$node = (Get-Command node.exe -ErrorAction Stop).Source
$entry = Join-Path $repo 'apps\server\dist\server.js'
if (-not (Test-Path $entry)) { throw "Build first: pnpm build (missing $entry)" }
$logs = Join-Path $DataDir 'logs'
New-Item -ItemType Directory -Force $logs | Out-Null

# Hidden PowerShell sets the environment, runs node, appends console output to DATA_DIR\logs\service.log.
$cmd = "`$env:APP_ENV='prod'; `$env:DATA_DIR='$DataDir'; Set-Location '$repo'; & '$node' '$entry' *>> '$logs\service.log'"
$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command `"$cmd`""

$triggers = @(New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME")
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')
if ($isAdmin) { $triggers += New-ScheduledTaskTrigger -AtStartup }
else { Write-Host 'Not elevated: the task starts at log on only (not before anyone signs in).' -ForegroundColor Yellow }

$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -StartWhenAvailable -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew

if ($PSCmdlet.ShouldProcess($TaskName, "Register task: node $entry (APP_ENV=prod, DATA_DIR=$DataDir)")) {
  Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $triggers -Settings $settings `
    -Description 'iAdult household server (localhost only; reached through Tailscale Serve)' -Force | Out-Null
  Write-Host "Registered '$TaskName'. Start now with: Start-ScheduledTask -TaskName '$TaskName'"
  Write-Host "Stop with: Stop-ScheduledTask -TaskName '$TaskName'   Remove with: -Remove"
}
