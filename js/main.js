/* もちうさ 手ざわり（S3〜S5）：押す・長押し・なでる・引っぱる・節目の反応・飾り・粒子・仕草。計算は logic.js、見た目は draw.js */
(function () {
  'use strict';
  var L = window.MochiLogic, D = window.MochiDraw;
  var NS = 'http://www.w3.org/2000/svg';
  var NAMES = { normal: '通常', happy: '気持ちいい', melt: 'とろける', flat: 'ぺたんこ', surprised: 'びっくり', sleepy: '眠い', sneeze: 'くしゃみ' };
  var state = L.loadState(window.localStorage);
  var count = document.getElementById('count');
  var scene = document.getElementById('scene');
  var stageEl = document.getElementById('stage');
  var guide = document.getElementById('guide');
  var params = new URLSearchParams(location.search);
  var startCount = parseFloat(params.get('count')); // 隠し：?count=9 で回数を進めて節目を確認できる（次の操作から保存される）
  if (isFinite(startCount) && startCount >= 0) state = L.sanitizeState({ count: startCount, unlocked: state.unlocked, selected: state.selected, sound: state.sound });
  count.textContent = state.count + '回';

  function num(k) { var v = parseFloat(params.get(k)); return isFinite(v) ? v : 0; }

  var S = window.MochiSound;
  var soundBtn = document.getElementById('btn-sound');
  function laterFx(ms, ev) { setTimeout(function () { S.fx(ev); }, ms); }
  function showSound() {
    var on = L.soundEnabled(state);
    S.setOn(on);
    soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    soundBtn.textContent = on ? 'おと' : 'おと×';
    soundBtn.classList.toggle('off', !on);
  }
  showSound();
  soundBtn.addEventListener('click', function () {
    state = L.toggleSound(state);
    S.unlock(); showSound();
    try { L.saveState(window.localStorage, state); } catch (e) {}
    if (L.soundEnabled(state)) S.fx({ type: 'press', part: 'cheek', amount: 0.4 }); // ONにしたとき、ぷにっと一度だけ
  });

  var SHARE_URL = 'https://muse-motoko.github.io/mochi-usagi/';
  var shareBtn = document.getElementById('btn-share');
  var shareTimer = null;
  function shareNote(msg) { // 代替手段（コピー）を使ったときだけ、ボタンの文字で一瞬知らせる
    shareBtn.textContent = msg;
    clearTimeout(shareTimer);
    shareTimer = setTimeout(function () { shareBtn.textContent = 'シェア'; }, 1800);
  }
  function copyFallback(full) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(full).then(function () { shareNote('コピーしたよ'); }, function () { shareNote('コピーできません'); });
        return;
      }
      var ta = document.createElement('textarea');
      ta.value = full; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-999px;top:0;opacity:0';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
      shareNote(ok ? 'コピーしたよ' : 'コピーできません');
    } catch (e) { shareNote('コピーできません'); }
  }
  shareBtn.addEventListener('click', function () {
    var text = L.shareText(state.count);
    if (navigator.share) {
      navigator.share({ text: text, url: SHARE_URL }).catch(function (e) { if (!e || e.name !== 'AbortError') copyFallback(text + '\n' + SHARE_URL); });
    } else copyFallback(text + '\n' + SHARE_URL);
  });

  /* ---------- 隠しプレビュー（?face=all / ?face=melt / ?squash=.. など）：従来どおり固定表示 ---------- */
  var want = params.get('face');
  var PREVIEW_KEYS = ['face', 'sneeze', 'milestone', 'squash', 'strokeTime', 'heat', 'stretch', 'idle'];
  if (PREVIEW_KEYS.some(function (k) { return params.has(k); })) {
    if (want === 'all') {
      document.body.classList.add('preview');
      var wrap = document.getElementById('stage-wrap');
      var proto = document.getElementById('stage');
      wrap.innerHTML = '';
      L.EXPRESSIONS.forEach(function (id) {
        var fig = document.createElement('figure');
        var st = proto.cloneNode(false);
        st.removeAttribute('id');
        st.innerHTML = D.render(id);
        fig.appendChild(st);
        var cap = document.createElement('figcaption');
        cap.textContent = id + '（' + NAMES[id] + '）';
        fig.appendChild(cap);
        wrap.appendChild(fig);
      });
      return;
    }
    var fixed = (want && L.EXPRESSIONS.indexOf(want) >= 0) ? want : L.decideExpression({
      sneeze: params.get('sneeze') === '1', milestone: params.get('milestone') === '1',
      squash: num('squash'), strokeTime: num('strokeTime'), heat: num('heat'), stretch: num('stretch'), idle: num('idle')
    });
    scene.setAttribute('data-face', fixed);
    scene.innerHTML = D.render(fixed);
    return;
  }

  /* ---------- 状態 ---------- */
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var MUL = reduced ? 0.45 : 1; // 大きな揺れ・跳ねを弱める
  var MUL_PULL = reduced ? 0.6 : 1;

  function spring(part, k, c) { var s = L.createSpring(part, 0); if (k) s.k = k; if (c) s.c = c; return s; }
  var sp = {
    body: spring('body'),
    cheek: spring('cheek'),
    earL: spring('ear'), earR: spring('ear'),       // 耳の付け根の揺れ（度）
    tipL: spring('earTip'), tipR: spring('earTip'), // 耳先：もっと遅れてついてくる（傾き・度）
    tail: spring('tail'),
    tilt: spring('ear', 60, 6),                      // 首をかしげる（度）
    pawL: spring('body', 260, 12), pawR: spring('body', 260, 12),
    dent: [spring('cheek'), spring('cheek'), spring('cheek')],
    lean: spring('ear', 120, 7),                     // なでた方向への傾き（-1..1）：ぷるんと戻る
    headX: spring('ear', 70, 8),                     // 頭は体より遅れてついてくる
    px: spring('cheek', 150, 7), py: spring('cheek', 150, 7) // 引っぱり量（単位）：離すとぱちんと戻る
  };
  var allSprings = [sp.body, sp.cheek, sp.earL, sp.earR, sp.tipL, sp.tipR, sp.tail, sp.tilt, sp.pawL, sp.pawR, sp.lean, sp.headX, sp.px, sp.py].concat(sp.dent);
  var acc = 0;
  var jump = { y: 0, v: 0, air: false };
  var heat = 0, lastTap = -1e9, lastTapAt = 0;
  var presses = {};            // pointerId → 押している指
  var dentOwner = [null, null, null];
  var flaps = [];              // 耳のぱたぱた
  var sniff = { t0: -1e9 };    // 鼻のくんくん
  var tiltUntil = 0, tiltDir = 1;
  var override = { id: null, until: 0 };
  var idle = 0;
  var touched = false;
  var strokeTime = 0;          // なでている時間（とろけ表情用）
  var pullView = { part: null, side: 1, over: false }; // 直近に引っぱった部位
  var special = null;          // 節目の特別反応 { id, t0, pose }
  var specialQueue = [];       // 続けて節目を越えたときの順番待ち
  var gesture = null;          // 触っていないときの仕草 { id, t0, pose }
  var lastActionAt = performance.now(), nextIdleAt = performance.now() + 5000;
  var previewDecor = params.get('decor'); // 隠し：?decor=ribbon で未解放でも見た目だけ確認できる（保存しない）

  /* ---------- SVG への取り付け ---------- */
  var faceCache = {};
  var current = null;          // 現在表示中の表情
  var R = null;                // 動かす要素の参照
  function wrapEl(el) {
    var g = document.createElementNS(NS, 'g');
    el.parentNode.insertBefore(g, el);
    g.appendChild(el);
    return g;
  }
  function attach() {
    var svg = scene.querySelector('svg');
    var rab = svg.querySelector('[id^="rabbit"]');
    var extra = svg.querySelector('#extra');
    var r = { svg: svg, rab: rab };
    r.paw = [svg.querySelector('#paw-l'), svg.querySelector('#paw-r')];
    r.cheek = [svg.querySelector('#cheek-l'), svg.querySelector('#cheek-r')];
    r.blush = Array.prototype.slice.call(svg.querySelectorAll('ellipse[fill^="url(#blush"]'));
    r.blushBase = r.blush.length ? parseFloat(r.blush[0].getAttribute('opacity')) || 0.5 : 0.5;
    r.ear = [wrapEl(svg.querySelector('#ear-l')), wrapEl(svg.querySelector('#ear-r'))];
    r.tail = wrapEl(svg.querySelector('#tail'));
    r.nose = wrapEl(svg.querySelector('#nose'));
    r.head = wrapEl(svg.querySelector('#head'));
    r.extra = wrapEl(extra);
    r.body = wrapEl(rab);
    r.eyes = svg.querySelector('#eyes');
    var dg = document.createElementNS(NS, 'g');
    dg.innerHTML = '<defs><radialGradient id="dentG"><stop offset="0" stop-color="#a9765a" stop-opacity=".55"/>' +
      '<stop offset=".55" stop-color="#c99c80" stop-opacity=".28"/><stop offset=".82" stop-color="#fff" stop-opacity=".12"/>' +
      '<stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>' +
      '<ellipse fill="url(#dentG)" opacity="0"/><ellipse fill="url(#dentG)" opacity="0"/><ellipse fill="url(#dentG)" opacity="0"/>';
    dg.setAttribute('pointer-events', 'none');
    r.body.appendChild(dg);
    r.dent = Array.prototype.slice.call(dg.querySelectorAll('ellipse'));
    R = r;
    mountDecor();
    fxEl = null;
  }
  // 飾りを付ける（顔が描き直されても、選んだ飾りは付けなおす）
  function mountDecor() {
    var old = R.svg.querySelectorAll('.decor');
    for (var i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);
    var name = previewDecor && D.DECOR_NAMES[previewDecor] ? previewDecor : state.selected;
    var d = name && D.decorSvg(name);
    if (!d) return;
    var host = document.createElementNS(NS, 'g');
    host.innerHTML = d.svg;
    (d.at === 'body' ? R.body : R.head).appendChild(host.firstChild);
  }
  var fxEl = null;
  function setFace(id) {
    if (current === id) return;
    current = id;
    if (!faceCache[id]) faceCache[id] = D.render(id);
    scene.setAttribute('data-face', id);
    scene.innerHTML = faceCache[id];
    attach();
  }

  /* ---------- 見た目への反映 ---------- */
  function T(x, y, rot, sx, sy, cx, cy) { // 中心(cx,cy)まわりの変形
    return 'translate(' + (cx + x).toFixed(2) + ' ' + (cy + y).toFixed(2) + ') rotate(' + rot.toFixed(2) + ') scale(' +
      sx.toFixed(3) + ' ' + sy.toFixed(3) + ') translate(' + (-cx) + ' ' + (-cy) + ')';
  }
  function pressingNow() { for (var k in presses) return true; return false; }
  // 特別反応の演出（ハート・くしゅん・鼻ちょうちん・きらきら）。タップを妨げない
  function updateFx(now, jy) {
    var po = special && special.pose, kind = po && po.fx;
    if (!kind) { if (fxEl && fxEl.parentNode) fxEl.parentNode.removeChild(fxEl); fxEl = null; return; }
    if (!fxEl || fxEl.getAttribute('data-kind') !== kind || !fxEl.parentNode) {
      if (fxEl && fxEl.parentNode) fxEl.parentNode.removeChild(fxEl);
      fxEl = document.createElementNS(NS, 'g');
      fxEl.setAttribute('data-kind', kind); fxEl.setAttribute('pointer-events', 'none');
      fxEl.innerHTML = D.fxSvg(kind);
      R.svg.appendChild(fxEl);
    }
    var u = po.fxT, fade = Math.min(1, u / 0.12, (1 - u) / 0.12), op = Math.max(0, fade), tr = '';
    var bob = reduced ? 0 : Math.sin(u * 20) * 2;
    if (kind === 'heart') tr = 'translate(0 ' + (bob - 6 * u).toFixed(2) + ')';
    else if (kind === 'sneeze') op = po.face === 'sneeze' ? Math.max(0, Math.min(1, (u * special.dur - 1.0) * 6)) : 0;
    else if (kind === 'zzz') {
      var life = u * special.dur, grow = Math.min(1, life / 2.7);
      op = life < 2.8 ? Math.min(1, life / 0.4) : 0;
      tr = 'translate(' + (226 + 2 * Math.sin(life * 2.4)).toFixed(2) + ' ' + (204 + jy).toFixed(2) + ') scale(' + (0.25 + 1.0 * grow * (1 + 0.06 * Math.sin(life * 2.4))).toFixed(3) + ')';
    } else if (kind === 'sparkle') { op = fade * (reduced ? 0.8 : (0.65 + 0.35 * Math.sin(u * 30))); tr = 'translate(0 ' + (jy * 0.5).toFixed(2) + ')'; }
    fxEl.setAttribute('transform', tr);
    fxEl.setAttribute('opacity', op.toFixed(3));
  }
  var DENT_POS = [[0, 0], [0, 0], [0, 0]];
  function apply(now) {
    var b = Math.max(-0.45, Math.min(1.25, sp.body.x));
    var sx = 1 + 0.18 * b, sy = 1 - 0.30 * b;
    var ln = Math.max(-1.3, Math.min(1.3, sp.lean.x));
    var px = Math.max(-L.PULL_REACH * 1.4, Math.min(L.PULL_REACH * 1.4, sp.px.x));
    var py = Math.max(-L.PULL_REACH * 1.4, Math.min(L.PULL_REACH * 1.4, sp.py.x));
    var pa = Math.min(1.4, Math.sqrt(px * px + py * py) / L.PULL_REACH); // 0..1.4
    var pang = Math.atan2(py, px) * 180 / Math.PI;
    var pPart = pullView.part, pSide = pullView.side;
    var bodyPull = pPart && pPart !== 'cheek' && pPart !== 'ear';
    if (bodyPull) { sx += 0.16 * pa * Math.abs(px) / (Math.abs(px) + Math.abs(py) + 1e-6); sy += 0.16 * pa * Math.abs(py) / (Math.abs(px) + Math.abs(py) + 1e-6); }
    // 体も一緒に引かれて動く（頭だけが離れて首に隙間ができないよう、動きの大半は体が受け持つ）
    var pulled = !!pPart;
    var bdx = pulled ? px * 0.3 : 0, bdy = pulled ? py * 0.18 : 0;
    var jy = jump.y - (special && special.pose ? special.pose.hop * 26 * (reduced ? 0.25 : 1) : 0);
    R.body.setAttribute('transform', 'translate(0 ' + jy.toFixed(2) + ') ' +
      T(bdx + ln * 7, bdy, ln * 2.2 + (bodyPull ? px * 0.02 : 0), sx, sy, 200, 378));
    R.extra.setAttribute('transform', 'translate(0 ' + jy.toFixed(2) + ')');
    // 頭：かしげる＋体のつぶれに少し遅れてついてくる
    var hx = Math.max(-1.3, Math.min(1.3, sp.headX.x));
    var headPull = (pPart === 'cheek') ? 0.14 : (bodyPull ? 0.1 : 0.05); // 体に対する頭のずれ（小さく抑える）
    R.head.setAttribute('transform', T(hx * 6 + px * headPull, py * headPull * 0.7, sp.tilt.x + hx * 2 + px * headPull * 0.04, 1, 1, 200, 250));
    // 耳：付け根(160/240,110)から揺れ、耳先ほど遅れて大きくしなる
    var cl = 160, cr = 240, cy = 110;
    // 耳を引っぱっているとき：指の向きへ傾き、もちのように縦に伸びる
    var eRot = [0, 0], eSc = [1, 1];
    if (pPart === 'ear') {
      var ei = pSide < 0 ? 0 : 1, m = ei === 0 ? 1 : -1; // 右耳は左右反転して考える
      var gx = ei === 0 ? pullView.gx : 400 - pullView.gx, gy = pullView.gy;
      var fxp = gx + m * px, fyp = gy + py;
      var a0 = Math.atan2(gy - cy, gx - cl), a1 = Math.atan2(fyp - cy, fxp - cl);
      var da = (a1 - a0) * 180 / Math.PI;
      if (da > 180) da -= 360; if (da < -180) da += 360;
      eRot[ei] = m * Math.max(-80, Math.min(80, da));
      var ratio = Math.sqrt((fxp - cl) * (fxp - cl) + (fyp - cy) * (fyp - cy)) / Math.max(30, Math.sqrt((gx - cl) * (gx - cl) + (gy - cy) * (gy - cy)));
      eSc[ei] = 1 + Math.min(Math.max(ratio - 1, 0), 1.1) + 0.25 * Math.min(pa, 1.3);
    } else if (pPart) { eRot[0] = eRot[1] = px * 0.05; }
    var sEar = special && special.pose && !pressingNow() ? special.pose.ear * MUL : 0; // 節目：耳を持ち上げる
    eRot[0] += sEar; eRot[1] -= sEar;
    // 耳をつまんでいる間は頭の前に出して、伸びる・傾くのが見えるようにする
    var raise = pPart === 'ear' && pa > 0.12;
    for (var ri = 0; ri < 2; ri++) {
      var ew = R.ear[ri], want = raise && ri === (pSide < 0 ? 0 : 1);
      if (want && !ew._up) { ew._next = ew.nextSibling; R.head.parentNode.insertBefore(ew, R.head.nextSibling); ew._up = true; }
      else if (!want && ew._up && pa < 0.05) { ew.parentNode.insertBefore(ew, ew._next && ew._next.parentNode === ew.parentNode ? ew._next : null); ew._up = false; }
    }
    R.ear[0].setAttribute('transform', 'translate(' + cl + ' ' + cy + ') rotate(' + (sp.earL.x + eRot[0]).toFixed(2) + ') skewX(' + (sp.tipL.x * 0.9).toFixed(2) + ') scale(' + (1 - 0.15 * (eSc[0] - 1)).toFixed(3) + ' ' + eSc[0].toFixed(3) + ') translate(' + (-cl) + ' ' + (-cy) + ')');
    R.ear[1].setAttribute('transform', 'translate(' + cr + ' ' + cy + ') rotate(' + (-sp.earR.x + eRot[1]).toFixed(2) + ') skewX(' + (-sp.tipR.x * 0.9).toFixed(2) + ') scale(' + (1 - 0.15 * (eSc[1] - 1)).toFixed(3) + ' ' + eSc[1].toFixed(3) + ') translate(' + (-cr) + ' ' + (-cy) + ')');
    // まばたき（仕草）
    var bl = gesture && gesture.pose ? gesture.pose.blink : 0;
    if (R.eyes) { if (bl > 0.01) R.eyes.setAttribute('transform', T(0, 0, 0, 1, 1 - 0.92 * bl, 200, 172)); else if (R.eyes.hasAttribute('transform')) R.eyes.removeAttribute('transform'); }
    updateFx(now, jy);
    // しっぽ
    R.tail.setAttribute('transform', T(sp.tail.x * 0.5, 0, sp.tail.x * 1.6, 1, 1, 326, 314));
    // ほっぺ：ぷにっとふくらむ
    var c = sp.cheek.x;
    var cs = [0, 0], cStretch = [0, 0];
    if (pPart === 'cheek') { cs[pSide < 0 ? 0 : 1] = 1; cStretch[pSide < 0 ? 0 : 1] = Math.min(pa, 1.3); }
    for (var ci = 0; ci < 2; ci++) {
      var dir = ci === 0 ? -1 : 1, cx0 = ci === 0 ? 124 : 276, grab = cs[ci];
      // なでた方向にほっぺが寄る／引っぱったほっぺはもちのように伸びる
      R.cheek[ci].setAttribute('transform', T(dir * c * 5 + ln * 6 + grab * px * 0.6, grab * py * 0.6, grab * pang, 1 + 0.22 * c + grab * cStretch[ci] * 1.1, 1 - 0.1 * c - grab * cStretch[ci] * 0.25, cx0, 208));
    }
    // 肉球：きゅっと縮こまる
    if (R.paw[0]) {
      R.paw[0].setAttribute('transform', T(0, 0, 0, 1 - 0.2 * sp.pawL.x, 1 - 0.2 * sp.pawL.x, 150, 316));
      R.paw[1].setAttribute('transform', T(0, 0, 0, 1 - 0.2 * sp.pawR.x, 1 - 0.2 * sp.pawR.x, 250, 316));
    }
    // 鼻：くんくん
    var st = (now - sniff.t0) / 1000, sn = 0, ss = 1;
    if (st >= 0 && st < 1.4) { sn = Math.sin(st * 42) * 2.6 * Math.exp(-st * 2.2); ss = 1 + Math.sin(st * 42 + 1) * 0.12 * Math.exp(-st * 2.2); }
    R.nose.setAttribute('transform', T(0, sn, 0, ss, ss, 200, 186));
    // ほっぺの赤み（熱＋ほっぺを押している間）
    var cheekPress = 0, k;
    for (k in presses) if (presses[k].part === 'cheek') cheekPress = 1;
    var h = Math.min(1, heat * 1.15 + cheekPress * 0.35);
    var op = Math.min(1, R.blushBase + (1 - R.blushBase) * h);
    R.blush.forEach(function (e, i) {
      var cx = i === 0 ? 112 : 288;
      e.setAttribute('opacity', op.toFixed(3));
      e.setAttribute('transform', T(0, 0, 0, 1 + 0.4 * h, 1 + 0.3 * h, cx, 202));
    });
    // へこみ（押した場所に影と縁のハイライト）
    for (var i = 0; i < 3; i++) {
      var d = sp.dent[i].x, e2 = R.dent[i];
      if (d < 0.01 && !dentOwner[i]) { e2.setAttribute('opacity', 0); continue; }
      var sc = (0.55 + 0.45 * Math.min(d, 1.4)) * (dentOwner[i] ? dentOwner[i].dentSize : (e2._size || 1));
      e2._size = dentOwner[i] ? dentOwner[i].dentSize : e2._size;
      e2.setAttribute('cx', DENT_POS[i][0].toFixed(1)); e2.setAttribute('cy', DENT_POS[i][1].toFixed(1));
      e2.setAttribute('rx', (46 * sc).toFixed(1)); e2.setAttribute('ry', (38 * sc).toFixed(1));
      e2.setAttribute('opacity', Math.max(0, Math.min(1, d)).toFixed(3));
    }
  }

  /* ---------- 押す場所 ---------- */
  function userPoint(e) {
    var svg = R.svg, m = svg.getScreenCTM();
    if (!m) return { x: 200, y: 200 };
    var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    return p.matrixTransform(m.inverse());
  }
  // どこを押しても必ず部位を返す。見た目の耳は DOM の当たりでも判定する
  function partAt(q, target) {
    var part = L.hitTest(q.x / 400, q.y / 400);
    var inEar = target && target.closest && target.closest('#ear-l, #ear-r');
    if (inEar && (part === 'head' || part === 'belly' || part === 'body' || part === 'cheek')) part = 'ear';
    return part;
  }

  var SINK = { belly: 1.0, cheek: 1.0 }; // 通常の押下では ぺたんこ閾値(0.7)を超えない。おなかの深さは へこみとゆっくりした戻りで出す
  var DENT = { cheek: [1.35, 1.1], belly: [1.5, 1.25], head: [0.8, 1], body: [0.8, 1], nose: [0.5, 0.6], paw: [0.55, 0.7], ear: [0, 1] };

  function pressTarget(p, now) {
    if (p.drag) return p.drag === 'stroke' ? 0.12 : 0.05; // なでる・引っぱり中は押しつぶさない（ぺたんこにならない）
    var base = L.reactionFor(p.part).squash * (SINK[p.part] || 1) * (p.onRabbit ? 1 : 0.5);
    return L.holdTarget(base, (now - p.t0) / 1000);
  }
  function clamp1(x) { return x > 1 ? 1 : (x < 0 || x !== x ? 0 : x); }
  function addFlap(side, n, now) {
    flaps.push({ side: side, n: n, next: now, dir: 1 });
  }

  function onDown(e) {
    if (e.button > 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    var now = performance.now();
    try { stageEl.setPointerCapture(e.pointerId); } catch (x) {}
    var q = userPoint(e);
    var part = partAt(q, e.target);
    var onRabbit = part !== 'body' || (R.rab.contains(e.target));
    var p = { id: e.pointerId, part: part, x: q.x, y: q.y, t0: now, onRabbit: onRabbit, dentSize: 1, slot: -1,
      drag: null, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, dist: 0, counted: 0, lastMove: 0, qx: q.x, qy: q.y, raw: 0 };
    var rx = L.reactionFor(part);
    presses[e.pointerId] = p;
    idle = 0; lastActionAt = now;
    if (gesture) { gesture = null; R.eyes && R.eyes.removeAttribute('transform'); } // 触り始めたらすぐ通常の反応へ
    if (onRabbit) burst(e.clientX, e.clientY);
    S.unlock();
    if (onRabbit) S.fx({ type: 'press', part: part, amount: Math.min(1, rx.squash * (SINK[part] || 1)), rapid: (now - lastTapAt) / 1000 <= L.RAPID_GAP });
    if (!touched) { touched = true; guide.classList.add('touched'); }

    // へこみの場所（空いている枠を使う）
    var dp = DENT[part] || DENT.body;
    if (onRabbit && dp[0] > 0 && part !== 'ear') {
      var slot = -1, i;
      for (i = 0; i < 3; i++) if (!dentOwner[i]) { if (slot < 0 || sp.dent[i].x < sp.dent[slot].x) slot = i; }
      if (slot >= 0) {
        p.slot = slot; dentOwner[slot] = p; p.dentSize = dp[1];
        DENT_POS[slot] = [q.x, q.y];
        sp.dent[slot].target = dp[0];
        sp.dent[slot].v += 8 * dp[0] * MUL;
      }
    }
    // 体全体：ぷにっと潰れる。おなかはゆっくり戻る
    var t = pressTarget(p, now);
    sp.body.k = part === 'belly' ? 130 : 220; sp.body.c = part === 'belly' ? 12 : 14;
    sp.body.v += (part === 'belly' ? 6 : 9) * t * MUL; // 行き過ぎで ぺたんこ域に入らないよう控えめ
    // 部位ごとの個性
    var right = q.x > 200;
    switch (part) {
      case 'cheek': sp.cheek.v += 7 * MUL; break;
      case 'head': sp.earL.v += 170 * MUL; sp.earR.v += 170 * MUL; sp.tipL.v += 130 * MUL; sp.tipR.v += 130 * MUL; sp.tail.v += 18 * MUL; break;
      case 'ear': addFlap(right ? 'r' : 'l', 7, now); break;
      case 'nose': sniff.t0 = now; tiltDir = right ? 1 : -1; tiltUntil = now + 800; break;
      case 'paw': (q.x < 200 ? sp.pawL : sp.pawR).target = 1; (q.x < 200 ? sp.pawL : sp.pawR).v += 6 * MUL; break;
      case 'belly': sp.tail.v += 25 * MUL; break;
    }
    sp.tail.v += 10 * MUL;
    if (rx.face !== 'normal') override = { id: rx.face, until: now + 1e9, press: true };
    wake();
  }


  /* ---------- なでる・引っぱる ---------- */
  function startDrag(p, now) {
    p.drag = L.dragKind(p.part);
    // 押す・長押しの反応を取り消す：へこみ・つぶれ・表情を戻す
    if (p.slot >= 0) { dentOwner[p.slot] = null; sp.dent[p.slot].target = 0; p.slot = -1; }
    sp.pawL.target = 0; sp.pawR.target = 0;
    override = { id: null, until: 0 };
    if (p.drag === 'pull') {
      pullView = { part: p.part, side: p.qx < 200 ? -1 : 1, over: false, gx: p.qx, gy: p.qy };
      sp.px.k = sp.py.k = 150; sp.px.c = sp.py.c = 7;
    }
  }
  function onMove(e) {
    var p = presses[e.pointerId];
    if (!p) return;
    var now = performance.now();
    var dx = e.clientX - p.lx, dy = e.clientY - p.ly;
    var step = Math.sqrt(dx * dx + dy * dy);
    p.lx = e.clientX; p.ly = e.clientY;
    if (!p.drag) {
      var ox = e.clientX - p.sx, oy = e.clientY - p.sy;
      if (!L.isDragging(Math.sqrt(ox * ox + oy * oy))) return; // まだ「押す」のまま
      startDrag(p, now);
      step = Math.sqrt(ox * ox + oy * oy); // 動き始めの分も距離に入れる
      dx = ox; dy = oy;
    }
    var q = userPoint(e);
    var fx = q.x - p.qx, fy = q.y - p.qy; // つかんだ点からの指のずれ（単位）
    idle = 0;
    if (p.drag === 'stroke') {
      {
        var prev = p.dist;
        p.dist += step;
        var n = p.onRabbit ? L.countForGesture('stroke', { prevDist: prev, dist: p.dist }) : 0; // 背景は数えない
        if (n > 0) { addCount(n); burst(e.clientX, e.clientY); }
        if (p.onRabbit) S.fx({ type: 'stroke', part: p.part, amount: Math.min(1, step / 30) });
      }
      p.lastMove = now;
      // 指の動きに遅れて体・頭・耳がついてくる（ばねの目標だけ動かす）
      var dirx = Math.max(-1, Math.min(1, dx / 14));
      p.leanT = Math.max(-1, Math.min(1, (p.leanT || 0) * 0.7 + dirx * 0.3 * 1.6));
      sp.lean.target = p.leanT * MUL;
      sp.headX.target = p.leanT * MUL;
      sp.earL.v += -dirx * 14 * MUL; sp.earR.v += dirx * 14 * MUL;
      sp.tipL.v += -dirx * 10 * MUL; sp.tipR.v += dirx * 10 * MUL;
      sp.tail.v += -dirx * 4 * MUL;
      sp.cheek.v += Math.min(step, 20) * 0.04 * MUL;
    } else {
      var len = Math.sqrt(fx * fx + fy * fy);
      p.raw = len;
      var r = L.pullReach(len) * MUL_PULL;
      var ux = len > 0 ? fx / len : 0, uy = len > 0 ? fy / len : 0;
      sp.px.target = ux * r; sp.py.target = uy * r;
      var wasOver = pullView.over;
      pullView.over = L.isOverstretch(len);
      if (p.onRabbit && now - (p.pullSnd || 0) > 140) { p.pullSnd = now; S.fx({ type: 'pull', part: p.part, amount: L.stretchAmount(len) }); }
      if (pullView.over && !wasOver) S.fx({ type: 'pull', part: p.part, amount: 1 });
    }
    wake();
  }

  function onUp(e) {
    var p = presses[e.pointerId];
    if (!p) return;
    delete presses[e.pointerId];
    var now = performance.now();
    lastActionAt = now;
    var dur = (now - p.t0) / 1000;
    var s = sp.body.x;
    if (p.slot >= 0) { dentOwner[p.slot] = null; sp.dent[p.slot].target = 0; sp.dent[p.slot].v -= 3 * MUL; }
    sp.pawL.target = 0; sp.pawR.target = 0;
    for (var k in presses) { if (presses[k].part === 'paw') { sp.pawL.target = sp.pawR.target = 1; } }
    // 離す：ぷるんと跳ね返る（ばねの減衰振動）
    sp.body.v -= 9 * Math.max(s, 0.2) * MUL;
    sp.cheek.v += 5 * Math.max(s, 0.2) * MUL;
    sp.tail.v -= 20 * MUL;
    sp.earL.v -= 90 * s * MUL; sp.earR.v -= 90 * s * MUL;
    var kind = p.drag || L.pressKind(dur);
    if (p.drag) {
      // 離す：ぱちんと戻る（ばねを一瞬かたくして行き過ぎさせる）
      if (p.drag === 'pull') {
        var snap = Math.min(1, p.raw / L.OVERSTRETCH);
        sp.px.k = sp.py.k = 260; sp.px.c = sp.py.c = 6.5;
        sp.cheek.v += 8 * snap * MUL; sp.earL.v += 60 * snap * MUL; sp.earR.v += 60 * snap * MUL;
        sp.tipL.v += 90 * snap * MUL; sp.tipR.v += 90 * snap * MUL; sp.body.v += 4 * snap * MUL;
        override = { id: L.isOverstretch(p.raw) ? 'surprised' : 'happy', until: now + (L.isOverstretch(p.raw) ? 700 : 450) };
        S.fx({ type: 'snap', part: p.part, amount: snap });
      } else {
        sp.lean.v -= p.leanT * 4 * MUL; // ぷるんと戻る
        if (p.onRabbit) S.fx({ type: 'release', part: p.part, amount: 0.2 });
        override = { id: 'happy', until: now + 400 };
      }
      sp.lean.target = 0; sp.headX.target = 0; sp.px.target = 0; sp.py.target = 0;
    } else if (kind === 'hold' && p.onRabbit) {
      var jv = L.jumpVelocity(s, reduced);
      S.fx({ type: 'release', part: p.part, amount: s });
      if (jv) { jump.amt = clamp1(s); jump.v = jv; jump.air = true; sp.earL.v += 140 * MUL; sp.earR.v += 140 * MUL; sp.tipL.v += 160 * MUL; sp.tipR.v += 160 * MUL; }
      override = { id: 'happy', until: now + 900 };
    } else if (override.press) {
      override = { id: override.id, until: now + 450 };
      if (p.onRabbit) S.fx({ type: 'release', part: p.part, amount: Math.max(s, 0.2) });
    }
    // 数える（背景だけを押したときは数えない）
    if (p.drag === 'pull') {
      addCount(L.countForGesture('pull', { released: true }));
      burst(e.clientX, e.clientY);
    } else if (p.drag) {
      scheduleSave(); // なでるは動かしている間に数え済み
    } else if (p.onRabbit) {
      addCount(L.countForGesture(kind, { released: true }));
      var gap = (now - lastTapAt) / 1000;
      heat = L.heatAfterTap(heat, gap);
      lastTapAt = now; lastTap = now;
      scheduleSave();
    }
    wake();
  }
  /* ---------- 回数・節目・飾り（判定は logic.js） ---------- */
  function addCount(n) {
    if (!(n > 0)) return;
    var r = L.applyCount(state, n);
    state = r.state;
    count.textContent = state.count + '回';
    scheduleSave();
    r.crossed.forEach(function (m) { specialQueue.push(L.specialFor(m)); });
    if (r.fresh.length) { renderBar(r.fresh[r.fresh.length - 1]); mountDecor(); notice(D.DECOR_NAMES[r.fresh[r.fresh.length - 1]] + 'をもらったよ'); }
    if (r.crossed.length) startNextSpecial(performance.now());
  }
  function startNextSpecial(now) {
    if (special || !specialQueue.length) return;
    var id = specialQueue.shift(), sp = L.SPECIALS[id];
    if (!sp) return startNextSpecial(now);
    special = { id: id, t0: now, dur: sp.dur, pose: L.specialPose(id, 0) };
    gesture = null;
    var sid = id;
    S.fx({ type: 'milestone' });
    // 動きのタイミングに合わせて鳴らす（くしゃみは「ため」のあと、跳ねは着地ごと）
    var cues = { 'special-10': [500], 'special-50': [750], 'special-100': [200], 'special-300': [300], 'special-1000': [200, 1000, 1800, 2600] };
    (cues[sid] || [0]).forEach(function (ms) { laterFx(ms, { type: 'special', id: sid }); });
    var c = stageEl.getBoundingClientRect();
    burst(c.left + c.width / 2, c.top + c.height * 0.35, true);
    wake();
  }
  var noticeEl = document.getElementById('notice'), noticeTimer = 0;
  function notice(text) {
    noticeEl.textContent = text; noticeEl.classList.add('show');
    clearTimeout(noticeTimer); noticeTimer = setTimeout(function () { noticeEl.classList.remove('show'); }, 2600);
  }

  /* ---------- 飾りの選択（画面の端の小さなボタン） ---------- */
  var bar = document.getElementById('decor-bar');
  function renderBar(pop) {
    bar.innerHTML = '';
    function add(name, label, html, locked, sel) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'decor-btn' + (locked ? ' locked' : '') + (name === pop ? ' pop' : '');
      b.setAttribute('aria-label', label); b.title = label; b.setAttribute('aria-pressed', sel ? 'true' : 'false');
      if (locked) b.disabled = true;
      b.innerHTML = html;
      if (!locked) b.addEventListener('click', function () { choose(name); });
      bar.appendChild(b);
    }
    add(null, '飾りなし', '<span class="none" aria-hidden="true"></span>', false, !state.selected);
    L.DECORS.forEach(function (d) {
      var open = state.unlocked.indexOf(d) >= 0;
      add(d, open ? D.DECOR_NAMES[d] : 'まだひみつ', open ? D.decorIcon(d) : '<span class="lock" aria-hidden="true">？</span>', !open, state.selected === d);
    });
  }
  function choose(name) {
    previewDecor = null;
    state = L.selectDecor(state, name);
    mountDecor(); renderBar(); scheduleSave();
  }

  /* ---------- 粒子（触った場所からふわっと。数を抑え、タップを妨げない） ---------- */
  var particlesEl = document.getElementById('particles'), liveParticles = 0, pcache = {};
  function burst(cx, cy, big) {
    var n = L.particleCountFor(liveParticles, reduced);
    if (big) n = Math.min(n + 2, L.MAX_PARTICLES - liveParticles);
    if (n <= 0 || !particlesEl.animate) return;
    var rc = stageEl.getBoundingClientRect();
    for (var i = 0; i < n; i++) {
      var q = L.particleParams(Math.random(), Math.random(), Math.random(), Math.random(), reduced);
      var el = document.createElement('div');
      el.className = 'particle';
      el.style.width = el.style.height = q.size + 'px';
      el.style.left = (cx - rc.left - q.size / 2) + 'px'; el.style.top = (cy - rc.top - q.size / 2) + 'px';
      el.innerHTML = pcache[q.kind] || (pcache[q.kind] = D.particleSvg(q.kind));
      particlesEl.appendChild(el);
      liveParticles++;
      var a = el.animate([
        { transform: 'translate(0,0) rotate(0deg) scale(.4)', opacity: 0 },
        { transform: 'translate(' + (q.dx * 0.4).toFixed(1) + 'px,' + (q.dy * 0.5).toFixed(1) + 'px) rotate(' + (q.rot * 0.5).toFixed(1) + 'deg) scale(1)', opacity: 1, offset: 0.25 },
        { transform: 'translate(' + q.dx.toFixed(1) + 'px,' + q.dy.toFixed(1) + 'px) rotate(' + q.rot.toFixed(1) + 'deg) scale(.8)', opacity: 0 }
      ], { duration: q.dur, easing: 'ease-out', fill: 'forwards' });
      (function (node) {
        var done = false;
        function end() { if (done) return; done = true; liveParticles = Math.max(0, liveParticles - 1); if (node.parentNode) node.parentNode.removeChild(node); }
        a.onfinish = end; a.oncancel = end;
      })(el);
    }
  }

  var stateTimer = 0;
  function scheduleSave() {
    clearTimeout(stateTimer);
    stateTimer = setTimeout(save, 300);
  }
  function save() {
    clearTimeout(stateTimer);
    state = L.sanitizeState(state);
    L.saveState(window.localStorage, state);
  }
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });

  stageEl.addEventListener('pointerdown', onDown);
  stageEl.addEventListener('pointermove', onMove);
  stageEl.addEventListener('pointerup', onUp);
  stageEl.addEventListener('pointercancel', onUp);
  stageEl.addEventListener('lostpointercapture', onUp);
  stageEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  stageEl.addEventListener('dragstart', function (e) { e.preventDefault(); });
  ['pointermove', 'keydown'].forEach(function (ev) { window.addEventListener(ev, function () { idle = 0; }); });

  /* ---------- フレームループ（動いている間だけ回す） ---------- */
  var raf = 0, last = 0;
  function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  function decideFace(now) {
    var pressing = false, k;
    for (k in presses) pressing = true;
    // ぺたんこ判定はばねの行き過ぎでなく、長押しのランプ（目標値）で行う
    var hold = 0;
    for (k in presses) hold = Math.max(hold, pressTarget(presses[k], now));
    var pulling = 0, over = false;
    for (k in presses) if (presses[k].drag === 'pull') { pulling = Math.max(pulling, L.stretchAmount(presses[k].raw)); over = over || L.isOverstretch(presses[k].raw); }
    if (over) return 'surprised'; // 伸ばしすぎ：目が点
    var f = L.decideExpression({ squash: pressing ? hold : 0, strokeTime: heat >= 0.9 ? Math.max(3, strokeTime) : strokeTime, heat: heat, stretch: pulling, idle: idle });
    if (f === 'flat') return f;
    if (override.id && now < override.until) return override.id;
    if (special && special.pose && !special.pose.done && special.pose.face && !pressing) return special.pose.face;
    if (gesture && gesture.pose && gesture.pose.face && !pressing) return gesture.pose.face;
    return f;
  }

  function frame(ts) {
    raf = 0;
    var now = performance.now();
    var dt = Math.min(Math.max((now - last) / 1000, 0), 0.1);
    last = now;
    var k, p, tgt = 0;
    for (k in presses) {
      p = presses[k]; tgt = Math.max(tgt, pressTarget(p, now));
      if (!p.drag && p.onRabbit && !p.holdSnd && L.pressKind((now - p.t0) / 1000) === 'hold') { p.holdSnd = true; S.fx({ type: 'hold', part: p.part, amount: pressTarget(p, now + 600) }); }
    }
    // 節目の反応・仕草の進み具合
    if (special) {
      special.pose = L.specialPose(special.id, (now - special.t0) / 1000);
      if (special.pose.done) { special = null; startNextSpecial(now); }
    }
    if (gesture) {
      gesture.pose = L.idleGesturePose(gesture.id, (now - gesture.t0) / 1000);
      if (gesture.pose.done) { gesture = null; R.eyes && R.eyes.removeAttribute('transform'); }
    }
    var spo = special && special.pose, pressing = pressingNow();
    if (spo && !pressing) tgt = Math.max(tgt, spo.squash * MUL);
    sp.body.target = tgt;
    // 耳・しっぽ・ほっぺは本体より遅れて（ばねの段を一つずつ挟んで）ついてくる
    var b = sp.body.x;
    sp.earL.target = b * 16; sp.earR.target = b * 16;
    sp.tipL.target = sp.earL.x * 0.9; sp.tipR.target = sp.earR.x * 0.9;
    sp.tail.target = b * 12;
    var cp = 0;
    for (k in presses) if (presses[k].part === 'cheek') cp = 0.8;
    sp.cheek.target = b * 0.7 + cp;
    sp.tilt.target = (now < tiltUntil ? tiltDir * 6 * MUL : 0) + (spo ? spo.tilt * MUL : 0) + (gesture && gesture.id === 'doze' ? 4 * MUL : 0);
    // 耳のぱたぱた
    for (var i = flaps.length - 1; i >= 0; i--) {
      var fl = flaps[i];
      if (now >= fl.next) {
        var a = fl.dir * MUL;
        if (fl.side === 'l') { sp.earL.v += 260 * a; sp.tipL.v += 200 * a; sp.earR.v += 60 * a; }
        else { sp.earR.v += 260 * a; sp.tipR.v += 200 * a; sp.earL.v += 60 * a; }
        fl.dir = -fl.dir; fl.next = now + 110; fl.n--;
        if (fl.n <= 0) flaps.splice(i, 1);
      }
    }
    var stroking = false;
    for (k in presses) if (presses[k].drag === 'stroke' && now - presses[k].lastMove < 150) stroking = true;
    strokeTime = L.strokeTimeNext(strokeTime, stroking, dt);
    if (!stroking) { var anyS = false; for (k in presses) if (presses[k].drag === 'stroke') anyS = true; if (anyS) sp.lean.target *= 0.9; }
    acc = L.advance(allSprings, dt, acc);
    // 跳ね（座布団に着地すると、ぽよんと潰れる）
    if (jump.air) {
      var steps = Math.max(1, Math.round(dt / L.DT));
      for (var j = 0; j < steps; j++) {
        if (L.stepJump(jump, L.DT)) { S.fx({ type: 'bounce', part: 'body', amount: jump.amt || 0.7 }); sp.body.v += 7 * MUL; sp.cheek.v += 4 * MUL; sp.earL.v += 100 * MUL; sp.earR.v += 100 * MUL; break; }
      }
    }
    heat = L.heatDecay(heat, (now - lastTap) / 1000, dt);
    if (now >= override.until && override.id && !override.press) override = { id: null, until: 0 };

    setFace(decideFace(now));
    apply(now);

    // まだ動いているか
    var active = Object.keys(presses).length > 0 || special || gesture || strokeTime > 0 || jump.air || flaps.length || heat > 0 ||
      now < tiltUntil || (now - sniff.t0) < 1500 || (override.id && !override.press && now < override.until);
    if (!active) {
      for (i = 0; i < allSprings.length; i++) {
        var s = allSprings[i];
        if (Math.abs(s.x - s.target) > 0.003 || Math.abs(s.v) > 0.05) { active = true; break; }
      }
    }
    if (active) raf = requestAnimationFrame(frame);
    else { for (i = 0; i < allSprings.length; i++) { allSprings[i].x = allSprings[i].target; allSprings[i].v = 0; } apply(now); }
  }

  // しばらく触らないと眠くなる
  function startGesture(id, now) {
    gesture = { id: id, t0: now, pose: L.idleGesturePose(id, 0) };
    S.fx({ type: 'gesture', id: id });
    if (id === 'ear') { var side = Math.random() < 0.5 ? 1 : -1, a = MUL; if (side > 0) { sp.earL.v += 240 * a; sp.tipL.v += 160 * a; } else { sp.earR.v += 240 * a; sp.tipR.v += 160 * a; } }
    else if (id === 'sniff') sniff.t0 = now;
    wake();
  }
  setInterval(function () {
    idle += 1;
    if (idle >= 20 && current !== 'sleepy') wake();
    // 触っていないとき、4〜10秒に1回ほど小さな仕草
    var now = performance.now();
    if (now < nextIdleAt) return;
    var ok = L.idleGestureAllowed({ pressing: pressingNow(), special: !!special || specialQueue.length > 0, gesture: !!gesture, hidden: document.hidden, quiet: (now - lastActionAt) / 1000 });
    if (!ok) { nextIdleAt = now + 1000; return; }
    var id = L.pickIdleGesture(Math.random());
    startGesture(id, now);
    nextIdleAt = now + L.IDLE_GESTURES[id].dur * 1000 + L.nextIdleDelay(Math.random()) * 1000;
  }, 1000);

  setFace('normal');
  renderBar();
  apply(performance.now());
  // 隠しプレビュー：?special=10|50|100|300|1000 で特別反応、?gesture=ear|blink|sniff|doze で仕草を1回だけ再生（回数・保存は変えない）
  var pvSpecial = L.specialFor(parseInt(params.get('special'), 10)), pvGesture = params.get('gesture');
  if (pvSpecial) setTimeout(function () { specialQueue.push(pvSpecial); startNextSpecial(performance.now()); }, 500);
  if (pvGesture && L.IDLE_GESTURES[pvGesture]) setTimeout(function () { startGesture(pvGesture, performance.now()); }, 500);
})();
