# Réglages communs à tous les scripts Halo V4

# Disque de travail : PAS C:. G: = Samsung 980 PRO (NVMe, le plus rapide). Change la lettre ici si besoin.
$Drive        = "G:"

# Chemins courts : Chromium a des chemins très longs, on évite les dossiers profonds
$SrcRoot      = "$Drive\src"
$DepotTools   = "$SrcRoot\depot_tools"
$ChromiumRoot = "$SrcRoot\chromium"
$Src          = "$ChromiumRoot\src"
$OutDir       = "out\Halo"

# Même version que l'ungoogled-chromium déjà dans vendor\chromium-tmp
$ChromiumVersion = "159.0.8154.58"

$HaloRoot = Split-Path $PSScriptRoot -Parent

# Tous les fichiers temporaires et caches des outils Google sur ce disque aussi (sinon ils iraient dans C:)
$CacheRoot = "$SrcRoot\.cache"
foreach ($d in "tmp", "vpython", "cipd", "git-cache") { New-Item -ItemType Directory -Force "$CacheRoot\$d" | Out-Null }
$env:TEMP = "$CacheRoot\tmp"
$env:TMP  = "$CacheRoot\tmp"
$env:VPYTHON_VIRTUALENV_ROOT = "$CacheRoot\vpython"
$env:CIPD_CACHE_DIR          = "$CacheRoot\cipd"
$env:GIT_CACHE_PATH          = "$CacheRoot\git-cache"
$env:DEPOT_TOOLS_METRICS     = "0"

# depot_tools doit passer AVANT tout le reste dans le PATH (il fournit son propre python)
$env:Path = "$DepotTools;" + $env:Path
# Utiliser le Visual Studio installé sur ce PC (et pas la toolchain interne de Google)
$env:DEPOT_TOOLS_WIN_TOOLCHAIN = "0"
