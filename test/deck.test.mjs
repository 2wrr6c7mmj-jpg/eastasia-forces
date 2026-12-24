// 甲板の艦載機（空母の立体の甲板に搭載機の立体を並べる）の試験。ネットワークは使わない
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { acIdOf, buildDb, DATA_FILES } from '../site/js/db.js';
import { buildDecks, checkFolds, deckFile, lightAircraft, LIGHT, readDecks } from '../scripts/deck.mjs';
import { creases, cutAtZ, foldBack, foldRotor, foldUp, simplify, weld } from '../scripts/light.mjs';
import { gearFile, readGears } from '../scripts/gear.mjs';
import { glbStats, glbTris } from '../scripts/glb.mjs';
import { nodeThree } from '../scripts/holo.mjs';
import { buildDeck, deckNode, disposeDeck } from '../site/js/deck3d.js';
import { Lit } from '../site/js/lit3d.js';
import { acDigest, findItem, litBarHtml, litCardHtml, litItems } from '../site/js/lit.js';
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
const air = (id) => out.get(classes[id].glb.deck);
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

test('軽い機体：全部の機種で、元の形から 5 cm 以内の大きさを保ち、枚数が上限より少ない。車輪の接地点がある', () => {
  for (const id of Object.keys(folds)) {
    const g = lightAircraft(ROOT, id, folds[id], false), st = glbStats(readFileSync(join(ROOT, 'profiles/aircraft', `${id}.glb`)));
    assert.ok(g.t.length / 3 <= LIGHT.max * 1.2 && g.t.length / 3 > 1200, `${id} ${g.t.length / 3} 枚`);
    assert.ok(g.t.length / 3 < st.tris / 6, `${id}：元の ${st.tris} 枚の 6 分の 1 より少ない`);
    assert.ok(Math.abs(range(g.v, 2)[1] - Math.max(...[...glbTris(readFileSync(join(ROOT, 'profiles/aircraft', `${id}.glb`)))].filter(([k]) => !['panels', 'details', 'stores'].includes(k)).map(([, t]) => range(t, 2)[1]))) < 0.05, `${id} の幅`);
    assert.ok(Math.abs(range(g.v, 1)[0]) < 0.05, `${id}：地面に付く`);
    assert.ok(g.wheels.length > 6, `${id} の車輪`);
    const z = g.wheels.map((w) => w[1]);
    assert.ok(Math.min(...z) < -0.5 && Math.max(...z) > 0.5, `${id}：左右の車輪`);
  }
});

test('畳んだ機体：データの折り畳みの幅に合い、広げた姿より狭い。畳み方の表の誤りを止める', () => {
  checkFolds(ROOT, folds, raw.aircraft);
  const w = (id, f) => { const [a, b] = range(lightAircraft(ROOT, id, folds[id], f).v, 2); return b - a; };
  assert.ok(Math.abs(w('CN-ac-J-15', true) - 7.4) < 0.23, `${w('CN-ac-J-15', true)}`);
  for (const id of Object.keys(folds)) assert.ok(w(id, true) < w(id, false) * 0.75, id);
  const bad = (f, re) => { const t = structuredClone(folds); f(t); assert.throws(() => checkFolds(ROOT, t, raw.aircraft), re); };
  bad((t) => { t['CN-ac-nope'] = t['CN-ac-J-15']; }, /CN-ac-nope.*無い/);
  bad((t) => { t['CN-ac-J-15'].conf = 'D'; }, /conf/);
  bad((t) => { t['CN-ac-J-15'].fold[0].op = 'x'; }, /op は/);
  bad((t) => { delete t['CN-ac-J-15'].fold[0].deg; }, /要る数だけ/);
  bad((t) => { t['CN-ac-J-15'].fold[0].nodes = ['無い']; }, /部分 無い/);
  bad((t) => { t['CN-ac-J-15'].fold[0].z = 5; }, /畳んだ幅.*7\.4 m と 3%/);
});

// ---- 並べ方 ----

