// 艦級の立体（ホログラム）を公開の出力に入れる。
// - 立体のデータ（profiles/holo/ships.json。作り方は profiles/tools/holo_data.py）を艦級ごとの小さな JSON に分け、
//   holo/<艦級>.<hash>.json に置く（画面は見えてきた節の艦級の分だけを読む）
// - 一覧（holo.json）は、艦級の ID → データの道筋・出典の文・元の頁・利用条件・推定の印と、描く道具（three.js）の道筋
// - 描く道具は npm の three（版を固定）の build/three.min.js と、使う追加の部品（examples/js）を 1 つにつないで
//   vendor/three.<hash>.js に置く。CSP は 'self' だけなので、外の CDN からは読まない
// - 平面のデータ（profiles/plan/、holo_data.py が ships.json の plan に付ける）がある艦級は、holoPlan で確かめて形だけを送り、
//   一覧に平面の出典の行（衛星画像の提供元・写真の枚数・確度）を足す
// - 出典の文は側面図と同じ形（図の左上の文字、無ければ index.json から組む）。立体に使った図の出典を出す
//   （055・054A は手描きの図 profiles/holo/hand/ から起こしたので、そちらの出典）
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { profileMeta } from './profiles.mjs';
import { deckLine, hullTopLine, bulwarkLine, HOLO_PLAN_GEOM, HULL_FORMS, hullFlareMax } from '../site/js/holo-geom.js';
import { partGeometry, placeParts, PART_KINDS } from '../site/js/holo-parts.js';
import { buildHolo as buildShape, disposeHolo, planYScale } from '../site/js/holo-geom.js';
import { glbStats, glbRange } from './glb.mjs';
import { readGears, gearFile, gearNames, gearOwners } from './gear.mjs';

/** 立体の一覧（公開の出力の置き場の直下。差し替えがすぐ出るよう holo/ の外に置く） */
export const HOLO_INDEX = 'holo.json';
/** 立体のデータを置く所 */
export const HOLO_DIR = 'holo';
/** 描く道具を置く所 */
export const VENDOR_DIR = 'vendor';
/** 描く道具の版（package.json の dependencies と同じ。examples/js の残る最後の版） */
export const THREE_VERSION = '0.147.0';
/** つなぐ部品（node_modules/three からの道筋。この順に読む） */
export const THREE_PARTS = [
  'build/three.min.js',
  'examples/js/controls/OrbitControls.js',
  'examples/js/lines/LineSegmentsGeometry.js',
  'examples/js/lines/LineMaterial.js',
  'examples/js/lines/LineSegments2.js',
];
/** glTF の読み込み部品（node_modules/three からの道筋）。.glb のある艦級が 1 つでもあるときだけ、vendor/gltf.<hash>.js に別につなぐ（3D の無い頁・.glb の無い艦級の読み込みを増やさない） */
export const GLTF_PARTS = ['examples/js/loaders/GLTFLoader.js'];
/** .glb の置き場（艦級ごとに <艦級>.glb と、出典・確度を持つ横の <艦級>.json）。公開の出力では holo/<艦級>.<hash>.glb */
export const GLB_DIR = 'profiles/glb';
/** 1 艦級の .glb の大きさの上限（バイト）。データ（40 KiB）と違い面そのものを持つので大きい。位置だけ（法線・色・画像なし）で、三角形の上限（60000）のほぼ全部が入る目安 */
export const GLB_MAX_BYTES = 1024 * 1024;
/** 全長・全幅がデータの諸元と離れてよい割合（平面のデータの全長の決まりと同じ 5%） */
export const GLB_SIZE_TOL = 0.05;
/**
 * 潜水艦（立体のデータの sub: true）の .glb 全体の幅（潜舵・横舵を出した姿の z の幅）の上限：データの全幅（艇体の幅）の何倍までか。
 * 潜水艦は、全幅の 5% の確かめを艇体（船体の部分）の幅だけで見て、潜舵・横舵は図面どおりの幅で置く。
 * 図面で測った実艦の例は 1.5〜1.6 倍（シーウルフ級：艇体 12.2 m に潜舵 18.1 m で 1.48 倍。アクラ級：艇体 13.4 m に潜舵 20.7 m・横舵 21.1 m で 1.54〜1.57 倍）。
 * まだ測っていない艦級のために余裕を取って 2 倍。これを超える幅は、桁・単位の取り違えか、置き場所を誤った部品と見て止める
 */
export const GLB_SUB_SPAN_MAX = 2;
/**
 * 艇体の幅で見ない潜水艦（今までどおり .glb 全体の幅を 5% で見る）。データの全幅と、図面から起こした艇体の幅が 5% を超えて食い違う艦級。
 * - CN-cls-094：データの全幅 13 m、図面の艇体 10.5 m（横舵の先を 12.6 m に延ばして合わせてある）
 * - RU-cls-971：データの全幅 15.4 m、図面の艇体 13.4 m（潜舵・横舵の先を 15.8 m に詰めて合わせてある）
 * データか図面のどちらを正とするかが決まり、艇体の幅が合えば、ここから外す（増やさない。試験が、要らなくなった行を止める）
 */
export const GLB_SUB_BEAM_LEGACY = new Set(['CN-cls-094', 'RU-cls-971']);
/**
 * 横帆の帆船（艦級の ID）。マストの横の桁（ヤード）が船体よりずっと長いので、潜水艦と同じく、全幅の 5% の確かめを船体の部分の幅だけで見る。
 * 桁を縮めてデータの全幅に合わせない。全体の幅は、データの全幅の GLB_YARD_SPAN_MAX 倍まで（2630 型：型幅 11 m に桁の長さ 24.8 m（推定）で 2.25 倍）
 */
export const GLB_SQUARE_RIG = new Set(['CN-cls-2630']);
export const GLB_YARD_SPAN_MAX = 2.5;
/** .glb の部分の種類 */
export const GLB_KINDS = { hull: '船体', superstructure: '上部構造', equipment: '装備' };
const GLB_KEYS = new Set(['class', 'sources', 'src', 'conf', 'parts', 'note']);
const GLB_PART_KEYS = new Set(['node', 'kind', 'name', 'src', 'conf', 'note']);
/** 推定の印に使える語 */
export const HOLO_EST = new Set(['全長', '全幅', '喫水', '外形']);
/** 立体に起こした側面図の描き方 */
export const HOLO_METHODS = new Set(['hand', 'auto', 'oni', 'shipbucket']);
/** 1 艦級のデータの上限（バイト）。スマホで重くならないよう、大きすぎるデータは止める */
export const HOLO_MAX_BYTES = 40 * 1024;

const hash8 = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 8);
export const holoPath = (cls, buf) => `${HOLO_DIR}/${cls}.${hash8(buf)}.json`;

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const isPt = (p) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]) && Math.abs(p[0]) < 1000 && Math.abs(p[1]) < 1000;

/** 平面のデータ（profiles/plan/<艦級>.json）の出典の種類 */
export const PLAN_SOURCE_KINDS = new Set(['satellite', 'photo', 'analysis', 'drawing']);
/** 確度（A：衛星画像の縁がはっきり／B：影や隣の艦で一部推定／C：推定・流用） */
export const PLAN_CONF = new Set(['A', 'B', 'C']);
/** 衛星画像の出典の表示（Esri World Imagery の利用条件：Esri とすべての画像の提供元を表示する。2026-12-14 に確かめた） */
export const PLAN_SAT_CREDIT = 'Esri, Maxar, Earthstar Geographics ほか World Imagery の提供元';
/** 張り出す板（decks）の上の高さと、倍率を掛けた側面図の甲板の高さの差の上限（m）。板の高さ ±0.5 m には自動の柱を作らないので、ずれると甲板の上に細い板が出る */
export const PLAN_DECK_TOL = 0.5;
/** 潜水艦の艇体の断面（超楕円の指数 section_n）の幅。2 が楕円、大きいほど角張る */
export const PLAN_SECTION_N = [2, 6];
/** 写真と重ねた確かめの最少の枚数（設計 §5.2） */
export const PLAN_MIN_PHOTOS = 3;
/** 写真の向きを決める点の最少の数（profiles/tools/holo_fit.py の MIN_KEYPOINTS と同じ） */
export const PLAN_MIN_KEYPOINTS = 8;
/** 写真の水平の画角の幅（度。holo_fit.py の FOV_DEG と同じ） */
export const PLAN_FOV_DEG = [3, 60];
/** 船体の上の線（plan の hull.top）を側面図の甲板の線から動かせる幅（m） */
export const PLAN_HULL_TOP_MAX = 3;
/** 舷の壁（hull.top の bulwark）の厚さの幅（m）と、甲板からの高さの下限（m） */
export const PLAN_BULWARK_T = [0.05, 1];
export const PLAN_BULWARK_MIN_H = 0.1;
/** 点のずれ（reproj_px）の上限：写真の幅の 2% */
export const PLAN_MAX_REPROJ = 0.02;

const PLAN_KEYS = new Set(['class', 'length_m', 'hull_beam', 'sources', 'hull', 'decks', 'blocks', 'fins', 'clear', 'checks', 'note', 'from', 'photo_shortage', 'y_scale']);
const SHAPE_KEYS = ['half', 'center', 'port', 'stbd'];
const META_KEYS = ['name', 'src', 'conf', 'note'];
const HULL_KEYS = new Set(['deck', 'wl', 'flare_deg', 'section_n', 'form', 'knuckle', 'top', 'src', 'conf', 'note']);
const HULL_TOP_KEYS = new Set(['x', 'y', 'bulwark', 'src', 'conf', 'note']);
const BULWARK_KEYS = new Set(['y', 't']);
const DECK_KEYS = new Set([...SHAPE_KEYS, ...META_KEYS, 'y']);
const BLOCK_KEYS = new Set([...SHAPE_KEYS, ...META_KEYS, 'x', 'y', 'slope_deg', 'profile_dx', 'profile', 'levels']);
const LEVEL_KEYS = new Set([...SHAPE_KEYS, 'y']);
const CLEAR_KEYS = new Set(['x', 'y', 'src', 'conf', 'note']);
const FIN_KEYS = new Set([...META_KEYS, 'x', 'y', 'span', 'tip', 't']);
const Y_SCALE_KEYS = new Set(['v', 'src', 'conf', 'note']);
const OUTLINE_KEYS = new Set(SHAPE_KEYS);
/** conf を項目ごとに書くときに使える鍵（その行が持つ値の名前） */
const CONF_KEYS = {
  hull: new Set(['deck', 'wl', 'flare_deg', 'section_n', 'form', 'knuckle']),
  deck: new Set(['outline', 'y']),
  block: new Set(['outline', 'x', 'y', 'slope_deg', 'profile_dx', 'profile', 'levels']),
  clear: new Set(['x', 'y']),
  hull_top: new Set(['x', 'y', 'bulwark']),
  fin: new Set(['x', 'y', 'span', 'tip', 't']),
  y_scale: new Set(['v']),
};
const SOURCE_KEYS = {
  satellite: new Set(['id', 'kind', 'name', 'where', 'gsd_m', 'date', 'terms']),
  photo: new Set(['id', 'kind', 'name', 'url', 'license', 'license_url', 'media', 'date', 'view']),
  analysis: new Set(['id', 'kind', 'name']),
  drawing: new Set(['id', 'kind', 'name', 'url', 'license']),
};
const CHECK_KEYS = new Set(['contour_m', 'old_contour_m', 'photo', 'size', 'hint', 'keypoints', 'iou', 'upper_iou', 'old_iou', 'old_upper_iou', 'reproj_px', 'max_px', 'delta_upper', 'sign_stable', 'f_px', 'fov_deg', 'pose', 'shape', 'shape_from']);
const badShortage = (v) => v !== undefined && (typeof v !== 'string' || !v.trim());
const isHttps = (u) => typeof u === 'string' && /^https:\/\/[^\s"<>]+$/.test(u);
const unknownKey = (o, keys) => Object.keys(o).find((k) => !keys.has(k));
/** 多角形の辺どうしが（隣り合う辺を除いて）交わるか */
function selfCross(P) {
  const n = P.length;
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const hit = (p1, p2, q1, q2) => cr(p1, p2, q1) * cr(p1, p2, q2) < 0 && cr(q1, q2, p1) * cr(q1, q2, p2) < 0;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (hit(P[i], P[(i + 1) % n], P[j], P[(j + 1) % n])) return true;
  }
  return false;
}
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]));

/**
 * 平面のデータのうち立体の形を決める部分（画面に送る分）。checks の shape はこれと側面図の外形の hash で、
 * 形を直して数（IoU）を測り直し忘れたら組み立てが止まる
 */
