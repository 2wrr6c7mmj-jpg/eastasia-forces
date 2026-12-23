// 航空機の立体（profiles/aircraft/<機種>.glb と横の JSON）を確かめ、公開の出力と一覧（holo.json の classes）に足す。
// - 形は profiles/aircraft/input/<機種>.json（読んだ数）から profiles/tools/aircraft/build_aircraft.py で組む
// - 座標は艦級の .glb と同じ向き：x は機尾の端が 0 で機首が +、y は地面 0 からの高さ（脚を出した姿）、z は右翼が +
// - 全長・全幅・全高は、data/aircraft.json の値のどれかと 5% 以内
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { glbStats } from './glb.mjs';
import { GLB_MAX_BYTES, GLB_SIZE_TOL, HOLO_DIR } from './holo.mjs';

export const AIRCRAFT_DIR = 'profiles/aircraft';
/** 1 機種の三角形の数の上限 */
export const AIRCRAFT_MAX_TRIS = 60000;
const CONF = new Set(['A', 'B', 'C']);

/** 1 機種を確かめ、一覧の glb の欄を返す（崩れていれば止める）。row は data/aircraft.json の行 */
export function aircraftGlb(buf, side, row) {
  const id = row?.id ?? '?';
  const fail = (m) => { throw new Error(`${id}：航空機の立体：${m}`); };
  if (side?.aircraft !== id) fail(`横の JSON の aircraft（${side?.aircraft}）が機種と違う`);
  if (buf.length > GLB_MAX_BYTES) fail(`${buf.length} バイトで、上限 ${GLB_MAX_BYTES} バイトを超える`);
  let st;
  try { st = glbStats(buf); } catch (e) { fail(e.message); }
  if (st.tris > AIRCRAFT_MAX_TRIS) fail(`三角形が ${st.tris} 枚で、${AIRCRAFT_MAX_TRIS} 枚を超える`);
  const dims = [['全長', 'length_m', st.max[0] - st.min[0]], ['全幅', 'span_m', st.max[2] - st.min[2]], ['全高', 'height_m', st.max[1]]];
  for (const [ja, key, got] of dims) {
    const vals = (row.specs?.[key] ?? []).map((c) => c.v).filter((v) => typeof v === 'number');
    if (!vals.length) fail(`${ja}（${key}）の数がデータに無い`);
    if (!vals.some((v) => Math.abs(got - v) <= v * GLB_SIZE_TOL)) fail(`${ja} ${got.toFixed(2)} m が、データの ${vals.join('・')} m のどれからも ${GLB_SIZE_TOL * 100}% を超えて離れる`);
  }
  if (Math.abs(st.min[0]) > 0.2) fail(`機尾の端が x = ${st.min[0].toFixed(2)} m で、0 から離れる`);
  if (Math.abs(st.min[1]) > 0.1) fail(`下の端（車輪）が y = ${st.min[1].toFixed(2)} m で、地面 0 に付いていない`);
  if (Math.abs(st.min[2] + st.max[2]) > 0.1) fail('左右の幅がそろわない');
  const src = new Map((side.sources ?? []).map((s) => [s.id, s]));
  const used = new Set();
  const meta = (o, where) => {
    if (!src.has(o.src)) fail(`${where} の src（${o.src}）が sources に無い`);
    if (!CONF.has(o.conf)) fail(`${where} の確度（conf）が A・B・C でない`);
    used.add(o.src);
  };
  meta(side, '全体');
  for (const s of src.values()) if (!s.name || !/^https?:\/\/\S+$/.test(s.url ?? '')) fail(`出典 ${s.id} に name と url が無い`);
  const parts = side.parts ?? [];
  const roots = st.nodes.filter((n) => n.parent === null).map((n) => n.name);
  for (const r of roots) if (!parts.some((p) => p.node === r)) fail(`節 ${r} に出典・確度（parts）が無い`);
  for (const p of parts) {
    if (!roots.includes(p.node)) fail(`parts の node（${p.node}）が .glb の一番上の節に無い`);
    if (!p.name) fail(`parts の ${p.node} に name が無い`);
    meta(p, p.name);
  }
  for (const s of src.keys()) if (!used.has(s)) fail(`使われていない出典：${s}`);
  const main = src.get(side.src);
  const est = parts.filter((p) => p.conf === 'C').map((p) => p.name);
  const mid = parts.filter((p) => p.conf === 'B').map((p) => p.name);
  const others = [...used].filter((u) => u !== side.src).map((u) => src.get(u).name);
  return {
    tris: st.tris,
    text: `最後に形を決めた材料は ${main.name}${main.license ? `（${main.license}）` : ''}。確度 ${side.conf}（${parts.map((p) => `${p.name} ${p.conf}`).join('／')}）${others.length ? `。ほかの材料：${others.join('／')}` : ''}`,
    links: [...used].map((u) => src.get(u)).filter((s) => /^https:/.test(s.url)).map((s) => [s.name, s.url]),
    conf: side.conf,
    note: `${side.note ? `${side.note}。` : ''}${est.length ? `推定の部分（確度 C）：${est.join('／')}。` : ''}${mid.length ? `一部推定の部分（確度 B）：${mid.join('／')}。` : ''}武装は付けていない姿で、概略です`,
  };
}

/** 全機種の { files, classes }（classes は holo.json の classes に足す行：data の無い行は .glb だけを読む） */
export function buildAircraft(root) {
  const dir = join(root, AIRCRAFT_DIR);
  const files = [], classes = {};
  if (!existsSync(dir)) return { files, classes };
  const rows = new Map(JSON.parse(readFileSync(join(root, 'data/aircraft.json'), 'utf8')).map((r) => [r.id, r]));
  const ids = new Set(readdirSync(dir).map((f) => /^(.+)\.(glb|json)$/.exec(f)?.[1]).filter(Boolean));
  for (const id of [...ids].sort()) {
    if (!rows.has(id)) throw new Error(`${id}：航空機の立体が data/aircraft.json に無い機種を指す`);
    for (const f of [`${id}.glb`, `${id}.json`, `input/${id}.json`]) if (!existsSync(join(dir, f))) throw new Error(`${id}：航空機の立体に ${f} が無い`);
    const buf = readFileSync(join(dir, `${id}.glb`));
    const { tris, ...meta } = aircraftGlb(buf, JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8')), rows.get(id));
    const path = `${HOLO_DIR}/${id}.${createHash('sha256').update(buf).digest('hex').slice(0, 8)}.glb`;
    files.push({ path, buf });
    classes[id] = { credit: meta.text, glb: { path, bytes: buf.length, tris, ...meta } };
  }
  return { files, classes };
}
