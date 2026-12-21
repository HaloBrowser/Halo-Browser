# Halo V4 - étape 6 : Halo-setup.exe avec une vraie interface (bienvenue, progression, "Lancer Halo")
# + programme de mise à jour HaloMaj.exe (installateur\HaloMaj.cs, lancé par Halo quand il est ouvert)
# Compile installateur\HaloSetup.cs (WPF, compilateur .NET Framework présent sur tout Windows) puis
# colle à la fin l'installateur Chromium (out\Halo\mini_installer.exe, fait par 05-installateur.ps1).
# Résultat : un seul fichier, $Drive\Halo-installateur\Halo-setup.exe
# Aperçu des écrans sans rien installer : Halo-setup.exe --apercu=bienvenue|installation|fin|erreur

$ErrorActionPreference = "Stop"
. "$PSScriptRoot\env.ps1"
$out = "$Src\$OutDir"
$mini = "$out\mini_installer.exe"
if (-not (Test-Path $mini)) { throw "Lance d'abord 05-installateur.ps1 (out\Halo\mini_installer.exe manquant)" }

$fw = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
$csc = "$fw\csc.exe"
if (-not (Test-Path $csc)) { throw "Compilateur .NET Framework introuvable : $csc" }

# 1. Interface (version de Halo écrite dedans)
$work = "$CacheRoot\tmp\halo-setup-ui"
New-Item -ItemType Directory -Force $work | Out-Null
$version = (Get-Item "$out\chrome.exe").VersionInfo.ProductVersion
$cs = [IO.File]::ReadAllText("$HaloRoot\installateur\HaloSetup.cs").Replace("@@VERSION@@", $version)
$prefs = [IO.File]::ReadAllText("$HaloRoot\config\initial_preferences").Replace('"', '""')
$cs = $cs.Replace("@@PREFS@@", $prefs)
[IO.File]::WriteAllText("$work\HaloSetup.cs", $cs, (New-Object Text.UTF8Encoding($true)))
Copy-Item "$HaloRoot\installateur\HaloMaj.cs" "$work\HaloMaj.cs" -Force   # mise à jour (HaloMaj.exe)

# Nom, description et version dans Propriétés > Détails (les antivirus se méfient des programmes anonymes)
$haloVer = (Get-Content "$HaloRoot\config\halo-version.txt" -TotalCount 1).Trim()
function Write-Infos($file, $titre) {
  [IO.File]::WriteAllText($file, @"
using System.Reflection;
[assembly: AssemblyTitle("$titre")]
[assembly: AssemblyDescription("$titre")]
[assembly: AssemblyProduct("Halo")]
[assembly: AssemblyCompany("Halo (github.com/HaloBrowser)")]
[assembly: AssemblyCopyright("Halo - logiciel libre, github.com/HaloBrowser/Halo-Browser")]
[assembly: AssemblyVersion("$haloVer.0")]
[assembly: AssemblyFileVersion("$haloVer.0")]
[assembly: AssemblyInformationalVersion("$haloVer")]
"@, (New-Object Text.UTF8Encoding($true)))
}
Write-Infos "$work\InfosSetup.cs" "Halo - installation"
Write-Infos "$work\InfosMaj.cs" "Halo - mise a jour"

# HaloMaj.exe : petit programme à part (mise à jour lancée par Halo), rangé dans l'installateur
$maj = "$work\HaloMaj.exe"
& $csc /nologo /target:winexe /optimize+ /codepage:65001 /define:HALOMAJ "/out:$maj" "/win32icon:$HaloRoot\branding\icon.ico" `
  "/r:$fw\System.Web.Extensions.dll" "$work\HaloMaj.cs" "$work\InfosMaj.cs"
if ($LASTEXITCODE) { throw "La compilation de HaloMaj.exe a échoué" }

$ui = "$work\HaloSetupUI.exe"
& $csc /nologo /target:winexe /optimize+ /codepage:65001 "/out:$ui" "/win32icon:$HaloRoot\branding\icon.ico" "/resource:$maj,HaloMaj.exe" `
  "/r:$fw\WPF\PresentationFramework.dll" "/r:$fw\WPF\PresentationCore.dll" "/r:$fw\WPF\WindowsBase.dll" `
  "/r:$fw\System.Xaml.dll" "/r:$fw\System.Drawing.dll" "/r:$fw\System.Web.Extensions.dll" "$work\HaloSetup.cs" "$work\HaloMaj.cs" "$work\InfosSetup.cs"
if ($LASTEXITCODE) { throw "La compilation de l'interface a échoué" }

# 2. Un seul fichier : interface + installateur Chromium + (taille, "HALOPAY1")
$dist = "$Drive\Halo-installateur"
New-Item -ItemType Directory -Force $dist | Out-Null
$final = "$dist\Halo-setup.exe"
$o = [IO.File]::Create($final)
try {
  foreach ($f in $ui, $mini) { $i = [IO.File]::OpenRead($f); try { $i.CopyTo($o) } finally { $i.Dispose() } }
  $len = (Get-Item $mini).Length
  $o.Write([BitConverter]::GetBytes([long]$len), 0, 8)
  $o.Write([Text.Encoding]::ASCII.GetBytes("HALOPAY1"), 0, 8)
} finally { $o.Dispose() }
$mo = [math]::Round((Get-Item $final).Length / 1MB)
Write-Host "Interface d'installation prête : $final ($mo Mo, Halo $version)" -ForegroundColor Green