export function planShapeOf(plan) {
  const g = { length_m: plan.length_m };
  if (plan.hull_beam !== undefined) g.hull_beam = plan.hull_beam;
  g.hull = { deck: pick(plan.hull?.deck, SHAPE_KEYS), ...(plan.hull?.wl ? { wl: pick(plan.hull.wl, SHAPE_KEYS) } : {}), ...pick(plan.hull, ['flare_deg', 'section_n', 'form', 'knuckle']), ...(plan.hull?.top ? { top: plan.hull.top.map((t) => pick(t, ['x', 'y', 'bulwark'])) } : {}) };
  if (plan.y_scale !== undefined) g.y_scale = plan.y_scale.v;
  g.decks = (plan.decks ?? []).map((d) => pick(d, ['y', ...SHAPE_KEYS]));
  g.blocks = (plan.blocks ?? []).map((b) => ({ ...pick(b, ['x', ...SHAPE_KEYS, 'y', 'slope_deg', 'profile_dx', 'profile']), ...(b.levels ? { levels: b.levels.map((l) => pick(l, ['y', ...SHAPE_KEYS])) } : {}) }));
  if (plan.clear?.length) g.clear = plan.clear.map((c) => pick(c, ['x', 'y']));
  if (plan.fins?.length) g.fins = plan.fins.map((f) => pick(f, ['x', 'y', 'span', 'tip', 't']));
  return g;
}
/** 形の hash（平面の形・側面図の外形・組み立ての仕組みの版。holo_fit.py が checks に書く。仕組みが変われば測り直しを求める） */
// 船体の型を書いた艦級は、型の表（HULL_FORMS）の値も入れる（表を直したら、その型の艦級だけ測り直しを求める）
export const planShapeHash = (plan, outline) => createHash('sha256').update(JSON.stringify([planShapeOf(plan), outline, HOLO_PLAN_GEOM, ...(plan.hull?.form ? [HULL_FORMS[plan.hull.form] ?? null] : [])])).digest('hex').slice(0, 12);

/** 平面の外形（half と center、か port と stbd の [艦尾からの m, z] の並び）を確かめ、x → [左舷の z, 右舷の z] と x の範囲を返す */
function planOutline(o, where, Lm, fail) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) fail(`${where} が平面の外形でない`);
  const half = o.half !== undefined, ps = o.port !== undefined || o.stbd !== undefined;
  if (half === ps) fail(`${where}：half か port・stbd のどちらか一方で書く`);
  if (o.center !== undefined && (!half || !num(o.center))) fail(`${where}：center は half と書く数`);
  const tab = (t, name) => {
    if (!Array.isArray(t) || t.length < 2 || !t.every((p) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]))) fail(`${where}.${name} が [x, z] の 2 点以上の並びでない`);
    for (let i = 0; i < t.length; i++) {
      if (t[i][0] < -Lm * 0.01 || t[i][0] > Lm * 1.01) fail(`${where}.${name}：x ${t[i][0]} が 0〜全長 ${Lm} m の外`);
      if (i && t[i][0] < t[i - 1][0]) fail(`${where}.${name}：x が艦尾から艦首へ並んでいない（${t[i - 1][0]} → ${t[i][0]}）`);
      if (Math.abs(t[i][1]) > 200) fail(`${where}.${name}：z ${t[i][1]} が大きすぎる`);
    }
    return t;
  };
  const lerp = (t, x) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) { const [x0, v0] = t[i - 1], [x1, v1] = t[i]; return v0 + ((v1 - v0) * (x - x0)) / ((x1 - x0) || 1); } return t[t.length - 1][1]; };
  if (half) {
    const h = tab(o.half, 'half');
    if (h.some((p) => p[1] < 0)) fail(`${where}.half：半幅が負`);
    const c = o.center ?? 0;
    return { at: (x) => [c - lerp(h, x), c + lerp(h, x)], x0: h[0][0], x1: h[h.length - 1][0] };
  }
  const p = tab(o.port, 'port'), st = tab(o.stbd, 'stbd');
  for (const x of [...p, ...st].map((q) => q[0])) if (lerp(p, x) > lerp(st, x) + 1e-9) fail(`${where}：x ${x} で左舷の z（${lerp(p, x)}）が右舷の z（${lerp(st, x)}）より大きい（port>stbd）`);
  return { at: (x) => [lerp(p, x), lerp(st, x)], x0: Math.min(p[0][0], st[0][0]), x1: Math.max(p[p.length - 1][0], st[st.length - 1][0]) };
}

/** 写真の方位が「向きの違う」組になっているか：両舷から撮った写真があるか、仰角 10° 以上の斜め上の写真が 1 枚以上 */
export function viewsSpread(views) {
  const port = views.some((v) => v.az_deg > 180 && v.az_deg < 360), stbd = views.some((v) => v.az_deg > 0 && v.az_deg < 180);
  return (port && stbd) || views.some((v) => v.el_deg >= 10);
}

/** 出典の並び（平面・部品・配置で同じ形）を確かめて、id → 出典の表にする */
function readSources(list, fail, ctx = {}) {
  if (!Array.isArray(list) || !list.length) fail('sources が無い');
  const src = new Map();
  for (const r of list) {
    if (!r || typeof r.id !== 'string' || !r.id) fail('出典に id が無い');
    if (src.has(r.id)) fail(`出典 ${r.id} が 2 つある`);
    if (!PLAN_SOURCE_KINDS.has(r.kind)) fail(`出典 ${r.id} の種類 ${r.kind} が分からない`);
    const k = unknownKey(r, SOURCE_KEYS[r.kind]); if (k) fail(`出典 ${r.id} に未知の鍵 ${k}`);
    if (typeof r.name !== 'string' || !r.name) fail(`出典 ${r.id} に名前が無い`);
    if (r.kind === 'satellite' && (typeof r.where !== 'string' || !num(r.gsd_m) || typeof r.terms !== 'string')) fail(`衛星画像の出典 ${r.id} に場所（where）・解像度（gsd_m）・扱い（terms）が無い`);
    if (r.kind === 'photo' && (!isHttps(r.url) || typeof r.license !== 'string' || !r.license || !isHttps(r.license_url))) fail(`写真の出典 ${r.id} に https の URL と利用条件（名前と https の URL）が無い`);
    if (r.license_url !== undefined && !isHttps(r.license_url)) fail(`出典 ${r.id} の利用条件の URL が https でない`);
    if (r.media !== undefined && (typeof r.media !== 'string' || (ctx.mediaIds && !ctx.mediaIds.has(r.media)))) fail(`写真の出典 ${r.id} の media（${r.media}）が data/media.json に無い`);
    if (r.view !== undefined && (!num(r.view.az_deg) || r.view.az_deg < 0 || r.view.az_deg >= 360 || !num(r.view.el_deg) || r.view.el_deg < -5 || r.view.el_deg > 90)) fail(`写真の出典 ${r.id} の view が方位 0〜360・仰角 −5〜90 でない`);
    src.set(r.id, r);
  }
  return src;
}

/**
 * 平面のデータを確かめる（崩れていれば止める）。s は立体のデータ（id・L・B・outline）。
 * ctx は { classIds, mediaIds }（あれば from・media の参照も確かめる）。
 * 返り値：geo（立体を組むのに要る分だけ）と meta（画面の出典の行に出す文と link・写真の枚数・確度）
 */
