// 航空機（data/aircraft.json・画面・立体）の試験
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';
import { loadData, checkData } from '../scripts/check.mjs';
import { aircraftGlb, buildAircraft } from '../scripts/aircraft.mjs';
import { encodeGlb, boxTris } from '../scripts/glb.mjs';
import { acLabel, buildDb, DATA_FILES, addAircraftArticles, addArticles, nameOf, acIdOf } from '../site/js/db.js';
import { render } from '../site/js/views.js';
import { bookBody } from '../site/js/book.js';
import { aircraftBody, aircraftGroups, aircraftSkeleton, locateAircraft } from '../site/js/aircraft.js';
import { tocHtml, tocListHtml } from '../site/js/bar.js';
import { COUNTRY_CODES } from '../site/js/labels.js';
import { hrefOf, parseHash, upOf } from '../site/js/route.js';
import { searchAll } from '../site/js/search.js';
import { AC_KIND_JA, AC_SPEC_FIELDS } from '../site/js/labels.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const J15 = 'CN-ac-J-15';
const raw = () => Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, readJson(`data/${f}`)]));
const planes = buildAircraft(ROOT);
function db() {
  return addAircraftArticles(buildDb({ ...raw(), holo: { classes: planes.classes } }), readJson('data/articles/aircraft.json'));
}
const page = (d, hash) => render(d, parseHash(hash));

const fresh = () => structuredClone(loadData(join(ROOT, 'data')).data);
function expectError(data, text) {
  const { errors } = checkData(data, {}, { publish: true });
  assert.ok(errors.some((e) => e.message.includes(text)), `「${text}」の誤りが出ない：${errors.map((e) => e.message).join(' / ')}`);
}

test('航空機：崩れたデータを弾く（知らない種類・無い装備・出典の無い値・読みの写し違い・無い機種の解説）', () => {
  let d = fresh(); d.aircraft[0].kind[0].v = 'ufo'; expectError(d, '形が違う');
  d = fresh(); d.aircraft[0].id = 'CN-cls-J-15'; expectError(d, '形が違う');
  d = fresh(); d.aircraft[0].armament.find((c) => c.equipment).equipment = ['CN-eq-none']; expectError(d, '装備の表に無い ID');
  d = fresh(); d.aircraft[0].specs.length_m[0].src = ['NO-SUCH']; expectError(d, '出典の表に無い記号');
  d = fresh(); d.aircraft[0].name_reading[0].v.kana = 'ジャン'; expectError(d, '読みが、ピンイン');
  d = fresh(); d.aircraft[0].name_reading[0].v.of = '轟'; expectError(d, '読む部分');
  d = fresh(); d.articles.aircraft['CN-ac-none'] = d.articles.aircraft[J15]; expectError(d, '航空機の表に無い ID');
});

test('航空機：種類と諸元の項目に、画面の名が全部ある', () => {
  const p = readJson('schema/aircraft.schema.json').items.properties;
  assert.deepEqual(p.kind.items.properties.v.enum.toSorted(), Object.keys(AC_KIND_JA).toSorted());
  assert.deepEqual(Object.keys(p.specs.properties).toSorted(), AC_SPEC_FIELDS.map(([k]) => k).toSorted());
});

