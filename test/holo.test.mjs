// 艦級の立体（ホログラム）を画面に出す試験（scripts/holo.mjs・site/js/holo-geom.js・site/js/holo.js・site/js/profile.js）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, mkdtempSync, rmSync, existsSync, cpSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import vm from 'node:vm';
import {
  buildHolo, holoGeometry, threeBundle, holoPath, HOLO_INDEX, HOLO_DIR, VENDOR_DIR, THREE_VERSION, HOLO_MAX_BYTES,
} from '../scripts/holo.mjs';
import { buildProfiles, PROFILE_LICENSES, ROUGH_KINDS, profileMeta } from '../scripts/profiles.mjs';
import { buildSite } from '../scripts/build-site.mjs';
import { HOLO_INDEX as SITE_HOLO_INDEX } from '../site/js/config.js';
import { holoHtml, holoDialogHtml, isLocalHolo, openProfile, closeProfileByHistory, INLINE_RATIO } from '../site/js/profile.js';
import { buildHolo as buildShape, holoTint, HOLO_SIDE } from '../site/js/holo-geom.js';
import { justDragged, loadThree, hasWebGL, replaceKeepingScroll, setupHolo, onContextLost, onContextRestored, mountHoloDialog, _state } from '../site/js/holo.js';
import { fillKeepingScroll } from '../site/js/scroll.js';
import { buildDb, DATA_FILES, nameOf } from '../site/js/db.js';
import { bookBody, estimate, EST, holoEstimate } from '../site/js/book.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const ships = readJson('profiles/holo/ships.json');
const drawn = readJson('profiles/index.json').drawn;
const classIds = new Set(readJson('data/classes.json').map((c) => c.id));
let cache;
const built = () => (cache ??= buildHolo(ROOT, classIds));
let dbCache;
function db() {
  if (!dbCache) {
    const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))]));
    dbCache = buildDb({ ...raw, profiles: buildProfiles(ROOT, classIds).index, holo: built().index });
  }
  return dbCache;
}
/** 描く道具を node の vm で読む（DOM なしで形を組める） */
let threeCache;
function THREE() {
  if (!threeCache) {
    const ctx = {};
    ctx.globalThis = ctx;
    ctx.self = ctx;
    vm.createContext(ctx);
    vm.runInContext(threeBundle(ROOT).buf.toString('utf8'), ctx);
    threeCache = ctx.THREE;
  }
  return threeCache;
}

