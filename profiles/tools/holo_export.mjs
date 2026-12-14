// 艦級の立体を組んで、三角形と目印の点を JSON に書き出す（写真と重ねて確かめる holo_fit.py が読む。npm test とは別）。
// 使い方: node profiles/tools/holo_export.mjs <艦級> <old|new> <出力.json> [平面.json]
// - old は平面のデータ（plan）を付けずに組む（今の形）。new は profiles/plan/<艦級>.json（か引数の平面）を付けて組む
// - 座標は立体のもの（m、原点は艦の中央・水線、x は艦首が +、y は上が +、z は右舷が +）
// - 目印の点（points）は側面図から決まる点（艦首の先・艦尾の甲板・一番高い所・水線の前後）。写真の向きを点で決めるときの候補
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { threeBundle } from '../../scripts/holo.mjs';
import { buildHolo } from '../../site/js/holo-geom.js';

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
  const p = planArg || join(ROOT, 'profiles/plan', `${cid}.json`);
  if (!existsSync(p)) { console.error(`${p} が無い`); process.exit(1); }
  plan = JSON.parse(readFileSync(p, 'utf8'));
  s.plan = plan;
}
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
writeFileSync(out, JSON.stringify({ id: cid, which, L: s.L, B: b.B, H: b.H, xa, xb, length_m: plan?.length_m ?? null, points, top: deck, deck: deckLine, tris }));
console.log(cid, which, '三角形', tris.length / 9, '線', JSON.stringify(b.segs));
