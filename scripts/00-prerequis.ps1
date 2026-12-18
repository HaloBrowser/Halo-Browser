# Halo V4 - étape 0 : outils nécessaires pour compiler Chromium
# À lancer UNE fois, dans PowerShell en ADMINISTRATEUR.
# Installe/complète : Git, Visual Studio (C++ + ATL/MFC + SDK Windows), outils de débogage du SDK.

$ErrorActionPreference = "Stop"

function Test-Admin {
  $id = [Security.Principal.WindowsIdentity]::GetCurrent()
  (New-Object Security.Principal.WindowsPrincipal $id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}
if (-not (Test-Admin)) { Write-Host "Relance ce script dans PowerShell en administrateur." -ForegroundColor Red; exit 1 }

# 1. Git
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "Installation de Git..." -ForegroundColor Cyan
  winget install --id Git.Git -e --accept-source-agreements --accept-package-agreements
} else { Write-Host "Git : OK" -ForegroundColor Green }

# 2. Visual Studio : charge de travail C++ + ATL/MFC + SDK Windows 11
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
$vsPath = & $vswhere -latest -products * -property installationPath
if (-not $vsPath) { Write-Host "Visual Studio introuvable." -ForegroundColor Red; exit 1 }
Write-Host "Ajout des composants C++ à $vsPath (peut prendre 10-30 min)..." -ForegroundColor Cyan
$installer = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\setup.exe"
& $installer modify --installPath "$vsPath" --passive --norestart `
  --add Microsoft.VisualStudio.Workload.NativeDesktop `
  --add Microsoft.VisualStudio.Component.VC.ATLMFC `
  --add Microsoft.VisualStudio.Component.VC.Tools.x86.x64 `
  --add Microsoft.VisualStudio.Component.Windows11SDK.26100 `
  --includeRecommended | Out-Null
Wait-Process -Name setup -ErrorAction SilentlyContinue

# 3. Outils de débogage du SDK (dbghelp.dll exigé par la compilation de Chromium)
$dbg = "${env:ProgramFiles(x86)}\Windows Kits\10\Debuggers\x64\dbghelp.dll"
if (-not (Test-Path $dbg)) {
  Write-Host "Installation du SDK Windows complet (avec les outils de débogage)..." -ForegroundColor Cyan
  winget install --id Microsoft.WindowsSDK.10.0.26100 -e --accept-source-agreements --accept-package-agreements
}
if (Test-Path $dbg) { Write-Host "Outils de débogage : OK" -ForegroundColor Green }
else {
  Write-Host "Outils de débogage toujours absents : Paramètres > Applications > 'Windows Software Development Kit' > Modifier > cocher 'Debugging Tools for Windows'." -ForegroundColor Yellow
}

# 4. Chemins longs (déjà activé chez toi, on vérifie)
Set-ItemProperty HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem -Name LongPathsEnabled -Value 1

Write-Host "`nPrérequis terminés. Ferme ce terminal, ouvre-en un NOUVEAU (normal) et lance 01-telecharger.ps1" -ForegroundColor Green
