// 甲板の艦載機（空母の立体の甲板に搭載機の立体を並べる）の試験。ネットワークは使わない
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { acIdOf, acLabel, airClaims, airIds, airRows, buildDb, DATA_FILES } from '../site/js/db.js';
import { buildDecks, carryMax, checkFolds, DECK_MAX_BYTES, deckFile, lightAircraft, LIGHT, padText, planeGlb, readDecks } from '../scripts/deck.mjs';
import { creases, cutAtZ, foldBack, foldRotor, foldUp, simplify, weld } from '../scripts/light.mjs';
import { gearFile, readGears } from '../scripts/gear.mjs';
import { glbStats, glbTris } from '../scripts/glb.mjs';
import { nodeThree } from '../scripts/holo.mjs';
import { buildDeck, deckNode, disposeDeck } from '../site/js/deck3d.js';
import { Lit } from '../site/js/lit3d.js';
import { acDigest, deckSourceHtml, findItem, litBarHtml, litCardHtml, litItems, shapeNote, variantsOf } from '../site/js/lit.js';
import { mountLit } from '../site/js/lit-panel.js';
import { bookBody } from '../site/js/book.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const json = (f) => JSON.parse(read(f));
const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, json(`data/${f}`)]));
const rows = new Map(raw.classes.map((c) => [c.id, c]));
const ship = (id) => readFileSync(join(ROOT, 'profiles/glb', `${id}.glb`));
const { folds, decks } = readDecks(ROOT);
const classes = Object.fromEntries([...decks.keys()].map((id) => [id, { data: `holo/${id}.00000000.json`, credit: '図', glb: { path: `holo/${id}.00000000.glb`, text: '', parts: `holo/${id}.parts.00000000.json`, gear: {} } }]));
const out = new Map(buildDecks(ROOT, classes).map((f) => [f.path, JSON.parse(f.buf)]));
/** 公開の出力。データの直しで 1 機も並ばなくなった艦級は空（ここの試験は、データを直しただけでは落ちないように書く） */
const air = (id) => out.get(classes[id].glb.deck) ?? { air: [] };
const db = buildDb({ ...raw, holo: { classes } });
const partsOf = (id) => gearFile(id, readGears(ROOT).get(id), json(`profiles/glb/${id}.json`), rows.get(id), null);
const range = (v, k) => { let a = Infinity, b = -Infinity; for (let i = k; i < v.length; i += 3) { a = Math.min(a, v[i]); b = Math.max(b, v[i]); } return [a, b]; };
const area = (t) => { let s = 0; for (let i = 0; i < t.length; i += 9) { const u = [0, 1, 2].map((k) => t[i + 3 + k] - t[i + k]), w = [0, 1, 2].map((k) => t[i + 6 + k] - t[i + k]); s += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; } return s; };

// ---- 形を畳む・軽くする ----

/** 平らな板（x：0〜2、z：-6〜6、高さ 3） */
const plate = [0, 3, -6, 2, 3, -6, 2, 3, 6, 0, 3, -6, 2, 3, 6, 0, 3, 6];

test('畳む：折り線で切っても面積は変わらず、上へ折ると幅が折り線まで縮み、後ろへ畳むと胴の横に沿う', () => {
  assert.ok(Math.abs(area(cutAtZ(plate, 4)) - 24) < 1e-9);
  const up = foldUp(plate, { z: 4, y: 3, deg: 90 });
  assert.ok(Math.abs(area(up) - 24) < 1e-9);
  assert.deepEqual(range(up, 2).map((x) => Math.round(x * 1e6) / 1e6), [-4, 4]);
  assert.ok(Math.abs(range(up, 1)[1] - 5) < 1e-9, '折った分だけ高くなる');
  const over = foldUp(plate, { z: 4, y: 3, deg: 120 });
  assert.ok(Math.abs(range(over, 2)[1] - 4) < 1e-9 && range(over, 1)[1] < 5, '90 度を超えると内へ倒れる');
  const back = foldBack(plate, { z: 4, x: 1, y: 3 });
  assert.ok(Math.abs(area(back) - 24) < 1e-9);
  assert.deepEqual(range(back, 2).map((x) => Math.round(x * 1e6) / 1e6), [-4, 4]);
  assert.ok(Math.abs(range(back, 0)[0] - -1) < 1e-9, '折り目から 2 m 後ろまで');
  assert.deepEqual(range(back, 1).map((x) => Math.round(x * 1e6) / 1e6), [2, 4], '翼の前後が上下に立つ');
});