test('並べ方：001・002・003 型にあり、搭載機の名前から開ける。数はデータの搭載数まで', () => {
  assert.deepEqual([...decks.keys()], ['CN-cls-001', 'CN-cls-002', 'CN-cls-003']);
  for (const [id, c] of Object.entries(classes)) {
    const f = air(id);
    assert.match(c.glb.deck, new RegExp(`^holo/${id}\\.deck\\.[0-9a-f]{8}\\.json$`));
    assert.ok(f.air.reduce((s, a) => s + a.put.length, 0) >= 14, id);
    for (const n of c.glb.gear.aircraft) assert.ok(rows.get(id).aircraft.some((x) => x.v.name === n), n);
    for (const a of f.air) {
      assert.ok(a.shapes.length <= 2 && a.put.every(([k]) => a.shapes[k]), a.ac);
      for (const s of a.shapes) assert.ok(s.p.every(Number.isInteger) && Math.max(...s.t) < s.p.length / 3 && Math.max(...s.e) < s.p.length / 3);
      for (const [, , y] of a.put) assert.ok(Math.abs(y - (id === 'CN-cls-003' ? 18.8 : 15.3)) < 0.3, `${id} ${a.ac}：甲板の高さ ${y}`);
    }
  }
  assert.ok(gzipSync(JSON.stringify(air('CN-cls-003'))).length < 180 * 1024, '圧縮した大きさ');
});

test('並べ方：甲板の外・傾いた発艦甲板・アイランド・隣の機体・搭載数・書き方の誤りを、どこかまで言って止める', () => {
  const id = 'CN-cls-001', buf = ship(id);
  const run = (put, ac = 'CN-ac-J-15', more = {}) => deckFile(ROOT, id, { class: id, air: [{ ac, put, ...more }] }, folds, buf, rows.get(id), raw.aircraft);
  assert.equal(run([[56, 20.5, -64, 'fold']]).air[0].put.length, 1);
  assert.throws(() => run([[120, -60, 0, 'fold']]), /1 機目（x 120・z -60）の車輪が、平らな甲板の上に無い/);
  assert.throws(() => run([[285, 0, 0, 'fold']]), /平らな甲板の上に無い/, '反り上がった甲板');
  assert.throws(() => run([[120, 13, 0, 'fold']]), /艦の構造（高さ \d+ m）に当たる/);
  assert.throws(() => run([[56, 20.5, -64, 'fold'], [60, 20.5, -64, 'fold']]), /2 機目.*CN-ac-J-15 の 1 機目に重なる/);
  assert.throws(() => run([[120, -60, 0, 'fold'], [120, 13, 0, 'fold']]), /1 機目.*2 機目/s, '誤りはまとめて言う');
  assert.throws(() => run(Array.from({ length: 3 }, (_, i) => [60 + 16 * i, -30, 0, 'fold']), 'CN-ac-Z-9'), /3 機で、データの搭載数 2 を超える/);
  assert.throws(() => run([[56, 20, 0, 'fold']], 'CN-ac-J-20'), /搭載機（aircraft）のどの名前にも当たらない/);
  assert.throws(() => run([[56, 20, 0, '畳む']]), /"fold" か "open"/);
  assert.throws(() => run([[56, 20, 0, 'fold']], 'CN-ac-J-15', { memo: 'x' }), /ac・put/);
  assert.throws(() => deckFile(ROOT, id, { class: 'x', air: [] }, folds, buf, rows.get(id), raw.aircraft), /class（x）/);
  assert.throws(() => buildDecks(ROOT, {}), /艦級の \.glb が無い/);
  assert.deepEqual(readDecks(join(ROOT, 'examples')), { folds: {}, decks: new Map() }, '置き場の無い見本');
});

