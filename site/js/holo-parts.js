// 艦級の立体に置く部品（装備の形）を、基本の形の並びから三角形と線に起こす。three.js に依らない（node の試験でも同じ形）。
// - 部品の座標：原点は取り付け面の中心、x は艦首の向きが +、y は上が +、z は右舷が +（m）
// - 形の種類は PART_KINDS。面は外向きにそろえる（閉じた形は符号付きの体積が正）
// - 配置（placeParts）：位置・向き（yaw）・左右（mirror）・並び（grid）を掛け、立体の座標の三角形と線にする

/** 形の種類 */
export const PART_KINDS = new Set(['box', 'frustum', 'lathe', 'extrude', 'prism', 'tube', 'panel', 'wire']);

const RAD = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** 三角形を足す。dir があれば、面の向きが dir の側になるよう頂点の順を入れ替える */
function tri(pos, a, b, c, dir) {
  if (dir && dot(cross(sub(b, a), sub(c, a)), dir) < 0) pos.push(...a, ...c, ...b);
  else pos.push(...a, ...b, ...c);
}
const quad = (pos, a, b, c, d, dir) => { tri(pos, a, b, c, dir); tri(pos, a, c, d, dir); };

/** 2 次元の多角形の符号付きの面積（反時計回りが +） */
const area2 = (P) => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += P[j][0] * P[i][1] - P[i][0] * P[j][1]; return s / 2; };
/** 単純な多角形（凹んでいてよい）を三角形に分ける。返すのは反時計回りの頂点の番号の組 */
function triangulate(P) {
  const idx = P.map((_, i) => i);
  if (area2(P) < 0) idx.reverse();
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inside = (p, a, b, c) => cr(a, b, p) >= 0 && cr(b, c, p) >= 0 && cr(c, a, p) >= 0;
  const out = [];
  let guard = P.length * P.length + 8;
  while (idx.length > 3 && guard-- > 0) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
      if (cr(P[a], P[b], P[c]) <= 1e-12) continue;
      if (idx.some((k) => k !== a && k !== b && k !== c && inside(P[k], P[a], P[b], P[c]))) continue;
      out.push([a, b, c]); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}

/** 8 つの角（番号の 1 の位が 1 つ目の軸、2 の位が 2 つ目、4 の位が 3 つ目）から 6 面を張る。面は中心の外向き */
function hexa(pos, c) {
  const ctr = mul(c.reduce(add, [0, 0, 0]), 1 / 8);
  for (const f of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) {
    const q = f.map((i) => c[i]);
    quad(pos, q[0], q[1], q[2], q[3], sub(mul(q.reduce(add, [0, 0, 0]), 0.25), ctr));
  }
}

/** y を軸にした円錐台（底が y=0、上が y=h）。r が 0 の側は尖る */
function frustumY(r0, r1, h, n) {
  const pos = [];
  const ring = (r, y) => { const o = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; o.push([r * Math.cos(a), y, r * Math.sin(a)]); } return o; };
  const B = ring(r0, 0), T = ring(r1, h);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, m = ((i + 0.5) / n) * Math.PI * 2, dir = [Math.cos(m), 0, Math.sin(m)];
    if (r0 > 0 && r1 > 0) quad(pos, B[i], B[j], T[j], T[i], dir);
    else if (r0 > 0) tri(pos, B[i], B[j], [0, h, 0], dir);
    else if (r1 > 0) tri(pos, [0, 0, 0], T[j], T[i], dir);
    if (r0 > 0) tri(pos, [0, 0, 0], B[i], B[j], [0, -1, 0]);
    if (r1 > 0) tri(pos, [0, h, 0], T[i], T[j], [0, 1, 0]);
  }
  return pos;
}
/** 点の並び（3 個ずつ）に写像を掛ける */
const mapPos = (pos, f) => { const o = []; for (let i = 0; i < pos.length; i += 3) o.push(...f([pos[i], pos[i + 1], pos[i + 2]])); return o; };
const AXIS = { y: (p) => p, x: ([x, y, z]) => [y, -x, z], z: ([x, y, z]) => [x, -z, y] };
const count = (n, d) => Math.max(3, Math.min(64, Math.round(n ?? d)));

