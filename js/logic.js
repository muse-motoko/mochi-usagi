/* もちうさ 純粋ロジック（DOMに触れない / Node・ブラウザ両対応） */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MochiLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- 1) ばね ---------- */
  var DT = 1 / 120; // 固定タイムステップ

  // 部位ごとの剛性 k・減衰 c。耳→耳先→しっぽ/飾りの順に遅れて揺れる。
  var SPRING_PARAMS = {
    body:    { k: 220, c: 14 },
    cheek:   { k: 160, c: 9 },
    ear:     { k: 90,  c: 5 },
    earTip:  { k: 55,  c: 3 },
    tail:    { k: 70,  c: 4 },
    decor:   { k: 60,  c: 3.5 }
  };

  function createSpring(part, x0) {
    var p = SPRING_PARAMS[part] || SPRING_PARAMS.body;
    return { k: p.k, c: p.c, x: x0 || 0, v: 0, target: 0 };
  }

  // 半陰的オイラー法：先に速度、その新しい速度で位置を更新する
  function stepSpring(s, dt) {
    dt = dt || DT;
    var a = -s.k * (s.x - s.target) - s.c * s.v;
    s.v += a * dt;
    s.x += s.v * dt;
    return s;
  }

  // 実時間の経過を固定ステップに刻んで進める。残り時間(acc)を返す
  function advance(springs, elapsed, acc) {
    acc = (acc || 0) + Math.min(Math.max(elapsed, 0), 0.1);
    while (acc >= DT) {
      for (var i = 0; i < springs.length; i++) stepSpring(springs[i], DT);
      acc -= DT;
    }
    return acc;
  }

  /* ---------- 2) 押す場所判定 ---------- */
  // 正規化座標(0..1, 原点左上)。優先順位：鼻 > 肉球 > 耳 > ほっぺ > 頭 > おなか > その他の体
  var PART_PRIORITY = ['nose', 'paw', 'ear', 'cheek', 'head', 'belly', 'body'];

  function inEllipse(x, y, cx, cy, rx, ry) {
    var dx = (x - cx) / rx, dy = (y - cy) / ry;
    return dx * dx + dy * dy <= 1;
  }

  function distSeg(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay, t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy);
    t = Math.max(0, Math.min(1, t));
    var ex = ax + t * dx - px, ey = ay + t * dy - py;
    return Math.sqrt(ex * ex + ey * ey);
  }

  var REGIONS = {
    nose:  function (x, y) { return inEllipse(x, y, 0.5, 0.46, 0.05, 0.04); },
    paw:   function (x, y) { return inEllipse(x, y, 0.36, 0.80, 0.07, 0.06) || inEllipse(x, y, 0.64, 0.80, 0.07, 0.06); },
    // 見た目の垂れ耳（頭の横に垂れる）に合わせる。頭・ほっぺの下に隠れる部分は含めない
    ear:   function (x, y) {
      var lx = x < 0.5 ? x : 1 - x;
      if (inEllipse(lx, y, 0.5, 0.42, 0.275, 0.205) || inEllipse(lx, y, 0.31, 0.52, 0.125, 0.09)) return false;
      return distSeg(lx, y, 0.30, 0.20, 0.18, 0.59) <= 0.095;
    },
    cheek: function (x, y) { return inEllipse(x, y, 0.29, 0.50, 0.08, 0.07) || inEllipse(x, y, 0.71, 0.50, 0.08, 0.07); },
    head:  function (x, y) { return inEllipse(x, y, 0.5, 0.40, 0.27, 0.20); },
    belly: function (x, y) { return inEllipse(x, y, 0.5, 0.72, 0.27, 0.20); }
  };

  // どこを押しても必ず部位を返す（範囲外・NaNも 'body' 扱い）
  function hitTest(x, y) {
    if (typeof x !== 'number' || typeof y !== 'number' || x !== x || y !== y) return 'body';
    for (var i = 0; i < PART_PRIORITY.length - 1; i++) {
      var name = PART_PRIORITY[i];
      if (REGIONS[name](x, y)) return name;
    }
    return 'body';
  }

  // 部位ごとの反応（S2以降の描画・手ざわりが参照する）
  var REACTIONS = {
    nose:  { id: 'nose-boop',   squash: 0.35, face: 'surprised', spring: 'body' },
    paw:   { id: 'paw-squish',  squash: 0.40, face: 'happy',     spring: 'body' },
    ear:   { id: 'ear-flop',    squash: 0.10, face: 'normal',    spring: 'earTip' },
    cheek: { id: 'cheek-stretch', squash: 0.20, face: 'happy',   spring: 'cheek' },
    head:  { id: 'head-pat',    squash: 0.30, face: 'happy',     spring: 'ear' },
    belly: { id: 'belly-squish', squash: 0.55, face: 'happy',    spring: 'body' },
    body:  { id: 'body-squish', squash: 0.45, face: 'normal',    spring: 'body' }
  };
  function reactionFor(part) { return REACTIONS[part] || REACTIONS.body; }

  /* ---------- 3) 回数と節目 ---------- */
  var MILESTONES = [10, 50, 100, 300, 1000];
  var DECORS = ['ribbon', 'strawberry', 'sakura', 'taiyaki', 'star'];
  var MILESTONE_TABLE = {
    10:   { reaction: 'special-10',   decor: 'ribbon',     label: 'リボン' },
    50:   { reaction: 'special-50',   decor: 'strawberry', label: 'いちご' },
    100:  { reaction: 'special-100',  decor: 'sakura',     label: '桜の花びら' },
    300:  { reaction: 'special-300',  decor: 'taiyaki',    label: 'たい焼き' },
    1000: { reaction: 'special-1000', decor: 'star',       label: '星の髪飾り' }
  };

  var STROKE_STEP = 120; // なでる：この距離(px)ごとに1回

  // ジェスチャーごとの加算回数。押す=1、連打=1打ごと、長押し・引っぱり=離したとき1
  function countForGesture(type, info) {
    info = info || {};
    switch (type) {
      case 'tap': case 'rapid': return 1;
      case 'hold': case 'pull': return info.released ? 1 : 0;
      case 'stroke': return strokeCount(info.prevDist, info.dist);
      default: return 0;
    }
  }
  // なでる：累積距離が STROKE_STEP を跨いだ数
  function strokeCount(prevDist, dist) {
    prevDist = Math.max(0, +prevDist || 0);
    dist = Math.max(0, +dist || 0);
    if (dist <= prevDist) return 0;
    return Math.floor(dist / STROKE_STEP) - Math.floor(prevDist / STROKE_STEP);
  }

  // prev→next で新たに越えた節目の配列
  function milestonesCrossed(prev, next) {
    return MILESTONES.filter(function (m) { return prev < m && next >= m; });
  }
  function unlockedDecors(count) {
    return MILESTONES.filter(function (m) { return count >= m; })
      .map(function (m) { return MILESTONE_TABLE[m].decor; });
  }
  function isDecorUnlocked(decor, count) { return unlockedDecors(count).indexOf(decor) >= 0; }

  /* ---------- 4) 表情決定 ---------- */
  var EXPRESSIONS = ['normal', 'happy', 'melt', 'flat', 'surprised', 'sleepy', 'sneeze'];
  // 優先順位：くしゃみ > 節目のびっくり > ぺたんこ > とろける > 気持ちいい > 眠い > 通常
  function decideExpression(s) {
    s = s || {};
    if (s.sneeze) return 'sneeze';
    if (s.milestone) return 'surprised';
    if (s.squash >= 0.7) return 'flat';
    if (s.strokeTime >= 3) return 'melt';
    if (s.heat >= 0.5 || s.strokeTime >= 0.8 || s.stretch >= 0.3) return 'happy';
    if (s.idle >= 20) return 'sleepy';
    return 'normal';
  }

  /* ---------- 5) 保存と復元 ---------- */
  var STORAGE_KEY = 'mochiusagi.v1';
  var MAX_COUNT = 999999999;

  function defaultState() {
    return { count: 0, unlocked: [], selected: null, sound: true };
  }
  function sanitizeState(raw) {
    var d = defaultState();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
    if (typeof raw.count === 'number' && isFinite(raw.count) && raw.count >= 0) {
      d.count = Math.min(Math.floor(raw.count), MAX_COUNT);
    }
    // 解放済みは回数から導出した分と保存値（既知の飾りのみ）の和集合
    var saved = Array.isArray(raw.unlocked) ? raw.unlocked : [];
    var byCount = unlockedDecors(d.count);
    d.unlocked = DECORS.filter(function (x) { return byCount.indexOf(x) >= 0 || saved.indexOf(x) >= 0; });
    if (typeof raw.selected === 'string' && d.unlocked.indexOf(raw.selected) >= 0) d.selected = raw.selected;
    if (typeof raw.sound === 'boolean') d.sound = raw.sound;
    return d;
  }
  function parseState(text) {
    try { return sanitizeState(JSON.parse(text)); } catch (e) { return defaultState(); }
  }
  function serializeState(state) { return JSON.stringify(sanitizeState(state)); }

  function loadState(storage) {
    try { return parseState(storage.getItem(STORAGE_KEY)); } catch (e) { return defaultState(); }
  }
  function saveState(storage, state) {
    try { storage.setItem(STORAGE_KEY, serializeState(state)); return true; } catch (e) { return false; }
  }

  /* ---------- 7) 手ざわり（S3） ---------- */
  var TAP_MAX = 0.4;      // これ未満で離したら「押す」、以上なら「長押し」(秒)
  var HOLD_START = 0.25;  // 長押しで潰れ始めるまで(秒)
  var HOLD_RAMP = 1.5;    // そこから限界まで(秒)
  var HOLD_MAX = 0.95;    // 長押しの限界のつぶれ具合
  var RAPID_GAP = 0.5;    // この間隔(秒)以内の連続は連打
  var GRAVITY = 1800;     // 跳ねたあとの落下(単位/秒^2)

  function clamp01(x) { return x !== x ? 0 : Math.min(1, Math.max(0, x)); }

  // 押し続けた時間 t(秒) でのつぶれ具合の目標。base(部位ごとの反応)から限界へなめらかに近づく
  function holdTarget(base, t) {
    base = Math.min(Math.max(+base || 0, 0), HOLD_MAX);
    var u = clamp01(((+t || 0) - HOLD_START) / HOLD_RAMP);
    return base + (HOLD_MAX - base) * (1 - (1 - u) * (1 - u));
  }
  // 離したとき、押した長さから ジェスチャー種別を決める
  function pressKind(duration) { return duration >= TAP_MAX ? 'hold' : 'tap'; }

  // 連打の熱（ほっぺの赤み・目のとろけ具合 0..1）。gap=前の打から何秒あいたか
  function heatAfterTap(heat, gap) {
    var add = gap <= RAPID_GAP ? 0.13 : 0.04;
    return clamp01(clamp01(heat) + add);
  }
  // 最後の打から 1.2 秒すぎたら、毎秒 0.12 ずつ冷める
  function heatDecay(heat, sinceTap, dt) {
    if (sinceTap < 1.2) return clamp01(heat);
    return clamp01(heat - 0.12 * Math.max(dt, 0));
  }

  // 離したときの跳ね上がる初速（単位/秒、上向きが負）。つぶれ具合が大きいほど高く、弱いモーションでは控えめ
  function jumpVelocity(squash, reduced) {
    var s = clamp01(squash);
    if (s < 0.4) return 0;
    var v = -(120 + 200 * s);
    return reduced ? v * 0.25 : v;
  }
  // 跳ねの1ステップ。j={y,v,air}。着地した瞬間 true を返す
  function stepJump(j, dt) {
    if (!j.air) return false;
    j.v += GRAVITY * dt;
    j.y += j.v * dt;
    if (j.y >= 0) { j.y = 0; j.v = 0; j.air = false; return true; }
    return false;
  }

  /* ---------- 8) なでる・引っぱる（S4） ---------- */
  var DRAG_START = 10;    // 押した場所からこの距離(px)動いたら、押す/長押しでなく なでる・引っぱる になる
  var PULL_REACH = 110;   // 引っぱりで見た目が伸びる限界(単位)。どれだけ引いてもこれを超えない
  var OVERSTRETCH = 190;  // これ以上引くと「伸ばしすぎ」(びっくり)

  // 始めた部位から種別を決める：ほっぺ・耳はつまんで引っぱる、それ以外はなでる
  function dragKind(part) { return (part === 'cheek' || part === 'ear') ? 'pull' : 'stroke'; }
  function isDragging(dist) { return (+dist || 0) >= DRAG_START; }
  // 指の移動量 len → 見た目の伸び(0〜PULL_REACH)。なめらかに頭打ちになるので形が壊れない
  function pullReach(len) {
    len = Math.max(0, +len || 0);
    return PULL_REACH * (1 - Math.exp(-len / PULL_REACH));
  }
  function isOverstretch(len) { return (+len || 0) >= OVERSTRETCH; }
  // 引っぱり0..1（表情用）
  function stretchAmount(len) { return clamp01(pullReach(len) / PULL_REACH); }
  // なでている時間：動いている間は増え、止まると冷める。上限つき
  function strokeTimeNext(t, moving, dt) {
    t = Math.max(0, +t || 0); dt = Math.max(+dt || 0, 0);
    return moving ? Math.min(t + dt, 10) : Math.max(t - dt * 1.5, 0);
  }


  /* ---------- 9) 節目・飾り・粒子・仕草（S5） ---------- */
  function ease(u) { u = clamp01(u); return u * u * (3 - 2 * u); }
  // 区間 [a,b] で 0→1 になめらかに上がる
  function ramp(t, a, b) { return ease((t - a) / (b - a)); }

  // 回数を進める。新しく越えた節目と、新しく解放された飾りを一度だけ返す（連打・なでるで複数まとめて越えても取りこぼさない）
  function applyCount(state, add) {
    var prev = sanitizeState(state);
    var next = sanitizeState({ count: prev.count + Math.max(0, Math.floor(+add || 0)), unlocked: prev.unlocked, selected: prev.selected, sound: prev.sound });
    var crossed = milestonesCrossed(prev.count, next.count);
    var fresh = next.unlocked.filter(function (d) { return prev.unlocked.indexOf(d) < 0; });
    if (fresh.length) next.selected = fresh[fresh.length - 1]; // 新しい飾りはすぐ付けてあげる
    return { state: next, crossed: crossed, fresh: fresh };
  }
  // 飾りを選ぶ。null は「なし」。未解放は選べない（状態は変えない）
  function selectDecor(state, decor) {
    var s = sanitizeState(state);
    if (decor === null) { s.selected = null; return s; }
    if (s.unlocked.indexOf(decor) >= 0) s.selected = decor;
    return s;
  }

  // 節目ごとの特別反応。dur は秒。すべて数秒で通常に戻る
  var SPECIALS = {
    'special-10':   { name: '耳でハート',   dur: 3.2, fx: 'heart' },
    'special-50':   { name: 'くしゃみ',     dur: 2.6, fx: 'sneeze' },
    'special-100':  { name: 'あくび',       dur: 3.6, fx: null },
    'special-300':  { name: '寝落ちしかける', dur: 4.4, fx: 'zzz' },
    'special-1000': { name: 'うれしくて跳ねる', dur: 3.6, fx: 'sparkle' }
  };
  function specialFor(milestone) {
    var m = MILESTONE_TABLE[milestone];
    return m ? m.reaction : null;
  }
  // 経過 t 秒のポーズ。hop 0..1(跳ね具合)・tilt 度・ear 度(耳の持ち上げ)・squash(ためる 0..1)・face・fx / fxT(演出 0..1)
  function specialPose(id, t) {
    var sp = SPECIALS[id];
    var pose = { done: true, face: null, hop: 0, tilt: 0, ear: 0, squash: 0, fx: null, fxT: 0 };
    if (!sp || !(t >= 0) || t >= sp.dur) return pose;
    pose.done = false; pose.fx = sp.fx; pose.fxT = t / sp.dur;
    var back = 1 - ramp(t, sp.dur - 0.5, sp.dur); // 最後の0.5秒でふわっと通常へ
    switch (id) {
      case 'special-10': // 耳を持ち上げてハートの形を作る
        pose.face = 'happy';
        pose.ear = 62 * ramp(t, 0.1, 0.8) * back;
        pose.tilt = 3 * Math.sin(t * 5) * back;
        break;
      case 'special-50': // 吸い込んで（ため）→ くしゅん！→ 戻る
        if (t < 1.0) { pose.face = 'surprised'; pose.squash = -0.25 * ramp(t, 0, 1.0); pose.tilt = -4 * ramp(t, 0, 1.0); }
        else if (t < 1.9) { pose.face = 'sneeze'; pose.squash = 0.6; pose.tilt = 6; pose.hop = 0.25 * (1 - ramp(t, 1.0, 1.3)); }
        else { pose.face = 'normal'; }
        break;
      case 'special-100': // 大きなあくび：のけぞって口を開ける
        pose.face = t < 2.6 ? 'sleepy' : 'happy';
        pose.tilt = -7 * ramp(t, 0.2, 1.0) * (1 - ramp(t, 2.2, 2.8));
        pose.squash = -0.15 * ramp(t, 0.2, 1.0) * (1 - ramp(t, 2.2, 2.8));
        break;
      case 'special-300': { // うとうと → かくんと頭が落ちて はっと目を覚ます
        var nod = t < 2.8 ? 8 * ramp(t, 0.3, 2.5) + 2 * Math.sin(t * 3) : 8 * (1 - ramp(t, 2.8, 3.1));
        pose.tilt = nod * back;
        pose.face = t < 2.8 ? 'sleepy' : (t < 3.6 ? 'surprised' : 'normal');
        break;
      }
      case 'special-1000': { // うれしくて小さく3回跳ねる
        pose.face = 'happy';
        var u = (t - 0.2) / 0.8; // 1回0.8秒
        if (u >= 0 && u < 3) pose.hop = Math.abs(Math.sin(u * Math.PI)) * (1 - 0.15 * Math.floor(u));
        pose.ear = 20 * Math.abs(Math.sin(t * 8)) * back;
        break;
      }
    }
    return pose;
  }

  // 触っていないときの小さな仕草
  var IDLE_GESTURES = {
    ear:   { name: '耳をぴくっ', dur: 0.6, weight: 4 },
    blink: { name: 'まばたき',   dur: 0.3, weight: 4 },
    sniff: { name: '鼻くんくん', dur: 1.4, weight: 3 },
    doze:  { name: 'うとうと',   dur: 3.2, weight: 1 }
  };
  var IDLE_ORDER = ['ear', 'blink', 'sniff', 'doze'];
  var IDLE_MIN_QUIET = 3;   // 最後に触ってから、この秒数たつまで仕草は出さない
  function pickIdleGesture(r) {
    var total = 0, i;
    for (i = 0; i < IDLE_ORDER.length; i++) total += IDLE_GESTURES[IDLE_ORDER[i]].weight;
    var x = clamp01(+r || 0) * total;
    for (i = 0; i < IDLE_ORDER.length; i++) {
      x -= IDLE_GESTURES[IDLE_ORDER[i]].weight;
      if (x < 0) return IDLE_ORDER[i];
    }
    return IDLE_ORDER[IDLE_ORDER.length - 1];
  }
  function nextIdleDelay(r) { return 4 + 6 * clamp01(+r || 0); } // 4〜10秒に1回まで
  function idleGestureAllowed(s) {
    s = s || {};
    return !s.pressing && !s.special && !s.gesture && !s.hidden && (+s.quiet || 0) >= IDLE_MIN_QUIET;
  }
  // 経過 t 秒。blink 0..1(目を閉じる量)、doze は眠そうな表情
  function idleGesturePose(id, t) {
    var g = IDLE_GESTURES[id];
    var pose = { done: true, blink: 0, face: null };
    if (!g || !(t >= 0) || t >= g.dur) return pose;
    pose.done = false;
    if (id === 'blink') pose.blink = Math.sin(Math.PI * t / g.dur);
    if (id === 'doze') pose.face = 'sleepy';
    return pose;
  }

  // 粒子：出しすぎない（同時に表示する最大数と、1回に出す数）
  var PARTICLE_KINDS = ['heart', 'star', 'mochi'];
  var MAX_PARTICLES = 24;
  function particleCountFor(live, reduced) {
    live = Math.max(0, +live || 0);
    var want = live >= 16 ? 1 : (reduced ? 1 : 3);
    return Math.max(0, Math.min(want, MAX_PARTICLES - live));
  }
  // r1..r4 は 0..1 の乱数。上へふわっと昇る
  function particleParams(r1, r2, r3, r4, reduced) {
    var k = reduced ? 0.4 : 1;
    r1 = clamp01(r1); r2 = clamp01(r2); r3 = clamp01(r3); r4 = clamp01(r4);
    return {
      kind: PARTICLE_KINDS[Math.min(PARTICLE_KINDS.length - 1, Math.floor(r1 * PARTICLE_KINDS.length))],
      dx: (r2 - 0.5) * 70 * k,
      dy: -(34 + 36 * r3) * k,
      rot: (r4 - 0.5) * 50 * k,
      dur: reduced ? 600 : 900 + 400 * r3,
      size: 12 + 8 * r4
    };
  }


  /* ---------- 10) 音と振動（S6） ---------- */
  // 部位ごとの基本の高さ(Hz)：鼻・耳は高く、おなかは低くてふわっと
  var PART_PITCH = { nose: 620, ear: 540, paw: 470, cheek: 400, head: 350, belly: 250, body: 300 };
  var MAX_VOICES = 6;        // 同時に鳴らす音の上限
  var MIN_GAP = 0.035;       // 同じ種類の音の最短間隔(秒)。連打で割れない・遅れない
  var STROKE_GAP = 0.11;     // なでる音の間隔(秒)
  var SOUND_TYPES = ['press', 'hold', 'release', 'bounce', 'stroke', 'pull', 'snap', 'milestone', 'special', 'gesture'];

  function soundEnabled(state) { return !!(state && state.sound === true); }
  // おとボタン：反転して返す（元の状態は変えない）
  function toggleSound(state) {
    var s = sanitizeState(state);
    s.sound = !s.sound;
    return s;
  }
  // 強さの段階 0=弱 1=中 2=強（潰れ量・伸び 0..1 から）
  function soundLevel(x) { x = clamp01(x); return x < 0.34 ? 0 : (x < 0.67 ? 1 : 2); }

  var SPECIAL_SOUNDS = {
    'special-10': 'kira', 'special-50': 'hakushon', 'special-100': 'yawn',
    'special-300': 'zzz', 'special-1000': 'poyon'
  };
  var GESTURE_SOUNDS = { ear: 'tick', blink: null, sniff: 'sniff', doze: 'zzz' };

  // どの操作でどの音か。ev={type, part, amount(0..1: つぶれ・伸び・速さ), rapid(連打か), id(特別反応/仕草)}
  // r は 0..1 の乱数（わずかな揺らぎ）。音を出さないときは null
  function soundFor(ev, r) {
    ev = ev || {};
    if (SOUND_TYPES.indexOf(ev.type) < 0) return null;
    r = clamp01(+r || 0);
    var part = PART_PITCH[ev.part] ? ev.part : 'body';
    var amt = clamp01(ev.amount);
    var lvl = soundLevel(amt);
    var jitter = 1 + (r - 0.5) * 0.12;          // ±6% 高さを揺らす
    var base = PART_PITCH[part] * jitter;
    var o = { voice: null, freq: base, gain: 0.5, dur: 0.12, level: lvl };
    switch (ev.type) {
      case 'press': // ぷに：強いほど少し低く・長く。連打は軽く高く
        o.voice = 'puni';
        o.freq = base * (1.15 - 0.2 * amt) * (ev.rapid ? 1.12 : 1);
        o.gain = 0.35 + 0.2 * amt; o.dur = 0.09 + 0.07 * amt; break;
      case 'hold': // むにゅ：長押しで低くゆっくり
        o.voice = 'munyu'; o.freq = base * (0.9 - 0.25 * amt);
        o.gain = 0.3 + 0.15 * amt; o.dur = 0.22 + 0.2 * amt; break;
      case 'release': // 離して ぷるんと戻る
        o.voice = 'poyon'; o.freq = base * 1.05; o.gain = 0.25 + 0.2 * amt; o.dur = 0.16 + 0.08 * amt; break;
      case 'bounce': // ぺたんこから跳ねた着地：ぽよん
        o.voice = 'poyon'; o.freq = base * 0.85; o.gain = 0.45 + 0.15 * amt; o.dur = 0.26; break;
      case 'stroke': // なでる：やわらかい小さな音。速いほど少し高い
        o.voice = 'stroke'; o.freq = base * (0.9 + 0.3 * amt); o.gain = 0.14 + 0.08 * amt; o.dur = 0.1; break;
      case 'pull': // 引っぱる：伸びるほど高く
        o.voice = 'pull'; o.freq = base * (0.8 + 0.9 * amt); o.gain = 0.22 + 0.1 * amt; o.dur = 0.14; break;
      case 'snap': // ぱちんと戻る
        o.voice = 'snap'; o.freq = base * (1 + 0.4 * amt); o.gain = 0.35 + 0.2 * amt; o.dur = 0.2; break;
      case 'milestone': // 節目の小さなきらきら
        o.voice = 'kira'; o.freq = 880 * jitter; o.gain = 0.3; o.dur = 0.5; break;
      case 'special': {
        var v = SPECIAL_SOUNDS[ev.id];
        if (!v) return null;
        o.voice = v; o.freq = (v === 'hakushon' ? 520 : v === 'yawn' ? 330 : v === 'zzz' ? 220 : v === 'poyon' ? 360 : 990) * jitter;
        o.gain = 0.4; o.dur = v === 'yawn' ? 1.3 : v === 'zzz' ? 1.0 : v === 'hakushon' ? 0.5 : 0.35; break;
      }
      case 'gesture': {
        var g = GESTURE_SOUNDS[ev.id];
        if (!g) return null;
        o.voice = g; o.freq = (g === 'tick' ? 700 : g === 'sniff' ? 800 : 220) * jitter;
        o.gain = g === 'zzz' ? 0.18 : 0.12; o.dur = g === 'zzz' ? 0.9 : 0.12; break;
      }
    }
    o.gain = Math.min(0.7, o.gain);
    return o;
  }

  // 音を鳴らしてよいか。on=おとON、voices=いま鳴っている数、since=同じ種類の前回からの秒
  function canPlaySound(on, voices, since, type) {
    if (!on) return false;
    if ((+voices || 0) >= MAX_VOICES) return false;
    var gap = type === 'stroke' ? STROKE_GAP : MIN_GAP;
    return !(since < gap);
  }

  // 振動(ms の数 または パターン)。弱く短く（1回30ms以内・合計60ms以内）。音OFFのときは振動もしない（静かな方を選ぶ）
  function vibrationFor(ev, soundOn) {
    if (!soundOn) return null;
    ev = ev || {};
    var amt = clamp01(ev.amount), lvl = soundLevel(amt);
    switch (ev.type) {
      case 'press': return [8, 14, 20][lvl];
      case 'hold': return 12 + Math.round(10 * amt);
      case 'bounce': return 24;
      case 'snap': return lvl === 2 ? 28 : 14;
      case 'milestone': return [10, 30, 10];
      case 'special': return ev.id === 'special-50' ? [10, 30, 20] : 16;
      default: return null;
    }
  }

  /* ---------- 6) シェア文言 ---------- */
  function shareText(count) {
    var n = sanitizeState({ count: count }).count;
    return 'もちうさをもちもちした回数：' + n + '回';
  }

  return {
    DT: DT, SPRING_PARAMS: SPRING_PARAMS, createSpring: createSpring, stepSpring: stepSpring, advance: advance,
    PART_PRIORITY: PART_PRIORITY, hitTest: hitTest, REACTIONS: REACTIONS, reactionFor: reactionFor,
    MILESTONES: MILESTONES, DECORS: DECORS, MILESTONE_TABLE: MILESTONE_TABLE, STROKE_STEP: STROKE_STEP,
    countForGesture: countForGesture, strokeCount: strokeCount, milestonesCrossed: milestonesCrossed,
    unlockedDecors: unlockedDecors, isDecorUnlocked: isDecorUnlocked,
    EXPRESSIONS: EXPRESSIONS, decideExpression: decideExpression,
    STORAGE_KEY: STORAGE_KEY, defaultState: defaultState, sanitizeState: sanitizeState,
    parseState: parseState, serializeState: serializeState, loadState: loadState, saveState: saveState,
    shareText: shareText,
    TAP_MAX: TAP_MAX, HOLD_MAX: HOLD_MAX, RAPID_GAP: RAPID_GAP, holdTarget: holdTarget, pressKind: pressKind,
    heatAfterTap: heatAfterTap, heatDecay: heatDecay,
    DRAG_START: DRAG_START, PULL_REACH: PULL_REACH, OVERSTRETCH: OVERSTRETCH, dragKind: dragKind, isDragging: isDragging,
    pullReach: pullReach, isOverstretch: isOverstretch, stretchAmount: stretchAmount, strokeTimeNext: strokeTimeNext, jumpVelocity: jumpVelocity, stepJump: stepJump,
    applyCount: applyCount, selectDecor: selectDecor, SPECIALS: SPECIALS, specialFor: specialFor, specialPose: specialPose,
    IDLE_GESTURES: IDLE_GESTURES, IDLE_ORDER: IDLE_ORDER, IDLE_MIN_QUIET: IDLE_MIN_QUIET, pickIdleGesture: pickIdleGesture,
    nextIdleDelay: nextIdleDelay, idleGestureAllowed: idleGestureAllowed, idleGesturePose: idleGesturePose,
    PART_PITCH: PART_PITCH, MAX_VOICES: MAX_VOICES, MIN_GAP: MIN_GAP, STROKE_GAP: STROKE_GAP, SOUND_TYPES: SOUND_TYPES,
    soundEnabled: soundEnabled, toggleSound: toggleSound, soundLevel: soundLevel, soundFor: soundFor, canPlaySound: canPlaySound, vibrationFor: vibrationFor,
    PARTICLE_KINDS: PARTICLE_KINDS, MAX_PARTICLES: MAX_PARTICLES, particleCountFor: particleCountFor, particleParams: particleParams
  };
});
