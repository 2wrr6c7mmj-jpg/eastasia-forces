// 艦級の側面図を画面に出す試験（scripts/profiles.mjs・site/js/profile.js）。node だけで回す（依存なし）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, mkdtempSync, rmSync, existsSync, cpSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import { tmpdir } from 'node:os';
import {
  buildProfiles, transformSvg, profileCredit, creditInSvg, sourcePage, svgSize, profilePath,
  PROFILE_INDEX, PROFILE_DIR, PROFILE_ROOT_ID, ALLOWED_COLORS, PROFILE_LICENSES,
} from '../scripts/profiles.mjs';
import { buildSite } from '../scripts/build-site.mjs';
import { buildHolo } from '../scripts/holo.mjs';
import { PROFILE_INDEX as SITE_PROFILE_INDEX } from '../site/js/config.js';
import { profileHtml, profileDialogHtml, openProfile, closeProfileByHistory, isLocalProfile, PROFILE_TITLE_ID } from '../site/js/profile.js';
import { buildDb, DATA_FILES, nameOf } from '../site/js/db.js';
import { bookBody, estimate } from '../site/js/book.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const drawn = readJson('profiles/index.json').drawn;
const classIds = new Set(readJson('data/classes.json').map((c) => c.id));
let cache;
const built = () => (cache ??= buildProfiles(ROOT, classIds));
let dbCache;
function db() {
  if (!dbCache) {
    const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))]));
    dbCache = buildDb({ ...raw, profiles: built().index, holo: buildHolo(ROOT, classIds).index });
  }
  return dbCache;
}
const SVG = (body = '', attrs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 200" width="1000" height="200"${attrs}>
<rect width="1000" height="200" fill="#061219"/>
<polygon points="0,0 10,10" fill="rgba(63,208,224,.07)" stroke="#5fe3f2"/>${body}
<text x="8" y="10" font-size="8" fill="#6f8791">原図：作者（Shipbucket.com、CC BY-NC 4.0）を元に外形を描いた</text>
</svg>
`;

test('側面図：描いた艦級（index.json の drawn）は全部、公開の出力に入り、一覧が指す', async () => {
  const svgs = readdirSync(join(ROOT, 'profiles/svg')).filter((f) => f.endsWith('.svg'));
  assert.equal(drawn.length, svgs.length, 'drawn と profiles/svg の数が違う');
  assert.ok(drawn.length >= 100);
  const out = mkdtempSync(join(tmpdir(), 'eaf-prof-'));
  try {
    await buildSite(join(out, 'dist'));
    const dist = join(out, 'dist');
    const index = JSON.parse(readFileSync(join(dist, PROFILE_INDEX), 'utf8'));
    assert.deepEqual(Object.keys(index).sort(), drawn.map((d) => d.class).sort());
    for (const [cls, p] of Object.entries(index)) {
      assert.ok(classIds.has(cls), `${cls} が data/classes.json に無い`);
      assert.match(p.svg, new RegExp(`^${PROFILE_DIR}/${cls.replace(/\./g, '\\.')}\\.[0-9a-f]{8}\\.svg$`), cls);
      assert.ok(isLocalProfile(p.svg), cls);
      assert.ok(existsSync(join(dist, p.svg)), `${p.svg} が出力に無い`);
      const svg = readFileSync(join(dist, p.svg), 'utf8');
      assert.equal(p.svg, profilePath(cls, Buffer.from(svg)), `${cls} の名前の hash が中身と合わない`);
      assert.deepEqual({ w: p.w, h: p.h }, svgSize(svg), cls);
    }
    assert.equal(readdirSync(join(dist, PROFILE_DIR)).length, drawn.length, '一覧に無い図が出力にある');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('側面図：一覧は長くキャッシュする profiles/ の外に置き、図は immutable。画面の設定と組み立ての名前がそろう', () => {
  const h = readFileSync(join(ROOT, 'site/_headers'), 'utf8');
  assert.equal(SITE_PROFILE_INDEX, PROFILE_INDEX);
  assert.ok(!PROFILE_INDEX.startsWith(`${PROFILE_DIR}/`));
  assert.match(h, /\n\/profiles\/\*\n {2}Cache-Control: public, max-age=\d+, immutable/);
  assert.match(h, /\n\/profiles\.json\n {2}Cache-Control: public, max-age=0, must-revalidate/);
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  assert.match(app, /PROFILE_INDEX/, '画面が一覧を読まない');
  assert.match(app, /openProfile\(document, fig, db/, '押しても拡大しない');
});

test('側面図の色：背景は透明、外形の線と面は currentColor（強調の色）、ほかは青みの無い灰。決まりの外の色は出さない', () => {
  const hexes = [...ALLOWED_COLORS].filter((c) => c.startsWith('#'));
  for (const c of hexes) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    assert.ok(Math.max(r, g, b) - Math.min(r, g, b) <= 8, `${c} に青みがある`);
  }
  for (const { path, buf } of built().files) {
    const s = buf.toString('utf8');
    assert.match(s, new RegExp(`^<svg [^>]*id="${PROFILE_ROOT_ID}"`), `${path} の根に id が無い`);
    assert.match(s, /<rect [^>]*fill="none"/, `${path} の背景が透明でない`);
    assert.match(s, /stroke="currentColor"/, `${path} の外形が強調の色でない`);
    for (const [, c] of s.matchAll(/\s(?:fill|stroke)="([^"]*)"/g)) assert.ok(ALLOWED_COLORS.has(c), `${path} に ${c}`);
    assert.ok(!/#061219|#5fe3f2|#4f8796|#1f4250|#6f8791|rgba\(63,208,224/.test(s), `${path} に元の青い色が残る`);
  }
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  // 外形は、面の上で読めるよう補正した強調の色（--accent-text）
  assert.match(css, /\.prof-open \{[^}]*color: var\(--accent-text\)/, '図に補正した強調の色が当たらない');
  assert.match(css, /\.prof-big \{[^}]*color: var\(--accent-text\)/, '拡大の図に補正した強調の色が当たらない');
});

test('側面図の色：どの背景・強調の色の設定でも、外形（--accent-text）は稜線（#6a6a70）より明るく、面の上で読める', () => {
  const window = { localStorage: { getItem: () => null, setItem() {} }, dispatchEvent() {} };
  const document = { documentElement: { style: { setProperty() {} }, setAttribute() {} }, querySelector: () => null };
  vm.runInNewContext(readFileSync(join(ROOT, 'site/js/display-theme.js'), 'utf8'), { window, document, CustomEvent: class {}, JSON, Math, Object, parseInt });
  const theme = window.EastasiaForcesDisplayTheme;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (h) => {
    const v = rgb(h).map((x) => x / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const ridge = '#6a6a70';
  assert.ok(ALLOWED_COLORS.has(ridge));
  let n = 0;
  for (const b of theme.BACKGROUNDS) {
    for (const a of theme.ACCENTS) {
      const t = theme.tokens({ bg: b.id, accent: a.id });
      const line = t['accent-text'];
      assert.ok(lum(line) > lum(ridge), `${b.id}・${a.id}：外形 ${line} が稜線より暗い`);
      assert.ok(ratio(line, ridge) >= 1.4, `${b.id}・${a.id}：外形と稜線の差が小さい`);
      for (const g of [t.bg, t.surface]) assert.ok(ratio(line, g) >= 4.5, `${b.id}・${a.id}：外形 ${line} が ${g} の上で読めない`);
      n++;
    }
  }
  assert.equal(n, 54);
  // 強調の色そのまま（補正なし）の「灰」は稜線より暗い：補正した色を使う理由
  assert.ok(lum('#4A515B') < lum(ridge));
});

test('側面図の出典：図の左上の文字は残し、画面にも同じ文を利用条件と元の頁の link と出す', () => {
  const index = built().index;
  for (const row of drawn) {
    const p = index[row.class];
    const raw = readFileSync(join(ROOT, 'profiles/svg', `${row.class}.svg`), 'utf8');
    const out = built().files.find((f) => f.path === p.svg).buf.toString('utf8');
    const inSvg = creditInSvg(raw);
    if (inSvg) {
      assert.equal(p.credit, inSvg, `${row.class} の credit が図と違う`);
      assert.equal(creditInSvg(out), inSvg, `${row.class} の図から出典の文字が消えた`);
    }
    assert.ok(p.credit.length > 10, row.class);
    assert.match(p.license.url, /^https:\/\//, row.class);
    assert.equal(p.license.name, PROFILE_LICENSES[row.source.license].name);
    assert.match(p.page, /^https:\/\//, `${row.class} の元の頁が無い`);
    // 利用条件は文にも出す（Shipbucket は CC BY-NC 4.0、CC BY-SA の写真から描いた図は同じ条件を書く）
    if (row.method === 'shipbucket') assert.match(p.credit, /Shipbucket\.com、CC BY-NC 4\.0/, row.class);
    if (/^CC-BY-SA/.test(row.source.license)) assert.match(p.credit, /CC BY-SA 4\.0.*同じ条件（CC BY-SA）/, row.class);
    if (row.source.license === 'PD-USGov') assert.match(p.credit, /パブリックドメイン/, row.class);
    if (row.source.license === 'PDL-1.0') assert.match(p.credit, /PDL1\.0/, row.class);
    if (row.method === 'oni') assert.match(p.credit, /Office of Naval Intelligence/, row.class);
    // 文に index.json の作者と利用条件の名が入る
    const author = row.source.authors ?? row.source.author;
    assert.ok(author && p.credit.includes(author), `${row.class}：出典の文に作者「${author}」が無い`);
    const licWord = { 'CC-BY-NC-4.0': 'CC BY-NC 4.0', 'CC-BY-SA-4.0': 'CC BY-SA 4.0', 'CC-BY-4.0': 'CC BY 4.0', 'CC-BY-2.0': 'CC BY 2.0', 'PDL-1.0': 'PDL1.0', 'PD-USGov': 'パブリックドメイン' }[row.source.license];
    assert.ok(licWord && p.credit.includes(licWord), `${row.class}：出典の文に利用条件「${licWord}」が無い`);
    const html = profileHtml(row.class, p, 'X');
    assert.ok(html.includes(`<div class="prof-credit">`), row.class);
    assert.ok(html.includes(`href="${p.license.url}"`) && html.includes(`href="${p.page}"`.replaceAll('&', '&amp;')), `${row.class} の link が無い`);
  }
  assert.equal(sourcePage({ kind: 'commons_source', commons_file: 'A b (c).jpg' }), 'https://commons.wikimedia.org/wiki/File:A_b_(c).jpg');
});

test('崩れた図は組み立てで止める（色・スクリプト・外への参照・形・重なり・無い艦級・出典の無い図）', () => {
  assert.doesNotThrow(() => transformSvg(SVG()));
  assert.throws(() => transformSvg(SVG('<line stroke="#ff0000"/>')), /決まりの外の色/);
  assert.throws(() => transformSvg(SVG('<script>alert(1)</script>')), /スクリプト/);
  assert.throws(() => transformSvg(SVG('', ' onload="alert(1)"')), /スクリプト/);
  assert.throws(() => transformSvg(SVG('<image href="https://example.com/a.png"/>')), /外への参照/);
  assert.throws(() => transformSvg(SVG('<g style="fill:red"/>')), /style/);
  assert.throws(() => transformSvg(SVG('', ' id="x"')), /id/);
  assert.throws(() => transformSvg('<html></html>'), /svg/);
  assert.throws(() => transformSvg(SVG().replace('</svg>', '')), /svg/);
  assert.throws(() => svgSize('<svg width="1"></svg>'), /viewBox/);
  assert.throws(() => profileCredit({ class: 'X', source: { kind: 'shipbucket' } }, '<svg></svg>'), /出典の文字/);
  assert.match(profileCredit({ class: 'X', source: { kind: 'oni_guide', author: 'ONI', title: 'T', date: '2024-04' } }, '<svg></svg>'), /^原図：ONI「T」（2024-04、パブリックドメイン/);

  const tmp = mkdtempSync(join(tmpdir(), 'eaf-prof-bad-'));
  try {
    cpSync(join(ROOT, 'profiles/index.json'), join(tmp, 'profiles/index.json'));
    cpSync(join(ROOT, 'profiles/svg'), join(tmp, 'profiles/svg'), { recursive: true });
    assert.doesNotThrow(() => buildProfiles(tmp, classIds));
    assert.throws(() => buildProfiles(tmp, new Set([...classIds].filter((c) => c !== drawn[0].class))), /classes\.json に無い/);
    const idx = readJson('profiles/index.json');
    writeFileSync(join(tmp, 'profiles/index.json'), JSON.stringify({ ...idx, drawn: [...idx.drawn, idx.drawn[0]] }));
    assert.throws(() => buildProfiles(tmp, classIds), /2 つある/);
    writeFileSync(join(tmp, 'profiles/index.json'), JSON.stringify({ ...idx, drawn: [{ ...idx.drawn[0], source: { ...idx.drawn[0].source, license: 'ARR' } }] }));
    assert.throws(() => buildProfiles(tmp, classIds), /利用条件/);
    writeFileSync(join(tmp, 'profiles/index.json'), JSON.stringify({ ...idx, drawn: [{ ...idx.drawn[0], source: { kind: 'shipbucket', drawing: 'http://shipbucket.com/drawings/1', license: 'CC-BY-NC-4.0' } }] }));
    assert.throws(() => buildProfiles(tmp, classIds), /元の頁の URL が https/);
    writeFileSync(join(tmp, 'profiles/index.json'), JSON.stringify({ ...idx, drawn: [{ ...idx.drawn[0], source: { kind: 'jso_pdf', license: 'PDL-1.0' } }] }));
    assert.throws(() => buildProfiles(tmp, classIds), /元の頁の URL が https/);
    writeFileSync(join(tmp, 'profiles/index.json'), JSON.stringify(idx));
    writeFileSync(join(tmp, 'profiles/svg', `${drawn[0].class}.svg`), SVG('<line stroke="#123456"/>'));
    assert.throws(() => buildProfiles(tmp, classIds), /決まりの外の色/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('艦級の節：立体の無い描いた艦級には側面図を写真の上（節の一番上）に出し、描いていない艦級には出さない', () => {
  const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))]));
  const profOnly = buildDb({ ...raw, profiles: built().index });
  const sides = (d) => {
    let n = 0;
    for (const c of d.classes) {
      const body = bookBody(d, c.id);
      if (d.holo.has(c.id)) {
        assert.ok(!body.includes('class="prof"'), `${c.id} に立体と側面図が両方ある`);
      } else if (d.profiles.has(c.id)) {
        assert.ok(body.startsWith(`<figure class="prof" data-prof="${c.id}">`), `${c.id} の側面図が一番上に無い`);
        const gal = body.indexOf('<div class="gallery">');
        if (gal >= 0) assert.ok(gal > body.indexOf('</figure>'), `${c.id} の側面図が写真の上に無い`);
        assert.ok(body.includes(`<use href="${d.profiles.get(c.id).svg}#${PROFILE_ROOT_ID}"`), c.id);
        assert.ok(body.includes(`aria-label="側面図を拡大：${nameOf(d, c.id)}"`), c.id);
        n++;
      } else {
        assert.ok(!body.includes('class="prof"') && !body.includes('class="holo"'), `${c.id} に図が無いのに図の枠がある`);
      }
    }
    assert.equal(n, drawn.filter((r) => !d.holo.has(r.class)).length);
    return n;
  };
  sides(db());
  // 描いた艦級の全部に立体があると上は 0 艦級なので、立体の一覧を外した db でも同じ事を見る
  assert.ok(sides(profOnly) > 0);
  // 立体の一覧が読めないときは、描いた艦級の全部に側面図を出す
  for (const row of drawn) assert.ok(bookBody(profOnly, row.class).startsWith(`<figure class="prof" data-prof="${row.class}">`), row.class);
  // 図の無い一覧（profiles.json が読めない）でも節は描ける
  const bare = buildDb(raw);
  assert.ok(!bookBody(bare, 'CN-cls-055').includes('class="prof"'));
  // 見込みの高さは側面図の分だけ高い
  const [n1, w1] = estimate(profOnly, profOnly.byId.get('CN-cls-055'));
  const [n0, w0] = estimate(bare, bare.byId.get('CN-cls-055'));
  assert.ok(n1 > n0 + 100 && w1 > w0 + 150, `${n1} ${n0} ${w1} ${w0}`);
});

test('側面図：崩れた一覧の行（外の URL・上の階層・大きさ・出典の無い行）は出さず、文字は esc を通す', () => {
  const p = built().index['CN-cls-055'];
  assert.ok(profileHtml('CN-cls-055', p, '055').includes('<figure class="prof"'));
  for (const bad of [
    { ...p, svg: 'https://example.com/a.12345678.svg' },
    { ...p, svg: '../profiles/a.12345678.svg' },
    { ...p, svg: 'profiles/a.svg' },
    { ...p, w: 0 },
    { ...p, h: 'x' },
    { ...p, credit: '' },
    null,
  ]) assert.equal(profileHtml('CN-cls-055', bad, '055'), '', JSON.stringify(bad));
  const XSS = '"><img src=x onerror=alert(1)><script>alert(2)</script>';
  const evil = { ...p, credit: XSS, page: `https://example.com/?${XSS}`, license: { ...p.license, name: XSS, url: `https://example.com/${XSS}` } };
  for (const html of [profileHtml(`X${XSS}`, evil, XSS), profileDialogHtml(evil, XSS)]) {
    assert.ok(!html.includes('<img') && !html.includes('<script'), html);
  }
});

