param([switch]$SkipTests, [switch]$Installer, [string]$Version = "1.0.12")
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$env:GOPATH = Join-Path $projectRoot 'tools/gopath'
$env:GOCACHE = Join-Path $projectRoot 'tools/gocache'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $projectRoot 'tools/playwright'
$env:ASTRO_TELEMETRY_DISABLED = '1'
$env:PATH = (Join-Path $projectRoot 'tools/go/bin') + ';' + (Join-Path $projectRoot 'tools/gopath/bin') + ';' + (Join-Path $projectRoot 'tools/nsis/nsis-3.11') + ';' + $env:PATH
function Invoke-Checked([scriptblock]$Command) {
 & $Command
 if ($LASTEXITCODE -ne 0) { throw "Build command failed ($LASTEXITCODE)" }
}
Push-Location $PSScriptRoot
try {
 if (!$SkipTests) { Invoke-Checked { go test ./... } }
 Push-Location ui-wails/frontend
 try {
  if (!(Test-Path node_modules)) { Invoke-Checked { npm.cmd ci --no-audit --no-fund } }
  if (!$SkipTests) { Invoke-Checked { npm.cmd test } }
  Invoke-Checked { npm.cmd run build }
 } finally { Pop-Location }
 Push-Location ui-wails
 try {
  $wailsArgs = @('build', '-clean', '-platform', 'windows/amd64', '-ldflags', "-X tarkov-screenshot-analyzer/internal/updater.Version=$Version")
  if ($Installer) { $wailsArgs += '-nsis' }
  Invoke-Checked { wails.exe @wailsArgs }
  $outputDir = Join-Path $projectRoot 'release/windows'
  New-Item -ItemType Directory -Force $outputDir | Out-Null
  Copy-Item build/bin/TarkovSquadMapper.exe $outputDir -Force
  if ($Installer) { Copy-Item build/bin/TarkovSquadMapper-amd64-installer.exe (Join-Path $outputDir 'TarkovSquadMapper-Setup.exe') -Force }

 } finally { Pop-Location }
} finally { Pop-Location }
