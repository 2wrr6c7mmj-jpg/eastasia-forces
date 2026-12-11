// 画面（site/）と公開の出力（scripts/build-site.mjs）の試験。node だけで回す（依存なし）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, statSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { loadData, claimGroups as checkClaimGroups, LIST_FIELDS, NON_SHIPBORNE_LABELS as CHECK_LABELS } from '../scripts/check.mjs';
import { parseHash, hashOf, hrefOf } from '../site/js/route.js';
import {
  claimGroups, choiceOptions, renderClaims, rangeCompatible, fmtN, numText, numQual, dateText, dateQual, periodText,
  nonShipborneLabel, NON_SHIPBORNE_LABELS,
} from '../site/js/claims.js';
import { buildDb, DATA_FILES } from '../site/js/db.js';
import { render, RESULTS } from '../site/js/views.js';
import { photoHtml, thumbUrl, isOldCc } from '../site/js/media.js';
import { SITE_NAME } from '../site/js/config.js';
import { esc } from '../site/js/html.js';
import { buildSite } from '../scripts/build-site.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
let dbCache;
function db() {
  if (!dbCache) {
    const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))]));
    dbCache = buildDb(raw);
  }
  return dbCache;
}
const page = (hash) => render(db(), parseHash(hash));
const countOf = (s, needle) => s.split(needle).length - 1;
const c = (v, extra = {}) => ({ v, src: ['S1'], conf: 'medium', ...extra });

// ---- URL の # ----

test('# の読み方：頁・ID・絞り込み', () => {
  assert.deepEqual(parseHash(''), { page: 'home', id: null, params: {} });
  assert.deepEqual(parseHash('#/'), { page: 'home', id: null, params: {} });
  assert.deepEqual(parseHash('#/class/CN-cls-055'), { page: 'class', id: 'CN-cls-055', params: {} });
  assert.deepEqual(parseHash('#/ship/CN-ship-101'), { page: 'ship', id: 'CN-ship-101', params: {} });
  assert.deepEqual(parseHash('#/eq/CN-eq-HHQ-9'), { page: 'eq', id: 'CN-eq-HHQ-9', params: {} });
  assert.deepEqual(parseHash('#/eq?kind=radar'), { page: 'eq', id: null, params: { kind: 'radar' } });
  assert.deepEqual(parseHash('#/ships?class=CN-cls-055&q=%E5%8D%97&unit='), { page: 'ships', id: null, params: { class: 'CN-cls-055', q: '南' } });
  assert.deepEqual(parseHash('#/source/WE-055'), { page: 'source', id: 'WE-055', params: {} });
});

test('# の読み方：読めない形は notfound', () => {
  assert.equal(parseHash('#/nope').page, 'notfound');
  assert.equal(parseHash('#/class').page, 'notfound'); // ID が要る
  assert.equal(parseHash('#/classes/CN-cls-055').page, 'notfound'); // 一覧に ID は無い
  assert.equal(parseHash('#/ship/%E0%A4%A').page, 'notfound'); // 壊れた符号
});

test('# の組み方は読み方と往復する', () => {
  for (const [p, id, params] of [['class', 'CN-cls-055', {}], ['ships', null, { class: 'CN-cls-055', q: '南 昌' }], ['eq', 'CN-eq-H-PJ-26', {}], ['home', null, {}]]) {
    const r = parseHash(hashOf(p, id, params));
    assert.deepEqual(r, { page: p, id, params });
  }
  assert.equal(hashOf('ships', null, { class: '', q: undefined }), '#/ships');
  assert.equal(hrefOf('CN-cls-055'), '#/class/CN-cls-055');
  assert.equal(hrefOf('CN-ship-539-anqing'), '#/ship/CN-ship-539-anqing');
  assert.equal(hrefOf('RU-eq-AK-130'), '#/eq/RU-eq-AK-130');
  assert.equal(hrefOf('CN-unit-ntn'), '#/unit/CN-unit-ntn');
  assert.equal(hrefOf('CN-place-qingdao'), '#/place/CN-place-qingdao');
  assert.equal(hrefOf('WE-055'), '#/source/WE-055');
});

