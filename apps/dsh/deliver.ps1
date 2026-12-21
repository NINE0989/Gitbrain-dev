# Run after building, verifying both themes and building the offline showcase.
# Copy only the named release files. Never archive a profile or verification dir.
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$meta = Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $PSScriptRoot 'plugin\package.json') | ConvertFrom-Json
if ($meta.name -ne 'dsh-gitbrain' -or $meta.version -notmatch '^\d+\.\d+\.\d+$') { throw 'Unexpected package identity' }
$name = "GitBrain-dsh-$($meta.version)"
$tgz = "$($meta.name)-$($meta.version).tgz"
$destination = Join-Path $repo "output\$name"
$files = [ordered]@{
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
$entries = tar.exe -tzf (Join-Path $PSScriptRoot $files[$tgz])
if ($LASTEXITCODE -ne 0 -or !($entries -contains 'package/web/index.html')) { throw 'Missing panel' }
foreach ($entry in $entries) {
  if ($entry -notmatch '^package/((client|index)\.js|README\.md|cordis\.patch\.yml|locale/(zh|en)\.json|icon\.svg|(assets|package)\.json|web/(index\.html|(assets|fonts)/[\w.-]+\.(woff2?|ttf|txt|js|css)))$') {
    throw "Unexpected archive entry: $entry"
  }
}
foreach ($folder in @((Join-Path $repo 'output'),$destination)) {
  [void][IO.Directory]::CreateDirectory($folder)
  if ((Get-Item -LiteralPath $folder).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked directory: $folder" }
}
$paths = foreach ($file in $files.Keys) {
  $src = Join-Path $PSScriptRoot $files[$file]
  $target = Join-Path $destination $file
  if ((Test-Path -LiteralPath $target) -and ((Get-Item -LiteralPath $target).Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "Linked file: $target" }
  Copy-Item -LiteralPath $src -Destination $target
  $target
}
$zip = Join-Path $destination "$name.zip"
if ((Test-Path -LiteralPath $zip) -and ((Get-Item -LiteralPath $zip).Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Linked archive' }
Compress-Archive -LiteralPath $paths -DestinationPath $zip -Force
$contents = tar.exe -tf $zip
if ($LASTEXITCODE -ne 0 -or (Compare-Object $contents @($files.Keys))) { throw 'ZIP did not match release list' }
Get-FileHash -LiteralPath @($zip,(Join-Path $destination $tgz)) | Format-List
