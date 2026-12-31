/* ============================================================
 * 小红书小工具适配：雪碧图 + 运行时切片
 * 平台限制代码包 ≤200 个文件，本作有 367 张素材，所以在构建期把素材
 * 打成分块雪碧图，启动时用 canvas 切片生成 blob URL，再把
 * GAME_DATA.assetPaths[*].path 全部换成这些 URL —— 游戏代码零改动。
 * 全部离线，不发任何网络请求。
 * ============================================================ */
(function () {
  'use strict';

  var atlas = window.ZW_ATLAS;
  var boot = document.getElementById('boot');
  var bar = document.getElementById('boot-bar');
  var tip = document.getElementById('boot-tip');
  var urls = {};           // id -> blob url
  var total = 0, done = 0;

  function setProgress() {
    var p = total ? Math.round(done / total * 100) : 0;
    if (bar) bar.style.width = p + '%';
    if (tip) tip.textContent = '整理残卷 ' + p + '%';
  }

  function bootApp() {
    // 把素材路径换成切片后的本地 URL
    var ap = window.GAME_DATA && window.GAME_DATA.assetPaths;
    if (ap) {
      for (var id in ap) {
        if (!Object.prototype.hasOwnProperty.call(ap, id)) continue;
        var u = urls[id];
        if (u) ap[id].path = u;
      }
    }
    var s = document.createElement('script');
    s.src = 'app.js';
    s.onload = function () {
      if (boot) {
        boot.style.opacity = '0';
        setTimeout(function () { if (boot && boot.parentNode) boot.parentNode.removeChild(boot); }, 260);
      }
    };
    document.body.appendChild(s);
  }

  function sliceSheet(sheetIndex, img, cb) {
    var cv = document.createElement('canvas');
    var ctx = cv.getContext('2d');
    var pending = 0;
    var items = [];
    for (var id in atlas.items) {
      if (!Object.prototype.hasOwnProperty.call(atlas.items, id)) continue;
      if (atlas.items[id].sheet === sheetIndex) items.push(id);
    }
    if (!items.length) return cb();

    items.forEach(function (id) {
      var it = atlas.items[id];
      cv.width = it.w;
      cv.height = it.h;
      ctx.clearRect(0, 0, it.w, it.h);
      ctx.drawImage(img, it.x, it.y, it.w, it.h, 0, 0, it.w, it.h);
      pending++;
      var finish = function (blobOrUrl) {
        if (blobOrUrl) {
          urls[id] = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
        }
        done++;
        setProgress();
        if (--pending === 0) cb();
      };
      if (cv.toBlob) {
        cv.toBlob(function (blob) {
          if (blob) return finish(blob);
          // 个别 WebView 不支持 webp 编码时回退 PNG dataURL
          finish(cv.toDataURL('image/png'));
        }, 'image/webp', 0.92);
      } else {
        finish(cv.toDataURL('image/webp', 0.92));
      }
    });
  }

  function loadSheet(i, cb) {
    var img = new Image();
    var used = false;
    var next = function () { if (used) return; used = true; setTimeout(cb, 0); };
    img.onload = function () {
      img.onload = null;
      img.onerror = null;
      sliceSheet(i, img, function () {
        img.src = '';
        img = null;
        next();
      });
    };
    img.onerror = function () {
      img.onload = null;
      img.onerror = null;
      // 单张雪碧图失败不阻断整局：保留原路径（素材已不在包内时仅该图缺失）
      done += 1;
      setProgress();
      next();
    };
    img.src = atlas.sheets[i].file;
  }

  function run(i) {
    if (!atlas || !atlas.sheets || i >= atlas.sheets.length) return bootApp();
    loadSheet(i, function () { run(i + 1); });
  }

  if (!atlas) return bootApp();

  total = 0;
  for (var k in atlas.items) if (Object.prototype.hasOwnProperty.call(atlas.items, k)) total++;
  setProgress();

  // 等首屏可见后再开始算，避免白屏
  setTimeout(function () { run(0); }, 60);
})();
