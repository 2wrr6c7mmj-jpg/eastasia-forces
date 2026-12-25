// scripts/check.mjs が正しいデータを通し、崩れたデータを弾くことを確かめる。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { checkData, checkDir, loadData, isRealDate, claimGroups, choiceOptions, unitCompatible, todayInTokyo, periodEdge, COUNT_IN_NAME_RE, ARTICLE_LEAD, ARTICLE_LIMITS, charCount, isMediaPdfUrl } from '../scripts/check.mjs';
import { mergeBundle, insertSources, sourceGroup, rowLabel } from '../scripts/add-articles.mjs';
import { pinyinToKana, natoToKana, splitPinyin, syllableCount, hanziCount } from '../scripts/kana.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TODAY = '2026-12-31';
const examples = () => structuredClone(loadData(join(ROOT, 'examples')).data);
const row = (rows, id) => {
  const r = rows.find((x) => x.id === id);
  assert.ok(r, `見本に ${id} が無い`);
  return r;
};
const check = (d, options = {}) => checkData(d, {}, { today: TODAY, ...options });

/** 崩したデータを確かめ、誤りの文に needle が含まれることを確かめる */
function expectError(data, needle, options) {
  const { errors } = check(data, options);
  assert.ok(
    errors.some((e) => e.message.includes(needle)),
    `「${needle}」の誤りが出ない。出た誤り：${JSON.stringify(errors, null, 2)}`,
  );
}
function expectNoError(data, options) {
  assert.deepEqual(check(data, options).errors, []);
}

test('data/ が通る（公開データとして）', () => {
  assert.deepEqual(checkDir(join(ROOT, 'data'), { publish: true }).errors, []);
});

test('examples/ が通る', () => {
  expectNoError(examples());
});

test('examples/ はどの種類も 1 行以上ある（形の見本として）', () => {
  for (const [kind, rows] of Object.entries(examples())) {
    // 解説は国ごとのファイル（国 → 艦級 → 節）
    assert.ok((kind === 'articles' ? Object.keys(rows.CN ?? {}) : rows).length > 0, `${kind} が空`);
  }
});

test('置き場が無ければ誤りにする（空として通さない）', () => {
  const { errors } = checkDir(join(ROOT, 'no-such-dir'));
  assert.ok(errors.some((e) => e.message.includes('置き場が無い')));
});

test('日付：年だけ・年月だけを受け、ありえない日を弾く', () => {
  for (const ok of ['2019', '2019-05', '2019-05-10', '2024-02-29']) assert.ok(isRealDate(ok), ok);
  for (const ng of ['2019-13', '2019-02-30', '2023-02-29', '19', '2019/05/10']) assert.ok(!isRealDate(ng), ng);
});

// ---- 形 ----

test('形：claim に出典が無いと弾く', () => {
  const d = examples();
  delete d.classes[0].type[0].src;
  expectError(d, '形が違う');
});

test('形：確度が語彙の外だと弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').launched[0].conf = 'certain';
  expectError(d, '形が違う');
});

test('形：知らない項目を弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').colour = [{ v: 'grey', src: ['EX-1'], conf: 'low' }];
  expectError(d, '形が違う');
});

test('形：claim の中の知らない項目を弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').launched[0].confidence = 'low';
  expectError(d, '形が違う');
});

test('形：country と service が無い行を弾く', () => {
  const d = examples();
  delete d.units[0].country;
  delete d.units[0].service;
  expectError(d, '形が違う');
});

test('形：日付の書き方の誤りを弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').commissioned[0].v = '2021/12/28';
  expectError(d, '形が違う');
});

test('形：参照の種類が違う ID を弾く（class に部隊の ID）', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').class[0].v = 'CN-unit-esf';
  expectError(d, '形が違う');
});

test('形：艦番号の前後の空白を弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').hull_numbers[0].v = ' 133';
  expectError(d, '形が違う');
});

test('形：文字列の前後の空白を弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').name_ja[0].v = '包頭 ';
  expectError(d, '形が違う');
});

test('形：qualifier が語彙の外だと弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-094').specs.test_depth_m[0].qualifier = 'about';
  expectError(d, '形が違う');
});

test('形：航続は {nmi, at_kn} の形（数だけは弾く）', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').specs.range[0].v = 4500;
  expectError(d, '形が違う');
});

test('形：幅のある値に max が無いと弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-002').specs.displacement_full_t[0].v = { min: 60000 };
  expectError(d, '形が違う');
});

test('形：諸元の知らない項目を弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-094').specs.depth_m = [{ v: 400, src: ['WE-094'], conf: 'low' }];
  expectError(d, '形が違う');
});

test('形：web の出典に url が無いと弾く', () => {
  const d = examples();
  delete row(d.sources, 'WE-001').url;
  expectError(d, '形が違う');
});

test('形：analysis の出典は url が無くても通す', () => {
  const d = examples();
  assert.equal(row(d.sources, 'EST-OPS').url, undefined);
  expectNoError(d);
});

test('形：出典に kind が無いと弾く', () => {
  const d = examples();
  delete row(d.sources, 'WE-001').kind;
  expectError(d, '形が違う');
});

test('形：移管先に軍種が無いと弾く', () => {
  const d = examples();
  delete row(d.ships, 'CN-ship-580-datong').transferred_to[0].v.service;
  expectError(d, '形が違う');
});

test('形：艦番号の無い艦を通す', () => {
  const d = examples();
  assert.equal(row(d.ships, 'CN-ship-004-1').hull_numbers, undefined);
  expectNoError(d);
});

// ---- claim のまとまり（割れと別の項目・両方正しい値の区別） ----

test('まとまり：1 つの値の項目で v が違えば割れ（包頭の建造所）', () => {
  const g = claimGroups(row(examples().ships, 'CN-ship-133').builder);
  assert.equal(g.length, 1);
  assert.equal(g[0].split, true);
});

test('まとまり：role が違えば両方正しい値（遼寧の建造所：起工・進水と改装）', () => {
  const g = claimGroups(row(examples().ships, 'CN-ship-16').builder);
  assert.equal(g.length, 2);
  assert.ok(g.every((x) => !x.split));
});

test('まとまり：一覧で item が同じなら 1 項目の割れ、違えば別の項目（002 の搭載機）', () => {
  const g = claimGroups(row(examples().classes, 'CN-cls-002').aircraft, { list: true });
  assert.equal(g.length, 3); // 計・殲-15・直-18J
  assert.equal(g.find((x) => x.item === '殲-15').split, true);
  assert.equal(g.find((x) => x.item === '直-18J').split, false);
});

test('まとまり：一覧で item が無ければ claim ごとに別の項目（航続）', () => {
  const g = claimGroups(row(examples().classes, 'CN-cls-001').specs.range, { list: true });
  assert.equal(g.length, 2);
  assert.ok(g.every((x) => !x.split));
});

test('まとまり：期間が違えば履歴（遼寧の旧名）', () => {
  const g = claimGroups(row(examples().ships, 'CN-ship-16').name_latin);
  assert.equal(g.length, 3);
  assert.ok(g.every((x) => !x.split));
});

test('整合：item を 1 つの値の項目で使うと弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').builder[0].item = '江南';
  expectError(d, 'item は一覧の項目だけ');
});

// ---- 参照と整合 ----

test('整合：出典の表に無い記号を弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').launched[0].src = ['WE-999'];
  expectError(d, '出典の表に無い記号：WE-999');
});

test('整合：活動の出典も確かめる', () => {
  const d = examples();
  d.events[0].src = ['NOPE'];
  expectError(d, '出典の表に無い記号：NOPE');
});

test('整合：出典の記号の重なりを弾く', () => {
  const d = examples();
  d.sources.push({ ...d.sources[0] });
  expectError(d, '出典の記号が重なる');
});

test('整合：出典の取得日のありえない日付を弾く', () => {
  const d = examples();
  row(d.sources, 'WE-001').retrieved = '2026-02-30';
  expectError(d, 'ありえない日付：2026-02-30');
});

test('整合：出典の取得日の未来の日付を弾く', () => {
  const d = examples();
  row(d.sources, 'WE-001').retrieved = '2027-01-01';
  expectError(d, '未来の日付');
});

test('整合：asof の未来の日付を弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').launched[0].asof = '2027';
  expectError(d, 'asof が未来の日付');
});

test('整合：ID の重なりを弾く', () => {
  const d = examples();
  d.ships.push(structuredClone(row(d.ships, 'CN-ship-133')));
  expectError(d, 'ID が重なる');
});

test('整合：ID の国と country の食い違いを弾く', () => {
  const d = examples();
  row(d.places, 'CN-place-example-base').country = 'TW';
  expectError(d, 'ID の国');
});

test('整合：参照の先が無い艦級を弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').class[0].v = 'CN-cls-999';
  expectError(d, '参照の先が無い：CN-cls-999');
});

test('整合：参照の先が無い母港を弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').homeport[0].v = 'CN-place-nowhere';
  expectError(d, '参照の先が無い：CN-place-nowhere');
});

test('整合：参照の先が無い建造所を弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').builders[0].v = 'CN-place-nowhere';
  expectError(d, '参照の先が無い：CN-place-nowhere');
});

test('整合：建造所が造船所でない場所なら注意', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').builder[0].v = 'CN-place-example-base';
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('造船所')));
});

test('整合：活動から参照の先が無い艦を弾く', () => {
  const d = examples();
  d.events[0].ships.push('CN-ship-000');
  expectError(d, '参照の先が無い：CN-ship-000');
});

test('整合：艦種の語彙に無い記号を弾く', () => {
  const d = examples();
  d.classes[0].type[0].v = 'BB';
  expectError(d, '艦種の語彙に無い記号：BB');
});

test('整合：元の艦級（variant_of）の先が無いと弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052DL').variant_of[0].v = 'CN-cls-052X';
  expectError(d, '参照の先が無い：CN-cls-052X');
});

test('整合：元の艦級が自分自身だと弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052DL').variant_of[0].v = 'CN-cls-052DL';
  expectError(d, '自分自身');
});

test('整合：艦級の派生の輪を弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').variant_of = [{ v: 'CN-cls-052DL', src: ['WE-052D'], conf: 'low' }];
  expectError(d, '艦級の派生の関係が輪になる');
});

test('整合：部隊の上下関係の輪を弾く', () => {
  const d = examples();
  d.units[0].parent = [{ v: 'CN-unit-esf-dd3', src: ['EX-1'], conf: 'low' }];
  expectError(d, '部隊の上下関係が輪になる');
});

test('部隊：3 段の上下関係の輪を弾く', () => {
  const d = examples();
  row(d.units, 'CN-unit-eastern-tc').parent = [{ v: 'CN-unit-esf-dd3', src: ['EX-1'], conf: 'low' }];
  expectError(d, '部隊の上下関係が輪になる');
});

test('部隊：上の部隊が自分自身を指すと弾く', () => {
  const d = examples();
  row(d.units, 'CN-unit-esf-dd3').parent[0].v = 'CN-unit-esf-dd3';
  expectError(d, '上の部隊が自分自身を指している');
});

test('部隊：参照の先が無い所属・上の部隊・駐屯地を弾く', () => {
  for (const [kind, id, key, v] of [
    ['ships', 'CN-ship-133', 'unit', 'CN-unit-nowhere'],
    ['units', 'CN-unit-esf-dd3', 'parent', 'CN-unit-nowhere'],
    ['units', 'CN-unit-esf-dd3', 'garrison', 'CN-place-nowhere'],
  ]) {
    const d = examples();
    row(d[kind], id)[key][0].v = v;
    expectError(d, `参照の先が無い：${v}`);
  }
});

test('部隊：所属・駐屯地に違う種類の ID を書くと弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').unit[0].v = 'CN-place-example-base';
  expectError(d, '形が違う');
  const d2 = examples();
  row(d2.units, 'CN-unit-esf-dd3').garrison[0].v = 'CN-unit-esf';
  expectError(d2, '形が違う');
});

test('部隊：所属の部隊が別の国なら弾く', () => {
  const d = examples();
  d.units.push({ ...structuredClone(row(d.units, 'CN-unit-esf-dd3')), id: 'TW-unit-x', country: 'TW', parent: undefined });
  delete d.units.at(-1).parent;
  row(d.ships, 'CN-ship-133').unit[0].v = 'TW-unit-x';
  expectError(d, '所属の部隊が別の国');
});

test('部隊：所属の部隊が別の軍種なら弾き、統合（joint）の部隊は通す', () => {
  const d = examples();
  row(d.units, 'CN-unit-esf-dd3').service = 'army';
  expectError(d, '所属の部隊が別の軍種');
  const d2 = examples();
  row(d2.ships, 'CN-ship-133').unit[0].v = 'CN-unit-eastern-tc';
  expectNoError(d2);
});

test('部隊：上の部隊が別の国なら弾く', () => {
  const d = examples();
  row(d.units, 'CN-unit-eastern-tc').country = 'CN';
  d.units.push({ ...structuredClone(row(d.units, 'CN-unit-eastern-tc')), id: 'TW-unit-y', country: 'TW' });
  row(d.units, 'CN-unit-esf').parent[0].v = 'TW-unit-y';
  expectError(d, '上の部隊が別の国');
});

test('5：data/ の部隊はどれも上をたどると自国の海軍（中国は CN-unit-plan、海警は CN-unit-ccg、海上民兵は CN-unit-militia、公船は CN-unit-gov）に着く', () => {
  const { data } = loadData(join(ROOT, 'data'));
  const byId = new Map(data.units.map((u) => [u.id, u]));
  const navy = { CN: 'CN-unit-plan', JP: 'JP-unit-jmsdf', TW: 'TW-unit-rocn', KR: 'KR-unit-rokn', KP: 'KP-unit-kpn', RU: 'RU-unit-vmf', US: 'US-unit-usn' };
  for (const u of data.units) {
    let x = u;
    for (let n = 0; n < 20 && x.parent; n++) x = byId.get(x.parent[0].v);
    assert.equal(x.id, { coast_guard: 'CN-unit-ccg', militia: 'CN-unit-militia', government: 'CN-unit-gov' }[u.service] ?? navy[u.country], `${u.id} が最上位の部隊に着かない`);
  }
});

test('5：data/ に学習知識（CK）の出典が無い', () => {
  const { data } = loadData(join(ROOT, 'data'));
  assert.ok(!data.sources.some((s) => /^CK($|-)/.test(s.id)));
});

test('5：data/ の出典で割れる 5 隻（543・535・517・501・555）は所属の claim が 2 つ以上で、値が違う', () => {
  const { data } = loadData(join(ROOT, 'data'));
  for (const id of ['CN-ship-543', 'CN-ship-535-yuxi', 'CN-ship-517', 'CN-ship-501-shihezi', 'CN-ship-555']) {
    const s = data.ships.find((x) => x.id === id);
    assert.ok(new Set((s.unit ?? []).map((c) => c.v)).size >= 2, `${id} の所属が割れていない`);
  }
});

test('5：data/ の座標はどれも運営の観測（EST-OBS）を出典にする', () => {
  const { data } = loadData(join(ROOT, 'data'));
  for (const p of data.places) {
    for (const c of p.coords ?? []) assert.deepEqual(c.src, ['EST-OBS'], p.id);
  }
});

test('5：data/ の所属の確度は、同じ出典の母港の確度を超えない', () => {
  const { data } = loadData(join(ROOT, 'data'));
  const rank = { low: 0, medium: 1, high: 2 };
  for (const s of data.ships) {
    for (const u of s.unit ?? []) {
      const ports = (s.homeport ?? []).filter((p) => JSON.stringify(p.src) === JSON.stringify(u.src));
      for (const p of ports) assert.ok(rank[u.conf] <= rank[p.conf], `${s.id} の所属 ${u.v} の確度が母港より高い`);
    }
  }
});

test('所属：ツリーの上下にある値は割れでない（580：北部戦区と第 11 支隊）', () => {
  const { data } = loadData(join(ROOT, 'data'));
  const s = data.ships.find((x) => x.id === 'CN-ship-580-ordos');
  assert.ok(new Set(s.unit.map((c) => c.v)).size >= 2);
  const g = claimGroups(s.unit, { compatible: unitCompatible(data.units) });
  assert.ok(!g.some((x) => x.split), JSON.stringify(g));
  assert.ok(claimGroups(s.unit).some((x) => x.split), '上下をたどらなければ割れになるはず');
});

test('所属：543 は北部戦区と第 11 支隊が合い、東部の第 16 支隊とだけ割れる', () => {
  const { data } = loadData(join(ROOT, 'data'));
  const s = data.ships.find((x) => x.id === 'CN-ship-543');
  const [g] = claimGroups(s.unit, { compatible: unitCompatible(data.units) });
  assert.ok(g.split);
  assert.ok(g.conflicts.length > 0 && g.conflicts.every((p) => p.includes('CN-unit-etn-ff16')), JSON.stringify(g.conflicts));
});

test('所属：期間の重なる所属でも、ツリーの上下なら注意を出さず、別の部隊なら注意', () => {
  const d = examples();
  const s = row(d.ships, 'CN-ship-133');
  s.unit = [
    { v: 'CN-unit-esf', from: '2020', src: ['EX-1'], conf: 'low' },
    { v: 'CN-unit-esf-dd3', from: '2021', src: ['EX-1'], conf: 'low' },
  ];
  assert.ok(!check(d).warnings.some((w) => w.message.includes('unit の期間が重なる')));
  s.unit[0].v = 'CN-unit-eastern-tc';
  row(d.units, 'CN-unit-esf').parent = [{ v: 'CN-unit-eastern-tc', src: ['EX-1'], conf: 'low' }];
  assert.ok(!check(d).warnings.some((w) => w.message.includes('unit の期間が重なる')));
  d.units.push({ ...structuredClone(row(d.units, 'CN-unit-esf-dd3')), id: 'CN-unit-esf-dd6' });
  s.unit[0].v = 'CN-unit-esf-dd6';
  assert.ok(check(d).warnings.some((w) => w.message.includes('unit の期間が重なる')));
});

test('所属：母港が別の国の場所なら弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').homeport[0].v = 'UA-place-mykolaiv';
  expectError(d, '母港が別の国の場所');
});

test('所属：同じ出典で、所属の戦区と母港の戦区が違えば注意（出典が違えば出さない）', () => {
  const d = examples();
  // 別の戦区と、そこを駐屯地にする部隊を足す
  d.units.push({ id: 'CN-unit-southern-tc', country: 'CN', service: 'joint',
    echelon: [{ v: '戦区', src: ['EX-1'], conf: 'low' }], name_ja: [{ v: '南部戦区', src: ['EX-1'], conf: 'low' }],
    parent: [{ v: 'CN-unit-cmc', src: ['EX-1'], conf: 'low' }] });
  d.places.push({ ...structuredClone(row(d.places, 'CN-place-example-base')), id: 'CN-place-example-south' });
  d.units.push({ id: 'CN-unit-ssf', country: 'CN', service: 'navy',
    echelon: [{ v: '艦隊', src: ['EX-1'], conf: 'low' }], name_ja: [{ v: '南部戦区海軍', src: ['EX-1'], conf: 'low' }],
    parent: [{ v: 'CN-unit-southern-tc', src: ['EX-1'], conf: 'low' }],
    garrison: [{ v: 'CN-place-example-south', src: ['EX-1'], conf: 'low' }] });
  row(d.units, 'CN-unit-esf').parent = [{ v: 'CN-unit-eastern-tc', src: ['EX-1'], conf: 'low' }];
  const s = row(d.ships, 'CN-ship-133');
  s.unit = [{ v: 'CN-unit-esf-dd3', src: ['EX-1'], conf: 'low' }];
  s.homeport = [{ v: 'CN-place-example-south', src: ['EX-1'], conf: 'low' }];
  assert.deepEqual(check(d).errors, []);
  assert.ok(check(d).warnings.some((w) => w.message.includes('戦区') && w.message.includes('が違う')));
  s.homeport[0].src = ['EST-OPS'];
  assert.ok(!check(d).warnings.some((w) => w.message.includes('戦区') && w.message.includes('が違う')));
});

test('部隊：最上位の部隊（ID で決める）のほかに上の部隊が無ければ弾く', () => {
  for (const id of ['CN-unit-esf-dd3', 'CN-unit-eastern-tc']) {
    const d = examples();
    delete row(d.units, id).parent;
    expectError(d, `上の部隊（parent）が無い：${id}`);
  }
  const d2 = examples();
  assert.ok(!row(d2.units, 'CN-unit-cmc').parent);
  expectNoError(d2);
});

test('所属：所属の確度が同じ出典の母港の確度を超えれば弾く', () => {
  const d = examples();
  const s = row(d.ships, 'CN-ship-133');
  s.unit = [{ v: 'CN-unit-esf-dd3', src: ['EX-1'], conf: 'medium' }];
  s.homeport = [{ v: 'CN-place-example-base', src: ['EX-1'], conf: 'low' }];
  expectError(d, '所属の確度（medium）が同じ出典（EX-1）の母港の確度（low）を超える');
  s.homeport[0].conf = 'medium';
  expectNoError(d);
  // 出典が 1 つでも重なれば比べる（記号の完全一致だけで比べない）
  s.unit[0].src = ['EX-1', 'WE-052D'];
  s.homeport[0] = { v: 'CN-place-example-base', src: ['EX-1', 'EST-OPS'], conf: 'low' };
  expectError(d, '母港の確度（low）を超える');
  s.homeport[0].src = ['EST-OPS'];
  expectNoError(d);
});

test('所属：集約の地名（三亜）の母港も、中の場所から戦区をたどる（北部の 101 の母港を三亜にすると注意）', () => {
  const d = dataRows();
  const s = row(d.ships, 'CN-ship-101');
  const before = check(d).warnings.filter((w) => w.message.includes('戦区') && w.message.includes('が違う')).length;
  s.homeport[0].v = 'CN-place-sanya';
  const ws = check(d).warnings.filter((w) => w.message.includes('戦区') && w.message.includes('が違う'));
  assert.equal(before, 0);
  assert.ok(ws.some((w) => w.message.includes('CN-place-sanya')), JSON.stringify(ws));
  // 含む場所（part_of）を外すと三亜の戦区が分からず、注意も出ない
  for (const p of d.places) delete p.part_of;
  assert.ok(!check(d).warnings.some((w) => w.message.includes('CN-place-sanya')));
});

test('場所：含む場所（part_of）の輪・自分自身・別の国・参照の先が無いと弾く', () => {
  const d = examples();
  row(d.places, 'CN-place-example-base').part_of = [{ v: 'CN-place-example-pier', src: ['EX-1'], conf: 'low' }];
  expectError(d, '場所の含む関係が輪になる');
  const d2 = examples();
  row(d2.places, 'CN-place-example-pier').part_of[0].v = 'CN-place-example-pier';
  expectError(d2, '含む場所が自分自身');
  const d3 = examples();
  row(d3.places, 'CN-place-example-pier').part_of[0].v = 'UA-place-mykolaiv';
  expectError(d3, '含む場所が別の国');
  const d4 = examples();
  row(d4.places, 'CN-place-example-pier').part_of[0].v = 'CN-place-nowhere';
  expectError(d4, '参照の先が無い：CN-place-nowhere');
});

test('5：data/ の同じ値の所属の claim は、出典をまとめるとき確度をそろえる（886・887・795・797 の戦区）', () => {
  const { data } = loadData(join(ROOT, 'data'));
  for (const id of ['CN-ship-886', 'CN-ship-887', 'CN-ship-795', 'CN-ship-797']) {
    const s = data.ships.find((x) => x.id === id);
    for (const c of s.unit) {
      if (c.src.some((x) => /^W[EZ]-/.test(x)) && c.src.includes('WP-EN-202611')) assert.fail(`${id} の ${c.v} に英語版 WP と艦級の頁がまとまっている`);
    }
    assert.ok(s.unit.some((c) => c.src.some((x) => /^WZ-/.test(x)) && c.conf === 'low'), id);
  }
});

test('5：data/ の推定の支隊（885・888・961・962・907 の第 3 支隊）は EST-OPS・low', () => {
  const { data } = loadData(join(ROOT, 'data'));
  for (const n of ['885', '888', '961', '962', '907']) {
    const c = data.ships.find((x) => x.id === `CN-ship-${n}`).unit.find((x) => x.v === 'CN-unit-stn-css3');
    assert.deepEqual([c.src, c.conf], [['EST-OPS'], 'low'], n);
  }
});

test('場所：座標の出典が運営の観測（EST-OBS）でなければ弾く（analysis の EST-OPS でも弾く）', () => {
  for (const x of ['EX-1', 'EST-OPS']) {
    const d = examples();
    row(d.places, 'CN-place-example-base').coords[0].src = [x];
    expectError(d, '座標の出典は運営の観測');
  }
});

test('5：data/ の「港は CK」の 9 隻は母港を持たず、所属に戦区海軍がある', () => {
  const { data } = loadData(join(ROOT, 'data'));
  for (const n of ['988', '980', '986', '31', '999', '985', '989', '987', '171']) {
    const s = data.ships.find((x) => x.id === `CN-ship-${n}`);
    assert.ok(!s.homeport, `${s.id} に母港がある`);
    assert.ok(s.unit.some((c) => ['CN-unit-etn', 'CN-unit-stn'].includes(c.v)), `${s.id} に戦区の所属が無い`);
    for (const c of s.unit) if (!['CN-unit-etn', 'CN-unit-stn'].includes(c.v)) assert.ok(!c.src.includes('WP-EN-202611'));
  }
  const s989 = data.ships.find((x) => x.id === 'CN-ship-989').unit.find((c) => c.v === 'CN-unit-stn-ls6');
  assert.deepEqual([s989.src, s989.conf], [['EST-OPS'], 'low']);
});

test('5：data/ の就役前の 51 四川には所属が無い', () => {
  const { data } = loadData(join(ROOT, 'data'));
  assert.ok(!data.ships.find((x) => x.id === 'CN-ship-51').unit);
});

test('5：data/ の推定の支隊（609・619・648・649）は EST-OPS・low で、英語版 WP は別の claim', () => {
  const { data } = loadData(join(ROOT, 'data'));
  for (const [n, est, wp] of [['609', 'CN-unit-etn-ff15', 'CN-unit-etn'], ['619', 'CN-unit-etn-ff15', 'CN-unit-etn'],
    ['648', 'CN-unit-stn-ff17', 'CN-unit-stn-ff18'], ['649', 'CN-unit-stn-ff17', 'CN-unit-stn-ff18']]) {
    const s = data.ships.find((x) => x.id === `CN-ship-${n}`);
    const e = s.unit.find((c) => c.v === est);
    assert.deepEqual([e.src, e.conf], [['EST-OPS'], 'low'], n);
    assert.ok(s.unit.find((c) => c.v === wp).src.includes('WP-EN-202611'), n);
  }
});

test('5：data/ の母港の出典に英語版 WP のまとめ（WP-EN-202611）を使うのは、元データが英語版 WP の支隊を書く艦だけ', () => {
  const { data } = loadData(join(ROOT, 'data'));
  const ok = new Set(['CN-ship-555', 'CN-ship-666', 'CN-ship-667']);
  for (const s of data.ships) {
    for (const p of s.homeport ?? []) if (p.src.includes('WP-EN-202611')) assert.ok(ok.has(s.id), s.id);
  }
});

