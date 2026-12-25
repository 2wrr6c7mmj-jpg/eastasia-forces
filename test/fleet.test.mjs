// 足どり（統幕の発表の通過と個艦の結びつけ）・編隊・大きさ比べの試験。ネットワークは使わない（通過のデータは見本を作る）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDb, DATA_FILES } from '../site/js/db.js';
import { buildTracks, matchShip, classKey, canLineUp, wayText, modelOf, unitList, dayText, shortDay, TRACKS_URL } from '../site/js/tracks.js';
import {
  fleetOf, fleetTitle, fleetSub, fleetNear, fleetListHtml, fleetView, sizeView, trackHtml, shipCardHtml, sizeIds, sizeStart, sizeItems, sizeSearch, sizeGroups, sizePickHtml, ratioText, lengthText, SIZE_MAX, TRACK_ROWS,
} from '../site/js/fleet.js';
import { COUNTRY_CODES } from '../site/js/labels.js';
import { layoutFleet, layoutSize, sizeGap, rulerStep, MAX_ITEMS, FleetStage } from '../site/js/fleet3d.js';
import { mountStage } from '../site/js/stage.js';
import { shipTag, shipLabel } from '../site/js/names.js';
import { parseHash, upOf, hashOf } from '../site/js/route.js';
import { render } from '../site/js/views.js';
import { bookBody } from '../site/js/book.js';
import { aircraftBody } from '../site/js/aircraft.js';
import { buildHolo as buildShape } from '../site/js/holo-geom.js';
import { nodeThree } from '../scripts/holo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
let cached;
/** 立体の一覧は、.glb のある艦級と機種を「立体あり」にした見本 */
function db() {
  if (cached) return cached;
  const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, JSON.parse(read(`data/${f}`))]));
  const classes = Object.fromEntries([...raw.classes, ...raw.aircraft].map((c) => c.id).filter((id) => { try { read(`profiles/${/-ac-/.test(id) ? 'aircraft' : 'glb'}/${id}.json`); return true; } catch { return false; } }).map((id) => [id, { glb: { path: `holo/${id}.00000000.glb` }, credit: '図' }]));
  cached = buildDb({ ...raw, holo: { classes } });
  return cached;
}
const FIELDS = ['sighting_id', 'release_id', 'nation', 'pub_date', 'date', 'date_end', 'strait_jp', 'dir', 'waters_from', 'waters_to', 'inferred', 'units', 'hulls', 'n_units', 'title', 'url', 'order'];
const row = (o) => { const r = { sighting_id: 1, release_id: 'a', nation: 'CN', pub_date: o.date, strait_jp: '宮古海峡', dir: 'NW', waters_from: '太平洋', waters_to: '東シナ海', inferred: 0, url: 'https://www.mod.go.jp/js/pdf/2026/p20261221_03.pdf', order: 0, ...o }; return FIELDS.map((f) => r[f]); };
const LN = { sighting_id: 2999, date: '2026-12-19', units: 'クズネツォフ級空母(16) / レンハイ級ミサイル駆逐艦(103) / レンハイ級ミサイル駆逐艦(104)', hulls: '103 104 16' };
const tracks = (...rows) => buildTracks(db(), { fields: FIELDS, rows: rows.map(row) });

test('足どり：発表の艦番号・艦級の名・日付で個艦に結びつけ、新しい順に並べる', () => {
  const t = tracks({ sighting_id: 1, release_id: 'b', date: '2026-10-14', dir: 'SE', units: 'クズネツォフ級空母(16) / ルーヤンⅢ級ミサイル駆逐艦(123)', hulls: '123 16' }, LN);
  assert.deepEqual(t.list.map((p) => p.id), ['2999', '1']);
  assert.deepEqual(t.byShip.get('CN-ship-16').map((p) => p.date), ['2026-12-19', '2026-10-14']);
  assert.deepEqual(t.byId.get('2999').members.map((m) => m.ship), ['CN-ship-16', 'CN-ship-103', 'CN-ship-104']);
  assert.equal(wayText(t.list[0]), '宮古海峡を北西へ');
  assert.equal(wayText({ strait: '与那国－西表', dir: null }), '与那国島と西表島の間を通過');
});

