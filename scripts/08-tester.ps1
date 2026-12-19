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
Start-Process $Exe -ArgumentList "--user-data-dir=$Profil", "--remote-debugging-port=$Port", '--no-first-run', '--mute-audio', 'about:blank'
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
'@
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
  $ext = $btns | Where-Object { $_.Current.Name -match 'Extensions' } | Select-Object -First 1
  if (-not $ext) { Add-Resultat 'Menu Extensions' $false 'bouton introuvable' }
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
$dmp = @(Get-ChildItem "$Profil\Crashpad\reports" -Filter *.dmp -EA SilentlyContinue)
Add-Resultat 'Aucun plantage' ($dmp.Count -eq 0) "$($dmp.Count) rapport(s) de plantage"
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
