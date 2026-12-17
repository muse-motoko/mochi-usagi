/* もちうさ うさぎさんと舞台のSVG描画（DOM非依存の文字列生成。viewBox 0 -88 400 488。下端基準で、正方形では 0〜400 が見え、縦長では上に壁が広がる） */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MochiDraw = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var INK = '#3b2a28';

  // 決定的な疑似乱数（見た目を毎回同じにする）
  function rng(seed) {
    return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  }
  function f(n) { return Math.round(n * 10) / 10; }

  // 楕円の輪郭に小さな丸い毛のふくらみを重ねて並べる（トゲではなく、ふわっとした波形の輪郭）
  function tufts(cx, cy, rx, ry, n, len, seed, color, a0, a1) {
    var r = rng(seed), out = '';
    var per = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
    var sp = per * Math.abs(a1 - a0) / (Math.PI * 2) / n; // ふくらみの間隔
    var base = Math.max(len * 0.55, sp * 0.68);
    for (var i = 0; i < n; i++) {
      var a = a0 + (a1 - a0) * (i + 0.5 + (r() - 0.5) * 0.25) / n;
      var c = Math.cos(a), sn = Math.sin(a);
      var rr = base * (0.92 + r() * 0.2);
      var off = len * 0.12;
      out += '<circle cx="' + f(cx + c * (rx + off - rr * 0.3)) + '" cy="' + f(cy + sn * (ry + off - rr * 0.3)) + '" r="' + f(rr) + '"/>';
    }
    return '<g fill="' + color + '">' + out + '</g>';
  }
  // 毛並みの細い筋（質感）
  function strands(cx, cy, rx, ry, n, len, seed, color, opacity) {
    var r = rng(seed), out = '';
    for (var i = 0; i < n; i++) {
      var a = r() * Math.PI * 2, d = Math.sqrt(r());
      var x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d;
      var dir = Math.atan2(y - cy, x - cx);
      var l = len * (0.6 + r() * 0.8);
      out += '<path d="M' + f(x) + ' ' + f(y) + ' q' + f(Math.cos(dir + 0.4) * l * 0.5) + ' ' + f(Math.sin(dir + 0.4) * l * 0.5) + ' ' + f(Math.cos(dir) * l) + ' ' + f(Math.sin(dir) * l) + '" />';
    }
    return '<g fill="none" stroke="' + color + '" stroke-width="1.4" stroke-linecap="round" opacity="' + opacity + '">' + out + '</g>';
  }

  /* ---------- 舞台（うさぎさんより控えめな色） ---------- */
  function stage(u) {
    var s = '';
    s += '<defs>' +
      '<linearGradient id="wall' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3e4d0"/><stop offset="1" stop-color="#e6d0b6"/></linearGradient>' +
      '<linearGradient id="floor' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfc59b"/><stop offset="1" stop-color="#b9ae82"/></linearGradient>' +
      '<linearGradient id="beam' + u + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6d0" stop-opacity=".62"/><stop offset="1" stop-color="#fff6d0" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="zab' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b66e7c"/><stop offset="1" stop-color="#8d4a5c"/></linearGradient>' +
      '<pattern id="seiga' + u + '" width="22" height="12" patternUnits="userSpaceOnUse">' +
        '<path d="M0 12 a11 11 0 0 1 22 0 M5 12 a6 6 0 0 1 12 0" fill="none" stroke="#e9c2a0" stroke-width="1.3" opacity=".7"/></pattern>' +
      '<pattern id="tatami' + u + '" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 3H6" stroke="#a89d72" stroke-width=".6" opacity=".5"/></pattern>' +
      '<radialGradient id="mochi' + u + '" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ecdcd0"/></radialGradient>' +
      '</defs>';
    // 壁
    s += '<rect x="-20" y="-100" width="440" height="500" fill="url(#wall' + u + ')"/>';
    // 鴨居（縦長表示で上に広がる壁の飾り）
    s += '<rect x="-20" y="-6" width="440" height="12" fill="#8a6a4e"/><rect x="-20" y="6" width="440" height="4" fill="#5a4a2a" opacity=".25"/>' +
      '<g fill="#f5d77a" opacity=".8"><circle cx="70" cy="-52" r="2.5"/><circle cx="330" cy="-60" r="3"/><circle cx="210" cy="-40" r="2"/></g>';
    // 障子（左上）
    s += '<g>' +
      '<rect x="22" y="26" width="120" height="156" rx="4" fill="#8a6a4e"/>' +
      '<rect x="28" y="32" width="108" height="144" fill="#fbf2dc"/>' +
      '<g stroke="#8a6a4e" stroke-width="3">' +
        '<path d="M64 32V176M100 32V176"/><path d="M28 80H136M28 128H136"/></g>' +
      '<rect x="28" y="32" width="108" height="144" fill="#fff9cf" opacity=".35"/></g>';
    // 障子から差す柔らかい光
    s += '<polygon points="28,176 136,176 372,400 130,400" fill="url(#beam' + u + ')"/>';
    s += '<polygon points="136,32 136,176 330,330 330,250" fill="url(#beam' + u + ')" opacity=".4"/>';
    // 右の壁に掛け軸風の小さな丸窓
    s += '<circle cx="342" cy="84" r="34" fill="#8a6a4e"/><circle cx="342" cy="84" r="29" fill="#fbeed6"/>' +
      '<path d="M342 55V113M313 84H371" stroke="#8a6a4e" stroke-width="2.5"/>';
    // 畳の床
    s += '<rect y="248" width="400" height="152" fill="url(#floor' + u + ')"/>' +
      '<rect y="248" width="400" height="152" fill="url(#tatami' + u + ')"/>' +
      '<path d="M0 248H400" stroke="#8a6a4e" stroke-width="5"/>' +
      '<g stroke="#6f6a48" stroke-width="2.5" opacity=".55"><path d="M0 306H400M200 248V306M120 306V400M300 306V400"/></g>';
    // 座布団（影・本体・縁・模様・房）
    s += '<ellipse cx="200" cy="384" rx="150" ry="14" fill="#5a4a2a" opacity=".28"/>';
    s += '<path d="M62 372 Q64 336 90 334 L310 334 Q336 336 338 372 Q340 392 310 394 L90 394 Q60 392 62 372 Z" fill="url(#zab' + u + ')"/>';
    s += '<path d="M62 372 Q64 336 90 334 L310 334 Q336 336 338 372 Q340 392 310 394 L90 394 Q60 392 62 372 Z" fill="url(#seiga' + u + ')"/>';
    s += '<path d="M70 372 Q72 342 92 341 L308 341 Q328 342 330 372" fill="none" stroke="#f1cfa8" stroke-width="2" stroke-dasharray="5 4" opacity=".85"/>';
    s += '<path d="M64 372 Q66 336 90 335 L310 335 Q334 336 336 372" fill="none" stroke="#c98c98" stroke-width="2.5" opacity=".7"/>';
    // 房（四隅）
    [[66, 390], [334, 390], [66, 346], [334, 346]].forEach(function (p) {
      var dir = p[0] < 200 ? -1 : 1;
      s += '<g><circle cx="' + p[0] + '" cy="' + p[1] + '" r="4" fill="#e8c27a"/>' +
        '<path d="M' + (p[0] - 3) + ' ' + p[1] + ' l' + (dir * 1) + ' 14 M' + p[0] + ' ' + p[1] + ' v16 M' + (p[0] + 3) + ' ' + p[1] + ' l' + (-dir * 1) + ' 14" stroke="#e8c27a" stroke-width="2.4" stroke-linecap="round"/></g>';
    });
    // 大福（左）
    s += '<g><ellipse cx="36" cy="376" rx="22" ry="5" fill="#5a4a2a" opacity=".25"/>' +
      '<path d="M16 372 Q16 346 38 346 Q60 346 60 372 Q60 380 38 380 Q16 380 16 372Z" fill="url(#mochi' + u + ')"/>' +
      '<path d="M26 358 Q38 350 50 358" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>' +
      '<path d="M23 366 Q38 374 53 366" fill="none" stroke="#f4b6bf" stroke-width="2.5" opacity=".7"/></g>';
    // お茶（右）
    s += '<g><ellipse cx="368" cy="380" rx="22" ry="5" fill="#5a4a2a" opacity=".25"/>' +
      '<path d="M350 356 H386 Q386 380 368 380 Q350 380 350 356Z" fill="#f4efe4" stroke="#b9ae9a" stroke-width="1.5"/>' +
      '<ellipse cx="368" cy="356" rx="18" ry="4.5" fill="#9fb56a"/>' +
      '<path d="M350 364 H386" stroke="#7d9a8a" stroke-width="2.5"/>' +
      '<path d="M362 346 q-4 -8 1 -14 M372 346 q-4 -8 1 -14" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/></g>';
    // 星の飾りと桜の花びら
    function star(x, y, r, o) {
      var p = [];
      for (var i = 0; i < 10; i++) {
        var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
        p.push(f(x + Math.cos(a) * rr) + ',' + f(y + Math.sin(a) * rr));
      }
      return '<polygon points="' + p.join(' ') + '" fill="#f5d77a" opacity="' + o + '"/>';
    }
    s += star(184, 40, 9, 0.9) + star(240, 70, 6, 0.8) + star(284, 30, 7, 0.85) + star(380, 170, 6, 0.75);
    function petal(x, y, rot, sc) {
      return '<path transform="translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + sc + ')" d="M0 -8 Q7 -6 5 2 Q2 8 0 6 L-2 8 Q-6 2 -5 -4 Q-3 -8 0 -8Z" fill="#f6b8c6" opacity=".9"/>';
    }
    s += petal(170, 120, 20, 1) + petal(316, 150, -35, 0.9) + petal(40, 230, 60, 1) +
      petal(360, 250, 10, 0.8) + petal(100, 318, -20, 0.8) + petal(300, 296, 45, 0.9) + petal(230, 20, 100, 0.8);
    return s;
  }

  /* ---------- 表情差分 ---------- */
  var EX = 152, EXR = 248, EY = 172;

  function eyeOpen(cx, cy, rx, ry, withGloss) {
    var s = '<g>' +
      '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="' + INK + '"/>' +
      '<ellipse cx="' + cx + '" cy="' + (cy + ry * 0.4) + '" rx="' + (rx * 0.7) + '" ry="' + (ry * 0.5) + '" fill="#8a5240" opacity=".7"/>';
    if (withGloss) {
      s += '<circle cx="' + (cx - rx * 0.35) + '" cy="' + (cy - ry * 0.38) + '" r="' + (rx * 0.45) + '" fill="#fff"/>' +
        '<circle cx="' + (cx + rx * 0.38) + '" cy="' + (cy + ry * 0.45) + '" r="' + (rx * 0.2) + '" fill="#fff" opacity=".9"/>' +
        '<path d="M' + (cx - rx) + ' ' + (cy - ry * 0.2) + ' Q' + cx + ' ' + (cy - ry * 1.25) + ' ' + (cx + rx) + ' ' + (cy - ry * 0.2) + '" fill="none" stroke="' + INK + '" stroke-width="2.5" stroke-linecap="round"/>';
    }
    return s + '</g>';
  }
  function arc(cx, cy, up, w) { // up=true: ^ , false: ︶
    var d = up ? -1 : 1;
    return '<path d="M' + (cx - 13) + ' ' + (cy + 5 * -d) + ' Q' + cx + ' ' + (cy + 17 * d - 5 * -d * 0 + (up ? 0 : 0)) + ' ' + (cx + 13) + ' ' + (cy + 5 * -d) + '" fill="none" stroke="' + INK + '" stroke-width="' + (w || 5) + '" stroke-linecap="round"/>';
  }
  function chevrons(cx, cy, left) { // > <
    var d = left ? 1 : -1;
    return '<path d="M' + (cx - 12 * d) + ' ' + (cy - 11) + ' L' + (cx + 9 * d) + ' ' + cy + ' L' + (cx - 12 * d) + ' ' + (cy + 11) + '" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';
  }
  var MOUTH_OMEGA = '<path d="M200 192 V198" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
    '<path d="M187 199 Q193.5 209 200 198 Q206.5 209 213 199" fill="none" stroke="' + INK + '" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>';

  function sparkle(x, y, r, c) {
    return '<path d="M' + x + ' ' + (y - r) + ' Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + ' Q' + x + ' ' + y + ' ' + x + ' ' + (y + r) + ' Q' + x + ' ' + y + ' ' + (x - r) + ' ' + y + ' Q' + x + ' ' + y + ' ' + x + ' ' + (y - r) + 'Z" fill="' + c + '"/>';
  }
  function heart(x, y, sc, c) {
    return '<path transform="translate(' + x + ' ' + y + ') scale(' + sc + ')" d="M0 6 C-12 -2 -8 -12 0 -6 C8 -12 12 -2 0 6Z" fill="' + c + '"/>';
  }

  var FACES = {
    normal: function () {
      return { eyes: eyeOpen(EX, EY, 14, 17, true) + eyeOpen(EXR, EY, 14, 17, true), mouth: MOUTH_OMEGA, extra: '', blush: 0.55 };
    },
    happy: function () {
      return {
        eyes: arc(EX, EY + 2, true) + arc(EXR, EY + 2, true),
        mouth: '<path d="M200 192 V196" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M187 198 Q200 222 213 198 Q200 204 187 198Z" fill="#a8434e" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
          '<path d="M193 210 Q200 204 207 210 Q200 216 193 210Z" fill="#f08c9a"/>',
        extra: sparkle(96, 120, 9, '#fff3b0') + sparkle(306, 126, 7, '#fff3b0'), blush: 0.8
      };
    },
    melt: function () {
      return {
        eyes: arc(EX, EY - 2, false, 4.5) + arc(EXR, EY - 2, false, 4.5) +
          '<path d="M139 175 l-5 3 M165 175 l5 3 M235 175 l-5 3 M261 175 l5 3" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round"/>',
        mouth: '<path d="M200 192 V196" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M184 200 Q192 212 200 199 Q208 212 216 200" fill="none" stroke="' + INK + '" stroke-width="2.8" stroke-linecap="round"/>' +
          '<path d="M214 205 q3 10 -1 14 q-5 -2 -3 -10Z" fill="#cfe8f2" opacity=".9"/>',
        extra: heart(84, 112, 1.3, '#f48fa7') + heart(318, 100, 1, '#f9a8bb') + heart(300, 138, 0.7, '#f48fa7'), blush: 1
      };
    },
    flat: function () {
      return {
        eyes: chevrons(EX, EY, true) + chevrons(EXR, EY, false),
        mouth: '<path d="M200 192 V196" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M184 202 Q189 196 194 202 Q200 208 206 202 Q211 196 216 202" fill="none" stroke="' + INK + '" stroke-width="2.8" stroke-linecap="round"/>',
        extra: '<path d="M318 120 q6 12 0 18 q-7 -6 0 -18Z" fill="#cfe8f2" stroke="#9cc3d6" stroke-width="1"/>', blush: 0.9
      };
    },
    surprised: function () {
      return {
        eyes: '<circle cx="' + EX + '" cy="' + EY + '" r="7" fill="' + INK + '"/><circle cx="' + EXR + '" cy="' + EY + '" r="7" fill="' + INK + '"/>' +
          '<circle cx="' + (EX - 2) + '" cy="' + (EY - 2.5) + '" r="2.4" fill="#fff"/><circle cx="' + (EXR - 2) + '" cy="' + (EY - 2.5) + '" r="2.4" fill="#fff"/>',
        mouth: '<path d="M200 192 V197" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<ellipse cx="200" cy="208" rx="6.5" ry="9" fill="#8e3a46" stroke="' + INK + '" stroke-width="2.4"/><ellipse cx="200" cy="213" rx="3.6" ry="3.8" fill="#f08c9a"/>',
        extra: '<g stroke="#f2b541" stroke-width="4.5" stroke-linecap="round"><path d="M78 96 l-14 -8 M88 78 l-8 -14 M322 96 l14 -8 M312 78 l8 -14"/></g>' +
          '<path d="M316 130 q6 12 0 18 q-7 -6 0 -18Z" fill="#cfe8f2" stroke="#9cc3d6" stroke-width="1"/>', blush: 0.45
      };
    },
    sleepy: function () {
      return {
        eyes: '<path d="M138 174 Q152 184 166 174" fill="none" stroke="' + INK + '" stroke-width="4.5" stroke-linecap="round"/>' +
          '<path d="M234 174 Q248 184 262 174" fill="none" stroke="' + INK + '" stroke-width="4.5" stroke-linecap="round"/>' +
          '<path d="M137 172 l-6 -3 M167 172 l6 -3 M233 172 l-6 -3 M263 172 l6 -3" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/>',
        mouth: '<path d="M200 192 V196" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<ellipse cx="200" cy="210" rx="13" ry="15" fill="#8e3a46" stroke="' + INK + '" stroke-width="2.6"/>' +
          '<ellipse cx="200" cy="218" rx="9" ry="7" fill="#f08c9a"/>',
        extra: '<g fill="#6f7fb5" font-family="Hiragino Maru Gothic ProN, Yu Gothic, sans-serif" font-weight="bold"><text x="296" y="108" font-size="26">Z</text><text x="318" y="82" font-size="19">z</text><text x="334" y="62" font-size="14">z</text></g>', blush: 0.6
      };
    },
    sneeze: function () {
      return {
        eyes: chevrons(EX, EY, true) + chevrons(EXR, EY, false),
        mouth: '<path d="M200 192 V196" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M184 200 Q200 232 216 200 Q200 196 184 200Z" fill="#8e3a46" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
          '<ellipse cx="200" cy="216" rx="8" ry="5" fill="#f08c9a"/>',
        extra: '<g fill="#d8eef8" stroke="#9cc3d6" stroke-width="1.2">' +
          '<ellipse cx="240" cy="226" rx="4" ry="6" transform="rotate(-30 240 226)"/><ellipse cx="256" cy="238" rx="3.4" ry="5" transform="rotate(-40 256 238)"/>' +
          '<ellipse cx="226" cy="238" rx="3" ry="4.6" transform="rotate(-15 226 238)"/><circle cx="270" cy="226" r="3"/></g>' +
          '<g fill="#fff" stroke="#e7d2c0" stroke-width="1.4"><circle cx="292" cy="236" r="9"/><circle cx="308" cy="226" r="6"/><circle cx="318" cy="240" r="5"/></g>', blush: 0.7
      };
    }
  };

  /* ---------- うさぎさん ---------- */
  function rabbit(face, u) {
    var F = (FACES[face] || FACES.normal)();
    var FUR = '#fffaf0', FUR2 = '#f2dfcc', BROWN = '#c9976c';
    var s = '';
    s += '<defs>' +
      '<radialGradient id="body' + u + '" cx=".38" cy=".28" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="' + FUR + '"/><stop offset="1" stop-color="#ead2bd"/></radialGradient>' +
      '<radialGradient id="head' + u + '" cx=".36" cy=".24" r=".9"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="' + FUR + '"/><stop offset="1" stop-color="#ebd4c0"/></radialGradient>' +
      '<radialGradient id="belly' + u + '" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#f7e8da"/></radialGradient>' +
      '<linearGradient id="earO' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98259"/><stop offset=".5" stop-color="' + BROWN + '"/><stop offset="1" stop-color="#e3bf9a"/></linearGradient>' +
      '<linearGradient id="earI' + u + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4a2b3"/><stop offset="1" stop-color="#fbd2da"/></linearGradient>' +
      '<radialGradient id="blush' + u + '"><stop offset="0" stop-color="#ff7f93" stop-opacity=".85"/><stop offset=".6" stop-color="#ff9aa8" stop-opacity=".45"/><stop offset="1" stop-color="#ffb3bd" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="pad' + u + '" cx=".4" cy=".3"><stop offset="0" stop-color="#ffb8c4"/><stop offset="1" stop-color="#ee8197"/></radialGradient>' +
      '<filter id="rim' + u + '" x="-10%" y="-10%" width="120%" height="125%">' +
        '<feDropShadow dx="0" dy="0" stdDeviation="1.6" flood-color="#8c5f45" flood-opacity=".75"/>' +
        '<feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#5a3a28" flood-opacity=".28"/></filter>' +
      '</defs>';

    // 地面の影
    s += '<ellipse cx="200" cy="378" rx="112" ry="12" fill="#3a1f24" opacity=".35"/>';

    s += '<g id="rabbit' + u + '" filter="url(#rim' + u + ')">';
    // しっぽ（体の右横から小さくのぞく）
    s += '<g id="tail">' + tufts(326, 314, 17, 17, 14, 7, 77, '#fbf0e3', 0, Math.PI * 2) +
      '<circle cx="326" cy="314" r="18" fill="url(#head' + u + ')"/>' + strands(326, 314, 14, 14, 8, 8, 5, '#d9b99d', 0.6) +
      '<ellipse cx="322" cy="308" rx="7" ry="4" fill="#fff" opacity=".6"/></g>';

    // 耳（左右）。長くて先が外へ垂れる。外側は茶色、内側はピンク
    function ear(side) {
      var m = side === 'r';
      // ぺたんこの時は付け根から外へさらに倒れる
      var t = (m ? 'translate(400 0) scale(-1 1) ' : '') + (face === 'flat' ? 'rotate(9 176 104)' : '');
      return '<g id="ear-' + side + '" transform="' + t + '">' +
        '<path d="M188 104 C158 52 92 50 68 104 C50 144 44 196 54 232 C60 254 90 256 98 232 C106 202 104 160 126 134 Z" fill="url(#earO' + u + ')"/>' +
        '<path d="M178 108 C152 66 100 66 82 112 C68 148 62 192 70 224 C75 240 88 240 92 226 C98 198 98 160 118 138 Z" fill="url(#earI' + u + ')"/>' +
        '<path d="M92 90 C74 108 66 130 62 160" fill="none" stroke="#d98ba0" stroke-width="3" stroke-linecap="round" opacity=".7"/>' +
        '<path d="M110 90 C94 120 84 160 80 200 M132 96 C112 128 102 160 98 196" fill="none" stroke="#e98fa4" stroke-width="2" stroke-linecap="round" opacity=".55"/>' +
        '<path d="M104 76 C124 64 150 68 164 86" fill="none" stroke="#fff3df" stroke-width="3" stroke-linecap="round" opacity=".6"/>' +
        '<ellipse cx="68" cy="238" rx="10" ry="6" fill="#e9c3a2" opacity=".7"/>' +
        strands(80, 130, 16, 60, 16, 9, side === 'l' ? 11 : 12, '#9a6a47', 0.5) +
        '</g>';
    }
    s += ear('l') + ear('r');

    // 体と後ろ足
    s += tufts(200, 292, 104, 82, 46, 9, 31, '#fbf0e3', 0, Math.PI);
    s += '<ellipse cx="200" cy="292" rx="104" ry="82" fill="url(#body' + u + ')"/>';
    s += strands(200, 300, 90, 60, 44, 11, 3, '#d9b99d', 0.55);
    // 後ろ足（座った足の丸み）
    [[124, 352, -1], [276, 352, 1]].forEach(function (p) {
      s += '<g>' + tufts(p[0], p[1], 42, 22, 12, 6, p[2] > 0 ? 41 : 42, '#fbf0e3', 0, Math.PI) +
        '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="42" ry="23" fill="url(#body' + u + ')"/>' +
        '<ellipse cx="' + (p[0] + p[2] * 4) + '" cy="' + (p[1] + 8) + '" rx="27" ry="10" fill="#fff" opacity=".4"/>' +
        '<path d="M' + (p[0] + p[2] * 22) + ' ' + (p[1] + 10) + ' q' + (p[2] * 5) + ' 6 ' + (p[2] * 12) + ' 3" fill="none" stroke="#d9b99d" stroke-width="2" stroke-linecap="round"/></g>';
    });
    // おなか
    s += '<ellipse cx="200" cy="294" rx="62" ry="52" fill="url(#belly' + u + ')"/>' +
      '<path d="M150 262 Q200 244 250 262" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>' +
      strands(200, 300, 50, 38, 16, 8, 9, '#e3c6ad', 0.6);
    // 背中のぶち模様
    s += '<path d="M112 284 Q106 262 122 252 Q138 250 140 266 Q138 286 124 296 Q114 296 112 284Z" fill="' + BROWN + '" opacity=".85"/>' +
      strands(124, 272, 12, 18, 8, 7, 14, '#9a6a47', 0.5);

    // 頭の下の影
    s += '<ellipse cx="200" cy="248" rx="86" ry="14" fill="#c9a589" opacity=".45"/>';

    // 前足と肉球
    [[150, 1], [250, -1]].forEach(function (p) {
      var x = p[0], d = p[1];
      s += '<g id="paw-' + (d > 0 ? 'l' : 'r') + '">' + tufts(x, 316, 27, 24, 10, 6, 50 + x, '#fbf0e3', 0, Math.PI * 2) +
        '<ellipse cx="' + x + '" cy="316" rx="27" ry="24" fill="url(#head' + u + ')"/>' +
        '<path d="M' + (x - 14) + ' 300 Q' + x + ' 292 ' + (x + 14) + ' 300" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>' +
        '<path d="M' + (x - 8) + ' 326 v8 M' + x + ' 328 v8 M' + (x + 8) + ' 326 v8" stroke="#d9b99d" stroke-width="2" stroke-linecap="round"/>' +
        // 肉球（手のひらがこちらを向いている）
        '<ellipse cx="' + x + '" cy="321" rx="10" ry="8" fill="url(#pad' + u + ')"/>' +
        '<ellipse cx="' + (x - 11) + '" cy="309" rx="4.4" ry="5" fill="url(#pad' + u + ')"/>' +
        '<ellipse cx="' + x + '" cy="305" rx="4.4" ry="5.2" fill="url(#pad' + u + ')"/>' +
        '<ellipse cx="' + (x + 11) + '" cy="309" rx="4.4" ry="5" fill="url(#pad' + u + ')"/>' +
        '<ellipse cx="' + (x - 3) + '" cy="318" rx="3.5" ry="2" fill="#fff" opacity=".55"/></g>';
    });

    // 頭：ほっぺの膨らみ → 頭
    s += '<g id="head">';
    s += tufts(200, 168, 110, 82, 54, 9, 7, '#fbf0e3', Math.PI * 0.95, Math.PI * 2.05);
    s += tufts(122, 202, 52, 42, 22, 9, 17, '#fbf0e3', Math.PI * 0.4, Math.PI * 1.55);
    s += tufts(278, 202, 52, 42, 22, 9, 19, '#fbf0e3', -Math.PI * 0.55, Math.PI * 0.6);
    s += '<ellipse cx="200" cy="168" rx="110" ry="82" fill="url(#head' + u + ')"/>';
    s += '<ellipse id="cheek-l" cx="124" cy="208" rx="50" ry="36" fill="url(#head' + u + ')"/>';
    s += '<ellipse id="cheek-r" cx="276" cy="208" rx="50" ry="36" fill="url(#head' + u + ')"/>';
    s += '<path d="M170 224 Q200 238 230 224" fill="none" stroke="#e3c6ad" stroke-width="2" stroke-linecap="round" opacity=".7"/>';
    s += strands(200, 180, 100, 56, 70, 10, 21, '#d9b99d', 0.5);
    // 頭のてっぺんのぶち、つや
    s += '<path d="M168 100 Q188 90 214 98 Q222 112 204 120 Q180 124 168 100Z" fill="' + BROWN + '" opacity=".85"/>' +
      strands(194, 108, 20, 10, 10, 6, 23, '#9a6a47', 0.5);
    s += '<ellipse cx="146" cy="124" rx="28" ry="9" fill="#fff" opacity=".6" transform="rotate(-22 146 124)"/>';
    // ほっぺの赤み
    s += '<ellipse cx="112" cy="202" rx="26" ry="14" fill="url(#blush' + u + ')" opacity="' + F.blush + '"/>' +
      '<ellipse cx="288" cy="202" rx="26" ry="14" fill="url(#blush' + u + ')" opacity="' + F.blush + '"/>';
    // 顔：目・鼻・口
    s += '<g id="face"><g id="eyes">' + F.eyes + '</g>';
    s += '<g id="nose"><path d="M191 183 Q200 178 209 183 Q207 192 200 193 Q193 192 191 183Z" fill="#f08aa0" stroke="#c05f78" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<ellipse cx="196" cy="183" rx="3.2" ry="1.8" fill="#fff" opacity=".8"/></g>';
    s += F.mouth + '</g>';
    // ひげの付け根の点
    s += '<g fill="#c9a589"><circle cx="158" cy="206" r="1.5"/><circle cx="150" cy="212" r="1.5"/><circle cx="164" cy="212" r="1.5"/>' +
      '<circle cx="242" cy="206" r="1.5"/><circle cx="250" cy="212" r="1.5"/><circle cx="236" cy="212" r="1.5"/></g>';
    s += '</g>'; // head
    s += '</g>'; // rabbit

    s += '<g id="extra">' + F.extra + '</g>';
    return s;
  }

  /* ---------- 飾り（S5）：局所座標（中心0,0・幅およそ30）。うさぎさんを覆わない小ささ ---------- */
  var DECOR_NAMES = { ribbon: 'リボン', strawberry: 'いちご', sakura: '桜の花びら', taiyaki: 'たい焼き', star: '星の髪飾り' };
  function decorShape(decor) {
    switch (decor) {
      case 'ribbon':
        return '<path d="M0 0 C-8 -13 -22 -12 -21 -1 C-20 9 -8 8 0 0Z" fill="#f48fa7" stroke="#d6677f" stroke-width="1.4" stroke-linejoin="round"/>' +
          '<path d="M0 0 C8 -13 22 -12 21 -1 C20 9 8 8 0 0Z" fill="#f48fa7" stroke="#d6677f" stroke-width="1.4" stroke-linejoin="round"/>' +
          '<path d="M-13 -4 Q-9 -2 -6 -1 M13 -4 Q9 -2 6 -1" fill="none" stroke="#fbc3d0" stroke-width="1.6" stroke-linecap="round"/>' +
          '<circle r="4.2" fill="#e6708a" stroke="#d6677f" stroke-width="1.2"/><circle cx="-1.2" cy="-1.2" r="1.3" fill="#fff" opacity=".7"/>';
      case 'strawberry':
        return '<path d="M0 13 C-14 6 -15 -8 -7 -10 Q0 -7 7 -10 C15 -8 14 6 0 13Z" fill="#ee5a6a" stroke="#c23f52" stroke-width="1.3" stroke-linejoin="round"/>' +
          '<g fill="#ffe9a8"><ellipse cx="-5" cy="-1" rx="1.1" ry="1.7"/><ellipse cx="3" cy="-3" rx="1.1" ry="1.7"/><ellipse cx="6" cy="3" rx="1.1" ry="1.7"/><ellipse cx="-2" cy="5" rx="1.1" ry="1.7"/><ellipse cx="0" cy="-8" rx="1" ry="1.5" opacity="0"/></g>' +
          '<path d="M0 -9 L-7 -14 L-2 -12 L0 -17 L2 -12 L7 -14Z" fill="#6fae5a" stroke="#4d8a45" stroke-width="1" stroke-linejoin="round"/>' +
          '<ellipse cx="-6" cy="-5" rx="3" ry="2" fill="#fff" opacity=".45" transform="rotate(-30 -6 -5)"/>';
      case 'sakura':
        var pet = '';
        for (var i = 0; i < 5; i++) pet += '<path transform="rotate(' + (i * 72) + ')" d="M0 0 C-7 -4 -6 -13 -2.5 -14 L0 -11 L2.5 -14 C6 -13 7 -4 0 0Z" fill="#f9bfcd" stroke="#e48aa1" stroke-width="1" stroke-linejoin="round"/>';
        return pet + '<circle r="2.6" fill="#f5d77a"/>';
      case 'taiyaki':
        return '<path d="M-17 0 C-15 -10 -3 -13 7 -9 C11 -7 13 -4 14 -2 L21 -9 L20 3 L21 10 L14 3 C12 8 6 11 -2 11 C-11 11 -16 7 -17 0Z" fill="#e0a24e" stroke="#a9692a" stroke-width="1.4" stroke-linejoin="round"/>' +
          '<path d="M-6 -8 Q-9 0 -6 9 M0 -9 Q-3 0 0 10 M6 -7 Q3 0 6 8" fill="none" stroke="#b97a35" stroke-width="1.1" stroke-linecap="round" opacity=".7"/>' +
          '<circle cx="-11" cy="-2" r="1.8" fill="' + INK + '"/><circle cx="-11.6" cy="-2.6" r=".6" fill="#fff"/>' +
          '<ellipse cx="-3" cy="-7" rx="6" ry="2" fill="#fff" opacity=".35"/>';
      case 'star':
        var p = [];
        for (var j = 0; j < 10; j++) { var a = -Math.PI / 2 + j * Math.PI / 5, rr = j % 2 ? 6 : 14; p.push(f(Math.cos(a) * rr) + ',' + f(Math.sin(a) * rr)); }
        return '<polygon points="' + p.join(' ') + '" fill="#f7d65a" stroke="#d4a62a" stroke-width="1.3" stroke-linejoin="round"/>' +
          '<circle cx="-2" cy="-3" r="1.8" fill="#fff" opacity=".8"/>';
    }
    return '';
  }
  // うさぎさん上の位置。taiyaki は前足の間（体に付く）、ほかは頭の上（頭に付く）
  var DECOR_PLACE = {
    ribbon:     { at: 'head', x: 266, y: 106, rot: 18,  sc: 1.0 },
    strawberry: { at: 'head', x: 146, y: 104, rot: -14, sc: 0.95 },
    sakura:     { at: 'head', x: 258, y: 100, rot: 10,  sc: 0.95 },
    star:       { at: 'head', x: 142, y: 106, rot: -12, sc: 0.95 },
    taiyaki:    { at: 'body', x: 200, y: 328, rot: -6,  sc: 1.0 }
  };
  function decorSvg(decor) {
    var pl = DECOR_PLACE[decor];
    if (!pl) return null;
    return { at: pl.at, svg: '<g class="decor" pointer-events="none" transform="translate(' + pl.x + ' ' + pl.y + ') rotate(' + pl.rot + ') scale(' + pl.sc + ')">' + decorShape(decor) + '</g>' };
  }
  // 選択ボタン用の小さなアイコン
  function decorIcon(decor) {
    return '<svg viewBox="-22 -20 44 40" width="26" height="24" aria-hidden="true" focusable="false">' + decorShape(decor) + '</svg>';
  }

  /* ---------- 特別反応の演出（SVG断片。動きは main.js が与える） ---------- */
  function fxSvg(kind) {
    switch (kind) {
      case 'heart': // 耳の間に浮かぶハート
        return heart(200, 40, 3.4, '#f48fa7') + heart(150, 24, 1.3, '#f9a8bb') + heart(252, 22, 1.1, '#f9a8bb') + sparkle(200, 6, 7, '#fff3b0');
      case 'sneeze':
        return '<text x="262" y="92" font-size="26" font-weight="bold" fill="#6f7fb5" font-family="Hiragino Maru Gothic ProN, Yu Gothic, sans-serif">くしゅん！</text>';
      case 'zzz': // 鼻ちょうちん
        return '<ellipse cx="0" cy="0" rx="14" ry="16" fill="#e4f3fb" fill-opacity=".7" stroke="#9cc3d6" stroke-width="1.8"/><ellipse cx="-5" cy="-6" rx="4" ry="2.4" fill="#fff" opacity=".85" transform="rotate(-30 -5 -6)"/>';
      case 'sparkle':
        return sparkle(92, 112, 11, '#fff3b0') + sparkle(312, 104, 12, '#fff3b0') + sparkle(200, 20, 9, '#fff3b0') +
          heart(66, 190, 1.2, '#f48fa7') + heart(338, 186, 1.2, '#f48fa7') + sparkle(60, 60, 7, '#f7d65a') + sparkle(346, 50, 7, '#f7d65a');
    }
    return '';
  }
  // 触った場所から出る小さな粒（もち・ハート・星）
  function particleSvg(kind) {
    var body;
    if (kind === 'heart') body = '<path d="M12 21 C-2 11 3 1 12 7 C21 1 26 11 12 21Z" fill="#f48fa7"/><ellipse cx="8" cy="8" rx="2.4" ry="1.6" fill="#fff" opacity=".7"/>';
    else if (kind === 'star') body = '<polygon points="12,1 15,8.5 23,9 17,14 19,22 12,17.6 5,22 7,14 1,9 9,8.5" fill="#f7d65a" stroke="#e0b53a" stroke-width="1" stroke-linejoin="round"/>';
    else body = '<circle cx="12" cy="12" r="10" fill="#fffaf0" stroke="#ecd5c0" stroke-width="1.5"/><ellipse cx="8.5" cy="8" rx="3.4" ry="2.2" fill="#fff"/><circle cx="12" cy="16" r="4" fill="#f9c5cf" opacity=".5"/>';
    return '<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">' + body + '</svg>';
  }

  var uidCounter = 0;
  // 完成SVG文字列。face は logic.js の EXPRESSIONS の1つ
  function render(face) {
    var u = 'u' + (uidCounter++);
    var body = rabbit(face, u);
    if (face === 'flat') { // ぺたんこ：座布団に向かって潰れる
      body = body.replace('<g id="rabbit' + u + '"', '<g transform="translate(200 378) scale(1.08 .8) translate(-200 -378)"><g id="rabbit' + u + '"')
        .replace('</g><g id="extra">', '</g></g><g id="extra">');
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -88 400 488" preserveAspectRatio="xMidYMax slice" class="scene" data-face="' + face + '" aria-hidden="true">' +
      stage(u) + body + '</svg>';
  }

  return { render: render, decorSvg: decorSvg, decorIcon: decorIcon, DECOR_NAMES: DECOR_NAMES, fxSvg: fxSvg, particleSvg: particleSvg };
});
