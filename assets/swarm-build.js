/*!
 * swarm-build.js  v1.0
 * 打开页面时，几只彩色多人光标把页面“搭”出来：框选画出色块、打字写出文字、拖出图片。
 * 只改临时的行内样式，搭完全部还原，页面本身的 HTML 和 CSS 不受影响。无依赖。
 *
 * 改版与实现：Amanda Zhang（2026），MIT 许可，见 LICENSE。
 * 创意来源（原版）：Joel Califa 的 Swarm（https://califa.github.io/swarm-site/），
 *   以及 Dhvanil Patel 把它做成任意网页可用的 Chrome 扩展 Swarm Rebuild
 *   （https://github.com/DhvanilPatel/swarm-cursors）。
 *   两者都没有开源许可证，本文件没有使用它们的任何代码或素材，是按同一创意从零写的。
 *
 * 用法：放进 <head>（不要加 defer / async，这样首屏不会先闪一下完整页面）
 *   <script src="swarm-build.js"><\/script>
 *
 * 可选配置（写在它前面）：
 *   <script>
 *     window.SwarmBuildConfig = {
 *       selector: null,        // 只搭这些元素，如 '[data-build]'；不填自动识别
 *       root: 'body',          // 在哪个容器里找元素
 *       speed: 1,              // 整体速度，2 = 两倍快
 *       oncePerSession: true,  // 同一个浏览器标签页里只播一次
 *       skipButton: true,      // 右下角显示“跳过”
 *       skipLabel: '跳过',
 *       maxTasks: 220,         // 最多搭多少个元素，超出的直接显示
 *       autoStart: true,       // false 时手动调用 SwarmBuild.start()
 *       idleTimeout: 4000,     // 屏幕内搭完后，用户多少毫秒没往下滚就直接显示剩下的
 *       cursors: [{ name: '研究', color: '#E8552F' }, ...]
 *     };
 *   <\/script>
 *
 * 单个元素不想被搭：加 data-swarm-skip。
 * API：SwarmBuild.start(options)  SwarmBuild.skip()
 * 事件：搭完后 document 上触发 'swarmbuild:done'。
 */
