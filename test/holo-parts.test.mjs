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
  // 平面の無い艦級（052C）で、今の形が側面図から作る上の段の柱（装備の出っ張り）を部品に置き換える
  const s0 = ship('CN-cls-052C');
  const b0 = buildShape(T, s0);
  assert.equal(b0.parts.length, 0);
  const low = Math.min(...b0.auto.map((a) => a.y0));
  const st = b0.auto.filter((a) => a.rb - a.ra > 3 && a.rb - a.ra < 15 && a.y0 > low + 1).sort((p, q) => q.ra - p.ra)[0];
  assert.ok(st, '試験に使う柱がある');
  const xm = (st.ra + st.rb) / 2, len = st.rb - st.ra + 2;
  const over = (a, box) => a.ra < xm && a.rb > xm && Math.min(a.y1, box[1]) - Math.max(a.y0, box[0]) > 0.5;
  assert.ok(b0.auto.some((a) => over(a, [st.y0, st.y0 + 6])), '部品が無ければ柱がある');
  const s = ship('CN-cls-052C');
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
  const s1 = ship('CN-cls-052C'); s1.parts = { 'gen-f': { shapes: [{ kind: 'box', at: [0, 0, 0], size: [1, 0.4, 1] }] } }; s1.fit = { mounts: [{ part: 'gen-f', at: [8, null, 3] }] };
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
  assert.throws(() => buildShape(T, s), /面が無く/);
  // 平面のある艦級：ブロックの屋根に落ちる（格納庫 x 26〜52 の上は甲板より高い）
  s.fit = { mounts: [{ part: 'gen-s', at: [40, null, 0] }, { part: 'gen-s', at: [10, null, 0] }] };
  const b = buildShape(T, s);
  assert.ok(b.parts[0].at[1] > b.parts[1].at[1] + 3, `格納庫の上 ${b.parts[0].at[1]} は艦尾の甲板 ${b.parts[1].at[1]} より高い`);
});
