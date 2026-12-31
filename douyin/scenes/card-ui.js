// 画布上的排版小工具：折行、等比缩字、纸面卡片、按钮。全部使用设计坐标 720×1560。

export const W = 720;
export const H = 1560;

export function cover(ctx, img, x, y, w, h) {
  if (!img) return false;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return false;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  return true;
}

// 逐字折行，保留标点不落在行首的简单规则
export function wrap(ctx, text, maxWidth) {
  const src = String(text || '').replace(/\r/g, '');
  const lines = [];
  let line = '';
  for (const ch of src) {
    if (ch === '\n') { lines.push(line); line = ''; continue; }
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      // 行首避头：把上一行末字一起带下来
      if ('，。、；：！？）》”’'.includes(ch) && line.length > 1) {
        lines.push(line.slice(0, -1));
        line = line.slice(-1) + ch;
      } else {
        lines.push(line);
        line = ch;
      }
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// 从大到小找能放进 maxH 的字号
export function fit(ctx, text, maxWidth, maxHeight, sizes, lineHeightRatio = 1.62, family = 'sans-serif') {
  for (const size of sizes) {
    ctx.font = size + 'px ' + family;
    const lines = wrap(ctx, text, maxWidth);
    const lh = Math.round(size * lineHeightRatio);
    if (lines.length * lh <= maxHeight) return { size, lines, lineHeight: lh, total: lines.length * lh };
  }
  const size = sizes[sizes.length - 1];
  ctx.font = size + 'px ' + family;
  const lines = wrap(ctx, text, maxWidth);
  const lh = Math.round(size * lineHeightRatio);
  return { size, lines, lineHeight: lh, total: lines.length * lh };
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function chip(ctx, x, y, w, h, label, value, family, warn) {
  ctx.fillStyle = 'rgba(24,20,16,0.72)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = warn ? 'rgba(190,60,44,0.9)' : 'rgba(170,140,96,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = warn ? '#E7A08C' : '#C8B08A';
  ctx.font = Math.round(h * 0.34) + 'px ' + family;
  ctx.fillText(label, x + w / 2, y + h * 0.32);
  ctx.fillStyle = '#F3E9D2';
  ctx.font = 'bold ' + Math.round(h * 0.42) + 'px ' + family;
  ctx.fillText(String(value), x + w / 2, y + h * 0.7);
}
