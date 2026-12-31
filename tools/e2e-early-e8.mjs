import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../web/engine.js');
const story = JSON.parse(fs.readFileSync(new URL('../src/data/story.json', import.meta.url), 'utf8'));
const byId = Object.fromEntries(story.nodes.map((n) => [n.id, n]));
const seq = ['a1_01_4','a1_03_1','a1_05_2','a1_06_4','a1_07_3','a1_08_4','a1_09_4','a1_10_3','a1_11_4','a1_12_4','a2_01_2','a2_07_4','a2_08_3','a2_09_4','a2_02_3','a2_10_2','a2_03_3','a2_11_3','a2_04_3','a2_05_3','a2_06_1','a2_12_3','a3_01_2','a3_07_3','a3_08_4','a3_02_3','a3_09_4','a3_03_2','a3_10_4','a3_04_2','a3_11_3','a3_05_1','a3_06_3','a3_12_3'];
// build save at a3_12 just before final choice
const st = E.createInitialState(story.meta);
for (const oid of seq.slice(0, -1)) {
  const node = byId[st.nodeId]; const opt = E.getOption(node, oid);
  E.applyOption(st, node, oid, {});
  if (opt.next === story.meta.resolveToken) throw new Error('unexpected resolve');
  const nx = byId[opt.next];
  if (nx.act !== node.act) { const cp = E.applyCheckpoint(st, node.act, story.meta); if (cp.goto) throw new Error('unexpected early goto at ' + node.id); }
  st.nodeId = opt.next;
}
if (st.nodeId !== 'a3_12') throw new Error('expected at a3_12, got ' + st.nodeId);
const save = Object.assign({}, st, { savedAt: Date.now() });

const url = process.argv[2] || 'http://127.0.0.1:8124/';
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zw-chrome-e8-'));
const port = 9337;
const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getWs() { for (let i = 0; i < 50; i++) { try { const l = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()); const p = l.find((t) => t.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch {} await sleep(150); } throw new Error('chrome not ready'); }
const ws = new WebSocket(await getWs()); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seqId = 0; const pending = new Map(); const events = [];
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') events.push(m.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise((res) => { const id = ++seqId; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result?.result?.value; };
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url }); await sleep(900);
await ev('localStorage.clear()');
await ev(`localStorage.setItem('zw_settings_v1', JSON.stringify({timer:false,sound:false,haptics:false})); localStorage.setItem('zw_save_v1', ${JSON.stringify(JSON.stringify(save))});`);
await send('Page.reload'); await sleep(900);
await ev("document.getElementById('btn-resume').click()"); await sleep(400);
const rep = {};
rep.resumedTitle = await ev("document.querySelector('.card-title')?.textContent");
rep.statsBefore = await ev("({troops:document.querySelector('.stat-chip[data-key=\\\"troops\\\"] .stat-val').textContent,dread:document.querySelector('.stat-chip[data-key=\\\"dread\\\"] .stat-val').textContent})");
await ev("document.querySelector('.option-btn[data-id=\"a3_12_3\"]').click()"); await sleep(350);
rep.choice = await ev("document.querySelector('.feedback-choice')?.textContent");
await ev("document.getElementById('btn-continue').click()"); await sleep(500);
rep.endingActive = await ev("document.getElementById('screen-ending').classList.contains('active')");
rep.endingTitle = await ev("document.getElementById('ending-title')?.textContent");
rep.earlyNote = await ev("document.getElementById('ending-early')?.textContent");
rep.artSrc = await ev("document.getElementById('ending-art')?.getAttribute('src')");
rep.artLoaded = await ev("(()=>{const i=document.getElementById('ending-art'); return i.complete && i.naturalWidth>0})()");
rep.events = events;
console.log(JSON.stringify(rep, null, 2));
const ok = rep.endingTitle === '众叛亲离' && /忌惮满溢/.test(rep.earlyNote) && /END-e8-a3-dread\.webp/.test(rep.artSrc) && rep.artLoaded;
if (!ok) process.exitCode = 1;
ws.close(); proc.kill();