test('畳む：回転翼の羽根が全部後ろへ向き、枚数が違えば止める', () => {
  const blade = (a) => { const c = Math.cos(a), s = Math.sin(a), p = (r, w) => [10 + r * c - w * s, 4, r * s + w * c]; return [...p(0.2, -0.2), ...p(8, -0.2), ...p(8, 0.2), ...p(0.2, -0.2), ...p(8, 0.2), ...p(0.2, 0.2)]; };
  for (const n of [4, 5, 6]) {
    const rotor = Array.from({ length: n }, (_, i) => cutLong(blade((i / n) * 2 * Math.PI + 0.3))).flat();
    const f = foldRotor(rotor, { blades: n, root: 1, width: 2 });
    assert.ok(range(f, 0)[1] < 11.2, `${n} 枚：前へ残らない`);
    assert.ok(Math.abs(range(f, 2)[0]) < 1.4 && range(f, 2)[1] < 1.4, `${n} 枚：幅に収まる ${range(f, 2)}`);
    assert.throws(() => foldRotor(rotor, { blades: n + 1, root: 1, width: 2 }), new RegExp(`${n} 枚に見える`));
  }
});
/** 羽根を付け根（半径 1 m）の前後で分ける（付け根をまたぐ三角形を無くす） */
function cutLong(t) {
  const q = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), [A, B, C] = [t.slice(0, 3), t.slice(3, 6), t.slice(6, 9)], D = t.slice(15, 18), k = 0.8 / 7.8, m = q(A, B, k), n = q(D, C, k);
  return [...A, ...m, ...n, ...A, ...n, ...D, ...m, ...B, ...C, ...m, ...C, ...n];
}

test('軽くする：細かく割った箱が角だけになり、形と閉じ方を保つ。稜線は折れ目だけに出る', () => {
  const t = [], n = 8, s = 1 / n;
  for (const [o, u, w] of [[[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, 0], [1, 0, 0], [0, 0, 1]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 0], [0, 1, 0], [0, 0, 1]], [[1, 0, 0], [0, 1, 0], [0, 0, 1]]]) {
    const p = (a, b) => [0, 1, 2].map((k) => o[k] + u[k] * a + w[k] * b);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) t.push(...p(i * s, j * s), ...p((i + 1) * s, j * s), ...p((i + 1) * s, (j + 1) * s), ...p(i * s, j * s), ...p((i + 1) * s, (j + 1) * s), ...p(i * s, (j + 1) * s));
  }
  const g = simplify(weld(t), { tol: 0.001 });
  assert.equal(g.t.length / 3, 12);
  assert.equal(g.v.length / 3, 8);
  assert.equal(creases(g).length / 2, 12, '箱の辺だけ（面の対角線には引かない）');
  assert.deepEqual(simplify(weld(t), { tol: 0.001 }), g, '同じ入力からは同じ形');
});

test('軽い機体：全部の機種で、元の形の大きさ（幅は 8 cm、とがった機首は 20 cm 以内）を保ち、枚数が上限より少ない。車輪の接地点がある', () => {
  const seen = new Set();
  for (const [id, spec] of Object.entries(folds)) {
    const p = planeGlb(ROOT, id), key = p + (spec.with ?? []);
    if (seen.has(key)) continue; // 同じ立体を使う機種は 1 度だけ
    seen.add(key);
    const buf = readFileSync(p), g = lightAircraft(ROOT, id, spec, false), st = glbStats(buf), n = g.t.length / 3;
    assert.ok(n <= LIGHT.max * 1.2 && n > 1000, `${id} ${n} 枚`);
    assert.ok(n < st.tris / 5, `${id}：元の ${st.tris} 枚の 5 分の 1 より少ない（${n} 枚）`);
    const src = [...glbTris(buf)].filter(([k]) => !['panels', 'details', 'stores'].includes(k) || spec.with?.includes(k)).map(([, t]) => t);
    for (const [k, tol, w] of [[0, 0.2, '機首'], [2, 0.08, '幅']]) { const d = Math.abs(range(g.v, k)[1] - Math.max(...src.map((t) => range(t, k)[1]))); assert.ok(d < tol, `${id} の${w}が ${d.toFixed(2)} m 違う`); }
    assert.ok(Math.abs(range(g.v, 1)[0]) < 0.05, `${id}：地面に付く`);
    assert.ok(g.wheels.length > 6, `${id} の車輪`);
    const z = g.wheels.map((w) => w[1]);
    assert.ok(Math.min(...z) < -0.5 && Math.max(...z) > 0.5, `${id}：左右の車輪`);
  }
  // 機首の先が細部の部分に入っている機種は、with で残す（残さないと先が欠ける）
  const nose = (s) => range(lightAircraft(ROOT, 'US-ac-FA-18', s, false).v, 0)[1];
  assert.ok(nose(folds['US-ac-FA-18']) - nose({ ...folds['US-ac-FA-18'], with: [] }) > 0.5);
});

test('畳んだ機体：データの折り畳みの幅に合い、広げた姿より狭い。畳み方の表の誤りを止める', () => {
  checkFolds(ROOT, folds, raw.aircraft);
  const w = (id, f) => { const [a, b] = range(lightAircraft(ROOT, id, folds[id], f).v, 2); return b - a; };
  assert.ok(Math.abs(w('CN-ac-J-15', true) - 7.4) < 0.23, `${w('CN-ac-J-15', true)}`);
  for (const id of Object.keys(folds).filter((k) => folds[k].fold)) assert.ok(w(id, true) < w(id, false) * 0.75, id);
  const bad = (f, re) => { const t = structuredClone(folds); f(t); assert.throws(() => checkFolds(ROOT, t, raw.aircraft), re); };
  bad((t) => { t['CN-ac-nope'] = t['CN-ac-J-15']; }, /CN-ac-nope.*無い/);
  bad((t) => { t['CN-ac-J-15'].conf = 'D'; }, /conf/);
  bad((t) => { delete t['CN-ac-J-15'].shape; }, /shape/);
  bad((t) => { t['CN-ac-J-15'].fold[0].op = 'x'; }, /op は/);
  bad((t) => { delete t['CN-ac-J-15'].fold[0].deg; }, /要る数だけ/);
  bad((t) => { t['CN-ac-J-15'].fold[0].nodes = ['無い']; }, /部分 無い/);
  bad((t) => { delete t['CN-ac-GJ-11'].note; }, /note/);
  bad((t) => { t['CN-ac-GJ-11'].conf = 'B'; }, /fold が無いのに conf/);
  bad((t) => { t['CN-ac-J-15'].fold = []; }, /fold は 1 つ以上/);
  bad((t) => { t['US-ac-C-2A'].same = 'C-2'; }, /same/);
  bad((t) => { t['CN-ac-J-15'].fold[0].z = 5; }, /畳んだ幅.*7\.4 m と 3%/);
});

