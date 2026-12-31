$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
Set-Location (Split-Path $root -Parent)
$recipes=Get-ChildItem "$root/prompts/batch2*.json" | Sort-Object LastWriteTime
foreach($recipe in $recipes){
 $batch=Get-Content $recipe.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
 if(!(Test-Path "$root/sheets/$($batch.name).png")){continue}
 if(Test-Path "$root/sheets/$($batch.name)_clean.png"){continue}
 if($batch.name -like 'batch2_pose_*'){
  $batch | Add-Member -NotePropertyName fit -NotePropertyValue paper -Force
  [IO.File]::WriteAllText($recipe.FullName,($batch | ConvertTo-Json -Depth 32),[Text.UTF8Encoding]::new($false))
 }
 & "$root/tools/split.ps1" -Batch $batch.name
}
Set-Location (Split-Path $root -Parent)
node "$root/tools/index.cjs"
python "$root/tools/mobile.py"
python "$root/tools/check.py"
