param([string]$Output='proof',[string[]]$Names,[int]$Columns=3,[int]$W=324,[int]$H=486)
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
Add-Type -AssemblyName System.Drawing
$b=[Drawing.Bitmap]::new($W*$Columns,$H*[math]::Ceiling($Names.Count/$Columns))
$g=[Drawing.Graphics]::FromImage($b)
$g.InterpolationMode='HighQualityBicubic'
$g.Clear([Drawing.Color]::FromArgb(27,25,22))
for($i=0;$i -lt $Names.Count;$i++){
 $name=$Names[$i]
 $path=if($name.EndsWith('.png')){$name}else{"sheets/$name.png"}
 $im=[Drawing.Bitmap]::new((Resolve-Path $path).Path)
 $f=[math]::Min(($W-4)/$im.Width,($H-4)/$im.Height)
 $dx=$W*($i%$Columns)+($W-$f*$im.Width)/2
 $dy=$H*[math]::Floor($i/$Columns)+($H-$f*$im.Height)/2
 $g.DrawImage($im,[Drawing.Rectangle]::new($dx,$dy,$f*$im.Width,$f*$im.Height))
 $im.Dispose()
}
$b.Save("$pwd/$Output.png",[Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$b.Dispose()