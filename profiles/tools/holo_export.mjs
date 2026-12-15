// 艦級の立体を組んで、三角形と目印の点を JSON に書き出す（写真と重ねて確かめる holo_fit.py が読む。npm test とは別）。
// 使い方: node profiles/tools/holo_export.mjs <艦級> <old|new> <出力.json> [平面.json]
// - old は平面のデータ（plan）を付けずに組む（今の形）。new は ships.json の plan（holo_data.py で plan/ から付けたもの。か引数の平面）を付けて組む
// - shape は平面の形と側面図の外形の hash（plan の checks に書き、組み立てで今の形と突き合わせる）
// - new は、配置（profiles/fit/<艦級>.json）があれば部品（profiles/parts/）も置く（画面と同じ形を写真と比べる）
// - 座標は立体のもの（m、原点は艦の中央・水線、x は艦首が +、y は上が +、z は右舷が +）
// - parts は置いた部品 1 つずつの三角形と線（写真に写して位置を確かめる。HOLO_PARTS=0 なら空）
// - kp は確かめの点（plan の checks の keypoints）が形の面（部品そのものは数えない）から離れている距離（m）。精密にした艦級は 0.5 m を超えると組み立てが止まる
// - auto は側面図の外形から自動で作った上部構造の柱（艦尾からの m・高さ・底の幅）。段（levels）にした艦級では、段にも甲板にも部品にも由来しない側面図の押し出しの名残り
//   （holo_fit.py leftovers が一覧にする）。幅は柱の底の幅。ra・rb は立体の x なので、plan の m には holo_fit.py が直す
// - roof の on_part は根元の真下（x・z が囲みに入る）にある別の部品のうち、上端が根元以下の一番高い物、in_part は根元がその上端と下端の間にある別の部品（立つ・刺さる部品を浮きと誤らないため）
// - roof は高さを書いた部品（壁に貼る板を除く）の根元（置いた高さ）と、真下の形の面（船体・平面のブロック・張り出す板。側面図の柱・部品は数えない）の高さ。
//   at は配置の at（部品の根元）、mount は fit の mounts の番号。配置の高さが null の部品（真下の面へ落とす物）は入れない
// - wall_panels は壁に貼る板（板と線だけの部品。レーダーの面など）の確かめ（組み立ての holoWallPanels と同じ関数 holoWallPanelProblems の結果。{n: 板の数, problems: [文…]}）。
//   組み立てが止まる問題を、止めずに全部出す（holo_fit.py check が警告にする）。部品を置かない（HOLO_PARTS=0・配置が無い）ときは null
// - 目印の点（points）は側面図から決まる点（艦首の先・艦尾の甲板・一番高い所・水線の前後）。写真の向きを点で決めるときの候補
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { threeBundle, planShapeHash, loadParts, readFit, holoFit, planPointGaps, wallPanelPart, holoWallPanelProblems } from '../../scripts/holo.mjs';
import { buildHolo } from '../../site/js/holo-geom.js';
import { placeParts } from '../../site/js/holo-parts.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const [cid, which, out, planArg] = process.argv.slice(2);
if (!cid || !['old', 'new'].includes(which) || !out) {
  console.error('使い方: node profiles/tools/holo_export.mjs <艦級> <old|new> <出力.json> [平面.json]');
  process.exit(2);
}
const ctx = {}; ctx.globalThis = ctx; ctx.self = ctx; vm.createContext(ctx);
vm.runInContext(threeBundle(ROOT).buf.toString('utf8'), ctx);
const THREE = ctx.THREE;
const ships = JSON.parse(readFileSync(join(ROOT, 'profiles/holo/ships.json'), 'utf8'));
const s0 = ships.find((x) => x.id === cid);
if (!s0) { console.error(`${cid}：ships.json に無い`); process.exit(1); }
const s = structuredClone(s0);
delete s.plan;
let plan = null;
if (which === 'new') {
  // 平面は ships.json の plan（holo_data.py が plan/ から付け、流用 from を展開したもの）。引数があればそちら
  if (planArg) {
    if (!existsSync(planArg)) { console.error(`${planArg} が無い`); process.exit(1); }
    plan = JSON.parse(readFileSync(planArg, 'utf8'));
  } else {
    plan = s0.plan;
    if (!plan) { console.error(`${cid}：ships.json に plan が無い（python3 profiles/tools/holo_data.py を回す）`); process.exit(1); }
  }
  // ships.json の plan の y_scale は {v, src, conf} の物。組み立てには数で渡す（画面に送る holoPlan と同じ）
  s.plan = plan.y_scale && typeof plan.y_scale === 'object' ? { ...plan, y_scale: plan.y_scale.v } : plan;
}
// HOLO_PARTS=0 なら部品を置かない（holo_fit.py check --no-parts。数が下がった理由が上部構造の形か部品の位置かを切り分ける）
if (which === 'new' && process.env.HOLO_PARTS !== '0') {
  const fit = readFit(ROOT, cid);
  if (fit) { const f = holoFit(fit, s0, loadParts(ROOT)); s.fit = f.geo; s.parts = f.parts; }
}
// 確かめの点と形の面の離れ（画面と同じ形で測る。部品そのものは面に数えない）
const kp = plan && (plan.checks ?? []).length ? planPointGaps(THREE, s, plan).map((g) => ({ photo: g.photo, what: g.what, gap: +g.gap.toFixed(3) })) : [];
const b = buildHolo(THREE, s);
const tris = [];
b.G.updateMatrixWorld(true);
const v = new THREE.Vector3();
b.G.traverse((o) => {
  if (o.isMesh && !o.userData.car && !o.userData.noSlice) {
    const g = o.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld); tris.push(+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)); }
  }
});
// 置いた部品を 1 つずつ（画面は種類ごとに 1 つの形にまとめるので、同じ配置をもう一度解く。落とした高さは組んだ結果から引く）
const placedParts = [];
if (s.fit && s.parts && !b.partErrors.length) {
  const Lf = s.fit.length_m || plan?.length_m || (b.xb - b.xa);
  const dropY = (x, z) => b.parts.find((q) => Math.abs(q.at[0] - x) < 1e-6 && Math.abs(q.at[2] - z) < 1e-6)?.at[1] ?? NaN;
  const r3 = (a) => a.map((n) => +n.toFixed(3));
  placeParts(s.fit.mounts, s.parts, { X: (x) => b.xa + (x * (b.xb - b.xa)) / Lf, dropY }).forEach((q, i) => placedParts.push({ n: i, id: q.id, at: r3(q.at), tris: r3(q.pos), wires: r3(q.wires) }));
}
// 自動の柱（側面図の押し出し）：組んだ結果の auto と、柱の面（ExtrudeGeometry で、名前の付かない面のうち x・高さの範囲が合う物）を突き合わせて、底の幅を出す
const stackMeshes = new Set();
// 注意：名前の付かない ExtrudeGeometry は柱のほかに、張り出す板（decks）・潜舵（fins）もある。いまの 4 艦級には無いが、これらを持つ艦級（潜水艦など）を精密にする前に、柱の面を見分ける印を組み立て側に付けること
const cand = b.G.children.filter((o) => o.isMesh && !o.isLineSegments2 && !Object.keys(o.userData).length && o.geometry.type === 'ExtrudeGeometry');
cand.forEach((o) => o.geometry.computeBoundingBox());
const auto = b.auto.map((a) => {
  // 柱の面は柱と同じ順に G へ足される。柱の範囲に収まる最初の面（柱の面は柱の外形で切るので、範囲より狭くなることがある）
  const hit = cand.find((o) => { const bb = o.geometry.boundingBox; return !stackMeshes.has(o) && bb.min.x >= a.ra - 0.03 && bb.max.x <= a.rb + 0.03 && bb.min.y >= a.y0 - 0.03 && bb.max.y <= a.y1 + 0.03; });
  if (hit) stackMeshes.add(hit);
  const w = hit ? +(hit.geometry.boundingBox.max.z - hit.geometry.boundingBox.min.z).toFixed(2) : null;
  return { ra: +a.ra.toFixed(3), rb: +a.rb.toFixed(3), y0: +a.y0.toFixed(3), y1: +a.y1.toFixed(3), width: w };
});
// 高さを書いた部品の根元と、真下の形の面（屋根）
const roof = [];
let roofError = null;
if (which === 'new' && s.fit && s.parts && !b.partErrors.length && placedParts.length) {
  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
  const targets = b.G.children.filter((o) => o.isMesh && !o.isLineSegments2 && !o.userData.car && !o.userData.noSlice && !o.userData.part && !stackMeshes.has(o));
  const below = (x, z) => { ray.set(new THREE.Vector3(x, b.H + 50, z), down); const hit = ray.intersectObjects(targets, false); return hit.length ? hit[0].point.y : null; };
  const Lf = s.fit.length_m || plan?.length_m || (b.xb - b.xa);
  // 置いた部品 1 つずつの囲み（三角形と線の頂点）
  const boxes = placedParts.map((q) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const a of [q.tris, q.wires]) for (let k = 0; k + 2 < a.length; k += 3) for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d], a[k + d]); hi[d] = Math.max(hi[d], a[k + d]); }
    return [lo, hi];
  });
  const flags = [];
  s.fit.mounts.forEach((m, i) => {
    const explicit = m.grid ? m.y !== null && m.y !== undefined : m.at[1] !== null;
    const n = m.grid ? m.grid.n[0] * m.grid.n[1] : 1 + (m.mirror && m.at[2] !== 0 ? 1 : 0);
    for (let k = 0; k < n; k++) flags.push({ mount: i, explicit, panel: wallPanelPart(s.parts[m.part]) });
  });
  if (flags.length !== placedParts.length) roofError = `配置の行と置いた部品の数が合わない（${flags.length} と ${placedParts.length}）`;
  else {
    placedParts.forEach((q, i) => {
      const f = flags[i];
      if (!f.explicit || f.panel) return;
      const y = below(q.at[0], q.at[2]);
      // 真下（x・z が囲みに入る）の別の部品：根元の下に上端がある物の一番高い上端（on_part）と、根元がその高さの内にある物（in_part）
      let onPart = null, inPart = null;
      placedParts.forEach((o, j) => {
        if (j === i) return;
        const [lo, hi] = boxes[j];
        if (q.at[0] < lo[0] || q.at[0] > hi[0] || q.at[2] < lo[2] || q.at[2] > hi[2]) return;
        const info = { n: o.n, id: o.id, bottom: +lo[1].toFixed(3), top: +hi[1].toFixed(3) };
        if (lo[1] < q.at[1] - 1e-6 && q.at[1] < hi[1] - 1e-6) { if (!inPart || info.top > inPart.top) inPart = info; }
        else if (hi[1] <= q.at[1] + 1e-6 && (!onPart || info.top > onPart.top)) onPart = info;
      });
      roof.push({ n: q.n, id: q.id, mount: f.mount, x_m: +(((q.at[0] - b.xa) * Lf) / (b.xb - b.xa)).toFixed(2), z: q.at[2], base: q.at[1], surface: y === null ? null : +y.toFixed(3), on_part: onPart, in_part: inPart });
    });
  }
}
// 壁に貼る板の確かめ（組み立てと同じ関数。配置のある艦級だけ）
const wallPanels = which === 'new' && s.fit && s.parts ? holoWallPanelProblems(THREE, s) : null;
// 側面図から決まる目印の点
const P = s.outline;
const xa = b.xa, xb = b.xb;
const topAt = (x) => { let t = -1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], c = P[i]; if ((a[0] <= x) !== (c[0] <= x)) t = Math.max(t, a[1] + ((c[1] - a[1]) * (x - a[0])) / (c[0] - a[0])); } return t; };
const bow = P.reduce((m, p) => (p[0] > m[0] || (p[0] === m[0] && p[1] > m[1]) ? p : m));
const stern = P.reduce((m, p) => (p[0] < m[0] || (p[0] === m[0] && p[1] > m[1]) ? p : m));
const top = P.reduce((m, p) => (p[1] > m[1] ? p : m));
const deck = []; for (let i = 0; i <= 60; i++) { const x = xa + ((xb - xa) * i) / 60; deck.push([+x.toFixed(2), +topAt(Math.min(xb - 1e-3, Math.max(xa + 1e-3, x))).toFixed(2)]); }
const deckLine = b.deck.map((y, i) => [+(xa + ((xb - xa) * i) / (b.deck.length - 1)).toFixed(2), +y.toFixed(2)]).filter((_, i) => i % 6 === 0);
const points = { bow_tip: [bow[0], bow[1], 0], stern_top: [stern[0], stern[1], 0], highest: [top[0], top[1], 0] };
writeFileSync(out, JSON.stringify({ id: cid, which, L: s.L, B: b.B, H: b.H, xa, xb, length_m: plan?.length_m ?? null, shape: plan ? planShapeHash(plan, s.outline) : null, points, top: deck, deck: deckLine, kp, parts: placedParts, partErrors: b.partErrors, auto, roof, roof_error: roofError, wall_panels: wallPanels, tris }));
console.log(cid, which, '三角形', tris.length / 9, '線', JSON.stringify(b.segs));