export function holoPlan(plan, s, ctx = {}) {
  const id = s?.id ?? '?';
  const fail = (m) => { throw new Error(`${id}：平面（plan）：${m}`); };
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) fail('オブジェクトでない');
  const uk = unknownKey(plan, PLAN_KEYS); if (uk) fail(`未知の鍵 ${uk}`);
  if (plan.class !== id) fail(`class（${plan.class}）が艦級と違う`);
  const Lm = plan.length_m;
  if (!num(Lm) || Lm <= 0 || Math.abs(Lm - s.L) > s.L * 0.05) fail(`length_m（${Lm}）が全長 ${s.L} m から 5% を超えて離れる`);
  if (plan.hull_beam !== undefined && (!num(plan.hull_beam) || plan.hull_beam <= 0 || plan.hull_beam > s.B * 1.05)) fail(`hull_beam（${plan.hull_beam}）が全幅 ${s.B} m までの正の数でない`);
  // 出典
  const src = readSources(plan.sources, fail, ctx);
  const confs = [];
  const meta = (o, where, kind) => {
    if (!Array.isArray(o.src) || !o.src.length || !o.src.every((x) => src.has(x))) fail(`${where} の src が出典を指さない`);
    const c = o.conf;
    let cs;
    if (typeof c === 'string') cs = [c];
    else if (c && typeof c === 'object' && !Array.isArray(c)) {
      const k = Object.keys(c).find((kk) => !CONF_KEYS[kind].has(kk)); if (k) fail(`${where} の conf に無い項目 ${k}`);
      cs = Object.values(c);
    } else cs = [];
    if (!cs.length || !cs.every((v) => PLAN_CONF.has(v))) fail(`${where} の確度（conf）が A・B・C でない`);
    confs.push(...cs);
    if (o.name !== undefined && typeof o.name !== 'string') fail(`${where} の name が文字でない`);
    if (o.note !== undefined && typeof o.note !== 'string') fail(`${where} の note が文字でない`);
  };
  // 側面図の高さの倍率（写真の点から holo_fit.py yscale で求める）
  if (plan.y_scale !== undefined) {
    const y = plan.y_scale;
    if (!y || typeof y !== 'object' || Array.isArray(y)) fail('y_scale が {v, src, conf} でない');
    const k = unknownKey(y, Y_SCALE_KEYS); if (k) fail(`y_scale に未知の鍵 ${k}`);
    if (!num(y.v) || y.v < 0.6 || y.v > 1.5) fail(`y_scale.v（${y.v}）が 0.6〜1.5 の外`);
    if (Math.abs(y.v - 1) < 0.03) fail(`y_scale.v（${y.v}）が 1 との差 3% 未満（点の読みの揺れの内なので掛けない）`);
    meta(y, 'y_scale', 'y_scale');
  }
  // 倍率を掛けた側面図の甲板の線（張り出す板の高さ・clear の下限と比べる。plan の高さは実際の高さ）
  const ysc = plan.y_scale?.v ?? 1;
  const dl = deckLine(s.outline.map(([x, y]) => [x, y * ysc]), s.sub);
  const toX = (x) => dl.xa + (x * (dl.xb - dl.xa)) / Lm;
  // 張り出す板・clear と比べる甲板の線は、hull.top を書いた艦級では置き換えた後の線（下で確かめてから置き換える）
  let deckAt = (x) => dl.deckAt(toX(x));
  const sub = s.sub === true;
  // 船体
  const h = plan.hull;
  if (!h || typeof h !== 'object') fail('hull が無い');
  { const k = unknownKey(h, HULL_KEYS); if (k) fail(`hull に未知の鍵 ${k}`); }
  for (const w of ['deck', 'wl']) if (h[w] !== undefined) { const k = unknownKey(h[w], OUTLINE_KEYS); if (k) fail(`hull.${w} に未知の鍵 ${k}`); }
  const hull = planOutline(h.deck, 'hull.deck', Lm, fail);
  if (hull.x0 > Lm * 0.01 || hull.x1 < Lm * 0.99) fail(`hull.deck が全長を覆わない（x ${hull.x0}〜${hull.x1}、全長 ${Lm} m）`);
  if (h.wl !== undefined) planOutline(h.wl, 'hull.wl', Lm, fail);
  if (h.flare_deg !== undefined && (!num(h.flare_deg) || h.flare_deg < -10 || h.flare_deg > 30)) fail(`hull.flare_deg（${h.flare_deg}）が −10〜30 の外`);
  if (sub) {
    // 潜水艦：hull.deck は艇体の平面（上から見た一番広い所の縁）。左右対称の half だけ（断面は円・楕円に近い）
    if (h.deck.half === undefined || (h.deck.center !== undefined && h.deck.center !== 0)) fail('潜水艦の hull.deck は艇体の半幅 half だけで書く（port・stbd・center は使わない）');
    for (const k of ['wl', 'flare_deg']) if (h[k] !== undefined) fail(`潜水艦の hull に ${k} は使わない（断面は section_n）`);
    if (h.section_n !== undefined && (!num(h.section_n) || h.section_n < PLAN_SECTION_N[0] || h.section_n > PLAN_SECTION_N[1])) fail(`hull.section_n（${h.section_n}）が ${PLAN_SECTION_N[0]}〜${PLAN_SECTION_N[1]} の外`);
    if (h.form !== undefined) fail('潜水艦の hull に form は使わない（断面は section_n）');
  } else if (h.section_n !== undefined) fail('hull.section_n は潜水艦だけ');
  if (h.knuckle !== undefined) {
    // 舷の折れ：y は折れの高さ（数か、[艦尾からの m, 高さ] の表）、in_deg は折れより上の内への傾き
    const kn = h.knuckle;
    if (h.form === undefined) fail('hull.knuckle は hull.form（船体の型）と書く');
    if (!kn || typeof kn !== 'object' || Array.isArray(kn)) fail('hull.knuckle が {y, in_deg} でない');
    const k = Object.keys(kn).find((kk) => kk !== 'y' && kk !== 'in_deg'); if (k) fail(`hull.knuckle に未知の鍵 ${k}`);
    const tabOk = Array.isArray(kn.y) && kn.y.length >= 2 && kn.y.every((q, i) => Array.isArray(q) && q.length === 2 && num(q[0]) && num(q[1]) && q[1] > 0 && q[1] < 60 && q[0] >= -Lm * 0.01 && q[0] <= Lm * 1.01 && (!i || q[0] > kn.y[i - 1][0]));
    if (!(num(kn.y) && kn.y > 0 && kn.y < 60) && !tabOk) fail('hull.knuckle.y が高さ（数）か、艦尾から艦首へ並ぶ [x, 高さ] の表でない');
    if (!num(kn.in_deg) || kn.in_deg < 0 || kn.in_deg > 30) fail(`hull.knuckle.in_deg（${kn.in_deg}）が 0〜30 の外`);
  }
  if (h.form !== undefined && Object.hasOwn(HULL_FORMS, h.form) && h.flare_deg !== undefined) { const mx = hullFlareMax(HULL_FORMS[h.form]); if (h.flare_deg < 0 || h.flare_deg > mx) fail(`hull.flare_deg（${h.flare_deg}）が、船体の型 ${h.form} と書くときの 0〜${mx} の外（型の表の比で艦首の角も開く。60° を超えると艦首の水線が潰れる）`); }
  if (h.form !== undefined && !Object.hasOwn(HULL_FORMS, h.form)) fail(`hull.form（${h.form}）が船体の型（${Object.keys(HULL_FORMS).join('・')}）に無い`);
  meta(h, 'hull', 'hull');
  // 船体の上の線（x の範囲ごとに、側面図の甲板の線を写真の主甲板の高さに置き換える）
  if (h.top !== undefined) {
    // 潜水艦は組み立てが艇体の上の線をブロックの範囲で下げてから top を当てるが、ここでは下げない線と比べるのでずれる。hull.top を使わない
    if (sub) fail('潜水艦の hull に top は使わない（組み立ては艇体の上の線をブロックの範囲で下げてから当てるが、確かめは下げない線と比べるのでずれる）');
    if (!Array.isArray(h.top) || !h.top.length) fail('hull.top が範囲の並びでない');
    h.top.forEach((t, i) => {
      const w = `hull.top[${i}]`;
      if (!t || typeof t !== 'object' || Array.isArray(t)) fail(`${w} が {x, y, src, conf} でない`);
      const k = unknownKey(t, HULL_TOP_KEYS); if (k) fail(`${w} に未知の鍵 ${k}`);
      if (!Array.isArray(t.x) || t.x.length !== 2 || !num(t.x[0]) || !num(t.x[1]) || t.x[0] >= t.x[1] || t.x[0] < 0 || t.x[1] > Lm) fail(`${w}.x が 0〜全長の中の [艦尾側, 艦首側] でない`);
      if (i && t.x[0] < h.top[i - 1].x[1]) fail(`${w}.x が前の範囲と重なるか、艦尾から艦首の順に並ばない`);
      const tab = Array.isArray(t.y);
      if (tab) {
        if (t.y.length < 2 || !t.y.every((q, j) => Array.isArray(q) && q.length === 2 && num(q[0]) && num(q[1]) && (!j || q[0] > t.y[j - 1][0]))) fail(`${w}.y の表が、艦尾から艦首へ並ぶ [m, 高さ] の 2 行以上でない`);
        if (Math.abs(t.y[0][0] - t.x[0]) > 1e-6 || Math.abs(t.y[t.y.length - 1][0] - t.x[1]) > 1e-6) fail(`${w}.y の表の両端の m が x の範囲の両端（${t.x[0]}・${t.x[1]}）と違う`);
      } else if (!num(t.y)) fail(`${w}.y が高さ（数）か [m, 高さ] の表でない`);
      // 側面図の甲板の線から PLAN_HULL_TOP_MAX m までだけ動かす（桁の打ち間違い・ほかの範囲の写し間違いを止める）
      for (let q = 0; q <= 20; q++) {
        const x = t.x[0] + ((t.x[1] - t.x[0]) * q) / 20, d = deckAt(x);
        const y = tab ? (() => { for (let j = 1; j < t.y.length; j++) if (x <= t.y[j][0] + 1e-9) { const [x0, v0] = t.y[j - 1], [x1, v1] = t.y[j]; return v0 + ((v1 - v0) * (x - x0)) / ((x1 - x0) || 1); } return t.y[t.y.length - 1][1]; })() : t.y;
        if (y <= 0) fail(`${w}.y（x ${x.toFixed(1)} で ${y}）が水線より上でない`);
        if (Math.abs(y - d) > PLAN_HULL_TOP_MAX) fail(`${w}.y（x ${x.toFixed(1)} で ${+y.toFixed(2)} m）が、側面図の甲板の線（${d.toFixed(2)} m）から ${PLAN_HULL_TOP_MAX} m を超えて離れる`);
      }
      if (t.bulwark !== undefined) {
        // 舷の壁：下げた甲板の両舷に、甲板の縁から上の縁（y、無ければ側面図の甲板の線）まで立つ厚さ t の壁
        const bw = t.bulwark, wb = `${w}.bulwark`;
        if (!bw || typeof bw !== 'object' || Array.isArray(bw)) fail(`${wb} が {t, y} でない`);
        const kb = unknownKey(bw, BULWARK_KEYS); if (kb) fail(`${wb} に未知の鍵 ${kb}`);
        if (!num(bw.t) || bw.t < PLAN_BULWARK_T[0] || bw.t > PLAN_BULWARK_T[1]) fail(`${wb}.t（${bw.t}）が ${PLAN_BULWARK_T[0]}〜${PLAN_BULWARK_T[1]} m の外`);
        if (bw.y !== undefined) {
          if (Array.isArray(bw.y)) {
            if (bw.y.length < 2 || !bw.y.every((q, j) => Array.isArray(q) && q.length === 2 && num(q[0]) && num(q[1]) && (!j || q[0] > bw.y[j - 1][0]))) fail(`${wb}.y の表が、艦尾から艦首へ並ぶ [m, 高さ] の 2 行以上でない`);
            if (Math.abs(bw.y[0][0] - t.x[0]) > 1e-6 || Math.abs(bw.y[bw.y.length - 1][0] - t.x[1]) > 1e-6) fail(`${wb}.y の表の両端の m が x の範囲の両端（${t.x[0]}・${t.x[1]}）と違う`);
          } else if (!num(bw.y)) fail(`${wb}.y が高さ（数）か [m, 高さ] の表でない`);
        }
      }
      meta(t, w, 'hull_top');
    });
    const D = hullTopLine(dl.DECK, dl, h.top, toX);
    // 舷の壁の上の縁は、側面図の甲板の線から PLAN_HULL_TOP_MAX m の中、下げた甲板より PLAN_BULWARK_MIN_H m 以上上
    const R = bulwarkLine(dl.DECK, dl, h.top, toX);
    if (R) R.forEach((r, j) => {
      if (r === null) return;
      const xm = ((dl.xa + j * dl.dx - dl.xa) * Lm) / (dl.xb - dl.xa), i = h.top.findIndex((t) => t.bulwark && xm >= t.x[0] - 1e-6 && xm <= t.x[1] + 1e-6), d = dl.DECK[j];
      if (Math.abs(r - d) > PLAN_HULL_TOP_MAX) fail(`hull.top[${i}].bulwark.y（x ${xm.toFixed(1)} で ${+r.toFixed(2)} m）が、側面図の甲板の線（${d.toFixed(2)} m）から ${PLAN_HULL_TOP_MAX} m を超えて離れる`);
      if (r - D[j] < PLAN_BULWARK_MIN_H - 1e-9) fail(`hull.top[${i}].bulwark の上の縁（x ${xm.toFixed(1)} で ${+r.toFixed(2)} m）が、甲板（${+D[j].toFixed(2)} m）より ${PLAN_BULWARK_MIN_H} m 以上高くない`);
    });
    deckAt = (x) => dl.at(D, toX(x));
  }
  // 張り出す板
  const decks = plan.decks ?? [];
  if (!Array.isArray(decks)) fail('decks が並びでない');
  if (sub && decks.length) fail('潜水艦は decks を持たない（潜舵は fins、甲板の上の膨らみは blocks）');
  const deckOutlines = decks.map((d, i) => {
    const w = `decks[${i}]`;
    const k = unknownKey(d, DECK_KEYS); if (k) fail(`${w} に未知の鍵 ${k}`);
    const o = planOutline(d, w, Lm, fail);
    if (!Array.isArray(d.y) || d.y.length !== 2 || !num(d.y[0]) || !num(d.y[1]) || d.y[0] >= d.y[1]) fail(`${w}.y が [下, 上] の数でない`);
    // 板の上（実際の高さ）は、倍率を掛けた側面図の甲板（その x の範囲の甲板の線の中央値）と ±0.5 m で合わせる。
    // 板の高さ ±0.5 m には自動の柱を作らないので、ずれると側面図の甲板が板の上に細い板として残る
    const xs0 = Math.max(0, o.x0), xs1 = Math.min(Lm, o.x1), ds = [];
    for (let t = 0; t <= 40; t++) ds.push(deckAt(xs0 + ((xs1 - xs0) * t) / 40));
    ds.sort((a, b) => a - b);
    const dm = ds[20];
    if (Math.abs(d.y[1] - dm) > PLAN_DECK_TOL) fail(`${w}.y の上 ${d.y[1]} が、倍率（y_scale ${ysc}）を掛けた側面図の甲板 ${dm.toFixed(2)} m と ±${PLAN_DECK_TOL} m で合わない（板の高さは実際の高さで書く）`);
    meta(d, w, 'deck');
    return o;
  });
  // 船体（と張り出す板）の z の範囲。ブロックはこの中に入る
  const width = (x) => { let [lo, hi] = hull.at(x); for (const o of deckOutlines) if (x >= o.x0 && x <= o.x1) { const [a, b] = o.at(x); lo = Math.min(lo, a); hi = Math.max(hi, b); } return [lo, hi]; };
  // 上部構造のブロック
  const blocks = plan.blocks ?? [];
  if (!Array.isArray(blocks)) fail('blocks が並びでない');
  blocks.forEach((b, i) => {
    const w = `blocks[${i}]`;
    const k = unknownKey(b, BLOCK_KEYS); if (k) fail(`${w} に未知の鍵 ${k}`);
    if (!Array.isArray(b.x) || b.x.length !== 2 || !num(b.x[0]) || !num(b.x[1]) || b.x[0] >= b.x[1]) fail(`${w}.x が [艦尾側, 艦首側] の範囲でない（x の範囲の逆）`);
    if (b.x[0] < -Lm * 0.01 || b.x[1] > Lm * 1.01) fail(`${w}.x が 0〜全長の外`);
    if (b.y !== undefined) {
      if (!Array.isArray(b.y) || b.y.length !== 2 || !b.y.every((v) => v === null || num(v))) fail(`${w}.y が [下か null, 上か null] でない`);
      if (num(b.y[0]) && num(b.y[1]) && b.y[0] >= b.y[1]) fail(`${w}.y の下が上より高い`);
    }
    if (b.slope_deg !== undefined && (!num(b.slope_deg) || b.slope_deg < 0 || b.slope_deg > 45)) fail(`${w}.slope_deg が 0〜45 の外`);
    if (b.profile_dx !== undefined && (!num(b.profile_dx) || Math.abs(b.profile_dx) > Lm * 0.02)) fail(`${w}.profile_dx が全長の 2% を超える（側面図を直す）`);
    if (b.profile !== undefined) {
      if (b.profile_dx !== undefined) fail(`${w}：profile と profile_dx は併せて使わない`);
      if (!Array.isArray(b.profile) || b.profile.length < 3 || !b.profile.every((p) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]))) fail(`${w}.profile が [x, 高さ] の 3 点以上の多角形でない`);
      if (b.profile.some(([x, y]) => x < b.x[0] - 0.01 || x > b.x[1] + 0.01 || y < 0 || y > 200)) fail(`${w}.profile がブロックの x の範囲の外か、高さが 0〜200 の外`);
      const ys = b.profile.map((p) => p[1]);
      if (b.y && num(b.y[1]) && Math.max(...ys) > b.y[1] + 0.01) fail(`${w}.profile の高さ ${Math.max(...ys)} がブロックの y の上限 ${b.y[1]} を超える`);
      if (b.y && num(b.y[0]) && Math.min(...ys) < b.y[0] - 0.01) fail(`${w}.profile の高さ ${Math.min(...ys)} がブロックの y の下限 ${b.y[0]} より低い`);
      if (selfCross(b.profile)) fail(`${w}.profile が自分と交わる`);
    }
    const inHull = (o, x0, x1, ww) => {
      for (let t = 0; t <= 20; t++) {
        const x = x0 + ((x1 - x0) * t) / 20;
        const [lo, hi] = o.at(x), [wlo, whi] = width(x);
        if (lo < wlo - 0.5 || hi > whi + 0.5) fail(`${ww}：x ${x.toFixed(1)} で z ${lo.toFixed(1)}〜${hi.toFixed(1)} が船体の幅 ${wlo.toFixed(1)}〜${whi.toFixed(1)} の外に出る`);
      }
    };
    if (b.levels !== undefined) {
      // 段：高さごとの平面（下から上へ）。形は段だけで決まるので、ブロックの平面・傾き・側面の形・y とは併せて書かない
      for (const k of [...SHAPE_KEYS, 'y', 'slope_deg', 'profile_dx', 'profile']) if (b[k] !== undefined) fail(`${w}：levels と ${k} は併せて使わない（形は段で書く）`);
      if (!Array.isArray(b.levels) || b.levels.length < 2 || b.levels.length > 12) fail(`${w}.levels が 2〜12 段の並びでない`);
      let lo = Infinity, hi = -Infinity;
      b.levels.forEach((l, j) => {
        const wl = `${w}.levels[${j}]`;
        if (!l || typeof l !== 'object' || Array.isArray(l)) fail(`${wl} が段でない`);
        const k2 = unknownKey(l, LEVEL_KEYS); if (k2) fail(`${wl} に未知の鍵 ${k2}`);
        if (!num(l.y) || l.y < 0 || l.y > 200) fail(`${wl}.y が 0〜200 の高さでない`);
        if (j && l.y <= b.levels[j - 1].y) fail(`${wl}.y（${l.y}）が下の段（${b.levels[j - 1].y}）より高くない`);
        const o = planOutline(l, wl, Lm, fail);
        if (o.x1 - o.x0 < 0.05) fail(`${wl}：前後の長さが無い`);
        if (o.x0 < b.x[0] - 0.01 || o.x1 > b.x[1] + 0.01) fail(`${wl}：x ${o.x0}〜${o.x1} がブロックの x の範囲 ${b.x[0]}〜${b.x[1]} の外`);
        lo = Math.min(lo, o.x0); hi = Math.max(hi, o.x1);
        inHull(o, o.x0, o.x1, wl);
      });
      if (Math.abs(lo - b.x[0]) > 0.01 || Math.abs(hi - b.x[1]) > 0.01) fail(`${w}.x（${b.x[0]}〜${b.x[1]}）が段の前後の範囲（${lo}〜${hi}）と合わない`);
    } else {
      const o = planOutline(b, w, Lm, fail);
      inHull(o, b.x[0], b.x[1], w);
    }
    meta(b, w, 'block');
  });
  // 潜舵（潜水艦の帆・艇体から左右に出る板）。根元は中心線、x は根元の [艦尾側, 艦首側]、tip は先の x の範囲（無ければ根元と同じ）、
  // y は板の中心の高さ（実際の高さ）、span は中心線から先までの z、t は厚さ
  const fins = plan.fins ?? [];
  if (!Array.isArray(fins)) fail('fins が並びでない');
  if (fins.length && !sub) fail('fins（潜舵）は潜水艦だけ');
  fins.forEach((f, i) => {
    const w = `fins[${i}]`;
    const k = unknownKey(f, FIN_KEYS); if (k) fail(`${w} に未知の鍵 ${k}`);
    const rng = (r) => Array.isArray(r) && r.length === 2 && num(r[0]) && num(r[1]) && r[0] < r[1] && r[0] >= -Lm * 0.01 && r[1] <= Lm * 1.01;
    if (!rng(f.x)) fail(`${w}.x が 0〜全長の中の [艦尾側, 艦首側] でない`);
    if (f.tip !== undefined && !rng(f.tip)) fail(`${w}.tip が 0〜全長の中の [艦尾側, 艦首側] でない`);
    if (!num(f.y) || f.y < -s.T - 2 || f.y > 60) fail(`${w}.y（${f.y}）が板の中心の高さでない`);
    if (!num(f.span) || f.span <= 0 || f.span > s.B) fail(`${w}.span（${f.span}）が 0 より大きく全幅 ${s.B} m までの数でない`);
    if (f.t !== undefined && (!num(f.t) || f.t <= 0 || f.t > 2)) fail(`${w}.t（${f.t}）が 0〜2 m の外`);
    meta(f, w, 'fin');
  });
  // 甲板の上に何も無い範囲
  const clear = plan.clear ?? [];
  if (!Array.isArray(clear)) fail('clear が並びでない');
  clear.forEach((c, i) => {
    const w = `clear[${i}]`;
    const k = unknownKey(c, CLEAR_KEYS); if (k) fail(`${w} に未知の鍵 ${k}`);
    if (!Array.isArray(c.x) || c.x.length !== 2 || !num(c.x[0]) || !num(c.x[1]) || c.x[0] >= c.x[1] || c.x[0] < -Lm * 0.01 || c.x[1] > Lm * 1.01) fail(`${w}.x が 0〜全長の中の [艦尾側, 艦首側] でない`);
    if (!Array.isArray(c.y) || c.y.length !== 2 || !num(c.y[0]) || !num(c.y[1]) || c.y[0] >= c.y[1]) fail(`${w}.y が [下, 上] の数でない`);
    // 下限は甲板より上（側面図の甲板の線。船体を消さない）
    for (let t = 0; t <= 20; t++) {
      const x = c.x[0] + ((c.x[1] - c.x[0]) * t) / 20, d = deckAt(x);
      if (c.y[0] < d - 0.05) fail(`${w}.y の下限 ${c.y[0]} が x ${x.toFixed(1)} の甲板（${d.toFixed(2)} m）より下`);
    }
    meta(c, w, 'clear');
  });
  if (plan.from !== undefined && (!plan.from || typeof plan.from.class !== 'string' || !/^[A-Z]{2}-cls-[A-Za-z0-9._-]+$/.test(plan.from.class) || (ctx.classIds && !ctx.classIds.has(plan.from.class)) || plan.from.class === id)) fail(`from が別の艦級を指さない（${plan.from?.class}）`);
  // 写真との確かめ
  const checks = plan.checks ?? [];
  if (!Array.isArray(checks)) fail('checks が並びでない');
  const photos = [...src.values()].filter((r) => r.kind === 'photo');
  const shape = planShapeHash(plan, s.outline);
  const seen = new Set();
  let shapeBad = null;
  for (const c of checks) {
    const w = `写真 ${c.photo}`;
    const k = unknownKey(c, CHECK_KEYS); if (k) fail(`checks に未知の鍵 ${k}`);
    if (src.get(c.photo)?.kind !== 'photo') fail(`checks の photo（${c.photo}）が写真の出典を指さない`);
    if (seen.has(c.photo)) fail(`${w} の確かめが 2 つある`);
    seen.add(c.photo);
    for (const kk of ['iou', 'upper_iou', 'old_iou', 'old_upper_iou']) if (!num(c[kk]) || c[kk] < 0 || c[kk] > 1) fail(`${w} の ${kk} が 0〜1 の数でない`);
    if (c.pose !== 'keypoints') fail(`${w} の向きが点（keypoints）で決めたものでない`);
    if (!Array.isArray(c.size) || c.size.length !== 2 || !c.size.every((v) => Number.isInteger(v) && v > 0 && v < 20000)) fail(`${w} の size が [幅, 高さ] の画素でない`);
    const [W, H] = c.size;
    if (!c.hint || !num(c.hint.az_deg) || c.hint.az_deg < 0 || c.hint.az_deg >= 360 || !num(c.hint.el_deg) || c.hint.el_deg < -5 || c.hint.el_deg > 90) fail(`${w} の hint が方位 0〜360・仰角 −5〜90 でない`);
    if (!Array.isArray(c.keypoints) || c.keypoints.length < PLAN_MIN_KEYPOINTS) fail(`${w} の点が ${PLAN_MIN_KEYPOINTS} 個より少ない`);
    for (const p of c.keypoints) {
      if (!p || typeof p.what !== 'string' || !p.what) fail(`${w} の点に名前（what）が無い`);
      if (!Array.isArray(p.at) || p.at.length !== 3 || !p.at.every(num)) fail(`${w} の点「${p.what}」の at が [x, y, z] の数でない`);
      if (!Array.isArray(p.px) || p.px.length !== 2 || !p.px.every(num) || p.px[0] < 0 || p.px[0] > W || p.px[1] < 0 || p.px[1] > H) fail(`${w} の点「${p.what}」の px が写真の中の画素でない`);
    }
    const spread = (a) => Math.max(...a) - Math.min(...a);
    if (spread(c.keypoints.map((p) => p.at[0])) < Lm * 0.5) fail(`${w} の点が艦の前後に散らばっていない（全長の半分より狭い）`);
    if (spread(c.keypoints.map((p) => p.px[0])) < 1 && spread(c.keypoints.map((p) => p.px[1])) < 1) fail(`${w} の点が写真の上で全部同じ所にある`);
    if (!num(c.reproj_px) || c.reproj_px < 0 || c.reproj_px > W * PLAN_MAX_REPROJ) fail(`${w} の点のずれ（reproj_px ${c.reproj_px}）が写真の幅の ${PLAN_MAX_REPROJ * 100}% を超える`);
    if (!num(c.max_px) || c.max_px < c.reproj_px || c.max_px > W * PLAN_MAX_REPROJ) fail(`${w} の一番悪い点のずれ（max_px ${c.max_px}）が無いか、写真の幅の ${PLAN_MAX_REPROJ * 100}% を超える（点を読み直す）`);
    for (const kk of ['contour_m', 'old_contour_m']) if (c[kk] !== undefined && (!num(c[kk]) || c[kk] < 0 || c[kk] > 50)) fail(`${w} の ${kk}（輪郭のずれ、m）が 0〜50 の数でない`);
    if (c.shape_from !== undefined && c.shape_from !== true) fail(`${w} の shape_from は true だけ`);
    if (!Array.isArray(c.delta_upper) || c.delta_upper.length !== 2 || !c.delta_upper.every(num) || c.delta_upper[0] > c.delta_upper[1] || typeof c.sign_stable !== 'boolean' || c.sign_stable !== (c.delta_upper[0] > 0 || c.delta_upper[1] < 0)) fail(`${w} の焦点を変えた新−旧の差の幅（delta_upper・sign_stable）が無いか合わない`);
    if (!num(c.f_px) || !num(c.fov_deg) || c.fov_deg < PLAN_FOV_DEG[0] - 0.05 || c.fov_deg > PLAN_FOV_DEG[1] + 0.05) fail(`${w} の焦点距離（f_px・fov_deg）が無いか、画角が ${PLAN_FOV_DEG[0]}〜${PLAN_FOV_DEG[1]}° の外`);
    if (Math.abs(2 * Math.atan(W / 2 / c.f_px) * 180 / Math.PI - c.fov_deg) > 0.2) fail(`${w} の f_px と fov_deg が合わない`);
    if (!src.get(c.photo).view) fail(`${w} の出典に向き（view）が無い（holo_fit.py check --write）`);
    if (c.shape !== shape) shapeBad ??= `${w} の数は今の形で測ったものでない（shape ${c.shape} ≠ ${shape}）。holo_fit.py check --write で測り直す`;
  }
  for (const r of photos) if (!seen.has(r.id)) fail(`写真 ${r.id} の確かめ（checks）が無い`);
  // 形（profile）を読んだ写真は、その形の確かめに数えない
  const shapeFrom = new Set(checks.filter((c) => c.shape_from).map((c) => c.photo));
  // 段（levels）の前後と高さも写真から読むので、同じ扱い
  const readShape = blocks.some((b) => b.profile || b.levels);
  if (shapeFrom.size && !readShape) fail('shape_from の写真があるのに、写真から読んだ形（profile・levels）が無い');
  if (readShape && !shapeFrom.size) fail('profile・levels を読んだ写真を checks の shape_from で示す');
  // 段の出典に挙げた写真は形を読んだ写真。確かめに数えない印（shape_from）が無ければ止める
  blocks.forEach((b, i) => { if (b.levels) for (const id of b.src) if (src.get(id)?.kind === 'photo' && !shapeFrom.has(id)) fail(`blocks[${i}]（段）の出典の写真 ${id} に shape_from が無い（形を読んだ写真は確かめに数えない）`); });
  const verify = photos.filter((r) => !shapeFrom.has(r.id));
  // 向きの違う写真が 3 枚に足りないときは、理由（photo_shortage）を書いたときだけ通し、画面にも足りないと出す（設計 §8.1）
  if (badShortage(plan.photo_shortage)) fail('photo_shortage は理由の文');
  const enough = verify.length >= PLAN_MIN_PHOTOS && viewsSpread(verify.map((r) => r.view));
  // 確かめの写真が 0 枚（どの写真も形を読むのに使った）でも、理由を書けば通す。写真が 1 枚も無ければ止める
  if (!photos.length || (!enough && !plan.photo_shortage)) fail(`写真の確かめが ${verify.length} 枚（形を読んだ写真を除く）で、向きの違う ${PLAN_MIN_PHOTOS} 枚（両舷か、仰角 10° 以上の斜め上を含む）に足りない（足りなければ理由を photo_shortage に書く）`);
  if (enough && plan.photo_shortage) fail('写真が足りているのに photo_shortage がある');
  // 形の hash の食い違いは、ほかの崩れを先に知らせてから止める
  if (shapeBad) fail(shapeBad);
  // 画面の出典の行
  const order = ['A', 'B', 'C'];
  const lo = order[Math.min(...confs.map((c) => order.indexOf(c)))], hi = order[Math.max(...confs.map((c) => order.indexOf(c)))];
  const kinds = [...src.values()];
  const from = [];
  if (kinds.some((r) => r.kind === 'satellite')) from.push(`衛星画像（${PLAN_SAT_CREDIT}）`);
  for (const r of kinds.filter((x) => x.kind === 'drawing')) from.push(r.name);
  if (!from.length) from.push('運営の推定');
  const lic = [...new Set(photos.map((r) => r.license))];
  const short = enough ? '' : '（向きの違う写真が足りず、確かめは不十分）';
  const conf = lo === hi ? lo : `${lo}〜${hi}`;
  const lv = blocks.some((b) => b.levels);
  const read = shapeFrom.size ? `${lv ? '上部構造の高さと前後' : '側面の一部の形'}は別の写真 ${shapeFrom.size} 枚から読んだ。` : '';
  // 段の艦級：出典に運営の推定を持つブロックがあれば、幅の一部が推定であることを行に出す
  const estW = lv && blocks.some((b) => b.src.some((id) => src.get(id)?.kind === 'analysis')) ? '（衛星画像で読めない幅は推定）' : '';
  // 確かめの写真が 0 枚の艦級は「確かめた」と書かない（写真はどれも形を読むのに使った）
  const checked = verify.length
    ? `${read}写真 ${verify.length} 枚（${lic.join('・')}）と重ねて確かめた${short}`
    : `${lv ? '上部構造の形' : '側面の一部の形'}は写真 ${shapeFrom.size} 枚（${lic.join('・')}）から読んだ。形を読んだ写真のほかに重ねて確かめる写真が無く、確かめは不十分（写真での確かめはできていない）`;
  const text = `平面と幅：${from.join('・')}で測った値${estW}${plan.from ? `（${plan.from.class} から全長の比で流用）` : ''}。${checked}。確度 ${conf}`;
  const links = photos.map((r, i) => [`写真${i + 1}`, r.url]);
  return { geo: planShapeOf(plan), meta: { text, links, photos: verify.length, shape_photos: shapeFrom.size, ...(lv ? { levels: true } : {}), conf, sat: kinds.some((r) => r.kind === 'satellite') } };
}

