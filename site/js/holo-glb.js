// 艦級の立体を glTF（.glb）から出す（profiles/glb/<艦級>.glb、読み込みは js/holo.js）。
// 見た目は js/holo-geom.js の組み立てと同じ：国の色の半透明の面（fillMat）・白い稜線・面の上の細い輪切りの線・大きさの目安の乗用車。
// .glb の座標は艦級の立体と同じ向き（x は艦尾からの m で艦首が +、y は水線 0 の高さ、z は右舷が +）。画面は x を中央に寄せて置く。
// 面の色・材質・光・画像は .glb から使わない（位置だけ）。DOM に触れないので node の試験でも組める。
import { fillMat } from './holo-geom.js';

/** 稜線を引く折れ目の角（度）。js/holo-geom.js の EdgesGeometry と同じ */
const EDGE_DEG = 14;
/** 外板の継ぎ目・点検口の部品か（航空機。名が「panel-」で始まる）。輪郭より薄い線だけを引く */
const isPanel = (name) => name.startsWith('panel-');

/**
 * 線の濃さと太さを、画面での大きさ（ppm：1 m が何 px か）に合わせる。
 * 形が細かいので、小さく映るときに線をそのまま引くと艦が塗りつぶしに見える。小さいときは線を細く薄くして面の明暗で形を見せ、寄ると線がはっきりする。
 * gap は線どうしの間（m）。面の上の細い線（輪切り）にだけ付け、間が 2 px に満たなければ引かない
 */
export function lineLod(ppm, gap = 0) {
  const c = (x, a, b) => Math.min(b, Math.max(a, x));
  if (gap) return { op: c((gap * ppm - 2) / 4, 0, 1), w: 0.8 };
  return { op: c(0.16 + ppm * 0.075, 0.2, 1), w: c(0.45 + ppm * 0.08, 0.5, 1.4) };
}

/**
 * 読み込んだ glTF の scene（data.glb）から立体を組む。返り値は js/holo-geom.js の buildHolo と同じ形
 * （G・mats・segs・H・L・B・carPos・xa・xb。deck・auto・parts・partErrors は空）
 */
