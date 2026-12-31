// Feed 页：《五代十国·朱温》沉浸流。
// 只用独立单击：点一个选项 → 立刻在内容区显示这一刀的代价；再点“入帐”进入详情页跑完整一局。
// 不弹窗、不出 Toast、不展开面板，反馈都在原位更新。

import { DATA } from '../data/story.js';
import { cover, wrap, roundRect, W, H } from './card-ui.js';

const TAP_SLOP = 22;
const TAP_TIME = 750;

export function createScene() {
  let app = null;
  let assets = null;
  let press = null;
  let picked = null; // { id, label, consequence }
  let layout = null;
  let dirty = true;

  const node = DATA.nodes[DATA.meta.startNode];
  const bgId = (DATA.cards[node.id] || {}).bg;

  function familyOf() {
    return 'sans-serif';
  }

  function metrics() {
    if (layout && !dirty) return layout;
    const box = app.box || { left: 0, top: 0, right: W, bottom: H, width: W, height: H, cx: W / 2 };
    const pad = Math.max(18, Math.min(34, box.width * 0.045));
    const x = box.left + pad;
    const w = Math.max(220, box.width - pad * 2);
    const titleY = box.top + Math.max(46, box.height * 0.06);
    const hookY = titleY + Math.max(120, box.height * 0.09);
    const listH = Math.max(300, Math.min(430, box.height * 0.40));
    const refuse = box.bottom - 18;
    layout = { box, x, w, titleY, hookY, listTop: refuse - listH, listH };
    dirty = false;
    return layout;
  }

  function optionRects() {
    const m = metrics();
    const list = node.options.slice(0, 4);
    const gap = 14;
    const h = Math.min(112, (m.listH - gap * (list.length - 1)) / list.length);
    return list.map((o, i) => ({
      opt: o,
      x: m.x,
      y: m.listTop + i * (h + gap),
      w: m.w,
      h,
    }));
  }

  function entryRect() {
    const m = metrics();
    const h = 96;
    return { x: m.x, y: m.box.bottom - 18 - h, w: m.w, h };
  }

  function hit(rect, p) {
    return p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h;
  }

  return {
    mount(host) {
      app = host;
      assets = app.createAssets();
      press = null;
      picked = null;
      dirty = true;
    },
    unmount() {
      assets?.dispose();
      assets = null;
      app = null;
      picked = null;
    },
    onLayout(sizeChanged) {
      if (sizeChanged) press = null;
      dirty = true;
    },
    cancelPress() { press = null; },
    update(dt) { return false; },

    onPointer(type, p, e) {
      if (!app) return;
      if (type === 'pointerdown') {
        if (e.timeStamp - (press?.time || 0) > TAP_TIME) press = null;
        const targets = picked ? [{ kind: 'entry', rect: entryRect() }]
          : optionRects().map((r) => ({ kind: 'option', rect: r, opt: r.opt }));
        const found = targets.find((t) => hit(t.rect, p));
        if (found) {
          press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, moved: false, target: found };
          app.invalidate();
        }
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP) {
        press.moved = true;
        app.invalidate();
      }
      let action;
      if (type === 'pointerup' && !press.moved && e.timeStamp - press.time <= TAP_TIME) {
        const t = press.target;
        const still = hit(t.rect, p);
        if (still && t.kind === 'option') {
          picked = { id: t.opt.id, label: t.opt.label, consequence: t.opt.consequence || '' };
          app.vibrate();
          app.invalidate();
        }
        if (still && t.kind === 'entry') action = 'enter-detail';
      }
      if (type === 'pointerup' || type === 'pointercancel') {
        press = null;
        app.invalidate();
      }
      return action;
    },

    render(ctx = app?.ctx) {
      if (!app) return;
      const family = familyOf();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#0B0908';
      ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
      app.applyDesignTransform(ctx);

      const m = metrics();
      // 背景：整块画布铺满，暗角靠两层不透明色块，避免每帧新建渐变
      const img = bgId ? assets.get('assets/' + bgId + '.jpg') : null;
      const vw = app.canvas.width / (app.canvas.height / H > 0 ? app.canvas.height / H : 1);
      cover(ctx, img, 0, 0, Math.max(W, vw), H);
      ctx.fillStyle = 'rgba(10,8,7,0.42)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(10,8,7,0.72)';
      ctx.fillRect(0, m.titleY + 250, W, H);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // 标题
      ctx.fillStyle = '#F3E9D2';
      ctx.font = 'bold 74px ' + family;
      ctx.fillText('五代十国 · 朱温', W / 2, m.titleY);
      ctx.fillStyle = '#C79A5B';
      ctx.font = '30px ' + family;
      ctx.fillText('乱 世 枭 雄 · 互动图文', W / 2, m.titleY + 62);

      // 开场白
      ctx.fillStyle = 'rgba(232,220,198,0.82)';
      const hookFit = (() => {
        for (const size of [27, 25, 23, 21]) {
          ctx.font = size + 'px ' + family;
          const lines = wrap(ctx, DATA.meta.hook || '', m.w);
          if (lines.length <= 3) return { size, lines, lh: Math.round(size * 1.6) };
        }
        ctx.font = '21px ' + family;
        const lines = wrap(ctx, DATA.meta.hook || '', m.w).slice(0, 3);
        return { size: 21, lines, lh: 34 };
      })();
      hookFit.lines.forEach((line, i) => {
        ctx.font = hookFit.size + 'px ' + family;
        ctx.fillText(line, W / 2, m.hookY + i * hookFit.lh);
      });

      const pressedKind = press && !press.moved ? press.target.kind : null;

      if (!picked) {
        // 四个抉择
        ctx.textAlign = 'left';
        optionRects().forEach((r, i) => {
          const pressed = pressedKind === 'option' && press?.target?.opt?.id === r.opt.id;
          ctx.fillStyle = pressed ? 'rgba(142,43,32,0.92)' : 'rgba(28,23,18,0.86)';
          roundRect(ctx, r.x, r.y, r.w, r.h, 10);
          ctx.fill();
          ctx.strokeStyle = pressed ? '#E7C79A' : 'rgba(170,140,96,0.5)';
          ctx.lineWidth = pressed ? 3 : 2;
          ctx.stroke();
          // 甲 乙 丙 丁
          ctx.fillStyle = '#C0453A';
          ctx.font = 'bold 30px ' + family;
          ctx.textAlign = 'center';
          ctx.fillText('甲乙丙丁'[i] || String(i + 1), r.x + 40, r.y + r.h / 2);
          ctx.textAlign = 'left';
          ctx.fillStyle = '#EDE2CB';
          const size = r.h > 92 ? 28 : 25;
          ctx.font = size + 'px ' + family;
          const lines = wrap(ctx, r.opt.label, r.w - 96).slice(0, 2);
          const lh = Math.round(size * 1.35);
          const startY = r.y + r.h / 2 - ((lines.length - 1) * lh) / 2;
          lines.forEach((line, k) => ctx.fillText(line, r.x + 74, startY + k * lh));
        });
        ctx.fillStyle = 'rgba(220,206,182,0.5)';
        ctx.textAlign = 'center';
        ctx.font = '22px ' + family;
        ctx.fillText('点一个抉择，先看这一刀的代价', W / 2, m.listTop - 26);
      } else {
        // 代价：朱批后原位显示
        const area = { x: m.x, y: m.listTop - 10, w: m.w, h: m.box.bottom - m.listTop - 130 };
        ctx.fillStyle = 'rgba(246,236,211,0.94)';
        roundRect(ctx, area.x, area.y, area.w, area.h, 12);
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#8E2B20';
        ctx.font = 'bold 24px ' + family;
        ctx.fillText('朱批已落 · ' + picked.label, area.x + 22, area.y + 34);
        ctx.fillStyle = '#2B241B';
        let size = 27;
        let lines = wrap(ctx, picked.consequence, area.w - 44);
        while (lines.length * Math.round(size * 1.62) > area.h - 76 && size > 19) {
          size -= 2;
          ctx.font = size + 'px ' + family;
          lines = wrap(ctx, picked.consequence, area.w - 44);
        }
        ctx.font = size + 'px ' + family;
        const lh = Math.round(size * 1.62);
        lines.forEach((line, i) => ctx.fillText(line, area.x + 22, area.y + 78 + i * lh));

        // 入帐：进入详情页
        const e = entryRect();
        const pressed = pressedKind === 'entry';
        ctx.fillStyle = pressed ? '#7A241B' : 'rgba(142,43,32,0.95)';
        roundRect(ctx, e.x, e.y, e.w, e.h, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(231,199,154,0.8)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#F6ECD3';
        ctx.font = 'bold 38px ' + family;
        ctx.fillText('入 帐 · 走完这一生', e.x + e.w / 2, e.y + e.h / 2 - 10);
        ctx.fillStyle = 'rgba(246,236,211,0.72)';
        ctx.font = '22px ' + family;
        ctx.fillText('60 张事件卡 · 220 个抉择 · 8 个结局', e.x + e.w / 2, e.y + e.h / 2 + 26);
      }
    },
  };
}