/** 1 艦級の立体のデータを確かめ、画面に要る分だけにする。崩れていれば止める */
export function holoGeometry(s, ctx = {}) {
  const id = s?.id ?? '?';
  for (const k of ['L', 'B', 'T']) if (!num(s[k]) || s[k] <= 0 || s[k] > 500) throw new Error(`${id}：${k} が正の数でない（${s[k]}）`);
  if (typeof s.sub !== 'boolean') throw new Error(`${id}：sub が真偽でない`);
  if (!Array.isArray(s.outline) || s.outline.length < 3 || !s.outline.every(isPt)) throw new Error(`${id}：外形（outline）が 3 点以上の座標の並びでない`);
  const xs = s.outline.map((p) => p[0]);
  const span = Math.max(...xs) - Math.min(...xs);
  if (Math.abs(span - s.L) > s.L * 0.15) throw new Error(`${id}：外形の長さ ${span.toFixed(1)} m が全長 ${s.L} m と合わない`);
  for (const k of ['holes', 'lines']) {
    if (!Array.isArray(s[k])) throw new Error(`${id}：${k} が並びでない`);
    for (const r of s[k]) if (!Array.isArray(r) || r.length < 2 || !r.every(isPt)) throw new Error(`${id}：${k} に座標の並びでないものがある`);
  }
  if (!Array.isArray(s.est) || !s.est.every((e) => HOLO_EST.has(e))) throw new Error(`${id}：est に決まりの外の語がある`);
  if (!HOLO_METHODS.has(s.method)) throw new Error(`${id}：描き方 ${s.method} が分からない`);
  const geo = { L: s.L, B: s.B, T: s.T, sub: s.sub, outline: s.outline, holes: s.holes, lines: s.lines };
  if (s.plan !== undefined) {
    geo.plan = holoPlan(s.plan, s, ctx).geo;
  }
  return geo;
}

