// 画面（site/）と公開の出力（scripts/build-site.mjs）の試験。node だけで回す（依存なし）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, readdirSync, statSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { loadData, claimGroups as checkClaimGroups, LIST_FIELDS, NON_SHIPBORNE_LABELS as CHECK_LABELS } from '../scripts/check.mjs';
import { parseHash, hashOf, hrefOf, upOf, backAction } from '../site/js/route.js';
import {
  claimGroups, choiceOptions, renderClaims, rangeCompatible, fmtN, numText, numQual, dateText, dateQual, periodText,
  nonShipborneLabel, NON_SHIPBORNE_LABELS,
} from '../site/js/claims.js';
import { buildDb, DATA_FILES, shipTitle, hullText } from '../site/js/db.js';
import { render, RESULTS, navCountry } from '../site/js/views.js';
import { COUNTRIES } from '../site/js/labels.js';
import { photoHtml, galleryHtml, isOldCc, MISSING_TEXT } from '../site/js/media.js';
import { fetchImages, thumbUrl, imgPath, USER_AGENT, IMG_WIDTH, IMG_INDEX, CACHE_INDEX, mediaKey, cacheKey, sniffExt, extMatches, warningLine, failReason } from '../scripts/fetch-images.mjs';
import { createBackNav } from '../site/js/back.js';
import { SITE_NAME } from '../site/js/config.js';
import { esc } from '../site/js/html.js';
import { buildSite, parseArgs } from '../scripts/build-site.mjs';
import { resolve as resolvePath } from 'node:path';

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

// ---- 国 ----

const numOf = (html) => Number(/<span class="num">([\d,]+)<\/span> 件/.exec(html)[1].replace(/,/g, ''));

test('国：README の「国と範囲」の 7 か国を、表の順に選べる', () => {
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  const table = readme.slice(readme.indexOf('### 国と範囲'), readme.indexOf('## 置き場'));
  const codes = [...table.matchAll(/^\| [^|]+ \| `([A-Z]{2})` \|/gm)].map((m) => m[1]);
  assert.deepEqual(COUNTRIES.map((c) => c.code), codes);
  for (const c of COUNTRIES) assert.ok(db().classes.some((r) => r.country === c.code), `${c.code} の艦級が無い`);
});