test('どの行にも直接の link がある（艦級・個艦・装備）', () => {
  for (const r of [...db().classes, ...db().ships, ...db().equipment]) {
    const out = page(hrefOf(r.id));
    assert.ok(!out.notfound, `${r.id} の頁が無い`);
  }
});

// ---- 値の整形 ----

test('数は丸めない・幅は両端・qualifier は約・以上・以下', () => {
  assert.equal(fmtN(12345.678), '12,345.678');
  assert.equal(fmtN(0.0015), '0.0015');
  assert.equal(fmtN(-1200), '-1,200');
  assert.equal(numText(6.6, 'm'), '6.6 m');
  assert.equal(numText({ min: 12000, max: 13000 }, 't'), '12,000〜13,000 t');
  assert.equal(numQual('300 名', 'approx'), '約 300 名');
  assert.equal(numQual('30 kn', 'min'), '30 kn 以上');
  assert.equal(numQual('30 kn', 'max'), '30 kn 以下');
  assert.equal(numQual('30 kn', undefined), '30 kn');
});

test('日付と期間：頃・以後・以前、幅、from を含み to を含まない', () => {
  assert.equal(dateText({ min: '2007', max: '2020' }), '2007〜2020');
  assert.equal(dateQual('2025-08-01', 'max'), '2025-08-01 以前');
  assert.equal(dateQual('2015', 'min'), '2015 以後');
  assert.equal(dateQual('1990', 'approx'), '1990 頃');
  assert.equal(periodText('1999-01', '2019-08-05'), '1999-01 から 2019-08-05 まで');
  assert.equal(periodText('2015', undefined, 'max'), '2015 以前 から');
  assert.equal(periodText(undefined, '2002-08'), '2002-08 まで');
  assert.equal(periodText({ min: '2007', max: '2020' }, undefined), '2007〜2020 から');
  assert.equal(periodText(undefined, undefined), '');
});

test('割れの判定は scripts/check.mjs の claimGroups と同じ（data の全項目）', () => {
  const { data } = loadData(join(ROOT, 'data'));
  let n = 0;
  const walk = (node, path) => {
    if (Array.isArray(node)) {
      if (node.length && node[0] && typeof node[0] === 'object' && 'v' in node[0] && 'src' in node[0]) {
        const list = LIST_FIELDS.has(path);
        assert.deepEqual(claimGroups(node, { list }), checkClaimGroups(node, { list }), path);
        n++;
        return;
      }
      for (const x of node) walk(x, path);
    } else if (node && typeof node === 'object') {
      for (const k of Object.keys(node)) walk(node[k], `${path}/${k}`);
    }
  };
  for (const k of ['classes', 'ships', 'equipment', 'units', 'places']) for (const r of data[k]) for (const f of Object.keys(r)) walk(r[f], `${k}/${f}`);
  assert.ok(n > 1000, `比べた項目が少ない（${n}）`);
});

test('艦載型でない数字の札は scripts/check.mjs と同じ', () => {
  assert.deepEqual(NON_SHIPBORNE_LABELS, CHECK_LABELS);
  assert.equal(nonShipborneLabel('HQ-9B（陸上型）'), '陸上型');
  assert.equal(nonShipborneLabel('輸出型 FD-2000'), '輸出型');
  assert.equal(nonShipborneLabel('YJ-83KH（空中発射型）'), '空中発射型');
  assert.equal(nonShipborneLabel('巡航'), null);
  assert.equal(nonShipborneLabel(undefined), null);
});

const fmt = (v, cl) => esc(numQual(numText(v, 'm'), cl.qualifier));

test('割れ：role も item も無い値の違う claim は「割れ」と出す', () => {
  const html = renderClaims([c(180), c(175, { src: ['S2'] })], { fmt });
  assert.equal(countOf(html, 'split-badge'), 1);
  assert.match(html, /180 m/);
  assert.match(html, /175 m/);
});

