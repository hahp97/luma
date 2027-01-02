$ErrorActionPreference='Stop'
# Resolve MSI feature states without running an install sequence.
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -Raw -LiteralPath (Join-Path $root 'package.json') | ConvertFrom-Json).version
$msi = (Resolve-Path -LiteralPath (Join-Path $root "dist\Luma-Setup-$version-x64.msi")).Path
$installer=New-Object -ComObject WindowsInstaller.Installer
foreach($choices in @('LumaDesktop','LumaDesktop,Login','LumaDesktop,DesktopIcon','LumaDesktop,DesktopIcon,Login')) {
  $session=$installer.OpenPackage($msi,1)
  $session.Property('ADDLOCAL')=$choices
  $removed=(@('DesktopIcon','Login') | Where-Object { $_ -notin $choices.Split(',') }) -join ','
  if ($removed) {$session.Property('REMOVE')=$removed}
  foreach ($action in @('AppSearch','CostInitialize','FileCost','CostFinalize')){
    $result=$session.DoAction($action)
    if ($result -ne 1) {throw "$action returned $result"}
  }
  foreach ($item in @('LumaDesktop','DesktopIcon','Login')){
    $actual=$session.FeatureRequestState($item)
    $expected=if ($item -in $choices.Split(',')){3}else{2}
    if ($actual -eq -1){$actual=$session.FeatureCurrentState($item)}
    if ($expected -ne $actual) {throw "$choices mismatch: $item requested=$actual expected=$expected"}
  }
  Write-Output "Windows Installer feature choices OK: $choices"
  [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($session)
}