test('国：一覧は ?country で国に絞る。件数は国の行の数で、国を足し合わせると全体', () => {
  const d = db();
  for (const [list, rows] of [['classes', d.classes], ['ships', d.ships], ['units', d.units]]) {
    let sum = 0;
    for (const { code } of COUNTRIES) {
      const n = numOf(RESULTS[list](d, { country: code }));
      assert.equal(n, rows.filter((r) => r.country === code).length, `${list} ${code}`);
      sum += n;
    }
    assert.equal(sum, rows.length, list);
    assert.equal(numOf(RESULTS[list](d, {})), rows.length, `${list} 国の指定なし`);
    assert.equal(numOf(RESULTS[list](d, { country: 'XX' })), rows.length, `${list} 知らない国はすべて`);
  }
  // 個艦の一覧の行は、その国の個艦だけ
  const jp = RESULTS.ships(d, { country: 'JP' });
  assert.match(jp, /href="#\/ship\/JP-ship-183-izumo"/);
  assert.ok(!/href="#\/ship\/(?!JP-)/.test(jp), '日本の一覧にほかの国の個艦');
  // ほかの絞り込みと合わせられる
  assert.equal(numOf(RESULTS.classes(d, { country: 'US', type: 'CVN' })), d.classes.filter((c) => c.country === 'US' && c.type?.some((t) => t.v === 'CVN')).length);
  // 装備は作った国と載せている艦級の国。場所は母港・駐屯地・建造所として使う国
  const usedBy = (e, code) => e.country === code || d.classes.some((c) => c.country === code &&
    [c.armament, ...Object.values(c.sensors ?? {})].flat().some((cl) => cl?.equipment?.includes(e.id)));
  for (const { code } of COUNTRIES) assert.equal(numOf(RESULTS.eq(d, { country: code })), d.equipment.filter((e) => usedBy(e, code)).length, `eq ${code}`);
  assert.ok(numOf(RESULTS.eq(d, { country: 'RU' })) >= 1);
  const cnPlaces = RESULTS.places(d, { country: 'CN' });
  assert.match(cnPlaces, /href="#\/place\/UA-place-mykolaiv"/); // 遼寧の起工・進水
  assert.ok(!/href="#\/place\/JP-place-yokosuka"/.test(cnPlaces));
  const usPlaces = RESULTS.places(d, { country: 'US' });
  assert.match(usPlaces, /href="#\/place\/US-place-yokosuka"/);
  assert.ok(!/href="#\/place\/CN-/.test(usPlaces));
});

test('国：一覧の頁は国の選択（件数つき）を置き、見出しと選択肢を選んだ国に合わせる', () => {
  const d = db();
  for (const list of ['classes', 'ships', 'eq', 'places', 'units']) {
    const html = page(`#/${list}`).html;
    assert.match(html, /<select name="country" data-f>/, list);
    for (const c of COUNTRIES) assert.match(html, new RegExp(`<option value="${c.code}">${c.name}（[\\d,]+）</option>`), `${list} ${c.code}`);
    const sel = page(`#/${list}?country=JP`);
    assert.match(sel.html, /<option value="JP" selected>日本（[\d,]+）<\/option>/, list);
    assert.match(sel.html, /<div class="sub"><span>日本<\/span><span class="lbl">海上自衛隊<\/span><\/div>/, list);
    assert.match(sel.title, /（日本）$/, list);
  }
  assert.match(page('#/classes?country=JP').html, /<option value="JP" selected>日本（43）<\/option>/);
  // 個艦の一覧：艦級・所属・母港の選択肢はその国のものだけ
  const ships = page('#/ships?country=KR').html;
  const opts = (name) => [...ships.slice(ships.indexOf(`name="${name}"`)).split('</select>')[0].matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(opts('class').length > 0 && opts('class').every((id) => id.startsWith('KR-cls-')), opts('class').join(' '));
  assert.ok(opts('unit').length > 0 && opts('unit').every((id) => id.startsWith('KR-unit-')), opts('unit').join(' '));
  // 母港の分からない国（韓国）は母港の選択を出さない。日本は日本の個艦の母港だけ
  assert.ok(!/name="port"/.test(ships));
  const jpShips = page('#/ships?country=JP').html;
  const ports = [...jpShips.slice(jpShips.indexOf('name="port"')).split('</select>')[0].matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ports.length > 0 && ports.every((id) => id.startsWith('JP-place-')), ports.join(' '));
  // 艦級の一覧：艦種と状態はその国にあるものだけ
  const cls = page('#/classes?country=KP').html;
  assert.ok(!/<option value="CVN">/.test(cls));
  // 中国に固有のもの（海警への移管）はほかの国の頁に出ない
  for (const { code } of COUNTRIES.filter((c) => c.code !== 'CN')) {
    assert.ok(!/海警|移管/.test(page(`#/ships?country=${code}`).html), code);
  }
  assert.match(page('#/ships?country=CN').html, /<option value="transferred">移管<\/option>/);
});

test('国：最初の頁から国ごとに入れ、国ごとの艦級と個艦の数が分かる。中国海軍だけを前提にしない', () => {
  const d = db();
  const html = page('#/').html;
  for (const c of COUNTRIES) {
    const nCls = d.classes.filter((r) => r.country === c.code).length;
    const nShips = d.ships.filter((r) => r.country === c.code).length;
    assert.match(html, new RegExp(`<a href="#/classes\\?country=${c.code}">艦級 <span class="num">${fmtN(nCls)}</span></a>`), c.code);
    assert.match(html, new RegExp(`<a href="#/ships\\?country=${c.code}">個艦 <span class="num">${fmtN(nShips)}</span></a>`), c.code);
    assert.match(html, new RegExp(`>${c.name}</a>\\s*<span class="c-sub">${c.scope}</span>`), c.code);
  }
  assert.ok(!/中国海軍/.test(html));
});

test('国：ナビと戻るの行き先に今の国を付ける', () => {
  const d = db();
  const r = (h) => parseHash(h);
  assert.equal(navCountry(d, r('#/ships?country=JP'), ''), 'JP');
  assert.equal(navCountry(d, r('#/ships'), 'JP'), ''); // 一覧で「すべて」に戻した
  assert.equal(navCountry(d, r('#/ships?country=XX'), 'JP'), '');
  assert.equal(navCountry(d, r('#/ship/US-ship-65-benfold'), 'JP'), 'US');
  assert.equal(navCountry(d, r('#/class/KR-cls-KDX-III'), ''), 'KR');
  assert.equal(navCountry(d, r('#/unit/RU-unit-vmf'), ''), 'RU');
  assert.equal(navCountry(d, r('#/eq/CN-eq-HHQ-9'), 'RU'), 'RU'); // 装備・場所・出典・検索では前の国のまま
  assert.equal(navCountry(d, r('#/search?q=055'), 'TW'), 'TW');
  assert.equal(navCountry(d, r('#/'), 'TW'), ''); // 最初の頁はすべての国
  assert.equal(upOf(r('#/ship/JP-ship-183-izumo'), 'JP'), '#/ships?country=JP');
  assert.equal(upOf(r('#/eq/CN-eq-HHQ-9'), 'RU'), '#/eq?country=RU');
  assert.equal(upOf(r('#/source/WE-055'), 'JP'), '#/sources'); // 出典は国で絞らない
  assert.equal(upOf(r('#/ships?country=JP'), 'JP'), '#/');
  assert.deepEqual(backAction(0, r('#/class/KR-cls-KDX-III'), 'KR'), { kind: 'href', href: '#/classes?country=KR' });
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  assert.match(app, /navCountry\(db, route, country\)/);
  assert.match(app, /upOf\(route, country\)/);
  assert.match(app, /createBackNav\(window, \(\) => country\)/);
  // 国を変えたら、ほかの国の艦級・所属・母港の選択を外して頁ごと描き直す
  assert.match(app, /changed\?\.name === 'country'/);
  assert.match(app, /\['class', 'unit', 'port'\]/);
});

test('個艦の見出し：README の「名前の出し方」。ほかの国は艦番号の接頭辞と、読みの無い艦名をそのまま出す', () => {
  const d = db();
  const h1 = (id) => /<h1>(.*?)<\/h1>/.exec(page(`#/ship/${id}`).html)[1];
  // 中国
  assert.equal(h1('CN-ship-101'), 'DDG-101 南昌（ナンチャン）');
  assert.equal(h1('CN-ship-121-changxingdao'), '北救121 長興島（チャンシンダオ）');
  assert.equal(h1('CN-ship-093B-1'), '093B型 長征3号（チャンジョン3ハオ）');
  assert.equal(h1('CN-ship-004-1'), '004型 1番艦');
  assert.equal(h1('CN-ship-184'), 'DDG-184');
  // ほかの国：英字の接頭辞は空白を挟む。ロシアの潜水艦は K-550 の形
  assert.equal(h1('US-ship-65-benfold'), 'DDG 65 ベンフォルド');
  assert.equal(h1('US-ship-65-chosin'), 'CG 65 チョーシン');
  assert.equal(h1('JP-ship-183-izumo'), `${hullText(d.byId.get('JP-ship-183-izumo'))} いずも`);
  assert.match(h1('JP-ship-183-izumo'), /^(DDH|CVM) 183 いずも$/);
  assert.equal(h1('KR-ship-991-sejongthegreat'), 'DDG 991 世宗大王');
  assert.equal(h1('RU-ship-550-aleksandrnevskiy'), 'K-550 アレクサンドル・ネフスキー');
  assert.equal(h1('RU-ship-vladivostok'), 'ウラジオストク'); // 艦番号の無いほかの国の艦は艦名だけ
  assert.equal(h1('KP-ship-choehyon-3'), '崔賢級 3番艦');
  assert.equal(h1('KP-ship-51'), 'DDG-51 崔賢');
  // どの個艦にも見出しがあり、ID のままのものは無い。読みのある艦だけ括弧を付ける
  for (const s of d.ships) {
    const t = shipTitle(d, s);
    assert.ok(t && t !== s.id && !/undefined/.test(t), `${s.id}：${t}`);
    if (s.name_ja_kana) assert.match(t, /（[^）]+）$/, s.id);
    else assert.ok(!/（/.test(t), `${s.id}：${t}`);
    assert.equal(page(`#/ship/${s.id}`).title, t);
  }
  // 頁の艦番号の履歴も同じ接頭辞の形（いずもは DDH 183 から CVM 183 へ）
  assert.match(page('#/ship/JP-ship-183-izumo').html, /class="hull">DDH 183<\/span>/);
  assert.match(page('#/ship/RU-ship-550-aleksandrnevskiy').html, /class="hull">K-550<\/span>/);
  assert.match(page('#/ship/CN-ship-884').html, /class="hull">南運952<\/span>/);
  // 一覧の艦番号の欄も同じ接頭辞の形
  assert.match(RESULTS.ships(d, { country: 'JP', q: 'いずも' }), /<span class="c-hull">(DDH|CVM) 183<\/span>/);
  assert.match(RESULTS.ships(d, { q: '長興島' }), /<span class="c-hull">北救121<\/span>/);
  assert.match(RESULTS.ships(d, { q: '南昌' }), /<span class="c-hull">101<\/span>/);
});

test('個々の頁の見出しの上に国の名を出す', () => {
  assert.match(page('#/ship/JP-ship-183-izumo').html, /<div class="kicker">日本 個艦<\/div>/);
  assert.match(page('#/class/CN-cls-055').html, /<div class="kicker">中国 <span class="mono">DDG<\/span> 艦級<\/div>/);
  assert.match(page('#/unit/US-unit-usn').html, /<div class="kicker">米国 /);
});

// ---- 戻るボタン ----

test('戻る：履歴が無ければ 1 つ上の頁。個々の頁はその一覧、それ以外は最初の頁。最初の頁では出さない', () => {
  const up = (h) => upOf(parseHash(h));
  assert.equal(up('#/class/CN-cls-055'), '#/classes');
  assert.equal(up('#/ship/CN-ship-101'), '#/ships');
  assert.equal(up('#/eq/CN-eq-HHQ-9'), '#/eq');
  assert.equal(up('#/place/CN-place-x'), '#/places');
  assert.equal(up('#/unit/CN-unit-x'), '#/units');
  assert.equal(up('#/source/WE-055'), '#/sources');
  for (const h of ['#/classes', '#/ships?class=CN-cls-055', '#/eq', '#/about', '#/search', '#/nope']) assert.equal(up(h), '#/', h);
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
  const r = parseHash('#/class/CN-cls-055');
  assert.deepEqual(backAction(2, r), { kind: 'history' });
  assert.deepEqual(backAction(1, r), { kind: 'history' });
  assert.deepEqual(backAction(0, r), { kind: 'href', href: '#/classes' });
  assert.deepEqual(backAction(undefined, r), { kind: 'href', href: '#/classes' }); // 直接開いた
  assert.deepEqual(backAction(null, parseHash('#/about')), { kind: 'href', href: '#/' });
  assert.equal(backAction(0, parseHash('#/')), null);
  // 画面の側：押すと history.back()、絞り込みは履歴の state を消さない
  const app = readFileSync(join(ROOT, 'site/js/app.js'), 'utf8');
  assert.match(readFileSync(join(ROOT, 'site/js/back.js'), 'utf8'), /history\.back\(\)/);
  assert.match(app, /createBackNav\(window[,)]/);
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

test('戻る：直接開いた頁で押し続けると、一覧 → 最初の頁と上がり、行き来しない', () => {
  const { w, nav, press } = navOn('#/class/CN-cls-055');
  assert.equal(nav.depth(), 0);
  press();
  assert.equal(w.location.hash, '#/classes');
  assert.equal(nav.depth(), 0);
  assert.equal(w.history.length, 1, '上へ移るとき履歴に積んだ');
  press();
  assert.equal(w.location.hash, '#/');
  assert.equal(w.history.length, 1);
  press(); // 最初の頁では何もしない
  assert.equal(w.location.hash, '#/');
  assert.equal(w.left, false);
});

test('戻る：サイトの中で進んだ分は履歴を戻り、尽きたら 1 つ上へ', () => {
  const { w, nav, press } = navOn('#/');
  w.location.hash = '#/ships';
  w.location.hash = '#/ship/CN-ship-101';
  assert.equal(nav.depth(), 2);
  press();
  assert.equal(w.location.hash, '#/ships');
  assert.equal(nav.depth(), 1);
  press();
  assert.equal(w.location.hash, '#/');
  assert.equal(w.left, false, 'サイトの外へ戻った');
  // 直接開いた頁 → 上へ → また進む → 戻る → 上へ
  const t = navOn('#/class/CN-cls-055');
  t.press();
  assert.equal(t.w.location.hash, '#/classes');
  t.w.location.hash = '#/class/CN-cls-052D';
  assert.equal(t.nav.depth(), 1);
  t.press();
  assert.equal(t.w.location.hash, '#/classes');
  t.press();
  assert.equal(t.w.location.hash, '#/');
  assert.equal(t.w.left, false);
  // 絞り込み（replaceState で state を保つ）の後も深さは残る
  const u = navOn('#/');
  u.w.location.hash = '#/ships';
  u.w.history.replaceState(u.w.history.state, '', '#/ships?q=x');
  assert.equal(u.nav.depth(), 1);
});

test('戻る：ヘッダーの右上、検索ボタンの隣に置き、押せる大きさは 32px 以上', () => {
  const index = readFileSync(join(ROOT, 'site/index.html'), 'utf8');
  const header = /<header class="top">([\s\S]*?)<\/header>/.exec(index)[1];
  const tags = [...header.matchAll(/<a class="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(tags, ['brand', 'tsearch', 'tback']);
  assert.match(header, /<a class="tback"[^>]*aria-label="戻る"[^>]*hidden>/);
  assert.match(header, /戻る<\/span><\/a>/);
  const css = readFileSync(join(ROOT, 'site/css/site.css'), 'utf8');
  const rule = /\.tback \{([^}]+)\}/.exec(css)[1];
  const px = (name) => Number(new RegExp(`(?:^|;)\\s*${name}:\\s*(\\d+)px`).exec(rule)?.[1] ?? 0);
  assert.ok(px('height') >= 32, `高さ ${px('height')}px`);
  assert.ok(px('min-width') >= 32, `幅 ${px('min-width')}px`);
  assert.match(css, /\.tback\[hidden\] \{ display: none; \}/); // display の指定で hidden が効かなくならない
  assert.match(css, /\.tsearch \{ margin-left: auto;/); // 検索と戻るが右に寄る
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
  assert.equal(thumbUrl(m), `https://upload.wikimedia.org/wikipedia/commons/thumb/f/f1/CNS_Zhanjiang_LIMA_2023.jpg/${IMG_WIDTH}px-CNS_Zhanjiang_LIMA_2023.jpg`);
  assert.equal(thumbUrl({ ...m, width: 300 }, 330), m.image_url); // 元が小さければ元の URL
  assert.equal(thumbUrl({ image_url: 'https://example.com/a.jpg' }), null);
  assert.ok([250, 330, 500, 960, 1280].includes(IMG_WIDTH), 'Wikimedia の標準の幅');
  for (const x of db().media) {
    assert.ok(thumbUrl(x)?.startsWith('https://upload.wikimedia.org/'), x.id);
    assert.match(imgPath(x), new RegExp(`^img/${x.id}\\.[0-9a-f]{8}\\.${/\.png$/i.test(x.image_url) ? 'png' : 'jpg'}$`), x.id);
  }
});

test('写真：画像はこのサイトの img/ を読み、押すと Commons の頁を開く', () => {
  for (const m of db().media) {
    const html = photoHtml(m, { src: imgPath(m) });
    assert.ok(html.includes(`<img src="${esc(imgPath(m))}"`), m.id);
    assert.ok(html.includes(`<a class="ph" href="${esc(m.page_url)}"`), m.id);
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
  const page0 = render(d, parseHash(hrefOf(id))).html;
  assert.equal(countOf(page0, MISSING_TEXT), list.length);
  const d2 = buildDb({ ...Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(join('data', f))])), imgFiles: Object.fromEntries(list.map((m) => [m.id, imgPath(m)])) });
  const page1 = render(d2, parseHash(hrefOf(id))).html;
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
const sampleMedia = (n) => db().media.slice(0, n);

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

test('取り込み：組み立てに差し替えた関数を渡すと img/ と一覧が出力に入り、失敗は返り値に出る', async () => {
  const out = mkdtempSync(join(tmpdir(), 'eaf-site-'));
  try {
    const media = db().media;
    const bad = media[1].id;
    const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const fetchFn = async (url) => (url === thumbUrl(media[1]) ? fakeRes(404) : /\.png$/i.test(url) ? fakeRes(200, { type: 'image/png', raw: PNG }) : fakeRes(200));
    const written = await buildSite(join(out, 'dist'), { images: true, imageOptions: { fetchFn, sleep: async () => {} } });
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
    assert.ok(!/(src|href)="https?:/.test(index), '外部のスクリプト・フォント');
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
