import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

const story = readJson('src/data/story.json');
const artMeta = readJson('src/data/art_assets.json');
const mobile = readJson('art/mobile_manifest.json');
const endingVariants = readJson('art/ending_variants.json');

const catMap = {
  '背景': 'bg', '人物': 'chars', '人物表情差分': 'expr', '道具': 'props',
  '动作分镜': 'shots', '结局卡': 'endings', 'UI': 'ui',
};

const assetPaths = {};
for (const a of mobile.assets) {
  const parts = a.path.split('/'); // mobile / 类别 / 文件
  const cat = parts[1]; const file = parts[parts.length - 1];
  const ascii = catMap[cat] || 'misc';
  assetPaths[a.asset_id] = {
    path: `assets/${ascii}/${file}`,
    width: a.width, height: a.height,
    layout: a.layout || 'portrait-contain',
    safeArea: a.safeArea || null,
  };
}

const events = story.nodes.filter((n) => n.type === 'event');
const cards = {};
for (const n of events) {
  const has = (id) => assetPaths[id] ? id : null;
  cards[n.id] = {
    bg: has(`BG-${n.id}`), shot: has(`SHOT-${n.id}`), doc: has(`UI-ui_${n.docType}`),
    props: (artMeta.assets || [])
      .filter((a) => a.category === '道具' && (a.card_ids || []).includes(n.id))
      .map((a) => a.asset_id),
  };
}

const exprSets = {};
for (const a of artMeta.assets || []) {
  if (a.category !== '人物表情差分') continue;
  const m = /^(EXPR-[a-z_]+)-(\d+)$/.exec(a.asset_id);
  if (!m) continue;
  const parts = (a.name || '').split('·');
  const emotion = parts[parts.length - 1].trim();
  if (!exprSets[m[1]]) exprSets[m[1]] = {};
  exprSets[m[1]][emotion] = a.asset_id;
}

const endingCards = {};
for (const a of artMeta.assets || []) {
  if (a.category === '结局卡') {
    const m = /^END-(e\d+)$/i.exec(a.asset_id);
    if (m) endingCards[m[1].toLowerCase()] = a.asset_id;
  }
}
for (const id of ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8']) {
  if (!endingCards[id] && assetPaths[`END-${id}`]) endingCards[id] = `END-${id}`;
}

const out = {
  story, cards, assetPaths, endingCards, endingVariants, exprSets,
  meta: { builtAt: new Date().toISOString(), assets: Object.keys(assetPaths).length, cards: Object.keys(cards).length },
};

fs.writeFileSync(path.join(root, 'web/game-data.js'), 'window.GAME_DATA = ' + JSON.stringify(out) + ';\n', 'utf8');

const srcAssets = path.join(root, 'art/mobile');
const dstAssets = path.join(root, 'web/assets');
fs.rmSync(dstAssets, { recursive: true, force: true });
fs.mkdirSync(dstAssets, { recursive: true });
for (const dir of fs.readdirSync(srcAssets, { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  const ascii = catMap[dir.name] || 'misc';
  const to = path.join(dstAssets, ascii);
  fs.mkdirSync(to, { recursive: true });
  const from = path.join(srcAssets, dir.name);
  for (const f of fs.readdirSync(from)) {
    if (f.toLowerCase().endsWith('.webp')) fs.copyFileSync(path.join(from, f), path.join(to, f));
  }
}
console.log('built web/game-data.js', out.meta, 'copied assets to web/assets (ASCII dirs)');
