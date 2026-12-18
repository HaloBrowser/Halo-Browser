# Halo V4 - dessine les icônes de la barre d'outils (bouclier, réglages) aux couleurs de Halo
# Usage : make-icons.ps1 <dossier de sortie>
param([Parameter(Mandatory)] [string]$Out)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $Out | Out-Null

$A1 = [Drawing.Color]::FromArgb(255, 124, 92, 255)   # violet Halo
$A2 = [Drawing.Color]::FromArgb(255, 0, 229, 255)    # cyan Halo
$OFF1 = [Drawing.Color]::FromArgb(255, 120, 120, 135)
$OFF2 = [Drawing.Color]::FromArgb(255, 80, 80, 92)

function New-Canvas($s) {
  $b = New-Object Drawing.Bitmap $s, $s
  $g = [Drawing.Graphics]::FromImage($b)
  $g.SmoothingMode = "AntiAlias"; $g.PixelOffsetMode = "HighQuality"; $g.Clear([Drawing.Color]::Transparent)
  return $b, $g
}

# Bouclier : forme pleine en dégradé + coche blanche (comme l'icône "shield" de Halo 1.3.3)
function Save-Shield($s, $c1, $c2, $file) {
  $b, $g = New-Canvas $s
  $k = $s / 24.0
  $p = New-Object Drawing.Drawing2D.GraphicsPath
  # M12 2 L20 5 V11 C20 16 16.5 20 12 22 C7.5 20 4 16 4 11 V5 Z
  $p.AddLine(12*$k, 2*$k, 20*$k, 5*$k)
  $p.AddLine(20*$k, 5*$k, 20*$k, 11*$k)
  $p.AddBezier(20*$k, 11*$k, 20*$k, 16*$k, 16.5*$k, 20*$k, 12*$k, 22*$k)
  $p.AddBezier(12*$k, 22*$k, 7.5*$k, 20*$k, 4*$k, 16*$k, 4*$k, 11*$k)
  $p.AddLine(4*$k, 11*$k, 4*$k, 5*$k)
  $p.CloseFigure()
  $br = New-Object Drawing.Drawing2D.LinearGradientBrush ([Drawing.PointF]::new(4*$k, 2*$k)), ([Drawing.PointF]::new(20*$k, 22*$k)), $c1, $c2
  $g.FillPath($br, $p)
  $pen = New-Object Drawing.Pen ([Drawing.Color]::White), ([Math]::Max(1.6, 2.2*$k))
  $pen.StartCap = "Round"; $pen.EndCap = "Round"; $pen.LineJoin = "Round"
  $g.DrawLines($pen, [Drawing.PointF[]]@([Drawing.PointF]::new(8.5*$k, 12*$k), [Drawing.PointF]::new(11*$k, 14.5*$k), [Drawing.PointF]::new(15.5*$k, 9.5*$k)))
  $g.Dispose(); $b.Save($file, [Drawing.Imaging.ImageFormat]::Png); $b.Dispose()
}

# Réglages : icône "sliders" de Halo 1.3.3 (3 curseurs), traits clairs
function Save-Sliders($s, $file) {
  $b, $g = New-Canvas $s
  $k = $s / 24.0
  $col = [Drawing.Color]::FromArgb(255, 232, 230, 255)
  $pen = New-Object Drawing.Pen $col, ([Math]::Max(1.5, 2*$k)); $pen.StartCap = "Round"; $pen.EndCap = "Round"
  foreach ($row in @(@(6, 15), @(12, 8), @(18, 13))) {
    $y = $row[0] * $k; $x = $row[1] * $k
    $g.DrawLine($pen, 4*$k, $y, 20*$k, $y)
    $g.FillEllipse((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(255, 30, 22, 62))), $x - 2.6*$k, $y - 2.6*$k, 5.2*$k, 5.2*$k)
    $g.DrawEllipse($pen, $x - 2.6*$k, $y - 2.6*$k, 5.2*$k, 5.2*$k)
  }
  $g.Dispose(); $b.Save($file, [Drawing.Imaging.ImageFormat]::Png); $b.Dispose()
}

foreach ($s in 16, 32, 64, 128, 512) {
  Save-Shield $s $A1 $A2 "$Out\shield_$s.png"
  Save-Shield $s $OFF1 $OFF2 "$Out\shield_$($s)_off.png"
}
foreach ($s in 16, 32, 64, 128) { Save-Sliders $s "$Out\sliders_$s.png" }
Write-Host "Icônes générées dans $Out"
