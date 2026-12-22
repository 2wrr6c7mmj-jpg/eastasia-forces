// 艦級・装備の解説の束を data に取り込む。
// 使い方：node scripts/add-articles.mjs <束>.json [<束>-sources.json] [--add-sections] [--data <データの置き場>] [--dry]
// --add-sections：すでに解説のある艦級・装備に節を足す（束は足す節だけ。「名前の由来」は 2 節目、ほかは末尾。同じ名の節があれば止める）
// - <束>.json：{ "<艦級か装備の ID>": [ { role, v, src, conf, asof } ] }（1 節目は「概要」）
// - <束>-sources.json：新しい出典の配列（sources.json と同じ形）。新しい出典が無ければ省く
// 取り込む先：解説は articles/<国>.json（艦級の ID の頭の国。並びは classes.json の順）と articles/equipment.json（装備。並びは equipment.json の順）、
// 出典は sources.json の同じ国のまとまり（記号の頭が国なら国、無ければ中国）の末尾。
// 止める場合（何も書かない）：艦級・装備の表に無い ID、すでに解説のある艦級、記号が同じで URL の違う出典、URL が同じで記号の違う出典、
// 束の中の重なり、どこにも無い出典の記号、取り込んだ後のデータが scripts/check.mjs を通らないとき（誤りの文に出典の記号・艦級の ID を添える）。
// 記号も URL も同じ出典がすでにあれば（先に入れた束と同じ記事）、すでにある行を使い、違う項目（note など）を知らせて進む。
// 束の解説が使っていない新しい出典は取り込まず、知らせる（使われていない出典を増やさない）。
// --dry は確かめだけで書かない。置き場の名が data なら公開データとして確かめる（scripts/check.mjs と同じ）。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData, checkData, ARTICLE_DIR, ARTICLE_EQ, ARTICLE_ORIGIN, charCount, KINDS } from './check.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** 出典の記号の国のまとまり（記号の頭が data にある国なら国、無ければ中国） */
export function sourceGroup(id, countries) {
  const m = /^([A-Z]{2})-/.exec(id);
  return m && countries.has(m[1]) && m[1] !== 'CN' ? m[1] : 'CN';
}

/** 出典を同じ国のまとまりの末尾に足した並びを返す（まとまりが無ければ全体の末尾） */
export function insertSources(sources, added, countries) {
  const out = [...sources];
  for (const s of added) {
    const g = sourceGroup(s.id, countries);
    let at = -1;
    out.forEach((x, i) => { if (sourceGroup(x.id, countries) === g) at = i; });
    out.splice(at < 0 ? out.length : at + 1, 0, s);
  }
  return out;
}

/** 誤りの行の名（出典の記号・行の ID・艦種の記号）。番号（/414/kind）だけでは束のどの行か分からないので添える */
export function rowLabel(data, e) {
  const m = /^\/(\d+)(\/|$)/.exec(e.path ?? '');
  if (!m) return '';
  const hit = Object.entries(KINDS).find(([, k]) => e.file === k.file || String(e.file).endsWith(`/${k.file}`));
  const row = hit && Array.isArray(data[hit[0]]) ? data[hit[0]][Number(m[1])] : null;
  const name = row?.id ?? row?.code;
  return name ? `（${name}）` : '';
}

/**
 * 束を data（loadData の返す形）に足した新しい data を作る。書かない。
 * @returns {{ stops: string[], notes: string[], data?: object, countries?: string[], added?: {classes: string[], sources: string[]} }}
 *   stops があれば取り込まない
 */
