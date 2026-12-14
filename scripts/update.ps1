<#
.SYNOPSIS
  iadult update (Windows): stop the server first, then pull, install, build, back up, migrate.
  Restart the server yourself afterwards (it migrates on start).
#>
param([switch]$SkipPull)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo
function Run([string]$What, [scriptblock]$Do) {
  Write-Host "== $What"; & $Do; if ($LASTEXITCODE -ne 0) { throw "$What failed (exit $LASTEXITCODE)" }
}
if (-not $SkipPull) { Run 'git pull --ff-only' { git pull --ff-only } }
Run 'pnpm install' { pnpm install --frozen-lockfile }
Run 'pnpm build' { pnpm build }
Run 'backup' { node apps\server\dist\cli.js backup }
Write-Host 'Done. Start the server again; pending migrations run on start (after an automatic pre-migration copy).'
