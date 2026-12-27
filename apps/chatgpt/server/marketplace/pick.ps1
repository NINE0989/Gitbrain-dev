$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Windows.Forms
$picker = New-Object Windows.Forms.OpenFileDialog
$picker.Title = 'GitBrain · 选择可信的 v23 本地数据库'
$picker.Filter = 'GitBrain (codex.sqlite)|codex.sqlite'
$picker.RestoreDirectory = $true
try {
  if ($picker.ShowDialog() -eq 'OK') {
    $file = $picker.FileName
    if ([IO.Path]::GetFileName($file) -ne 'codex.sqlite' -or ([uri]$file).IsUnc) { throw 'Local codex.sqlite required' }
    $message = "将此库中的本地文稿、历史和附件复制到团队插件的本机目录，跳过已有文稿。请只选择自己的可信数据库。`n`n$file"
    if ([Windows.Forms.MessageBox]::Show($message,'GitBrain · 确认导入','YesNo','Question','Button2') -eq 'Yes') {
      [Console]::WriteLine($file)
    }
  }
} finally { $picker.Dispose() }
