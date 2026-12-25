// 航空機の立体を、甲板に何機も並べられる軽い形にする（scripts/deck.mjs が使う）。
// - 頂点をまとめ、形をほとんど変えない所から辺をつぶして三角形を減らす（二次の誤差。Garland・Heckbert の方法）
// - 翼と回転翼を畳む（折り線で切り、外側だけを回す）
// どれも同じ入力から同じ形が出る（乱数を使わない）

/** 三角形の並び（1 枚に 9 つの数）を、折り線 |z| = zf で切り分ける。内と外にまたがる三角形が残らないようにする */
export function cutAtZ(tris, zf) {
  let cur = tris;
  for (const z0 of [zf, -zf]) {
    const out = [];
    for (let t = 0; t < cur.length; t += 9) {
      const v = [0, 3, 6].map((k) => [cur[t + k], cur[t + k + 1], cur[t + k + 2]]), d = v.map((p) => p[2] - z0);
      const poly = { in: [], out: [] };
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3;
        if (d[i] <= 0) poly.in.push(v[i]);
        if (d[i] >= 0) poly.out.push(v[i]);
        if (d[i] * d[j] < 0) { const k = d[i] / (d[i] - d[j]), q = [v[i][0] + (v[j][0] - v[i][0]) * k, v[i][1] + (v[j][1] - v[i][1]) * k, z0]; poly.in.push(q); poly.out.push(q); }
      }
      if (d.every((x) => x === 0)) poly.out = [];
      for (const p of [poly.in, poly.out]) for (let i = 1; i + 1 < p.length; i++) out.push(...p[0], ...p[i], ...p[i + 1]);
    }
    cur = out;
  }
  return cur;
}
/** 三角形ごとに、頂点を動かす。fn(頂点 3 つの真ん中) が返す関数を、その三角形の頂点に掛ける（null なら動かさない） */
function moveTris(tris, fn) {
  const out = tris.slice();
  for (let t = 0; t < tris.length; t += 9) {
    const c = [0, 1, 2].map((k) => (tris[t + k] + tris[t + 3 + k] + tris[t + 6 + k]) / 3), f = fn(c);
    if (!f) continue;
    for (let k = 0; k < 9; k += 3) { const q = f([tris[t + k], tris[t + k + 1], tris[t + k + 2]]); out[t + k] = q[0]; out[t + k + 1] = q[1]; out[t + k + 2] = q[2]; }
  }
  return out;
}
const rad = (d) => (d * Math.PI) / 180;
/** 翼の外側を上へ折る：z = ±zf・高さ y の前後の軸で deg だけ起こす（90 で真上、超えると内へ倒れる） */
export function foldUp(tris, { z, y, deg }) {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  return moveTris(cutAtZ(tris, z), ([, , cz]) => (Math.abs(cz) <= z ? null : (p) => { const sg = Math.sign(cz), dz = Math.abs(p[2]) - z, dy = p[1] - y; return [p[0], y + dz * s + dy * c, sg * (z + dz * c - dy * s)]; }));
}
/** 翼の外側を後ろへ畳む：前の縁を下にして立て、胴の横に沿わせる（折り目は x・y・z = ±zf） */
export function foldBack(tris, { z, x, y }) {
  return moveTris(cutAtZ(tris, z), ([, , cz]) => (Math.abs(cz) <= z ? null : (p) => { const sg = Math.sign(cz), u = Math.abs(p[2]) - z; return [x - u, y - (p[0] - x), sg * (z + (p[1] - y))]; }));
}
/**
 * 回転翼の羽根を後ろへ畳む。blades は羽根の数、root は羽根の付け根の半径（m）。軸の位置は羽根の先から求める。
 * 羽根は付け根を軸に後ろ（-x）へ回し、左右に width（m）の間に並べる
 */
