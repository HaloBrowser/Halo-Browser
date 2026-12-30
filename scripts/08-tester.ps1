# Halo - étape 8 : tests automatiques avant une release.
#   .\scripts\08-tester.ps1                       (teste la version compilée : out\Halo\chrome.exe)
#   .\scripts\08-tester.ps1 -Exe "<chemin>\chrome.exe"
#
# Lance Halo sur un profil de test neuf (G:\src\.cache\halo-tests), puis vérifie :
#   accueil, version et alerte de mise à jour, YouTube sans pub (vidéo directe et enchaînée),
#   protections vie privée, icônes Bouclier et Réglages épinglées, menu Extensions (vrais clics),
#   aucun plantage. ATTENTION : la souris bouge toute seule une seconde pendant le test du menu.
# Résultat : 0 si tout est OK, 1 sinon.
param(
  [string]$Exe = 'G:\src\chromium\src\out\Halo\chrome.exe',
  [int]$Port = 9340
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$HaloRoot = Split-Path $PSScriptRoot -Parent
$Profil = 'G:\src\.cache\halo-tests'
$Version = (Get-Content "$HaloRoot\config\halo-version.txt" -Raw).Trim()
$resultats = New-Object System.Collections.Generic.List[object]
function Add-Resultat($nom, $ok, $detail, $info = $false) { $resultats.Add([pscustomobject]@{ Test = $nom; OK = [bool]$ok; Info = [bool]$info; Detail = $detail }) }
function Get-TestProcess { @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*$Profil*" }) }
function Stop-TestHalo { Get-TestProcess | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -EA SilentlyContinue }; Start-Sleep 3 }

if (-not (Test-Path $Exe)) { throw "Halo introuvable : $Exe" }
$node = (Get-Command node -EA SilentlyContinue).Source
if (-not $node) { $node = 'G:\src\chromium\src\third_party\node\win\node.exe' }
Write-Host "Test de Halo $Version : $Exe" -ForegroundColor Cyan

Stop-TestHalo
Remove-Item $Profil -Recurse -Force -EA SilentlyContinue

# faux HaloMaj.exe à côté du dossier de Halo, pour le test « Mise à jour dans Halo » (retiré à la fin)
$fauxMaj = Join-Path (Split-Path (Split-Path $Exe)) 'HaloMaj.exe'
$fauxMajLog = Join-Path (Split-Path $fauxMaj) 'HaloMaj-test.txt'
Remove-Item $fauxMaj, $fauxMajLog -Force -EA SilentlyContinue
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:exe "/out:$fauxMaj" "$PSScriptRoot\tests\faux-HaloMaj.cs" | Out-Null
$env:HALO_FAUX_MAJ = $fauxMajLog
# test d'import : faux profil « Chrome » (tests\import-test), jamais les vraies données de ce PC
$env:HALO_IMPORT_TEST_DIR = "$PSScriptRoot\tests\import-test"
# Halo continue de se dessiner caché derrière d'autres fenêtres (couleurs mesurées sans le mettre devant)
Start-Process $Exe -ArgumentList "--user-data-dir=$Profil", "--remote-debugging-port=$Port", '--no-first-run', '--mute-audio',
  '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', 'about:blank'
Start-Sleep 8

# ---------- tests dans les pages ----------
Write-Host "Tests dans les pages (2 à 3 minutes)..."
$ErrorActionPreference = 'Continue'   # les avertissements de Node ne doivent pas arrêter le script
& $node "$PSScriptRoot\tests\halo-tests.mjs" $Port $Version 2>&1 | ForEach-Object {
  $l = "$_"
  if ($l -like 'RESULTAT|*') { $p = $l.Split('|', 4); Add-Resultat $p[1] ($p[2] -ne 'ECHEC') $p[3] ($p[2] -eq 'INFO') }
}

$ErrorActionPreference = 'Stop'

# ---------- barre d'outils et menu Extensions (UI Automation + vrai clic) ----------
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type -Namespace HaloTest -Name U -ReferencedAssemblies System.Drawing -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
[DllImport("user32.dll")] public static extern void mouse_event(int f, int x, int y, int d, int e);
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr h);
[DllImport("user32.dll")] public static extern bool GetCursorPos(out System.Drawing.Point p);
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern bool PrintWindow(System.IntPtr h, System.IntPtr hdc, uint f);
[DllImport("user32.dll")] public static extern bool GetWindowRect(System.IntPtr h, out RECT r);
[DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LASTINPUTINFO i);
public struct RECT { public int L, T, R, B; }
public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
'@
function Get-Mix([int]$a, [int]$b, [double]$t) {   # comme color_utils::AlphaBlend(b, a, t)
  $r = 0; foreach ($sh in 16, 8, 0) { $ca = ($a -shr $sh) -band 255; $cb = ($b -shr $sh) -band 255; $r = $r -bor ([int][math]::Round($cb * $t + $ca * (1 - $t)) -shl $sh) }; $r
}
function Get-Ecart([int]$a, [int]$b) { $m = 0; foreach ($sh in 16, 8, 0) { $m = [math]::Max($m, [math]::Abs((($a -shr $sh) -band 255) - (($b -shr $sh) -band 255))) }; $m }
$root = [Windows.Automation.AutomationElement]::RootElement
$win = $null
foreach ($id in (Get-TestProcess | Where-Object { $_.CommandLine -notlike '*--type=*' }).ProcessId) {
  $w = $root.FindFirst([Windows.Automation.TreeScope]::Children, (New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::ProcessIdProperty, [int]$id)))
  if ($w) { $win = $w; break }
}
if (-not $win) {
  Add-Resultat 'Fenêtre Halo' $false 'fenêtre introuvable (Halo a peut-être planté)'
} else {
  $btnCond = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::ControlTypeProperty, [Windows.Automation.ControlType]::Button)
  $btns = @($win.FindAll([Windows.Automation.TreeScope]::Descendants, $btnCond))
  $noms = @($btns | ForEach-Object { $_.Current.Name })
  $bouclier = [bool]($noms | Where-Object { $_ -like 'Boucliers Halo*' })
  $reglages = [bool]($noms | Where-Object { $_ -like 'Réglages Halo*' })
  Add-Resultat 'Icônes épinglées' ($bouclier -and $reglages) "Bouclier=$bouclier Réglages=$reglages"
  # ---------- la barre du haut suit le thème Halo (Patch 13) : couleur réelle à l'écran ----------
  [void][HaloTest.U]::SetProcessDPIAware()
  # thème -> @(clé envoyée, fond, accent) ; « perso » : thème sur mesure (fond = 7 % de l'accent sur #0b0b12)
  $themes = [ordered]@{ rouge = @('rouge', 0x14070a, 0xff2d55); clair = @('clair', 0xffffff, 0x5b5bd6)
    perso = @('c:ff8800:2266ff', (Get-Mix 0x0b0b12 0xff8800 0.07), 0xff8800); neon = @('neon', 0x0d0b1e, 0x7c5cff) }
  $rel = $btns | Where-Object { $_.Current.Name -eq 'Actualiser' } | Select-Object -First 1
  $hwnd = [IntPtr]$win.Current.NativeWindowHandle
  $okTheme = $true; $det = @()
  foreach ($th in $themes.Keys) {
    $ErrorActionPreference = 'Continue'; & $node "$PSScriptRoot\tests\set-theme.mjs" $Port $themes[$th][0] 2>$null | Out-Null; $ErrorActionPreference = 'Stop'
    Start-Sleep 2
    # image de la fenêtre de Halo (PrintWindow : même cachée, sans toucher à l'écran de l'utilisateur)
    $wr = New-Object HaloTest.U+RECT; [void][HaloTest.U]::GetWindowRect($hwnd, [ref]$wr)
    $full = New-Object System.Drawing.Bitmap ($wr.R - $wr.L), ($wr.B - $wr.T)
    $g = [System.Drawing.Graphics]::FromImage($full); $dc = $g.GetHdc(); [void][HaloTest.U]::PrintWindow($hwnd, $dc, 2); $g.ReleaseHdc($dc); $g.Dispose()
    $rr = $rel.Current.BoundingRectangle
    $y = [int]($rr.Y + $rr.Height / 2) - $wr.T; $x0 = [int]($rr.Right + 2) - $wr.L; $x1 = $wr.R - $wr.L - 300
    $compte = @{}; for ($i = $x0; $i -lt $x1; $i++) { $c = $full.GetPixel($i, $y).ToArgb() -band 0xFFFFFF; $compte[$c]++ }
    $full.Dispose()
    $mode = ($compte.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 1).Key
    $page = [int]$themes[$th][1]; $a1 = [int]$themes[$th][2]
    $attendus = @($page, (Get-Mix $page $a1 0.09))   # fond de la barre d'adresse ou de la barre d'outils
    $proche = [bool]($attendus | Where-Object { (Get-Ecart $_ $mode) -le 12 })
    $okTheme = $okTheme -and $proche; $det += ('{0}={1:x6}' -f $th, $mode)
  }
  Add-Resultat 'Barre du haut suit le thème' $okTheme ($det -join ' ')
  $ext = $btns | Where-Object { $_.Current.Name -match 'Extensions' } | Select-Object -First 1
  # vrais clics de souris : seulement si personne n'utilise le PC (sinon on gênerait l'utilisateur)
  $li = New-Object HaloTest.U+LASTINPUTINFO; $li.cbSize = 8; [void][HaloTest.U]::GetLastInputInfo([ref]$li)
  $inactif = ([Environment]::TickCount - $li.dwTime) / 1000
  if (-not $ext) { Add-Resultat 'Menu Extensions' $false 'bouton introuvable' }
  elseif ($inactif -lt 60) { Add-Resultat 'Menu Extensions' $true "sauté : le PC est utilisé (vrais clics de souris)" $true }
  else {
    $pidWin = $win.Current.ProcessId; $vivant = $true
    $old = New-Object System.Drawing.Point; [void][HaloTest.U]::GetCursorPos([ref]$old)
    foreach ($n in 1..3) {
      [void][HaloTest.U]::SetForegroundWindow([IntPtr]$win.Current.NativeWindowHandle); Start-Sleep -Milliseconds 400
      $r = $ext.Current.BoundingRectangle
      [void][HaloTest.U]::SetCursorPos([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)); Start-Sleep -Milliseconds 150
      [HaloTest.U]::mouse_event(2, 0, 0, 0, 0); Start-Sleep -Milliseconds 60; [HaloTest.U]::mouse_event(4, 0, 0, 0, 0)
      Start-Sleep 2
      if (-not (Get-Process -Id $pidWin -EA SilentlyContinue)) { $vivant = $false; break }
    }
    [void][HaloTest.U]::SetCursorPos($old.X, $old.Y)
    $menu = $win.FindFirst([Windows.Automation.TreeScope]::Descendants, (New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::NameProperty, 'Gérer les extensions')))
    Add-Resultat 'Menu Extensions' ($vivant -and $menu) "3 clics : Halo vivant=$vivant, menu ouvert=$([bool]$menu)"
  }
}