// ---- 部品（装備の形、profiles/parts/<id>.json）と配置（profiles/fit/<艦級>.json）----
/** 1 艦級の三角形の上限（スマホで重くならないように） */
export const HOLO_MAX_TRIS = 60000;
/** 部品 1 つの大きさの上限（m） */
export const PART_MAX_SIZE = 40;
/** 並び（grid）で置ける数の上限 */
export const FIT_MAX_GRID = 256;
/** 1 艦級の配置の行の数の上限 */
export const FIT_MAX_MOUNTS = 200;
/** 1 艦級に置く部品の三角形の合計の上限（船体・上部構造と合わせて HOLO_MAX_TRIS に収まるように） */
export const FIT_MAX_PART_TRIS = 30000;
/** 部品 1 つの三角形の上限（.glb の組み立てでも同じ部品を何度も置くので、部品 1 つを軽く保つ） */
export const PART_MAX_TRIS = 2000;
/** 部品の形 1 つの点の並び（poly・ring・prof・pts）の点の数の上限 */
export const PART_MAX_POINTS = 64;
const PART_ID = /^(?:[A-Z]{2}-eq-[A-Za-z0-9._-]+|gen-[a-z0-9-]+)$/;
const PART_KEYS = new Set(['id', 'sources', 'dims', 'shapes', 'conf', 'note', 'borrowed_from', 'placeholder']);
const FIT_KEYS = new Set(['class', 'length_m', 'sources', 'mounts', 'note']);
const MOUNT_KEYS = new Set(['part', 'at', 'grid', 'y', 'yaw', 'tilt', 'mirror', 'clear', 'src', 'conf', 'note']);
const MOUNT_SHAPE = ['part', 'at', 'grid', 'y', 'yaw', 'tilt', 'mirror', 'clear'];
const DIM_KEYS = new Set(['what', 'v', 'bbox', 'src', 'conf', 'note']);
// 形の種類ごとの鍵（req は必須、opt は任意）。値は確かめの関数。表に無い鍵は止める
const v3 = (v) => Array.isArray(v) && v.length === 3 && v.every(num);
const pos = (v) => num(v) && v > 0 && v <= 1000;
const nonneg = (v) => num(v) && v >= 0 && v <= 1000;
const pts = (d, min) => (v) => Array.isArray(v) && v.length >= min && v.length <= PART_MAX_POINTS && v.every((q) => Array.isArray(q) && q.length === d && q.every((x) => num(x) && Math.abs(x) <= 1000));
const pair = (v) => Array.isArray(v) && v.length === 2 && v.every(num) && v[0] < v[1];
const SHAPE_SPEC = {
  box: { req: { at: v3, size: (v) => v3(v) && v.every(pos) }, opt: { yaw: num } },
  frustum: { req: { at: v3, r0: nonneg, h: pos }, opt: { r1: nonneg, n: pos, axis: (v) => v === 'x' || v === 'y' || v === 'z' }, also: (s) => (s.r0 > 0 || (s.r1 ?? s.r0) > 0 ? '' : '半径が両方 0') },
  lathe: { req: { at: v3, prof: (v) => pts(2, 2)(v) && v.every((q) => q[0] >= 0) }, opt: { n: pos }, also: (s) => (s.prof.some((q) => q[0] > 0) ? '' : '半径がすべて 0') },
  extrude: { req: { poly: pts(2, 3), z: pair }, opt: { at: v3, taper: (v) => num(v) && v >= 0 && v <= 0.95 }, also: (s) => (selfCross(s.poly) ? '側面の形（poly）が自分と交わる' : '') },
  prism: { req: { ring: pts(2, 3), y: pair }, opt: { at: v3, top: (v) => num(v) && v >= 0 && v <= 3 }, also: (s) => (selfCross(s.ring) ? '上から見た形（ring）が自分と交わる' : '') },
  tube: { req: { a: v3, b: v3, r: pos }, opt: { r1: nonneg, n: pos }, also: (s) => (Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1], s.a[2] - s.b[2]) > 1e-6 ? '' : '両端（a・b）が同じ点') },
  panel: { req: { at: v3, size: (v) => Array.isArray(v) && v.length === 2 && v.every(pos) }, opt: { normal: (v) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).every((k) => k === 'az' || k === 'el') && Object.values(v).every(num), t: pos } },
  wire: { req: { pts: pts(3, 2) }, opt: { closed: (v) => typeof v === 'boolean' } },
};
const satTerms = (src, fail) => { for (const r of src.values()) if (r.kind === 'satellite' && !r.terms.includes('保存・公開しない')) fail(`衛星画像の出典 ${r.id} の扱い（terms）に「画像は保存・公開しない」が無い`); };
const allNums = (v) => (typeof v === 'number' ? Number.isFinite(v) && Math.abs(v) <= 1000 : Array.isArray(v) ? v.every(allNums) : v && typeof v === 'object' ? Object.values(v).every(allNums) : typeof v === 'boolean');

/**
 * 部品 1 つを確かめる。返り値：geo（画面に送る形だけ）・meta（確度と、借りた形・単純な形の印）・src（出典の表）
 * ctx.equipmentIds：data/equipment.json の ID（装備の部品は装備に有ること。装備でない物は gen- で始める）
 */
export function holoPart(p, ctx = {}) {
  const id = p?.id ?? '?';
  const fail = (m) => { throw new Error(`部品 ${id}：${m}`); };
  if (!p || typeof p !== 'object' || Array.isArray(p)) fail('オブジェクトでない');
  if (typeof p.id !== 'string' || !PART_ID.test(p.id)) fail('ID が装備の ID（<国>-eq-…）でも gen-… でもない');
  if (!p.id.startsWith('gen-') && ctx.equipmentIds && !ctx.equipmentIds.has(p.id)) fail('装備（data/equipment.json）に無く、gen- でも始まらない');
  const uk = unknownKey(p, PART_KEYS); if (uk) fail(`未知の鍵 ${uk}`);
  const src = readSources(p.sources, fail, ctx);
  satTerms(src, fail);
  if (!PLAN_CONF.has(p.conf)) fail('確度（conf）が A・B・C でない');
  if (p.note !== undefined && typeof p.note !== 'string') fail('note が文字でない');
  if (p.placeholder !== undefined && typeof p.placeholder !== 'boolean') fail('placeholder が真偽でない');
  if (p.borrowed_from !== undefined && (typeof p.borrowed_from !== 'string' || !p.borrowed_from)) fail('borrowed_from が文字でない');
  // 寸法の根拠
  if (!Array.isArray(p.dims) || !p.dims.length) fail('寸法の根拠（dims）が無い');
  p.dims.forEach((d, i) => {
    const w = `dims[${i}]`;
    if (!d || typeof d.what !== 'string' || !d.what) fail(`${w} に何の寸法か（what）が無い`);
    const dk = unknownKey(d, DIM_KEYS); if (dk) fail(`${w} に未知の鍵 ${dk}`);
    if (d.bbox !== undefined && (!['x', 'y', 'z'].includes(d.bbox) || !num(d.v))) fail(`${w} の bbox は x・y・z（部品の囲みのその向きの大きさが v と合うことを確かめる）で、v は数`);
    if (!allNums(d.v) || typeof d.v === 'boolean') fail(`${w} の値（v）が数でない`);
    if (!Array.isArray(d.src) || !d.src.length || !d.src.every((x) => src.has(x))) fail(`${w} の src が出典を指さない`);
    if (!PLAN_CONF.has(d.conf)) fail(`${w} の確度（conf）が A・B・C でない`);
    if (d.note !== undefined && typeof d.note !== 'string') fail(`${w} の note が文字でない`);
  });
  // 形
  if (!Array.isArray(p.shapes) || !p.shapes.length) fail('形（shapes）が無い');
  p.shapes.forEach((sh, i) => {
    if (!sh || !PART_KINDS.has(sh.kind)) fail(`shapes[${i}] の形の種類（${sh?.kind}）が分からない`);
    const spec = SHAPE_SPEC[sh.kind], w = `shapes[${i}]（${sh.kind}）`;
    for (const k of Object.keys(sh)) if (k !== 'kind' && !spec.req[k] && !spec.opt[k]) fail(`${w} に未知の鍵 ${k}`);
    for (const [k, ok] of Object.entries(spec.req)) if (sh[k] === undefined || !ok(sh[k])) fail(`${w} の ${k} が無いか、決まりの形・数でない`);
    for (const [k, ok] of Object.entries(spec.opt)) if (sh[k] !== undefined && !ok(sh[k])) fail(`${w} の ${k} が決まりの形・数でない`);
    const why = spec.also ? spec.also(sh) : ''; if (why) fail(`${w}：${why}`);
  });
  let g;
  try { g = partGeometry(p); } catch (e) { fail(`形が組めない（${e.message}）`); }
  if (![...g.pos, ...g.wires].every(Number.isFinite) || !(g.pos.length + g.wires.length)) fail('形が組めない（座標が数でない。形に要る値が欠けている）');
  // 面（三角形）の無い部品は .glb（Blender の組み立て）に入らない。線は面に添える物として使う
  if (!g.pos.length) fail('面（三角形）が無い（線 wire だけの部品は .glb に入らない。薄い板か細い筒で面を持たせる）');
  if (g.pos.length / 9 > PART_MAX_TRIS) fail(`三角形が ${g.pos.length / 9} 枚で、部品 1 つの上限 ${PART_MAX_TRIS} 枚を超える`);
  const size = Math.max(...g.bbox[1].map((v, k) => v - g.bbox[0][k]), ...g.bbox.flat().map(Math.abs));
  if (size > PART_MAX_SIZE) fail(`大きさ（${size.toFixed(1)} m）が ${PART_MAX_SIZE} m を超える`);
  // 寸法の根拠のうち、部品の囲みの大きさに当たる物（bbox）は形と突き合わせる（根拠の数と形が食い違わないように）
  p.dims.forEach((d, i) => {
    if (d.bbox === undefined) return;
    const k = 'xyz'.indexOf(d.bbox), got = g.bbox[1][k] - g.bbox[0][k];
    if (Math.abs(got - d.v) > 0.05) fail(`dims[${i}]（${d.what}）の値 ${d.v} が、形の囲みの ${d.bbox} の大きさ ${got.toFixed(2)} と合わない`);
  });
  return { geo: { shapes: p.shapes }, meta: { conf: p.conf, guess: Boolean(p.placeholder || p.borrowed_from) }, src, tris: g.pos.length / 9 };
}