test('5：data/ の改番の抜けを補った（072A 911→921、072III 908→970、056A 664／644 の割れ）', () => {
  const { data } = loadData(join(ROOT, 'data'));
  const last = (id) => data.ships.find((x) => x.id === id).hull_numbers.at(-1).v;
  assert.equal(last('CN-ship-911'), '921');
  assert.equal(last('CN-ship-913'), '973');
  assert.equal(last('CN-ship-908'), '970');
  const hs = data.ships.find((x) => x.id === 'CN-ship-664').hull_numbers.slice(-2);
  assert.deepEqual(hs.map((h) => h.v), ['664', '644']);
  assert.ok(hs.every((h) => !h.from && !h.to));
});

test('整合：幅の min が max より大きいと弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-002').specs.displacement_full_t[0].v = { min: 70000, max: 60000 };
  expectError(d, '幅の min');
});

test('整合：航続の速力の幅も確かめる', () => {
  const d = examples();
  row(d.classes, 'CN-cls-001').specs.range[0].v.at_kn = { min: 32, max: 29 };
  expectError(d, '幅の min');
});

// ---- 期間（from を含み、to を含まない） ----

test('期間：from が to より後だと弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-16').name_latin[0].from = '1991';
  expectError(d, 'より後');
});

test('期間：年だけの from と年月の to が同じ年なら通す', () => {
  const d = examples();
  Object.assign(row(d.ships, 'CN-ship-16').name_latin[0], { from: '1990', to: '1990-06' });
  expectNoError(d);
});

test('期間：from と to が同じなら通す（その時に入れ替わった）', () => {
  const d = examples();
  Object.assign(row(d.ships, 'CN-ship-16').name_latin[0], { from: '1990', to: '1990' });
  expectNoError(d);
});

test('整合：ありえない日付（2 月 30 日）を弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').launched[0].v = '2019-02-30';
  expectError(d, 'ありえない日付');
});

// ---- 個艦の日付の順序 ----

test('順序：就役が進水より前だと弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-539-wuhu').commissioned[0].v = '2015';
  expectError(d, 'commissioned が launched より前');
});

test('順序：進水が起工より前だと弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-16').launched[0].v = '1985-01';
  expectError(d, 'launched が laid_down より前');
});

test('順序：退役が就役より前だと弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-16').decommissioned = [{ v: '2010', src: ['WE-001'], conf: 'low' }];
  expectError(d, 'decommissioned が commissioned より前');
});

test('順序：同じ出典の中で逆なら、ほかの出典で辻褄が合っても弾く', () => {
  const d = examples();
  // 包頭：WE の進水 2019-08-28、WZ の進水 2019-05-10。WE の就役だけを進水より前にする
  row(d.ships, 'CN-ship-133').commissioned = [
    { v: '2019-06', src: ['WE-052D'], conf: 'low' },
    { v: '2021-12-28', src: ['WZ-052D'], conf: 'low' },
  ];
  expectError(d, '同じ出典で commissioned');
});

test('順序：年だけの就役と年月の進水が同じ年なら通す', () => {
  const d = examples();
  // 鄂爾多斯：進水 2024-08、就役 2024（WE）
  assert.equal(row(d.ships, 'CN-ship-580-ordos').commissioned[1].v, '2024');
  expectNoError(d);
});

// ---- 移管 ----

test('移管：status が transferred なのに移管先が無いと弾く', () => {
  const d = examples();
  delete row(d.ships, 'CN-ship-580-datong').transferred_to;
  expectError(d, 'transferred_to（移管先）が無い');
});

test('移管：移管先があるのに status に transferred が無いと弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-580-datong').status = [{ v: 'active', src: ['WZ-056'], conf: 'low' }];
  expectError(d, 'status に transferred が無い');
});

// ---- 艦級の状態と個艦の状態 ----

test('状態：就役中の個艦がいるのに艦級が building なら弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-001').status = [{ v: 'building', src: ['WE-001'], conf: 'high' }];
  expectError(d, '艦級の status と食い違う');
});

test('状態：就役中の個艦がいるのに艦級が retired なら弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-001').status = [{ v: 'retired', src: ['WE-001'], conf: 'high' }];
  expectError(d, '艦級の status と食い違う');
});

test('状態：艦級の active が to で終わっていれば、いまの status として数えない', () => {
  const d = examples();
  row(d.classes, 'CN-cls-001').status = [
    { v: 'active', to: '2020', src: ['WE-001'], conf: 'high' },
    { v: 'retired', from: '2020', src: ['WE-001'], conf: 'high' },
  ];
  expectError(d, '艦級の status と食い違う');
});

test('状態：建造中の個艦がいるのに艦級が planned なら弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-004').status = [{ v: 'planned', src: ['WE-004'], conf: 'low' }];
  expectError(d, '艦級の status と食い違う');
});

test('状態：建造中の個艦と艦級の building は通す（004 型 1 番艦）', () => {
  expectNoError(examples());
});

test('状態：移管・退役の印がある艦は数えない（056 型の大同）', () => {
  const d = examples();
  const s = row(d.ships, 'CN-ship-580-datong');
  s.status = [
    { v: 'active', from: '2013-05-18', src: ['WZ-056'], conf: 'medium' },
    ...s.status,
  ];
  row(d.classes, 'CN-cls-056').status = [{ v: 'transferred', src: ['WE-056'], conf: 'high' }];
  expectNoError(d);
});

test('状態：艦級が出典で割れていれば、合う候補が 1 つあれば通す', () => {
  const d = examples();
  row(d.ships, 'CN-ship-16').class.push({ v: 'CN-cls-004', src: ['WE-004'], conf: 'low' });
  expectNoError(d);
  row(d.ships, 'CN-ship-16').class.shift();
  expectError(d, '艦級の status と食い違う');
});

test('状態：data/ の就役中の個艦は、どれも艦級の status が active', () => {
  const { data } = loadData(join(ROOT, 'data'));
  const byId = new Map(data.classes.map((c) => [c.id, c]));
  for (const s of data.ships) {
    const st = s.status ?? [];
    if (st.some((c) => c.v === 'retired' || c.v === 'transferred')) continue;
    if (!st.some((c) => c.v === 'active' && !c.to)) continue;
    for (const c of s.class) {
      const cls = byId.get(c.v);
      assert.ok(cls.status.some((x) => x.v === 'active' && !x.to), `${s.id} は就役中なのに ${c.v} が active でない`);
    }
  }
});

// ---- 艦番号の重なり ----

test('艦番号：期間が分かっていて重なれば弾く', () => {
  const d = examples();
  // 安慶が 539 を 2018 まで使っていたことにする（蕪湖は 2016 進水）
  row(d.ships, 'CN-ship-539-anqing').status[0].from = '2018';
  row(d.ships, 'CN-ship-539-anqing').commissioned = [{ v: '1992', src: ['WE-053H2G'], conf: 'low' }];
  expectError(d, '艦番号 539');
});

test('艦番号：退役・移管の日で期間が分かれていれば通す（539 の再使用）', () => {
  const { errors, warnings } = check(examples());
  assert.deepEqual(errors, []);
  assert.ok(!warnings.some((w) => w.message.includes('艦番号 539')));
});

test('艦番号：端が分からないときは誤りでなく注意（580）', () => {
  const { errors, warnings } = check(examples());
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('艦番号 580')));
});

test('艦番号：移管の日が分かれば注意が消える（580）', () => {
  const d = examples();
  row(d.ships, 'CN-ship-580-datong').status[0].from = '2021-11';
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(!warnings.some((w) => w.message.includes('艦番号 580')));
});

test('艦番号：番号の from / to があればそれを使う', () => {
  const d = examples();
  // 大同が 580 を 2025 まで使っていたことにすると、鄂爾多斯（2024-08 進水）と重なる
  Object.assign(row(d.ships, 'CN-ship-580-datong').hull_numbers[0], { from: '2013', to: '2025' });
  expectError(d, '艦番号 580');
});

// ---- 公開データ ----

test('公開データ：見本の出典 EX- を弾く', () => {
  expectError(examples(), '公開データに見本の出典', { publish: true });
});

test('公開データ：example.com の URL を弾く', () => {
  const d = examples();
  d.sources.push({ id: 'XX-1', kind: 'web', title: '見本', url: 'https://www.example.com/a', retrieved: TODAY });
  expectError(d, '公開データに見本の URL', { publish: true });
});

test('公開データ：example を含む ID を弾く', () => {
  expectError(examples(), '公開データに見本の ID', { publish: true });
});

// ---- 注意 ----

test('注意：使われていない出典は誤りでなく注意', () => {
  const d = examples();
  d.sources.push({ id: 'UNUSED', kind: 'web', title: '未使用', url: 'https://example.com/x', retrieved: TODAY });
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('UNUSED')));
});

// ---- 再審査で足した確かめ ----

test('今日は日本時間で数える（UTC 15 時は日本時間の翌日）', () => {
  assert.equal(todayInTokyo(new Date('2026-12-10T15:00:00Z')), '2026-12-11');
  assert.equal(todayInTokyo(new Date('2026-12-10T14:59:59Z')), '2026-12-10');
});

test('今日の取得日は、日本時間の朝（UTC では前日）でも通す', () => {
  const d = examples();
  row(d.sources, 'WE-001').retrieved = '2026-12-11';
  const { errors } = checkData(d, {}, { today: todayInTokyo(new Date('2026-12-11T00:30:00+09:00')) });
  assert.deepEqual(errors, []);
});

test('艦番号：改番の日が分からない旧番号の再使用は誤りでなく注意（641 の旧 518 と連雲港）', () => {
  const { errors, warnings } = check(examples());
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('艦番号 518')));
});

test('艦番号：新しい番号の from があれば、旧番号の終わりに使う（注意が消える）', () => {
  const d = examples();
  row(d.ships, 'CN-ship-641').hull_numbers[1].from = '2018';
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(!warnings.some((w) => w.message.includes('艦番号 518')));
});

test('艦番号：新しい番号の from が再使用より後なら弾く', () => {
  const d = examples();
  // 641 への改番が 2027 なら、旧 518 は 2027 まで使われ、連雲港（2026-07 進水）と重なる
  row(d.ships, 'CN-ship-641').hull_numbers[1].from = '2027';
  row(d.ships, 'CN-ship-641').hull_numbers[0].from = '2014';
  expectError(d, '艦番号 518', { today: '2026-12-11' });
});

test('艦番号：古い順に並んでいないと弾く', () => {
  const d = examples();
  Object.assign(row(d.ships, 'CN-ship-641').hull_numbers[0], { from: '2018' });
  Object.assign(row(d.ships, 'CN-ship-641').hull_numbers[1], { from: '2014' });
  expectError(d, '古い順');
});

test('艦番号：現役の 2 隻が同じ番号なら、始まりが分からなくても弾く', () => {
  const d = examples();
  const s = row(d.ships, 'CN-ship-641');
  s.hull_numbers = [{ v: '133', src: ['WE-052D'], conf: 'low' }];
  expectError(d, 'どちらも現役');
});

test('日付の幅：福建の起工（2015-03〜2016-02）を通す', () => {
  const d = examples();
  assert.deepEqual(row(d.ships, 'CN-ship-18').laid_down[0].v, { min: '2015-03', max: '2016-02' });
  expectNoError(d);
});

test('日付の幅：min が max より後だと弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-18').laid_down[0].v = { min: '2016-02', max: '2015-03' };
  expectError(d, '日付の幅の min');
});

test('日付の幅：ありえない日付を弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-18').laid_down[0].v = { min: '2015-02-30', max: '2016-02' };
  expectError(d, 'ありえない日付：2015-02-30');
});

test('日付の幅：幅のどこを取っても順序が逆なら弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-18').launched[0].v = '2014';
  expectError(d, 'launched が laid_down より前');
});

test('日付の qualifier：max（以前）は早い側が開く（湖北の就役）', () => {
  const d = examples();
  const s = row(d.ships, 'CN-ship-34');
  s.commissioned = [{ v: '2025-08-01', qualifier: 'max', src: ['WZ-075'], conf: 'medium' }];
  expectNoError(d);
  s.commissioned[0].v = '2023-01'; // 2023-01 以前に就役なら 2023-12-14 の進水より前
  expectError(d, 'commissioned が launched より前');
});

test('日付の qualifier：min（以後）は遅い側が開く', () => {
  const d = examples();
  const s = row(d.ships, 'CN-ship-34');
  s.commissioned = [{ v: '2020', qualifier: 'min', src: ['WZ-075'], conf: 'low' }];
  expectNoError(d);
  delete s.commissioned[0].qualifier;
  expectError(d, 'commissioned が launched より前');
});

test('履歴：値の違う claim の期間が重なれば注意（遼寧の旧名）', () => {
  const d = examples();
  row(d.ships, 'CN-ship-16').name_latin[1].from = '1989';
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('name_latin の期間が重なる')));
});

test('履歴：期間が続いていれば注意を出さない', () => {
  const { warnings } = check(examples());
  assert.ok(!warnings.some((w) => w.message.includes('の期間が重なる')));
});

test('建造所が kind の無い場所を指すと注意', () => {
  const d = examples();
  delete row(d.places, 'CN-place-hudong').kind;
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('kind の無い場所')));
});

/** 内部の部署名（数字か漢数字の後に「部」。間の空白も見る）。「一部」はふつうの言葉なので見ない。番号の付く「部隊」（第 167 部隊など）は部隊の名なので見ない */
const DEPT_NAME_RE = /[0-9０-９二三四五六七八九][ 　]*部(?!隊)/;

test('公開の文書・見本・スキーマ・データ・スクリプト・試験（試験の名前を含む）・画面に内部の部署名（〇部）が無い', () => {
  const list = (dir, ext) => readdirSync(join(ROOT, dir), { recursive: true })
    .filter((f) => f.endsWith(ext)).map((f) => `${dir}/${f}`);
  const files = ['README.md', 'CLAUDE.md', 'data/README.md',
    ...list('examples', '.json'), ...list('schema', '.json'), ...list('data', '.json'),
    ...list('scripts', '.mjs'), ...list('test', '.mjs'),
    ...list('site', '.js'), ...list('site', '.html'), ...list('site', '.css'), 'site/_headers',
    ...list('.github/workflows', '.yml')];
  for (const f of files) {
    const text = readFileSync(join(ROOT, f), 'utf8');
    const hit = text.split('\n').findIndex((l) => DEPT_NAME_RE.test(l));
    assert.equal(hit, -1, `${f}:${hit + 1} に部署名がある`);
  }
});

test('部署名の確かめは、数字と「部」の間に空白があっても拾い、「一部」は拾わない', () => {
  // 試験の文そのものが確かめに掛からないよう、数字と「部」を分けて書く
  const bu = '部';
  for (const ng of [`2${bu}`, `2 ${bu}の選んだ`, `３${bu}`, `三${bu}`]) assert.ok(DEPT_NAME_RE.test(ng), ng);
  for (const ok of ['一部の値', '内部', '全部', '部隊', `第167${bu}隊`, `第 167 ${bu}隊`]) assert.ok(!DEPT_NAME_RE.test(ok), ok);
});

/**
 * 作業の跡（公開の出典・解説に出さない語）：解説の束の名（国の 2 字＋「-」＋数字 2 桁）、作業の役割の語、作業場の道筋。
 * 出典の note は「いつ・何で読んだか、何に使うか、どこが data と違うか」を書き、誰が・どの段でを書かない
 */
const WORK_TRACE_RES = [
  [/(?<![A-Za-z0-9])(?:cn|jp|tw|kr|kp|ru|us)-\d\d(?!\d)/, '解説の束の名'],
  [new RegExp(['書き', '手'].join('')), '作業の役割の語'],
  [new RegExp(['検', '品'].join('')), '作業の役割の語'],
  [/\/home\//, '作業場の道筋'],
  [/\/tmp\//, '作業場の道筋'],
];
const workTrace = (text) => WORK_TRACE_RES.find(([re]) => re.test(text))?.[1] ?? null;

test('公開の出典と解説（data/sources.json・data/articles/）に作業の跡（束の名・作業の役割の語・作業場の道筋）が無い', () => {
  const files = ['data/sources.json',
    ...readdirSync(join(ROOT, 'data/articles')).filter((f) => f.endsWith('.json')).map((f) => `data/articles/${f}`)];
  for (const f of files) {
    const lines = readFileSync(join(ROOT, f), 'utf8').split('\n');
    const hit = lines.findIndex((l) => workTrace(l));
    assert.equal(hit, -1, `${f}:${hit + 1} に${hit < 0 ? '' : workTrace(lines[hit])}がある`);
  }
});

test('作業の跡の確かめは、束の名・役割の語・作業場の道筋を拾い、出典の記号・URL・艦番号は拾わない', () => {
  // 試験の文そのものに語を続けて書かない（分けて組む）
  const kaki = ['書き', '手'].join('');
  const ken = ['検', '品'].join('');
  for (const ng of ['同じ日の別の発表は ru-01 の束', '（us-01 の艦）', 'jp-04-sources.json と同じ行', `${kaki}は保存版で読んだ`, `${ken}で足した`,
    `（2026-12-22、${ken}）`, '写しは /home/claude/work/wp/', '直す前の写しは /tmp/ru01/']) assert.ok(workTrace(ng), ng);
  for (const ok of ['JS-20250924-03', 'KR-N-NN20211110', 'US-USNI-20261001', 'CN-cls-055', 'https://example.org/campus-2024/', 'https://example.org/virus-20',
    'DDG-51', 'RU-ship-015', '2026-12-22 に PDF を開いて読んだ', 'curl で原文も開いて値を照らした']) assert.equal(workTrace(ok), null, ok);
});

// ---- 艦級の状態 ----

test('艦級の状態：計画・建造中・試験中・就役・予備役・退役・移管を通す', () => {
  const d = examples();
  for (const v of ['planned', 'building', 'trials', 'active', 'reserve', 'retired', 'transferred']) {
    row(d.classes, 'CN-cls-056A').status[0].v = v;
    expectNoError(d);
  }
});

test('艦級の状態：語彙の外（個艦だけの fitting_out など）を弾く', () => {
  for (const v of ['fitting_out', 'in_service']) {
    const d = examples();
    row(d.classes, 'CN-cls-056A').status[0].v = v;
    expectError(d, '形が違う');
  }
});

test('艦級の状態：出典の無い claim を弾く', () => {
  const d = examples();
  delete row(d.classes, 'CN-cls-004').status[0].src;
  expectError(d, '形が違う');
});

test('艦級の状態：値の違う claim の期間が重なれば注意（056 の就役と移管）', () => {
  const d = examples();
  row(d.classes, 'CN-cls-056').status[0].to = '2022-11';
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('status の期間が重なる')));
});

test('艦級の状態：艦級に移管先（transferred_to）を書くと弾く（移管先は個艦で持つ）', () => {
  const d = examples();
  row(d.classes, 'CN-cls-056').transferred_to = [{ v: { country: 'CN', service: 'coast_guard' }, src: ['WE-056'], conf: 'high' }];
  expectError(d, '形が違う');
});

test('data/：派生の艦級は元の艦級を指し、元の艦級は派生でない', () => {
  const { data } = loadData(join(ROOT, 'data'));
  const byId = new Map(data.classes.map((c) => [c.id, c]));
  for (const c of data.classes) {
    for (const p of c.variant_of ?? []) {
      assert.ok(byId.has(p.v), `${c.id} の元 ${p.v} が無い`);
      assert.ok(!byId.get(p.v).variant_of, `${c.id} の元 ${p.v} がさらに派生`);
    }
  }
});

/** 同じ型式（name_local の値）を持つ艦級が 2 行以上あるのに、行の note が無いものを返す */
function undocumentedSharedNames(classes) {
  const byName = new Map();
  for (const c of classes) {
    for (const n of new Set((c.name_local ?? []).map((x) => x.v))) {
      byName.set(n, [...(byName.get(n) ?? []), c]);
    }
  }
  return [...byName.entries()]
    .filter(([, rows]) => rows.length > 1)
    .flatMap(([n, rows]) => rows.filter((c) => !c.note).map((c) => `${n}：${c.id}`));
}

test('data/：同じ型式の艦級が 2 行あれば、どちらの行にも note で重なりを書く（927 型）', () => {
  const { data } = loadData(join(ROOT, 'data'));
  assert.deepEqual(undocumentedSharedNames(data.classes), []);
});

test('data/：型式の重なりの note を消すと見つける', () => {
  const { data } = loadData(join(ROOT, 'data'));
  const d = structuredClone(data);
  delete row(d.classes, 'CN-cls-927-dakai').note;
  assert.deepEqual(undocumentedSharedNames(d.classes), ['927型：CN-cls-927-dakai']);
});

// ---- 予備役 ----

test('予備役：個艦の状態に reserve を通す', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').status[0].v = 'reserve';
  expectNoError(d);
});

test('予備役：語彙の外の書き方（reserved・mothballed）を艦級でも個艦でも弾く', () => {
  for (const v of ['reserved', 'mothballed']) {
    const d1 = examples();
    row(d1.classes, 'CN-cls-091').status[0].v = v;
    expectError(d1, '形が違う');
    const d2 = examples();
    row(d2.ships, 'CN-ship-133').status[0].v = v;
    expectError(d2, '形が違う');
  }
});

test('予備役：予備役と退役が出典で割れる艦級（091）は誤りにも注意にもしない', () => {
  const { errors, warnings } = check(examples());
  assert.deepEqual(errors, []);
  assert.ok(!warnings.some((w) => w.message.includes('status')), JSON.stringify(warnings));
});

// ---- 審査の指摘（段階 4a） ----

const dataRows = () => structuredClone(loadData(join(ROOT, 'data')).data);

test('052DL：3 次の 5 隻は 052D と 052DL の割れとして持つ', () => {
  const d = dataRows();
  for (const id of ['CN-ship-165-zhanjiang', 'CN-ship-133-baotou', 'CN-ship-163-jiaozuo', 'CN-ship-134-shaoxing', 'CN-ship-157']) {
    const cls = row(d.ships, id).class;
    assert.deepEqual(cls.map((c) => c.v).sort(), ['CN-cls-052D', 'CN-cls-052DL'], id);
    assert.ok(claimGroups(cls).some((g) => g.split), `${id} の艦級が割れとして読まれない`);
  }
});

test('状態：艦級が active なのに、状態のある個艦のどれも就役していなければ注意', () => {
  const d = examples();
  row(d.ships, 'CN-ship-16').status = [{ v: 'trials', src: ['WE-001'], conf: 'high' }];
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('艦級の status が active なのに')), JSON.stringify(warnings));
});

test('状態：状態のある個艦がいるのに艦級に status が無ければ注意', () => {
  const d = examples();
  delete row(d.classes, 'CN-cls-001').status;
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('status が無い')), JSON.stringify(warnings));
});

test('状態：建造中の個艦がいるのに艦級が retired だけなら注意', () => {
  const d = examples();
  row(d.classes, 'CN-cls-004').status = [{ v: 'retired', src: ['WE-004'], conf: 'low' }];
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('CN-ship-004-1')), JSON.stringify(warnings));
});

const addRescueShip = (d, id, prefix) => {
  const s = structuredClone(row(d.ships, 'CN-ship-121-changxingdao'));
  s.id = id;
  if (prefix === undefined) delete s.hull_numbers[0].prefix;
  else s.hull_numbers[0].prefix = prefix;
  d.ships.push(s);
};

test('接頭辞：同じ接頭辞と番号を現役の 2 隻が使えば弾く（北救121）', () => {
  const d = examples();
  addRescueShip(d, 'CN-ship-121-other', '北救');
  expectError(d, '艦番号 北救121');
});

test('接頭辞：接頭辞が違えば同じ番号でも通す（北救121 と南救121、接頭辞の無い 121）', () => {
  const d = examples();
  addRescueShip(d, 'CN-ship-121-south', '南救');
  addRescueShip(d, 'CN-ship-121-plain');
  expectNoError(d);
});

test('形：接頭辞の前後の空白を弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-121-changxingdao').hull_numbers[0].prefix = ' 北救';
  expectError(d, '形が違う');
});

test('Actions の中では、件数の要約を notice で出す（注釈が 10 件で切れても件数が分かる）', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts/check.mjs'), 'examples'], {
    cwd: ROOT, env: { ...process.env, GITHUB_ACTIONS: 'true' }, encoding: 'utf8',
  });
  assert.match(r.stdout, /::notice title=examples の件数::examples：誤り 0 件、注意 \d+ 件/);
});

// ---- 段階 4b のデータ ----

const data4b = () => structuredClone(loadData(join(ROOT, 'data')).data);

test('4b：925 型の北救121 は接頭辞で 052D 型の 121 と分かれる', () => {
  const d = data4b();
  assert.equal(row(d.ships, 'CN-ship-121-changxingdao').hull_numbers[0].prefix, '北救');
  const { warnings } = check(d);
  assert.ok(!warnings.some((w) => /艦番号 (北救)?121 /.test(w.message)), JSON.stringify(warnings));
});

test('4b：051 系の旧艦は ID が番号だけで、艦名は note が番号と組にしたもの（131・164・165）だけ', () => {
  const d = data4b();
  const old = d.ships.filter((s) => s.class[0].v === 'CN-cls-051');
  assert.equal(old.length, 16);
  for (const s of old) {
    assert.match(s.id, /^CN-ship-\d+$/);
    const named = ['131', '164', '165'].includes(s.hull_numbers[0].v);
    assert.equal(Boolean(s.name_ja), named, s.id);
  }
  assert.ok(!row(d.ships, 'CN-ship-105').name_ja && !row(d.ships, 'CN-ship-110').name_ja, '105・110 の大連は入れない');
});

test('4b：艇名（長征〇号など）の確度は行の確度より一段低い', () => {
  const d = data4b();
  assert.equal(row(d.ships, 'CN-ship-411').name_ja[0].conf, 'low'); // 行は medium
  assert.equal(row(d.ships, 'CN-ship-368').name_ja[0].conf, 'medium'); // 行は high
});

// ---- 審査の指摘（段階 4b） ----

test('艦番号：現役の 2 隻の同じ番号は、出典が違っても誤り（conflicts_with が無ければ）', () => {
  const d = examples();
  row(d.ships, 'CN-ship-641').hull_numbers = [{ v: '133', src: ['WE-056'], conf: 'low' }];
  expectError(d, 'どちらも現役');
});

test('艦番号：互いに conflicts_with で指していれば、現役どうしの重なりを注意に下げる', () => {
  const d = examples();
  row(d.ships, 'CN-ship-641').hull_numbers = [{ v: '133', src: ['WE-056'], conf: 'low', conflicts_with: ['CN-ship-133'] }];
  row(d.ships, 'CN-ship-133').hull_numbers[0].conflicts_with = ['CN-ship-641'];
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('conflicts_with で示した')), JSON.stringify(warnings));
});

test('艦番号：conflicts_with が片方だけなら誤り', () => {
  const d = examples();
  row(d.ships, 'CN-ship-641').hull_numbers = [{ v: '133', src: ['WE-056'], conf: 'low', conflicts_with: ['CN-ship-133'] }];
  expectError(d, 'どちらも現役');
});

