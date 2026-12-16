// 艦級の立体の部品（装備の形）と配置の試験：
// 基本の形が閉じた立体になる・配置（向き・左右・並び）・部品の無い艦級は今の形のまま・崩れた部品と配置を弾く。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partGeometry, placeParts, PART_KINDS } from '../site/js/holo-parts.js';

/** 三角形の並び（9 個で 1 枚）の符号付きの体積。閉じていて面が外を向いていれば、立体の体積 */
function volume(pos) {
  let v = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.slice(i, i + 9);
    v += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return v;
}
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m ?? ''}：${a} が ${b} ±${tol} でない`);
const box = (over = {}) => ({ shapes: [{ kind: 'box', at: [0, 0, 0], size: [4, 2, 3], ...over }] });

test('部品の形：箱は三角形 12 枚で、底の中心が at、体積は大きさの積（面は外向き）', () => {
  const g = partGeometry(box({ at: [1, 0.5, -2] }));
  assert.equal(g.pos.length, 12 * 9);
  near(volume(g.pos), 24, 1e-9, '体積');
  assert.deepEqual(g.bbox, [[-1, 0.5, -3.5], [3, 2.5, -0.5]]);
  assert.equal(g.wires.length, 0);
});

test('部品の形：円錐台・回転体・筒・多角形の柱・側面の押し出し・板は閉じた立体で、体積が式と合う', () => {
  near(volume(partGeometry({ shapes: [{ kind: 'frustum', at: [0, 0, 0], r0: 1, r1: 1, h: 2, n: 64 }] }).pos), Math.PI * 2, 0.02, '円柱');
  near(volume(partGeometry({ shapes: [{ kind: 'frustum', at: [0, 0, 0], r0: 2, r1: 1, h: 3, n: 64 }] }).pos), (Math.PI * 3 * (4 + 2 + 1)) / 3, 0.06, '円錐台');
  // 横向きの円柱（軸は x）：x の範囲が h
  const fx = partGeometry({ shapes: [{ kind: 'frustum', at: [1, 2, 3], r0: 0.5, r1: 0.5, h: 4, n: 16, axis: 'x' }] });
  near(fx.bbox[0][0], 1, 1e-9); near(fx.bbox[1][0], 5, 1e-9); near(fx.bbox[1][1], 2.5, 1e-9);
  // 回転体：半球に近い形（上が閉じる）
  const prof = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * (Math.PI / 2); prof.push([Math.cos(a), Math.sin(a)]); }
  near(volume(partGeometry({ shapes: [{ kind: 'lathe', at: [0, 0, 0], prof, n: 48 }] }).pos), (2 / 3) * Math.PI, 0.03, '半球');
  // 筒：斜めに置いても体積は同じ
  near(volume(partGeometry({ shapes: [{ kind: 'tube', a: [0, 0, 0], b: [3, 4, 0], r: 0.5, n: 48 }] }).pos), Math.PI * 0.25 * 5, 0.02, '筒');
  // 多角形の柱（上から見た形、上を 0.5 倍に細める）：角錐台
  const ring = [[-2, -2], [2, -2], [2, 2], [-2, 2]];
  near(volume(partGeometry({ shapes: [{ kind: 'prism', ring, y: [0, 3], top: 0.5 }] }).pos), (3 * (16 + 8 + 4)) / 3, 1e-6, '角錐台');
  // 側面の押し出し：凹んだ形（L 字）でも閉じる。面積 3 × 幅 2
  const poly = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]];
  near(volume(partGeometry({ shapes: [{ kind: 'extrude', poly, z: [-1, 1] }] }).pos), 6, 1e-9, 'L 字');
  // 向きが逆回りの多角形でも外向き
  near(volume(partGeometry({ shapes: [{ kind: 'extrude', poly: poly.slice().reverse(), z: [-1, 1] }] }).pos), 6, 1e-9, 'L 字（逆回り）');
  // 板：正面は法線の向き。右舷（az 90）を向く板は、表が at の z、裏が厚さの分だけ内側
  const pn = partGeometry({ shapes: [{ kind: 'panel', at: [0, 5, 4], size: [3, 2], normal: { az: 90, el: 0 }, t: 0.2 }] });
  near(volume(pn.pos), 1.2, 1e-9, '板');
  near(pn.bbox[1][2], 4, 1e-9); near(pn.bbox[0][2], 3.8, 1e-9); near(pn.bbox[0][0], -1.5, 1e-9); near(pn.bbox[1][1], 6, 1e-9);
  // 上を向いた板（el 90）は水平
  const up = partGeometry({ shapes: [{ kind: 'panel', at: [0, 5, 0], size: [3, 2], normal: { az: 0, el: 90 }, t: 0.2 }] });
  near(up.bbox[1][1], 5, 1e-9); near(up.bbox[0][1], 4.8, 1e-9);
});

test('部品の形：線（wire）は面を作らず、点を順に結ぶ（closed で閉じる）。未知の種類は止める', () => {
  const g = partGeometry({ shapes: [{ kind: 'wire', pts: [[0, 0, 0], [0, 3, 0], [1, 3, 0]], closed: true }] });
  assert.equal(g.pos.length, 0);
  assert.equal(g.wires.length, 3 * 6);
  assert.deepEqual(g.bbox, [[0, 0, 0], [1, 3, 0]]);
  assert.throws(() => partGeometry({ shapes: [{ kind: 'sphere' }] }), /形の種類/);
  assert.throws(() => partGeometry({ shapes: [] }), /形が無い/);
  assert.deepEqual([...PART_KINDS].sort(), ['box', 'extrude', 'frustum', 'lathe', 'panel', 'prism', 'tube', 'wire']);
});

test('配置：x は艦尾からの m を立体の x に写し、yaw 90 で部品の前が右舷を向く。mirror は左舷にも同じ物（面は外向きのまま）', () => {
  const parts = { 'gen-a': { shapes: [{ kind: 'box', at: [1, 0, 0], size: [2, 1, 1] }] } };
  const X = (x) => x - 50;
  const one = placeParts([{ part: 'gen-a', at: [60, 7, 3] }], parts, { X });
  assert.equal(one.length, 1);
  assert.deepEqual(one[0].at, [10, 7, 3]);
  assert.deepEqual(one[0].bbox, [[10, 7, 2.5], [12, 8, 3.5]]);
  const turned = placeParts([{ part: 'gen-a', at: [60, 7, 3], yaw: 90 }], parts, { X })[0];
  near(turned.bbox[0][2], 3, 1e-9); near(turned.bbox[1][2], 5, 1e-9); near(turned.bbox[0][0], 9.5, 1e-9);
  const pair = placeParts([{ part: 'gen-a', at: [60, 7, 3], yaw: 90, mirror: true }], parts, { X });
  assert.equal(pair.length, 2);
  near(pair[1].bbox[1][2], -3, 1e-9); near(pair[1].bbox[0][2], -5, 1e-9);
  near(volume(pair[0].pos), 2, 1e-9); near(volume(pair[1].pos), 2, 1e-9, '左舷の体積（面の向き）');
  assert.deepEqual(pair[1].at, [10, 7, -3]);
  // 中心線の上（z=0）で mirror を書いても 1 つ
  assert.equal(placeParts([{ part: 'gen-a', at: [60, 7, 0], mirror: true }], parts, { X }).length, 1);
  // tilt：原点を通る左右の軸のまわりに後ろへ倒す（上の端が部品の後ろへ寄る）。倒してから yaw で回す
  // 下の端が原点の高さにある板でも見る：上の端だけが後ろへ動き、表の下の端は動かない（倒す向きが逆なら、上の端は前へ出る）
  const foot = { 'gen-f': { shapes: [{ kind: 'panel', at: [0, 1, 0], size: [4, 2], normal: { az: 0, el: 0 }, t: 0.1 }] } };
  const lean = placeParts([{ part: 'gen-f', at: [60, 7, 3], tilt: 30 }], foot, { X })[0];
  near(lean.bbox[1][0], 10, 1e-9, '倒した板の一番前は、表の下の端（動かない）'); near(lean.bbox[0][0], 10 - 2 * Math.sin(Math.PI / 6) - 0.1 * Math.cos(Math.PI / 6), 1e-6, '上の端は 1 m 後ろへ寄る');
  near(lean.bbox[1][1], 7 + 2 * Math.cos(Math.PI / 6), 1e-6, '上の端の高さ');
  const board = { 'gen-b': { shapes: [{ kind: 'panel', at: [0, 0, 0], size: [4, 2], normal: { az: 0, el: 0 }, t: 0.1 }] } };
  const up = placeParts([{ part: 'gen-b', at: [60, 7, 3] }], board, { X })[0];
  near(up.bbox[1][1] - up.bbox[0][1], 2, 1e-9, '立てた板の高さ'); near(up.bbox[1][0], 10, 1e-9, '立てた板の表は原点');
  const back = placeParts([{ part: 'gen-b', at: [60, 7, 3], tilt: 30 }], board, { X })[0];
  near(back.bbox[1][1], 7 + Math.cos(Math.PI / 6), 0.06, '倒した板の上の端の高さ'); near(back.bbox[0][0], 10 - Math.sin(Math.PI / 6) - 0.1 * Math.cos(Math.PI / 6), 0.01, '上の端は後ろ（艦尾の側）へ寄る');
  near(back.bbox[0][2], 1, 1e-9); near(back.bbox[1][2], 5, 1e-9, '左右の幅は変わらない');
  // 倒してから右舷へ向ける（yaw 90）：上の端は左舷の側（部品の後ろ）へ寄る。mirror の左舷の板は、その鏡の形
  const side = placeParts([{ part: 'gen-b', at: [60, 7, 3], tilt: 30, yaw: 90, mirror: true }], board, { X });
  near(side[0].bbox[0][2], 3 - Math.sin(Math.PI / 6) - 0.1 * Math.cos(Math.PI / 6), 0.01, '右舷を向けた板の上の端は内へ寄る'); near(side[0].bbox[1][0] - side[0].bbox[0][0], 4, 1e-9);
  near(side[1].bbox[1][2], -side[0].bbox[0][2], 1e-9); near(side[1].bbox[0][2], -side[0].bbox[1][2], 1e-9, '左舷の板は鏡の形');
});

test('配置：高さ（y）が null なら、その位置の真下の面へ落とす。並び（grid）は端を含めて等分', () => {
  const parts = { 'gen-a': { shapes: [{ kind: 'box', at: [0, 0, 0], size: [1, 1, 1] }] } };
  const seen = [];
  const dropY = (x, z) => { seen.push([x, z]); return 5 + z; };
  const a = placeParts([{ part: 'gen-a', at: [10, null, 2] }], parts, { X: (x) => x, dropY });
  assert.deepEqual(a[0].at, [10, 7, 2]);
  const g = placeParts([{ part: 'gen-a', grid: { x: [10, 16], z: [-2, 2], n: [4, 3] }, y: null }], parts, { X: (x) => x, dropY });
  assert.equal(g.length, 12);
  assert.deepEqual(g.map((p) => p.at[0]).filter((v, i, s) => s.indexOf(v) === i), [10, 12, 14, 16]);
  assert.deepEqual(g.slice(0, 3).map((p) => p.at[2]), [-2, 0, 2]);
  assert.deepEqual(g[0].at, [10, 3, -2]);
  // 1 列だけの並びは範囲の中央
  assert.deepEqual(placeParts([{ part: 'gen-a', grid: { x: [10, 16], z: [0, 0], n: [1, 1] }, y: 4 }], parts, { X: (x) => x })[0].at, [13, 4, 0]);
  // 落とす先を渡さずに null は止める。無い部品も止める
  assert.throws(() => placeParts([{ part: 'gen-a', at: [10, null, 2] }], parts, { X: (x) => x }), /高さ/);
  assert.throws(() => placeParts([{ part: 'gen-x', at: [10, 1, 2] }], parts, { X: (x) => x }), /部品/);
});

// ---- 組み立て（buildHolo）に部品を置く ----
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { threeBundle } from '../scripts/holo.mjs';
import { buildHolo as buildShape } from '../site/js/holo-geom.js';
import { holoDigest } from './holo-digest.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ships = JSON.parse(readFileSync(join(ROOT, 'profiles/holo/ships.json'), 'utf8'));
let threeCache;
function THREE() {
  if (!threeCache) { const ctx = {}; ctx.globalThis = ctx; ctx.self = ctx; vm.createContext(ctx); vm.runInContext(threeBundle(ROOT).buf.toString('utf8'), ctx); threeCache = ctx.THREE; }
  return threeCache;
}
const ship = (id) => structuredClone(ships.find((s) => s.id === id));
const partMeshes = (b) => { const o = []; b.G.traverse((m) => { if (m.isMesh && m.userData.part) o.push(m); }); return o; };

test('部品を置く：高さを書かない部品は甲板の上に載り、囲みの中の側面図の柱を作らない（二重に出さない）。右舷は z が +', () => {
  const T = THREE();
  // 052C 型で、今の形が側面図から作る上の段の柱（装備の出っ張り）を部品に置き換える。
  // 艦首の甲板を下げた範囲（hull.top）は側面図の柱を作らないので、hull.top を外した平面で組む（試すのは主砲の所の上下の柱）
  const noTop = (x) => { delete x.plan.hull.top; return x; };
  const s0 = noTop(ship('CN-cls-052C'));
  const b0 = buildShape(T, s0);
  assert.equal(b0.parts.length, 0);
  const low = Math.min(...b0.auto.map((a) => a.y0));
  const st = b0.auto.filter((a) => a.rb - a.ra > 3 && a.rb - a.ra < 15 && a.y0 > low + 1).sort((p, q) => q.ra - p.ra)[0];
  assert.ok(st, '試験に使う柱がある');
  const xm = (st.ra + st.rb) / 2, len = st.rb - st.ra + 2;
  const over = (a, box) => a.ra < xm && a.rb > xm && Math.min(a.y1, box[1]) - Math.max(a.y0, box[0]) > 0.5;
  assert.ok(b0.auto.some((a) => over(a, [st.y0, st.y0 + 6])), '部品が無ければ柱がある');
  const s = noTop(ship('CN-cls-052C'));
  s.parts = { 'gen-t': { shapes: [{ kind: 'box', at: [0, 0, 0], size: [len, 6, 4] }] }, 'gen-s': { shapes: [{ kind: 'box', at: [0, 0, 0], size: [1, 1, 1] }] } };
  // 1 つ目は高さを書く（柱の上の段）。2 つ目は書かない（船体の上の面へ落ちる。側面図から作る柱には落ちない）
  s.fit = { mounts: [{ part: 'gen-t', at: [xm - b0.xa, st.y0, 0] }, { part: 'gen-s', at: [8, null, 3] }] };
  const b = buildShape(T, s);
  assert.equal(b.parts.length, 2);
  const [p, q] = b.parts;
  near(p.at[0], xm, 1e-6, '立体の x（艦尾からの m を写す）');
  assert.equal(p.at[1], st.y0);
  // 囲みの中に側面図の柱が残らない。囲みより下の柱（下の段）は残る
  assert.deepEqual(b.auto.filter((a) => over(a, [p.bbox[0][1], p.bbox[1][1]])), []);
  assert.ok(b.auto.some((a) => a.ra < xm && a.rb > xm && a.y1 <= st.y0 + 0.01), '下の段の柱は残る');
  const deckY = b.deck[Math.round(((q.at[0] - b.xa) / (b.xb - b.xa)) * (b.deck.length - 1))];
  near(q.at[1], deckY, 0.3, '高さを書かない部品の底は甲板');
  // 部品の面は部品の印を持ち、右舷に置いた物は z が +
  const ms = partMeshes(b);
  assert.deepEqual(ms.map((m) => m.userData.part).sort(), ['gen-s', 'gen-t']);
  const sm = ms.find((m) => m.userData.part === 'gen-s');
  assert.equal(sm.geometry.attributes.position.count, 36);
  assert.ok(q.at[2] === 3 && sm.geometry.attributes.position.getZ(0) > 2);
  // 部品の稜線が線に入る（箱 1 つで稜線 12 本。面の上の細い線は部品に引かない）
  // 薄い物（高さ 0.5 m 未満）は囲みを取らないので、側面図の柱は変わらず、増えるのは部品の稜線だけ
  const s1 = noTop(ship('CN-cls-052C')); s1.parts = { 'gen-f': { shapes: [{ kind: 'box', at: [0, 0, 0], size: [1, 0.4, 1] }] } }; s1.fit = { mounts: [{ part: 'gen-f', at: [8, null, 3] }] };
  const b1 = buildShape(T, s1);
  assert.equal(b1.segs.b, b0.segs.b + 12);
  assert.equal(b1.segs.sw, b0.segs.sw);
});

test('部品を置く：配置が空・部品が無い艦級の形は今までと同じ。船体の外で高さを決められない配置は止める', () => {
  const T = THREE();
  for (const id of ['CN-cls-052C', 'CN-cls-055']) {
    const a = holoDigest(buildShape(T, ship(id)));
    const s = ship(id); s.parts = {}; s.fit = { mounts: [] };
    assert.deepEqual(holoDigest(buildShape(T, s)), a, id);
  }
  const s = ship('CN-cls-055');
  s.parts = { 'gen-s': { shapes: [{ kind: 'box', at: [0, 0, 0], size: [1, 1, 1] }] } };
  s.fit = { mounts: [{ part: 'gen-s', at: [90, null, 60] }] };
  // 置けない部品は飛ばして知らせる（画面は残りを描く。公開の出力の組み立てはこれを見て止める）
  const be = buildShape(T, s);
  assert.equal(be.parts.length, 0);
  assert.equal(be.partErrors.length, 1);
  assert.match(be.partErrors[0], /面が無く/);
  assert.throws(() => holoFitBuild(T, s, 'CN-cls-055'), /置けない部品がある/);
  assert.deepEqual(buildShape(T, ship('CN-cls-055')).partErrors, []);
  // 平面のある艦級：ブロックの屋根に落ちる（格納庫 x 26〜52 の上は甲板より高い）
  s.fit = { mounts: [{ part: 'gen-s', at: [40, null, 0] }, { part: 'gen-s', at: [10, null, 0] }] };
  const b = buildShape(T, s);
  assert.ok(b.parts[0].at[1] > b.parts[1].at[1] + 3, `格納庫の上 ${b.parts[0].at[1]} は艦尾の甲板 ${b.parts[1].at[1]} より高い`);
});

// ---- 部品と配置のデータ（profiles/parts・profiles/fit）の確かめと、公開の出力 ----
import { readdirSync } from 'node:fs';
import { buildHolo as buildOut, holoPart, holoFit, holoFitBuild, holoWallPanels, holoWallPanelProblems, wallPanelPart, WALL_PANEL_GAP, loadParts, HOLO_MAX_TRIS, FIT_MAX_MOUNTS, PART_MAX_POINTS, PLAN_SAT_CREDIT } from '../scripts/holo.mjs';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, cpSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { holoPartsHtml } from '../site/js/profile.js';

const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const classIds = new Set(readJson('data/classes.json').map((c) => c.id));
const equipmentIds = new Set(readJson('data/equipment.json').map((e) => e.id));
const fits = readdirSync(join(ROOT, 'profiles/fit')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
let outCache;
const out = () => (outCache ??= buildOut(ROOT, classIds));
const dataOf = (id) => JSON.parse(out().files.find((f) => f.path === out().index.classes[id].data).buf.toString('utf8'));

test('部品と配置の出力：配置のある艦級だけが、使う部品の形と配置を立体のデータに持つ。部品は装備の ID か gen- で、三角形は上限まで', () => {
  const T = THREE();
  assert.ok(fits.includes('CN-cls-055'));
  for (const [id, row] of Object.entries(out().index.classes)) {
    const d = dataOf(id);
    if (!fits.includes(id)) { assert.equal(d.fit, undefined, id); assert.equal(d.parts, undefined, id); assert.equal(row.parts, undefined, id); continue; }
    const used = new Set(d.fit.mounts.map((m) => m.part));
    assert.deepEqual(Object.keys(d.parts).sort(), [...used].sort(), `${id}：使う部品だけを送る`);
    for (const pid of used) assert.ok(equipmentIds.has(pid) || pid.startsWith('gen-'), `${id}：${pid}`);
    // 出典・確度・補足は画面に送らない（形と位置だけ）
    for (const p of Object.values(d.parts)) assert.deepEqual(Object.keys(p), ['shapes']);
    for (const m of d.fit.mounts) assert.ok(Object.keys(m).every((k) => ['part', 'at', 'grid', 'y', 'yaw', 'tilt', 'mirror'].includes(k)), JSON.stringify(m));
    const b = buildShape(T, d);
    let tris = 0; b.G.traverse((o) => { if (o.isMesh && !o.isLineSegments2) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
    assert.ok(tris <= HOLO_MAX_TRIS, `${id}：三角形 ${tris}`);
    assert.ok(b.parts.length >= d.fit.mounts.length);
    for (const p of b.parts) assert.ok(p.bbox.flat().every(Number.isFinite), `${id}：${p.id}`);
    assert.equal(typeof row.parts.text, 'string');
  }
});

test('055 型の配置：主砲は前の甲板、近接防御の機関砲は 01 甲板、HHQ-10 は格納庫の屋根に載る。VLS は区画のふたの面（薄い板）と縁の線で、上部構造に埋まらない', () => {
  const T = THREE();
  const d = dataOf('CN-cls-055');
  const b = buildShape(T, d);
  assert.deepEqual(b.partErrors, []);
  const by = (id) => b.parts.filter((p) => p.id === id);
  const X = (x) => b.xa + (x * (b.xb - b.xa)) / 179.5;
  const gun = by('CN-eq-H-PJ-45'); assert.equal(gun.length, 1);
  near(gun[0].at[0], X(149.6), 1e-6); near(gun[0].at[1], 7.7, 0.4, '主砲の底は甲板'); assert.equal(gun[0].at[2], 0);
  assert.ok(gun[0].bbox[1][0] > X(158), '砲身は艦首の向き');
  // 囲みは胴（砲塔）だけ：砲身の下の甲板の柱は、部品を置く前と同じに残る
  assert.ok(gun[0].core[1][0] < X(153.2), `胴の前の端 ${gun[0].core[1][0]}`);
  const bare = structuredClone(d); delete bare.fit; delete bare.parts;
  const under = (bb) => bb.auto.filter((a) => a.ra < X(155) && a.rb > X(157) && a.y0 < 8).length;
  assert.ok(under(buildShape(T, bare)) > 0 && under(b) === under(buildShape(T, bare)), '砲身の下の柱');
  // 高さは写真の値と合う（機関砲の上の端 14.3 m、ドームの中心 前 11.5・後 17.5 m）
  const ciws = by('CN-eq-1130')[0]; near(ciws.at[1], 10.2, 1e-6); near(ciws.bbox[1][1], 14.5, 0.05, '機関砲の上の端'); // 台の屋根は 10.2 m（段）。#40 のときは側面図の 10.0 m に置き、上の端は 14.3 m だった
  const ram = by('CN-eq-HHQ-10')[0]; near(ram.at[1], 10.6, 0.3, 'HHQ-10 の底は格納庫の屋根');
  near((ram.bbox[0][0] + ram.bbox[1][0]) / 2, ram.at[0], 0.01, 'HHQ-10 の箱は台の真上');
  const domes = by('gen-satcom-dome-2m3').sort((p, q) => q.at[0] - p.at[0]); assert.equal(domes.length, 2);
  near(domes[0].at[1] + 2.45, 11.5, 0.25, '前のドームの中心'); near(domes[0].at[2], 5.4, 1e-9);
  near(domes[0].bbox[1][1], 12.6, 0.25, '前のドームの上の端（写真で約 12.4 m）');
  near(domes[1].at[1] + 2.45, 17.5, 0.25, '後ろのドームの中心');
  // VLS の区画：ふたの面（厚さ 0.12 m の薄い板）と縁の線。後ろの区画は格納庫（〜52 m）と中央の上部構造（61 m〜）の間に収まり、甲板（側面図の上の線）のすぐ上
  for (const [id, x0, x1] of [['gen-055-vls-fwd', 129.8, 140.1], ['gen-055-vls-aft', 52.0, 60.6]]) {
    const v = by(id)[0];
    near(v.bbox[0][0], X(x0), 0.05, id); near(v.bbox[1][0], X(x1), 0.05, id);
    const pg = partGeometry(readJson(`profiles/parts/${id}.json`));
    assert.ok(pg.pos.length > 0 && pg.wires.length > 0, `${id} は面（ふた）と線を持つ（.glb に面が入る）`);
    assert.ok(v.core && v.core[1][1] - v.core[0][1] < 0.5, `${id} の胴は薄い（側面図の柱を消さない）`);
    // 側面図の上の線（区画の中の 5 か所で一番高い所）
    const P = d.outline, topAt = (x) => { let t = -1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], c = P[i]; if ((a[0] <= x) !== (c[0] <= x)) t = Math.max(t, a[1] + ((c[1] - a[1]) * (x - a[0])) / (c[0] - a[0])); } return t; };
    const top = Math.max(...[0.1, 0.3, 0.5, 0.7, 0.9].map((u) => topAt(X(x0 + (x1 - x0) * u))));
    assert.ok(v.bbox[1][1] > top && v.bbox[1][1] < top + 0.3, `${id}：ふたの面の上 ${v.bbox[1][1]} は甲板 ${top} のすぐ上`);
    assert.ok(v.bbox[0][1] > top - 0.3, `${id}：ふたの下 ${v.bbox[0][1]} が甲板 ${top} に深く埋まらない`);
  }
  // 後ろの区画（52.0〜60.6 m）と前後が重なる平面のブロックは、区画の載る甲板（屋根が区画の線より低い段のブロック）だけ
  const aftY = by('gen-055-vls-aft')[0].bbox[1][1];
  const over = ship('CN-cls-055').plan.blocks.filter((k) => !(k.x[1] <= 52.0 || k.x[0] >= 60.6));
  assert.ok(over.length >= 1 && over.every((k) => k.levels && k.levels.at(-1).y <= aftY + 1e-6), '後ろの区画が平面のブロックに埋まる');
  // レーダーの面（346B）：前の斜めの面に 2 枚、後ろの斜めの面に 2 枚。どの板も、表の真ん中と 4 隅が壁の面のすぐ外（0.02〜0.35 m）にある
  // （壁から浮いたり、壁に埋まったり、壁の縁からはみ出したりしていない）
  const fit = readJson('profiles/fit/CN-cls-055.json').mounts.filter((m) => m.part === 'CN-eq-346B');
  const faces = by('CN-eq-346B'); assert.equal(faces.length, 4); assert.equal(fit.length, 2);
  assert.equal(readJson('profiles/parts/CN-eq-346B.json').placeholder, true, '346B は大きさを抑えた単純な板なので、推定の形の印を付ける');
  const walls = []; b.G.traverse((o) => { if (o.isMesh && o.userData.planLevels) walls.push(o); });
  assert.ok(d.fit.mounts.filter((m) => m.part === 'CN-eq-346B').every((m) => m.tilt > 0), '画面へ送る配置に 346B の傾き（tilt）が無い');
  // 実際に置かれた板の頂点から確かめる（配置の数から点を作り直さない）：板の 8 つの角のうち外を向く 4 つが表の面
  const placed = placeParts(d.fit.mounts.filter((m) => m.part === 'CN-eq-346B'), d.parts, { X });
  assert.equal(placed.length, 4);
  const ray = new T.Raycaster();
  for (const pl of placed) {
    const V = []; for (let i = 0; i < pl.pos.length; i += 3) { const v = new T.Vector3(pl.pos[i], pl.pos[i + 1], pl.pos[i + 2]); if (!V.some((q) => q.distanceTo(v) < 1e-6)) V.push(v); }
    assert.equal(V.length, 8);
    // 板の法線：一番広い三角の法線を、舷の外（中心線から離れる向き）へ向ける
    let n = null, area = 0;
    for (let i = 0; i < pl.pos.length; i += 9) { const a = new T.Vector3(pl.pos[i], pl.pos[i + 1], pl.pos[i + 2]), e1 = new T.Vector3(pl.pos[i + 3], pl.pos[i + 4], pl.pos[i + 5]).sub(a), e2 = new T.Vector3(pl.pos[i + 6], pl.pos[i + 7], pl.pos[i + 8]).sub(a), c = e1.cross(e2); if (c.length() > area) { area = c.length(); n = c.normalize(); } }
    if (Math.sign(n.z) !== Math.sign(pl.at[2])) n.negate();
    assert.ok(n.y > 0.2, `板が上を向いて倒れていない（法線の上向きの成分 ${n.y.toFixed(2)}）`);
    const front = V.slice().sort((p, q) => q.dot(n) - p.dot(n)).slice(0, 4), mid = front.reduce((acc, v) => acc.add(v), new T.Vector3()).multiplyScalar(0.25);
    for (const p of [mid, ...front.map((v) => mid.clone().lerp(v, 0.96))]) {
      ray.set(p.clone().addScaledVector(n, 1), n.clone().negate());
      const hit = ray.intersectObjects(walls, false)[0];
      assert.ok(hit && hit.distance - 1 > 0.02 && hit.distance - 1 < 0.35, `レーダーの面（${pl.at.map((v) => v.toFixed(1))}）の表の点が壁の面から ${hit ? (hit.distance - 1).toFixed(2) : '∞'} m`);
    }
  }
  // 前の 2 枚は艦橋の前の両舷、後ろの 2 枚は艦橋の後ろの両舷で、前を向く成分・後ろを向く成分がある
  assert.ok(fit.some((m) => m.yaw > 0 && m.yaw < 90 && m.at[0] > 110) && fit.some((m) => m.yaw > 90 && m.yaw < 180 && m.at[0] < 106));
  // ホイップ：後ろの上部構造に 4 本（屋根から 7.5 m）、中央の上部構造の屋根に長い 1 本（9 m、後ろへ 6° 倒れる）。根元は屋根の面、線の先は写真の高さ
  const whips = by('gen-whip-7m5'), long = by('gen-whip-9m');
  assert.equal(by('gen-whip-10m').length, 0);
  assert.equal(whips.length, 4); assert.equal(long.length, 1);
  // 後ろ寄りの 2 本は下の段の屋根（13.2 m）、前寄りの 2 本は上の段の屋根（15.2 m）。斜めの壁の途中に落ちていない
  whips.sort((p, q) => p.at[0] - q.at[0]);
  whips.forEach((w, i) => { const roof = i < 2 ? 13.2 : 15.2; near(w.bbox[1][1] - w.at[1], 7.5, 1e-6, 'ホイップの長さ'); near(w.at[1], roof, 0.02, `ホイップ ${i} の根元は屋根`); near(w.bbox[1][1], roof + 7.5, 0.02, `ホイップ ${i} の先`); });
  near(long[0].at[1], 15.0, 0.05, '長いホイップの根元は中央の上部構造の屋根'); near(long[0].bbox[1][1], 23.95, 0.05, '長いホイップの先（写真で約 23.9 m）');
  near(long[0].at[0], X(80.3), 1e-6, '長いホイップの根元の前後');
  assert.ok(long[0].bbox[0][0] < X(79.5) && long[0].bbox[0][0] > X(79.2), `長いホイップの先は後ろへ倒れる（${long[0].bbox[0][0]}）`);
  // デコイ発射機（726）：格納庫の屋根の両舷に 2 基ずつ（4 基）。後ろの上部構造（半幅 5.0 m）のわきで、屋根（10.7 m）に載る
  const decoy = by('CN-eq-726').sort((p, q) => p.at[0] - q.at[0] || p.at[2] - q.at[2]); assert.equal(decoy.length, 4);
  decoy.forEach((p, i) => {
    near(p.at[0], X(i < 2 ? 41.0 : 46.0), 1e-6, '726 の前後'); near(Math.abs(p.at[2]), 6.85, 1e-6, '726 の左右');
    near(p.at[1], 10.7, 0.02, '726 は格納庫の屋根に載る'); near(p.bbox[1][1], 12.4, 0.05, '726 の上の端（写真で約 12.1〜12.3 m）');
    assert.ok(Math.min(Math.abs(p.bbox[0][2]), Math.abs(p.bbox[1][2])) > 5.0 && Math.max(Math.abs(p.bbox[0][2]), Math.abs(p.bbox[1][2])) < 9.44, '726 は後ろの上部構造の壁と舷の間');
  });
  assert.deepEqual(decoy.map((p) => Math.sign(p.at[2])), [-1, 1, -1, 1], '726 は両舷に 1 基ずつ');
});

test('壁に貼る板（板と線だけの部品）：配置のある全艦級で、板の表が壁の面のすぐ外にある。浮き・埋まり・向きの違い・はみ出し・高さなしを止める', () => {
  const T = THREE();
  // 壁に貼る板の部品：形が板と線だけ。台や支柱を持つ部品（回るアンテナ）や、線だけの部品は当たらない
  const panel = { kind: 'panel', at: [0, 0, 0], size: [2, 2], normal: { az: 0, el: 0 } };
  assert.equal(wallPanelPart({ shapes: [panel] }), true);
  assert.equal(wallPanelPart({ shapes: [panel, { kind: 'wire', pts: [[0, 0, 0], [0, 1, 0]] }] }), true);
  assert.equal(wallPanelPart({ shapes: [panel, { kind: 'tube', a: [0, -3, 0], b: [0, 0, 0], r: 0.2 }] }), false);
  assert.equal(wallPanelPart({ shapes: [{ kind: 'wire', pts: [[0, 0, 0], [0, 1, 0]] }] }), false);
  assert.equal(wallPanelPart(undefined), false);
  assert.equal(wallPanelPart(readJson('profiles/parts/CN-eq-346B.json')), true);
  assert.equal(wallPanelPart(readJson('profiles/parts/CN-eq-1130.json')), false);
  // 配置のある全艦級：板を置いた艦級は、どの板も壁のすぐ外（公開の出力の組み立てが同じ確かめを掛ける）
  let n = 0;
  for (const id of fits) n += holoWallPanels(T, dataOf(id), id);
  assert.equal(holoWallPanels(T, dataOf('CN-cls-055'), 'CN-cls-055'), 4);
  assert.ok(n >= 4);
  // 配置の無い艦級・板の無い配置は 0
  { const d = dataOf('CN-cls-055'); delete d.fit; delete d.parts; assert.equal(holoWallPanels(T, d, 'x'), 0); }
  { const d = dataOf('CN-cls-055'); d.fit.mounts = d.fit.mounts.filter((m) => m.part !== 'CN-eq-346B'); assert.equal(holoWallPanels(T, d, 'x'), 0); }
  // 055 の前の板（艦橋の前の斜めの面）を崩す
  // 止めない版（holoWallPanelProblems。holo_fit.py check の警告が使う）は、止める版と同じ式・同じ閾値で、同じ最初の問題を返す
  const bad = (f, re) => {
    const d = dataOf('CN-cls-055'); const m = d.fit.mounts.find((q) => q.part === 'CN-eq-346B' && q.at[0] > 110); f(m, d);
    let err; try { holoWallPanels(T, d, 'CN-cls-055'); } catch (e) { err = e; }
    assert.match(err?.message ?? '', re);
    const r = holoWallPanelProblems(T, d);
    assert.ok(r.problems.length >= 1, '止まる配置は、問題の一覧にも出る');
    assert.equal(err.message, `CN-cls-055：配置（fit）：${r.problems[0]}`);
  };
  // 問題が無い配置は、止める版の板の数と同じ数で問題が空
  assert.deepEqual(holoWallPanelProblems(T, dataOf('CN-cls-055')), { n: 4, problems: [] });
  assert.deepEqual(holoWallPanelProblems(T, { ...dataOf('CN-cls-055'), fit: undefined }), { n: 0, problems: [] });
  // 止めずに全部集める：2 行の板を崩すと 2 件以上（鏡に置く分も数える）。止める版は最初の 1 件で止まる
  { const d = dataOf('CN-cls-055'); const ms = d.fit.mounts.filter((q) => q.part === 'CN-eq-346B'); ms[0].at[2] += 0.8; ms[1].at[2] += 0.8;
    const r = holoWallPanelProblems(T, d); assert.ok(r.problems.length >= 2, '最初で止まらず、崩した板を全部集める'); assert.equal(r.n, 4);
    assert.throws(() => holoWallPanels(T, d, 'x'), (e) => e.message === `x：配置（fit）：${r.problems[0]}`); }
  bad((m) => { m.at[2] += 0.8; }, /CN-cls-055：配置（fit）：壁に貼る板 CN-eq-346B.+壁の面から (0\.[4-9]\d|1\.\d\d) m/); // 浮く
  bad((m) => { m.at[2] -= 0.6; }, /壁の面から (-0\.\d\d|∞) m|形の内側/); // 埋まる
  bad((m) => { m.tilt = 0; }, /壁の面から/); // 壁の傾きと合わない
  bad((m) => { m.yaw += 25; }, /壁の面から/); // 壁の向きと合わない
  bad((m) => { m.at[1] += 2.5; }, /壁の面から/); // 壁の上の縁からはみ出す
  bad((m) => { m.at[1] = null; }, /壁に貼る板（CN-eq-346B）は位置（at）に高さを書く/);
  bad((m, d) => { d.parts['CN-eq-346B'].shapes[0].size = [9, 4]; }, /壁の面から/); // 大きすぎて壁の縁からはみ出す
  // 幅は 0.02〜0.35 m。中央の上部構造の右舷の壁（艦尾から 77 m・高さ 12.5 m で z 6.672、内へ 8.47° 傾く）に 1 m 角の板を、壁から g だけ外に置いて境目を見る
  assert.deepEqual(WALL_PANEL_GAP, [0.02, 0.35]);
  const wallZ = 7.0 - ((12.5 - 10.3) * 0.7) / 4.7, tilt = (Math.atan(0.7 / 4.7) * 180) / Math.PI;
  const small = (z, yaw) => { const d = dataOf('CN-cls-055'); d.parts['gen-test-panel'] = { shapes: [{ kind: 'panel', at: [0, 0, 0], size: [1, 1], normal: { az: 0, el: 0 }, t: 0.1 }] }; d.fit.mounts = [{ part: 'gen-test-panel', at: [77, 12.5, z], yaw, tilt }]; return () => holoWallPanels(T, d, 'CN-cls-055'); };
  assert.equal(small(wallZ + 0.05, 90)(), 1); assert.equal(small(wallZ + 0.3, 90)(), 1);
  assert.throws(small(wallZ + 0.01, 90), /壁の面から 0\.01 m/); assert.throws(small(wallZ + 0.4, 90), /壁の面から 0\.40 m/);
  assert.throws(small(wallZ - 0.17, 90), /壁の面から -0\.17 m/); // 壁に埋まる
  // 壁の内側に、内向きに置いた板（壁の裏まで 0.17 m）：形の面は両面に当たるので、距離だけでは通ってしまう。形の内側にあることで止める
  assert.throws(small(wallZ - 0.17, 270), /壁に貼る板 gen-test-panel.+が形の内側にある/);
  // 公開の出力の組み立て（profiles/fit から）でも止まる
  const tmp = mkdtempSync(join(tmpdir(), 'eaf-wall-'));
  try {
    cpSync(join(ROOT, 'profiles'), join(tmp, 'profiles'), { recursive: true });
    mkdirSync(join(tmp, 'node_modules'), { recursive: true });
    cpSync(join(ROOT, 'node_modules/three'), join(tmp, 'node_modules/three'), { recursive: true });
    cpSync(join(ROOT, 'scripts'), join(tmp, 'scripts'), { recursive: true });
    cpSync(join(ROOT, 'site/js'), join(tmp, 'site/js'), { recursive: true });
    const fit = readJson('profiles/fit/CN-cls-055.json');
    fit.mounts.find((q) => q.part === 'CN-eq-346B' && q.at[0] > 110).at[2] += 0.8;
    writeFileSync(join(tmp, 'profiles/fit/CN-cls-055.json'), JSON.stringify(fit));
    assert.throws(() => buildOut(tmp, classIds), /CN-cls-055：配置（fit）：壁に貼る板 CN-eq-346B/);
    // 道具（holo_export.mjs。check の警告のもと）は、同じ配置を止めずに問題として出す。文は組み立てが止めるときの文と同じ
    const oj = join(tmp, 'e.json');
    execFileSync('node', [join(tmp, 'profiles/tools/holo_export.mjs'), 'CN-cls-055', 'new', oj], { cwd: tmp, stdio: 'pipe' });
    const wp = JSON.parse(readFileSync(oj, 'utf8')).wall_panels;
    assert.equal(wp.n, 4); assert.ok(wp.problems.length >= 1);
    assert.throws(() => buildOut(tmp, classIds), (e) => e.message === `CN-cls-055：配置（fit）：${wp.problems[0]}`);
    // 正しい配置では空。部品を外す（HOLO_PARTS=0）と null
    writeFileSync(join(tmp, 'profiles/fit/CN-cls-055.json'), JSON.stringify(readJson('profiles/fit/CN-cls-055.json')));
    execFileSync('node', [join(tmp, 'profiles/tools/holo_export.mjs'), 'CN-cls-055', 'new', oj], { cwd: tmp, stdio: 'pipe' });
    assert.deepEqual(JSON.parse(readFileSync(oj, 'utf8')).wall_panels, { n: 4, problems: [] });
    execFileSync('node', [join(tmp, 'profiles/tools/holo_export.mjs'), 'CN-cls-055', 'new', oj], { cwd: tmp, stdio: 'pipe', env: { ...process.env, HOLO_PARTS: '0' } });
    assert.equal(JSON.parse(readFileSync(oj, 'utf8')).wall_panels, null);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('部品を置く：clear: false の部品は側面図の柱を消さない。潜水艦にも置ける', () => {
  const T = THREE();
  const b0 = buildShape(T, ship('CN-cls-052C'));
  const low = Math.min(...b0.auto.map((a) => a.y0));
  const st = b0.auto.filter((a) => a.rb - a.ra > 3 && a.rb - a.ra < 15 && a.y0 > low + 1).sort((p, q) => q.ra - p.ra)[0];
  const xm = (st.ra + st.rb) / 2;
  const s = ship('CN-cls-052C');
  s.parts = { 'gen-t': { shapes: [{ kind: 'box', at: [0, 0, 0], size: [st.rb - st.ra + 2, 6, 1] }] } };
  s.fit = { mounts: [{ part: 'gen-t', at: [xm - b0.xa, st.y0, 8], clear: false }] };
  const b = buildShape(T, s);
  assert.equal(b.parts[0].core, null);
  assert.deepEqual(b.auto, b0.auto);
  const sub = ship('CN-cls-035B');
  sub.parts = { 'gen-s': { shapes: [{ kind: 'box', at: [0, 0, 0], size: [1, 1, 1] }] } };
  sub.fit = { mounts: [{ part: 'gen-s', at: [sub.L / 2, null, 0] }] };
  const bs = buildShape(T, sub);
  assert.deepEqual(bs.partErrors, []);
  assert.equal(bs.parts.length, 1);
  assert.ok(bs.parts[0].at[1] > 0 && bs.parts[0].at[1] < bs.H, `艇体の上 ${bs.parts[0].at[1]}`);
});

test('崩れた部品は組み立てで止める（ID・未知の鍵・形・大きさ・出典・確度・寸法の根拠）', () => {
  const base = readJson('profiles/parts/CN-eq-H-PJ-45.json');
  const ctx = { equipmentIds };
  assert.equal(holoPart(base, ctx).geo.shapes.length, base.shapes.length);
  const bad = (f, re) => { const p = structuredClone(base); f(p); assert.throws(() => holoPart(p, ctx), re); };
  bad((p) => { p.id = 'CN-eq-nai'; }, /装備（data\/equipment.json）に無く/);
  bad((p) => { p.id = 'Gen_x'; }, /ID/);
  bad((p) => { p.extra = 1; }, /未知の鍵 extra/);
  bad((p) => { p.shapes = []; }, /形/);
  bad((p) => { p.shapes[0].kind = 'sphere'; }, /形の種類/);
  bad((p) => { p.shapes[1].r = 'x'; }, /r が無いか、決まりの形・数でない/);
  bad((p) => { delete p.shapes[1].b; }, /b が無いか/);
  bad((p) => { delete p.shapes[1].r; }, /r が無いか/);
  bad((p) => { p.shapes[1].r = -1; }, /r が無いか/);
  bad((p) => { p.shapes[1].b = p.shapes[1].a; }, /同じ点/);
  bad((p) => { p.shapes[1].radius = 1; }, /未知の鍵 radius/);
  bad((p) => { p.shapes[1].yaw = 30; }, /未知の鍵 yaw/);
  bad((p) => { p.shapes[0].taper = 5; }, /taper/);
  bad((p) => { p.shapes[0].poly = [[0, 0], [2, 2], [2, 0], [0, 2]]; }, /自分と交わる/);
  bad((p) => { p.shapes[0].poly = Array.from({ length: PART_MAX_POINTS + 1 }, (_, i) => [Math.cos(i), Math.sin(i)]); }, /poly が無いか/);
  bad((p) => { p.shapes.push({ kind: 'wire', pts: [[0, 0], [1, 1], [2, 2]] }); }, /pts が無いか/);
  bad((p) => { p.shapes.push({ kind: 'wire', pts: [[0, 0, 0], [1, 1, 1]], closed: 'false' }); }, /closed/);
  bad((p) => { p.shapes.push({ kind: 'box', at: [0, 0, 0], size: [true, true, true] }); }, /size が無いか/);
  bad((p) => { p.shapes.push({ kind: 'frustum', at: [0, 0, 0], r0: 0, h: 1 }); }, /半径が両方 0/);
  bad((p) => { p.shapes.push({ kind: 'frustum', at: [0, 0, 0], r0: 1, h: 1, axis: 'w' }); }, /axis/);
  bad((p) => { p.dims[0].zzz = 1; }, /未知の鍵 zzz/);
  bad((p) => { p.dims[0].bbox = 'x'; }, /形の囲みの x の大きさ/);
  bad((p) => { p.dims[0].bbox = 'w'; }, /bbox/);
  bad((p) => { p.shapes[2].b = [90, 3.8, 0]; }, /大きさ/);
  bad((p) => { p.conf = 'D'; }, /確度/);
  bad((p) => { delete p.sources; }, /sources/);
  bad((p) => { p.sources[0].url = 'http://example.com/a.pdf'; }, /https/);
  bad((p) => { p.dims[0].src = ['Z9']; }, /src/);
  bad((p) => { delete p.dims[0].conf; }, /確度/);
  bad((p) => { p.dims = []; }, /寸法/);
  bad((p) => { p.placeholder = 'yes'; }, /placeholder/);
  bad((p) => { p.borrowed_from = ''; }, /borrowed_from/);
  bad((p) => { p.shapes = [{ kind: 'wire', pts: [[0, 0, 0], [1, 0, 0]] }]; p.dims = p.dims.filter((d) => !d.bbox); }, /面（三角形）が無い/);
  bad((p) => { p.shapes.push(...Array.from({ length: 40 }, (_, i) => ({ kind: 'lathe', at: [0, 0, 0], prof: [[1, 0], [1, 0.1 + i * 0.01]], n: 64 }))); }, /部品 1 つの上限 2000 枚/);
  // gen- の部品は装備に無くてよい。借りた形・単純な形の印は通る
  const g = structuredClone(base); g.id = 'gen-test-part'; g.placeholder = true; g.borrowed_from = 'AK-130（ロシア）';
  assert.deepEqual(holoPart(g, ctx).meta, { conf: 'B', guess: true });
});

test('崩れた配置は組み立てで止める（艦級・長さ・部品・位置・並び・未知の鍵・出典・確度）', () => {
  const base = readJson('profiles/fit/CN-cls-055.json');
  const s = ship('CN-cls-055');
  const parts = new Map(readdirSync(join(ROOT, 'profiles/parts')).filter((f) => f.endsWith('.json')).map((f) => { const p = readJson(`profiles/parts/${f}`); return [p.id, holoPart(p, { equipmentIds })]; }));
  const ok = holoFit(base, s, parts);
  assert.equal(ok.geo.mounts.length, base.mounts.length);
  assert.match(ok.meta.text, /^装備の形：11 種/);
  assert.ok(ok.meta.text.includes(PLAN_SAT_CREDIT), '衛星画像の提供元を表示する');
  const bad = (f, re) => { const p = structuredClone(base); f(p); assert.throws(() => holoFit(p, s, parts), re); };
  bad((p) => { p.class = 'CN-cls-052D'; }, /class/);
  bad((p) => { p.length_m = 150; }, /length_m/);
  bad((p) => { p.mounts = []; }, /mounts/);
  bad((p) => { p.extra = 1; }, /未知の鍵 extra/);
  bad((p) => { p.mounts[0].part = 'gen-nai'; }, /部品 gen-nai/);
  bad((p) => { p.mounts[0].at = [200, null, 0]; }, /位置/);
  bad((p) => { p.mounts[0].at = [100, null, 15]; }, /位置/);
  bad((p) => { p.mounts[0].at = [100, 'a', 0]; }, /位置/);
  bad((p) => { p.mounts[0].grid = { x: [1, 2], z: [0, 0], n: [1, 1] }; }, /どちらか/);
  bad((p) => { delete p.mounts[0].at; }, /どちらか/);
  const grid = (g) => (p) => { delete p.mounts[0].at; p.mounts[0].grid = { x: [130, 140], z: [-5, 5], n: [8, 8], ...g }; p.mounts[0].y = 7.5; };
  assert.equal(holoFit((() => { const p = structuredClone(base); grid({})(p); return p; })(), s, parts).geo.mounts[0].grid.n[0], 8);
  bad(grid({ n: [8, 0] }), /並び/);
  bad(grid({ n: [40, 40] }), /並び/);
  bad(grid({ x: [140, 130] }), /並び/);
  bad((p) => { grid({})(p); delete p.mounts[0].y; }, /高さ/);
  // 重ねて置く・数が多すぎる・三角形が多すぎる配置
  bad((p) => { p.mounts.push(structuredClone(p.mounts[0])); }, /同じ部品・同じ位置/);
  bad((p) => { p.mounts = Array.from({ length: FIT_MAX_MOUNTS + 1 }, (_, i) => ({ ...p.mounts[0], at: [10 + i * 0.5, 7, 0] })); }, /行を超える/);
  bad((p) => { p.mounts = Array.from({ length: 150 }, (_, i) => ({ part: 'gen-satcom-dome-2m3', grid: { x: [20, 150], z: [-8, 8], n: [16, 16] }, y: 5 + i * 0.01, src: ['EST'], conf: 'C' })); }, /三角形の合計/);
  bad((p) => { p.mounts[0].clear = 'no'; }, /clear/);
  bad((p) => { p.note = 5; }, /note/);
  bad((p) => { p.mounts[0].yaw = 'left'; }, /yaw/);
  bad((p) => { p.mounts[0].tilt = 70; }, /傾き（tilt）が 0〜60/);
  bad((p) => { p.mounts[0].tilt = -5; }, /傾き（tilt）が 0〜60/);
  bad((p) => { p.mounts[0].tilt = 'a'; }, /傾き（tilt）が 0〜60/);
  bad((p) => { p.mounts[0].tilt = null; }, /傾き（tilt）が 0〜60/);
  for (const t of [0, 60]) assert.equal(holoFit((() => { const p = structuredClone(base); p.mounts[0].tilt = t; return p; })(), s, parts).geo.mounts[0].tilt, t, '傾き 0 と 60 は通り、画面へ送る形に残る');
  // 同じ位置・同じ向きで傾きだけ違えば別の物、傾きまで同じなら重ね
  assert.doesNotThrow(() => { const p = structuredClone(base); p.mounts.push({ ...structuredClone(p.mounts[0]), tilt: 10 }); holoFit(p, s, parts); });
  bad((p) => { p.mounts[0].tilt = 10; p.mounts.push(structuredClone(p.mounts[0])); }, /同じ部品・同じ位置/);
  bad((p) => { grid({})(p); p.mounts[0].tilt = 10; }, /tilt は位置（at）のときだけ/);
  bad((p) => { p.mounts[0].mirror = 1; }, /mirror/);
  bad((p) => { p.mounts[0].scale = 2; }, /未知の鍵 scale/);
  bad((p) => { p.mounts[0].src = ['Q']; }, /src/);
  bad((p) => { delete p.mounts[0].conf; }, /確度/);
  bad((p) => { p.sources.find((r) => r.kind === 'satellite').terms = '画像を保存する'; }, /保存・公開しない/);
});

test('画面の出典の行（装備の形）：置いた種類の数・推定の形の数・確度を出し、写真へ link する。文字は esc を通す', () => {
  const row = out().index.classes['CN-cls-055'];
  const html = holoPartsHtml(row);
  assert.match(html, /^<div class="holo-plan">装備の形：11 種/);
  assert.ok(html.includes('確度 B〜C'));
  assert.ok(html.includes('href="https://www.mod.go.jp/js/pdf/2022/p20220620_01.pdf"'));
  assert.equal(holoPartsHtml({}), '');
  assert.equal(holoPartsHtml({ parts: { text: '<b>x</b>', links: [['写真1', 'javascript:alert(1)']] } }), '<div class="holo-plan">&lt;b&gt;x&lt;/b&gt;</div>');
});

test('部品のファイル：名前は ID と同じ（違えば止める）。実際に組む確かめは、艦首の細い所の真下に面の無い配置を止める', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'eaf-parts-'));
  try {
    mkdirSync(join(tmp, 'profiles/parts'), { recursive: true });
    const p = readJson('profiles/parts/gen-satcom-dome-2m3.json');
    writeFileSync(join(tmp, 'profiles/parts/gen-satcom-dome-2m3.json'), JSON.stringify(p));
    assert.equal(loadParts(tmp).size, 1);
    writeFileSync(join(tmp, 'profiles/parts/gen-other.json'), JSON.stringify(p));
    assert.throws(() => loadParts(tmp), /名前が ID/);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  // 配置の確かめ（holoFit）は通るが、艦首の先の近くの舷側（船体の外）には落とせない
  const s = ship('CN-cls-055');
  const parts = new Map(readdirSync(join(ROOT, 'profiles/parts')).filter((f) => f.endsWith('.json')).map((f) => { const q = readJson(`profiles/parts/${f}`); return [q.id, holoPart(q, { equipmentIds })]; }));
  const fit = readJson('profiles/fit/CN-cls-055.json');
  fit.mounts.push({ part: 'gen-satcom-dome-2m3', at: [178, null, 10], src: ['EST'], conf: 'C' });
  const f = holoFit(fit, s, parts);
  const geo = { ...dataOf('CN-cls-055'), fit: f.geo, parts: f.parts };
  assert.throws(() => holoFitBuild(THREE(), geo, 'CN-cls-055'), /置けない部品がある.*面が無く/);
  assert.ok(holoFitBuild(THREE(), dataOf('CN-cls-055'), 'CN-cls-055').tris <= HOLO_MAX_TRIS);
});

test('2 巡目の装備の部品：どれも面を持ち、甲板に載る部品は底が原点の高さ（浮き・埋まりなし）、壁に貼る板は原点が面の真ん中', () => {
  const onDeck = ['RU-eq-AK-630', 'RU-eq-AK-130', 'gen-ak-100', 'RU-eq-AK-176', 'CN-eq-H-PJ-17', 'gen-oto-76', 'gen-bofors-40', 'gen-mk38',
    'gen-kashtan', 'gen-goalkeeper', 'gen-mk15-searam', 'gen-mk49-ram', 'gen-mk46', 'gen-p270-quad', 'gen-kh35-quad', 'gen-mk141-quad', 'gen-type90-ssm-quad',
    'gen-hf2-quad', 'gen-hf3-quad', 'gen-mk143-abl', 'gen-mk29', 'gen-mk26', 'gen-mk13', 'gen-3k95-hatch', 'gen-rbu-6000', 'gen-rbu-1000',
    'gen-mk137', 'gen-sps-48', 'gen-sps-49', 'gen-spq-9b', 'gen-rhib-7m', 'gen-launch-11m', 'gen-mk41-8cell', 'CN-eq-H-AKJ-16',
    'gen-a-190', 'gen-redut-4cell', 'gen-052d-vls-aft', 'gen-052d-vls-fwd', 'gen-054a-vls', 'gen-055-vls-aft', 'gen-055-vls-fwd', 'CN-eq-517', 'gen-052dl-aft-array'];
  const faces = ['gen-fcs-3-face-l', 'gen-fcs-3-face-s', 'gen-opy-1-face'];
  for (const id of onDeck) {
    const p = readJson(`profiles/parts/${id}.json`), g = partGeometry(p), r = holoPart(p, { equipmentIds });
    assert.ok(r.tris > 0 && r.tris <= 2000, `${id} の三角形 ${r.tris}`);
    near(g.bbox[0][1], 0, 1e-9, `${id} の底`);
    assert.equal(wallPanelPart(p), false, `${id} は壁に貼る板でない`);
  }
  for (const id of faces) {
    const p = readJson(`profiles/parts/${id}.json`), g = partGeometry(p);
    assert.equal(wallPanelPart(p), true, `${id} は壁に貼る板`);
    near(g.bbox[0][1] + g.bbox[1][1], 0, 1e-9, `${id} の上下の真ん中`); near(g.bbox[0][2] + g.bbox[1][2], 0, 1e-9, `${id} の左右の真ん中`);
  }
  // Mk 41 の 8 セルの区画は公表の寸法（幅 3.43 m・長さ 2.62 m）
  const mk41 = partGeometry(readJson('profiles/parts/gen-mk41-8cell.json')).bbox;
  near(mk41[1][0] - mk41[0][0], 3.43, 1e-6, 'Mk 41 の幅'); near(mk41[1][2] - mk41[0][2], 2.62, 1e-6, 'Mk 41 の長さ');
});
