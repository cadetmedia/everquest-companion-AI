$ErrorActionPreference = "Stop"
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$exe = "EQ-Companion-Quest-Setup-$version.exe"
$dir = "release/$version"
node --import tsx scripts/community/check-release-identity.mts $dir $version $exe --require-unpacked
if ($LASTEXITCODE -ne 0) { throw 'Incorrect release identity' }
$hash = [Convert]::ToBase64String([System.Security.Cryptography.SHA512]::HashData([IO.File]::ReadAllBytes((Resolve-Path "$dir/$exe").Path)))
if (!(Get-Content "$dir/quest.yml" -Raw).Contains("sha512: $hash")) { throw 'Incorrect installer digest' }
$setup = Start-Process -FilePath (Resolve-Path "$dir/$exe").Path -ArgumentList '/S' -PassThru -Wait
if ($setup.ExitCode -ne 0) { throw "Installer returned $($setup.ExitCode)" }
$dest = "$env:LOCALAPPDATA\Programs\eq-companion-quest"
foreach ($file in 'EQ Companion Quest Edition.exe','resources\app.asar','resources\engine\engined.exe','resources\app-update.yml') {
  if (!(Test-Path "$dest\$file")) { throw "Missing installed file $file" }
}
$app = Start-Process -FilePath "$dest\EQ Companion Quest Edition.exe" -PassThru
try {
  for ($i=0; $i -lt 45; $i++) {
    Start-Sleep 2
    $app.Refresh()
    if ($app.HasExited) { throw "Application exited during startup ($($app.ExitCode))" }
    if ($app.MainWindowHandle -ne 0 -and $app.Responding) { break }
  }
  if ($app.MainWindowHandle -eq 0 -or !$app.Responding) { throw 'No responsive window after 90 seconds' }
  Write-Host "Installed and launched $($app.MainWindowTitle)"
} finally {
  if (!$app.HasExited) { Stop-Process -Id $app.Id -Force }
}
New-Item -ItemType Directory -Path quest-artifacts | Out-Null
foreach ($file in $exe,"$exe.blockmap",'quest.yml') {
  Copy-Item "$dir/$file" quest-artifacts
}
(Get-FileHash "$dir/$exe" -Algorithm SHA256).Hash.ToLowerInvariant() + "  $exe" | Set-Content quest-artifacts/SHA256SUMS.txt -Encoding ascii
