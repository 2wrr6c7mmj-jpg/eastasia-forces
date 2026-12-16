// 側面図から艦級の立体を起こす（profiles/holo/index.html の作り方を、サイトで使える形にしたもの）。
// THREE（three.js の名前空間）を引数で受け取る。DOM に触れないので、node でも同じ形を組める（試験）。
// s は立体のデータ（holo/<艦級>.<hash>.json）：L・B・T（m）、sub（潜水艦）、outline（外形）・holes（開口）・lines（線）。
// 座標は m で、原点は艦の中央・水線、x は艦首が +、y は上が +。
// 部品（s.parts：装備の形）と配置（s.fit）があれば、船体・平面のブロックの上に部品を置く（形は holo-parts.js）。
import { placeParts } from './holo-parts.js';

/** 国で色を分ける：露・中・朝は赤、日・米・韓は青、それ以外は緑 */
export const HOLO_SIDE = { CN: 'red', RU: 'red', KP: 'red', JP: 'blue', US: 'blue', KR: 'blue' };
export const HOLO_TINT = { red: [1, 0.34, 0.3], blue: [0.38, 0.82, 1], green: [0.42, 1, 0.58] };
export const holoTint = (country) => HOLO_TINT[HOLO_SIDE[country] ?? 'green'];

/** 大きさの目安の乗用車（全長 4.5 m） */
/**
 * 平面のデータから立体を組む仕組みの版。組み方を変えたら上げる（plan の形の hash に入るので、checks の測り直しが要る）。
 * 2：ブロックを平面の表の x の折れ目で縦に切ってから面を張る（1 は側面の形を丸ごと押し出し、折れ目で大きな三角の面が出た）
 */
export const HOLO_PLAN_GEOM = 2;
/**
 * 船体の型の既定の断面（plan の hull.form）。甲板の縁（平面）・側面図の甲板の線と艦首・艦尾の線・水面下の線に合わせて伸び縮みさせる。
 * 表の x は水線の上の位置（0 が艦尾、1 が艦首）。値は公開の線図に共通する形を数にした推定（確度 C。画面には「推定」と出す）
 * - up：水線（0）から甲板の縁（1）までを分ける高さの割合。down：水線からキールまでを分ける深さの割合
 * - flare：舷の傾き（度。外へ開く角）。flare_mid は表の 0.4 の位置の値で、plan の flare_deg をこれで割った比を全体に掛ける
 *   （掛けた後の艦首の角が 60° を超える flare_deg は、scripts/holo.mjs の検査が止める。型ごとの上限は hullFlareMax）
 * - bow：水線より上の断面の反り（1 は直線。大きいほど水線の近くが細く、甲板の近くで開く）
 * - n：水面下の断面の超楕円の次数（大きいほど箱形、1 に近いほど V 字）
 * - tumble：舷の折れ（plan の hull.knuckle）より上の内への傾きを掛ける割合（艦首では甲板が一番広いので 0 に落とす）
 * - run・entry：側面図に水面下が無い艦級で、キールが水線へ上がる区間（艦尾の側・艦首の側、水線の長さの割合）
 */
export const HULL_FORMS = {
  destroyer: {
    up: [1, 0.8, 0.6, 0.4, 0.2, 0], down: [0.35, 0.65, 0.88, 1], flare_mid: 8,
    flare: [[0, 5], [0.4, 8], [0.7, 13], [0.9, 22], [1, 28]],
    bow: [[0, 1], [0.65, 1], [0.85, 1.4], [1, 1.9]],
    n: [[0, 2.2], [0.3, 3], [0.6, 2.6], [0.85, 1.6], [1, 1.15]],
    tumble: [[0, 1], [0.7, 1], [0.88, 0], [1, 0]],
    run: 0.22, entry: 0.16,
  },
  // フリゲート・コルベット：駆逐艦より舷の開きが少し小さい
  frigate: {
    up: [1, 0.8, 0.6, 0.4, 0.2, 0], down: [0.35, 0.65, 0.88, 1], flare_mid: 7,
    flare: [[0, 4], [0.4, 7], [0.7, 12], [0.9, 20], [1, 26]],
    bow: [[0, 1], [0.65, 1], [0.85, 1.35], [1, 1.8]],
    n: [[0, 2], [0.3, 2.8], [0.6, 2.4], [0.85, 1.5], [1, 1.15]],
    tumble: [[0, 1], [0.7, 1], [0.88, 0], [1, 0]],
    run: 0.24, entry: 0.16,
  },
  // 空母・全通甲板の艦：hull.deck は飛行甲板の下の船体の縁（飛行甲板は decks に書く）。舷はほぼ垂直で、中央は箱形。艦首だけ大きく開く
  carrier: {
    up: [1, 0.8, 0.6, 0.4, 0.2, 0], down: [0.35, 0.65, 0.88, 1], flare_mid: 3,
    flare: [[0, 4], [0.2, 3], [0.7, 3], [0.85, 12], [0.95, 24], [1, 30]],
    bow: [[0, 1], [0.75, 1], [0.9, 1.5], [1, 2]],
    n: [[0, 2.6], [0.2, 4], [0.7, 4], [0.88, 2], [1, 1.2]],
    tumble: [[0, 1], [0.75, 1], [0.9, 0], [1, 0]],
    run: 0.14, entry: 0.1,
  },
  // 揚陸艦（ドック型・強襲揚陸艦）：舷は垂直に近く、艦尾は幅のあるトランサム（ウェルドックの扉）。水面下は箱形
  amphib: {
    up: [1, 0.8, 0.6, 0.4, 0.2, 0], down: [0.35, 0.65, 0.88, 1], flare_mid: 3,
    flare: [[0, 2], [0.4, 3], [0.75, 8], [0.9, 18], [1, 26]],
    bow: [[0, 1], [0.7, 1], [0.88, 1.4], [1, 1.9]],
    n: [[0, 3.5], [0.3, 4.5], [0.65, 3.5], [0.85, 2], [1, 1.2]],
    tumble: [[0, 1], [0.7, 1], [0.88, 0], [1, 0]],
    run: 0.1, entry: 0.13,
  },
  // 補助艦（補給艦・情報収集艦・病院船など商船に近い船体）：平行な中央部が長く、舷は垂直。艦首の近くだけ開く
  auxiliary: {
    up: [1, 0.8, 0.6, 0.4, 0.2, 0], down: [0.35, 0.65, 0.88, 1], flare_mid: 3,
    flare: [[0, 3], [0.4, 3], [0.75, 4], [0.9, 16], [1, 26]],
    bow: [[0, 1], [0.78, 1], [0.92, 1.5], [1, 2]],
    n: [[0, 3], [0.25, 5], [0.7, 5], [0.88, 2.2], [1, 1.2]],
    tumble: [[0, 1], [0.75, 1], [0.9, 0], [1, 0]],
    run: 0.15, entry: 0.1,
  },
  // 小型艇（ミサイル艇・哨戒艇・駆潜艇）：V 字の断面で舷が大きく開き、艦尾は幅のあるトランサムで浅い
  craft: {
    up: [1, 0.75, 0.5, 0.25, 0], down: [0.45, 0.8, 1], flare_mid: 12,
    flare: [[0, 8], [0.4, 12], [0.7, 18], [0.9, 26], [1, 32]],
    bow: [[0, 1], [0.6, 1], [0.85, 1.3], [1, 1.7]],
    n: [[0, 1.6], [0.3, 1.7], [0.6, 1.5], [0.85, 1.25], [1, 1.1]],
    tumble: [[0, 1], [0.7, 1], [0.88, 0], [1, 0]],
    run: 0.08, entry: 0.2,
  },
};
/** 型と書くときの flare_deg の上限（度）：掛けた後の一番大きい角が 60° に届かない所まで。16 を超えない */
export const hullFlareMax = (F) => Math.min(16, Math.floor(((60 * F.flare_mid) / Math.max(...F.flare.map((q) => q[1]))) * 10) / 10);
/** plan の y_scale を数にする（数か {v} の物。無い・数でなければ 1） */
export function planYScale(plan) {
  const y = plan ? plan.y_scale : undefined;
  const v = y && typeof y === 'object' ? y.v : y;
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 1;
}
export const CAR_LENGTH = 4.5;