test('航空機：一覧と機種の頁。立体・写真・解説・諸元・載せている艦・出典が出る', () => {
  const d = db();
  assert.equal(nameOf(d, J15), 'J-15戦闘機（殲-15）');
  assert.equal(hrefOf(J15), `#/aircraft/${J15}`);
  assert.ok(page(d, '#/aircraft').html.includes(hrefOf(J15)));
  assert.match(page(buildDb({ ...raw(), aircraft: [] }), '#/aircraft?country=JP').html, /まだありません/);
  const view = page(d, `#/aircraft/${J15}`);
  assert.equal(view.title, nameOf(d, J15));
  assert.deepEqual([view.jump, view.book, view.kind, view.country], [J15, true, 'aircraft', 'CN']);
  const html = aircraftBody(d, J15);
  for (const x of [`data-holo="${J15}"`, '<h2>解説</h2>', '21.185 m', '<h2>諸元</h2>', '<h2>搭載機器</h2>', '<h2>武装</h2>', '<h2>派生型</h2>', 'この節の出典', '#/book/CN-cls-003', '写真の出典']) assert.ok(html.includes(x), x);
  assert.ok(!html.includes('undefined'));
  assert.ok(!/<section class="sec[^"]*"[^>]*><h2>(概要|載せて)/.test(html), '概要と載せている艦も畳む');
  // 載せている艦：同じ項目の割れ（002 型の 24 と 36）は「割れ」と出し、足し算に見せない
  const ships = html.slice(html.indexOf('data-k="ships"'));
  assert.match(ships, /CN-cls-002[\s\S]*?割れ[\s\S]*?CN-cls-003/);
  // 主な材料のほかの材料も名前を出す
  assert.ok(html.includes('ほかの材料：中国軍網'));
  assert.ok(page(d, '#/aircraft/CN-ac-none').notfound);
  assert.equal(upOf(parseHash(`#/aircraft/${J15}`)), '#/aircraft');
  assert.equal(upOf(parseHash('#/aircraft')), '#/');
});

test('航空機：最初の画面から一覧へ行ける（機種のある国だけ）。検索で当たる', () => {
  const d = db();
  assert.ok(page(d, '#/').html.includes('>航空機<'));
  assert.ok(!page(buildDb({ ...raw(), aircraft: [] }), '#/').html.includes('>航空機<'));
  for (const q of ['J-15', '殲-15', '飛鯊', 'ジエン']) assert.ok(searchAll(d, q).aircraft.some((a) => a.id === J15), q);
});

test('航空機：艦級の搭載機の名前から機種の頁へ飛ぶ。頁の無い機種（殲-35）には付けない', () => {
  const d = buildDb({ ...raw(), aircraft: raw().aircraft.filter((a) => a.id === J15) });
  const html = bookBody(d, 'CN-cls-001');
  assert.ok(html.includes(`href="#/aircraft/${J15}">J-15</a>／J-35`), '「J-15／J-35」は J-15 だけが link');
  assert.equal(acIdOf(d, '殲-15T'), J15);
  assert.equal(acIdOf(d, '殲-35'), null);
  assert.equal(acIdOf(d, 'J-15', 'JP'), null, 'ほかの国の艦級からは飛ばない');
});

test('航空機：解説を足しても、国の長い頁の解説を読んだ印は付かない（後から読んでも両方残る）', () => {
  const d = db();
  assert.equal(d.articlesLoaded.size, 0);
  addArticles(d, 'CN', readJson('data/articles/CN.json'));
  assert.ok(d.articles.has(J15) && d.articles.has('CN-cls-055'));
});

test('航空機の立体：公開の形と、崩れた形を弾くこと', () => {
  const h = planes.classes[J15];
  assert.equal(h.data, undefined);
  assert.match(h.glb.path, /^holo\/CN-ac-J-15\.[0-9a-f]{8}\.glb$/);
  assert.ok(h.glb.tris > 5000);
  const row = { id: 'CN-ac-X', specs: { length_m: [{ v: 20 }], span_m: [{ v: 14 }], height_m: [{ v: 5 }] } };
  const side = { aircraft: 'CN-ac-X', sources: [{ id: 's', name: '図', url: 'https://example.org/' }], src: 's', conf: 'B', parts: [{ node: 'airframe', name: '胴体', src: 's', conf: 'B' }] };
  const glb = (lo, hi, name = 'airframe') => encodeGlb([{ name, tris: boxTris(lo, hi) }]);
  const ok = glb([0, 0, -7], [20, 5, 7]);
  assert.equal(aircraftGlb(ok, side, row).tris, 12);
  const bad = (b, s, re) => assert.throws(() => aircraftGlb(b, s, row), re);
  bad(glb([0, 0, -7], [23, 5, 7]), side, /全長/);
  bad(glb([0, 0, -9], [20, 5, 9]), side, /全幅/);
  bad(glb([0, 1, -7], [20, 5, 7]), side, /地面/);
  bad(glb([0, 0, -6], [20, 5, 8]), side, /左右/);
  bad(glb([0, 0, -7], [20, 5, 7], 'wing'), side, /節 wing/);
  bad(ok, { ...side, conf: 'D' }, /確度/);
  bad(ok, { ...side, aircraft: 'CN-ac-Y' }, /機種と違う/);
  bad(ok, { ...side, parts: [{ ...side.parts[0], src: 'z' }] }, /sources に無い/);
});