/** profiles/parts/ の部品をすべて読んで確かめる（ファイルの名前は ID と同じ） */
export function loadParts(root, ctx = {}) {
  const dir = join(root, 'profiles/parts'), out = new Map();
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const p = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    if (`${p?.id}.json` !== f) throw new Error(`部品のファイル ${f} の名前が ID（${p?.id}）と違う`);
    out.set(p.id, holoPart(p, ctx));
  }
  return out;
}

/**
 * 1 艦級の配置を確かめる。parts は loadParts の表。
 * 返り値：geo（画面に送る位置だけ）・parts（使う部品の形）・meta（画面の出典の行）
 */
export function holoFit(fit, s, parts, ctx = {}) {
  const id = s?.id ?? '?';
  const fail = (m) => { throw new Error(`${id}：配置（fit）：${m}`); };
  if (!fit || typeof fit !== 'object' || Array.isArray(fit)) fail('オブジェクトでない');
  const uk = unknownKey(fit, FIT_KEYS); if (uk) fail(`未知の鍵 ${uk}`);
  if (fit.class !== id) fail(`class（${fit.class}）が艦級と違う`);
  const Lm = fit.length_m;
  if (!num(Lm) || Lm <= 0 || Math.abs(Lm - s.L) > s.L * 0.05) fail(`length_m（${Lm}）が全長 ${s.L} m から 5% を超えて離れる`);
  const src = readSources(fit.sources, fail, ctx);
  satTerms(src, fail);
  if (fit.note !== undefined && typeof fit.note !== 'string') fail('note が文字でない');
  if (!Array.isArray(fit.mounts) || !fit.mounts.length) fail('mounts が無い');
  if (fit.mounts.length > FIT_MAX_MOUNTS) fail(`mounts が ${fit.mounts.length} 行で、${FIT_MAX_MOUNTS} 行を超える`);
  let tris = 0; const seen = new Set();
  const zmax = s.B / 2 + 0.5, used = new Map(), confs = [];
  const inShip = (x, z) => num(x) && num(z) && x >= 0 && x <= Lm && Math.abs(z) <= zmax;
  const okY = (y) => y === null || (num(y) && y > -20 && y < 100);
  fit.mounts.forEach((m, i) => {
    const w = `mounts[${i}]`;
    if (!m || typeof m !== 'object') fail(`${w} がオブジェクトでない`);
    const k = unknownKey(m, MOUNT_KEYS); if (k) fail(`${w} に未知の鍵 ${k}`);
    if (typeof m.part !== 'string' || !parts.has(m.part)) fail(`${w} の部品 ${m.part} が profiles/parts に無い`);
    if ((m.at === undefined) === (m.grid === undefined)) fail(`${w} は位置（at）か並び（grid）のどちらか一方を書く`);
    if (m.at !== undefined) {
      if (!Array.isArray(m.at) || m.at.length !== 3 || !inShip(m.at[0], m.at[2]) || !okY(m.at[1])) fail(`${w} の位置（at）が [艦尾からの m（0〜${Lm}）, 高さか null, z（±${zmax} まで）] でない`);
      if (m.y !== undefined) fail(`${w} の y は並び（grid）のときだけ書く`);
      if (m.mirror !== undefined && typeof m.mirror !== 'boolean') fail(`${w} の mirror が真偽でない`);
    } else {
      const g = m.grid, pair = (v) => Array.isArray(v) && v.length === 2 && num(v[0]) && num(v[1]) && v[0] <= v[1];
      const n = g && Array.isArray(g.n) && g.n.length === 2 && g.n.every((v) => Number.isInteger(v) && v >= 1) ? g.n[0] * g.n[1] : 0;
      if (!g || unknownKey(g, new Set(['x', 'z', 'n'])) || !pair(g.x) || !pair(g.z) || !n || n > FIT_MAX_GRID || !inShip(g.x[0], g.z[0]) || !inShip(g.x[1], g.z[1])) fail(`${w} の並び（grid）が {x: [小, 大], z: [小, 大], n: [前後の数, 左右の数]}（船体の内、${FIT_MAX_GRID} 個まで）でない`);
      if (m.y === undefined || !okY(m.y)) fail(`${w} の並び（grid）に高さ（y。数か null）が無い`);
      if (m.mirror !== undefined) fail(`${w} の mirror は位置（at）のときだけ書く`);
      if (m.tilt !== undefined) fail(`${w} の tilt は位置（at）のときだけ書く`);
    }
    if (m.tilt !== undefined && (!num(m.tilt) || m.tilt < 0 || m.tilt > 60)) fail(`${w} の傾き（tilt）が 0〜60 の数（度）でない`);
    if (m.yaw !== undefined && (!num(m.yaw) || Math.abs(m.yaw) > 360)) fail(`${w} の向き（yaw）が数（度）でない`);
    if (m.clear !== undefined && typeof m.clear !== 'boolean') fail(`${w} の clear が真偽でない`);
    const key = JSON.stringify([m.part, m.at ?? m.grid, m.y ?? null, m.yaw ?? 0, m.tilt ?? 0]);
    if (seen.has(key)) fail(`${w} が前の行と同じ部品・同じ位置（重ねて置いている）`);
    seen.add(key);
    tris += parts.get(m.part).tris * (m.grid ? m.grid.n[0] * m.grid.n[1] : m.mirror && m.at[2] !== 0 ? 2 : 1);
    if (!Array.isArray(m.src) || !m.src.length || !m.src.every((x) => src.has(x))) fail(`${w} の src が出典を指さない`);
    if (!PLAN_CONF.has(m.conf)) fail(`${w} の確度（conf）が A・B・C でない`);
    if (m.note !== undefined && typeof m.note !== 'string') fail(`${w} の note が文字でない`);
    used.set(m.part, parts.get(m.part)); confs.push(m.conf, parts.get(m.part).meta.conf);
  });
  if (tris > FIT_MAX_PART_TRIS) fail(`置く部品の三角形の合計が ${tris} 枚で、${FIT_MAX_PART_TRIS} 枚を超える`);
  // 画面の出典の行：置いた種類の数・推定の形の数・測った元・確度
  const all = [...src.values()]; for (const p of used.values()) all.push(...p.src.values());
  const from = [];
  if (all.some((r) => r.kind === 'satellite')) from.push(`衛星画像（${PLAN_SAT_CREDIT}）`);
  const photos = [...new Map(all.filter((r) => r.kind === 'photo').map((r) => [`${r.url}|${r.name}`, r])).values()];
  if (photos.length) from.push(`写真 ${photos.length} 枚（${[...new Set(photos.map((r) => r.license))].join('・')}）`);
  if (all.some((r) => r.kind === 'drawing')) from.push('側面図');
  if (!from.length) from.push('運営の推定');
  const order = ['A', 'B', 'C'];
  const lo = order[Math.min(...confs.map((c) => order.indexOf(c)))], hi = order[Math.max(...confs.map((c) => order.indexOf(c)))];
  const conf = lo === hi ? lo : `${lo}〜${hi}`;
  const guess = [...used.values()].filter((p) => p.meta.guess).length;
  const text = `装備の形：${used.size} 種。大きさと位置は${from.join('・')}から測った推定${guess ? `（うち ${guess} 種は資料が少なく、似た装備から借りた形か単純な形）` : ''}。確度 ${conf}`;
  const links = [...new Set(photos.map((r) => r.url))].map((u, i) => [`写真${i + 1}`, u]);
  return {
    geo: { length_m: Lm, mounts: fit.mounts.map((m) => pick(m, MOUNT_SHAPE)) },
    parts: Object.fromEntries([...used].map(([k, p]) => [k, p.geo])),
    meta: { text, links, kinds: used.size, guess, conf },
  };
}

let threeCache;
/** 描く道具（three.js）を node で読む（組み立ての確かめに使う） */
export function nodeThree(root) {
  if (!threeCache) { const c = {}; c.globalThis = c; c.self = c; vm.createContext(c); vm.runInContext(threeBundle(root).buf.toString('utf8'), c); threeCache = c.THREE; }
  return threeCache;
}
/**
 * 配置のある艦級の立体を、画面と同じ組み立てで実際に組んで確かめる：置けない部品（真下に面が無いなど）が無いこと・
 * 座標が数であること・三角形が上限までであること。THREE は three.js（nodeThree）、geo は画面に送る立体のデータ
 */
export function holoFitBuild(THREE, geo, id = '?') {
  const fail = (m) => { throw new Error(`${id}：配置（fit）：${m}`); };
  let b;
  try { b = buildShape(THREE, geo); } catch (e) { fail(`立体が組めない（${e.message}）`); }
  if (b.partErrors.length) fail(`置けない部品がある（${b.partErrors[0]}）`);
  let tris = 0, bad = false;
  b.G.traverse((o) => {
    const p = o.geometry?.attributes?.position;
    if (o.isMesh && !o.isLineSegments2 && p) { tris += (o.geometry.index ? o.geometry.index.count : p.count) / 3; if (o.userData.part) for (let i = 0; i < p.array.length; i++) if (!Number.isFinite(p.array[i])) { bad = true; break; } }
  });
  if (bad || !b.parts.every((q) => q.bbox.flat().every(Number.isFinite))) fail('部品の座標に数でないものがある');
  if (tris > HOLO_MAX_TRIS) fail(`三角形が ${tris} 枚で、${HOLO_MAX_TRIS} 枚を超える`);
  return { tris, parts: b.parts.length };
}

// ---- 精密にした艦級：確かめの点と、壁に貼る板 ----
/** 精密にした艦級で、確かめの点（checks の keypoints）が形の面から離れてよい距離（m） */
export const PLAN_POINT_TOL = 0.5;
/** 点が profile の上と見なす距離（m）。profiles/tools/holo_fit.py の PROFILE_TOL と同じ値 */
export const PLAN_PROFILE_TOL = 0.3;
/** 壁に貼る板の表が、壁の面から離れてよい範囲（m）。これより近いと壁に埋まり、遠いと浮く */
export const WALL_PANEL_GAP = [0.02, 0.35];
/** 平面が精密か（船体の型か、上部構造の段を書いている） */
export const planDetailed = (plan) => Boolean(plan && (plan.hull?.form || (plan.blocks ?? []).some((b) => b.levels)));
/** 壁に貼る板の部品か（形が板と線だけで、板が 1 枚以上）。台や支柱を持つ部品（回るアンテナなど）は当たらない */
export const wallPanelPart = (def) => Boolean(def && Array.isArray(def.shapes) && def.shapes.some((s) => s.kind === 'panel') && def.shapes.every((s) => s.kind === 'panel' || s.kind === 'wire'));

/** 点（at の x・高さ）が、平面のブロックの profile（写真から読んだ側面の形）の中か縁の近くにあるか、段（levels）のブロックの x の範囲と段の高さの範囲（PLAN_PROFILE_TOL まで外を含む）の中にあるか。段の高さは実際の高さなので、その中の点にも y_scale を掛けない。holo_fit.py の on_profile と同じ決まり */
function onProfile(plan, at) {
  for (const b of plan.blocks ?? []) {
    if (b.levels) {
      const ys = b.levels.map((l) => l.y);
      if (at[0] >= b.x[0] - PLAN_PROFILE_TOL && at[0] <= b.x[1] + PLAN_PROFILE_TOL && at[1] >= Math.min(...ys) - PLAN_PROFILE_TOL && at[1] <= Math.max(...ys) + PLAN_PROFILE_TOL) return true;
    }
    const P = b.profile; if (!P) continue;
    let inside = false, d = Infinity;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [x0, y0] = P[j], [x1, y1] = P[i];
      if ((y0 > at[1]) !== (y1 > at[1]) && at[0] < x0 + ((x1 - x0) * (at[1] - y0)) / (y1 - y0)) inside = !inside;
      const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((at[0] - x0) * dx + (at[1] - y0) * dy) / (dx * dx + dy * dy || 1)));
      d = Math.min(d, Math.hypot(at[0] - x0 - dx * t, at[1] - y0 - dy * t));
    }
    if (inside || d <= PLAN_PROFILE_TOL) return true;
  }
  return false;
}

/** 点 p と三角形 a・b・c の一番近い距離の 2 乗（Ericson『Real-Time Collision Detection』5.1.5 の場合分け） */
export function triDist2(p, a, b, c) {
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const d2 = (q) => { const e = sub(p, q); return dot(e, e); };
  const mix = (o, u, s, v, t) => [o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t, o[2] + u[2] * s + v[2] * t];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), e1 = dot(ac, ap);
  if (d1 <= 0 && e1 <= 0) return d2(a);
  const bp = sub(p, b), d3 = dot(ab, bp), e3 = dot(ac, bp);
  if (d3 >= 0 && e3 <= d3) return d2(b);
  const vc = d1 * e3 - d3 * e1;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return d2(mix(a, ab, d1 / (d1 - d3), ac, 0));
  const cp = sub(p, c), d5 = dot(ab, cp), e5 = dot(ac, cp);
  if (e5 >= 0 && d5 <= e5) return d2(c);
  const vb = d5 * e1 - d1 * e5;
  if (vb <= 0 && e1 >= 0 && e5 <= 0) return d2(mix(a, ab, 0, ac, e1 / (e1 - e5)));
  const va = d3 * e5 - d5 * e3;
  if (va <= 0 && e3 - d3 >= 0 && d5 - e5 >= 0) { const w = (e3 - d3) / (e3 - d3 + (d5 - e5)); return d2(mix(b, sub(c, b), w, ac, 0)); }
  const den = va + vb + vc;
  if (!(Math.abs(den) > 1e-18)) return Math.min(d2(a), d2(b), d2(c)); // つぶれた三角形
  return d2(mix(a, ab, vb / den, ac, vc / den));
}

