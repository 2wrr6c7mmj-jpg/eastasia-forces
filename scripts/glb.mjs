// 艦級の立体を glTF（.glb）で持つときの、.glb そのものの読み取りと確かめ（profiles/glb/<艦級>.glb）。
// - 依存は足さない：.glb の入れ物（JSON と BIN の 2 つの塊）と位置（POSITION）の値だけを自分で読む
// - 見るのは、節（node）の名前と並び・三角形の数・位置の範囲（全長・全幅・喫水）・禁じる中身（画像・圧縮・疎な値）
// - 座標は艦級の立体と同じ向きで書く（x は艦尾からの m、y は水線 0 の高さ、z は右舷が +）。Blender との対応は profiles/tools/blender/README.md
// - 節の並びだけの範囲（glbRange）：潜水艦は、全幅を艇体（船体の部分）の幅で見る。潜舵・横舵は艇体の幅を大きく超えるため
// - 試験用の小さな .glb を Blender なしで作る道具（encodeGlb）もここに置く
const MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

/** 読める値の型（componentType）→ 1 つの大きさ（バイト）と読み方 */
const COMP = { 5120: [1, 'getInt8'], 5121: [1, 'getUint8'], 5122: [2, 'getInt16'], 5123: [2, 'getUint16'], 5125: [4, 'getUint32'], 5126: [4, 'getFloat32'] };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
/** 面（三角形）の描き方：0 点・1 線・2 線の輪・3 線の帯・4 三角・5 三角の帯・6 三角の扇 */
const MODE_TRIANGLES = 4;

/** .glb の入れ物を開く（崩れていれば止める）。{json, bin} */
export function parseGlb(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 20) throw new Error('.glb が短すぎる');
  if (buf.readUInt32LE(0) !== MAGIC) throw new Error('.glb の頭の印（glTF）が無い');
  if (buf.readUInt32LE(4) !== 2) throw new Error(`.glb の版が 2 でない（${buf.readUInt32LE(4)}）`);
  if (buf.readUInt32LE(8) !== buf.length) throw new Error('.glb の長さの印がファイルの大きさと合わない');
  let json = null;
  let bin = Buffer.alloc(0);
  for (let o = 12; o < buf.length;) {
    if (o + 8 > buf.length) throw new Error('.glb の塊の頭が切れている');
    const len = buf.readUInt32LE(o), type = buf.readUInt32LE(o + 4);
    if (len % 4 !== 0 || o + 8 + len > buf.length) throw new Error('.glb の塊の長さが崩れている');
    const body = buf.subarray(o + 8, o + 8 + len);
    if (type === CHUNK_JSON && json === null) json = JSON.parse(body.toString('utf8').replace(/[\0 ]+$/, ''));
    else if (type === CHUNK_BIN && bin.length === 0) bin = body;
    o += 8 + len;
  }
  if (!json) throw new Error('.glb に JSON の塊が無い');
  return { json, bin };
}