Stop-TestHalo

# ---------- YouTube ouvert comme 1re page au démarrage (même profil, Halo relancé) ----------
Start-Process $Exe -ArgumentList "--user-data-dir=$Profil", "--remote-debugging-port=$Port", '--no-first-run', '--mute-audio',
  '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', 'https://www.youtube.com/watch?v=TDuD9PG2N50'
$ErrorActionPreference = 'Continue'
& $node "$PSScriptRoot\tests\yt-demarrage.mjs" $Port 2>&1 | ForEach-Object {
  $l = "$_"
  if ($l -like 'RESULTAT|*') { $p = $l.Split('|', 4); Add-Resultat $p[1] ($p[2] -ne 'ECHEC') $p[3] ($p[2] -eq 'INFO') }
}
$ErrorActionPreference = 'Stop'
Stop-TestHalo

# ---------- navigation privée : le Bouclier doit y marcher aussi (coupé par erreur de 1.0.0 à 1.0.12) ----------
Start-Process $Exe -ArgumentList '--incognito', "--user-data-dir=$Profil", "--remote-debugging-port=$Port", '--no-first-run', '--mute-audio',
  '--window-position=-3000,0', '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', 'https://www.youtube.com/watch?v=kJQP7kiw5Fk'
$ErrorActionPreference = 'Continue'
& $node "$PSScriptRoot\tests\yt-demarrage.mjs" $Port "YouTube en navigation privée" 2>&1 | ForEach-Object {
  $l = "$_"
  if ($l -like 'RESULTAT|*') { $p = $l.Split('|', 4); Add-Resultat $p[1] ($p[2] -ne 'ECHEC') $p[3] ($p[2] -eq 'INFO') }
}
$ErrorActionPreference = 'Stop'
Stop-TestHalo