// ---- 並べ方 ----

test('並べ方：どの艦級も、機体が甲板の高さにそろい、搭載機の名前から開ける。出力は上限より小さい', () => {
  for (const id of ['CN-cls-003', 'CN-cls-055', 'JP-cls-izumo', 'KR-cls-LPH', 'RU-cls-1155', 'TW-cls-keelung', 'US-cls-CVN68', 'US-cls-LHA6']) assert.ok(decks.has(id), id);
  const height = { 'CN-cls-001': 15.3, 'CN-cls-002': 15.3, 'CN-cls-003': 18.8, 'CN-cls-075': 20, 'JP-cls-izumo': 16, 'JP-cls-hyuga': 15.1, 'US-cls-CVN68': 19.3, 'US-cls-LHA6': 18.1 };
  for (const [id, c] of Object.entries(classes)) {
    const f = air(id), cls = rows.get(id);
    if (!f.air.length) { assert.equal(c.glb.deck, undefined, `${id}：1 機も並ばなければ、出力も「立体で見る」も無い`); assert.ok(!c.glb.gear.aircraft); continue; }
    assert.match(c.glb.deck, new RegExp(`^holo/${id}\\.deck\\.[0-9a-f]{8}\\.json$`));
    assert.ok(f.air.every((a) => airRows(db, cls, a).length && decks.get(id).air.some((x) => x.ac === a.ac)), `${id}：データの搭載機に当たる機種だけが並ぶ`);
    for (const n of c.glb.gear.aircraft) assert.ok(cls.aircraft.some((x) => x.v.name === n), n);
    const ys = f.air.flatMap((a) => a.put.map((p) => p[2]));
    for (const y of ys) assert.ok(Math.abs(y - (height[id] ?? ys[0])) < 0.4, `${id}：甲板の高さ ${y}`);
    for (const a of f.air) {
      assert.ok(a.shapes.length <= 2 && a.put.every(([k]) => a.shapes[k]), a.ac);
      for (const s of a.shapes) assert.ok(s.p.every(Number.isInteger) && s.t.every((i) => i < s.p.length / 3) && s.e.every((i) => i < s.p.length / 3));
      assert.ok(!a.of || a.note, `${id} ${a.ac}：機種の書かれていない行に結んだら、理由を添える`);
      assert.equal(!!a.fold, decks.get(id).air.find((x) => x.ac === a.ac).put.some((p) => p[3] === 'fold'), `${id} ${a.ac}：畳んだ形の確度は、畳んで置くときだけ`);
    }
    const buf = JSON.stringify(f);
    assert.ok(buf.length < DECK_MAX_BYTES * 0.85 && gzipSync(buf).length < 200 * 1024, `${id}：出力の大きさ ${buf.length}`);
  }
});

test('並べ方：甲板の外・傾いた発艦甲板・アイランド・隣の機体・搭載数・書き方の誤りを、どこかまで言って止める', () => {
  const id = 'CN-cls-001', buf = ship(id);
  const run = (put, ac = 'CN-ac-J-15', more = {}, cls = rows.get(id), warn = assert.fail) => deckFile(ROOT, id, { class: id, air: [{ ac, put, ...more }] }, folds, buf, cls, raw.aircraft, warn);
  assert.equal(run([[56, 20.5, -64, 'fold']]).air[0].put.length, 1);
  assert.throws(() => run([[120, -60, 0, 'fold']]), /1 機目（x 120・z -60）が置けない：車輪が、平らな甲板の上に無い.*deck_plan\.mjs/);
  assert.throws(() => run([[285, 0, 0, 'fold']]), /平らな甲板の上に無い/, '反り上がった甲板');
  assert.throws(() => run([[120, 13, 0, 'fold']]), /艦の構造（高さ \d+ m）に当たる/);
  assert.throws(() => run([[56, 20.5, -64, 'fold'], [60, 20.5, -64, 'fold']]), /2 機目.*CN-ac-J-15 の 1 機目に重なる/);
  assert.throws(() => run([[120, -60, 0, 'fold'], [120, 13, 0, 'fold']]), /1 機目.*2 機目/s, '誤りはまとめて言う');
  assert.throws(() => run([[56, 20, 0, 'fold']], 'CN-ac-J-20'), /CN-ac-J-20 の畳み方が .* に無い/);
  assert.throws(() => run([[56, 20, 0, '畳む']]), /"fold" か "open"/);
  assert.throws(() => run([[56, 20, 0, 'fold']], 'CN-ac-J-15', { memo: 'x' }), /ac・put/);
  assert.throws(() => run([[56, 20, 0, 'fold']], 'CN-ac-GJ-11', { of: rows.get(id).aircraft[0].v.name, note: '例' }), /畳み方が .* に無い（open で置く）/);
  assert.throws(() => run([[56, 20, 0, 'open']], 'CN-ac-J-15', { of: '計' }), /of は搭載機の行の名.*note/, 'of には理由が要る');
  assert.throws(() => run([[56, 20, 0, 'open']], 'CN-ac-nope'), /立体（profiles\/aircraft\/CN-ac-nope\.glb）が無い/);
  assert.throws(() => deckFile(ROOT, id, { class: 'x', air: [] }, folds, buf, rows.get(id), raw.aircraft), /class（x）/);
  assert.throws(() => buildDecks(ROOT, {}), /艦級の \.glb が無い/);
  assert.deepEqual(readDecks(join(ROOT, 'examples')), { folds: {}, decks: new Map() }, '置き場の無い見本');
});