/** 小さな DOM と履歴の代わり。popstate は history.back() の後に呼ぶ（ブラウザでは非同期） */
function fakePage() {
  const listeners = {};
  let focused = null;
  const el = (cls) => ({ cls, isConnected: true, scrollWidth: 960, clientWidth: 357, scrollLeft: 0, focus() { focused = this; } });
  const big = el('prof-big');
  const x = el('prof-x');
  const attrs = {};
  const dlg = {
    open: false, dataset: {}, innerHTML: '', className: '',
    setAttribute: (k, v) => { attrs[k] = v; }, addEventListener: (k, f) => { listeners[k] = f; },
    showModal() { this.open = true; }, close() { if (!this.open) return; this.open = false; listeners.close?.(); },
    querySelector: (sel) => (sel === '.prof-big' ? big : sel === '.prof-x' ? x : null),
  };
  let appended = 0;
  const doc = {
    querySelector: (sel) => (sel === 'dialog.prof-dlg' && appended ? dlg : null),
    createElement: (tag) => { assert.equal(tag, 'dialog'); return dlg; },
    body: { appendChild: () => { appended++; } },
    contains: (n) => n.isConnected,
  };
  // 履歴：entries と位置。pushState で積み、back で 1 つ戻る（URL は同じなので hashchange は無い）
  const hist = { entries: [{ state: { eafDepth: 2 } }], i: 0, backs: 0 };
  const win = {
    history: {
      get state() { return hist.entries[hist.i].state; },
      pushState(state) { hist.entries = hist.entries.slice(0, hist.i + 1).concat({ state }); hist.i++; },
      back() { hist.backs++; if (hist.i > 0) hist.i--; },
    },
  };
  const btn = el('prof-open');
  const fig = (cls = 'CN-cls-055') => ({ dataset: { prof: cls }, querySelector: (sel) => (sel === '.prof-open' ? btn : null) });
  return { listeners, dlg, doc, win, hist, btn, x, big, attrs, fig, focused: () => focused, appended: () => appended };
}

