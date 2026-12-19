# Halo V4 - étape 4 : installe les extensions intégrées et les réglages par défaut à côté de chrome.exe
# (rapide, pas de compilation : à relancer après chaque modif de haloV4\extensions)

$ErrorActionPreference = "Stop"
. "$PSScriptRoot\env.ps1"
$out = "$Src\$OutDir"
$dst = "$out\halo_extensions"

if (Test-Path $dst) { Remove-Item $dst -Recurse -Force }
New-Item -ItemType Directory -Force $dst | Out-Null

# halo-core (accueil, réglages, raccourcis…) et Boucliers Halo : chargés comme composants internes par chrome.exe
Copy-Item "$HaloRoot\extensions\*" $dst -Recurse -Force

# Numéro de version de Halo (config\halo-version.txt), lu par l'accueil et les Réglages
#   (alerte « Nouvelle version disponible »). À changer à chaque nouvelle Release.
$haloVersion = (Get-Content "$HaloRoot\config\halo-version.txt" -Raw).Trim()
if ($haloVersion -notmatch '^\d+\.\d+\.\d+$') { throw "config\halo-version.txt : version invalide ($haloVersion)" }
[IO.File]::WriteAllText("$dst\halo-core\version.js", "export const HALO_VERSION = `"$haloVersion`";`n", (New-Object Text.UTF8Encoding $false))

# Boucliers Halo (bouclier en haut à droite) : fabriqué à partir d'uBlock Origin Lite
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = "$Src\third_party\node\win\node.exe" }
& $node "$PSScriptRoot\make-boucliers.mjs" "$HaloRoot\vendor\ubol" "$dst\halo-boucliers" "$HaloRoot\branding\toolbar" "$HaloRoot\config\keys\ids.json" "$HaloRoot\boucliers"
if ($LASTEXITCODE) { throw "make-boucliers a échoué" }

Copy-Item "$HaloRoot\config\initial_preferences" "$out\initial_preferences" -Force

Write-Host "Extensions intégrées installées dans $dst :" -ForegroundColor Green
Get-ChildItem $dst -Directory | ForEach-Object { "  - " + $_.Name }