const SHAPES = {
  box(s) {
    const [lx, ly, lz] = s.size, c = Math.cos((s.yaw || 0) * RAD), sn = Math.sin((s.yaw || 0) * RAD);
    const cs = [];
    for (let k = 0; k < 8; k++) {
      const x = (k & 1 ? 0.5 : -0.5) * lx, y = k & 2 ? ly : 0, z = (k & 4 ? 0.5 : -0.5) * lz;
      cs.push(add(s.at, s.yaw ? [x * c - z * sn, y, x * sn + z * c] : [x, y, z]));
    }
    const pos = []; hexa(pos, cs); return { pos };
  },
  frustum(s) {
    const f = AXIS[s.axis || 'y'];
    if (!f) throw new Error(`円錐台の軸（${s.axis}）が x・y・z でない`);
    return { pos: mapPos(frustumY(s.r0, s.r1 ?? s.r0, s.h, count(s.n, 16)), (p) => add(s.at, f(p))) };
  },
  lathe(s) {
    const n = count(s.n, 16), P = s.prof, pos = [];
    const pt = (r, y, i) => { const a = (i / n) * Math.PI * 2; return add(s.at, [r * Math.cos(a), y, r * Math.sin(a)]); };
    const up = P[P.length - 1][1] >= P[0][1];
    for (let k = 0; k + 1 < P.length; k++) {
      const [ra, ya] = P[k], [rb, yb] = P[k + 1];
      for (let i = 0; i < n; i++) {
        const m = ((i + 0.5) / n) * Math.PI * 2;
        // 断面の線の外向き（下から上へ並べた線なら、進む向きの右）
        const nr = (yb - ya) * (up ? 1 : -1), ny = -(rb - ra) * (up ? 1 : -1), dir = [nr * Math.cos(m), ny, nr * Math.sin(m)];
        const a0 = pt(ra, ya, i), a1 = pt(ra, ya, i + 1), b0 = pt(rb, yb, i), b1 = pt(rb, yb, i + 1);
        if (ra > 0 && rb > 0) quad(pos, a0, a1, b1, b0, dir);
        else if (ra > 0) tri(pos, a0, a1, b0, dir);
        else if (rb > 0) tri(pos, a0, b1, b0, dir);
      }
    }
    // 端が軸に届かなければ蓋をする
    for (const [k, sg] of [[0, up ? -1 : 1], [P.length - 1, up ? 1 : -1]]) {
      const [r, y] = P[k]; if (!(r > 0)) continue;
      for (let i = 0; i < n; i++) tri(pos, add(s.at, [0, y, 0]), pt(r, y, i), pt(r, y, i + 1), [0, sg, 0]);
    }
    return { pos };
  },
  extrude(s) {
    const P = area2(s.poly) < 0 ? s.poly.slice().reverse() : s.poly, [z0, z1] = s.z[0] <= s.z[1] ? s.z : [s.z[1], s.z[0]];
    const ys = P.map((p) => p[1]), ya = Math.min(...ys), yb = Math.max(...ys), tp = s.taper || 0;
    const at = s.at || [0, 0, 0];
    const v = (p, z) => add(at, [p[0], p[1], z * (1 - (tp * (p[1] - ya)) / ((yb - ya) || 1))]);
    const pos = [];
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; pos.push(...v(a, z0), ...v(b, z0), ...v(b, z1), ...v(a, z0), ...v(b, z1), ...v(a, z1)); }
    for (const [a, b, c] of triangulate(P)) { pos.push(...v(P[a], z1), ...v(P[b], z1), ...v(P[c], z1)); pos.push(...v(P[a], z0), ...v(P[c], z0), ...v(P[b], z0)); }
    return { pos };
  },
  prism(s) {
    // 上から見た形（[x, z] の並び）を高さの方向へ押し出す。top は上の面の倍率（形の中心に向けて細める）
    const R = area2(s.ring) < 0 ? s.ring.slice().reverse() : s.ring, [y0, y1] = s.y, k = s.top ?? 1;
    const at = s.at || [0, 0, 0];
    const cx = R.reduce((a, p) => a + p[0], 0) / R.length, cz = R.reduce((a, p) => a + p[1], 0) / R.length;
    const b = (p) => add(at, [p[0], y0, p[1]]), t = (p) => add(at, [cx + (p[0] - cx) * k, y1, cz + (p[1] - cz) * k]);
    const pos = [];
    for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; pos.push(...b(p), ...t(p), ...t(q), ...b(p), ...t(q), ...b(q)); }
    for (const [a, c, d] of triangulate(R)) { pos.push(...b(R[a]), ...b(R[c]), ...b(R[d])); if (k > 0) pos.push(...t(R[a]), ...t(R[d]), ...t(R[c])); }
    return { pos };
  },
  tube(s) {
    const d = sub(s.b, s.a), h = Math.hypot(...d), e = norm(d);
    const u = norm(cross(Math.abs(e[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], e)), w = cross(u, e);
    return { pos: mapPos(frustumY(s.r, s.r1 ?? s.r, h, count(s.n, 8)), ([x, y, z]) => add(s.a, add(add(mul(u, x), mul(e, y)), mul(w, z)))) };
  },
  panel(s) {
    // 薄い板。表は at を通り、法線（az：0 が艦首・90 が右舷、el：上向きが +）の向き。厚さ t は裏へ
    const az = (s.normal?.az || 0) * RAD, el = (s.normal?.el || 0) * RAD, [w, h] = s.size, t = s.t ?? 0.15;
    const n = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
    const u = [-Math.sin(az), 0, Math.cos(az)], v = [-Math.sin(el) * Math.cos(az), Math.cos(el), -Math.sin(el) * Math.sin(az)];
    const cs = [];
    for (let k = 0; k < 8; k++) cs.push(add(s.at, add(add(mul(u, (k & 1 ? 0.5 : -0.5) * w), mul(v, (k & 2 ? 0.5 : -0.5) * h)), mul(n, k & 4 ? 0 : -t))));
    const pos = []; hexa(pos, cs); return { pos };
  },
  wire(s) {
    const wires = [];
    for (let i = 0; i + 1 < s.pts.length; i++) wires.push(...s.pts[i], ...s.pts[i + 1]);
    if (s.closed && s.pts.length > 2) wires.push(...s.pts[s.pts.length - 1], ...s.pts[0]);
    return { wires };
  },
};

