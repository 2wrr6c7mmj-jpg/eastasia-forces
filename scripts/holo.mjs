// 艦級の立体（ホログラム）を公開の出力に入れる。
// - 立体のデータ（profiles/holo/ships.json。作り方は profiles/tools/holo_data.py）を艦級ごとの小さな JSON に分け、
//   holo/<艦級>.<hash>.json に置く（画面は見えてきた節の艦級の分だけを読む）
// - 一覧（holo.json）は、艦級の ID → データの道筋・出典の文・元の頁・利用条件・推定の印と、描く道具（three.js）の道筋
// - 描く道具は npm の three（版を固定）の build/three.min.js と、使う追加の部品（examples/js）を 1 つにつないで
//   vendor/three.<hash>.js に置く。CSP は 'self' だけなので、外の CDN からは読まない
// - 出典の文は側面図と同じ形（図の左上の文字、無ければ index.json から組む）。立体に使った図の出典を出す
//   （055・054A は手描きの図 profiles/holo/hand/ から起こしたので、そちらの出典）
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { profileMeta } from './profiles.mjs';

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
/** 推定の印に使える語 */
export const HOLO_EST = new Set(['全長', '全幅', '喫水']);
/** 立体に起こした側面図の描き方 */
export const HOLO_METHODS = new Set(['hand', 'auto', 'oni', 'shipbucket']);
/** 1 艦級のデータの上限（バイト）。スマホで重くならないよう、大きすぎるデータは止める */
export const HOLO_MAX_BYTES = 40 * 1024;

const hash8 = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 8);
export const holoPath = (cls, buf) => `${HOLO_DIR}/${cls}.${hash8(buf)}.json`;

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const isPt = (p) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]) && Math.abs(p[0]) < 1000 && Math.abs(p[1]) < 1000;

/** 1 艦級の立体のデータを確かめ、画面に要る分だけにする。崩れていれば止める */
export function holoGeometry(s) {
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
  return { L: s.L, B: s.B, T: s.T, sub: s.sub, outline: s.outline, holes: s.holes, lines: s.lines };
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

/**
 * 公開の出力に入れる立体と一覧を組む。
 * 返り値：files（{path, buf} の配列）と index（{three, classes: 艦級の ID → {data, credit, page, page_label, license, nc, est}}）
 */
export function buildHolo(root, classIds) {
  const ships = JSON.parse(readFileSync(join(root, 'profiles/holo/ships.json'), 'utf8'));
  if (!Array.isArray(ships)) throw new Error('holo/ships.json が並びでない');
  const rows = new Map(JSON.parse(readFileSync(join(root, 'profiles/index.json'), 'utf8')).drawn.map((r) => [r.class, r]));
  const handIdx = join(root, 'profiles/holo/hand/index.json');
  const hand = new Map(existsSync(handIdx) ? JSON.parse(readFileSync(handIdx, 'utf8')).drawn.map((r) => [r.class, r]) : []);
  const files = [];
  const classes = {};
  for (const s of ships) {
    const id = s?.id;
    if (typeof id !== 'string' || !/^[A-Z]{2}-cls-[A-Za-z0-9._-]+$/.test(id)) throw new Error(`立体の艦級の ID が不正（${id}）`);
    if (classes[id]) throw new Error(`${id}：立体が 2 つある`);
    if (classIds && !classIds.has(id)) throw new Error(`${id}：data/classes.json に無い艦級`);
    if (s.country !== id.slice(0, 2)) throw new Error(`${id}：country が ID と合わない`);
    const geo = holoGeometry(s);
    // 立体に使った側面図（手描き ＞ ほか）の出典
    const fromHand = s.method === 'hand' && hand.has(id);
    const row = fromHand ? hand.get(id) : rows.get(id);
    if (!row) throw new Error(`${id}：立体に使った側面図が index.json に無い`);
    if (row.method !== s.method && !(fromHand && row.method === 'hand')) throw new Error(`${id}：描き方が index.json（${row.method}）と立体（${s.method}）で違う`);
    const svg = readFileSync(join(root, fromHand ? 'profiles/holo/hand' : 'profiles/svg', `${id}.svg`), 'utf8');
    const meta = profileMeta(row, svg);
    const buf = Buffer.from(JSON.stringify(geo));
    if (buf.length > HOLO_MAX_BYTES) throw new Error(`${id}：立体のデータが大きすぎる（${buf.length} バイト）`);
    const path = holoPath(id, buf);
    files.push({ path, buf });
    classes[id] = { data: path, ...meta, nc: row.source.license === 'CC-BY-NC-4.0', est: s.est };
  }
  const three = threeBundle(root);
  files.push(three);
  return { files, index: { three: three.path, classes } };
}
