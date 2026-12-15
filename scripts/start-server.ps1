<#
.SYNOPSIS
  Starts the iAdult dev server + web app and shows a live status window.
  Closing the window (or Ctrl+C) stops everything this script started.
  Uses the dev data folder (<repo>\.data), never C:\iAdultData.
#>
param(
  [int]$ServerPort = 8787,
  [int]$WebPort = 5173,
  [switch]$SelfTest  # starts, checks once, stops, exits (for testing)
)

$ErrorActionPreference = 'Stop'
# Double-click launches can carry a stale PATH (pnpm lives in %APPDATA%\npm): reload it from Windows.
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
# Find pnpm once and call it by full path, so a PATH problem can never hide it.
$pnpm = $null
foreach ($c in @(
    (Get-Command pnpm.cmd -ErrorAction SilentlyContinue).Source,
    (Join-Path $env:APPDATA 'npm\pnpm.cmd'),
    (Join-Path $env:LOCALAPPDATA 'pnpm\pnpm.exe'),
    (Join-Path $env:ProgramFiles 'nodejs\pnpm.cmd'))) {
  if ($c -and (Test-Path $c)) { $pnpm = $c; break }
}
# No pnpm on this account: run the dev tools straight through node (they are installed in the repo).
$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = Join-Path $env:ProgramFiles 'nodejs\node.exe' }
if (-not $pnpm -and -not (Test-Path $node)) {
  Write-Host 'Neither pnpm nor node was found. Install Node 22+ from nodejs.org.' -ForegroundColor Red
  if (-not $SelfTest) { Read-Host 'Press Enter to close' }
  exit 1
}
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo
$Host.UI.RawUI.WindowTitle = 'iAdult Server'
$logDir = Join-Path $env:TEMP 'iadult-logs'
New-Item -ItemType Directory -Force $logDir | Out-Null

# --- Job object: Windows kills every child when this window closes, however it closes ---
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class IAJob {
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr a, string n);
  [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr j, int c, IntPtr p, uint l);
  [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr j, IntPtr p);
  static IntPtr job;
  public static void Init() {
    job = CreateJobObject(IntPtr.Zero, null);
    // JOBOBJECT_EXTENDED_LIMIT_INFORMATION (64-bit): LimitFlags at offset 16, total size 144
    IntPtr buf = Marshal.AllocHGlobal(144);
    for (int i = 0; i < 144; i++) Marshal.WriteByte(buf, i, 0);
    Marshal.WriteInt32(buf, 16, 0x2000); // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
    SetInformationJobObject(job, 9, buf, 144);
  }
  public static void Add(IntPtr process) { AssignProcessToJobObject(job, process); }
}
'@
[IAJob]::Init()