/** 組んだ立体の面（船体・上部構造・側面図の柱）を、立体の座標の三角形の並びにする。部品・大きさの物差しの車・開口の印の板（壁の 0.05 m 外に貼る暗い板）・線は面に数えない */
function surfaceTris(THREE, b) {
  b.G.updateMatrixWorld(true);
  const T = [], v = new THREE.Vector3();
  b.G.traverse((o) => {
    if (!o.isMesh || o.isLineSegments2 || o.userData.noSlice || o.userData.part) return;
    const g = o.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i += 3) {
      const t = [];
      for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(o.matrixWorld); t.push([v.x, v.y, v.z]); }
      T.push(t);
    }
  });
  return T;
}

/**
 * 確かめの点（checks の keypoints）が、形の面からどれだけ離れているか（m）。
 * 形は画面と同じに組む（配置があれば部品も置く。部品の胴の囲みでは側面図の柱を作らないので、柱の有無が変わる）。
 * 部品そのものは面に数えない（点は船体と上部構造の角・縁に取る）。
 * 点の高さは、写真の向きを解くとき（holo_fit.py）と同じに直す：側面図の点は y_scale を掛け、profile の上の点と段のブロックの範囲の中の点はそのまま。
 * geo は立体のデータ（plan を含む。配置があれば fit・parts も）、plan は checks を持つ平面。返り値：[{photo, what, at, gap}]
 */
export function planPointGaps(THREE, geo, plan) {
  const b = buildShape(THREE, geo);
  const T = surfaceTris(THREE, b), Lm = plan.length_m, ysc = planYScale(plan), out = [];
  for (const ck of plan.checks ?? []) {
    for (const kp of ck.keypoints ?? []) {
      const q = [b.xa + (kp.at[0] * (b.xb - b.xa)) / Lm, onProfile(plan, kp.at) ? kp.at[1] : kp.at[1] * ysc, kp.at[2]];
      let m = Infinity; for (const t of T) { const d = triDist2(q, t[0], t[1], t[2]); if (d < m) m = d; }
      out.push({ photo: ck.photo, what: kp.what, at: kp.at, gap: Math.sqrt(m) });
    }
  }
  disposeHolo(b);
  return out;
}

/**
 * 精密にした艦級（船体の型か段を書いた平面）の確かめの点が、形の面の上（PLAN_POINT_TOL まで）にあることを確かめる。
 * 点が形に無い所（手すりの上・アンテナの桁の先・舷の途中）を指していると、写真の向きは解けても、形のどこを写真と比べているのかが
 * 分からなくなる。前の作り（側面図の押し出し）のままの艦級は、形が粗く点が離れるので見ない（精密にするときに点も読み直す）
 */
export function holoPlanBuild(THREE, geo, plan, id = '?') {
  if (!planDetailed(plan) || !(plan.checks ?? []).length) return { points: 0, max: 0 };
  const gaps = planPointGaps(THREE, geo, plan);
  const bad = gaps.filter((g) => !(g.gap <= PLAN_POINT_TOL)).sort((p, q) => q.gap - p.gap)[0];
  if (bad) throw new Error(`${id}：平面（plan）：確かめの点「${bad.what}」（写真 ${bad.photo}）が形の面から ${bad.gap.toFixed(2)} m 離れている（${PLAN_POINT_TOL} m まで。点は形の角か縁に取り、at を読み直す）`);
  return { points: gaps.length, max: Math.max(0, ...gaps.map((g) => g.gap)) };
}

/**
 * 壁に貼る板（板と線だけの部品。レーダーの面など）が、壁の面のすぐ外にあることを確かめる：
 * 置かれた板の表の真ん中と 4 隅（縁から少し内）から壁へ当てて、WALL_PANEL_GAP の間で当たること。
 * 壁から浮いた板・壁に埋まった板・壁と向きの違う板・壁の縁からはみ出した板・形の内側に内向きに置いた板を止める。高さは配置に書く（落とす先が壁の途中になるので）。
 * geo は画面に送る立体のデータ（fit・parts を含む）。返り値：確かめた板の数。
 * 見つけた問題を止めずに全部集める版は holoWallPanelProblems（道具 holo_fit.py check の警告が使う。式も閾値もこの確かめと同じ）
 */
export function holoWallPanels(THREE, geo, id = '?') {
  const r = holoWallPanelProblems(THREE, geo);
  if (r.problems.length) throw new Error(`${id}：配置（fit）：${r.problems[0]}`);
  return r.n;
}

/**
 * holoWallPanels の確かめを、最初の問題で止めずに最後まで行い、問題の文（「${id}：配置（fit）：」の後ろの部分）を全部返す。
 * 返り値：{n: 確かめた板の数（問題のある板も数える）, problems: [文…]}。1 枚の板につき、表の点の問題は最初の 1 点だけ
 */
export function holoWallPanelProblems(THREE, geo) {
  const problems = [], fail = (m) => problems.push(m);
  const mounts = (geo.fit?.mounts ?? []).filter((m) => wallPanelPart(geo.parts?.[m.part]));
  if (!mounts.length) return { n: 0, problems };
  const placeable = mounts.filter((m) => {
    const ok = m.at && m.at[1] !== null;
    if (!ok) fail(`壁に貼る板（${m.part}）は位置（at）に高さを書く（並び・高さ null では置かない）`);
    return ok;
  });
  if (problems.length) return { n: 0, problems }; // 高さの無い板があると、置く先が決まらず後の確かめに進めない
  const b = buildShape(THREE, geo);
  if (b.partErrors.length) { disposeHolo(b); fail(`置けない部品がある（${b.partErrors[0]}）`); return { n: 0, problems }; }
  b.G.updateMatrixWorld(true);
  const walls = []; b.G.traverse((o) => { if (o.isMesh && !o.isLineSegments2 && !o.userData.noSlice && !o.userData.part) walls.push(o); });
  const Lf = geo.fit.length_m || geo.plan?.length_m || (b.xb - b.xa), X = (x) => b.xa + (x * (b.xb - b.xa)) / Lf;
  const ray = new THREE.Raycaster(), V3 = (a, i) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
  let n = 0;
  for (const m of placeable) {
    // 板を 1 枚ずつ置いて見る。実際に置かれた頂点から確かめ、配置の数から点を作り直さない。
    // 板の表の真ん中（形の at）も一緒に置いて、表と裏を見分ける（長さ 0 の線として置く）
    for (const sh of geo.parts[m.part].shapes.filter((s) => s.kind === 'panel')) {
      for (const pl of placeParts([m], { [m.part]: { shapes: [sh, { kind: 'wire', pts: [sh.at, sh.at] }] } }, { X })) {
        const V = []; for (let i = 0; i < pl.pos.length; i += 3) { const v = V3(pl.pos, i); if (!V.some((q) => q.distanceTo(v) < 1e-6)) V.push(v); }
        const where = `${m.part}（艦尾から ${m.at[0]} m・高さ ${m.at[1]} m・z ${+pl.at[2].toFixed(2)}）`;
        n++;
        if (V.length !== 8) { fail(`壁に貼る板 ${where} の角が 8 つでない（大きさか厚さが 0）`); continue; }
        // 板の法線：一番広い三角形の法線（板は厚さの向きがいちばん薄い）。表は、板の中心から見て表の真ん中の側
        let nrm = null, area = 0;
        for (let i = 0; i < pl.pos.length; i += 9) { const a = V3(pl.pos, i), c = V3(pl.pos, i + 3).sub(a).cross(V3(pl.pos, i + 6).sub(a)); if (c.length() > area) { area = c.length(); nrm = c.normalize(); } }
        const ctr = V.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / 8);
        if (nrm.dot(V3(pl.wires, 0).sub(ctr)) < 0) nrm.negate();
        const front = V.slice().sort((p, q) => q.dot(nrm) - p.dot(nrm)).slice(0, 4), mid = front.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(0.25);
        for (const p of [mid, ...front.map((v) => mid.clone().lerp(v, 0.96))]) {
          ray.set(p.clone().addScaledVector(nrm, 1), nrm.clone().negate());
          const hit = ray.intersectObjects(walls, false)[0], gap = hit ? hit.distance - 1 : Infinity;
          if (!(gap > WALL_PANEL_GAP[0] && gap < WALL_PANEL_GAP[1])) { fail(`壁に貼る板 ${where} の表の点が、壁の面から ${Number.isFinite(gap) ? gap.toFixed(2) : '∞'} m（${WALL_PANEL_GAP[0]}〜${WALL_PANEL_GAP[1]} m の間に置く。浮き・埋まり・向きの違い・壁の縁からのはみ出しを見る）`); break; }
        }
        // 板は形の外にあること（壁までの距離が合っていても）：表の真ん中から表の向きへ進んで、形の面を奇数回くぐるなら、板は形の中にある（壁の内側に、内向きに置いている）。
        // 形の面は両面に当たるので、上の「壁までの距離」だけでは、壁の裏のすぐ内側に置いた内向きの板を見分けられない
        ray.set(mid.clone().addScaledVector(nrm, 1e-3), nrm);
        if (ray.intersectObjects(walls, false).length % 2) fail(`壁に貼る板 ${where} が形の内側にある（表が内を向いている。向き（yaw）と位置を見る）`);
      }
    }
  }
  disposeHolo(b);
  return { n, problems };
}

/**
 * 艦級の .glb（profiles/glb/<艦級>.glb）と横の JSON を確かめ、公開の出力に置く物と一覧の行を返す（崩れていれば止める）。
 * s は立体のデータ（id・L・B・T）。出典は「最後にその形を決めた材料 1 つ」を艦級全体と部分ごとに src（出典の id）で指し、確度 conf（A・B・C）を持つ
 */