test('搭載機の名前：「系」の付いた名も、その機種に結ぶ', () => {
  assert.equal(acIdOf(db, 'Z-20 系'), 'CN-ac-Z-20');
  assert.equal(acIdOf(db, '系'), null);
  assert.equal(acIdOf(db, 'Z-99 系'), null);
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
  const [, x, , z] = air('CN-cls-001').air[0].put[12];
  assert.equal(at(x - 153.2, z), 'air:CN-ac-J-15');
  assert.equal(at(60, -10), null);
  const g = d.G.children[0].geometry;
  assert.deepEqual([g.drawRange.start, g.drawRange.count], [0, Infinity], '描く範囲を元に戻す');
  // 光らせると、組み立てで出した稜線で縁取る
  assert.equal(l.set(['air:CN-ac-J-15']), true);
  assert.equal(l.lineMats.length, 2);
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
  const j = card('CN-cls-001', 'CN-ac-J-15'), text = j.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(j, /href="#\/[^"]*CN-ac-J-15"/);
  assert.match(text, /全長 21\.185 m.*全幅 14\.7 m（畳むと 7\.4 m）.*最大速度 マッハ 2\.17/);
  assert.match(text, /この艦級の搭載 .*約 20 .*J-15D ×4/);
  assert.match(text, /甲板の 13 機は一例（並び方と数は演出）。畳んだ形は一部推定（確度 B）。/);
  assert.match(card('CN-cls-002', 'CN-ac-J-15'), /割れ/, '搭載数の割れ（24 と 36）');
  assert.match(card('CN-cls-003', 'CN-ac-J-15'), /J-15T・J-15DT の立体が無いため/);
  for (const id of decks.keys()) for (const a of air(id).air) assert.ok(!/undefined|NaN|\[object/.test(card(id, a.ac)), `${id} ${a.ac}`);
  assert.deepEqual(acDigest({ specs: {} }), []);
  // 読めなければ、今までの札だけ
  assert.ok(!litBarHtml(litItems(db, 'CN-cls-001', partsOf('CN-cls-001'), null)).includes('艦載機'));
  assert.equal(litItems(db, 'CN-cls-055', { parts: [] }, { air: [{ ac: 'CN-ac-J-15', put: [], shapes: [] }] }).items.length, 0, '載せていない艦級には出さない');
});

test('一覧の「立体で見る」：甲板にある搭載機の行にだけ出し、押すとその機種が見つかる', () => {
  const html = bookBody(db, 'CN-cls-001'), names = [...html.matchAll(/data-lit-list="aircraft" data-lit-name="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(names, ['J-15／J-35', 'J-15D', 'Z-18J', 'Z-18F', 'Z-9S']);
  const lit = litItems(db, 'CN-cls-001', partsOf('CN-cls-001'), air('CN-cls-001'));
  for (const n of names) assert.ok(findItem(lit, 'aircraft', n)?.deck, n);
  assert.ok(!bookBody(db, 'CN-cls-075').includes('data-lit-list="aircraft"'));
});

test('枠：「艦載機」で甲板を空にし、もう 1 度押すか機種を選ぶと並べる。空にすると、光っている機種は消す', () => {
  const d = buildDeck(T, air('CN-cls-001'), 153.2), camera = new T.PerspectiveCamera(30, 1.6, 0.5, 6000);
  const v = { T, camera, cur: { G: new T.Group(), L: 306, H: 60 }, deck: d, target: new T.Vector3(), post: { uniforms: { uHi: { value: 0 }, uDim: { value: 0 }, tH: { value: null } } } };
  camera.position.set(100, 100, 100);
  const l = new Lit(v); v.litOf = () => l;
  const btn = { attrs: {}, setAttribute(k, x) { this.attrs[k] = x; }, onclick: null }, card = { hidden: true, innerHTML: '' }, hint = {}, bar = { clientWidth: 300, querySelectorAll: () => [], querySelector: () => null };
  const box = { querySelector: (s) => ({ '.lit-card': card, '.lit-hint': hint, '.lit-bar': bar, '.lit-deck': btn })[s] };
  const p = mountLit({ dlg: { querySelector: (s) => (s === '.lit' ? box : null) }, v, db, cls: 'CN-cls-001', file: partsOf('CN-cls-001'), air: air('CN-cls-001'), canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 500 }) }, win: { performance: { now: () => 0 } }, reduce: true, goTo() {}, stop() {}, base: () => ({ position: camera.position, target: v.target }), want: { list: 'aircraft', name: 'Z-18F' } });
  assert.ok(d.G.visible && btn.attrs['aria-pressed'] === 'true');
  assert.deepEqual(l.nodes, ['air:CN-ac-Z-18'], '一覧から開くと、始めから光る');
  btn.onclick();
  assert.ok(!d.G.visible && btn.attrs['aria-pressed'] === 'false' && card.hidden && l.nodes === null);
  btn.onclick();
  assert.ok(d.G.visible);
  btn.onclick();
  const chip = { dataset: { litI: '0' } };
  box.onclick({ target: { closest: (s) => (s === '.lit-chip' ? chip : null) } });
  assert.ok(d.G.visible && btn.attrs['aria-pressed'] === 'true' && l.nodes[0] === 'air:CN-ac-J-15');
  p.close();
});

test('枠：艦載機は枠の間だけ場に置き、閉じる・艦級を替えると片づける。読めなくても艦は出る', () => {
  const s = read('site/js/holo.js');
  assert.match(s, /loadData\(h\.glb\.deck\)\.catch\(\(\) => null\)/);
  assert.match(s, /if \(!data\.glb\) air = null;/);
  assert.match(s, /if \(this\.cur !== b\) \{\n\s+this\.setDeck\(null\);/);
  assert.match(s, /export function unmountHoloDialog[\s\S]*v\.setDeck\(null\);/);
  assert.match(read('site/css/site.css'), /\.lit-deck \{[^}]*min-height: 40px/);
});
