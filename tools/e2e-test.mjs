import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const url = process.argv[2] || 'http://127.0.0.1:8124/';
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zw-chrome-'));
const port = 9333;
const proc = spawn(chrome, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio',
  '--window-size=390,844', 'about:blank'
], { stdio: 'ignore' });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function getWs() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json());
      const page = list.find(t => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(150);
  }
  throw new Error('chrome not ready');
}

const wsUrl = await getWs();
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map(); const events = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  else if (msg.method === 'Runtime.exceptionThrown') events.push({ type: 'exception', text: msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description || '') });
  else if (msg.method === 'Runtime.consoleAPICalled') events.push({ type: 'console', level: msg.params.type, text: msg.params.args.map(a => a.value || a.description || '').join(' ') });
};
function send(method, params = {}) {
  return new Promise((resolve) => { const id = ++seq; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
}
async function evalJs(expression, awaitPromise = true) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error('eval error: ' + JSON.stringify(r.result.exceptionDetails));
  return r.result?.result?.value;
}
await send('Runtime.enable');
await send('Page.enable');
await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url });
await sleep(1200);

const report = {};
report.title = await evalJs('document.title');
report.coverActive = await evalJs("document.getElementById('screen-cover').classList.contains('active')");
report.coverHook = await evalJs("document.getElementById('cover-hook').textContent.slice(0,20)");
report.coverImgLoaded = await evalJs("(()=>{const i=document.getElementById('cover-img'); return i.complete && i.naturalWidth>0})()");
// disable timer & sound for the full run
await evalJs("localStorage.setItem('zw_settings_v1', JSON.stringify({timer:false,sound:false,haptics:false}))");
await send('Page.reload'); await sleep(900);
// start new game
await evalJs("document.getElementById('btn-start').click()");
await sleep(500);
report.gameActive = await evalJs("document.getElementById('screen-game').classList.contains('active')");
report.firstTitle = await evalJs("document.querySelector('.card-title')?.textContent");
report.firstOptions = await evalJs("document.querySelectorAll('.option-btn').length");
report.portraitLoaded = await evalJs("(()=>{const i=document.getElementById('portrait'); return i.complete && i.naturalWidth>0})()");
report.bgLoaded = await evalJs("(()=>{const i=document.getElementById('game-bg'); return i.complete && i.naturalWidth>0})()");
report.timerHiddenWhenDisabled = await evalJs("document.getElementById('timer').classList.contains('hidden')");

// run through choosing index 0 until ending
let steps = 0; let state; let traceN = 0;
while (steps < 300) {
  state = await evalJs("(()=>{const g=document.getElementById('screen-game').classList.contains('active'); const e=document.getElementById('screen-ending').classList.contains('active'); const it=document.getElementById('screen-interlude').classList.contains('active'); return {g,e,it, hasOpts: !!document.querySelector('.option-btn'), hasCont: !!document.getElementById('btn-continue')}})()");
  if (state.e) break;
  if (state.it) { await evalJs("document.getElementById('btn-interlude').click()"); steps++; await sleep(60); continue; }
  if (state.g && state.hasOpts) { await evalJs("document.querySelector('.option-btn').click()"); steps++; await sleep(50); continue; }
  if (state.g && state.hasCont) { await evalJs("document.getElementById('btn-continue').click()"); steps++; await sleep(60); continue; }
  await sleep(80);
}
report.steps = steps;
report.endingActive = await evalJs("document.getElementById('screen-ending').classList.contains('active')");
report.endingTitle = await evalJs("document.getElementById('ending-title').textContent");
report.endingCode = await evalJs("document.getElementById('ending-code').textContent");
report.endingArtLoaded = await evalJs("(()=>{const i=document.getElementById('ending-art'); return i.complete && i.naturalWidth>0})()");
report.endingBodyLen = await evalJs("document.getElementById('ending-body').textContent.length");
report.unlocked = await evalJs("localStorage.getItem('zw_endings_v1')");

// test share card modal
await evalJs("document.getElementById('btn-share-card').click()");
await sleep(900);
report.shareModalOpen = await evalJs("!document.getElementById('modal').classList.contains('hidden')");
report.sharePreview = await evalJs("!!document.querySelector('.share-preview')");
report.sharePreviewLoaded = await evalJs("(()=>{const i=document.querySelector('.share-preview'); return !!(i && i.complete && i.naturalWidth>0)})()");
report.sharePreviewDims = await evalJs("(()=>{const i=document.querySelector('.share-preview'); return i ? i.naturalWidth+'x'+i.naturalHeight : ''})()");
// close modal, history, gallery
await evalJs("document.getElementById('modal-close').click()");
await sleep(120);
await evalJs("document.getElementById('btn-ending-history').click()");
await sleep(150);
report.historyModalItems = await evalJs("document.querySelectorAll('.history-item').length");
await evalJs("document.getElementById('modal-close').click()");
await sleep(120);
await evalJs("document.getElementById('btn-ending-gallery').click()");
await sleep(150);
report.galleryItems = await evalJs("document.querySelectorAll('.gallery-item').length");
report.galleryUnlocked = await evalJs("document.querySelectorAll('.gallery-item:not(.locked)').length");
await evalJs("document.getElementById('modal-close').click()");

report.events = events;
console.log(JSON.stringify(report, null, 2));
ws.close(); proc.kill();
