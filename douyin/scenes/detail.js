// 详情页：完整的一局。60 张事件卡、限时卡、朱批代价、幕间结算与 8 个结局。
// 只用单击：点选项 → 看代价 → 点继续。限时卡超时按默认项落子。

import { DATA } from '../data/story.js';
import { cover, wrap, roundRect, chip, W, H } from './card-ui.js';

const TAP_SLOP = 22;
const TAP_TIME = 750;
const E = () => window.ZWEngine;

export function createScene() {
  let app = null;
  let assets = null;
  let press = null;
  let layout = null;
  let dirty = true;

  let state = null;
  let phase = 'card';       // card | feedback | ending
  let node = null;
  let rec = null;
  let ending = null;
  let timer = null;         // { left, total }
  let actBanner = 0;

  const meta = DATA.meta;
  const nodes = DATA.nodes;

  function familyOf() { return 'sans-serif'; }

  function startRun() {
    const eng = E();
    state = eng.createInitialState(meta);
    phase = 'card';
    rec = null;
    ending = null;
    actBanner = 0;
    go(nodes[meta.startNode]);
  }

  function go(n) {
    node = n;
    if (!n) { return; }
    if (n.type === 'ending') { phase = 'ending'; ending = n; timer = null; return; }
    phase = 'card';
    rec = null;
    timer = n.timer ? { left: n.timer.seconds, total: n.timer.seconds } : null;
  }

  function choose(optionId, timedOut) {
    if (phase !== 'card' || !node) return;
    const eng = E();
    const opt = eng.getOption(node, optionId);
    if (!opt) return;
    rec = eng.applyOption(state, node, optionId, { timedOut: !!timedOut });
    timer = null;
    phase = 'feedback';
    app.vibrate();
  }

  function advance() {
    if (phase !== 'feedback' || !rec) return;
    const prev = node;
    const next = rec.next;
    rec = null;
    if (next === meta.resolveToken) {
      const id = E().resolveEnding(state, meta);
      go(nodes[id] || nodes['e1']);
      return;
    }
    const nn = nodes[next];
    if (!nn) return;
    if (nn.act !== prev.act) {
      const cp = E().applyCheckpoint(state, prev.act, meta);
      if (cp && cp.goto) { go(nodes[cp.goto] || nodes['e1']); return; }
      actBanner = 3.2;
    }
    go(nn);
  }

  function bgOf(n) {
    const card = n && DATA.cards[n.id];
    return card && card.bg ? card.bg : 'BG-CH01-MAIN';
  }

  function portraitOf(n) {
    if (!n) return null;
    const act = n.act || 1;
    const set = act >= 5 ? DATA.portraits.old : act <= 1 ? DATA.portraits.young : DATA.portraits.prime;
    return set && set['隐忍'] ? set['隐忍'] : null;
  }

  function metrics() {
    if (layout && !dirty) return layout;
    const box = app.box || { left: 0, top: 0, right: W, bottom: H, width: W, height: H, cx: W / 2 };
    const pad = Math.max(16, Math.min(30, box.width * 0.04));
    const x = box.left + pad;
    const w = Math.max(240, box.width - pad * 2);
    const headTop = box.top + 6;
    const headH = 96;
    const panelTop = headTop + headH + 10;
    const panelBottom = box.bottom - 8;
    layout = { box, x, w, headTop, headH, panelTop, panelBottom };
    dirty = false;
    return layout;
  }

  function optionRects() {
    const m = metrics();
    const opts = (node && node.options) ? node.options.slice(0, 4) : [];
    const bottom = m.panelBottom - 10;
    const gap = 12;
    const h = Math.min(104, (Math.min(430, (m.panelBottom - m.panelTop) * 0.44) - gap * 3) / Math.max(1, opts.length));
    const top = bottom - (opts.length * h + (opts.length - 1) * gap);
    return opts.map((o, i) => ({ opt: o, x: m.x, y: top + i * (h + gap), w: m.w, h }));
  }

  function continueRect() {
    const m = metrics();
    const h = 92;
    return { x: m.x, y: m.panelBottom - 12 - h, w: m.w, h };
  }

  function hit(r, p) {
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }

  return {
    mount(host) {
      app = host;
      assets = app.createAssets();
      press = null;
      dirty = true;
      startRun();
    },
    unmount() {
      assets?.dispose();
      assets = null;
      app = null;
      timer = null;
      press = null;
    },
    onLayout(sizeChanged) {
      if (sizeChanged) press = null;
      dirty = true;
    },
    cancelPress() { press = null; },

    update(dt) {
      if (actBanner > 0) actBanner = Math.max(0, actBanner - dt);
      if (phase !== 'card' || !timer) return actBanner > 0;
      timer.left -= dt;
      if (timer.left <= 0) {
        timer.left = 0;
        const fallback = (node.timer && node.timer.timeoutOption) || (node.options[0] && node.options[0].id);
        choose(fallback, true);
        app.invalidate();
      }
      return true;
    },

    onPointer(type, p, e) {
      if (!app) return;
      if (type === 'pointerdown') {
        if (e.timeStamp - (press?.time || 0) > TAP_TIME) press = null;
        let rects = [];
        if (phase === 'card') rects = optionRects();
        else if (phase === 'feedback') rects = [continueRect()];
        else if (phase === 'ending') rects = [continueRect()];
        const found = rects.find((r) => hit(r, p));
        if (found) {
          press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, moved: false, rect: found, opt: found.opt };
          app.invalidate();
        }
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP) press.moved = true;
      if (type === 'pointerup' && !press.moved && e.timeStamp - press.time <= TAP_TIME && hit(press.rect, p)) {
        if (phase === 'card' && press.opt) choose(press.opt.id, false);
        else if (phase === 'feedback') advance();
        else if (phase === 'ending') startRun();
        app.invalidate();
      }
      if (type === 'pointerup' || type === 'pointercancel') {
        press = null;
        app.invalidate();
      }
    },

    render(ctx = app?.ctx) {
      if (!app || !node) return;
      const family = familyOf();
      const m = metrics();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#0B0908';
      ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
      app.applyDesignTransform(ctx);

      const bg = bgOf(phase === 'ending' ? null : node);
      const vw = app.canvas.width / (app.canvas.height / H);
      cover(ctx, assets.get('assets/' + bg + '.jpg'), 0, 0, Math.max(W, vw), H);
      ctx.fillStyle = 'rgba(10,8,7,0.46)';
      ctx.fillRect(0, 0, W, H);

      // 顶部状态
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const act = E().getAct(meta, node.act || 1);
      ctx.fillStyle = 'rgba(246,236,211,0.72)';
      ctx.font = '24px ' + family;
      const actLabel = '第' + '一二三四五'[(node.act || 1) - 1] + '幕 · ' + ((act && act.title) || '');
      ctx.fillText(actLabel, m.x, m.headTop + 22);
      if (state) {
        const idx = (state.history || []).length;
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(246,236,211,0.5)';
        ctx.font = '22px ' + family;
        const shown = Math.min(60, Math.max(1, idx + (phase === 'card' ? 1 : 0)));
        ctx.fillText('第 ' + shown + ' / 60 张', m.x + m.w, m.headTop + 22);
      }

      // 四项数值
      if (state && state.stats) {
        const keys = [['troops', '兵势'], ['supplies', '钱粮'], ['favor', (node.act || 1) >= 5 ? '天命' : '圣眷'], ['dread', '忌惮']];
        const gap = 8;
        const cw = (m.w - gap * 3) / 4;
        keys.forEach(([k, label], i) => {
          const v = Math.max(0, Math.min(100, state.stats[k] | 0));
          chip(ctx, m.x + i * (cw + gap), m.headTop + 44, cw, 52, label, v, family, k === 'dread' && v >= 70);
        });
      }

      // 纸面
      const panel = { x: m.x - 2, y: m.panelTop, w: m.w + 4, h: m.panelBottom - m.panelTop };
      ctx.fillStyle = 'rgba(247,238,215,0.95)';
      roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 14);
      ctx.fill();

      const inner = { x: m.x + 22, w: m.w - 44 };

      if (phase === 'ending') {
        renderEnding(ctx, family, m, inner);
        return;
      }

      // 卡头
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8E2B20';
      ctx.font = '22px ' + family;
      const doc = (node.docTitle || '') + (node.docStamp ? '  〔' + node.docStamp + '〕' : '');
      ctx.fillText(doc.slice(0, 26), inner.x, m.panelTop + 30);

      ctx.fillStyle = '#241E16';
      ctx.font = 'bold 40px ' + family;
      ctx.fillText(node.title || '', inner.x, m.panelTop + 74);

      ctx.fillStyle = '#7C6A52';
      ctx.font = '20px ' + family;
      ctx.fillText(((node.year || '') + '  ·  ' + (node.place || '')).slice(0, 40), inner.x, m.panelTop + 108);

      // 正文区域 & 选项区域分界
      const optionsTop = optionRects().length ? optionRects()[0].y : m.panelBottom - 110;
      const bodyTop = m.panelTop + 134;
      const bodyH = optionsTop - bodyTop - 14;

      if (phase === 'feedback' && rec) {
        ctx.fillStyle = '#8E2B20';
        ctx.font = 'bold 24px ' + family;
        ctx.fillText('朱批已落 · ' + (rec.label || ''), inner.x, bodyTop + 10);
        // 数值变化
        const chips = E().summarizeEffects(rec.deltas || {});
        let cx = inner.x;
        ctx.font = '20px ' + family;
        const cy = bodyTop + 46;
        chips.slice(0, 5).forEach((d) => {
          const label = d.key === 'alignment' ? '史笔' : (E().LABELS[d.key] || d.key);
          const text = label + ' ' + (d.value > 0 ? '+' : '') + d.value;
          const w = ctx.measureText(text).width + 26;
          ctx.fillStyle = d.value > 0 ? 'rgba(60,110,70,0.16)' : 'rgba(150,50,36,0.16)';
          roundRect(ctx, cx, cy - 16, w, 34, 8);
          ctx.fill();
          ctx.fillStyle = d.value > 0 ? '#2F6B3C' : '#8E2B20';
          ctx.fillText(text, cx + 13, cy + 2);
          cx += w + 8;
        });
        ctx.fillStyle = '#2B241B';
        let size = 28;
        ctx.font = size + 'px ' + family;
        let lines = wrap(ctx, rec.consequence || '', inner.w);
        const room = bodyH - 96;
        while (lines.length * Math.round(size * 1.62) > room && size > 18) {
          size -= 1;
          ctx.font = size + 'px ' + family;
          lines = wrap(ctx, rec.consequence || '', inner.w);
        }
        const lh = Math.round(size * 1.62);
        const maxLines = Math.max(1, Math.floor(room / lh));
        lines.slice(0, maxLines).forEach((line, i) => ctx.fillText(line, inner.x, bodyTop + 86 + i * lh));

        // 继续
        const c = continueRect();
        ctx.fillStyle = 'rgba(142,43,32,0.95)';
        roundRect(ctx, c.x, c.y, c.w, c.h, 10);
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#F6ECD3';
        ctx.font = 'bold 36px ' + family;
        ctx.fillText('继 续 · 翻到下一页', c.x + c.w / 2, c.y + c.h / 2);
        ctx.textAlign = 'left';
        return;
      }

      // 事件卡正文
      ctx.fillStyle = '#2B241B';
      let size = 28;
      ctx.font = size + 'px ' + family;
      let lines = wrap(ctx, node.body || '', inner.w);
      while (lines.length * Math.round(size * 1.62) > bodyH && size > 18) {
        size -= 1;
        ctx.font = size + 'px ' + family;
        lines = wrap(ctx, node.body || '', inner.w);
      }
      const lh = Math.round(size * 1.62);
      const maxLines = Math.max(1, Math.floor(bodyH / lh));
      lines.slice(0, maxLines).forEach((line, i) => ctx.fillText(line, inner.x, bodyTop + i * lh));

      // 限时卡：右上角倒计时
      if (timer) {
        const sec = Math.ceil(timer.left);
        const cx = inner.x + inner.w - 26;
        const cy = m.panelTop + 34;
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, Math.PI * 2);
        ctx.fillStyle = timer.left <= 3 ? 'rgba(142,43,32,0.92)' : 'rgba(40,33,26,0.86)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(199,154,91,0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (timer.left / timer.total));
        ctx.stroke();
        ctx.fillStyle = '#F6ECD3';
        ctx.font = 'bold 26px ' + family;
        ctx.textAlign = 'center';
        ctx.fillText(String(sec), cx, cy + 1);
        ctx.textAlign = 'left';
      }

      // 选项
      optionRects().forEach((r, i) => {
        const pressed = press && !press.moved && press.opt && press.opt.id === r.opt.id;
        ctx.fillStyle = pressed ? '#7A241B' : 'rgba(38,31,24,0.9)';
        roundRect(ctx, r.x, r.y, r.w, r.h, 10);
        ctx.fill();
        ctx.strokeStyle = pressed ? '#E7C79A' : 'rgba(170,140,96,0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#C0453A';
        ctx.font = 'bold 26px ' + family;
        ctx.fillText('甲乙丙丁'[i] || String(i + 1), r.x + 36, r.y + r.h / 2);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#EDE2CB';
        const fs = r.h > 92 ? 26 : 23;
        ctx.font = fs + 'px ' + family;
        const ls = wrap(ctx, r.opt.label, r.w - 88).slice(0, 2);
        const lhh = Math.round(fs * 1.32);
        const sy = r.y + r.h / 2 - ((ls.length - 1) * lhh) / 2;
        ls.forEach((line, k) => ctx.fillText(line, r.x + 68, sy + k * lhh));
      });

      // 幕间提示
      if (actBanner > 0) {
        ctx.fillStyle = 'rgba(20,16,12,' + Math.min(0.92, actBanner / 1.2) + ')';
        roundRect(ctx, m.x, m.panelTop + 30, m.w, 96, 12);
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#E7C79A';
        ctx.font = 'bold 34px ' + family;
        ctx.fillText(actLabel, m.x + m.w / 2, m.panelTop + 78);
      }
    },
  };

  function renderEnding(ctx, family, m, inner) {
    const e = ending;
    const art = DATA.endingArt[e.id];
    const img = art ? assets.get('assets/' + art + '.jpg') : null;
    if (img && (img.naturalWidth || img.width)) {
      const h = Math.min(360, (m.panelBottom - m.panelTop) * 0.42);
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      // 容器不允许 ctx.clip，用源矩形裁切（等比如 cover）
      const scale = Math.max(inner.w / iw, h / ih);
      const sw = inner.w / scale;
      const sh = h / scale;
      ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, inner.x, m.panelTop + 18, inner.w, h);
      m.artBottom = m.panelTop + 18 + h;
    } else {
      m.artBottom = m.panelTop + 20;
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8E2B20';
    ctx.font = '22px ' + family;
    ctx.fillText((e.tag || '结局') + '  ·  ' + (e.code || ''), inner.x, m.artBottom + 34);
    ctx.fillStyle = '#241E16';
    ctx.font = 'bold 44px ' + family;
    ctx.fillText(e.title || '', inner.x, m.artBottom + 82);
    ctx.fillStyle = '#7C6A52';
    ctx.font = '20px ' + family;
    ctx.fillText(((e.year || '') + '  ·  ' + (e.place || '')).slice(0, 40), inner.x, m.artBottom + 116);

    const bodyTop = m.artBottom + 146;
    const c = continueRect();
    const room = c.y - bodyTop - 12;
    ctx.fillStyle = '#2B241B';
    let size = 26;
    ctx.font = size + 'px ' + family;
    let lines = wrap(ctx, (e.body || '') + (e.chronicle ? '\n' + e.chronicle : ''), inner.w);
    while (lines.length * Math.round(size * 1.6) > room && size > 17) {
      size -= 1;
      ctx.font = size + 'px ' + family;
      lines = wrap(ctx, (e.body || '') + (e.chronicle ? '\n' + e.chronicle : ''), inner.w);
    }
    const lh = Math.round(size * 1.6);
    const maxLines = Math.max(1, Math.floor(room / lh));
    lines.slice(0, maxLines).forEach((line, i) => ctx.fillText(line, inner.x, bodyTop + i * lh));

    ctx.fillStyle = 'rgba(142,43,32,0.95)';
    roundRect(ctx, c.x, c.y, c.w, c.h, 10);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F6ECD3';
    ctx.font = 'bold 34px ' + family;
    ctx.fillText('再走一遭 · 换个结局', c.x + c.w / 2, c.y + c.h / 2);
  }
}
