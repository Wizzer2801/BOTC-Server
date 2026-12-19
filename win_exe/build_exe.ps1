$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$outDir = $PSScriptRoot
$zipPath = Join-Path $root 'BOTC-App.zip'
$exePath = Join-Path $outDir 'BOTC-Server.exe'
$csPath = Join-Path $outDir 'BotcServer.cs'
$icoPath = Join-Path $outDir 'botc_blood.ico'
$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'

if (-not (Test-Path $csc)) {
  throw "C# compiler not found at $csc"
}

# Re-pack BOTC-App.zip excluding BOTC-App.zip, win_exe/, and hidden sync files
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$tempZip = Join-Path $env:TEMP 'BOTC-App-embed.zip'
if (Test-Path $tempZip) { Remove-Item $tempZip -Force }

$zip = [System.IO.Compression.ZipFile]::Open($tempZip, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  $files = Get-ChildItem -Path $root -Recurse -File | Where-Object {
    $_.FullName -ne $zipPath -and
    $_.Extension -ne '.apk' -and
    $_.FullName -notlike "$outDir\*" -and
    $_.FullName -notmatch '\\version 1\.0(\\|$)|\\dev(\\|$)|\\\.git(\\|$)|\\\.github\\' -and
    $_.Name -ne '.gitignore' -and
    $_.Name -ne 'Rulebook.pdf' -and
    $_.Name -notmatch '^\.botc_' -and
    $_.Name -ne '.DS_Store'
  }
  foreach ($f in $files) {
    $rel = $f.FullName.Substring($root.Length).Replace('\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
  }
} finally {
  $zip.Dispose()
}
Move-Item -Path $tempZip -Destination $zipPath -Force

# Compile standalone single-file BOTC-Server.exe with BOTC-App.zip & Blood Drop icon embedded inside
& $csc `
  /nologo `
  /target:winexe `
  /optimize+ `
  "/win32icon:$icoPath" `
  "/out:$exePath" `
  /r:System.Drawing.dll `
  /r:System.Windows.Forms.dll `
  /r:System.IO.Compression.dll `
  /r:System.IO.Compression.FileSystem.dll `
  /r:System.Web.Extensions.dll `
  "/resource:$zipPath,BOTC-App.zip" `
  "$csPath"

if ($LASTEXITCODE -ne 0) {
  throw "csc.exe failed with exit code $LASTEXITCODE"
}

$fi = Get-Item $exePath
Write-Host ("Built {0} ({1:N0} bytes)" -f $fi.FullName, $fi.Length)