test('拡大の枠：押すと開き、閉じる・Esc（dialog の既定）・枠の外を押すと閉じ、押したボタンへ戻る', () => {
  const d = db();
  const f = fakePage();
  const open = () => openProfile(f.doc, f.fig(), d, (id) => nameOf(d, id), f.win);
  assert.equal(open(), f.dlg);
  assert.ok(f.dlg.open);
  assert.equal(f.attrs['aria-labelledby'], PROFILE_TITLE_ID, '枠の名前は見出しを指す');
  assert.ok(f.dlg.innerHTML.includes(`<h2 id="${PROFILE_TITLE_ID}">`));
  assert.ok(f.dlg.innerHTML.includes('<div class="prof-big">') && f.dlg.innerHTML.includes('側面図') && f.dlg.innerHTML.includes('prof-credit'));
  assert.ok(f.dlg.innerHTML.includes(nameOf(d, 'CN-cls-055')));
  assert.equal(f.big.scrollLeft, (960 - 357) / 2, '横に送れる箱の真ん中から見せる');
  assert.equal(f.focused(), f.x, '開いたら閉じるボタンへ');
  // 枠の中を押しても閉じない
  f.listeners.click({ target: { closest: () => null } });
  assert.ok(f.dlg.open);
  // 枠の外（::backdrop。押した所は dialog そのもの）
  f.listeners.click({ target: f.dlg });
  assert.ok(!f.dlg.open);
  assert.equal(f.focused(), f.btn, '閉じたら押したボタンへ戻る');
  assert.equal(f.dlg.innerHTML, '');
  // 閉じるボタン。2 度目は枠を作り直さない
  open();
  assert.equal(f.appended(), 1);
  f.listeners.click({ target: { closest: (sel) => (sel === '.prof-x' ? f.x : null) } });
  assert.ok(!f.dlg.open);
  // Esc（dialog の既定で close が来る）
  open();
  f.dlg.close();
  assert.ok(!f.dlg.open);
  // 図の無い艦級は開かない
  assert.equal(openProfile(f.doc, f.fig('CN-cls-nope'), d, () => '', f.win), null);
});

