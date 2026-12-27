# Windows x64. Never change PATH, the system Node installation or execution policy.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if (-not [Environment]::Is64BitOperatingSystem) { throw 'GitBrain requires Windows x64.' }
if (-not $env:LOCALAPPDATA) { $env:LOCALAPPDATA = [Environment]::GetFolderPath('LocalApplicationData') }
if (-not $env:LOCALAPPDATA) { throw 'No local application data directory.' }
$homeDir = Join-Path $env:LOCALAPPDATA 'GitBrainTeam'
$runtime = Join-Path $homeDir 'runtime'
# Windows keeps the process working directory open. Release both PowerShell's
# location and the inherited native CWD so Codex can detach a live cache.
New-Item -ItemType Directory -Force -Path $runtime | Out-Null
Set-Location -LiteralPath $runtime
[Environment]::CurrentDirectory = $runtime
$env:GITBRAIN_DATA_DIR = Join-Path $homeDir 'documents'
$env:GITBRAIN_PROJECT = 'codex'
$version = '24.22.0'
$nodeHash = 'BA93F9A70BD86FCE3EBBB39EC758501458453467AA92A34A0A3602D1E3FC2B9C'
$zipHash = 'F9683A19877E12A9B167305C8DB71040D812876359DE21F0D2E97C3F321F80C3'
$name = "node-v$version-win-x64"
$node = Join-Path $runtime "$name.exe"
function Test-VerifiedRuntime([string]$file) {
  return ((Test-Path -LiteralPath $file -PathType Leaf) -and (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -eq $nodeHash)
}
if (-not (Test-VerifiedRuntime $node)) {
  $installed = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($installed -and (Test-VerifiedRuntime $installed.Source)) {
    $node = $installed.Source
  } else {
    $tmp = Join-Path $runtime ([guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $tmp | Out-Null
    $zip = Join-Path $tmp 'runtime.zip'
    $exe = Join-Path $tmp 'node.exe'
    try {
      [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
      (New-Object Net.WebClient).DownloadFile("https://nodejs.org/dist/v$version/$name.zip", $zip)
      if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $zipHash) { throw 'Node archive verification failed.' }
      Add-Type -AssemblyName System.IO.Compression.FileSystem
      $archive = [IO.Compression.ZipFile]::OpenRead($zip)
      try {
        [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry("$name/node.exe"),$exe)
      } finally { $archive.Dispose() }
      if (-not (Test-VerifiedRuntime $exe)) { throw 'Node executable verification failed.' }
      if (-not (Test-VerifiedRuntime $node)) {
        try { Move-Item -LiteralPath $exe -Destination $node -Force }
        catch { if (-not (Test-VerifiedRuntime $node)) { throw } }
      }
    } finally {
      foreach ($f in @($zip,$exe,$tmp)) { if (Test-Path -LiteralPath $f) { Remove-Item -LiteralPath $f -Force } }
    }
  }
}
if (-not (Test-VerifiedRuntime $node)) { throw 'Invalid Node runtime.' }
& $node (Join-Path $PSScriptRoot 'server.mjs')
exit $LASTEXITCODE
