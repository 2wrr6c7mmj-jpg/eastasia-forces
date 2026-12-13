// 見る人が選んだ背景と強調の色を、最初の描画の前に当てる（index.html の head で同期に読む）。
// 保存はこのブラウザの localStorage だけ。読めない・壊れているときは既定に戻す。
// 表示の設定の枠（site/js/display.js）は window.EastasiaForcesDisplayTheme を使う。
(function () {
  'use strict';
  var KEY = 'eastasia-forces-display-theme-v1';
  var BACKGROUNDS = [
    { id: 'black', label: '黒', color: '#000000' },
    { id: 'ink', label: '墨', color: '#0A0C0F' },
    { id: 'navy', label: '濃紺', color: '#04080C' },
    { id: 'forest', label: '深緑', color: '#050A07' },
    { id: 'plum', label: '紫黒', color: '#0B0912' },
    { id: 'gray', label: '灰', color: '#16181C' }
  ];
  var ACCENTS = [
    { id: 'default', label: '既定', color: '#45E6D8' },
    { id: 'pink', label: 'ピンク', color: '#FF2E88' },
    { id: 'cyan', label: 'シアン', color: '#3FD4E6' },
    { id: 'green', label: 'グリーン', color: '#B6FF3B' },
    { id: 'blue', label: 'ブルー', color: '#3D7BFF' },
    { id: 'violet', label: 'バイオレット', color: '#A06BFF' },
    { id: 'mint', label: 'ミント', color: '#3DFFC8' },
    { id: 'white', label: '白', color: '#ECECEF' },
    { id: 'gray', label: '灰', color: '#4A515B' }
  ];
  var DEFAULT = { bg: 'black', accent: 'default' };
  // 黒の背景のときの段。ほかの背景では、その色にこの段を「スクリーン」で重ねて、同じ割合で明るくする。
  var STEPS = {
    surface: [14, 14, 16],
    raised: [22, 22, 24],
    line: [38, 38, 42],
    'line-strong': [52, 52, 58],
    text: [236, 236, 238],
    muted: [163, 163, 168],
    faint: [133, 133, 139]
  };

  function find(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function rgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function hex(c) {
    return '#' + c.map(function (v) { var s = Math.round(Math.max(0, Math.min(255, v))).toString(16); return s.length < 2 ? '0' + s : s; }).join('');
  }
  function screen(base, step) {
    return base.map(function (v, i) { return 255 - ((255 - v) * (255 - step[i])) / 255; });
  }
  function mix(a, b, t) {
    return a.map(function (v, i) { return v + (b[i] - v) * t; });
  }
  function luminance(c) {
    var v = c.map(function (x) { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function contrast(a, b) {
    var x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  // 文字に使う強調の色：浮いた面の上で 4.5:1 に届くまで白に寄せる。
  function readable(color, ground) {
    for (var t = 0; t <= 1.0001; t += 0.05) {
      // 丸めた後の色で確かめる（丸めで 4.5:1 を割らないように）。
      var c = mix(color, [255, 255, 255], t).map(Math.round);
      if (contrast(c, ground) >= 4.5) return c;
    }
    return [255, 255, 255];
  }

  function normalize(value) {
    var v = value && typeof value === 'object' ? value : {};
    return {
      bg: find(BACKGROUNDS, v.bg) ? v.bg : DEFAULT.bg,
      accent: find(ACCENTS, v.accent) ? v.accent : DEFAULT.accent
    };
  }
  function read() {
    try {
      var raw = window.localStorage.getItem(KEY);
      return normalize(raw ? JSON.parse(raw) : null);
    } catch (e) {
      return normalize(null);
    }
  }
  function tokens(choice) {
    var c = normalize(choice);
    var bg = rgb(find(BACKGROUNDS, c.bg).color);
    var accent = rgb(find(ACCENTS, c.accent).color);
    var out = { bg: hex(bg) };
    for (var name in STEPS) out[name] = hex(screen(bg, STEPS[name]));
    var raised = rgb(out.raised), surface = rgb(out.surface);
    // 選んだものの面（強調の色を薄く掛けた面）。文字の補正は、浮いた面とこの面のうち明るい方を相手にする。
    out['accent-surface'] = hex(mix(surface, accent, 0.16));
    var chosen = rgb(out['accent-surface']);
    var ground = luminance(chosen) > luminance(raised) ? chosen : raised;
    // 文字の段は、どの背景の浮いた面・選んだものの面の上でも 4.5:1 以上。
    out.muted = hex(readable(rgb(out.muted), ground));
    out.faint = hex(readable(rgb(out.faint), ground));
    out.accent = hex(accent);
    out['accent-text'] = hex(readable(accent, ground));
    out['on-accent'] = contrast(accent, [0, 0, 0]) >= contrast(accent, [255, 255, 255]) ? '#000000' : '#ffffff';
    return out;
  }
  function apply(choice) {
    var c = normalize(choice), t = tokens(c), root = document.documentElement;
    for (var name in t) root.style.setProperty('--t-' + name, t[name]);
    root.setAttribute('data-theme-bg', c.bg);
    root.setAttribute('data-theme-accent', c.accent);
    var meta = document.querySelector && document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t.bg);
    return c;
  }
  var current = apply(read());
  function save(next) {
    current = apply(Object.assign({}, current, next));
    var stored = true;
    try { window.localStorage.setItem(KEY, JSON.stringify(current)); } catch (e) { stored = false; }
    try { window.dispatchEvent(new CustomEvent('eastasia-forces-display-theme', { detail: current })); } catch (e) {}
    return stored;
  }
  window.EastasiaForcesDisplayTheme = {
    KEY: KEY,
    BACKGROUNDS: BACKGROUNDS,
    ACCENTS: ACCENTS,
    DEFAULT: DEFAULT,
    STEPS: STEPS,
    read: read,
    normalize: normalize,
    tokens: tokens,
    contrast: function (a, b) { return contrast(rgb(a), rgb(b)); },
    current: function () { return current; },
    save: save
  };
})();