const z0 = (v) => (v === 0 ? 0 : v);
/** 点の並び（3 個ずつ）の囲み [[最小], [最大]] */
export function bboxOf(...arrs) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const a of arrs) for (let i = 0; i < a.length; i++) { const k = i % 3; if (a[i] < lo[k]) lo[k] = a[i]; if (a[i] > hi[k]) hi[k] = a[i]; }
  return [lo.map(z0), hi.map(z0)];
}

/** 細い筒（砲身・支柱）と見なす半径（m）。これより細い筒・線・板は、部品の「胴」に数えない */
export const THIN_TUBE = 0.4;
/**
 * 部品 1 つの形（部品の座標）。def.shapes は基本の形の並び。
 * 返り値：pos（三角形の頂点。9 個で 1 枚）・wires（線。6 個で 1 本）・bbox・
 * core（胴の点。線・板・細い筒を除く。置いた先で、側面図の同じ出っ張りを消す範囲を決めるのに使う）
 */
export function partGeometry(def) {
  if (!def || !Array.isArray(def.shapes) || !def.shapes.length) throw new Error('部品に形が無い（shapes）');
  const pos = [], wires = [], core = [];
  for (const s of def.shapes) {
    const f = s && PART_KINDS.has(s.kind) ? SHAPES[s.kind] : null;
    if (!f) throw new Error(`部品の形の種類（${s?.kind}）が分からない`);
    const g = f(s);
    const thin = s.kind === 'wire' || s.kind === 'panel' || (s.kind === 'tube' && Math.max(s.r, s.r1 ?? s.r) < THIN_TUBE);
    if (g.pos) for (const v of g.pos) { pos.push(v); if (!thin) core.push(v); }
    if (g.wires) for (const v of g.wires) wires.push(v);
  }
  return { pos, wires, core, bbox: bboxOf(pos, wires) };
}

