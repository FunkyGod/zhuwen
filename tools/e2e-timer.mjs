import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const url=process.argv[2]||'http://127.0.0.1:8124/'; const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe';
const userDir=fs.mkdtempSync(path.join(os.tmpdir(),'zw-chrome-t-')); const port=9334;
const proc=spawn(chrome,['--headless=new',`--remote-debugging-port=${port}`,`--user-data-dir=${userDir}`,'--no-first-run','--no-default-browser-check','--disable-gpu','--mute-audio','--window-size=390,844','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function getWs(){for(let i=0;i<50;i++){try{const l=await fetch(`http://127.0.0.1:${port}/json`).then(r=>r.json());const p=l.find(t=>t.type==='page');if(p)return p.webSocketDebuggerUrl;}catch{}await sleep(150);}throw new Error('no chrome');}
const ws=new WebSocket(await getWs()); await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let seq=0;const pending=new Map();const events=[];
ws.onmessage=ev=>{const m=JSON.parse(ev.data); if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);} else if(m.method==='Runtime.exceptionThrown')events.push(m.params.exceptionDetails.text);};
const send=(method,params={})=>new Promise(res=>{const id=++seq;pending.set(id,res);ws.send(JSON.stringify({id,method,params}));});
const ev=async(expression)=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value;};
await send('Runtime.enable');await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await send('Page.navigate',{url});await sleep(1000);
const rep={};
await ev("localStorage.clear()"); await send('Page.reload'); await sleep(900);
// check cover layout no horizontal overflow
rep.overflowX = await ev("document.documentElement.scrollWidth <= window.innerWidth");
rep.startVisible = await ev("(()=>{const r=document.getElementById('btn-start').getBoundingClientRect();return r.top>=0&&r.bottom<=window.innerHeight})()");
// start new with timer on
await ev("document.getElementById('btn-start').click()"); await sleep(400);
rep.timerVisible = await ev("!document.getElementById('timer').classList.contains('hidden')");
rep.timerStart = await ev("document.getElementById('timer-num').textContent");
await sleep(2100);
rep.timerAfter2s = await ev("document.getElementById('timer-num').textContent");
// choose option B to test feedback
await ev("document.querySelectorAll('.option-btn')[1].click()"); await sleep(400);
rep.timerStopped = await ev("document.getElementById('timer').classList.contains('hidden')");
rep.feedbackHasChips = await ev("document.querySelectorAll('.delta-chip').length");
rep.feedbackHasHistNote = await ev("!!document.querySelector('.history-note')");
// screenshot-free: check doc content scroll / button visible
rep.continueVisible = await ev("(()=>{const b=document.getElementById('btn-continue');const r=b.getBoundingClientRect();return r.top<window.innerHeight&&r.bottom>0})()");
// continue to next node and save
await ev("document.getElementById('btn-continue').click()"); await sleep(400);
rep.nextTitle = await ev("document.querySelector('.card-title')?.textContent");
rep.saved = await ev("!!localStorage.getItem('zw_save_v1')");
// reload and resume
await send('Page.reload'); await sleep(900);
rep.resumeVisible = await ev("!document.getElementById('btn-resume').classList.contains('hidden')");
await ev("document.getElementById('btn-resume').click()"); await sleep(400);
rep.resumedTitle = await ev("document.querySelector('.card-title')?.textContent");
// settings toggle timer off via modal (on a fresh timed card)
await ev("localStorage.clear()"); await send('Page.reload'); await sleep(900);
await ev("document.getElementById('btn-start').click()"); await sleep(300);
await ev("document.getElementById('btn-settings').click()"); await sleep(150);
rep.settingsOpen = await ev("!document.getElementById('modal').classList.contains('hidden')");
await ev("document.querySelector('.switch[data-setting=\"timer\"]').click()"); await sleep(150);
await ev("document.getElementById('modal-close').click()"); await sleep(150);
rep.timerOffOnTimedCard = await ev("document.getElementById('timer').classList.contains('hidden')");
rep.timerOffSaved = await ev("JSON.parse(localStorage.getItem('zw_settings_v1')).timer === false");
// timer hidden -> no timeout after 11s? skip waiting full; test timeout fresh with timer on and wait
// reset and test timeout on first card
await ev("localStorage.clear()"); await send('Page.reload'); await sleep(900);
await ev("document.getElementById('btn-start').click()"); await sleep(300);
rep.timeoutBefore = await ev("!!document.querySelector('.feedback')");
await sleep(10600);
rep.timeoutFeedback = await ev("!!document.querySelector('.feedback')");
rep.timeoutChip = await ev("!!document.querySelector('.feedback-timeout')");
rep.timeoutChoice = await ev("document.querySelector('.feedback-choice')?.textContent");
// ending share card canvas size check via direct call? after timeout continue not ending; check modal opening works later.
rep.events=events;
console.log(JSON.stringify(rep,null,2));
ws.close();proc.kill();