test('足どり：同じ番号を使い回した艦は、艦級の名と時期で分ける。決まらなければ結ばない', () => {
  const d = db();
  // 539：旧 053H2G の安慶（2010 年代まで）と 054A の蕪湖
  assert.equal(matchShip(d, 'CN', '539', 'ジャンカイⅡ級フリゲート', '2018-05-01')?.id, 'CN-ship-539-wuhu');
  assert.notEqual(matchShip(d, 'CN', '539', 'ジャンウェイⅠ級フリゲート', '2012-05-01')?.id, 'CN-ship-539-wuhu');
  assert.equal(matchShip(d, 'CN', '103', 'ジャンカイⅡ級フリゲート', '2026-12-19'), null, '艦級の名が違う');
  assert.equal(matchShip(d, 'CN', '103', 'レンハイ級ミサイル駆逐艦', '2015-01-01'), null, '就役の前');
  assert.equal(matchShip(d, 'RU', '103', 'レンハイ級ミサイル駆逐艦', '2026-12-19'), null, '国が違う');
  assert.equal(matchShip(d, 'CN', '99999', 'レンハイ級ミサイル駆逐艦', '2026-12-19'), null);
  assert.equal(matchShip(d, 'CN', '103', '', '2026-12-19'), null, '艦級の名が無い');
  // 改装で名の数字だけが違う（発表はウダロイⅢ級、こちらはウダロイⅠ級）
  assert.equal(matchShip(d, 'CNRU', '543', 'ウダロイⅢ級駆逐艦', '2026-12-23')?.id, 'RU-ship-543-marshalshaposhnikov');
});

test('足どり：艦級の名は「級」から後ろと括弧を落とし、ローマ数字と ヴ の書き方をそろえる', () => {
  assert.equal(classKey('ルーヤンⅢ級ミサイル駆逐艦'), 'ルーヤンIII');
  assert.equal(classKey('スラヴァ級'), classKey('スラバ級ミサイル巡洋艦'));
  assert.equal(classKey('ロプーチャII級（775M 型）'), 'ロプーチャII');
  assert.equal(classKey(undefined), '');
});

test('足どり：位置から当てた海峡の行・番号の無い行・同じ発表の書き直しの行は使わない。発表の外への link は落とす', () => {
  const t = tracks(LN, { ...LN, sighting_id: 5, inferred: 1, date: '2026-12-20' }, { ...LN, sighting_id: 6, dir: null }, { ...LN, sighting_id: 7, hulls: null, units: 'キロ級潜水艦×2 / フーチン級補給艦' }, { ...LN, sighting_id: 8, release_id: 'c', strait_jp: '対馬海峡', dir: null, url: 'https://example.com/x.pdf' });
  assert.deepEqual(t.list.map((p) => p.id).sort(), ['2999', '8']);
  assert.equal(t.byId.get('8').url, null);
  assert.ok(!trackHtml(db(), t, 'CN-ship-16').includes('example.com'));
});

test('足どり：崩れたデータは、黙って空にせず止める', () => {
  assert.throws(() => buildTracks(db(), {}), /形が違う/);
  assert.throws(() => buildTracks(db(), { fields: FIELDS.filter((f) => f !== 'hulls'), rows: [] }), /hulls が無い/);
});

test('足どり：番号の書かれていない艦も、発表の隻数に数えて名を出す（結びつけはしない）', () => {
  const d = db();
  assert.deepEqual(unitList('スラバ級ミサイル巡洋艦(011) / キロ級潜水艦×2 / ドゥブナ級補給艦', '011'), [{ hull: '011', cls: 'スラバ級ミサイル巡洋艦', n: 1 }, { hull: null, cls: 'キロ級潜水艦', n: 2 }, { hull: null, cls: 'ドゥブナ級補給艦', n: 1 }]);
  assert.deepEqual(unitList('', '16'), [{ hull: '16', cls: '', n: 1 }]);
  const t = tracks({ sighting_id: 9, nation: 'RU', date: '2026-07-01', units: 'スラバ級ミサイル巡洋艦(011) / キロ級潜水艦×2 / ドゥブナ級補給艦', hulls: '011' }, { sighting_id: 10, release_id: 'b', nation: 'RU', date: '2026-09-14', units: 'ウダロイⅢ級駆逐艦(543) / ウダロイⅠ級駆逐艦(564) / ドゥブナ級補給艦', hulls: '543 564' });
  const html = trackHtml(d, t, 'RU-ship-011-varyag').replace(/\u00a0/g, ' ');
  assert.ok(html.includes('キロ級潜水艦 2隻') && html.includes('ドゥブナ級補給艦') && !html.includes('単独'), html);
  assert.equal(t.byId.get('9').count, 4);
  const p = t.byId.get('10'), f = fleetOf(d, p);
  assert.ok(fleetSub(d, p, f.items).startsWith('DDG 543 マルシャル・シャポシニコフ ほか2隻。'));
  assert.deepEqual(f.without, ['ドゥブナ級補給艦']);
  // 同じ艦を 2 度書いた発表は 1 隻に数え、題と隻数の欄が同じだけ多いときは、名の分からない艦も数える
  const k = (o) => tracks({ ...LN, units: 'レンハイ級ミサイル駆逐艦(103) / レンハイ級ミサイル駆逐艦(103)', hulls: '103', n_units: 2, ...o });
  const a = k({ title: '中国海軍艦艇の動向について（レンハイ級ミサイル駆逐艦 他１隻）' }), b = k({ title: '中国海軍艦艇の動向について' });
  assert.deepEqual([a.list[0].members.length, a.list[0].count, b.list[0].count], [1, 2, 1]);
  assert.ok(trackHtml(d, a, 'CN-ship-103').includes('ほかに1隻') && trackHtml(d, b, 'CN-ship-103').includes('単独'));
  assert.equal(fleetNear(d, a.list[0], 2026), 'ほかの1隻は、データに艦名がありません。');
  // 題の隻数がデータにある艦より多ければ「単独」と書かない。別の海峡の行にいれば足りている
  const c = k({ n_units: 1, title: '（レンハイ級ミサイル駆逐艦 ほか１隻）' });
  assert.ok(!trackHtml(d, c, 'CN-ship-103').includes('単独') && trackHtml(d, c, 'CN-ship-103').includes('発表にはほかの艦もあります'));
  const e = tracks({ ...LN, units: 'レンハイ級ミサイル駆逐艦(103)', hulls: '103', title: '（他１隻）' }, { ...LN, sighting_id: 3, strait_jp: '対馬海峡', units: 'キロ級潜水艦', hulls: null, title: '（他１隻）' });
  assert.ok(trackHtml(d, e, 'CN-ship-103').includes('単独'));
});

