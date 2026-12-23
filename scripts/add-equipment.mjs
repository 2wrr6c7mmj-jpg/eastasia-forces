// 装備（性能まで調べた行）の束を data に取り込む。
// 使い方：node scripts/add-equipment.mjs <束>.json [<束>.json …] [--data <データの置き場>] [--dry]
// 束の形：{ "asof": "YYYY-MM-DD", "sources": [出典の行], "equipment": [装備の行], "refs": [{ name, field, classes?, designation?, equipment: [ID] }] }
// - equipment：equipment.json の行と同じ形。claim は短く書ける：`src` は文字列 1 つでよく、`conf` を省くと medium、`asof` を省くと束の asof、
//   項目の値が claim 1 つなら配列にしなくてよい。射程・探知距離の `v` は、目標の前提が無ければ数か幅だけでよい（{ value, target: null } になる）
// - refs：艦級の武装・搭載機器の claim（名前が name と同じもの。classes で艦級を絞れる）に、装備の ID を付ける
// 記号も URL も同じ出典は、すでにある行を使う。URL が同じで記号が違えば、すでにある記号に読み替える。
// 止める場合（何も書かない）：すでにある装備の ID、どこにも無い出典・装備、当たる claim の無い refs、確かめ（scripts/check.mjs）を通らないとき。
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData, checkData } from './check.mjs';
import { insertSources, rowLabel } from './add-articles.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RANGE = new Set(['range_km', 'range_nmi', 'range_m', 'detection_range_km', 'tracking_range_km']);
const LISTS = ['kind', 'variant_of', 'fire_control_radar', 'name_ja', 'names', 'name_reading'];
const FIELD = { armament: (c) => c.armament, 'sensors.radar': (c) => c.sensors?.radar, 'sensors.fire_control': (c) => c.sensors?.fire_control, 'sensors.sonar': (c) => c.sensors?.sonar, 'sensors.ew': (c) => c.sensors?.ew };
const urlKey = (u) => { try { return decodeURIComponent(u); } catch { return u; } };

/** 短く書いた claim → 決まりの形 */
export function expandClaim(c, asof, range = false) {
  let v = c.v;
  if (range && (typeof v === 'number' || (v && typeof v === 'object' && !('value' in v)))) v = { value: v, target: null };
  else if (range && v && typeof v === 'object' && !('target' in v)) v = { ...v, target: null };
  const { v: _v, src, conf, asof: a, role, qualifier, note, ...rest } = c;
  return { v, ...(role ? { role } : {}), ...(qualifier ? { qualifier } : {}), ...rest, src: [src].flat(), conf: conf ?? 'medium', asof: a ?? asof, ...(note ? { note } : {}) };
}
export function expandRow(row, asof) {
  const { id, country, service, perf, note, ...rest } = row;
  const out = { id, country: country ?? id.slice(0, 2), service: service ?? 'navy' };
  for (const k of LISTS) if (rest[k] !== undefined) { out[k] = [rest[k]].flat().map((c) => expandClaim(c, asof)); delete rest[k]; }
  Object.assign(out, rest); // 知らない項目は残して、確かめ（スキーマ）で弾く
  if (perf && Object.keys(perf).length) out.perf = Object.fromEntries(Object.entries(perf).map(([k, cs]) => [k, [cs].flat().map((c) => expandClaim(c, asof, RANGE.has(k)))]));
  if (note) out.note = note;
  return out;
}

