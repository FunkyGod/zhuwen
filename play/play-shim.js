/* ============================================================
 * 《五代十国·朱温》TapTap Play 适配层
 * 游戏在 feed 里跑在独立来源的沙箱 iframe 中：没有 localStorage、没有网络、
 * 只能通过 postMessage 和宿主说话。本脚本负责：
 *   1. 用 window.name 里的 feedStore 模拟 localStorage（存档、图鉴、设置）
 *   2. 向宿主报 ready / state 心跳，接收 init / run / mode / restart / safe / mute
 *   3. 把安全区写进 CSS 变量，避免被顶栏、底部信息和右侧栏压住
 *   4. feed 里的自动演示（AI 自动落子），玩家接管后立即停止
 * ============================================================ */
(function () {
  'use strict';

  var IN_FEED = window.parent !== window;
  var send = function (type, payload) {
    if (!IN_FEED) return;
    try { parent.postMessage(Object.assign({ __g: 1, type: type }, payload || {}), '*'); } catch (e) {}
  };

  /* ---------- 1. 存档：window.name + store 消息 ---------- */
  function readFeedStore() {
    try {
      var raw = JSON.parse(window.name || '{}');
      return (raw && raw.feedStore) || {};
    } catch (e) { return {}; }
  }
  if (IN_FEED) {
    var store = readFeedStore();
    var push = function () { send('store', { data: store }); };
    var shim = {
      getItem: function (k) {
        if (k === '__zw_probe__') return null;
        return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null;
      },
      setItem: function (k, v) { store[k] = String(v); push(); },
      removeItem: function (k) { delete store[k]; push(); },
      clear: function () { store = {}; push(); },
      key: function (i) { var ks = Object.keys(store); return i < ks.length ? ks[i] : null; }
    };
    Object.defineProperty(shim, 'length', { get: function () { return Object.keys(store).length; } });
    try {
      Object.defineProperty(window, 'localStorage', { value: shim, configurable: true });
    } catch (e) {
      try { window.localStorage = shim; } catch (e2) {}
    }
  }

  /* ---------- 2. 运行状态 ---------- */
  var feed = {
    mode: IN_FEED ? 'ai' : 'human',
    running: !IN_FEED,
    muted: false
  };
  var heartbeat = null;
  var autoTimer = null;

  function safeArea() {
    var st = document.documentElement.style;
    if (!st.getPropertyValue('--safe-t')) st.setProperty('--safe-t', '0px');
    if (!st.getPropertyValue('--safe-b')) st.setProperty('--safe-b', '0px');
    if (!st.getPropertyValue('--safe-r')) st.setProperty('--safe-r', '0px');
  }

  function label() {
    var scr = document.querySelector('.screen.active');
    if (!scr) return '五代十国·朱温';
    if (scr.id === 'screen-cover') return '封面 · 入帐';
    if (scr.id === 'screen-ending') return '结局';
    var title = document.querySelector('.doc-title, .card-title, h2');
    return (scr.id === 'screen-game' ? '事件卡' : '残卷') + (title && title.textContent ? ' · ' + title.textContent.trim().slice(0, 18) : '');
  }

  function pushState(force) {
    send('state', {
      label: label(),
      audio: 'none',
      screen: (document.querySelector('.screen.active') || {}).id || '',
      auto: feed.mode === 'ai' && !!autoTimer
    });
  }

  /* ---------- 2.5 标题本地化 ---------- */
  function syncTitle() {
    try {
      var tr = window.xdI18n && window.xdI18n.t ? window.xdI18n.t('_meta.title') : '';
      if (tr && tr !== '_meta.title') document.title = tr;
    } catch (e) {}
  }
  syncTitle();
  setTimeout(syncTitle, 400);

  /* ---------- 3. feed 自动演示：自动入帐、自动落子、自动翻页 ---------- */
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  function tick() {
    if (feed.mode !== 'ai' || !feed.running || document.hidden) return;
    var cover = document.getElementById('btn-start');
    var cont = document.getElementById('btn-continue');
    var opts = document.querySelectorAll('.option-btn');
    if (document.getElementById('screen-cover') && document.getElementById('screen-cover').classList.contains('active')) {
      if (cover) cover.click();
      return;
    }
    if (cont) { cont.click(); return; }
    if (opts && opts.length) {
      // 演示时更偏向史实项，让观众看到“顺着史书走”的样子
      var hist = document.querySelector('.option-btn[data-tone="historical"], .option-btn.historical');
      (hist || pick(Array.prototype.slice.call(opts))).click();
    }
  }

  function startAuto() {
    if (autoTimer || !IN_FEED) return;
    autoTimer = setInterval(tick, 2300);
    setTimeout(tick, 900);
  }
  function stopAuto() {
    if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
  }

  /* ---------- 4. 宿主消息 ---------- */
  window.addEventListener('message', function (e) {
    var m = e.data;
    if (!m || !m.__h || e.source !== window.parent) return;
    switch (m.type) {
      case 'init':
        if (m.safe) applySafe(m.safe);
        feed.mode = m.mode || 'ai';
        feed.muted = !!m.muted;
        if (feed.mode === 'human') { stopAuto(); if (window.__zwHooks) window.__zwHooks.resume(); }
        else startAuto();
        send('ready', { label: label(), audio: 'none' });
        break;
      case 'run':
        feed.running = !!m.on;
        if (!feed.running) {
          stopAuto();
          if (window.__zwHooks) window.__zwHooks.pause();
        } else {
          if (feed.mode === 'ai') startAuto(); else if (window.__zwHooks) window.__zwHooks.resume();
        }
        break;
      case 'mode':
        feed.mode = m.mode || 'human';
        if (feed.mode === 'human') {
          stopAuto();
          if (window.__zwHooks) window.__zwHooks.resume();
        } else {
          startAuto();
        }
        pushState(true);
        break;
      case 'restart':
        if (window.__zwHooks) window.__zwHooks.restart();
        if (feed.mode === 'ai') startAuto();
        break;
      case 'safe':
        applySafe(m.safe || {});
        break;
      case 'mute':
        feed.muted = !!m.muted;
        if (window.__zwHooks) window.__zwHooks.muted = feed.muted;
        break;
      case 'unlock':
        break;
    }
  });

  function applySafe(s) {
    var st = document.documentElement.style;
    st.setProperty('--safe-t', ((s && s.top) || 0) + 'px');
    st.setProperty('--safe-b', ((s && s.bottom) || 0) + 'px');
    st.setProperty('--safe-r', ((s && s.right) || 0) + 'px');
  }

  /* ---------- 5. 启动 ---------- */
  safeArea();
  window.addEventListener('load', function () {
    setTimeout(function () {
      if (!IN_FEED) return;
      send('ready', { label: label(), audio: 'none' });
      if (heartbeat) clearInterval(heartbeat);
      heartbeat = setInterval(function () { if (feed.running) pushState(); }, 1000);
      if (feed.mode === 'ai') startAuto();
    }, 320);
  });
})();