test('航空機：全機種の頁が崩れずに描ける。どの機種にも解説があり、1 節目は概要', () => {
  const d = db();
  for (const a of d.aircraft) {
    const { html } = page(d, hrefOf(a.id));
    assert.ok(!/undefined|\[object|NaN/.test(html), a.id);
    assert.equal(d.articles.get(a.id)?.[0].role, '概要', a.id);
  }
});

test('航空機の立体：回転翼の幅・データの無い寸法・same_as の決まり', () => {
  const side = { aircraft: 'CN-ac-X', sources: [{ id: 's', name: '図', url: 'https://example.org/' }], src: 's', conf: 'B', parts: [{ node: 'airframe', name: '胴体', src: 's', conf: 'B' }] };
  const glb = (w) => encodeGlb([{ name: 'airframe', tris: boxTris([0, 0, -w / 2], [20, 5, w / 2]) }]);
  const heli = { id: 'CN-ac-X', specs: { length_m: [{ v: 20 }], rotor_diameter_m: [{ v: 16 }], height_m: [{ v: 5 }] } };
  assert.ok(aircraftGlb(glb(13.9), side, heli));
  assert.throws(() => aircraftGlb(glb(10), side, heli), /回転翼/);
  const uav = { id: 'CN-ac-X', specs: { length_m: [{ v: 20 }], span_m: [{ v: 14 }] } };
  assert.throws(() => aircraftGlb(glb(14), side, uav), /全高/);
  assert.ok(aircraftGlb(glb(14), { ...side, no_data: ['height_m'] }, uav));
  assert.throws(() => aircraftGlb(glb(14), { ...side, no_data: ['height_m', 'span_m'] }, uav), /no_data の span_m/);
});

test('航空機の束の取り込み：足す・置き換える・記号の取り合いを止める', async () => {
  const { merge, sameSources, renameSrc } = await import('../scripts/add-aircraft.mjs');
  const same = sameSources([{ id: 'A', url: 'u' }], [{ id: 'B', url: 'u' }, { id: 'C', url: 'v' }]);
  assert.deepEqual([...same], [['B', 'A']]);
  assert.deepEqual(renameSrc({ x: [{ v: 'B', src: ['A', 'B', 'C'] }] }, same), { x: [{ v: 'B', src: ['A', 'C'] }] });
  assert.deepEqual(merge([{ id: 'a', v: 1 }], [{ id: 'b' }, { id: 'a', v: 2 }]), [{ id: 'a', v: 2 }, { id: 'b' }]);
  assert.throws(() => merge([{ id: 'a', title: 'x', url: 'u' }], [{ id: 'a', title: 'y', url: 'u' }], ['title', 'url']), /別の出典/);
});

test('航空機の見出し：統幕の呼び名を頭に置き、中国の名は括弧に入れる', () => {
  const row = (country, ja, des, jso) => ({ country, name_ja: [{ v: ja }], names: [{ v: { name: des, kind: 'designation' } }], ...(jso ? { name_jso: [{ v: jso }] } : {}) });
  assert.equal(acLabel(row('CN', '殲-15', 'J-15', 'J-15戦闘機')), 'J-15戦闘機（殲-15）');
  assert.equal(acLabel(row('CN', '空潜-200', 'KQ-200', 'Y-9哨戒機')), 'Y-9哨戒機（空潜-200）');
  assert.equal(acLabel(row('CN', '殲-20', 'J-20')), 'J-20（殲-20）');
  assert.equal(acLabel(row('RU', 'Tu-95', 'Tu-95MS', 'Tu-95爆撃機')), 'Tu-95爆撃機');
  assert.equal(acLabel(row('US', 'B-52', 'B-52H')), 'B-52');
  assert.equal(acLabel(row('RU', 'オリオン', 'Orion')), 'Orion オリオン');
});

test('統幕の発表に出る呼び名は、発表の出典を付けて見出しの頭に出す', () => {
  const list = readJson('data/aircraft.json').filter((a) => a.name_jso);
  assert.ok(list.length >= 24);
  for (const a of list) {
    assert.ok(['CN', 'RU'].includes(a.country), a.id);
    assert.ok(a.id === 'CN-ac-KJ-200' || a.name_jso[0].src.every((s) => /^JS-/.test(s)), a.id);
    assert.ok(acLabel(a).startsWith(a.name_jso[0].v), a.id);
  }
  // 中国の機種の解説は、名前の由来の節のほかは英字の型式で書く
  const art = readJson('data/articles/aircraft.json');
  for (const [id, secs] of Object.entries(art)) if (id.startsWith('CN-')) for (const s of secs) if (s.role !== '名前の由来') assert.doesNotMatch(s.v.replace(/（[^（）]*）/g, ''), /(?:殲|轟|空警|空潜)-\d/, `${id} ${s.role}`);
});

// 閉じた輪（点検口・窓の枠・扉）を間引くと 1 点に潰れて見えなくなっていた
const collapsed = (p) => {
  if (p.shape !== 'poly') return false;
  const pts = p.rings.flat();
  return [0, 1, 2].every((k) => { const v = pts.map((q) => q[k]); return Math.max(...v) - Math.min(...v) < 0.075; }) && p.rings.every((r) => r.every((q, i) => q.every((v, k) => v === p.rings[0][i][k])));
};
test('航空機の立体の線や板は、1 点に潰れていない', () => {
  const p = [[1, 2, 3], [1, 1.95, 3], [1, 1.95, 3]];
  assert.ok(collapsed({ shape: 'poly', rings: [p, p] }), '潰れた線を見分けられる');
  assert.ok(!collapsed({ shape: 'poly', rings: [p, p.map(([x, y, z]) => [x + 0.5, y, z])] }), '普通の線は潰れと見ない');
  const dir = join(ROOT, 'profiles/aircraft/input');
  const bad = readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => readJson(`profiles/aircraft/input/${f}`).parts.filter(collapsed).map((q) => `${f}:${q.name}`));
  assert.deepEqual(bad, []);
});