/** 束を data に足した新しい data を作る（書かない）。stops があれば取り込まない */
export function mergeEquipment(data, bundles, options = {}) {
  const stops = [];
  const notes = [];
  const byUrl = new Map(data.sources.filter((s) => s.url).map((s) => [urlKey(s.url), s.id]));
  const srcIds = new Map(data.sources.map((s) => [s.id, s]));
  const added = [];
  const rows = [];
  const refs = [];
  for (const b of bundles) {
    const alias = new Map();
    for (const s of b.sources ?? []) {
      const have = s.url ? byUrl.get(urlKey(s.url)) : undefined;
      if (have) { if (have !== s.id) alias.set(s.id, have); continue; }
      if (srcIds.has(s.id)) { stops.push(`出典の記号が同じで URL が違う：${s.id}`); continue; }
      srcIds.set(s.id, s); if (s.url) byUrl.set(urlKey(s.url), s.id); added.push(s);
    }
    for (const r of b.equipment ?? []) {
      const e = expandRow(r, b.asof);
      for (const cs of [...LISTS.map((k) => e[k] ?? []), ...Object.values(e.perf ?? {})]) for (const c of cs) {
        c.src = [...new Set(c.src.map((x) => alias.get(x) ?? x))];
        for (const x of c.src) if (!srcIds.has(x)) stops.push(`どこにも無い出典の記号：${x}（${e.id}）`);
      }
      rows.push(e);
    }
    refs.push(...(b.refs ?? []));
  }
  const ids = new Set(data.equipment.map((e) => e.id));
  for (const e of rows) { if (ids.has(e.id)) stops.push(`装備の ID が重なる：${e.id}`); ids.add(e.id); }
  const classes = structuredClone(data.classes);
  let linked = 0;
  for (const r of refs) {
    for (const id of r.equipment) if (!ids.has(id)) stops.push(`装備の表に無い ID：${id}（refs「${r.name}」）`);
    let n = 0;
    for (const c of classes) {
      if (r.classes && !r.classes.includes(c.id)) continue;
      for (const cl of FIELD[r.field]?.(c) ?? []) {
        if (cl.v.name !== r.name || (r.designation !== undefined && cl.v.designation !== r.designation)) continue;
        cl.equipment = [...new Set([...(cl.equipment ?? []), ...r.equipment])]; n += 1;
      }
    }
    if (!n) stops.push(`refs に当たる claim が無い：${r.field}「${r.name}」${r.classes ? r.classes.join('・') : ''}`);
    linked += n;
  }
  const used = new Set(rows.flatMap((e) => [...LISTS.map((k) => e[k] ?? []), ...Object.values(e.perf ?? {})].flat().flatMap((c) => c.src)));
  const useSources = added.filter((s) => used.has(s.id) || (notes.push(`使っていない出典は取り込まない：${s.id}`), false));
  if (stops.length) return { stops: [...new Set(stops)], notes };
  const next = { ...data, classes, equipment: [...data.equipment, ...rows], sources: insertSources(data.sources, useSources, new Set(classes.map((c) => c.country))) };
  const { errors } = checkData(next, options.files ?? {}, { publish: options.publish ?? true, today: options.today });
  if (errors.length) return { stops: errors.map((e) => `確かめを通らない：${e.file}${e.path}${rowLabel(next, e)} ${e.message}`), notes };
  return { stops, notes, data: next, counts: { equipment: rows.length, sources: useSources.length, claims: linked } };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry');
  const at = args.indexOf('--data');
  const dir = at >= 0 ? resolve(args[at + 1]) : join(ROOT, 'data');
  const paths = args.filter((a, i) => !a.startsWith('--') && (at < 0 || i !== at + 1));
  if (!paths.length) { console.error('使い方：node scripts/add-equipment.mjs <束>.json [<束>.json …] [--data <データの置き場>] [--dry]'); process.exit(2); }
  const { data, files, errors } = loadData(dir);
  if (errors.length) { for (const e of errors) console.error(`誤り ${e.file}${e.path}：${e.message}`); process.exit(1); }
  const r = mergeEquipment(data, paths.map((p) => JSON.parse(readFileSync(p, 'utf8'))), { files, publish: basename(dir) === 'data' });
  for (const n of r.notes) console.log(n);
  if (r.stops.length) { for (const s of r.stops) console.error(`止めた：${s}`); console.error(`取り込まなかった（${r.stops.length} 件。data は変えていない）`); process.exit(1); }
  if (!dry) for (const k of ['classes', 'equipment', 'sources']) writeFileSync(join(dir, `${k}.json`), `${JSON.stringify(r.data[k], null, 2)}\n`);
  console.log(`${dry ? '確かめだけ（書いていない）' : '取り込んだ'}：装備 ${r.counts.equipment} 件、出典 ${r.counts.sources} 件、艦級の claim ${r.counts.claims} 件に結んだ`);
}