# ---------- Halo en anglais et en français (langue forcée, comme un Windows anglais / français) ----------
foreach ($lang in 'en', 'fr') {
  $l = if ($lang -eq 'en') { 'en-US' } else { 'fr' }
  Start-Process $Exe -ArgumentList "--user-data-dir=$Profil", "--remote-debugging-port=$Port", "--lang=$l", '--no-first-run', '--mute-audio',
    '--window-position=-3000,0', '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', 'about:blank'
  Start-Sleep 8
  $ErrorActionPreference = 'Continue'
  & $node "$PSScriptRoot\tests\langue.mjs" $Port $lang 2>&1 | ForEach-Object {
    $r = "$_"
    if ($r -like 'RESULTAT|*') { $p = $r.Split('|', 4); Add-Resultat $p[1] ($p[2] -ne 'ECHEC') $p[3] ($p[2] -eq 'INFO') }
  }
  $ErrorActionPreference = 'Stop'
  Stop-TestHalo
}

# ---------- clic sur un bouton dont l'ombre change (plantage STATUS_BREAKPOINT de Halo 1.0.0 à 1.0.11) ----------
Start-Process $Exe -ArgumentList "--user-data-dir=$Profil", "--remote-debugging-port=$Port", '--no-first-run', '--mute-audio',
  '--window-position=-3000,0', '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', 'about:blank'
