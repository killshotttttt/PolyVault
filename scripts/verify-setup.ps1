$projectRoot = Split-Path -Parent $PSScriptRoot
$ErrorActionPreference = "Stop"
$version = (Get-Content -Raw -LiteralPath "$projectRoot\package.json" | ConvertFrom-Json).version
$target = "$env:LOCALAPPDATA\Temp\PolyVault-Verify-$version"
$registration = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\PolyVault-Verify-$version"
if ((Test-Path -LiteralPath $target) -or (Test-Path -LiteralPath $registration)) { throw "Previous test still present" }
$setup = "$projectRoot\installers\PolyVault-Setup-$version-x64.exe"
$process = Start-Process -FilePath $setup -ArgumentList '/S','/OPDVERIFY' -WindowStyle Hidden -Wait -PassThru
if ($process.ExitCode -ne 0) { throw "Setup failed" }
$exe = "$target\PolyVault.exe"
if ((Get-ItemProperty -LiteralPath $registration).InstallLocation -ne $target) { throw "Missing install registration" }
$shell = New-Object -ComObject WScript.Shell
foreach ($link in 'Desktop','Menu') {
  if ($shell.CreateShortcut("$target\$link.lnk").TargetPath -ne $exe) { throw "Missing $link shortcut" }
}
Write-Output "Installer, shortcuts and registration passed"
$env:ELECTRON_RUN_AS_NODE = $null
$env:OPD_TEST = '1'
$env:OPD_ONLINE_TEST = '1'
$env:OPD_STORE_TEST = '1'
$env:OPD_BENCH = $null
$run = Start-Process -FilePath $exe -WindowStyle Hidden -PassThru -Wait -RedirectStandardOutput "$projectRoot\out\installed.log" -RedirectStandardError "$projectRoot\out\installed-errors.log"
Get-Content "$projectRoot\out\installed.log" -Tail 8
Get-Content "$projectRoot\out\installed-errors.log" -Tail 8
$remove = Start-Process -FilePath "$target\Uninstall.exe" -ArgumentList '/S' -WindowStyle Hidden -PassThru -Wait
if ($remove.ExitCode -ne 0 -or (Test-Path -LiteralPath $registration) -or (Test-Path -LiteralPath $target)) { throw "Uninstall verification failed" }
Write-Output "Uninstall passed"
if ($run.ExitCode -ne 0) { throw "Installed app test failed" }
Write-Output "Installed app passed"