test('割れでない：同じ値・role の違い・期間の違い', () => {
  assert.equal(countOf(renderClaims([c(180), c(180, { src: ['S2'] })], { fmt }), 'split-badge'), 0);
  const role = renderClaims([c(180, { role: '全長' }), c(175, { role: '甲板' })], { fmt });
  assert.equal(countOf(role, 'split-badge'), 0);
  assert.match(role, /class="chip">全長</);
  const per = renderClaims([c('952', { to: '2002-08' }), c('884', { from: '2002-08' })], { fmt: (v) => v, qualOn: 'from' });
  assert.equal(countOf(per, 'split-badge'), 0);
  assert.match(per, /2002-08 まで/);
  assert.match(per, /2002-08 から/);
});

test('割れ：一覧の項目は item が同じときだけ', () => {
  const g = (v) => esc(`${v.name} ×${v.count}`);
  const same = renderClaims([c({ name: '殲-15', count: 24 }, { item: '殲-15' }), c({ name: '殲-15', count: 36 }, { item: '殲-15' })], { fmt: g, list: true });
  assert.equal(countOf(same, 'split-badge'), 1);
  assert.match(same, /class="item">殲-15</);
  const diff = renderClaims([c({ name: '殲-15', count: 24 }), c({ name: '直-18J', count: 4 })], { fmt: g, list: true });
  assert.equal(countOf(diff, 'split-badge'), 0);
});

test('所属：部隊のツリーの上下は割れにしない（compatible）', () => {
  const compatible = (a, b) => a === b || (a === 'ntn-dd1' && b === 'ntn') || (a === 'ntn' && b === 'ntn-dd1');
  const html = renderClaims([c('ntn-dd1'), c('ntn', { src: ['S2'] })], { fmt: (v) => v, compatible });
  assert.equal(countOf(html, 'split-badge'), 0);
});