test('並べ方：データの直しで搭載数が減る・搭載機の行が無くなるときは、公開を止めずに並べる機体を減らして知らせる', () => {
  const id = 'CN-cls-001', buf = ship(id), said = [], put = [[60, -30, 0, 'fold'], [76, -30, 0, 'fold'], [92, -30, 0, 'fold']];
  const run = (aircraft) => deckFile(ROOT, id, { class: id, air: [{ ac: 'CN-ac-Z-9', put }] }, folds, buf, { ...rows.get(id), aircraft }, raw.aircraft, (m) => said.push(m)).air;
  const c = (name, count, o = {}) => ({ v: { name, ...(count === undefined ? {} : { count }) }, src: ['X'], conf: 'medium', ...o });
  assert.equal(run([c('Z-9S', 3)])[0].put.length, 3);
  assert.equal(run([c('Z-9S')])[0].put.length, 3, '数が無ければ上限なし');
  assert.equal(run([c('Z-9S', 1), c('Z-9S', 2)])[0].put.length, 2, '割れていれば多い方');
  assert.equal(run([c('Z-9S', { min: 0, max: 1 }), c('Z-9C', 1)])[0].put.length, 2, '名ごとに足す');
  assert.equal(run([c('Z-9S', 1, { qualifier: 'min' })])[0].put.length, 3, '以上');
  assert.deepEqual(run([c('J-15', 3)]), []);
  assert.deepEqual(run([c('Z-9S', 0)]), [], '搭載数 0');
  assert.equal(said.length, 4);
  assert.match(said.at(-1), /CN-ac-Z-9 が、データの搭載機/);
});

test('並べ方：機種の書かれていない行（「計」など）に結んだ機種は、合わせて行の数まで', () => {
  const id = 'CN-cls-001', buf = ship(id), said = [], n = { of: '計', note: '例' }, z9 = [[60, -30, 0, 'fold'], [76, -30, 0, 'fold']], z18 = [[100, -30, 0, 'fold'], [130, -30, 0, 'fold']];
  const run = (count) => deckFile(ROOT, id, { class: id, air: [{ ac: 'CN-ac-Z-9', put: z9, ...n }, { ac: 'CN-ac-Z-18', put: z18, ...n }] }, folds, buf, { ...rows.get(id), aircraft: [{ v: { name: '計', count }, src: ['X'], conf: 'medium' }] }, raw.aircraft, (m) => said.push(m)).air.map((a) => a.put.length);
  assert.deepEqual(run(4), [2, 2]);
  assert.equal(said.length, 0);
  assert.deepEqual(run(3), [2, 1]);
  assert.deepEqual(run(2), [2]);
  assert.equal(said.length, 2);
});

test('並べ方：of の行が直されて無くなれば機種の名の行に結び、「いずれか」の機種は一緒に並べない', () => {
  const id = 'CN-cls-001', buf = ship(id), said = [], c = (name, count, o = {}) => ({ v: { name, ...(count === undefined ? {} : { count }) }, src: ['X'], conf: 'medium', ...o });
  const run = (air, aircraft) => deckFile(ROOT, id, { class: id, air }, folds, buf, { ...rows.get(id), aircraft }, raw.aircraft, (m) => said.push(m)).air;
  const z9 = { ac: 'CN-ac-Z-9', put: [[60, -30, 0, 'fold']] }, z18 = { ac: 'CN-ac-Z-18', put: [[100, -30, 0, 'fold']] };
  const [a] = run([{ ...z9, of: 'ヘリ', note: '機種はデータに書かれていない' }], [c('Z-9D', 1)]);
  assert.equal(a.put.length, 1);
  assert.ok(!('of' in a) && !('note' in a), '行の名が機種に直ったら、「書かれていない」の断りは出さない');
  assert.match(said.pop(), /「ヘリ」がデータに無い.*of と note を外す/);
  assert.deepEqual(run([{ ...z9, of: 'ヘリ', note: '例' }], [c('J-15', 1)]), []);
  said.length = 0;
  const pick = (o) => ({ choice: '搭載ヘリ', option: o });
  assert.deepEqual(run([z9, z18], [c('Z-9D', 1, pick('甲')), c('Z-18F', 1, pick('乙'))]).map((x) => x.ac), ['CN-ac-Z-9']);
  assert.match(said.pop(), /「いずれか」（搭載ヘリ）/);
  assert.equal(run([z9, z18], [c('Z-9D', 1, pick('甲')), c('Z-18F', 1, pick('甲'))]).length, 2, '同じ積み方の中なら一緒に載る');
  assert.equal(run([z9, z18], [c('Z-9D', 1, pick('甲')), c('Z-18F', 1)]).length, 2);
  // 上限：「いずれか」は一番多い積み方だけを数える
  assert.equal(carryMax([c('MQ-8B', 2, pick('B')), c('MQ-8C', 1, pick('C'))]), 2);
  assert.equal(carryMax([c('Z-9C', 1, pick('甲')), c('Z-9D', 1, pick('甲')), c('Z-9S', 1, pick('乙')), c('Z-9', 1)]), 3);
  assert.equal(carryMax([c('Z-9C'), c('Z-9D', 1)]), Infinity);
  assert.equal(carryMax([]), 0);
});

