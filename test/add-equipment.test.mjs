// 装備の束の取り込み（scripts/add-equipment.mjs）の試験
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData } from '../scripts/check.mjs';
import { mergeEquipment, expandRow } from '../scripts/add-equipment.mjs';

const { data, files } = loadData(join(dirname(fileURLToPath(import.meta.url)), '..', 'data'));
const SRC = { id: 'WE-TESTEQ', kind: 'web', title: '英 WP「Test」', url: 'https://en.wikipedia.org/wiki/Test_equipment_row', retrieved: '2026-12-11', lang: 'en', license: 'CC BY-SA 4.0' };
const row = (x = {}) => ({ id: 'JP-eq-TEST-1', kind: { v: 'radar_search', src: 'WE-TESTEQ' }, name_ja: { v: 'TEST-1', src: 'WE-TESTEQ' }, perf: { detection_range_km: { v: 200, src: 'WE-TESTEQ' } }, ...x });
const target = data.classes.flatMap((c) => (c.sensors?.radar ?? []).map((cl) => ({ c, cl })))[0];
const ref = (x = {}) => ({ name: target.cl.v.name, field: 'sensors.radar', classes: [target.c.id], equipment: ['JP-eq-TEST-1'], ...x });
const bundle = (x = {}) => ({ asof: '2026-12-11', sources: [SRC], equipment: [row()], refs: [ref()], ...x });
const run = (b) => mergeEquipment(data, [b].flat(), { files, publish: true });

test('装備の束：短い書き方を決まりの形に直す（出典の配列・確度・時点・目標の前提なし）', () => {
  const e = expandRow(row(), '2026-12-11');
  assert.deepEqual(e.perf.detection_range_km, [{ v: { value: 200, target: null }, src: ['WE-TESTEQ'], conf: 'medium', asof: '2026-12-11' }]);
  assert.equal(e.country, 'JP');
  assert.equal(e.service, 'navy');
});

test('装備の束：行・出典・艦級からの参照を足し、もとのデータは変えない', () => {
  const r = run(bundle());
  assert.deepEqual(r.stops, []);
  assert.equal(r.data.equipment.length, data.equipment.length + 1);
  assert.ok(r.counts.claims >= 1);
  const c = r.data.classes.find((x) => x.id === target.c.id);
  assert.ok(c.sensors.radar.some((cl) => cl.equipment?.includes('JP-eq-TEST-1')));
  assert.ok(!target.cl.equipment?.includes('JP-eq-TEST-1'));
});

test('装備の束：同じ URL の出典がすでにあれば、その記号に読み替える', () => {
  const old = data.sources.find((s) => s.id === 'WE-AK630');
  const r = run(bundle({ sources: [{ ...SRC, url: old.url }] }));
  assert.deepEqual(r.stops, []);
  assert.deepEqual(r.data.equipment.at(-1).kind[0].src, ['WE-AK630']);
  assert.equal(r.counts.sources, 0);
});

test('装備の束：重なる ID・無い出典・無い装備・当たらない参照・決まりに合わない行は止める', () => {
  const stop = (b, re) => assert.match(run(b).stops.join('\n'), re);
  stop(bundle({ equipment: [row(), row()] }), /ID が重なる/);
  stop(bundle({ sources: [] }), /どこにも無い出典/);
  stop(bundle({ refs: [ref({ equipment: ['JP-eq-NONE'] })] }), /装備の表に無い ID/);
  stop(bundle({ refs: [ref({ name: '無い名前' })] }), /当たる claim が無い/);
  stop(bundle({ equipment: [row({ kind: { v: 'gun', src: 'WE-TESTEQ' } })] }), /合わない/);
  stop(bundle({ equipment: [row({ perf: { weight: { v: 1, src: 'WE-TESTEQ' } } })] }), /確かめを通らない/);
});
