# Halo - comparaison Chrome / Halo pour les vidéos (TikTok...).
# Ouvre Chrome (à gauche) et Halo (à droite) côte à côte, sur des profils neufs (sur G:, effacés à la fin),
# charge les mêmes sites en même temps, affiche un chrono sur chaque page et fabrique une image de résultats.
#
#   .\09-comparer.ps1                                   # sites par défaut
#   .\09-comparer.ps1 -Sites https://www.lemonde.fr     # tes sites
#   .\09-comparer.ps1 -Navigateur edge                  # Edge au lieu de Chrome
#
# Lance l'enregistrement de l'écran (Win + Alt + R, ou OBS) avant, puis ne touche à rien jusqu'à la fin.
# -Cache : fenêtres hors de l'écran (pour vérifier le script sans rien afficher).
param(
  [string[]]$Sites = @('https://www.marmiton.org', 'https://www.20min.ch/fr', 'https://www.leboncoin.fr', 'https://www.allocine.fr'),
  [ValidateSet('chrome', 'edge')][string]$Navigateur = 'chrome',
  [string]$Halo = "$env:LOCALAPPDATA\Halo\Application\chrome.exe",
  [string]$Sortie = 'G:\Halo-comparaison',
  [switch]$Cache
)
$ErrorActionPreference = 'Stop'
$autre = @{ chrome = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"; edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe" }[$Navigateur]
if (-not (Test-Path $autre)) { throw "$Navigateur introuvable ($autre)" }
if (-not (Test-Path $Halo)) { $Halo = 'G:\src\chromium\src\out\Halo\chrome.exe' }
if (-not (Test-Path $Halo)) { throw "Halo introuvable" }
$node = (Get-Command node -EA SilentlyContinue).Source
if (-not $node) { $node = 'G:\src\chromium\src\third_party\node\win\node.exe' }

$date = Get-Date -Format 'yyyy-MM-dd_HH-mm'
$dos = Join-Path $Sortie $date
$profils = Join-Path $Sortie 'profils-temporaires'
New-Item -ItemType Directory -Force $dos | Out-Null
Remove-Item $profils -Recurse -Force -EA SilentlyContinue

# deux moitiés de l'écran principal
Add-Type -AssemblyName System.Windows.Forms
$z = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$w = [int]($z.Width / 2); $h = $z.Height
$x0 = if ($Cache) { -2 * $z.Width } else { $z.X }
$commun = @('--no-first-run', '--no-default-browser-check', '--disable-sync', '--mute-audio', '--lang=fr',
  '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', "--window-size=$w,$h")
$pA = Start-Process $autre -PassThru -ArgumentList (@("--user-data-dir=$profils\$Navigateur", '--remote-debugging-port=9351', "--window-position=$x0,$($z.Y)") + $commun + 'about:blank')
$pH = Start-Process $Halo -PassThru -ArgumentList (@("--user-data-dir=$profils\halo", '--remote-debugging-port=9352', "--window-position=$($x0 + $w),$($z.Y)") + $commun + 'about:blank')

function Wait-Port($p) { foreach ($i in 1..60) { try { Invoke-RestMethod "http://127.0.0.1:$p/json/version" -TimeoutSec 2 | Out-Null; return } catch { Start-Sleep 1 } }; throw "port $p : navigateur pas prêt" }
try {
  Wait-Port 9351; Wait-Port 9352
  Write-Host 'Navigateurs prêts. Les boucliers de Halo démarrent...' -ForegroundColor Cyan
  Start-Sleep 8
  $img = $null
  & $node "$PSScriptRoot\tests\comparer.mjs" 9351 9352 $dos @Sites | ForEach-Object {
    if ($_ -like 'IMAGE|*') { $img = $_.Substring(6) } else { Write-Host $_ }
  }
} finally {
  # seulement les navigateurs lancés ici (profil temporaire dans la ligne de commande)
  foreach ($i in 1..10) {
    $reste = @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe' or Name='msedge.exe'" | Where-Object { $_.CommandLine -like "*$profils*" })
    if (-not $reste) { break }
    $reste | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -EA SilentlyContinue }
    Start-Sleep 1
  }
  Remove-Item $profils -Recurse -Force -EA SilentlyContinue
}
if ($img -and (Test-Path $img)) {
  Write-Host "`nImage des résultats : $img" -ForegroundColor Green
  if (-not $Cache) { Invoke-Item $img }
} else { Write-Host 'Pas d''image de résultats (voir les messages ci-dessus).' -ForegroundColor Yellow }
