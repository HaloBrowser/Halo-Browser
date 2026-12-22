# Halo V4 - étape 3 : compiler Halo (Chromium + branding)
# 1re compilation : 2 à 6 h. Les suivantes : quelques minutes à 30 min.
# Peut être interrompu (Ctrl+C) et relancé : ça reprend où ça s'était arrêté.
# -Doux : en arrière-plan (priorité basse, la moitié des cœurs), pour pouvoir utiliser le PC pendant ce temps.
param([switch]$Doux)

$ErrorActionPreference = "Stop"
. "$PSScriptRoot\env.ps1"
Set-Location $Src

New-Item -ItemType Directory -Force $OutDir | Out-Null
Copy-Item "$HaloRoot\config\args.gn" "$OutDir\args.gn" -Force

Write-Host "Configuration (gn)..." -ForegroundColor Cyan
gn gen $OutDir
if ($LASTEXITCODE) { throw "gn gen a échoué : regarde le message au-dessus" }

$log = "$HaloRoot\build-log.txt"
Write-Host "Compilation... (journal : $log)" -ForegroundColor Cyan
$sw = [Diagnostics.Stopwatch]::StartNew()
$ErrorActionPreference = "Continue"   # les avertissements du compilateur ne doivent pas arrêter le script
$options = @()
if ($Doux) {
  (Get-Process -Id $PID).PriorityClass = 'Idle'   # les programmes lancés ensuite en héritent
  $options = '-local_jobs', [string][math]::Max(2, [int]([Environment]::ProcessorCount / 2))
}
autoninja -C $OutDir @options chrome 2>&1 | Tee-Object -FilePath $log
$code = $LASTEXITCODE
$sw.Stop()

if ($code) { Write-Host "`nÉchec après $([int]$sw.Elapsed.TotalMinutes) min. Les dernières lignes de $log disent pourquoi." -ForegroundColor Red; exit $code }
$ErrorActionPreference = "Stop"
& "$PSScriptRoot\04-extensions.ps1"
# Droit de lecture pour les bacs à sable de Chromium (service réseau…), comme le ferait un installateur :
# sans lui, sur un disque autre que C:, le service réseau plante au démarrage puis repart hors bac à sable.
$halo = "$Src\$OutDir"
icacls $halo /grant '*S-1-15-2-1:(OI)(CI)(RX)' '*S-1-15-2-2:(OI)(CI)(RX)' /Q | Out-Null
Get-ChildItem $halo -File | ForEach-Object { icacls $_.FullName /grant '*S-1-15-2-1:(RX)' '*S-1-15-2-2:(RX)' /Q | Out-Null }
foreach ($d in 'locales', 'halo_extensions') {
  if (Test-Path "$halo\$d") { icacls "$halo\$d" /grant '*S-1-15-2-1:(OI)(CI)(RX)' '*S-1-15-2-2:(OI)(CI)(RX)' /T /Q | Out-Null }
}

Write-Host "`nTerminé en $([int]$sw.Elapsed.TotalMinutes) min : $Src\$OutDir\chrome.exe" -ForegroundColor Green
Write-Host "Lance Halo avec : $HaloRoot\lancer-halo.cmd" -ForegroundColor Green