/** 節の変換（translation・rotation・scale か matrix）を 4×4 の行列（列の並び、glTF と同じ）にする */
function localMatrix(n) {
  if (n.matrix) return n.matrix.slice();
  const [qx, qy, qz, qw] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (qy * qy + qz * qz)) * sx, 2 * (qx * qy + qz * qw) * sx, 2 * (qx * qz - qy * qw) * sx, 0,
    2 * (qx * qy - qz * qw) * sy, (1 - 2 * (qx * qx + qz * qz)) * sy, 2 * (qy * qz + qx * qw) * sy, 0,
    2 * (qx * qz + qy * qw) * sz, 2 * (qy * qz - qx * qw) * sz, (1 - 2 * (qx * qx + qy * qy)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
const mul = (a, b) => {
  const r = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) for (let k = 0; k < 4; k++) r[c * 4 + rr] += a[k * 4 + rr] * b[c * 4 + k];
  return r;
};
const apply = (m, [x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

/** accessor の値を配列で返す（疎な値・画像・圧縮は使わせない） */
function readAccessor(json, bin, ai) {
  const a = json.accessors?.[ai];
  if (!a) throw new Error(`accessor ${ai} が無い`);
  if (a.sparse) throw new Error('疎な（sparse）accessor は使えない');
  const comp = COMP[a.componentType], n = NCOMP[a.type];
  if (!comp || !n) throw new Error(`accessor ${ai} の型が分からない`);
  if (a.bufferView === undefined) throw new Error(`accessor ${ai} に bufferView が無い`);
  const bv = json.bufferViews?.[a.bufferView];
  if (!bv || (bv.buffer ?? 0) !== 0) throw new Error(`accessor ${ai} の bufferView が .glb の BIN の塊を指さない`);
  const stride = bv.byteStride ?? comp[0] * n;
  const start = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
  if (start + stride * (a.count - 1) + comp[0] * n > bin.length) throw new Error(`accessor ${ai} が BIN の塊の外を読む`);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.length);
  const out = [];
  for (let i = 0; i < a.count; i++) {
    const row = [];
    for (let k = 0; k < n; k++) row.push(dv[comp[1]](start + i * stride + k * comp[0], true));
    out.push(row);
  }
  return out;
}

/**
 * .glb の確かめに要る数を出す：節ごとの名前・親・位置の範囲（艦の座標、つまり節の変換を掛けた後）・三角形の数、全体の範囲・三角形の数・節の名前の並び。
 * 返り値：{ nodes: [{name, parent, tris, min, max}], min, max, tris, bytes }。範囲は [x, y, z]（メッシュを持たない節は null）
 */
export function glbStats(buf) {
  const { json, bin } = parseGlb(buf);
  if (json.extensionsUsed?.length) throw new Error(`.glb が拡張（${json.extensionsUsed.join('・')}）を使う。画面は拡張を読まないので入れない`);
  const hasExt = (v) => Array.isArray(v) ? v.some(hasExt) : v && typeof v === 'object' ? Object.entries(v).some(([k, x]) => (k === 'extensions' ? true : k === 'extras' ? false : hasExt(x))) : false;
  if (hasExt(json)) throw new Error('.glb のどこかに extensions がある。画面は拡張を読まないので入れない');
  if (json.buffers?.some((b, i) => b.uri !== undefined || i > 0)) throw new Error('.glb の buffers に外の uri か 2 つ目がある。BIN の塊だけを使う（外を取りに行かせない）');
  if (json.extensionsRequired?.length) throw new Error(`.glb が拡張（${json.extensionsRequired.join('・')}）を要る。画面は拡張を読まない`);
  if (json.images?.length || json.textures?.length) throw new Error('.glb に画像（テクスチャ）がある。画面は面の色を自分で決めるので、画像は入れない');
  if (json.animations?.length || json.skins?.length) throw new Error('.glb に動き（animations）か骨組み（skins）がある。静止した形だけ入れる');
  if (!Array.isArray(json.nodes) || !json.nodes.length) throw new Error('.glb に節（nodes）が無い');
  if (!Array.isArray(json.scenes) || !json.scenes.length) throw new Error('.glb に scenes が無い');
  const sceneIdx = json.scene ?? 0;
  const roots = json.scenes[sceneIdx]?.nodes;
  if (!Array.isArray(roots) || !roots.length) throw new Error('.glb の scene に節が無い');
  const out = [];
  const seen = new Set();
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let tris = 0;
  const walk = (ni, parentMat, parent) => {
    if (seen.has(ni)) throw new Error(`節 ${ni} が 2 度現れる（木でない）`);
    seen.add(ni);
    const n = json.nodes[ni];
    if (!n) throw new Error(`節 ${ni} が無い`);
    if (typeof n.name !== 'string' || !n.name) throw new Error(`節 ${ni} に名前が無い（部分の名前で出典・確度を結ぶ）`);
    const m = mul(parentMat, localMatrix(n));
    const rec = { name: n.name, parent, tris: 0, min: null, max: null };
    out.push(rec);
    if (n.mesh !== undefined) {
      const mesh = json.meshes?.[n.mesh];
      if (!mesh) throw new Error(`節 ${n.name} の mesh が無い`);
      for (const p of mesh.primitives ?? []) {
        if ((p.mode ?? MODE_TRIANGLES) !== MODE_TRIANGLES) throw new Error(`節 ${n.name} に三角形でない面（mode ${p.mode}）がある`);
        if (p.extensions || p.targets) throw new Error(`節 ${n.name} に拡張・morph target がある`);
        const pos = p.attributes?.POSITION;
        if (pos === undefined) throw new Error(`節 ${n.name} に位置（POSITION）が無い`);
        const pa = json.accessors?.[pos];
        if (!pa || pa.type !== 'VEC3' || pa.componentType !== 5126) throw new Error(`節 ${n.name} の位置（POSITION）が VEC3 の float でない`);
        if (!Array.isArray(pa.min) || !Array.isArray(pa.max) || ![...pa.min, ...pa.max].every(Number.isFinite)) throw new Error(`節 ${n.name} の位置の範囲（min・max）が有限の数でない`);
        const P = readAccessor(json, bin, pos);
        const nIdx = p.indices !== undefined ? json.accessors[p.indices].count : P.length;
        if (nIdx % 3 !== 0) throw new Error(`節 ${n.name} の頂点の数が 3 の倍数でない`);
        if (p.indices !== undefined) {
          const ia = json.accessors?.[p.indices];
          if (!ia || ia.type !== 'SCALAR' || ![5121, 5123, 5125].includes(ia.componentType)) throw new Error(`節 ${n.name} の index が SCALAR の整数（5121・5123・5125）でない`);
          const I = readAccessor(json, bin, p.indices);
          for (const [i] of I) if (!(i >= 0 && i < P.length)) throw new Error(`節 ${n.name} の index が頂点の外`);
        }
        rec.tris += nIdx / 3;
        for (const v of P) {
          if (!v.every(Number.isFinite)) throw new Error(`節 ${n.name} の位置に数でないものがある`);
          const w = apply(m, v);
          rec.min ??= [Infinity, Infinity, Infinity]; rec.max ??= [-Infinity, -Infinity, -Infinity];
          for (let k = 0; k < 3; k++) { rec.min[k] = Math.min(rec.min[k], w[k]); rec.max[k] = Math.max(rec.max[k], w[k]); lo[k] = Math.min(lo[k], w[k]); hi[k] = Math.max(hi[k], w[k]); }
        }
      }
      tris += rec.tris;
    }
    for (const c of n.children ?? []) walk(c, m, n.name);
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of roots) walk(r, I, null);
  if (!tris) throw new Error('.glb に三角形が無い');
  return { nodes: out, min: lo, max: hi, tris, bytes: buf.length };
}

/**
 * 節の名前の並び（names）と、その子孫の節を合わせた位置の範囲を返す（glbStats の返り値 st から）。
 * 潜水艦の艇体の幅（船体の部分だけの z の幅）を、潜舵・横舵を除いて見るのに使う。返り値：{ min, max, nodes: 入った節の名前 }。面が 1 つも無ければ min・max は null
 */
export function glbRange(st, names) {
  const want = new Set(names);
  const byName = new Map(st.nodes.map((n) => [n.name, n]));
  const inside = (n) => { for (let c = n; c; c = c.parent ? byName.get(c.parent) : null) if (want.has(c.name)) return true; return false; };
  let min = null, max = null;
  const nodes = [];
  for (const n of st.nodes) {
    if (!n.min || !inside(n)) continue;
    nodes.push(n.name);
    min ??= [Infinity, Infinity, Infinity]; max ??= [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], n.min[k]); max[k] = Math.max(max[k], n.max[k]); }
  }
  return { min, max, nodes };
}