test('組み立て：データの直しで 1 機も並ばなくなった艦級は艦だけを出し、一覧から開ける名は並んだ機体から取る', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'deck-')), ids = ['CN-cls-052D', 'CN-cls-055', 'CN-cls-001'], said = [];
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const d of ['data', 'profiles/deck']) mkdirSync(join(root, d), { recursive: true });
  for (const d of ['profiles/glb', 'profiles/aircraft', 'data/aircraft.json', 'profiles/deck/aircraft.json', 'node_modules', ...ids.map((id) => `profiles/deck/${id}.json`)]) symlinkSync(join(ROOT, d), join(root, d));
  const v = (name, count) => ({ v: { name, count }, src: ['X'], conf: 'medium' }), to = { 'CN-cls-052D': [v('Ka-28', 1)], 'CN-cls-055': [v('Z-20F', 2)], 'CN-cls-001': [v('J-15', 24), v('Z-9S', 0)] };
  writeFileSync(join(root, 'data/classes.json'), JSON.stringify(ids.map((id) => ({ ...rows.get(id), aircraft: to[id] }))));
  const cls = Object.fromEntries(ids.map((id) => [id, { glb: { gear: { armament: ['x'] } } }])), files = buildDecks(root, cls, (m) => said.push(m));
  assert.deepEqual(cls['CN-cls-052D'].glb, { gear: { armament: ['x'] } });
  assert.deepEqual(cls['CN-cls-055'].glb.gear.aircraft, ['Z-20F'], '「ヘリ（…）」の行が「Z-20F」に直っても、機体は残る');
  assert.deepEqual(cls['CN-cls-001'].glb.gear.aircraft, ['J-15'], '搭載数が 0 の機種は、一覧にも出さない');
  assert.deepEqual(files.map((f) => f.path), ['CN-cls-001', 'CN-cls-055'].map((id) => cls[id].glb.deck));
  assert.ok(said.some((m) => m.startsWith('CN-cls-052D')) && said.some((m) => m.startsWith('CN-cls-055')));
});

test('下書きの道具：1 機の艦は置き場所だけを書き換えて of・note を残し、2 機以上の艦は書き換えない', () => {
  const old = decks.get('CN-cls-055'), [a] = old.air, t = JSON.parse(padText('CN-cls-055', a.ac, [12, 0, 0, 'open'], { old }));
  assert.deepEqual(t, { class: 'CN-cls-055', air: [{ ...a, put: [[12, 0, 0, 'open']] }] });
  assert.throws(() => padText('CN-cls-071', 'CN-ac-Z-8', [12, 0, 0, 'open'], { old: decks.get('CN-cls-071') }), /CN-ac-Z-8 2 機.*手で直す/);
  assert.throws(() => padText('CN-cls-055', 'CN-ac-Z-9', [12, 0, 0, 'open'], { old }), /別の機種/);
  assert.deepEqual(JSON.parse(padText('X', 'CN-ac-Z-9', [1, 0, 0, 'open'])), { class: 'X', air: [{ ac: 'CN-ac-Z-9', put: [[1, 0, 0, 'open']] }] });
});

test('軽い形の控え：畳み方・残す部分・元の立体が同じなら同じ形、違えば別の形', () => {
  const s = folds['US-ac-MH-60R'], a = lightAircraft(ROOT, 'US-ac-MH-60R', s, false);
  assert.equal(lightAircraft(ROOT, 'US-ac-MH-60R', { ...s, note: '別の注' }, false), a, '形に効かない所は鍵に入れない');
  assert.notDeepEqual(lightAircraft(ROOT, 'US-ac-MH-60R', s, true).v, a.v);
  assert.equal(planeGlb(ROOT, 'CN-ac-nope'), null);
  for (const id of Object.keys(folds)) assert.ok(planeGlb(ROOT, id), id);
});

test('搭載機の名前：「系」の付いた名も、その機種に結ぶ。全体で当たる名は「／」で分けない', () => {
  assert.equal(acIdOf(db, 'Z-20 系'), 'CN-ac-Z-20');
  assert.equal(acIdOf(db, '系'), null);
  assert.equal(acIdOf(db, 'Z-99 系'), null);
  assert.deepEqual(airIds(db, 'Ka-27／28 系', 'CN'), ['CN-ac-Ka-28']);
  assert.deepEqual(airIds(db, 'MH-60R／MH-60S', 'US'), ['US-ac-MH-60R', 'US-ac-MH-60S']);
  assert.deepEqual(airIds(db, '計', 'US'), []);
  assert.deepEqual(airRows(db, { country: 'CN', aircraft: [{ v: { name: '計' } }, { v: { name: 'Z-9' } }] }, { ac: 'CN-ac-Z-9', of: '計' }).map((c) => c.v.name), ['計']);
});

