(function () {
  'use strict';

  var D = window.GAME_DATA;
  var E = window.ZWEngine;
  if (!D || !E) {
    document.body.innerHTML = '<div style="color:#E7D9BC;padding:40px;text-align:center;font-family:serif">数据加载失败，请确认 game-data.js 与 engine.js 已加载。</div>';
    return;
  }

  var meta = D.story.meta;
  var nodes = {};
  D.story.nodes.forEach(function (n) { nodes[n.id] = n; });
  var events = D.story.nodes.filter(function (n) { return n.type === 'event'; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  var totalEvents = events.length;
  var statOrder = ['troops', 'supplies', 'favor', 'dread'];
  var icons = { troops: '兵', supplies: '粮', favor: '眷', dread: '忌' };
  var letters = ['甲', '乙', '丙', '丁'];
  var cnNums = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  var TONE_EXPR = {
    historical: '隐忍', delay: '疲惫', cunning: '算计', if: '算计', bargain: '算计',
    desperate: '惊恐', cruel: '暴怒', bold: '暴怒', ambitious: '得意', steady: '隐忍',
    cautious: '隐忍', law: '隐忍', debt: '疲惫', anchor: '悲悯', brutal: '暴怒',
    cold: '算计', ritual: '隐忍', fatal: '空洞'
  };

  var LS_SAVE = 'zw_save_v1';
  var LS_ENDINGS = 'zw_endings_v1';
  var LS_SETTINGS = 'zw_settings_v1';

  var settings = { timer: true, sound: true, haptics: true };
  var unlocked = [];
  var state = null;
  var currentNode = null;
  var pendingRecord = null;
  var interludeNext = null;
  var lockedChoice = false;
  var screenName = 'cover';
  var timerState = null;
  var modalOpen = false;
  var currentEndingData = null;
  var audioCtx = null;
  var preloaded = {};
  var toastTimer = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function quoteHtml(s) {
    var out = esc(s);
    out = out.replace(/“([^”]*)”/g, '<span class="q">“$1”</span>');
    return out.replace(/\n/g, '<br>');
  }
  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }
  function removeKey(key) { try { localStorage.removeItem(key); } catch (e) {} }
  function assetPath(id) {
    if (!id) return '';
    var a = D.assetPaths[id];
    return a ? a.path : '';
  }
  function cnAct(n) { return cnNums[n] || String(n); }
  function salutationFor(node) {
    var act = node.act || 1;
    if (act <= 1) return '朱三足下';
    if (act === 2) return '宣武朱帅麾下';
    if (act === 3) return '汴帅帐前';
    if (act === 4) return '梁王殿下';
    return '大梁皇帝陛下';
  }
  function stripChronicle(s) {
    return String(s || '').replace(/^史臣曰[：:]\s*/, '');
  }
  function favorLabel(actId, endingId, early) {
    if (actId === 5) {
      var sm = meta.statMeta.favor;
      if (sm && sm.aliasesByAct && sm.aliasesByAct['5']) return sm.aliasesByAct['5'];
    }
    if (endingId === 'e1' || endingId === 'e2') return '天命';
    if (endingId === 'e8' && state && state.flags && state.flags.indexOf('emperor') !== -1 && !early) return '天命';
    return '圣眷';
  }
  function labelFor(key, actId) {
    if (key === 'alignment') return '史笔';
    if (key === 'favor') return favorLabel(actId);
    return (meta.statMeta[key] && meta.statMeta[key].label) || E.LABELS[key] || key;
  }

  /* ---------- 音频（Web Audio 合成，无外部文件） ---------- */
  function ensureAudio() {
    if (!settings.sound) return null;
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { audioCtx = new AC(); } catch (e) { return null; }
    }
    if (audioCtx.state === 'suspended') { try { audioCtx.resume(); } catch (e) {} }
    return audioCtx;
  }
  function tone(freq, dur, type, gain, delay, endFreq) {
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var t0 = ctx.currentTime + (delay || 0);
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gain || 0.05, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }
  function noiseBurst(dur, gain) {
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var len = Math.floor(ctx.sampleRate * dur);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ctx.createBufferSource(); src.buffer = buf;
      var g = ctx.createGain(); g.gain.value = gain || 0.03;
      var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      src.connect(f); f.connect(g); g.connect(ctx.destination); src.start();
    } catch (e) {}
  }
  function sfx(name) {
    if (!settings.sound) return;
    if (name === 'drum') { tone(96, 0.24, 'sine', 0.18, 0, 42); noiseBurst(0.12, 0.045); }
    else if (name === 'tick') { tone(1050, 0.035, 'square', 0.022); }
    else if (name === 'page') { noiseBurst(0.09, 0.035); }
    else if (name === 'ending') { tone(70, 0.7, 'sine', 0.22, 0, 38); tone(142, 0.45, 'triangle', 0.055, 0.06, 70); }
    else if (name === 'turn') { noiseBurst(0.18, 0.05); tone(180, 0.18, 'triangle', 0.05, 0, 90); }
  }
  function vibrate(ms) {
    if (!settings.haptics || !navigator.vibrate) return;
    try { navigator.vibrate(ms); } catch (e) {}
  }
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }

  /* ---------- 持久化 ---------- */
  function loadSettings() {
    var s = readJSON(LS_SETTINGS, null);
    if (s && typeof s === 'object') {
      settings.timer = s.timer !== false;
      settings.sound = s.sound !== false;
      settings.haptics = s.haptics !== false;
    }
    unlocked = readJSON(LS_ENDINGS, []);
    if (!Array.isArray(unlocked)) unlocked = [];
    unlocked = unlocked.filter(function (id) { return nodes[id] && nodes[id].type === 'ending'; });
  }
  function saveSettings() { writeJSON(LS_SETTINGS, settings); }
  function saveState() {
    if (!state || !state.started) return;
    state.savedAt = Date.now();
    writeJSON(LS_SAVE, state);
  }
  function loadSave() {
    var s = readJSON(LS_SAVE, null);
    if (!s || typeof s !== 'object') return null;
    var n = nodes[s.nodeId];
    if (!n || n.type !== 'event') return null;
    if (!s.stats || typeof s.stats.troops !== 'number') return null;
    if (!Array.isArray(s.flags)) s.flags = [];
    if (!Array.isArray(s.history)) s.history = [];
    if (typeof s.alignment !== 'number') s.alignment = 50;
    return s;
  }
  function hasSave() { return !!loadSave(); }
  function refreshCover() {
    var hook = $('cover-hook');
    if (hook) hook.textContent = meta.hook || '';
    $('cover-img').src = assetPath('SHOT-a1_01') || assetPath('BG-a1_01') || assetPath('BG-CH01-MAIN');
    var save = loadSave();
    var cont = $('btn-resume');
    if (save) {
      cont.classList.remove('hidden');
      $('btn-start').querySelector('.btn-main').textContent = '重 开 一 局';
      $('btn-start').querySelector('.btn-sub').textContent = '覆盖旧档，从同州城头重来';
    } else {
      cont.classList.add('hidden');
      $('btn-start').querySelector('.btn-main').textContent = '入 帐';
      $('btn-start').querySelector('.btn-sub').textContent = '从同州城头开始';
    }
    $('gallery-count').textContent = unlocked.length + '/8';
  }

  /* ---------- 屏幕切换 ---------- */
  function showScreen(name) {
    ['cover', 'game', 'interlude', 'ending'].forEach(function (s) {
      var el = $('screen-' + s);
      if (el) el.classList.toggle('active', s === name);
    });
    screenName = name;
    if (name !== 'game') stopTimer();
  }

  /* ---------- 状态栏 ---------- */
  function buildStats() {
    var box = $('stats');
    box.innerHTML = statOrder.map(function (key) {
      return '<div class="stat-chip" data-key="' + key + '">' +
        '<div class="stat-head"><span class="stat-icon">' + icons[key] + '</span>' +
        '<span class="stat-label">' + labelFor(key, 1) + '</span>' +
        '<span class="stat-val">0</span></div>' +
        '<div class="stat-bar"><i style="width:0%"></i></div></div>';
    }).join('');
  }
  function updateStats(deltas, actId) {
    if (!state) return;
    actId = actId || (currentNode && currentNode.act) || 1;
    statOrder.forEach(function (key) {
      var chip = document.querySelector('.stat-chip[data-key="' + key + '"]');
      if (!chip) return;
      var val = Math.max(0, Math.min(100, state.stats[key]));
      var label = labelFor(key, actId);
      chip.querySelector('.stat-label').textContent = label;
      chip.querySelector('.stat-icon').textContent = key === 'favor' && label === '天命' ? '命' : icons[key];
      chip.querySelector('.stat-val').textContent = val;
      chip.querySelector('.stat-bar i').style.width = val + '%';
      chip.classList.toggle('low', val <= 20);
      chip.classList.toggle('dread-high', key === 'dread' && val >= 70);
      if (deltas && deltas[key]) {
        chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump');
      }
    });
  }
  function flashDeltas(deltas, actId) {
    if (!deltas) return;
    var layer = $('delta-layer');
    E.ALL_KEYS.forEach(function (key) {
      var v = deltas[key];
      if (!v) return;
      var label = key === 'alignment' ? '史笔' : labelFor(key, actId);
      var div = document.createElement('div');
      div.className = 'delta-item ' + (v > 0 ? 'up' : 'down') + (key === 'alignment' ? ' align' : '');
      div.textContent = label + ' ' + (v > 0 ? '+' : '') + v;
      layer.appendChild(div);
      setTimeout(function () { if (div.parentNode) div.parentNode.removeChild(div); }, 1700);
    });
  }

  /* ---------- 立绘 / 背景 / 预加载 ---------- */
  function zhuwenStageBase(node) {
    if (node.act >= 5 || (node.order || 0) >= 49) return 'EXPR-zhuwen_old';
    if ((node.order || 0) <= 4) return 'EXPR-zhuwen_young';
    return 'EXPR-zhuwen_prime';
  }
  function exprFor(base, emotion) {
    var set = D.exprSets[base] || {};
    return set[emotion] || set['隐忍'] || set[Object.keys(set)[0]] || '';
  }
  function setPortrait(node, emotion) {
    var id = exprFor(zhuwenStageBase(node), emotion || '隐忍');
    var p = assetPath(id);
    if (!p) return;
    var img = $('portrait');
    if (img.getAttribute('src') !== p) {
      img.src = p;
      img.classList.remove('flip'); void img.offsetWidth; img.classList.add('flip');
    }
  }
  function setImageSrc(img, path) {
    if (!path) return;
    if (img.getAttribute('src') !== path) img.src = path;
  }
  function preloadPath(id) {
    var p = assetPath(id);
    if (!p || preloaded[p]) return;
    preloaded[p] = true;
    var im = new Image(); im.src = p;
  }
  function preloadNode(nodeId) {
    var n = nodes[nodeId];
    if (!n) return;
    var card = D.cards[nodeId];
    if (card) {
      if (card.shot) preloadPath(card.shot);
      if (card.bg) preloadPath(card.bg);
    }
    if (n.type === 'event') {
      (n.options || []).forEach(function (o) {
        if (o.next && o.next !== meta.resolveToken) {
          var nn = nodes[o.next];
          if (nn && nn.type === 'event') {
            var c = D.cards[o.next];
            if (c && c.shot) preloadPath(c.shot);
          }
        }
      });
    }
  }
  function setGameBackground(node) {
    var card = D.cards[node.id] || {};
    var id = card.shot || card.bg || 'BG-CH01-MAIN';
    setImageSrc($('game-bg'), assetPath(id));
  }

  /* ---------- 计时器 ---------- */
  function stopTimer() {
    if (timerState && timerState.intervalId) clearInterval(timerState.intervalId);
    timerState = null;
    var el = $('timer');
    if (el) el.classList.add('hidden');
  }
  function pauseTimer() {
    if (!timerState || timerState.paused) return;
    var now = performance.now();
    timerState.remaining = Math.max(0, timerState.remaining - (now - timerState.last));
    timerState.last = now;
    timerState.paused = true;
  }
  function resumeTimer() {
    if (!timerState || !timerState.paused) return;
    timerState.paused = false;
    timerState.last = performance.now();
  }
  function startTimer(node) {
    stopTimer();
    if (!node.timer || !settings.timer) {
      $('timer').classList.add('hidden');
      return;
    }
    var total = node.timer.seconds * 1000;
    var C = 2 * Math.PI * 27;
    var prog = $('timer-progress');
    prog.style.strokeDasharray = C.toFixed(2);
    prog.style.strokeDashoffset = '0';
    var el = $('timer');
    el.classList.remove('hidden', 'warn', 'expired');
    $('timer-num').textContent = String(node.timer.seconds);
    timerState = {
      node: node, total: total, remaining: total, last: performance.now(),
      timeoutOption: node.timer.timeoutOption, lastSec: Math.ceil(total / 1000),
      paused: modalOpen || document.hidden, timedOut: false, intervalId: null, C: C
    };
    timerState.intervalId = setInterval(function () {
      if (!timerState) return;
      var now = performance.now();
      if (!timerState.paused && !modalOpen && !document.hidden) {
        var dt = now - timerState.last;
        timerState.remaining = Math.max(0, timerState.remaining - dt);
      }
      timerState.last = now;
      var rem = timerState.remaining;
      var frac = Math.max(0, Math.min(1, rem / timerState.total));
      prog.style.strokeDashoffset = (timerState.C * (1 - frac)).toFixed(2);
      var sec = Math.ceil(rem / 1000);
      if (sec !== timerState.lastSec) {
        timerState.lastSec = sec;
        if (sec <= 3 && sec > 0) sfx('tick');
      }
      $('timer-num').textContent = String(Math.max(0, sec));
      el.classList.toggle('warn', rem <= 3000 && rem > 0);
      if (rem <= 0 && !timerState.timedOut && !modalOpen && !document.hidden) {
        timerState.timedOut = true;
        var optId = timerState.timeoutOption;
        stopTimer();
        chooseOption(optId, true);
      }
    }, 50);
  }

  /* ---------- 渲染事件卡 ---------- */
  function renderNode(nodeId) {
    var node = nodes[nodeId];
    if (!node) { toast('剧情节点缺失：' + nodeId); return; }
    if (node.type === 'ending') { finishEnding(node.id, null); return; }
    stopTimer();
    lockedChoice = false;
    pendingRecord = null;
    delete state.pending;
    delete state.interlude;
    currentNode = node;
    state.nodeId = node.id;
    var act = E.getAct(meta, node.act);
    $('hud-act').textContent = '第' + cnAct(node.act) + '幕 · ' + (act ? act.title : '');
    $('hud-progress').textContent = String(node.order || 0).padStart(2, '0') + ' / ' + totalEvents;

    showScreen('game');
    setGameBackground(node);
    setPortrait(node, '隐忍');
    updateStats(null, node.act);

    var card = D.cards[node.id] || {};
    var docInfo = (meta.docTypes || []).find(function (d) { return d.id === node.docType; }) || { label: node.docType };
    var propId = (card.props || [])[0];
    var propP = propId ? assetPath(propId) : '';
    var body = quoteHtml(E.bodyForNode(node, state));
    var opts = (node.options || []).map(function (o, i) {
      return '<button class="option-btn" type="button" data-id="' + esc(o.id) + '">' +
        '<span class="opt-key">' + (letters[i] || String(i + 1)) + '</span>' +
        '<span class="opt-main"><span class="opt-label">' + esc(o.label) + '</span>' +
        (o.hint ? '<span class="opt-hint">' + esc(o.hint) + '</span>' : '') +
        '</span></button>';
    }).join('');

    var html =
      '<span class="letter-watermark" aria-hidden="true">笺</span>' +
      '<div class="doc-head">' +
        '<div class="doc-head-main">' +
          '<span class="doc-type-label">' + esc(docInfo.label || '') + '</span>' +
          '<span class="doc-title">' + esc(node.docTitle || '') + '</span>' +
          '<div class="letter-salutation"><i>启</i>' + esc(salutationFor(node)) + '<em>亲览</em></div>' +
        '</div>' +
        '<div class="doc-badges">' +
          (propP ? '<img class="doc-prop" src="' + propP + '" alt="">' : '') +
          '<span class="doc-stamp">' + esc(node.docStamp || '令') + '</span>' +
        '</div>' +
      '</div>' +
      '<h2 class="card-title">' + esc(node.title) + '</h2>' +
      '<div class="card-meta">' + esc(node.year || '') + '　·　' + esc(node.place || '') + '</div>' +
      '<div class="card-rule"></div>' +
      '<p class="card-body">' + body + '</p>' +
      '<div class="options" id="options">' + opts + '</div>';

    var content = $('doc-content');
    content.innerHTML = html;
    content.scrollTop = 0;
    content.classList.remove('enter'); void content.offsetWidth; content.classList.add('enter');
    content.querySelectorAll('.option-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        btn.classList.add('tapped');
        chooseOption(btn.getAttribute('data-id'), false);
      });
    });

    saveState();
    startTimer(node);
    preloadNode(node.id);
    sfx('page');
  }

  function chooseOption(optionId, timedOut) {
    if (lockedChoice || !currentNode) return;
    var opt = E.getOption(currentNode, optionId);
    if (!opt) { toast('选项缺失'); return; }
    lockedChoice = true;
    stopTimer();
    var node = currentNode;
    var rec = E.applyOption(state, node, optionId, { timedOut: !!timedOut });
    pendingRecord = { node: node, rec: rec };
    state.pending = { nodeId: node.id, optionId: rec.optionId, timedOut: !!rec.timedOut };
    saveState();

    updateStats(rec.deltas, node.act);
    flashDeltas(rec.deltas, node.act);
    setPortrait(node, timedOut ? '空洞' : (TONE_EXPR[rec.tone] || '隐忍'));
    sfx('drum');
    vibrate(timedOut ? 26 : 16);
    renderFeedback(node, rec);
  }

  function deltaChipsHtml(deltas, actId) {
    var arr = E.summarizeEffects(deltas);
    if (!arr.length) return '<span class="delta-chip">数值未变</span>';
    return arr.map(function (d) {
      var cls = (d.value > 0 ? 'up' : 'down') + (d.key === 'alignment' ? ' align' : '');
      var label = d.key === 'alignment' ? '史笔' : labelFor(d.key, actId);
      return '<span class="delta-chip ' + cls + '">' + esc(label) + ' ' + (d.value > 0 ? '+' : '') + d.value + '</span>';
    }).join('');
  }

  function renderFeedback(node, rec) {
    var idx = (node.options || []).findIndex(function (o) { return o.id === rec.optionId; });
    var html =
      '<div class="feedback">' +
        '<div class="feedback-top">' +
          '<span class="seal-small">朱批已落</span>' +
          '<span class="feedback-choice">' + (letters[idx] || '') + ' · ' + esc(rec.label) + '</span>' +
          (rec.timedOut ? '<span class="feedback-timeout">逾时 · 默认落子</span>' : '') +
        '</div>' +
        (rec.performance ? '<div class="perf-line"><b>落笔</b>' + quoteHtml(rec.performance) + '</div>' : '') +
        '<div class="delta-chips">' + deltaChipsHtml(rec.deltas, node.act) + '</div>' +
        '<p class="consequence">' + quoteHtml(rec.consequence) + '</p>' +
        (rec.misleading && rec.reveal ? '<div class="reveal-box"><b>敬翔批注' + (rec.misleadType ? ' · ' + esc(rec.misleadType) : '') + '</b>' + esc(rec.reveal) + '</div>' : '') +
        (rec.historyNote ? '<div class="history-note"><b>史实小注</b>' + esc(rec.historyNote) + '</div>' : '') +
        (rec.chronicle ? '<div class="chronicle-box"><span class="chronicle-tag">史臣曰</span><span>' + esc(stripChronicle(rec.chronicle)) + '</span></div>' : '') +
        '<button class="btn-seal primary" id="btn-continue" type="button">' +
          '<span class="btn-main">' + (rec.next === meta.resolveToken ? '尘埃落定' : '继 续') + '</span>' +
          '<span class="btn-sub">' + (rec.next === meta.resolveToken ? '看这一世的结局' : '翻到下一页') + '</span>' +
        '</button>' +
      '</div>';
    var content = $('doc-content');
    content.innerHTML = html;
    content.scrollTop = 0;
    content.classList.remove('enter'); void content.offsetWidth; content.classList.add('enter');
    var btn = $('btn-continue');
    if (btn) btn.addEventListener('click', continueAfterFeedback);
  }

  function continueAfterFeedback() {
    if (!pendingRecord) return;
    var node = pendingRecord.node;
    var rec = pendingRecord.rec;
    pendingRecord = null;
    delete state.pending;
    var next = rec.next;
    if (next === meta.resolveToken) {
      finishEnding(E.resolveEnding(state, meta), null);
      return;
    }
    var nextNode = nodes[next];
    if (!nextNode) { toast('下一节点缺失：' + next); return; }
    if (nextNode.type === 'ending') { finishEnding(nextNode.id, null); return; }
    if (nextNode.act !== node.act) {
      var cp = E.applyCheckpoint(state, node.act, meta);
      if (cp.goto) {
        finishEnding(cp.goto, { act: node.act, reason: cp.reason });
        return;
      }
      state.nodeId = nextNode.id;
      state.interlude = { prevAct: node.act, nextNodeId: nextNode.id, messages: (cp.messages || []).slice() };
      saveState();
      showInterlude(node.act, nextNode, cp);
      return;
    }
    renderNode(next);
  }

  function showInterlude(prevAct, nextNode, cp) {
    lockedChoice = true;
    var act = E.getAct(meta, nextNode.act);
    if (!act) { renderNode(nextNode.id); return; }
    var bgId = 'BG-CH' + String(nextNode.act * 2 - 1).padStart(2, '0') + '-MAIN';
    setImageSrc($('interlude-bg'), assetPath(bgId) || assetPath('BG-CH01-MAIN'));
    $('interlude-kicker').textContent = '第 ' + cnAct(nextNode.act).split('').join(' ') + ' 幕';
    $('interlude-title').textContent = act.title;
    $('interlude-subtitle').textContent = '「' + (act.subtitle || '') + '」';
    $('interlude-years').textContent = act.years || '';
    $('interlude-motif').textContent = '文书母题 · ' + (act.docMotif || '');
    var msgEl = $('interlude-msg');
    if (cp && cp.messages && cp.messages.length) {
      msgEl.innerHTML = cp.messages.map(function (m) {
        return '<b>幕间结算 · </b>' + esc(m);
      }).join('<br>');
    } else {
      msgEl.innerHTML = '';
    }
    $('btn-interlude').querySelector('.btn-main').textContent = '进入第' + cnAct(nextNode.act) + '幕';
    $('btn-interlude').querySelector('.btn-sub').textContent = act.title;
    interludeNext = nextNode.id;
    showScreen('interlude');
    sfx('turn');
  }

  /* ---------- 结局 ---------- */
  function alignNote(v) {
    if (v >= 85) return '几乎重走史实：你是史书里的朱温。';
    if (v >= 60) return '半在史中，半在己手。';
    if (v >= 40) return '史书开始不认得你。';
    return '这是一条史书里没有的路。';
  }
  function alignClass(v) { return v >= 60 ? '高契合' : v >= 40 ? '半入史册' : '野史孤本'; }

  function finishEnding(endingId, early) {
    var ending = nodes[endingId];
    if (!ending || ending.type !== 'ending') { ending = nodes.e1; endingId = 'e1'; }
    stopTimer();
    lockedChoice = true;
    state.endingId = endingId;
    state.earlyEnding = early || null;
    var body = E.bodyForNode(ending, state);
    var assetId = E.getEndingAsset(endingId, early, D.endingCards, D.endingVariants, D.assetPaths);
    var p = assetPath(assetId) || assetPath('END-' + endingId) || assetPath('BG-CH10-MAIN');
    setImageSrc($('ending-art'), p);
    preloadPath(assetId);

    if (unlocked.indexOf(endingId) === -1) {
      unlocked.push(endingId);
      writeJSON(LS_ENDINGS, unlocked);
    }
    removeKey(LS_SAVE);

    var align = Math.round(Math.max(0, Math.min(100, state.alignment)));
    var fLabel = (endingId === 'e1' || endingId === 'e2' || (endingId === 'e8' && !early && state.flags.indexOf('emperor') !== -1)) ? '天命' : '圣眷';
    var keys = E.keyChoices(state, endingId);
    var stats = { troops: state.stats.troops, supplies: state.stats.supplies, favor: state.stats.favor, dread: state.stats.dread };
    currentEndingData = { ending: ending, body: body, early: early || null, assetId: assetId, align: align, stats: stats, keys: keys, favorLabel: fLabel };

    $('ending-tag').textContent = ending.tag || '结局';
    $('ending-code').textContent = (ending.code || endingId.toUpperCase()) + ' · 结局 ' + unlocked.length + '/8';
    $('ending-early').textContent = early
      ? '第' + cnAct(early.act) + '幕末 · 你尚未登上帝位，便已' + (early.reason === 'troops' ? '兵势尽失、众叛亲离' : '忌惮满溢、众叛亲离')
      : '';
    $('ending-title').textContent = ending.title;
    $('ending-subtitle').textContent = ending.subtitle || '';
    $('ending-yearplace').textContent = (ending.year || '') + '　·　' + (ending.place || '');
    $('ending-body').textContent = body;
    $('ending-chron').textContent = stripChronicle(ending.chronicle);
    $('ending-align').textContent = align + '%';
    $('ending-align-note').textContent = alignNote(align) + ' · ' + alignClass(align);
    var fill = $('align-fill');
    fill.style.width = '0%';
    setTimeout(function () { fill.style.width = align + '%'; }, 180);

    $('ending-stats').innerHTML = [
      ['兵势', stats.troops], ['钱粮', stats.supplies], [fLabel, stats.favor], ['忌惮', stats.dread]
    ].map(function (it) {
      return '<div class="ending-stat"><span class="es-label">' + esc(it[0]) + '</span><span class="es-value">' + it[1] + '</span></div>';
    }).join('');
    $('ending-keys').innerHTML = '<div class="keys-head" style="font-size:11px;color:#7a6850;letter-spacing:.1em;margin-bottom:4px;">关键抉择</div>' +
      (keys.length ? keys.map(function (k) {
        return '<div class="key-item"><span class="key-title">' + esc(k.nodeTitle) + '</span><span>' + esc(k.label) + '</span></div>';
      }).join('') : '<div class="key-item"><span>这一局，你什么也没留下。</span></div>');

    showScreen('ending');
    $('ending-scroll').scrollTop = 0;
    sfx('ending');
    vibrate([18, 50, 30]);
  }

  /* ---------- 弹层 ---------- */
  function openModal(title, html, onBind) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = html;
    $('modal').classList.remove('hidden');
    modalOpen = true;
    pauseTimer();
    if (onBind) onBind($('modal-body'));
  }
  function closeModal() {
    if (!modalOpen) return;
    $('modal').classList.add('hidden');
    modalOpen = false;
    resumeTimer();
  }
  function confirmModal(title, message, yesText, onYes) {
    openModal(title,
      '<p class="about-p">' + esc(message) + '</p>' +
      '<div class="share-actions">' +
        '<button class="btn-seal primary" id="confirm-yes" type="button"><span class="btn-main">' + esc(yesText || '确定') + '</span></button>' +
        '<button class="btn-seal ghost" id="confirm-no" type="button"><span class="btn-main">再想想</span></button>' +
      '</div>',
      function (body) {
        $('confirm-yes').addEventListener('click', function () { closeModal(); onYes(); });
        $('confirm-no').addEventListener('click', closeModal);
      });
  }

  function toggleSetting(key, btn) {
    settings[key] = !settings[key];
    saveSettings();
    btn.setAttribute('aria-pressed', settings[key] ? 'true' : 'false');
    btn.textContent = settings[key] ? '开' : '关';
    if (key === 'timer' && screenName === 'game' && currentNode && !lockedChoice && !pendingRecord) {
      if (settings.timer) startTimer(currentNode); else stopTimer();
    }
  }

  function openSettings() {
    function row(key, title, desc) {
      return '<div class="setting-row"><div><div class="setting-title">' + title + '</div><div class="setting-desc">' + desc + '</div></div>' +
        '<button class="switch" type="button" data-setting="' + key + '" aria-pressed="' + (settings[key] ? 'true' : 'false') + '">' + (settings[key] ? '开' : '关') + '</button></div>';
    }
    var html =
      row('timer', '限时抉择', '限时卡 8–10 秒；超时自动按默认选项落子。关闭后不限时。') +
      row('sound', '鼓点与音效', '合成鼓点、纸页与倒计时提示音，无外部音频文件。') +
      row('haptics', '震动反馈', '落子时轻微震动（需设备支持）。') +
      '<div style="margin-top:14px;display:flex;flex-direction:column;gap:8px;">' +
        '<button class="btn-seal ghost" id="btn-clear-save" type="button" style="min-height:44px"><span class="btn-main" style="font-size:14px">清除当前存档</span></button>' +
        '<button class="btn-seal ghost" id="btn-clear-endings" type="button" style="min-height:44px"><span class="btn-main" style="font-size:14px">重置结局图鉴</span></button>' +
      '</div>' +
      '<p class="about-p" style="margin-top:12px;font-size:11px;color:#7a6850;">进度与图鉴保存在本机浏览器；清除浏览器数据会一并清空。</p>';
    openModal('设置', html, function (body) {
      body.querySelectorAll('.switch').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var k = btn.getAttribute('data-setting');
          toggleSetting(k, btn);
          if (k === 'sound' && settings.sound) sfx('page');
        });
      });
      $('btn-clear-save').addEventListener('click', function () {
        confirmModal('清除存档', '清除后下次只能从同州城头重新开始，结局图鉴不受影响。', '清除存档', function () {
          removeKey(LS_SAVE); refreshCover(); toast('存档已清除');
        });
      });
      $('btn-clear-endings').addEventListener('click', function () {
        confirmModal('重置结局图鉴', '已解锁的结局收藏会被清空，不会影响当前存档。', '重置图鉴', function () {
          unlocked = []; writeJSON(LS_ENDINGS, unlocked); refreshCover(); toast('结局图鉴已重置');
        });
      });
    });
  }

  function openGallery() {
    var order = ['e8', 'e7', 'e6', 'e5', 'e4', 'e3', 'e2', 'e1'];
    var html = '<div class="gallery-grid">' + order.map(function (id) {
      var e = nodes[id];
      if (!e) return '';
      var got = unlocked.indexOf(id) !== -1;
      var p = assetPath(D.endingCards[id] || ('END-' + id));
      return '<div class="gallery-item ' + (got ? '' : 'locked') + '">' +
        (p ? '<img class="gallery-thumb" src="' + p + '" alt="">' : '') +
        (got ? '' : '<div class="gallery-lock">未解锁</div>') +
        '<div class="gallery-name">' + (got ? esc(e.code + ' · ' + e.title) : '？？？') + '</div>' +
        '<div class="gallery-sub">' + (got ? esc(e.subtitle) : '尚未抵达的结局') + '</div>' +
        '</div>';
    }).join('') + '</div>' +
      '<p class="about-p" style="margin-top:12px;text-align:center;color:#7a6850;font-size:11px;">已解锁 ' + unlocked.length + ' / 8 · 每个结局名片都可在结算页生成并保存</p>';
    openModal('结局图鉴', html);
  }

  function openHistory() {
    var html;
    if (!state || !state.history || !state.history.length) {
      html = '<div class="history-empty">史书尚未落笔。<br>你的每一个抉择，都会写在这里。</div>';
    } else {
      html = state.history.map(function (h) {
        return '<div class="history-item">' +
          '<div class="hi-head">' + esc(h.nodeTitle || '') + (h.timedOut ? ' · 逾时' : '') + '</div>' +
          '<div class="hi-year">' + esc((h.year || '') + '　' + (h.place || '')) + '</div>' +
          '<div class="hi-choice">▸ ' + esc(h.label) + '</div>' +
          '<div class="hi-conseq">' + esc(h.consequence || '') + '</div>' +
          (h.misleading && h.reveal ? '<div class="hi-chron">敬翔批注：' + esc(h.reveal) + '</div>' : '') +
          (h.chronicle ? '<div class="hi-chron">' + esc(h.chronicle) + '</div>' : '') +
          '</div>';
      }).join('');
    }
    openModal('史书 · 你的抉择', html);
  }

  function openAbout() {
    openModal('史实说明', [
      '<p class="about-p"><b>历史骨架</b>：唐末至后梁（882–912），主要事件取自《旧五代史》《新五代史》《资治通鉴》，如中和二年同州降唐、上源驿之变、灭秦宗权、白马驿之祸、开平建梁与乾化二年宫变。</p>',
      '<p class="about-p"><b>戏剧化</b>：人物对白、心理活动、部分场景与“史臣曰”残卷批注均为本作原创拟古，不是史书原文；每个选项后的“史实小注”标明史实依据与虚构处。</p>',
      '<p class="about-p"><b>玩法</b>：第一人称 POV，60 张事件卡、220 个选项、8 个结局。四项资源：兵势、钱粮、圣眷（称帝后称“天命”）、忌惮；隐藏“历史契合度”记录你与史实的距离。</p>',
      '<p class="about-p"><b>提醒</b>：游戏不提供道德说教，只把每条路的代价摆在桌上。历史人物有其残酷的一面，请把它当作理解乱世的入口，而不是英雄崇拜。</p>',
      '<p class="about-p" style="color:#7a6850;font-size:11px;">美术为 2D 设定稿，人物造型与器物形制含艺术推定，不作为考古复原。</p>',
      '<p class="about-p" style="color:#7a6850;font-size:11px;">本作无账号、无服务端，进度只存本机；隐私政策见官网</p>'
    ].join(''));
  }

  /* ---------- 结局名片（Canvas） ---------- */
  function loadImage(src) {
    return new Promise(function (resolve) {
      if (!src) return resolve(null);
      var img = new Image();
      var done = false;
      function finish(v) { if (!done) { done = true; resolve(v); } }
      img.onload = function () { finish(img); };
      img.onerror = function () { finish(null); };
      setTimeout(function () { finish(null); }, 4500);
      img.src = src;
    });
  }
  function drawCoverImage(ctx, img, x, y, w, h) {
    var iw = img.naturalWidth || img.width;
    var ih = img.naturalHeight || img.height;
    var scale = Math.max(w / iw, h / ih);
    var sw = w / scale, sh = h / scale;
    var sx = (iw - sw) / 2, sy = (ih - sh) / 2;
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }
  function wrapLines(ctx, text, maxWidth, maxLines) {
    var lines = [];
    var cur = '';
    var chars = String(text || '').split('');
    for (var i = 0; i < chars.length; i++) {
      if (chars[i] === '\n') { lines.push(cur); cur = ''; continue; }
      var test = cur + chars[i];
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = chars[i];
        if (lines.length === maxLines) {
          var last = lines[maxLines - 1];
          while (ctx.measureText(last + '…').width > maxWidth && last.length > 1) last = last.slice(0, -1);
          lines[maxLines - 1] = last + '…';
          return lines;
        }
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var l = lines[maxLines - 1];
      while (ctx.measureText(l + '…').width > maxWidth && l.length > 1) l = l.slice(0, -1);
      lines[maxLines - 1] = l + '…';
    }
    return lines;
  }
  function truncateLine(ctx, text, maxWidth) {
    var s = String(text || '');
    if (ctx.measureText(s).width <= maxWidth) return s;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) s = s.slice(0, -1);
    return s + '…';
  }
  function makeCardCanvas() {
    var info = currentEndingData;
    if (!info) return Promise.resolve(null);
    var W = 750, H = 1334;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    if (!ctx) return Promise.resolve(null);
    var SERIF = '"Noto Serif SC","Source Han Serif SC","Songti SC","STSong","SimSun",serif';
    var GEO = 'Georgia,"Times New Roman",serif';

    // 纸底与纤维
    ctx.fillStyle = '#E7D9BC'; ctx.fillRect(0, 0, W, H);
    var seed = 20261230;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var i = 0; i < 170; i++) {
      var yy = rnd() * H;
      ctx.strokeStyle = 'rgba(90,70,45,' + (0.025 + rnd() * 0.035).toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(rnd() * W * 0.3, yy); ctx.lineTo(W * (0.65 + rnd() * 0.35), yy + (rnd() - 0.5) * 4); ctx.stroke();
    }
    for (var j = 0; j < 8; j++) {
      ctx.fillStyle = 'rgba(120,92,55,' + (0.02 + rnd() * 0.03).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(rnd() * W, rnd() * H, 40 + rnd() * 100, 20 + rnd() * 60, rnd() * Math.PI, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(176,138,74,.92)'; ctx.lineWidth = 2; ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.strokeStyle = 'rgba(166,43,31,.45)'; ctx.lineWidth = 1; ctx.strokeRect(34, 34, W - 68, H - 68);

    var imgX = 52, imgY = 54, imgW = 646, imgH = 470;
    var drawImagePromise = (location.protocol === 'file:')
      ? Promise.resolve(null)
      : loadImage(assetPath(info.assetId));

    return drawImagePromise.then(function (img) {
      ctx.save();
      ctx.beginPath(); ctx.rect(imgX, imgY, imgW, imgH); ctx.clip();
      var drew = false;
      if (img) {
        try { drawCoverImage(ctx, img, imgX, imgY, imgW, imgH); drew = true; } catch (e) { drew = false; }
      }
      if (!drew) {
        var g = ctx.createLinearGradient(imgX, imgY, imgX + imgW, imgY + imgH);
        g.addColorStop(0, '#2b2119'); g.addColorStop(1, '#4a3324');
        ctx.fillStyle = g; ctx.fillRect(imgX, imgY, imgW, imgH);
        ctx.fillStyle = 'rgba(231,217,188,.08)';
        ctx.font = '700 160px ' + SERIF; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(info.ending.seal || '梁', imgX + imgW / 2, imgY + imgH / 2);
      }
      var ov = ctx.createLinearGradient(0, imgY + imgH - 230, 0, imgY + imgH);
      ov.addColorStop(0, 'rgba(10,8,7,0)'); ov.addColorStop(1, 'rgba(10,8,7,.92)');
      ctx.fillStyle = ov; ctx.fillRect(imgX, imgY + imgH - 230, imgW, 230);
      ctx.restore();
      ctx.strokeStyle = 'rgba(176,138,74,.8)'; ctx.lineWidth = 2; ctx.strokeRect(imgX, imgY, imgW, imgH);

      // 图上：标签、标题、副题
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#A62B1F'; ctx.fillRect(imgX + 22, imgY + imgH - 152, 128, 34);
      ctx.fillStyle = '#F7EBD3'; ctx.font = '600 20px ' + SERIF;
      ctx.fillText(info.ending.tag || '结局', imgX + 34, imgY + imgH - 134);
      ctx.fillStyle = '#F6E9CE'; ctx.font = '700 56px ' + SERIF;
      ctx.fillText(info.ending.title, imgX + 22, imgY + imgH - 78);
      ctx.fillStyle = '#D2B074'; ctx.font = '500 26px ' + SERIF;
      ctx.fillText(info.ending.subtitle || '', imgX + 22, imgY + imgH - 28);

      // 眉题
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left'; ctx.fillStyle = '#3B332A'; ctx.font = '500 19px ' + SERIF;
      ctx.fillText('五代十国·朱温｜乱世枭雄结局名片', 52, 562);
      ctx.textAlign = 'right'; ctx.fillStyle = '#A62B1F'; ctx.font = '600 19px ' + SERIF;
      ctx.fillText((info.ending.code || '') + ' · ' + info.align + '% 契合', 698, 562);
      ctx.textAlign = 'left'; ctx.strokeStyle = 'rgba(80,60,38,.38)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(52, 578); ctx.lineTo(698, 578); ctx.stroke();

      // 史臣曰
      ctx.fillStyle = '#A62B1F'; ctx.font = '700 18px ' + SERIF; ctx.fillText('史臣曰', 52, 612);
      ctx.fillStyle = '#2B241C'; ctx.font = '400 23px ' + SERIF;
      wrapLines(ctx, stripChronicle(info.ending.chronicle), 580, 3).forEach(function (l, k) {
        ctx.fillText(l, 128, 612 + k * 33);
      });

      // 四维
      var sy = 700, sw = 152, gap = 12;
      var statsArr = [['兵势', info.stats.troops], ['钱粮', info.stats.supplies], [info.favorLabel, info.stats.favor], ['忌惮', info.stats.dread]];
      statsArr.forEach(function (it, k) {
        var x = 52 + k * (sw + gap);
        ctx.fillStyle = 'rgba(255,250,238,.5)'; ctx.fillRect(x, sy, sw, 78);
        ctx.strokeStyle = 'rgba(80,60,38,.32)'; ctx.lineWidth = 1; ctx.strokeRect(x, sy, sw, 78);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#6B5B45'; ctx.font = '400 18px ' + SERIF; ctx.fillText(it[0], x + sw / 2, sy + 26);
        ctx.fillStyle = '#1B1916'; ctx.font = '700 34px ' + GEO; ctx.fillText(String(it[1]), x + sw / 2, sy + 63);
      });
      ctx.textAlign = 'left';

      // 契合度
      var ay = 818;
      ctx.fillStyle = '#6B5B45'; ctx.font = '400 20px ' + SERIF; ctx.fillText('历史契合度', 52, ay);
      ctx.fillStyle = '#A62B1F'; ctx.font = '700 52px ' + GEO; ctx.fillText(info.align + '%', 52, ay + 58);
      ctx.fillStyle = 'rgba(27,25,22,.14)'; ctx.fillRect(242, ay + 20, 456, 12);
      ctx.fillStyle = '#A62B1F'; ctx.fillRect(242, ay + 20, 456 * Math.max(0, Math.min(1, info.align / 100)), 12);
      ctx.fillStyle = '#6B5B45'; ctx.font = '400 18px ' + SERIF; ctx.fillText(alignNote(info.align), 242, ay + 60);

      // 关键抉择
      var ky = 928;
      ctx.fillStyle = '#6B5B45'; ctx.font = '400 18px ' + SERIF; ctx.fillText('关键抉择', 52, ky);
      ky += 33;
      info.keys.slice(0, 3).forEach(function (k) {
        ctx.fillStyle = '#2B241C'; ctx.font = '400 21px ' + SERIF;
        ctx.fillText('· ' + truncateLine(ctx, k.nodeTitle + ' · ' + k.label, 640), 52, ky);
        ky += 31;
      });

      // 分享语
      ctx.fillStyle = '#7A5A3A'; ctx.font = 'italic 400 21px ' + SERIF;
      wrapLines(ctx, '「' + (info.ending.shareLine || '') + '」', 646, 3).forEach(function (l, k) {
        ctx.fillText(l, 52, 1104 + k * 32);
      });

      // 底栏
      ctx.strokeStyle = 'rgba(80,60,38,.32)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(52, 1194); ctx.lineTo(698, 1194); ctx.stroke();
      ctx.fillStyle = '#6B5B45'; ctx.font = '400 20px ' + SERIF;
      ctx.fillText('你的选择，就是史书的一页。', 52, 1238);
      ctx.fillStyle = '#8A7A60'; ctx.font = '400 15px ' + SERIF;
      ctx.fillText((info.ending.year || '') + ' · ' + (info.ending.place || ''), 52, 1270);

      // 朱印
      ctx.save(); ctx.translate(648, 1234); ctx.rotate(-0.06);
      ctx.fillStyle = '#A62B1F'; ctx.fillRect(-34, -34, 68, 68);
      ctx.strokeStyle = 'rgba(255,240,210,.32)'; ctx.lineWidth = 2; ctx.strokeRect(-30, -30, 60, 60);
      ctx.fillStyle = '#F7EBD3'; ctx.font = '700 34px ' + SERIF; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(info.ending.seal || '梁', 0, 2);
      ctx.restore();
      return c;
    });
  }

  function shareTextString() {
    if (!currentEndingData) return '';
    var e = currentEndingData.ending;
    return '我在《五代十国·朱温》里走到了【' + e.title + '·' + e.subtitle + '】，历史契合度 ' + currentEndingData.align + '%。' + (e.shareLine || '');
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.focus(); ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  function openShareModal() {
    if (!currentEndingData) return;
    openModal('乱世枭雄 · 结局名片', '<div class="history-empty">正在研墨落款…</div>');
    makeCardCanvas().then(function (canvas) {
      if (!modalOpen) return;
      if (!canvas) { $('modal-body').innerHTML = '<div class="history-empty">名片生成失败，请重试。</div>'; return; }
      var url;
      try { url = canvas.toDataURL('image/png'); } catch (e) {
        $('modal-body').innerHTML = '<div class="history-empty">当前浏览器限制导出图片，请通过本地服务器打开页面后再试。</div>';
        return;
      }
      $('modal-body').innerHTML =
        '<img class="share-preview" src="' + url + '" alt="结局名片">' +
        '<div class="share-actions">' +
          '<button class="btn-seal primary" id="btn-save-card" type="button"><span class="btn-main">保存结局名片</span><span class="btn-sub">PNG · 750×1334</span></button>' +
          '<button class="btn-seal ghost" id="btn-share-native" type="button" style="min-height:44px"><span class="btn-main" style="font-size:14px">分享给朋友</span></button>' +
          '<button class="btn-seal ghost" id="btn-copy-share" type="button" style="min-height:44px"><span class="btn-main" style="font-size:14px">复制分享文案</span></button>' +
        '</div>' +
        '<p class="about-p" style="margin-top:9px;font-size:11px;color:#7a6850;">也可以长按图片保存到相册。</p>';
      var safeTitle = (currentEndingData.ending.title || '结局').replace(/[\\/:*?"<>|]/g, '');
      $('btn-save-card').addEventListener('click', function () {
        try {
          var a = document.createElement('a');
          a.href = url; a.download = '朱温_' + safeTitle + '_结局名片.png';
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
          toast('结局名片已保存');
        } catch (e) { toast('保存失败，请长按图片保存'); }
      });
      $('btn-copy-share').addEventListener('click', function () {
        copyText(shareTextString()).then(function (ok) { toast(ok ? '分享文案已复制' : '复制失败，请手动长按复制'); });
      });
      $('btn-share-native').addEventListener('click', function () {
        var blobPromise = new Promise(function (resolve) { canvas.toBlob(resolve, 'image/png'); });
        blobPromise.then(function (blob) {
          if (!blob) { toast('无法生成图片'); return; }
          try {
            var file = new File([blob], '朱温_' + safeTitle + '_结局名片.png', { type: 'image/png' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
              navigator.share({ files: [file], title: '五代十国·朱温', text: shareTextString() }).catch(function () {});
            } else {
              toast('当前设备不支持文件分享，请保存图片后发送');
            }
          } catch (e) { toast('当前设备不支持分享，请保存图片'); }
        });
      });
    });
  }

  /* ---------- 开局 / 续读 / 重开 ---------- */
  function newGame(skipConfirm) {
    function go() {
      stopTimer();
      state = E.createInitialState(meta);
      pendingRecord = null;
      lockedChoice = false;
      currentEndingData = null;
      closeModalIfOpen();
      saveState();
      sfx('page');
      renderNode(state.nodeId);
    }
    if (!skipConfirm && hasSave()) {
      confirmModal('重新入帐？', '当前存档会被覆盖，从同州城头重新开始。', '重新开始', go);
    } else {
      go();
    }
  }
  function closeModalIfOpen() {
    if (modalOpen) {
      $('modal').classList.add('hidden');
      modalOpen = false;
    }
  }
  function resumePendingFeedback() {
    var p = state.pending;
    var node = p && nodes[p.nodeId];
    if (!node || node.type !== 'event') {
      delete state.pending;
      renderNode(state.nodeId);
      return;
    }
    var rec = null;
    for (var i = state.history.length - 1; i >= 0; i--) {
      var h = state.history[i];
      if (h.nodeId === p.nodeId && h.optionId === p.optionId) { rec = h; break; }
    }
    if (!rec) {
      delete state.pending;
      renderNode(p.nodeId);
      return;
    }
    stopTimer();
    currentNode = node;
    lockedChoice = true;
    pendingRecord = { node: node, rec: rec };
    var act = E.getAct(meta, node.act);
    $('hud-act').textContent = '第' + cnAct(node.act) + '幕 · ' + (act ? act.title : '');
    $('hud-progress').textContent = String(node.order || 0).padStart(2, '0') + ' / ' + totalEvents;
    showScreen('game');
    setGameBackground(node);
    setPortrait(node, rec.timedOut ? '空洞' : (TONE_EXPR[rec.tone] || '隐忍'));
    updateStats(null, node.act);
    renderFeedback(node, rec);
  }
  function continueGame() {
    var s = loadSave();
    if (!s) { toast('没有可续读的存档'); refreshCover(); return; }
    state = s;
    pendingRecord = null;
    lockedChoice = false;
    closeModalIfOpen();
    showLoadingBrief();
    if (state.pending) { resumePendingFeedback(); return; }
    if (state.interlude && nodes[state.interlude.nextNodeId]) {
      var nx = nodes[state.interlude.nextNodeId];
      lockedChoice = true;
      showInterlude(state.interlude.prevAct, nx, { messages: state.interlude.messages || [] });
      return;
    }
    renderNode(state.nodeId);
  }
  function showLoadingBrief() {
    var el = $('loading');
    el.classList.remove('hidden');
    setTimeout(function () { el.classList.add('hidden'); }, 260);
  }

  /* ---------- 初始化与事件 ---------- */
  function bindEvents() {
    $('btn-start').addEventListener('click', function () { ensureAudio(); sfx('page'); newGame(false); });
    $('btn-resume').addEventListener('click', function () { ensureAudio(); continueGame(); });
    $('btn-gallery').addEventListener('click', function () { ensureAudio(); openGallery(); });
    $('btn-settings-cover').addEventListener('click', function () { ensureAudio(); openSettings(); });
    $('btn-about').addEventListener('click', function () { openAbout(); });
    $('btn-history').addEventListener('click', function () { openHistory(); });
    $('btn-settings').addEventListener('click', function () { openSettings(); });
    $('btn-interlude').addEventListener('click', function () {
      if (!interludeNext) return;
      var id = interludeNext; interludeNext = null;
      if (state) delete state.interlude;
      lockedChoice = false;
      renderNode(id);
    });
    $('btn-share-card').addEventListener('click', function () { ensureAudio(); sfx('page'); openShareModal(); });
    $('btn-replay').addEventListener('click', function () { ensureAudio(); newGame(true); });
    $('btn-ending-history').addEventListener('click', openHistory);
    $('btn-ending-gallery').addEventListener('click', openGallery);
    $('btn-ending-home').addEventListener('click', function () { refreshCover(); showScreen('cover'); });
    $('modal-close').addEventListener('click', closeModal);
    $('modal').addEventListener('click', function (e) { if (e.target === $('modal')) closeModal(); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) pauseTimer(); else resumeTimer();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modalOpen) { closeModal(); return; }
      if (modalOpen) return;
      if (screenName === 'interlude' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        $('btn-interlude').click();
        return;
      }
      if (screenName === 'game' && currentNode && !lockedChoice && !pendingRecord) {
        var idx = -1;
        var key = e.key.toLowerCase();
        if (key >= '1' && key <= '4') idx = parseInt(key, 10) - 1;
        if (key >= 'a' && key <= 'd') idx = key.charCodeAt(0) - 97;
        if (idx >= 0 && currentNode.options && currentNode.options[idx]) {
          chooseOption(currentNode.options[idx].id, false);
        }
      } else if (pendingRecord && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        continueAfterFeedback();
      }
    });
  }

  function init() {
    loadSettings();
    buildStats();
    bindEvents();
    refreshCover();
    showScreen('cover');
  }

  init();

  /* TapTap Play 适配 */
  window.__zwHooks = {
    pause: function () { try { pauseTimer(); } catch (e) {} },
    resume: function () { try { resumeTimer(); } catch (e) {} },
    restart: function () { try { newGame(true); } catch (e) {} },
    screen: function () { var a = document.querySelector('.screen.active'); return a ? a.id : ''; }
  };
})();