export function foldRotor(tris, { blades, root, width }) {
  const pts = [];
  for (let i = 0; i < tris.length; i += 3) pts.push([tris[i], tris[i + 2]]);
  let cx = (Math.min(...pts.map((p) => p[0])) + Math.max(...pts.map((p) => p[0]))) / 2, cz = (Math.min(...pts.map((p) => p[1])) + Math.max(...pts.map((p) => p[1]))) / 2, dirs = [];
  for (let k = 0; k < 8; k++) { // 羽根の先を角度で分け、その真ん中を軸にする
    const R = Math.max(...pts.map(([x, z]) => Math.hypot(x - cx, z - cz)));
    const tips = pts.filter(([x, z]) => Math.hypot(x - cx, z - cz) > R * (k ? 0.85 : 0.7)).map(([x, z]) => [Math.atan2(z - cz, x - cx), x, z]).sort((a, b) => a[0] - b[0]);
    const groups = [];
    for (const t of tips) { const g = groups.at(-1); if (g && t[0] - g.at(-1)[0] < Math.PI / blades) g.push(t); else groups.push([t]); }
    if (groups.length > 1 && groups[0][0][0] + 2 * Math.PI - groups.at(-1).at(-1)[0] < Math.PI / blades) groups[0].unshift(...groups.pop());
    if (groups.length !== blades) throw new Error(`回転翼の羽根が ${groups.length} 枚に見える（書いてあるのは ${blades} 枚）`);
    const ends = groups.map((g) => [0, 1].map((j) => (Math.min(...g.map((t) => t[1 + j])) + Math.max(...g.map((t) => t[1 + j]))) / 2));
    cx = ends.reduce((a, e) => a + e[0], 0) / blades; cz = ends.reduce((a, e) => a + e[1], 0) / blades;
    dirs = ends.map(([x, z]) => Math.atan2(z - cz, x - cx));
  }
  const R = Math.max(...pts.map(([x, z]) => Math.hypot(x - cx, z - cz)));
  // 左から右への並び順に、畳んだ先の横の位置を割り振る
  const order = dirs.map((a, i) => [Math.sin(a), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, i]) => i);
  const turn = dirs.map((a, i) => { const tip = blades > 1 ? (order.indexOf(i) / (blades - 1) - 0.5) * width : 0; return Math.PI - Math.asin(Math.max(-1, Math.min(1, (tip - Math.sin(a) * root) / (R - root)))) - a; });
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  return moveTris(tris, ([x, , z]) => {
    if (Math.hypot(x - cx, z - cz) < root) return null;
    const a = Math.atan2(z - cz, x - cx), i = dirs.reduce((b, d, j) => (Math.abs(wrap(a - d)) < Math.abs(wrap(a - dirs[b])) ? j : b), 0);
    const hx = cx + Math.cos(dirs[i]) * root, hz = cz + Math.sin(dirs[i]) * root, c = Math.cos(turn[i]), s = Math.sin(turn[i]);
    return (p) => [hx + (p[0] - hx) * c - (p[2] - hz) * s, p[1], hz + (p[0] - hx) * s + (p[2] - hz) * c];
  });
}

/** 三角形の並びを、頂点を共有する形にする（1 mm の目でまとめる。つぶれた三角形は落とす） */
export function weld(tris, grid = 1000) {
  const at = new Map(), v = [], t = [];
  for (let i = 0; i < tris.length; i += 9) {
    const id = [0, 3, 6].map((k) => {
      const p = [0, 1, 2].map((j) => Math.round(tris[i + k + j] * grid)), key = p.join();
      let n = at.get(key);
      if (n === undefined) { n = v.length / 3; at.set(key, n); v.push(p[0] / grid, p[1] / grid, p[2] / grid); }
      return n;
    });
    if (id[0] !== id[1] && id[1] !== id[2] && id[2] !== id[0]) t.push(...id);
  }
  return { v, t };
}

/**
 * 三角形を減らす：形のずれが tol（m）までの辺を、ずれの小さい順につぶす（max 枚より多ければ、その後もつぶす）。返り値：{ v, t }
 */
