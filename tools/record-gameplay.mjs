// 录制《五代十国·朱温》实机演示片段（TapTap 实机录屏）
// 用 CDP Page.startScreencast 抓帧，再用 @ffmpeg-installer 合成 mp4
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const url = process.argv[2] || 'http://127.0.0.1:8124/';
const outDir = path.resolve('publish/taptap-video');
const framesDir = path.join(outDir, 'frames');
fs.rmSync(framesDir, { recursive: true, force: true });
fs.mkdirSync(framesDir, { recursive: true });

const W = 540, H = 1170, DPR = 2;
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zw-rec-'));
const port = 9345;
const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio', '--hide-scrollbars',
  `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });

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
let seq = 0; const pending = new Map();
const frames = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Page.screencastFrame') {
    const { data, sessionId, metadata } = m.params;
    frames.push({ ts: metadata.timestamp * 1000, b64: data });
    send('Page.screencastFrameAck', { sessionId });
  }
};
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: true });
await send('Page.navigate', { url });
await sleep(1200);
await ev("localStorage.clear(); localStorage.setItem('zw_settings_v1', JSON.stringify({timer:true,sound:false,haptics:false}));");
await send('Page.reload');
await sleep(1500);

console.log('start screencast');
await send('Page.startScreencast', { format: 'jpeg', quality: 78, maxWidth: W * DPR, maxHeight: H * DPR, everyNthFrame: 1 });

const t0 = Date.now();
const at = async (ms) => { const wait = t0 + ms - Date.now(); if (wait > 0) await sleep(wait); };
const mark = (s) => console.log(`${(Date.now() - t0) / 1000}s ${s}`);

await at(1400); mark('click start');
await ev("document.getElementById('btn-start').click()");
await at(6000); mark('pick option 1');
await ev("document.querySelectorAll('.option-btn')[0].click()");
await at(11500); mark('continue -> next card');
await ev("document.getElementById('btn-continue') && document.getElementById('btn-continue').click()");
await at(15500); mark('pick option 2');
await ev("document.querySelectorAll('.option-btn')[1].click()");
await at(20500); mark('stop');
await send('Page.stopScreencast');
await sleep(400);

fs.writeFileSync(path.join(outDir, 'frames.json'), JSON.stringify(frames.map((f) => f.ts)));
let last = frames[0].ts, list = '';
frames.forEach((f, i) => {
  const name = `f${String(i).padStart(5, '0')}.jpg`;
  fs.writeFileSync(path.join(framesDir, name), Buffer.from(f.b64, 'base64'));
  const dur = Math.max(1, f.ts - last) / 1000;
  if (i < frames.length - 1) list += `file '${name}'\nduration ${dur.toFixed(3)}\n`;
  else list += `file '${name}'\n`;
  last = f.ts;
});
fs.writeFileSync(path.join(outDir, 'list.txt'), list);
console.log('frames', frames.length, 'span', ((frames.at(-1).ts - frames[0].ts) / 1000).toFixed(1), 's');
proc.kill();
