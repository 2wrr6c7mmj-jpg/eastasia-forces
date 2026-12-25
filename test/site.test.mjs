// 画面（site/）と公開の出力（scripts/build-site.mjs）の試験。node だけで回す（依存なし）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, readdirSync, statSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { loadData, claimGroups as checkClaimGroups, LIST_FIELDS, NON_SHIPBORNE_LABELS as CHECK_LABELS } from '../scripts/check.mjs';
import { currentValues } from '../site/js/claims.js';
import { parseHash, hashOf, hrefOf, upOf, backAction, routeCountry, countryParams, bookHref, idCountry, onBookOf } from '../site/js/route.js';
import { COUNTRIES, COUNTRY_CODES } from '../site/js/labels.js';
import {
  claimGroups, choiceOptions, renderClaims, rangeCompatible, fmtN, numText, numQual, dateText, dateQual, periodText,
  nonShipborneLabel, NON_SHIPBORNE_LABELS,
} from '../site/js/claims.js';
import { buildDb, DATA_FILES, eqHome, countryScope, eachClaim as eachClaimOf } from '../site/js/db.js';
import { render, RESULTS } from '../site/js/views.js';
import { bookSkeleton, bookBody, shipBody, shipRowHtml, locate, itemHtml, bookOrder, elementId, shipGearClaims, homeClass as homeClassOf } from '../site/js/book.js';
import { FIND_PATHS, baseIndex, ALL_BASES, pathsFor, typeShipCount, countryCounts } from '../site/js/finder.js';
import { classLabel, shipLabel, eqLabel, typeCodeHtml } from '../site/js/names.js';
import { onTipClick, closeTips } from '../site/js/tips.js';
import { photoHtml, galleryHtml, isOldCc, licenseShort, MISSING_TEXT, pageHref, processedText, PROCESSED_SHORT } from '../site/js/media.js';
import { aircraftBody } from '../site/js/aircraft.js';
import { fetchImages, thumbUrl, imgPath, USER_AGENT, IMG_WIDTH, IMG_INDEX, CACHE_INDEX, mediaKey, cacheKey, sniffExt, extMatches, warningLine, failReason, sourceKey, isDirectImageUrl, pdfSource, pdfNeeded, osPdfTools, PDF_URL_RE, isPdfUrl } from '../scripts/fetch-images.mjs';
import { createBackNav } from '../site/js/back.js';
import { SITE_NAME } from '../site/js/config.js';
import { TRACKS_URL } from '../site/js/tracks.js';
import { esc } from '../site/js/html.js';
import { buildSite, parseArgs } from '../scripts/build-site.mjs';
import { resolve as resolvePath } from 'node:path';
import { buildProfiles } from '../scripts/profiles.mjs';
import { buildHolo } from '../scripts/holo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
let dbCache;
function db() {
  if (!dbCache) {
    const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))]));
    // 公開の出力と同じく、側面図の一覧（profiles.json）と立体の一覧（holo.json）も読む
    dbCache = buildDb({ ...raw, profiles: buildProfiles(ROOT).index, holo: buildHolo(ROOT).index });
  }
  return dbCache;
}
/** 頁の HTML。長い頁の飛ぶ先（#/book/<ID>）なら、その行の中身（描いたときの節・開いた行）を返す */
const page = (hash, d = db()) => {
  const route = parseHash(hash);
  const r = render(d, route);
  return r.book && route.id ? { ...r, html: itemHtml(d, route.id, r.country) } : r;
};
/** 絞る画面の #（国の問いは by の次。画面の札と同じ並び） */
const findHash = (country, params) => {
  const { by, ...rest } = params;
  return hashOf('find', null, { by, ...countryParams(country), ...rest });
};
const countOf = (s, needle) => s.split(needle).length - 1;
/** 絞る画面のどの段も（どの国でも、5 つの探し方の、選べる札をすべて） */
function findHashes(d) {
  const out = ['#/find?by=nope'];
  for (const country of COUNTRY_CODES) {
    const f = (params) => findHash(country, params);
    for (const by of ['type', 'class', 'eq', 'hull', 'base', 'unit']) out.push(f({ by }));
    for (const g of bookOrder(d, country)) {
      out.push(f({ by: 'type', type: g.code }));
      for (const c of g.classes) out.push(f({ by: 'type', type: g.code, cls: c.id }), f({ by: 'class', cls: c.id }));
    }
    for (const n of ['1', '10', '101', '5', '9', '99999']) out.push(f({ by: 'hull', n }));
    for (const [th, bases] of baseIndex(d, country)) {
      const thp = th === ALL_BASES ? {} : { th };
      if (th !== ALL_BASES) out.push(f({ by: 'base', th }));
      for (const base of bases.keys()) out.push(f({ by: 'base', ...thp, base }));
    }
    for (const u of d.units.filter((x) => x.country === country)) out.push(f({ by: 'unit', unit: u.id }));
  }
  return out;
}
const c = (v, extra = {}) => ({ v, src: ['S1'], conf: 'medium', ...extra });

// ---- URL の # ----

test('# の読み方：頁・ID・絞り込み', () => {
  assert.deepEqual(parseHash(''), { page: 'home', id: null, params: {} });
  assert.deepEqual(parseHash('#/'), { page: 'home', id: null, params: {} });
  assert.deepEqual(parseHash('#/book'), { page: 'book', id: null, params: {} });
  assert.deepEqual(parseHash('#/book/CN-ship-101'), { page: 'book', id: 'CN-ship-101', params: {} });
  assert.deepEqual(parseHash('#/find?by=type&type=DDG&q='), { page: 'find', id: null, params: { by: 'type', type: 'DDG' } });
  // 前の形は長い頁・絞る画面に読み替える
  assert.deepEqual(parseHash('#/class/CN-cls-055'), { page: 'book', id: 'CN-cls-055', params: {} });
  assert.deepEqual(parseHash('#/ship/CN-ship-101'), { page: 'book', id: 'CN-ship-101', params: {} });
  assert.deepEqual(parseHash('#/eq/CN-eq-HHQ-9'), { page: 'book', id: 'CN-eq-HHQ-9', params: {} });
  assert.deepEqual(parseHash('#/source/WE-055'), { page: 'book', id: 'WE-055', params: {} });
  assert.deepEqual(parseHash('#/eq?kind=radar'), { page: 'book', id: 'part-eq', params: {} }); // 装備編へ
  assert.deepEqual(parseHash('#/eq'), { page: 'book', id: 'part-eq', params: {} });
  assert.deepEqual(parseHash('#/sources'), { page: 'book', id: 'part-src', params: {} }); // 巻末の出典へ
  assert.deepEqual(parseHash('#/ships?class=CN-cls-055'), { page: 'find', id: null, params: { by: 'class', cls: 'CN-cls-055' } });
  assert.deepEqual(parseHash('#/ships?unit=CN-unit-ntn'), { page: 'find', id: null, params: { by: 'unit', unit: 'CN-unit-ntn' } });
  assert.deepEqual(parseHash('#/classes?type=DDG'), { page: 'find', id: null, params: { by: 'type', type: 'DDG' } });
  assert.deepEqual(parseHash('#/ships'), { page: 'book', id: null, params: {} });
  assert.deepEqual(parseHash('#/units'), { page: 'find', id: null, params: { by: 'unit' } });
  assert.deepEqual(parseHash('#/places'), { page: 'find', id: null, params: { by: 'base' } });
});

test('# の読み方：読めない形は notfound', () => {
  assert.equal(parseHash('#/nope').page, 'notfound');
  assert.equal(parseHash('#/class').page, 'notfound'); // ID が要る
  assert.equal(parseHash('#/classes/CN-cls-055').page, 'notfound'); // 一覧に ID は無い
  assert.equal(parseHash('#/ship/%E0%A4%A').page, 'notfound'); // 壊れた符号
});

test('# の組み方は読み方と往復する', () => {
  for (const [p, id, params] of [['book', 'CN-cls-055', {}], ['find', null, { by: 'hull', n: '10' }], ['search', null, { q: '南 昌' }], ['book', 'CN-eq-H-PJ-26', {}], ['home', null, {}]]) {
    const r = parseHash(hashOf(p, id, params));
    assert.deepEqual(r, { page: p, id, params });
  }
  assert.equal(hashOf('find', null, { by: 'type', type: '', q: undefined }), '#/find?by=type');
  assert.equal(hrefOf('CN-cls-055'), '#/book/CN-cls-055');
  assert.equal(hrefOf('CN-ship-539-anqing'), '#/book/CN-ship-539-anqing');
  assert.equal(hrefOf('RU-eq-AK-130'), '#/book/RU-eq-AK-130');
  assert.equal(hrefOf('CN-unit-ntn'), '#/unit/CN-unit-ntn');
  assert.equal(hrefOf('CN-place-qingdao'), '#/place/CN-place-qingdao');
  assert.equal(hrefOf('WE-055'), '#/book/WE-055');
});

