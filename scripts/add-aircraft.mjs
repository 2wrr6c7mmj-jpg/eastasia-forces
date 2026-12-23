// 航空機の束を取り込む：node scripts/add-aircraft.mjs <束の置き場> [...]
// 束の置き場：aircraft.json（行の並び）・articles.json（機種の ID → 節）・sources.json・media.json（どれも無ければ飛ばす）と、profiles/（<ID>.glb・<ID>.json・input/<ID>.json）。
// すでにある ID の行は置き換え、無い行は終わりに足す。出典は同じ記号で頁（URL）が違えば止める。同じ頁なら先の行を残す。
import { readFileSync, writeFileSync, existsSync, readdirSync, copyFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p, or) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : or);
const save = (p, v) => writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`);

/** 行を ID で足すか置き換える。same を渡すと、同じ ID で中身の違う行を止める */
export function merge(rows, add, same) {
  const at = new Map(rows.map((r, i) => [r.id, i]));
  const out = [...rows];
  for (const r of add) {
    if (!at.has(r.id)) { at.set(r.id, out.length); out.push(r); continue; }
    const old = out[at.get(r.id)];
    if (same) { if (same.some((k) => old[k] !== r[k])) throw new Error(`出典の記号 ${r.id} が、別の出典（${old.title}）に使われている：${r.title}`); } else out[at.get(r.id)] = r;
  }
  return out;
}

/** 束の出典のうち、同じ頁（URL）がすでに別の記号で入っている物を、入っている記号に読み替える表 */
export function sameSources(have, add) {
  const ids = new Set(have.map((s) => s.id)), byUrl = new Map();
  for (const s of have) if (s.url && !byUrl.has(s.url)) byUrl.set(s.url, s.id);
  return new Map(add.filter((s) => s.url && !ids.has(s.id) && byUrl.has(s.url)).map((s) => [s.id, byUrl.get(s.url)]));
}
/** 値の中の src の記号を読み替える（同じ記号が 2 つになれば 1 つにする） */
export function renameSrc(v, map) {
  if (Array.isArray(v)) return v.map((x) => renameSrc(x, map));
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'src' && Array.isArray(x) ? [...new Set(x.map((i) => map.get(i) ?? i))] : renameSrc(x, map)]));
}

export function addBundle(dir, root = ROOT) {
  const d = (f) => join(root, 'data', f);
  const have = read(d('sources.json')), srcs = read(join(dir, 'sources.json'), []);
  const same = sameSources(have, srcs);
  const planes = renameSrc(read(join(dir, 'aircraft.json'), []), same);
  save(d('sources.json'), merge(have, srcs.filter((s) => !same.has(s.id)), ['url']));
  save(d('media.json'), merge(read(d('media.json')), read(join(dir, 'media.json'), [])));
  save(d('aircraft.json'), merge(read(d('aircraft.json')), planes));
  save(d('articles/aircraft.json'), { ...read(d('articles/aircraft.json'), {}), ...renameSrc(read(join(dir, 'articles.json'), {}), same) });
  let n = 0;
  for (const sub of ['', 'input']) {
    const from = join(dir, 'profiles', sub);
    if (!existsSync(from)) continue;
    mkdirSync(join(root, 'profiles/aircraft', sub), { recursive: true });
    for (const f of readdirSync(from)) if (/^[A-Z]{2}-ac-.+\.(glb|json)$/.test(f)) { copyFileSync(join(from, f), join(root, 'profiles/aircraft', sub, f)); n++; }
  }
  return { aircraft: planes.length, files: n };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const dir of process.argv.slice(2)) console.log(dir, addBundle(resolve(dir)));
}