// ---- 描く側 ----

const T = nodeThree(ROOT);
test('描く側：機体が甲板の高さに乗り、機種ごとに 1 つの面と線にまとまり、立ち上げの切り口を艦と共有する', () => {
  const f = air('CN-cls-003'), clip = { fill: new T.Plane(), line: new T.Plane() }, d = buildDeck(T, f, 158, clip);
  const faces = d.G.children.filter((o) => o.name);
  assert.deepEqual(Array.from(faces, (o) => o.name), f.air.map((a) => deckNode(a.ac)));
  assert.equal(d.count, f.air.reduce((s, a) => s + a.put.length, 0));
  assert.equal(d.G.children.length, f.air.length * 2);
  for (const [i, o] of faces.entries()) {
    assert.equal(o.userData.items.length, f.air[i].put.length);
    assert.equal(o.material.clippingPlanes[0], clip.fill);
    o.userData.items.forEach((it, k) => {
      const [, x, y, z] = f.air[i].put[k], c = it.box.getCenter(new T.Vector3());
      assert.ok(Math.abs(it.box.min.y - y) < 0.06, `${o.name}：車輪が甲板に付く`);
      assert.ok(Math.hypot(c.x - (x - 158), c.z - z) < 3, `${o.name}：書いた所にある`);
    });
  }
  for (const m of d.mats) { assert.equal(m.clippingPlanes[0], clip.line); assert.equal(m.userData.lod(0.5).op, 0, '小さく映るときは線を引かない'); assert.ok(m.userData.lod(12).op > 0.4); }
  // 向き：0 度は機首が艦首（+x）、-90 度は左舷（-z）
  const one = (deg) => { const g = buildDeck(T, { air: [{ ac: 'a', shapes: [{ p: [0, 0, 0, 1000, 0, 0, 0, 100, 0], t: [0, 1, 2], e: [] }], put: [[0, 50, 10, 0, deg]] }] }, 50).G.children[0].geometry.attributes.position; return [g.getX(1), g.getZ(1)].map((x) => Math.round(x * 100) / 100); };
  assert.deepEqual(one(0), [5, 0]);
  assert.deepEqual(one(-90).map((x) => x + 0), [0, -5]);
  disposeDeck(d);
});

test('押した所：機体に当たればその機種の名。機体の間は甲板の後ろへ抜ける。隠していれば当たらない', () => {
  const d = buildDeck(T, air('CN-cls-001'), 153.2), camera = new T.PerspectiveCamera(30, 1.6, 0.5, 6000);
  const v = { T, camera, cur: { G: new T.Group(), L: 306, H: 60 }, deck: d, post: { uniforms: { uHi: { value: 0 }, uDim: { value: 0 }, tH: { value: null } } } }, l = new Lit(v);
  l.setSize(800, 500, 1);
  const at = (x, z) => { camera.position.set(x, 120, z + 0.01); camera.lookAt(x, 0, z); camera.updateMatrixWorld(); return l.pick(400, 250, 800, 500, () => true, 1); };
  const [, x, , z] = air('CN-cls-001').air[0].put.at(-1);
  assert.equal(at(x - 153.2, z), 'air:CN-ac-J-15');
  assert.equal(at(60, -10), null);
  const g = d.G.children[0].geometry;
  assert.deepEqual([g.drawRange.start, g.drawRange.count], [0, Infinity], '描く範囲を元に戻す');
  // 光らせると、組み立てで出した稜線で縁取る
  assert.equal(l.set(['air:CN-ac-J-15']), true);
  assert.equal(l.lineMats.length, 1, '同じ形が並ぶ機種には、陰の線を引かない');
  d.G.visible = false;
  assert.equal(at(x - 153.2, z), null);
  assert.equal(l.set(['air:CN-ac-J-15']), false);
});

// ---- 札 ----

