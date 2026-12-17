'use strict';
var L = require('./js/logic.js');
var passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   - ' + name); }
  catch (e) { failed++; console.log('FAIL - ' + name + '\n       ' + e.message); }
}
function eq(a, b, m) { if (a !== b) throw new Error((m || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); }
function ok(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
function arrEq(a, b) { eq(JSON.stringify(a), JSON.stringify(b)); }

// ばねを動かして、収束するまでのステップ数と最大振幅を返す
function settle(part) {
  var s = L.createSpring(part, 1);
  var steps = 0, settled = -1, peakLate = 0;
  for (; steps < 120 * 20; steps++) {
    L.stepSpring(s, L.DT);
    if (settled < 0 && Math.abs(s.x) < 0.01 && Math.abs(s.v) < 0.01) settled = steps;
  }
  return { final: s.x, settled: settled };
}
function firstCrossing(part) { // 初めて平衡点(0)を通過するまでのステップ＝遅れの目安
  var s = L.createSpring(part, 1);
  for (var i = 1; i < 5000; i++) { L.stepSpring(s, L.DT); if (s.x <= 0) return i; }
  return Infinity;
}

test('固定タイムステップは1/120秒', function () { eq(L.DT, 1 / 120); });
test('全部位のばねが収束する', function () {
  Object.keys(L.SPRING_PARAMS).forEach(function (p) {
    var r = settle(p);
    ok(Math.abs(r.final) < 1e-3, p + ' not converged: ' + r.final);
    ok(r.settled >= 0, p + ' never settled');
  });
});
test('部位ごとに遅れの差がある（体 < 耳 < 耳先）', function () {
  var b = firstCrossing('body'), e = firstCrossing('ear'), t = firstCrossing('earTip');
  ok(b < e && e < t, 'body=' + b + ' ear=' + e + ' tip=' + t);
});
test('ばねは発散しない（途中の振幅も初期値以下）', function () {
  var s = L.createSpring('earTip', 1), max = 0;
  for (var i = 0; i < 2000; i++) { L.stepSpring(s, L.DT); max = Math.max(max, Math.abs(s.x)); }
  ok(max <= 1.0001, 'max=' + max);
});
test('advance は固定ステップで刻み、端数を返す', function () {
  var s = L.createSpring('body', 1);
  var acc = L.advance([s], L.DT * 2.5, 0);
  ok(Math.abs(acc - L.DT * 0.5) < 1e-9, 'acc=' + acc);
});

test('押す場所ごとに部位が分かれる', function () {
  eq(L.hitTest(0.5, 0.46), 'nose');
  eq(L.hitTest(0.36, 0.80), 'paw');
  eq(L.hitTest(0.20, 0.35), 'ear'); eq(L.hitTest(0.80, 0.35), 'ear'); eq(L.hitTest(0.18, 0.58), 'ear'); ok(L.hitTest(0.38, 0.10) !== 'ear');
  eq(L.hitTest(0.29, 0.50), 'cheek');
  eq(L.hitTest(0.5, 0.30), 'head');
  eq(L.hitTest(0.5, 0.70), 'belly');
  eq(L.hitTest(0.05, 0.95), 'body');
});
test('優先順位：鼻 > 肉球 > 耳 > ほっぺ > 頭 > おなか > 体', function () {
  arrEq(L.PART_PRIORITY, ['nose', 'paw', 'ear', 'cheek', 'head', 'belly', 'body']);
  // 鼻は頭の内側でも鼻が勝つ／ほっぺは頭の内側でもほっぺが勝つ
  eq(L.hitTest(0.5, 0.46), 'nose');
  eq(L.hitTest(0.29, 0.50), 'cheek');
});
test('体のどこでも・範囲外でも必ず反応する（反応しない場所なし）', function () {
  for (var x = -0.2; x <= 1.2; x += 0.02) for (var y = -0.2; y <= 1.2; y += 0.02) {
    var p = L.hitTest(x, y);
    ok(L.PART_PRIORITY.indexOf(p) >= 0, 'no part at ' + x + ',' + y);
    var r = L.reactionFor(p);
    ok(r && r.id && r.squash > 0, 'no reaction at ' + x + ',' + y);
  }
  eq(L.hitTest(NaN, 0.5), 'body');
  eq(L.hitTest(undefined, null), 'body');
});
test('部位ごとに反応IDが異なる', function () {
  var ids = {};
  L.PART_PRIORITY.forEach(function (p) { ids[L.reactionFor(p).id] = 1; });
  eq(Object.keys(ids).length, L.PART_PRIORITY.length);
});

test('カウント規則：押す=1／連打は1打ごと／長押し・引っぱりは離したとき', function () {
  eq(L.countForGesture('tap'), 1);
  var n = 0; for (var i = 0; i < 5; i++) n += L.countForGesture('rapid'); eq(n, 5);
  eq(L.countForGesture('hold', { released: false }), 0);
  eq(L.countForGesture('hold', { released: true }), 1);
  eq(L.countForGesture('pull', { released: false }), 0);
  eq(L.countForGesture('pull', { released: true }), 1);
});
test('なでる：一定距離ごとに1回', function () {
  var S = L.STROKE_STEP;
  eq(L.strokeCount(0, S - 1), 0);
  eq(L.strokeCount(S - 1, S), 1);
  eq(L.strokeCount(0, S * 3 + 5), 3);
  eq(L.strokeCount(S * 3, S * 2), 0);
});
test('節目判定', function () {
  arrEq(L.MILESTONES, [10, 50, 100, 300, 1000]);
  arrEq(L.milestonesCrossed(9, 10), [10]);
  arrEq(L.milestonesCrossed(10, 11), []);
  arrEq(L.milestonesCrossed(0, 120), [10, 50, 100]);
  arrEq(L.milestonesCrossed(299, 1000), [300, 1000]);
});
test('飾りの対応表と解放判定', function () {
  eq(L.MILESTONE_TABLE[10].decor, 'ribbon');
  eq(L.MILESTONE_TABLE[50].decor, 'strawberry');
  eq(L.MILESTONE_TABLE[100].decor, 'sakura');
  eq(L.MILESTONE_TABLE[300].decor, 'taiyaki');
  eq(L.MILESTONE_TABLE[1000].decor, 'star');
  arrEq(L.unlockedDecors(9), []);
  arrEq(L.unlockedDecors(10), ['ribbon']);
  arrEq(L.unlockedDecors(299), ['ribbon', 'strawberry', 'sakura']);
  arrEq(L.unlockedDecors(1000), L.DECORS);
  ok(L.isDecorUnlocked('taiyaki', 300) && !L.isDecorUnlocked('taiyaki', 299));
});

test('表情決定：7種すべて出せる', function () {
  var got = {};
  [{ sneeze: 1 }, { milestone: 1 }, { squash: 0.8 }, { strokeTime: 4 }, { heat: 0.6 }, { idle: 30 }, {}]
    .forEach(function (s) { got[L.decideExpression(s)] = 1; });
  arrEq(Object.keys(got).sort(), L.EXPRESSIONS.slice().sort());
});
test('表情決定：優先順位', function () {
  eq(L.decideExpression({ sneeze: 1, milestone: 1, squash: 1, strokeTime: 9, heat: 1, idle: 99 }), 'sneeze');
  eq(L.decideExpression({ milestone: 1, squash: 1, strokeTime: 9, heat: 1, idle: 99 }), 'surprised');
  eq(L.decideExpression({ squash: 1, strokeTime: 9, heat: 1, idle: 99 }), 'flat');
  eq(L.decideExpression({ strokeTime: 9, heat: 1, idle: 99 }), 'melt');
  eq(L.decideExpression({ heat: 1, idle: 99 }), 'happy');
  eq(L.decideExpression({ stretch: 0.5 }), 'happy');
  eq(L.decideExpression({ idle: 99 }), 'sleepy');
  eq(L.decideExpression({}), 'normal');
  eq(L.decideExpression(), 'normal');
});

function fakeStorage(v, throws) {
  return { getItem: function () { if (throws) throw new Error('x'); return v; },
           setItem: function (k, val) { if (throws) throw new Error('x'); this.saved = [k, val]; } };
}
test('保存キーは mochiusagi.v1', function () { eq(L.STORAGE_KEY, 'mochiusagi.v1'); });
test('保存→復元で値が戻る', function () {
  var st = fakeStorage(null);
  eq(L.saveState(st, { count: 123, unlocked: ['ribbon'], selected: 'sakura', sound: false }), true);
  eq(st.saved[0], 'mochiusagi.v1');
  var r = L.loadState(fakeStorage(st.saved[1]));
  eq(r.count, 123); eq(r.sound, false); eq(r.selected, 'sakura');
  arrEq(r.unlocked, ['ribbon', 'strawberry', 'sakura']);
});
test('壊れたデータでも既定値に戻って落ちない', function () {
  var d = JSON.stringify(L.defaultState());
  ['{broken', '', 'null', '[]', '"str"', '123', undefined, null].forEach(function (t) {
    eq(JSON.stringify(L.loadState(fakeStorage(t))), d, String(t));
  });
  eq(JSON.stringify(L.loadState(fakeStorage(null, true))), d, 'getItem throws');
  eq(L.saveState(fakeStorage(null, true), {}), false);
  eq(L.loadState(null).count, 0);
});
test('負数・NaN・型違いは既定値にサニタイズ', function () {
  eq(L.sanitizeState({ count: -5 }).count, 0);
  eq(L.sanitizeState({ count: NaN }).count, 0);
  eq(L.sanitizeState({ count: Infinity }).count, 0);
  eq(L.sanitizeState({ count: '50' }).count, 0);
  eq(L.sanitizeState({ count: 7.9 }).count, 7);
  eq(L.parseState('{"count":-1,"sound":"yes","selected":5,"unlocked":"x"}').sound, true);
  var s = L.sanitizeState({ count: 10, selected: 'star', unlocked: ['nope', 7, 'star'] });
  eq(s.selected, 'star'); // 保存値の解放済み飾りは尊重
  s = L.sanitizeState({ count: 0, selected: 'star', unlocked: [] });
  eq(s.selected, null); // 未解放の飾りは選べない
  arrEq(L.sanitizeState({ unlocked: ['nope', 7] }).unlocked, []);
});

test('シェア文言', function () {
  eq(L.shareText(42), 'もちうさをもちもちした回数：42回');
  eq(L.shareText(0), 'もちうさをもちもちした回数：0回');
  eq(L.shareText(-3), 'もちうさをもちもちした回数：0回');
  eq(L.shareText(NaN), 'もちうさをもちもちした回数：0回');
});

test('長押し：押すほどぺたんこに近づき、限界で止まる（flat になる）', function () {
  var base = L.reactionFor('belly').squash;
  eq(L.holdTarget(base, 0), base);
  var prev = base;
  [0.5, 1, 1.5, 2].forEach(function (t) { var v = L.holdTarget(base, t); ok(v > prev, 'monotonic ' + t); prev = v; });
  eq(L.holdTarget(base, 99), L.HOLD_MAX);
  eq(L.holdTarget(NaN, NaN), 0);
  eq(L.decideExpression({ squash: L.HOLD_MAX }), 'flat');
});
test('押す/長押しの判定と回数（1操作で1回）', function () {
  eq(L.pressKind(0.1), 'tap'); eq(L.pressKind(L.TAP_MAX), 'hold');
  eq(L.countForGesture(L.pressKind(0.1), { released: true }), 1);
  eq(L.countForGesture(L.pressKind(2), { released: true }), 1);
});
test('連打の熱：連打で上がり、離れると冷め、0〜1に収まる', function () {
  var h = 0;
  for (var i = 0; i < 6; i++) h = L.heatAfterTap(h, 0.2);
  ok(h >= 0.5 && h < 1, 'happy 域 ' + h);
  for (i = 0; i < 20; i++) h = L.heatAfterTap(h, 0.2);
  eq(h, 1);
  ok(L.heatAfterTap(0, 2) < L.heatAfterTap(0, 0.2), 'ゆっくりは上がりにくい');
  eq(L.heatDecay(0.5, 0.5, 1), 0.5);   // すぐは冷めない
  ok(L.heatDecay(0.5, 2, 1) < 0.5);
  eq(L.heatDecay(0.05, 5, 10), 0);
  eq(L.heatAfterTap(NaN, 0.1), 0.13);
});
test('跳ね：強く潰したときだけ浮き、必ず座布団(y=0)に着地する', function () {
  eq(L.jumpVelocity(0.2, false), 0);
  ok(L.jumpVelocity(0.95, false) < L.jumpVelocity(0.5, false), '潰すほど強く');
  ok(Math.abs(L.jumpVelocity(0.95, true)) < Math.abs(L.jumpVelocity(0.95, false)), 'reduced は弱い');
  var j = { y: 0, v: L.jumpVelocity(0.95, false), air: true }, top = 0, landed = false;
  for (var i = 0; i < 1200 && !landed; i++) { landed = L.stepJump(j, L.DT); top = Math.min(top, j.y); }
  ok(landed && j.y === 0 && !j.air, '着地');
  ok(top < -15 && top > -80, '少し浮く ' + top);
  eq(L.stepJump(j, L.DT), false);
});
test('なでる・引っぱる：判定・回数・伸びの上限', function () {
  eq(L.dragKind('cheek'), 'pull'); eq(L.dragKind('ear'), 'pull');
  ['head', 'belly', 'body', 'nose', 'paw'].forEach(function (p) { eq(L.dragKind(p), 'stroke'); });
  ok(!L.isDragging(L.DRAG_START - 1) && L.isDragging(L.DRAG_START), '少し動かしたら切り替わる');
  // なでる：120pxごとに1回、細かい移動に分けても合計は同じ（二重に数えない）
  var d = 0, n = 0;
  for (var i = 0; i < 500; i++) { n += L.countForGesture('stroke', { prevDist: d, dist: d + 1 }); d += 1; }
  eq(n, 4);
  eq(L.countForGesture('pull', { released: false }), 0);
  eq(L.countForGesture('pull', { released: true }), 1);
  // 伸び：単調増加で頭打ち、極端な値でも壊れない
  var prev = -1;
  [0, 10, 50, 100, 200, 1e3, 1e9].forEach(function (x) { var r = L.pullReach(x); ok(r >= prev && r <= L.PULL_REACH, 'reach ' + x); prev = r; });
  eq(L.pullReach(NaN), 0); eq(L.pullReach(-5), 0);
  ok(!L.isOverstretch(50) && L.isOverstretch(L.OVERSTRETCH), '伸ばしすぎ');
  eq(L.decideExpression({ stretch: L.stretchAmount(60) }), 'happy');
});
test('なでる時間：続けるととろける、止めると冷める', function () {
  var t = 0;
  for (var i = 0; i < 400; i++) t = L.strokeTimeNext(t, true, 0.01);
  eq(L.decideExpression({ strokeTime: t }), 'melt');
  for (i = 0; i < 400; i++) t = L.strokeTimeNext(t, false, 0.01);
  eq(t, 0);
  eq(L.strokeTimeNext(NaN, true, 1), 1);
});

test('節目：越えたときに1回だけ。まとめて越えても取りこぼさず、再度は出ない', function () {
  var st = L.defaultState(), seen = [];
  for (var i = 0; i < 1100; i++) { var r = L.applyCount(st, 1); st = r.state; seen = seen.concat(r.crossed); }
  eq(JSON.stringify(seen), JSON.stringify([10, 50, 100, 300, 1000]));
  eq(L.applyCount(st, 1).crossed.length, 0);
  // なでる等で一気に複数の節目を越えても全部出る
  var r2 = L.applyCount(L.defaultState(), 120);
  eq(JSON.stringify(r2.crossed), JSON.stringify([10, 50, 100]));
  eq(r2.state.count, 120);
  eq(L.applyCount(L.sanitizeState({ count: 9 }), 0).crossed.length, 0);
  eq(L.applyCount(L.sanitizeState({ count: 9 }), -5).state.count, 9);
  eq(L.applyCount(L.sanitizeState({ count: 9 }), 1).crossed[0], 10);
});
test('特別反応：節目ごとに別の反応で、数秒で必ず通常に戻る', function () {
  var ids = L.MILESTONES.map(L.specialFor);
  eq(new Set(ids).size, L.MILESTONES.length);
  var faces = {};
  ids.forEach(function (id) {
    var sp = L.SPECIALS[id];
    ok(sp && sp.dur >= 2 && sp.dur <= 5, id + ' は数秒');
    ok(!L.specialPose(id, 0.5).done, id + ' 開始直後は演出中');
    var end = L.specialPose(id, sp.dur);
    ok(end.done && end.hop === 0 && end.ear === 0 && end.tilt === 0 && end.squash === 0 && end.face === null, id + ' 終了後は通常');
    var nearEnd = L.specialPose(id, sp.dur - 0.02);
    ok(Math.abs(nearEnd.ear) < 8 && Math.abs(nearEnd.tilt) < 2, id + ' 終わり際は通常に近い');
    for (var t = 0; t < sp.dur; t += 0.05) {
      var p = L.specialPose(id, t);
      ok(p.hop >= 0 && p.hop <= 1 && isFinite(p.tilt) && isFinite(p.ear) && p.squash <= 1, id + ' 値が範囲内 ' + t);
      if (p.face) faces[id + ':' + p.face] = 1;
    }
  });
  eq(L.specialFor(7), null);
  ok(L.specialPose('nope', 1).done && L.specialPose('special-10', NaN).done && L.specialPose('special-10', -1).done, '不正な入力でも通常');
  eq(L.specialPose('special-50', 1.3).face, 'sneeze');
  ok(L.specialPose('special-1000', 0.6).hop > 0.5, '跳ねる');
  ok(L.specialPose('special-10', 1.5).ear > 45, '耳が上がる');
});
test('飾り：節目で解放・選択・保存と復元', function () {
  var r = L.applyCount(L.defaultState(), 10);
  eq(JSON.stringify(r.state.unlocked), JSON.stringify(['ribbon']));
  eq(r.state.selected, 'ribbon');
  eq(L.selectDecor(r.state, 'strawberry').selected, 'ribbon'); // 未解放は選べない
  var r2 = L.applyCount(r.state, 40);
  eq(JSON.stringify(r2.fresh), JSON.stringify(['strawberry']));
  eq(r2.state.selected, 'strawberry');
  eq(L.selectDecor(r2.state, 'ribbon').selected, 'ribbon');
  eq(L.selectDecor(r2.state, null).selected, null);
  ok(!L.selectDecor(r2.state, '<script>').selected || L.selectDecor(r2.state, '<script>').selected === 'strawberry', '不正な名前は無視');
  // 保存→復元で続きから
  var store = {}, fake = { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = v; } };
  var s3 = L.selectDecor(r2.state, 'ribbon');
  ok(L.saveState(fake, s3));
  var back = L.loadState(fake);
  eq(back.selected, 'ribbon'); eq(back.count, 50);
  eq(JSON.stringify(back.unlocked), JSON.stringify(['ribbon', 'strawberry']));
  // 回数が戻っても解放済みは消えない
  eq(L.sanitizeState({ count: 0, unlocked: ['sakura'], selected: 'sakura' }).selected, 'sakura');
  eq(L.sanitizeState({ count: 1000 }).unlocked.length, 5);
});
test('仕草：たまに・触っていないときだけ・触ったら出さない', function () {
  var seen = {};
  for (var i = 0; i < 100; i++) seen[L.pickIdleGesture(i / 100)] = 1;
  eq(Object.keys(seen).sort().join(), 'blink,doze,ear,sniff');
  eq(L.pickIdleGesture(NaN), L.IDLE_ORDER[0]); eq(L.pickIdleGesture(2), L.IDLE_ORDER[3]);
  ok(L.nextIdleDelay(0) >= 4 && L.nextIdleDelay(1) <= 10, '4〜10秒に1回まで');
  ok(L.idleGestureAllowed({ quiet: 5 }));
  ok(!L.idleGestureAllowed({ quiet: 1 }), '触った直後は出ない');
  ok(!L.idleGestureAllowed({ quiet: 9, pressing: true }), '触っている間は出ない');
  ok(!L.idleGestureAllowed({ quiet: 9, special: true }), '特別反応中は出ない');
  ok(!L.idleGestureAllowed({ quiet: 9, hidden: true }), '見えていないときは出ない');
  Object.keys(L.IDLE_GESTURES).forEach(function (id) {
    var g = L.IDLE_GESTURES[id];
    ok(g.dur <= 3.5, id + ' は短い');
    ok(!L.idleGesturePose(id, 0.1).done && L.idleGesturePose(id, g.dur).done, id + ' 終了');
  });
  ok(L.idleGesturePose('blink', 0.15).blink > 0.9 && L.idleGesturePose('blink', 0.001).blink < 0.1, 'まばたき');
  eq(L.idleGesturePose('doze', 1).face, 'sleepy');
});
test('粒子：出しすぎない・範囲内・弱いモーションでは控えめ', function () {
  eq(L.particleCountFor(0, false), 3); eq(L.particleCountFor(0, true), 1);
  ok(L.particleCountFor(20, false) <= 1, '多いときは減らす');
  eq(L.particleCountFor(L.MAX_PARTICLES, false), 0);
  eq(L.particleCountFor(NaN, false), 3);
  var kinds = {};
  for (var i = 0; i <= 10; i++) {
    var p = L.particleParams(i / 10, i / 10, i / 10, i / 10, false);
    kinds[p.kind] = 1;
    ok(p.dy < 0 && p.size >= 12 && p.size <= 20 && p.dur >= 800 && Math.abs(p.dx) <= 35, '範囲内 ' + i);
    var q = L.particleParams(i / 10, i / 10, i / 10, i / 10, true);
    ok(Math.abs(q.dy) < Math.abs(p.dy) && Math.abs(q.dx) <= Math.abs(p.dx), '弱い');
  }
  eq(Object.keys(kinds).sort().join(), 'heart,mochi,star');
  ok(L.PARTICLE_KINDS.indexOf(L.particleParams(NaN, NaN, NaN, NaN).kind) >= 0, 'NaN でも壊れない');
});

test('音：場所で高さが変わる（鼻>おなか）・同じ操作でも揺らぐ', function () {
  var nose = L.soundFor({ type: 'press', part: 'nose', amount: 0.5 }, 0.5), belly = L.soundFor({ type: 'press', part: 'belly', amount: 0.5 }, 0.5);
  ok(nose.freq > belly.freq * 1.5, '鼻は高い');
  ['cheek', 'belly', 'head', 'nose', 'ear', 'paw'].forEach(function (p) { eq(L.soundFor({ type: 'press', part: p, amount: .5 }, .5).voice, 'puni', p); });
  ok(L.soundFor({ type: 'press', part: 'cheek', amount: .5 }, 0).freq < L.soundFor({ type: 'press', part: 'cheek', amount: .5 }, 1).freq, '乱数で揺らぐ');
  eq(L.soundFor({ type: 'press', part: '???', amount: .5 }, .5).freq, L.soundFor({ type: 'press', part: 'body', amount: .5 }, .5).freq, '未知の部位は体');
});
test('音：強さ（つぶれ・長押し・連打・伸び）で変わる', function () {
  var weak = L.soundFor({ type: 'press', part: 'cheek', amount: 0.1 }, .5), strong = L.soundFor({ type: 'press', part: 'cheek', amount: 0.9 }, .5);
  ok(strong.freq < weak.freq && strong.dur > weak.dur && strong.gain > weak.gain, '強いほど低く長く大きい');
  ok(L.soundFor({ type: 'press', part: 'cheek', amount: .5, rapid: true }, .5).freq > L.soundFor({ type: 'press', part: 'cheek', amount: .5 }, .5).freq, '連打は軽く高い');
  ok(L.soundFor({ type: 'hold', part: 'belly', amount: 1 }, .5).dur > L.soundFor({ type: 'hold', part: 'belly', amount: 0 }, .5).dur, '長押しは長い');
  eq(L.soundFor({ type: 'hold', part: 'belly', amount: 1 }, .5).voice, 'munyu');
  ok(L.soundFor({ type: 'pull', part: 'cheek', amount: 1 }, .5).freq > L.soundFor({ type: 'pull', part: 'cheek', amount: 0 }, .5).freq, '伸びるほど高い');
  eq(L.soundLevel(0.1), 0); eq(L.soundLevel(0.5), 1); eq(L.soundLevel(0.9), 2); eq(L.soundLevel(NaN), 0);
});
test('音：操作ごとの種類（なでる・引っぱる・戻る・跳ねる・節目・特別反応）', function () {
  eq(L.soundFor({ type: 'stroke', part: 'head', amount: .5 }, .5).voice, 'stroke');
  eq(L.soundFor({ type: 'pull', part: 'ear', amount: .5 }, .5).voice, 'pull');
  eq(L.soundFor({ type: 'snap', part: 'ear', amount: .5 }, .5).voice, 'snap');
  eq(L.soundFor({ type: 'release', part: 'belly', amount: .5 }, .5).voice, 'poyon');
  eq(L.soundFor({ type: 'bounce', part: 'body', amount: 1 }, .5).voice, 'poyon');
  eq(L.soundFor({ type: 'milestone' }, .5).voice, 'kira');
  eq(L.soundFor({ type: 'special', id: 'special-50' }, .5).voice, 'hakushon');
  eq(L.soundFor({ type: 'special', id: 'special-100' }, .5).voice, 'yawn');
  eq(L.soundFor({ type: 'special', id: 'special-300' }, .5).voice, 'zzz');
  eq(L.soundFor({ type: 'special', id: 'special-1000' }, .5).voice, 'poyon');
  Object.keys(L.SPECIALS).forEach(function (id) { ok(L.soundFor({ type: 'special', id: id }, .5), id + ' に音'); });
  ok(L.soundFor({ type: 'gesture', id: 'doze' }, .5) && L.soundFor({ type: 'gesture', id: 'blink' }, .5) === null, '仕草');
  eq(L.soundFor({ type: 'nazo' }, .5), null); eq(L.soundFor(null, .5), null);
});
test('音：音量は上限内・有限値（どんな入力でも）', function () {
  L.SOUND_TYPES.forEach(function (t) {
    [0, 0.5, 1, NaN, 9, -3].forEach(function (a) {
      var o = L.soundFor({ type: t, part: 'cheek', amount: a, id: 'special-10' }, 0.3);
      if (o) ok(isFinite(o.freq) && o.freq > 50 && o.freq < 3000 && o.gain > 0 && o.gain <= 0.7 && o.dur > 0 && o.dur <= 1.5, t + ' ' + a);
    });
  });
});
test('音：同時発音数・最短間隔・OFFでは鳴らさない', function () {
  ok(L.canPlaySound(true, 0, 1, 'press'));
  ok(!L.canPlaySound(false, 0, 1, 'press'), 'OFF');
  ok(!L.canPlaySound(true, L.MAX_VOICES, 1, 'press'), '上限');
  ok(L.canPlaySound(true, L.MAX_VOICES - 1, 1, 'press'));
  ok(!L.canPlaySound(true, 0, L.MIN_GAP / 2, 'press'), '連打の詰まり');
  ok(!L.canPlaySound(true, 0, 0.05, 'stroke') && L.canPlaySound(true, 0, 0.2, 'stroke'), 'なでるは間隔をあける');
});
test('音：ON/OFF の切替と保存・復元', function () {
  var s = L.defaultState();
  ok(L.soundEnabled(s));
  var off = L.toggleSound(s);
  ok(!L.soundEnabled(off) && L.soundEnabled(s), '元は変わらない');
  var store = {}, st = { getItem: function (k) { return store[k] === undefined ? null : store[k]; }, setItem: function (k, v) { store[k] = v; } };
  ok(L.saveState(st, off));
  ok(!L.loadState(st).sound, 'OFFが復元される');
  ok(L.soundEnabled(L.toggleSound(L.loadState(st))), 'もう一度ONに');
  ok(!L.soundEnabled(null) && !L.soundEnabled({ sound: 'yes' }));
  eq(L.toggleSound({ count: 5, sound: false }).count, 5, '回数は保つ');
});
test('振動：強さで変わる・弱い・OFFでは出ない', function () {
  ok(L.vibrationFor({ type: 'press', amount: 0.9 }, true) > L.vibrationFor({ type: 'press', amount: 0.1 }, true));
  L.SOUND_TYPES.forEach(function (t) {
    [0, 0.5, 1].forEach(function (a) {
      eq(L.vibrationFor({ type: t, amount: a, id: 'special-50' }, false), null, 'OFF ' + t);
      var v = L.vibrationFor({ type: t, amount: a, id: 'special-50' }, true);
      if (v === null) return;
      var arr = [].concat(v);
      ok(arr.every(function (x) { return x > 0 && x <= 30; }) && arr.reduce(function (p, c) { return p + c; }, 0) <= 60, t + ' 強すぎない');
    });
  });
  ok(L.vibrationFor({ type: 'milestone' }, true) !== null && L.vibrationFor({ type: 'bounce', amount: 1 }, true) !== null);
  eq(L.vibrationFor({ type: 'stroke', amount: 1 }, true), null, 'なでるは振動なし');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