test('足どり：同じ発表の別の日の通過を添える。期間でしか分からない通過は、始まりと終わりを出す', () => {
  const d = db();
  const t = tracks(LN, { ...LN, sighting_id: 2997, date: '2026-12-18', units: 'ルーヤンⅢ級ミサイル駆逐艦(123)', hulls: '123' }, { sighting_id: 26, release_id: 'c', date: '2023-05-03', date_end: '2023-05-08', strait_jp: '与那国－台湾', dir: 'S', units: 'ジャンカイⅡ級フリゲート(530) / ルーヤンⅢ級ミサイル駆逐艦(133)', hulls: '133 530' });
  const html = trackHtml(d, t, 'CN-ship-123').replace(/\u00a0/g, ' ');
  assert.ok(html.includes('同じ発表で 12/19 に CV 16 遼寧、DDG 103 鞍山、DDG 104 無錫') && !html.includes('単独'), html);
  assert.equal(fleetNear(d, t.byId.get('2999'), 2026).replace(/\u00a0/g, ' '), '同じ発表に、12/18 の DDG 123 淮南 の通過もあります。');
  assert.equal(fleetNear(d, t.byId.get('26'), 2026), '');
  assert.equal(fleetTitle(t.byId.get('26'), 2026), '2023/5/3〜8 与那国島と台湾の間を南へ');
  assert.ok(trackHtml(d, t, t.byId.get('26').members[1].ship).includes('2023/5/3〜8'));
  assert.deepEqual([dayText('2025-12-30', '2026-01-02'), dayText('2026-11-30', '2026-12-02'), shortDay('2026-12-18', 2026, '2026-12-19'), shortDay('2026-12-18', 2026)], ['2025/12/30〜2026/1/2', '2026/11/30〜12/2', '12/18〜19', '12/18']);
  // 終わりの日が始まりと同じ・前・崩れているときは 1 日
  for (const date_end of ['2026-12-19', '2026-12-01', 'x', null]) assert.equal(tracks({ ...LN, date_end }).list[0].end, null);
});

test('足どり：番号は発表に書かれた番号で出す（番号を付け替えた艦）', () => {
  const d = db(), s = d.ships.find((x) => x.country === 'CN' && new Set((x.hull_numbers ?? []).map((c) => c.v)).size > 1);
  const [a, b] = [...new Set(s.hull_numbers.map((c) => String(c.v)))];
  for (const n of [a, b]) assert.match(shipTag(d, s, { hull: n }), new RegExp(` ${n} `));
  const t = tracks({ ...LN, sighting_id: 70, date: '2024-05-01', units: 'ジャンカイⅡ級フリゲート(533) / ルーヤンⅢ級ミサイル駆逐艦(133)', hulls: '133 533' });
  assert.ok(fleetOf(d, t.list[0]).items.some((x) => x.tag === 'FFG 533 南通'), fleetOf(d, t.list[0]).items.map((x) => x.tag).join());
});