Start-Sleep 7
$ErrorActionPreference = 'Continue'
& $node "$PSScriptRoot\tests\crash-bouton.mjs" $Port 2>&1 | ForEach-Object {
  $r = "$_"
  if ($r -like 'RESULTAT|*') { $p = $r.Split('|', 4); Add-Resultat $p[1] ($p[2] -ne 'ECHEC') $p[3] ($p[2] -eq 'INFO') }
}
$ErrorActionPreference = 'Stop'
Stop-TestHalo
$dmp = @(Get-ChildItem "$Profil\Crashpad\reports" -Filter *.dmp -EA SilentlyContinue)
Add-Resultat 'Aucun plantage' ($dmp.Count -eq 0) "$($dmp.Count) rapport(s) de plantage"
Remove-Item $fauxMaj, $fauxMajLog -Force -EA SilentlyContinue
Remove-Item $Profil -Recurse -Force -EA SilentlyContinue

# ---------- bilan ----------
Write-Host ""
foreach ($r in $resultats) {
  $c = if ($r.Info) { 'Yellow' } elseif ($r.OK) { 'Green' } else { 'Red' }
  $e = if ($r.Info) { '[INFO] ' } elseif ($r.OK) { '[OK]   ' } else { '[ÉCHEC]' }
  Write-Host ("{0} {1,-38} {2}" -f $e, $r.Test, $r.Detail) -ForegroundColor $c
}
$ko = @($resultats | Where-Object { -not $_.OK }).Count
Write-Host ""
if ($ko -eq 0 -and $resultats.Count -gt 0) { Write-Host "Tous les tests sont OK ($($resultats.Count))." -ForegroundColor Green; exit 0 }
Write-Host "$ko test(s) en échec sur $($resultats.Count) : ne pas publier." -ForegroundColor Red; exit 1