test('どの行にも直接の link がある（艦級・個艦・装備）', () => {
  for (const r of [...db().classes, ...db().ships, ...db().equipment]) {
    const home = eqHome(db(), r.id); // 装備は載せる国の頁
    const out = page(hrefOf(r.id, home));
    assert.ok(!out.notfound, `${r.id} の頁が無い`);
    assert.ok(locate(db(), r.id, home), `${r.id} の飛ぶ先が無い`);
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
  assert.match(html, /href="#\/book\/WE-055"( title="[^"]*")?>WE-055</);
  assert.match(html, /href="#\/book\/WZ-055"( title="[^"]*")?>WZ-055</);
  assert.match(html, /class="asof">2026-12-10</);
  assert.match(html, /<details class="note"><summary>注<\/summary><span>甲板 &lt;注&gt;<\/span>/);
});

test('艦載型でない数字の札は目立つ印（chip-ns）', () => {
  const html = renderClaims([c(120, { role: '陸上型' }), c(125, { role: '輸出型 FD-2000' }), c(30, { role: '巡航' })], { fmt });
  assert.equal(countOf(html, 'chip chip-ns'), 2);
});

test('艦級の節・個艦の行：claim の数だけ確度の印がある', () => {
  const claimsIn = (node) => {
    if (Array.isArray(node)) return node.reduce((a, x) => a + claimsIn(x), 0);
    if (node && typeof node === 'object') return 'v' in node && Array.isArray(node.src) ? 1 : Object.values(node).reduce((a, x) => a + claimsIn(x), 0);
    return 0;
  };
  for (const r of [...db().classes, ...db().ships]) {
    const html = page(hrefOf(r.id)).html.replace(/<dl class="facts-l">[\s\S]*?<\/dl>/, ''); // 要点の札は諸元・武装の値の写しなので除く
    // 写真の確度の印は除く（個艦の行には写真を出さない）
    const photos = /-ship-/.test(r.id) ? 0 : (db().mediaFor.get(r.id) ?? []).length;
    // 個艦の行：ピンインは出さず、艦級の兵装・装備（武装・搭載機器・搭載機）を添える
    const expected = /-ship-/.test(r.id) ? claimsIn(r) - (r.name_pinyin?.length ?? 0) + claimsIn(shipGearClaims(db().byId.get(homeClassOf(r)))) : claimsIn(r);
    assert.equal(countOf(html, 'class="cf cf-') - photos, expected, r.id);
  }
});

test('装備の頁：陸上型の札の値に印。射程の前提なしを出す', () => {
  const html = page('#/eq/CN-eq-HHQ-9').html;
  assert.match(html, /chip chip-ns">陸上型</);
  assert.match(html, /前提なし/);
  assert.match(html, /split-badge/); // 陸上型の射程 120（WE）と 125（WZ）
});

test('艦級の節：派生・建造所・武装の装備への link・個艦の行', () => {
  const html = page('#/book/CN-cls-055').html;
  assert.match(html, /href="#\/book\/CN-eq-HHQ-9"/);
  assert.match(html, /href="#\/place\/CN-place-jiangnan-shipyard"/);
  assert.match(html, /<details class="bk-ship" id="CN-ship-101">/);
  assert.match(html, /href="#\/book\/CN-ship-101"/);
  assert.match(page('#/book/CN-cls-052DL').html, /派生の元/);
});

test('個艦の頁：艦番号の履歴と接頭辞、旧名', () => {
  const html = page('#/book/CN-ship-884').html;
  assert.match(html, /南運952/);
  assert.match(html, /2002-08 まで/);
  assert.match(html, /chip">旧名</);
});

test('どの頁も描け、未定義の値が漏れない（長い頁は骨組みとどの節・行の中身も）', () => {
  const d = db();
  const hashes = ['#/', '#/book', '#/about', '#/guide', '#/search?q=055', ...findHashes(d),
    ...[...d.byId.keys()].map(hrefOf), ...d.sources.map((s) => hrefOf(s.id))];
  for (const h of hashes) {
    const { html, title } = page(h);
    assert.equal(typeof html, 'string', h);
    assert.ok(!/undefined|\[object Object\]|NaN/.test(html), `${h} に未定義の値`);
    assert.ok(!/\sstyle=/.test(html), `${h} にインラインの style（CSP で止まる）`);
    assert.ok(typeof title === 'string', h);
  }
});

test('文字の検索（小さく残す）：艦級・個艦・装備を名前・読み・艦番号・別名で探し、長い頁へ飛ぶ', () => {
  const d = db();
  const r = (q) => RESULTS.search(d, { q });
  assert.match(r('renhai'), /href="#\/book\/CN-cls-055"/);
  assert.match(r('レンハイ'), /href="#\/book\/CN-cls-055"/);
  assert.match(r('101'), /href="#\/book\/CN-ship-101"/);
  assert.match(r('ナンチャン'), /href="#\/book\/CN-ship-101"/);
  assert.match(r('FD-2000'), /href="#\/book\/CN-eq-HHQ-9"/);
  assert.match(r('インジー'), /href="#\/book\/CN-eq-YJ-82"/);
});

// ---- 戻るボタン ----

test('戻る：履歴が無ければ 1 つ上の画面。絞る画面は最後の条件を外した画面、長い頁などは最初の画面。最初の画面では出さない', () => {
  const up = (h) => upOf(parseHash(h));
  // 長い頁（どこへ飛んだ後でも）は最初の画面（条件の画面）へ
  for (const h of ['#/book', '#/book/CN-cls-055', '#/book/CN-ship-101', '#/class/CN-cls-055', '#/about', '#/guide', '#/search', '#/nope', '#/find?by=type']) assert.equal(up(h), '#/', h);
  // 絞る画面は最後の条件を外した画面へ
  assert.equal(up('#/find?by=type&type=DDG&cls=CN-cls-055'), '#/find?by=type&type=DDG');
  assert.equal(up('#/find?by=type&type=DDG'), '#/find?by=type');
  assert.equal(up('#/find?by=base&th=CN-unit-ntn&base=CN-place-qingdao'), '#/find?by=base&th=CN-unit-ntn');
  assert.equal(up('#/find?by=hull&n=10'), '#/find?by=hull');
  assert.equal(up('#/place/CN-place-x'), '#/find?by=base');
  assert.equal(up('#/unit/CN-unit-x'), '#/find?by=unit&unit=CN-unit-x');
  assert.equal(up('#/'), null);
  assert.equal(up(''), null);
  // data のどの頁でも、行き先は読める頁
  const d = db();
  for (const id of d.byId.keys()) {
    const u = up(hrefOf(id));
    assert.notEqual(parseHash(u).page, 'notfound', `${id} → ${u}`);
  }
});

test('戻る：このサイトの中で進んだ履歴があればブラウザの履歴を戻り、無ければ 1 つ上へ', () => {
  const r = parseHash('#/book/CN-ship-101');
  assert.deepEqual(backAction(2, r), { kind: 'history' });
  assert.deepEqual(backAction(1, r), { kind: 'history' });
  assert.deepEqual(backAction(0, r), { kind: 'href', href: '#/' });
  assert.deepEqual(backAction(undefined, r), { kind: 'href', href: '#/' }); // 直接開いた
  assert.deepEqual(backAction(null, parseHash('#/about')), { kind: 'href', href: '#/' });
  assert.equal(backAction(0, parseHash('#/')), null);
  // 画面の側：押すと history.back()、絞り込みは履歴の state を消さない
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  assert.match(readFileSync(join(ROOT, 'site/js/back.js'), 'utf8'), /history\.back\(\)/);
  assert.match(app, /createBackNav\(window\)/);
  assert.ok(!/replaceState\(null/.test(app), '絞り込みが履歴の state（進んだ数）を消す');
});

// history と location を真似る（# の変化で hashchange を同期で呼ぶ）
function fakeWindow(startHash) {
  const entries = [{ hash: startHash, state: null }];
  let i = 0;
  const w = { left: false, onhash: () => {} };
  const fire = () => w.onhash();
  w.history = {
    get state() { return entries[i].state; },
    get length() { return entries.length; },
    replaceState(state) { entries[i].state = state; },
    back() {
      if (i === 0) { w.left = true; return; }
      i--;
      fire();
    },
  };
  w.location = {
    get hash() { return entries[i].hash; },
    set hash(h) { entries.splice(i + 1); entries.push({ hash: h, state: null }); i++; fire(); },
    replace(h) { const same = entries[i].hash === h; entries[i] = { hash: h, state: null }; if (!same) fire(); },
  };
  return w;
}
function navOn(startHash) {
  const w = fakeWindow(startHash);
  const nav = createBackNav(w);
  w.onhash = () => nav.onHashChange();
  nav.boot();
  // 押す：既定の動きを止めなければ href（1 つ上）へ進む
  const press = () => {
    const stopped = nav.onClick();
    if (!stopped) { const up = upOf(parseHash(w.location.hash)); if (up) w.location.hash = up; }
  };
  return { w, nav, press };
}

test('戻る：直接開いた頁で押し続けると、条件を 1 つずつ外して最初の画面へ上がり、行き来しない', () => {
  const { w, nav, press } = navOn('#/find?by=type&type=DDG&cls=CN-cls-055');
  assert.equal(nav.depth(), 0);
  press();
  assert.equal(w.location.hash, '#/find?by=type&type=DDG');
  assert.equal(nav.depth(), 0);
  assert.equal(w.history.length, 1, '上へ移るとき履歴に積んだ');
  press();
  assert.equal(w.location.hash, '#/find?by=type');
  press();
  assert.equal(w.location.hash, '#/');
  assert.equal(w.history.length, 1);
  press(); // 最初の頁では何もしない
  assert.equal(w.location.hash, '#/');
  assert.equal(w.left, false);
});

test('戻る：飛んだ先から、直前の絞り込みの画面へ戻る。尽きたら 1 つ上へ', () => {
  const { w, nav, press } = navOn('#/');
  w.location.hash = '#/find?by=type';
  w.location.hash = '#/find?by=type&type=DDG';
  w.location.hash = '#/find?by=type&type=DDG&cls=CN-cls-055';
  w.location.hash = '#/book/CN-ship-101';
  assert.equal(nav.depth(), 4);
  press();
  assert.equal(w.location.hash, '#/find?by=type&type=DDG&cls=CN-cls-055', '直前の絞り込みの状態に戻らない');
  press();
  assert.equal(w.location.hash, '#/find?by=type&type=DDG');
  press();
  press();
  assert.equal(w.location.hash, '#/');
  assert.equal(w.left, false, 'サイトの外へ戻った');
  // 長い頁の中で # の印を辿った後も、戻るたびに 1 つ前の場所へ。尽きたら最初の画面
  const t = navOn('#/book/CN-cls-055');
  t.w.location.hash = '#/book/CN-ship-101';
  assert.equal(t.nav.depth(), 1);
  t.press();
  assert.equal(t.w.location.hash, '#/book/CN-cls-055');
  t.press();
  assert.equal(t.w.location.hash, '#/');
  assert.equal(t.w.left, false);
  // 検索の文字（replaceState で state を保つ）の後も深さは残る
  const u = navOn('#/');
  u.w.location.hash = '#/search';
  u.w.history.replaceState(u.w.history.state, '', '#/search?q=x');
  assert.equal(u.nav.depth(), 1);
});

test('戻る：PC はヘッダーの左上、スマホは画面の下の帯の左に置き、押せる大きさは 32px 以上', () => {
  const index = readFileSync(join(ROOT, 'site/index.html'), 'utf8');
  const header = /<header class="top">([\s\S]*?)<\/header>/.exec(index)[1];
  const tags = [...header.matchAll(/<a class="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(tags, ['tback', 'brand', 'tsite', 'tsite', 'tsite', 'tsearch']);
  assert.match(header, /<a class="tback"[^>]*aria-label="戻る"[^>]*hidden>/);
  assert.match(header, /戻る<\/span><\/a>/);
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  const rule = /\.tback \{([^}]+)\}/.exec(css)[1];
  const px = (name) => Number(new RegExp(`(?:^|;)\\s*${name}:\\s*(\\d+)px`).exec(rule)?.[1] ?? 0);
  assert.ok(px('height') >= 32, `高さ ${px('height')}px`);
  assert.ok(px('min-width') >= 32, `幅 ${px('min-width')}px`);
  assert.match(css, /\.tback\[hidden\] \{ display: none; \}/); // display の指定で hidden が効かなくならない
  assert.match(/\.brand \{([^}]+)\}/.exec(css)[1], /margin-right: auto;/); // 関連サイト・検索が右に寄る
  // スマホ：上の帯の戻るは隠し、下の帯に出す（44px 以上）
  assert.match(css, /@media \(max-width: 719px\) \{ \.top \{[^}]*\} \.brand \{[^}]*\} \.top \.tback \{ display: none; \} \}/);
  assert.ok(Number(/\.bar > \* \{[^}]*min-height: (\d+)px/.exec(css)[1]) >= 44);
  for (const book of [true, false]) assert.match(barHtml({ book, up: '#/' }), /^<a class="bar-back" href="#\/">[\s\S]*?<span>戻る<\/span><\/a>/);
  assert.match(index, /<nav class="bar" aria-label="移動" hidden><\/nav>/);
});

// ---- 写真 ----

test('写真：どの写真にも credit・利用条件の link・元の頁・確度と根拠', () => {
  for (const m of db().media) {
    const html = photoHtml(m);
    assert.ok(html.includes(esc(m.credit)), `${m.id} の credit が無い`);
    assert.ok(html.includes(`href="${esc(m.license.url)}"`), `${m.id} の利用条件の link が無い`);
    assert.ok(html.includes(`>${esc(m.license.name)}<`), `${m.id} の利用条件の名前が無い`);
    assert.ok(html.includes(`href="${esc(pageHref(m))}"`), `${m.id} の元の頁が無い`);
    assert.ok(html.includes(esc(m.basis)), `${m.id} の根拠が無い`);
    assert.match(html, new RegExp(`cf cf-${m.conf}`));
    assert.ok(!/object-fit:\s*cover/.test(html));
    if (isOldCc(m.license.code)) assert.ok(html.includes(`題：${esc(m.commons_file)}`), `${m.id} の題が無い`);
  }
});

test('写真：頁に出る写真はどれも credit 付き', () => {
  const d = db();
  for (const [id, list] of d.mediaFor) {
    if (!d.byId.has(id) || /-ship-/.test(id)) continue; // 個艦の行には写真を出さない
    const html = /-ac-/.test(id) ? aircraftBody(d, id) : page(hrefOf(id)).html;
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
  assert.equal(thumbUrl(m), `https://upload.wikimedia.org/wikipedia/commons/thumb/f/f1/CNS_Zhanjiang_LIMA_2023.jpg/${IMG_WIDTH}px-CNS_Zhanjiang_LIMA_2023.jpg`);
  assert.equal(thumbUrl({ ...m, width: 300 }, 330), m.image_url); // 元が小さければ元の URL
  assert.equal(thumbUrl({ image_url: 'https://example.com/a.jpg' }), null);
  assert.ok([250, 330, 500, 960, 1280].includes(IMG_WIDTH), 'Wikimedia の標準の幅');
  for (const x of db().media) {
    // PDF の中の写真は縮小の URL を持たず、いつも JPEG で置く
    if (x.pdf_image) assert.equal(thumbUrl(x), null, x.id);
    else if (isDirectImageUrl(x.image_url)) assert.equal(thumbUrl(x), x.image_url, x.id);
    else assert.ok(thumbUrl(x)?.startsWith('https://upload.wikimedia.org/'), x.id);
    assert.match(imgPath(x), new RegExp(`^img/${x.id}\\.[0-9a-f]{8}\\.${/\.png$/i.test(x.image_url ?? '') ? 'png' : 'jpg'}$`), x.id);
  }
});

test('写真：画像はこのサイトの img/ を読み、押すと Commons の頁を開く', () => {
  for (const m of db().media) {
    const html = photoHtml(m, { src: imgPath(m) });
    assert.ok(html.includes(`<img src="${esc(imgPath(m))}"`), m.id);
    assert.ok(html.includes(`<a class="ph" href="${esc(pageHref(m))}"`), m.id);
    assert.ok(!/<img src="https?:/.test(html), `${m.id} が外部の画像を読む`);
    assert.ok(!html.includes(MISSING_TEXT));
  }
  // 外部の URL を渡しても画像にしない
  const m = db().media[0];
  const ext = photoHtml(m, { src: m.image_url });
  assert.ok(!ext.includes('<img'));
  assert.ok(ext.includes(MISSING_TEXT));
});

test('写真：取り込めなかった写真は画像を出さず「写真を読み込めません」。credit と元の頁は残す', () => {
  const d = db();
  const [ok, ng] = d.media;
  const html = galleryHtml([ok, ng], new Map([[ok.id, imgPath(ok)]]));
  assert.equal(countOf(html, '<img '), 1);
  assert.equal(countOf(html, MISSING_TEXT), 1);
  const ngHtml = photoHtml(ng);
  assert.ok(ngHtml.includes(MISSING_TEXT));
  assert.ok(!ngHtml.includes('<img'));
  assert.ok(ngHtml.includes(esc(ng.credit)));
  assert.ok(ngHtml.includes(`href="${esc(ng.page_url)}"`));
  assert.ok(ngHtml.includes(`href="${esc(ng.license.url)}"`));
  // 一覧が無い（手元の組み立て）頁でも描け、写真の数だけ「読み込めません」
  const [id, list] = [...d.mediaFor].find(([k]) => d.byId.has(k));
  const page0 = page(hrefOf(id), d).html;
  assert.equal(countOf(page0, MISSING_TEXT), list.length);
  const d2 = buildDb({ ...Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))])), imgFiles: Object.fromEntries(list.map((m) => [m.id, imgPath(m)])) });
  const page1 = page(hrefOf(id), d2).html;
  assert.equal(countOf(page1, MISSING_TEXT), 0);
  assert.equal(countOf(page1, '<img '), list.length);
});

// ---- 写真の取り込み（ネットワークを使わない。取り込む関数を差し替える） ----

// 画像の中身は JPEG の印（FF D8 FF）の後に文字を続けたもの。raw を渡せば印を付けない
const JPEG = Buffer.from([0xff, 0xd8, 0xff]);
const fakeRes = (status, { type = 'image/jpeg', body = 'JPEGDATA', raw = null, headers = {} } = {}) => ({
  status,
  ok: status >= 200 && status < 300,
  headers: new Headers({ 'content-type': type, ...headers }),
  arrayBuffer: async () => {
    const b = raw ?? Buffer.concat([JPEG, Buffer.from(body)]);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  },
});
const bodyOf = (p) => readFileSync(p).subarray(3).toString();
const sampleMedia = (n) => db().media.filter((m) => !m.pdf_image).slice(0, n);
// PDF の中の写真の試験：道具を差し替える（OS の道具を使わない）。取り出した画像は「頁/番号」を中身に持つ JPEG の印つきの文字
const PDF_BODY = Buffer.from('%PDF-1.4 fake');
const pdfRes = (status = 200, body = PDF_BODY) => fakeRes(status, { type: 'application/pdf', raw: body });
const fakePdfTools = ({ available = true, sizes = {}, sizeFn = null, log = [] } = {}) => ({
  log,
  last: null,
  available: () => available,
  extract(pdf, page, index, dir) {
    log.push(['extract', readFileSync(pdf).toString(), page, index]);
    this.last = { pdf: readFileSync(pdf).toString(), page, index };
    if (index > 9) return null;
    const p = join(dir, `x-00${index - 1}.jpg`);
    writeFileSync(p, Buffer.concat([JPEG, Buffer.from(`${page}/${index}`)]));
    return p;
  },
  size(file) {
    const key = readFileSync(file).subarray(3).toString();
    if (file.endsWith('out.jpg')) return this.outSize;
    const got = sizeFn?.(this.last) ?? sizes[key] ?? { width: 900, height: 300 };
    this.rawSize = { width: got.width, height: got.height };
    return this.rawSize;
  },
  shrink(file, out, { crop, width }) {
    log.push(['shrink', crop, width]);
    // 本物の道具と同じ大きさを返す（切り出した範囲か全体を、幅 width までに縮める）
    const from = crop ? { width: crop.w, height: crop.h } : this.rawSize;
    this.outSize = from.width > width ? { width, height: Math.round((from.height * width) / from.width) } : from;
    writeFileSync(out, Buffer.concat([JPEG, Buffer.from(`PDFIMG:${readFileSync(file).subarray(3)}:${crop ? [crop.x, crop.y, crop.w, crop.h].join(',') : 'full'}:${width}`)]));
  },
});
const pdfRow = (id, over = {}, pdf = {}) => ({
  id,
  origin_url: 'https://www.mod.go.jp/js/pdf/2026/p20261201_01.pdf',
  page_url: 'https://www.mod.go.jp/js/pdf/2026/p20261201_01.pdf',
  width: 900,
  height: 300,
  author: '防衛省統合幕僚監部',
  pdf_image: { page: 2, index: 1, released: '2026-12-01', ...pdf },
  ...over,
});

test('取り込み：成功した写真を img/<ID>.<拡張子> に書き、1 枚ずつ間を空ける', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  try {
    const calls = [];
    const sleeps = [];
    let inFlight = 0;
    const fetchFn = async (url, opt) => {
      inFlight++;
      assert.equal(inFlight, 1, '同時に 2 枚以上取っている');
      calls.push({ url, ua: opt.headers['User-Agent'] });
      await new Promise((r) => setTimeout(r, 1));
      inFlight--;
      return fakeRes(200);
    };
    const media = sampleMedia(3);
    const r = await fetchImages(media, out, { fetchFn, sleep: async (ms) => sleeps.push(ms), delayMs: 1000 });
    assert.deepEqual(r.failed, []);
    assert.equal(calls.length, 3);
    assert.deepEqual(calls.map((c) => c.url), media.map((m) => thumbUrl(m)));
    assert.deepEqual(sleeps, [1000, 1000]); // 2 枚目から間を空ける
    for (const m of media) {
      assert.equal(r.files[m.id], imgPath(m));
      assert.equal(bodyOf(join(out, imgPath(m))), 'JPEGDATA');
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('取り込み：404 は取り直さず、ID と HTTP の番号を返す', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  try {
    const [a, b] = sampleMedia(2);
    let n = 0;
    const fetchFn = async (url) => {
      n++;
      return url === thumbUrl(a) ? fakeRes(404, { type: 'text/html' }) : fakeRes(200);
    };
    const r = await fetchImages([a, b], out, { fetchFn, sleep: async () => {} });
    assert.equal(n, 2);
    assert.deepEqual(r.failed, [{ id: a.id, status: 404 }]);
    assert.deepEqual(Object.keys(r.files), [b.id]);
    assert.ok(!existsSync(join(out, imgPath(a))));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('取り込み：429 は待って取り直す（Retry-After に従う）。取り直しても 429 なら諦める', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  try {
    const [a, b] = sampleMedia(2);
    const seq = { [thumbUrl(a)]: [429, 429, 200], [thumbUrl(b)]: [429, 429, 429, 429, 429] };
    const sleeps = [];
    const fetchFn = async (url) => fakeRes(seq[url].shift(), { headers: { 'retry-after': '7' } });
    const r = await fetchImages([a, b], out, { fetchFn, sleep: async (ms) => sleeps.push(ms), delayMs: 1000, retries: 3 });
    assert.deepEqual(Object.keys(r.files), [a.id]);
    assert.deepEqual(r.failed, [{ id: b.id, status: 429 }]);
    assert.equal(seq[thumbUrl(b)].length, 1); // 1 回 + 取り直し 3 回
    assert.ok(sleeps.filter((ms) => ms === 7000).length >= 5, '429 の後に Retry-After だけ待つ');
    // Retry-After が無ければ既定の待ち
    const c = sampleMedia(3)[2];
    const seq2 = [429, 200];
    const sleeps2 = [];
    const r2 = await fetchImages([c], out, { fetchFn: async () => ({ ...fakeRes(seq2.shift()), headers: new Headers({ 'content-type': 'image/jpeg' }) }), sleep: async (ms) => sleeps2.push(ms), retryWaitMs: 5000 });
    assert.deepEqual(r2.failed, []);
    assert.ok(sleeps2.includes(5000));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('取り込み：画像でない返事・通信の失敗も取り込めない写真にする', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  try {
    const [a, b] = sampleMedia(2);
    const fetchFn = async (url) => {
      if (url === thumbUrl(a)) return fakeRes(200, { type: 'text/html', body: '<html>' });
      throw new Error('ECONNRESET');
    };
    const r = await fetchImages([a, b], out, { fetchFn, sleep: async () => {} });
    assert.deepEqual(r.files, {});
    assert.deepEqual(r.failed.map((f) => f.id), [a.id, b.id]);
    assert.match(String(r.failed[0].status), /^200 text\/html/);
    assert.equal(r.failed[1].status, 'network');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('取り込み：全体の持ち時間を過ぎたら、残りの写真は取らずに time で返す', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  try {
    const media = sampleMedia(4);
    let t = 0;
    let n = 0;
    const fetchFn = async () => { n++; t += 400; return fakeRes(200); };
    const r = await fetchImages(media, out, { fetchFn, sleep: async () => {}, now: () => t, budgetMs: 700 });
    assert.equal(n, 2);
    assert.deepEqual(Object.keys(r.files), media.slice(0, 2).map((m) => m.id));
    assert.deepEqual(r.failed, media.slice(2).map((m) => ({ id: m.id, status: 'time' })));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('取り込み：キャッシュにある写真（同じ ID・同じ URL）は取らず、足りない分だけ取る', async () => {
  const out1 = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  const out2 = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  const cacheDir = join(mkdtempSync(join(tmpdir(), 'eaf-cache-')), 'c');
  try {
    const [a, b, c] = sampleMedia(3);
    // 1 回目：a は取れ、b は 429 で取れない
    const f1 = async (url) => (url === thumbUrl(b) ? fakeRes(404) : fakeRes(200, { body: `IMG:${url}` }));
    const r1 = await fetchImages([a, b], out1, { fetchFn: f1, sleep: async () => {}, cacheDir });
    assert.deepEqual(Object.keys(r1.files), [a.id]);
    assert.deepEqual(r1.cached, []);
    const idx = JSON.parse(readFileSync(join(cacheDir, CACHE_INDEX), 'utf8'));
    assert.deepEqual(idx, { [a.id]: { url: thumbUrl(a), file: imgPath(a).slice(4) } });
    // キャッシュの画像が壊れていれば（中身が拡張子と合わない）使わず取り直す……は下の試験
    // 2 回目：a はキャッシュから。取りに行くのは b と c だけ
    const asked = [];
    const f2 = async (url) => { asked.push(url); return fakeRes(200, { body: `IMG:${url}` }); };
    const r2 = await fetchImages([a, b, c], out2, { fetchFn: f2, sleep: async () => {}, cacheDir });
    assert.deepEqual(asked, [thumbUrl(b), thumbUrl(c)]);
    assert.deepEqual(r2.cached, [a.id]);
    assert.deepEqual(r2.failed, []);
    for (const m of [a, b, c]) assert.equal(bodyOf(join(out2, imgPath(m))), `IMG:${thumbUrl(m)}`, m.id);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(cacheDir, CACHE_INDEX), 'utf8'))).sort(), [a.id, b.id, c.id].sort());
  } finally {
    for (const d of [out1, out2, dirname(cacheDir)]) rmSync(d, { recursive: true, force: true });
  }
});

test('取り込み：URL が変わった写真はキャッシュがあっても取り直し、今の media.json に無い写真は出力にもキャッシュにも残さない', async () => {
  const out1 = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  const out2 = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  const cacheDir = join(mkdtempSync(join(tmpdir(), 'eaf-cache-')), 'c');
  try {
    const [a, b, gone] = sampleMedia(3);
    const ok = async (url) => fakeRes(200, { body: `IMG:${url}` });
    await fetchImages([a, b, gone], out1, { fetchFn: ok, sleep: async () => {}, cacheDir });
    const key1 = cacheKey(cacheDir);
    // a の画像の URL が変わり、gone は media.json から消えた
    const a2 = { ...a, image_url: a.image_url.replace(/\/([^/]+)$/, '/Changed_$1') };
    assert.notEqual(thumbUrl(a2), thumbUrl(a));
    const asked = [];
    const r = await fetchImages([a2, b], out2, { fetchFn: async (url) => { asked.push(url); return ok(url); }, sleep: async () => {}, cacheDir });
    assert.deepEqual(asked, [thumbUrl(a2)]);
    assert.deepEqual(r.cached, [b.id]);
    assert.equal(bodyOf(join(out2, imgPath(a2))), `IMG:${thumbUrl(a2)}`);
    assert.ok(!existsSync(join(out2, imgPath(gone))), '消えた写真が出力にある');
    assert.ok(!existsSync(join(cacheDir, imgPath(gone).slice(4))), '消えた写真がキャッシュに残る');
    const idx = JSON.parse(readFileSync(join(cacheDir, CACHE_INDEX), 'utf8'));
    assert.deepEqual(Object.keys(idx).sort(), [a.id, b.id].sort());
    assert.equal(idx[a.id].url, thumbUrl(a2));
    assert.notEqual(cacheKey(cacheDir), key1); // 中身が変われば保存の鍵も変わる
    // 幅が変われば URL が変わるので取り直す
    const asked2 = [];
    await fetchImages([b], out2, { fetchFn: async (url) => { asked2.push(url); return ok(url); }, sleep: async () => {}, cacheDir, width: 330 });
    assert.deepEqual(asked2, [thumbUrl(b, 330)]);
  } finally {
    for (const d of [out1, out2, dirname(cacheDir)]) rmSync(d, { recursive: true, force: true });
  }
});

test('取り込み：キャッシュの鍵は写真の ID・画像の URL・幅で決まる', () => {
  const media = sampleMedia(3);
  assert.equal(mediaKey(media), mediaKey(structuredClone(media)));
  assert.equal(mediaKey(media), mediaKey(media.map((m) => ({ ...m, caption: 'ちがう説明', note: 'x' })))); // 関わらない項目は鍵を変えない
  assert.notEqual(mediaKey(media), mediaKey([{ ...media[0], image_url: media[0].image_url.replace('.jpg', '_2.jpg') }, ...media.slice(1)]));
  assert.notEqual(mediaKey(media), mediaKey(media, 330));
  assert.notEqual(mediaKey(media), mediaKey(media.slice(1)));
  assert.equal(cacheKey(join(tmpdir(), 'eaf-no-such-cache')), 'empty');
});

test('取り込み：429 で諦めたら以後の間を Retry-After 以上に広げ、続くなら残りを打ち切って stop で返す', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  try {
    const media = sampleMedia(5);
    const [a, b, c, d, e] = media;
    // a は 429 で諦め、b は取れ、c・d は 429 で諦め、e は取りに行かない
    const plan = { [thumbUrl(a)]: 429, [thumbUrl(b)]: 200, [thumbUrl(c)]: 429, [thumbUrl(d)]: 429, [thumbUrl(e)]: 200 };
    const log = [];
    const fetchFn = async (url) => { log.push(['get', url]); return fakeRes(plan[url], { headers: { 'retry-after': '9' } }); };
    const sleep = async (ms) => log.push(['sleep', ms]);
    const r = await fetchImages(media, out, { fetchFn, sleep, delayMs: 1000, retries: 1, stopAfter429: 2 });
    assert.deepEqual(Object.keys(r.files), [b.id]);
    assert.deepEqual(r.failed, [{ id: a.id, status: 429 }, { id: c.id, status: 429 }, { id: d.id, status: 429 }, { id: e.id, status: 'stop' }]);
    assert.ok(!log.some(([k, u]) => k === 'get' && u === thumbUrl(e)), '打ち切った後も取りに行った');
    // a で諦めた後、b の前の間は 9 秒以上（1 秒に戻らない）
    const iB = log.findIndex(([k, u]) => k === 'get' && u === thumbUrl(b));
    assert.deepEqual(log[iB - 1], ['sleep', 9000]);
    // 取れた写真をはさむと、429 で諦めた数は数え直す（b の後の c は 1 枚目、d で 2 枚目）
    assert.ok(log.some(([k, u]) => k === 'get' && u === thumbUrl(d)));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('取り込み：中身の先頭のバイト（JPEG・PNG・GIF・WebP の印）が拡張子と合わなければ取り込まない', async () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const gif = Buffer.from('GIF89a\0\0\0\0\0\0');
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')]);
  const jpg = Buffer.concat([JPEG, Buffer.alloc(9)]);
  assert.equal(sniffExt(jpg), 'jpg');
  assert.equal(sniffExt(png), 'png');
  assert.equal(sniffExt(gif), 'gif');
  assert.equal(sniffExt(webp), 'webp');
  assert.equal(sniffExt(Buffer.from('<html><body>')), null);
  assert.equal(sniffExt(Buffer.alloc(0)), null);
  assert.ok(extMatches('img/x.12345678.jpg', jpg));
  assert.ok(!extMatches('img/x.12345678.jpg', png));
  assert.ok(!extMatches('img/x.12345678.png', jpg));
  const out = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  const cacheDir = join(mkdtempSync(join(tmpdir(), 'eaf-cache-')), 'c');
  try {
    const [a, b] = sampleMedia(2); // どちらも jpg
    const fetchFn = async (url) => (url === thumbUrl(a) ? fakeRes(200, { raw: png }) : fakeRes(200, { raw: Buffer.from('<html>error</html>') }));
    const r = await fetchImages([a, b], out, { fetchFn, sleep: async () => {} });
    assert.deepEqual(r.files, {});
    assert.match(String(r.failed[0].status), /^200 中身が jpg でない：png$/);
    assert.match(String(r.failed[1].status), /^200 中身が jpg でない：不明$/);
    // キャッシュの画像が壊れていれば使わず取り直す
    await fetchImages([a], out, { fetchFn: async () => fakeRes(200), sleep: async () => {}, cacheDir });
    writeFileSync(join(cacheDir, imgPath(a).slice(4)), '<html>');
    const asked = [];
    const r2 = await fetchImages([a], out, { fetchFn: async (u) => { asked.push(u); return fakeRes(200); }, sleep: async () => {}, cacheDir });
    assert.deepEqual(asked, [thumbUrl(a)]);
    assert.deepEqual(r2.cached, []);
  } finally {
    rmSync(out, { recursive: true, force: true });
    rmSync(dirname(cacheDir), { recursive: true, force: true });
  }
});

test('取り込み：取り込めなかった写真の注釈の書式', () => {
  assert.equal(warningLine({ id: 'CN-img-cls-052D-1', status: 404 }), '::warning::写真を取り込めない：CN-img-cls-052D-1（HTTP 404）');
  assert.equal(warningLine({ id: 'CN-img-cls-052D-1', status: 429 }), '::warning::写真を取り込めない：CN-img-cls-052D-1（HTTP 429）');
  assert.equal(warningLine({ id: 'X', status: '200 text/html' }), '::warning::写真を取り込めない：X（HTTP 200 text/html）');
  assert.equal(failReason('network'), '通信の失敗');
  assert.equal(failReason('time'), '持ち時間切れ');
  assert.equal(failReason('stop'), '429 が続き打ち切り');
  for (const st of [404, 'network', 'time', 'stop', 'URL', '200 中身が jpg でない：png']) {
    assert.match(warningLine({ id: 'CN-img-x-1', status: st }), /^::warning::写真を取り込めない：CN-img-x-1（[^）\n]+）$/);
  }
  // 組み立ての台本はこの書式で出す
  assert.match(readFileSync(join(ROOT, 'scripts/build-site.mjs'), 'utf8'), /console\.log\(warningLine\(f\)\)/);
});

test('取り込み：名乗り（User-Agent）はサイトの URL だけで、身元・連絡先を入れない', async () => {
  assert.equal(USER_AGENT, 'eastasia-forces-build/1.0 (+https://eastasia-forces.pages.dev/)');
  assert.ok(!/@|mailto:|github|gmail|twitter|x\.com/i.test(USER_AGENT));
  assert.equal(INTERNAL_RE.exec(USER_AGENT), null);
  const urls = USER_AGENT.match(/https?:\/\/[^\s)]+/g);
  assert.deepEqual(urls, ['https://eastasia-forces.pages.dev/']);
  // 実際に送る名乗りも同じ
  const out = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  try {
    const uas = new Set();
    await fetchImages(sampleMedia(2), out, { fetchFn: async (u, o) => { uas.add(o.headers['User-Agent']); return fakeRes(200); }, sleep: async () => {} });
    assert.deepEqual([...uas], [USER_AGENT]);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('PDF の写真：取りに行く先は統幕の発表の PDF だけ。鍵とファイル名は PDF・頁・番号・大きさ・切り出し・幅で決まる', () => {
  const a = pdfRow('CN-img-x-1');
  assert.deepEqual(pdfSource(a), { url: a.origin_url, page: 2, index: 1, crop: null, width: 900, height: 300 });
  assert.equal(pdfSource({ id: 'x', image_url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/A.jpg' }), null);
  assert.match(imgPath(a), /^img\/CN-img-x-1\.[0-9a-f]{8}\.jpg$/);
  for (const url of ['http://www.mod.go.jp/js/pdf/2026/p.pdf', 'https://www.mod.go.jp/msdf/p.pdf', 'https://www.mod.go.jp.example.net/js/p.pdf', 'https://www.example.org/press/p.pdf', 'https://www.mod.go.jp/js/pdf/p.pdf?x=1', 'https://www.mod.go.jp/js/pdf/p.html']) {
    assert.ok(!PDF_URL_RE.test(url), url);
    assert.ok(!isPdfUrl(url), url);
    assert.deepEqual(pdfSource(pdfRow('CN-img-x-1', { origin_url: url })), { bad: true }, url);
    assert.equal(imgPath(pdfRow('CN-img-x-1', { origin_url: url })), null, url);
  }
  // 道筋をさかのぼる書き方は、形（文字の種類）が合っていても弾く：取得が統幕の置き場（/js/）の外へ行かない
  for (const url of ['https://www.mod.go.jp/js/../j/press/p20150610_04.pdf', 'https://www.mod.go.jp/js/pdf/../../j/press/p.pdf', 'https://www.mod.go.jp/js//pdf/p.pdf', 'https://www.mod.go.jp//js/pdf/p.pdf', 'https://www.mod.go.jp/js/./pdf/p.pdf', 'https://www.mod.go.jp/js/pdf/..pdf/../p.pdf', 'https://www.mod.go.jp/js/%2e%2e/j/p.pdf', 'https://www.mod.go.jp/js/..%2Fj/p.pdf', 'https://www.mod.go.jp/js/pdf/p.pdf#x', 'https://www.mod.go.jp:8443/js/pdf/p.pdf', 'https://user@www.mod.go.jp/js/pdf/p.pdf', 'https://WWW.mod.go.jp/js/pdf/p.pdf', undefined, null, 5]) {
    assert.ok(!isPdfUrl(url), String(url));
    assert.deepEqual(pdfSource(pdfRow('CN-img-x-1', { origin_url: url ?? 'x' })), { bad: true }, String(url));
    assert.equal(sourceKey(pdfRow('CN-img-x-1', { origin_url: url ?? 'x' })), null, String(url));
  }
  for (const url of ['https://www.mod.go.jp/js/pdf/2015/p20150610_04.pdf', 'https://www.mod.go.jp/js/Press/press2020/press_pdf/p20200428_04.pdf', 'https://www.mod.go.jp/js/pdf/2026/p20261201_01.v2.pdf', 'https://www.mod.go.jp/js/a..b/p.pdf']) {
    assert.ok(isPdfUrl(url), url);
    assert.equal(new URL(url).pathname.startsWith('/js/'), true, url);
  }
  // 切り出す範囲が画像をはみ出す行は、取り込みの側でも使わない
  for (const crop of [{ x: 1100, y: 400, w: 437, h: 270 }, { x: 600, y: 0, w: 301, h: 300 }, { x: 0, y: 1, w: 900, h: 300 }]) {
    assert.deepEqual(pdfSource(pdfRow('CN-img-x-1', {}, { crop })), { bad: true }, JSON.stringify(crop));
  }
  assert.equal(pdfSource(pdfRow('CN-img-x-1', {}, { crop: { x: 600, y: 0, w: 300, h: 300 } })).bad, undefined);
  assert.deepEqual(pdfSource(pdfRow('CN-img-x-1', { width: undefined })), { bad: true });
  assert.deepEqual(pdfSource(pdfRow('CN-img-x-1', {}, { index: 0 })), { bad: true });
  assert.deepEqual(pdfSource(pdfRow('CN-img-x-1', {}, { crop: { x: -1, y: 0, w: 10, h: 10 } })), { bad: true });
  const keys = [a, pdfRow('CN-img-x-1', {}, { page: 3 }), pdfRow('CN-img-x-1', {}, { index: 2 }), pdfRow('CN-img-x-1', {}, { crop: { x: 0, y: 0, w: 450, h: 300 } }), pdfRow('CN-img-x-1', { width: 901 }), pdfRow('CN-img-x-1', { origin_url: 'https://www.mod.go.jp/js/pdf/2026/p20261201_02.pdf' })].map((m) => sourceKey(m));
  assert.equal(new Set(keys).size, keys.length);
  assert.notEqual(sourceKey(a), sourceKey(a, 330));
  assert.equal(sourceKey(a), sourceKey({ ...a, caption: 'x', pdf_image: { ...a.pdf_image, released: '2026-12-02' } })); // 関わらない項目は鍵を変えない
  assert.notEqual(mediaKey([a]), mediaKey([pdfRow('CN-img-x-1', {}, { index: 2 })]));
  // Commons の行の鍵は前からの形（縮小の URL）のまま：前のキャッシュがそのまま使える
  for (const m of sampleMedia(3)) assert.equal(sourceKey(m), thumbUrl(m));
});

test('PDF の写真：同じ PDF は 1 回だけ取り、頁と番号の画像を取り出して縮め、img/<ID>.<hash>.jpg に置く', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  try {
    const a = pdfRow('CN-img-x-1');
    const b = pdfRow('CN-img-x-2', {}, { index: 2, crop: { x: 100, y: 0, w: 600, h: 300 } });
    const c = pdfRow('CN-img-x-3', { origin_url: 'https://www.mod.go.jp/js/pdf/2026/p20261202_01.pdf' }, { page: 4, index: 1 });
    const [w] = sampleMedia(1);
    const calls = [];
    const sleeps = [];
    const fetchFn = async (url, opt) => {
      calls.push({ url, ua: opt.headers['User-Agent'], accept: opt.headers.Accept, redirect: opt.redirect });
      return /\.pdf$/.test(url) ? pdfRes(200, Buffer.from(`%PDF-1.4 ${url}`)) : fakeRes(200);
    };
    const tools = fakePdfTools();
    const r = await fetchImages([a, w, b, c], out, { fetchFn, sleep: async (ms) => sleeps.push(ms), delayMs: 1000, pdfTools: tools });
    assert.deepEqual(r.failed, []);
    // PDF は 2 つ、Commons の写真が 1 枚：通信は 3 回で、間を空ける。名乗りは同じ（サイトの URL だけ）
    assert.deepEqual(calls.map((x) => x.url), [a.origin_url, thumbUrl(w), c.origin_url]);
    assert.deepEqual(calls.map((x) => x.accept), ['application/pdf', 'image/*', 'application/pdf']);
    assert.deepEqual(calls.map((x) => x.redirect), ['manual', 'follow', 'manual']); // PDF の取得は転送を追わない
    assert.deepEqual([...new Set(calls.map((x) => x.ua))], [USER_AGENT]);
    assert.deepEqual(sleeps, [1000, 1000]);
    assert.equal(bodyOf(join(out, imgPath(a))), `PDFIMG:2/1:full:${IMG_WIDTH}`);
    assert.equal(bodyOf(join(out, imgPath(b))), `PDFIMG:2/2:100,0,600,300:${IMG_WIDTH}`);
    assert.equal(bodyOf(join(out, imgPath(c))), `PDFIMG:4/1:full:${IMG_WIDTH}`);
    for (const m of [a, b, c]) assert.equal(r.files[m.id], imgPath(m));
    // 取り出しは、取ってきたその PDF から
    assert.deepEqual(tools.log.filter((x) => x[0] === 'extract').map((x) => x[1]), [`%PDF-1.4 ${a.origin_url}`, `%PDF-1.4 ${a.origin_url}`, `%PDF-1.4 ${c.origin_url}`]);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('PDF の写真：道具が無ければ PDF の写真だけを飛ばし（PDF も取りに行かない）、ほかの写真は取り込む', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  try {
    const a = pdfRow('CN-img-x-1');
    const [w] = sampleMedia(1);
    const asked = [];
    const r = await fetchImages([a, w], out, { fetchFn: async (url) => { asked.push(url); return fakeRes(200); }, sleep: async () => {}, pdfTools: fakePdfTools({ available: false }) });
    assert.deepEqual(asked, [thumbUrl(w)]);
    assert.deepEqual(r.failed, [{ id: a.id, status: 'tool' }]);
    assert.deepEqual(Object.keys(r.files), [w.id]);
    assert.equal(warningLine(r.failed[0]), '::warning::写真を取り込めない：CN-img-x-1（PDF の道具が無い）');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('PDF の写真：PDF が取れない・PDF でない・画像が無い・大きさが行と違う・取り出しの失敗は、その写真を飛ばして数える', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  try {
    const u = (n) => `https://www.mod.go.jp/js/pdf/2026/p2026120${n}_01.pdf`;
    const gone1 = pdfRow('CN-img-x-1', { origin_url: u(1) });
    const gone2 = pdfRow('CN-img-x-2', { origin_url: u(1) }, { index: 2 });
    const html = pdfRow('CN-img-x-3', { origin_url: u(2) });
    const none = pdfRow('CN-img-x-4', { origin_url: u(3) }, { index: 10 });
    const size = pdfRow('CN-img-x-5', { origin_url: u(3) }, { index: 2 });
    const boom = pdfRow('CN-img-x-6', { origin_url: u(3) }, { index: 3 });
    const ok = pdfRow('CN-img-x-7', { origin_url: u(3) }, { index: 4 });
    const bad = pdfRow('CN-img-x-8', { origin_url: 'https://www.example.org/a.pdf' });
    const asked = [];
    const fetchFn = async (url) => {
      asked.push(url);
      if (url === u(1)) return fakeRes(404, { type: 'text/html' });
      if (url === u(2)) return fakeRes(200, { type: 'text/html', raw: Buffer.from('<html>ない</html>') });
      return pdfRes();
    };
    const tools = fakePdfTools({ sizes: { '2/2': { width: 800, height: 300 } } });
    const shrink = tools.shrink;
    tools.shrink = (file, o, opt) => {
      if (readFileSync(file).subarray(3).toString() === '2/3') throw new Error('壊れた画像');
      shrink.call(tools, file, o, opt);
    };
    const r = await fetchImages([gone1, gone2, html, none, size, boom, ok, bad], out, { fetchFn, sleep: async () => {}, pdfTools: tools });
    assert.deepEqual(asked, [u(1), u(2), u(3)]); // 取れなかった PDF を写真ごとに取り直さない
    assert.deepEqual(r.failed, [
      { id: gone1.id, status: 404 },
      { id: gone2.id, status: 404 },
      { id: html.id, status: '200 中身が PDF でない' },
      { id: none.id, status: 'PDF の 2 頁に 10 番の画像が無い' },
      { id: size.id, status: 'PDF の画像の大きさが行と違う：800×300（行は 900×300）' },
      { id: boom.id, status: 'PDF の画像を取り出せない' },
      { id: bad.id, status: 'URL' },
    ]);
    assert.deepEqual(Object.keys(r.files), [ok.id]);
    assert.equal(failReason(404), 'HTTP 404');
    assert.equal(failReason('200 中身が PDF でない'), 'HTTP 200 中身が PDF でない');
    assert.equal(failReason('PDF の 2 頁に 6 番の画像が無い'), 'PDF の 2 頁に 6 番の画像が無い');
    assert.deepEqual(readdirSync(join(out, 'img')), [imgPath(ok).slice(4)]);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('PDF の写真：転送された PDF は追わず（HTTP 3xx の失敗）、はみ出す切り出し・道筋をさかのぼる URL は取りにも行かない。縮めた画像の大きさが見込みと違えば出さない', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  try {
    const moved = pdfRow('CN-img-x-1');
    const over = pdfRow('CN-img-x-2', { origin_url: 'https://www.mod.go.jp/js/pdf/2026/p20261202_01.pdf' }, { crop: { x: 800, y: 200, w: 437, h: 270 } });
    const up = pdfRow('CN-img-x-3', { origin_url: 'https://www.mod.go.jp/js/../j/press/p20261203_01.pdf' });
    const asked = [];
    const fetchFn = async (url, opt) => {
      asked.push([url, opt.redirect]);
      return fakeRes(302, { type: 'text/html', headers: { location: 'https://www.example.org/evil.pdf' } });
    };
    const r = await fetchImages([moved, over, up], out, { fetchFn, sleep: async () => {}, pdfTools: fakePdfTools() });
    assert.deepEqual(asked, [[moved.origin_url, 'manual']]);
    assert.deepEqual(r.failed, [{ id: moved.id, status: 302 }, { id: over.id, status: 'URL' }, { id: up.id, status: 'URL' }]);
    assert.equal(failReason(302), 'HTTP 302');
    assert.deepEqual(r.files, {});
    // 道具が切り出しをはみ出して小さい画像を出しても（97×100 など）、見込みの大きさと違うので出さない
    const cut = pdfRow('CN-img-x-4', {}, { crop: { x: 100, y: 0, w: 600, h: 300 } });
    const tools = fakePdfTools();
    const size = tools.size.bind(tools);
    tools.size = (file) => (file.endsWith('out.jpg') ? { width: 97, height: 100 } : size(file));
    const r2 = await fetchImages([cut], out, { fetchFn: async () => pdfRes(), sleep: async () => {}, pdfTools: tools });
    assert.deepEqual(r2.failed, [{ id: cut.id, status: '縮めた画像の大きさが違う：97×100（見込みは 500×250）' }]);
    assert.deepEqual(r2.files, {});
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('PDF の写真：キャッシュにあれば PDF を取らず、道具も使わない。切り出しが変われば取り直す。持ち時間を過ぎたら time', async () => {
  const out1 = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  const out2 = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  const cacheDir = join(mkdtempSync(join(tmpdir(), 'eaf-cache-')), 'c');
  try {
    const a = pdfRow('CN-img-x-1');
    const b = pdfRow('CN-img-x-2', {}, { index: 2 });
    assert.equal(pdfNeeded([a, b, ...sampleMedia(2)], cacheDir), 2);
    assert.equal(pdfNeeded(sampleMedia(2), cacheDir), 0);
    await fetchImages([a, b], out1, { fetchFn: async () => pdfRes(), sleep: async () => {}, cacheDir, pdfTools: fakePdfTools() });
    assert.equal(pdfNeeded([a, b], cacheDir), 0);
    // 2 回目：道具が無くても、通信が無くても、キャッシュから出る
    const none = { available: () => { throw new Error('道具を探した'); } };
    const r2 = await fetchImages([a, b], out2, { fetchFn: async () => { throw new Error('取りに行った'); }, sleep: async () => {}, cacheDir, pdfTools: none });
    assert.deepEqual(r2.cached, [a.id, b.id]);
    assert.deepEqual(r2.failed, []);
    assert.equal(bodyOf(join(out2, imgPath(a))), `PDFIMG:2/1:full:${IMG_WIDTH}`);
    // b の切り出しが変わった：b だけ取り直す（PDF は 1 回）
    const b2 = pdfRow('CN-img-x-2', {}, { index: 2, crop: { x: 0, y: 0, w: 450, h: 300 } });
    assert.equal(pdfNeeded([a, b2], cacheDir), 1);
    const asked = [];
    const r3 = await fetchImages([a, b2], out2, { fetchFn: async (url) => { asked.push(url); return pdfRes(); }, sleep: async () => {}, cacheDir, pdfTools: fakePdfTools() });
    assert.deepEqual(asked, [b2.origin_url]);
    assert.deepEqual(r3.cached, [a.id]);
    assert.equal(bodyOf(join(out2, imgPath(b2))), `PDFIMG:2/2:0,0,450,300:${IMG_WIDTH}`);
    assert.ok(!existsSync(join(cacheDir, imgPath(b).slice(4))), '前の切り出しがキャッシュに残る');
    // 持ち時間を過ぎたら PDF を取りに行かない
    let t = 0;
    const r4 = await fetchImages([a], out2, { fetchFn: async () => { throw new Error('取りに行った'); }, sleep: async () => {}, now: () => (t += 1000), budgetMs: 500, pdfTools: fakePdfTools() });
    assert.deepEqual(r4.failed, [{ id: a.id, status: 'time' }]);
  } finally {
    for (const d of [out1, out2, dirname(cacheDir)]) rmSync(d, { recursive: true, force: true });
  }
});

test('PDF の写真：OS の道具（pdfimages・ImageMagick）で、見本の PDF から画像を取り出し、切り出して幅 500px に縮める（道具が無ければ飛ばす）', async (t) => {
  const tools = osPdfTools();
  if (!tools.available()) return t.skip('pdfimages か ImageMagick が無い');
  const out = mkdtempSync(join(tmpdir(), 'eaf-img-'));
  try {
    // 見本の PDF（test/fixtures/pdf-image.pdf）：1 頁に 1200×400 と 300×200 の画像（どちらも運営が作った無地の色の面）
    const pdf = readFileSync(join(ROOT, 'test/fixtures/pdf-image.pdf'));
    const big = pdfRow('CN-img-x-1', { width: 1200, height: 400 }, { page: 1, index: 1 });
    const cut = pdfRow('CN-img-x-2', { width: 1200, height: 400 }, { page: 1, index: 1, crop: { x: 600, y: 0, w: 600, h: 400 } });
    const small = pdfRow('CN-img-x-3', { width: 300, height: 200 }, { page: 1, index: 2 });
    const wrong = pdfRow('CN-img-x-4', { width: 300, height: 200 }, { page: 1, index: 1 });
    const none = pdfRow('CN-img-x-5', { width: 300, height: 200 }, { page: 1, index: 3 });
    const r = await fetchImages([big, cut, small, wrong, none], out, { fetchFn: async () => pdfRes(200, pdf), sleep: async () => {} });
    assert.deepEqual(r.failed, [
      { id: wrong.id, status: 'PDF の画像の大きさが行と違う：1200×400（行は 300×200）' },
      { id: none.id, status: 'PDF の 1 頁に 3 番の画像が無い' },
    ]);
    const sizeOf = (m) => tools.size(join(out, imgPath(m)));
    assert.deepEqual(sizeOf(big), { width: 500, height: 167 });
    assert.deepEqual(sizeOf(cut), { width: 500, height: 333 });
    assert.deepEqual(sizeOf(small), { width: 300, height: 200 }); // 幅 500px 以下は広げない
    for (const m of [big, cut, small]) assert.equal(sniffExt(readFileSync(join(out, imgPath(m)))), 'jpg', m.id);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('写真：PDF の中の写真は、押して開く先と「元の頁」が発表の PDF のその頁。発表の日を出し、切り出した写真にだけ「加工して作成」を出す', () => {
  const base = db().media.find((m) => m.pdf_image && !m.pdf_image.crop);
  const real = db().media.find((m) => m.pdf_image?.crop);
  const commons = db().media.find((m) => !m.pdf_image);
  assert.ok(base && real, 'PDF の中の写真（切り出しの有り・無し）が data/ に無い');
  assert.equal(pageHref(base), `${base.origin_url}#page=${base.pdf_image.page}`);
  assert.equal(pageHref(commons), commons.page_url);
  const html = photoHtml(base, { src: imgPath(base) });
  assert.equal(countOf(html, `href="${esc(pageHref(base))}"`), 2); // 画像と「元の頁」
  assert.ok(html.includes(`<dt>発表</dt><dd>${base.pdf_image.released}</dd>`));
  assert.ok(html.includes(`width="${base.width}" height="${base.height}"`));
  assert.equal(processedText(base), null);
  assert.ok(!html.includes('class="credit processed"'));
  assert.ok(html.includes('>写真の出典<') && html.includes('title="防衛省統合幕僚監部"') && html.includes('>PDL1.0<'));
  // 切り出した写真：credit とは別の行に「加工して作成」。画像の大きさは切り出した範囲
  const cut = { ...base, pdf_image: { ...base.pdf_image, crop: { x: 10, y: 20, w: 300, h: 150 } } };
  const cutHtml = photoHtml(cut, { src: imgPath(cut) });
  assert.equal(processedText(cut), '防衛省統合幕僚監部ウェブサイトの写真を加工して作成（一部を切り出し）');
  assert.ok(cutHtml.includes(`<div class="credit">${esc(cut.credit)}</div>\n<div class="credit processed">${processedText(cut)}</div>`));
  assert.ok(cutHtml.includes('width="300" height="150"'));
  // 畳んだ 1 行にも「切り出し」の一語（title に全文）。切り出していない写真・Commons の写真には出さない
  const sum = (h) => h.slice(h.indexOf('<summary>'), h.indexOf('</summary>'));
  assert.equal(PROCESSED_SHORT, '切り出し');
  assert.ok(PROCESSED_SHORT.length <= 12);
  assert.ok(sum(cutHtml).includes(`<span class="phsrc-k" title="${esc(cut.license.name)}">PDL1.0</span><span class="phsrc-m" title="${processedText(cut)}">切り出し</span>`));
  assert.ok(!sum(html).includes('phsrc-m') && !sum(photoHtml(commons, { src: imgPath(commons) })).includes('phsrc-m'));
  assert.ok(!sum(cutHtml).includes('http'));
  assert.match(readFileSync(join(ROOT, 'site/css/site.css'), 'utf8'), /\.phsrc-m \{ flex: none; white-space: nowrap;/);
  // 取り込めなかったときも、加工の表示と元の頁は残す
  const miss = photoHtml(cut);
  assert.ok(miss.includes(MISSING_TEXT) && miss.includes(processedText(cut)) && miss.includes(`href="${esc(pageHref(cut))}"`));
  // Commons の写真には出さない。data/ の切り出した写真は、艦級の節に「加工して作成」が出る
  assert.equal(processedText(commons), null);
  const cls = real.depicts.find((x) => x.includes('-cls-'));
  assert.ok(bookBody(db(), cls).includes(`<div class="credit processed">${processedText(real)}</div>`));
});

test('取り込み：組み立てに差し替えた関数を渡すと img/ と一覧が出力に入り、失敗は返り値に出る', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-site-'));
  try {
    const media = db().media;
    const bad = media[1].id;
    const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const fetchFn = async (url) => (url === thumbUrl(media[1]) ? fakeRes(404) : /\.pdf$/i.test(url) ? pdfRes(200, Buffer.from(`%PDF-1.4 ${url}`)) : /\.png$/i.test(url) ? fakeRes(200, { type: 'image/png', raw: PNG }) : fakeRes(200));
    // PDF の中の写真は差し替えた道具で取り出す（大きさは、その PDF・頁・番号の行のとおりに返す）
    const sizeFn = ({ pdf, page, index }) => media.find((m) => m.pdf_image && `%PDF-1.4 ${m.origin_url}` === pdf && m.pdf_image.page === page && m.pdf_image.index === index);
    assert.ok(media.some((m) => m.pdf_image), 'PDF の中の写真が data/ に無い');
    const written = await buildSite(join(out, 'dist'), { images: true, imageOptions: { fetchFn, sleep: async () => {}, pdfTools: fakePdfTools({ sizeFn }) } });
    const dist = join(out, 'dist');
    assert.equal(written.length, filesUnder(dist).length);
    assert.deepEqual(written.failedImages, [{ id: bad, status: 404 }]);
    const files = JSON.parse(readFileSync(join(dist, IMG_INDEX), 'utf8'));
    assert.equal(Object.keys(files).length, media.length - 1);
    assert.ok(!(bad in files));
    for (const [id, p] of Object.entries(files)) assert.ok(existsSync(join(dist, p)), id);
    // 出力のどこにも img-src の外部が無い
    const h = readFileSync(join(dist, '_headers'), 'utf8');
    assert.deepEqual(/img-src ([^;]+)/.exec(h)[1].trim().split(/\s+/), ["'self'"]);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('取り込み：手元の組み立て（--images なし）はネットワークを使わず、一覧は空', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-site-'));
  const orig = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('ネットワークを使った'); };
  try {
    const written = await buildSite(join(out, 'dist'));
    assert.deepEqual(JSON.parse(readFileSync(join(out, 'dist', IMG_INDEX), 'utf8')), {});
    assert.deepEqual(written.failedImages, []);
  } finally {
    globalThis.fetch = orig;
    rmSync(out, { recursive: true, force: true });
  }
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
    // 外から読み込むもの（スクリプト・CSS・フォント・画像）は置かない。上の帯の関連サイトへの <a> は読み込まないので除く
    assert.ok(!/\bsrc="https?:/.test(index) && !/<link\b[^>]*\bhref="https?:/.test(index), '外部のスクリプト・フォント');
    assert.ok(!/<a\b(?![^>]*\bclass="tsite")[^>]*\bhref="https?:/.test(index), '関連サイト以外の外への link');
    // site/ の JS が読むファイルはすべて出力にある
    for (const f of filesUnder(join(dist, 'js'))) {
      for (const [, dep] of readFileSync(f, 'utf8').matchAll(/from '(\.[^']+)'/g)) assert.ok(existsSync(join(dirname(f), dep)), `${relative(dist, f)} → ${dep}`);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('組み立ての引数：出力の置き場・--images・--cache をどの並びでも読む', () => {
  assert.deepEqual(parseArgs(['dist']), { dir: resolvePath('dist'), images: false, cacheDir: null });
  assert.deepEqual(parseArgs(['/tmp/x', '--images']), { dir: '/tmp/x', images: true, cacheDir: null });
  assert.deepEqual(parseArgs(['dist', '--images', '--cache', '.img-cache']), { dir: resolvePath('dist'), images: true, cacheDir: resolvePath('.img-cache') });
  assert.deepEqual(parseArgs(['--cache', '/c', 'out']), { dir: resolvePath('out'), images: false, cacheDir: '/c' });
  assert.deepEqual(parseArgs([]), { dir: undefined, images: false, cacheDir: null });
  assert.throws(() => parseArgs(['--cache']));
  assert.throws(() => parseArgs(['a', 'b']));
  assert.throws(() => parseArgs(['--imgs']));
});

test('出力の置き場にリポジトリそのものを渡すと止まる', async () => {
  await assert.rejects(buildSite(ROOT));
});

test('CSP：画像は自分だけ。外部のスクリプト・フォントは使わない', () => {
  const h = readFileSync(join(ROOT, 'site/_headers'), 'utf8');
  const csp = /Content-Security-Policy:\s*(.+)/.exec(h)[1];
  const dir = (name) => (new RegExp(`(?:^|;)\\s*${name}\\s+([^;]+)`).exec(csp)?.[1] ?? '').trim().split(/\s+/);
  assert.deepEqual(dir('img-src'), ["'self'"]);
  assert.ok(!/wikimedia/i.test(csp), 'CSP に Wikimedia が残っている');
  assert.deepEqual(dir('script-src'), ["'self'"]);
  assert.deepEqual(dir('style-src'), ["'self'"]);
  assert.deepEqual(dir('font-src'), ["'self'"]);
  assert.deepEqual(dir('default-src'), ["'self'"]);
  // 外から読むのは、足どりのデータの置き場だけ（場所まで絞る）
  assert.deepEqual(dir('connect-src'), ["'self'", TRACKS_URL.replace(/[^/]+$/, '')]);
  for (const f of filesUnder(join(ROOT, 'site')).filter((f) => /\.(js|css|html)$/.test(f))) {
    const s = readFileSync(f, 'utf8');
    assert.ok(!/@import|url\(\s*['"]?https?:|<script[^>]+src="https?:|<img[^>]+src="https?:|upload\.wikimedia\.org/.test(s), `${relative(ROOT, f)} が外部を読む`);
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
  for (const h of ['#/', '#/about', '#/guide', '#/classes', '#/ships', '#/eq', '#/places', '#/units', '#/sources']) {
    const html = page(h).html.replace(/<details class="note">.*?<\/details>/gs, '');
    const m = INTERNAL_RE.exec(html.replace(/<a [^>]*>[^<]*<\/a>/g, ''));
    assert.equal(m, null, `${h} に「${m?.[0]}」`);
  }
});

test('内部の部署名がコードとコメントに入っていない（scripts・site・profiles/tools・profiles/plan）', () => {
  const files = [
    ...['scripts', 'site'].flatMap((d) => filesUnder(join(ROOT, d))),
    ...filesUnder(join(ROOT, 'profiles/tools')).filter((f) => /\.(py|mjs|js)$/.test(f)),
    ...filesUnder(join(ROOT, 'profiles/plan')),
  ].filter((f) => /\.(mjs|js|py|json|css|html)$/.test(f));
  assert.ok(files.length > 20);
  for (const f of files) {
    const m = INTERNAL_RE.exec(readFileSync(f, 'utf8'));
    assert.equal(m, null, `${relative(ROOT, f)} に「${m?.[0]}」`);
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
  const users = html.slice(html.indexOf('<h2>載せている艦級'));
  const i = users.indexOf('href="#/book/CN-cls-071"');
  assert.ok(i >= 0, '071 の艦級へのリンクが無い');
  const block = users.slice(i, users.indexOf('<div class="user">', i) === -1 ? undefined : users.indexOf('<div class="user">', i));
  assert.match(block, /AK-176/); // WE の claim（相手の装備を指す）も出る
  assert.match(block, /H\/PJ-26/);
  assert.equal(countOf(block, 'split-badge'), 1);
  assert.match(block, /href="#\/book\/RU-eq-AK-176"/); // 相手の装備へのリンク
  assert.ok(!block.includes('href="#/book/CN-eq-H-PJ-26"'), '自分へのリンクは出さない');
});

test('装備の頁：装備の行の claim の数だけ確度の印がある（載せている艦級より前）', () => {
  const claimsIn = (node) => {
    if (Array.isArray(node)) return node.reduce((a, x) => a + claimsIn(x), 0);
    if (node && typeof node === 'object') return 'v' in node && Array.isArray(node.src) ? 1 : Object.values(node).reduce((a, x) => a + claimsIn(x), 0);
    return 0;
  };
  for (const e of db().equipment) {
    const html = page(hrefOf(e.id, eqHome(db(), e.id))).html;
    const cut = html.indexOf('<h2>載せている艦級');
    // 要点の札の印は性能の節の写しなので除く
    const head = (cut < 0 ? html : html.slice(0, cut)).replace(/<dl class="facts-l">[\s\S]*?<\/dl>/, '');
    // 写真の「写っている物」の確度の印は除く
    assert.equal(countOf(head, 'class="cf cf-') - countOf(head, '<figure class="photo">'), claimsIn(e), e.id);
  }
});

test('出典の記号に記事名を title で付ける', () => {
  const s = db().sources.find((x) => x.id === 'WE-055');
  assert.ok(page('#/book/CN-cls-055').html.includes(`href="#/book/WE-055" title="${esc(s.title)}">WE-055<`));
});

test('使い方の確度の説明は README の決まりに合う', () => {
  const html = page('#/guide').html;
  assert.match(html, /公式・メーカー・輸出元の数字/);
  assert.match(html, /信頼できる二次資料（Wikipedia を含む）/);
  assert.match(html, /推定・出どころの分からない数字/);
  assert.ok(!html.includes('複数の出典が一致'));
});

test('見た目：出典と注・艦種の記号の押せる範囲は 32px 以上、値の欄ははみ出さない、タブのナビは無い', () => {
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
  assert.ok(!/\.nav \{/.test(css), 'タブのナビの見た目が残っている');
  assert.ok(!readFileSync(join(ROOT, 'site/index.html'), 'utf8').includes('class="nav"'), 'タブのナビが残っている');
  // 艦種の記号：高さ 28px ＋ 上下 6px の押せる範囲
  assert.match(rule('.tcode'), /min-height:\s*28px/);
  assert.match(rule('.tcode::after'), /inset:\s*-6px/);
  assert.match(rule('.bk-ship > summary'), /min-height:\s*44px/);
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
    const hashes = ['#/', '#/book', '#/about', '#/guide', '#/search?q=a', ...findHashes(bad),
      ...[...bad.byId.keys()].map(hrefOf), ...bad.sources.map((s) => hrefOf(s.id))];
    for (const h of hashes) {
      const { html } = page(h, bad);
      assert.ok(!html.includes('<img src=x') && !html.includes('<script>'), `${h} に生の HTML`);
    }
    // 長い頁の骨組みと、個艦の行（開く前の見出し）
    const sk = render(bad, parseHash('#/book')).html;
    assert.ok(!sk.includes('<img src=x') && !sk.includes('<script>'));
    for (const s of bad.ships) assert.ok(!shipRowHtml(bad, s).includes('<img src=x'), s.id);
    // 絞り込みの文字も
    for (const [k, fn] of Object.entries(RESULTS)) assert.ok(!fn(bad, { q: XSS }).includes('<img src=x'), k);
    assert.ok(!render(bad, parseHash(`#/search?q=${encodeURIComponent(XSS)}`)).html.includes('<img src=x'));
    assert.ok(!render(bad, parseHash(`#/find?by=hull&n=${encodeURIComponent(XSS)}`)).html.includes('<img src=x'));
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
  // 写真は公開の組み立てで取り込む（鍵を渡さない工程）
  const build = steps.find((s) => s.includes('build-site.mjs'));
  assert.match(build, /node scripts\/build-site\.mjs dist --images --cache \.img-cache/);
  assert.ok(!build.includes('secrets.'));
  // 取り込んだ画像は Actions のキャッシュに残す。戻すときは前回の分も（restore-keys）。残すのは組み立ての後、公開の前
  const iRestore = steps.findIndex((s) => s.includes('actions/cache/restore@'));
  const iBuild = steps.indexOf(build);
  const iSave = steps.findIndex((s) => s.includes('actions/cache/save@'));
  const iDeploy = steps.findIndex((s) => s.startsWith('name: 公開\n'));
  assert.ok(iRestore >= 0 && iRestore < iBuild && iBuild < iSave && iSave < iDeploy, '戻す → 組み立て → 残す → 公開 の順');
  assert.match(steps[iRestore], /path: \.img-cache/);
  assert.match(steps[iRestore], /restore-keys: \|?\s*img-/);
  assert.match(steps[iRestore], /key: img-\$\{\{ steps\.imgkey\.outputs\.media \}\}/);
  assert.match(steps[iSave], /path: \.img-cache/);
  assert.ok(steps.some((s) => s.includes('fetch-images.mjs --media-key')));
  assert.ok(steps.some((s) => s.includes('fetch-images.mjs --cache-key .img-cache')));
  for (const st of [steps[iRestore], steps[iSave]]) assert.ok(!st.includes('secrets.'));
  // check は push と pull_request の両方で動く
  assert.match(wf, /on:\n  push:\n    branches: \[main\]\n  pull_request:/);
});

test('写真の一覧は長くキャッシュする /img/ の外に置き、画像の名前には URL・幅の hash を入れる', () => {
  const h = readFileSync(join(ROOT, 'site/_headers'), 'utf8');
  assert.ok(!IMG_INDEX.startsWith('img/'), '一覧が /img/ の下にある');
  assert.match(h, /\/img\/\*\n  Cache-Control: public, max-age=\d+, immutable/);
  assert.match(h, new RegExp(`\\n/${IMG_INDEX.replace('.', '\\.')}\\n  Cache-Control: public, max-age=0, must-revalidate`));
  const m = db().media[0];
  const m2 = { ...m, image_url: m.image_url.replace(/\/([^/]+)$/, '/Other_$1') };
  assert.notEqual(imgPath(m), imgPath(m2)); // 差し替えれば名前が変わる
  assert.notEqual(imgPath(m), imgPath(m, 330)); // 幅が変わっても
  assert.equal(imgPath(m), imgPath(structuredClone(m)));
});

test('公開の job には時間の上限（40 分）がある', () => {
  const wf = readFileSync(join(ROOT, '.github/workflows/check.yml'), 'utf8');
  const deploy = wf.slice(wf.indexOf('\n  deploy:'));
  const jobHead = deploy.slice(0, deploy.indexOf('\n    steps:'));
  assert.match(jobHead, /\n    timeout-minutes: 40\n/);
});

test('/data/* は他から読める（CORS）', () => {
  const h = readFileSync(join(ROOT, 'site/_headers'), 'utf8');
  assert.match(h, /\/data\/\*\n  Access-Control-Allow-Origin: \*/);
});

// ---- 長い頁と条件の画面（段階 13b） ----

const hrefsIn = (html) => [...html.matchAll(/href="(#\/[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));

test('名前の形：艦級・個艦・装備の見出し（README の「名前の出し方」）', () => {
  const d = db();
  const r = (id) => d.byId.get(id);
  assert.equal(classLabel(r('CN-cls-055')), 'レンハイ級（055型）');
  assert.equal(classLabel(r('CN-cls-003')), '003型');
  assert.equal(shipLabel(d, r('CN-ship-101')), 'DDG-101 南昌（ナンチャン）');
  assert.equal(shipLabel(d, r('CN-ship-113')), 'DDG-113 青島（チンタオ）');
  assert.equal(shipLabel(d, r('CN-ship-121-changxingdao')), '北救121 長興島（チャンシンダオ）');
  assert.equal(shipLabel(d, r('CN-ship-004-1')), '004型 1番艦');
  assert.equal(shipLabel(d, r('CN-ship-093B-1')), '093B型 長征3号（チャンジョン3ハオ）');
  assert.equal(shipLabel(d, r('CN-ship-884')), 'AFS-884 鏡泊湖（ジンポーフー）'); // 旧名・旧番号は見出しに使わない
  assert.equal(eqLabel(r('CN-eq-YJ-82')), 'YJ-82 鷹撃-82（インジー）');
  assert.equal(eqLabel(r('CN-eq-HHQ-9')), 'HHQ-9 海紅旗-9（ハイホンチー）');
  // 055 の記号は role の無い DDG（米国防総省の CG は艦級の節で並べる）
  assert.match(shipLabel(d, r('CN-ship-101')), /^DDG-/);
  assert.match(page('#/book/CN-cls-055').html, /CG ミサイル巡洋艦/);
  assert.match(page('#/book/CN-cls-055').html, /chip">米国防総省の分類</);
});

test('艦種の記号は押すと日本語の訳（vocab の name_ja）を出すボタン', () => {
  const d = db();
  for (const t of d.shipTypes) {
    const html = typeCodeHtml(d, t.code);
    assert.ok(html.startsWith('<button type="button" class="tcode" aria-expanded="false"'), t.code);
    assert.ok(html.includes(`<span class="tip" role="tooltip">${esc(t.name_ja)}</span>`), t.code);
  }
  assert.match(typeCodeHtml(d, 'FFL'), /小型フリゲート/);
  // 長い頁の艦種の見出しと個艦の行にある
  const sk = render(d, parseHash('#/book')).html;
  assert.match(sk, /id="type-DDG">\n<h2 class="bk-th">.*<button type="button" class="tcode"[^>]*>DDG<span class="tip" role="tooltip">ミサイル駆逐艦<\/span><\/button>/);
  assert.match(shipRowHtml(d, d.byId.get('CN-ship-101')), /class="tcode"[^>]*>DDG<span class="tip"/);
});

test('艦種の記号の訳：押すと開き、もう一度押すか外を押すと閉じる。開くのは 1 つだけ', () => {
  const mk = () => {
    const attrs = { 'aria-expanded': 'false' };
    return { attrs, getAttribute: (k) => attrs[k], setAttribute: (k, v) => { attrs[k] = v; }, closest: function (sel) { return sel === '.tcode' ? this : null; } };
  };
  const a = mk();
  const b = mk();
  const root = { querySelectorAll: () => [a, b].filter((x) => x.attrs['aria-expanded'] === 'true') };
  const inner = { closest: (sel) => (sel === '.tcode' ? a : null) }; // 訳の文字を押しても同じボタン
  const outside = { closest: () => null };
  assert.equal(onTipClick(root, a), true);
  assert.equal(a.attrs['aria-expanded'], 'true');
  assert.equal(onTipClick(root, b), true);
  assert.equal(a.attrs['aria-expanded'], 'false', '別の記号を押すと前の訳は閉じる');
  assert.equal(b.attrs['aria-expanded'], 'true');
  assert.equal(onTipClick(root, b), true);
  assert.equal(b.attrs['aria-expanded'], 'false', 'もう一度押すと閉じる');
  onTipClick(root, inner);
  assert.equal(a.attrs['aria-expanded'], 'true');
  assert.equal(onTipClick(root, outside), false);
  assert.equal(a.attrs['aria-expanded'], 'false', '外を押すと閉じる');
  onTipClick(root, a);
  closeTips(root);
  assert.equal(a.attrs['aria-expanded'], 'false');
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  assert.match(app, /if \(onTipClick\(document, ev\.target\)\) \{\n\s+ev\.preventDefault\(\);/); // 行の開閉を止める
  assert.match(app, /placeTip\(tip, document\.documentElement\.clientWidth\)/); // 開いたら画面の中に収める
  assert.match(app, /Escape/);
});

test('長い頁：艦種は戦闘艦艇（空母 → 水上戦闘艦 → 哨戒艇 → 機雷戦艦艇 → 潜水艦）→ 補助艦艇（揚陸艦艇 → その他）の順、巻末に装備編と出典', () => {
  const d = db();
  const codes = bookOrder(d).map((g) => g.code);
  const vocab = d.shipTypes.map((t) => t.code);
  assert.equal(codes[0], 'CV', '既定は中国の頁');
  const at = (c) => vocab.indexOf(c);
  const combat = ['CVN', 'CV', 'CVM', 'CG', 'DDH', 'DDG', 'DD', 'FFG', 'FF', 'DE', 'LCS', 'FFL', 'OPV', 'PG', 'PTG', 'PT', 'PC', 'PB', 'ML', 'MMC', 'MST', 'MCM', 'MHC', 'MSO', 'MSC', 'SSBN', 'SSGN', 'SSN', 'SSK', 'SSB', 'SSM'];
  assert.deepEqual(vocab.slice(0, combat.length), combat, '戦闘艦艇が先');
  const amph = ['LHA', 'LHD', 'LPH', 'LPD', 'LSD', 'LCC', 'ESB', 'LST', 'LSM', 'LCU', 'LCAC', 'LCM', 'LCP'];
  assert.deepEqual(vocab.slice(combat.length, combat.length + amph.length), amph, '補助艦艇は揚陸艦艇から');
  assert.ok(at('LCP') < at('AOE'));
  assert.deepEqual(codes.filter((c) => vocab.includes(c)), vocab.filter((c) => codes.includes(c)), '語彙の順');
  // 055 は DDG の節に入る（記号は role の無い先頭）
  assert.ok(bookOrder(d).find((g) => g.code === 'DDG').classes.some((c) => c.id === 'CN-cls-055'));
  const sk = render(d, parseHash('#/book')).html;
  const i = (s) => sk.indexOf(s);
  assert.ok(i('id="type-CV"') < i('id="type-DDG"') && i('id="type-DDG"') < i('id="part-eq"') && i('id="part-eq"') < i('id="part-src"'));
  // どの国の長い頁でも、その国のどの艦級・装備も節があり、見出しと # の印を持つ
  for (const country of COUNTRY_CODES) {
    const html = render(d, parseHash(`#/book?country=${country}`)).html;
    const scope = countryScope(d, country);
    for (const c of scope.classes) assert.ok(html.includes(`<section class="bk-cls" id="${c.id}"><nav class="crumbs"`) && html.includes(`<h3 class="bk-h"><span class="bk-name">`) && html.includes(`<a class="anchor share" href="#/book/${c.id}"`), c.id);
    for (const e of scope.equipment) assert.ok(html.includes(`<section class="bk-eq" id="${e.id}"><nav class="crumbs"`) && html.includes(`<a class="anchor share" href="${esc(bookHref(e.id, country))}"`), e.id);
  }
  // どの艦級・装備もどこかの国の頁にある
  for (const c of d.classes) assert.ok(COUNTRY_CODES.includes(c.country), c.id);
  for (const e of d.equipment) assert.ok([...d.eqCountries.get(e.id)].some((x) => COUNTRY_CODES.includes(x)), e.id);
});

test('長い頁：500 隻を一度に描かない。骨組みには個艦の行も値（確度の印）も無い', () => {
  const d = db();
  // 長い頁は国ごと。どの国の骨組みも小さい
  for (const country of COUNTRY_CODES) {
    const sk = render(d, parseHash(`#/book?country=${country}`)).html;
    assert.equal(countOf(sk, 'class="bk-ship"'), 0, country);
    assert.equal(countOf(sk, 'class="cf cf-'), 0, country);
    assert.equal(countOf(sk, '<figure'), 0, country);
    assert.ok(sk.length < 260_000, `${country} の骨組みが大きい：${sk.length}`);
    // 中身は節ごとに描く（場所取りの高さの見込みを持つ。style 属性は使わない）
    const scope = countryScope(d, country);
    const n = scope.classes.length + scope.equipment.length + 1;
    assert.equal(countOf(sk, 'data-fill='), n, country);
    assert.equal(countOf(sk, 'data-est='), n, country);
    assert.equal(countOf(sk, 'data-estw='), n, country);
  }
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  assert.match(app, /new IntersectionObserver/);
  // 描いて伸びた分は 1 度だけ送る（site/js/scroll.js の fillKeepingScroll が scrollDelta で送る）
  assert.match(app, /fillKeepingScroll\(el, bookKind === 'aircraft' \? aircraftBody\(db, el\.dataset\.fill\) : bookBody\(db, el\.dataset\.fill, bookCountry\), window, \{\n\s+ref: pin,/);
  const scroll = readFileSync(join(ROOT, 'site/js/scroll.js'), 'utf8');
  assert.match(scroll, /const d = scrollDelta\(\{ refTopBefore, refTopAfter: r\?\.getBoundingClientRect\(\)\.top, top, heightBefore, heightAfter: el\.offsetHeight \}\);\n\s+if \(d\) win\.scrollBy\(0, d\);\n\s+after\?\.\(el\);/);
  assert.match(readFileSync(join(ROOT, 'site/css/site.css'), 'utf8'), /overflow-anchor: none/); // ブラウザの自動の詰めと二重にしない
  // 飛ぶときは、その節を先に描いてから飛ぶ
  const jumpFn = app.slice(app.indexOf('function jump('), app.indexOf('function draw('));
  assert.ok(jumpFn.indexOf('fill(') < jumpFn.indexOf('scrollIntoView'), '描く前に飛んでいる');
});

test('長い頁：見えた所から描いても、どの節・行の # も引ける（飛ぶ先の節の中身に行がある）', () => {
  const d = db();
  const found = new Set();
  for (const country of COUNTRY_CODES) {
    const sk = render(d, parseHash(`#/book?country=${country}`)).html;
    const scope = countryScope(d, country);
    const ids = [...scope.classes, ...scope.ships, ...scope.equipment].map((r) => r.id).concat(scope.sources.map((s) => s.id), bookOrder(d, country).map((g) => `type-${g.code}`), [...(scope.equipment.length ? ['part-eq'] : []), 'part-src', 'top']);
    for (const id of ids) {
      const loc = locate(d, id, country);
      assert.ok(loc, `${country}：${id} の飛ぶ先が無い`);
      const where = loc.sec ? bookBody(d, loc.sec, country) : sk;
      // 飛ぶ先の要素：節は骨組みに、行は節の中身に
      const has = sk.includes(`id="${esc(loc.row)}"`) || where.includes(`id="${esc(loc.row)}"`);
      assert.ok(has, `${country}：${id} の要素（${loc.row}）が無い`);
      if (loc.sec && loc.sec !== loc.row) assert.ok(sk.includes(`data-fill="${esc(loc.sec)}"`), `${country}：${id} の節（${loc.sec}）が骨組みに無い`);
      assert.equal(elementId(d, id), loc.row === `s-${id}` ? `s-${id}` : (d.byId.has(id) ? id : elementId(d, id)));
      found.add(id);
    }
    // 骨組み・どの節の中身にある # の印と link も、どれも引ける（国の問いのある link はその国の頁で）
    const all = [sk, ...scope.classes.map((c) => bookBody(d, c.id, country)), ...scope.equipment.map((e) => bookBody(d, e.id, country)), bookBody(d, 'part-src', country), ...scope.ships.map((s) => shipBody(d, s.id))];
    for (const html of all) {
      for (const h of hrefsIn(html)) {
        const r = parseHash(h);
        assert.notEqual(r.page, 'notfound', h);
        if (r.page === 'book' && r.id) assert.ok(locate(d, r.id, routeCountry(r)), `${country}：${h}`);
      }
    }
  }
  // どの行・出典も、どこかの国の頁に飛ぶ先がある。行の ID だけの # はその行の国の頁へ
  for (const r of [...d.classes, ...d.ships, ...d.equipment, ...d.sources]) assert.ok(found.has(r.id), r.id);
  for (const r of [...d.classes, ...d.ships]) assert.ok(locate(d, r.id), r.id);
});

test('写真は各節（艦級・装備）の見出しのすぐ下、一番上（艦級は立体か側面図と要点の下）', () => {
  const d = db();
  let n = 0;
  for (const [id, list] of d.mediaFor) {
    if (!d.byId.has(id) || !list.length || /-(ship|ac)-/.test(id)) continue; // 航空機の頁は test/aircraft.test.mjs
    let body = bookBody(d, id);
    if (d.holo.has(id)) {
      assert.ok(body.startsWith(`<figure class="holo" data-holo="${id}">`), `${id} の立体が一番上に無い`);
      body = body.slice(body.indexOf('</figure>') + '</figure>'.length);
    } else if (d.profiles.has(id)) {
      assert.ok(body.startsWith(`<figure class="prof" data-prof="${id}">`), `${id} の側面図が一番上に無い`);
      body = body.slice(body.indexOf('</figure>') + '</figure>'.length);
    }
    if (body.startsWith('<div class="facts">') || /-cls-/.test(id)) {
      assert.ok(body.startsWith('<div class="facts">'), `${id} の要点が図のすぐ下に無い`);
      body = body.slice(body.indexOf('<div class="gallery">'));
    }
    assert.ok(body.startsWith('<div class="gallery">'), `${id} の写真が一番上（側面図のすぐ下）に無い`);
    assert.equal(countOf(body, '<figure class="photo">'), list.length, id);
    n++;
  }
  assert.ok(n > 10);
});

test('条件の画面：最初の画面は一番上に文字の検索（打つと候補）、その下に国と 6 つの探し方', () => {
  const html = page('#/').html;
  assert.deepEqual(FIND_PATHS.map(([k]) => k), ['type', 'class', 'eq', 'hull', 'base', 'unit']);
  for (const [k, t] of FIND_PATHS) assert.ok(html.includes(`<a class="path" href="#/find?by=${k}"><span class="t">${t}</span>`), k);
  assert.match(html, /form class="filters gsearch" data-go="search" data-live="home-hits"/);
  assert.ok(html.indexOf('gsearch') < html.indexOf('class="ctys"') && html.indexOf('class="ctys"') < html.indexOf('class="paths"'));
  assert.match(html, /href="#\/book\/top"/);
});

test('条件の画面：艦種記号 → 艦級と押すと長い頁の節へ飛ぶ。前からある個艦の一覧の URL も開ける', () => {
  const d = db();
  const h1 = page('#/find?by=type').html;
  assert.ok(hrefsIn(h1).includes('#/find?by=type&type=DDG'));
  const h2 = page('#/find?by=type&type=DDG').html;
  assert.ok(hrefsIn(h2).includes('#/book/CN-cls-055'), '艦級を押したら、間の画面を挟まず艦級の節へ飛ぶ');
  assert.ok(hrefsIn(h2).includes('#/book/type-DDG'));
  assert.ok(!hrefsIn(h2).some((h) => h.includes('CN-cls-054A')), 'FFG の艦級が出た');
  const h3 = page('#/find?by=type&type=DDG&cls=CN-cls-055').html;
  assert.ok(hrefsIn(h3).includes('#/book/CN-cls-055'));
  for (const s of d.shipsByClass.get('CN-cls-055')) assert.ok(hrefsIn(h3).includes(`#/book/${s.id}`), s.id);
  assert.match(h3, /<a class="cond" href="#\/find\?by=type&amp;type=DDG"/); // 条件の札（押すと外す）
  // 艦級から
  for (const c of d.classes) {
    const h = page(hashOf('find', null, { by: 'class', cls: c.id })).html;
    assert.ok(hrefsIn(h).includes(`#/book/${c.id}`), c.id);
    for (const s of d.shipsByClass.get(c.id) ?? []) assert.ok(hrefsIn(h).includes(`#/book/${s.id}`), s.id);
  }
});

test('条件の画面：艦番号は数字の入力か桁の札で絞り、どの艦番号でもその艦へ飛べる', () => {
  const d = db();
  const h0 = page('#/find?by=hull').html;
  assert.match(h0, /<input type="hidden" name="by" value="hull" data-f>/);
  assert.match(h0, /name="n" inputmode="numeric"/);
  assert.ok(hrefsIn(h0).includes('#/find?by=hull&n=1'));
  assert.ok(hrefsIn(page('#/find?by=hull&n=1').html).includes('#/find?by=hull&n=10'));
  for (const s of d.ships) {
    const hs = s.hull_numbers ?? [];
    const cur = hs.filter((c) => c.to === undefined);
    const num = (cur[cur.length - 1] ?? hs[hs.length - 1])?.v;
    if (!num) continue;
    const h = page(findHash(s.country, { by: 'hull', n: num })).html;
    assert.ok(hrefsIn(h).includes(`#/book/${s.id}`), `${num} → ${s.id}`);
  }
  assert.match(page('#/find?by=hull&n=99999').html, /該当なし|0 隻/);
});

test('条件の画面：基地は戦区 → 基地 → 艦、部隊は木を辿って、その艦へ飛べる', () => {
  const d = db();
  const idx = baseIndex(d);
  assert.ok(idx.has('CN-unit-ntn') && idx.has('CN-unit-etn') && idx.has('CN-unit-stn'));
  const seen = new Set();
  for (const country of COUNTRY_CODES) {
    const f = (params) => findHash(country, params);
    for (const [th, bases] of baseIndex(d, country)) {
      // 中国は戦区 → 基地、ほかの国は戦区の段を飛ばして基地から
      const thp = th === ALL_BASES ? {} : { th };
      assert.equal(th === ALL_BASES, country !== 'CN', `${country} ${th}`);
      if (th !== ALL_BASES) assert.ok(hrefsIn(page(f({ by: 'base' })).html).includes(f({ by: 'base', th })), th);
      const h1 = page(f({ by: 'base', ...thp })).html;
      for (const [base, ships] of bases) {
        assert.ok(hrefsIn(h1).includes(f({ by: 'base', ...thp, base })), base);
        const h2 = page(f({ by: 'base', ...thp, base })).html;
        for (const s of ships) { assert.ok(hrefsIn(h2).includes(`#/book/${s.id}`), `${base} → ${s.id}`); seen.add(s.id); }
      }
    }
  }
  // 母港のある艦はどれも、どこかの基地から引ける
  for (const s of d.ships) if ((s.homeport ?? []).some((c) => c.to === undefined && !c.role)) assert.ok(seen.has(s.id), s.id);
  // 部隊：海軍 → 北部戦区海軍 → 駆逐艦第1支隊 → 艦
  // 中国は最上位の部隊が 2 つ（海軍と海警）なので、まずそれを選ぶ
  for (const u of ['CN-unit-plan', 'CN-unit-ccg']) assert.ok(hrefsIn(page('#/find?by=unit').html).includes(`#/find?by=unit&unit=${u}`), u);
  assert.ok(hrefsIn(page('#/find?by=unit&unit=CN-unit-plan').html).includes('#/find?by=unit&unit=CN-unit-ntn'));
  assert.ok(hrefsIn(page('#/find?by=unit&unit=CN-unit-ccg').html).includes('#/find?by=unit&unit=CN-unit-ccg-east'));
  assert.ok(hrefsIn(page('#/find?by=unit&unit=CN-unit-ntn').html).includes('#/find?by=unit&unit=CN-unit-ntn-dd1'));
  const leaf = page('#/find?by=unit&unit=CN-unit-ntn-dd1').html;
  for (const s of d.shipsByUnit.get('CN-unit-ntn-dd1')) assert.ok(hrefsIn(leaf).includes(`#/book/${s.id}`), s.id);
  // 所属のある艦はどれも、その部隊の画面から引ける（どの国でも）
  for (const [u, ships] of d.shipsByUnit) {
    const h = page(findHash(d.byId.get(u).country, { by: 'unit', unit: u })).html;
    for (const s of ships) assert.ok(hrefsIn(h).includes(`#/book/${s.id}`), `${u} → ${s.id}`);
  }
});

test('条件の画面：どの札の行き先も読める頁で、長い頁の飛ぶ先は引ける', () => {
  const d = db();
  for (const h of findHashes(d)) {
    for (const x of hrefsIn(page(h).html)) {
      const r = parseHash(x);
      assert.notEqual(r.page, 'notfound', `${h} → ${x}`);
      if (r.page === 'book' && r.id) assert.ok(locate(d, r.id, routeCountry(r)), `${h} → ${x}`);
    }
  }
});

// ---- 段階 13b の審査の直し ----

import { scrollDelta, estimateFor } from '../site/js/scroll.js';
import { tipShift } from '../site/js/tips.js';
import { canonicalHash } from '../site/js/route.js';
import { estimate, EST, shipLinkHtml, homeClass } from '../site/js/book.js';
import { hullResults } from '../site/js/finder.js';

const idsIn = (html) => [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);

test('長い頁：骨組み・全節の中身・全個艦の中身を描いても、同じ id は 2 度出ない', () => {
  const d = db();
  for (const country of COUNTRY_CODES) {
    const scope = countryScope(d, country);
    const all = [render(d, parseHash(`#/book?country=${country}`)).html, ...scope.classes.map((c) => bookBody(d, c.id, country)), ...scope.equipment.map((e) => bookBody(d, e.id, country)), bookBody(d, 'part-src', country), ...scope.ships.map((s) => shipBody(d, s.id))];
    const seen = new Map();
    for (const html of all) for (const id of idsIn(html)) seen.set(id, (seen.get(id) ?? 0) + 1);
    const dup = [...seen].filter(([, n]) => n > 1).map(([id]) => id);
    assert.deepEqual(dup, [], country);
    // その国のどの個艦も行はちょうど 1 つ
    for (const s of scope.ships) assert.equal(seen.get(s.id), 1, s.id);
  }
});

test('長い頁：艦級が割れる個艦は、先頭の艦級の節に行、もう一方には id の無い link の行', () => {
  const d = db();
  const split = d.ships.filter((s) => new Set((s.class ?? []).map((c) => c.v)).size > 1);
  for (const id of ['CN-ship-133-baotou', 'CN-ship-134-shaoxing', 'CN-ship-157', 'CN-ship-163-jiaozuo', 'CN-ship-165-zhanjiang']) assert.ok(split.some((s) => s.id === id), id);
  for (const s of split) {
    const home = homeClass(s);
    assert.ok(bookBody(d, home).includes(`<details class="bk-ship" id="${s.id}">`), s.id);
    for (const other of new Set(s.class.map((c) => c.v))) {
      if (other === home) continue;
      const body = bookBody(d, other);
      assert.ok(!body.includes(`id="${s.id}"`), `${s.id} が ${other} にも id 付きで出る`);
      assert.ok(body.includes(shipLinkHtml(d, s)), `${s.id} の link の行が ${other} に無い`);
    }
  }
  const link = shipLinkHtml(d, d.byId.get('CN-ship-133-baotou'));
  assert.match(link, /^<a class="bk-shiplink" href="#\/book\/CN-ship-133-baotou">/);
  assert.match(link, /DDG-133 包頭（バオトウ）/);
  assert.match(link, /→ ルーヤンⅢ級（052D型） の節/);
  assert.ok(!/\sid=/.test(link));
  assert.deepEqual(locate(d, 'CN-ship-133-baotou'), { sec: homeClass(d.byId.get('CN-ship-133-baotou')), row: 'CN-ship-133-baotou' });
});

test('位置を保つ：送る量（飛んだ直後は飛ぶ先の位置を戻す。ほかは画面より上の節が伸びた分だけ）', () => {
  // 画面より上の節が 700 → 1900 に伸びた：1200 送る
  assert.equal(scrollDelta({ top: -3000, heightBefore: 700, heightAfter: 1900 }), 1200);
  // 縮んだら戻す
  assert.equal(scrollDelta({ top: -10, heightBefore: 900, heightAfter: 600 }), -300);
  // 画面の中・下の節は送らない
  assert.equal(scrollDelta({ top: 0, heightBefore: 700, heightAfter: 1900 }), 0);
  assert.equal(scrollDelta({ top: 400, heightBefore: 700, heightAfter: 1900 }), 0);
  // 飛んだ直後：飛ぶ先が 56 → 1256 へずれたら 1200 送る（上の節の向きに関わらず）
  assert.equal(scrollDelta({ refTopBefore: 56, refTopAfter: 1256, top: 300, heightBefore: 700, heightAfter: 1900 }), 1200);
  assert.equal(scrollDelta({ refTopBefore: 56, refTopAfter: 56, top: -500, heightBefore: 700, heightAfter: 1900 }), 0);
  // 見込みの高さ：幅で係数を選ぶ
  assert.equal(estimateFor({ est: '900', estw: '700' }, 360), 900);
  assert.equal(estimateFor({ est: '900', estw: '700' }, 1280), 700);
  assert.equal(estimateFor({ est: 'x' }, 360), 0);
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  assert.match(css, /\.bk-body, \.bk-sbody \{ display: flow-root; \}/); // 余白が外へ抜けて高さの計算がずれない
});

test('位置を保つ：見込みの高さは実測に合わせた係数で、隻数・値・写真が多い節ほど高い', () => {
  const d = db();
  const c055 = d.byId.get('CN-cls-055');
  const [n, w] = estimate(d, c055);
  assert.ok(n > w && w > 0, `${n} ${w}`); // 狭い幅の方が高い
  const ships = (d.shipsByClass.get('CN-cls-055') ?? []).length;
  assert.ok(n >= EST.cls.narrow[0] + EST.cls.narrow[1] * ships);
  assert.ok(estimate(d, d.byId.get('CN-cls-052D'))[0] > estimate(d, d.byId.get('CN-cls-004'))[0]);
  for (const e of d.equipment) assert.ok(estimate(d, e).every((x) => x > 0), e.id);
  const sk = render(d, parseHash('#/book')).html;
  assert.ok(sk.includes(`data-fill="CN-cls-055" data-est="${n}" data-estw="${w}"`));
});

test('艦番号：打つたびに絞り（# を書き換えて結果だけ描き直す）、決定のボタンでも進める', () => {
  const html = page('#/find?by=hull').html;
  assert.match(html, /<form class="filters hullform" data-list="find" role="search">/); // data-go でない＝打つたびに絞る
  assert.match(html, /<button type="submit">絞る<\/button>/);
  assert.match(html, /<div id="results">/);
  const d = db();
  assert.equal(RESULTS.find(d, { by: 'hull', n: '101' }), hullResults(d, { by: 'hull', n: '101' }));
  assert.ok(hrefsIn(RESULTS.find(d, { by: 'hull', n: '101' })).includes('#/book/CN-ship-101'));
  assert.match(RESULTS.find(d, { by: 'hull', n: ' 10 ' }), /10 の次の桁/); // 前後の空白は除く
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  assert.match(app, /if \(!form \|\| \(form\.dataset\.go && !form\.dataset\.live\)\) return;/); // data-go の無い form は input で絞る
});

test('艦番号：英字の入った番号でも次の札が出て行き止まりにならず、札の文字は esc を通す', () => {
  const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))]));
  const s = raw.ships.find((x) => x.id === 'CN-ship-101');
  s.hull_numbers[s.hull_numbers.length - 1].v = '10A<b>';
  const d = buildDb(raw);
  const h1 = hullResults(d, { n: '10' });
  assert.ok(hrefsIn(h1).includes('#/find?by=hull&n=10A'), '英字の札が無い');
  const h2 = hullResults(d, { n: '10a' }); // 小文字でも
  assert.ok(hrefsIn(h2).some((h) => h.startsWith('#/find?by=hull&n=10A%3C')), '次の札が無い');
  assert.ok(h2.includes('<b>&lt;</b>'), '札の文字が esc されていない');
  assert.ok(!/10A<b><\/b>|<b><b>|10A<b>[^&]/.test(h2.replace(/<b>&lt;<\/b>/g, '')), '生の < が出た');
  const h3 = hullResults(d, { n: '10A<B>' });
  assert.ok(hrefsIn(h3).includes('#/book/CN-ship-101'));
  buildDb(Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))]))); // 出典の記事名を戻す
});

test('艦種記号の訳：吹き出しは画面の幅までで折り返し、右端からはみ出す分は左へずらす', () => {
  assert.equal(tipShift(300, 120, 360), -68); // 300+120=420 → 352 に収める
  assert.equal(tipShift(20, 100, 360), 0);
  assert.equal(tipShift(5, 100, 360), 3); // 左端より左へは出さない
  assert.equal(tipShift(200, 400, 360), -192); // 画面より広くても左端（8px）から
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  const rule = css.slice(css.indexOf('.tcode .tip {'), css.indexOf('}', css.indexOf('.tcode .tip {')));
  assert.match(rule, /max-width: calc\(100vw - 16px\)/);
  assert.match(rule, /white-space: normal/);
});

test('前の形の URL は今の形に書き直す（replaceState）', () => {
  assert.equal(canonicalHash('#/class/CN-cls-055'), '#/book/CN-cls-055');
  assert.equal(canonicalHash('#/ship/CN-ship-101'), '#/book/CN-ship-101');
  assert.equal(canonicalHash('#/source/WE-055'), '#/book/WE-055');
  assert.equal(canonicalHash('#/sources'), '#/book/part-src');
  assert.equal(canonicalHash('#/eq'), '#/book/part-eq');
  assert.equal(canonicalHash('#/eq/CN-eq-HHQ-9'), '#/book/CN-eq-HHQ-9');
  assert.equal(canonicalHash('#/ships?class=CN-cls-055'), '#/find?by=class&cls=CN-cls-055');
  assert.equal(canonicalHash('#/units'), '#/find?by=unit');
  for (const h of ['#/', '#/book/CN-cls-055', '#/find?by=type', '#/search?q=a', '#/class', '#/nope']) assert.equal(canonicalHash(h), null, h);
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  assert.match(app, /const canon = canonicalHash\(location\.hash\);\n\s+if \(canon\) history\.replaceState\(history\.state, '', canon\);/);
});

test('絞る画面：見出しと先頭の条件の札の文言が重ならない。# の印の読み上げ、一覧の名残の見た目が無い', () => {
  for (const [k, t] of FIND_PATHS) {
    const html = page(`#/find?by=${k}`).html;
    assert.match(html, /<h1>探す<\/h1>/);
    assert.ok(!html.includes(`<h1>${t}</h1>`), k);
    assert.ok(html.includes(`<a class="cond" href="#/" title="この条件を外す">${t}<`), k);
  }
  const sk = render(db(), parseHash('#/book')).html;
  assert.ok(sk.includes('aria-label="この場所へのリンク"'));
  assert.ok(!sk.includes('aria-label="この場所への link"'));
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  for (const sel of ['.srcs ', '.tiles', '.tile ', 'data-list="classes"', 'data-list="sources"']) assert.ok(!css.includes(sel), `${sel} が残っている`);
});

// ---- 国の選択 ----

test('国：URL の問い country で持ち、無ければ行の ID の国、それも無ければ中国', () => {
  assert.deepEqual(COUNTRIES.map((c) => c.code), ['CN', 'JP', 'TW', 'KR', 'KP', 'RU', 'US']); // README の「国と範囲」の表の順
  const rc = (h) => routeCountry(parseHash(h));
  assert.equal(rc('#/'), 'CN');
  assert.equal(rc('#/?country=JP'), 'JP');
  assert.equal(rc('#/?country=XX'), 'CN'); // 表に無い国は中国
  assert.equal(rc('#/?country=UA'), 'CN');
  assert.equal(rc('#/book'), 'CN');
  assert.equal(rc('#/book?country=US'), 'US');
  assert.equal(rc('#/book/JP-ship-179-maya'), 'JP'); // 行の ID の国
  assert.equal(rc('#/book/JP-ship-179-maya?country=CN'), 'JP'); // 行の ID の国が先
  assert.equal(rc('#/book/CN-eq-HHQ-9'), 'CN'); // 装備の ID は国を決めない
  assert.equal(rc('#/book/JP-WE-izumo?country=JP'), 'JP'); // 出典は問いの国
  assert.equal(rc('#/find?by=class&cls=KR-cls-KDX-III'), 'KR');
  assert.equal(rc('#/find?by=unit&unit=US-unit-c7f'), 'US');
  assert.equal(rc('#/find?by=base&base=JP-place-yokosuka'), 'JP');
  assert.equal(rc('#/find?by=hull&country=RU&n=5'), 'RU');
  assert.equal(rc('#/unit/KP-unit-esf'), 'KP');
  assert.equal(rc('#/place/UA-place-x'), 'CN');
  assert.equal(idCountry('RU-eq-AK-130'), null);
  // 組み方：中国は問いを付けない。行の ID の # は国を付けない
  assert.deepEqual(countryParams('CN'), {});
  assert.deepEqual(countryParams('JP'), { country: 'JP' });
  assert.deepEqual(countryParams('XX'), {});
  assert.equal(bookHref('JP-ship-179-maya', 'JP'), '#/book/JP-ship-179-maya');
  assert.equal(bookHref('type-DDG', 'JP'), '#/book/type-DDG?country=JP');
  assert.equal(bookHref('part-src', 'CN'), '#/book/part-src');
  assert.equal(bookHref('JP-WE-izumo', 'JP'), '#/book/JP-WE-izumo?country=JP');
  assert.deepEqual(parseHash('#/book/top?country=JP'), { page: 'book', id: 'top', params: { country: 'JP' } });
  assert.deepEqual(parseHash(hashOf('home', null, { country: 'KP' })), { page: 'home', id: null, params: { country: 'KP' } });
});

test('国：最初の画面で国を選べ、国ごとの隻数が分かる。既定は中国', () => {
  const d = db();
  const cty = (html) => /<nav class="ctys" aria-label="国">([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? '';
  for (const country of COUNTRY_CODES) {
    const html = page(country === 'CN' ? '#/' : `#/?country=${country}`).html;
    const nav = cty(html);
    // 7 か国が表の順に並び、どれも件数（隻）と、その国の最初の画面への link を持つ
    const links = [...nav.matchAll(/<a class="cty" href="([^"]*)"( aria-current="true")?>([^<]+)<span class="fn">([\d,]+) 隻<\/span><\/a>/g)];
    assert.deepEqual(links.map((m) => m[3]), COUNTRIES.map((c) => c.name), country);
    for (const [i, c] of COUNTRIES.entries()) {
      assert.equal(links[i][1], c.code === 'CN' ? '#/' : `#/?country=${c.code}`);
      assert.equal(Number(links[i][4].replace(/,/g, '')), countryScope(d, c.code).ships.length, c.code);
    }
    // 選んだ国は 1 つだけ印が付く
    assert.deepEqual(links.filter((m) => m[2]).map((m) => m[3]), [COUNTRIES.find((c) => c.code === country).name]);
    // 探し方・通して読む link はその国のまま
    for (const h of hrefsIn(html).filter((x) => x.startsWith('#/find') || x.startsWith('#/book'))) assert.equal(routeCountry(parseHash(h)), country, `${country}：${h}`);
    // 艦級・個艦の数
    const scope = countryScope(d, country);
    assert.ok(html.includes(`艦級 ${scope.classes.length}・個艦 ${scope.ships.length.toLocaleString('en-US')}`), country);
  }
  // 国の問いの無い最初の画面は中国
  assert.match(cty(page('#/').html), /<a class="cty" href="#\/" aria-current="true">中国</);
  // 探し方は国にあるものだけ（母港の記載の無い国では「基地」を出さない）
  assert.deepEqual(pathsFor(d, 'CN').map(([k]) => k), ['type', 'class', 'eq', 'hull', 'base', 'unit']);
  assert.ok(pathsFor(d, 'KR').some(([k]) => k === 'base'));
  const bare = buildDb({ ...Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))])), ships: d.ships.map((s) => (s.country === 'KR' ? { ...s, homeport: undefined } : s)) });
  assert.ok(!pathsFor(bare, 'KR').some(([k]) => k === 'base'));
  assert.ok(!render(bare, parseHash('#/?country=KR')).html.includes('by=base'));
  assert.match(render(bare, parseHash('#/find?by=base&country=KR')).html, /母港の記載のある艦はありません/);
});

test('国：長い頁と絞る画面は選んだ国の分だけを出す', () => {
  const d = db();
  for (const country of COUNTRY_CODES) {
    const scope = countryScope(d, country);
    const others = d.classes.filter((c) => c.country !== country);
    // 長い頁：その国の艦級だけ。見出しの上に国の範囲の名
    const sk = render(d, parseHash(`#/book?country=${country}`)).html;
    for (const c of others) assert.ok(!sk.includes(`id="${c.id}"`), `${country} の頁に ${c.id}`);
    assert.ok(sk.includes(`<div class="kicker">${COUNTRIES.find((c) => c.code === country).title}</div>`), country);
    assert.equal(sk.includes('id="part-eq"'), scope.equipment.length > 0, country);
    // 絞る画面：どの段の個艦の札も、その国の個艦だけ
    const own = new Set(scope.ships.map((s) => s.id));
    for (const h of findHashes(d).filter((x) => routeCountry(parseHash(x)) === country && !x.includes('by=nope'))) {
      const html = page(h).html;
      for (const x of hrefsIn(html)) {
        const r = parseHash(x);
        if (r.page === 'book' && /-ship-/.test(r.id ?? '')) assert.ok(own.has(r.id), `${h} → ${x}`);
        if (r.page === 'find') assert.equal(routeCountry(r), country, `${h} → ${x}`);
      }
      assert.ok(html.includes(`<div class="kicker">${COUNTRIES.find((c) => c.code === country).title}</div>`), h);
    }
    // 艦級からと艦種記号から：その国のどの艦級・個艦にも行ける
    for (const c of scope.classes) {
      assert.ok(hrefsIn(page(findHash(country, { by: 'class' })).html).includes(`#/book/${c.id}`), c.id);
      const h = page(findHash(country, { by: 'class', cls: c.id })).html;
      for (const s of d.shipsByClass.get(c.id) ?? []) assert.ok(hrefsIn(h).includes(`#/book/${s.id}`), s.id);
    }
  }
  // 中国の長い頁にほかの国の艦級は無く、国の問いの無い長い頁は中国
  assert.ok(!render(d, parseHash('#/book')).html.includes('id="JP-cls-mogami"'));
  assert.equal(render(d, parseHash('#/book')).country, 'CN');
  assert.equal(render(d, parseHash('#/book/JP-ship-179-maya')).country, 'JP');
  // 部隊から：その国の最上位の部隊から（日本は海上自衛隊 → 自衛艦隊 …）
  const ju = page('#/find?by=unit&country=JP').html;
  assert.ok(hrefsIn(ju).includes('#/find?by=unit&country=JP&unit=JP-unit-sdf'));
  assert.ok(!hrefsIn(ju).some((h) => h.includes('CN-unit')));
  // 艦番号から：国を隠した入力で持ち、打つたびの絞り込みもその国
  assert.match(page('#/find?by=hull&country=JP').html, /<input type="hidden" name="country" value="JP" data-f>/);
  assert.ok(!page('#/find?by=hull').html.includes('name="country"'));
  assert.ok(hrefsIn(RESULTS.find(d, { by: 'hull', country: 'JP', n: '179' })).includes('#/book/JP-ship-179-maya'));
  assert.ok(!hrefsIn(RESULTS.find(d, { by: 'hull', n: '179' })).includes('#/book/JP-ship-179-maya'));
  // 基地から：ほかの国は戦区の段が無い
  const jb = page('#/find?by=base&country=JP').html;
  assert.ok(!jb.includes('戦区'));
  assert.ok(hrefsIn(jb).includes('#/find?by=base&country=JP&base=JP-place-yokosuka'));
  assert.match(page('#/find?by=base').html, /<h2>戦区<\/h2>/); // 中国は変えない
});

test('国：戻るの行き先にも選んだ国を付ける', () => {
  const up = (h) => upOf(parseHash(h));
  assert.equal(up('#/?country=JP'), null);
  assert.equal(up('#/book?country=JP'), '#/?country=JP');
  assert.equal(up('#/book/JP-ship-179-maya'), '#/?country=JP');
  assert.equal(up('#/book/CN-ship-101'), '#/');
  assert.equal(up('#/find?by=type&country=JP'), '#/?country=JP');
  assert.equal(up('#/find?by=type&country=JP&type=DDG&cls=JP-cls-maya'), '#/find?by=type&country=JP&type=DDG');
  assert.equal(up('#/find?by=class&cls=JP-cls-maya'), '#/find?by=class&country=JP'); // ID から分かる国も付ける
  assert.equal(up('#/find?by=base&country=JP&base=JP-place-yokosuka'), '#/find?by=base&country=JP');
  assert.equal(up('#/unit/JP-unit-sdf'), '#/find?by=unit&country=JP&unit=JP-unit-sdf');
  assert.equal(up('#/place/JP-place-yokosuka'), '#/find?by=base&country=JP');
  assert.equal(up('#/search?q=x'), '#/');
  // 押し続けると国の最初の画面まで上がる
  const { w, press } = navOn('#/find?by=type&country=US&type=DDG&cls=US-cls-DDG51');
  press();
  assert.equal(w.location.hash, '#/find?by=type&country=US&type=DDG');
  press();
  press();
  assert.equal(w.location.hash, '#/?country=US');
  press();
  assert.equal(w.location.hash, '#/?country=US');
});

test('国：出典の記号は、その国の長い頁の巻末へ飛ぶ。国が変われば長い頁を描き直す', () => {
  const d = db();
  const maya = shipBody(d, 'JP-ship-179-maya');
  const srcs = [...maya.matchAll(/<a class="src" href="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(srcs.length > 0);
  for (const h of srcs) {
    assert.match(h, /\?country=JP$/);
    assert.ok(locate(d, parseHash(h).id, 'JP'), h);
  }
  // 中国の出典の記号は国を付けない（前と同じ URL）
  for (const [, h] of shipBody(d, 'CN-ship-101').matchAll(/<a class="src" href="([^"]+)"/g)) assert.ok(!h.includes('country='), h);
  // 部隊の頁も部隊の国の巻末へ
  for (const [, h] of page('#/unit/US-unit-c7f').html.matchAll(/<a class="src" href="([^"]+)"/g)) assert.ok(locate(d, parseHash(h).id, 'US'), h);
  // 巻末の出典はその国の行が使うもの
  const jpSrc = bookBody(d, 'part-src', 'JP');
  assert.ok(jpSrc.includes('id="s-JP-WE-izumo"'));
  assert.ok(!jpSrc.includes('id="s-WE-055"'));
  assert.equal(locate(d, 'WE-055', 'JP'), null);
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  assert.match(app, /main\.dataset\.view === 'book' && bookKind === bookKindOf\(route\) && bookCountry === routeCountry\(route\)/);
  assert.match(app, /bookBody\(db, el\.dataset\.fill, bookCountry\)/);
  assert.match(app, /locate\(db, id, bookCountry\)/);
});

test('名前の形：ほかの国の個艦と艦級（README の「名前の出し方」）', () => {
  const d = db();
  const r = (id) => d.byId.get(id);
  assert.equal(shipLabel(d, r('JP-ship-179-maya')), 'DDG 179 まや'); // 英字の接頭辞は空白を挟む
  assert.equal(shipLabel(d, r('US-ship-65-benfold')), 'DDG 65 ベンフォルド');
  assert.equal(shipLabel(d, r('TW-ship-1801-keelung')), 'DDG 1801 基隆');
  assert.equal(shipLabel(d, r('RU-ship-550-aleksandrnevskiy')), 'K-550 アレクサンドル・ネフスキー'); // ロシアの潜水艦は「-」
  assert.equal(shipLabel(d, r('KP-ship-51')), '51 崔賢'); // 接頭辞の無い番号は番号だけ
  assert.equal(shipLabel(d, r('RU-ship-564-admiraltributs')), '564 アドミラル・トリブツ');
  assert.equal(shipLabel(d, r('RU-ship-vladivostok')), 'ウラジオストク'); // 番号が無ければ艦名だけ
  assert.equal(shipLabel(d, r('KP-ship-choehyon-3')), '崔賢級 3番艦'); // 番号も艦名も無ければ艦級の名と建造順
  assert.equal(shipLabel(d, r('KR-ship-832-jeju')), 'FFG 832 Jeju'); // 艦名の無い艦はローマ字
  assert.equal(classLabel(r('JP-cls-mogami')), 'もがみ型');
  assert.equal(classLabel(r('KR-cls-KDX-III')), '世宗大王級'); // 自国の文字でなく日本語の名前
  assert.equal(classLabel(r('US-cls-DDG51')), 'アーレイ・バーク級');
  // 中国の形は変えない
  assert.equal(shipLabel(d, r('CN-ship-101')), 'DDG-101 南昌（ナンチャン）');
  assert.equal(shipLabel(d, r('CN-ship-121-changxingdao')), '北救121 長興島（チャンシンダオ）');
  // 個艦の行の艦番号の履歴も同じ書き方
  assert.match(shipBody(d, 'JP-ship-179-maya'), /<span class="hull">DDG 179<\/span>/);
  assert.match(shipBody(d, 'RU-ship-550-aleksandrnevskiy'), /<span class="hull">K-550<\/span>/);
  // 文字の検索は画面の形でも引ける
  assert.ok(hrefsIn(RESULTS.search(d, { q: 'DDG 179' })).includes('#/book/JP-ship-179-maya'));
  assert.ok(hrefsIn(RESULTS.search(d, { q: 'K-550' })).includes('#/book/RU-ship-550-aleksandrnevskiy'));
  // どの国のどの個艦・艦級も見出しを持つ（ID のままにならない）
  for (const s of d.ships) assert.notEqual(shipLabel(d, s), s.id, s.id);
  for (const c of d.classes) assert.notEqual(classLabel(c), c.id, c.id);
});

// ---- 画面の直し（スマホで見た指摘） ----

import { CATEGORY_JA } from '../site/js/labels.js';
import { SISTER_SITES } from '../site/js/config.js';

test('艦種記号から：戦闘艦艇・補助艦艇の見出しの下に 1 行 1 艦種（記号・名前・隻数）。並びは語彙の順', () => {
  const d = db();
  assert.deepEqual(Object.values(CATEGORY_JA), ['戦闘艦艇', '補助艦艇', '海警', '海上民兵', '公船']);
  const vocab = d.shipTypes.map((t) => t.code);
  for (const country of COUNTRY_CODES) {
    const html = page(findHash(country, { by: 'type' })).html;
    assert.ok(!html.includes('class="fchip'), `${country}：札の並びが残っている`);
    const order = bookOrder(d, country).filter((g) => d.typeByCode.has(g.code));
    const seen = [];
    for (const [cat, title] of Object.entries(CATEGORY_JA)) {
      const groups = order.filter((g) => d.typeByCode.get(g.code).category === cat);
      const i = html.indexOf(`<h2>${title}</h2>`);
      if (!groups.length) { assert.equal(i, -1, `${country} ${title}`); continue; }
      assert.ok(i >= 0, `${country}：${title} の見出しが無い`);
      const block = html.slice(i, html.indexOf('</section>', i));
      const rows = [...block.matchAll(/<a class="trow" href="([^"]+)"><span class="tc">([^<]+)<\/span><span class="tn">([^<]+)<\/span><span class="tk">([^<]+)<\/span><\/a>/g)];
      assert.deepEqual(rows.map((m) => m[2]), groups.map((g) => g.code), `${country} ${title}：並び`);
      rows.forEach((m, k) => {
        const g = groups[k];
        assert.equal(m[1].replaceAll('&amp;', '&'), findHash(country, { by: 'type', type: g.code }));
        assert.equal(m[3], g.ja);
        assert.equal(m[4], `${typeShipCount(d, g)} 隻`);
      });
      seen.push(...rows.map((m) => m[2]));
    }
    // 戦闘艦艇が先、語彙の順、その国の艦種をすべて
    assert.deepEqual(seen, vocab.filter((c) => seen.includes(c)), country);
    assert.equal(seen.length, order.length, country);
    if (seen.length && html.includes('<h2>補助艦艇</h2>')) assert.ok(html.indexOf('<h2>戦闘艦艇</h2>') < html.indexOf('<h2>補助艦艇</h2>'), country);
  }
  // 隻数は艦級が割れる個艦を 1 隻に数える
  const ddg = bookOrder(d, 'CN').find((g) => g.code === 'DDG');
  const ids = new Set(ddg.classes.flatMap((c) => (d.shipsByClass.get(c.id) ?? []).map((s) => s.id)));
  assert.equal(typeShipCount(d, ddg), ids.size);
  // 記号の幅をそろえ、隻数は右寄せ
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  assert.match(css, /\.trow \{[^}]*grid-template-columns: 4\.4em minmax\(0, 1fr\) auto/);
  assert.match(css, /\.trow \.tk \{[^}]*text-align: right/);
});

/** 個艦の中身の欄の名前（順に。写真の「写っている物」の欄は除く） */
const dtsOf = (html) => [...html.slice(html.indexOf('<dl class="kv">')).matchAll(/<dt>([^<]+)<\/dt>/g)].map((m) => m[1]);
const SHIP_ROWS = ['艦級', '艦番号', '艦名', '現地名', 'ローマ字', '所属', '母港', '兵装・装備', '状態', '移管先', '建造所', '起工', '進水', '就役', '退役'];

test('個艦の中身：艦級 → 艦番号 → 艦名（読みは同じ行）→ 所属 → 母港 → 兵装・装備 → 状態 → 補足。ピンインは出さない', () => {
  const d = db();
  const withGear = new Set();
  for (const s of d.ships) {
    const html = shipBody(d, s.id);
    const dts = dtsOf(html);
    assert.ok(!dts.includes('ピンイン') && !dts.includes('読み'), s.id);
    assert.deepEqual(dts, SHIP_ROWS.filter((k) => dts.includes(k)), `${s.id}：並び ${dts.join('→')}`);
    if (s.class?.length) assert.equal(dts[0], '艦級', s.id);
    // ピンインの値は画面に出さない（データには残す）
    for (const p of s.name_pinyin ?? []) assert.ok(!html.includes(esc(p.v)), `${s.id}：${p.v}`);
    // 艦名の行に読みを括弧で添え、読みの印も並べる
    if (s.name_ja_kana?.length) {
      const dd = html.slice(html.indexOf('<dt>艦名</dt>'), html.indexOf('</dd>', html.indexOf('<dt>艦名</dt>')));
      assert.ok(dd.includes(`${esc(s.name_ja[0].v)}<span class="kana">（${esc(s.name_ja_kana[0].v)}）</span>`), s.id);
      assert.equal(countOf(dd, 'class="cf cf-'), s.name_ja.length + s.name_ja_kana.length, s.id);
    }
    // 兵装・装備は艦級の値（印つき）。補足は最後
    const cls = d.byId.get(homeClassOf(s));
    const gear = shipGearClaims(cls);
    assert.equal(dts.includes('兵装・装備'), gear.length > 0, s.id);
    if (gear.length) withGear.add(s.country);
    if (s.note) assert.ok(html.trimEnd().endsWith('</details>') && html.lastIndexOf('<summary>補足</summary>') > html.lastIndexOf('</dl>'), s.id);
  }
  // どの国にも兵装・装備の出る個艦がある
  assert.deepEqual([...withGear].sort(), [...COUNTRY_CODES].sort());
  // 太原：艦級 → 艦番号 → 艦名（タイユエン）→ 所属 → 母港 → 兵装・装備 → 状態
  const t = shipBody(d, 'CN-ship-131-taiyuan');
  assert.deepEqual(dtsOf(t), ['艦級', '艦番号', '艦名', '所属', '母港', '兵装・装備', '状態']);
  assert.match(t, /太原<span class="kana">（タイユエン）<\/span>/);
  assert.ok(!t.includes('Tàiyuán'));
  const g = t.slice(t.indexOf('<dt>兵装・装備</dt>'), t.indexOf('<dt>状態</dt>'));
  for (const h of ['武装', 'レーダー']) assert.ok(g.includes(`<div class="gear-h">${h}</div>`), h);
  assert.ok(g.includes('href="#/book/CN-eq-HHQ-9"'));
  assert.ok(g.includes('class="cf cf-'));
  // 搭載機のある艦級は搭載機も添える
  const cv16 = d.ships.find((s) => s.id.startsWith('CN-ship-16'));
  assert.ok(shipBody(d, cv16.id).includes('<div class="gear-h">搭載機</div>'), cv16.id);
});

test('個艦の中身（2026-12-12）：中国以外の国も艦名と読み方を 1 行に。現地名とローマ字は艦名の括弧に入れ、同じ値の行を重ねない', () => {
  const d = db();
  const nameDd = (html) => html.slice(html.indexOf('<dt>艦名</dt>'), html.indexOf('</dd>', html.indexOf('<dt>艦名</dt>')));
  // 韓国：世宗大王（세종대왕・Sejong the Great）
  const kr = shipBody(d, d.ships.find((s) => s.country === 'KR' && s.name_ja?.[0]?.v === '世宗大王').id);
  assert.match(nameDd(kr), /世宗大王<span class="kana">（세종대왕・Sejong the Great）<\/span>/);
  assert.ok(!dtsOf(kr).includes('現地名') && !dtsOf(kr).includes('ローマ字'));
  // 日本：もがみ（Mogami）。現地名は艦名と同じなので括弧に入れない
  const jp = shipBody(d, d.ships.find((s) => s.country === 'JP' && s.name_ja?.[0]?.v === 'もがみ').id);
  assert.match(nameDd(jp), /もがみ<span class="kana">（Mogami）<\/span>/);
  // 米国：ニミッツ（Nimitz）。現地名とローマ字が同じなら 1 つ
  const us = shipBody(d, d.ships.find((s) => s.country === 'US' && s.name_ja?.[0]?.v === 'ニミッツ').id);
  assert.match(nameDd(us), /ニミッツ<span class="kana">（Nimitz）<\/span>/);
  // 台湾：基隆（Kee Lung）。旧名の USS … はローマ字の行に残す
  const tw = shipBody(d, 'TW-ship-1801-keelung');
  assert.match(nameDd(tw), /基隆<span class="kana">（Kee Lung）<\/span>/);
  assert.deepEqual(dtsOf(tw).filter((k) => k === '現地名' || k === 'ローマ字'), ['ローマ字']);
  assert.ok(tw.slice(tw.indexOf('<dt>ローマ字</dt>')).includes('USS Scott'));
  // どの国のどの艦も、括弧に入れた値の印は艦名の行に並び、出典の印は減らない
  for (const s of d.ships.filter((x) => x.country !== 'CN')) {
    const html = shipBody(d, s.id);
    const all = [...(s.name_ja ?? []), ...(s.name_local ?? []), ...(s.name_latin ?? [])].length;
    const dl = html.slice(html.indexOf('<dt>艦名</dt>'), html.indexOf('<dt>所属</dt>') > 0 ? html.indexOf('<dt>所属</dt>') : undefined);
    if (s.name_ja?.length) assert.ok(countOf(dl, 'class="cf cf-') >= all, `${s.id}：印 ${countOf(dl, 'class="cf cf-')} < ${all}`);
  }
});

test('長い頁の区切り：艦級の節の見出しは帯、節どうしは間を空け、開いた個艦は背景と左の線でまとめる', () => {
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  const rule = (sel) => {
    const i = css.indexOf(`${sel} {`);
    assert.ok(i >= 0, `${sel} の規則が無い`);
    return css.slice(i, css.indexOf('}', i));
  };
  assert.match(rule('.bk-cls, .bk-eq'), /margin: 36px 0 0/);
  assert.match(rule('.bk-cls > .bk-h, .bk-eq > .bk-h'), /background: var\(--panel-2\)/);
  assert.match(rule('.bk-cls > .bk-h, .bk-eq > .bk-h'), /box-shadow: inset 3px 0 0 var\(--accent\)/);
  assert.match(rule('.bk-ship'), /border-bottom: 1px solid var\(--line-2\)/);
  const open = rule('.bk-ship[open]');
  assert.match(open, /background: var\(--panel\)/);
  assert.match(open, /box-shadow: inset 3px 0 0 var\(--accent\)/);
  assert.match(open, /margin: 8px 0 12px/);
  assert.match(rule('.bk-ship[open] > summary'), /border-bottom: 1px solid var\(--line-2\)/);
});

test('最初の画面：題の下は説明の文でなく使い方の link。ほかの 2 つのサイトへの link は上の帯だけで、題の下に重ねない（2026-12-13）', () => {
  assert.deepEqual(SISTER_SITES, [['NOTAM Watch', 'https://notam-watch.pages.dev/'], ['東アジア情勢観測', 'https://observatory-watch.pages.dev/'], ['北朝鮮の発射記録', 'https://dprk-bm-log.pages.dev/']]);
  for (const country of COUNTRY_CODES) {
    const html = page(hashOf('home', null, countryParams(country))).html;
    assert.ok(!html.includes('値ごとに出典と確度'), country);
    assert.ok(!html.includes('class="sub"'), country);
    const head = html.slice(0, html.indexOf('</header>'));
    assert.match(head, /<nav class="homelinks" aria-label="案内"><a href="#\/guide">使い方<\/a><\/nav>/);
    for (const [, url] of SISTER_SITES) assert.ok(!html.includes(url), `${country}：${url}`);
  }
});

test('使い方の頁：国・探し方・長い頁・確度・出典・注と補足・写真・利用条件を書き、前の読み方の URL はここへ', () => {
  assert.deepEqual(parseHash('#/guide'), { page: 'guide', id: null, params: {} });
  assert.equal(parseHash('#/about').page, 'guide');
  assert.equal(canonicalHash('#/about'), '#/guide');
  assert.equal(canonicalHash('#/guide'), null);
  assert.equal(upOf(parseHash('#/guide')), '#/');
  const { html, title } = page('#/guide');
  assert.equal(title, '使い方');
  for (const h of ['国を選ぶ', '探す', '長い頁', '値の印', '写真', '立体と側面図', '足どりと編隊', '利用条件']) assert.ok(html.includes(`<h2>${h}</h2>`), h);
  for (const w of ['cf cf-high">高', 'cf cf-medium">中', 'cf cf-low">低', 'class="src"', 'note-mark">注', 'note-mark">補足', 'credit', 'CC BY-SA 4.0', '戦闘艦艇', '補助艦艇']) assert.ok(html.includes(w), w);
  for (const c of COUNTRIES) assert.ok(html.includes(c.name), c.name);
  // 裏方・保険の言い回しを書かない
  const text = html.replace(/<[^>]+>/g, '');
  for (const w of ['GitHub', 'リポジトリ', 'JSON', '.json', 'data/', 'ではありません', 'とは限りません', '非公式', '参考情報', '保証']) assert.ok(!text.includes(w), w);
});

test('関連サイト：上の帯に、東アジア情勢観測・NOTAM Watch・北朝鮮の発射記録への link を新しいタブで出し、狭い画面では 1 つのボタンにまとめる', () => {
  const index = readFileSync(join(ROOT, 'site/index.html'), 'utf8');
  const header = /<header class="top">([\s\S]*?)<\/header>/.exec(index)[1];
  const links = [...header.matchAll(/<a class="tsite" href="([^"]+)" target="_blank" rel="noopener noreferrer" aria-label="([^"（]+)（新しいタブ）"><span class="tl">([^<]+)<\/span><span class="ts">([^<]+)<\/span><span class="tx">↗<\/span><\/a>/g)];
  assert.deepEqual(links.map((m) => m[1]), SISTER_SITES.map(([, url]) => url));
  assert.deepEqual(links.map((m) => m[2]), SISTER_SITES.map(([name]) => name));
  assert.deepEqual(links.map((m) => m[3]), SISTER_SITES.map(([name]) => name));
  assert.deepEqual(links.map((m) => m[4]), ['NOTAM', '情勢観測', '北朝鮮']);
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  assert.match(header, /<button class="tsites" type="button" aria-expanded="false" aria-controls="tsites" aria-label="関連サイト"/);
  assert.match(css, /\.tsites-l \{ display: none; \}/);
  assert.match(css, /@media \(min-width: 720px\) \{ \.tsites \{ display: none; \} \.tsites-l \{ display: flex;/);
  // 狭い画面では名前の方が縮み、ボタンは縮まない
  assert.match(/\.brand \{([^}]+)\}/.exec(css)[1], /min-width: 0;/);
  for (const c of ['tsite', 'tsearch', 'tback']) assert.match(new RegExp(`\\.${c} \\{([^}]+)\\}`).exec(css)[1], /flex: none;/, c);
});

test('出典のまとめ：艦級・装備・個艦の節の末尾に畳んで置き、どの出典の記号も巻末の出典へ飛び、時点の幅を添える', async () => {
  const { srcSummaryHtml, bookBody: body, shipBody: ship, locate: loc } = await import('../site/js/book.js');
  const { buildDb: bd, DATA_FILES: DF } = await import('../site/js/db.js');
  const raw = Object.fromEntries(Object.entries(DF).map(([k, f]) => [k, JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8'))]));
  const d = bd(raw);
  for (const id of ['CN-cls-055', 'JP-cls-DDG-maya', 'CN-eq-HHQ-9']) {
    if (!d.byId.has(id)) continue;
    const html = body(d, id);
    assert.ok(html.includes('<details class="srcsum">'), id);
  }
  const html = ship(d, 'CN-ship-101');
  assert.ok(html.includes('<details class="srcsum">'));
  const one = srcSummaryHtml(d, [d.byId.get('CN-cls-055')], 'CN');
  const hrefs = [...one.matchAll(/class="srcsum-a" href="([^"]+)"/g)].map((m) => decodeURIComponent(m[1].split('/').pop().split('?')[0]));
  assert.ok(hrefs.length > 0);
  for (const s of hrefs) assert.ok(loc(d, s, 'CN'), s);
  assert.match(one, /class="srcsum-d">\d{4}/);
  assert.equal(srcSummaryHtml(d, [{ id: 'X' }], 'CN'), '');
});

test('出典の記号と時点を隠すのは頁の中身（長い頁・部隊・場所の頁）の値の印だけ。使い方の頁の見本の記号は隠さない', () => {
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  assert.match(css, /html:not\(\[data-src="show"\]\) #main \.meta \.src, html:not\(\[data-src="show"\]\) #main \.meta \.asof \{ display: none; \}/);
  assert.ok(!/html:not\(\[data-src="show"\]\) \.(src|asof)/.test(css));
  // 使い方の頁の見本（出典の記号・時点）は値の印（.meta）の外に置く
  const guide = page('#/guide').html;
  assert.ok(guide.includes('class="src"') && guide.includes('class="asof"') && !guide.includes('class="meta"'));
});

// ---- 出典の折りたたみ（2026-12-22）----

/** html の中の、初めから開いている details の class の一覧 */
const openDetails = (html) => [...html.matchAll(/<details class="([^"]+)"[^>]*\sopen/g)].map((m) => m[1]);

test('出典の折りたたみ：写真の出典は初めは畳み、畳んだ 1 行に作者と利用条件の短い名。開いた中に credit・条文・元の頁・題・根拠', () => {
  for (const m of db().media) {
    const html = photoHtml(m);
    const cut = html.indexOf('</summary>');
    const summary = html.slice(html.indexOf('<details class="phsrc"><summary>'), cut);
    const inside = html.slice(cut, html.indexOf('</details>'));
    assert.ok(summary.startsWith('<details class="phsrc"><summary>'), `${m.id}：写真の出典が畳まれていない`);
    assert.equal(countOf(html, '<details'), 1, m.id);
    assert.deepEqual(openDetails(html), [], m.id);
    // 畳んだ 1 行：「写真の出典」・作者・利用条件の短い名・写っている物の確度の印
    assert.ok(summary.includes('<span class="phsrc-l">写真の出典</span>'), m.id);
    assert.ok(summary.includes(`<span class="phsrc-s" title="${esc(m.author)}">${esc(m.author)}</span>`), `${m.id}：畳んだ行に作者（title に全文）が無い`);
    assert.ok(summary.includes(`<span class="phsrc-k" title="${esc(m.license.name)}">${esc(licenseShort(m.license))}</span>`), `${m.id}：畳んだ行の利用条件の短い名（title に全文）が無い`);
    assert.ok(licenseShort(m.license).length > 0 && licenseShort(m.license).length <= 14, `${m.id}：利用条件の短い名「${licenseShort(m.license)}」`);
    assert.equal(countOf(summary, `class="cf cf-${m.conf}"`), 1, m.id);
    assert.ok(!summary.includes('http'), `${m.id}：畳んだ行に URL が出ている`);
    // 開いた中：今までの表示を落とさない
    for (const [what, s] of [['credit', `<div class="credit">${esc(m.credit)}</div>`], ['条文への link', `href="${esc(m.license.url)}"`], ['利用条件の名前', `>${esc(m.license.name)}<`], ['元の頁', `href="${esc(pageHref(m))}"`], ['根拠', esc(m.basis)], ['改変の条件', esc(m.modification)]]) {
      assert.ok(inside.includes(s), `${m.id}：開いた中に ${what} が無い`);
    }
    if (isOldCc(m.license.code)) assert.ok(inside.includes(`題：${esc(m.commons_file)}`), `${m.id}：開いた中に題が無い`);
    // 畳みの外（写真の下）に credit・link の行を出さない
    const outside = html.slice(html.indexOf('<figcaption>'), html.indexOf('<details class="phsrc">'));
    assert.ok(!/credit|class="lic"|元の頁/.test(outside), m.id);
  }
  // 利用条件の短い名：CC は名前のまま、ほかは略す
  assert.equal(licenseShort({ code: 'CC-BY-SA-4.0', name: 'CC BY-SA 4.0' }), 'CC BY-SA 4.0');
  assert.equal(licenseShort({ code: 'PD-USGov', name: 'パブリックドメイン（米国政府の職員が職務で作った著作物。17 U.S.C. §105）' }), 'PD');
  assert.equal(licenseShort({ code: 'PD-self', name: 'パブリックドメイン（作者が PD として公開）' }), 'PD');
  // 短い名はどの写真でも 12 字まで（作者の名に幅を残す）
  for (const m of db().media) assert.ok([...licenseShort(m.license)].length <= 12, `${m.id}：${licenseShort(m.license)}`);
  assert.equal(licenseShort({ code: 'PDL-1.0', name: '公共データ利用規約（第1.0版）（PDL1.0）' }), 'PDL1.0');
  assert.equal(licenseShort({ code: 'X-1', name: '名前（補足）' }), '名前');
  // 畳んだ 1 行は 1 行に収め、長い作者は省略記号。押せる高さ
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  const rule = (sel) => new RegExp(`${sel.replace(/[.>[\]]/g, '\\$&')} \\{([^}]+)\\}`).exec(css)?.[1] ?? '';
  assert.match(rule('.phsrc > summary'), /display: flex;.*min-height: 34px;/);
  assert.match(rule('.phsrc-s'), /min-width: 0;.*white-space: nowrap;.*text-overflow: ellipsis;/);
  assert.match(rule('.phsrc-k'), /flex: none;.*white-space: nowrap;/);
});

test('出典の折りたたみ：個艦の行には写真を出さない（艦級・装備の節の写真は出す。個艦へ飛ぶ先は変わらない）', () => {
  const d = db();
  const withPhoto = [...d.mediaFor].filter(([id, list]) => /-ship-/.test(id) && d.byId.has(id) && list.length);
  assert.ok(withPhoto.length > 50, '写真に写る個艦（depicts）はデータに残す');
  for (const s of d.ships) {
    const html = shipBody(d, s.id);
    assert.ok(!/class="(photo|gallery|ph|ph ph-missing|phsrc)"/.test(html) && !html.includes(MISSING_TEXT), `${s.id} の行に写真が出ている`);
    // 中国とロシアの艦は、値の表の前に足どりの場所がある
    const track = ['CN', 'RU'].includes(s.country) ? `<section class="fl-track" data-track="${s.id}"><p class="fl-note">足どりを読み込み中</p></section>` : '';
    assert.ok(html.startsWith(`${track}<dl class="kv">`), `${s.id} の行が値の表から始まらない`);
  }
  // その写真は艦級の節に出ている
  for (const [id, list] of withPhoto.slice(0, 20)) {
    for (const m of list) {
      const cls = m.depicts.find((x) => /-cls-/.test(x));
      if (cls) assert.ok(bookBody(d, cls).includes(esc(m.credit)), `${m.id} が ${cls} の節に無い`);
    }
    assert.deepEqual(locate(d, id), { sec: homeClassOf(d.byId.get(id)), row: id });
  }
});

test('出典の折りたたみ：側面図の出典・拡大の枠の出典も初めは畳む', async () => {
  const { profileHtml, profileDialogHtml, holoDialogHtml } = await import('../site/js/profile.js');
  const d = db();
  // 描いた艦級の全部に立体があるので、側面図の枠は立体の一覧を外した db（立体が読めないときの画面）で見る
  const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))]));
  const noHolo = buildDb({ ...raw, profiles: buildProfiles(ROOT).index });
  const profOnly = [...noHolo.profiles.keys()].filter((id) => !noHolo.holo.has(id));
  assert.ok(profOnly.length > 0);
  for (const id of profOnly) {
    const p = noHolo.profiles.get(id);
    const html = profileHtml(id, p, 'x');
    assert.ok(html.includes('<figcaption><details class="figsrc"><summary>図の出典</summary><div class="prof-credit">'), `${id} の図の出典が畳まれていない`);
    assert.deepEqual(openDetails(html), []);
    assert.ok(html.includes(esc(p.credit)));
  }
  const p = d.profiles.get('CN-cls-055');
  assert.ok(profileDialogHtml(p, 'x').includes('<div class="prof-dc"><details class="figsrc"><summary>図の出典</summary>'));
  assert.ok(holoDialogHtml(d.holo.get('CN-cls-055'), 'x').includes('<details class="figsrc"><summary aria-label="形の出典と作り方">出典</summary>'));
});

test('出典の折りたたみ：部隊・場所の頁は末尾に「この頁の出典」を畳んで置き、記号は巻末の出典へ飛ぶ', () => {
  const d = db();
  let n = 0;
  for (const r of [...d.units, ...d.places]) {
    const html = page(hrefOf(r.id)).html;
    const used = new Set();
    const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if ('v' in x && Array.isArray(x.src)) x.src.forEach((s) => used.add(s)); else Object.values(x).forEach(walk); } };
    walk(r);
    if (!used.size) continue;
    n++;
    assert.match(html, /<details class="srcsum"><summary><span>この頁の出典<\/span><span class="srcsum-c">\d+<\/span><\/summary>/, r.id);
    assert.ok(html.trimEnd().endsWith('</ul></details>'), `${r.id}：出典のまとめが頁の末尾に無い`);
    assert.deepEqual(openDetails(html), [], r.id);
    const hrefs = [...html.matchAll(/class="srcsum-a" href="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(new Set(hrefs.map((h) => parseHash(h).id)), used, r.id);
    for (const h of hrefs) {
      const route = parseHash(h);
      assert.ok(locate(d, route.id, routeCountry(route)), `${r.id}：${h} の飛ぶ先が無い`);
    }
    // 確度の印は claim の数だけ出したまま
    assert.ok(countOf(html, 'class="cf cf-') > 0, r.id);
  }
  assert.ok(n > 50);
});

test('出典の折りたたみ：巻末の出典は部ごと畳み、出典の部・出典の行へ飛ぶと開いてから飛ぶ', () => {
  const d = db();
  for (const country of COUNTRY_CODES) {
    const sk = bookSkeleton(d, country);
    const n = countryScope(d, country).sources.length;
    assert.match(sk, new RegExp(`<section class="bk-part" id="part-src"><details class="bk-srcfold"><summary><h2 class="bk-th">.*?<span class="bk-tja">出典</span><span class="bk-n">${n}</span></h2></summary>\\s*<div class="bk-body" data-fill="part-src" [^>]*></div>\\s*</details></section>`), country);
    assert.deepEqual(openDetails(sk), [], country);
    assert.ok(!sk.includes('class="bk-src"'), `${country}：骨組みに出典の行が出ている`);
  }
  // 開いた中身は今までと同じ（記事名・URL・取得日・利用条件）
  const body = bookBody(d, 'part-src', 'CN');
  assert.equal(countOf(body, '<div class="bk-src" id="s-'), countryScope(d, 'CN').sources.length);
  // 飛ぶ先：出典の行は出典の部の中、出典の部はそれ自身
  assert.deepEqual(locate(d, 'WE-055', 'CN'), { sec: 'part-src', row: 's-WE-055' });
  assert.deepEqual(locate(d, 'part-src', 'CN'), { sec: null, row: 'part-src' });
  assert.deepEqual(parseHash('#/source/WE-055'), { page: 'book', id: 'WE-055', params: {} });
  // 起動の側：飛ぶ前に出典の部を開き、見出しを押して開いたら中身を描く
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  const jump = app.slice(app.indexOf('function jump(id)'), app.indexOf('function draw()'));
  assert.match(jump, /if \(loc\.sec === 'part-src' \|\| loc\.row === 'part-src'\) openSources\(\);/);
  assert.ok(jump.indexOf('openSources()') < jump.indexOf('scrollIntoView'), '開く前に飛んでいる');
  assert.match(app, /function openSources\(\) \{[^}]*d\.open = true;\s*fill\(d\.querySelector\('\.bk-body\[data-fill\]'\)\);/);
  assert.match(app, /classList\?\.contains\('bk-srcfold'\) && ev\.target\.open\) fill\(/);
});

test('出典の折りたたみ：どの頁でも、出典・利用条件・作者の文は初めは畳まれている（開いた details が無い）', () => {
  const d = db();
  for (const country of COUNTRY_CODES) {
    const scope = countryScope(d, country);
    const all = [bookSkeleton(d, country), ...scope.classes.map((c) => bookBody(d, c.id, country)), ...scope.equipment.map((e) => bookBody(d, e.id, country))];
    for (const html of all) {
      assert.deepEqual(openDetails(html), []);
      // 写真・図の credit は畳みの中にだけある
      for (const cls of ['credit', 'prof-credit', 'holo-plan', 'holo-note']) {
        for (const m of html.matchAll(new RegExp(`<div class="${cls}"`, 'g'))) {
          const before = html.slice(0, m.index);
          assert.ok(before.lastIndexOf('<details class="phsrc">') > before.lastIndexOf('</figure>') || before.lastIndexOf('<details class="figsrc') > before.lastIndexOf('</figure>'), `${country}：.${cls} が畳みの外にある`);
        }
      }
    }
  }
});

test('探す画面：艦級・戦区・基地・部隊・個艦の選択はどれも 1 行 1 項目の一覧（札の並びではない）', () => {
  for (const country of COUNTRY_CODES) {
    for (const by of ['class', 'base', 'unit']) {
      const html = page(findHash(country, { by })).html;
      if (html.includes('class="none"') && !html.includes('class="tlist')) continue;
      assert.ok(html.includes('<div class="tlist'), `${country} ${by}：一覧が無い`);
      assert.ok(!/class="fchip(?! fgo)[^"]*"[^>]*>[^<]*<span class="fn">/.test(html), `${country} ${by}：数つきの札が残っている`);
    }
  }
  const html = page(findHash('CN', { by: 'type', type: 'DDG', cls: 'CN-cls-055' })).html;
  assert.match(html, /<div class="tlist ships"><a class="trow" href="[^"]+"><span class="tc">DDG-101<\/span><span class="tn">/);
});

test('艦級の節：概要・諸元・武装・個艦などは初めは全部畳み、見出しの横に要約', () => {
  const d = db();
  const body = bookBody(d, 'CN-cls-055');
  for (const t of ['諸元', '武装', '搭載機器']) assert.ok(body.includes(`"><summary><h2>${t}</h2>`), t);
  assert.ok(!/<details class="sec sec-fold"[^>]* open/.test(body));
  assert.match(body, /<h2>諸元<\/h2><span class="fold-d">満載 [^<]+（割れ）・全長 [^<]+ m<\/span>/);
  assert.match(body, /<details class="sec sec-fold" data-k="over"><summary><h2>概要<\/h2><span class="fold-d">DDG ミサイル駆逐艦・就役中</);
  assert.match(body, /<details class="sec sec-fold sec-wide" data-k="ships"><summary><h2>個艦 \d+<\/h2><span class="fold-d">就役中 \d+/);
  // 装備も同じ形：道筋・要点と飛ぶ札・畳んだ概要・性能・載せている艦級
  const eq = bookBody(d, 'CN-eq-H-PJ-26');
  for (const [k, t] of [['over', '概要'], ['specs', '性能'], ['ships', '載せている艦級 \\d+']]) assert.match(eq, new RegExp(`data-k="${k}"><summary><h2>${t}</h2>`));
  assert.ok(eq.includes('class="facts-go"') && eq.includes('data-go="ships"'));
  assert.ok(!/<section class="sec[^"]*"><h2>(概要|性能|載せて)/.test(eq));
  assert.match(body, /<h2>武装<\/h2><span class="fold-d">H\/PJ-45 130 mm・/); // 武装は名前の並び
});

// ---- 艦級の解説 ----

import { addArticles, articleSources, withEquipmentArticles } from '../site/js/db.js';
import { articleHtml, srcSummaryHtml as srcSummary } from '../site/js/book.js';
import { ARTICLE_DIR, ARTICLE_INDEX } from '../site/js/config.js';

/** 国ごとの解説（公開の出力と同じ中身：data/articles/<国>.json に、その国の頁に載る装備の解説を合わせる） */
const readArticles = (name) => {
  const p = join(ROOT, 'data', ARTICLE_DIR, `${name}.json`);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {};
};
const articlesByCountry = () => withEquipmentArticles(db(), Object.fromEntries(COUNTRY_CODES.map((c) => [c, readArticles(c)])), readArticles('equipment'));
/** 解説を読んだ後の db（公開の出力と同じく、使う出典の一覧を渡し、国ごとの解説を足す）。countries を絞れば、その国だけ読んだ状態 */
function dbWithArticles(countries = COUNTRY_CODES) {
  const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))]));
  const all = articlesByCountry();
  const d = buildDb({ ...raw, profiles: buildProfiles(ROOT).index, holo: buildHolo(ROOT).index, articleIndex: articleSources(all) });
  for (const c of countries) addArticles(d, c, all[c]);
  return d;
}
let artDbCache;
const artDb = () => (artDbCache ??= dbWithArticles());

test('解説：艦級の節で写真のすぐ下・「概要」の表の上に出し、初めは 1 節目だけ。「続きを読む」に残りの節の名を並べ、開くと小見出し付き', () => {
  const d = artDb();
  const secs = d.articles.get('CN-cls-055');
  assert.equal(secs[0].role, '概要');
  const body = bookBody(d, 'CN-cls-055');
  const at = body.indexOf('<section class="sec art" data-k="art"><h2>解説</h2>');
  assert.ok(at > 0);
  assert.ok(body.indexOf('class="gallery"') < at && body.indexOf('class="holo') < at, '図と写真の後');
  assert.ok(at < body.indexOf('<h2>概要</h2>'), '「概要」の表の前');
  const html = articleHtml(d, 'CN-cls-055');
  const [lead, more] = html.split('<details class="art-more">');
  assert.ok(lead.includes(esc(secs[0].v)), '1 節目の本文は畳まない');
  for (const c of secs.slice(1)) {
    assert.ok(!lead.includes(esc(c.v)) && more.includes(`<p class="art-p">${esc(c.v)}`), c.role);
    assert.match(more, new RegExp(`<h3 class="art-h">${c.role}<span class="cf cf-${c.conf}"`), `${c.role} の小見出しの横に確度の印`);
  }
  assert.ok(!html.includes('<details class="art-more" open'), '初めは閉じる');
  assert.ok(more.startsWith(`<summary><span class="art-more-l">続きを読む</span><span class="art-more-n">（${secs.slice(1).map((c) => c.role).join('・')}）</span></summary>`));
  // 確度の印は節の数だけ。1 節目の印は本文の末尾
  assert.equal(countOf(html, 'class="cf cf-'), secs.length);
  assert.match(lead, new RegExp(`<span class="art-c"><span class="cf cf-${secs[0].conf}"`));
});

test('解説：値ごとの出典の記号と時点は値の印（.meta）の中に置き、表示の設定に従う（既定は隠す）', () => {
  const d = artDb();
  const html = articleHtml(d, 'JP-cls-izumo');
  const secs = d.articles.get('JP-cls-izumo');
  const metas = [...html.matchAll(/<span class="meta art-m">(.*?)<\/span><\/p>/g)].map((m) => m[1]);
  assert.equal(metas.length, secs.length);
  secs.forEach((c, i) => {
    assert.equal(countOf(metas[i], '<a class="src"'), c.src.length, c.role);
    assert.ok(metas[i].includes(`<span class="asof">${c.asof}</span>`));
  });
  // .meta の外に出典の記号・時点を置かない（css が #main .meta .src・.asof を隠す）
  const outside = html.replace(/<span class="meta art-m">.*?<\/span><\/p>/g, '</p>');
  assert.ok(!outside.includes('class="src"') && !outside.includes('class="asof"'));
  // 日本の艦級の出典の記号は日本の長い頁の巻末へ飛ぶ
  const body = bookBody(d, 'JP-cls-izumo', 'JP');
  assert.ok(body.includes(`<a class="src" href="${bookHref('JP-WJ-izumo', 'JP')}"`));
});

test('解説：解説の無い艦級は何も出さない。1 節だけの解説は「続きを読む」を出さない。文字は esc に通す', () => {
  const d = { ...artDb(), articles: new Map(artDb().articles) };
  // 全艦級に解説が入っているときは、写しから 1 艦級の解説を外して「無い艦級」を作る
  const none = d.classes.find((c) => !d.articles.has(c.id)) ?? d.classes.find((c) => c.id === 'US-cls-SSN23');
  d.articles.delete(none.id);
  assert.equal(articleHtml(d, none.id), '');
  assert.ok(!bookBody(d, none.id, none.country).includes('class="sec art"'));
  // 解説を読んでいない db でも同じ（どの節にも出ない）
  assert.ok(!bookBody(db(), 'CN-cls-055').includes('class="sec art"'));
  const fake = { articles: new Map([['X', [{ role: '概要', v: '<b>1 & 2</b>', src: ['A'], conf: 'low', asof: '2026-12-22' }]]]) };
  const html = articleHtml(fake, 'X');
  assert.ok(html.includes('&lt;b&gt;1 &amp; 2&lt;/b&gt;') && !html.includes('<b>'));
  assert.ok(!html.includes('art-more'));
  const two = { articles: new Map([['X', [...fake.articles.get('X'), { role: '<i>設計</i>', v: '本文', src: ['A'], conf: 'low', asof: '2026-12-22' }]]]) };
  assert.ok(articleHtml(two, 'X').includes('（&lt;i&gt;設計&lt;/i&gt;）') && !articleHtml(two, 'X').includes('<i>'));
});

test('解説：節の末尾の「この節の出典」に解説の出典も数える', () => {
  const d = artDb();
  const c = d.byId.get('CN-cls-055');
  const secs = d.articles.get(c.id);
  const onlyArticle = [...new Set(secs.flatMap((x) => x.src))].filter((s) => {
    let used = false;
    eachClaimOf(c, (x) => { if (x.src.includes(s)) used = true; });
    return !used;
  });
  assert.ok(onlyArticle.includes('WJ-055'), '解説だけが使う出典がある');
  const body = bookBody(d, c.id);
  const sum = body.slice(body.indexOf('<details class="srcsum">'));
  for (const s of onlyArticle) assert.ok(sum.includes(`class="srcsum-a" href="${esc(bookHref(s, 'CN'))}">${s}</a>`), s);
  // 件数：表の値と解説の節を合わせた数
  const n = (s) => { let k = 0; eachClaimOf([c, secs], (x) => { if (x.src.includes(s)) k++; }); return k; };
  assert.ok(sum.includes(`>WE-055</a>`) && new RegExp(`>WE-055</a>.*?<span class="srcsum-n">${n('WE-055')} 件</span>`).test(sum));
  assert.equal(srcSummary(d, [c, secs], 'CN'), sum.slice(0, sum.indexOf('</details>') + '</details>'.length));
});

test('解説：解説だけが使う出典も、その国の巻末の出典に載り、# で引ける（ほかの国の頁には載せない。解説を読む前から分かる）', () => {
  const all = articlesByCountry();
  const index = articleSources(all);
  assert.deepEqual(Object.keys(index), COUNTRY_CODES);
  assert.ok(index.JP.includes('JP-WJ-izumo') && index.CN.includes('WJ-055') && !index.CN.includes('JP-WJ-izumo'));
  assert.deepEqual(index.TW, [...index.TW].sort());
  // 日本の解説をまだ読んでいない（中国だけ読んだ）db でも、出典の国は決まっている
  const d = dbWithArticles(['CN']);
  assert.ok(!d.articles.has('JP-cls-izumo') && d.articles.has('CN-cls-055'));
  assert.deepEqual([...d.srcCountries.get('JP-WJ-izumo')], ['JP']);
  assert.ok(locate(d, 'JP-WJ-izumo', 'JP') && !locate(d, 'JP-WJ-izumo', 'CN'));
  assert.ok(countryScope(d, 'JP').sources.some((s) => s.id === 'JP-WJ-izumo'));
  assert.ok(!countryScope(d, 'CN').sources.some((s) => s.id === 'JP-WJ-izumo'));
  // 読んだ後は、巻末の出典の行に使う行の数が出る
  const full = artDb();
  assert.ok(full.srcUses.get('JP-WJ-izumo').has('JP-cls-izumo'));
  assert.match(bookBody(full, 'part-src', 'JP'), /id="s-JP-WJ-izumo">[\s\S]*?・1 行で使用/);
  // 一覧の無い db（解説なし）は今までと同じ
  assert.equal(db().articles.size, 0);
});

test('解説：崩れた中身（配列でない・別の国の艦級・無い艦級・本文の無い節）は足さず、頁は描ける', () => {
  const d = dbWithArticles([]);
  addArticles(d, 'CN', null);
  addArticles(d, 'JP', ['x']);
  addArticles(d, 'KR', {
    'CN-cls-055': [{ role: '概要', v: '別の国のファイル', src: ['WE-055'], conf: 'low' }],
    'KR-cls-nope': [{ role: '概要', v: '無い艦級', src: ['WE-055'], conf: 'low' }],
    'KR-ship-nope': 'x',
  });
  const kr = d.classes.find((c) => c.country === 'KR');
  addArticles(d, 'KR', { [kr.id]: [{ role: '概要', v: '', src: [] }, null, { role: '概要', src: ['X'] }] });
  assert.equal(d.articles.size, 0);
  assert.deepEqual([...d.articlesLoaded].sort(), ['CN', 'JP', 'KR']);
  assert.ok(bookBody(d, kr.id, 'KR').length > 0);
  assert.deepEqual(articleSources({ CN: null, JP: { a: 'x', b: [null, { src: ['S'] }] } }), { CN: [], JP: ['S'] });
});

test('解説：どの国の長い頁も、解説を足した後で骨組みと全節が描け、解説のある艦級の節には必ず解説が出る', () => {
  const d = artDb();
  let n = 0;
  for (const country of COUNTRY_CODES) {
    assert.ok(bookSkeleton(d, country).length > 0, country);
    const scope = countryScope(d, country);
    for (const c of [...scope.classes, ...scope.equipment]) {
      const body = bookBody(d, c.id, country);
      assert.equal(body.includes('<section class="sec art" data-k="art">'), d.articles.has(c.id), c.id);
      if (d.articles.has(c.id)) n++;
    }
  }
  // 装備の解説は、載せる国のどの頁にも出る（2 つ以上の国の頁に出る装備がある）
  assert.equal(n, Object.values(articlesByCountry()).reduce((k, a) => k + Object.keys(a).length, 0), 'data の解説がすべて出る');
  assert.ok(n >= d.articles.size);
});

test('解説：長い頁の高さの見込みに解説の分（閉じた所）を足す。解説の無い艦級は変わらない', () => {
  const plain = db();
  const d = { ...artDb(), articles: new Map(artDb().articles) };
  for (const id of ['CN-cls-055', 'JP-cls-izumo', 'CN-cls-022']) {
    const [n0, w0] = estimate(plain, plain.byId.get(id));
    const [n1, w1] = estimate(d, d.byId.get(id));
    const lead = [...d.articles.get(id)[0].v].length;
    // 狭い画面は 1 行 30 字・28px、見出しと余白 59px、「続きを読む」の行
    assert.ok(n1 - n0 >= EST.art.narrow[0] + Math.ceil(lead / EST.art.narrow[1]) * EST.art.narrow[2], id);
    assert.ok(w1 - w0 > 0 && w1 - w0 < n1 - n0, `${id}：広い画面は 1 行が長い分だけ低い`);
  }
  // 全艦級に解説が入っているときは、写しから 1 艦級の解説を外して「無い艦級」を作る
  const none = d.classes.find((c) => !d.articles.has(c.id)) ?? d.classes.find((c) => c.id === 'US-cls-SSN23');
  d.articles.delete(none.id);
  assert.deepEqual(estimate(d, none), estimate(plain, plain.byId.get(none.id)));
  // 見本の 055 は、幅 390px で測った 347px・1280px で測った 246px（2026-12-23）と 4px までで合う
  const [n0, w0] = estimate(plain, plain.byId.get('CN-cls-055'));
  const [n1, w1] = estimate(d, d.byId.get('CN-cls-055'));
  assert.ok(Math.abs(n1 - n0 - 347) <= 4 && Math.abs(w1 - w0 - 246) <= 4, `${n1 - n0}・${w1 - w0}`);
});

test('解説：公開の出力に、どの国の解説のファイル（無い国は空）と、解説が使う出典の一覧がある', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-art-'));
  try {
    await buildSite(join(out, 'dist'));
    const all = articlesByCountry();
    for (const c of COUNTRY_CODES) {
      assert.deepEqual(JSON.parse(readFileSync(join(out, 'dist', 'data', ARTICLE_DIR, `${c}.json`), 'utf8')), all[c], c);
    }
    assert.deepEqual(JSON.parse(readFileSync(join(out, 'dist', ARTICLE_INDEX), 'utf8')), articleSources(Object.fromEntries(COUNTRY_CODES.map((c) => [c, { ...all[c], ...Object.fromEntries(Object.entries(readJson('data/articles/aircraft.json')).filter(([id]) => id.startsWith(`${c}-ac-`))) }])))); // 航空機の解説の出典は機種の国に数える
    // 解説を classes.json に混ぜない（長い頁はその国の分だけを読む）
    assert.ok(!readFileSync(join(out, 'dist/data/classes.json'), 'utf8').includes(all.CN['CN-cls-055'][0].v.slice(0, 20)));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('解説：画面は長い頁を描く前にその国の解説だけを読み、読めなくても頁を描く', () => {
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  assert.match(app, /fetch\(`\$\{DATA_BASE\}\$\{ARTICLE_DIR\}\$\{country\}\.json`\)\.then\(\(r\) => \(r\.ok \? r\.json\(\) : \{\}\)\)\.catch\(\(\) => \(\{\}\)\)/);
  assert.match(app, /if \(route\.page === 'book' && !db\.articlesLoaded\.has\(routeCountry\(route\)\)\) \{/);
  // 読み終えたとき、# がまだその国の長い頁のときだけ描く（読み込みの間に移った別の頁を描き直さない）
  const then = /fetchArticles\(country\)\.then\(\(a\) => \{([\s\S]*?)\}\);/.exec(app)[1];
  assert.match(then, /if \(onBookOf\(location\.hash, country\)\) draw\(\);/);
  assert.equal(countOf(then, 'draw()'), 1, '条件なしの draw() を置かない');
  assert.ok(!Object.values(DATA_FILES).some((f) => f.includes('articles')), '起動のときに全部の国の解説を読まない');
  assert.ok(app.includes('ARTICLE_INDEX'));
});

test('解説：「続きを読む」は押せる大きさ（44px 以上）で、本文は表の値と同じ大きさで行間を広く', () => {
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  assert.match(/\.art-more > summary \{([^}]+)\}/.exec(css)[1], /min-height: 44px;/);
  assert.match(/\.bk-body \.art \.art-p \{([^}]+)\}/.exec(css)[1], /font-size: 15px; line-height: 1\.85;/);
  assert.match(css, /\.art-more > summary::-webkit-details-marker \{ display: none; \}/);
});

test('解説：装備の節も、写真の後・「概要」の表の前に解説を出し、出典を「この節の出典」に数える。載せる国の頁だけ', () => {
  const d = dbWithArticles([]);
  const e = d.byId.get('FR-eq-DUBV-23'); // 中国の艦級だけが載せる外国の装備
  assert.deepEqual([...d.eqCountries.get(e.id)], ['CN']);
  const src = ['JP-WJ-izumo'];
  const secs = [{ role: '概要', v: '装備の解説（試験の文）', src, conf: 'low', asof: '2026-12-22' }, { role: '名前の由来', v: '由来（試験の文）', src, conf: 'low', asof: '2026-12-22' }];
  const by = withEquipmentArticles(d, { CN: {}, RU: {} }, { [e.id]: secs });
  assert.deepEqual(by, { CN: { [e.id]: secs }, RU: {} }, '外国の装備でも、載せている艦級の国の頁の解説に入る');
  addArticles(d, 'RU', { [e.id]: secs });
  assert.ok(!d.articles.has(e.id), '載せない国の頁には足さない');
  const [n0] = estimate(d, e);
  addArticles(d, 'CN', by.CN);
  const body = bookBody(d, e.id, 'CN');
  const at = body.indexOf('<section class="sec art" data-k="art"><h2>解説</h2>');
  assert.ok(at >= 0 && at < body.indexOf('<h2>概要</h2>') && body.indexOf('class="gallery"') < at);
  assert.ok(body.includes('（名前の由来）') && body.slice(body.indexOf('class="srcsum"')).includes('>JP-WJ-izumo</a>'));
  assert.ok(estimate(d, e)[0] > n0, '高さの見込みに解説の分を足す');
});

test('使い方の頁：「解説」の説明（運営が書いた文・CC BY-SA 4.0・数字はデータベースの値・割れは割れと書く）', () => {
  const { html } = page('#/guide');
  const sec = /<h2>解説<\/h2>([\s\S]*?)<\/section>/.exec(html)[1];
  for (const w of ['続きを読む', '運営が書いた文章', 'Wikipedia', 'CC BY-SA 4.0', 'このデータベースの値に合わせ', '割れる', '確度', 'この節の出典']) assert.ok(sec.includes(w), w);
  assert.ok(html.indexOf('<h2>長い頁</h2>') < html.indexOf('<h2>解説</h2>') && html.indexOf('<h2>解説</h2>') < html.indexOf('<h2>値の印</h2>'));
});

test('解説：遅れて届いた解説で描き直すのは、# がまだその国の長い頁のときだけ（使い方・ほかの国・最初の画面へ移っていたら描かない）', () => {
  // 再現：中国の長い頁 → #/book?country=JP（読み込み中）→ すぐ #/guide。読み終えても使い方の頁を描き直さない
  assert.equal(onBookOf('#/guide', 'JP'), false);
  assert.equal(onBookOf('#/', 'JP'), false);
  assert.equal(onBookOf('#/?country=JP', 'JP'), false);
  assert.equal(onBookOf('#/find?by=type&country=JP', 'JP'), false);
  assert.equal(onBookOf('#/unit/JP-unit-jmsdf', 'JP'), false);
  assert.equal(onBookOf('#/book', 'JP'), false, '中国の長い頁へ戻っていた');
  assert.equal(onBookOf('#/book/CN-cls-055', 'JP'), false);
  assert.equal(onBookOf('#/nope', 'JP'), false);
  // まだその国の長い頁（別の節へ飛んでいても）なら描く
  assert.equal(onBookOf('#/book?country=JP', 'JP'), true);
  assert.equal(onBookOf('#/book/JP-cls-izumo', 'JP'), true);
  assert.equal(onBookOf('#/book/part-src?country=JP', 'JP'), true);
  assert.equal(onBookOf('#/class/JP-cls-izumo', 'JP'), true, '前の形の # も長い頁');
  assert.equal(onBookOf('#/book', 'CN'), true);
  assert.equal(onBookOf('#/book/CN-ship-101', 'CN'), true);
});

// ---- 使いやすさ（2026-12-23）：要点・検索・下の帯・目次 ----

import { factsOf } from '../site/js/book.js';
import { barHtml, tocHtml, tocListHtml, currentIndex } from '../site/js/bar.js';
import { searchAll } from '../site/js/search.js';
import { homeHits, HOME_HITS } from '../site/js/finder.js';

test('要点：代表の値を約・以上・割れと確度つきで出す。VLS は前後と種類を足し合わせず並べる', () => {
  const d = db();
  const of = (id) => Object.fromEntries(factsOf(d, d.byId.get(id)));
  const a = of('CN-cls-055');
  assert.deepEqual([a['満載排水量'].split, a['速力'].v, a['乗員'].v, a.VLS.v], [true, '30 kn 以上', '約 300 名', '112 セル']);
  assert.equal(of('US-cls-DDG51').VLS.v, '29＋61 セル');
  const k = of('KR-cls-KDX-III').VLS;
  assert.deepEqual([k.v, k.role], ['48＋32＋48 セル', 'Batch-I'], '役目の付いた値だけなら、役目を添える');
  for (const c of d.classes) for (const [l, f] of factsOf(d, c)) assert.ok(f.v && ['high', 'medium', 'low'].includes(f.conf) && !/undefined|NaN|object/.test(f.v), `${c.id} ${l} ${f.v}`);
  assert.equal(of('CN-cls-052').VLS, undefined, 'VLS の無い艦級に出さない');
});

test('要点の乗員：士官と兵の内訳しか無いときは、士官だけを全体のように見せず全部を並べる', () => {
  const d = db();
  const crew = (id) => Object.fromEntries(factsOf(d, d.byId.get(id)))['乗員'].v;
  assert.equal(crew('TW-cls-keelung'), '士官 31／下士官・兵 332 名');
  let n = 0;
  for (const c of d.classes) {
    const cs = c.specs?.crew ?? [];
    if (!cs.length || cs.some((x) => x.role === undefined) || !cs.every((x) => /士官|兵/.test(x.role))) continue;
    n++;
    for (const x of cs) assert.ok(crew(c.id).includes(x.role), `${c.id} ${x.role}`);
  }
  assert.ok(n >= 9);
});

test('要点の札：飛ぶ先の節が必ずある', () => {
  const d = dbWithArticles();
  let n = 0;
  for (const c of d.classes) {
    const body = bookBody(d, c.id);
    for (const m of body.matchAll(/data-go="(\w+)"/g)) { n++; assert.ok(body.includes(`data-k="${m[1]}"`), `${c.id} ${m[1]}`); }
  }
  assert.ok(n > 500);
});

test('検索：ぴったり合う艦番号・型式を先に出し、最初の画面の候補は種類ごとに上限まで', () => {
  const d = db();
  assert.equal(searchAll(d, '  '), null);
  assert.equal(searchAll(d, '055').classes[0].id, 'CN-cls-055');
  const r = searchAll(d, '101');
  assert.ok(r.shipsFirst);
  assert.ok(r.ships[0].hull_numbers.some((h) => String(h.v) === '101'), r.ships[0].id);
  const html = homeHits(d, { q: '1' });
  assert.equal(countOf(html, 'class="c-hull"'), HOME_HITS);
  assert.ok(html.includes('すべての結果'));
  assert.ok(homeHits(d, { q: 'そんな艦は無い' }).includes('該当なし'));
  assert.ok(!homeHits(d, { q: '<img src=x onerror=alert(1)>' }).includes('<img'));
});

test('目次：国のどの艦級・装備へも行け、いま読んでいる節に印。絞ると艦番号・艦名の合う個艦も出す', () => {
  const d = db();
  for (const country of COUNTRY_CODES) {
    const links = hrefsIn(tocHtml(d, country, null));
    const scope = countryScope(d, country);
    for (const r of [...scope.classes, ...scope.equipment]) assert.ok(links.includes(bookHref(r.id, country)), r.id);
    for (const c of COUNTRY_CODES) assert.ok(links.includes(bookHref('top', c)), c);
  }
  assert.match(tocListHtml(d, 'CN', '', 'CN-cls-055'), /href="#\/book\/CN-cls-055" data-toc aria-current="true"/);
  const hit = hrefsIn(tocListHtml(d, 'CN', '遼寧'));
  assert.ok(hit.some((h) => h.startsWith('#/book/CN-ship-16')), hit.join(' '));
  assert.ok(tocListHtml(d, 'CN', 'そんな艦は無い').includes('該当なし'));
});

test('いま読んでいる節：線に掛かっている一番下の節。最初の節より上なら -1', () => {
  const tops = [100, 500, 900];
  const at = (y) => currentIndex(3, (i) => tops[i] - y, 0);
  assert.deepEqual([at(0), at(100), at(499), at(500), at(5000)], [-1, 0, 0, 1, 2]);
  assert.equal(currentIndex(0, () => 0, 0), -1);
});

test('戻る：移る前に見ていた所を履歴に書き、戻ったらそこから見せる。送りの位置はブラウザに任せない', () => {
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  assert.match(app, /history\.scrollRestoration = 'manual'/);
  assert.match(app, /if \(a && !a\.closest\('dialog'\)[^;]*remember\(\);/);
  assert.match(app, /if \(!\(seen && restoreInBook\(seen\)\) && r\.jump\) jump\(r\.jump\);/);
  // # が変わった後（次の頁の読み込み待ち）に前の頁の位置を書かない。立体・側面図は開く前に書く
  assert.match(app, /location\.hash !== curHash\) return;/);
  assert.equal([...app.matchAll(/remember\(\);\n\s+open(Profile|Holo)\(/g)].length, 3);
  // 開いていた畳みは種類を問わず覚える（解説の「続きを読む」が閉じると、節が縮んで違う艦級へ飛ぶ）
  assert.match(app, /foldsOf = \(el\) => \[\.\.\.el\.querySelectorAll\('details'\)\]/);
  assert.match(app, /folds: openOf\(foldsOf\(el\)\)/);
  assert.match(app, /window\.scrollTo\(0, r\.book \? 0 : seen\?\.y \?\? 0\);/);
});

// ---- 装備から探す ----

import { gearKey, isGeneric, gearIndex, gearEquipment, innerKeys, hasPerf } from '../site/js/gear.js';
import { equipmentGroups, eqResults } from '../site/js/finder.js';

test('装備のまとめ名：書き方の揺れは束ね、別の装備は束ねない。型の書かれていない物を見分ける', () => {
  const same = (...l) => assert.equal(new Set(l.map(gearKey)).size, 1, l.map(gearKey).join('／'));
  same('ファランクス CIWS', 'ファランクス 20 mm', '20 mm ファランクス Block 1B CIWS');
  same('ハープーン', 'RGM-84 ハープーン', 'UGM-84L ハープーン Block II', 'サブ・ハープーン');
  same('AN/SPS-49', 'AN/SPS-49(V)5 2 次元対空', 'SPS-49A(V)1');
  same('Mk 45 Mod 4 127 mm/62', '127 mm/62 Mk 45 Mod 4');
  same('OPS-28', 'OPS-28C/D');
  const diff = (a, b) => assert.notEqual(gearKey(a), gearKey(b), `${a}・${b}`);
  diff('Mk 48', 'Mk 48 魚雷'); // 発射機と魚雷
  diff('Mk 41 VLS', 'Mk 48 Mod 2 VLS');
  diff('SM-2MR', 'SM-3');
  diff('SeaRAM', 'RAM 発射機');
  diff('OQS-4', 'OQS-102 艦首');
  diff('OPS-14', 'OPS-14/24'); // どちらか分からない
  diff('トマホーク', 'トマホーク・ハープーン・Mk 48');
  diff('Mk 46 魚雷', 'Mk 46 Mod 2 30 mm');
  diff('AK-630', 'AK-306 CIWS');
  for (const g of ['533 mm 魚雷発射管', '航海レーダー', '機雷', '37 mm', '曳航', 'VLS', '12.7 mm 機関銃']) assert.ok(isGeneric(gearKey(g)), g);
  for (const g of ['89式魚雷', 'OPS-20', '雄風二型', 'カリブル', 'HU-606 533 mm 魚雷発射管', '66式 57 mm']) assert.ok(!isGeneric(gearKey(g)), g);
});

test('装備から：どの国でも選べ、艦級に載る武装・搭載機器のどれからも、その艦級に行ける', () => {
  const d = db();
  for (const country of COUNTRY_CODES) {
    assert.ok(page(`#/?country=${country}`).html.includes('<span class="t">装備</span>'), country);
    const listed = new Set(equipmentGroups(d, country).flatMap((g) => g.items.map((x) => x.key ?? x.id)));
    for (const c of countryScope(d, country).classes) {
      for (const claim of [...(c.armament ?? []), ...Object.values(c.sensors ?? {}).flat()]) {
        if (claim.equipment?.length) { for (const e of claim.equipment) assert.ok(listed.has(e), `${c.id} ${e}`); continue; }
        const key = gearKey(claim.v.name);
        assert.ok(listed.has(key), `${c.id} ${claim.v.name}`);
        assert.ok(gearIndex(d).get(key).uses.some((u) => u.cls === c));
      }
    }
  }
  const eqh = (p) => hashOf('find', null, { by: 'eq', ...p });
  assert.ok(hrefsIn(page('#/find?by=eq&country=JP').html).includes(eqh({ country: 'JP', g: 'gun' })));
  const guns = hrefsIn(page('#/find?by=eq&country=JP&g=gun').html);
  assert.ok(guns.includes('#/book/US-eq-Mk-15?country=JP'), '性能まで調べた装備は、その国の長い頁の節へ');
  assert.ok(guns.some((h) => h.startsWith('#/find?by=eq&country=JP&g=gun&eq=')), '型の書かれていない物は艦級の一覧へ');
  assert.ok(hrefsIn(page('#/find?by=eq&g=missile').html).includes('#/book/CN-eq-HHQ-9'));
  // 前の URL（まとめ名）は、性能の行ができた後も、載せている艦級の一覧として開ける
  const h3 = page(eqh({ country: 'JP', eq: 'トマホーク' })).html;
  assert.equal(gearEquipment(d, 'トマホーク')?.id, 'US-eq-Tomahawk');
  for (const u of d.eqUsedBy.get('US-eq-Tomahawk')) assert.ok(hrefsIn(h3).includes(`#/book/${u.cls.id}`), u.cls.id);
  assert.match(h3, /<h2>米国 \d+<\/h2>/, 'ほかの国で載せている艦級も並べる');
  assert.match(h3, /class="cf cf-/, '艦級ごとに確度の印を添える');
  assert.ok(hrefsIn(h3).includes('#/book/US-eq-Tomahawk?country=JP'), '性能へ');
});

test('装備の節の「載せている艦級」：この国の艦級が先、ほかの国は国の名で区切り、link と出典はその国の頁へ', () => {
  const d = db();
  const html = bookBody(d, 'US-eq-Mk-15', 'JP');
  const at = html.indexOf('<h2>載せている艦級');
  const users = html.slice(at);
  assert.match(users, /<h4 class="user-c">米国 \d+<\/h4>/);
  assert.ok(users.indexOf('#/book/JP-cls-') < users.indexOf('class="user-c"'));
  for (const h of hrefsIn(users)) { const r = parseHash(h); if (r.page === 'book' && r.id) assert.ok(locate(d, r.id, routeCountry(r)), h); }
  // 国の付いていない link は、載せる国の頁に読み替える
  assert.equal(eqHome(d, 'US-eq-Mk-15', 'CN'), 'US');
  assert.equal(eqHome(d, 'US-eq-Mk-15', 'JP'), 'JP');
  assert.ok(hrefsIn(page('#/search?q=Phalanx').html).includes('#/book/US-eq-Mk-15?country=US'));
});

test('装備から：打って絞ると、まとめ名・元の書き方・別名で当たる。文字は esc を通す', () => {
  const d = db();
  const r = (country, q) => eqResults(d, { by: 'eq', country, q });
  assert.ok(r('JP', 'そんな装備は無い').includes('該当なし'));
  assert.ok(r('JP', 'ファランクス').includes('#/book/US-eq-Mk-15?country=JP'));
  assert.ok(r('KR', '海星').includes('KR-eq-'));
  assert.ok(r('KP', 'golf ball').includes('Golf Ball'), '性能の行の無い装備も当たる');
  assert.ok(r('CN', '海紅旗').includes('#/book/CN-eq-HHQ-9"'));
  assert.ok(!r('US', '<img src=x>').includes('<img'));
  assert.equal(upOf(parseHash(hashOf('find', null, { by: 'eq', country: 'JP', g: 'gun', eq: 'AK-630' }))), '#/find?by=eq&country=JP&g=gun');
  assert.ok(searchAll(d, 'トマホーク').equipment.some((e) => e.id === 'US-eq-Tomahawk'), '全体の検索でも当たる');
  assert.ok(searchAll(d, 'Golf Ball').gear.some((g) => g.key === 'Golf Ball'));
  assert.ok(homeHits(d, { q: 'Golf Ball' }).includes('装備（載せている艦級）'));
});

test('艦級の節の武装・搭載機器の名前：性能の節の無い装備は、載せている艦級の一覧へ飛べる', () => {
  assert.ok(hrefsIn(bookBody(db(), 'JP-cls-maya')).includes('#/book/US-eq-Mk-15?country=JP'), '性能の節へ');
  const g = [...gearIndex(db()).values()].find((x) => !x.generic);
  const c = g.uses[0].cls;
  assert.ok(hrefsIn(bookBody(db(), c.id)).includes(hashOf('find', null, { by: 'eq', ...countryParams(c.country), eq: g.key })), `${c.id} ${g.key}`);
  assert.ok(!bookBody(db(), 'RU-cls-971').includes('>533 mm 魚雷発射管</a>'), '総称には付けない');
});

test('最初の画面の探し方の札：例の文が長い国でも、札の幅を画面の半分に収める（横にはみ出さない）', () => {
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  assert.match(css, /\.paths \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
});

test('装備から：発射機などの名前の中に書かれた装備も、段を分けて並べる。部分一致では引かない', () => {
  assert.deepEqual(innerKeys('Mk 41 VLS（SM-2 Block IIIB/IV・SM-3 Block IB・SM-6 Block I）').slice(0, 2), ['SM-2', 'SM-3']);
  assert.deepEqual(innerKeys('トマホーク・ハープーン・Mk 48').sort(), ['Mk 48 魚雷', 'トマホーク', 'ハープーン'].sort());
  assert.deepEqual(innerKeys('Mk 48 用 21 in 魚雷発射管'), ['Mk 48 魚雷']);
  assert.deepEqual(innerKeys('Mk 46 Mod 2 30 mm'), []);
  assert.deepEqual(innerKeys('SeaRAM'), []);
  const d = db();
  // 名前の中の装備も、性能の行に結んであれば、その装備の「載せている艦級」に入る
  const has = (id, cls) => (d.eqUsedBy.get(id) ?? []).some((u) => u.cls.id === cls);
  for (const [k, c] of [['US-eq-SM-2', 'KR-cls-KDX-III'], ['US-eq-SM-3', 'KR-cls-KDX-III-B2'], ['US-eq-SM-6', 'KR-cls-KDX-III-B2'], ['US-eq-ESSM', 'JP-cls-murasame'], ['US-eq-Tomahawk', 'US-cls-SSN21'], ['US-eq-Mk-48', 'US-cls-SSN21'], ['US-eq-SQS-53', 'JP-cls-atago'], ['US-eq-Mk-141', 'TW-cls-keelung']]) assert.ok(has(k, c), `${k} ${c}`);
  for (const g of gearIndex(d).values()) for (const u of g.inside) assert.ok(!g.uses.some((x) => x.cls === u.cls), `${g.key} ${u.cls.id} が 2 つの段に出る`);
});

test('装備から：性能の節へ結ぶのは確かめた名前だけ（NATO 名・混ざった呼び名の一致では結ばない）', () => {
  const d = db();
  for (const k of ['344型', '362型', 'Square Tie']) assert.equal(gearEquipment(d, k), null, k);
  // 撤去の注は出す
  assert.match(page(hashOf('find', null, { by: 'eq', country: 'RU', eq: 'AK-630' })).html, /注：[^<]*撤去/);
  assert.match(page(hashOf('find', null, { by: 'eq', country: 'KP', eq: 'Drum Tilt' })).html, /注：[^<]*外した/);
});

test('装備の名：型式と名前が同じ名なら 2 度並べない', () => {
  const d = db();
  assert.equal(eqLabel(d.byId.get('NL-eq-MW08')), 'MW08');
  assert.equal(eqLabel(d.byId.get('JP-eq-Type-89-Torpedo')), 'G-RX2 89式魚雷');
  for (const e of d.equipment) { const [a, b] = eqLabel(e).split(' '); assert.notEqual(a, b, e.id); }
});

test('装備の行：性能の role に出典の名を書かない（書くと、出典どうしの割れが割れと出ない）。「性能あり」は値のある装備だけ', () => {
  const d = db();
  for (const e of d.equipment) for (const [k, cs] of Object.entries(e.perf ?? {})) for (const c of cs) assert.ok(!/(?:英|日|露|韓|中|独|仏) WP|Wikipedia|別の出典/.test(c.role ?? ''), `${e.id} ${k} ${c.role}`);
  assert.ok(hasPerf(d.byId.get('US-eq-Mk-15')));
  const thin = d.equipment.find((e) => e.kind[0].v === 'ew' && e.perf);
  assert.ok(!hasPerf(thin), thin.id);
});

test('装備から：型を決めなかった claim の残る名は、性能の行へ結ばない', () => {
  const d = db();
  assert.ok(gearIndex(d).has('EOTS'));
  assert.equal(gearEquipment(d, 'EOTS'), null);
  assert.ok(!page(hashOf('find', null, { by: 'eq', country: 'KR', eq: 'EOTS' })).html.includes('の性能</a>'));
  assert.equal(eqHome(d, 'AU-eq-Nulka', 'CN'), 'US'); // 表に無い国の装備は、載せる国の頁で開く
});

test('装備の行：公開の文に作業の言葉を残さない', () => {
  for (const e of db().equipment) for (const w of ['この束', '担当', '検品', '艦級の側', '元データは', '共通の ID', 'data の']) assert.ok(!JSON.stringify(e).includes(w), `${e.id}「${w}」`);
});

// ---- 海警（2 段目、2026-12-24） ----

test('海警：海軍と分けて数え、艦種の一覧の「海警」の見出しと、海軍から移った艦の行に出す', () => {
  const d = db();
  const cg = d.ships.filter((s) => s.service === 'coast_guard');
  assert.ok(cg.length >= 100);
  assert.ok(cg.every((s) => s.hull_numbers.at(-1).prefix === '海警'), 'いまの番号の接頭辞は海警');
  const n = countryCounts(d, 'CN');
  assert.equal(n.coastGuard, cg.length + 25, '海軍から移った 25 隻も数える');
  assert.ok(page('#/').html.includes(`海軍 ${(n.ships - n.coastGuard - n.militia - n.government).toLocaleString('en-US')}・海警 ${n.coastGuard}・海上民兵 ${n.militia}・公船 ${n.government}`), '最初の画面に分けた隻数');
  assert.ok(!page('#/?country=JP').html.includes('海警'), 'ほかの国には出さない');
  const html = page('#/find?by=type').html;
  assert.ok(html.indexOf('<h2>海警</h2>') > html.indexOf('<h2>補助艦艇</h2>'));
  // 海軍から移った 25 隻は、分けずに大型巡視船の中に並べて数える
  assert.ok(!html.includes('海軍から海警へ移った艦'));
  const wps = bookOrder(d).find((g) => g.code === 'WPS');
  assert.equal(typeShipCount(d, wps), wps.classes.flatMap((c) => d.shipsByClass.get(c.id) ?? []).filter((s) => s.service === 'coast_guard').length + 25);
  const list = page('#/find?by=type&type=WPS').html;
  assert.match(list, /#\/book\/CN-cls-056"[^]*?22 隻/);
  assert.match(list, /#\/book\/CN-cls-053H2G"[^]*?3 隻/);
  for (const g of bookOrder(d)) if (g.code !== 'WPS') assert.ok(!g.classes.some((c) => ['CN-cls-056', 'CN-cls-053H2G'].includes(c.id)), g.code);
});

test('海警と公船の艦級は、艦種ごとに全長の長い順に並ぶ（全長の無い艦級は最後）', () => {
  const d = db();
  const len = (c) => { const v = c.specs?.length_m?.[0]?.v; return typeof v === 'number' ? v : v?.max ?? 0; };
  const groups = bookOrder(d).filter((g) => ['coast_guard', 'government'].includes(d.typeByCode.get(g.code)?.category));
  assert.ok(groups.length >= 8);
  for (const g of groups) {
    const lens = g.classes.map(len);
    assert.deepEqual(lens, [...lens].sort((a, b) => b - a), `${g.code}：${g.classes.map((c) => c.id).join(' ')}`);
  }
  const ids = (code) => groups.find((g) => g.code === code).classes.map((c) => c.id);
  assert.deepEqual(ids('WPS').slice(0, 2), ['CN-cls-ccg-zhaotou', 'CN-cls-ccg-501']);
  assert.equal(ids('GPV')[0], 'CN-cls-gov-shuhan');
  // 海軍は今までどおり型式の順
  const ddg = bookOrder(d).find((g) => g.code === 'DDG').classes.map((c) => c.id);
  assert.ok(ddg.indexOf('CN-cls-052C') < ddg.indexOf('CN-cls-055'));
});

test('海警：型式の無い船は日本語の呼び方で出し、番号の検索は海軍の艦を先に出す', () => {
  const d = db();
  const label = (id) => classLabel(d.byId.get(id));
  assert.equal(label('CN-cls-ccg-zhaotou'), 'ジャオトウ級（1万2千トン級）');
  // 一覧の左の記号は型式か艦種の記号だけ（「1500トン級・漁政」のような呼び方の切れ端を出さない）
  const codes = [...page('#/find?by=type&type=WPS').html.matchAll(/<span class="tc">([^<]*)</g)].map((m) => m[1]);
  assert.ok(codes.length > 20 && codes.every((x) => /^([0-9]+[A-Z]?Ⅱ?|053H2G|WPS)$/.test(x)), codes.join(' '));
  assert.equal(label('CN-cls-ccg-zhaoduan'), 'ジャオドゥアン級（818型）');
  assert.equal(shipLabel(d, d.byId.get('CN-ship-ccg-2901')), '海警2901 舟山（ジョウシャン）');
  assert.ok(searchAll(d, '101').shipsFirst, '101型より 055 型の 101 が先');
  assert.equal(searchAll(d, '5901').ships[0].id, 'CN-ship-ccg-5901');
});

// ---- 海上民兵（3 段目、2026-12-25） ----

test('海上民兵：民兵専業の「瓊三沙漁」だけを船ごとに載せ、海軍・海警と分けて数えて出す', () => {
  const d = db();
  const mil = d.ships.filter((s) => s.service === 'militia');
  assert.equal(mil.length, 82);
  assert.ok(mil.every((s) => s.hull_numbers.length === 1 && s.hull_numbers[0].prefix === '瓊三沙漁'), '一般の漁船の行を作らない');
  assert.equal(countryCounts(d, 'CN').militia, mil.length);
  const top = page('#/').html;
  assert.match(top, /海上民兵<\/span><span class="ex">FT-16型・FT-17型・FT-18型 …/);
  assert.ok(!page('#/?country=JP').html.includes('海上民兵'), 'ほかの国には出さない');
  const html = page('#/find?by=type').html;
  assert.ok(html.indexOf('<h2>海上民兵</h2>') > html.indexOf('<h2>海警</h2>'));
  assert.equal(classLabel(d.byId.get('CN-cls-mil-ft17')), 'FT-17型');
  assert.equal(shipLabel(d, d.byId.get('CN-ship-mil-00212')), '瓊三沙漁00212');
  assert.equal(searchAll(d, '00212').ships[0].id, 'CN-ship-mil-00212');
  const units = page('#/find?by=unit').html;
  for (const id of ['CN-unit-plan', 'CN-unit-ccg', 'CN-unit-militia']) assert.ok(units.includes(id), id);
});

// ---- 公船（4 段目、2026-12-25） ----

test('公船：海軍・海警・海上民兵と分けて数え、番号の船は接頭辞、名の船は艦名で出す。どの艦級にも立体と解説がある', () => {
  const d = db();
  const gov = d.ships.filter((s) => s.service === 'government');
  const cls = d.classes.filter((c) => c.service === 'government');
  assert.equal(gov.length, 91);
  assert.equal(cls.length, 28);
  assert.equal(countryCounts(d, 'CN').government, gov.length);
  assert.ok(gov.every((s) => s.hull_numbers || s.name_ja), '番号か艦名を持つ');
  assert.ok(cls.every((c) => !c.armament && d.holo.has(c.id)), '武装を持たず、立体がある');
  assert.ok(gov.every((s) => s.unit), '所属を持つ');
  assert.match(page('#/').html, /unit=CN-unit-gov"><span class="t">公船<\/span>/);
  assert.ok(!page('#/?country=JP').html.includes('公船'), 'ほかの国には出さない');
  const html = page('#/find?by=type').html;
  assert.ok(html.indexOf('<h2>公船</h2>') > html.indexOf('<h2>海上民兵</h2>'));
  assert.equal(shipLabel(d, d.byId.get('CN-ship-gov-haixun-06')), '海巡06');
  assert.equal(classLabel(d.byId.get('CN-cls-gov-xuelong2')), '雪龍2');
  assert.ok(searchAll(d, '雪龍').ships.some((s) => s.id === 'CN-ship-gov-xuelong'));
  assert.ok(page('#/find?by=unit').html.includes('CN-unit-gov'));
});

test('写真の取り込み：海上保安庁（レポート・話題の頁）・台湾の海巡署・DVIDS の決まった置き場だけを、元の URL のまま・転送を追わずに取る', async () => {
  const ok = ['https://www.kaiho.mlit.go.jp/info/books/report2022/html/tokushu/images/016-02.jpg', 'https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1806/4504032/1000w_q95.jpg',
    'https://www.kaiho.mlit.go.jp/info/topics/files/251013_chousasen1.jpg', 'https://www.cga.gov.tw/GipOpen/wSite/public/Data/08282.jpg', 'https://www.cga.gov.tw/GipOpen/wSite/public/Attachment/f1780827634023.jpg'];
  for (const u of ok) assert.equal(thumbUrl({ image_url: u, width: 4000 }), u);
  for (const u of ['http://www.kaiho.mlit.go.jp/info/books/report2022/html/tokushu/images/016-02.jpg', 'https://www.kaiho.mlit.go.jp/info/books/report2022/html/tokushu/images/../a.jpg',
    'https://www.kaiho.mlit.go.jp/images/a.jpg', 'https://www.kaiho.mlit.go.jp.example.net/info/books/report2022/html/tokushu/images/016-02.jpg', 'https://d1ldvf68ux039x.cloudfront.net/thumbs/photos/1806/4504032/a.jpg',
    'https://www.kaiho.mlit.go.jp/info/books/report2022/html/tokushu/images/016-02.jpg?x=1',
    'https://www.kaiho.mlit.go.jp/info/topics/files/../a.jpg', 'https://www.cga.gov.tw/GipOpen/wSite/public/Data/../a.jpg', 'https://www.cga.gov.tw/GipOpen/wSite/public/LayoutDesign/1.jpg', 'https://www.cga.gov.tw.example.net/GipOpen/wSite/public/Data/1.jpg', 'http://www.cga.gov.tw/GipOpen/wSite/public/Data/1.jpg']) assert.equal(thumbUrl({ image_url: u }), null, u);
  const out = mkdtempSync(join(tmpdir(), 'eaf-direct-'));
  try {
    const how = [];
    const r = await fetchImages([{ id: 'CN-img-a-1', image_url: ok[0] }], out, { sleep: async () => {}, fetchFn: async (url, o) => { how.push([url, o.redirect]); return fakeRes(302); } });
    assert.deepEqual(how, [[ok[0], 'manual']]);
    assert.deepEqual(r.failed, [{ id: 'CN-img-a-1', status: 302 }]);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('母港：部隊から当てた母港は、駐屯地の分かる一番下の部隊の駐屯地。役目は「古い一覧の値」だけで、場所の頁の個艦に数えない', () => {
  const d = db();
  const up = (id) => currentValues(d.byId.get(id)?.parent)[0];
  const depth = (id) => { let n = 0; for (let x = id; x; x = up(x)) n++; return n; };
  let n = 0;
  for (const s of d.ships) {
    for (const c of s.homeport ?? []) if (c.role !== undefined) assert.equal(c.role, '古い一覧の値', s.id);
    const c = (s.homeport ?? []).find((x) => /EST-OPS$/.test(x.src[0]) && /駐屯地に置いた当てはめ/.test(x.note ?? ''));
    if (!c) continue;
    const low = currentValues(s.unit).filter((u) => currentValues(d.byId.get(u).garrison).length === 1).sort((a, b) => depth(b) - depth(a))[0];
    assert.deepEqual(currentValues(d.byId.get(low).garrison), [c.v], s.id);
    n++;
  }
  assert.ok(n > 50);
  const old = d.ships.find((s) => s.homeport?.some((c) => c.role));
  const was = old.homeport.find((c) => c.role).v;
  assert.ok(!page(`#/place/${was}`).html.includes(hrefOf(old.id)), old.id);
});

test('長い頁：畳んだ節の中の個艦へ飛ぶときは、先に節を開く', () => {
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  const fn = app.slice(app.indexOf('function jump('), app.indexOf('function draw('));
  assert.ok(fn.indexOf("closest('details')") > 0 && fn.indexOf("closest('details')") < fn.indexOf('scrollIntoView'));
});
