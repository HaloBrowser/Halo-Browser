# Halo V4 - étape 1 : télécharger depot_tools + le code source de Chromium
# Terminal normal (pas admin). Environ 30-60 Go téléchargés, ~100 Go sur le disque.
# Durée : 1 à 3 h selon la connexion. Peut être relancé s'il est interrompu.

$ErrorActionPreference = "Stop"
. "$PSScriptRoot\env.ps1"

# 1. depot_tools (les outils de Google : gclient, gn, autoninja...)
if (-not (Test-Path "$DepotTools\.git")) {
  New-Item -ItemType Directory -Force $SrcRoot | Out-Null
  git clone https://chromium.googlesource.com/chromium/tools/depot_tools.git $DepotTools
}
Write-Host "Initialisation de depot_tools..." -ForegroundColor Cyan
gclient --version | Out-Null

# Réglages git recommandés par Chromium sous Windows
git config --global core.autocrlf false
git config --global core.filemode false
git config --global core.preloadindex true
git config --global core.fscache true
git config --global branch.autosetuprebase always

# 2. Code source de Chromium, figé sur la version stable choisie (sans historique = bien plus léger)
New-Item -ItemType Directory -Force $ChromiumRoot | Out-Null
Set-Location $ChromiumRoot
@"
solutions = [
  {
    "name": "src",
    "url": "https://chromium.googlesource.com/chromium/src.git@refs/tags/$ChromiumVersion",
    "managed": False,
    "custom_deps": {},
    "custom_vars": { "checkout_pgo_profiles": False },
  },
]
target_os = ["win"]
"@ | Set-Content -Encoding ascii .gclient

Write-Host "Téléchargement de Chromium $ChromiumVersion (long)..." -ForegroundColor Cyan
gclient sync --no-history --nohooks
if ($LASTEXITCODE) { throw "gclient sync a échoué (relance le script, il reprend)" }

Write-Host "Hooks (toolchain, fichiers générés)..." -ForegroundColor Cyan
gclient runhooks
if ($LASTEXITCODE) { throw "gclient runhooks a échoué" }

Write-Host "`nCode source prêt dans $ChromiumRoot\src. Étape suivante : 02-branding.ps1" -ForegroundColor Green