test('札：「艦載機」のまとまりを先頭に置き、機種の link・諸元・その艦級の搭載の値・演出の断りを出す', () => {
  const card = (id, ac) => { const lit = litItems(db, id, partsOf(id), air(id)); return litCardHtml(db, id, lit, lit.items.find((x) => x.key === deckNode(ac))); };
  const lit = litItems(db, 'CN-cls-001', partsOf('CN-cls-001'), air('CN-cls-001')), bar = litBarHtml(lit);
  assert.match(bar, /^<div class="lit-g" role="group" aria-label="艦載機"><button type="button" class="lit-deck" aria-pressed="true" aria-label="甲板に艦載機を並べる">艦載機<\/button><button[^>]*>J-15戦闘機</);
  assert.ok(bar.includes('武装'));
  assert.match(card('CN-cls-001', 'CN-ac-J-15'), /href="#\/[^"]*CN-ac-J-15"/);
  // どの札にも、データの搭載の値の全部・並べた数・演出の断り・機体の形の確度がある。立体と違う型の名があれば、立体の型を断る
  const plain = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const id of decks.keys()) for (const a of air(id).air) {
    const html = card(id, a.ac), text = plain(html), claims = airRows(db, rows.get(id), a), names = [...new Set(claims.map((c) => c.v.name))];
    assert.ok(!/undefined|NaN|\[object/.test(html), `${id} ${a.ac}`);
    for (const c of claims) assert.ok(typeof c.v.count !== 'number' || text.includes(`${c.v.count}`), `${id} ${c.v.name}`);
    assert.ok(text.includes(`甲板の ${a.put.length} 機は一例（並び方と数は演出）。`), text);
    const own = [folds[a.ac].shape, ...(folds[a.ac].same ?? [])];
    assert.ok(a.of || text.includes(`形は ${folds[a.ac].shape}`) || names.every((n) => variantsOf(n).some((v) => own.includes(v))), `${id} ${a.ac}：${names}`);
    if (a.note) assert.ok(text.includes(a.note), `${id} ${a.ac}：${text}`);
    assert.equal(/畳んだ形は(一部)?推定/.test(text), a.put.some(([k]) => folds[a.ac].fold && a.shapes[k] && decks.get(id).air.find((x) => x.ac === a.ac).put.some((p) => p[3] === 'fold')), `${id} ${a.ac}：${text}`);
  }
  assert.equal(shapeNote({ shape: 'J-15', names: ['J-15／J-35', 'J-15D'] }), '形は J-15（J-15D の立体は無い）。');
  assert.equal(shapeNote({ shape: 'J-15', names: ['J-15T／DT'] }), '形は J-15（J-15T／DT の立体は無い）。');
  assert.equal(shapeNote({ shape: 'Z-20F', names: ['Z-20 系'] }), '形は Z-20F。');
  assert.equal(shapeNote({ shape: 'J-35', names: ['J-35'] }), '');
  assert.deepEqual(variantsOf('SH-60J/K/L'), ['SH-60J/K/L', 'SH-60J', 'SH-60K', 'SH-60L']);
  assert.deepEqual(variantsOf('F/A-18E/F').slice(1), ['F/A-18E', 'F/A-18F']);
  assert.deepEqual(variantsOf('F/A-18'), ['F/A-18']);
  assert.equal(shapeNote({ shape: 'SH-60K', names: ['SH-60J/K/L'] }), '');
  assert.equal(shapeNote({ shape: 'Z-9D', names: ['Z-9'] }), '形は Z-9D。', '型の付かない名は、立体の型も含む呼び方');
  assert.equal(shapeNote({ shape: 'Z-10', names: ['陸軍のZ-10'] }), '');
  assert.equal(shapeNote({ shape: 'C-2A', same: ['C-2'], names: ['C-2'] }), '');
  assert.equal(shapeNote({ shape: 'F-35A', names: ['F-35B'] }), '形は F-35A（F-35B の立体は無い）。');
  assert.equal(shapeNote({ shape: 'SH-60K', of: '対潜ヘリ', names: ['対潜ヘリ'] }), '', '機種の書かれていない行に結んだ物は、note で断る');
  // 何機も並ぶ艦では先頭、1・2 機の艦では武装などの後
  const order = (id) => [...litBarHtml(litItems(db, id, partsOf(id), air(id))).matchAll(/role="group" aria-label="([^"]+)"/g)].map((m) => m[1]);
  for (const id of decks.keys()) { const n = air(id).air.reduce((k, a) => k + a.put.length, 0); if (n) assert.equal(order(id).at(n > 2 ? 0 : -1), '艦載機', id); }
  assert.ok(order('CN-cls-055').length > 1);
  assert.equal(shapeNote({ shape: 'MQ-8C', names: ['MQ-8 ファイアスカウト'] }), '形は MQ-8C。');
  // 諸元の要点：割れは 2 つ並べ、ほかの前提の値があれば「ほか」。全幅は畳んだ幅を添える
  const c = (v, role) => ({ v, src: ['X'], conf: 'medium', ...(role ? { role } : {}) });
  assert.deepEqual(acDigest({ specs: { length_m: [c(21), c(22)], span_m: [c(14, '展張'), c(7, '折り畳み')], speed_mach: [c(2)], speed_kmh: [c(2000)], range_km: [c(1000, '通常'), c(2800, '回送')] } }).map((t) => [t.label, t.role, t.text, t.split]), [
    ['全長', '', '21 m・22 m', true], ['全幅', '', '14 m（畳むと 7 m）', false], ['最大速度', '', 'マッハ 2', false], ['航続距離', '通常', '1,000 km ほか', false],
  ]);
  // 出典の欄：機体の形の出典は、各機種の節へ
  const src = deckSourceHtml(db, lit.items);
  for (const a of air('CN-cls-001').air) assert.ok(src.includes(a.ac) && src.includes(acLabel(db.byId.get(a.ac))), a.ac);
  assert.equal(deckSourceHtml(db, []), '');
  assert.deepEqual(acDigest({ specs: {} }), []);
  // 読めなければ、今までの札だけ
  assert.ok(!litBarHtml(litItems(db, 'CN-cls-001', partsOf('CN-cls-001'), null)).includes('艦載機'));
  assert.equal(litItems(db, 'CN-cls-055', { parts: [] }, { air: [{ ac: 'CN-ac-J-15', put: [], shapes: [] }] }).items.length, 0, '載せていない艦級には出さない');
});