function Test-PortFree([int]$Port) {
  -not (Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
}
foreach ($p in $ServerPort, $WebPort) {
  if (-not (Test-PortFree $p)) {
    Write-Host "Port $p is already in use (an earlier iAdult server may still be running)." -ForegroundColor Red
    Write-Host 'Close the other iAdult window or restart the laptop, then try again.'
    if (-not $SelfTest) { Read-Host 'Press Enter to close' | Out-Null }
    exit 1
  }
}

$env:APP_ENV = 'dev'
$env:PORT = "$ServerPort"
# Passkeys on the phone are bound to this name (Tailscale serve). Keep it in step with docs/TAILSCALE.md.
if (-not $env:PUBLIC_URL) { $env:PUBLIC_URL = 'https://tiptap.tail5b0c9d.ts.net' }
$dataDir = Join-Path $repo '.data'
$env:DATA_DIR = $dataDir

$procs = @()
function Start-Child([string]$Name, [string]$Cmd) {
  $out = Join-Path $logDir "$Name.log"
  $p = Start-Process -FilePath 'cmd.exe' -ArgumentList "/c `"$Cmd > `"$out`" 2>&1`"" `
    -WindowStyle Hidden -PassThru
  [IAJob]::Add($p.Handle)
  $p
}

# HOOK (doc 04): return the real PIN status here once sign-in exists. Never print the PIN itself.
function Get-SetupLine {
  $f = Join-Path $dataDir 'keys\setup-link.txt'
  if (Test-Path $f) { (Get-Content $f -TotalCount 1).Trim() } else { 'none needed (household is set up)' }
}

function Get-Tailscale {
  $exe = (Get-Command tailscale -ErrorAction SilentlyContinue).Source
  if (-not $exe -and (Test-Path 'C:\Program Files\Tailscale\tailscale.exe')) { $exe = 'C:\Program Files\Tailscale\tailscale.exe' }
  if (-not $exe) { return [pscustomobject]@{ State = 'tailscale not installed'; Ip = $null; Dns = $null } }
  try {
    $j = (& $exe status --json 2>$null) | ConvertFrom-Json
    [pscustomobject]@{
      State = $j.BackendState
      Ip    = ($j.Self.TailscaleIPs | Where-Object { $_ -notmatch ':' } | Select-Object -First 1)
      Dns   = ([string]$j.Self.DNSName).TrimEnd('.')
    }
  } catch { [pscustomobject]@{ State = 'unavailable'; Ip = $null; Dns = $null } }
}

function Test-Url([string]$Url) {
  try { (Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2).StatusCode -lt 400 } catch { $false }
}

function Stop-All {
  foreach ($p in $procs) {
    if ($p -and -not $p.HasExited) { & taskkill /PID $p.Id /T /F 2>&1 | Out-Null }
  }
}

try {
  $bypass = if ($WebPort -ne 5173) { '--bypass-lock' } else { '' }
  if ($pnpm) {
    $serverCmd = "`"$pnpm`" --filter @iadult/server dev"
    $webCmd = "`"$pnpm`" --filter @iadult/web exec vite --port $WebPort --host 127.0.0.1 $bypass"
    $buildCmd = "`"$pnpm`" --filter @iadult/web exec vite build --watch"
  } else {
    $serverCmd = "cd /d `"$repo\apps\server`" && `"$node`" `"$repo\apps\server\node_modules\tsx\dist\cli.mjs`" watch src/server.ts"
    $webCmd = "cd /d `"$repo\apps\web`" && `"$node`" `"$repo\apps\web\node_modules\vite\bin\vite.js`" --port $WebPort --host 127.0.0.1 $bypass"
    $buildCmd = "cd /d `"$repo\apps\web`" && `"$node`" `"$repo\apps\web\node_modules\vite\bin\vite.js`" build --watch"
  }
  $procs += Start-Child 'server' $serverCmd
  $procs += Start-Child 'web' $webCmd
  # Keeps apps\web\dist current: the phone (via port $ServerPort) gets new code without restarting this window.
  $procs += Start-Child 'webbuild' $buildCmd

  $ts = Get-Tailscale; $tsAt = Get-Date
  $started = Get-Date
  $interactive = $true
  try { [Console]::CursorVisible = $false; Clear-Host } catch { $interactive = $false }
  while ($true) {
    if (((Get-Date) - $tsAt).TotalSeconds -gt 15) { $ts = Get-Tailscale; $tsAt = Get-Date }
    $srvUp = Test-Url "http://127.0.0.1:$ServerPort/health"
    $webUp = Test-Url "http://127.0.0.1:$WebPort/"
    $up = [int]((Get-Date) - $started).TotalSeconds
    $tsLine = if ($ts.Ip) { "http://$($ts.Ip):$WebPort   ($($ts.Dns))" } else { $ts.State }
    $rows = @(
      @('Server (API)', $(if ($srvUp) { 'UP' } else { 'starting / down' }), $srvUp),
      @('Web app', $(if ($webUp) { 'UP' } else { 'starting / down' }), $webUp)
    )
    $w = 110
    if ($interactive) { try { [Console]::SetCursorPosition(0, 0); $w = [Console]::WindowWidth - 1 } catch { $interactive = $false } }
    function Line([string]$t, $c = $null) {
      $t = $t.PadRight($w).Substring(0, $w)
      if ($c) { Write-Host $t -ForegroundColor $c } else { Write-Host $t }
    }
    Line '  iAdult Server  -  close this window to stop everything' Cyan
    Line ''
    foreach ($r in $rows) { Line ("  {0,-16}{1}" -f $r[0], $r[1]) $(if ($r[2]) { 'Green' } else { 'Yellow' }) }
    Line ''
    Line ("  {0,-16}http://localhost:$WebPort" -f 'Open on laptop')
    Line ("  {0,-16}http://127.0.0.1:$ServerPort  (health: /health)" -f 'API address')
    Line ("  {0,-16}$tsLine" -f 'Tailscale')
    Line ("  {0,-16}Not reachable from other devices yet: server listens on this laptop only (doc 03)." -f '')
    Line ("  {0,-16}$ServerPort (API), $WebPort (web)" -f 'Ports')
    Line ("  {0,-16}$dataDir  (dev data)" -f 'Data folder')
    Line ("  {0,-16}$(Get-SetupLine)" -f 'Setup link')
    Line ("  {0,-16}{1:00}:{2:00}:{3:00}" -f 'Running', [int][math]::Floor($up / 3600), [int][math]::Floor(($up % 3600) / 60), ($up % 60))
    Line ("  {0,-16}Code changes update by themselves. On the phone: Settings > App > Update app." -f 'Updates')
    Line ''
    Line "  Logs: $logDir" DarkGray
    if ($SelfTest -and $srvUp -and $webUp) { Write-Host "SELFTEST OK"; break }
    if ($SelfTest -and $up -gt 90) { Write-Host "SELFTEST FAIL"; break }
    foreach ($p in $procs) { if ($p.HasExited) { Line "  A process stopped unexpectedly - see logs." Red } }
    Start-Sleep -Seconds 2
  }
} finally {
  try { [Console]::CursorVisible = $true } catch {}
  Stop-All
}