export function simplify({ v, t }, { tol = 0.02, max = 6000 } = {}) {
  const V = Float64Array.from(v), T = Int32Array.from(t), nv = V.length / 3, nt = T.length / 3;
  const Q = new Float64Array(nv * 10), W = new Float64Array(nv), alive = new Uint8Array(nt).fill(1), stamp = new Int32Array(nv), gone = new Uint8Array(nv);
  const of = Array.from({ length: nv }, () => []);
  const normal = (a, b, c) => {
    const ux = V[3 * b] - V[3 * a], uy = V[3 * b + 1] - V[3 * a + 1], uz = V[3 * b + 2] - V[3 * a + 2], wx = V[3 * c] - V[3 * a], wy = V[3 * c + 1] - V[3 * a + 1], wz = V[3 * c + 2] - V[3 * a + 2];
    return [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
  };
  const plane = (i, n, d, w) => { const q = [n[0] * n[0], n[0] * n[1], n[0] * n[2], n[0] * d, n[1] * n[1], n[1] * n[2], n[1] * d, n[2] * n[2], n[2] * d, d * d]; for (let k = 0; k < 10; k++) Q[10 * i + k] += q[k] * w; };
  const edges = new Map(), ek = (a, b) => (a < b ? a * nv + b : b * nv + a);
  let left = 0;
  for (let i = 0; i < nt; i++) {
    const a = T[3 * i], b = T[3 * i + 1], c = T[3 * i + 2], n = normal(a, b, c), l = Math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2);
    if (l < 1e-10) { alive[i] = 0; continue; }
    left++;
    const u = n.map((x) => x / l), d = -(u[0] * V[3 * a] + u[1] * V[3 * a + 1] + u[2] * V[3 * a + 2]);
    for (const p of [a, b, c]) { plane(p, u, d, l); W[p] += l; of[p].push(i); }
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = ek(p, q), e = edges.get(k); if (e) e[2]++; else edges.set(k, [p, q, 1, u, l]); }
  }
  // 縁（片側だけに面のある辺）は、縁に立てた面で押さえて縮ませない
  for (const [a, b, n, u, l] of edges.values()) {
    if (n !== 1) continue;
    const e = [V[3 * b] - V[3 * a], V[3 * b + 1] - V[3 * a + 1], V[3 * b + 2] - V[3 * a + 2]], m = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]], s = Math.sqrt(m[0] ** 2 + m[1] ** 2 + m[2] ** 2);
    if (s < 1e-9) continue;
    const w = m.map((x) => x / s), d = -(w[0] * V[3 * a] + w[1] * V[3 * a + 1] + w[2] * V[3 * a + 2]);
    plane(a, w, d, l * 4); plane(b, w, d, l * 4);
  }
  const err = (q, x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const q = new Float64Array(10);
  /** 辺をつぶす先（両端・真ん中・ずれが最小の点の中で一番良い所）と、ずれの 2 乗 */
  const cost = (a, b) => {
    for (let k = 0; k < 10; k++) q[k] = Q[10 * a + k] + Q[10 * b + k];
    const P = [[V[3 * a], V[3 * a + 1], V[3 * a + 2]], [V[3 * b], V[3 * b + 1], V[3 * b + 2]]];
    P.push([0, 1, 2].map((k) => (P[0][k] + P[1][k]) / 2));
    const det = q[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[5] - q[4] * q[2]), w = W[a] + W[b];
    if (Math.abs(det) > 1e-4 * w * w * w) {
      const B = [-q[3], -q[6], -q[8]];
      const o = [(B[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (B[1] * q[7] - q[5] * B[2]) + q[2] * (B[1] * q[5] - q[4] * B[2])) / det, (q[0] * (B[1] * q[7] - q[5] * B[2]) - B[0] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * B[2] - B[1] * q[2])) / det, (q[0] * (q[4] * B[2] - B[1] * q[5]) - q[1] * (q[1] * B[2] - B[1] * q[2]) + B[0] * (q[1] * q[5] - q[4] * q[2])) / det];
      const L2 = (P[0][0] - P[1][0]) ** 2 + (P[0][1] - P[1][1]) ** 2 + (P[0][2] - P[1][2]) ** 2;
      if ((o[0] - P[2][0]) ** 2 + (o[1] - P[2][1]) ** 2 + (o[2] - P[2][2]) ** 2 < L2 * 4) P.push(o);
    }
    let best = null, be = Infinity;
    for (const p of P) { const e = Math.max(0, err(q, ...p)) / w; if (e < be - 1e-15) { be = e; best = p; } }
    return [be, best];
  };
  // ずれの小さい順の山（二分木）
  const heap = [], less = (x, y) => x[0] < y[0] || (x[0] === y[0] && x[5] < y[5]);
  let serial = 0;
  const put = (a, b) => { const [e, p] = cost(a, b); heap.push([e, a, b, stamp[a] + stamp[b], p, serial++]); for (let i = heap.length - 1; i > 0;) { const j = (i - 1) >> 1; if (!less(heap[i], heap[j])) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  const take = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let i = 0; ;) { let m = i; const l = 2 * i + 1; if (l < heap.length && less(heap[l], heap[m])) m = l; if (l + 1 < heap.length && less(heap[l + 1], heap[m])) m = l + 1; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
  for (const [a, b] of edges.values()) put(a, b);
  const ring = (a) => { const s = new Set(); for (const i of of[a]) if (alive[i]) for (let k = 0; k < 3; k++) if (T[3 * i + k] !== a) s.add(T[3 * i + k]); return s; };
  /** a と b を p に寄せたとき、残る面が裏返るか・つぶれるか */
  const flips = (a, b, p) => {
    for (const [x, y] of [[a, b], [b, a]]) for (const i of of[x]) {
      if (!alive[i]) continue;
      const ids = [T[3 * i], T[3 * i + 1], T[3 * i + 2]];
      if (ids.includes(y)) continue;
      const n0 = normal(...ids), P = ids.map((j) => (j === x ? p : [V[3 * j], V[3 * j + 1], V[3 * j + 2]]));
      const u = [0, 1, 2].map((k) => P[1][k] - P[0][k]), w = [0, 1, 2].map((k) => P[2][k] - P[0][k]), n1 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const l0 = Math.sqrt(n0[0] ** 2 + n0[1] ** 2 + n0[2] ** 2), l1 = Math.sqrt(n1[0] ** 2 + n1[1] ** 2 + n1[2] ** 2);
      if (l1 < 1e-9 || n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < 0.3 * l0 * l1) return true;
    }
    return false;
  };
  while (heap.length) {
    const [e, a, b, st, p] = take();
    if (gone[a] || gone[b] || st !== stamp[a] + stamp[b]) continue;
    if (e > tol * tol && left <= max) break;
    const ra = ring(a), rb = ring(b);
    if (!ra.has(b)) continue;
    let shared = 0;
    for (const x of ra) if (rb.has(x)) shared++;
    if (shared > 2 || flips(a, b, p)) continue;
    V.set(p, 3 * a);
    for (let k = 0; k < 10; k++) Q[10 * a + k] += Q[10 * b + k];
    W[a] += W[b];
    gone[b] = 1;
    for (const i of of[b]) {
      if (!alive[i]) continue;
      for (let k = 0; k < 3; k++) if (T[3 * i + k] === b) T[3 * i + k] = a;
      const [x, y, z] = [T[3 * i], T[3 * i + 1], T[3 * i + 2]];
      if (x === y || y === z || z === x) { alive[i] = 0; left--; } else of[a].push(i);
    }
    of[a] = of[a].filter((i) => alive[i]);
    const r = ring(a);
    // まわりの点も、つながる辺が変わったので測り直す
    stamp[a] += stamp[b] + 1;
    for (const x of r) put(a, x);
  }
  const map = new Int32Array(nv).fill(-1), ov = [], ot = [];
  for (let i = 0; i < nt; i++) if (alive[i]) for (let k = 0; k < 3; k++) { const j = T[3 * i + k]; if (map[j] < 0) { map[j] = ov.length / 3; ov.push(V[3 * j], V[3 * j + 1], V[3 * j + 2]); } ot.push(map[j]); }
  return { v: ov, t: ot };
}

/** 稜線：折れ目の角が deg より大きい辺のうち、長さが min（m）以上の物。[頂点の番号の対, …] */
export function creases({ v, t }, { deg = 34, min = 0.25 } = {}) {
  const n = [], at = new Map(), c = Math.cos(rad(deg)), out = [];
  const nv = v.length / 3;
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, d] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3], u = [0, 1, 2].map((k) => v[b + k] - v[a + k]), w = [0, 1, 2].map((k) => v[d + k] - v[a + k]);
    const m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.sqrt(m[0] ** 2 + m[1] ** 2 + m[2] ** 2) || 1;
    n.push(m.map((x) => x / l));
    for (const [p, q] of [[t[i], t[i + 1]], [t[i + 1], t[i + 2]], [t[i + 2], t[i]]]) { const k = p < q ? p * nv + q : q * nv + p; if (!at.has(k)) at.set(k, [Math.min(p, q), Math.max(p, q)]); at.get(k).push(i / 3); }
  }
  for (const [p, q, ...f] of at.values()) {
    if (Math.sqrt([0, 1, 2].reduce((s, k) => s + (v[3 * p + k] - v[3 * q + k]) ** 2, 0)) < min) continue;
    if (f.length !== 2 || n[f[0]].reduce((s, x, k) => s + x * n[f[1]][k], 0) < c) out.push(p, q);
  }
  return out;
}