test('足どりの一覧：日付は発表への link、一緒に通った艦の名、並べる。多ければ畳み、無ければ何も出さない', () => {
  const d = db();
  const t = tracks(LN);
  const html = trackHtml(d, t, 'CN-ship-103');
  assert.match(html, /href="https:\/\/www\.mod\.go\.jp\/js\/pdf\/2026\/p20261221_03\.pdf"/);
  assert.ok(html.indexOf('CV\u00a016\u00a0遼寧') > 0 && html.indexOf('CV\u00a016\u00a0遼寧') < html.indexOf('DDG\u00a0104\u00a0無錫'), '大きい艦が先でない');
  assert.ok(!html.includes('DDG\u00a0103'), '自分を並べている');
  assert.match(html, /href="#\/fleet\?p=2999">並べる/);
  assert.ok(trackHtml(d, t, 'CN-ship-103', '2999').includes('表示中'));
  assert.equal(trackHtml(d, t, 'CN-ship-101'), '');
  const many = tracks(...Array.from({ length: TRACK_ROWS + 3 }, (_, i) => ({ ...LN, sighting_id: i + 1, release_id: `r${i}`, date: `2026-11-${10 + i}` })));
  assert.match(trackHtml(d, many, 'CN-ship-16'), /<details class="fl-more"><summary>前の 3 回/);
  // 1 隻だけの通過は「単独」で、並べる札を出さない
  const one = tracks({ ...LN, hulls: '103', units: 'レンハイ級ミサイル駆逐艦(103)' });
  assert.ok(trackHtml(d, one, 'CN-ship-103').includes('単独') && !trackHtml(d, one, 'CN-ship-103').includes('並べる'));
  // 決まらない艦は発表の書き方のまま（esc を通す）
  const bad = tracks({ ...LN, hulls: '103 777', units: 'レンハイ級ミサイル駆逐艦(103) / <b>謎</b>級艦(777)' });
  const h = trackHtml(d, bad, 'CN-ship-103');
  assert.ok(h.includes('&lt;b&gt;謎&lt;/b&gt;級艦\u00a0777') && !h.includes('<b>謎'));
});

test('名前の札：「DDG 123 淮南」の形（空白で区切り、読みなし）。長い頁の個艦の名は変えない', () => {
  const d = db();
  const tag = (id) => shipTag(d, d.byId.get(id));
  assert.equal(tag('CN-ship-123'), 'DDG 123 淮南');
  assert.equal(tag('CN-ship-16'), 'CV 16 遼寧');
  assert.equal(tag('JP-ship-179-maya'), 'DDG 179 まや');
  assert.equal(tag('RU-ship-343-rezkiy'), 'FFL 343 レズキー');
  assert.equal(shipTag(d, d.byId.get('CN-ship-123'), { brief: true }), 'DDG 123');
  assert.equal(shipLabel(d, d.byId.get('CN-ship-123')), 'DDG-123 淮南（ホアイナン）');
  for (const s of d.ships) { const x = shipTag(d, s); assert.ok(x && !/undefined|null|（/.test(x), `${s.id} ${x}`); }
});

test('編隊：大きい艦が先頭。立体の無い艦は並べずに名を出す。題と一覧', () => {
  const d = db();
  const t = tracks(LN, { ...LN, sighting_id: 4, release_id: 'z', date: '2025-06-01', hulls: '103 777', units: 'レンハイ級ミサイル駆逐艦(103) / 謎級艦(777)' });
  const p = t.byId.get('2999'), f = fleetOf(d, p);
  assert.deepEqual(f.items.map((x) => x.tag), ['CV 16 遼寧', 'DDG 103 鞍山', 'DDG 104 無錫']);
  assert.deepEqual(f.items.map((x) => x.model), ['CN-cls-001', 'CN-cls-055', 'CN-cls-055']);
  assert.equal(fleetTitle(p, 2026), '12/19 宮古海峡を北西へ');
  assert.equal(fleetTitle(p, 2027), '2026/12/19 宮古海峡を北西へ');
  assert.equal(fleetSub(d, p, f.items), 'CV 16 遼寧 ほか2隻。太平洋から東シナ海へ');
  assert.deepEqual(fleetOf(d, t.byId.get('4')).without, ['謎級艦 777']);
  assert.equal(canLineUp(d, t.byId.get('4')), false, '立体が 1 隻だけの通過を編隊にしている');
  const list = fleetListHtml(d, t, '2999', 2026);
  assert.ok(list.includes('aria-current="true"') && !list.includes('p=4"'));
  const card = shipCardHtml(d, t, f.items[1], '2999');
  assert.ok(card.includes('DDG 103 鞍山') && card.includes('（アンシャン）') && card.includes('レンハイ級（055型）'));
  assert.equal(modelOf(d, 'CN-ship-103'), 'CN-cls-055');
});