/**
 * 配置を解いて、立体の座標の三角形と線にする。
 * mounts：{part, at: [艦尾からの m, 高さか null, z], yaw?, mirror?} か {part, grid: {x: [a, b], z: [a, b], n: [nx, nz]}, y, yaw?}
 * - yaw（度）：0 で部品の前が艦首、90 で右舷。mirror：左舷（z の符号を変えた位置）にも同じ物を置く
 * - tilt（度）：部品を、原点を通る左右の軸のまわりに後ろへ倒す（上の端が部品の後ろへ寄る）。倒してから yaw で回す。内へ傾いた壁に貼る板（レーダーの面）に使う
 * - 高さが null なら o.dropY(立体の x, z) の高さへ落とす
 * - clear: false を書いた物は、側面図の出っ張りを消さない（舷側の小さい物が、中心線の側の構造まで消さないように）
 * o.X：艦尾からの m → 立体の x。o.onError(誤り, 配置)：あれば、置けない物を飛ばして知らせる（無ければ投げる）
 * 返り値：[{ id, at: [x, y, z], pos, wires, bbox, core（胴の囲み。無ければ null） }]
 */
export function placeParts(mounts, parts, o = {}) {
  const X = o.X || ((x) => x), cache = new Map(), out = [];
  const geo = (id) => {
    if (!cache.has(id)) {
      if (!parts || !parts[id]) throw new Error(`配置の部品 ${id} が無い`);
      cache.set(id, partGeometry(parts[id]));
    }
    return cache.get(id);
  };
  const put = (id, x, y, z, yaw, flip, clear, tilt) => {
    const g = geo(id);
    if (y === null || y === undefined) {
      if (!o.dropY) throw new Error(`${id}：高さ（y）が無く、落とす先も無い`);
      y = o.dropY(x, z);
      if (!Number.isFinite(y)) throw new Error(`${id}：位置（x ${x.toFixed(1)}・z ${z}）の下に面が無く、高さを決められない`);
    }
    const c = Math.cos((yaw || 0) * RAD), s = Math.sin((yaw || 0) * RAD), sg = flip ? -1 : 1;
    const ct = Math.cos((tilt || 0) * RAD), st = Math.sin((tilt || 0) * RAD);
    const f = ([qx, qy, pz]) => { const px = tilt ? qx * ct - qy * st : qx, py = tilt ? qx * st + qy * ct : qy; const rx = yaw ? px * c - pz * s : px, rz = yaw ? px * s + pz * c : pz; return [x + rx, y + py, z + sg * rz]; };
    let pos = mapPos(g.pos, f);
    // 左右を返すと面が裏返るので、頂点の順を入れ替えて外向きに戻す
    if (flip) for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const t = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = t; }
    const wires = mapPos(g.wires, f);
    out.push({ id, at: [x, y, z].map(z0), pos, wires, bbox: bboxOf(pos, wires), core: clear && g.core.length ? bboxOf(mapPos(g.core, f)) : null });
  };
  for (const m of mounts || []) {
    try {
      const clear = m.clear !== false;
      if (m.grid) {
        const { x: [xa, xb], z: [za, zb], n: [nx, nz] } = m.grid;
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          put(m.part, X(nx > 1 ? xa + ((xb - xa) * i) / (nx - 1) : (xa + xb) / 2), m.y, nz > 1 ? za + ((zb - za) * j) / (nz - 1) : (za + zb) / 2, m.yaw, false, clear);
        }
      } else {
        const [x, y, z] = m.at;
        put(m.part, X(x), y, z, m.yaw, false, clear, m.tilt);
        if (m.mirror && z !== 0) put(m.part, X(x), y, -z, m.yaw, true, clear, m.tilt);
      }
    } catch (e) {
      if (!o.onError) throw e;
      o.onError(e, m);
    }
  }
  return out;
}
