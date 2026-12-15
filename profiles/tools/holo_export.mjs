// 艦級の立体を組んで、三角形と目印の点を JSON に書き出す（写真と重ねて確かめる holo_fit.py が読む。npm test とは別）。
// 使い方: node profiles/tools/holo_export.mjs <艦級> <old|new> <出力.json> [平面.json]
// - old は平面のデータ（plan）を付けずに組む（今の形）。new は ships.json の plan（holo_data.py で plan/ から付けたもの。か引数の平面）を付けて組む
// - shape は平面の形と側面図の外形の hash（plan の checks に書き、組み立てで今の形と突き合わせる）
// - new は、配置（profiles/fit/<艦級>.json）があれば部品（profiles/parts/）も置く（画面と同じ形を写真と比べる）
// - 座標は立体のもの（m、原点は艦の中央・水線、x は艦首が +、y は上が +、z は右舷が +）
// - parts は置いた部品 1 つずつの三角形と線（写真に写して位置を確かめる。HOLO_PARTS=0 なら空）
// - kp は確かめの点（plan の checks の keypoints）が形の面（部品そのものは数えない）から離れている距離（m）。精密にした艦級は 0.5 m を超えると組み立てが止まる
// - 目印の点（points）は側面図から決まる点（艦首の先・艦尾の甲板・一番高い所・水線の前後）。写真の向きを点で決めるときの候補
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { threeBundle, planShapeHash, loadParts, readFit, holoFit, planPointGaps } from '../../scripts/holo.mjs';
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
writeFileSync(out, JSON.stringify({ id: cid, which, L: s.L, B: b.B, H: b.H, xa, xb, length_m: plan?.length_m ?? null, shape: plan ? planShapeHash(plan, s.outline) : null, points, top: deck, deck: deckLine, kp, parts: placedParts, partErrors: b.partErrors, tris }));
console.log(cid, which, '三角形', tris.length / 9, '線', JSON.stringify(b.segs));
