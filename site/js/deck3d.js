// 甲板の艦載機の描く側：公開の出力の holo/<艦級>.deck.<hash>.json（scripts/deck.mjs）から、機種ごとに 1 つの形にまとめて艦の上に置く。
// 見た目は艦の立体と同じ（半透明でない国の色の面と白い稜線）で、面は艦より明るくして甲板から浮かせる。
// 1 機種を 1 つの面と 1 つの線にまとめるので、何機並べても描く回数は機種の数の 2 倍で済む。DOM に触れない。
import { fillMat } from './holo-geom.js';
import { lineLod } from './holo-glb.js';

/** 機種の節の名（光る装備の部分の名と同じ所で使う。艦の部分の名とは重ならない） */
export const deckNode = (ac) => `air:${ac}`;
/** 線の加減：艦（全長 300 m）と機体（20 m）を同じ絵で見せるので、艦と同じ太さだと機体が線で潰れる */
const LINE_SCALE = 0.42;
/** これより小さく映るとき（20 m の機体が約 32 px）は、線を引かずに面だけにする */
const LINE_PPM = 1.6;

/**
 * 甲板の機体を組む。cx は艦の .glb の x の真ん中（艦は x を中央に寄せて置いてある）、clip は立ち上げの切り口。
 * 返り値：{ G, mats, count }。G の子の面には、機体ごとの箱と三角形の範囲（userData.items）と稜線（userData.edges）を持たせる
 */
export function buildDeck(THREE, file, cx, clip = {}) {
  const G = new THREE.Group(), mats = [];
  const fill = fillMat(THREE, clip.fill);
  fill.color.setHex(0x6a747e); fill.emissive.setHex(0x0a0d10);
  fill.userData.H = 6;
  let count = 0;
  for (const a of file.air) {
    const nv = a.put.reduce((s, p) => s + a.shapes[p[0]].p.length / 3, 0), nt = a.put.reduce((s, p) => s + a.shapes[p[0]].t.length, 0), ne = a.put.reduce((s, p) => s + a.shapes[p[0]].e.length, 0);
    const pos = new Float32Array(nv * 3), idx = new Uint32Array(nt), seg = new Float32Array(ne * 3), items = [];
    let v0 = 0, t0 = 0, e0 = 0;
    for (const [k, x, y, z, deg] of a.put) {
      const { p, t, e } = a.shapes[k], c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180), box = new THREE.Box3();
      let half = 0;
      for (let i = 0; i < p.length; i += 3) half = Math.max(half, p[i]);
      half /= 200; // 全長の半分（cm → m）
      for (let i = 0; i < p.length; i += 3) {
        const px = p[i] / 100 - half, pz = p[i + 2] / 100, o = (v0 * 3) + i;
        pos[o] = x - cx + px * c - pz * s; pos[o + 1] = y + p[i + 1] / 100; pos[o + 2] = z + px * s + pz * c;
        box.expandByPoint(new THREE.Vector3(pos[o], pos[o + 1], pos[o + 2]));
      }
      for (let i = 0; i < t.length; i++) idx[t0 + i] = t[i] + v0;
      for (let i = 0; i < e.length; i++) for (let j = 0; j < 3; j++) seg[(e0 + i) * 3 + j] = pos[(v0 + e[i]) * 3 + j];
      items.push({ box, start: t0, count: t.length });
      v0 += p.length / 3; t0 += t.length; e0 += e.length; count++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(g, fill);
    m.name = deckNode(a.ac);
    m.userData.items = items; m.userData.edges = seg;
    m.raycast = raycastItems(THREE);
    G.add(m);
    if (!seg.length || !THREE.LineSegmentsGeometry) continue;
    const lg = new THREE.LineSegmentsGeometry(); lg.setPositions(seg);
    const lm = new THREE.LineMaterial({ color: 0xf2f6f9, linewidth: 1, transparent: true, opacity: 1, clippingPlanes: clip.line ? [clip.line] : [] });
    lm.userData.op = 1; lm.userData.lod = (ppm) => (ppm < LINE_PPM ? { op: 0, w: 1 } : lineLod(ppm * LINE_SCALE));
    const l = new THREE.LineSegments2(lg, lm); l.renderOrder = 2; lm.userData.line = l;
    mats.push(lm); G.add(l);
  }
  return { G, mats, count };
}
/** 押した所の判定：線が箱に当たった機体の三角形だけを調べる（1 機種を 1 つの面にまとめているため） */
const raycastItems = (THREE) => function raycast(ray, hits) {
  const r = this.geometry.drawRange, { start, count } = r, at = new THREE.Vector3();
  for (const it of this.userData.items) {
    if (!ray.ray.intersectBox(it.box, at)) continue;
    r.start = it.start; r.count = it.count;
    THREE.Mesh.prototype.raycast.call(this, ray, hits);
  }
  r.start = start; r.count = count;
};
export function disposeDeck(d) {
  const mats = new Set();
  d?.G.traverse((o) => { o.geometry?.dispose(); if (o.material) mats.add(o.material); });
  for (const m of mats) m.dispose();
}
