# Halo V4 - étape 5 : fabrique l'installateur Halo-setup.exe (le même type de setup que Chrome et Brave)
# À lancer après 03-compiler.ps1. Résultat : G:\Halo-installateur\Halo-setup.exe
# L'installateur met Halo dans %LOCALAPPDATA%\Halo\Application, crée les raccourcis
# et l'entrée "Applications installées" (désinstallation) de Windows.

$ErrorActionPreference = "Stop"
. "$PSScriptRoot\env.ps1"
Set-Location $Src
$out = "$Src\$OutDir"
if (-not (Test-Path "$out\halo_extensions\halo-core\manifest.json")) { throw "Lance d'abord 03-compiler.ps1" }

# 1. Fichiers à embarquer en plus de Chromium : modules Halo (accueil, bouclier) et réglages par défaut,
#    à côté de chrome.exe. L'installateur ne copie que des fichiers : on liste chaque dossier.
$release = "chrome\installer\mini_installer\chrome.release"
git checkout -- $release
$lines = New-Object System.Collections.Generic.List[string]
$lines.Add("#")
$lines.Add("# HALO: modules Halo (accueil, bouclier) et reglages par defaut, a cote de chrome.exe")
$lines.Add("#")
$lines.Add("initial_preferences: %(ChromeDir)s\")
$dirs = @(Get-Item "$out\halo_extensions") + @(Get-ChildItem "$out\halo_extensions" -Directory -Recurse)
$nFiles = 0
foreach ($d in $dirs) {
  $rel = $d.FullName.Substring($out.Length + 1)
  $files = @(Get-ChildItem $d.FullName -File)
  if ($files.Count -eq 0) { continue }
  $nFiles += $files.Count
  if ($files | Where-Object { $_.Name -notlike '*.*' }) {
    foreach ($f in $files) { $lines.Add("$rel\$($f.Name): %(ChromeDir)s\$rel\") }
  } else {
    $lines.Add("$rel\*.*: %(ChromeDir)s\$rel\")
  }
}
$t = [IO.File]::ReadAllText("$Src\$release")
$anchor = "chrome_proxy.exe: %(ChromeDir)s\"
if (-not $t.Contains($anchor)) { throw "chrome.release : ligne chrome_proxy.exe introuvable" }
$t = $t.Replace($anchor, $anchor + "`n" + ($lines -join "`n"))
[IO.File]::WriteAllText("$Src\$release", $t, (New-Object Text.UTF8Encoding($false)))
Write-Host "Modules Halo ajoutés à l'installateur : $nFiles fichiers dans $($dirs.Count) dossiers" -ForegroundColor Cyan

# 2. Compilation de l'installateur
$log = "$HaloRoot\build-log-installateur.txt"
Write-Host "Fabrication de l'installateur... (journal : $log)" -ForegroundColor Cyan
$sw = [Diagnostics.Stopwatch]::StartNew()
$ErrorActionPreference = "Continue"
autoninja -C $OutDir mini_installer 2>&1 | Tee-Object -FilePath $log
$code = $LASTEXITCODE
$sw.Stop()
if ($code) { Write-Host "`nÉchec après $([int]$sw.Elapsed.TotalMinutes) min. Les dernières lignes de $log disent pourquoi." -ForegroundColor Red; exit $code }
$ErrorActionPreference = "Stop"

# 3. Copie finale, hors du dossier de compilation (toujours sur $Drive, pas sur C:)
$dist = "$Drive\Halo-installateur"
New-Item -ItemType Directory -Force $dist | Out-Null
Copy-Item "$out\mini_installer.exe" "$dist\Halo-setup.exe" -Force
$mo = [math]::Round((Get-Item "$dist\Halo-setup.exe").Length / 1MB)
Write-Host "`nTerminé en $([int]$sw.Elapsed.TotalMinutes) min : $dist\Halo-setup.exe ($mo Mo)" -ForegroundColor Green