(function () {
  'use strict';
  if (window.SwarmBuild) return;

  var doc = document, root = doc.documentElement;
  var DEFAULTS = {
    selector: null,
    root: 'body',
    speed: 1,
    oncePerSession: true,
    skipButton: true,
    skipLabel: '跳过',
    maxTasks: 220,
    autoStart: true,
    mobileCursors: 3,
    idleTimeout: 4000,
    cursors: [
      { name: '研究', color: '#E8552F' },
      { name: '交互', color: '#2F6BFF' },
      { name: '视觉', color: '#0E9F6E' },
      { name: '动效', color: '#9B4DFF' },
      { name: '文案', color: '#D98E04' },
      { name: '原型', color: '#0893B5' }
    ]
  };
  var STORE_KEY = 'swarmbuild:played';
  var SKIP_TAGS = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HEAD|META|LINK|BR|WBR|OPTION|SOURCE|TRACK|DIALOG)$/;
  var MEDIA_TAGS = /^(IMG|SVG|VIDEO|CANVAS|PICTURE|IFRAME)$/i;
  var FIELD_TAGS = /^(INPUT|TEXTAREA|SELECT)$/;

  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; if (b) for (k in b) if (b[k] !== undefined) o[k] = b[k]; return o; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeInOut(p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
  function easeOut(p) { return 1 - Math.pow(1 - p, 3); }
  function reducedMotion() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function played() { try { return sessionStorage.getItem(STORE_KEY) === '1'; } catch (e) { return false; } }
  function markPlayed() { try { sessionStorage.setItem(STORE_KEY, '1'); } catch (e) {} }
  function pageRect(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
  }

  var config = merge(DEFAULTS, window.SwarmBuildConfig);

  /* ---------- 首屏先藏起来，避免闪一下 ---------- */
  var preStyle = null;
  function preHide() {
    preStyle = doc.createElement('style');
    preStyle.textContent = 'html.sb-pending body{opacity:0!important}';
    (doc.head || root).appendChild(preStyle);
    root.classList.add('sb-pending');
    setTimeout(unPreHide, 4000); // 兜底：无论如何 4 秒后显示
  }
  function unPreHide() {
    root.classList.remove('sb-pending');
    if (preStyle && preStyle.parentNode) preStyle.parentNode.removeChild(preStyle);
    preStyle = null;
  }

  /* ---------- 动画帧 ---------- */
  var tweens = [], rafId = 0, S = null; // S = 当前这一次播放的状态

  function tween(dur, fn) {
    return new Promise(function (res) {
      tweens.push({ t0: performance.now(), dur: Math.max(1, dur), fn: fn, res: res });
      if (!rafId) rafId = requestAnimationFrame(frame);
    });
  }
  function wait(ms) { return tween(ms, null); }

  function frame(ts) {
    rafId = 0;
    var list = tweens; tweens = [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i], p = clamp((ts - t.t0) / t.dur, 0, 1);
      if (t.fn) t.fn(p);
      if (p >= 1) t.res(); else tweens.push(t);
    }
    if (S && !S.closed) render();
    if (tweens.length || (S && !S.closed)) rafId = requestAnimationFrame(frame);
  }

  function render() {
    S.world.style.transform = 'translate(' + (-scrollX) + 'px,' + (-scrollY) + 'px)';
    for (var i = 0; i < S.cursors.length; i++) {
      var c = S.cursors[i];
      c.el.style.transform = 'translate(' + c.x + 'px,' + c.y + 'px)';
    }
    var now = performance.now();
    if (now - S.lastSweep > 250) { S.lastSweep = now; sweepPassed(); }
  }

  /* ---------- 找出要搭的元素 ---------- */
  function visiblePaint(cs) {
    var bg = cs.backgroundColor, m = bg.match(/[\d.]+/g);
    if (m && (m.length < 4 || +m[3] > 0.02) && bg !== 'transparent') return true;
    if (cs.backgroundImage && cs.backgroundImage !== 'none') return true;
    if (cs.boxShadow && cs.boxShadow !== 'none') return true;
    var sides = ['Top', 'Right', 'Bottom', 'Left'];
    for (var i = 0; i < 4; i++) {
      if (parseFloat(cs['border' + sides[i] + 'Width']) > 0 && cs['border' + sides[i] + 'Style'] !== 'none') return true;
    }
    return false;
  }
  function hasOwnText(el) {
    for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /\S/.test(n.nodeValue)) return true;
    return false;
  }

  function collect(rootEl, opts) {
    var found = [];
    if (opts.selector) {
      var list = rootEl.querySelectorAll(opts.selector);
      for (var i = 0; i < list.length; i++) {
        var el = list[i];
        found.push({ el: el, kind: MEDIA_TAGS.test(el.tagName) ? 'media' : (hasOwnText(el) && !visiblePaint(getComputedStyle(el)) ? 'text' : 'box') });
      }
    } else {
      var vh = innerHeight;
      var walker = doc.createTreeWalker(rootEl, NodeFilter.SHOW_ELEMENT, {
        acceptNode: function (el) {
          if (SKIP_TAGS.test(el.tagName) || el.hasAttribute('data-swarm-skip')) return NodeFilter.FILTER_REJECT;
          var cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return NodeFilter.FILTER_REJECT;
          if (found.length >= opts.maxTasks) return NodeFilter.FILTER_REJECT;
          if (MEDIA_TAGS.test(el.tagName)) { found.push({ el: el, kind: 'media' }); return NodeFilter.FILTER_REJECT; }
          if (FIELD_TAGS.test(el.tagName)) { found.push({ el: el, kind: 'box' }); return NodeFilter.FILTER_REJECT; }
          var r = el.getBoundingClientRect();
          var painted = r.width > 2 && r.height > 2 && visiblePaint(cs) && r.height < vh * 3;
          if (hasOwnText(el)) { found.push({ el: el, kind: painted ? 'box' : 'text' }); return NodeFilter.FILTER_REJECT; }
          if (painted) found.push({ el: el, kind: 'box' });
          return NodeFilter.FILTER_SKIP; // 不论自己选没选上，都继续往里找
        }
      });
      while (walker.nextNode()) { /* acceptNode 里已收集 */ }
    }
    // 记下每个元素最近的“父任务”：父框画完了，里面的东西才开始搭
    var map = new Map();
    found.forEach(function (t, i) {
      t.order = i; t.done = false; t.claimed = false;
      t.fade = getComputedStyle(t.el).clipPath !== 'none'; // 元素自己有 clip-path，就改用透明度藏
      t.origClip = t.el.style.clipPath; t.origOpacity = t.el.style.opacity;
      map.set(t.el, t);
    });
    found.forEach(function (t) {
      for (var p = t.el.parentElement; p && p !== rootEl.parentElement; p = p.parentElement) {
        if (map.has(p)) { t.parent = map.get(p); break; }
      }
    });
    return found;
  }

  function hide(t) {
    if (t.fade) t.el.style.opacity = '0';
    else t.el.style.clipPath = 'inset(0 100% 100% 0)';
  }
  function clip(t, v) { if (!t.fade) t.el.style.clipPath = v; }
  function restore(t) {
    t.el.style.clipPath = t.origClip;
    if (t.fade) t.el.style.opacity = t.origOpacity;
  }
  function finish(t) { if (!t.done) { t.done = true; restore(t); } }

  /* ---------- 覆盖层（放在 shadow root 里，不受网站样式影响） ---------- */
  var CSS = [
    ':host{all:initial}',
    '.layer{position:fixed;inset:0;pointer-events:none;z-index:2147483000;overflow:hidden;transition:opacity .35s}',
    '.world{position:absolute;left:0;top:0;will-change:transform}',
    '.cur{position:absolute;left:0;top:0;will-change:transform}',
    '.cur svg{position:absolute;display:none;overflow:visible;filter:drop-shadow(0 1px 1.5px rgb(0 0 0/.25));transition:scale .12s}',
    '.cur.arrow .a,.cur.cross .c,.cur.text .t{display:block}',
    '.cur .a{left:-2px;top:-2px}.cur .c{left:-11px;top:-11px}.cur .t{left:-5px;top:-11px}',
    '.cur.down svg{scale:.86}',
    '.tag{position:absolute;left:14px;top:20px;padding:3px 7px 4px;border-radius:4px 10px 10px 10px;color:#fff;white-space:nowrap;',
    'font:600 11px/1.2 -apple-system,BlinkMacSystemFont,"PingFang SC","Helvetica Neue","Microsoft YaHei",sans-serif;letter-spacing:.02em}',
    '.cur.cross .tag,.cur.text .tag{left:12px;top:14px}',
    '.ghost{position:absolute;box-sizing:border-box;border:1.5px solid;transition:opacity .3s}',
    '.size{position:absolute;left:50%;bottom:-24px;translate:-50% 0;padding:2px 6px;border-radius:4px;color:#fff;white-space:nowrap;',
    'font:500 10.5px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums}',
    '.caret{position:absolute;width:2px;border-radius:1px}',
    '.skip{position:fixed;right:16px;bottom:16px;pointer-events:auto;min-height:40px;padding:0 16px;border:0;border-radius:20px;cursor:pointer;',
    'background:rgb(24 24 27/.86);color:#fff;font:500 14px/1 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;',
    'box-shadow:0 2px 10px rgb(0 0 0/.18);transition:opacity .2s}',
    '.skip:hover{background:#18181b}.skip:focus-visible{outline:2px solid #2F6BFF;outline-offset:2px}'
  ].join('');

  function svgCursor(color) {
    return '' +
      '<svg class="a" width="18" height="22" viewBox="0 0 18 22"><path d="M2 2v16.2l4.3-4 3 6.6 2.9-1.3-3-6.5 6-.3z" fill="' + color + '" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>' +
      '<svg class="c" width="22" height="22" viewBox="0 0 22 22"><path d="M11 1v8M11 13v8M1 11h8M13 11h8" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M11 1v8M11 13v8M1 11h8M13 11h8" stroke="' + color + '" stroke-width="2" stroke-linecap="round"/></svg>' +
      '<svg class="t" width="10" height="22" viewBox="0 0 10 22"><path d="M1.5 1.5c2 0 3.5.6 3.5 2.5v14c0 1.9-1.5 2.5-3.5 2.5M8.5 1.5C6.5 1.5 5 2.1 5 4M5 18c0 1.9 1.5 2.5 3.5 2.5M3 11h4" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/><path d="M1.5 1.5c2 0 3.5.6 3.5 2.5v14c0 1.9-1.5 2.5-3.5 2.5M8.5 1.5C6.5 1.5 5 2.1 5 4M5 18c0 1.9 1.5 2.5 3.5 2.5M3 11h4" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linecap="round"/></svg>';
  }

  function buildLayer(opts) {
    var host = doc.createElement('div');
    host.setAttribute('data-swarm-skip', '');
    host.setAttribute('aria-hidden', 'true');
    var sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML = '<style>' + CSS + '</style><div class="layer"><div class="world"></div></div>';
    doc.body.appendChild(host);
    var layer = sh.querySelector('.layer'), world = sh.querySelector('.world');
    var skipBtn = null;
    if (opts.skipButton) {
      skipBtn = doc.createElement('button');
      skipBtn.className = 'skip'; skipBtn.type = 'button';
      skipBtn.textContent = opts.skipLabel;
      skipBtn.addEventListener('click', function () { api.skip(); });
      host.removeAttribute('aria-hidden');
      layer.appendChild(skipBtn);
    }
    return { host: host, layer: layer, world: world, skipBtn: skipBtn };
  }

  function makeCursor(world, spec, i, n) {
    var el = doc.createElement('div');
    el.className = 'cur arrow';
    el.innerHTML = svgCursor(spec.color) + '<span class="tag" style="background:' + spec.color + '">' + escapeText(spec.name) + '</span>';
    world.appendChild(el);
    // 从屏幕四周飞进来
    var a = (i / n) * Math.PI * 2 + 0.6, R = Math.max(innerWidth, innerHeight) * 0.75;
    return {
      el: el, color: spec.color, arc: i % 2 ? 1 : -1,
      x: scrollX + innerWidth / 2 + Math.cos(a) * R,
      y: scrollY + innerHeight / 2 + Math.sin(a) * R
    };
  }
  function escapeText(s) { return String(s).replace(/[&<>"']/g, function (ch) { return '&#' + ch.charCodeAt(0) + ';'; }); }
  function mode(c, m) { c.el.className = 'cur ' + m; }
  function press(c, down) { c.el.classList.toggle('down', down); }

  /* ---------- 光标动作 ---------- */
  function rate() { return config.speed * S.boost; }

  function moveTo(c, x, y) {
    var x0 = c.x, y0 = c.y, dx = x - x0, dy = y - y0, d = Math.hypot(dx, dy);
    if (d < 1) return Promise.resolve();
    var dur = clamp(d / 1.7 + 160, 180, 950) / rate();
    var bend = Math.min(d * 0.14, 70) * c.arc, nx = -dy / d, ny = dx / d;
    return tween(dur, function (p) {
      var e = easeInOut(p), b = Math.sin(Math.PI * e) * bend;
      c.x = x0 + dx * e + nx * b; c.y = y0 + dy * e + ny * b;
    });
  }

  function makeGhost(c, r, placeholder) {
    var g = doc.createElement('div');
    g.className = 'ghost';
    g.style.cssText = 'left:' + r.x + 'px;top:' + r.y + 'px;width:0;height:0;border-color:' + c.color +
      ';background:' + (placeholder ? 'rgb(128 128 128/.14)' : 'transparent');
    var s = doc.createElement('span');
    s.className = 'size'; s.style.background = c.color;
    g.appendChild(s);
    S.world.appendChild(g);
    return { el: g, size: s };
  }
  function dropGhost(g) {
    g.el.style.opacity = '0';
    setTimeout(function () { g.el.remove(); }, 320);
  }

  async function drawRect(c, t, r) {
    mode(c, 'cross');
    await moveTo(c, r.x, r.y);
    if (S.stopped) return;
    press(c, true);
    var g = makeGhost(c, r, t.kind === 'media');
    var dur = clamp(380 + Math.sqrt(r.w * r.h) * 0.8, 420, 1100) / rate();
    await tween(dur, function (p) {
      var e = easeOut(p), w = r.w * e, h = r.h * e;
      c.x = r.x + w; c.y = r.y + h;
      g.el.style.width = w + 'px'; g.el.style.height = h + 'px';
      g.size.textContent = Math.round(w) + ' × ' + Math.round(h);
      if (t.kind === 'box') clip(t, 'inset(0 ' + (100 - e * 100) + '% ' + (100 - e * 100) + '% 0)');
    });
    press(c, false);
    if (t.kind === 'media') {
      finish(t);
      if (t.el.animate) t.el.animate([{ opacity: 0, filter: 'blur(10px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 520 / rate(), easing: 'ease-out' });
    }
    dropGhost(g);
  }

  function getLines(el) {
    var range = doc.createRange();
    range.selectNodeContents(el);
    var rects = range.getClientRects(), lines = [];
    for (var i = 0; i < rects.length; i++) {
      var q = rects[i];
      if (q.width < 0.5 || q.height < 0.5) continue;
      var cy = q.top + q.height / 2, hit = null;
      for (var j = 0; j < lines.length; j++) if (Math.abs(lines[j].cy - cy) < Math.max(q.height, lines[j].h) * 0.5) { hit = lines[j]; break; }
      if (hit) {
        hit.l = Math.min(hit.l, q.left); hit.r = Math.max(hit.r, q.right);
        hit.t = Math.min(hit.t, q.top); hit.b = Math.max(hit.b, q.bottom); hit.h = hit.b - hit.t;
      } else lines.push({ l: q.left, r: q.right, t: q.top, b: q.bottom, h: q.height, cy: cy });
    }
    lines.sort(function (a, b) { return a.t - b.t; });
    return lines;
  }

  async function typeText(c, t) {
    var lines = getLines(t.el);
    if (!lines.length) return;
    var fs = parseFloat(getComputedStyle(t.el).fontSize) || 16;
    var sx = scrollX, sy = scrollY;
    mode(c, 'text');
    await moveTo(c, lines[0].l + sx - 2, lines[0].cy + sy);
    if (S.stopped) return;
    press(c, true); await wait(90); press(c, false);

    var caret = doc.createElement('div');
    caret.className = 'caret'; caret.style.background = c.color;
    S.world.appendChild(caret);
    // 光标点完就挪开一点，像人在看着打字
    moveTo(c, lines[0].l + sx - 14, lines[0].b + sy + 10);

    var P = 60;
    for (var i = 0; i < lines.length && !S.stopped; i++) {
      // 每行开始前重新量一次，页面在动也能对上
      var er = t.el.getBoundingClientRect(), L = getLines(t.el)[i] || lines[i];
      var W = er.width, top = L.t - er.top, bot = L.b - er.top, x0 = L.l - er.left, lw = L.r - L.l;
      var chars = Math.max(1, Math.round(lw / (fs * 0.62)));
      var dur = clamp(chars * 26, 140, 1000) / rate();
      caret.style.height = (bot - top) + 'px';
      await tween(dur, function (p) {
        var x = x0 + lw * (Math.ceil(p * chars) / chars);
        clip(t, 'polygon(' + -P + 'px ' + -P + 'px,' + (W + P) + 'px ' + -P + 'px,' + (W + P) + 'px ' + top + 'px,' +
          x + 'px ' + top + 'px,' + x + 'px ' + bot + 'px,' + -P + 'px ' + bot + 'px)');
        caret.style.left = (er.left + scrollX + x + 1) + 'px';
        caret.style.top = (er.top + scrollY + top) + 'px';
      });
    }
    caret.remove();
  }

  async function runTask(c, t) {
    t.claimed = true;
    var r = pageRect(t.el);
    if (r.w < 1 || r.h < 1) { finish(t); return; }
    if (t.kind === 'text') {
      // 先让它可见再量行，量的时候还是被裁着的，不会闪
      await typeText(c, t);
    } else {
      await drawRect(c, t, r);
    }
    finish(t);
  }

  /* ---------- 分配任务 ---------- */
  function ready(t) { return !t.done && !t.claimed && (!t.parent || t.parent.done); }

  function pickTask(c) {
    var vTop = scrollY, vBot = scrollY + innerHeight * 0.96, best = null, bestScore = Infinity, waiting = 0;
    for (var i = 0; i < S.tasks.length; i++) {
      var t = S.tasks[i];
      if (!ready(t)) continue;
      var r = pageRect(t.el);
      if (r.y > vBot || r.y + r.h < vTop - 40) continue;
      waiting++;
      var score = (r.y - vTop) + Math.hypot(r.x - c.x, r.y - c.y) * 0.35;
      if (score < bestScore) { bestScore = score; best = t; }
    }
    // 积压的越多，光标干得越快（用户往下滚得快时）
    S.boost = clamp(1 + (waiting - S.cursors.length * 2) * 0.07, 1, 3);
    return best;
  }

  // 已经滚过去、没人看得到的，直接显示
  function sweepPassed() {
    var limit = scrollY - 40;
    for (var i = 0; i < S.tasks.length; i++) {
      var t = S.tasks[i];
      if (t.done || t.claimed) continue;
      var r = t.el.getBoundingClientRect();
      if (r.bottom + scrollY < limit) finish(t);
    }
  }

  function allDone() {
    for (var i = 0; i < S.tasks.length; i++) if (!S.tasks[i].done) return false;
    return true;
  }

  async function worker(c, delay) {
    await wait(delay);
    while (!S.stopped) {
      var t = pickTask(c);
      if (t) { S.lastWork = performance.now(); await runTask(c, t); continue; }
      if (allDone()) return;
      // 屏幕里搭完了，用户一直没往下滚：过一会儿把剩下的直接显示，光标收工
      if (performance.now() - S.lastWork > config.idleTimeout) { S.tasks.forEach(finish); return; }
      mode(c, 'arrow');
      // 没活干：在屏幕里轻轻晃一下，等用户往下滚
      var tx = clamp(c.x + (Math.random() - 0.5) * 120, scrollX + 30, scrollX + innerWidth - 60);
      var ty = clamp(c.y + (Math.random() - 0.5) * 90, scrollY + 30, scrollY + innerHeight - 60);
      await moveTo(c, tx, ty);
      await wait(180);
    }
  }

  async function finale() {
    S.cursors.forEach(function (c) { mode(c, 'arrow'); });
    var cx = scrollX + innerWidth / 2, cy = scrollY + innerHeight / 2, R = Math.max(innerWidth, innerHeight);
    await Promise.all(S.cursors.map(function (c, i) {
      var a = Math.atan2(c.y - cy, c.x - cx) + (i % 2 ? 0.3 : -0.3);
      return wait(i * 70).then(function () { return moveTo(c, cx + Math.cos(a) * R, cy + Math.sin(a) * R); });
    }));
  }

  function teardown() {
    if (!S || S.closed) return;
    S.closed = true;
    var host = S.host;
    S.layer.style.opacity = '0';
    setTimeout(function () { host.remove(); }, 380);
  }

  /* ---------- 对外 API ---------- */
  var api = {
    start: async function (options) {
      if (S && !S.closed) api.skip();
      var opts = merge(config, options);
      var rootEl = typeof opts.root === 'string' ? doc.querySelector(opts.root) : opts.root;
      if (!rootEl) { unPreHide(); return; }

      var tasks = collect(rootEl, opts);
      tasks.forEach(hide);
      var ui = buildLayer(opts);
      unPreHide();

      var specs = opts.cursors.slice(0, innerWidth < 640 ? opts.mobileCursors : opts.cursors.length);
      S = {
        tasks: tasks, host: ui.host, layer: ui.layer, world: ui.world, stopped: false, closed: false,
        boost: 1, lastSweep: 0, lastWork: performance.now() + 1500, cursors: []
      };
      config = opts;
      S.cursors = specs.map(function (s, i) { return makeCursor(ui.world, s, i, specs.length); });
      render();
      if (!rafId) rafId = requestAnimationFrame(frame);

      // 等字体加载好再量文字行，最多等 1.2 秒
      if (doc.fonts && doc.fonts.ready) await Promise.race([doc.fonts.ready, wait(1200)]);

      var mine = S;
      await Promise.all(S.cursors.map(function (c, i) { return worker(c, i * 110); }));
      if (mine !== S || S.stopped) return;
      await finale();
      if (mine !== S) return;
      teardown();
      markPlayed();
      doc.dispatchEvent(new CustomEvent('swarmbuild:done'));
    },
    skip: function () {
      if (!S || S.closed) return;
      S.stopped = true;
      S.tasks.forEach(finish);
      teardown();
      markPlayed();
      doc.dispatchEvent(new CustomEvent('swarmbuild:done'));
    }
  };
  window.SwarmBuild = api;

  /* ---------- 自动开始 ---------- */
  if (config.autoStart) {
    if (reducedMotion() || (config.oncePerSession && played())) return; // 系统开了“减少动态效果”，或这次已播过：直接显示
    preHide();
    var go = function () { api.start(); };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', go);
    else go();
  }
})();