export function holoGlb(buf, side, s, ctx = {}) {
  const id = s?.id ?? '?';
  const fail = (m) => { throw new Error(`${id}：.glb：${m}`); };
  if (!side || typeof side !== 'object' || Array.isArray(side)) fail('横の JSON がオブジェクトでない');
  const uk = unknownKey(side, GLB_KEYS); if (uk) fail(`横の JSON に未知の鍵 ${uk}`);
  if (side.class !== id) fail(`class（${side.class}）が艦級と違う`);
  if (buf.length > GLB_MAX_BYTES) fail(`${buf.length} バイトで、上限 ${GLB_MAX_BYTES} バイトを超える`);
  let st;
  try { st = glbStats(buf); } catch (e) { fail(e.message); }
  if (st.tris > HOLO_MAX_TRIS) fail(`三角形が ${st.tris} 枚で、${HOLO_MAX_TRIS} 枚を超える`);
  const len = st.max[0] - st.min[0], beam = st.max[2] - st.min[2];
  if (Math.abs(len - s.L) > s.L * GLB_SIZE_TOL) fail(`全長 ${len.toFixed(1)} m（x の幅）が、データの全長 ${s.L} m から ${GLB_SIZE_TOL * 100}% を超えて離れる（x は艦尾からの m、艦首が +）`);
  // 潜水艦と横帆の帆船は、全幅を艇体・船体（船体の部分）の幅で見る（下で、部分を確かめた後に見る）。ほかの水上艦と、艇体の幅で見ない潜水艦は、.glb 全体の幅で見る
  const rig = GLB_SQUARE_RIG.has(id);
  const subHull = rig || (s.sub === true && !GLB_SUB_BEAM_LEGACY.has(id));
  if (!subHull && Math.abs(beam - s.B) > s.B * GLB_SIZE_TOL) fail(`全幅 ${beam.toFixed(1)} m（z の幅）が、データの全幅 ${s.B} m から ${GLB_SIZE_TOL * 100}% を超えて離れる（z は右舷が +）`);
  if (Math.abs(st.min[0]) > s.L * 0.01) fail(`艦尾の端が x = ${st.min[0].toFixed(2)} m で、0（艦尾）から全長の 1% を超えて離れる`);
  if (st.min[1] >= 0 || st.max[1] <= 0 || st.min[1] < -(s.T * 1.3 + 0.5)) fail(`高さ y が ${st.min[1].toFixed(1)}〜${st.max[1].toFixed(1)} m で、水線 0・喫水 ${s.T} m の範囲（下は喫水の 1.3 倍＋0.5 m まで）と合わない（船体の下の端は水線より下。y は水線 0 の高さ）`);
  const src = readSources(side.sources, fail, ctx);
  satTerms(src, fail);
  const used = new Set();
  const meta = (o, where) => {
    if (typeof o.src !== 'string' || !src.has(o.src)) fail(`${where} の src が出典の id（1 つ）でない（最後にその形を決めた材料 1 つを書く）`);
    if (!PLAN_CONF.has(o.conf)) fail(`${where} の確度（conf）が A・B・C でない`);
    if (o.note !== undefined && typeof o.note !== 'string') fail(`${where} の note が文字でない`);
    used.add(o.src);
  };
  meta(side, '艦級全体');
  if (side.note !== undefined && typeof side.note !== 'string') fail('note が文字でない');
  if (!Array.isArray(side.parts) || !side.parts.length) fail('parts（船体・上部構造・装備ごとの出典と確度）が無い');
  const byName = new Map(st.nodes.map((n) => [n.name, n]));
  if (byName.size !== st.nodes.length) fail('節の名前が重なる');
  const partNodes = new Set();
  side.parts.forEach((p, i) => {
    const w = `parts[${i}]`;
    if (!p || typeof p !== 'object' || Array.isArray(p)) fail(`${w} がオブジェクトでない`);
    const k = unknownKey(p, GLB_PART_KEYS); if (k) fail(`${w} に未知の鍵 ${k}`);
    if (!Object.hasOwn(GLB_KINDS, p.kind)) fail(`${w}.kind（${p.kind}）が ${Object.keys(GLB_KINDS).join('・')} に無い`);
    if (typeof p.name !== 'string' || !p.name) fail(`${w}.name が無い`);
    if (typeof p.node !== 'string' || !byName.has(p.node)) fail(`${w}.node（${p.node}）が .glb の節の名前に無い`);
    if (partNodes.has(p.node)) fail(`${w}.node（${p.node}）が 2 度ある`);
    partNodes.add(p.node);
    meta(p, w);
  });
  if (!side.parts.some((p) => p.kind === 'hull')) fail('船体（kind: hull）の部分が無い');
  // 面のある節は、どれかの部分（自分か祖先）に入る。部分の中に別の部分は入れ子にしない
  const inPart = (n) => { for (let c = n; c; c = c.parent ? byName.get(c.parent) : null) if (partNodes.has(c.name)) return c.name; return null; };
  for (const n of st.nodes) {
    if (partNodes.has(n.name) && n.parent && inPart(byName.get(n.parent))) fail(`部分の節 ${n.name} が、ほかの部分の節（${inPart(byName.get(n.parent))}）の中にある`);
    if (n.tris > 0 && !inPart(n)) fail(`面のある節 ${n.name} が、どの部分（parts）にも入らない（出典・確度が結べない）`);
  }
  if (subHull) {
    // 艇体の幅：船体の部分（kind: hull）の節とその子孫だけの z の幅。潜舵・横舵・司令塔は船体の部分に入れない（入れると艇体の幅が広がって止まる）
    const hr = glbRange(st, side.parts.filter((p) => p.kind === 'hull').map((p) => p.node));
    if (!hr.min) fail('船体（kind: hull）の部分に面が無い（潜水艦と横帆の帆船は、全幅を船体の部分で見る）');
    const hb = hr.max[2] - hr.min[2];
    if (Math.abs(hb - s.B) > s.B * GLB_SIZE_TOL) fail(`艇体の幅 ${hb.toFixed(1)} m（船体の部分の z の幅）が、データの全幅 ${s.B} m から ${GLB_SIZE_TOL * 100}% を超えて離れる（潜水艦と横帆の帆船は艇体・船体の幅で見る。潜舵・横舵・帆の桁は船体の部分に入れず、装備の部分にする）`);
    const span = rig ? GLB_YARD_SPAN_MAX : GLB_SUB_SPAN_MAX;
    if (beam > s.B * span) fail(`全体の幅 ${beam.toFixed(1)} m（${rig ? '帆の桁' : '潜舵・横舵'}を含む z の幅）が、データの全幅 ${s.B} m の ${span} 倍を超える`);
  }
  for (const r of src.keys()) if (!used.has(r)) fail(`出典 ${r} が、艦級全体にも部分にも使われていない`);
  // 画面の出典の行：最後に形を決めた材料 1 つと、部分ごとの確度。C は推定、B は一部推定
  const label = (r) => `${r.name}${r.license ? `（${r.license}）` : ''}`;
  const conf = side.conf;
  const perPart = side.parts.map((p) => `${p.name} ${p.conf}`).join('・');
  const text = `形は Blender で作った模型（.glb）で、最後に形を決めた材料は ${label(src.get(side.src))}。確度 ${conf}（${perPart}）`;
  const links = [...used].map((r) => src.get(r)).filter((r) => r.url).map((r) => [r.name, r.url]);
  const est = side.parts.filter((p) => p.conf === 'C').map((p) => p.name);
  const part = side.parts.filter((p) => p.conf === 'B').map((p) => p.name);
  const note = `立体は Blender で作った模型（glTF）で、${rig ? '全長と船体の幅（帆の桁を除く）' : subHull ? '全長と艇体の幅（潜舵・横舵を除く）' : '全長・全幅'}はデータの諸元と 5% 以内で合わせてあります。${est.length ? `推定の部分（確度 C）：${est.join('・')}。` : ''}${part.length ? `一部推定の部分（確度 B）：${part.join('・')}。` : ''}概略です`;
  return { tris: st.tris, meta: { text, links, conf, est, part, note } };
}

/** 艦級の .glb と横の JSON を読む。{ glb: Buffer, side } の表（艦級の ID → ）。片方だけあれば止める */
export function readGlbs(root) {
  const dir = join(root, GLB_DIR);
  const out = new Map();
  if (!existsSync(dir)) return out;
  const names = readdirSync(dir);
  for (const f of names) {
    const m = /^(.+)\.(glb|json)$/.exec(f);
    if (!m) throw new Error(`${GLB_DIR}/${f}：.glb と横の JSON のほかは置かない`);
    const e = out.get(m[1]) ?? {};
    e[m[2]] = readFileSync(join(dir, f));
    out.set(m[1], e);
  }
  for (const [id, e] of out) {
    if (!e.glb) throw new Error(`${id}：${GLB_DIR} に横の JSON だけがあり .glb が無い`);
    if (!e.json) throw new Error(`${id}：${GLB_DIR} に .glb だけがあり、出典・確度の横の JSON が無い`);
    e.side = JSON.parse(e.json.toString('utf8'));
  }
  return out;
}

/** 艦級の配置のファイル（無ければ null） */
export function readFit(root, id) {
  const f = join(root, 'profiles/fit', `${id}.json`);
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null;
}

/** 描く道具を 1 つのファイルにつなぐ（頭に three.js の利用条件の全文を置く） */
export function threeBundle(root) {
  const dir = join(root, 'node_modules/three');
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  if (pkg.version !== THREE_VERSION) throw new Error(`three の版が ${pkg.version}（${THREE_VERSION} を入れる。npm ci）`);
  const lic = readFileSync(join(dir, 'LICENSE'), 'utf8').replaceAll('*/', '* /');
  const parts = THREE_PARTS.map((p) => `// ---- three ${THREE_VERSION} ${p}\n${readFileSync(join(dir, p), 'utf8')}`);
  const buf = Buffer.from(`/*! three.js ${THREE_VERSION}（https://github.com/mrdoob/three.js）\n${lic}*/\n${parts.join('\n;\n')}\n`);
  return { path: `${VENDOR_DIR}/three.${hash8(buf)}.js`, buf };
}

/** glTF の読み込み部品を 1 つのファイルにつなぐ（three の本体の後に読む。頭に利用条件の全文） */
export function gltfBundle(root) {
  const dir = join(root, 'node_modules/three');
  const lic = readFileSync(join(dir, 'LICENSE'), 'utf8').replaceAll('*/', '* /');
  const parts = GLTF_PARTS.map((p) => `// ---- three ${THREE_VERSION} ${p}\n${readFileSync(join(dir, p), 'utf8')}`);
  const buf = Buffer.from(`/*! three.js ${THREE_VERSION} GLTFLoader（https://github.com/mrdoob/three.js）\n${lic}*/\n${parts.join('\n;\n')}\n`);
  return { path: `${VENDOR_DIR}/gltf.${hash8(buf)}.js`, buf };
}

/**
 * 公開の出力に入れる立体と一覧を組む。
 * 返り値：files（{path, buf} の配列）と index（{three, classes: 艦級の ID → {data, credit, page, page_label, license, nc, est}}）
 */
export function buildHolo(root, classIds) {
  const ships = JSON.parse(readFileSync(join(root, 'profiles/holo/ships.json'), 'utf8'));
  // 平面のデータの参照（流用の元の艦級・写真の media）を確かめる相手
  const mediaPath = join(root, 'data/media.json');
  const ctx = { classIds, mediaIds: existsSync(mediaPath) ? new Set(JSON.parse(readFileSync(mediaPath, 'utf8')).map((m) => m.id)) : null };
  // 部品（装備の形）。装備の部品は data/equipment.json に有る ID
  const eqPath = join(root, 'data/equipment.json');
  ctx.equipmentIds = existsSync(eqPath) ? new Set(JSON.parse(readFileSync(eqPath, 'utf8')).map((e) => e.id)) : null;
  const parts = loadParts(root, ctx);
  const fitDir = join(root, 'profiles/fit');
  const fitIds = new Set(existsSync(fitDir) ? readdirSync(fitDir).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')) : []);
  if (!Array.isArray(ships)) throw new Error('holo/ships.json が並びでない');
  const rows = new Map(JSON.parse(readFileSync(join(root, 'profiles/index.json'), 'utf8')).drawn.map((r) => [r.class, r]));
  const handIdx = join(root, 'profiles/holo/hand/index.json');
  const hand = new Map(existsSync(handIdx) ? JSON.parse(readFileSync(handIdx, 'utf8')).drawn.map((r) => [r.class, r]) : []);
  const files = [];
  const classes = {};
  const glbs = readGlbs(root);
  const gears = readGears(root);
  gearOwners(gears, glbs);
  const clsPath = join(root, 'data/classes.json');
  const clsRows = new Map(existsSync(clsPath) ? JSON.parse(readFileSync(clsPath, 'utf8')).map((c) => [c.id, c]) : []);
  for (const id of glbs.keys()) if (!ships.some((s) => s?.id === id)) throw new Error(`${id}：.glb がある艦級に、立体のデータ（profiles/holo/ships.json）が無い（読み込めないときに戻る形が要る）`);
  for (const s of ships) {
    const id = s?.id;
    if (typeof id !== 'string' || !/^[A-Z]{2}-cls-[A-Za-z0-9._-]+$/.test(id)) throw new Error(`立体の艦級の ID が不正（${id}）`);
    if (classes[id]) throw new Error(`${id}：立体が 2 つある`);
    if (classIds && !classIds.has(id)) throw new Error(`${id}：data/classes.json に無い艦級`);
    if (s.country !== id.slice(0, 2)) throw new Error(`${id}：country が ID と合わない`);
    const geo = holoGeometry(s, ctx);
    // 立体に使った側面図（手描き ＞ ほか）の出典
    const fromHand = s.method === 'hand' && hand.has(id);
    const row = fromHand ? hand.get(id) : rows.get(id);
    if (!row) throw new Error(`${id}：立体に使った側面図が index.json に無い`);
    if (row.method !== s.method && !(fromHand && row.method === 'hand')) throw new Error(`${id}：描き方が index.json（${row.method}）と立体（${s.method}）で違う`);
    const svg = readFileSync(join(root, fromHand ? 'profiles/holo/hand' : 'profiles/svg', `${id}.svg`), 'utf8');
    const meta = profileMeta(row, svg);
    // 配置（profiles/fit/<艦級>.json）があれば、使う部品の形と位置を足す
    let fitMeta = null;
    if (fitIds.delete(id)) {
      const f = holoFit(readFit(root, id), s, parts, ctx); geo.fit = f.geo; geo.parts = f.parts; fitMeta = f.meta;
      holoFitBuild(nodeThree(root), geo, id);
      holoWallPanels(nodeThree(root), geo, id);
    }
    // 精密にした艦級は、確かめの点が形の面の上にあることを、画面と同じ形に組んで確かめる
    if (s.plan !== undefined) holoPlanBuild(nodeThree(root), geo, s.plan, id);
    const buf = Buffer.from(JSON.stringify(geo));
    if (buf.length > HOLO_MAX_BYTES) throw new Error(`${id}：立体のデータが大きすぎる（${buf.length} バイト）`);
    const path = holoPath(id, buf);
    files.push({ path, buf });
    classes[id] = { data: path, ...meta, nc: row.source.license === 'CC-BY-NC-4.0', est: s.est };
    if (s.plan !== undefined) classes[id].plan = holoPlan(s.plan, s, ctx).meta;
    if (fitMeta) classes[id].parts = fitMeta;
    const g = glbs.get(id);
    if (g) {
      const r = holoGlb(g.glb, g.side, s, ctx);
      const gp = `${HOLO_DIR}/${id}.${hash8(g.glb)}.glb`;
      files.push({ path: gp, buf: g.glb });
      // 部分の名前と装備の対応：拡大の枠を開いたときだけ読む（一覧に入れると最初の読み込みが重い）
      const gf = gearFile(id, gears.get(id), g.side, clsRows.get(id), ctx.equipmentIds), gb = Buffer.from(JSON.stringify(gf));
      const pp = `${HOLO_DIR}/${id}.parts.${hash8(gb)}.json`;
      files.push({ path: pp, buf: gb });
      classes[id].glb = { path: gp, bytes: g.glb.length, tris: r.tris, ...r.meta, parts: pp, gear: gearNames(gf) };
    }
  }
  if (fitIds.size) throw new Error(`配置（profiles/fit）に、立体の無い艦級がある（${[...fitIds].join('・')}）`);
  const three = threeBundle(root);
  files.push(three);
  const index = { three: three.path, classes };
  if (glbs.size) { const gl = gltfBundle(root); files.push(gl); index.gltf = gl.path; }
  return { files, index };
}
