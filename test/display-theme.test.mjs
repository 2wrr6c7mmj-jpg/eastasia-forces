// 色のプリセット：head で読む小さな script（site/js/display-theme.js）と、色の段（site/css/site.css の --t-*）。
// 色の一覧・名前・保存の作りは NOTAM Watch と東アジア情勢観測にそろえる。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const source = read('site/js/display-theme.js');

// script の中で作った値は、写してから比べる
const P = (v) => JSON.parse(JSON.stringify(v));
/** 小さな見立ての頁で head の script を動かす（保存してある値を渡す） */
function load(stored, { throwOnRead = false } = {}) {
  const props = {}, attrs = {}, saved = {}, events = [], meta = { content: '' };
  const window = {
    localStorage: {
      getItem(key) { if (throwOnRead) throw Error('blocked'); return key in saved ? saved[key] : stored; },
      setItem(key, value) { saved[key] = value; },
    },
    dispatchEvent(event) { events.push(event); },
  };
  const document = {
    documentElement: { style: { setProperty(name, value) { props[name] = value; } }, setAttribute(name, value) { attrs[name] = value; } },
    querySelector: (sel) => (sel === 'meta[name="theme-color"]' ? { setAttribute(name, value) { meta[name] = value; } } : null),
  };
  vm.runInNewContext(source, { window, document, CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } }, JSON, Math, Object, parseInt });
  return { theme: window.EastasiaForcesDisplayTheme, props, attrs, saved, events, meta };
}

test('色のプリセット：背景は黒を先頭に 6 色、強調は今の水色と 8 色（ほかの 2 サイトと同じ一覧と名前）', () => {
  const { theme } = load(null);
  assert.equal(theme.KEY, 'eastasia-forces-display-theme-v1');
  assert.deepEqual(P(theme.BACKGROUNDS).map((b) => [b.label, b.color]), [['黒', '#000000'], ['墨', '#0A0C0F'], ['濃紺', '#04080C'], ['深緑', '#050A07'], ['紫黒', '#0B0912'], ['灰', '#16181C']]);
  assert.deepEqual(P(theme.ACCENTS).map((a) => a.label), ['既定', 'ピンク', 'シアン', 'グリーン', 'ブルー', 'バイオレット', 'ミント', '白', '灰']);
  assert.deepEqual(P(theme.ACCENTS).map((a) => a.color), ['#45E6D8', '#FF2E88', '#3FD4E6', '#B6FF3B', '#3D7BFF', '#A06BFF', '#3DFFC8', '#ECECEF', '#4A515B']);
  assert.deepEqual(P(theme.DEFAULT), { bg: 'black', accent: 'default' });
});

test('色のプリセット：保存が無い・壊れている・知らない値・読めないときは既定に戻す', () => {
  for (const [stored, options] of [[null], ['{not json'], [JSON.stringify({ bg: 'red', accent: 42 })], ['"black"'], [null, { throwOnRead: true }]]) {
    const { theme, props } = load(stored, options);
    assert.deepEqual(P(theme.current()), { bg: 'black', accent: 'default' }, String(stored));
    assert.equal(props['--t-bg'], '#000000');
  }
  const { theme, meta } = load(JSON.stringify({ bg: 'plum', accent: 'green' }));
  assert.deepEqual(P(theme.current()), { bg: 'plum', accent: 'green' });
  assert.equal(meta.content, '#0b0912', 'ブラウザの帯も背景の色にする');
});

test('色のプリセット：site.css の既定の段は黒の地と今の水色で、面・線・文字は青みの無い灰', () => {
  const { theme, props } = load(null);
  const block = /:root \{([^}]*)\}/.exec(read('site/css/site.css'))[1];
  const declared = Object.fromEntries([...block.matchAll(/--t-([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2].toLowerCase()]));
  assert.deepEqual(declared, P(theme.tokens(theme.DEFAULT)));
  // head の script も同じ名前で書くので、script が無くても同じ見た目になる
  for (const [name, value] of Object.entries(declared)) assert.equal(props['--t-' + name], value);
  for (const name of ['surface', 'raised', 'line', 'line-strong', 'text', 'muted', 'faint']) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(declared[name].slice(i, i + 2), 16));
    assert.ok(Math.max(r, g, b) - Math.min(r, g, b) <= 6, `${name} ${declared[name]} が青みの無い灰でない`);
  }
});

