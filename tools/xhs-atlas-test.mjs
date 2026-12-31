// 小工具雪碧图版自检：等切片完成 → 开局 → 点选项 → 检查图片真的解码出来
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:8127/index.html';
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zw-xhs-'));
const port = 9371;
const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio', '--hide-scrollbars',
  '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getWs() {
  for (let i = 0; i < 80; i++) {
    try {
      const l = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json());
      const p = l.find((t) => t.type === 'page');
      if (p) return p.webSocketDebuggerUrl;
    } catch {}
    await sleep(150);
  }
  throw new Error('chrome not ready');
}
const ws = new WebSocket(await getWs());
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map(); const errors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errors.push(String(m.params.exceptionDetails.text));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text);
};
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;

await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
const t0 = Date.now();
await send('Page.navigate', { url });

// 等 app 起来（boot 层消失 / btn-start 出现）
let ready = false;
for (let i = 0; i < 120; i++) {
  await sleep(250);
  ready = await ev("!!document.getElementById('btn-start') && !document.getElementById('boot')");
  if (ready) break;
}
const bootMs = Date.now() - t0;
const stat = await ev(`JSON.stringify({
  urls: Object.keys(window.GAME_DATA.assetPaths).filter(k => window.GAME_DATA.assetPaths[k].path.indexOf('blob:') === 0).length,
  total: Object.keys(window.GAME_DATA.assetPaths).length,
  boot: !!document.getElementById('boot')
})`);

await sleep(800);
await ev("document.getElementById('btn-start') && document.getElementById('btn-start').click()");
await sleep(1200);
const card = await ev(`JSON.stringify({
  title: (document.querySelector('.doc-title')||{}).textContent || '',
  portrait: (function(){var i=document.getElementById('portrait');return i?{w:i.naturalWidth,h:i.naturalHeight,ok:i.complete&&i.naturalWidth>0}:null})(),
  bg: (function(){var i=document.getElementById('game-bg');return i?{w:i.naturalWidth,h:i.naturalHeight,ok:i.complete&&i.naturalWidth>0}:null})(),
  opts: document.querySelectorAll('.option-btn').length
})`);
await ev("document.querySelectorAll('.option-btn')[0].click()");
await sleep(900);
const fb = await ev(`JSON.stringify({
  feedback: !!document.querySelector('.feedback'),
  portraitOk: (function(){var i=document.getElementById('portrait');return i&&i.naturalWidth>0})()
})`);

const shot = await send('Page.captureScreenshot', { format: 'png' });
fs.mkdirSync('publish/xhs-atlas-shots', { recursive: true });
fs.writeFileSync('publish/xhs-atlas-shots/card.png', Buffer.from(shot.result.data, 'base64'));

console.log(JSON.stringify({ bootMs, stat, card, fb, errors: errors.slice(0, 6) }, null, 1));
proc.kill();
