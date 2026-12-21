param([string]$Version = "1.1.0", [string]$Server = "root@217.60.142.200", [string]$NotesFile = "", [switch]$PrepareOnly)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$exe = Join-Path $root 'release/windows/TarkovSquadMapper.exe'
$installer = Join-Path $root 'release/windows/TarkovSquadMapper-Setup.exe'
$key = Join-Path $root 'tools/ssh-deploy/deploy_private'
$hostsFile = Join-Path $root 'tools/ssh-deploy/known_hosts'
$stage = Join-Path $root 'release/client-publish'
New-Item -ItemType Directory -Force $stage | Out-Null
Copy-Item "$PSScriptRoot/activate-client.py" "$stage/activate.py" -Force
Copy-Item $exe "$stage/TarkovSquadMapper.exe" -Force
Copy-Item $installer "$stage/TarkovSquadMapper-Setup.exe" -Force
$hash = (Get-FileHash $exe -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$stage/TarkovSquadMapper.exe.sha256", "$hash  TarkovSquadMapper.exe`n")
$installerHash = (Get-FileHash $installer -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$stage/TarkovSquadMapper-Setup.exe.sha256", "$installerHash  TarkovSquadMapper-Setup.exe`n")
$base = "https://tarkov.koddona.ru"
$notes = "Portable EXE. Updates from tarkov.koddona.ru."
if ($NotesFile) { $notes = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $NotesFile).Path, [Text.Encoding]::UTF8) }
$release = @{tag_name="v$Version"; name="Tarkov Squad Mapper $Version"; body=$notes; draft=$false; prerelease=$false; published_at=[DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ'); html_url="$base/releases/tag/v$Version"; assets=@(@{name='TarkovSquadMapper.exe'; browser_download_url="$base/downloads/$Version/TarkovSquadMapper.exe"; size=(Get-Item $exe).Length})}
[IO.File]::WriteAllText("$stage/release.json", ($release | ConvertTo-Json -Depth 6))
[IO.File]::WriteAllText("$stage/releases.json", ('[' + ($release | ConvertTo-Json -Depth 6) + ']'))
[IO.File]::WriteAllText("$stage/index.html", "<html><meta charset=utf-8><title>Tarkov Squad Mapper $Version</title><h1>Tarkov Squad Mapper $Version</h1><a href='/downloads/$Version/TarkovSquadMapper.exe'>Download EXE</a></html>")
if ($PrepareOnly) { return }
& ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$hostsFile" -i $key $Server "mkdir -p /tmp/tarkov-client-publish"
if ($LASTEXITCODE) { throw 'Staging directory failed' }
$uploadFiles = @('activate.py', 'TarkovSquadMapper.exe', 'TarkovSquadMapper.exe.sha256', 'TarkovSquadMapper-Setup.exe', 'TarkovSquadMapper-Setup.exe.sha256', 'release.json', 'releases.json', 'index.html') | ForEach-Object { Join-Path $stage $_ }
& scp -o BatchMode=yes -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$hostsFile" -i $key @uploadFiles "${Server}:/tmp/tarkov-client-publish/"
if ($LASTEXITCODE) { throw 'Upload failed' }
& ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$hostsFile" -i $key $Server "python3 /tmp/tarkov-client-publish/activate.py $Version"
if ($LASTEXITCODE) { throw 'Publish failed' }
