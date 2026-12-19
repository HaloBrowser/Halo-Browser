# Halo - publie le code source ET la Release sur GitHub, en une commande.
#
#   .\scripts\07-publier-github.ps1 -Version 1.0.1             (publie)
#   .\scripts\07-publier-github.ps1 -Version 1.0.1 -Simulation  (prépare tout, ne publie rien)
#
# Ce que fait le script :
#   1. rassemble le code source (sans clés privées, sans téléchargements, sans journaux)
#      et vérifie qu'aucune donnée personnelle ne s'y trouve ;
#   2. met à jour le dépôt GitHub (un commit "Halo <version>") ;
#   3. crée la Release v<version> avec Halo-setup.exe, le .zip du code source et la patch note.
#
# Il faut : git (installé) et GitHub CLI, connecté au compte qui gère le dépôt :
#   winget install --id GitHub.cli
#   gh auth login
param(
  [Parameter(Mandatory = $true)][string]$Version,
  [switch]$Simulation,
  [string]$Depot = 'HaloBrowser/Halo-Browser',
  [string]$Sortie = 'G:\Halo-installateur'
)
$ErrorActionPreference = 'Stop'
$HaloRoot = Split-Path $PSScriptRoot -Parent
$Travail = 'G:\src\.cache\tmp\publication'
$Tag = "v$Version"
$Setup = Join-Path $Sortie 'Halo-setup.exe'
$Zip = Join-Path $Sortie 'halo-browser-source.zip'
$Notes = Join-Path $Sortie "NOTES-v$Version.md"
$SevenZip = 'G:\src\chromium\src\third_party\lzma_sdk\bin\host_platform\7za.exe'
function Etape($t) { Write-Host "`n== $t" -ForegroundColor Cyan }
function Stop-Publication($t) { Write-Host "`nARRÊT : $t" -ForegroundColor Red; exit 1 }

Etape "Vérifications"
if ($Version -notmatch '^\d+\.\d+\.\d+$') { Stop-Publication "version attendue comme 1.0.1" }
foreach ($f in $Setup, $Notes) { if (-not (Test-Path $f)) { Stop-Publication "fichier introuvable : $f" } }
if (-not (Get-Command git -EA SilentlyContinue)) { Stop-Publication "git n'est pas installé" }
$gh = Get-Command gh -EA SilentlyContinue
if (-not $gh) {
  if ($Simulation) { Write-Host "GitHub CLI absent (installe-le avant la vraie publication : winget install --id GitHub.cli)" -ForegroundColor Yellow }
  else { Stop-Publication "GitHub CLI n'est pas installé. Lance : winget install --id GitHub.cli   puis : gh auth login" }
} else {
  gh auth status *> $null
  if ($LASTEXITCODE -ne 0) {
    if ($Simulation) { Write-Host "GitHub CLI pas connecté (lance gh auth login avant la vraie publication)" -ForegroundColor Yellow }
    else { Stop-Publication "GitHub CLI n'est pas connecté. Lance : gh auth login" }
  }
}
$cfgVer = (Get-Content (Join-Path $HaloRoot 'config\halo-version.txt') -Raw).Trim()
if ($cfgVer -ne $Version) { Stop-Publication "config\halo-version.txt dit $cfgVer mais tu publies $Version : mets-le à jour puis recompile (sinon l'alerte de mise à jour se trompe)" }
$setupVer = (Get-Item 'G:\src\chromium\src\out\Halo\chrome.exe').VersionInfo.ProductVersion
Write-Host "Halo $Version  ->  Chromium $setupVer, dépôt $Depot"

Etape "Récupération du dépôt GitHub"
Remove-Item $Travail -Recurse -Force -EA SilentlyContinue
git clone -q "https://github.com/$Depot.git" "$Travail\depot"
if ($LASTEXITCODE) { Stop-Publication "impossible de récupérer le dépôt" }
$dossier = "$Travail\depot"  # (≠ $Depot : PowerShell ignore la casse)
git -C $dossier tag --list $Tag | ForEach-Object { if ($_) { Stop-Publication "la version $Tag existe déjà sur GitHub" } }