export function fillMat(THREE, car, clip) {
  const m = new THREE.MeshPhongMaterial({
    color: car ? 0x6b4a14 : 0x414b54, emissive: car ? 0x1a1000 : 0x0a0d10, specular: 0x111111, shininess: 8, flatShading: true, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, clippingPlanes: clip ? [clip] : [],
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uH = { value: m.userData.H || 14 };
    sh.vertexShader = 'varying float vWy;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWy=(modelMatrix*vec4(transformed,1.)).y;');
    sh.fragmentShader = 'uniform float uH;varying float vWy;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor.rgb*=mix(.45,1.08,smoothstep(-.5,uH,vWy));\n#include <dithering_fragment>');
  };
  return m;
}

// 多角形の縦の切り口・横の切り口
function vHits(P, x) {
  const ys = [];
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[j], b = P[i];
    if ((a[0] <= x) !== (b[0] <= x)) ys.push(a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]));
  }
  return ys;
}
function hRuns(P, y) {
  const xs = [];
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[j], b = P[i];
    if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]));
  }
  xs.sort((p, q) => p - q);
  const r = [];
  for (let k = 0; k + 1 < xs.length; k += 2) r.push([xs[k], xs[k + 1]]);
  return r;
}
function clipRect(P, x0, x1, y0, y1) { // Sutherland–Hodgman
  const edges = [
    [(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0]],
    [(p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1]],
  ];
  let out = P;
  for (const [ins, cut] of edges) {
    const inp = out;
    out = [];
    if (!inp.length) break;
    for (let i = 0; i < inp.length; i++) {
      const cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length];
      if (ins(cur)) { if (!ins(prev)) out.push(cut(prev, cur)); out.push(cur); } else if (ins(prev)) out.push(cut(prev, cur));
    }
  }
  return out;
}
/** 多角形を 1 次の関数 f の符号で切る（sg=1 は f≥0 の側、−1 は f≤0 の側） */
function clipHalf(P, f, sg) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const cur = P[i], prev = P[(i + P.length - 1) % P.length], fc = sg * f(cur), fp = sg * f(prev);
    const cut = () => { const t = fp / (fp - fc); return [prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t]; };
    if (fc >= 0) { if (fp < 0) out.push(cut()); out.push(cur); } else if (fp >= 0) out.push(cut());
  }
  return out;
}
const minFilter = (a, w) => a.map((_, i) => { let m = 1e9; for (let k = Math.max(0, i - w); k <= Math.min(a.length - 1, i + w); k++) m = Math.min(m, a[k]); return m; });
const smooth = (a, w) => a.map((_, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - w); k <= Math.min(a.length - 1, i + w); k++) { s += a[k]; n++; } return s / n; });

/**
 * 側面図の外形 P から、上の輪郭・下の輪郭と甲板の線（上部構造を外した線）を出す。x は 360 に分けた並び。
 * 立体を組むときと、平面のデータの確かめ（clear が甲板より上か）で同じものを使う
 */
export function deckLine(P, sub) {
  const xs = P.map((p) => p[0]);
  const xa = Math.min(...xs), xb = Math.max(...xs);
  // 上の輪郭（各 x での一番高い所）と下の輪郭
  const N = 360, dx = (xb - xa) / N, TOP = [], BOT = [];
  for (let i = 0; i <= N; i++) {
    const x = xa + i * dx, h = vHits(P, Math.min(xb - 1e-4, Math.max(xa + 1e-4, x)));
    TOP.push(h.length ? Math.max(...h) : 0);
    BOT.push(h.length ? Math.min(...h) : 0);
  }
  const at = (arr, x) => { const f = (x - xa) / dx, i = Math.max(0, Math.min(N - 1, Math.floor(f))), u = Math.min(1, Math.max(0, f - i)); return arr[i] * (1 - u) + arr[i + 1] * u; };

  let DECK;
  if (sub) {
    // 潜水艦：艇体の上の線（司令塔を除く）。司令塔の長さより広い窓で最小値を取り、両端は上の輪郭に戻す
    const mf = minFilter(TOP, Math.round(N * 0.13));
    DECK = smooth(mf, Math.round(N * 0.03)).map((v, i) => Math.min(v, TOP[i]));
  } else {
    // 甲板の線：狭い窓の最小値（上部構造を外す）と、艦尾・艦首の甲板を結んだ線の低い方
    const mf = minFilter(TOP, Math.round(N * 0.06));
    const band = (a, b) => { const v = TOP.slice(Math.round(N * a), Math.round(N * b) + 1).filter((t) => t > 0.3); return v.length ? Math.min(...v) : 0.6; };
    const ds = band(0.02, 0.16), db = band(0.72, 0.95);
    DECK = mf.map((v, i) => { const u = i / N, ref = ds + (db - ds) * u + 1.2; return Math.max(Math.min(v, ref, TOP[i]), 0.6); });
    DECK = smooth(DECK, Math.round(N * 0.012)).map((v, i) => Math.min(v, TOP[i]));
  }
  return { N, dx, xa, xb, TOP, BOT, DECK, at, deckAt: (x) => at(DECK, x) };
}

/**
 * 船体の上の線（plan の hull.top）：x の範囲ごとに、側面図から出した甲板の線を書いた高さに置き換える。
 * D は deckLine の DECK（実際の高さ）、g は deckLine の返り値（N・dx・xa）、X は艦尾からの m → 立体の x。
 * top は [{ x: [艦尾側の m, 艦首側の m], y: 高さ | [[m, 高さ], …] }]。範囲の外の値は変えない。
 * top が無ければ D をそのまま返す（hull.top を書かない艦級の形は変わらない）。立体を組むときと平面のデータの確かめで同じものを使う
 */
export function hullTopLine(D, g, top, X) {
  if (!top || !top.length) return D;
  const out = D.slice();
  for (const t of top) {
    const a = X(t.x[0]), b = X(t.x[1]);
    const tab = Array.isArray(t.y) ? t.y.map(([m, v]) => [X(m), v]) : null;
    const yAt = (x) => {
      if (!tab) return t.y;
      if (x <= tab[0][0]) return tab[0][1];
      for (let k = 1; k < tab.length; k++) if (x <= tab[k][0]) { const [x0, v0] = tab[k - 1], [x1, v1] = tab[k]; return v0 + ((v1 - v0) * (x - x0)) / ((x1 - x0) || 1); }
      return tab[tab.length - 1][1];
    };
    for (let i = Math.max(0, Math.ceil((a - g.xa) / g.dx - 1e-9)); i <= g.N; i++) {
      const x = g.xa + i * g.dx;
      if (x > b + 1e-9) break;
      out[i] = yAt(x);
    }
  }
  return out;
}

/**
 * 舷の壁の上の縁（plan の hull.top の範囲の bulwark）：x の並び（deckLine と同じ 360 分け）で、壁のある所は上の縁の高さ、無い所は null。
 * D0 は置き換える前の甲板の線（側面図の線）。bulwark.y を書かなければ、上の縁は側面図の線のまま（写真の外形は変えず、甲板だけ下げる）。
 * bulwark を書いた範囲が無ければ null（hull.top だけの艦級・書かない艦級の形は変わらない）。立体を組むときと平面のデータの確かめで同じものを使う
 */
export function bulwarkLine(D0, g, top, X) {
  if (!top || !top.some((t) => t.bulwark)) return null;
  const out = D0.map(() => null);
  for (const t of top) {
    if (!t.bulwark) continue;
    const a = X(t.x[0]), b = X(t.x[1]), by = t.bulwark.y;
    const tab = Array.isArray(by) ? by.map(([m, v]) => [X(m), v]) : null;
    const yAt = (x, i) => {
      if (by === undefined) return D0[i];
      if (!tab) return by;
      if (x <= tab[0][0]) return tab[0][1];
      for (let k = 1; k < tab.length; k++) if (x <= tab[k][0]) { const [x0, v0] = tab[k - 1], [x1, v1] = tab[k]; return v0 + ((v1 - v0) * (x - x0)) / ((x1 - x0) || 1); }
      return tab[tab.length - 1][1];
    };
    for (let i = Math.max(0, Math.ceil((a - g.xa) / g.dx - 1e-9)); i <= g.N; i++) {
      const x = g.xa + i * g.dx;
      if (x > b + 1e-9) break;
      out[i] = yAt(x, i);
    }
  }
  return out;
}

/**
 * 立体を組む。clip は { line, fill }（立ち上げのときに艦尾から描き出す切り口の面。無ければ切らない）。
 * 返り値：G（THREE.Group）・mats（画面の幅を持つ線の材質。解像度を合わせる）・H（一番高い所）・L・B・carPos・xa・xb
 */