test('艦番号：conflicts_with の先が無い個艦・自分自身なら弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').hull_numbers[0].conflicts_with = ['CN-ship-999'];
  expectError(d, 'conflicts_with の先が個艦に無い');
  row(d.ships, 'CN-ship-133').hull_numbers[0].conflicts_with = ['CN-ship-133'];
  expectError(d, 'conflicts_with が自分自身');
});

test('艦番号：data/ の 891〜894 は conflicts_with で互いを指し、注意になる', () => {
  const d = dataRows();
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  for (const h of ['891', '892']) {
    assert.ok(warnings.some((w) => w.message.includes(`艦番号 ${h} を`) && w.message.includes('conflicts_with')), h);
  }
  // 893・894 の 910 型は後の番号（853・854、WZ-910）を持つので、いまの番号どうしの重なりではなく、時期の分からない重なりの注意になる
  for (const [a, b, h] of [['CN-ship-893-zhantianyou', 'CN-ship-893-wulunguhu', '893'], ['CN-ship-894-lisiguang', 'CN-ship-894-dalinuoerhu', '894']]) {
    assert.deepEqual(row(d.ships, a).hull_numbers[0].conflicts_with, [b]);
    assert.deepEqual(row(d.ships, b).hull_numbers[0].conflicts_with, [a]);
    assert.ok(warnings.some((w) => w.message.includes(`艦番号 ${h} を`) && w.message.includes(a) && w.message.includes(b)), h);
  }
});

test('艦番号：data/ の 891 の conflicts_with を片方消すと弾く', () => {
  const d = dataRows();
  delete row(d.ships, 'CN-ship-891-dianshanhu').hull_numbers[0].conflicts_with;
  expectError(d, '艦番号 891 を');
});

for (const [id, to, needle] of [
  ['CN-ship-101', '172', '艦番号 172 を'],
  ['CN-ship-321', '330', '艦番号 330 を'],
  ['CN-ship-941', '921', '艦番号 921 を'], // 911 天柱山は 921 に改番したので、いまの番号 921 で確かめる
  ['CN-ship-704', '705', '艦番号 705 を'],
  ['CN-ship-3111', '3128', '艦番号 3128 を'],
]) {
  test(`艦番号：艦級をまたぐ打ち間違い（${id.replace('CN-ship-', '')}→${to}）は出典が違っても弾く`, () => {
    const d = dataRows();
    const hs = row(d.ships, id).hull_numbers;
    hs[hs.length - 1].v = to;
    expectError(d, needle);
  });
}

test('4b：接頭辞を消すと北救121 と 052D 型の 121 が現役どうしで重なって弾く', () => {
  const d = dataRows();
  delete row(d.ships, 'CN-ship-121-changxingdao').hull_numbers[0].prefix;
  expectError(d, '艦番号 121 を');
});

test('旧名：role が旧名なら、改名の日が分からず to が無くても通す（キロ級 371）', () => {
  const d = examples();
  delete row(d.ships, 'CN-ship-16').name_latin.find((c) => c.v === 'Varyag').to;
  expectNoError(d);
  assert.equal(row(dataRows().ships, 'CN-ship-371').name_ja[0].role, '旧名');
});

test('旧名：role が旧名の艇名は割れとして読まない（371）', () => {
  const names = row(dataRows().ships, 'CN-ship-371').name_ja;
  assert.ok(!claimGroups(names).some((g) => g.split));
});

test('旧名：data/ の旧名はどれも role が旧名', () => {
  for (const s of dataRows().ships) {
    for (const key of ['name_latin', 'name_ja']) {
      for (const c of s[key] ?? []) if (c.note?.startsWith('旧名')) assert.equal(c.role, '旧名', `${s.id} の ${c.v}`);
    }
  }
});

test('期間の幅：from の幅 {min, max} を通し、min が max より後なら弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-16').status[0].from = { min: '2012', max: '2013' };
  expectNoError(d);
  row(d.ships, 'CN-ship-16').status[0].from = { min: '2014', max: '2013' };
  expectError(d, '日付の幅の min');
});

test('期間の幅：from の幅のありえない日付を弾く', () => {
  const d = examples();
  row(d.ships, 'CN-ship-16').status[0].from = { min: '2012-02-30', max: '2013' };
  expectError(d, 'ありえない日付');
});

test('期間の幅：退役の幅（051 系 2007〜2020）より後に就役した艦とは重ならない（105）、幅の中なら注意（131）', () => {
  const { errors, warnings } = check(dataRows());
  assert.deepEqual(errors, []);
  assert.ok(!warnings.some((w) => w.message.includes('艦番号 105 を')));
  assert.ok(warnings.some((w) => w.message.includes('艦番号 131 を')));
});

test('期間の幅：退役の幅のどこを取っても重なれば弾く', () => {
  const d = dataRows();
  row(d.ships, 'CN-ship-131').status[0].from = { min: '2019', max: '2020' }; // 太原は 2018 就役
  expectError(d, '艦番号 131 を');
});

test('4b：091 型 403〜405 は就役（WE）と退役（WZ）の割れで、reserve を個艦に置かない', () => {
  const d = dataRows();
  for (const id of ['CN-ship-403', 'CN-ship-404', 'CN-ship-405']) {
    const st = row(d.ships, id).status;
    assert.ok(!st.some((c) => c.v === 'reserve'), id);
    assert.ok(st.some((c) => c.v === 'active' && c.src.includes('WE-091')), id);
    assert.ok(st.some((c) => c.v === 'retired' && c.src.includes('WZ-091')), id);
  }
});

test('4b：建造順の分からない 039C の艇は入れない', () => {
  assert.ok(!dataRows().ships.some((s) => s.id.startsWith('CN-ship-039C-')));
});

test('4b：636A の 9 隻は、番号と艦名を 1 行ずつ結ぶ表が 3 つの頁（WE-LIST・WE-636・WZ-636）でそろうので艦級・艦番号・艦名とも medium', () => {
  const ships = dataRows().ships.filter((s) => s.class[0].v === 'CN-cls-636A');
  assert.equal(ships.length, 9);
  for (const s of ships) for (const k of ['class', 'hull_numbers', 'name_ja']) {
    assert.equal(s[k][0].conf, 'medium', `${s.id} ${k}`);
    assert.deepEqual(s[k][0].src, ['WE-LIST', 'WE-636', 'WZ-636'], `${s.id} ${k}`);
  }
});

test('4b：884 の旧番号は接頭辞（南運）付き、302・506 の就役は 1980 年代の幅', () => {
  const d = dataRows();
  assert.equal(row(d.ships, 'CN-ship-884').hull_numbers[0].prefix, '南運');
  for (const id of ['CN-ship-302-chongmingdao', 'CN-ship-506-yongxingdao']) {
    assert.deepEqual(row(d.ships, id).status[0].from, { min: '1980', max: '1989' });
  }
});

test('4b：053H2G の艦名の確度は、054A の行の note が組にした 539・541 は medium、消去法の 540 は low', () => {
  const d = dataRows();
  assert.equal(row(d.ships, 'CN-ship-539-anqing').name_ja[0].conf, 'medium');
  assert.equal(row(d.ships, 'CN-ship-541-huaibei').name_ja[0].conf, 'medium');
  assert.equal(row(d.ships, 'CN-ship-540-huainan').name_ja[0].conf, 'low');
});

// ---- 確かめの穴（qualifier・幅・conflicts_with・旧名） ----

const anqingWithCommission = (d) => {
  const s = row(d.ships, 'CN-ship-539-anqing');
  s.commissioned = [{ v: '1992', src: ['WE-053H2G'], conf: 'low' }];
  return s;
};

test('conflicts_with：互いに指していても、2 つの番号の claim に共通の出典があれば誤り', () => {
  const d = examples();
  row(d.ships, 'CN-ship-641').hull_numbers = [{ v: '133', src: ['WE-052D'], conf: 'low', conflicts_with: ['CN-ship-133'] }];
  row(d.ships, 'CN-ship-133').hull_numbers[0].conflicts_with = ['CN-ship-641'];
  expectError(d, '同じ出典の中の重なりは conflicts_with があっても誤り');
});

test('conflicts_with：data/ の 891 の両方に同じ出典を付けると誤り', () => {
  const d = dataRows();
  row(d.ships, 'CN-ship-891-dianshanhu').hull_numbers[0].src.push('WE-LIST');
  expectError(d, '艦番号 891 を');
});

test('conflicts_with：同じ艦番号を持たない個艦を指せば誤り', () => {
  const d = examples();
  row(d.ships, 'CN-ship-133').hull_numbers[0].conflicts_with = ['CN-ship-16'];
  expectError(d, 'conflicts_with の先が同じ艦番号 133 を持たない');
});

test('conflicts_with：接頭辞が違えば同じ番号とみなさない（北救121 と 052D 121）', () => {
  const d = dataRows();
  row(d.ships, 'CN-ship-121-changxingdao').hull_numbers[0].conflicts_with = ['CN-ship-121'];
  expectError(d, 'conflicts_with の先が同じ艦番号 北救121 を持たない');
});

test('qualifier：退役の from が min（以後）で、新しい艦の進水より後なら、どこを取っても重なるので誤り', () => {
  const d = examples();
  Object.assign(anqingWithCommission(d).status[0], { from: '2017', qualifier: 'min' });
  expectError(d, '艦番号 539');
});

test('qualifier：退役の from が max（以前）なら早い側が分からないので、重なりうるだけの注意', () => {
  const d = examples();
  Object.assign(anqingWithCommission(d).status[0], { from: '2017', qualifier: 'max' });
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('艦番号 539')), JSON.stringify(warnings));
});

test('qualifier：approx（頃）は前後 1 年の余裕を取る（幅の中で重なりうれば注意、外なら通す）', () => {
  const d = examples();
  Object.assign(anqingWithCommission(d).status[0], { from: '2016', qualifier: 'approx' });
  let r = check(d);
  assert.deepEqual(r.errors, []);
  assert.ok(r.warnings.some((w) => w.message.includes('艦番号 539')));
  Object.assign(row(d.ships, 'CN-ship-539-anqing').status[0], { from: '2014' });
  r = check(d);
  assert.deepEqual(r.errors, []);
  assert.ok(!r.warnings.some((w) => w.message.includes('艦番号 539')));
});

test('qualifier：from・to の幅 {min, max} と qualifier を併せて使えば誤り', () => {
  const d = examples();
  Object.assign(row(d.ships, 'CN-ship-539-anqing').status[0], { from: { min: '2014', max: '2015' }, qualifier: 'max' });
  expectError(d, '幅 {min, max} と qualifier を併せて使わない');
});

test('状態：同じ幅で受け渡す（active の to と retired の from が同じ {min, max}）なら期間の重なりにしない', () => {
  const d = examples();
  const R = { min: '2020', max: '2021' };
  row(d.ships, 'CN-ship-16').status = [
    { v: 'active', from: '2012-09-25', to: R, src: ['WE-001'], conf: 'low' },
    { v: 'retired', from: R, src: ['WE-001'], conf: 'low' },
  ];
  assert.ok(!check(d).warnings.some((w) => w.message.includes('期間が重なる')));
  row(d.ships, 'CN-ship-16').status[1].from = { min: '2019', max: '2021' };
  assert.ok(check(d).warnings.some((w) => w.message.includes('期間が重なる')));
});

test('旧名：role: "旧名" を名前の項目でない所（状態）に使えば誤り', () => {
  const d = examples();
  row(d.ships, 'CN-ship-16').status[0].role = '旧名';
  expectError(d, 'role: "旧名" は名前の項目でだけ使う');
});

test('旧名：note に「旧名」とあって role が無ければ、誤りでなく付け忘れの注意', () => {
  const d = examples();
  delete row(d.ships, 'CN-ship-16').name_latin.find((c) => c.v === 'Varyag').role;
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('role: "旧名" が無い')), JSON.stringify(warnings));
});

test('旧名：期間の無い旧名が 2 つ以上あり値が違えば注意、期間があれば通す', () => {
  const d = examples();
  const names = row(d.ships, 'CN-ship-16').name_latin;
  for (const c of names) if (c.role === '旧名') { delete c.from; delete c.to; }
  assert.ok(check(d).warnings.some((w) => w.message.includes('旧名が 2 つ以上')));
  const ok = examples();
  assert.ok(!check(ok).warnings.some((w) => w.message.includes('旧名が 2 つ以上')));
});

test('旧名：名前の項目で決まった語（旧名）でない role は誤り', () => {
  const d = examples();
  row(d.ships, 'CN-ship-16').name_latin.find((c) => c.v === 'Varyag').role = '改名前';
  expectError(d, '名前の項目で使える role は "旧名" だけ');
});

test('旧名：名前でない項目の role（建造所の 起工・進水 など）は名前の決まりに掛からない', () => {
  const { errors } = check(examples());
  assert.ok(!errors.some((e) => e.message.includes('名前の項目で使える role')));
});

test('qualifier：日付の項目の v でも、幅 {min, max} と qualifier の併用は誤り（福建の起工）', () => {
  const d = examples();
  row(d.ships, 'CN-ship-18').laid_down[0].qualifier = 'approx';
  expectError(d, '日付の幅 {min, max} と qualifier を併せて使わない');
});

test('状態：受け渡しの同じ幅は min・max を別々に比べる（鍵の順が違っても入れ替わりとして通す）', () => {
  const d = examples();
  row(d.ships, 'CN-ship-16').status = [
    { v: 'active', from: '2012-09-25', to: { min: '2020', max: '2021' }, src: ['WE-001'], conf: 'low' },
    { v: 'retired', from: { max: '2021', min: '2020' }, src: ['WE-001'], conf: 'low' },
  ];
  assert.ok(!check(d).warnings.some((w) => w.message.includes('期間が重なる')));
});

test('approx：前後 1 年は文字どおり（年だけなら前年 1 月 1 日〜翌年 12 月 31 日、年月だけなら同じ月の前後 1 年）', () => {
  assert.deepEqual(periodEdge('2016', 'approx'), { lo: '2015-01-01', hi: '2017-12-31' });
  assert.deepEqual(periodEdge('2016-05', 'approx'), { lo: '2015-05-01', hi: '2017-05-31' });
  assert.deepEqual(periodEdge('2016-05-10', 'approx'), { lo: '2015-05-10', hi: '2017-05-10' });
});

test('approx：「2016 年頃に移管」は 2017 年中に進水した新しい艦とも重なりうる（注意）', () => {
  const d = examples();
  Object.assign(anqingWithCommission(d).status[0], { from: '2016', qualifier: 'approx' });
  const wuhu = row(d.ships, 'CN-ship-539-wuhu');
  wuhu.launched = [{ v: '2017-11', src: ['WE-054A'], conf: 'low' }];
  wuhu.commissioned = [{ v: '2018', src: ['WE-054A'], conf: 'low' }];
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('艦番号 539')), JSON.stringify(warnings));
});

// ---- 諸元（段階 6） ----

test('形：航続は km だけでも通す（出典の単位のまま）', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').specs.range[0].v = { km: 320 };
  expectNoError(d);
});

test('形：航続に nmi と km を両方書くと弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').specs.range[0].v = { nmi: 4500, km: 8334, at_kn: 15 };
  expectError(d, '形が違う');
});

test('形：航続に nmi も km も無いと弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').specs.range[0].v = { at_kn: 15 };
  expectError(d, '形が違う');
});

test('形：出力の単位 bhp を通し、語彙の外（PS）を弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-001').specs.power = [{ v: { value: 10600, unit: 'bhp' }, src: ['WE-001'], conf: 'medium' }];
  expectNoError(d);
  row(d.classes, 'CN-cls-001').specs.power[0].v.unit = 'PS';
  expectError(d, '形が違う');
});

test('形：種類を書かない排水量（displacement_t）と自持日数（endurance_days）を通す', () => {
  const d = examples();
  assert.ok(row(d.classes, 'CN-cls-004').specs.displacement_t);
  assert.ok(row(d.classes, 'CN-cls-094').specs.endurance_days);
  expectNoError(d);
});

test('諸元：全長に ft の値を書くと弾く（単位の書き違い）', () => {
  const d = examples();
  row(d.classes, 'CN-cls-001').specs.length_m = [{ v: 1005, src: ['WE-001'], conf: 'high' }];
  expectError(d, '単位の書き違い');
});

test('諸元：速力に km/h の値を書くと弾く（単位の書き違い）', () => {
  const d = examples();
  row(d.classes, 'CN-cls-094').specs.speed_submerged_kn[0].v = 56;
  expectError(d, '単位の書き違い');
});

test('諸元：幅のある値も max で上限を見る', () => {
  const d = examples();
  row(d.classes, 'CN-cls-004').specs.length_m[0].v = { min: 336, max: 1110 };
  expectError(d, '単位の書き違い');
});

test('諸元：出力の MW に kW の値、kW に MW の値を書くと弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-001').specs.power = [{ v: { value: 48000, unit: 'MW' }, src: ['WE-001'], conf: 'medium' }];
  expectError(d, 'MW としては大きすぎる');
  row(d.classes, 'CN-cls-001').specs.power[0].v = { value: 78, unit: 'kW' };
  expectError(d, 'kW としては小さすぎる');
  row(d.classes, 'CN-cls-001').specs.power[0].v = { value: 78, unit: 'MW' };
  expectNoError(d);
});

test('諸元：出力の幅の min が max より大きいと弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-001').specs.power = [{ v: { value: { min: 75, max: 70 }, unit: 'MW' }, src: ['WE-001'], conf: 'medium' }];
  expectError(d, '幅の min');
});

test('諸元：航続の km・海里・速力のありえない大きさを弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').specs.range[0].v = { nmi: 4500, at_kn: 150 };
  expectError(d, '航続の速力がありえない大きさ');
  row(d.classes, 'CN-cls-052D').specs.range[0].v = { nmi: 450000 };
  expectError(d, '航続がありえない大きさ');
  row(d.classes, 'CN-cls-052D').specs.range[0].v = { km: 320000 };
  expectError(d, '航続がありえない大きさ');
});

test('諸元：同じ出典で全幅が全長より大きいと弾き、出典が違えば通す', () => {
  const d = examples();
  const s = row(d.classes, 'CN-cls-094').specs;
  s.length_m = [{ v: 10, src: ['WE-094'], conf: 'medium' }];
  s.beam_m = [{ v: 13, src: ['WE-094'], conf: 'medium' }];
  expectError(d, '全幅');
  s.beam_m[0].src = ['WZ-094'];
  expectNoError(d);
});

test('諸元：同じ出典で満載が基準より小さい、水中が水上より小さいと弾く', () => {
  const d = examples();
  const s = row(d.classes, 'CN-cls-001').specs;
  s.displacement_standard_t = [{ v: 65000, src: ['WE-001'], conf: 'medium' }];
  expectError(d, '排水量の順が逆');
  const e = examples();
  row(e.classes, 'CN-cls-094').specs.displacement_surfaced_t[0].v = 12000;
  expectError(e, '排水量の順が逆');
});

test('諸元：排水量の順は出典が違うか、role の付いた値なら比べない', () => {
  const d = examples();
  const s = row(d.classes, 'CN-cls-001').specs;
  s.displacement_standard_t = [{ v: 65000, src: ['EST-OPS'], conf: 'low' }];
  expectNoError(d);
  s.displacement_standard_t = [{ v: 65000, role: '改装前', src: ['WE-001'], conf: 'low' }];
  expectNoError(d);
});

test('諸元：qualifier の付いた値も幅の端として排水量の順に入れる（以上は弾き、最大は通す）', () => {
  const d = examples();
  const s = row(d.classes, 'CN-cls-001').specs;
  s.displacement_standard_t = [{ v: 65000, qualifier: 'min', src: ['WE-001'], conf: 'low' }];
  expectError(d, '排水量の順が逆');
  s.displacement_standard_t = [{ v: 65000, qualifier: 'max', src: ['WE-001'], conf: 'low' }];
  expectNoError(d);
  s.displacement_standard_t = [{ v: 65000, qualifier: 'approx', src: ['WE-001'], conf: 'low' }];
  expectError(d, '排水量の順が逆');
  const e = examples();
  row(e.classes, 'CN-cls-001').specs.displacement_full_t[0] = { v: 40000, qualifier: 'max', src: ['WE-001', 'WZ-001'], conf: 'medium' };
  expectError(e, '排水量の順が逆');
});

test('確度：運営の推定（EST-OPS）だけに拠る claim を high にすると弾き、medium は通す', () => {
  const d = examples();
  row(d.classes, 'CN-cls-003').aviation_facilities = [{ v: { name: '電磁カタパルト', count: 3 }, src: ['EST-OPS'], conf: 'high' }];
  expectError(d, '運営の推定');
  row(d.classes, 'CN-cls-003').aviation_facilities[0].conf = 'medium';
  expectNoError(d);
});

test('確度：運営の推定と出典の組なら high でも弾かない', () => {
  const d = examples();
  row(d.classes, 'CN-cls-003').aviation_facilities = [{ v: { name: '電磁カタパルト', count: 3 }, src: ['EST-OPS', 'WE-003'], conf: 'high' }];
  expectNoError(d);
});

test('確度：note に「推定」とある claim が high なら注意', () => {
  const d = examples();
  row(d.classes, 'CN-cls-004').specs.length_m[0].conf = 'high';
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('推定') && w.message.includes('high')), JSON.stringify(warnings));
});

// ---- data/ の段階 6 ----

const stage6 = () => loadData(join(ROOT, 'data')).data;
const cls = (data, k) => data.classes.find((c) => c.id === `CN-cls-${k}`);

test('6：data/ の中国海軍の艦級のうち 81 に諸元、57 に建造所がある', () => {
  const data = stage6();
  const cn = data.classes.filter((c) => c.country === 'CN' && c.service === 'navy');
  assert.equal(cn.filter((c) => c.specs).length, 81);
  assert.equal(cn.filter((c) => c.builders).length, 57);
});

test('6：data/ の艦級に隻数（count）を入れていない（個艦から数える）', () => {
  assert.ok(stage6().classes.every((c) => !c.count));
});

test('6：data/ の建造所はどれも造船所（kind: shipyard）を指し、造船所に座標が無い', () => {
  const data = stage6();
  const yards = new Map(data.places.filter((p) => p.kind?.some((k) => k.v === 'shipyard')).map((p) => [p.id, p]));
  for (const c of data.classes) for (const b of c.builders ?? []) assert.ok(yards.has(b.v), `${c.id} → ${b.v}`);
  for (const p of yards.values()) assert.ok(!p.coords, `${p.id} に座標がある`);
  // 中国の艦級の建造所（中国の造船所と、ソ連時代のロシア・ウクライナの造船所）
  const cnYards = new Set(data.classes.filter((c) => c.country === 'CN').flatMap((c) => (c.builders ?? []).map((b) => b.v)));
  assert.equal(cnYards.size, 28);
});

test('6：data/ の派生の艦級は、元データが分けて書いた値だけを持つ', () => {
  const data = stage6();
  for (const k of ['052DL', '093B', '903A', '904A', '904B', '909A', '081A', '056A', '093A', '053H2G', '815A', '082I']) assert.ok(cls(data, k).specs, `${k} に諸元が無い`);
  for (const k of ['094A', '054AG', '956EM', '039B', '039C', '039G', '726A']) {
    assert.ok(!cls(data, k).specs, `${k} に諸元がある（元データは分けて書いていない）`);
  }
  assert.deepEqual(cls(data, '052DL').specs.displacement_full_t.map((c) => c.v), [7700, 7500]);
  // 頁が本型の値として分けて書いた項目だけ。寸法などを元の艦級から写さない
  assert.deepEqual(Object.keys(cls(data, '056A').specs), ['speed_kn', 'crew']);
  assert.deepEqual(Object.keys(cls(data, '815A').specs), ['displacement_t']);
  // 種類を書かない一覧（WE-LIST）の値を満載・基準に入れない
  assert.deepEqual(cls(data, '815').specs.displacement_full_t.map((x) => [x.v, x.src.join()]), [[6600, 'WZ-815']]);
  assert.ok(!cls(data, '815').specs.displacement_standard_t);
  assert.deepEqual(Object.keys(cls(data, '093A').specs), ['length_m', 'displacement_submerged_t', 'speed_submerged_kn']);
  assert.deepEqual(Object.keys(cls(data, '082I').specs), ['displacement_t']);
});

test('6：data/ の「WE 値／WZ 値」は出典ごとに claim を分ける（001 の乗員、052D の機関・速力）', () => {
  const data = stage6();
  const one = (k, f) => cls(data, k).specs[f].map((c) => [c.v, c.src.join(',')]);
  assert.deepEqual(one('001', 'crew'), [[1960, 'WE-001'], [1691, 'WZ-001']]);
  assert.deepEqual(one('052D', 'speed_kn'), [[30, 'WE-052D'], [32, 'WZ-052D']]);
  assert.ok(cls(data, '052D').specs.propulsion.every((c) => c.src.length === 1));
});

test('6：data/ の諸元に運営の推定（EST-OPS）を使っていない（元データに運営の推定の諸元の値は無い）', () => {
  for (const c of stage6().classes) {
    for (const claims of Object.values(c.specs ?? {})) for (const x of claims) assert.ok(!x.src.includes('EST-OPS'), c.id);
  }
});

test('6：data/ の出典が種類を書かない排水量は displacement_t に入れ、満載などに寄せない', () => {
  const data = stage6();
  for (const k of ['051B', '052', '926', '037II']) {
    assert.ok(cls(data, k).specs.displacement_t, k);
    assert.ok(!cls(data, k).specs.displacement_full_t, k);
  }
  // 072III：種類を書かない英 WP の 7000 t は displacement_t のまま。満載は「満載」と書いた頁（中 WP・日 WP）の値だけ
  const lst = cls(data, '072III').specs;
  assert.deepEqual(lst.displacement_t.map((c) => [c.v, c.src.join(',')]), [[7000, 'WE-072III']]);
  assert.deepEqual(lst.displacement_full_t.map((c) => [c.v, c.src.join(',')]), [[4800, 'WZ-072III'], [4877, 'WJ-072']]);
});

// ---- 段階 6 の審査の直し ----

const warnsOf = (d) => check(d).warnings.map((w) => w.message);
const fromData = () => structuredClone(loadData(join(ROOT, 'data')).data);

test('諸元：艦種ごとの速力の上限を超えれば注意（駆逐艦 59 kn）、ミサイル艇・LCAC は高くてよい', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').specs.speed_kn = [{ v: 59, src: ['WE-052D'], conf: 'medium' }];
  assert.ok(warnsOf(d).some((m) => m.includes('速力が艦種（DDG）の上限')));
  const e = fromData();
  assert.ok(!warnsOf(e).some((m) => m.includes('速力が艦種')), '022 型（PTG）の 50 kn・726 型（LCAC）の 80 kn・沱江級（FFL）の 45 kn・インディペンデンス級（LCS）の 44 kn を注意にしている');
});

