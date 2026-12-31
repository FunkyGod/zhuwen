import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../web/engine.js');
const story = JSON.parse(fs.readFileSync(new URL('../src/data/story.json', import.meta.url), 'utf8'));
const dataSrc = fs.readFileSync(new URL('../web/game-data.js', import.meta.url), 'utf8');
const G = JSON.parse(dataSrc.replace(/^window\.GAME_DATA = /, '').replace(/;\s*$/, ''));
const meta = Object.assign({}, story.meta, { __nodes: story.nodes });

let endings = {};
for (let t = 0; t < 3000; t++) {
  const res = E.simulate(meta, (node) => Math.floor(Math.random() * node.options.length));
  endings[res.endingId] = (endings[res.endingId] || 0) + 1;
}
const hist = E.simulate(meta, (node) => (node.options.find((o) => o.tone === 'historical') || node.options[0]).id);
const both = E.applyCheckpoint({ stats: { troops: 0, supplies: 30, favor: 20, dread: 90 }, alignment: 50, flags: [] }, 3, meta);
const bothAsset = E.getEndingAsset('e8', { act: 3, reason: both.reason }, G.endingCards, G.endingVariants, G.assetPaths);
const missingArt = ['END-e1','END-e2','END-e3','END-e4','END-e5','END-e6','END-e7','END-e8'];
for (let a = 1; a <= 4; a++) for (const r of ['troops','dread']) missingArt.push(`END-e8-a${a}-${r}`);
const report = {
  randomEndings: endings,
  allReachable: Object.keys(endings).sort().join(',') === 'e1,e2,e3,e4,e5,e6,e7,e8',
  historical: { ending: hist.endingId, stats: hist.state.stats, alignment: hist.state.alignment },
  doubleCondition: { reason: both.reason, asset: bothAsset, ok: both.reason === 'dread' && bothAsset === 'END-e8-a3-dread' },
  missingArt: missingArt.filter((id) => !G.assetPaths[id]),
  assetCount: Object.keys(G.assetPaths).length,
  cardCount: Object.keys(G.cards).length,
};
console.log(JSON.stringify(report, null, 2));
if (!report.allReachable || hist.endingId !== 'e1' || !report.doubleCondition.ok || report.missingArt.length) process.exit(1);