test('航空機の長い頁：艦級の長い頁と同じ作り（骨組みは軽い・節へ飛べる・目次と絞り込み・要点の飛ぶ札）', () => {
  const d = db();
  for (const country of COUNTRY_CODES) {
    const list = aircraftGroups(d, country).flatMap((g) => g.list);
    const all = readJson('data/aircraft.json').filter((a) => a.country === country);
    assert.deepEqual(list.map((a) => a.id).toSorted(), all.map((a) => a.id).toSorted(), '種類のどれにも入らない機種がある');
    const sk = aircraftSkeleton(d, country);
    for (const x of ['data-fill=', 'data-est=', 'data-estw=', 'class="crumbs"', 'class="bk-h"']) assert.equal(sk.split(x).length - 1, list.length, `${country} ${x}`);
    assert.ok(!sk.includes('class="cf cf-') && !sk.includes('<figure') && !/data-estw?="(?:NaN|0)"/.test(sk));
    for (const a of list) assert.deepEqual(locateAircraft(d, a.id, country), { sec: a.id, row: a.id });
    assert.equal(tocListHtml(d, country, '', null, 'aircraft').split('class="trow').length - 1, list.length);
  }
  assert.equal(locateAircraft(d, J15, 'JP'), null);
  assert.match(tocHtml(d, 'CN', J15, 'aircraft'), /中国の航空機の目次/);
  assert.equal(tocListHtml(d, 'CN', 'KJ-500', null, 'aircraft').split('class="trow').length - 1, 1);
  // 飛ぶ札の先は、その節の中に必ずある
  for (const a of readJson('data/aircraft.json')) {
    const html = aircraftBody(d, a.id);
    for (const [, k] of html.matchAll(/data-go="([^"]+)"/g)) assert.ok(html.includes(`data-k="${k}"`), `${a.id} の札 ${k} の先が無い`);
    assert.ok(!html.includes('undefined'), a.id);
  }
});