Etape "Assemblage du code source"
# on vide le dépôt (sauf .git) puis on y remet la version actuelle
Get-ChildItem $dossier -Force | Where-Object Name -ne '.git' | Remove-Item -Recurse -Force
foreach ($d in 'boucliers', 'branding', 'config', 'extensions', 'installateur', 'scripts') {
  Copy-Item (Join-Path $HaloRoot $d) (Join-Path $dossier $d) -Recurse
}
New-Item -ItemType Directory -Force "$dossier\vendor" | Out-Null
Copy-Item "$HaloRoot\vendor\ubol" "$dossier\vendor\ubol" -Recurse
Copy-Item "$HaloRoot\lancer-halo.cmd" $dossier
Get-ChildItem "$HaloRoot\github" -Force | Copy-Item -Destination $dossier -Force

Etape "Contrôles de sécurité"
Get-ChildItem $dossier -Recurse -Force -Include *.pem | Remove-Item -Force
$pem = @(Get-ChildItem $dossier -Recurse -Force -Include *.pem, *.key, *.pfx)
if ($pem.Count) { Stop-Publication "clé privée trouvée : $($pem[0].FullName)" }
$motif = [regex]::Escape($env:USERNAME) + '|' + [regex]::Escape($env:USERPROFILE)
$perso = @(Get-ChildItem $dossier -Recurse -File -Force | Where-Object FullName -notlike '*\.git\*' |
  Select-String -Pattern $motif -List -EA SilentlyContinue)
if ($perso.Count) { Stop-Publication "données personnelles trouvées dans : $($perso[0].Path)" }
$gros = @(Get-ChildItem $dossier -Recurse -File -Force | Where-Object { $_.Length -gt 50MB -and $_.FullName -notlike '*\.git\*' })
if ($gros.Count) { Stop-Publication "fichier trop gros pour le dépôt : $($gros[0].FullName)" }
Write-Host "Aucune clé privée, aucune donnée personnelle, aucun fichier trop gros."

Etape "Archive .zip du code source (identique au dépôt)"
$zipDir = "$Travail\zip\halo-browser"
New-Item -ItemType Directory -Force $zipDir | Out-Null
Get-ChildItem $dossier -Force | Where-Object Name -ne '.git' | Copy-Item -Destination $zipDir -Recurse
Remove-Item $Zip -Force -EA SilentlyContinue
Push-Location "$Travail\zip"; & $SevenZip a -tzip -mx=7 $Zip 'halo-browser' | Out-Null; Pop-Location
Write-Host ("{0} ({1} Mo)" -f $Zip, [math]::Round((Get-Item $Zip).Length / 1MB, 1))

Etape "Commit"
if ($gh -and -not $Simulation) {
  # identité du commit : le compte GitHub connecté, avec son adresse « noreply » (pas ton e-mail)
  $moi = gh api user | ConvertFrom-Json
  git -C $dossier config user.name $moi.login
  git -C $dossier config user.email "$($moi.id)+$($moi.login)@users.noreply.github.com"
} else {
  git -C $dossier config user.name 'Halo (simulation)'
  git -C $dossier config user.email 'simulation@invalid'
}
git -C $dossier add -A
git -C $dossier -c core.safecrlf=false commit -q -m "Halo $Version"
if ($LASTEXITCODE) { Write-Host "Rien de nouveau dans le code source." -ForegroundColor Yellow }
git -C $dossier --no-pager show --stat --format='%s' HEAD | Select-Object -Last 1

if ($Simulation) {
  Etape "SIMULATION : rien n'a été publié"
  Write-Host "Dépôt préparé dans : $dossier"
  Write-Host "Release prévue      : $Tag « Halo $Version »"
  Write-Host "Fichiers joints     : $Setup, $Zip"
  Write-Host "Description         : $Notes"
  exit 0
}

Etape "Envoi du code source sur GitHub"
git -C $dossier push -q origin HEAD
if ($LASTEXITCODE) { Stop-Publication "l'envoi du code a échoué" }

Etape "Création de la Release $Tag"
gh release create $Tag $Setup $Zip --repo $Depot --title "Halo $Version" --notes-file $Notes --target main
if ($LASTEXITCODE) { Stop-Publication "la création de la Release a échoué" }
Write-Host "`nPublié : https://github.com/$Depot/releases/tag/$Tag" -ForegroundColor Green