test('諸元：全長と全幅の比がありえなければ注意（052C の全長 459〜460 m）', () => {
  const d = fromData();
  d.classes.find((c) => c.id === 'CN-cls-052C').specs.length_m[0].v = { min: 459, max: 460 };
  assert.ok(warnsOf(d).some((m) => m.includes('全長と全幅の比')));
  const e = fromData();
  assert.ok(!warnsOf(e).some((m) => m.includes('全長と全幅の比')), 'LCAC（比 2 前後）などを注意にしている');
});

test('諸元：排水量と全長の釣り合いが大きく外れれば注意（052D の満載 75,000 t、052C の全長 459〜460 m）', () => {
  const d = fromData();
  d.classes.find((c) => c.id === 'CN-cls-052D').specs.displacement_full_t[0].v = 75000;
  assert.ok(warnsOf(d).some((m) => m.includes('排水量と全長の釣り合い')));
  const e = fromData();
  e.classes.find((c) => c.id === 'CN-cls-052C').specs.length_m[0].v = { min: 459, max: 460 };
  assert.ok(warnsOf(e).some((m) => m.includes('排水量と全長の釣り合い')));
  assert.ok(!warnsOf(fromData()).some((m) => m.includes('排水量と全長の釣り合い')), 'いまの data を注意にしている');
});

test('諸元：釣り合いの注意は出典が違えば比べない', () => {
  const d = fromData();
  const s = d.classes.find((c) => c.id === 'CN-cls-052D').specs;
  s.displacement_full_t[0] = { v: 75000, src: ['EST-OPS'], conf: 'low' };
  assert.ok(!warnsOf(d).some((m) => m.includes('排水量と全長の釣り合い')));
});

test('6：data/ の造船所は元データに書かれた名のまま持ち、根拠の無い名寄せをしない', () => {
  const data = stage6();
  const b = (k) => cls(data, k).builders.map((x) => x.v);
  assert.ok(b('054').includes('CN-place-hudong-shipyard') && b('054').includes('CN-place-huangpu-shipyard'));
  assert.ok(b('053H3').includes('CN-place-hudong-shipyard') && b('053H3').includes('CN-place-huangpu-shipyard'));
  assert.deepEqual(b('925'), ['CN-place-hudong-shipyard']);
  assert.ok(b('037II').includes('CN-place-huangpu-shipyard') && b('037IG').includes('CN-place-huangpu-shipyard'));
  assert.ok(b('081').includes('CN-place-wuchuan'));
  // 根拠のある名寄せ（072III の「中華造船（滬東中華）」、039 の「武漢（武昌）造船」）はそのまま
  assert.ok(b('072A').includes('CN-place-hudong-zhonghua') && b('072A').includes('CN-place-wuchang-shipyard'));
  // note は元の書き方を残す
  for (const c of data.classes) for (const x of c.builders ?? []) {
    if (/「(滬東|滬東造船（上海）)」$/.test(x.note ?? '')) assert.equal(x.v, 'CN-place-hudong-shipyard', c.id);
    if (/「(黄埔|黄埔造船)」$/.test(x.note ?? '')) assert.equal(x.v, 'CN-place-huangpu-shipyard', c.id);
  }
});

test('6：data/ の種類の印は次の印か区切りまでの値に掛かる（903 の 20,530 t と 081A は displacement_t、071・076・052D・052DL の WZ は満載）', () => {
  const data = stage6();
  assert.deepEqual(cls(data, '903').specs.displacement_t.map((x) => x.v), [20530]);
  assert.ok(!cls(data, '903').specs.displacement_full_t);
  assert.deepEqual(cls(data, '903A').specs.displacement_full_t.map((x) => x.v), [{ min: 23369, max: 23400 }]);
  assert.deepEqual(cls(data, '081A').specs.displacement_t.map((x) => x.v), [1200]);
  for (const [k, src] of [['071', 'WZ-071'], ['076', 'WZ-076'], ['052D', 'WZ-052D'], ['052DL', 'WZ-052D'], ['055', 'WZ-055'], ['956E', 'WZ-956']]) {
    assert.ok(!cls(data, k).specs.displacement_t, k);
    assert.ok(cls(data, k).specs.displacement_full_t.some((x) => x.src.includes(src)), k);
  }
});

// ---- 段階 7・8：武装・搭載機器・搭載機・発艦・舟艇・搭載力 ----

test('形：武装の値を文字列（名前と数を混ぜた旧い形）で書くと弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').armament[0].v = 'H/PJ-45 130 mm ×1';
  expectError(d, '形が違う');
});

test('形：武装の kind が語彙の外だと弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').armament[0].v.kind = 'cannon';
  expectError(d, '形が違う');
});

test('形：装備の数が整数でない・0・負だと弾く（幅の端も）', () => {
  for (const bad of [2.5, 0, -1, { min: 0, max: 3 }, { min: 1.5, max: 3 }]) {
    const d = examples();
    row(d.classes, 'CN-cls-052D').armament[0].v.count = bad;
    expectError(d, '形が違う');
  }
});

test('形：装備の名前が無い、知らない鍵（mount など）があると弾く', () => {
  const d = examples();
  delete row(d.classes, 'CN-cls-052D').armament[0].v.name;
  expectError(d, '形が違う');
  const e = examples();
  row(e.classes, 'CN-cls-052D').armament[0].v.mount = 2;
  expectError(e, '形が違う');
});

test('形：搭載機器・搭載機の値に kind を付けると弾く（kind は武装だけ）', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').sensors.radar[0].v.kind = 'gun';
  expectError(d, '形が違う');
  const e = examples();
  row(e.classes, 'CN-cls-052D').aircraft[0].v.kind = 'gun';
  expectError(e, '形が違う');
});

test('形：搭載力に数もトンも無い、kind が無い・語彙の外だと弾く', () => {
  const d = examples();
  delete row(d.classes, 'CN-cls-075').capacity[0].v.count;
  expectError(d, '形が違う');
  const e = examples();
  delete row(e.classes, 'CN-cls-075').capacity[0].v.kind;
  expectError(e, '形が違う');
  const f = examples();
  row(f.classes, 'CN-cls-075').capacity[0].v.kind = 'cargo';
  expectError(f, '形が違う');
});

test('装備：数を名前に書くと弾く（×3・8 連装・6 連・112 セル・7 砲身・48 発）', () => {
  for (const name of ['1130型 CIWS ×3', 'HQ-10 18 連装', 'S-300FM 8 連回転式', '汎用 VLS 112 セル', '730型 7 砲身', '回転式 VLS（48 発）']) {
    const d = examples();
    row(d.classes, 'CN-cls-052D').armament[0].v.name = name;
    expectError(d, '数を名前に書いている');
  }
  const e = examples();
  row(e.classes, 'CN-cls-052D').sensors.ew[0].v.name = '726-4型 18 連装';
  expectError(e, '数を名前に書いている');
  const f = examples();
  row(f.classes, 'CN-cls-075').capacity[0].v.name = '兵 ×60';
  expectError(f, '数を名前に書いている');
});

test('装備：型式の数字（726-4型・346A型・H/PJ-45 130 mm）は数として弾かない', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').armament[0].v.name = '726-4型 346A型 H/PJ-45 130 mm（4 面）';
  expectNoError(d);
});

test('装備：qualifier があるのに数が無いと弾く（qualifier は数に掛かる）', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').armament[2].qualifier = 'approx';
  expectError(d, 'qualifier は数');
  const e = examples();
  row(e.classes, 'CN-cls-002').aircraft[0].qualifier = 'min';
  expectNoError(e);
});

test('装備：数の幅の min が max より大きいと弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-002').aircraft[0].v.count = { min: 40, max: 36 };
  expectError(d, '幅の min');
});

test('装備：item を名前の違う 2 つの claim にそろえると割れ、role が違えば両方正しい値（052D の HHQ-9 と CIWS）', () => {
  const g = claimGroups(row(examples().classes, 'CN-cls-052D').armament, { list: true });
  assert.equal(g.find((x) => x.item === 'HHQ-9').split, true);
  const ciws = g.filter((x) => x.role);
  assert.equal(ciws.length, 2);
  assert.ok(ciws.every((x) => !x.split));
});

// ---- 段階 7・8 の審査の直し：選択の組・項目名と種類・型式 ----

test('選択：「A または B」は choice と option で持ち、同じ組では option ごとに 1 つだけが当てはまる（割れでも両方でもない）', () => {
  const cs = row(examples().classes, 'CN-cls-094').armament;
  const g = claimGroups(cs, { list: true });
  assert.equal(g.length, 2);
  assert.ok(g.every((x) => !x.split && x.choice === 'SLBM'));
  const opts = choiceOptions(cs).get('SLBM');
  assert.deepEqual([...opts.keys()], ['巨浪-2（JL-2）', '巨浪-3（JL-3）']);
});

test('選択：2 つの claim で 1 つの積み方を表せる（兵＋戦車）', () => {
  const opts = choiceOptions(row(examples().classes, 'CN-cls-075').capacity).get('積み方');
  assert.equal(opts.size, 2);
  assert.deepEqual(opts.get('兵＋戦車').map((c) => c.v.name), ['兵', '戦車']);
});

test('選択：item が同じでも option が違えば割れにしない', () => {
  const cs = structuredClone(row(examples().classes, 'CN-cls-094').armament);
  for (const c of cs) c.item = '巨浪';
  assert.ok(claimGroups(cs, { list: true }).every((x) => !x.split));
});

test('選択：choice だけ・option だけだと弾く', () => {
  const d = examples();
  delete row(d.classes, 'CN-cls-094').armament[0].option;
  expectError(d, '形が違う');
  const e = examples();
  delete row(e.classes, 'CN-cls-094').armament[0].choice;
  expectError(e, '形が違う');
});

test('選択：組に積み方が 1 つしかないと弾く', () => {
  const d = examples();
  row(d.classes, 'CN-cls-094').armament[1].option = '巨浪-2（JL-2）';
  expectError(d, '積み方（option）が 1 つしかない');
});

test('選択：choice を一覧でない項目（諸元）で使うと弾く', () => {
  const d = examples();
  Object.assign(row(d.classes, 'CN-cls-094').specs.displacement_surfaced_t[0], { choice: '排水量', option: 'A' });
  expectError(d, 'choice・option は一覧の項目だけ');
});

test('形：武装に項目名（section）が無いと弾く', () => {
  const d = examples();
  delete row(d.classes, 'CN-cls-052D').armament[0].v.section;
  expectError(d, '形が違う');
});

test('形：型式（designation）は武装・搭載機器に置け、搭載力には置けない', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').sensors.radar[0].v.designation = '346A型';
  expectNoError(d);
  const e = examples();
  row(e.classes, 'CN-cls-075').capacity[0].v.designation = 'X';
  expectError(e, '形が違う');
});

test('装備：半角の x3・漢数字の連装・括弧の中だけの数も名前の数として弾く', () => {
  for (const name of ['1130型 CIWS x3', 'HQ-10 X 3', '鷹撃-83 四連装', 'HQ-10（18）', 'VLS（48）', '鷹撃-12 ✕8']) {
    const d = examples();
    row(d.classes, 'CN-cls-052D').armament[0].v.name = name;
    expectError(d, '数を名前に書いている');
  }
  // 単装・型式の英字と数字・x の付いた語は弾かない
  for (const name of ['Shtil-1 単装発射機', 'MR-750「Top Plate」', 'HZ-100 ECM/ELINT', 'Fregat-MAE-5', 'Max 3', '鷹撃-62 発射機', 'HQ-7 発射筒']) {
    const d = examples();
    row(d.classes, 'CN-cls-052D').armament[0].v.name = name;
    expectNoError(d);
  }
});

test('装備：弾数が発射口（連装数・セル数 × 基数）より少なければ注意、多ければ（弾庫）通す', () => {
  const d = examples();
  Object.assign(row(d.classes, 'CN-cls-052D').armament[0].v, { per_mount: 4, count: 2, rounds: 6 });
  assert.ok(warnsOf(d).some((m) => m.includes('弾数（6 発）が発射口')));
  const e = examples();
  Object.assign(row(e.classes, 'CN-cls-052D').armament[0].v, { per_mount: 1, count: 2, rounds: 48 });
  assert.ok(!warnsOf(e).some((m) => m.includes('弾数')));
  assert.ok(!warnsOf(fromData()).some((m) => m.includes('弾数')), 'いまの data を注意にしている');
});

test('装備：同じ item の claim で kind が違えば注意', () => {
  const d = examples();
  const cs = row(d.classes, 'CN-cls-052D').armament.filter((x) => x.item === 'HHQ-9');
  cs[0].v.kind = 'anti_air';
  cs[1].v.kind = 'anti_ship';
  assert.ok(warnsOf(d).some((m) => m.includes('種類（kind）が違う')));
  assert.ok(!warnsOf(fromData()).some((m) => m.includes('種類（kind）が違う')));
});

const stage7 = () => loadData(join(ROOT, 'data')).data;
const EQUIP = ['armament', 'sensors', 'aircraft', 'aviation_facilities', 'boats', 'capacity'];
const equipClaims = (c) => EQUIP.flatMap((f) => (f === 'sensors' ? Object.values(c.sensors ?? {}).flat() : c[f] ?? []));
const names = (data, k, f) => (cls(data, k)[f] ?? []).map((x) => x.v.name);

test('7・8：data/ の中国海軍の 64 艦級に 429 claim（武装 208・搭載機器 126・搭載機 60・発艦 11・舟艇 2・搭載力 22。段階 9 で 051C の 946 型デコイを、出典の割れとして 052B・052C・073A・037II の搭載機器 5 つを足した）', () => {
  const data = stage7();
  data.classes = data.classes.filter((c) => c.country === 'CN' && c.service === 'navy');
  assert.equal(data.classes.filter((c) => equipClaims(c).length).length, 64);
  const n = (f) => data.classes.reduce((a, c) => a + (f === 'sensors' ? Object.values(c.sensors ?? {}).flat().length : (c[f] ?? []).length), 0);
  assert.deepEqual(EQUIP.map(n), [208, 126, 60, 11, 2, 22]);
});

test('7・8：data/ の 003 のカタパルト数は運営の推定（EST-OPS）・medium・note に推定。high にすると弾く', () => {
  const data = fromData();
  const cat = cls(data, '003').aviation_facilities;
  assert.equal(cat.length, 1);
  assert.deepEqual(cat[0].v, { name: '電磁カタパルト', count: 3 });
  assert.deepEqual(cat[0].src, ['EST-OPS']);
  assert.equal(cat[0].conf, 'medium');
  assert.ok(cat[0].note.includes('推定'));
  cat[0].conf = 'high';
  expectError(data, '運営の推定（EST-OPS）だけに拠る claim を high');
});

test('7・8：data/ で運営の推定（EST-OPS）を使う装備の claim は 003 のカタパルト数だけ', () => {
  const hits = [];
  for (const c of stage7().classes) for (const x of equipClaims(c)) if (x.src.includes('EST-OPS')) hits.push(`${c.id} ${x.v.name}`);
  assert.deepEqual(hits, ['CN-cls-003 電磁カタパルト']);
});

test('7・8：data/ の派生の艦級は、元データが型を名指しした値だけを持つ（039 系の括弧は割り振らない）', () => {
  const data = stage7();
  assert.deepEqual(names(data, '052DL', 'aircraft'), ['Z-20F']);
  assert.deepEqual(names(data, '052D', 'aircraft'), ['Z-9C']);
  assert.deepEqual(names(data, '054AG', 'armament'), ['H/PJ-87 100 mm']);
  assert.deepEqual(names(data, '054AG', 'aircraft'), ['Z-20F／Z-20J']);
  assert.ok(names(data, '054A', 'armament').includes('H/PJ-26 76 mm'));
  assert.deepEqual(names(data, '093B', 'armament'), ['鷹撃-18C 等']);
  assert.ok(!cls(data, '093').armament.some((x) => x.v.section === 'VLS'));
  assert.deepEqual(cls(data, '093A').sensors.sonar.map((x) => x.v.name), ['曳航']);
  assert.deepEqual(cls(data, '056A').sensors.sonar.map((x) => x.v.name), ['曳航・可変深度ソナー']);
  assert.deepEqual(cls(data, '056').sensors.sonar.map((x) => x.v.name), ['艦首ソナー']);
  assert.deepEqual(names(data, '081A', 'armament'), ['H/PJ-14 30 mm']);
  // 「鷹撃-18（A・B）」「鷹撃-19（B・C）」は括弧が艦の型かミサイルの型か決まらないので、039A 型にだけ書かれたまま置く
  const a39 = cls(data, '039A').armament.filter((x) => /^鷹撃-1[89]/.test(x.v.name));
  assert.deepEqual(a39.map((x) => x.v.name), ['鷹撃-18（A・B）', '鷹撃-19（B・C）']);
  assert.ok(a39.every((x) => x.note.includes('括弧が艦の型かミサイルの型かは未確認')));
  for (const k of ['039B', '039C', '094A', '726A', '815A', '039G', '082I', '903A', '904A', '904B', '909A']) {
    assert.equal(equipClaims(cls(data, k)).length, 0, `${k} に元データが名指ししない値がある`);
  }
});

test('7・8：data/ の「WE 値／WZ 値」は出典ごとに claim を分け、item をそろえる。型式の違いは designation（075・071・056）', () => {
  const data = stage7();
  const split = (k, item) => {
    const cs = cls(data, k).armament.filter((x) => x.item === item);
    assert.equal(cs.length, 2, `${k} ${item}`);
    assert.ok(cs.every((x) => x.src.length === 1), `${k} ${item} の claim が出典をまとめている`);
    assert.notEqual(cs[0].src[0], cs[1].src[0]);
    assert.ok(claimGroups(cs, { list: true })[0].split);
    return cs.map((x) => `${x.src[0]}:${x.v.name}:${x.v.designation ?? ''}`);
  };
  assert.deepEqual(split('075', '30 mm'), ['WZ-075:30 mm:H/PJ-11（1130）', 'WE-075:30 mm:H/PJ-14']);
  assert.deepEqual(split('071', '76 mm'), ['WZ-071:76 mm:H/PJ-26', 'WE-071:76 mm:AK-176']);
  assert.deepEqual(split('056', '30 mm'), ['WE-056:30 mm:H/PJ-17', 'WZ-056:30 mm:H/PJ-15']);
  assert.deepEqual(split('055', 'HHQ-9'), ['WE-055:HHQ-9／9B:', 'WZ-055:HHQ-9B/C:']);
  // WE のみ・WZ のみは書かれた側の出典だけ
  assert.deepEqual(cls(data, '055').armament.find((x) => x.v.name === 'HHQ-16').src, ['WE-055']);
  assert.deepEqual(cls(data, '052D').armament.find((x) => x.v.name === '鷹撃-17').src, ['WZ-052D']);
});

test('7・8：data/ の出典の印（WE）（WZ）は「、」で並ぶ行では前の印の直後から自分まで、／ の対では隣の値にだけ掛かる（055・093 の対艦、091 の武装）', () => {
  const data = stage7();
  const src = (k, sec) => Object.fromEntries(cls(data, k).armament.filter((x) => x.v.section === sec).map((x) => [x.v.name, x.src.join(',')]));
  assert.deepEqual(src('055', '対艦'), { '鷹撃-18A': 'WE-055', '鷹撃-21': 'WE-055', '鷹撃-20': 'WZ-055', '鷹撃-17': 'WZ-055' });
  assert.deepEqual(src('093', '対艦'), { '鷹撃-82': 'WZ-093', '鷹撃-18A': 'WZ-093', '鷹撃-19': 'WZ-093' });
  assert.ok(cls(data, '093').armament.filter((x) => x.v.section === '対艦').every((x) => x.note.includes('WE-093 がどの値の出典かは書かれていない')));
  // ／ で対になった値の印は隣の値にだけ掛かる
  assert.deepEqual(src('091', '武装'), { '533 mm（魚-3・魚-6）': 'WE-091,WZ-091', '鷹撃-82': 'WE-091', '鷹撃-81': 'WZ-091' });
});

test('7・8：data/ の「A または B」は選択の組（魚雷・機雷、砲、搭載力、艦載ヘリ、SLBM）', () => {
  const data = stage7();
  const opts = (k, f, ch) => [...(choiceOptions(cls(data, k)[f]).get(ch)?.keys() ?? [])];
  for (const k of ['039', '035B', 'kilo']) assert.deepEqual(opts(k, 'armament', '魚雷・機雷の積み方'), ['魚雷', '機雷'], k);
  assert.deepEqual(opts('903', 'armament', '砲'), ['30 mm 遠隔操作砲', '37 mm 連装']);
  // 054A の 730型と 1130型は「または」でなく建造の時期の違い（段階 9 で role に直した）
  assert.equal(choiceOptions(cls(data, '054A').armament).size, 0);
  assert.deepEqual(opts('073A', 'capacity', '戦車の積み方'), ['戦車', '63A 水陸両用戦車']);
  assert.deepEqual(opts('726', 'capacity', '積み方'), ['96式戦車', 'ZBD-05', '兵']);
  const a74 = choiceOptions(cls(data, '074A').capacity).get('兵・戦車の積み方');
  assert.deepEqual(a74.get('兵＋96式戦車').map((c) => [c.v.name, c.v.count]), [['兵', 70], ['96式戦車', 3]]);
  assert.deepEqual(a74.get('兵').map((c) => c.v.count), [250]);
  assert.deepEqual(opts('052B', 'aircraft', '艦載ヘリ'), ['Z-9', 'Ka-28']);
  assert.deepEqual(opts('052C', 'aircraft', '艦載ヘリ'), ['Ka-28', 'Z-9C']);
  assert.deepEqual(opts('094', 'armament', 'SLBM'), ['巨浪-2（JL-2）', '巨浪-3（JL-3）']);
  // 名前に「または」を残さない
  for (const c of stage7().classes) for (const x of equipClaims(c)) assert.ok(!x.v.name.includes('または'), `${c.id} ${x.v.name}`);
});

test('7・8：data/ の改装の前後は role か from / to で分ける（052B・053H3・054・956E/EM・051B）。キロ級の 3M54E は role 636M', () => {
  const data = stage7();
  const a = (k) => cls(data, k).armament;
  assert.deepEqual(a('052B').filter((x) => x.role).map((x) => [x.role, x.v.name]),
    [['改装後', 'H/AKJ-16'], ['改装前', 'Shtil-1 単装発射機']]);
  const h3 = Object.fromEntries(a('053H3').filter((x) => /^HQ-/.test(x.v.name)).map((x) => [x.v.name, x.role]));
  assert.deepEqual(h3, { 'HQ-10': '改装後', 'HQ-7': '改装前' });
  const s054 = Object.fromEntries(a('054').filter((x) => /^HQ-/.test(x.v.name)).map((x) => [x.v.name, [x.from, x.to]]));
  assert.deepEqual(s054, { 'HQ-10': ['2020', undefined], 'HQ-7': [undefined, '2020'] });
  for (const k of ['956E', '956EM']) assert.ok(a(k).every((x) => x.role === '改装後'), k);
  assert.ok(a('051B').every((x) => x.role === '改装後' && x.from === '2016'));
  assert.equal(a('kilo').find((x) => x.v.name.startsWith('3M54E')).role, '636M');
});

test('7・8：data/ の武装の section は元データの項目名、kind は値の文に種類が書かれたものだけ', () => {
  const data = stage7();
  const all = data.classes.flatMap((c) => (c.armament ?? []).map((x) => x.v));
  assert.ok(all.every((v) => v.section));
  // 種類が文に書かれていない装備には kind を付けない（鷹撃-18・HHQ-10・H/PJ-45 など）
  for (const v of all) {
    if (v.kind) assert.match(v.name, /CIWS|VLS|対潜ロケット|魚雷|対潜ミサイル|対艦ミサイル|機雷|掃海具|SAM|砲/, `${v.name} に kind ${v.kind}`);
  }
  assert.ok(!cls(data, '052C').armament.find((x) => x.v.name === '鷹撃-62').v.kind);
  assert.equal(cls(data, '052C').armament.find((x) => x.v.name === '鷹撃-62').v.section, '対艦');
  assert.equal(cls(data, '055').armament.find((x) => x.v.name === '324 mm 魚雷発射管（魚-7）').v.kind, 'torpedo');
});

test('7・8：data/ の装備の名前は元データの書き方のまま（組み替えない。英語名に書き換えない）', () => {
  const data = stage7();
  const all = data.classes.flatMap((c) => equipClaims(c).map((x) => x.v.name));
  for (const n of ['鷹撃-18', 'HHQ-9／9B', 'H/PJ-11', '1130型 CIWS', '巨浪-2（JL-2）', '可変深度・曳航ソナー', '984・985型 妨害', '316・317・318型 掃海具', '巡航・対艦・対潜ミサイル']) {
    assert.ok(all.includes(n), n);
  }
  assert.ok(!all.some((n) => /\bYJ-/.test(n)), 'YJ- に書き換えている');
  assert.ok(all.every((n) => !COUNT_IN_NAME_RE.test(n)));
  // 071 の甲板の 2 機は「機種の記載なし」で、格納庫・甲板は role
  assert.deepEqual(cls(data, '071').aircraft.map((x) => [x.v.name, x.v.count, x.role]), [['Z-8', 4, '格納庫'], ['機種の記載なし', 2, '甲板']]);
  // 901 の補給所は左舷・右舷を role で分ける
  assert.deepEqual(cls(data, '901').capacity.filter((x) => x.v.name === '補給所').map((x) => [x.role, x.v.count]), [['左舷', 4], ['右舷', 3]]);
});

test('7・8：data/ の確度は元データの行のまま（055 の対地は low、001 の対潜は low、003 の近接防御は medium）', () => {
  const data = stage7();
  assert.ok(cls(data, '055').armament.filter((x) => x.v.section === '対地').every((x) => x.conf === 'low'));
  assert.equal(cls(data, '001').armament.find((x) => x.v.section === '対潜').conf, 'low');
  assert.ok(cls(data, '003').armament.every((x) => x.conf === 'medium'));
  assert.ok(cls(data, '901').capacity.every((x) => x.v.kind === 'replenishment'));
  assert.ok(cls(data, '073A').capacity.every((x) => x.v.kind === 'load'));
});

test('装備：「発射機」「発射筒」の前の数字は弾数の「発」と取り違えない（N 発 は弾く）', () => {
  const d = examples();
  row(d.classes, 'CN-cls-052D').armament[0].v.name = '鷹撃-62 発射機';
  expectNoError(d);
  const e = examples();
  row(e.classes, 'CN-cls-052D').armament[0].v.name = '鷹撃-62（8 発）';
  expectError(e, '数を名前に書いている');
});

test('装備：同じ item で片方にだけ kind があるのは注意にしない（片方の出典だけが種類を書いた）', () => {
  const d = examples();
  const cs = row(d.classes, 'CN-cls-052D').armament.filter((x) => x.item === 'HHQ-9');
  cs[0].v.kind = 'anti_air';
  delete cs[1].v.kind;
  assert.ok(!warnsOf(d).some((m) => m.includes('種類（kind）が違う')));
});

test('7・8：data/ の 075 の WE の 30 mm の count は行の ×2 を両方の出典に共通と読んだと note に書く', () => {
  const we = cls(stage7(), '075').armament.find((x) => x.v.designation === 'H/PJ-14');
  assert.equal(we.v.count, 2);
  assert.ok(we.note.includes('行の ×2 を両方の出典に共通と読んだ'));
});

