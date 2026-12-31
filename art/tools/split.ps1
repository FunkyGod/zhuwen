param([string]$Batch, [switch]$Preview)
$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot/.."
Add-Type -AssemblyName System.Drawing
$a = (Get-Content ../src/data/art_assets.json -Raw -Encoding UTF8 | ConvertFrom-Json).assets
if(Test-Path additional_assets.json){ $additional = Get-Content additional_assets.json -Raw -Encoding UTF8 | ConvertFrom-Json; $a = @($a) + @($additional) }
$j = Get-Content "prompts/$Batch.json" -Raw -Encoding UTF8 | ConvertFrom-Json
$im = [Drawing.Bitmap]::new((Resolve-Path "sheets/$Batch.png").Path)
function Save-Region($source,$x,$y,$w,$h,[int]$width,[int]$height,$out) {
 $canvas=[Drawing.Bitmap]::new([int]$width,[int]$height)
 $g=[Drawing.Graphics]::FromImage($canvas)
 $g.InterpolationMode='HighQualityBicubic'
 $g.PixelOffsetMode='HighQuality'
 $dx=$dy=0
 if(!$Preview -and $j.fit -in @('white','paper')){
  if($j.fit -eq 'white'){$g.Clear([Drawing.Color]::White)}else{$g.Clear([Drawing.Color]::FromArgb(231,217,188))}
  $f=0.91*[math]::Min($width/$w,$height/$h)
  $dx=($width-$f*$w)/2
  $dy=($height-$f*$h)/2
  $width=$w*$f
  $height=$h*$f
 }elseif(!$Preview -and $j.fit -eq 'scroll'){
  $height=[int]($width*$h/$w)
  $bg=[Drawing.Bitmap]::new((Resolve-Path 'assets/UI/UI-ui_share_card_base.png').Path)
  $g.DrawImage($bg,[Drawing.Rectangle]::new(0,0,$width,$canvas.Height),100,350,1040,700,[Drawing.GraphicsUnit]::Pixel)
  $bg.Dispose()
 }
 $g.DrawImage($source,[Drawing.Rectangle]::new($dx,$dy,$width,$height),$x,$y,$w,$h,[Drawing.GraphicsUnit]::Pixel)
 if(!$Preview -and $j.fit -eq 'scroll'){
  $g.SmoothingMode='AntiAlias'
  $color=[Drawing.Color]::FromArgb(231,217,188)
  $fade=[Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Point]::new(0,$height-115),[Drawing.Point]::new(0,$height+65),[Drawing.Color]::FromArgb(0,$color),$color)
  $g.FillRectangle($fade,0,$height-114,$width,178)
  $fade.Dispose()
  $fade=[Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Point]::new(0,$height+63),[Drawing.Point]::new(0,$height+150),$color,[Drawing.Color]::FromArgb(0,$color))
  $g.FillRectangle($fade,0,$height+64,$width,85)
  $fade.Dispose()
  $gold=[Drawing.Pen]::new([Drawing.Color]::FromArgb(176,138,74),3)
  $red=[Drawing.Pen]::new([Drawing.Color]::FromArgb(166,43,31),6)
  $g.DrawArc($gold,87,872,151,151,-90,360)
  $g.DrawLine($gold,87,1083,665,1083)
  $g.DrawRectangle($red,583,1143,76,76)
  $gold.Dispose()
  $red.Dispose()
 }
 $canvas.Save((Join-Path $pwd $out),[Drawing.Imaging.ImageFormat]::Png)
 $g.Dispose()
 $canvas.Dispose()
}
"$Batch $($im.Width)x$($im.Height)"
if($Preview){
 Save-Region $im 0 0 $im.Width $im.Height 480 ([int](480*$im.Height/$im.Width)) "sheets/$Batch.preview.png"
} else {
 if($j.fit -eq 'white'){
 Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Drawing;
public class Paper {
 public static void Clean(Bitmap b){
 for(int y=0;y<b.Height;y++)for(int x=0;x<b.Width;x++){
 Color c=b.GetPixel(x,y);
 double f=Math.Max(0,Math.Min(1,(c.B-134)/45.0))*Math.Max(0,Math.Min(1,(c.G-165)/33.0));
 if(f>0)b.SetPixel(x,y,Color.FromArgb((int)(c.R+(255-c.R)*f),(int)(c.G+(255-c.G)*f),(int)(c.B+(255-c.B)*f)));
 }
 }
}
"@
 [Paper]::Clean($im)
 }
 $n=$j.ids.Count
 $cols=$j.cols
 $rows=$n/$cols
 for($i=0;$i -lt $n;$i++){
  if($j.skip -contains $j.ids[$i]){continue}
  $entry=$a[$j.ids[$i]]
  $folder="assets/"+$entry.category
  New-Item -ItemType Directory $folder -Force | Out-Null
  $w,$h=$entry.size.Split('x')
  $c=$i%$cols
  $r=[int][math]::Floor($i/$cols)
  $sx=$im.Width/$cols
  $sy=$im.Height/$rows
  $x=$c*$sx
  $y=$r*$sy
  if($j.x){$x=$j.x[$c]; $sx=$j.x[$c+1]-$x}
  if($j.y){$y=$j.y[$r]; $sy=$j.y[$r+1]-$y}
  $pad=if($null -eq $j.pad){4}else{$j.pad}
  $x+=$pad
  $y+=$pad
  $sx-=2*$pad
  $sy-=2*$pad
  if(!$j.fit){
    $f=[math]::Min($sx/$w,$sy/$h)
    $x+=($sx-$f*$w)/2
    if($j.anchor -ne 'top'){$y+=($sy-$f*$h)/2}
    $sx=$f*$w
    $sy=$f*$h
  }
  Save-Region $im ([int]$x) ([int]$y) ([int]$sx) ([int]$sy) $w $h "$folder/$($entry.asset_id).png"
 }
}
$im.Dispose()



