from pathlib import Path
from zipfile import ZipFile, ZIP_STORED
import json

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / 'mobile_manifest.json').read_text(encoding='utf-8'))
target = root / '朱温_移动端美术.zip'
with ZipFile(target, 'w', compression=ZIP_STORED) as archive:
    for asset in manifest['assets']:
        archive.write(root / asset['path'], asset['path'])
    for name in ['mobile_manifest.json','manifest.json','ending_variants.json','additional_assets.json','README.md','结局与移动端核对.md','validation.json','mobile-preview.png']:
        archive.write(root / name, name)
print(str(target), target.stat().st_size)