test('編隊の並び：先導が先頭で、どの 2 隻も重ならない（上限の数まで、大きい艦ばかりでも）', () => {
  for (let n = 1; n <= MAX_ITEMS; n++) for (const pick of [(i) => (i ? { L: 180, B: 21 } : { L: 306, B: 75 }), () => ({ L: 330, B: 78 }), (i) => ({ L: 60 + i * 20, B: 10 + i })]) {
    const dims = Array.from({ length: n }, (_, i) => pick(i)), at = layoutFleet(dims);
    assert.deepEqual(at[0], [0, 0]);
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
      const gx = Math.abs(at[i][0] - at[j][0]) - (dims[i].L + dims[j].L) / 2, gz = Math.abs(at[i][1] - at[j][1]) - (dims[i].B + dims[j].B) / 2;
      assert.ok(gx > 5 || gz > 5, `${n} 隻の ${i} と ${j} が重なる（${gx}・${gz}）`);
      if (i) assert.ok(at[i][0] < 0, '先導より前にいる');
    }
  }
  assert.deepEqual(layoutFleet([]), []);
});

test('大きさ比べの並び：艦尾をそろえ、間を空けて手前へ並べる。物差しは一番長い物に合わせる', () => {
  const dims = [{ L: 316, B: 78 }, { L: 180, B: 21 }, { L: 21, B: 15 }], at = layoutSize(dims);
  dims.forEach((d, i) => assert.equal(at[i][0] - d.L / 2, 0));
  for (let i = 1; i < 3; i++) assert.ok(Math.abs(at[i][1] - at[i - 1][1] - (dims[i].B + dims[i - 1].B) / 2 - sizeGap(dims)) < 1e-9);
  assert.deepEqual([316, 84, 21].map(rulerStep), [100, 20, 10]);
});

test('大きさ比べ：URL の ids は立体のある艦級・機種だけを、重なりなしで上限まで読む', () => {
  const d = db();
  assert.deepEqual(sizeIds(d, { ids: 'CN-cls-055,CN-cls-055,JP-cls-maya,CN-ship-103,x,CN-ac-J-15' }), ['CN-cls-055', 'JP-cls-maya', 'CN-ac-J-15']);
  assert.deepEqual(sizeIds(d, {}), []);
  assert.equal(sizeIds(d, { ids: d.classes.map((c) => c.id).join(',') }).length, SIZE_MAX);
  assert.equal(sizeStart(d).length, 4);
  assert.deepEqual(sizeItems(d, ['JP-cls-maya', 'CN-cls-003']).map((x) => x.tag), ['003型', 'まや型'], '長い物が先（奥）でない');
  assert.equal(sizeItems(d, ['CN-ac-J-20'])[0].tag, 'J-20');
  assert.equal(lengthText(d, 'CN-cls-055'), '180 m');
  assert.ok(lengthText(d, 'CN-cls-052DL').includes('割れ'));
  assert.equal(ratioText([{ tag: 'A', model: 'a', len: 306.4 }, { tag: 'B', model: 'b', len: 180 }]), 'Aの長さはBの約1.7倍');
  assert.equal(ratioText([{ tag: 'A', model: 'a', len: 180 }, { tag: 'B', model: 'b', len: null }]), '');
});

test('大きさ比べ：国 → 種類 → 名前の順に押して選べる。並べている物は印つきで外せ、上限なら足せない', () => {
  const d = db();
  const at = (country, kind = null) => ({ country, kind });
  // 立体のある艦級・機種は、どれも 1 つの種類に 1 度だけ出る（行き止まりを作らない）
  const all = COUNTRY_CODES.flatMap((c) => sizeGroups(d, c).flatMap((g) => g.ids));
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual(all.toSorted(), [...d.classes, ...d.aircraft].filter((x) => d.holo.has(x.id)).map((x) => x.id).toSorted());
  const top = sizePickHtml(d, ['CN-cls-055'], at('JP'));
  assert.equal(top.match(/data-cty=/g).length, COUNTRY_CODES.length);
  assert.match(top, /data-cty="JP" aria-current="true"/);
  assert.ok(top.includes('data-kind="dd"') && !top.includes('data-add'));
  const dd = sizePickHtml(d, ['CN-cls-055', 'JP-cls-maya'], at('JP', 'dd'));
  assert.ok(dd.includes('data-rm="JP-cls-maya" aria-pressed="true"') && dd.includes('data-add="JP-cls-atago" aria-pressed="false"'));
  assert.match(sizePickHtml(d, ['JP-cls-maya'], at('JP', 'dd')), /data-rm="JP-cls-maya" aria-pressed="true" disabled/, '最後の 1 つは外せない');
  // 名前で探す
  const same = sizePickHtml(d, [], at('CN'), 'AH-1S');
  assert.ok(same.includes('AH-1S（日本）') && same.includes('AH-1S（韓国）'), same);
  assert.ok(sizeSearch(d, 'まや', []).includes('JP-cls-maya'));
  assert.ok(sizeSearch(d, 'ニミッツ', []).length > 0 && sizeSearch(d, 'J-15', []).includes('CN-ac-J-15'));
  assert.deepEqual(sizeSearch(d, '  ', []), []);
  const full = d.classes.filter((c) => d.holo.has(c.id)).slice(0, SIZE_MAX).map((c) => c.id);
  assert.ok(!/data-add="[^"]+" aria-pressed="false">/.test(sizePickHtml(d, full, at('US', 'cv'))), '上限なのに押せる');
  assert.ok(!sizePickHtml(d, ['CN-cls-055'], at('CN'), '<img>').includes('<img>'));
});

