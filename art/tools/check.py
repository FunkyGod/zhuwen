from pathlib import Path
from PIL import Image
import json

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / 'manifest.json').read_text(encoding='utf-8'))
mobile = json.loads((root / 'mobile_manifest.json').read_text(encoding='utf-8'))
done = [asset for asset in manifest['assets'] if asset['status'] == 'done']
assert len({asset['asset_id'] for asset in manifest['assets']}) == len(manifest['assets'])
assert len(mobile['assets']) == len(done)
for asset in done:
    with Image.open(root / asset['path']) as picture:
        assert 'x'.join(map(str, picture.size)) == asset['size'], asset['asset_id']
        picture.verify()
for asset in mobile['assets']:
    with Image.open(root / asset['path']) as picture:
        assert picture.size == (asset['width'], asset['height'])
        assert picture.width <= 720 and picture.height <= 1280
        picture.verify()
report = {'pngCount':len(done), 'mobileCount':len(mobile['assets']), 'remaining':len(manifest['assets'])-len(done), 'mobileBytes':mobile['totalBytes'], 'maximumMobileBytes':max(asset['bytes'] for asset in mobile['assets'])}
(root / 'validation.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(report)
