# Halo V4 - étape 2 : transformer Chromium en "Halo" (nom, icônes, dossier de profil)
# À lancer après 01-telecharger.ps1 et avant 03-compiler.ps1.
# Relançable sans risque : chaque modif ne s'applique que si elle n'est pas déjà faite.

$ErrorActionPreference = "Stop"
. "$PSScriptRoot\env.ps1"
Set-Location $Src
[Environment]::CurrentDirectory = $Src   # les fonctions .NET ([IO.File]…) ne suivent pas Set-Location
Add-Type -AssemblyName System.Drawing

$Name    = "Halo"
$Company = "Elio"
$utf8    = New-Object System.Text.UTF8Encoding($false)   # sans BOM, comme les fichiers de Chromium
function Read-Utf8($p)      { [IO.File]::ReadAllText($p, $utf8) }
function Write-Utf8($p, $t) { [IO.File]::WriteAllText($p, $t, $utf8) }
function Update-File($p, [scriptblock]$change) {
  $old = Read-Utf8 $p; $new = & $change $old
  if ($new -ne $old) { Write-Utf8 $p $new; Write-Host "  modifié : $p" } else { Write-Host "  inchangé : $p" -ForegroundColor DarkGray }
}

# 1. BRANDING : nom du produit et de l'éditeur (propriétés de chrome.exe, installateur…)
Write-Host "Nom du produit..." -ForegroundColor Cyan
Update-File "chrome\app\theme\chromium\BRANDING" {
  param($t)
  $t = $t -replace '(?m)^COMPANY_FULLNAME=.*$', "COMPANY_FULLNAME=$Company"
  $t = $t -replace '(?m)^COMPANY_SHORTNAME=.*$', "COMPANY_SHORTNAME=$Company"
  $t = $t -replace '(?m)^PRODUCT_FULLNAME=.*$', "PRODUCT_FULLNAME=$Name"
  $t = $t -replace '(?m)^PRODUCT_SHORTNAME=.*$', "PRODUCT_SHORTNAME=$Name"
  $t = $t -replace '(?m)^PRODUCT_INSTALLER_FULLNAME=.*$', "PRODUCT_INSTALLER_FULLNAME=$Name Installer"
  $t = $t -replace '(?m)^PRODUCT_INSTALLER_SHORTNAME=.*$', "PRODUCT_INSTALLER_SHORTNAME=$Name Installer"
  $t -replace '(?m)^COPYRIGHT=.*$', "COPYRIGHT=Copyright $((Get-Date).Year) $Company. Based on Chromium (The Chromium Authors)."
}

# 2. Nom affiché dans l'interface (titre, menus, À propos, ~800 phrases) - toutes les langues
#    rebrand_strings.py recalcule aussi les empreintes des traductions (sinon elles se décrochent)
Write-Host "Textes de l'interface..." -ForegroundColor Cyan
$ErrorActionPreference = "Continue"
& "$Src\third_party\cpython3\host\bin\python3.exe" -I "$PSScriptRoot\rebrand_strings.py" $Src $Name
$ok = $LASTEXITCODE -eq 0
$ErrorActionPreference = "Stop"
if (-not $ok) { throw "rebrand_strings.py a échoué" }

# 3. Dossier du profil : %LOCALAPPDATA%\Halo\User Data (séparé d'un éventuel Chromium installé)
Write-Host "Dossier de profil..." -ForegroundColor Cyan
# (dans un .h depuis les versions récentes, dans un .cc avant)
$modes = "chrome\install_static\chromium_install_modes.h", "chrome\install_static\chromium_install_modes.cc" | Where-Object { Test-Path $_ } |
  Where-Object { (Read-Utf8 $_) -match 'kProductPathName\[\]' } | Select-Object -First 1
if (-not $modes) { throw "kProductPathName introuvable dans chrome\install_static" }
Update-File $modes {
  param($t) $t -replace 'kProductPathName\[\]\s*=\s*L"Chromium"', "kProductPathName[] = L`"$Name`""
}

# 4. Icônes : chrome.exe + tous les logos produit, à partir de l'icône de Halo
Write-Host "Icônes..." -ForegroundColor Cyan
Copy-Item "$HaloRoot\branding\icon.ico" "chrome\app\theme\chromium\win\chromium.ico" -Force
Write-Host "  remplacé : chrome\app\theme\chromium\win\chromium.ico"
$srcImg = [Drawing.Image]::FromFile("$HaloRoot\branding\icon.png")
try {
  Get-ChildItem "chrome\app\theme" -Recurse -Filter "product_logo*.png" |
    Where-Object { $_.FullName -match '\\chromium\\' } | ForEach-Object {
      $f = $_.FullName
      $old = [Drawing.Image]::FromFile($f); $w = $old.Width; $hgt = $old.Height; $old.Dispose()
      $bmp = New-Object Drawing.Bitmap $w, $hgt
      $g = [Drawing.Graphics]::FromImage($bmp)
      $g.InterpolationMode = "HighQualityBicubic"; $g.SmoothingMode = "HighQuality"; $g.PixelOffsetMode = "HighQuality"
      $g.Clear([Drawing.Color]::Transparent)
      # logos rectangulaires (logo + nom) : icône carrée à gauche, sans la déformer
      $side = [Math]::Min($w, $hgt)
      $g.DrawImage($srcImg, 0, [int](($hgt - $side) / 2), $side, $side); $g.Dispose()
      $bmp.Save($f, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
      Write-Host "  remplacé : $f ($w x $hgt)"
    }
} finally { $srcImg.Dispose() }

Write-Host "`nBranding Halo appliqué. Étape suivante : 03-compiler.ps1" -ForegroundColor Green
Write-Host "Pour tout annuler : cd $Src ; git checkout -- chrome" -ForegroundColor DarkGray