test('頁：編隊と大きさ比べは URL で開け、最初の画面と艦級・機種の節から行ける。戻ると最初の画面', () => {
  const d = db();
  assert.deepEqual(parseHash('#/fleet?p=2999'), { page: 'fleet', id: null, params: { p: '2999' } });
  assert.deepEqual(sizeIds(d, parseHash(hashOf('size', null, { ids: 'CN-cls-055,JP-cls-maya' })).params), ['CN-cls-055', 'JP-cls-maya']);
  for (const [h, t] of [['#/fleet', '編隊'], ['#/size', '大きさ比べ']]) {
    const r = render(d, parseHash(h));
    assert.equal(r.title, t);
    assert.ok(r.html.includes('class="fl-stage"') && !/style="/.test(r.html), 'CSP で止まる style 属性がある');
    assert.equal(upOf(parseHash(h)), '#/');
    assert.ok(render(d, parseHash('#/')).html.includes(`href="${h}"`), `最初の画面に ${t} が無い`);
  }
  assert.ok(render(d, parseHash('#/fleet')).html.includes('data-mode="size"'));
  assert.match(bookBody(d, 'CN-cls-055'), /href="#\/size\?ids=CN-cls-055">大きさ比べ/);
  assert.match(aircraftBody(d, 'CN-ac-J-15'), /href="#\/size\?ids=CN-ac-J-15">大きさ比べ/);
  assert.match(read('site/js/stage.js'), /並びと間隔は演出です。統幕の発表に隊形は書かれていません。/);
});

test('札：混み合う細い画面では番号だけにし、題には重ねない。選んだ艦は名前まで出す', () => {
  const mk = (n, W, sel) => {
    const el = () => { const st = {}; return { style: { setProperty: (k, v) => { st[k] = v; }, st }, set: new Set(), classList: { toggle(c, on) { on ? this.o.add(c) : this.o.delete(c); }, o: new Set() } }; };
    const order = Array.from({ length: n }, (_, i) => ({ key: `k${i}`, L: 100, B: 20, H: 30, bottom: -5, pos: { x: 0, y: i }, to: { x: 0, y: i }, tagText: `DDG ${i} なまえ`, brief: `DDG ${i}`, name: { textContent: '' }, face: { offsetWidth: 90, offsetHeight: 26 }, tag: el() }));
    const self = Object.assign(Object.create(FleetStage.prototype), { W, order, mode: 'fleet', sel, head: { offsetHeight: 96 }, marks: [], project: (x, y, z) => [100 + (z % 3) * 40, 300 + z * 12, true] });
    self.labels();
    return order;
  };
  assert.ok(mk(7, 390, 'k6').every((s) => s.name.textContent === (s.key === 'k6' ? s.tagText : s.brief)));
  assert.ok(mk(6, 390, null).every((s) => s.name.textContent === s.tagText));
  assert.ok(mk(7, 1200, null).every((s) => s.name.textContent === s.tagText));
  for (const s of mk(16, 390, null)) if (s.tag.style.visibility !== 'hidden') assert.ok(Number(/,(-?[\d.]+)px/.exec(s.tag.style.transform)[1]) >= 80, '札が題に重なる');
  const box = mk(16, 390, null).filter((s) => s.tag.style.visibility === '').map((s) => { const [, x, y] = /([-\d.]+)px,([-\d.]+)px/.exec(s.tag.style.transform).map(Number); return [x + parseFloat(s.tag.style.st['--dx']), y]; });
  assert.ok(box.length >= 6, `札が ${box.length} しか出ない`);
  box.forEach(([x, y], i) => box.slice(0, i).forEach(([a, b]) => assert.ok(Math.abs(x - a) >= 90 || Math.abs(y - b) >= 26, `札どうしが重なる ${[x, y, a, b]}`)));
});

test('並べて描く部品：形を使い回しても材質は 1 隻ごと。国の側の色を付け、乗り換えたら前の艦を片づける', async () => {
  const T = nodeThree(ROOT);
  const geo = JSON.parse(read('test/fixtures/holo-coarse-ships.json'))[0];
  const { holoGeometry } = await import('../scripts/holo.mjs');
  const data = holoGeometry(geo), clip = { line: new T.Plane(new T.Vector3(-1, 0, 0), 1e5), fill: new T.Plane(new T.Vector3(-1, 0, 0), 1e5) };
  const b = buildShape(T, data, clip);
  b.lineGap = 0.6;
  const self = Object.assign(Object.create(FleetStage.prototype), { T, clip });
  const cn = self.instance(b, 'CN'), jp = self.instance(b, 'JP');
  assert.ok(cn.lines.length >= 3 && cn.fills.length >= 1);
  assert.equal(cn.lines[0].n.geometry, jp.lines[0].n.geometry, '形を使い回していない');
  assert.notEqual(cn.lines[0].m, jp.lines[0].m);
  const hue = (l) => { const c = l.m.color; return c.r > c.b ? 'red' : 'blue'; };
  assert.deepEqual([hue(cn.lines[0]), hue(jp.lines[0])], ['red', 'blue']);
  const sh = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <dithering_fragment>' };
  jp.fills.find((m) => m.isMeshPhongMaterial).onBeforeCompile(sh);
  assert.ok(sh.uniforms.uSide.value.z > sh.uniforms.uSide.value.x && /gl_FragColor\.rgb=uSide\*dot/.test(sh.fragmentShader) && sh.uniforms.uH, '国の色か高さの陰影が抜けている');
});

/** 編隊・大きさ比べの頁を、描く部品と DOM を差し替えて動かす */
function page(route, json, { fail = [], hold = null } = {}) {
  const els = new Map(), calls = [], on = {};
  const doc = { activeElement: null, createElement: () => ({ getContext: () => ({}) }) };
  const el = (k) => {
    if (!els.has(k)) els.set(k, { k, hidden: false, textContent: '', innerHTML: '', style: {}, dataset: {}, attrs: {}, setAttribute(a, v) { this.attrs[a] = v; }, querySelector: (s) => el(`${k} ${s}`), focus() { doc.activeElement = this; }, getBoundingClientRect: () => ({ top: 0 }) });
    return els.get(k);
  };
  const main = { querySelector: el, querySelectorAll: () => [], contains: () => true, addEventListener: (t, f) => { on[t] = f; }, removeEventListener: () => {} };
  class Stage {
    constructor(o) { this.o = o; this.built = new Map(); this.order = []; this.mode = null; this.sel = null; }
    async show(list, { mode, sel }) { if (hold) await hold; const f = (x) => (typeof x === 'function' ? x() : x); this.order = list.filter((x) => !fail.includes(x.key)); this.mode = f(mode); this.sel = f(sel) ?? null; return list.filter((x) => fail.includes(x.key)).map((x) => x.key); }
    setMode(m) { this.mode = m; } select(k) { this.sel = k; } setStill(v) { this.still = v; } dispose() { calls.push('dispose'); }
  }
  let made = null;
  const d = db(), t = json ? buildTracks(d, json) : null;
  const win = { THREE: { LineSegments2: 1 }, matchMedia: () => ({ matches: false }), scrollTo: () => {} };
  const urls = [];
  const ctl = mountStage({ main, db: d, route: parseHash(route), tracks: async () => { if (!t) throw new Error('x'); return t; }, setIds: (x) => urls.push(x), doc, win, Stage: class extends Stage { constructor(o) { super(o); made = this; } } });
  const click = (dataset) => { const b = { dataset, closest: () => b }; on.click({ target: b }); };
  return { el, click, ctl, calls, urls, doc, stage: () => made, wait: () => new Promise((ok) => setTimeout(ok, 5)) };
}
const DATA = { fields: FIELDS, rows: [LN, { ...LN, sighting_id: 2997, date: '2026-12-18', units: 'ルーヤンⅢ級ミサイル駆逐艦(123)', hulls: '123' }].map(row) };

test('編隊の頁：読み込みの間に押した「大きさ比べ」と艦が、読み終えた絵にも効く', async () => {
  let go;
  const p = page('#/fleet?p=2999', DATA, { hold: new Promise((ok) => { go = ok; }) });
  await p.wait();
  p.click({ mode: 'size' });
  p.click({ pick: 'CN-ship-103' });
  go(); await p.wait();
  assert.deepEqual([p.stage().mode, p.stage().sel], ['size', 'CN-ship-103']);
  assert.equal(p.el('.fl-head h1').textContent, '艦尾をそろえた大きさ比べ');
  assert.equal(p.doc.activeElement.k, '.fl-x', '開いた札に焦点が移らない');
  p.click({ pick: '' });
  assert.equal(p.stage().sel, null);
  assert.equal(p.doc.activeElement.k, '.fl-mem [data-pick="CN-ship-103"]', '元のボタンに焦点が戻らない');
  p.ctl.leave();
  assert.deepEqual(p.calls, ['dispose']);
});

test('編隊の頁：動きを止められる。並べられない番号・無い番号の URL は、断ってから一番新しい編隊を出す', async () => {
  const p = page('#/fleet?p=2999', DATA);
  await p.wait();
  assert.equal(p.el('[data-still]').hidden, false);
  p.click({ still: '' });
  assert.deepEqual([p.stage().still, p.el('[data-still]').textContent], [true, '動かす']);
  p.click({ mode: 'size' });
  assert.equal(p.el('[data-still]').hidden, true);
  assert.equal(p.el('.fl-miss').hidden, true);
  for (const [id, want] of [['2997', /DDG 123 淮南）は、立体のある艦が 2 隻に届かず並べられません/], ['nope', /この番号の通過は見つかりません/]]) {
    const q = page(`#/fleet?p=${id}`, DATA);
    await q.wait();
    assert.match(q.el('.fl-miss').textContent, want);
    assert.ok(q.el('.fl-list').innerHTML.includes('p=2999') && q.stage().order.length === 3);
  }
  const bad = page('#/fleet', null);
  await bad.wait();
  assert.match(bad.el('.fl-load p').textContent, /データを読めません/);
});

test('大きさ比べの頁：一部の立体を読めないときは名を出し、比べる文から除く。足す・外すで URL と焦点が動く', async () => {
  const p = page('#/size?ids=CN-cls-055,CN-cls-003,JP-cls-maya', null, { fail: ['CN-cls-003'] });
  await p.wait();
  assert.equal(p.el('.fl-load p').textContent, '003型 の立体を読めません。通信を確かめて、開き直してください');
  assert.ok(!p.el('.fl-head p').textContent.includes('003型') && p.el('.fl-head p').textContent.includes('055型'));
  p.click({ add: 'CN-ac-J-20' });
  assert.deepEqual(p.urls.at(-1), ['CN-cls-055', 'CN-cls-003', 'JP-cls-maya', 'CN-ac-J-20']);
  assert.equal(p.doc.activeElement.k, '.fl-hits [data-rm="CN-ac-J-20"]');
  p.click({ rm: 'CN-cls-003' });
  assert.deepEqual(p.urls.at(-1), ['CN-cls-055', 'JP-cls-maya', 'CN-ac-J-20']);
  assert.equal(p.doc.activeElement.k, '.fl-rm');
});

test('編隊・大きさ比べの頁：読み上げと鍵盤の手掛かりがあり、足どりの畳みは戻る位置の数えに入れない', () => {
  for (const v of [fleetView(), sizeView()]) assert.ok(/aria-label="[^"]*矢印キー[^"]*"/.test(v.html) && v.html.includes('class="fl-load" role="status"'));
  assert.match(read('site/js/fleet3d.js'), /setAttribute\('aria-hidden', 'true'\)/);
  const app = read('site/js/app.js');
  assert.match(app, /filter\(\(d\) => !d\.closest\('\.fl-track'\)\)/);
  assert.equal(app.split(".querySelectorAll('.bk-sbody details')").length, 2, '畳みの数え方が 2 通りある');
  assert.match(read('site/css/site.css'), /@media \(orientation: landscape\) and \(max-height: 500px\) \{[^@]*\.fl \{ display: grid/);
});

test('通過のデータ：読むのは 1 か所だけで、開いたときに読む（起動のときには読まない）', () => {
  assert.match(TRACKS_URL, /^https:\/\/[a-z0-9-]+\.github\.io\/observatory-data\/data\/jso\/passages\.json$/);
  const app = read('site/js/app.js');
  assert.ok(!/TRACKS_URL|loadTracks/.test(app.slice(app.indexOf('async function boot()'))), '起動のときに読んでいる');
  assert.match(app, /tracksP\.catch\(\(\) => \{ tracksP = null; \}\)/, '読めなかったとき、次に読み直さない');
});