test('立体：ships.json の全艦級が出力に入り、一覧が指す。データは艦級ごとに小さく、名前に中身の hash', async () => {
  const { index, files } = built();
  assert.equal(Object.keys(index.classes).length, ships.length);
  assert.ok(ships.length >= 100);
  for (const s of ships) {
    const h = index.classes[s.id];
    assert.ok(h, s.id);
    assert.ok(isLocalHolo(h.data), `${s.id}：${h.data}`);
    const f = files.find((x) => x.path === h.data);
    assert.equal(h.data, holoPath(s.id, f.buf), `${s.id} の名前の hash が中身と合わない`);
    assert.ok(f.buf.length <= HOLO_MAX_BYTES, s.id);
    const geo = JSON.parse(f.buf);
    // 配置（profiles/fit/<艦級>.json）のある艦級は、配置（fit）と使う部品の形（parts）も持つ
    const fit = existsSync(join(ROOT, 'profiles/fit', `${s.id}.json`));
    assert.deepEqual(Object.keys(geo).sort(), ['B', 'L', 'T', ...(fit ? ['fit'] : []), 'holes', 'lines', 'outline', ...(fit ? ['parts'] : []), ...(s.plan ? ['plan'] : []), 'sub']);
    assert.deepEqual(geo.outline, JSON.parse(JSON.stringify(s.outline)));
  }
  assert.match(index.three, new RegExp(`^${VENDOR_DIR}/three\\.[0-9a-f]{8}\\.js$`));
  // .glb は別の上限（scripts/glb.mjs の 1 MiB）で見るので、平均には JSON の立体だけを数える
  const total = files.filter((f) => f.path.startsWith(`${HOLO_DIR}/`) && !f.path.endsWith('.glb') && !/\.parts\.[0-9a-f]{8}\.json$/.test(f.path)).reduce((a, f) => a + f.buf.length, 0);
  assert.ok(total / ships.length < 8 * 1024, `1 艦級の平均が大きい（${total / ships.length}）`);
  // 組み立ての出力にも入る
  const out = mkdtempSync(join(tmpdir(), 'eaf-holo-'));
  try {
    await buildSite(join(out, 'dist'));
    const dist = join(out, 'dist');
    const idx = JSON.parse(readFileSync(join(dist, HOLO_INDEX), 'utf8'));
    // 航空機（.glb だけの行。試験は test/aircraft.test.mjs）は、置いた物を確かめてから外して、艦級の分を比べる
    const planes = Object.entries(idx.classes).filter(([id]) => /-ac-/.test(id));
    for (const [id, h] of planes) { assert.ok(existsSync(join(dist, h.glb.path)), h.glb.path); delete idx.classes[id]; }
    // 甲板の艦載機（test/deck.test.mjs）も、置いた物を確かめてから外す
    const decks = Object.values(idx.classes).filter((h) => h.glb?.deck);
    assert.ok(decks.length >= 3);
    for (const h of decks) { assert.ok(existsSync(join(dist, h.glb.deck)), h.glb.deck); delete h.glb.deck; delete h.glb.gear.aircraft; }
    assert.deepEqual(idx, index);
    for (const h of Object.values(idx.classes)) assert.ok(existsSync(join(dist, h.data)), h.data);
    assert.ok(existsSync(join(dist, idx.three)));
    // .glb のある艦級は、データのほかに .glb と部分の表（光る装備。test/lit.test.mjs）も置く（gltf の読み込み部品も vendor に足す）
    const glbs = Object.values(idx.classes).filter((h) => h.glb).length;
    for (const h of Object.values(idx.classes)) if (h.glb) assert.ok(existsSync(join(dist, h.glb.path)), h.glb.path);
    assert.equal(readdirSync(join(dist, HOLO_DIR)).length, ships.length + glbs * 2 + decks.length + new Set(planes.map(([, h]) => h.glb.path)).size, '一覧に無いデータが出力にある');
    assert.equal(readdirSync(join(dist, VENDOR_DIR)).length, glbs ? 2 : 1);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('立体：立体の出る艦級と側面図のままの艦級（側面図は立体の無い描いた艦級だけ）', () => {
  const d = db();
  const holo = ships.map((s) => s.id);
  const profOnly = drawn.map((r) => r.class).filter((c) => !d.holo.has(c));
  assert.equal(holo.length, 274);
  assert.deepEqual(profOnly.sort(), []);
  for (const id of holo) assert.ok(classIds.has(id), id);
});

test('立体の出典：立体に使った図の作者と利用条件・元の頁を出す。Shipbucket の図からの立体は非営利の注記', () => {
  const { classes } = built().index;
  const hand = new Map(readJson('profiles/holo/hand/index.json').drawn.map((r) => [r.class, r]));
  const rows = new Map(drawn.map((r) => [r.class, r]));
  for (const s of ships) {
    const h = classes[s.id];
    const row = s.method === 'hand' ? hand.get(s.id) : rows.get(s.id);
    assert.ok(row, s.id);
    assert.equal(h.license.code, row.source.license, s.id);
    assert.equal(h.license.name, PROFILE_LICENSES[row.source.license].name, s.id);
    const rough = ROUGH_KINDS.has(row.source.kind);
    if (rough) {
      // 粗い外形（模型の説明書から読んだ数・艦種の型の推定）：元の頁・条文は無く、利用条件の名だけを出す
      assert.equal(h.page, null, s.id);
      assert.equal(h.license.url, null, s.id);
      assert.equal(row.method, 'hand', s.id);
    } else {
      assert.match(h.license.url, /^https:\/\//, s.id);
      assert.match(h.page, /^https:\/\//, s.id);
    }
    if (row.rough === 'borrow' || row.rough === 'estimate') assert.ok(s.est.includes('外形'), `${s.id}：流用・推定の外形に推定の印「外形」が無い`);
    const author = row.source.authors ?? row.source.author;
    assert.ok(author && h.credit.includes(author), `${s.id}：出典の文に作者「${author}」が無い`);
    assert.equal(h.nc, row.source.license === 'CC-BY-NC-4.0', s.id);
    if (row.method === 'shipbucket') assert.match(h.credit, /Shipbucket\.com、CC BY-NC 4\.0/, s.id);
    assert.deepEqual(h.est, s.est, s.id);
    const html = holoHtml(s.id, h, 'X');
    if (rough) assert.ok(html.includes(h.license.name) && !html.includes('href="null"'), `${s.id}：利用条件の名が無い`);
    else assert.ok(html.includes(`href="${h.license.url}"`) && html.includes(`href="${h.page.replaceAll('&', '&amp;')}"`), `${s.id} の link が無い`);
    assert.ok(html.includes('立体は側面図と全長・全幅・喫水から起こし'), s.id);
    assert.equal(html.includes('holo-plan'), !!s.plan, `${s.id}：平面の出典の行は平面のデータのある艦級だけ`);
    // .glb の出典の行は別の class（平面の無い艦級に .glb を入れても、平面の出典の行と数えない）
    assert.equal(html.includes('holo-glb-src'), !!(h.glb && h.glb.path), `${s.id}：.glb の出典の行は .glb のある艦級だけ`);
    assert.equal(html.includes('非営利でのみ使えます'), h.nc, s.id);
    for (const e of s.est) assert.ok(html.includes(e), `${s.id}：推定の印 ${e} が無い`);
  }
  // 手描きの図から起こした 055・054A は、手描きの図（統幕の写真、PDL1.0）の出典
  for (const id of ['CN-cls-055', 'CN-cls-054A']) {
    assert.equal(classes[id].license.code, 'PDL-1.0', id);
    assert.equal(classes[id].nc, false, id);
  }
});

test('崩れた立体のデータは組み立てで止める（数・座標・長さ・推定の印・描き方・艦級・重なり・大きさ・道具の版）', () => {
  const s = ships.find((x) => x.id === 'CN-cls-052D');
  assert.doesNotThrow(() => holoGeometry(s));
  assert.throws(() => holoGeometry({ ...s, L: 0 }), /L が正の数でない/);
  assert.throws(() => holoGeometry({ ...s, B: '15' }), /B が正の数でない/);
  assert.throws(() => holoGeometry({ ...s, T: NaN }), /T が正の数でない/);
  assert.throws(() => holoGeometry({ ...s, sub: 'False' }), /sub が真偽でない/);
  assert.throws(() => holoGeometry({ ...s, outline: s.outline.slice(0, 2) }), /外形/);
  assert.throws(() => holoGeometry({ ...s, outline: [...s.outline, [null, 1]] }), /外形/);
  assert.throws(() => holoGeometry({ ...s, outline: [...s.outline, [1e6, 1]] }), /外形/);
  assert.throws(() => holoGeometry({ ...s, L: s.L * 2 }), /全長/);
  assert.throws(() => holoGeometry({ ...s, holes: [[[0, 0]]] }), /holes/);
  assert.throws(() => holoGeometry({ ...s, lines: [[[0, 'x'], [1, 1]]] }), /lines/);
  assert.throws(() => holoGeometry({ ...s, est: ['速力'] }), /est/);
  assert.throws(() => holoGeometry({ ...s, method: 'ai' }), /描き方/);

  const tmp = mkdtempSync(join(tmpdir(), 'eaf-holo-bad-'));
  try {
    cpSync(join(ROOT, 'profiles'), join(tmp, 'profiles'), { recursive: true });
    for (const d of ['glb', 'gear']) rmSync(join(tmp, 'profiles', d), { recursive: true, force: true }); // ships.json を崩す確かめは、.glb の確かめより先に止まる所を見る
    mkdirSync(join(tmp, 'node_modules'), { recursive: true });
    cpSync(join(ROOT, 'node_modules/three'), join(tmp, 'node_modules/three'), { recursive: true });
    assert.doesNotThrow(() => buildHolo(tmp, classIds));
    const put = (list) => writeFileSync(join(tmp, 'profiles/holo/ships.json'), JSON.stringify(list));
    put([...ships, ships[0]]);
    assert.throws(() => buildHolo(tmp, classIds), /2 つある/);
    put([{ ...ships[0], id: 'CN-cls-nope' }]);
    assert.throws(() => buildHolo(tmp, classIds), /classes\.json に無い/);
    put([{ ...ships[0], id: 'CN-cls-x"><script>' }]);
    assert.throws(() => buildHolo(tmp, null), /ID が不正/);
    put([{ ...ships[0], country: 'JP' }]);
    assert.throws(() => buildHolo(tmp, classIds), /country/);
    const big = ships.find((x) => x.id === 'CN-cls-052D');
    put([{ ...big, lines: Array.from({ length: 400 }, () => big.outline) }]);
    assert.throws(() => buildHolo(tmp, classIds), /大きすぎる/);
    put([{ ...big, method: 'oni' }]);
    assert.throws(() => buildHolo(tmp, classIds), /描き方/);
    put(ships);
    const pkg = join(tmp, 'node_modules/three/package.json');
    writeFileSync(pkg, JSON.stringify({ ...JSON.parse(readFileSync(pkg, 'utf8')), version: '0.160.0' }));
    assert.throws(() => buildHolo(tmp, classIds), /three の版/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('描く道具：版は package.json と同じに固定し、利用条件の全文を頭に付けて 1 つにつなぐ。外の CDN は使わない', () => {
  const pkg = readJson('package.json');
  assert.equal(pkg.dependencies.three, THREE_VERSION, '版を固定していない');
  assert.deepEqual(Object.keys(pkg.dependencies), ['three']);
  const { buf } = threeBundle(ROOT);
  const text = buf.toString('utf8');
  assert.ok(text.startsWith(`/*! three.js ${THREE_VERSION}`));
  assert.ok(text.includes('Permission is hereby granted'), 'MIT の条文が無い');
  for (const f of readdirSync(join(ROOT, 'site/js'))) {
    const js = readFileSync(join(ROOT, 'site/js', f), 'utf8');
    assert.ok(!/cdn\.jsdelivr|unpkg\.com|googleapis/.test(js), `${f} が外の CDN を読む`);
  }
  // 道筋の崩れた道具は読まない
  return loadThree('https://example.com/three.js', { createElement() { throw new Error('読んだ'); } }, {}).then(
    () => assert.fail('読めてしまった'),
    (e) => assert.match(e.message, /道筋が不正/),
  );
});

test('配信：立体のデータと道具は長くキャッシュし、一覧は毎回確かめる。CSP のスクリプトは自分だけのまま', () => {
  const h = readFileSync(join(ROOT, 'site/_headers'), 'utf8');
  assert.equal(SITE_HOLO_INDEX, HOLO_INDEX);
  assert.match(h, /\n\/holo\/\*\n {2}Cache-Control: public, max-age=\d+, immutable/);
  assert.match(h, /\n\/vendor\/\*\n {2}Cache-Control: public, max-age=\d+, immutable/);
  assert.match(h, /\n\/holo\.json\n {2}Cache-Control: public, max-age=0, must-revalidate/);
  const csp = /Content-Security-Policy: (.*)/.exec(h)[1];
  for (const d of ['script-src', 'default-src']) assert.deepEqual(new RegExp(`${d} ([^;]+)`).exec(csp)[1].trim().split(/\s+/), ["'self'"], d);
  // 公開の job は描く道具を入れてから組み立てる
  const wf = readFileSync(join(ROOT, '.github/workflows/check.yml'), 'utf8');
  const deploy = wf.slice(wf.indexOf('  deploy:'));
  assert.ok(deploy.indexOf('npm ci --omit=dev') > 0 && deploy.indexOf('npm ci --omit=dev') < deploy.indexOf('build-site.mjs'), '公開の job が描く道具を入れない');
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  assert.match(app, /HOLO_INDEX/, '画面が立体の一覧を読まない');
  assert.match(app, /after: observeHolos/, '描いた節の立体を見張らない');
  assert.match(app, /openHolo\(hfig\)/, '立体を押しても拡大しない');
  assert.match(app, /openHolo = \(fig, opts\) => openProfile\(document, fig, db, \(id\) => nameOf\(db, id\), window, \{ \.\.\.holoHooks, leave/);
  assert.match(app, /!justDragged\(hfig\)/, 'なぞった直後に拡大が開く');
});

test('立体の形：全艦級の立体が組め、座標に NaN が無く、船体と線がある。横に自動車を置かない', () => {
  const T = THREE();
  assert.ok(T.LineSegments2 && T.OrbitControls);
  for (const s of ships) {
    const geo = JSON.parse(built().files.find((f) => f.path === built().index.classes[s.id].data).buf);
    const b = buildShape(T, geo);
    let meshes = 0, bad = 0;
    b.G.traverse((o) => {
      if (o.isMesh && !o.isLineSegments2) meshes++;
      const p = o.geometry?.attributes?.position;
      if (p) for (const v of p.array) if (!Number.isFinite(v)) bad++;
    });
    assert.equal(bad, 0, `${s.id} の座標に数でない値`);
    assert.ok(meshes >= 1, `${s.id} の面が無い`);
    assert.ok(b.segs.b > 20, `${s.id} の線が無い`);
    assert.ok(!('a' in b.segs) && !('sa' in b.segs) && !('carPos' in b), `${s.id} の横に自動車がある`);
    assert.ok(Math.abs(b.xb - b.xa - geo.L) < geo.L * 0.15, s.id);
    assert.ok(b.H > 0 && b.H < geo.L, s.id);
  }
  // 国の色：露・中・朝は赤、日・米・韓は青、台湾ほかは緑
  assert.deepEqual(holoTint('CN'), holoTint('RU'));
  assert.deepEqual(holoTint('JP'), holoTint('US'));
  assert.notDeepEqual(holoTint('CN'), holoTint('JP'));
  assert.deepEqual(holoTint('TW'), [0.42, 1, 0.58]);
  assert.equal(Object.keys(HOLO_SIDE).length, 6);
});

test('艦級の節：立体のある艦級は節の一番上（写真の上）に立体を出し、側面図は出さない', () => {
  const d = db();
  let n = 0;
  for (const c of d.classes) {
    if (!d.holo.has(c.id)) continue;
    const body = bookBody(d, c.id);
    assert.ok(body.startsWith(`<figure class="holo" data-holo="${c.id}">`), `${c.id} の立体が一番上に無い`);
    const gal = body.indexOf('<div class="gallery">');
    if (gal >= 0) assert.ok(gal > body.indexOf('</figure>'), `${c.id} の立体が写真の上に無い`);
    assert.ok(!body.includes('class="prof"'), c.id);
    assert.ok(body.includes(`aria-label="立体を拡大：${nameOf(d, c.id)}（左右の矢印キーで回る）"`), c.id);
    assert.ok(body.includes('<canvas class="holo-cv" aria-hidden="true">'), c.id);
    n++;
  }
  assert.equal(n, ships.length);
  // 見込みの高さは立体の分（幅 × 縦横比 ＋ 出典の行）
  const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))]));
  const bare = buildDb(raw);
  const [n1, w1] = estimate(d, d.byId.get('CN-cls-055'));
  const [n0, w0] = estimate(bare, bare.byId.get('CN-cls-055'));
  // 055（390px）は 画面いっぱいの幅 390 × 3/4（約 293px）＋ 畳んだ「出典」の行と枠線（29px）。
  // 出典と作り方は畳んであるので、見込みは文の長さに依らない（前の test/holo-heights/ の実測との突き合わせは要らなくなった）
  assert.ok(Math.abs(n1 - n0 - (390 * INLINE_RATIO[0] + 29)) <= 2, `055 の見込み ${n1 - n0}`);
  assert.ok(w1 - w0 > 300);
  for (const id of d.holo.keys()) {
    assert.equal(holoEstimate(d.holo.get(id), EST.holo.narrow), 390 * INLINE_RATIO[0] + EST.holo.narrow[1], id);
    assert.ok(bookBody(d, id).includes('<details class="figsrc figsrc-s"><summary aria-label="形の出典と作り方">出典</summary>'), `${id} の出典が畳まれていない`);
  }
});

test('立体：崩れた一覧の行（外の URL・上の階層・出典の無い行）は出さず、文字は esc を通す', () => {
  const h = built().index.classes['CN-cls-055'];
  assert.ok(holoHtml('CN-cls-055', h, '055').includes('<figure class="holo"'));
  for (const bad of [
    { ...h, data: 'https://example.com/holo/a.12345678.json' },
    { ...h, data: '../holo/a.12345678.json' },
    { ...h, data: 'holo/a.json' },
    { ...h, data: 'profiles/a.12345678.json' },
    { ...h, credit: '' },
    null,
  ]) assert.equal(holoHtml('CN-cls-055', bad, '055'), '', JSON.stringify(bad));
  const XSS = '"><img src=x onerror=alert(1)><script>alert(2)</script>';
  const evil = { ...h, credit: XSS, page: `https://example.com/?${XSS}`, est: [XSS], license: { ...h.license, name: XSS, url: `https://example.com/${XSS}` } };
  for (const html of [holoHtml(`X${XSS}`, evil, XSS), holoDialogHtml(evil, XSS)]) {
    assert.ok(!html.includes('<img') && !html.includes('<script'), html);
  }
});

test('立体の拡大の枠：押すと開いて描く所を用意し（mount）、閉じると片づける（unmount）。戻るで枠だけ閉じる', () => {
  const d = db();
  const calls = [];
  const hooks = { mount: (dlg, cls) => calls.push(['mount', cls]), unmount: () => calls.push(['unmount']) };
  const listeners = {};
  const cls = new Set();
  const dlg = {
    open: false, dataset: {}, innerHTML: '', className: '', classList: { toggle: (c, v) => (v ? cls.add(c) : cls.delete(c)), remove: (c) => cls.delete(c) },
    setAttribute() {}, addEventListener: (k, f) => { listeners[k] = f; },
    showModal() { this.open = true; }, close() { if (!this.open) return; this.open = false; listeners.close?.(); },
    querySelector: (sel) => (sel === '.prof-x' ? { focus() {} } : null),
  };
  let appended = 0;
  const doc = { querySelector: (sel) => (sel === 'dialog.prof-dlg' && appended ? dlg : null), createElement: () => dlg, body: { appendChild: () => { appended++; } }, contains: () => true };
  const hist = { n: 1, backs: 0 };
  const win = { history: { state: null, pushState() { hist.n++; }, back() { hist.backs++; hist.n--; } } };
  const btn = { isConnected: true, focus() { btn.focused = true; } };
  const fig = { dataset: { holo: 'CN-cls-055' }, querySelector: (sel) => (sel === '.holo-open' ? btn : null) };
  assert.equal(openProfile(doc, fig, d, (id) => nameOf(d, id), win, hooks), dlg);
  assert.ok(dlg.open);
  assert.ok(cls.has('holo-dlg'));
  assert.ok(dlg.innerHTML.includes('<div class="holo-stage">') && dlg.innerHTML.includes('立体') && dlg.innerHTML.includes('prof-credit'));
  assert.ok(dlg.innerHTML.includes('class="holo-rot"'), '自動の回転を止めるボタンが無い');
  assert.deepEqual(calls, [['mount', 'CN-cls-055']]);
  assert.equal(hist.n, 2, '開くと履歴を積む');
  // 戻る（popstate）で枠だけ閉じ、片づける
  hist.n--;
  assert.equal(closeProfileByHistory(doc), true);
  assert.deepEqual(calls.at(-1), ['unmount']);
  assert.equal(hist.backs, 0);
  assert.ok(btn.focused, '閉じたら押した立体へ戻る');
  assert.ok(!cls.has('holo-dlg'));
  // 閉じるボタン：積んだ履歴を戻す
  openProfile(doc, fig, d, (id) => nameOf(d, id), win, hooks);
  dlg.close();
  assert.equal(hist.backs, 1);
  assert.equal(calls.filter((c) => c[0] === 'unmount').length, 2);
  // 立体の無い艦級は開かない
  assert.equal(openProfile(doc, { dataset: { holo: 'CN-cls-nope' }, querySelector: () => null }, d, () => '', win, hooks), null);
  // なぞった直後の click は開かない
  assert.equal(justDragged({ holoDragEnd: 1000 }, 1200), true);
  assert.equal(justDragged({ holoDragEnd: 1000 }, 1500), false);
  assert.equal(justDragged({}, 1500), false);
});

test('見た目と動き：節の立体は縦のなぞりで頁を送り、横のなぞりで回す。枠の中は回す・拡大縮小。動きを減らす設定を守る', () => {
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  const rule = (sel) => {
    const i = css.indexOf(`${sel} {`);
    assert.ok(i >= 0, `${sel} の規則が無い`);
    return css.slice(i, css.indexOf('}', i));
  };
  assert.match(rule('.holo-open'), /touch-action: pan-y/);
  // 縦横比：狭い画面 4:3・1100px 以上 5:2（高さの見込みの INLINE_RATIO と同じ）
  assert.match(rule('.holo-open'), /aspect-ratio: 4 \/ 3/);
  assert.match(css, /@media \(min-width: 1100px\) \{[\s\S]*?\.holo-open \{ aspect-ratio: 5 \/ 2; \}/);
  assert.deepEqual(INLINE_RATIO, [3 / 4, 2 / 5]);
  assert.match(rule('.holo-open'), /cursor: zoom-in/);
  assert.match(rule('.holo-stage'), /touch-action: none/);
  assert.ok(Number(/min-height: (\d+)px/.exec(rule('.holo-rot'))[1]) >= 44);
  // 狭い画面の節の立体は端から端まで。拡大の枠は余白なしの画面いっぱい
  assert.match(css, /\.bk-cls > \.bk-body > \.holo, [^{]+\{ margin-left: -12px; margin-right: -12px;/);
  assert.match(rule('.prof-dlg.holo-dlg'), /width: 100vw; height: 100dvh; max-height: none; margin: 0; border: 0;/);
  assert.match(rule('.holo-stage'), /position: absolute; inset: 0/);
  const js = readFileSync(join(ROOT, 'site/js/holo.js'), 'utf8');
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.match(js, /let autoRot = !reduce;/, '動きを減らす設定で自動の回転を止めない');
  assert.match(js, /let intro = !reduce;/, '動きを減らす設定で立ち上げの動きを止めない');
  assert.match(js, /saveData/, 'データ節約の設定を見ない');
  assert.match(js, /rootMargin/, '見えてきた所から描かない');
  assert.match(js, /cv\.width = 0; cv\.height = 0;/, '見えなくなった絵のメモリを返さない');
  // 使い方の頁にも書く
  const views = readFileSync(join(ROOT, 'site/js/views.js'), 'utf8');
  assert.match(views, /sec\('立体と側面図'/);
  assert.match(views, /横になぞる/);
});

test('拡大の枠の操作：回す・動かす・寄る・船底まで回れる・元に戻す。視点のボタンは置かず、閉じるときに元へ片づける', () => {
  const html = holoDialogHtml(built().index.classes['CN-cls-055'], '055');
  for (const w of ['class="holo-rot"', '>元に戻す</button>', 'class="holo-fs" aria-pressed="false" hidden', '閉じる ×']) assert.ok(html.includes(w), w);
  // 操作の説明・「立体」の題・「なぞると回る…」は出さない（所有者、2026-12-24）
  for (const w of ['holo-hint', '2 本指で', '右ドラッグ', '　立体']) assert.ok(!html.includes(w), w);
  assert.ok(!holoHtml('CN-cls-055', built().index.classes['CN-cls-055'], '055').includes('なぞると'));
  for (const w of ['真上', '艦首', '艦尾']) assert.ok(!html.includes(`>${w}</button>`), w);
  const js = readFileSync(join(ROOT, 'site/js/holo.js'), 'utf8');
  assert.match(js, /controls\.enablePan = true/);
  assert.match(js, /controls\.maxPolarAngle = Math\.PI - 0\.25/);
  assert.match(js, /if \(tall\) setRot\(false\)/, '縦長の画面で勝手に回って横へはみ出す');
  assert.match(js, /st\.dlg\.onkeydown = null/);
  assert.match(js, /if \(ev\.altKey \|\| ev\.ctrlKey \|\| ev\.metaKey\) return;/, 'ブラウザのキー操作を奪う');
  assert.match(js, /ResizeObserver\(onResize\)/, '持ち替えたとき始めの向きを計算し直さない');
  assert.match(js, /v\.under\.intensity = 0/);
  // 演出（走査線・ざらつき・ちらつき）は残す（所有者、2026-12-23）
  for (const w of ['sin(gl_FragCoord.y/uPR*3.14159)', 'h(gl_FragCoord.xy+', 'uGl']) assert.ok(js.includes(w), w);
});

test('節の立体：マウスは縦のなぞりでも回り、上下の角は海面より上に収める', () => {
  const env = fakeEnv();
  const fig = { dataset: {} };
  const target = { closest: (sel) => (sel === '.holo-open' ? { closest: () => fig } : null), setPointerCapture() {} };
  env.on.pointerdown({ target, pointerType: 'mouse', button: 0, pointerId: 1, clientX: 0, clientY: 0 });
  env.on.pointermove({ target, pointerType: 'mouse', buttons: 1, pointerId: 1, clientX: 0, clientY: 50 });
  assert.ok(Number(fig.dataset.el) > 0.4, fig.dataset.el);
  env.on.pointermove({ target, pointerType: 'mouse', buttons: 1, pointerId: 1, clientX: 0, clientY: -900 });
  assert.ok(Number(fig.dataset.el) > 0, '海面の下へ回った');
});

test('大きさの目安の自動車は、立体にも文にも残っていない。節の立体は国の色 1 色で仕上げる', () => {
  for (const f of ['site/js/views.js', 'site/js/holo.js', 'site/js/holo-glb.js', 'site/js/holo-geom.js', 'README.md']) assert.ok(!/乗用車|自動車|carPos|userData\.car/.test(readFileSync(join(ROOT, f), 'utf8')), f);
  const js = readFileSync(join(ROOT, 'site/js/holo.js'), 'utf8');
  assert.match(js, /vec3 M\(vec3 c\)\{return vec3\(dot\(c,vec3\(\.3,\.59,\.11\)\)\)\*uTint/);
});

test('WebGL の無い端末：道具を読む前に確かめ、側面図に替えたら高さの差を送り直す', () => {
  const doc = (ctxs) => ({ createElement: () => ({ getContext: (k) => ctxs[k] ?? null }) });
  assert.equal(hasWebGL(doc({ webgl2: {} })), true);
  assert.equal(hasWebGL(doc({ webgl: {} })), true);
  assert.equal(hasWebGL(doc({})), false);
  assert.equal(hasWebGL({ createElement: () => { throw new Error('x'); } }), false);
  const js = readFileSync(join(ROOT, 'site/js/holo.js'), 'utf8');
  const i = js.indexOf('if (!hasWebGL(ctx.doc))');
  assert.ok(i > 0 && i < js.indexOf('await loadThree(ctx.db.holoThree'), '道具を読んでから WebGL を確かめている');
  assert.ok(!/outerHTML/.test(js), '高さを送り直さずに差し替えている');
  // 差し替え：画面より上の要素は縮んだ分だけ上へ送る。見えている要素では送らない。飛ぶ先があればその位置を保つ
  const make = (top, height) => {
    const scrolled = [];
    const next = { offsetHeight: 200 };
    const el = { getBoundingClientRect: () => ({ top }), offsetHeight: height, contains: () => false, replaceWith(n) { this.replaced = n; } };
    const d = { createElement: () => ({ set innerHTML(v) { this.html = v; }, content: { firstElementChild: next } }) };
    const win = { scrollBy: (x, y) => scrolled.push(y) };
    return { el, d, win, scrolled, next };
  };
  let t = make(-500, 300);
  assert.equal(replaceKeepingScroll(t.el, '<figure></figure>', t.d, t.win), t.next);
  assert.equal(t.el.replaced, t.next);
  assert.deepEqual(t.scrolled, [-100]);
  t = make(100, 300);
  replaceKeepingScroll(t.el, '<figure></figure>', t.d, t.win);
  assert.deepEqual(t.scrolled, []);
  t = make(-500, 300);
  let refTop = 50;
  const ref = { isConnected: true, getBoundingClientRect: () => ({ top: refTop }) };
  t.el.replaceWith = () => { refTop = -30; };
  replaceKeepingScroll(t.el, '<figure></figure>', t.d, t.win, ref);
  assert.deepEqual(t.scrolled, [-80], '飛ぶ先の位置を保たない');
  // 画面は飛ぶ先（pin）を渡す
  assert.match(readFileSync(join(ROOT, 'site/js/app.js'), 'utf8'), /setupHolo\(\{ db, nameOf: \(id\) => nameOf\(db, id\), root: main, pin: \(\) => pin \}\)/);
});

/** 小さな画面の代わり（setupHolo に渡す） */
function fakeEnv(figs = []) {
  const on = {};
  const root = { addEventListener: (k, f) => { on[k] = f; } };
  const win = { requestAnimationFrame: () => 0, cancelAnimationFrame() {}, navigator: {}, devicePixelRatio: 1 };
  const doc = {
    createElement: () => ({ getContext: () => null }),
    querySelectorAll: (sel) => figs.filter((f) => (sel.includes('[data-drawn]') ? f.dataset.drawn : true)),
  };
  const db = { holo: new Map([['CN-cls-055', { data: 'holo/CN-cls-055.12345678.json' }]]), profiles: new Map(), holoThree: 'vendor/three.12345678.js' };
  setupHolo({ db, nameOf: (id) => id, doc, win, root });
  return { on, root, win, doc };
}

test('節の立体のなぞり：横に動かすと回り、マウスのボタンが頁の外で離れていたら（buttons が 0）なぞりを捨てる', () => {
  const env = fakeEnv();
  const fig = { dataset: {} };
  const btn = { closest: () => fig };
  const target = { closest: (sel) => (sel === '.holo-open' ? btn : null), setPointerCapture() {} };
  env.on.pointerdown({ target, pointerType: 'mouse', button: 0, pointerId: 1, clientX: 0, clientY: 0 });
  env.on.pointermove({ target, pointerType: 'mouse', buttons: 1, pointerId: 1, clientX: 4, clientY: 0 });
  assert.equal(fig.dataset.az, undefined, '小さな動きで回った');
  env.on.pointermove({ target, pointerType: 'mouse', buttons: 1, pointerId: 1, clientX: 30, clientY: 2 });
  assert.equal(Number(fig.dataset.az).toFixed(2), '0.36');
  // 頁の外でボタンを離した：pointerup は来ず、次の pointermove の buttons が 0
  env.on.pointermove({ target, pointerType: 'mouse', buttons: 0, pointerId: 1, clientX: 60, clientY: 2 });
  assert.equal(_state().drag, null, 'なぞりが残っている');
  assert.ok(fig.holoDragEnd, 'なぞり終わりの印が無い');
  env.on.pointermove({ target, pointerType: 'mouse', buttons: 0, pointerId: 1, clientX: 200, clientY: 2 });
  assert.equal(Number(fig.dataset.az).toFixed(2), '0.36', 'ボタンを離した後も回る');
  // 縦の動きは頁の送り（回さない）
  const fig2 = { dataset: {} };
  const t2 = { closest: (sel) => (sel === '.holo-open' ? { closest: () => fig2 } : null) };
  env.on.pointerdown({ target: t2, pointerType: 'touch', pointerId: 2, clientX: 0, clientY: 0 });
  env.on.pointermove({ target: t2, pointerType: 'touch', buttons: 0, pointerId: 2, clientX: 5, clientY: 40 });
  assert.equal(fig2.dataset.az, undefined);
  assert.ok(_state().drag, 'タッチのなぞりを buttons で捨てた');
});

test('描き場が失われたら描くのを止め、戻ったら描き場と描いた印を捨てて描き直す', async () => {
  const fig = { dataset: { holo: 'CN-cls-055', drawn: '1' }, holoVisible: true, isConnected: true, querySelector: (sel) => (sel === 'canvas.holo-cv' ? {} : null) };
  const away = { dataset: { holo: 'CN-cls-055', drawn: '1' }, holoVisible: false, isConnected: true, querySelector: () => null };
  fakeEnv([fig, away]);
  const st = _state();
  let disposed = 0;
  const v = { renderer: { domElement: { remove() {} }, dispose() { disposed++; } } };
  st.viewer = v;
  onContextLost({ renderer: {} }); // 別の描き場の知らせは聞かない
  assert.equal(st.lost, false);
  onContextLost(v);
  assert.equal(st.lost, true);
  assert.equal(fig.dataset.drawn, undefined, '描いた印を捨てない');
  assert.equal(away.dataset.drawn, undefined);
  assert.equal(st.viewer, v, '戻る前に描き場を捨てた');
  onContextRestored(v);
  assert.equal(st.lost, false);
  assert.equal(disposed, 1, '前の描き場を捨てない');
  assert.notEqual(st.viewer, v);
  // 見えている節は描き直しに回る（この偽の端末は WebGL が無いので、描き直しは失敗して断りに替わる）
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(st.failed, true, '見えている節を描き直さない');
  const js = readFileSync(join(ROOT, 'site/js/holo.js'), 'utf8');
  assert.match(js, /'webglcontextlost', \(ev\) => \{ ev\.preventDefault\(\); onContextLost\(v\); \}/);
  assert.match(js, /'webglcontextrestored', \(\) => onContextRestored\(v\)/);
  assert.match(js, /while \(ctx\.queue\.length && !ctx\.dialog && !ctx\.lost\)/);
});

test('節を描く中で立体を側面図に替えても、送りは中身を替えた分と差し替えた分の 1 回ずつで、2 重にならない', () => {
  // 画面より上の節：場所取り 500px → 描くと 800px → 立体を側面図に替えると 643px（側面図の側が -157px 送る）
  const scrolled = [];
  const win = { scrollBy: (x, y) => scrolled.push(y) };
  let h = 500;
  const el = { getBoundingClientRect: () => ({ top: -2000 }), get offsetHeight() { return h; }, contains: () => false, set innerHTML(v) { h = 800; }, dataset: {}, style: {} };
  const after = () => { h = 643; win.scrollBy(0, -157); };
  fillKeepingScroll(el, '<div></div>', win, { prepare: () => { el.dataset.filled = '1'; }, after });
  assert.deepEqual(scrolled, [300, -157]);
  assert.equal(scrolled.reduce((a, b) => a + b, 0), 643 - 500, '送りの合計が高さの差と合わない');
  assert.equal(el.dataset.filled, '1');
  // 画面の側：fill は fillKeepingScroll で描き、立体を見張るのは送った後（after）
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  const fill = app.slice(app.indexOf('function fill(el)'), app.indexOf('function fillShip'));
  assert.match(fill, /fillKeepingScroll\(el, bookKind === 'aircraft' \? aircraftBody\(db, el\.dataset\.fill\) : bookBody\(db, el\.dataset\.fill, bookCountry\), window, \{/);
  assert.match(fill, /after: observeHolos/);
  assert.ok(!/scrollBy|observeHolos\(el\)/.test(fill), 'fill の中で送るか、送る前に立体を見張っている');
});

test('拡大の枠を組み直しても「自動で回す」のボタンの受け手は 1 つ', () => {
  fakeEnv();
  const btn = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, remove() {}, onclick: null };
  const dlg = { querySelector: (sel) => (sel === '.holo-rot' ? btn : sel === '.holo-stage' ? { innerHTML: '' } : null) };
  mountHoloDialog(dlg, 'CN-cls-055');
  mountHoloDialog(dlg, 'CN-cls-055'); // 描き場が戻って組み直した
  const before = btn.attrs['aria-pressed'];
  btn.onclick();
  assert.notEqual(btn.attrs['aria-pressed'], before, '押しても切り替わらない（受け手が 2 つ）');
  const js = readFileSync(join(ROOT, 'site/js/holo.js'), 'utf8');
  assert.ok(!/rotBtn\?\.addEventListener/.test(js), '受け手を足し続ける');
});

test('立体の粗い外形（tools/holo_rough.py）：説明書・写真から読んだ数・流用・推定の行と、崩れた出典を止める', () => {
  const spec = readJson('profiles/tools/holo_rough.json').classes;
  const hand = new Map(readJson('profiles/holo/hand/index.json').drawn.map((r) => [r.class, r]));
  const ids = new Set(ships.map((s) => s.id));
  const specs = new Map(readJson('data/classes.json').map((c) => [c.id, c.specs]));
  for (const [id, e] of Object.entries(spec)) {
    assert.ok(['drawing', 'photo', 'borrow', 'estimate', 'length'].includes(e.kind), id);
    assert.ok(ids.has(id), `${id}：粗い外形を書いたのに立体の行が無い`);
    // 測った全長・全幅・喫水：データに値が無いときだけ使い、推定の印を付ける
    for (const [key, k, name] of [['length_m', 'L', '全長'], ['beam_m', 'B', '全幅'], ['draft_m', 'T', '喫水']]) {
      if (e[key] === undefined) continue;
      assert.ok(Number.isFinite(e[key]) && e[key] > 0, `${id}：${key} が数でない`);
      if (specs.get(id)?.[key]?.length) continue;
      const s = ships.find((x) => x.id === id);
      assert.equal(s[k], e[key], `${id}：立体の行の${name}が holo_rough.json と合わない（python3 profiles/tools/holo_data.py）`);
      assert.ok(s.est.includes(name), `${id}：${name}に推定の印が無い`);
    }
    if (e.kind === 'length') continue;
    const row = hand.get(id);
    assert.ok(row && row.method === 'hand' && row.rough === e.kind, `${id}：hand/index.json の行が holo_rough.json と合わない`);
    assert.ok(typeof e.note === 'string' && e.note.length > 5, `${id}：注が無い`);
    if (e.kind === 'drawing' || e.kind === 'photo') {
      // 説明書・写真は数だけを持つ（図や画像の参照を持たない）
      assert.equal(row.source.license, e.kind === 'photo' ? 'photo-read' : 'model-manual', id);
      assert.deepEqual([row.source.author, row.source.name], [e.source.author, e.source.name], `${id}：出典が hand/index.json と違う（python3 profiles/tools/holo_rough.py）`);
      assert.ok(Array.isArray(e.outline) && e.outline.length >= 4 && e.outline.every((p) => p.length === 2 && p.every(Number.isFinite)), id);
      assert.ok(!/\.(png|jpe?g|webp|pdf)\b/i.test(JSON.stringify(e)), `${id}：図のファイルを指している`);
    }
    if (e.kind === 'borrow') assert.ok(ids.has(e.from) && spec[e.from]?.kind !== 'borrow', `${id}：流用元 ${e.from} が無いか、流用の流用`);
  }
  // 公開する側面図（profiles/index.json）には粗い外形を入れない
  for (const r of drawn) assert.ok(!ROUGH_KINDS.has(r.source.kind), `${r.class}：粗い外形が側面図に入っている`);
  const ok = { class: 'X', method: 'hand', source: { kind: 'drawing', author: 'A', name: 'N', license: 'model-manual' } };
  assert.equal(profileMeta(ok, '<svg></svg>').page, null);
  assert.throws(() => profileMeta({ ...ok, source: { ...ok.source, license: 'CC-BY-4.0' } }, '<svg></svg>'), /利用条件/);
  assert.throws(() => profileMeta({ ...ok, source: { ...ok.source, license: 'ops-estimate' } }, '<svg></svg>'), /利用条件/);
  assert.throws(() => profileMeta({ ...ok, method: 'auto' }, '<svg></svg>'), /手描きの図/);
  // 写真から読んだ数：利用条件は photo-read だけ。元の頁は持たず、作者と写真の名を出す
  const photo = { class: 'X', method: 'hand', source: { kind: 'photo', author: 'A', name: 'N', license: 'photo-read' } };
  const pm = profileMeta(photo, '<svg></svg>');
  assert.equal(pm.page, null);
  assert.equal(pm.credit, '側面図の元：A の写真・図（N）から読んだ数で起こした粗い外形（写真・図は持たない）');
  assert.throws(() => profileMeta({ ...photo, source: { ...photo.source, license: 'model-manual' } }, '<svg></svg>'), /利用条件/);
  assert.throws(() => profileMeta({ ...photo, source: { ...photo.source, license: 'CC-BY-4.0' } }, '<svg></svg>'), /利用条件/);
  assert.throws(() => profileMeta({ ...ok, source: { ...ok.source, license: 'photo-read' } }, '<svg></svg>'), /利用条件/);
  assert.throws(() => profileMeta({ ...photo, method: 'auto' }, '<svg></svg>'), /手描きの図/);
  assert.throws(() => profileMeta({ ...ok, source: { kind: 'jso_pdf', pdf: 'https://x.example/a.pdf', license: 'model-manual' } }, '<svg><text x="8" y="10">原写真：統幕</text></svg>'), /利用条件/);
});
