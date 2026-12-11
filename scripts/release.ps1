<#
.SYNOPSIS
  iAdult release script (skeleton). Steps 1-2 are real; steps 3-7 are stubs (doc 03).
  Never pushes. Use -WhatIf for a dry run that changes nothing.
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^\d+\.\d+\.\d+$')]
  [string]$Version
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo
$dryRun = [bool]$WhatIfPreference

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
function Read-Utf8([string]$Path) { [System.IO.File]::ReadAllText((Join-Path $repo $Path), $utf8NoBom) }
function Write-Utf8([string]$Path, [string]$Text) { [System.IO.File]::WriteAllText((Join-Path $repo $Path), $Text, $utf8NoBom) }
function Invoke-Git {
  & git @args
  if ($LASTEXITCODE -ne 0) { throw "git $($args -join ' ') failed (exit $LASTEXITCODE)" }
}

function Invoke-Gate([string]$Command) {
  Write-Host "> $Command"
  & cmd /c $Command
  if ($LASTEXITCODE -ne 0) { throw "Gate failed: $Command" }
}

Write-Host "== Release v$Version $(if ($dryRun) { '(dry run)' }) =="

# Step 1a: tree must be clean and on main (read-only checks)
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($LASTEXITCODE -ne 0) { throw 'git rev-parse failed' }
$dirty = git status --porcelain
if ($LASTEXITCODE -ne 0) { throw 'git status failed' }
if ($branch -ne 'main' -or $dirty) {
  $msg = "Release needs a clean tree on main (branch: $branch, dirty: $([bool]$dirty))."
  if ($dryRun) { Write-Warning "$msg Continuing because this is a dry run." }
  else { throw $msg }
}

# Step 1c: tag must be new and version must be higher than the current one
$existingTag = git tag --list "v$Version"
if ($LASTEXITCODE -ne 0) { throw 'git tag --list failed' }
if ($existingTag) { throw "Tag v$Version already exists." }
$currentVersion = [regex]::Match((Read-Utf8 'package.json'), '"version":\s*"([^"]*)"').Groups[1].Value
if ([version]$Version -le [version]$currentVersion) {
  throw "Version $Version must be higher than the current version $currentVersion."
}

# Step 2: quality gates
if ($dryRun) {
  Write-Host 'What if: would run pnpm check'
  Write-Host 'What if: would run pnpm e2e'
} else {
  Invoke-Gate 'pnpm check'
  Invoke-Gate 'pnpm e2e'
}

# Step 1b: changelog, versions, tag (only after both gates passed)
$today = Get-Date -Format 'yyyy-MM-dd'
if ($PSCmdlet.ShouldProcess('CHANGELOG.md', "Rename Unreleased to [$Version] - $today")) {
  $cl = Read-Utf8 'CHANGELOG.md'
  $cl = $cl -replace '## \[?Unreleased\]?', "## [Unreleased]`n`n## [$Version] - $today"
  Write-Utf8 'CHANGELOG.md' $cl
}
foreach ($pkg in @('package.json', 'apps/server/package.json', 'apps/web/package.json', 'packages/shared/package.json', 'e2e/package.json')) {
  if ($PSCmdlet.ShouldProcess($pkg, "Set version $Version")) {
    $text = Read-Utf8 $pkg
    $text = [regex]::Replace($text, '"version":\s*"[^"]*"', "`"version`": `"$Version`"", 1)
    Write-Utf8 $pkg $text
  }
}
if ($PSCmdlet.ShouldProcess("v$Version", 'Commit version bump and create tag')) {
  Invoke-Git add CHANGELOG.md package.json apps/server/package.json apps/web/package.json packages/shared/package.json e2e/package.json
  Invoke-Git commit -m "chore(release): v$Version"
  Invoke-Git tag "v$Version"
}

# Steps 3-7: stubs
Write-Host 'TODO step 3 (back up prod, deploy to staging, migrate, smoke tests): comes in doc 03'
Write-Host 'TODO step 4 (manual device checklist on staging): comes in doc 03'
Write-Host 'TODO step 5 (deploy to prod with update script): comes in doc 03'
Write-Host 'TODO step 6 (verify /health, test notification, version match): comes in doc 03'
Write-Host 'TODO step 7 (keep previous build and backup 14 days): comes in doc 03'
Write-Host 'Done. Nothing was pushed; Claude pushes the tag to the GitHub backup after David approves.'