export function mergeBundle(data, bundle, bundleSources = [], options = {}) {
  const stops = [];
  const notes = [];
  if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) return { stops: ['束は { "<艦級 ID>": [節] } の形'], notes };
  if (!Array.isArray(bundleSources)) return { stops: ['出典の束は配列'], notes };
  const classById = new Map(data.classes.map((c) => [c.id, c]));
  const eqIds = new Set(data.equipment.map((e) => e.id));
  const fileOf = (id) => (eqIds.has(id) ? ARTICLE_EQ : classById.get(id).country);
  const addSections = options.addSections === true;
  const countries = new Set(data.classes.map((c) => c.country));
  const have = new Map(); // 艦級 → すでに解説のある国のファイル
  for (const [cc, a] of Object.entries(data.articles ?? {})) for (const id of Object.keys(a)) have.set(id, cc);

  for (const id of Object.keys(bundle)) {
    if (!classById.has(id) && !eqIds.has(id)) stops.push(`艦級の表に無い ID：${id}`);
    else if (addSections) {
      if (!have.has(id)) stops.push(`節を足す先の解説が無い：${id}`);
      else {
        const roles = new Set(data.articles[have.get(id)][id].map((c) => c.role));
        for (const c of Array.isArray(bundle[id]) ? bundle[id] : []) if (roles.has(c?.role)) stops.push(`同じ名の節がすでにある：${id}「${c.role}」`);
      }
    } else if (have.has(id)) stops.push(`すでに解説のある艦級：${id}（${ARTICLE_DIR}/${have.get(id)}.json）`);
  }

  const sourceById = new Map(data.sources.map((s) => [s.id, s]));
  const sourceByUrl = new Map(data.sources.filter((s) => s.url).map((s) => [s.url, s]));
  const newIds = new Set();
  const same = new Set(); // 記号も URL も同じ行がすでにある出典（足さない）
  const newUrls = new Map();
  for (const s of bundleSources) {
    if (!s || typeof s.id !== 'string') { stops.push('出典の束に id の無い行がある'); continue; }
    if (sourceById.has(s.id)) {
      const old = sourceById.get(s.id);
      if ((old.url ?? null) !== (s.url ?? null)) {
        stops.push(`すでにある出典の記号で URL が違う：${s.id}（すでにある行 ${old.url ?? 'URL なし'}、束 ${s.url ?? 'URL なし'}）。別の出典なら束の記号を変える`);
      } else {
        // 記号も URL も同じ：すでにある行を使う（束の行は足さない）
        const diff = [...new Set([...Object.keys(old), ...Object.keys(s)])].filter((k) => JSON.stringify(old[k]) !== JSON.stringify(s[k]));
        notes.push(`すでにある出典を使う：${s.id}${diff.length ? `（束の行と違う項目：${diff.join('・')}。すでにある行のまま）` : ''}`);
        same.add(s.id);
      }
    } else if (s.url && sourceByUrl.has(s.url)) stops.push(`同じ URL の出典がすでにある：${s.id} → ${sourceByUrl.get(s.url).id}（${s.url}）。束の解説の src を ${sourceByUrl.get(s.url).id} に直す`);
    if (newIds.has(s.id)) stops.push(`出典の束の中で記号が重なる：${s.id}`);
    if (s.url && newUrls.has(s.url)) stops.push(`出典の束の中で URL が重なる：${s.id} と ${newUrls.get(s.url)}`);
    newIds.add(s.id);
    if (s.url) newUrls.set(s.url, s.id);
  }

  const cited = new Set();
  for (const [id, secs] of Object.entries(bundle)) {
    if (!Array.isArray(secs)) { stops.push(`節の並びが配列でない：${id}`); continue; }
    for (const c of secs) for (const s of Array.isArray(c?.src) ? c.src : []) {
      cited.add(s);
      if (!sourceById.has(s) && !newIds.has(s)) stops.push(`どこにも無い出典の記号：${s}（${id}「${c.role}」）`);
    }
  }
  if (stops.length) return { stops: [...new Set(stops)], notes };

  const addSources = bundleSources.filter((s) => cited.has(s.id) && !same.has(s.id));
  for (const s of bundleSources) if (!cited.has(s.id) && !same.has(s.id)) notes.push(`束の解説が使っていない出典は取り込まない：${s.id}`);

  const articles = Object.fromEntries(Object.entries(data.articles ?? {}).map(([cc, a]) => [cc, { ...a }]));
  const touched = new Set();
  for (const [id, secs] of Object.entries(bundle)) {
    const cc = fileOf(id);
    const old = addSections ? articles[cc][id] : null;
    (articles[cc] ??= {})[id] = old
      ? [old[0], ...secs.filter((c) => c.role === ARTICLE_ORIGIN), ...old.slice(1), ...secs.filter((c) => c.role !== ARTICLE_ORIGIN)]
      : secs;
    touched.add(cc);
  }
  // 並びは classes.json（装備は equipment.json）の順
  const order = new Map([...data.classes, ...data.equipment].map((c, i) => [c.id, i]));
  for (const cc of touched) {
    articles[cc] = Object.fromEntries(Object.entries(articles[cc]).sort((a, b) => order.get(a[0]) - order.get(b[0])));
  }
  const next = { ...data, articles, sources: insertSources(data.sources, addSources, countries) };
  const { errors } = checkData(next, options.files ?? {}, { publish: options.publish ?? true, today: options.today });
  if (errors.length) {
    return { stops: errors.map((e) => `確かめを通らない：${e.file}${e.path}${rowLabel(next, e)} ${e.message}`), notes };
  }
  for (const [id, secs] of Object.entries(bundle)) notes.push(`${id}：${secs.length} 節・${secs.reduce((n, c) => n + charCount(c.v), 0)} 字`);
  return { stops: [], notes, data: next, countries: [...touched].sort(), added: { classes: Object.keys(bundle), sources: addSources.map((s) => s.id) } };
}

/** 書式：sources.json・articles/<国>.json とも 2 字下げの JSON と末尾の改行 */
const dump = (x) => `${JSON.stringify(x, null, 2)}\n`;

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let dir = join(ROOT, 'data');
  let dry = false;
  let addSections = false;
  const paths = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--dry') dry = true;
    else if (args[i] === '--add-sections') addSections = true;
    else if (args[i] === '--data' && args[i + 1]) dir = resolve(args[++i]);
    else if (args[i].startsWith('--')) { console.error(`読めない引数：${args[i]}`); process.exit(2); }
    else paths.push(args[i]);
  }
  if (paths.length < 1 || paths.length > 2) {
    console.error('使い方：node scripts/add-articles.mjs <束>.json [<束>-sources.json] [--add-sections] [--data <データの置き場>] [--dry]');
    process.exit(2);
  }
  const read = (p) => JSON.parse(readFileSync(resolve(p), 'utf8'));
  const { data, files, errors } = loadData(dir);
  if (errors.length) {
    for (const e of errors) console.error(`誤り ${e.file}${e.path}：${e.message}`);
    process.exit(1);
  }
  const r = mergeBundle(data, read(paths[0]), paths[1] ? read(paths[1]) : [], { files, publish: basename(dir) === 'data', addSections });
  for (const n of r.notes) console.log(n);
  if (r.stops.length) {
    for (const s of r.stops) console.error(`止めた：${s}`);
    console.error(`取り込まなかった（${r.stops.length} 件。data は変えていない）`);
    process.exit(1);
  }
  if (!dry) {
    for (const cc of r.countries) {
      const p = join(dir, ARTICLE_DIR, `${cc}.json`);
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, dump(r.data.articles[cc]));
    }
    if (r.added.sources.length) writeFileSync(join(dir, 'sources.json'), dump(r.data.sources));
  }
  console.log(`${dry ? '確かめだけ（書いていない）' : '取り込んだ'}：解説 ${r.added.classes.length} 件（${r.countries.join('・')}）、新しい出典 ${r.added.sources.length} 件`);
}