test('選択の組：choice/option は「いずれか 1 つ」で並べ、割れにしない', () => {
  const g = (v) => esc(`${v.name} ×${v.count}`);
  const html = renderClaims([
    c({ name: '兵', count: 180 }),
    c({ name: '戦車', count: 6 }, { choice: '戦車の積み方', option: '戦車' }),
    c({ name: '63A 水陸両用戦車', count: 8 }, { choice: '戦車の積み方', option: '63A 水陸両用戦車' }),
  ], { fmt: g, list: true });
  assert.equal(countOf(html, 'split-badge'), 0);
  assert.equal(countOf(html, 'いずれか 1 つ'), 1);
  assert.match(html, /chip-choice">戦車の積み方</);
  assert.match(html, /chip-opt">戦車</);
  assert.match(html, /chip-opt">63A 水陸両用戦車</);
  assert.equal(countOf(html, 'または'), 1);
  assert.equal(choiceOptions([c(1, { choice: 'a', option: 'x' }), c(2, { choice: 'a', option: 'y' })]).get('a').size, 2);
});

test('どの値にも確度と出典の記号を添える。時点と注も出す', () => {
  const html = renderClaims([c(180, { src: ['WE-055', 'WZ-055'], conf: 'high', asof: '2026-12-10', note: '甲板 <注>' })], { fmt });
  assert.match(html, /class="cf cf-high"/);
  assert.match(html, /href="#\/source\/WE-055"( title="[^"]*")?>WE-055</);
  assert.match(html, /href="#\/source\/WZ-055"( title="[^"]*")?>WZ-055</);
  assert.match(html, /class="asof">2026-12-10</);
  assert.match(html, /<details class="note"><summary>注<\/summary><span>甲板 &lt;注&gt;<\/span>/);
});

test('艦載型でない数字の札は目立つ印（chip-ns）', () => {
  const html = renderClaims([c(120, { role: '陸上型' }), c(125, { role: '輸出型 FD-2000' }), c(30, { role: '巡航' })], { fmt });
  assert.equal(countOf(html, 'chip chip-ns'), 2);
});

test('艦級・個艦の頁：claim の数だけ確度の印がある', () => {
  const claimsIn = (node) => {
    if (Array.isArray(node)) return node.reduce((a, x) => a + claimsIn(x), 0);
    if (node && typeof node === 'object') return 'v' in node && Array.isArray(node.src) ? 1 : Object.values(node).reduce((a, x) => a + claimsIn(x), 0);
    return 0;
  };
  for (const r of [...db().classes, ...db().ships]) {
    const html = page(hrefOf(r.id)).html;
    const photos = (db().mediaFor.get(r.id) ?? []).length;
    assert.equal(countOf(html, 'class="cf cf-') - photos, claimsIn(r), r.id);
  }
});

test('装備の頁：陸上型の札の値に印。射程の前提なしを出す', () => {
  const html = page('#/eq/CN-eq-HHQ-9').html;
  assert.match(html, /chip chip-ns">陸上型</);
  assert.match(html, /前提なし/);
  assert.match(html, /split-badge/); // 陸上型の射程 120（WE）と 125（WZ）
});

test('艦級の頁：派生・建造所・武装の装備への link・個艦', () => {
  const html = page('#/class/CN-cls-055').html;
  assert.match(html, /href="#\/eq\/CN-eq-HHQ-9"/);
  assert.match(html, /href="#\/place\/CN-place-jiangnan-shipyard"/);
  assert.match(html, /href="#\/ship\/CN-ship-101"/);
  assert.match(page('#/class/CN-cls-052DL').html, /派生の元/);
});

test('個艦の頁：艦番号の履歴と接頭辞、旧名', () => {
  const html = page('#/ship/CN-ship-884').html;
  assert.match(html, /南運952/);
  assert.match(html, /2002-08 まで/);
  assert.match(html, /chip">旧名</);
});

test('どの頁も描け、未定義の値が漏れない', () => {
  const d = db();
  const hashes = ['#/', '#/classes', '#/ships', '#/eq', '#/places', '#/units', '#/sources', '#/about', '#/search?q=055',
    ...[...d.byId.keys()].map(hrefOf), ...d.sources.map((s) => hrefOf(s.id))];
  for (const h of hashes) {
    const { html, title } = page(h);
    assert.equal(typeof html, 'string', h);
    assert.ok(!/undefined|\[object Object\]|NaN/.test(html), `${h} に未定義の値`);
    assert.ok(!/\sstyle=/.test(html), `${h} にインラインの style（CSP で止まる）`);
    assert.ok(typeof title === 'string', h);
  }
});

test('一覧の絞り込み', () => {
  const d = db();
  const n = (html) => Number(/<span class="num">([\d,]+)<\/span> 件/.exec(html)[1].replace(/,/g, ''));
  assert.equal(n(RESULTS.classes(d, {})), d.classes.length);
  assert.ok(n(RESULTS.classes(d, { type: 'DDG' })) < d.classes.length);
  assert.ok(n(RESULTS.classes(d, { q: 'renhai' })) >= 1);
  assert.ok(n(RESULTS.classes(d, { q: '101' })) >= 1); // 艦番号でも探せる
  assert.equal(n(RESULTS.ships(d, {})), d.ships.length);
  assert.equal(n(RESULTS.ships(d, { class: 'CN-cls-055' })), d.shipsByClass.get('CN-cls-055').length);
  assert.ok(n(RESULTS.ships(d, { unit: 'CN-unit-ntn' })) >= n(RESULTS.ships(d, { unit: 'CN-unit-ntn-dd1' }))); // 下の部隊を含む
  assert.ok(n(RESULTS.ships(d, { q: '南昌' })) >= 1);
  assert.ok(n(RESULTS.ships(d, { status: 'retired' })) >= 1);
  assert.ok(n(RESULTS.eq(d, { kind: 'radar' })) >= 1);
  assert.ok(n(RESULTS.eq(d, { q: 'FD-2000' })) >= 1); // 別名でも探せる
  assert.equal(n(RESULTS.sources(d, { kind: 'analysis' })), d.sources.filter((s) => s.kind === 'analysis').length);
});

// ---- 写真 ----

test('写真：どの写真にも credit・利用条件の link・元の頁・確度と根拠', () => {
  for (const m of db().media) {
    const html = photoHtml(m);
    assert.ok(html.includes(esc(m.credit)), `${m.id} の credit が無い`);
    assert.ok(html.includes(`href="${esc(m.license.url)}"`), `${m.id} の利用条件の link が無い`);
    assert.ok(html.includes(`>${esc(m.license.name)}<`), `${m.id} の利用条件の名前が無い`);
    assert.ok(html.includes(`href="${esc(m.page_url)}"`), `${m.id} の元の頁が無い`);
    assert.ok(html.includes(esc(m.basis)), `${m.id} の根拠が無い`);
    assert.match(html, new RegExp(`cf cf-${m.conf}`));
    assert.ok(!/object-fit:\s*cover/.test(html));
    if (isOldCc(m.license.code)) assert.ok(html.includes(`題：${esc(m.commons_file)}`), `${m.id} の題が無い`);
  }
});

test('写真：頁に出る写真はどれも credit 付き', () => {
  const d = db();
  for (const [id, list] of d.mediaFor) {
    if (!d.byId.has(id)) continue;
    const html = page(hrefOf(id)).html;
    for (const m of list) assert.ok(html.includes(esc(m.credit)), `${id} の頁に ${m.id} の credit が無い`);
    assert.equal(countOf(html, '<figure class="photo">'), countOf(html, 'class="credit"'));
  }
});

test('写真：CC の 3.0 以前の判定と縮小の URL', () => {
  assert.equal(isOldCc('CC-BY-SA-3.0'), true);
  assert.equal(isOldCc('CC-BY-2.0'), true);
  assert.equal(isOldCc('CC-BY-SA-4.0'), false);
  assert.equal(isOldCc('PDL-1.0'), false);
  const m = { image_url: 'https://upload.wikimedia.org/wikipedia/commons/f/f1/CNS_Zhanjiang_LIMA_2023.jpg', width: 4000 };
  assert.equal(thumbUrl(m, 330), 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f1/CNS_Zhanjiang_LIMA_2023.jpg/330px-CNS_Zhanjiang_LIMA_2023.jpg');
  assert.equal(thumbUrl({ ...m, width: 300 }, 330), m.image_url); // 元が小さければ元の URL
  for (const x of db().media) assert.ok(thumbUrl(x, 330).startsWith('https://upload.wikimedia.org/'), x.id);
});

// ---- 公開の出力 ----

function filesUnder(dir) {
  return readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? filesUnder(join(dir, n)) : [join(dir, n)]));
}

test('出力の組み立て：site/ と data/ を 1 つにまとめ、データの値は変えない', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-site-'));
  try {
    const written = await buildSite(join(out, 'dist'));
    const dist = join(out, 'dist');
    for (const f of ['index.html', '_headers', 'css/site.css', 'js/app.js', 'js/config.js', 'favicon.svg', 'data/README.md']) assert.ok(existsSync(join(dist, f)), f);
    for (const f of Object.values(DATA_FILES)) {
      assert.deepEqual(JSON.parse(readFileSync(join(dist, 'data', f), 'utf8')), readJson(join('data', f)), f);
    }
    assert.equal(written.length, filesUnder(dist).length);
    const index = readFileSync(join(dist, 'index.html'), 'utf8');
    assert.ok(!index.includes('{{SITE_NAME}}'));
    assert.ok(index.includes(`<title>${SITE_NAME}</title>`));
    assert.ok(!/<script(?![^>]*\bsrc=)/.test(index), 'インラインのスクリプト');
    assert.ok(!/(src|href)="https?:/.test(index), '外部のスクリプト・フォント');
    // site/ の JS が読むファイルはすべて出力にある
    for (const f of filesUnder(join(dist, 'js'))) {
      for (const [, dep] of readFileSync(f, 'utf8').matchAll(/from '(\.[^']+)'/g)) assert.ok(existsSync(join(dirname(f), dep)), `${relative(dist, f)} → ${dep}`);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('出力の置き場にリポジトリそのものを渡すと止まる', async () => {
  await assert.rejects(buildSite(ROOT));
});

test('CSP：画像は自分と upload.wikimedia.org だけ。外部のスクリプト・フォントは使わない', () => {
  const h = readFileSync(join(ROOT, 'site/_headers'), 'utf8');
  const csp = /Content-Security-Policy:\s*(.+)/.exec(h)[1];
  const dir = (name) => (new RegExp(`(?:^|;)\\s*${name}\\s+([^;]+)`).exec(csp)?.[1] ?? '').trim().split(/\s+/);
  assert.deepEqual(dir('img-src'), ["'self'", 'https://upload.wikimedia.org']);
  assert.deepEqual(dir('script-src'), ["'self'"]);
  assert.deepEqual(dir('style-src'), ["'self'"]);
  assert.deepEqual(dir('font-src'), ["'self'"]);
  assert.deepEqual(dir('default-src'), ["'self'"]);
  for (const f of filesUnder(join(ROOT, 'site')).filter((f) => /\.(js|css|html)$/.test(f))) {
    const s = readFileSync(f, 'utf8');
    assert.ok(!/@import|url\(\s*['"]?https?:|<script[^>]+src="https?:/.test(s), `${relative(ROOT, f)} が外部を読む`);
  }
});

test('サイト名は設定の定数の 1 か所', () => {
  assert.equal(SITE_NAME, '東アジア戦力データベース');
  for (const f of filesUnder(join(ROOT, 'site')).filter((f) => !f.endsWith('config.js'))) {
    assert.ok(!readFileSync(f, 'utf8').includes(SITE_NAME), `${relative(ROOT, f)} にサイト名が直に書かれている`);
  }
});

// 内部の部署名・作り方の裏方の語
const INTERNAL_RE = /司令部|作戦・運用部|情報部|(?<![0-9０-９第])[1-9１-９]部(?![隊品分])|依頼書|所有者|Claude|Anthropic/;

test('内部の部署名が出力に入っていない（画面の文言・コード）', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-site-'));
  try {
    await buildSite(join(out, 'dist'));
    const dist = join(out, 'dist');
    for (const f of filesUnder(dist).filter((f) => !relative(dist, f).startsWith('data'))) {
      const m = INTERNAL_RE.exec(readFileSync(f, 'utf8'));
      assert.equal(m, null, `${relative(dist, f)} に「${m?.[0]}」`);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
  // 描いた頁の固定の文言（データの値を除いた部分）
  for (const h of ['#/', '#/about', '#/classes', '#/ships', '#/eq', '#/places', '#/units', '#/sources']) {
    const html = page(h).html.replace(/<details class="note">.*?<\/details>/gs, '');
    const m = INTERNAL_RE.exec(html.replace(/<a [^>]*>[^<]*<\/a>/g, ''));
    assert.equal(m, null, `${h} に「${m?.[0]}」`);
  }
});

test('内部の部署名の確かめが効く', () => {
  // 試験の文そのものが確かめに掛からないよう、数字と「部」を分けて書く
  const bu = '部';
  for (const s of [`3${bu}が作る`, '司令部の決め', '依頼書', '作戦・運用部']) assert.ok(INTERNAL_RE.test(s), s);
  for (const s of [`第3${bu}隊`, '部隊', `45${bu}品`]) assert.ok(!INTERNAL_RE.test(s), s);
});

// ---- 審査の直し ----

test('射程・探知距離：目標の前提が違う値は割れにしない。同じ前提で値が違えば割れ', () => {
  const f = (v) => esc(String(v.value));
  const o = { fmt: f, compatible: rangeCompatible };
  const diff = renderClaims([c({ value: 350, target: { rcs_m2: 4 } }), c({ value: 100, target: { type: 'ステルス機', rcs_m2: 0.1 } }), c({ value: 300, target: null })], o);
  assert.equal(countOf(diff, 'split-badge'), 0);
  const same = renderClaims([c({ value: 120, target: null }), c({ value: 125, target: null }, { src: ['S2'] })], o);
  assert.equal(countOf(same, 'split-badge'), 1);
  // 517 型：RCS 4 m² の 350 km とステルス機の 100 km と前提なしの 300 km 以上
  const html = page('#/eq/CN-eq-517').html;
  assert.equal(countOf(html, 'split-badge'), 0);
  assert.match(html, /RCS 4 m²/);
  assert.match(html, /ステルス機・RCS 0.1 m²/);
});

test('射程・探知距離：data のどの装備でも、割れの印は同じ前提の値どうしにだけ付く', () => {
  for (const e of db().equipment) {
    for (const k of ['range_km', 'range_nmi', 'range_m', 'detection_range_km', 'tracking_range_km']) {
      const claims = e.perf?.[k];
      if (!claims) continue;
      const html = renderClaims(claims, { fmt: (v) => esc(String(v.value)), compatible: rangeCompatible });
      const expected = claimGroups(claims, { compatible: rangeCompatible }).filter((g) => g.split).length;
      assert.equal(countOf(html, 'split-badge'), expected, `${e.id} ${k}`);
      for (const g of claimGroups(claims, { compatible: rangeCompatible }).filter((x) => x.split)) {
        for (const [a, b] of g.conflicts) assert.deepEqual(a.target, b.target, `${e.id} ${k}`);
      }
    }
  }
});

test('装備の頁の「載せている艦級」は、同じ item のまとまりごと出し、割れの印と艦級へのリンクを付ける', () => {
  const html = page('#/eq/CN-eq-H-PJ-26').html;
  const users = html.slice(html.indexOf('載せている艦級'));
  const i = users.indexOf('href="#/class/CN-cls-071"');
  assert.ok(i >= 0, '071 の艦級へのリンクが無い');
  const block = users.slice(i, users.indexOf('<div class="user">', i) === -1 ? undefined : users.indexOf('<div class="user">', i));
  assert.match(block, /AK-176/); // WE の claim（相手の装備を指す）も出る
  assert.match(block, /H\/PJ-26/);
  assert.equal(countOf(block, 'split-badge'), 1);
  assert.match(block, /href="#\/eq\/RU-eq-AK-176"/); // 相手の装備へのリンク
  assert.ok(!block.includes('href="#/eq/CN-eq-H-PJ-26"'), '自分へのリンクは出さない');
});

test('装備の頁：装備の行の claim の数だけ確度の印がある（載せている艦級より前）', () => {
  const claimsIn = (node) => {
    if (Array.isArray(node)) return node.reduce((a, x) => a + claimsIn(x), 0);
    if (node && typeof node === 'object') return 'v' in node && Array.isArray(node.src) ? 1 : Object.values(node).reduce((a, x) => a + claimsIn(x), 0);
    return 0;
  };
  for (const e of db().equipment) {
    const html = page(hrefOf(e.id)).html;
    const cut = html.indexOf('<h2>載せている艦級');
    const head = cut < 0 ? html : html.slice(0, cut);
    // 写真の「写っている物」の確度の印は除く
    assert.equal(countOf(head, 'class="cf cf-') - countOf(head, '<figure class="photo">'), claimsIn(e), e.id);
  }
});

test('出典の記号に記事名を title で付ける', () => {
  const s = db().sources.find((x) => x.id === 'WE-055');
  assert.ok(page('#/class/CN-cls-055').html.includes(`href="#/source/WE-055" title="${esc(s.title)}">WE-055<`));
});

test('読み方の確度の説明は README の決まりに合う', () => {
  const html = page('#/about').html;
  assert.match(html, /公式・メーカー・輸出元の数字/);
  assert.match(html, /信頼できる二次資料（Wikipedia を含む）/);
  assert.match(html, /推定・出どころの分からない数字/);
  assert.ok(!html.includes('複数の出典が一致'));
});

test('見た目：出典と注の押せる範囲は 32px 以上、値の欄ははみ出さない、ナビは右端をぼかす', () => {
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  const rule = (sel) => {
    const i = css.indexOf(`${sel} {`);
    assert.ok(i >= 0, `${sel} の規則が無い`);
    return css.slice(i, css.indexOf('}', i));
  };
  const hit = rule('.src::after, .note > summary::after');
  assert.ok(Number(/height:\s*(\d+)px/.exec(hit)[1]) >= 32);
  assert.ok(Number(/min-width:\s*(\d+)px/.exec(hit)[1]) >= 32);
  assert.match(rule('.kv > dd'), /overflow-wrap:\s*anywhere/);
  assert.match(css, /\.nav \{[^}]*mask-image:\s*linear-gradient/);
});

// XSS：データの文字に HTML を入れても、生のまま出ない
const XSS = '"><img src=x onerror=alert(1)><script>alert(2)</script>';
function poison(node, key = '') {
  if (Array.isArray(node)) return node.map((x) => poison(x, key));
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, poison(v, k)]));
  // 参照（ID・出典の記号）と URL は形が決まっているので変えない（変えると頁が引けない）
  if (typeof node !== 'string') return node;
  if (/^[A-Z]{2}-[a-z]+-/.test(node) || ['id', 'src', 'conflicts_with', 'depicts', 'ship', 'equipment', 'code'].includes(key)) return node;
  if (/^https?:\/\//.test(node)) return `${node}?${XSS}`;
  return node + XSS;
}
test('XSS：データに HTML を入れても、どの頁にも生のまま出ない', () => {
  const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))]));
  const bad = buildDb(poison(raw));
  try {
    const hashes = ['#/', '#/classes', '#/ships', '#/eq', '#/places', '#/units', '#/sources', '#/about', '#/search?q=a',
      ...[...bad.byId.keys()].map(hrefOf), ...bad.sources.map((s) => hrefOf(s.id))];
    for (const h of hashes) {
      const { html } = render(bad, parseHash(h));
      assert.ok(!html.includes('<img src=x') && !html.includes('<script>'), `${h} に生の HTML`);
    }
    // 絞り込みの文字も
    for (const [k, fn] of Object.entries(RESULTS)) assert.ok(!fn(bad, { q: XSS }).includes('<img src=x'), k);
    assert.ok(!render(bad, parseHash(`#/ships?q=${encodeURIComponent(XSS)}`)).html.includes('<img src=x'));
  } finally {
    buildDb(raw); // 出典の記事名を元に戻す
  }
});

test('XSS の試験が効く（esc を外すと拾う）', () => {
  assert.ok(`<span>${'a' + XSS}</span>`.includes('<img src=x'));
  assert.ok(!esc('a' + XSS).includes('<img src=x'));
});

test('公開の工程は check のあと、main への push だけで動き、鍵は工程の env にだけ渡す', () => {
  const wf = readFileSync(join(ROOT, '.github/workflows/check.yml'), 'utf8');
  const deploy = wf.slice(wf.indexOf('\n  deploy:'));
  assert.match(deploy, /\n    needs: check\n/);
  assert.match(deploy, /\n    if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'\n/);
  assert.match(deploy, /PAGES_PROJECT: eastasia-forces/);
  assert.match(deploy, /wrangler@\d+\.\d+\.\d+/);
  // job 全体の env（steps: より前）に鍵が無い
  const jobHead = deploy.slice(0, deploy.indexOf('\n    steps:'));
  assert.ok(!/secrets\./.test(jobHead), 'job 全体の env に鍵がある');
  // 鍵を渡す工程は、有無を見る工程と Cloudflare に触れる工程だけ
  const steps = deploy.split('\n      - ').slice(1);
  const withKeys = steps.filter((s) => s.includes('secrets.')).map((s) => /name: (.+)/.exec(s)?.[1]);
  assert.deepEqual(withKeys, ['鍵の有無', 'Pages のプロジェクトが無ければ作る', '公開']);
  // プロジェクトの有無は名前の完全一致（grep の語の一致は使わない）
  assert.ok(!/grep -qw/.test(deploy));
  assert.match(deploy, /pages\/projects\/\$PAGES_PROJECT/);
  // check は push と pull_request の両方で動く
  assert.match(wf, /on:\n  push:\n    branches: \[main\]\n  pull_request:/);
});

test('/data/* は他から読める（CORS）', () => {
  const h = readFileSync(join(ROOT, 'site/_headers'), 'utf8');
  assert.match(h, /\/data\/\*\n  Access-Control-Allow-Origin: \*/);
});
