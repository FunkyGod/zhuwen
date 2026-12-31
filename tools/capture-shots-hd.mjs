import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../web/engine.js');
const story = JSON.parse(fs.readFileSync(new URL('../src/data/story.json', import.meta.url), 'utf8'));
const byId = Object.fromEntries(story.nodes.map((n) => [n.id, n]));
const outDir = path.resolve('publish/taptap-shots');
fs.mkdirSync(outDir, { recursive: true });

// build historical save at a5_05
const st = E.createInitialState(story.meta);
let guard = 0;
while (st.nodeId !== 'a5_05' && guard++ < 120) {
  const node = byId[st.nodeId];
  const opt = node.options.find((o) => o.tone === 'historical') || node.options[0];
  E.applyOption(st, node, opt.id, {});
  if (opt.next === story.meta.resolveToken) break;
  const nx = byId[opt.next];
  if (nx.act !== node.act) { const cp = E.applyCheckpoint(st, node.act, story.meta); if (cp.goto) break; }
  st.nodeId = opt.next;
}
const save = JSON.stringify(Object.assign({}, st, { savedAt: Date.now() }));

const url = process.argv[2] || 'http://127.0.0.1:8124/';
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zw-chrome-shot-'));
const port = 9338;
const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio', '--hide-scrollbars', '--window-size=540,1170', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getWs() { for (let i = 0; i < 60; i++) { try { const l = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()); const p = l.find((t) => t.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch {} await sleep(150); } throw new Error('chrome not ready'); }
const ws = new WebSocket(await getWs()); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map(); const errors = [];
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result?.result?.value; };
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = path.join(outDir, name);
  fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  console.log('saved', name);
}
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 540, height: 1170, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url }); await sleep(1000);

// 1. 封面
await ev("localStorage.clear(); localStorage.setItem('zw_settings_v1', JSON.stringify({timer:true,sound:false,haptics:false}));");
await send('Page.reload'); await sleep(1000);
await shot('01_cover.png');

// 2. 首屏事件卡（a1_01，含限时与敬翔低语）
await ev("document.getElementById('btn-start').click()"); await sleep(600);
await shot('02_game_card.png');

// 3. 选后朱批反馈（选乙）
await ev("document.querySelectorAll('.option-btn')[1].click()"); await sleep(450);
await shot('03_feedback.png');

// 4. 结局前最后一卡（a5_05）
await ev(`localStorage.setItem('zw_settings_v1', JSON.stringify({timer:false,sound:false,haptics:false})); localStorage.setItem('zw_save_v1', ${JSON.stringify(save)});`);
await send('Page.reload'); await sleep(900);
await ev("document.getElementById('btn-resume').click()"); await sleep(500);
await shot('04_final_card.png');

// 5. 结局 E1
await ev("document.querySelector('.option-btn[data-id=\"a5_05_1\"]').click()"); await sleep(400);
await ev("document.getElementById('btn-continue').click()"); await sleep(1200);
await shot('05_ending_top.png');
await ev("document.getElementById('ending-scroll').scrollTop = 190"); await sleep(350);
await shot('06_ending_detail.png');

// 6. 结局名片弹层 + 导出名片原图
await ev("document.getElementById('btn-share-card').click()"); await sleep(1100);
await shot('07_share_modal.png');
const dataUrl = await ev("document.querySelector('.share-preview')?.src || ''");
if (dataUrl.startsWith('data:image/png;base64,')) {
  fs.writeFileSync(path.join(outDir, '08_share_card.png'), Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log('saved 08_share_card.png');
}
console.log('errors', errors);
ws.close(); proc.kill();