export function buildGlbHolo(THREE, data, clip = {}) {
  const scene = data.glb;
  scene.updateMatrixWorld(true);
  const G = new THREE.Group();
  const buckets = { b: [], m: [], d: [], a: [] };
  const seg = (k, a, b) => buckets[k].push(a.x, a.y, a.z, b.x, b.y, b.z);
  const fill = fillMat(THREE, false, clip.fill);
  // 位置だけを世界の座標に直して取り出す（読み込んだ scene は触らない。組み直しても同じものから組める）
  const geos = [];
  scene.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', o.geometry.attributes.position.clone());
    if (o.geometry.index) g.setIndex(o.geometry.index.clone());
    g.applyMatrix4(o.matrixWorld);
    geos.push({ g, name: o.name ?? '' });
  });
  const box = new THREE.Box3();
  for (const { g } of geos) { g.computeBoundingBox(); box.union(g.boundingBox); }
  const cx = (box.min.x + box.max.x) / 2;
  const L = box.max.x - box.min.x, H = Math.max(box.max.y, 1), B = box.max.z - box.min.z;
  fill.userData.H = Math.max(6, H * 0.6);
  for (const { g, name } of geos) {
    g.translate(-cx, 0, 0);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, fill); m.name = name; m.visible = !isPanel(name); G.add(m); // 継ぎ目の面は出さない（山形の斜面が光って、線が太く見える）
    const eg = new THREE.EdgesGeometry(g, EDGE_DEG), ep = eg.attributes.position;
    for (let i = 0; i < ep.count; i += 2) seg(isPanel(name) ? 'm' : 'b', new THREE.Vector3().fromBufferAttribute(ep, i), new THREE.Vector3().fromBufferAttribute(ep, i + 1));
    eg.dispose();
  }
  // 大きさの目安：乗用車（右舷の横の海面。js/holo-geom.js と同じ形）
  const hb = Math.max(Math.abs(box.min.z), Math.abs(box.max.z));
  const carPos = new THREE.Vector3(0, 0, hb + Math.max(6, L * 0.06));
  {
    const sh = new THREE.Shape([[-2.25, 0.35], [-2.25, 0.8], [-1.35, 0.95], [-0.75, 1.45], [0.85, 1.45], [1.5, 0.97], [2.25, 0.85], [2.25, 0.35]].map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 1.8, bevelEnabled: false }); g.translate(0, 0, -0.9);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1 - (0.22 * Math.max(0, p.getY(i) - 0.9)) / 0.55));
    g.translate(carPos.x, carPos.y, carPos.z);
    const m = new THREE.Mesh(g, fillMat(THREE, true, clip.fill)); m.userData.car = true; G.add(m);
    const eg = new THREE.EdgesGeometry(g, 12), ep = eg.attributes.position;
    for (let i = 0; i < ep.count; i += 2) seg('a', new THREE.Vector3().fromBufferAttribute(ep, i), new THREE.Vector3().fromBufferAttribute(ep, i + 1));
    eg.dispose();
  }
  // 面の上の細い線：側面は水平の輪切り、甲板は横の輪切り（js/holo-geom.js と同じ間隔）
  const sl = { w: [], a: [] };
  let gap = 0;
  {
    const A = new THREE.Vector3(), Bv = new THREE.Vector3(), Cv = new THREE.Vector3(), nn = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    const sy = Math.max(0.3, Math.min(0.6, L * 0.0035)), sx = Math.max(0.7, L * 0.0075);
    gap = sy;
    const vs = [A, Bv, Cv];
    const cut = (ax, step, arr) => {
      const v = vs.map((p) => p.getComponent(ax)), lo = Math.min(...v), hi = Math.max(...v);
      for (let c = Math.ceil(lo / step) * step; c < hi; c += step) {
        const qq = [];
        for (let e = 0; e < 3; e++) { const dp = v[e] - c, dq = v[(e + 1) % 3] - c; if ((dp < 0) !== (dq < 0)) qq.push(vs[e].clone().lerp(vs[(e + 1) % 3], dp / (dp - dq))); }
        if (qq.length === 2) arr.push(qq[0].x, qq[0].y, qq[0].z, qq[1].x, qq[1].y, qq[1].z);
      }
    };
    G.children.forEach((o) => {
      if (!o.isMesh || !o.visible) return;
      const arr = o.userData.car ? sl.a : sl.w;
      const g = o.geometry, p = g.attributes.position, ix = g.index, tri = ix ? ix.count / 3 : p.count / 3;
      for (let t = 0; t < tri; t++) {
        const ia = ix ? ix.getX(3 * t) : 3 * t, ib = ix ? ix.getX(3 * t + 1) : 3 * t + 1, ic = ix ? ix.getX(3 * t + 2) : 3 * t + 2;
        A.fromBufferAttribute(p, ia); Bv.fromBufferAttribute(p, ib); Cv.fromBufferAttribute(p, ic);
        nn.crossVectors(e1.subVectors(Bv, A), e2.subVectors(Cv, A)); if (nn.lengthSq() < 1e-10) continue; nn.normalize();
        if (Math.abs(nn.y) < 0.7) cut(1, sy, arr); else cut(0, sx, arr);
      }
    });
  }
  const mats = [], segs = {};
  const addLines = (name, arr, col, w, op, lineClip, lod = 0) => {
    segs[name] = arr.length / 6;
    if (!arr.length || !THREE.LineSegmentsGeometry) return;
    const g = new THREE.LineSegmentsGeometry(); g.setPositions(arr);
    const m = new THREE.LineMaterial({ color: col, linewidth: w, transparent: true, opacity: op, clippingPlanes: lineClip ? [lineClip] : [] }); m.userData.op = op; mats.push(m);
    if (lod !== null) m.userData.lod = (ppm) => lineLod(ppm, lod);
    const o = new THREE.LineSegments2(g, m); o.renderOrder = 2; m.userData.line = o; G.add(o);
  };
  addLines('b', buckets.b, 0xf2f6f9, 1.4, 1, clip.line); addLines('m', buckets.m, 0xd5dde4, 1, 0.45, clip.line); addLines('d', buckets.d, 0xd5dde4, 0.8, 0.3, clip.line); addLines('a', buckets.a, 0xffb648, 1.2, 1, clip.line, null);
  addLines('sw', sl.w, 0xdfe8ef, 0.8, 0.42, clip.line, gap); addLines('sa', sl.a, 0xffb648, 0.8, 0.42, clip.fill, gap);
  return { G, mats, segs, H, L, B, carPos, xa: -L / 2, xb: L / 2, deck: [], auto: [], parts: [], partErrors: [], glb: true };
}