test('色のプリセット：どの背景と強調の色でも、本文と強調の文字は面・選んだものの面の上で 4.5:1 以上', () => {
  const { theme } = load(null);
  for (const bg of theme.BACKGROUNDS) for (const accent of theme.ACCENTS) {
    const t = theme.tokens({ bg: bg.id, accent: accent.id });
    for (const ground of [t.bg, t.surface, t.raised, t['accent-surface']]) {
      for (const name of ['text', 'muted', 'faint', 'accent-text']) assert.ok(theme.contrast(t[name], ground) >= 4.5, `${bg.id}/${accent.id}: ${name} on ${ground}`);
    }
    assert.ok(theme.contrast(t['on-accent'], t.accent) >= 4.5, `${accent.id}: 強調の色の上の文字`);
    assert.equal(t.accent, accent.color.toLowerCase(), '線と枠は選んだ色のまま');
  }
});

test('色のプリセット：選んだ色はこのブラウザに保存し、すぐ当てる', () => {
  const { theme, props, attrs, saved, events } = load(null);
  assert.equal(theme.save({ bg: 'gray' }), true);
  assert.deepEqual(JSON.parse(saved[theme.KEY]), { bg: 'gray', accent: 'default' });
  assert.equal(props['--t-bg'], '#16181c');
  assert.equal(attrs['data-theme-bg'], 'gray');
  assert.equal(events.at(-1).type, 'eastasia-forces-display-theme');
  assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|sendBeacon/, '選んだ色はこのブラウザから出さない');
});

test('色のプリセット：head で色の script を画面の script より先に、自分のサイトの普通の script として読む', () => {
  const index = read('site/index.html');
  const head = index.slice(0, index.indexOf('</head>'));
  assert.match(head, /<script src="js\/display-theme\.js"><\/script>/);
  assert.ok(head.indexOf('js/display-theme.js') < head.indexOf('js/app.js'));
  assert.ok(head.indexOf('css/site.css') < head.indexOf('js/display-theme.js'));
  assert.match(head, /<meta name="theme-color" content="#000000">/);
  // 入口は上の帯に 1 つ。枠は js/display.js が開く
  const header = /<header class="top">([\s\S]*?)<\/header>/.exec(index)[1];
  assert.match(header, /<button class="tdisp" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="dset" aria-label="表示の設定"/);
  assert.match(read('site/js/app.js'), /import \{ setupDisplay \} from '\.\/display\.js';/);
  assert.doesNotMatch(read('site/js/display.js'), /style="/, 'CSP で止まるので、HTML の style 属性で塗らない');
});

test('色のプリセット：紺がかった面・青緑の線・青白い文字の色を画面に残さない', () => {
  const OLD = /#(060a0f|0b1219|111c26|1d3442|2c4252|d6e2e9|8ba3b0|5f7684|0f2a30|1f5d5a)\b|rgba\(6, 10, 15/i;
  for (const f of ['site/css/site.css', 'site/index.html', 'site/favicon.svg']) assert.equal(read(f).match(OLD), null, f);
  const css = read('site/css/site.css');
  assert.doesNotMatch(css, /var\(--cyan/, '強調の色は --accent（線・枠）と --accent-text（文字）から取る');
  assert.doesNotMatch(css, /radial-gradient|text-shadow|drop-shadow/);
});

test('色のプリセット：強調の文字に opacity を掛けない（補正は 4.5:1 ちょうどまでなので、薄めると割れる）。枠は選んだ色のまま', () => {
  const css = read('site/css/site.css');
  for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (/(?:^|[;\s])color: var\(--accent-text\)/.test(m[2])) assert.doesNotMatch(m[2], /opacity/, m[1].trim());
  }
  assert.doesNotMatch(css, /border(?:-[a-z]+)?(?:-color)?: [^;}]*var\(--accent-text\)/, '枠に補正した文字の色を使っている');
});
