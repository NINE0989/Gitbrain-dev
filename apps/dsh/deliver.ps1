# Build first. Only the plugin ZIP is required for normal installation.
# A full release additionally includes a separate, optional trial kit.
[CmdletBinding()]
param([switch]$PluginOnly)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$meta = Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $PSScriptRoot 'plugin\package.json') | ConvertFrom-Json
if ($meta.name -ne 'dsh-gitbrain' -or $meta.version -notmatch '^\d+\.\d+\.\d+$') { throw 'Unexpected package identity' }
$name = "GitBrain-dsh-$($meta.version)"
$tgz = "$($meta.name)-$($meta.version).tgz"
$destination = Join-Path $repo "output\$name"

function Assert-LocalFile([string]$Path) {
  $item = Get-Item -LiteralPath $Path -Force
  if ($item.PSIsContainer -or !$item.FullName.StartsWith("$repo\",[StringComparison]::OrdinalIgnoreCase)) {
    throw "Unexpected file: $Path"
  }
  $directory = $item.Directory
  if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked file: $Path" }
  while ($directory -and $directory.FullName -ne $repo) {
    if ($directory.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked directory: $directory" }
    $directory = $directory.Parent
  }
}

function Write-ReleaseZip([string]$OutputFile, [System.Collections.IDictionary]$Files) {
  if (Test-Path -LiteralPath $OutputFile) { Assert-LocalFile $OutputFile }
  $temp = Join-Path $destination ([guid]::NewGuid().ToString('N') + '.partial')
  $zip = [IO.Compression.ZipFile]::Open($temp, [IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($key in $Files.Keys) {
      $src = Join-Path $PSScriptRoot $Files[$key]
      Assert-LocalFile $src
      $entry = $zip.CreateEntry($key)
      $entry.LastWriteTime = [DateTimeOffset]::new(2000,1,1,0,0,0,[TimeSpan]::Zero)
      $stream = $entry.Open()
      try {
        $inputFile = [IO.File]::OpenRead($src)
        try { $inputFile.CopyTo($stream) } finally { $inputFile.Dispose() }
      } finally { $stream.Dispose() }
    }
  } finally { $zip.Dispose() }

  $zip = [IO.Compression.ZipFile]::OpenRead($temp)
  try {
    if (Compare-Object @($zip.Entries.FullName) @($Files.Keys) -CaseSensitive) { throw 'Unexpected ZIP contents' }
    foreach ($entry in $zip.Entries) {
      $stream = $entry.Open()
      try { $actual = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash }
      finally { $stream.Dispose() }
      $src = Join-Path $PSScriptRoot $Files[$entry.FullName]
      if ($actual -ne (Get-FileHash -LiteralPath $src -Algorithm SHA256).Hash) { throw "Corrupt entry: $src" }
    }
  } finally { $zip.Dispose() }
  Move-Item -LiteralPath $temp -Destination $OutputFile -Force
}

foreach ($folder in @((Join-Path $repo 'output'),$destination)) {
  [void][IO.Directory]::CreateDirectory($folder)
  if ((Get-Item -LiteralPath $folder).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked directory: $folder" }
}
$archive = Join-Path $PSScriptRoot "dist\$tgz"
Assert-LocalFile $archive
$entries = tar.exe -tzf $archive
if ($LASTEXITCODE -ne 0) { throw 'Missing or invalid plugin archive' }
$plugin = [ordered]@{'Install.html'='trial\Install.html'}
foreach ($entry in $entries) {
  if ($entry -cnotmatch '^package/((client|index)\.js|README\.md|cordis\.patch\.yml|locale/(zh|en)\.json|icon\.svg|(assets|package)\.json|web/(index\.html|gitbrain\.svg|(assets|fonts)/[\w.-]+\.(woff2?|ttf|txt|js|css|svg)))$') {
    throw "Unexpected package entry: $entry"
  }
  $plugin.Add(('GitBrain/' + $entry.Substring(8)), ("dist/" + $entry))
}
foreach ($entry in @('web/index.html','icon.svg','client.js','index.js','package.json','assets.json','README.md','locale/zh.json','locale/en.json','cordis.patch.yml')) {
  if (!$plugin.Contains("GitBrain/$entry")) { throw "Missing package entry: $entry" }
}
foreach ($entry in @('icon.svg','package.json','README.md','locale/zh.json','locale/en.json','cordis.patch.yml')) {
  $src = if ($entry -eq 'README.md') { 'README.md' } else { "plugin/$entry" }
  $from = Join-Path $PSScriptRoot $src
  $built = Join-Path $PSScriptRoot "dist/package/$entry"
  if ((Get-FileHash -LiteralPath $from).Hash -ne (Get-FileHash -LiteralPath $built).Hash) {
    throw "Rebuild the plugin first. Stale $entry"
  }
}
$installGuide = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'trial/Install.html') -Raw -Encoding utf8
if (!$installGuide.Contains("dsh-gitbrain $($meta.version)")) { throw 'Update Install.html for the release version' }

$main = Join-Path $destination "$name.zip"
Write-ReleaseZip $main $plugin
$artifacts = @($main)
if (!$PluginOnly) {
  $trial = [ordered]@{
    'start.cmd' = 'trial\start.cmd'
    'start-live.cmd' = 'trial\start-live.cmd'
    'start.mjs' = 'trial\start.mjs'
    'example.mjs' = 'trial\example.mjs'
    'lifetime.mjs' = 'trial\lifetime.mjs'
    'README.md' = 'trial\README.md'
    'Plugin.md' = 'README.md'
    'GitBrain.html' = 'dist\promo\GitBrain.html'
    'GitBrain.png' = 'dist\promo\GitBrain.png'
    $tgz = "dist\$tgz"
  }
  $trialZip = Join-Path $destination "$name-trial.zip"
  Write-ReleaseZip $trialZip $trial
  foreach ($file in $trial.Keys) {
    $target = Join-Path $destination $file
    if (Test-Path -LiteralPath $target) { Assert-LocalFile $target }
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $trial[$file]) -Destination $target
  }
  $artifacts += @($trialZip,(Join-Path $destination $tgz))
}
$hashFile = Join-Path $destination 'SHA256SUMS.txt'
if (Test-Path -LiteralPath $hashFile) { Assert-LocalFile $hashFile }
$hashes = Get-FileHash -LiteralPath $artifacts -Algorithm SHA256
$hashes | ForEach-Object { $_.Hash.ToLowerInvariant() + '  ' + [IO.Path]::GetFileName($_.Path) } |
  Set-Content -LiteralPath $hashFile -Encoding ascii
Get-Content -LiteralPath $hashFile
