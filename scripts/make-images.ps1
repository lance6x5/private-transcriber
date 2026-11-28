# Renders Hushscribe's PNG icons and the Open Graph image with System.Drawing
# (Windows PowerShell 5.1). Geometry matches public/mark.svg (64x64 grid).
#   powershell -ExecutionPolicy Bypass -File scripts/make-images.ps1
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$pub = Join-Path $root 'public'

function C([string]$hex) { [System.Drawing.ColorTranslator]::FromHtml($hex) }

function RoundRect([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = 2 * $r
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

function BgBrush([float]$x, [float]$y, [float]$w, [float]$h) {
  New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.RectangleF $x, $y, $w, $h), (C '#14b8a6'), (C '#0b4f4a'), 45
}

# Bubble + waveform + text lines in the 64-grid.
function DrawGlyph($g) {
  $b = New-Object System.Drawing.Drawing2D.GraphicsPath
  $b.AddArc(12, 13, 14, 14, 180, 90)
  $b.AddLine(19, 13, 45, 13)
  $b.AddArc(38, 13, 14, 14, 270, 90)
  $b.AddLine(52, 20, 52, 37)
  $b.AddArc(38, 30, 14, 14, 0, 90)
  $b.AddLine(45, 44, 29, 44)
  $b.AddLine(29, 44, 19.5, 52.5)
  $b.AddLine(19.5, 52.5, 19.5, 44)
  $b.AddArc(12, 30, 14, 14, 90, 90)
  $b.CloseFigure()
  $g.FillPath((New-Object System.Drawing.SolidBrush (C '#ffffff')), $b)
  $teal = New-Object System.Drawing.SolidBrush (C '#0f766e')
  $coral = New-Object System.Drawing.SolidBrush (C '#f26b55')
  $g.FillPath($teal, (RoundRect 17.7 24.5 3 8 1.5))
  $g.FillPath($coral, (RoundRect 22.7 21.5 3 14 1.5))
  $g.FillPath($teal, (RoundRect 27.7 25.5 3 6 1.5))
  $pen = New-Object System.Drawing.Pen (C '#0f766e'), 2.8
  $pen.StartCap = 'Round'; $pen.EndCap = 'Round'
  $g.DrawLine($pen, 34.5, 23.5, 45.5, 23.5)
  $g.DrawLine($pen, 34.5, 28.5, 45.5, 28.5)
  $g.DrawLine($pen, 34.5, 33.5, 41.5, 33.5)
}

function NewCanvas([int]$w, [int]$h) {
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.TextRenderingHint = 'AntiAliasGridFit'
  return @($bmp, $g)
}

function Icon([int]$size, [string]$file, [bool]$fullBleed, [float]$glyphScale) {
  $bmp, $g = NewCanvas $size $size
  $s = $size / 64.0
  $g.ScaleTransform($s, $s)
  if ($fullBleed) { $g.FillRectangle((BgBrush 0 0 64 64), 0, 0, 64, 64) }
  else { $g.FillPath((BgBrush 0 0 64 64), (RoundRect 0 0 64 64 14)) }
  $g.TranslateTransform(32, 33)
  $g.ScaleTransform($glyphScale, $glyphScale)
  $g.TranslateTransform(-32, -33)
  DrawGlyph $g
  $bmp.Save((Join-Path $pub $file), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

Icon 192 'icon-192.png' $false 1.0
Icon 512 'icon-512.png' $false 1.0
Icon 512 'icon-maskable-512.png' $true 0.72
Icon 180 'apple-touch-icon.png' $true 0.85

# Open Graph image 1200x630
$bmp, $g = NewCanvas 1200 630
$bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.Rectangle 0, 0, 1200, 630), (C '#0b1516'), (C '#123f3b'), 30
$g.FillRectangle($bg, 0, 0, 1200, 630)
$state = $g.Save()
$g.TranslateTransform(80, 95)
$g.ScaleTransform(2.4, 2.4)
$g.FillPath((BgBrush 0 0 64 64), (RoundRect 0 0 64 64 14))
DrawGlyph $g
$g.Restore($state)
$white = New-Object System.Drawing.SolidBrush (C '#e3f2f0')
$mint = New-Object System.Drawing.SolidBrush (C '#5eead4')
$soft = New-Object System.Drawing.SolidBrush (C '#9fbdb9')
$fBrand = New-Object System.Drawing.Font 'Segoe UI', 64, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$fTitle = New-Object System.Drawing.Font 'Segoe UI', 58, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$fSub = New-Object System.Drawing.Font 'Segoe UI', 34, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$g.DrawString('Hush', $fBrand, $mint, 260, 118)
$w = $g.MeasureString('Hush', $fBrand).Width
$g.DrawString('scribe', $fBrand, $white, 260 + $w - 30, 118)
$g.DrawString('Free private transcription', $fTitle, $white, 80, 300)
$g.DrawString('Audio to text in your browser. No upload, works offline.', $fSub, $soft, 82, 385)
$g.DrawString('Open-source Whisper  |  WebGPU or WASM  |  TXT, Markdown, SRT, VTT', $fSub, $soft, 82, 440)
$g.DrawString('lance6x5.github.io/private-transcriber', $fSub, $mint, 82, 530)
$bmp.Save((Join-Path $pub 'og-image.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()