/**
 * 一番上の節ごとの三角形を、変換を掛けた後の座標で返す：節の名 → [x, y, z, …]（1 枚に 9 つの数）。子の節の面は、一番上の節に入れる。
 * 確かめ（glbStats）を通った .glb に使う
 */
export function glbTris(buf) {
  const { json, bin } = parseGlb(buf), out = new Map();
  const walk = (ni, parentMat, root) => {
    const n = json.nodes[ni], m = mul(parentMat, localMatrix(n)), name = root ?? n.name;
    for (const p of json.meshes?.[n.mesh]?.primitives ?? []) {
      const P = readAccessor(json, bin, p.attributes.POSITION).map((v) => apply(m, v));
      const I = p.indices !== undefined ? readAccessor(json, bin, p.indices).map(([i]) => i) : P.map((_, i) => i);
      if (!out.has(name)) out.set(name, []);
      const to = out.get(name);
      for (const i of I) to.push(P[i][0], P[i][1], P[i][2]);
    }
    for (const c of n.children ?? []) walk(c, m, name);
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of json.scenes[json.scene ?? 0].nodes) walk(r, I, null);
  return out;
}

/**
 * 小さな .glb を作る（試験用。Blender なし）。meshes は { name, parent?: 親の名前, tris: [[[x,y,z],[x,y,z],[x,y,z]], …], translation? } の並び。
 * 頂点を共有する形は { name, verts: [[x,y,z], …], idx: [i, …] }（tris の代わり）で書ける。
 * 親を持つ節は、親の子として並べる。親の名前の節（メッシュなし）は、無ければ自動で作る
 */
