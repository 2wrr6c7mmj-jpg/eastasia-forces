// 艦級の側面図を画面に出す試験（scripts/profiles.mjs・site/js/profile.js）。node だけで回す（依存なし）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, mkdtempSync, rmSync, existsSync, cpSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import {
  buildProfiles, transformSvg, profileCredit, creditInSvg, sourcePage, svgSize, profilePath,
  PROFILE_INDEX, PROFILE_DIR, PROFILE_ROOT_ID, ALLOWED_COLORS, PROFILE_LICENSES,
} from '../scripts/profiles.mjs';
import { buildSite } from '../scripts/build-site.mjs';
import { PROFILE_INDEX as SITE_PROFILE_INDEX } from '../site/js/config.js';
import { profileHtml, profileDialogHtml, openProfile, isLocalProfile } from '../site/js/profile.js';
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
    dbCache = buildDb({ ...raw, profiles: built().index });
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
  assert.match(css, /\.prof-open \{[^}]*color: var\(--accent\)/, '図に強調の色が当たらない');
  assert.match(css, /\.prof-big \{[^}]*color: var\(--accent\)/, '拡大の図に強調の色が当たらない');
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
    writeFileSync(join(tmp, 'profiles/index.json'), JSON.stringify(idx));
    writeFileSync(join(tmp, 'profiles/svg', `${drawn[0].class}.svg`), SVG('<line stroke="#123456"/>'));
    assert.throws(() => buildProfiles(tmp, classIds), /決まりの外の色/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('艦級の節：側面図は写真の上（節の一番上）。描いた艦級の全部に出し、描いていない艦級には出さない', () => {
  const d = db();
  let n = 0;
  for (const c of d.classes) {
    const body = bookBody(d, c.id);
    if (d.profiles.has(c.id)) {
      assert.ok(body.startsWith(`<figure class="prof" data-prof="${c.id}">`), `${c.id} の側面図が一番上に無い`);
      const gal = body.indexOf('<div class="gallery">');
      if (gal >= 0) assert.ok(gal > body.indexOf('</figure>'), `${c.id} の側面図が写真の上に無い`);
      assert.ok(body.includes(`<use href="${d.profiles.get(c.id).svg}#${PROFILE_ROOT_ID}"`), c.id);
      assert.ok(body.includes(`aria-label="側面図を拡大：${nameOf(d, c.id)}"`), c.id);
      n++;
    } else {
      assert.ok(!body.includes('class="prof"'), `${c.id} に図が無いのに側面図の枠がある`);
    }
  }
  assert.equal(n, drawn.length);
  // 図の無い一覧（profiles.json が読めない）でも節は描ける
  const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))]));
  const bare = buildDb(raw);
  assert.ok(!bookBody(bare, 'CN-cls-055').includes('class="prof"'));
  // 見込みの高さは側面図の分だけ高い
  const [n1, w1] = estimate(d, d.byId.get('CN-cls-055'));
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

test('拡大の枠：押すと開き、閉じる・Esc（dialog の既定）・枠の外を押すと閉じ、押したボタンへ戻る', () => {
  const d = db();
  // 小さな DOM の代わり
  const listeners = {};
  let focused = null;
  const el = (cls) => ({ cls, scrollWidth: 960, clientWidth: 357, scrollLeft: 0, focus() { focused = this; } });
  const big = el('prof-big');
  const x = el('prof-x');
  const dlg = {
    open: false, dataset: {}, innerHTML: '', className: '',
    setAttribute() {}, addEventListener: (k, f) => { listeners[k] = f; },
    showModal() { this.open = true; }, close() { this.open = false; listeners.close?.(); },
    querySelector: (sel) => (sel === '.prof-big' ? big : sel === '.prof-x' ? x : null),
  };
  let appended = 0;
  const doc = {
    querySelector: (sel) => (sel === 'dialog.prof-dlg' && appended ? dlg : null),
    createElement: (tag) => { assert.equal(tag, 'dialog'); return dlg; },
    body: { appendChild: () => { appended++; } },
  };
  const btn = el('prof-open');
  const fig = { dataset: { prof: 'CN-cls-055' }, querySelector: (sel) => (sel === '.prof-open' ? btn : null) };
  assert.equal(openProfile(doc, fig, d, (id) => nameOf(d, id)), dlg);
  assert.ok(dlg.open);
  assert.ok(dlg.innerHTML.includes('<div class="prof-big">') && dlg.innerHTML.includes('側面図') && dlg.innerHTML.includes('prof-credit'));
  assert.ok(dlg.innerHTML.includes(nameOf(d, 'CN-cls-055')));
  assert.equal(big.scrollLeft, (960 - 357) / 2, '横に送れる箱の真ん中から見せる');
  assert.equal(focused, x, '開いたら閉じるボタンへ');
  // 枠の中を押しても閉じない
  listeners.click({ target: { closest: () => null } });
  assert.ok(dlg.open);
  // 枠の外（::backdrop。押した所は dialog そのもの）
  listeners.click({ target: dlg });
  assert.ok(!dlg.open);
  assert.equal(focused, btn, '閉じたら押したボタンへ戻る');
  assert.equal(dlg.innerHTML, '');
  // 閉じるボタン。2 度目は枠を作り直さない
  openProfile(doc, fig, d, (id) => nameOf(d, id));
  assert.equal(appended, 1);
  listeners.click({ target: { closest: (sel) => (sel === '.prof-x' ? x : null) } });
  assert.ok(!dlg.open);
  // 図の無い艦級は開かない
  assert.equal(openProfile(doc, { dataset: { prof: 'CN-cls-nope' }, querySelector: () => btn }, d, () => ''), null);
});

test('見た目：側面図は押せる（拡大の印）、狭い画面の拡大は画面より広く出して横に送る、閉じるボタンは 36px 以上', () => {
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
  assert.match(rule('.prof-dlg'), /width: min\(1400px, calc\(100vw - 16px\)\)/);
  assert.match(rule('.prof-dlg'), /max-height: calc\(100dvh - 16px\)/);
  assert.ok(Number(/min-height: (\d+)px/.exec(rule('.prof-x'))[1]) >= 36);
  assert.match(rule('.prof-credit'), /overflow-wrap: anywhere/);
  // 出典の文字は 12px（図の中の文字は小さいので、読める大きさで添える）
  assert.match(rule('.prof figcaption, .prof-dc'), /font-size: 12px/);
});
