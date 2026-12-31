"""把 367 张素材打包成若干张雪碧图，并生成 atlas.json 清单。

输出：
  publish/xhs-atlas/assets/atlas-XX.webp
  publish/xhs-atlas/atlas.json  { sheets:[{file,w,h}], items:{id:{sheet,x,y,w,h,path}} }
"""
from PIL import Image
import glob, json, os

SHEET = 2048
PAD = 2
SRC = 'publish/xhs/assets'
OUT = 'publish/xhs-atlas'

files = sorted(glob.glob(SRC + '/**/*.webp', recursive=True))
items = []
for f in files:
    w, h = Image.open(f).size
    rel = os.path.relpath(f, SRC).replace('\\', '/')
    aid = os.path.splitext(os.path.basename(rel))[0]
    items.append({'id': aid, 'path': 'assets/' + rel, 'file': f, 'w': w, 'h': h})

items.sort(key=lambda it: (-it['h'] * it['w'], -it['h']))

class Sheet:
    def __init__(self, i):
        self.i = i
        self.free = [(0, 0, SHEET, SHEET)]
    def insert(self, w, h):
        best = None
        for idx, (x, y, fw, fh) in enumerate(self.free):
            if fw >= w + PAD and fh >= h + PAD:
                short = min(fw - w, fh - h)
                long_ = max(fw - w, fh - h)
                score = (short, long_, y, x)
                if best is None or score < best[0]:
                    best = (score, idx, x, y)
        if not best:
            return None
        _, idx, x, y = best
        x0, y0, fw, fh = self.free.pop(idx)
        w2, h2 = w + PAD, h + PAD
        if fw - w2 > 0:
            self.free.append((x0 + w2, y0, fw - w2, fh))
        if fh - h2 > 0:
            self.free.append((x0, y0 + h2, w2 - PAD, fh - h2))
            self.free.append((x0 + w2, y0 + h2, fw - w2, fh - h2))
        return x, y

sheets = []
for it in items:
    w, h = it['w'], it['h']
    if w > SHEET or h > SHEET:
        raise SystemExit('too big: %s %dx%d' % (it['id'], w, h))
    for sh in sheets:
        pos = sh.insert(w, h)
        if pos:
            it['x'], it['y'] = pos
            it['sheet'] = sh.i
            sh.items.append(it)
            break
    else:
        sh = Sheet(len(sheets))
        sh.items = []
        pos = sh.insert(w, h)
        it['x'], it['y'] = pos
        it['sheet'] = sh.i
        sh.items.append(it)
        sheets.append(sh)

os.makedirs(OUT + '/assets', exist_ok=True)
meta = {'sheets': [], 'items': {}}
total_bytes = 0
for i, sh in enumerate(sheets):
    img = Image.new('RGB', (SHEET, SHEET), (12, 10, 9))
    for it in sh.items:
        src = Image.open(it['file']).convert('RGB')
        img.paste(src, (it['x'], it['y']))
        meta['items'][it['id']] = {
            'sheet': i, 'x': it['x'], 'y': it['y'],
            'w': it['w'], 'h': it['h'], 'path': it['path'],
        }
    name = 'atlas-%02d.webp' % (i + 1)
    path = os.path.join(OUT, 'assets', name)
    img.save(path, 'WEBP', quality=50, method=6)
    total_bytes += os.path.getsize(path)
    meta['sheets'].append({'file': 'assets/' + name, 'w': SHEET, 'h': SHEET})

json.dump(meta, open(OUT + '/atlas.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('sheets', len(sheets), 'items', len(meta['items']), 'bytes', round(total_bytes / 1048576, 2), 'MB')
