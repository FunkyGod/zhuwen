import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const url = process.argv[2] || 'http://127.0.0.1:8124/';
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zw-chrome-fix-'));
const port = 9336;
const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getWs() { for (let i = 0; i < 50; i++) { try { const l = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()); const p = l.find((t) => t.type === 'page'); if (p) return p.webSocketDebuggerUrl; } catch {} await sleep(150); } throw new Error('chrome not ready'); }
const ws = new WebSocket(await getWs());
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0; const pending = new Map(); const events = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') events.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description || ''));
  else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') events.push('console.error: ' + m.params.args.map((a) => a.value || a.description || '').join(' '));
};
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result?.result?.value; };
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url }); await sleep(1000);
const rep = {};

// ---------- A. 限时开关在限时卡 a1_01 上生效 + 反馈刷新恢复 ----------
await ev("localStorage.clear()"); await send('Page.reload'); await sleep(900);
await ev("document.getElementById('btn-start').click()"); await sleep(350);
rep.A_timerVisibleInitial = await ev("!document.getElementById('timer').classList.contains('hidden')");
await ev("document.getElementById('btn-settings').click()"); await sleep(150);
await ev("document.querySelector('.switch[data-setting=\"timer\"]').click()"); await sleep(100);
await ev("document.getElementById('modal-close').click()"); await sleep(150);
rep.A_timerHiddenAfterToggleOff = await ev("document.getElementById('timer').classList.contains('hidden')");
await sleep(1100);
rep.A_noAutoTimeoutWhileOff = await ev("!document.querySelector('.feedback')");
await ev("document.getElementById('btn-settings').click()"); await sleep(150);
await ev("document.querySelector('.switch[data-setting=\"timer\"]').click()"); await sleep(100);
await ev("document.getElementById('modal-close').click()"); await sleep(200);
rep.A_timerVisibleAfterToggleOn = await ev("!document.getElementById('timer').classList.contains('hidden')");

// choose option B, then refresh during feedback
await ev("document.querySelectorAll('.option-btn')[1].click()"); await sleep(300);
rep.A_feedbackVisible = await ev("!!document.querySelector('.feedback')");
rep.A_feedbackChoice = await ev("document.querySelector('.feedback-choice')?.textContent");
rep.A_troopsAfterChoice = await ev("document.querySelector('.stat-chip[data-key=\"troops\"] .stat-val').textContent");
await send('Page.reload'); await sleep(900);
rep.A_resumeVisible = await ev("!document.getElementById('btn-resume').classList.contains('hidden')");
await ev("document.getElementById('btn-resume').click()"); await sleep(350);
rep.A_feedbackRestoredAfterReload = await ev("!!document.querySelector('.feedback')");
rep.A_restoredChoice = await ev("document.querySelector('.feedback-choice')?.textContent");
rep.A_restoredTroops = await ev("document.querySelector('.stat-chip[data-key=\"troops\"] .stat-val').textContent");
await ev("document.getElementById('btn-history').click()"); await sleep(200);
rep.A_restoredHistoryCount = await ev("document.querySelectorAll('.history-item').length");
await ev("document.getElementById('modal-close').click()"); await sleep(150);
await ev("document.getElementById('btn-continue').click()"); await sleep(350);
rep.A_nextAfterContinue = await ev("document.querySelector('.card-title')?.textContent");

// ---------- B. 大写 A–D + 幕间刷新恢复 + 幕间 Enter ----------
await ev("localStorage.clear()"); await send('Page.reload'); await sleep(900);
await ev("document.getElementById('btn-start').click()"); await sleep(350);
await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', bubbles: true }))"); await sleep(300);
rep.B_upperKeyChoice = await ev("document.querySelector('.feedback-choice')?.textContent");
// continue through until interlude
let steps = 0; let st = null;
while (steps < 80) {
  st = await ev("({game:document.getElementById('screen-game').classList.contains('active'), inter:document.getElementById('screen-interlude').classList.contains('active'), fb:!!document.querySelector('.feedback'), opts:!!document.querySelector('.option-btn')})");
  if (st.inter) break;
  if (st.fb) await ev("document.getElementById('btn-continue').click()");
  else if (st.opts) await ev("document.querySelector('.option-btn').click()");
  steps++; await sleep(55);
}
rep.B_reachedInterlude = st && st.inter;
rep.B_interludeTitle = await ev("document.getElementById('interlude-title')?.textContent");
await send('Page.reload'); await sleep(900);
await ev("document.getElementById('btn-resume').click()"); await sleep(350);
rep.B_interludeRestoredAfterReload = await ev("document.getElementById('screen-interlude').classList.contains('active')");
rep.B_restoredInterludeTitle = await ev("document.getElementById('interlude-title')?.textContent");
await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))"); await sleep(400);
rep.B_enterFromInterludeEntersGame = await ev("document.getElementById('screen-game').classList.contains('active')");
rep.B_act2FirstTitle = await ev("document.querySelector('.card-title')?.textContent");
await ev("document.getElementById('btn-history').click()"); await sleep(200);
rep.B_historyCountAfterAct1 = await ev("document.querySelectorAll('.history-item').length");
await ev("document.getElementById('modal-close').click()");

rep.events = events;
console.log(JSON.stringify(rep, null, 2));
ws.close(); proc.kill();