// ---- 段階 9：装備の表（武装・センサーの性能） ----

const eqRow = (d, id) => row(d.equipment, id);
const eqClaim = (d) => row(d.classes, 'CN-cls-052D').armament.find((x) => x.v.name === 'HHQ-9／9B');

test('装備：examples/ に装備の表があり、艦級の武装・搭載機器から参照している', () => {
  const d = examples();
  assert.ok(d.equipment.length >= 3);
  assert.deepEqual(eqClaim(d).equipment, ['CN-eq-HHQ-9', 'CN-eq-HHQ-9B']);
  assert.deepEqual(row(d.classes, 'CN-cls-052D').sensors.radar[0].equipment, ['CN-eq-346A']);
});

test('装備：ID に「/」や空白があると弾く（英数字と「-」だけ）', () => {
  for (const bad of ['CN-eq-H/PJ-26', 'CN-eq-HHQ 9', 'CN-eq-', 'CN-eq-HHQ--9']) {
    const d = examples();
    eqRow(d, 'CN-eq-726').id = bad;
    expectError(d, '形が違う');
  }
});

test('装備：ID の国と country が違うと弾く（国は開発・製造の国）', () => {
  const d = examples();
  eqRow(d, 'CN-eq-726').country = 'RU';
  expectError(d, 'ID の国（CN）が country（RU）と違う');
});

test('装備：種類（kind）が語彙の外だと弾く', () => {
  const d = examples();
  eqRow(d, 'CN-eq-726').kind[0].v = 'chaff';
  expectError(d, '形が違う');
});

test('装備：別名の種類が語彙の外だと弾く', () => {
  const d = examples();
  eqRow(d, 'CN-eq-HHQ-9').names[0].v.kind = 'nickname';
  expectError(d, '形が違う');
});

test('装備：variant_of は 1 段だけ（派生の派生を弾く）', () => {
  const d = examples();
  d.equipment.push({
    id: 'CN-eq-HHQ-9BX', country: 'CN', service: 'navy',
    kind: [{ v: 'sam', src: ['EX-1'], conf: 'low' }],
    variant_of: [{ v: 'CN-eq-HHQ-9B', src: ['EX-1'], conf: 'low' }],
    name_ja: [{ v: '架空', src: ['EX-1'], conf: 'low' }],
  });
  expectError(d, 'variant_of は派生でない元の装備を指す（1 段だけ）');
});

test('装備：variant_of が自分自身・無い装備・艦級を指すと弾く', () => {
  let d = examples();
  eqRow(d, 'CN-eq-HHQ-9B').variant_of[0].v = 'CN-eq-HHQ-9B';
  expectError(d, '自分自身を元の装備にしている');
  d = examples();
  eqRow(d, 'CN-eq-HHQ-9B').variant_of[0].v = 'CN-eq-HHQ-99';
  expectError(d, '参照の先が無い：CN-eq-HHQ-99');
  d = examples();
  eqRow(d, 'CN-eq-HHQ-9B').variant_of[0].v = 'CN-cls-052D';
  expectError(d, '形が違う');
});

test('装備：性能の値が負なら弾く（数・幅・射程の value）', () => {
  let d = examples();
  eqRow(d, 'CN-eq-HHQ-9').perf.speed_mach[0].v = -4;
  expectError(d, '性能の値が負（speed_mach）');
  d = examples();
  eqRow(d, 'CN-eq-HHQ-9').perf.range_km[1].v.value = { min: -90, max: 110 };
  expectError(d, '性能の値が負（range_km）');
  d = examples();
  eqRow(d, 'CN-eq-346A').perf.detection_range_km[0].v.value = -300;
  expectError(d, '性能の値が負（detection_range_km）');
});

test('装備：性能の幅 {min, max} の大小が逆なら弾く', () => {
  let d = examples();
  eqRow(d, 'CN-eq-346A').perf.freq_ghz[0].v = { min: 4, max: 2 };
  expectError(d, '幅の min（4）が max（2）より大きい');
  d = examples();
  eqRow(d, 'CN-eq-HHQ-9').perf.range_km[1].v.value = { min: 110, max: 90 };
  expectError(d, '幅の min（110）が max（90）より大きい');
});

test('装備：射程・探知距離は目標の前提（target）を値に持つ。無い・数だけ・空の前提は弾き、null（前提なし）は通す', () => {
  let d = examples();
  delete eqRow(d, 'CN-eq-346A').perf.detection_range_km[0].v.target;
  expectError(d, '形が違う');
  d = examples();
  eqRow(d, 'CN-eq-HHQ-9').perf.range_km[0].v = 100;
  expectError(d, '形が違う');
  d = examples();
  eqRow(d, 'CN-eq-346A').perf.detection_range_km[1].v.target = {};
  expectError(d, '形が違う');
  d = examples();
  eqRow(d, 'CN-eq-346A').perf.detection_range_km[1].v.target.rcs_m2 = 0;
  expectError(d, '目標の RCS が 0 以下');
  d = examples();
  assert.equal(eqRow(d, 'CN-eq-346A').perf.detection_range_km[0].v.target, null);
  expectNoError(d);
});

test('装備：性能の項目名は決まったもの（単位を名に入れる）。知らない項目を弾く', () => {
  const d = examples();
  eqRow(d, 'CN-eq-HHQ-9').perf.range = [{ v: { value: 100, target: null }, src: ['EX-1'], conf: 'low' }];
  expectError(d, '形が違う');
});

test('装備：帯域は NATO の帯（A〜M）か IEEE の帯かを持ち、記号が合わなければ弾く', () => {
  let d = examples();
  eqRow(d, 'CN-eq-346A').perf.band[0].v = { system: 'nato', band: 'S' };
  expectError(d, '帯域の記号が NATO の帯（A〜M）に無い：S');
  d = examples();
  eqRow(d, 'CN-eq-346A').perf.band[1].v = { system: 'ieee', band: 'E/F' };
  expectError(d, '帯域の記号が IEEE の帯に無い：E・F');
  d = examples();
  delete eqRow(d, 'CN-eq-346A').perf.band[0].v.system;
  expectError(d, '形が違う');
});

test('装備：配備の始まり（ioc）は日付の決まりに従う（ありえない日を弾く）', () => {
  const d = examples();
  eqRow(d, 'CN-eq-HHQ-9').perf.ioc[0].v = '2009-02-30';
  expectError(d, 'ありえない日付');
});

test('装備：艦級の claim の equipment の先が無いと弾く', () => {
  const d = examples();
  eqClaim(d).equipment = ['CN-eq-HHQ-99'];
  expectError(d, '装備の参照の先が無い：CN-eq-HHQ-99');
});

test('装備：参照の種類が claim の側と合わなければ弾く（武装 → レーダー、レーダー → ミサイル、電子戦 → レーダー）', () => {
  let d = examples();
  eqClaim(d).equipment = ['CN-eq-346A'];
  expectError(d, '装備の種類（radar_search）が claim の側（armament）と合わない');
  d = examples();
  row(d.classes, 'CN-cls-052D').sensors.radar[0].equipment = ['CN-eq-HHQ-9'];
  expectError(d, '装備の種類（sam）が claim の側（sensors.radar）と合わない');
  d = examples();
  row(d.classes, 'CN-cls-052D').sensors.ew[0].equipment = ['CN-eq-346A'];
  expectError(d, '装備の種類（radar_search）が claim の側（sensors.ew）と合わない');
  // ソナーの claim にレーダーは合わない
  d = examples();
  row(d.classes, 'CN-cls-052D').sensors.sonar = [{ v: { name: '架空のソナー' }, equipment: ['CN-eq-346A'], src: ['EX-1'], conf: 'low' }];
  expectError(d, '装備の種類（radar_search）が claim の側（sensors.sonar）と合わない');
});

test('装備：equipment は武装・搭載機器の claim でだけ使える（搭載機・搭載力では形が違う）。同じ ID の重なりも弾く', () => {
  let d = examples();
  row(d.classes, 'CN-cls-001').aircraft[0].equipment = ['CN-eq-726'];
  expectError(d, '形が違う');
  d = examples();
  eqClaim(d).equipment = ['CN-eq-HHQ-9', 'CN-eq-HHQ-9'];
  expectError(d, '形が違う');
});

test('装備：data/ に装備の表の ID が他の種類と重ならない（公開データとして通る）', () => {
  const d = fromData();
  const all = [...d.classes, ...d.ships, ...d.units, ...d.places, ...d.equipment].map((r) => r.id);
  assert.equal(new Set(all).size, all.length);
});

// ---- 段階 9：data/ ----

const eqData = () => loadData(join(ROOT, 'data')).data;
const perfCount = (rows) => rows.reduce((a, r) => a + Object.values(r.perf ?? {}).reduce((b, cs) => b + cs.length, 0), 0);
const refClaims = (data) => data.classes.flatMap((c) => [...(c.armament ?? []), ...Object.values(c.sensors ?? {}).flat()]).filter((x) => x.equipment);

test('9：data/ の装備の表は 527 行、性能の claim は 2965。参照を付けた艦級の claim は 1245（武装 665・搭載機器 580）', () => {
  const data = eqData();
  assert.equal(data.equipment.length, 527);
  assert.equal(perfCount(data.equipment), 2965);
  assert.equal(refClaims(data).length, 1245);
  assert.equal(data.classes.flatMap((c) => c.armament ?? []).filter((x) => x.equipment).length, 665);
});