test('一覧の「立体で見る」：甲板にある搭載機の行にだけ出し、押すとその機種が見つかる', () => {
  for (const id of decks.keys()) {
    const html = bookBody(db, id), names = [...html.matchAll(/data-lit-list="aircraft" data-lit-name="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(new Set(names), new Set(classes[id].glb.gear.aircraft), id);
    assert.equal(names.length > 0, air(id).air.length > 0, `${id}：甲板に並ぶ機体があれば、搭載機の一覧から開ける`);
    const lit = litItems(db, id, partsOf(id), air(id));
    for (const n of names) assert.ok(findItem(lit, 'aircraft', n)?.deck, `${id} ${n}`);
  }
  const none = raw.classes.find((c) => c.aircraft?.length && !decks.has(c.id)).id;
  assert.ok(!bookBody(db, none).includes('data-lit-list="aircraft"'), none);
});

test('枠：「艦載機」で甲板を空にし、もう 1 度押すか機種を選ぶと並べる。空にすると、光っている機種は消す', () => {
  const d = buildDeck(T, air('CN-cls-001'), 153.2), camera = new T.PerspectiveCamera(30, 1.6, 0.5, 6000);
  const v = { T, camera, cur: { G: new T.Group(), L: 306, H: 60 }, deck: d, target: new T.Vector3(), post: { uniforms: { uHi: { value: 0 }, uDim: { value: 0 }, tH: { value: null } } } };
  camera.position.set(100, 100, 100);
  const l = new Lit(v); v.litOf = () => l;
  const note = { hidden: true }, src = { hidden: true, innerHTML: '' };
  const btn = { attrs: {}, setAttribute(k, x) { this.attrs[k] = x; }, onclick: null }, card = { hidden: true, innerHTML: '' }, hint = {}, bar = { clientWidth: 300, querySelectorAll: () => [], querySelector: () => null };
  const box = { querySelector: (s) => ({ '.lit-card': card, '.lit-hint': hint, '.lit-bar': bar, '.lit-deck': btn })[s] };
  const last = air('CN-cls-001').air.at(-1).ac, name = airClaims(db, rows.get('CN-cls-001'), last)[0].v.name;
  const at = { '.lit': box, '.deck-note': note, '.deck-src': src };
  const open = (more) => mountLit({ dlg: { querySelector: (s) => at[s] ?? null }, v, db, cls: 'CN-cls-001', file: partsOf('CN-cls-001'), air: air('CN-cls-001'), canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 500 }) }, win: { performance: { now: () => 0 } }, reduce: true, goTo() {}, stop() {}, base: () => ({ position: camera.position, target: v.target }), ...more });
  let p = open({ want: { list: 'aircraft', name } });
  assert.ok(d.G.visible && btn.attrs['aria-pressed'] === 'true');
  assert.deepEqual(l.nodes, [deckNode(last)], '一覧から開くと、始めから光る');
  assert.ok(!note.hidden, '機種を選ぶ前から、並びは演出と断る');
  assert.ok(!src.hidden && src.innerHTML.includes('CN-ac-J-15'));
  btn.onclick();
  assert.ok(!d.G.visible && btn.attrs['aria-pressed'] === 'false' && card.hidden && l.nodes === null && note.hidden);
  assert.deepEqual(p.want(), { bare: true });
  btn.onclick();
  assert.ok(d.G.visible);
  btn.onclick();
  const chip = { dataset: { litI: '0' } };
  box.onclick({ target: { closest: (s) => (s === '.lit-chip' ? chip : null) } });
  assert.ok(d.G.visible && btn.attrs['aria-pressed'] === 'true' && l.nodes[0] === 'air:CN-ac-J-15');
  p.close();
  p = open({ want: { bare: true } });
  assert.ok(!d.G.visible && l.nodes === null, '描き場が戻っても、空のまま');
  p.close();
  // 甲板のデータだけ読めないとき：断りも「艦載機」も出さず、頼まれていれば読めなかったと言う
  v.deck = null; at['.lit'] = { querySelector: (s) => (s === '.lit-deck' ? null : box.querySelector(s)) };
  note.hidden = true;
  p = open({ air: null, want: { list: 'aircraft', name: 'Z-18F' } });
  assert.equal(hint.textContent, '艦載機を読み込めませんでした');
  assert.ok(note.hidden && src.hidden && p.want() === null);
  p.close();
});

test('枠：艦載機は枠の間だけ場に置き、閉じる・艦級を替えると片づける。読めなくても艦は出る', () => {
  const s = read('site/js/holo.js');
  assert.match(s, /loadData\(h\.glb\.deck\)\.catch\(\(\) => null\)/);
  assert.match(s, /if \(!data\.glb \|\| !file\) air = null;/, '部分の表が読めなければ、断りの札を出せないので甲板も空にする');
  assert.match(s, /if \(this\.cur !== b\) \{\n\s+this\.setDeck\(null\);/);
  assert.match(s, /export function unmountHoloDialog[\s\S]*v\.setDeck\(null\);/);
  assert.match(read('site/css/site.css'), /\.lit-deck \{[^}]*min-height: 40px/);
  assert.match(read('site/css/site.css'), /\.lit-hint:not\(\.lit-warn\) \{ display: none; \}/, '横向きのスマホでも、読めなかった断りは出す');
  assert.match(s, /keepPace\(t, t - last\)/, '重い端末では細かさを下げる');
});