export function encodeGlb(meshes, { extras } = {}) {
  const nodes = [], jmeshes = [], accessors = [], bufferViews = [], chunks = [];
  let off = 0;
  const pad4 = (b) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b);
  const byName = new Map();
  const nodeOf = (name) => {
    if (!byName.has(name)) { byName.set(name, nodes.length); nodes.push({ name }); }
    return byName.get(name);
  };
  for (const m of meshes) {
    const verts = m.verts ?? m.tris.flat();
    const pos = Buffer.alloc(verts.length * 12);
    let k = 0;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const v of verts) for (let c = 0; c < 3; c++) { pos.writeFloatLE(v[c], 4 * k++); lo[c] = Math.min(lo[c], v[c]); hi[c] = Math.max(hi[c], v[c]); }
    const f32 = (x) => Math.fround(x);
    bufferViews.push({ buffer: 0, byteOffset: off, byteLength: pos.length, target: 34962 });
    accessors.push({ bufferView: bufferViews.length - 1, componentType: 5126, count: verts.length, type: 'VEC3', min: lo.map(f32), max: hi.map(f32) });
    chunks.push(pos); off += pos.length;
    let indices;
    if (m.idx) {
      const ib = Buffer.alloc(m.idx.length * 4);
      m.idx.forEach((i, j) => ib.writeUInt32LE(i, 4 * j));
      bufferViews.push({ buffer: 0, byteOffset: off, byteLength: ib.length, target: 34963 });
      accessors.push({ bufferView: bufferViews.length - 1, componentType: 5125, count: m.idx.length, type: 'SCALAR' });
      chunks.push(ib); off += ib.length;
      indices = accessors.length - 1;
    }
    jmeshes.push({ name: m.name, primitives: [{ attributes: { POSITION: indices === undefined ? accessors.length - 1 : accessors.length - 2 }, ...(indices === undefined ? {} : { indices }), mode: 4 }] });
    const ni = nodeOf(m.name);
    nodes[ni].mesh = jmeshes.length - 1;
    if (m.translation) nodes[ni].translation = m.translation;
    if (m.parent) { const pi = nodeOf(m.parent); (nodes[pi].children ??= []).push(ni); }
  }
  const child = new Set(nodes.flatMap((n) => n.children ?? []));
  const rootSet = nodes.map((_, i) => i).filter((i) => !child.has(i));
  const json = { asset: { version: '2.0', generator: 'eastasia-forces test' }, scene: 0, scenes: [{ nodes: rootSet, ...(extras ? { extras } : {}) }], nodes, meshes: jmeshes, accessors, bufferViews, buffers: [{ byteLength: off }] };
  let jraw = Buffer.from(JSON.stringify(json), 'utf8');
  if (jraw.length % 4) jraw = Buffer.concat([jraw, Buffer.alloc(4 - (jraw.length % 4), 0x20)]);
  const jb = jraw;
  const bb = pad4(Buffer.concat(chunks));
  const head = Buffer.alloc(12);
  head.writeUInt32LE(MAGIC, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jb.length + 8 + bb.length, 8);
  const ch = (type, b) => { const h = Buffer.alloc(8); h.writeUInt32LE(b.length, 0); h.writeUInt32LE(type, 4); return Buffer.concat([h, b]); };
  return Buffer.concat([head, ch(CHUNK_JSON, jb), ch(CHUNK_BIN, bb)]);
}

/** 箱の 6 面を 12 の三角形にした並び（試験用の形を作るのに使う）。lo・hi は [x, y, z] */
export function boxTris([x0, y0, z0], [x1, y1, z1]) {
  const v = (x, y, z) => [x, y, z];
  const p = [v(x0, y0, z0), v(x1, y0, z0), v(x1, y1, z0), v(x0, y1, z0), v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1)];
  const q = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
  return q.flatMap(([a, b, c, d]) => [[p[a], p[b], p[c]], [p[a], p[c], p[d]]]);
}