test('9：data/ の装備の ID は <国>-eq-<型式> で、国は開発・製造の国', () => {
  const data = eqData();
  for (const e of data.equipment) assert.match(e.id, /^(AU|CN|DE|ES|FR|GB|IL|IT|JP|KP|KR|NL|NO|RU|SE|TW|US)-eq-[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/);
  for (const id of ['RU-eq-AK-130', 'RU-eq-3M-54E', 'RU-eq-3S90M', 'RU-eq-S-300FM', 'FR-eq-DUBV-23']) assert.ok(data.equipment.some((e) => e.id === id), id);
  // 派生は元の行を指し、元の行は派生でない
  const byId = new Map(data.equipment.map((e) => [e.id, e]));
  for (const e of data.equipment) for (const v of e.variant_of ?? []) assert.ok(!byId.get(v.v).variant_of, `${e.id} → ${v.v}`);
  assert.equal(byId.get('CN-eq-HHQ-9B').variant_of[0].v, 'CN-eq-HHQ-9');
  assert.equal(byId.get('CN-eq-346A').variant_of[0].v, 'CN-eq-346');
  assert.equal(byId.get('CN-eq-YJ-18A').variant_of[0].v, 'CN-eq-YJ-18');
});

test('9：data/ の海紅旗-9・海紅旗-16 の射程・射高は陸上型・輸出型・艦載型の別を role に持つ', () => {
  const data = eqData();
  for (const id of ['CN-eq-HHQ-9', 'CN-eq-HHQ-9B', 'CN-eq-HHQ-16']) {
    const p = data.equipment.find((e) => e.id === id).perf;
    for (const k of ['range_km', 'altitude_km', 'altitude_m']) {
      for (const x of p[k] ?? []) {
        // 艦載型の射程は、艦級の頁と日 WP の海紅旗-16 の頁の値だけ（role に「艦載型」と書く）
        assert.match(x.role ?? '', /陸上型|輸出型|艦載型/, `${id} ${k} ${JSON.stringify(x.v)}`);
        if (x.role?.includes('艦載型')) assert.ok(x.src.every((s) => ['WE-052B', 'WE-052C', 'WZ-052C', 'WJ-HQ16', 'WZ-054A'].includes(s)), id);
      }
    }
  }
});

test('9：data/ の射程・探知距離はどれも目標の前提（target）を持つ（前提の無い数字は null）', () => {
  const data = eqData();
  let withTarget = 0;
  for (const e of data.equipment) {
    for (const k of ['range_km', 'range_nmi', 'range_m', 'detection_range_km']) {
      for (const x of e.perf?.[k] ?? []) {
        assert.ok('target' in x.v, `${e.id} ${k}`);
        if (x.v.target) withTarget++;
      }
    }
  }
  assert.ok(withTarget > 10);
  const r517 = data.equipment.find((e) => e.id === 'CN-eq-517').perf.detection_range_km;
  assert.deepEqual(r517.map((x) => x.v.target), [{ rcs_m2: 4 }, { type: 'ステルス機', rcs_m2: 0.1 }, null]);
});

test('9：data/ の型として決まる弾数は装備の行に置く（730・1130・H/PJ-26・Shtil・AK-630）', () => {
  const data = eqData();
  const rounds = (id) => data.equipment.find((e) => e.id === id).perf.rounds.map((x) => [x.v, x.role]);
  assert.deepEqual(rounds('CN-eq-730'), [[1280, '弾倉 1']]);
  assert.deepEqual(rounds('CN-eq-1130'), [[2560, '弾倉 2（1,280 ×2）']]);
  assert.deepEqual(rounds('CN-eq-H-PJ-26'), [[150, '即用']]);
  assert.deepEqual(rounds('RU-eq-3S90M'), [[24, '単装発射機 1 基の弾庫']]);
  assert.deepEqual(rounds('RU-eq-AK-630'), [[2000, 'AK-630M'], [1000, 'AK-630M の予備']]);
});

test('9：data/ の疑わしい数字は low のまま note に疑いを書いて載せる（海紅旗-10 の重さ）。鷹撃-18 の弾頭の重さを弾の重さに入れない', () => {
  const data = eqData();
  const yj18 = data.equipment.find((e) => e.id === 'CN-eq-YJ-18').perf.mass_kg;
  // WZ-YJ18 の 300〜330 kg は「弹头量」（弾頭の重さ）の欄の値。弾の重さに入れない
  assert.deepEqual(yj18.map((x) => [x.v, x.src.join(), x.conf]), [[1579, 'WE-YJ18', 'medium']]);
  const wh = data.equipment.find((e) => e.id === 'CN-eq-YJ-18').perf.warhead_kg;
  assert.deepEqual(wh.filter((x) => x.src.includes('WZ-YJ18')).map((x) => [x.v, x.conf]), [[{ min: 300, max: 330 }, 'low']]);
  const hq10 = data.equipment.find((e) => e.id === 'CN-eq-HHQ-10').perf.mass_kg[0];
  assert.equal(hq10.conf, 'low');
  assert.ok(hq10.note.includes('軽すぎる'));
});

test('9：data/ の電子戦は名前と役目だけ（数の性能を持たない）', () => {
  const data = eqData();
  for (const e of data.equipment.filter((x) => ['ew', 'decoy'].includes(x.kind[0].v))) {
    assert.deepEqual(Object.keys(e.perf ?? {}).filter((k) => k !== 'function'), [], e.id);
  }
});

test('9：data/ の名前だけでは装備が決まらない claim には equipment を付けない', () => {
  const data = eqData();
  const NO = /^(324 mm|533 mm|魚雷|機雷|汎用 VLS|VLS|VLS 発射の対潜ミサイル|対艦ミサイル|巡航ミサイル|巡航・対艦・対潜ミサイル|30 mm 遠隔操作砲|37 mm|25 mm|H\/PJ-14 30 mm|長纓（対潜ミサイル）|弾道ミサイル発射筒（試験用）|X 帯 AESA（4 面）|S 帯 2 面回転 AESA|艦首|艦首ソナー|艦首（船体）ソナー|曳航|舷側|受動探知|可変深度・曳航ソナー|曳航・可変深度ソナー|光学（電子光学）射撃管制|344型（Mineral-ME）)$/;
  const hits = [];
  for (const c of data.classes) {
    for (const x of [...(c.armament ?? []), ...Object.values(c.sensors ?? {}).flat()]) {
      if (NO.test(x.v.name) && x.equipment) hits.push(`${c.id} ${x.v.name}`);
    }
  }
  assert.deepEqual(hits, []);
  // 型式（designation）で名指しのない 30 mm（053H3・037II）・H/PJ-14・H/PJ-15 も付けない
  const a = (k) => cls(data, k).armament;
  assert.ok(!a('053H3').find((x) => x.v.name === '30 mm').equipment);
  assert.ok(!a('075').find((x) => x.v.designation === 'H/PJ-14').equipment);
  assert.ok(!a('056').find((x) => x.v.designation === 'H/PJ-15').equipment);
});

test('9：data/ の「C-801／802」は 2 つの ID、「533 mm（魚-6・魚-10）」は魚-6 と魚-10 の ID を指す', () => {
  const data = eqData();
  assert.deepEqual(cls(data, '037IG').armament.find((x) => x.v.name === 'C-801／802').equipment, ['CN-eq-YJ-8', 'CN-eq-YJ-83']);
  assert.deepEqual(cls(data, '039A').armament.find((x) => x.v.name === '533 mm（魚-6・魚-10）').equipment, ['CN-eq-Yu-6', 'CN-eq-Yu-10']);
  assert.deepEqual(cls(data, '052D').sensors.radar.find((x) => x.v.name === '517B／518型 対空').equipment, ['CN-eq-517', 'CN-eq-518']);
});

test('9：data/ の時期の違い（054B の VLS、052D・054A の CIWS）は role で分け、割れにしない', () => {
  const data = eqData();
  const roles = (k, pred) => cls(data, k).armament.filter(pred).map((x) => x.role);
  assert.deepEqual(roles('054B', (x) => x.v.name === 'H/AKJ-16'), ['1・2 番艦', '3 番艦以降']);
  assert.deepEqual(roles('052D', (x) => x.v.name === '30 mm CIWS'), ['初期の艦', '11 番艦「太原」以降']);
  const ciws = cls(data, '054A').armament.filter((x) => x.v.section === '近接防御');
  assert.deepEqual(ciws.map((x) => [x.v.name, x.role, x.choice]), [['730型', '初期の艦', undefined], ['1130型', '後期の艦', undefined]]);
  const timed = (k) => cls(data, k).armament.filter((x) => x.v.name === 'H/AKJ-16' || x.v.section === '近接防御' && /730|1130/.test(`${x.v.name}${x.v.designation ?? ''}`));
  for (const k of ['054B', '052D', '054A']) {
    assert.ok(timed(k).length >= 2, k);
    assert.ok(claimGroups(timed(k), { list: true }).every((g) => !g.split), k);
  }
});

test('9：data/ の疑いの note（055 の鷹撃-21・20、093 の鷹撃-18A、091 の鷹撃-81、054A の 344型）。値は変えない', () => {
  const data = eqData();
  const note = (k, f, name) => (f === 'armament' ? cls(data, k).armament : cls(data, k).sensors[f]).find((x) => x.v.name === name);
  assert.ok(note('055', 'armament', '鷹撃-21').note.includes('同じ試射を 2 つに数えているおそれ'));
  assert.ok(note('055', 'armament', '鷹撃-20').note.includes('同じ試射を 2 つに数えているおそれ'));
  assert.ok(note('093', 'armament', '鷹撃-18A').note.includes('水上艦の VLS 用'));
  assert.ok(note('091', 'armament', '鷹撃-81').note.includes('空中発射型'));
  const r = note('054A', 'radar', '344型（Mineral-ME）');
  assert.ok(r.note.includes('366 型'));
  assert.equal(r.equipment, undefined);
});

test('9：data/ の取り直した WE から足した値は asof 2026-12-11 で、出典の note に取り直しを書く', () => {
  const data = eqData();
  const a = (k) => cls(data, k).armament;
  const got = [
    a('956E').find((x) => x.v.name === 'VLS（HHQ-16）'),
    a('053H3').find((x) => x.v.name === '3200型 対潜ロケット'),
    a('054').find((x) => x.v.name === '100 mm'),
    a('052').find((x) => x.v.name === '100 mm'),
    a('052').find((x) => x.v.name === '対潜ロケット'),
    cls(data, '051C').sensors.ew.find((x) => x.v.name === '946型デコイ'),
  ];
  assert.deepEqual(got.map((x) => x.asof), Array(6).fill('2026-12-11'));
  assert.equal(got[0].v.cells, 32);
  assert.equal(got[1].v.rounds, 36);
  assert.deepEqual([got[2].v.designation, got[3].v.designation, got[4].v.designation], ['210型', 'H/PJ-33B', 'FQF 2500']);
  for (const id of ['WE-956', 'WE-053H3', 'WE-054', 'WE-052', 'WE-051C']) {
    assert.ok(data.sources.find((s) => s.id === id).note.includes('2026-12-11 に取り直した'), id);
  }
});

test('9：data/ の装備の出典は利用条件を書く（CASI は非商用）。取れなかった資料は引いた側の note に「経由」と書く', () => {
  const data = eqData();
  const src = new Map(data.sources.map((s) => [s.id, s]));
  const used = new Set();
  JSON.stringify(data.equipment, (k, v) => { if (k === 'src') v.forEach((x) => used.add(x)); return v; });
  for (const id of used) assert.ok(src.get(id)?.license, `${id} に利用条件が無い`);
  assert.ok(src.get('CASI-RADAR').license.includes('非商用'));
  for (const id of ['USCC-YJ18', 'FAS-CMPR2024', 'WE-T346', 'APL-RADAR']) assert.ok(src.get(id).note.includes('経由'), id);
  assert.equal(src.get('WE-HQ9').revision, '1390450543');
});

// ---- 段階 9 の審査の直し ----

test('装備：variant_of の元と派生の種類（kind）が合わなければ弾く', () => {
  const d = examples();
  eqRow(d, 'CN-eq-HHQ-9B').kind[0].v = 'radar_search';
  expectError(d, '派生の種類（radar_search）が元の装備 CN-eq-HHQ-9 の種類（sam）と合わない');
});

test('装備：barrels・per_mount・tubes・tracks・rounds が整数でなければ弾く（幅の端も）', () => {
  for (const [id, key, v] of [['CN-eq-H-PJ-26', 'barrels', 1.5], ['CN-eq-H-PJ-26', 'rounds', { min: 100, max: 150.5 }], ['CN-eq-344', 'tracks', 2.2]]) {
    const d = examples();
    eqRow(d, id).perf[key][0].v = v;
    expectError(d, `性能の値が整数でない（${key}）`);
  }
  for (const key of ['per_mount', 'tubes']) {
    const d = examples();
    eqRow(d, 'CN-eq-H-PJ-26').perf[key] = [{ v: 6.5, src: ['EX-1'], conf: 'low' }];
    expectError(d, `性能の値が整数でない（${key}）`);
  }
});

test('装備：probability が 0〜1 の外なら弾く', () => {
  let d = examples();
  eqRow(d, 'CN-eq-H-PJ-26').perf.probability[0].v = 76;
  expectError(d, '確率が 0〜1 の外');
  d = examples();
  eqRow(d, 'CN-eq-H-PJ-26').perf.probability[0].v = -0.1;
  expectError(d, '性能の値が負（probability）');
});

test('装備：艦載型でない数字の札は「陸上型」「輸出型」「空中発射型」の形（「型」の無い語を弾く）', () => {
  for (const bad of ['輸出', 'HQ-16FE（輸出型・陸上）', 'YJ-83KH（空中発射）']) {
    const d = examples();
    eqRow(d, 'CN-eq-H-PJ-26').perf.range_km[0].role = bad;
    expectError(d, '艦載型でない数字の札は');
  }
  const d = examples();
  eqRow(d, 'CN-eq-H-PJ-26').perf.range_km[0].role = 'YJ-83KH（空中発射型）';
  expectNoError(d);
});

test('装備：組む射撃管制レーダー（fire_control_radar）は radar_fc の装備を指す（無い・別の種類・自分自身を弾く）', () => {
  let d = examples();
  eqRow(d, 'CN-eq-H-PJ-26').fire_control_radar[0].v = 'CN-eq-346A';
  expectError(d, '組む射撃管制レーダーの種類が radar_fc でない：CN-eq-346A');
  d = examples();
  eqRow(d, 'CN-eq-H-PJ-26').fire_control_radar[0].v = 'CN-eq-999';
  expectError(d, '参照の先が無い：CN-eq-999');
  d = examples();
  eqRow(d, 'CN-eq-344').fire_control_radar = [{ v: 'CN-eq-344', src: ['EX-1'], conf: 'low' }];
  expectError(d, '組む射撃管制レーダーが自分自身を指している');
});

test('装備：追尾の距離（tracking_range_km）も目標の前提を持つ', () => {
  const d = examples();
  eqRow(d, 'CN-eq-344').perf.tracking_range_km[0].v = 20;
  expectError(d, '形が違う');
});

test('9：data/ の陸上型・輸出型の頁（HQ-9・HQ-16・HQ-7・CJ-10）から取った値は、艦載型の note のあるもののほか札を持つ', () => {
  const data = eqData();
  const PAGES = { 'CN-eq-HHQ-9': ['WE-HQ9', 'WZ-HQ9'], 'CN-eq-HHQ-16': ['WE-HQ16'], 'CN-eq-HHQ-7': ['WE-HQ7'], 'CN-eq-CJ-10': ['WE-CJ10', 'WZ-CJ10'] };
  const miss = [];
  for (const [id, pages] of Object.entries(PAGES)) {
    for (const [k, cs] of Object.entries(data.equipment.find((e) => e.id === id).perf)) {
      for (const x of cs) {
        if (!x.src.every((s) => pages.includes(s)) || (x.note ?? '').includes('艦載型')) continue;
        if (!['陸上型', '輸出型', '空中発射型'].some((l) => (x.role ?? '').includes(l))) miss.push(`${id} ${k} ${JSON.stringify(x.v)}`);
      }
    }
  }
  assert.deepEqual(miss, []);
  const p = data.equipment.find((e) => e.id === 'CN-eq-HHQ-9').perf;
  assert.deepEqual(p.speed_mach.map((x) => x.role), ['陸上型', '陸上型', '艦載型']);
  assert.equal(data.equipment.find((e) => e.id === 'CN-eq-HHQ-9B').perf.speed_mach[0].role, 'HQ-9B（陸上型）');
});

test('9：data/ の空中発射型・輸出型の札（鷹撃-12 の 216 nmi、YJ-83KH、C-802 の配備）', () => {
  const data = eqData();
  const p = (id) => data.equipment.find((e) => e.id === id).perf;
  assert.equal(p('CN-eq-YJ-12').range_nmi.find((x) => x.v.value === 216).role, '空中発射型');
  assert.equal(p('CN-eq-YJ-83').range_km.find((x) => x.v.value === 230).role, 'YJ-83KH（空中発射型）');
  assert.equal(p('CN-eq-YJ-83').ioc.find((x) => x.v === '1992').role, 'C-802（輸出型）');
});

test('9：data/ の射撃管制レーダーの距離は装備の行に持ち、730 型・AK-130 から参照する（TR47C・MR-184）', () => {
  const data = eqData();
  const e = (id) => data.equipment.find((x) => x.id === id);
  assert.deepEqual(e('CN-eq-730').fire_control_radar.map((x) => x.v), ['CN-eq-TR47C']);
  assert.deepEqual(e('RU-eq-AK-130').fire_control_radar.map((x) => x.v), ['RU-eq-MR-184']);
  const tr = e('CN-eq-TR47C').perf.detection_range_km;
  assert.deepEqual(tr.map((x) => [x.v.value, x.v.target.rcs_m2, x.conf]), [[8, 0.1, 'low'], [15, 2, 'low'], [20, 10, 'low']]);
  assert.ok(tr.every((x) => x.note.includes('要出典')));
  const mr = e('RU-eq-MR-184').perf;
  assert.deepEqual([mr.detection_range_km[0].v, mr.tracking_range_km[0].v], [{ value: 75, target: null }, { value: 40, target: null }]);
});

test('9：data/ の SJD-9 は同じ系の数字を値にせず note に書く。37 mm 連装砲の ID は CN-eq-76-37mm。1130 型の H/PJ-14 は 081A・082II と結ばない', () => {
  const data = eqData();
  const e = (id) => data.equipment.find((x) => x.id === id);
  assert.equal(e('CN-eq-SJD-9').perf.detection_range_km, undefined);
  assert.ok(e('CN-eq-SJD-9').note.includes('ESS-2／ESS-1'));
  assert.equal(e('CN-eq-76'), undefined);
  assert.equal(e('CN-eq-H-PJ76F').variant_of[0].v, 'CN-eq-76-37mm');
  const hpj14 = e('CN-eq-1130').names.find((x) => x.v.name === 'H/PJ-14');
  assert.equal(hpj14.conf, 'low');
  assert.ok(hpj14.note.includes('081A・082II の H/PJ-14'));
  for (const k of ['081A', '082II']) assert.ok(cls(data, k).armament.every((x) => !x.equipment?.includes('CN-eq-1130')), k);
});

// ---- 参考写真（media.json） ----

const media = (d, id) => row(d.media, id);
const loadPublished = () => structuredClone(loadData(join(ROOT, 'data')).data);

test('写真：depicts の参照の先が無ければ弾く', () => {
  const d = examples();
  media(d, 'CN-img-cls-054A-1').depicts.push('CN-cls-999');
  expectError(d, '写っている物の参照の先が無い：CN-cls-999');
});

test('写真：depicts が艦級・装備・個艦でない行（部隊・場所）を指せば弾く（形の ID の頭で縛る）', () => {
  for (const id of [examples().units[0].id, examples().places[0].id]) {
    const d = examples();
    media(d, 'CN-img-cls-054A-1').depicts.push(id);
    expectError(d, '形が違う');
  }
});

test('写真：個艦を depicts に入れるなら、写真で読んだ艦番号（hull_numbers_read）が要る', () => {
  const d = examples();
  delete media(d, 'CN-img-cls-054A-1').hull_numbers_read;
  expectError(d, '写真で読んだ艦番号（hull_numbers_read）が無い');
});

test('写真：読んだ艦番号が ships.json のその艦の艦番号に無ければ弾く', () => {
  const d = examples();
  media(d, 'CN-img-cls-054A-1').hull_numbers_read[0].number = '861';
  expectError(d, '写真で読んだ艦番号 861 が CN-ship-539-wuhu の艦番号（539）に無い');
});

test('写真：艦番号を読んだ艦が depicts に無ければ弾く', () => {
  const d = examples();
  media(d, 'CN-img-eq-346A-1').hull_numbers_read = [{ ship: 'CN-ship-133', number: '133' }];
  expectError(d, '艦番号を読んだ艦 CN-ship-133 が depicts に無い');
});

test('写真：目で見ていない写真（visually_checked: false）に個艦を入れれば弾く', () => {
  const d = examples();
  const m = media(d, 'CN-img-cls-054A-1');
  m.visually_checked = false;
  m.conf = 'medium';
  expectError(d, '目で見ていない写真（visually_checked: false）に個艦を入れている');
});

test('写真：visually_checked が無い・真偽でなければ弾く', () => {
  const d = examples();
  delete media(d, 'CN-img-cls-054A-1').visually_checked;
  expectError(d, "形が違う：must have required property 'visually_checked'");
  const e = examples();
  media(e, 'CN-img-cls-054A-1').visually_checked = 'no';
  expectError(e, '形が違う');
});

test('写真：CC BY・BY-SA の credit に作者の名が無ければ弾く', () => {
  const d = examples();
  media(d, 'CN-img-cls-054A-1').credit = '写真：別の名 ／ CC BY-SA 4.0（Wikimedia Commons）';
  expectError(d, 'credit に作者の名（架空の作者）が無い');
});

test('写真：政府標準利用規約 2.0 の URL は条文の頁だけ', () => {
  const d = examples();
  const m = media(d, 'CN-img-cls-054A-1');
  m.license = { code: 'GSTOU-2.0', name: '政府標準利用規約（第2.0版）', url: 'https://www.kantei.go.jp/' };
  m.credit = '出典：架空の省ウェブサイト、政府標準利用規約（第2.0版）';
  expectError(d, '利用条件の URL が GSTOU-2.0 の条文と合わない');
});

test('写真：PDL1.0 の credit に出典名が無い・統幕の写真の出典名が違えば弾く', () => {
  const d = examples();
  const m = media(d, 'CN-img-eq-HHQ-9-1');
  m.credit = `出典：（${m.origin_url}）、PDL1.0（${m.license.url}）`;
  expectError(d, '（出典名を書く）');
  const e = examples();
  const n = media(e, 'CN-img-eq-HHQ-9-1');
  n.credit = `出典：防衛省ウェブサイト（${n.origin_url}）、PDL1.0（${n.license.url}）`;
  expectError(e, '統幕の写真の出典名は「防衛省統合幕僚監部ウェブサイト」にする');
});

test('写真：retrieved がありえない・未来の日付なら弾く', () => {
  const d = examples();
  media(d, 'CN-img-cls-054A-1').retrieved = '2027-01-01';
  expectError(d, '未来の日付：2027-01-01');
  const e = examples();
  media(e, 'CN-img-cls-054A-1').retrieved = '2026-02-30';
  expectError(e, 'ありえない日付：2026-02-30');
});

test('写真：depicts の個艦の艦級が、写真の艦級と合わなければ弾く', () => {
  const d = examples();
  media(d, 'CN-img-cls-054A-1').depicts = ['CN-cls-052D', 'CN-ship-539-wuhu'];
  expectError(d, '個艦 CN-ship-539-wuhu の艦級');
});

test('写真：ID が重なる・ID の国が country と違う・どの写っている物の国とも合わなければ弾く', () => {
  const d = examples();
  media(d, 'CN-img-eq-HHQ-9-1').id = 'CN-img-cls-054A-1';
  expectError(d, 'ID が重なる：CN-img-cls-054A-1');
  const e = examples();
  media(e, 'CN-img-eq-HHQ-9-1').country = 'RU';
  expectError(e, 'ID の国（CN）が country（RU）と違う');
  const f = examples();
  const m = media(f, 'CN-img-eq-HHQ-9-1');
  m.id = 'RU-img-eq-HHQ-9-1';
  m.country = 'RU';
  expectError(f, 'country（RU）が写っている物のどの国とも合わない');
});

test('写真：行は id と country だけを求め、service を持たせない（置けば弾く。country が無ければ弾く）', () => {
  const d = examples();
  media(d, 'CN-img-cls-054A-1').service = 'navy';
  expectError(d, '形が違う：must NOT have additional properties（service）');
  const e = examples();
  delete media(e, 'CN-img-cls-054A-1').country;
  expectError(e, "形が違う：must have required property 'country'");
});

test('写真：許可リストに無い利用条件を弾く（CC BY-NC・GFDL・OGL v2・台湾の條款など）', () => {
  for (const code of ['CC-BY-NC-4.0', 'GFDL', 'OGL-UK-2.0', 'GODL-India', 'Taiwan-OGDL-1.0', 'CC-BY-SA']) {
    const d = examples();
    media(d, 'CN-img-cls-054A-1').license.code = code;
    expectError(d, `許可リストに無い利用条件：${code}`);
  }
});

test('写真：許可リストの利用条件（PD・CC0・CC BY・CC BY-SA・PDL1.0・政府標準利用規約 2.0・OGL v3）を通す', () => {
  const cases = [
    ['CC0-1.0', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/', '写真：架空の作者 ／ CC0（Wikimedia Commons）'],
    ['CC-BY-4.0', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/', '写真：架空の作者 ／ CC BY 4.0（Wikimedia Commons）'],
    ['CC-BY-SA-3.0', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/', '写真：架空の作者 ／ CC BY-SA 3.0（Wikimedia Commons）'],
    ['GSTOU-2.0', '政府標準利用規約（第2.0版）', 'https://www.kantei.go.jp/jp/singi/it2/densi/kettei/gl2_betten_1.pdf', '出典：架空の省ウェブサイト、政府標準利用規約（第2.0版）'],
    ['OGL-UK-3.0', 'Open Government Licence v3.0', 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/', '写真：架空の作者 ／ Open Government Licence v3.0'],
  ];
  for (const [code, name, url, credit] of cases) {
    const d = examples();
    const m = media(d, 'CN-img-cls-054A-1');
    m.license = { code, name, url };
    m.credit = credit;
    expectNoError(d);
  }
});

test('写真：利用条件の URL が記号（版）と合わなければ弾く', () => {
  const d = examples();
  media(d, 'CN-img-cls-054A-1').license.url = 'https://creativecommons.org/licenses/by-sa/3.0/';
  expectError(d, '利用条件の URL が CC-BY-SA-4.0 の条文と合わない');
  const e = examples();
  media(e, 'CN-img-cls-054A-1').license.url = 'https://creativecommons.org/licenses/by-nc-sa/4.0/';
  expectError(e, '利用条件の URL が CC-BY-SA-4.0 の条文と合わない');
});

test('写真：BY-SA の版が名前・credit と合わなければ弾く', () => {
  const d = examples();
  media(d, 'CN-img-cls-054A-1').license.name = 'CC BY-SA 3.0';
  expectError(d, '利用条件の名前が記号の版と合わない');
  const e = examples();
  media(e, 'CN-img-cls-054A-1').credit = '写真：架空の作者 ／ CC BY-SA 4.0（元は CC BY-SA 3.0）';
  expectError(e, 'credit の利用条件の版が記号と合わない：CC BY-SA 3.0');
  const f = examples();
  media(f, 'CN-img-cls-054A-1').credit = '写真：架空の作者 ／ CC BY-SA（Wikimedia Commons）';
  expectError(f, 'credit に利用条件の名前（CC BY-SA 4.0）が無い');
});

test('写真：credit・作者・利用条件の URL・改変の条件が無ければ弾く', () => {
  for (const key of ['credit', 'author', 'modification', 'basis', 'conf']) {
    const d = examples();
    delete media(d, 'CN-img-cls-054A-1')[key];
    expectError(d, `形が違う：must have required property '${key}'`);
  }
  const d = examples();
  delete media(d, 'CN-img-cls-054A-1').license.url;
  expectError(d, "形が違う：must have required property 'url'");
  const e = examples();
  media(e, 'CN-img-cls-054A-1').credit = '';
  expectError(e, '形が違う');
});

test('写真：PDL1.0 は元の URL を持ち、credit を「出典：…（元の URL）、PDL1.0（規約の URL）」の形にする', () => {
  const d = examples();
  delete media(d, 'CN-img-eq-HHQ-9-1').origin_url;
  expectError(d, 'PDL1.0 の写真に元の出典の URL（origin_url）が無い');
  const e = examples();
  media(e, 'CN-img-eq-HHQ-9-1').credit = '写真：防衛省統合幕僚監部 ／ PDL1.0';
  expectError(e, 'PDL1.0 の credit は');
});

test('写真：台湾の政府資料開放授權條款は、元の URL と「出典：機関（年）「題」（元の URL）、条款の名（条款の URL）」の credit を求める', () => {
  const page = 'https://www.example.org/ct?xItem=1';
  const make = () => {
    const d = examples();
    const m = media(d, 'CN-img-cls-054A-1');
    Object.assign(m, { author: '架空の署', origin_url: page, license: { code: 'OGDL-TW-1.0', name: '政府資料開放授權條款－第1版（台湾）', url: 'https://data.gov.tw/license' },
      credit: `出典：架空の署（2026）「架空の題」（${page}）、政府資料開放授權條款－第1版（https://data.gov.tw/license）` });
    return [d, m];
  };
  expectNoError(make()[0]);
  const [a, am] = make();
  delete am.origin_url;
  expectError(a, '政府資料開放授權條款の写真に元の出典の URL（origin_url）が無い');
  for (const credit of [`出典：架空の署「架空の題」（${page}）、政府資料開放授權條款－第1版（https://data.gov.tw/license）`, '写真：架空の署 ／ 政府資料開放授權條款－第1版', `出典：別の署（2026）「架空の題」（${page}）、政府資料開放授權條款－第1版（https://data.gov.tw/license）`]) {
    const [b, bm] = make();
    bm.credit = credit;
    expectError(b, '政府資料開放授權條款の credit は');
  }
  const [c, cm] = make();
  cm.license.url = 'https://data.gov.tw/';
  expectError(c, '利用条件の URL が OGDL-TW-1.0 の条文と合わない');
});

test('写真：PDF の中の写真（pdf_image）の見本は通り、image_url も pdf_image も無い行は弾く', () => {
  const d = examples();
  const m = media(d, 'CN-img-cls-092-1');
  assert.ok(m.pdf_image && m.image_url === undefined && m.commons_file === undefined);
  expectNoError(d);
  delete media(d, 'CN-img-eq-HHQ-9-1').image_url;
  expectError(d, '画像の URL（image_url）も PDF の中の画像（pdf_image）も無い');
});

test('写真：PDF の中の写真に image_url・Commons の名を置く、頁・番号・発表の日・大きさが無ければ弾く', () => {
  const a = examples();
  media(a, 'CN-img-cls-092-1').image_url = 'https://www.example.org/press/a.jpg';
  expectError(a, 'PDF の中の写真（pdf_image）に画像の URL（image_url）を置いている');
  const b = examples();
  media(b, 'CN-img-cls-092-1').commons_file = 'A.jpg';
  expectError(b, 'PDF の中の写真（pdf_image）に Commons のファイル名を置いている');
  for (const key of ['page', 'index', 'released']) {
    const c = examples();
    delete media(c, 'CN-img-cls-092-1').pdf_image[key];
    expectError(c, `形が違う：must have required property '${key}'`);
  }
  for (const key of ['width', 'height', 'origin_url']) {
    const c = examples();
    delete media(c, 'CN-img-cls-092-1')[key];
    expectError(c, `when property pdf_image is present（${key}）`);
  }
  const e = examples();
  media(e, 'CN-img-cls-092-1').pdf_image.index = 0;
  expectError(e, '形が違う：must be >= 1');
  const f = examples();
  media(f, 'CN-img-cls-092-1').pdf_image.sha = 'x';
  expectError(f, '形が違う：must NOT have additional properties');
});

test('写真：PDF の中の写真は統幕の発表の PDF（PDL1.0・作者は統幕・頁は PDF と同じ）だけ', () => {
  const a = examples();
  const m = media(a, 'CN-img-cls-092-1');
  m.origin_url = 'https://www.example.org/press/p20261201_01.html';
  m.page_url = m.origin_url;
  m.credit = `出典：防衛省統合幕僚監部ウェブサイト（${m.origin_url}）、PDL1.0（${m.license.url}）`;
  expectError(a, 'PDF の中の写真の元の URL が統幕の発表の PDF');
  const b = examples();
  media(b, 'CN-img-cls-092-1').page_url = 'https://www.example.org/press/index.html';
  expectError(b, 'PDF の中の写真の頁（page_url）は発表の PDF（origin_url）と同じにする');
  const c = examples();
  const n = media(c, 'CN-img-cls-092-1');
  n.author = '架空の作者';
  expectError(c, 'PDF の中の写真の作者は「防衛省統合幕僚監部」にする');
  const e = examples();
  const o = media(e, 'CN-img-cls-092-1');
  o.license = { code: 'CC0-1.0', name: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' };
  o.credit = '写真：防衛省統合幕僚監部、CC0';
  expectError(e, 'PDF の中の写真の利用条件は PDL-1.0 にする');
  // 公開データでは見本の URL も、統幕でない先の PDF も弾く。統幕の PDF は通る
  const f = examples();
  const q = media(f, 'CN-img-cls-092-1');
  for (const [url, ok] of [['https://www.mod.go.jp/js/pdf/2026/p20261201_01.pdf', true], ['https://www.mod.go.jp/msdf/a/p20261201_01.pdf', false], ['http://www.mod.go.jp/js/pdf/2026/p20261201_01.pdf', false], ['https://www.mod.go.jp.example.net/js/p20261201_01.pdf', false],
    // 道筋をさかのぼる書き方（本省の /j/press/ などへ行く）は弾く
    ['https://www.mod.go.jp/js/../j/press/p20261201_01.pdf', false], ['https://www.mod.go.jp/js/pdf/../../j/p20261201_01.pdf', false], ['https://www.mod.go.jp/js//pdf/p20261201_01.pdf', false],
    ['https://www.mod.go.jp/js/./pdf/p20261201_01.pdf', false], ['https://www.mod.go.jp/js/%2e%2e/j/p20261201_01.pdf', false], ['https://www.mod.go.jp/js/..%2fj/p20261201_01.pdf', false],
    ['https://www.mod.go.jp//js/pdf/p20261201_01.pdf', false], ['https://www.mod.go.jp/js/pdf/2026/p20261201_01.v2.pdf', true]]) {
    q.origin_url = url;
    q.page_url = url;
    q.credit = `出典：防衛省統合幕僚監部ウェブサイト（${url}）、PDL1.0（${q.license.url}）`;
    const errs = check(f, { publish: true }).errors.filter((x) => x.message.includes('PDF の中の写真の元の URL'));
    assert.equal(errs.length === 0, ok, url);
  }
});

test('写真：PDF の中の写真の発表の日（ありえない日・未来・PDF の名と違う・撮影日より前）を弾く', () => {
  const a = examples();
  media(a, 'CN-img-cls-092-1').pdf_image.released = '2026-02-30';
  expectError(a, 'ありえない日付：2026-02-30');
  const b = examples();
  media(b, 'CN-img-cls-092-1').pdf_image.released = '2026-12-02';
  expectError(b, '発表の日（2026-12-02）が PDF の名の日付（2026-12-01）と合わない');
  const c = examples();
  media(c, 'CN-img-cls-092-1').date = '2026-12-02';
  expectError(c, '撮影日（2026-12-02）が発表の日（2026-12-01）より後');
  const d = examples();
  expectError(d, '発表の日が未来：2026-12-01', { today: '2026-11-30' });
});

test('写真：PDF の中の写真の切り出しが画像をはみ出す・全体と同じなら弾く。同じ画像・同じ切り出しの 2 行も弾く', () => {
  const a = examples();
  media(a, 'CN-img-cls-092-1').pdf_image.crop = { x: 400, y: 0, w: 600, h: 300 };
  expectError(a, '切り出す範囲が画像（900×300）をはみ出す');
  const b = examples();
  media(b, 'CN-img-cls-092-1').pdf_image.crop = { x: 0, y: 0, w: 900, h: 300 };
  expectError(b, '切り出す範囲が画像の全体');
  const c = examples();
  const copy = structuredClone(media(c, 'CN-img-cls-092-1'));
  copy.id = 'CN-img-cls-092-2';
  c.media.push(copy);
  expectError(c, '同じ写真の行が重なる：https://www.example.org/press/p20261201_01.pdf の 2 頁 3 番');
  // 同じ PDF の別の画像・同じ画像の別の切り出しは別の写真（頁の重なりにしない）
  copy.pdf_image.index = 4;
  expectNoError(c);
  copy.pdf_image.index = 3;
  copy.pdf_image.crop = { x: 0, y: 0, w: 300, h: 300 };
  expectNoError(c);
});

test('写真：PD-self の利用条件の URL は写真の頁', () => {
  const d = examples();
  const m = media(d, 'CN-img-eq-346A-1');
  m.license = { code: 'PD-self', name: 'パブリックドメイン（作者が PD として公開）', url: 'https://commons.wikimedia.org/wiki/File:Other.jpg' };
  expectError(d, 'PD-self の利用条件の URL は');
  m.license.url = m.page_url;
  expectNoError(d);
});

test('写真：Commons の頁・画像の URL がファイル名と合わなければ弾く', () => {
  const d = examples();
  media(d, 'CN-img-cls-054A-1').page_url = 'https://commons.wikimedia.org/wiki/File:Example_frigate_540_(fictional).jpg';
  expectError(d, 'Commons の頁の URL がファイル名と合わない');
  const e = examples();
  media(e, 'CN-img-cls-054A-1').image_url = 'https://upload.wikimedia.org/wikipedia/commons/0/00/Other.jpg';
  expectError(e, 'Commons の画像の URL がファイル名と合わない');
});

test('写真：同じ写真を 2 行にすれば弾く（1 行にまとめて depicts に並べる）', () => {
  const d = examples();
  const copy = structuredClone(media(d, 'CN-img-cls-054A-1'));
  copy.id = 'CN-img-cls-054A-2';
  d.media.push(copy);
  expectError(d, '同じ写真の行が重なる');
});

test('写真：撮影日がありえない・未来なら弾く', () => {
  const d = examples();
  media(d, 'CN-img-cls-054A-1').date = '2019-02-30';
  expectError(d, 'ありえない日付：2019-02-30');
  const e = examples();
  media(e, 'CN-img-cls-054A-1').date = '2027-01';
  expectError(e, '撮影日が未来');
  const f = examples();
  media(f, 'CN-img-cls-054A-1').date = '1994/05/01';
  expectError(f, '形が違う');
});

test('写真：目視は未確認の写真を high にすれば弾く', () => {
  const d = examples();
  media(d, 'CN-img-eq-HHQ-9-1').conf = 'high';
  expectError(d, '目視は未確認（visually_checked: false）の写真を high にしている');
});

test('写真：透かしのある写真は改変の条件に透かしを書く', () => {
  const d = examples();
  media(d, 'CN-img-cls-054A-1').note = '画像に撮影者の透かしがある';
  expectError(d, '透かしのある写真の改変の条件に');
});

test('写真：公開データに見本の ID・URL があれば弾く', () => {
  const d = loadPublished();
  d.media.push(structuredClone(examples().media.find((m) => m.id === 'CN-img-eq-HHQ-9-1')));
  d.media.at(-1).id = 'CN-img-example-1';
  expectError(d, '公開データに見本の ID がある', { publish: true });
  expectError(d, '公開データに見本の URL がある', { publish: true });
});

test('10：data/ の中国の写真とロシアの装備の写真は 147 枚で、艦級 63・装備 39 に付く（2026-12-22 に統幕の PDF の写真 3 枚と、探して見つかった 15 枚、2026-12-24 に海警の写真 7 枚、2026-12-25 に海巡31 の写真 1 枚と、海警・公船・補助艦の写真 14 枚を足した）', () => {
  const all = loadPublished();
  const d = { ...all, media: all.media.filter((m) => (m.country === 'CN' && !m.id.startsWith('CN-img-ac-')) || m.id.startsWith('RU-img-eq-')) };
  assert.equal(d.media.length, 147);
  const kindOf = (id) => id.split('-')[1];
  const cls = new Set(d.media.flatMap((m) => m.depicts.filter((x) => kindOf(x) === 'cls')));
  const eq = new Set(d.media.flatMap((m) => m.depicts.filter((x) => kindOf(x) === 'eq')));
  assert.equal(cls.size, 63);
  assert.equal(eq.size, 39);
});

test('各国の艦級の写真（2026-12-12）：日本・米国・韓国・台湾・ロシア・北朝鮮の写真はどれも目視済みで、国ごとの艦級に付く', () => {
  const d = loadPublished();
  const want = { JP: 42, US: 22, KR: 26, TW: 22, RU: 26, KP: 11 };
  for (const [country, n] of Object.entries(want)) {
    const rows = d.media.filter((m) => m.country === country && m.id.startsWith(`${country}-img-cls-`));
    for (const m of rows) assert.equal(m.visually_checked, true, m.id);
    const cls = new Set(rows.flatMap((m) => m.depicts.filter((x) => x.startsWith(`${country}-cls-`))));
    assert.equal(cls.size, n, country);
  }
});

test('統幕の写真の出典は、いまの置き場の PDF を指す（古い置き場 /js/Press/ は 404 になる。2026-12-22 に 40 行を直した）', () => {
  const rows = loadPublished().media.filter((m) => m.author === '防衛省統合幕僚監部');
  assert.ok(rows.length >= 60);
  for (const m of rows) {
    assert.match(m.origin_url, /^https:\/\/www\.mod\.go\.jp\/js\/pdf\/\d{4}\/p\d{8}[^/]*\.pdf$/, m.id);
    assert.ok(m.credit.includes(m.origin_url), m.id);
  }
});

test('data/ の PDF の中の写真（pdf_image）は統幕の発表の PDF を指し、発表の日・画像の大きさを持つ', () => {
  const rows = loadPublished().media.filter((m) => m.pdf_image);
  assert.ok(rows.length >= 3);
  assert.ok(rows.some((m) => m.pdf_image.crop), '切り出した写真が無い');
  for (const m of rows) {
    assert.ok(isMediaPdfUrl(m.origin_url), m.id);
    assert.equal(m.page_url, m.origin_url, m.id);
    assert.equal(m.author, '防衛省統合幕僚監部', m.id);
    assert.equal(m.credit, `出典：防衛省統合幕僚監部ウェブサイト（${m.origin_url}）、PDL1.0（${m.license.url}）`, m.id);
    assert.ok(m.width > 0 && m.height > 0 && m.pdf_image.released <= m.retrieved, m.id);
    assert.equal(m.visually_checked, true, m.id);
  }
});

test('10：data/ の写真は迷ったもの（使わない写真）を含まない', () => {
  const d = loadPublished();
  const files = new Set(d.media.map((m) => m.commons_file));
  // 076 型の 2 枚（LHD Sichuan.jpg・Sichuanfirsttrial.jpg）は中国新聞社の動画の 1 こまで、利用条件と撮影元を確かめられない
  for (const f of ['LHD Sichuan.jpg', 'Sichuanfirsttrial.jpg', 'YJ-12 cropped.jpg', 'HQ-10 PLANS Suqian.jpg', 'PLANS Liaoning (CV-16) 20210404.jpg',
    'People\'s Liberation Army Navy warship 793.jpg', 'PLANS Changbai Mountain (LPD-989) 20150826 2.jpg', 'Type 364 radar.jpg']) {
    assert.ok(!files.has(f), f);
  }
});

test('10：data/ の目視は未確認の 20 枚は visually_checked: false で high でなく、個艦を入れず note に残す。HHQ-9 の陸上型は low', () => {
  const d = loadPublished();
  const unseen = d.media.filter((m) => !m.visually_checked);
  assert.equal(unseen.length, 20);
  assert.deepEqual(unseen, d.media.filter((m) => m.basis.includes('目視は未確認')));
  for (const m of unseen) {
    assert.notEqual(m.conf, 'high', m.id);
    assert.ok(!m.depicts.some((x) => x.includes('-ship-')), m.id);
    assert.ok(m.note?.includes('目視は未確認'), m.id);
  }
  const hq9 = media(d, 'CN-img-eq-HHQ-9-1');
  assert.equal(hq9.conf, 'low');
  assert.ok(hq9.note.includes('陸上型'));
});

test('10：data/ の食い違い 2 件（360 型の三明（523）、MR-750 の Fregat-MA）は個艦・装備を決めず note に書く', () => {
  const d = loadPublished();
  const t360 = d.media.find((m) => m.commons_file === 'Type 360 radar.jpg');
  assert.deepEqual(t360.depicts, ['CN-eq-360']);
  assert.ok(t360.note.includes('食い違い') && t360.note.includes('523'));
  for (const m of d.media.filter((x) => x.depicts.includes('RU-eq-MR-750'))) {
    assert.deepEqual(m.depicts, ['RU-eq-MR-750']);
    assert.ok(m.note.includes('食い違い') && m.note.includes('Fregat-MA'), m.id);
  }
});

test('10：data/ の統幕の写真は「出典：防衛省統合幕僚監部ウェブサイト（元の URL）、PDL1.0（規約の URL）」', () => {
  const d = loadPublished();
  const js = d.media.filter((m) => m.author === '防衛省統合幕僚監部');
  assert.ok(js.length > 0);
  for (const m of js) {
    assert.equal(m.license.code, 'PDL-1.0', m.id);
    assert.equal(m.credit, `出典：防衛省統合幕僚監部ウェブサイト（${m.origin_url}）、PDL1.0（${m.license.url}）`, m.id);
  }
});

test('10：data/ の透かしのある写真（3M-54E の Kuzmin）は改変の条件に透かしを消さないことを書く', () => {
  const d = loadPublished();
  const m = d.media.find((x) => x.author === 'Vitaly V. Kuzmin');
  assert.ok(m.modification.includes('透かし'));
});

test('10：data/ の個艦は、写真で読んだ艦番号のある 63 枚だけ（審査で外した 8 枚を含め、根拠の書けない個艦を外した）', () => {
  const all = loadPublished();
  const d = { ...all, media: all.media.filter((m) => m.country === 'CN' || m.id.startsWith('RU-img-eq-')) };
  assert.equal(d.media.filter((m) => m.depicts.some((x) => x.includes('-ship-'))).length, 63);
  for (const id of ['CN-img-cls-925-1', 'CN-img-cls-901-2', 'CN-img-cls-956E-1', 'CN-img-cls-002-2',
    'CN-img-eq-H-PJ-33-1', 'CN-img-eq-1130-1', 'CN-img-eq-1130-2', 'CN-img-eq-HHQ-7-2']) {
    const m = media(d, id);
    assert.ok(!m.depicts.some((x) => x.includes('-ship-')), id);
    assert.ok(m.note.includes('depicts に入れない'), id);
  }
});

test('10：data/ の根拠は「同上」に頼らず書き出す', () => {
  const d = loadPublished();
  for (const m of d.media) assert.ok(!m.basis.includes('同上'), m.id);
});

test('10：data/ の 926 型の写真は番号・艦名の割れを書いて medium、Fregat の 1988 年の写真は年だけ、AK-176 は権利の弱い写真（Hiddensee AK-176 gun.jpg）を入れない', () => {
  const d = loadPublished();
  const m926 = media(d, 'CN-img-cls-926-1');
  assert.equal(m926.conf, 'medium');
  assert.ok(m926.basis.includes('割れる') && !m926.basis.includes('改番'));
  assert.equal(media(d, 'RU-img-eq-Fregat-2').date, '1988');
  assert.ok(!d.media.some((m) => m.commons_file === 'Hiddensee AK-176 gun.jpg'));
  for (const m of d.media.filter((x) => x.depicts.includes('RU-eq-AK-176'))) assert.equal(m.license.code.startsWith('CC-BY-SA'), true, m.id);
});

test('装備の写真（2026-12-17）：足した 11 枚はどれも目視済みで、輸出先・陸上型・展示の写真は note に書いて確度を下げる', () => {
  const d = loadPublished();
  const ids = ['CN-img-eq-726-1', 'CN-img-eq-726-2', 'CN-img-eq-730-1', 'CN-img-eq-87-1', 'CN-img-eq-HHQ-9B-1',
    'CN-img-eq-YJ-12-1', 'CN-img-eq-YJ-83-1', 'CN-img-eq-YJ-83-2', 'CN-img-eq-YJ-8-1', 'CN-img-eq-Yu-7-1', 'RU-img-eq-MR-184-1'];
  for (const id of ids) assert.equal(media(d, id).visually_checked, true, id);
  for (const id of ['CN-img-eq-HHQ-9B-1', 'CN-img-eq-YJ-12-1', 'CN-img-eq-YJ-8-1', 'CN-img-eq-Yu-7-1']) {
    assert.equal(media(d, id).conf, 'low', id);
    assert.ok(media(d, id).note, id);
  }
  for (const id of ['CN-img-eq-H-PJ-87-1', 'CN-img-eq-YJ-17-1', 'CN-img-eq-346-1']) assert.ok(!d.media.some((m) => m.id === id), `${id} は権利が確かめられず外した`);
  assert.ok(media(d, 'CN-img-eq-HHQ-16-1').depicts.includes('CN-eq-H-AKJ-16'));
});

test('探して見つかった写真（2026-12-22）：15 枚はどれも目視済みで、艦級 3・装備 8 に付く。別の艦・陸上型・原型は low、権利の根拠の弱い所は note に書く', () => {
  const d = loadPublished();
  const ids = ['CN-img-cls-kilo-1', 'CN-img-cls-kilo-2', 'CN-img-cls-073A-1', 'CN-img-cls-908-1',
    'CN-img-eq-FQF-2500-1', 'CN-img-eq-FQF-2500-2', 'CN-img-eq-76-37mm-1', 'CN-img-eq-76-37mm-2', 'CN-img-eq-3200-1',
    'CN-img-eq-H-PJ-45-1', 'CN-img-eq-H-PJ-45-2', 'CN-img-eq-346A-1', 'RU-img-eq-AK-176-1', 'CN-img-eq-CJ-10-1', 'RU-img-eq-Mineral-ME-1'];
  for (const id of ids) assert.equal(media(d, id).visually_checked, true, id);
  const rows = ids.map((id) => media(d, id));
  const of = (kind) => new Set(rows.flatMap((m) => m.depicts.filter((x) => x.split('-')[1] === kind)));
  assert.deepEqual([...of('cls')].sort(), ['CN-cls-073A', 'CN-cls-908', 'CN-cls-kilo']);
  assert.equal(of('eq').size, 8);
  // 個艦は艦番号を読めた 3 枚だけ
  assert.deepEqual(rows.filter((m) => m.depicts.some((x) => x.includes('-ship-'))).map((m) => m.id),
    ['CN-img-cls-073A-1', 'CN-img-eq-FQF-2500-2', 'CN-img-eq-3200-1']);
  for (const id of ['CN-img-eq-CJ-10-1', 'RU-img-eq-Mineral-ME-1']) {
    assert.equal(media(d, id).conf, 'low', id);
    assert.ok(media(d, id).note, id);
  }
  // 米軍の写真は撮影者の名が author にある
  for (const m of rows.filter((x) => x.license.code === 'PD-USGov')) assert.match(m.author, /Miller|Rush|Kane/, m.id);
  // 入れないと決めた行（模型・他国の同型艦・利用条件を確かめられない動画の 1 こま）が無い
  for (const id of ['CN-img-cls-092-1', 'CN-img-cls-037IS-1', 'CN-img-cls-076-1', 'CN-img-cls-076-2']) assert.ok(!d.media.some((m) => m.id === id), id);
});

// ---- 段階 13a：名前の読み ----

const dataNow = () => structuredClone(loadData(join(ROOT, 'data')).data);
const shipOf = (d, id) => row(d.ships, id);
const clsOf = (d, id) => row(d.classes, id);

test('読み：ピンインを規則でカタカナに写す（無気音は濁音、単母音は長音、人名は中黒、数字はそのまま）', () => {
  for (const [py, kana] of [
    ['Liáoníng', 'リャオニン'], ['Shāndōng', 'シャンドン'], ['Fújiàn', 'フージエン'], ['Nánchāng', 'ナンチャン'],
    ['Qīngdǎo', 'チンダオ'], ["Hā'ěrbīn", 'ハーアルビン'], ['Huáiběi', 'ホアイベイ'], ['Huáng Wěilù', 'ホアン・ウェイルー'],
    ['Qián Xuésēn', 'チエン・シュエセン'], ['Chángzhēng 9 Hào', 'チャンジョン9ハオ'], ['Yú', 'ユー'], ['Zīgòng', 'ズーゴン'],
    ['Tiānjīn', 'ティエンジン'], ['Dūjiāngyàn', 'ドゥージャンイエン'], ['Lǚshùn', 'リューシュン'], ["Hǎi'ōu", 'ハイオウ'],
  ]) assert.equal(pinyinToKana(py), kana, py);
});

test('読み：ピンインとして分けられない綴りは null（アポストロフィの無い母音始まり・1 音節に声調 2 つ・無い音節）', () => {
  for (const bad of ['Hāěrbīn', 'Liáoníńg', 'Qxing', 'Abc def', "Qīng'dǎo"]) assert.equal(splitPinyin(bad), null, bad);
  assert.equal(syllableCount('Chángzhēng 12 Hào'), 3);
  assert.equal(hanziCount('長征12号'), 3);
});

test('data/：艦名のある艦はどれも読みとピンインを持ち、運営の転写は規則どおり', () => {
  const d = dataNow();
  const { warnings } = check(d);
  assert.ok(!warnings.some((w) => /name_ja_kana が無い|name_pinyin が無い/.test(w.message)));
  // 読みの規則はいまは中国の艦名だけ（台湾・韓国・北朝鮮の漢字の艦名の読みは後で足す）
  for (const s of d.ships.filter((x) => x.name_ja && x.country === 'CN')) {
    assert.equal(s.name_ja_kana.length, s.name_ja.length, s.id);
    assert.equal(s.name_pinyin.length, s.name_ja.length, s.id);
  }
  // 慣用の読み（チンタオ・ハルビン・アモイ）と、規則の形の注
  const qd = shipOf(d, 'CN-ship-113').name_ja_kana[0];
  assert.equal(qd.v, 'チンタオ');
  assert.match(qd.note, /^慣用.*「チンダオ」/);
  assert.equal(shipOf(d, 'CN-ship-112').name_ja_kana[0].v, 'ハルビン');
  assert.equal(shipOf(d, 'CN-ship-154').name_ja_kana[0].v, 'アモイ');
  assert.equal(shipOf(d, 'CN-ship-101').name_ja_kana[0].v, 'ナンチャン');
});

test('data/：962 の艦名は「瀘沽湖」（「濾」の取り違えを直した）', () => {
  const s = shipOf(dataNow(), 'CN-ship-962');
  assert.equal(s.name_ja[0].v, '瀘沽湖');
  assert.equal(s.name_pinyin[0].v, 'Lúgūhú');
});

test('data/：艦級の NATO 名のカタカナ（統幕・白書を先頭に。割れは両方）', () => {
  const d = dataNow();
  assert.equal(clsOf(d, 'CN-cls-055').name_nato_ja[0].v, 'レンハイ');
  assert.ok(clsOf(d, 'CN-cls-055').name_nato_ja[0].src.includes('JS-20261124'));
  assert.deepEqual(clsOf(d, 'CN-cls-956EM').name_nato_ja.map((c) => c.v), ['ソブレメンヌイⅡ', 'ソブレメンヌイ']);
  assert.deepEqual(clsOf(d, 'CN-cls-054').name_nato_ja.map((c) => c.v), ['ジャンカイⅠ', 'ジャンカイI']);
  assert.deepEqual(clsOf(d, 'CN-cls-072A').name_nato_ja.map((c) => c.v), ['ユーチンⅡ', 'ユーティンⅡ']);
  assert.deepEqual(clsOf(d, 'CN-cls-072III').name_nato_ja.map((c) => c.v), ['ユーチンⅠ', 'ユーティンⅠ']);
  assert.deepEqual(clsOf(d, 'CN-cls-908').name_nato_ja.map((c) => c.v), ['フースー', 'フス']);
  // 平成30年版白書（控えで確かめた）だけに拠る 051 は medium
  assert.equal(clsOf(d, 'CN-cls-051').name_nato_ja[0].conf, 'medium');
  assert.deepEqual(clsOf(d, 'CN-cls-051').name_nato_ja[0].src, ['MOD-WP2018']);
  // name_nato の無かった 4 艦級に足した
  for (const id of ['CN-cls-001', 'CN-cls-002', 'CN-cls-051', 'CN-cls-053H2G']) assert.ok(clsOf(d, id).name_nato, id);
  // 運営の転写（OPS-KANA）だけの claim は high にしない
  for (const c of d.classes) for (const k of c.name_nato_ja ?? []) if (k.src.every((x) => x === 'OPS-KANA')) assert.notEqual(k.conf, 'high', c.id);
});

test('data/：艦種。055 は DDG を主にし米国防総省の CG を role で並べる。926・927（Dakai）は統幕の ASR を並べる', () => {
  const d = dataNow();
  const t = clsOf(d, 'CN-cls-055').type;
  assert.equal(t[0].v, 'DDG');
  assert.ok(t.some((c) => c.v === 'CG' && c.role === '米国防総省の分類'));
  assert.ok(t.filter((c) => !c.role).every((c) => c.v === 'DDG'));
  for (const id of ['CN-cls-926', 'CN-cls-927-dakai']) {
    const ty = clsOf(d, id).type;
    assert.equal(ty[0].v, 'AS', id);
    assert.ok(ty.some((c) => c.v === 'ASR' && c.role === '統幕の分類'), id);
  }
  assert.ok(!clsOf(d, 'CN-cls-056').type[0].note.includes('導弾護衛艦'));
});

test('data/：装備の中国名の読み（鷹撃＝インジー、魚＝ユー）', () => {
  const d = dataNow();
  assert.deepEqual(eqRow(d, 'CN-eq-YJ-82').name_reading[0].v, { of: '鷹撃', kana: 'インジー', pinyin: 'Yīngjī' });
  assert.equal(eqRow(d, 'CN-eq-Yu-8').name_reading[0].v.kana, 'ユー');
  assert.deepEqual(eqRow(d, 'CN-eq-518').name_reading.map((c) => c.v.of), ['海鷹', '神眼']);
});

test('読み：カタカナ以外の字（ひらがな・漢字・空白）の読みを弾く', () => {
  for (const bad of ['りょうねい', 'フルン湖', 'リャオ ニン', '・リャオニン']) {
    const d = examples();
    shipOf(d, 'CN-ship-16').name_ja_kana[0].v = bad;
    expectError(d, '形が違う');
  }
});

test('読み：NATO 名のカタカナに「級」や途中の英字を入れると弾く。ローマ数字と終わりの英大文字 1 字は通す', () => {
  for (const bad of ['ルーヤンⅢ級', 'ルーヤンIII', 'Luyang', 'ルーヤン Ⅲ']) {
    const d = examples();
    clsOf(d, 'CN-cls-052D').name_nato_ja[0].v = bad;
    expectError(d, '形が違う');
  }
  for (const ok of ['ルーヤンⅢ', 'ウーフーB', 'ジャンカイI']) {
    const d = examples();
    clsOf(d, 'CN-cls-052D').name_nato_ja[0].v = ok;
    expectNoError(d);
  }
});

test('読み：ピンインの形が崩れていれば弾く（音節に分けられない・漢字の数と合わない）', () => {
  let d = examples();
  shipOf(d, 'CN-ship-16').name_pinyin[0].v = 'Liaoningg';
  expectError(d, 'ピンインを音節に分けられない');
  d = examples();
  shipOf(d, 'CN-ship-16').name_pinyin[0].v = 'Liáo';
  expectError(d, 'の音節の数（1）が「遼寧」の漢字の数（2）と合わない');
  d = examples();
  shipOf(d, 'CN-ship-16').name_pinyin[0].v = 'liáoníng';
  expectError(d, '形が違う');
});

test('読み：運営の転写のカタカナがピンインの規則の形と違えば弾く', () => {
  const d = examples();
  shipOf(d, 'CN-ship-16').name_ja_kana[0].v = 'リャオネイ';
  expectError(d, '規則で写した「リャオニン」と違う');
});

test('読み：慣用の読みは表（CUSTOM_READINGS）の地名だけ。表の形と、note の「慣用」と規則の形がそろわなければ弾く', () => {
  let d = examples();
  shipOf(d, 'CN-ship-16').name_ja_kana[0].v = 'リアオニン';
  shipOf(d, 'CN-ship-16').name_ja_kana[0].note = '慣用の読み。規則の形は「リャオニン」';
  expectError(d, '「遼寧」は慣用の読みの表（CUSTOM_READINGS）に無い');
  d = examples();
  shipOf(d, 'CN-ship-580-ordos').name_ja_kana[0].v = 'オルドース';
  expectError(d, '「鄂爾多斯」は慣用の読みの表で「オルドス」');
  d = examples();
  shipOf(d, 'CN-ship-580-ordos').name_ja_kana[0].note = '慣用の読み';
  expectError(d, '慣用の読み「オルドス」の note は「慣用」で始め、規則の形「オーアルドゥオスー」を書く');
  d = examples();
  shipOf(d, 'CN-ship-580-ordos').name_ja_kana[0].v = 'オーアルドゥオスー';
  expectError(d, '「鄂爾多斯」は慣用の読みの表で「オルドス」');
});

test('読み：読みの出典は運営の転写（OPS-KANA）だけ', () => {
  let d = examples();
  shipOf(d, 'CN-ship-16').name_ja_kana[0].src = ['EX-1'];
  expectError(d, '読みの出典は運営の転写（OPS-KANA）だけ：EX-1');
  d = examples();
  shipOf(d, 'CN-ship-16').name_pinyin[0].src = ['OPS-KANA', 'WE-001'];
  expectError(d, '読みの出典は運営の転写（OPS-KANA）だけ');
  d = examples();
  eqRow(d, 'CN-eq-HHQ-9').name_reading[0].src = ['EX-1'];
  expectError(d, '読みの出典は運営の転写（OPS-KANA）だけ');
});

test('読み：読みの確度は名前の確度を超えない', () => {
  let d = examples();
  shipOf(d, 'CN-ship-16').name_ja[0].conf = 'low';
  expectError(d, '読みの確度（medium）が名前「遼寧」の確度（low）を超える');
  d = examples();
  eqRow(d, 'CN-eq-HHQ-9').name_reading[0].conf = 'medium';
  expectError(d, '読みの確度（medium）が名前「海紅旗」の確度（low）を超える');
});

test('読み：name_ja_kana・name_pinyin が name_ja と数・role・期間で並ばなければ弾く', () => {
  let d = examples();
  shipOf(d, 'CN-ship-16').name_pinyin.push({ v: 'Wǎlìyàgé', src: ['OPS-KANA'], conf: 'low' });
  expectError(d, 'name_pinyin の claim の数（2）が name_ja の数（1）と違う');
  d = examples();
  shipOf(d, 'CN-ship-16').name_ja_kana[0].role = '旧名';
  expectError(d, 'name_ja_kana の role・期間が name_ja の 0 番目');
  d = examples();
  delete shipOf(d, 'CN-ship-16').name_ja;
  expectError(d, '艦名（name_ja）が無いのに name_ja_kana がある');
  d = examples();
  delete shipOf(d, 'CN-ship-16').name_pinyin;
  assert.ok(check(d).warnings.some((w) => w.message.includes('name_pinyin が無い')));
});

test('読み：運営の転写（OPS-KANA）だけの claim を high にすると弾く', () => {
  const d = examples();
  clsOf(d, 'CN-cls-925').name_nato_ja[0].conf = 'high';
  expectError(d, '運営の推定（OPS-KANA）だけに拠る claim を high にしている');
});

test('読み：装備の読む部分が名前に無い・読みが規則と違う・形が崩れていれば弾く', () => {
  let d = examples();
  eqRow(d, 'CN-eq-HHQ-9').name_reading[0].v.of = '鷹撃';
  expectError(d, '読む部分「鷹撃」が name_ja・names のどの名の頭の系統名');
  d = examples();
  eqRow(d, 'CN-eq-HHQ-9').name_reading[0].v = { of: '海', kana: 'ハイ', pinyin: 'Hǎi' };
  expectError(d, '読む部分「海」が系統名の表（READING_SERIES）に無い');
  expectError(d, '読む部分「海」が name_ja・names のどの名の頭の系統名');
  d = examples();
  eqRow(d, 'CN-eq-HHQ-9').name_reading[0].v.kana = 'ハイホンキ';
  expectError(d, '規則で写した「ハイホンチー」と違う');
  d = examples();
  eqRow(d, 'CN-eq-HHQ-9').name_reading[0].v.extra = 1;
  expectError(d, '形が違う');
});

test('読み：NATO 名のカタカナがあるのに name_nato が無ければ注意', () => {
  const d = examples();
  delete clsOf(d, 'CN-cls-052D').name_nato;
  assert.ok(check(d).warnings.some((w) => w.message.includes('NATO 名のカタカナがあるのに name_nato')));
});

// ---- 段階 13a の審査の直し ----

test('data/：001 の name_nato「Kuznetsov」は low で、NATO 名と明記した文でないと note に書く', () => {
  const n = clsOf(dataNow(), 'CN-cls-001').name_nato[0];
  assert.equal(n.v, 'Kuznetsov');
  assert.equal(n.conf, 'low');
  assert.match(n.note, /NATO 名と明記した文ではない（英 WP の情報欄の艦級名/);
});

test('慣用の読みの持ち方の説明が、データ（claim 1 つ・note を「慣用」で始める）と合う', () => {
  const ops = dataNow().sources.find((x) => x.id === 'OPS-KANA');
  assert.ok(!ops.note.includes('role'), ops.note);
  assert.match(ops.note, /note を「慣用」で始め/);
  const sch = JSON.parse(readFileSync(join(ROOT, 'schema', 'ships.schema.json'), 'utf8')).items.properties.name_ja_kana.description;
  assert.ok(!sch.includes('role「慣用」'), sch);
  assert.match(sch, /note を「慣用」で始め/);
  // データにも role「慣用」は無い
  for (const s of dataNow().ships) for (const c of s.name_ja_kana ?? []) assert.notEqual(c.role, '慣用', s.id);
});

test('読み：d・t の iao はディアオ・ティアオ。ピンインに無い音節（do・hi・fe・bia）は分けられない', () => {
  assert.equal(pinyinToKana('Diāo'), 'ディアオ');
  assert.equal(pinyinToKana('Tiáo'), 'ティアオ');
  assert.equal(pinyinToKana('Diàoyú'), 'ディアオユー');
  for (const bad of ['Do', 'Hi', 'Fe', 'Bia', 'Kiang', 'Zhia']) assert.equal(splitPinyin(bad), null, bad);
  for (const ok of ['Lo', 'Yo', 'Dia', 'Rua', 'Lüè']) assert.ok(splitPinyin(ok), ok);
});

test('読み：運営の転写の NATO 名のカタカナは NATO 名を規則で写した形。倣った形は note で示す', () => {
  assert.equal(natoToKana('Jiangkai III'), 'ジャンカイⅢ');
  assert.equal(natoToKana('Wuhu-B'), 'ウーフーB');
  assert.equal(natoToKana('Dahua-II'), 'ダーホアⅡ');
  let d = examples();
  clsOf(d, 'CN-cls-925').name_nato_ja[0].v = 'ダジャン';
  expectError(d, '規則で写した「ダージャン」と違う：「ダジャン」');
  d = examples();
  clsOf(d, 'CN-cls-925').name_nato_ja[0].v = 'ダジャン';
  clsOf(d, 'CN-cls-925').name_nato_ja[0].note = '倣った形（統幕の書き方に合わせた）。規則の形は「ダージャン」';
  expectNoError(d);
  d = examples();
  clsOf(d, 'CN-cls-925').name_nato_ja[0].v = 'ダジャン';
  clsOf(d, 'CN-cls-925').name_nato_ja[0].note = '倣った形';
  expectError(d, '規則で写した「ダージャン」と違う');
  d = examples();
  delete clsOf(d, 'CN-cls-925').name_nato;
  expectError(d, '規則で写せる name_nato が無い');
  // data の倣った形（072III・908）は note で通っている
  const dd = dataNow();
  assert.match(clsOf(dd, 'CN-cls-072III').name_nato_ja[0].note, /^倣った形.*「ユーティンⅠ」/);
  assert.match(clsOf(dd, 'CN-cls-908').name_nato_ja[1].note, /^倣った形.*「フースー」/);
});

test('読み：控えでしか読めない出典（MOD-WP2018）だけに拠る claim を high にすると弾く', () => {
  const d = examples();
  d.sources.push({ id: 'MOD-WP2018', kind: 'print', title: '白書', retrieved: '2026-12-11' });
  clsOf(d, 'CN-cls-052D').name_nato_ja[0] = { v: 'ルーヤンⅢ', src: ['MOD-WP2018'], conf: 'high' };
  expectError(d, '控えでしか読めない出典（MOD-WP2018）だけに拠る claim を high にしている');
});

test('読み：NATO 名のカタカナを出典 1 つで high にすると弾く（統幕の発表 1 件だけ・白書だけは medium）', () => {
  const d = examples();
  clsOf(d, 'CN-cls-052D').name_nato_ja[0].conf = 'high';
  expectError(d, 'NATO 名のカタカナを high にするのは出典が 2 つ以上のとき');
  const dd = dataNow();
  for (const id of ['CN-cls-904A', 'CN-cls-927-dakai', 'CN-cls-076']) assert.equal(clsOf(dd, id).name_nato_ja[0].conf, 'medium', id);
});

test('data/：1130 型の中国名「金盾」は訳し戻しとみて、名前と読みを low に', () => {
  const e = eqRow(dataNow(), 'CN-eq-1130');
  const n = e.names.find((x) => x.v.name === '金盾');
  assert.equal(n.conf, 'low');
  assert.match(n.note, /Golden Shield/);
  assert.equal(e.name_reading[0].conf, 'low');
});

test('data/：056A の艦種の注記は 056 と同じ。FFL の訳は「小型フリゲート」', () => {
  const d = dataNow();
  assert.equal(clsOf(d, 'CN-cls-056A').type[0].note, clsOf(d, 'CN-cls-056').type[0].note);
  assert.ok(!clsOf(d, 'CN-cls-056A').type[0].note.includes('導弾護衛艦'));
  const ffl = d.shipTypes.find((t) => t.code === 'FFL');
  assert.equal(ffl.name_ja, '小型フリゲート');
  assert.equal(ffl.name_en, 'Corvette');
  assert.deepEqual(ffl.local_names.CN, { zh: '轻型护卫舰' });
});

test('data/：055 の CG の注記に CMSI の報告（出典にできなかったこと）、962 の asof、平成30年版白書の控え', () => {
  const d = dataNow();
  assert.match(clsOf(d, 'CN-cls-055').type.find((t) => t.v === 'CG').note, /China Maritime Report No\. 5/);
  assert.equal(shipOf(d, 'CN-ship-962').name_ja[0].asof, '2026-12-11');
  assert.match(d.sources.find((x) => x.id === 'MOD-WP2018').note, /web\.archive\.org/);
});

test('艦種の区分：どの艦種も区分を持ち、戦闘艦艇 → 補助艦艇 → 海警 → 海上民兵 → 公船の順。海警・海上民兵・公船の艦種は同じ名の軍種の艦級だけが使う', () => {
  const d = dataNow();
  const cats = d.shipTypes.map((t) => t.category);
  assert.equal(cats.indexOf('auxiliary'), d.shipTypes.findIndex((t) => t.code === 'LHA'), '補助艦艇は LHA から');
  assert.equal(cats.lastIndexOf('combatant'), d.shipTypes.findIndex((t) => t.code === 'SSM'), '戦闘艦艇は SSM まで');
  // 区分の無い艦種・知らない区分は形の誤り
  const none = dataNow();
  delete none.shipTypes.find((t) => t.code === 'DDG').category;
  expectError(none, "形が違う：must have required property 'category'");
  const other = dataNow();
  other.shipTypes.find((t) => t.code === 'DDG').category = 'support';
  expectError(other, '形が違う：must be equal to one of the allowed values');
  // 補助艦艇の後に戦闘艦艇があれば誤り
  const late = dataNow();
  late.shipTypes.push({ ...late.shipTypes.find((t) => t.code === 'DDG'), code: 'DDX' });
  expectError(late, '戦闘艦艇の DDX が補助艦艇（LHA から）の後にある');
  // 海警の後に補助艦艇があれば誤り。補助艦艇の並びの中なら通る
  const lateAux = dataNow();
  const axx = { ...lateAux.shipTypes.find((t) => t.code === 'AX'), code: 'AXX' };
  lateAux.shipTypes.push(axx);
  expectError(lateAux, '補助艦艇の AXX が海警（WPS から）の後にある');
  const ok = dataNow();
  ok.shipTypes.splice(ok.shipTypes.findIndex((t) => t.code === 'AX'), 0, axx);
  expectNoError(ok);
  // 海軍の艦級に海警の艦種、海警の艦級に海軍の艦種を付けたら誤り
  const navy = dataNow();
  clsOf(navy, 'CN-cls-055').type[0].v = 'WPS';
  expectError(navy, '艦種 WPS の区分と軍種（navy）が合わない：CN-cls-055');
  const cg = dataNow();
  clsOf(cg, 'CN-cls-ccg-zhaotou').type[0].v = 'OPV';
  expectError(cg, '艦種 OPV の区分と軍種（coast_guard）が合わない：CN-cls-ccg-zhaotou');
  // 海上民兵の艦種は海上民兵だけ。海警と取り違えても誤り。海上民兵の後に海警があれば誤り
  const mil = dataNow();
  clsOf(mil, 'CN-cls-mil-ft16').type[0].v = 'WAG';
  expectError(mil, '艦種 WAG の区分と軍種（militia）が合わない：CN-cls-mil-ft16');
  const wag = dataNow();
  clsOf(wag, 'CN-cls-ccg-zhaotou').type[0].v = 'MMFV';
  expectError(wag, '艦種 MMFV の区分と軍種（coast_guard）が合わない：CN-cls-ccg-zhaotou');
  const lateCg = dataNow();
  lateCg.shipTypes.push({ ...lateCg.shipTypes.find((t) => t.code === 'WPS'), code: 'WPX' });
  expectError(lateCg, '海警の WPX が海上民兵（MMFV から）の後にある');
  // 公船の艦種は公船だけ。海警の記号と取り違えても誤り
  const gov = dataNow();
  clsOf(gov, 'CN-cls-gov-shuoshi').type[0].v = 'WPS';
  expectError(gov, '艦種 WPS の区分と軍種（government）が合わない：CN-cls-gov-shuoshi');
  const gor = dataNow();
  clsOf(gor, 'CN-cls-ccg-zhaotou').type[0].v = 'GPV';
  expectError(gor, '艦種 GPV の区分と軍種（coast_guard）が合わない：CN-cls-ccg-zhaotou');
  const lateMil = dataNow();
  lateMil.shipTypes.push({ ...lateMil.shipTypes.find((t) => t.code === 'MMFV'), code: 'MMX' });
  expectError(lateMil, '海上民兵の MMX が公船（GPV から）の後にある');
});

// ---- 艦級の解説（articles/<国>.json） ----

const art = (d, id = 'CN-cls-052D') => d.articles.CN[id];

test('解説：見本と data の解説が読まれ、形・艦級・出典・1 節目・節の名・長さ・日付を確かめる', () => {
  const ex = examples();
  assert.equal(art(ex)[0].role, ARTICLE_LEAD);
  assert.ok(art(ex).length >= 2, '見本は 2 節以上');
  const d = dataNow();
  for (const id of ['CN-cls-055', 'CN-cls-022']) assert.ok(d.articles.CN[id]?.length, id);
  assert.ok(d.articles.JP['JP-cls-izumo'] && d.articles.RU['RU-cls-955A'] && d.articles.KP['KP-cls-choehyon']);
  // 解説が無い data（articles が無い）も通る
  const none = examples();
  delete none.articles;
  expectNoError(none);
});

test('解説：艦級の表に無い ID・別の国のファイル・個艦の ID を弾く', () => {
  const a = examples();
  a.articles.CN['CN-cls-nope'] = art(a);
  expectError(a, '艦級の表に無い ID：CN-cls-nope');
  const b = examples();
  b.articles.JP = { 'CN-cls-052D': art(b) };
  delete b.articles.CN;
  expectError(b, '艦級の国（CN）がファイルの国（JP）と違う');
  const c = examples();
  c.articles.CN['CN-ship-133'] = art(c);
  expectError(c, '形が違う');
});

test('解説：出典の表に無い記号・出典の無い節・確度の無い節・書いた日の無い節を弾く', () => {
  const a = examples();
  art(a)[1].src = ['NOPE-1'];
  expectError(a, '出典の表に無い記号：NOPE-1');
  for (const key of ['src', 'conf', 'asof', 'role', 'v']) {
    const d = examples();
    delete art(d)[0][key];
    expectError(d, '形が違う');
  }
  const e = examples();
  art(e)[0].src = [];
  expectError(e, '形が違う');
  const f = examples();
  art(f)[0].note = '決まりに無い項目';
  expectError(f, '形が違う');
});

test('解説：1 節目が「概要」でない・節の名が重なる・節が無いと弾く', () => {
  const a = examples();
  art(a).reverse();
  expectError(a, '1 節目は「概要」');
  const b = examples();
  art(b)[1].role = '概要';
  expectError(b, '節の名が重なる：概要');
  const c = examples();
  c.articles.CN['CN-cls-052D'] = [];
  expectError(c, '形が違う');
});

test('解説：空の本文・改行のある本文・長すぎる節・長すぎる全体を弾く（上限ちょうどは通す）', () => {
  for (const v of ['', ' ', '前後に空白 ', '1 行目\n2 行目']) {
    const d = examples();
    art(d)[0].v = v;
    expectError(d, '形が違う');
  }
  const ok = examples();
  art(ok)[0].v = 'あ'.repeat(ARTICLE_LIMITS.section);
  expectNoError(ok);
  const long = examples();
  art(long)[0].v = 'あ'.repeat(ARTICLE_LIMITS.section + 1);
  expectError(long, `1 節が長すぎる：${ARTICLE_LIMITS.section + 1} 字`);
  // 全体：600 字の節を 5 つ（3000 字）
  const total = examples();
  total.articles.CN['CN-cls-052D'] = ['概要', '設計', '武装', '配備', '運用'].map((role) => ({ ...art(total)[0], role, v: 'あ'.repeat(600) }));
  expectError(total, '解説が長すぎる：3000 字');
  assert.equal(charCount('𠮷野家'), 3, 'サロゲートの組は 1 字');
});

test('解説：ありえない日付・未来の日付を弾く', () => {
  const a = examples();
  art(a)[0].asof = '2026-02-30';
  expectError(a, 'ありえない日付：2026-02-30');
  const b = examples();
  art(b)[0].asof = '2027-01-01';
  expectError(b, '未来の日付：2027-01-01');
  const c = examples();
  art(c)[0].asof = '2026-12';
  expectError(c, '形が違う');
});

test('解説：解説だけが使う出典は「使われていない出典」にしない', () => {
  const d = examples();
  d.sources.push({ id: 'ART-ONLY', kind: 'print', title: '解説だけが使う出典', retrieved: '2026-12-22' });
  art(d)[0].src.push('ART-ONLY');
  const { errors, warnings } = check(d);
  assert.deepEqual(errors, []);
  assert.ok(!warnings.some((w) => w.message.includes('ART-ONLY')));
});

test('解説：ファイル名が <国>.json でない・JSON として読めないファイルを弾く', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ef-art-'));
  try {
    cpSync(join(ROOT, 'examples'), dir, { recursive: true });
    writeFileSync(join(dir, 'articles', 'cn-01.json'), '{}');
    assert.ok(checkDir(dir, { today: TODAY }).errors.some((e) => e.message.includes('解説のファイル名は <国>.json')));
    rmSync(join(dir, 'articles', 'cn-01.json'));
    writeFileSync(join(dir, 'articles', 'JP.json'), '{');
    assert.ok(checkDir(dir, { today: TODAY }).errors.some((e) => e.message.includes('JSON として読めない')));
    rmSync(join(dir, 'articles', 'JP.json'));
    assert.deepEqual(checkDir(dir, { today: TODAY }).errors, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const eqArt = (src) => [
  { role: '概要', v: '装備の解説の見本（試験の文）。', src, conf: 'medium', asof: '2026-12-22' },
  { role: '名前の由来', v: '由来の見本（試験の文）。', src, conf: 'low', asof: '2026-12-22' },
];

test('解説：装備の解説は articles/equipment.json に置き、装備の表の ID だけを受ける', () => {
  const d = examples();
  const eq = d.equipment[0];
  const src = [d.sources[0].id];
  d.articles.equipment = { [eq.id]: eqArt(src) };
  expectNoError(d);
  const a = examples();
  a.articles.equipment = { 'CN-cls-054A': eqArt(src) };
  expectError(a, '装備の表に無い ID：CN-cls-054A');
  const b = examples();
  b.articles.CN[eq.id] = eqArt(src);
  expectError(b, `艦級の表に無い ID：${eq.id}`);
});

test('解説：「名前の由来」は 2 節目だけ', () => {
  const d = examples();
  const src = art(d)[0].src;
  art(d).push({ ...eqArt(src)[1] });
  if (art(d).length === 2) art(d).splice(1, 0, { ...eqArt(src)[1], role: '設計' });
  expectError(d, '「名前の由来」は 2 節目に置く');
  const ok = examples();
  art(ok).splice(1, 0, eqArt(src)[1]);
  expectNoError(ok);
});

// ---- 解説の束の取り込み（scripts/add-articles.mjs） ----

const bundleOf = (id = 'CN-cls-054A', src = ['WE-054A']) => ({
  [id]: [
    { role: '概要', v: '054A型は、中国海軍のフリゲートである（取り込みの試験の文）。', src, conf: 'medium', asof: '2026-12-22' },
    { role: '運用', v: '運用の節（取り込みの試験の文）。', src, conf: 'low', asof: '2026-12-22' },
  ],
});
const merge = (d, b, s) => mergeBundle(d, b, s, { publish: false, today: TODAY });

test('取り込み：束の解説を国のファイルに足し、並びは艦級の表の順。新しい出典は同じ国のまとまりの末尾', () => {
  const d = examples();
  const b = { ...bundleOf('CN-cls-054A', ['WE-054A', 'WJ-NEW']), ...bundleOf('CN-cls-001', ['WE-001']) };
  const r = merge(d, b, [
    { id: 'WJ-NEW', kind: 'web', title: '日 WP「新しい記事」', url: 'https://ja.wikipedia.org/wiki/New', retrieved: '2026-12-22', lang: 'ja', license: 'CC BY-SA 4.0' },
    { id: 'WJ-UNUSED', kind: 'web', title: '日 WP「使っていない記事」', url: 'https://ja.wikipedia.org/wiki/Unused', retrieved: '2026-12-22' },
  ]);
  assert.deepEqual(r.stops, []);
  assert.deepEqual(Object.keys(r.data.articles.CN), ['CN-cls-001', 'CN-cls-052D', 'CN-cls-054A'], '艦級の表の順');
  assert.deepEqual(r.added.sources, ['WJ-NEW'], '使っていない出典は取り込まない');
  assert.ok(r.notes.some((n) => n.includes('WJ-UNUSED')));
  assert.equal(r.data.sources.length, d.sources.length + 1);
  // 元の data は変えない
  assert.deepEqual(Object.keys(d.articles.CN), ['CN-cls-052D']);
});

test('取り込み：出典の足す場所（記号の頭が国ならその国のまとまりの末尾、無ければ中国のまとまりの末尾）', () => {
  const cs = new Set(['CN', 'JP', 'KR']);
  assert.equal(sourceGroup('JP-WJ-izumo', cs), 'JP');
  assert.equal(sourceGroup('WJ-055', cs), 'CN');
  assert.equal(sourceGroup('JS-20220621', cs), 'CN');
  assert.equal(sourceGroup('EX-1', cs), 'CN', '国でない 2 字の頭は中国のまとまり');
  const base = [{ id: 'WE-1' }, { id: 'WZ-1' }, { id: 'JP-A' }, { id: 'JP-B' }, { id: 'KR-A' }];
  const out = insertSources(base, [{ id: 'WJ-2' }, { id: 'JP-C' }, { id: 'KR-B' }, { id: 'WJ-3' }], cs).map((s) => s.id);
  assert.deepEqual(out, ['WE-1', 'WZ-1', 'WJ-2', 'WJ-3', 'JP-A', 'JP-B', 'JP-C', 'KR-A', 'KR-B']);
  assert.equal(base.length, 5, '元の並びは変えない');
});

test('取り込み：装備の解説は articles.equipment に装備の表の順で入る', () => {
  const d = examples();
  const [e1, e2] = d.equipment;
  const src = [d.sources[0].id];
  const r = merge(d, { [e2.id]: eqArt(src), [e1.id]: eqArt(src) });
  assert.deepEqual(r.stops, []);
  assert.deepEqual(Object.keys(r.data.articles.equipment), [e1.id, e2.id]);
  assert.deepEqual(r.countries, ['equipment']);
});

test('取り込み：addSections は、すでにある解説に節を足す（「名前の由来」は 2 節目、ほかは末尾。概要やほかの節は変えない）', () => {
  const d = examples();
  const id = 'CN-cls-052D';
  const before = structuredClone(d.articles.CN[id]);
  const opt = { publish: false, today: TODAY, addSections: true };
  const src = before[0].src;
  const add = [{ role: '試験の節', v: '末尾に足す節（試験の文）。', src, conf: 'low', asof: '2026-12-22' }, eqArt(src)[1]];
  const r = mergeBundle(d, { [id]: add }, [], opt);
  assert.deepEqual(r.stops, []);
  assert.deepEqual(r.data.articles.CN[id], [before[0], add[1], ...before.slice(1), add[0]]);
  assert.deepEqual(d.articles.CN[id], before, '元の data は変えない');
  assert.ok(mergeBundle(r.data, { [id]: [add[1]] }, [], opt).stops.some((x) => x.includes(`同じ名の節がすでにある：${id}「名前の由来」`)));
  assert.ok(mergeBundle(d, { 'CN-cls-054A': [add[1]] }, [], opt).stops.some((x) => x.includes('節を足す先の解説が無い：CN-cls-054A')));
});

test('取り込み：すでに解説のある艦級・艦級の表に無い ID は止める（何も足さない）', () => {
  const d = examples();
  const a = merge(d, bundleOf('CN-cls-052D', ['WE-052D']));
  assert.ok(a.stops.some((s) => s.includes('すでに解説のある艦級：CN-cls-052D')));
  assert.equal(a.data, undefined);
  const b = merge(d, bundleOf('CN-cls-nope'));
  assert.ok(b.stops.some((s) => s.includes('艦級の表に無い ID：CN-cls-nope')));
});

test('取り込み：すでにある出典の記号・同じ URL の出典・束の中の重なり・どこにも無い記号は止める', () => {
  const d = examples();
  const we = d.sources.find((s) => s.id === 'WE-054A');
  const a = merge(d, bundleOf(), [{ ...we, url: 'https://en.wikipedia.org/wiki/Other' }]);
  assert.ok(a.stops.some((s) => s.includes('すでにある出典の記号で URL が違う：WE-054A')));
  assert.equal(a.data, undefined);
  // URL の無い行と URL のある行も「URL が違う」
  const est = d.sources.find((s) => s.id === 'EST-OPS');
  assert.ok(merge(d, bundleOf('CN-cls-054A', ['EST-OPS']), [{ ...est, url: 'https://ja.wikipedia.org/wiki/X' }]).stops.some((s) => s.includes('すでにある出典の記号で URL が違う：EST-OPS')));
  const b = merge(d, bundleOf('CN-cls-054A', ['WE-COPY']), [{ ...we, id: 'WE-COPY' }]);
  assert.ok(b.stops.some((s) => s.includes('同じ URL の出典がすでにある：WE-COPY → WE-054A')));
  const n = { id: 'WJ-N', kind: 'web', title: '日 WP「新」', url: 'https://ja.wikipedia.org/wiki/N', retrieved: '2026-12-22' };
  const c = merge(d, bundleOf('CN-cls-054A', ['WJ-N']), [n, { ...n }]);
  assert.ok(c.stops.some((s) => s.includes('出典の束の中で記号が重なる：WJ-N')));
  const e = merge(d, bundleOf('CN-cls-054A', ['WJ-N', 'WJ-M']), [n, { ...n, id: 'WJ-M' }]);
  assert.ok(e.stops.some((s) => s.includes('出典の束の中で URL が重なる')));
  const f = merge(d, bundleOf('CN-cls-054A', ['WJ-MISSING']));
  assert.ok(f.stops.some((s) => s.includes('どこにも無い出典の記号：WJ-MISSING')));
});

test('取り込み：記号も URL も同じ出典がすでにあれば、すでにある行を使い、違う項目を知らせて進む（束どうしで同じ記事を持つとき）', () => {
  const d = examples();
  const we = d.sources.find((s) => s.id === 'WE-054A');
  const r = merge(d, bundleOf('CN-cls-054A', ['WE-054A', 'WJ-N']), [
    { ...we, note: '別の束が書いた note', retrieved: '2026-12-22' },
    { id: 'WJ-N', kind: 'web', title: '日 WP「新」', url: 'https://ja.wikipedia.org/wiki/N', retrieved: '2026-12-22' },
  ]);
  assert.deepEqual(r.stops, []);
  assert.deepEqual(r.added.sources, ['WJ-N'], '同じ出典は足さない');
  assert.ok(r.notes.some((n) => n.includes('すでにある出典を使う：WE-054A（束の行と違う項目：') && n.includes('note') && n.includes('retrieved')), JSON.stringify(r.notes));
  assert.deepEqual(r.data.sources.find((s) => s.id === 'WE-054A'), we, 'すでにある行は変えない');
  assert.equal(r.data.sources.length, d.sources.length + 1);
  // 全く同じ行なら違いを書かない。束の解説が引いていなくても「使っていない出典」とは言わない
  const same = merge(d, bundleOf('CN-cls-054A', ['WE-001']), [{ ...we }]);
  assert.deepEqual(same.stops, []);
  assert.ok(same.notes.includes('すでにある出典を使う：WE-054A'));
  assert.ok(!same.notes.some((n) => n.includes('使っていない出典')));
  assert.deepEqual(same.added.sources, []);
  // URL の無い出典（運営の推定）も、記号が同じで両方 URL が無ければ同じ出典
  const est = d.sources.find((s) => s.id === 'EST-OPS');
  assert.deepEqual(merge(d, bundleOf('CN-cls-054A', ['EST-OPS']), [{ ...est, note: '違う note' }]).stops, []);
});

test('取り込み：確かめで落ちたときの文に、番号だけでなく出典の記号・行の ID を添える', () => {
  const d = examples();
  const bad = { id: 'WJ-BAD', kind: 'blog', title: '日 WP「種類が違う」', url: 'https://ja.wikipedia.org/wiki/Bad', retrieved: '2026-12-22' };
  const r = merge(d, bundleOf('CN-cls-054A', ['WJ-BAD']), [bad]);
  const at = insertSources(d.sources, [bad], new Set(d.classes.map((c) => c.country))).findIndex((s) => s.id === 'WJ-BAD');
  assert.ok(r.stops.some((s) => s.includes(`sources.json/${at}/kind（WJ-BAD） 形が違う`)), JSON.stringify(r.stops));
  const future = merge(d, bundleOf('CN-cls-054A', ['WJ-F']), [{ ...bad, id: 'WJ-F', kind: 'web', retrieved: '2027-01-01' }]);
  assert.ok(future.stops.some((s) => /sources\.json\/\d+\/retrieved（WJ-F） 未来の日付/.test(s)), JSON.stringify(future.stops));
  // 解説の誤りは道筋に艦級の ID がある
  const b = bundleOf();
  b['CN-cls-054A'][1].asof = '2026-02-30';
  assert.ok(merge(d, b).stops.some((s) => s.includes('/CN-cls-054A/1/asof ありえない日付')));
  assert.equal(rowLabel(d, { file: 'classes.json', path: '/0/type/0' }), `（${d.classes[0].id}）`);
  assert.equal(rowLabel(d, { file: 'examples/sources.json', path: '/0' }), `（${d.sources[0].id}）`);
  assert.equal(rowLabel(d, { file: 'articles/CN.json', path: '/CN-cls-052D/0/v' }), '');
  assert.equal(rowLabel(d, { file: 'sources.json', path: '/9999/id' }), '');
});

test('取り込み：確かめを通らない束（1 節目が概要でない・長すぎる・形が違う）は止める', () => {
  const d = examples();
  const a = bundleOf();
  a['CN-cls-054A'].reverse();
  assert.ok(merge(d, a).stops.some((s) => s.includes('1 節目は「概要」')));
  const b = bundleOf();
  b['CN-cls-054A'][0].v = 'あ'.repeat(601);
  assert.ok(merge(d, b).stops.some((s) => s.includes('1 節が長すぎる')));
  const c = bundleOf();
  delete c['CN-cls-054A'][0].conf;
  assert.ok(merge(d, c).stops.some((s) => s.includes('形が違う')));
  assert.ok(merge(d, []).stops.length > 0);
  assert.ok(merge(d, bundleOf(), {}).stops.length > 0);
});

test('取り込み：コマンドは束を置き場に書き、もう一度の取り込みは止めて何も変えない。--dry は書かない', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ef-add-'));
  try {
    cpSync(join(ROOT, 'examples'), join(dir, 'ex'), { recursive: true });
    writeFileSync(join(dir, 'b.json'), JSON.stringify(bundleOf('CN-cls-054A', ['WE-054A', 'WJ-NEW'])));
    writeFileSync(join(dir, 'b-sources.json'), JSON.stringify([{ id: 'WJ-NEW', kind: 'web', title: '日 WP「新しい記事」', url: 'https://ja.wikipedia.org/wiki/New', retrieved: '2026-12-22', lang: 'ja', license: 'CC BY-SA 4.0' }]));
    const run = (...extra) => spawnSync(process.execPath, [join(ROOT, 'scripts/add-articles.mjs'), join(dir, 'b.json'), join(dir, 'b-sources.json'), '--data', join(dir, 'ex'), ...extra], { encoding: 'utf8' });
    const before = readFileSync(join(dir, 'ex/articles/CN.json'), 'utf8');
    const dry = run('--dry');
    assert.equal(dry.status, 0, dry.stderr);
    assert.equal(readFileSync(join(dir, 'ex/articles/CN.json'), 'utf8'), before, '--dry は書かない');
    const first = run();
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /取り込んだ：解説 1 件（CN）、新しい出典 1 件/);
    const cn = JSON.parse(readFileSync(join(dir, 'ex/articles/CN.json'), 'utf8'));
    assert.deepEqual(Object.keys(cn), ['CN-cls-052D', 'CN-cls-054A']);
    const srcText = readFileSync(join(dir, 'ex/sources.json'), 'utf8');
    assert.ok(srcText.endsWith('\n') && srcText.includes('\n  {\n    "id": "WJ-NEW",'), '2 字下げと末尾の改行');
    const after = [readFileSync(join(dir, 'ex/articles/CN.json'), 'utf8'), srcText];
    const again = run();
    assert.equal(again.status, 1);
    assert.match(again.stderr, /止めた：すでに解説のある艦級：CN-cls-054A/);
    assert.match(again.stdout, /すでにある出典を使う：WJ-NEW/);
    assert.deepEqual([readFileSync(join(dir, 'ex/articles/CN.json'), 'utf8'), readFileSync(join(dir, 'ex/sources.json'), 'utf8')], after);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('data/ の書式：sources.json と解説のファイルは、取り込みの道具が書く形（2 字下げ・末尾の改行）のまま', () => {
  for (const f of ['data/sources.json', ...readdirSync(join(ROOT, 'data/articles')).map((n) => `data/articles/${n}`)]) {
    const text = readFileSync(join(ROOT, f), 'utf8');
    assert.equal(text, `${JSON.stringify(JSON.parse(text), null, 2)}\n`, f);
  }
});

test('解説：どの艦級にも「名前の由来」の節がある。装備の解説も同じ', () => {
  const classes = JSON.parse(readFileSync(join(ROOT, 'data/classes.json'), 'utf8'));
  const bad = (rows) => Object.entries(rows).filter(([, secs]) => secs[1]?.role !== '名前の由来').map(([id]) => id);
  const articles = Object.assign({}, ...readdirSync(join(ROOT, 'data/articles')).map((n) => JSON.parse(readFileSync(join(ROOT, 'data/articles', n), 'utf8'))));
  assert.deepEqual(classes.map((c) => c.id).filter((id) => !articles[id]), [], '解説の無い艦級');
  assert.deepEqual(bad(articles), [], '「名前の由来」の無い解説');
});

test('写真：海上保安庁の写真は出典名を「海上保安庁ホームページ」にし、同じ頁の別の写真は通し、同じ画像の 2 行と取り込めない置き場の画像は弾く', () => {
  const pub = (d) => check(d, { publish: true }).errors.map((e) => e.message);
  const base = loadPublished();
  const id = 'CN-img-cls-ccg-shuoshi2-1';
  assert.equal(media(base, id).page_url, media(base, 'CN-img-cls-053H2G-3').page_url);
  assert.deepEqual(pub(base), []);
  const a = loadPublished();
  const m = media(a, id);
  m.credit = m.credit.replace('海上保安庁ホームページ', '海上保安庁ウェブサイト');
  assert.ok(pub(a).some((x) => x.includes('海上保安庁の写真の出典名は「海上保安庁ホームページ」にする')));
  const b = loadPublished();
  media(b, 'CN-img-cls-053H2G-3').image_url = media(b, id).image_url;
  assert.ok(pub(b).some((x) => x.includes('同じ画像の行が重なる')));
  const c = loadPublished();
  media(c, id).image_url = 'https://www.kaiho.mlit.go.jp/images/other.jpg';
  assert.ok(pub(c).some((x) => x.includes('取り込める置き場の画像でない')));
});