test('拡大の枠：開くと履歴を 1 つ積み、戻る（popstate）で枠だけ閉じて頁は変わらない。自分で閉じたら積んだ履歴を戻す', () => {
  const d = db();
  const f = fakePage();
  const open = () => openProfile(f.doc, f.fig(), d, (id) => nameOf(d, id), f.win);
  // 開くと積む（前の state の深さは残す）
  open();
  assert.equal(f.hist.entries.length, 2);
  assert.equal(f.hist.i, 1);
  assert.deepEqual(f.win.history.state, { eafDepth: 2, eafProf: 'CN-cls-055' });
  // スマホの戻る：履歴が 1 つ戻り、popstate で枠を閉じる。履歴はさらに戻さない
  f.hist.i--; // ブラウザが戻した
  assert.equal(closeProfileByHistory(f.doc), true);
  assert.ok(!f.dlg.open);
  assert.equal(f.hist.backs, 0, '戻るで閉じたのに、さらに履歴を戻した');
  assert.equal(f.hist.i, 0);
  assert.equal(f.focused(), f.btn);
  // 閉じているときの popstate・hashchange は何もしない
  assert.equal(closeProfileByHistory(f.doc), false);
  assert.equal(f.hist.backs, 0);
  // 閉じるボタン・枠の外・Esc：積んだ履歴を 1 つ戻して消す（その後の popstate は枠が閉じているので何もしない）
  for (const shut of [() => f.listeners.click({ target: f.dlg }), () => f.dlg.close()]) {
    const before = f.hist.backs;
    open();
    assert.equal(f.hist.i, 1);
    shut();
    assert.equal(f.hist.backs, before + 1);
    assert.equal(f.hist.i, 0);
    assert.equal(closeProfileByHistory(f.doc), false);
  }
  // # が変わったとき（hashchange）も閉じ、履歴は戻さない
  open();
  const backs = f.hist.backs;
  assert.equal(closeProfileByHistory(f.doc), true);
  assert.ok(!f.dlg.open);
  assert.equal(f.hist.backs, backs);
  // 開いている枠をもう一度開いても積み増さない
  f.hist.entries = [{ state: {} }]; f.hist.i = 0;
  open();
  open();
  assert.equal(f.hist.entries.length, 2);
  f.dlg.close();
  // 履歴の無い環境（win を渡さない）でも開け閉めできる
  openProfile(f.doc, f.fig(), d, (id) => nameOf(d, id));
  f.dlg.close();
  assert.ok(!f.dlg.open);
  // 画面の側：popstate と hashchange で枠を閉じる
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  assert.match(app, /addEventListener\('popstate', \(\) => \{\n\s+const closed = \[closeProfileByHistory\(document\), closeTocByHistory\(\)\]/);
  assert.match(app, /addEventListener\('hashchange', \(\) => \{\n\s+closeProfileByHistory\(document\);/);
  assert.match(app, /openProfile\(document, fig, db, \(id\) => nameOf\(db, id\), window\)/);
});

test('拡大の枠：閉じたときに押したボタンが頁から消えていれば（頁を描き直した）、どこにもフォーカスを移さず止まらない', () => {
  const d = db();
  const f = fakePage();
  openProfile(f.doc, f.fig(), d, (id) => nameOf(d, id), f.win);
  assert.equal(f.focused(), f.x);
  f.btn.isConnected = false; // # が変わって頁が描き直された
  assert.doesNotThrow(() => closeProfileByHistory(f.doc));
  assert.ok(!f.dlg.open);
  assert.equal(f.focused(), f.x, '消えたボタンにフォーカスを移した');
  // ボタンの無い図（fig にボタンが無い）でも止まらない
  openProfile(f.doc, { dataset: { prof: 'CN-cls-055' }, querySelector: () => null }, d, (id) => nameOf(d, id), f.win);
  assert.doesNotThrow(() => f.dlg.close());
});

test('見た目：側面図は押せる（拡大の印）、狭い画面の拡大は画面より広く出して横に送る、閉じるボタンは 44px 以上', () => {
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  const rule = (sel) => {
    const i = css.indexOf(`${sel} {`);
    assert.ok(i >= 0, `${sel} の規則が無い`);
    return css.slice(i, css.indexOf('}', i));
  };
  assert.match(rule('.prof-open'), /cursor: zoom-in/);
  assert.match(rule('.prof-open'), /width: 100%/);
  assert.match(rule('.prof-big'), /overflow-x: auto/);
  assert.match(rule('.prof-big .prof-svg'), /width: max\(100%, 960px\)/);
  assert.match(rule('.prof-dlg'), /width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0;/); // 画面いっぱい
  assert.ok(Number(/min-height: (\d+)px/.exec(rule('.prof-x'))[1]) >= 44);
  assert.match(rule('.prof-credit'), /overflow-wrap: anywhere/);
  // 出典の文字は 12px（図の中の文字は小さいので、読める大きさで添える）
  assert.match(rule('.prof figcaption, .prof-dc'), /font-size: 12px/);
});

test('立体のデータ（holo/ships.json）：全長の無い艦級は図から測った全長を使い、est に「全長」を記す（画面に推定と出る）', () => {
  const raw = readJson('profiles/holo/ships.json');
  const ships = raw.ships ?? raw;
  const classes = new Map(readJson('data/classes.json').map((c) => [c.id, c]));
  let n = 0;
  for (const s of ships) {
    const hasL = (classes.get(s.id)?.specs?.length_m ?? []).length > 0;
    assert.equal(s.est.includes('全長'), !hasL, `${s.id}：全長の推定の印が合わない`);
    if (!hasL) n++;
  }
  assert.ok(n > 0);
  const html = readFileSync(join(ROOT, 'profiles/holo/index.html'), 'utf8');
  assert.ok(html.includes("['全長',s.L+' m'+e('全長')]"), '画面の全長に推定の印が無い');
});
