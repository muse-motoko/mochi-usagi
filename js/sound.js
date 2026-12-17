/* もちうさ 音と振動（S6）：WebAudio 合成のみ。何をどう鳴らすかの判定は logic.js。ここは鳴らすだけ */
(function () {
  'use strict';
  var L = window.MochiLogic;
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, noiseBuf = null;
  var voices = 0;
  var lastAt = {};          // 種類ごとの前回(秒)
  var unlocked = false;     // ユーザー操作を受けたか
  var on = false;           // おとON/OFF（main.js から setOn で渡す）
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ユーザー操作のあとに初めて作る（自動再生しない）
  function ensure() {
    if (!AC) return false;
    try {
      if (!ctx) {
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = 0.6;
        var comp = ctx.createDynamicsCompressor(); // 重なっても割れにくくする
        master.connect(comp); comp.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    } catch (e) { return false; }
  }
  function noise() {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  // 1音：osc(f0→f1) × エンベロープ。終わったら voices を戻す
  function tone(t, f0, f1, dur, gain, type, delay) {
    var t0 = t + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(0.012, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    voices++;
    o.onended = function () { voices = Math.max(0, voices - 1); o.disconnect(); g.disconnect(); };
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function puff(t, freq, dur, gain, q, delay) { // 息・くしゃみ：帯域ノイズ
    var t0 = t + (delay || 0);
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(master);
    voices++;
    s.onended = function () { voices = Math.max(0, voices - 1); s.disconnect(); f.disconnect(); g.disconnect(); };
    s.start(t0); s.stop(t0 + dur + 0.02);
  }

  var VOICES = {
    puni: function (t, o) { tone(t, o.freq * 1.25, o.freq * 0.8, o.dur, o.gain, 'sine'); tone(t, o.freq * 2.5, o.freq * 1.6, o.dur * 0.5, o.gain * 0.25, 'triangle'); },
    munyu: function (t, o) { tone(t, o.freq * 1.2, o.freq * 0.7, o.dur, o.gain, 'sine'); tone(t, o.freq * 0.6, o.freq * 0.4, o.dur, o.gain * 0.5, 'sine'); },
    poyon: function (t, o) { tone(t, o.freq * 0.7, o.freq * 1.5, o.dur * 0.45, o.gain, 'sine'); tone(t, o.freq * 1.5, o.freq * 0.9, o.dur * 0.55, o.gain * 0.7, 'sine', o.dur * 0.35); },
    stroke: function (t, o) { tone(t, o.freq, o.freq * 0.95, o.dur, o.gain, 'sine'); },
    pull: function (t, o) { tone(t, o.freq * 0.8, o.freq * 1.3, o.dur * 1.4, o.gain, 'triangle'); },
    snap: function (t, o) { tone(t, o.freq * 1.8, o.freq * 0.6, o.dur, o.gain, 'sine'); puff(t, 2200, 0.05, o.gain * 0.3, 2); },
    kira: function (t, o) { [1, 1.25, 1.5, 2].forEach(function (m, i) { tone(t, o.freq * m, o.freq * m * 1.01, o.dur * 0.7, o.gain * (1 - i * 0.12), 'sine', i * 0.07); }); },
    hakushon: function (t, o) { // す〜っと吸って（上昇）→ はくしょん！
      tone(t, o.freq * 0.7, o.freq * 1.3, 0.28, o.gain * 0.35, 'triangle');
      puff(t, 3000, 0.22, o.gain * 0.25, 1, 0.02);
      puff(t, 1800, 0.16, o.gain * 0.9, 0.8, 0.3);
      tone(t, o.freq * 1.6, o.freq * 0.7, 0.2, o.gain * 0.7, 'sawtooth', 0.3);
    },
    yawn: function (t, o) { tone(t, o.freq * 0.9, o.freq * 1.4, 0.55, o.gain * 0.5, 'sine'); tone(t, o.freq * 1.4, o.freq * 0.5, 0.7, o.gain * 0.5, 'sine', 0.55); },
    zzz: function (t, o) { tone(t, o.freq, o.freq * 0.8, o.dur * 0.5, o.gain, 'sine'); tone(t, o.freq * 0.9, o.freq * 0.7, o.dur * 0.5, o.gain * 0.8, 'sine', o.dur * 0.5); },
    tick: function (t, o) { tone(t, o.freq, o.freq * 1.3, o.dur, o.gain, 'sine'); },
    sniff: function (t, o) { puff(t, o.freq * 3, 0.08, o.gain, 1.5); puff(t, o.freq * 3.4, 0.08, o.gain, 1.5, 0.12); }
  };

  // イベントを鳴らす（ev は logic.soundFor と同じ形）。OFF・未対応・上限超えでは何もしない
  function play(ev) {
    try {
      if (!on || !unlocked) return; // OFF・まだ一度も触られていない（自動再生しない）
      var o = L.soundFor(ev, Math.random());
      if (!o) return;
      var key = ev.type === 'stroke' ? 'stroke' : o.voice;
      if (!ensure()) return;
      var now = ctx.currentTime;
      if (!L.canPlaySound(on, voices, now - (lastAt[key] || -1), ev.type)) return;
      lastAt[key] = now;
      if (reduced) o.gain *= 0.7;
      VOICES[o.voice] && VOICES[o.voice](now + 0.005, o);
    } catch (e) {}
  }
  function buzz(ev) {
    try {
      if (!on || !navigator.vibrate) return;
      var v = L.vibrationFor(ev, on);
      if (v !== null) navigator.vibrate(v);
    } catch (e) {}
  }
  // 音と振動をまとめて
  function fx(ev) { if (!on) return; play(ev); buzz(ev); }

  window.MochiSound = {
    setOn: function (v) { on = !!v; if (!on && navigator.vibrate) { try { navigator.vibrate(0); } catch (e) {} } },
    // ユーザー操作（タップ）の中で呼ぶ：AudioContext を開始
    unlock: function () { unlocked = true; if (on) ensure(); },
    fx: fx, play: play, buzz: buzz,
    voices: function () { return voices; }
  };
})();
