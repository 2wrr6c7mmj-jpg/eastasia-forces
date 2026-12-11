// scripts/check.mjs が正しいデータを通し、崩れたデータを弾くことを確かめる。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkData, checkDir, loadData, isRealDate } from '../scripts/check.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const examples = () => structuredClone(loadData(join(ROOT, 'examples')).data);

/** 崩したデータを確かめ、誤りの文に needle が含まれることを確かめる */
function expectError(data, needle) {
  const { errors } = checkData(data);
  assert.ok(
    errors.some((e) => e.message.includes(needle)),
    `「${needle}」の誤りが出ない。出た誤り：${JSON.stringify(errors, null, 2)}`,
  );
}

test('data/ が通る', () => {
  assert.deepEqual(checkDir(join(ROOT, 'data')).errors, []);
});

test('examples/ が通る', () => {
  assert.deepEqual(checkDir(join(ROOT, 'examples')).errors, []);
});

test('examples/ はどの種類も 1 行以上ある（形の見本として）', () => {
  for (const [kind, rows] of Object.entries(examples())) {
    assert.ok(rows.length > 0, `${kind} が空`);
  }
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
  d.ships[0].launched[0].conf = 'certain';
  expectError(d, '形が違う');
});

test('形：知らない項目を弾く', () => {
  const d = examples();
  d.ships[0].colour = [{ v: 'grey', src: ['EX-1'], conf: 'low' }];
  expectError(d, '形が違う');
});

test('形：claim の中の知らない項目を弾く', () => {
  const d = examples();
  d.ships[0].launched[0].confidence = 'low';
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
  d.ships[0].commissioned[0].v = '2021/12/28';
  expectError(d, '形が違う');
});

test('形：参照の種類が違う ID を弾く（class に部隊の ID）', () => {
  const d = examples();
  d.ships[0].class[0].v = 'CN-unit-esf';
  expectError(d, '形が違う');
});

// ---- 参照と整合 ----

test('整合：出典の表に無い記号を弾く', () => {
  const d = examples();
  d.ships[0].launched[0].src = ['WE-999'];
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

test('整合：ID の重なりを弾く', () => {
  const d = examples();
  d.ships.push(structuredClone(d.ships[0]));
  expectError(d, 'ID が重なる');
});

test('整合：ID の国と country の食い違いを弾く', () => {
  const d = examples();
  d.places[0].country = 'TW';
  expectError(d, 'ID の国');
});

test('整合：参照の先が無い艦級を弾く', () => {
  const d = examples();
  d.ships[0].class[0].v = 'CN-cls-999';
  expectError(d, '参照の先が無い：CN-cls-999');
});

test('整合：参照の先が無い母港を弾く', () => {
  const d = examples();
  d.ships[0].homeport[0].v = 'CN-place-nowhere';
  expectError(d, '参照の先が無い：CN-place-nowhere');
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

test('整合：from が to より後だと弾く', () => {
  const d = examples();
  d.ships[1].status[0].from = '2021';
  expectError(d, 'より後');
});

test('整合：年だけの from と年月の to が同じ年なら通す', () => {
  const d = examples();
  d.ships[1].status[0].from = '2020';
  assert.deepEqual(checkData(d).errors, []);
});

test('整合：ありえない日付（2 月 30 日）を弾く', () => {
  const d = examples();
  d.ships[0].launched[0].v = '2019-02-30';
  expectError(d, 'ありえない日付');
});

test('整合：部隊の上下関係の輪を弾く', () => {
  const d = examples();
  d.units[0].parent = [{ v: 'CN-unit-esf-dd3', src: ['EX-1'], conf: 'low' }];
  expectError(d, '上下関係が輪になる');
});

test('整合：同じ艦番号を別の艦が同じ時期に使うと弾く', () => {
  const d = examples();
  d.ships[1].hull_numbers.push({ v: '133', src: ['EX-1'], conf: 'low' });
  expectError(d, '艦番号 133');
});

test('整合：艦番号の再使用は期間が分かれていれば通す', () => {
  // 例：054A 型の 539 は旧 053H2G の 539 を再使用している
  const d = examples();
  d.ships[0].hull_numbers[0].from = '2021-12';
  d.ships[1].hull_numbers.push({ v: '133', from: '1990', to: '2015', src: ['EX-1'], conf: 'low' });
  assert.deepEqual(checkData(d).errors, []);
});

test('注意：使われていない出典は誤りでなく注意', () => {
  const d = examples();
  d.sources.push({ id: 'UNUSED', title: '未使用', url: 'https://example.com/x', retrieved: '2026-12-11' });
  const { errors, warnings } = checkData(d);
  assert.deepEqual(errors, []);
  assert.ok(warnings.some((w) => w.message.includes('UNUSED')));
});

test('置き場が無ければ誤りにする（空として通さない）', () => {
  const { errors } = checkDir(join(ROOT, 'no-such-dir'));
  assert.ok(errors.some((e) => e.message.includes('置き場が無い')));
});