export function buildHolo(THREE, s, clip = {}) {
  const plan = s.plan || null;
  // 側面図の高さの倍率（plan の y_scale）：図の縮尺が写真と合わない艦級は、外形・開口・線の高さに掛ける
  // 画面には数で届く（scripts/holo.mjs の holoPlan）。道具は ships.json の plan（{v, src, conf} の物）を渡すことがあるので、物なら v を使う
  const ysc = planYScale(plan);
  const sy = (pts) => (ysc === 1 ? pts : pts.map(([x, y]) => [x, y * ysc]));
  const L = s.L, T = s.T, P = sy(s.outline), HOLES = s.holes.map(sy), LINES = s.lines.map(sy);
  // 平面のデータがあれば、船体の幅は船体の幅（hull_beam）を使う（空母の全幅は飛行甲板の幅で、船体は細い）
  const B = (plan && plan.hull_beam) || s.B, hb = B / 2;
  const G = new THREE.Group();
  const buckets = { b: [], m: [], d: [], a: [] };
  const seg = (k, a, b) => buckets[k].push(a.x, a.y, a.z, b.x, b.y, b.z);
  const poly = (k, pts, closed) => { for (let i = 0; i + 1 < pts.length; i++) seg(k, pts[i], pts[i + 1]); if (closed && pts.length > 2) seg(k, pts[pts.length - 1], pts[0]); };
  const fill = fillMat(THREE, false, clip.fill);
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
  const xa = Math.min(...xs), xb = Math.max(...xs), H = Math.max(...ys), ylo = Math.min(...ys);
  fill.userData.H = Math.max(6, H * 0.6);

  const dl0 = deckLine(P, s.sub);
  const { N, dx, TOP, BOT, at } = dl0;
  let DECK = dl0.DECK;
  const scanX = (y, end) => { const r = hRuns(P, y); if (!r.length) return null; return end > 0 ? Math.max(...r.map((q) => q[1])) : Math.min(...r.map((q) => q[0])); };
  const deckAt = (x) => at(DECK, x);
  // ---- 平面のデータ（艦尾からの m）を立体の x に写す ----
  const lerpT = (tab, x) => { if (!tab || !tab.length) return null; if (x <= tab[0][0]) return tab[0][1]; for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const [x0, v0] = tab[i - 1], [x1, v1] = tab[i]; return v0 + ((v1 - v0) * (x - x0)) / ((x1 - x0) || 1); } return tab[tab.length - 1][1]; };
  const PX = plan ? (xs) => xa + (xs * (xb - xa)) / (plan.length_m || (xb - xa)) : null; // 艦尾からの m → 立体の x
  /** 平面の外形（half か port・stbd）→ {zp(x), zs(x), x0, x1}。x は立体の x */
  const sides = (o) => {
    if (!o) return null;
    const c = o.center || 0, map = (t) => t.map(([x, v]) => [PX(x), v]);
    const S = o.half ? map(o.half.map(([x, h]) => [x, c + h])) : map(o.stbd), Pp = o.half ? map(o.half.map(([x, h]) => [x, c - h])) : map(o.port);
    const x0 = Math.min(S[0][0], Pp[0][0]), x1 = Math.max(S[S.length - 1][0], Pp[Pp.length - 1][0]);
    return { zs: (x) => lerpT(S, x), zp: (x) => lerpT(Pp, x), x0, x1, tab: [...S, ...Pp] };
  };
  // 潜水艦の平面：ブロック（帆・甲板の上の膨らみ）の x の範囲では、艇体の上の線をブロックの前後の外の高さを結んだ線まで下げる
  // （側面図の艇体の上の線は帆より長い膨らみを含むので、そのままだと膨らみが艇体の楕円になる）。ブロックが膨らみを平面の幅で持つ
  if (plan && s.sub) {
    DECK = DECK.slice();
    for (const bk of plan.blocks || []) {
      const iL = Math.max(0, Math.floor((PX(bk.x[0]) - xa) / dx) - 1), iR = Math.min(N, Math.ceil((PX(bk.x[1]) - xa) / dx) + 1);
      const vL = DECK[iL], vR = DECK[iR];
      for (let i = iL + 1; i < iR; i++) DECK[i] = Math.min(DECK[i], vL + ((vR - vL) * (i - iL)) / ((iR - iL) || 1));
    }
  }
  // 船体の上の線（plan の hull.top）：側面図の甲板の線が写真の主甲板と合わない x の範囲で、線を書いた高さに置き換える。
  // 下げた範囲の、新しい線と側面図の甲板の線の間の帯は、側面図から柱・開口・線を作らない（下げた船体の上に側面図の帯を残さない）
  const topBands = [];
  // 舷の壁（hull.top の範囲の bulwark）：下げた甲板の両舷に立つ壁の上の縁の高さ（立体の x の並び。壁の無い所は null）
  let RIM = null;
  if (plan && plan.hull && plan.hull.top) {
    const D0 = DECK;
    RIM = bulwarkLine(D0, dl0, plan.hull.top, PX);
    DECK = hullTopLine(D0, dl0, plan.hull.top, PX);
    for (const t of plan.hull.top) {
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i <= N; i++) { const x = xa + i * dx; if (x < PX(t.x[0]) - 1e-9 || x > PX(t.x[1]) + 1e-9 || DECK[i] >= D0[i] - 0.05) continue; lo = Math.min(lo, DECK[i]); hi = Math.max(hi, D0[i]); }
      if (lo < hi) topBands.push({ x0: PX(t.x[0]), x1: PX(t.x[1]), y0: lo, y1: hi, clear: true });
    }
  }

  // ---- 船体 ----
  const hullMesh = (pos, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, fill); G.add(m); return m; };
  let halfAt; // (x,y,sd) → 舷側の外向きの距離（sd×z）
  let hullHalf;
  if (!s.sub) {
    const wlS = scanX(0.15, -1) ?? xa + L * 0.02, wlB = scanX(0.15, 1) ?? xb - L * 0.05;
    const half = (x, a, b) => { const u0 = (x - a) / (b - a); let h = hb * (0.86 + 0.14 * Math.min(1, u0 / 0.18)); const t0 = 0.58; if (u0 > t0) { const u = Math.min(1, (u0 - t0) / (1 - t0)); h *= Math.pow(1 - u * u, 0.8); } return Math.max(h, 0); };
    const hp = plan && plan.hull ? sides(plan.hull.deck) : null;
    let lev, pt, iw = 2; // iw は水線の層の番号
    if (!hp) {
      lev = [
        { y: (x) => deckAt(x), f: 1, a: xa, b: xb },
        { y: (x) => deckAt(x) * 0.45, f: 0.98, a: (xa + wlS) / 2, b: (xb + wlB) / 2 },
        { y: () => 0, f: 0.9, a: wlS, b: wlB },
        { y: () => -T * 0.55, f: 0.72, a: wlS + L * 0.02, b: wlB - L * 0.03 },
        { y: () => -T, f: 0, a: wlS + L * 0.05, b: wlB - L * 0.06 },
      ];
      pt = (Lv, x, sd) => { const c = Math.min(Lv.b, Math.max(Lv.a, x)); return new THREE.Vector3(c, Lv.y(c), sd * Lv.f * half(c, Lv.a, Lv.b)); };
    } else {
      // 甲板の縁は平面のとおり。水線は舷の傾き（flare_deg、外へ開く角が +）で甲板の縁から内へ寄せ、艦首・艦尾は水線の長さに縮める
      const tf = Math.tan(((plan.hull.flare_deg ?? 6) * Math.PI) / 180);
      const a0 = Math.max(xa, hp.x0), b0 = Math.min(xb, hp.x1);
      const wl = plan.hull.wl ? sides(plan.hull.wl) : null;
      const remap = (x, a, b) => a0 + ((x - a) * (b0 - a0)) / ((b - a) || 1);
      const deckZ = (x, sd) => (sd > 0 ? hp.zs(x) : hp.zp(x));
      const inset = (x, sd, yy, a, b) => { const xx = remap(x, a, b); const zc = (hp.zs(xx) + hp.zp(xx)) / 2; const hw = Math.max(0, (deckZ(xx, sd) - zc) * sd - Math.max(0, deckAt(xx) - yy) * tf); return zc + sd * hw; };
      const wlZ = (x, sd, a, b) => (wl ? (sd > 0 ? wl.zs(remap(x, a, b)) : wl.zp(remap(x, a, b))) : inset(x, sd, 0, a, b));
      // 張り出す板（decks）の下では、船体の上の面を板の上より下に置く（船体の面が板から出ないように）
      const caps = (plan.decks || []).map((dk) => ({ s: sides(dk), top: dk.y[1] - 0.05 })).filter((c) => c.s);
      const topAt = (x) => { let y = deckAt(x); for (const c of caps) if (x >= c.s.x0 && x <= c.s.x1) y = Math.min(y, c.top); return y; };
      const F = plan.hull.form ? HULL_FORMS[plan.hull.form] : null;
      if (F) {
        // 型の既定の断面で船体を曲面にする。層の前後の端は側面図の艦首・艦尾の線（その高さで船体の内にある x の範囲）、
        // 幅は甲板の縁の平面を、真ん中を動かさずに層の長さへ縮めたものから、舷の傾きの分だけ内へ寄せる
        const tabAt = (tab, u) => lerpT(tab, Math.min(1, Math.max(0, u)));
        const fl0 = (plan.hull.flare_deg ?? F.flare_mid) / F.flare_mid;
        const xm = (a0 + b0) / 2;
        const rm = (x, a, b) => (x >= xm ? xm + ((x - xm) * (b0 - xm)) / ((b - xm) || 1) : xm - ((xm - x) * (xm - a0)) / ((xm - a) || 1));
        const dHalf = (xx) => Math.max(0, (hp.zs(xx) - hp.zp(xx)) / 2), dC = (xx) => (hp.zs(xx) + hp.zp(xx)) / 2;
        const uOf = (x) => (x - wlS) / ((wlB - wlS) || 1);
        // 舷の折れ（knuckle）：平面の縁（上から見て一番広い所）はこの高さにあり、そこから甲板の縁までは内へ傾く。無ければ一番広い所は甲板の縁
        const kn = plan.hull.knuckle || null;
        const knTab = kn && Array.isArray(kn.y) ? kn.y.map(([m, v]) => [PX(m), v]) : null;
        const ref = kn ? (x) => Math.min(deckAt(x), knTab ? lerpT(knTab, x) : kn.y) : deckAt;
        const tin = kn ? Math.tan(((kn.in_deg ?? 0) * Math.PI) / 180) : 0;
        const wHalf = (x) => {
          if (x >= wlB) return 0;
          const c = Math.max(wlS, x);
          if (wl) return Math.max(0, (wl.zs(c) - wl.zp(c)) / 2);
          return Math.max(0, dHalf(rm(c, wlS, wlB)) - Math.max(0, ref(c)) * Math.tan((Math.min(60, Math.max(0, tabAt(F.flare, uOf(c)) * fl0)) * Math.PI) / 180)); // 掛けた後の角は 0〜60° に切る
        };
        const full = ylo < -0.5;
        const keel = (x) => {
          if (full) return Math.max(-T * 1.8, Math.min(0, at(BOT, Math.min(xb, Math.max(xa, x)))));
          const u = uOf(x);
          return -T * Math.pow(Math.max(0, Math.min(1, u / F.run, (1 - u) / F.entry)), 0.75);
        };
        // 高さの割合 t の層が側面図の船体の内にある x の範囲（艦首の反り・艦尾の傾きが層の端になる）
        const ends = (t) => {
          const f = (i) => BOT[i] - t * ref(xa + i * dx); let a = null, b = null;
          for (let i = 0; i <= N; i++) if (f(i) <= 1e-6) { if (a === null) a = i; b = i; }
          if (a === null) return [a0, b0];
          const edge = (i, j) => { if (j < 0 || j > N) return xa + i * dx; const fi = f(i), fj = f(j); return xa + (i + ((j - i) * fi) / ((fi - fj) || 1)) * dx; };
          return [Math.max(a0, edge(a, a - 1)), Math.min(b0, edge(b, b + 1))];
        };
        const up = F.up.map((t) => {
          const [a, b] = t === 1 && !kn ? [a0, b0] : t === 0 ? [wlS, wlB] : ends(t);
          return {
            a, b, k: t === 1 || t === 0 ? 'b' : 'm', y: (x) => (t === 1 && !kn ? topAt(x) : t * ref(x)),
            z: (x, sd) => { const xx = rm(x, a, b), w = wHalf(x), d = dHalf(xx); return dC(xx) + sd * (w + (d - w) * Math.pow(t, tabAt(F.bow, uOf(x)))); },
          };
        });
        const dn = F.down.map((v) => ({
          a: wlS, b: wlB, y: (x) => v * keel(x),
          z: (x, sd) => { const n = tabAt(F.n, uOf(x)); return dC(rm(x, wlS, wlB)) + sd * wHalf(x) * Math.pow(Math.max(0, 1 - Math.pow(v, n)), 1 / n); },
        }));
        if (kn) up.unshift({ a: a0, b: b0, k: 'b', y: (x) => topAt(x), z: (x, sd) => dC(x) + sd * Math.max(0, dHalf(x) - Math.max(0, topAt(x) - ref(x)) * tin * tabAt(F.tumble, uOf(x))) });
        lev = [...up, ...dn]; iw = up.length - 1;
      } else lev = [
        { y: (x) => topAt(x), a: a0, b: b0, z: (x, sd) => deckZ(x, sd) },
        { y: (x) => deckAt(x) * 0.45, a: (a0 + wlS) / 2, b: (b0 + wlB) / 2, z: (x, sd, Lv) => { const d = deckZ(remap(x, Lv.a, Lv.b), sd), w = wlZ(x, sd, Lv.a, Lv.b); return w + (d - w) * 0.45; } },
        { y: () => 0, a: wlS, b: wlB, z: (x, sd, Lv) => wlZ(x, sd, Lv.a, Lv.b) },
        { y: () => -T * 0.55, a: wlS + L * 0.02, b: wlB - L * 0.03, z: (x, sd, Lv) => 0.8 * wlZ(x, sd, Lv.a, Lv.b) },
        { y: () => -T, a: wlS + L * 0.05, b: wlB - L * 0.06, z: () => 0 },
      ];
      pt = (Lv, x, sd) => { const c = Math.min(Lv.b, Math.max(Lv.a, x)); return new THREE.Vector3(c, Lv.y(c), Lv.z(c, sd, Lv)); };
    }
    const S = []; for (let i = 0; i <= 140; i++) S.push(xa + ((xb - xa) * i) / 140);
    const pos = [], idx = []; let n = 0; const add = (v) => { pos.push(v.x, v.y, v.z); return n++; };
    for (const sd of [1, -1]) for (let j = 0; j < lev.length - 1; j++) { let pr = null; for (const x of S) { const a = add(pt(lev[j], x, sd)), b = add(pt(lev[j + 1], x, sd)); if (pr) idx.push(pr[0], pr[1], a, pr[1], b, a); pr = [a, b]; } }
    { let pr = null; for (const x of S) { const a = add(pt(lev[0], x, 1)), b = add(pt(lev[0], x, -1)); if (pr) idx.push(pr[0], pr[1], a, pr[1], b, a); pr = [a, b]; } }
    const ring = [...lev.map((Lv) => pt(Lv, xa, 1)), ...lev.slice().reverse().map((Lv) => pt(Lv, xa, -1))];
    { const c = add(new THREE.Vector3(xa, 0, 0)), r0 = n; ring.forEach((v) => add(v)); for (let i = 0; i < ring.length; i++) idx.push(c, r0 + i, r0 + ((i + 1) % ring.length)); }
    hullMesh(pos, idx);
    for (const sd of [1, -1]) lev.forEach((Lv, j) => poly(Lv.k ?? (j < 1 || j === iw ? 'b' : j < iw ? 'm' : 'd'), S.map((x) => pt(Lv, x, sd))));
    const nsec = Math.max(8, Math.round(L / 10));
    for (let i = 0; i <= nsec; i++) {
      const x = xa + ((xb - xa) * i) / nsec;
      for (const sd of [1, -1]) { const p = lev.map((Lv) => pt(Lv, x, sd)); poly('m', p.slice(0, iw + 1)); poly('d', p.slice(iw)); }
      seg('d', pt(lev[0], x, 1), pt(lev[0], x, -1));
    }
    poly('b', ring, true);
    halfAt = (x, y, sd) => { const ps = lev.map((Lv) => { const v = pt(Lv, x, sd); v.z *= sd; return v; }); for (let i = 0; i < ps.length - 1; i++) { const a = ps[i], b = ps[i + 1]; if (y <= a.y && y >= b.y) { const u = (a.y - y) / ((a.y - b.y) || 1); return a.z + (b.z - a.z) * u; } } return ps[0].z; };
    hullHalf = hp ? (x) => Math.max(0.3, (hp.zs(x) - hp.zp(x)) / 2) : (x) => half(Math.min(xb, Math.max(xa, x)), xa, xb);
    // 舷の壁（hull.top の範囲の bulwark）：甲板の縁（船体の一番上の層の縁）から上の縁まで立つ縦の壁。厚さ t だけ内へ。
    // 艦首で両舷の壁が中心線で出会えば、内の面は中心線で止める。範囲の両端は壁の端の面で閉じる
    if (RIM) for (const t of plan.hull.top) {
      if (!t.bulwark) continue;
      const th = t.bulwark.t, a = PX(t.x[0]), b = PX(t.x[1]);
      const X = []; for (let i = 0; i <= N; i++) { const x = xa + i * dx; if (x >= a - 1e-9 && x <= b + 1e-9 && RIM[i] !== null) X.push([x, i]); }
      if (X.length < 2) continue;
      // 範囲の外へ船体の 1 区切り（全長の 1/140）だけ伸ばし、上の縁を範囲の外の船体の上の線まで下ろす
      // （船体の面は 1/140 ごとに組むので、範囲の端の段は坂になる。その坂の上に壁の端と船体の間の隙間を残さない）
      const ext = (xb - xa) / 140, xo0 = X[0][0] - ext, xo1 = X[X.length - 1][0] + ext;
      const pos = [];
      const quad = (p, q, r, u) => pos.push(...p, ...q, ...r, ...p, ...r, ...u);
      const sec = (x, lo, hi) => {
        const zr = pt(lev[0], x, 1).z, zl = pt(lev[0], x, -1).z, zc = (zr + zl) / 2;
        return { x, lo, hi: Math.max(hi, lo), z: { 1: [zr, Math.max(zc, zr - th)], [-1]: [zl, Math.min(zc, zl + th)] } };
      };
      const cs = X.map(([x, i]) => sec(x, DECK[i], RIM[i]));
      for (const xo of [xo0, xo1]) if (xo > xa && xo < xb) { const y = deckAt(xo); const c = sec(xo, y, y); if (xo < X[0][0]) cs.unshift(c); else cs.push(c); }
      for (const sd of [1, -1]) {
        for (let k = 0; k + 1 < cs.length; k++) {
          const c = cs[k], d = cs[k + 1];
          const [co, ci] = c.z[sd], [dO, di] = d.z[sd];
          const P_ = (x, y, z) => [x, y, z];
          // 外の面・内の面・上の面（表が外を向く順）
          const o = [P_(c.x, c.lo, co), P_(d.x, d.lo, dO), P_(d.x, d.hi, dO), P_(c.x, c.hi, co)];
          const n = [P_(c.x, c.lo, ci), P_(c.x, c.hi, ci), P_(d.x, d.hi, di), P_(d.x, d.lo, di)];
          const u = [P_(c.x, c.hi, co), P_(d.x, d.hi, dO), P_(d.x, d.hi, di), P_(c.x, c.hi, ci)];
          for (const f of [o, n, u]) { if (sd < 0) f.reverse(); quad(...f); }
        }
        // 両端の面
        for (const [c, e] of [[cs[0], -1], [cs[cs.length - 1], 1]]) {
          const [co, ci] = c.z[sd];
          const f = [[c.x, c.lo, co], [c.x, c.lo, ci], [c.x, c.hi, ci], [c.x, c.hi, co]];
          if (e * sd < 0) f.reverse();
          quad(...f);
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals(); { const m = new THREE.Mesh(g, fill); m.userData.bulwark = true; G.add(m); }
      const eg = new THREE.EdgesGeometry(g, 14), ep = eg.attributes.position;
      for (let i = 0; i < ep.count; i += 2) seg('b', new THREE.Vector3().fromBufferAttribute(ep, i), new THREE.Vector3().fromBufferAttribute(ep, i + 1));
      eg.dispose();
    }
  } else {
    // 潜水艦：楕円の断面をつなぐ。図に水面下が無ければ全幅で下を補う。
    // 平面のデータがあれば、断面の幅は平面の半幅（hull.deck の half）、形は超楕円（section_n。2 が楕円）
    const full = ylo < -0.5, K = 14, S = []; for (let i = 0; i <= 120; i++) S.push(xa + ((xb - xa) * i) / 120);
    const hp = plan && plan.hull ? sides(plan.hull.deck) : null;
    const sn = (plan && plan.hull && plan.hull.section_n) || 2, se = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2 / sn);
    const sec = (x) => { const top = deckAt(x), bot = full ? Math.min(at(BOT, x), top - 0.2) : top - B; const ry = Math.max(0.05, (top - bot) / 2), rz = hp ? Math.max(0.05, (hp.zs(x) - hp.zp(x)) / 2) : Math.min(hb, ry * 1.08), yc = (top + bot) / 2; return { ry, rz, yc }; };
    const pos = [], idx = [];
    S.forEach((x) => {
      const { ry, rz, yc } = sec(x); const u = (x - xa) / (xb - xa), k = Math.min(1, Math.pow(Math.min(u / 0.06, (1 - u) / 0.1, 1), 0.6));
      // 平面のある艇は、艇首・艇尾の細まりも平面の半幅が持つ（k は高さだけに掛ける）
      if (hp) for (let j = 0; j < K; j++) { const a = (j / K) * Math.PI * 2; pos.push(x, yc + se(Math.cos(a)) * ry * k, se(Math.sin(a)) * rz); }
      else for (let j = 0; j < K; j++) { const a = (j / K) * Math.PI * 2; pos.push(x, yc + Math.cos(a) * ry * k, Math.sin(a) * rz * k); }
    });
    for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < K; j++) { const a = i * K + j, b = i * K + ((j + 1) % K), c = a + K, d = b + K; idx.push(a, c, b, b, c, d); }
    hullMesh(pos, idx);
    const V = (i, j) => new THREE.Vector3(pos[(i * K + j) * 3], pos[(i * K + j) * 3 + 1], pos[(i * K + j) * 3 + 2]);
    for (let j = 0; j < K; j += 2) poly(j % (K / 2) === 0 ? 'b' : 'm', S.map((_, i) => V(i, j)));
    for (let i = 0; i < S.length; i += 6) { const r = []; for (let j = 0; j < K; j++) r.push(V(i, j)); poly('d', r, true); }
    halfAt = hp
      ? (x, y) => { const { ry, rz, yc } = sec(x); const t = Math.min(1, Math.abs((y - yc) / ry)); return rz * Math.pow(1 - Math.pow(t, sn), 1 / sn); }
      : (x, y) => { const { ry, rz, yc } = sec(x); const t = Math.max(-1, Math.min(1, (y - yc) / ry)); return rz * Math.sqrt(1 - t * t); };
    hullHalf = (x) => sec(x).rz;
  }

  // ---- 上部構造：甲板より上を高さの帯に分け、上下に続く区間を 1 本の柱にまとめて押し出す ----
  const blocks = [];
  const covered = [...topBands];
  if (plan) {
    const tess = (C, step) => { const out = []; for (let i = 0; i < C.length; i++) { const a = C[i], b = C[(i + 1) % C.length]; const n = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]) / step)); for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); } return out; };
    for (const bk of plan.blocks || []) {
      if (bk.levels) {
        // 段（levels）：高さごとの平面を下から上へ直線で結ぶ。段の前後の範囲は平面の表の両端で、段ごとに変えられる（前後の面の傾き）
        const Ls = bk.levels.map((lv) => ({ y: lv.y, s: sides(lv) }));
        const us = new Set([0, 1]); for (let k = 1; k < 8; k++) us.add(k / 8);
        for (const { s: q } of Ls) for (const [x] of q.tab) us.add(+((x - q.x0) / ((q.x1 - q.x0) || 1)).toFixed(6));
        const U = [...us].filter((u) => u >= 0 && u <= 1).sort((a, b) => a - b);
        const P3 = (i, u, side) => { const q = Ls[i].s, x = q.x0 + u * (q.x1 - q.x0); return [x, Ls[i].y, side > 0 ? q.zs(x) : q.zp(x)]; };
        const pos = [];
        const tri3 = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; if ((uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2 > 1e-10) pos.push(...a, ...b, ...c); };
        const quad = (a, b, c, d) => { tri3(a, b, c); tri3(a, c, d); };
        for (let i = 0; i + 1 < Ls.length; i++) {
          for (let k = 0; k + 1 < U.length; k++) for (const side of [1, -1]) quad(P3(i, U[k], side), P3(i, U[k + 1], side), P3(i + 1, U[k + 1], side), P3(i + 1, U[k], side));
          for (const u of [0, 1]) quad(P3(i, u, 1), P3(i, u, -1), P3(i + 1, u, -1), P3(i + 1, u, 1));
        }
        for (const i of [0, Ls.length - 1]) for (let k = 0; k + 1 < U.length; k++) quad(P3(i, U[k], 1), P3(i, U[k + 1], 1), P3(i, U[k + 1], -1), P3(i, U[k], -1));
        const zl = (x, y, side) => {
          let i = 0; while (i + 2 < Ls.length && y > Ls[i + 1].y) i++;
          const A = Ls[i], Bq = Ls[i + 1], w = Math.min(1, Math.max(0, (y - A.y) / ((Bq.y - A.y) || 1)));
          const X0 = A.s.x0 + (Bq.s.x0 - A.s.x0) * w, X1 = A.s.x1 + (Bq.s.x1 - A.s.x1) * w, u = Math.min(1, Math.max(0, (x - X0) / ((X1 - X0) || 1)));
          const za = P3(i, u, side)[2], zb = P3(i + 1, u, side)[2]; return za + (zb - za) * w;
        };
        const X0 = Math.min(...Ls.map((l) => l.s.x0)), X1 = Math.max(...Ls.map((l) => l.s.x1)), Y0 = Ls[0].y, Y1 = Ls[Ls.length - 1].y;
        // 囲みは一番上の段の 1 m 上まで（側面図の屋根の高さが段と少し違っても、屋根の上に薄い板を残さない）
        covered.push({ x0: X0, x1: X1, y0: Y0, y1: Y1 + 1 });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.computeVertexNormals(); { const m = new THREE.Mesh(g, fill); m.userData.planLevels = { name: bk.name }; G.add(m); }
        const eg = new THREE.EdgesGeometry(g, 14), ep = eg.attributes.position;
        for (let i = 0; i < ep.count; i += 2) seg('b', new THREE.Vector3().fromBufferAttribute(ep, i), new THREE.Vector3().fromBufferAttribute(ep, i + 1));
        eg.dispose();
        blocks.push({ ra: X0, rb: X1, y0: Y0, y1: Y1, z: (x, y) => zl(x, y, 1), zp: (x, y) => zl(x, y, -1) });
        continue;
      }
      const sd = sides(bk); if (!sd) continue;
      const x0 = PX(bk.x[0]), x1 = PX(bk.x[1]);
      // 側面図と平面（衛星画像）で前後がずれるとき（profile_dx、m）は、側面図の x0−dx〜x1−dx を切り出して平面の位置へ移す
      const dx = bk.profile_dx ? PX(bk.profile_dx) - PX(0) : 0;
      const y0 = bk.y && bk.y[0] != null ? bk.y[0] : Math.min(...[x0, (x0 + x1) / 2, x1].map((x) => deckAt(x - dx))) - 0.4;
      const y1 = bk.y && bk.y[1] != null ? bk.y[1] : H;
      // 側面の形は側面図を切り出す。側面図の形が実艦と合わないときは、plan の profile（[艦尾からの m, 高さ] の多角形）で上書きする
      const C = bk.profile ? bk.profile.map(([x, y]) => [PX(x), y]) : clipRect(P, x0 - dx, x1 - dx, y0, y1).map(([x, y]) => [x + dx, y]); if (C.length < 3) continue;
      const cy0 = bk.y && bk.y[0] != null ? y0 : -1e9;
      covered.push({ x0, x1, y0: cy0, y1 });
      if (dx) covered.push({ x0: x0 - dx, x1: x1 - dx, y0: cy0, y1 });
      const tl = Math.tan(((bk.slope_deg || 0) * Math.PI) / 180);
      const zfun = (x, y, side) => { const zs = sd.zs(x), zp = sd.zp(x), zc = (zs + zp) / 2, h = Math.max(0.05, (zs - zp) / 2 - Math.max(0, y - y0) * tl); return zc + side * h; };
      // 平面の表の x の折れ目で側面の形を縦に切り、区間ごとに面を張る（区間の中では z が x・y の 1 次なので、面は平面の表の z に乗る）。
      // 傾き（slope）で幅が下限（0.05 m）に潰れる高さでも横に切る。切り口には壁を作らない（壁は側面の形の縁だけ）
      const cxa = Math.min(...C.map((p) => p[0])), cxb = Math.max(...C.map((p) => p[0]));
      const cuts = [...new Set([...sd.tab.map((q) => q[0]), cxa, cxb])].filter((x) => x >= cxa - 1e-9 && x <= cxb + 1e-9).sort((a, b) => a - b);
      // 側面の形の縁を 0.5 m ごとと折れ目で細かくする（面と縁の壁が同じ頂点を持ち、隙間ができない）
      const E = [];
      for (let i = 0; i < C.length; i++) {
        const p = C[i], q = C[(i + 1) % C.length]; const ts = [0];
        const n = Math.max(1, Math.ceil(Math.abs(q[0] - p[0]) / 0.5)); for (let k = 1; k < n; k++) ts.push(k / n);
        if (Math.abs(q[0] - p[0]) > 1e-9) for (const x of cuts) { const t = (x - p[0]) / (q[0] - p[0]); if (t > 1e-6 && t < 1 - 1e-6) ts.push(t); }
        ts.sort((u, v) => u - v); for (const t of ts) E.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
      const pos = [];
      const tri = (a, b, c, side) => { for (const [x, y] of side > 0 ? [a, b, c] : [a, c, b]) pos.push(x, y, zfun(x, y, side)); };
      for (let k = 0; k + 1 < cuts.length; k++) {
        const a = cuts[k], b = cuts[k + 1]; if (b - a < 1e-6) continue;
        // 傾きで幅が下限に潰れる線（区間の中では直線）の上と下に分ける
        let parts = [clipRect(E, a, b, -1e9, 1e9)];
        if (tl > 0) {
          const ya = y0 + ((sd.zs(a) - sd.zp(a)) / 2 - 0.05) / tl, yb = y0 + ((sd.zs(b) - sd.zp(b)) / 2 - 0.05) / tl;
          const f = (q) => q[1] - (ya + ((yb - ya) * (q[0] - a)) / (b - a));
          parts = [clipHalf(parts[0], f, 1), clipHalf(parts[0], f, -1)];
        }
        for (const Q of parts) {
          if (Q.length < 3) continue;
          const tris = THREE.ShapeUtils.triangulateShape(Q.map((p) => new THREE.Vector2(p[0], p[1])), []);
          for (const [i0, i1, i2] of tris) for (const side of [1, -1]) tri(Q[i0], Q[i1], Q[i2], side);
        }
      }
      // 縁の壁：表と裏をつなぐ
      for (let i = 0; i < E.length; i++) {
        const [x1_, y1_] = E[i], [x2_, y2_] = E[(i + 1) % E.length];
        pos.push(x1_, y1_, zfun(x1_, y1_, 1), x2_, y2_, zfun(x2_, y2_, 1), x2_, y2_, zfun(x2_, y2_, -1));
        pos.push(x1_, y1_, zfun(x1_, y1_, 1), x2_, y2_, zfun(x2_, y2_, -1), x1_, y1_, zfun(x1_, y1_, -1));
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals(); { const m = new THREE.Mesh(g, fill); m.userData.planBlock = { name: bk.name, z: zfun, cuts }; G.add(m); }
      const eg = new THREE.EdgesGeometry(g, 14), ep = eg.attributes.position;
      for (let i = 0; i < ep.count; i += 2) seg('b', new THREE.Vector3().fromBufferAttribute(ep, i), new THREE.Vector3().fromBufferAttribute(ep, i + 1));
      eg.dispose();
      blocks.push({ ra: x0, rb: x1, y0, y1, z: (x, y) => zfun(x, y, 1), zp: (x, y) => zfun(x, y, -1) });
    }
    // 甲板の上に何も無い範囲（clear）：側面図のこの x・y の部分は使わない（自動の上部構造・開口・線を作らない）
    for (const c of plan.clear || []) covered.push({ x0: PX(c.x[0]), x1: PX(c.x[1]), y0: c.y[0], y1: c.y[1], clear: true });
    for (const dk of plan.decks || []) {
      const sd = sides(dk); if (!sd) continue;
      const [y0, y1] = dk.y; const n = 120, ring = [];
      for (let i = 0; i <= n; i++) { const x = sd.x0 + ((sd.x1 - sd.x0) * i) / n; ring.push([x, sd.zs(x)]); }
      for (let i = n; i >= 0; i--) { const x = sd.x0 + ((sd.x1 - sd.x0) * i) / n; ring.push([x, sd.zp(x)]); }
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, z))), { depth: y1 - y0, bevelEnabled: false });
      const pp = g.attributes.position;
      for (let i = 0; i < pp.count; i++) { const a = pp.getX(i), b = pp.getY(i), c = pp.getZ(i); pp.setXYZ(i, a, y0 + c, b); }
      g.computeVertexNormals(); G.add(new THREE.Mesh(g, fill));
      const eg = new THREE.EdgesGeometry(g, 14), ep = eg.attributes.position;
      for (let i = 0; i < ep.count; i += 2) seg('b', new THREE.Vector3().fromBufferAttribute(ep, i), new THREE.Vector3().fromBufferAttribute(ep, i + 1));
      eg.dispose();
      covered.push({ x0: sd.x0, x1: sd.x1, y0: y0 - 0.5, y1: y1 + 0.5, deck: true });
    }
    // 潜舵（潜水艦の帆・艇体から左右に出る板）：根元は中心線、先は ±span。y は板の中心の高さ（実際の高さ）、厚さ t
    for (const fn of plan.fins || []) {
      const t = fn.t || 0.4, tip = fn.tip || fn.x;
      for (const sd of [1, -1]) {
        const ring = [[PX(fn.x[0]), 0], [PX(fn.x[1]), 0], [PX(tip[1]), sd * fn.span], [PX(tip[0]), sd * fn.span]];
        const g = new THREE.ExtrudeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, z))), { depth: t, bevelEnabled: false });
        const pp = g.attributes.position;
        for (let i = 0; i < pp.count; i++) { const a = pp.getX(i), b = pp.getY(i), c = pp.getZ(i); pp.setXYZ(i, a, fn.y - t / 2 + c, b); }
        g.computeVertexNormals(); G.add(new THREE.Mesh(g, fill));
        const eg = new THREE.EdgesGeometry(g, 14), ep = eg.attributes.position;
        for (let i = 0; i < ep.count; i += 2) seg('b', new THREE.Vector3().fromBufferAttribute(ep, i), new THREE.Vector3().fromBufferAttribute(ep, i + 1));
        eg.dispose();
      }
    }
  }
  // ---- 部品（装備の形）：配置の x は艦尾からの m。高さを書かない物は、真下の面（船体の上の面・平面のブロック・張り出す板）へ落とす ----
  // 置いた部品の胴（線・板・細い筒を除いた形）の囲みでは、側面図から柱・開口・線を作らない（部品と側面図の出っ張りを二重に出さない）。
  // 砲身の下の甲板の物まで消さないよう、囲みは胴だけで取る。側面図は左右を持たないので、囲みは前後と高さだけで見る
  // （舷側の小さい物が中心線の側の構造を消すときは、配置に clear: false を書く）。
  // 側面図から作る柱はこの後に組むので、柱の上には落ちない（柱の上に置く物は高さを書く）。
  // 置けない物（真下に面が無いなど）は飛ばして partErrors に積む（画面は残りを描く。公開の出力の組み立てはここを見て止める）
  const placed = [], partErrors = [];
  if (s.fit && s.parts && s.fit.mounts && s.fit.mounts.length) {
    const Lf = s.fit.length_m || (plan && plan.length_m) || (xb - xa);
    G.updateMatrixWorld(true);
    const targets = G.children.filter((o) => o.isMesh), ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
    const dropY = (x, z) => { ray.set(new THREE.Vector3(x, H + 50, z), down); const hit = ray.intersectObjects(targets, false); return hit.length ? hit[0].point.y : NaN; };
    for (const p of placeParts(s.fit.mounts, s.parts, { X: (x) => xa + (x * (xb - xa)) / Lf, dropY, onError: (e) => partErrors.push(e.message) })) {
      placed.push(p);
      // 薄い物（甲板の標示など）は側面図に出っ張りが無いので、囲みを取らない
      const c = p.core;
      if (c && c[1][1] - c[0][1] >= 0.5) covered.push({ x0: c[0][0] - 0.3, x1: c[1][0] + 0.3, y0: c[0][1], y1: c[1][1] + 0.3, clear: true });
    }
  }
  const Dmin = Math.min(...DECK), bh = Math.max(1.2, L * 0.009), q = hb * 0.12;
  const stacks = [], open = [];
  for (let y0 = Dmin; y0 < H - 0.1; y0 += bh) {
    const y1 = Math.min(H, y0 + bh), ym = (y0 + y1) / 2;
    const runs = [];
    for (const yy of [y0 + 0.08, ym, y1 - 0.08]) {
      let r = hRuns(P, yy);
      // 張り出す板（decks）の高さ ±0.5 m の切り口は板が受け持つ（甲板の上に細い柱を作らない）
      for (const c of covered) {
        if (!c.deck || yy < c.y0 || yy > c.y1) continue;
        const nx = []; for (const [a, b] of r) { if (b <= c.x0 || a >= c.x1) { nx.push([a, b]); continue; } if (a < c.x0) nx.push([a, c.x0]); if (b > c.x1) nx.push([c.x1, b]); } r = nx;
      }
      runs.push(...r);
    }
    runs.sort((p, r) => p[0] - r[0]);
    const merged = []; for (const r of runs) { const l = merged[merged.length - 1]; if (l && r[0] <= l[1] + 0.05) l[1] = Math.max(l[1], r[1]); else merged.push([...r]); }
    const next = [];
    // 平面のデータのブロックが覆う x を除く（帯 y0〜y1 に掛かるブロックだけ）。
    // 張り出す板（decks）の高さ ±0.5 m に真ん中が入る帯も、板が受け持つので自動の上部構造を作らない
    let pieces = merged;
    for (const c of covered) {
      if (c.deck ? ym < c.y0 || ym > c.y1 : y1 <= c.y0 + 0.3 || y0 >= c.y1 - 0.3) continue;
      const nx = []; for (const [a, b] of pieces) { if (b <= c.x0 || a >= c.x1) { nx.push([a, b]); continue; } if (a < c.x0) nx.push([a, c.x0]); if (b > c.x1) nx.push([c.x1, b]); } pieces = nx;
    }
    for (const [ra, rb] of pieces) {
      let any = false; for (let x = ra; x <= rb; x += Math.max(0.3, (rb - ra) / 20)) if (deckAt(x) < y1 - 0.25) { any = true; break; }
      if (!any || rb - ra < 0.25) continue;
      const len = rb - ra, rel = Math.max(0, ym - deckAt((ra + rb) / 2));
      let hw = s.sub ? Math.min(len * 0.32, hb * 0.38) : Math.min(hb * (0.8 - 0.38 * Math.min(1, rel / (L * 0.12))), Math.max(0.3, len * 0.48));
      hw = Math.max(0.3, Math.round(hw / q) * q);
      // 下の帯の柱と x が大きく重なり、幅の段が同じなら継ぐ
      let st = open.find((o) => !o.used && o.hw === hw && Math.min(rb, o.rb) - Math.max(ra, o.ra) > 0.6 * Math.min(len, o.rb - o.ra));
      if (st) { st.used = true; st.ra = Math.min(st.ra, ra); st.rb = Math.max(st.rb, rb); st.y1 = y1; next.push(st); } else { st = { ra, rb, hw, y0: y0 === Dmin ? Math.min(...[ra, (ra + rb) / 2, rb].map(deckAt)) - 0.4 : y0, y1, used: true }; stacks.push(st); next.push(st); }
    }
    open.length = 0; next.forEach((o) => { o.used = false; open.push(o); });
  }
  for (const st of stacks) {
    const { ra, rb, y0: bottom, y1 } = st;
    let hw = st.hw;
    let hmin = 1e9; for (let x = ra; x <= rb; x += Math.max(0.3, (rb - ra) / 10)) hmin = Math.min(hmin, hullHalf(x));
    if (!s.sub) hw = Math.min(hw, Math.max(0.3, hmin * 0.96));
    const C = clipRect(P, ra - 0.02, rb + 0.02, bottom, y1); if (C.length < 3) continue;
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(C.map((p) => new THREE.Vector2(p[0], p[1]))), { depth: hw * 2, bevelEnabled: false }); g.translate(0, 0, -hw);
    const taper = s.sub ? 0.15 : 0.07, pp = g.attributes.position;
    for (let i = 0; i < pp.count; i++) pp.setZ(i, pp.getZ(i) * (1 - (taper * (pp.getY(i) - bottom)) / ((y1 - bottom) || 1)));
    g.computeVertexNormals(); { const m = new THREE.Mesh(g, fill); m.userData.stack = true; G.add(m); }  // stack：側面図から作った柱の面（道具が張り出す板・潜舵の面と見分ける印。描画には使わない）
    const eg = new THREE.EdgesGeometry(g, 14), ep = eg.attributes.position;
    for (let i = 0; i < ep.count; i += 2) seg('b', new THREE.Vector3().fromBufferAttribute(ep, i), new THREE.Vector3().fromBufferAttribute(ep, i + 1));
    eg.dispose();
    blocks.push({ ra, rb, y0: bottom, y1, hw, taper });
  }
  // 壁の z（sd は舷：右舷 +1・左舷 −1）。返すのは「舷の外向きの距離」sd×z。平面のブロックは右舷寄せの面にも貼れる
  const wallZ = (x, y, sd) => { let z = null; for (const k of blocks) if (x >= k.ra && x <= k.rb && y >= k.y0 && y <= k.y1) { const v = k.z ? sd * (sd > 0 ? k.z(x, y) : k.zp(x, y)) : k.hw * (1 - (k.taper * (y - k.y0)) / ((k.y1 - k.y0) || 1)); if (z === null || v > z) z = v; } return z; };
  const zAt = (x, y, sd) => { const w = wallZ(x, y, sd); return w !== null && (y > deckAt(x) + 0.1 || s.sub) ? w : halfAt(x, y, sd); };

  // ---- 細部：開口は暗い面と縁の線、線は継ぎ目として両舷に貼る ----
  const dark = new THREE.MeshBasicMaterial({ color: 0x07090c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, clippingPlanes: clip.fill ? [clip.fill] : [] });
  // 段（levels）で組んだ艦級だけ：側面図の線・開口のうち、甲板より上でどのブロック・柱にも掛からない物（貼る壁が無い）。
  // 段を書かない艦級は今までどおり舷の幅の所に貼る（形を変えない）
  const hasLevels = !!plan && (plan.blocks || []).some((bk) => bk.levels);
  const aloft = (x, y) => hasLevels && !s.sub && y > deckAt(x) + 0.1 && wallZ(x, y, 1) === null;
  const cleared = (x, y) => covered.some((c) => c.clear && x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1);
  for (const h of HOLES) {
    if (h.length < 3) continue;
    const cx = h.reduce((a, p) => a + p[0], 0) / h.length, cy = h.reduce((a, p) => a + p[1], 0) / h.length; if (cy < 0 || h.some((p) => cleared(p[0], p[1]))) continue;
    if (aloft(cx, cy)) continue; // 貼る壁が無い（甲板より上で、どのブロック・柱にも掛からない）
    const hg = new THREE.ShapeGeometry(new THREE.Shape(h.map((p) => new THREE.Vector2(p[0], p[1]))));
    for (const sd of [1, -1]) {
      const z = zAt(cx, cy, sd) + 0.05;
      const m = new THREE.Mesh(hg, dark); m.position.z = sd * z; m.userData.noSlice = true; G.add(m);
      poly('m', h.map((p) => new THREE.Vector3(p[0], p[1], sd * (z + 0.02))), true);
    }
  }
  // clear に掛かる開口と線の区間は貼らない（側面図のその部分は使わない）
  for (const ln of LINES) for (const sd of [1, -1]) for (let i = 0; i + 1 < ln.length; i++) {
    const [a, c] = [ln[i], ln[i + 1]];
    if (covered.length && (cleared(a[0], a[1]) || cleared(c[0], c[1]))) continue;
    // 貼る壁の無い線（アンテナなど）は、舷の幅の所に浮かせず、中心線に 1 本だけ引く
    if (aloft(a[0], a[1]) && aloft(c[0], c[1])) { if (sd > 0) seg('m', new THREE.Vector3(a[0], a[1], 0), new THREE.Vector3(c[0], c[1], 0)); continue; }
    seg('m', new THREE.Vector3(a[0], a[1], sd * (zAt(a[0], a[1], sd) + 0.04)), new THREE.Vector3(c[0], c[1], sd * (zAt(c[0], c[1], sd) + 0.04)));
  }

  // ---- 部品の面と線：部品の種類ごとに 1 つの形にまとめる。稜線は太い線、線だけの形（アンテナ・手すり）は細い線 ----
  {
    const by = new Map();
    for (const p of placed) { if (!by.has(p.id)) by.set(p.id, { pos: [], wires: [] }); const e = by.get(p.id); for (const v of p.pos) e.pos.push(v); for (const v of p.wires) e.wires.push(v); }
    for (const [id, e] of by) {
      if (e.pos.length) {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(e.pos, 3)); g.computeVertexNormals();
        const m = new THREE.Mesh(g, fill); m.userData.part = id; G.add(m);
        const eg = new THREE.EdgesGeometry(g, 14), ep = eg.attributes.position;
        for (let i = 0; i < ep.count; i += 2) seg('b', new THREE.Vector3().fromBufferAttribute(ep, i), new THREE.Vector3().fromBufferAttribute(ep, i + 1));
        eg.dispose();
      }
      for (let i = 0; i < e.wires.length; i += 6) seg('m', new THREE.Vector3(e.wires[i], e.wires[i + 1], e.wires[i + 2]), new THREE.Vector3(e.wires[i + 3], e.wires[i + 4], e.wires[i + 5]));
    }
  }

  // ---- 大きさの目安：乗用車（右舷の横の海面）----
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

  // ---- 面の上の細い線：側面は水平の輪切り、甲板は横の輪切り ----
  const sl = { w: [], a: [] };
  {
    const A = new THREE.Vector3(), Bv = new THREE.Vector3(), Cv = new THREE.Vector3(), nn = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    const sy = Math.max(0.3, Math.min(0.6, L * 0.0035)), sx = Math.max(0.7, L * 0.0075);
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
      if (!o.isMesh || o.userData.noSlice || o.userData.part) return; const arr = o.userData.car ? sl.a : sl.w;
      const g = o.geometry, p = g.attributes.position, ix = g.index, tri = ix ? ix.count / 3 : p.count / 3;
      for (let t = 0; t < tri; t++) {
        const ia = ix ? ix.getX(3 * t) : 3 * t, ib = ix ? ix.getX(3 * t + 1) : 3 * t + 1, ic = ix ? ix.getX(3 * t + 2) : 3 * t + 2;
        A.fromBufferAttribute(p, ia); Bv.fromBufferAttribute(p, ib); Cv.fromBufferAttribute(p, ic);
        nn.crossVectors(e1.subVectors(Bv, A), e2.subVectors(Cv, A)); if (nn.lengthSq() < 1e-10) continue; nn.normalize();
        if (Math.abs(nn.y) < 0.7) cut(1, sy, arr); else cut(0, sx, arr);
      }
    });
  }

  // ---- 線を画面上の幅を持つ線にまとめる ----
  const mats = [];
  const segs = {};
  const addLines = (name, arr, col, w, op, lineClip) => {
    segs[name] = arr.length / 6;
    if (!arr.length || !THREE.LineSegmentsGeometry) return;
    const g = new THREE.LineSegmentsGeometry(); g.setPositions(arr);
    const m = new THREE.LineMaterial({ color: col, linewidth: w, transparent: true, opacity: op, clippingPlanes: lineClip ? [lineClip] : [] }); m.userData.op = op; mats.push(m);
    const o = new THREE.LineSegments2(g, m); o.renderOrder = 2; G.add(o);
  };
  addLines('b', buckets.b, 0xf2f6f9, 1.4, 1, clip.line); addLines('m', buckets.m, 0xd5dde4, 1, 0.55, clip.line); addLines('d', buckets.d, 0xd5dde4, 0.8, 0.3, clip.line); addLines('a', buckets.a, 0xffb648, 1.2, 1, clip.line);
  addLines('sw', sl.w, 0xdfe8ef, 0.8, 0.42, clip.line); addLines('sa', sl.a, 0xffb648, 0.8, 0.42, clip.fill);
  // auto：自動で作った上部構造の柱（x・y の範囲）。平面のデータの試験で、張り出す板の高さに柱が無いことを見る
  // rim：舷の壁の上の縁（bulwark を書いた艦級だけ。壁の無い x は null）。道具が写真の「上部」を切り分ける線に使う
  return { G, mats, segs, H, L, B: hb * 2, carPos, xa, xb, deck: DECK, ...(RIM ? { rim: RIM } : {}), auto: stacks.map(({ ra, rb, y0, y1 }) => ({ ra, rb, y0, y1 })), parts: placed.map(({ id, at, bbox, core }) => ({ id, at, bbox, core })), partErrors };
}

/** 組んだ立体を捨てる（形と材質） */
export function disposeHolo(built) {
  const mats = new Set();
  built?.G.traverse((o) => { o.geometry?.dispose(); if (o.material) mats.add(o.material); });
  for (const m of mats) m.dispose();
}
