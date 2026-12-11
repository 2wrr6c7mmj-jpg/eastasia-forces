// データの形（スキーマ）と参照の整合を確かめる。
// 使い方：node scripts/check.mjs [データの置き場 ...]（省略時は data と examples）
// GitHub Actions の中では誤りを ::error 注釈でも出す。
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_DIR = join(ROOT, 'schema');

// データの種類 → ファイル名とスキーマ
export const KINDS = {
  sources: { file: 'sources.json', schema: 'sources.schema.json' },
  shipTypes: { file: 'vocab/ship-types.json', schema: 'ship-types.schema.json' },
  classes: { file: 'classes.json', schema: 'classes.schema.json' },
  ships: { file: 'ships.json', schema: 'ships.schema.json' },
  units: { file: 'units.json', schema: 'units.schema.json' },
  places: { file: 'places.json', schema: 'places.schema.json' },
  events: { file: 'events.json', schema: 'events.schema.json' },
};

// ID の真ん中の語 → 種類
const ID_KIND = { cls: 'classes', ship: 'ships', unit: 'units', place: 'places', evt: 'events' };
const ROW_KINDS = ['classes', 'ships', 'units', 'places', 'events'];

let ajvCache;
function getAjv() {
  if (ajvCache) return ajvCache;
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  for (const f of readdirSync(SCHEMA_DIR).filter((n) => n.endsWith('.schema.json'))) {
    ajv.addSchema(JSON.parse(readFileSync(join(SCHEMA_DIR, f), 'utf8')));
  }
  ajvCache = ajv;
  return ajv;
}

/** データの置き場から全種類を読む。ファイルが無い種類は空の配列。 */
export function loadData(dir) {
  const data = {};
  const files = {};
  const errors = [];
  if (!existsSync(dir)) {
    errors.push({ file: dir, path: '', message: 'データの置き場が無い' });
    return { data, files, errors };
  }
  for (const [kind, { file }] of Object.entries(KINDS)) {
    let path = join(dir, file);
    // 艦種の語彙は全体で 1 つ。置き場に無ければ data/ のものを使う
    if (kind === 'shipTypes' && !existsSync(path)) path = join(ROOT, 'data', file);
    files[kind] = relative(ROOT, path) || path;
    if (!existsSync(path)) {
      data[kind] = [];
      continue;
    }
    try {
      data[kind] = JSON.parse(readFileSync(path, 'utf8'));
    } catch (e) {
      errors.push({ file: files[kind], path: '', message: `JSON として読めない：${e.message}` });
      data[kind] = [];
    }
  }
  return { data, files, errors };
}

// ---- 日付 ----

const DATE_RE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

/** 年だけ・年月だけの日付も含め、暦として正しいか */
export function isRealDate(s) {
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const [, y, mo, d] = m;
  if (mo && (+mo < 1 || +mo > 12)) return false;
  if (d) {
    const last = new Date(Date.UTC(+y, +mo, 0)).getUTCDate();
    if (+d < 1 || +d > last) return false;
  }
  return true;
}

/** 日付のいちばん早い読み（2021 → 2021-01-01）を比べられる文字列で返す */
function lowerBound(s) {
  const [y, mo = '01', d = '01'] = s.split('-');
  return `${y}-${mo}-${d}`;
}
/** 日付のいちばん遅い読み（2021 → 2021-12-31） */
function upperBound(s) {
  const [y, mo, d] = s.split('-');
  if (d) return s;
  if (mo) return `${y}-${mo}-${String(new Date(Date.UTC(+y, +mo, 0)).getUTCDate()).padStart(2, '0')}`;
  return `${y}-12-31`;
}

// ---- 走査 ----

/** 値を深さ優先でたどり、(値, JSON ポインタ) を渡す */
function walk(node, ptr, fn) {
  fn(node, ptr);
  if (Array.isArray(node)) node.forEach((x, i) => walk(x, `${ptr}/${i}`, fn));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) walk(v, `${ptr}/${k}`, fn);
  }
}

function isClaim(node) {
  return node && typeof node === 'object' && !Array.isArray(node) && 'v' in node && 'src' in node && 'conf' in node;
}

/** 全種類のデータを確かめ、誤り（errors）と注意（warnings）を返す */
export function checkData(data, files = {}) {
  const errors = [];
  const warnings = [];
  const fileOf = (kind) => files[kind] ?? KINDS[kind].file;
  const err = (kind, path, message) => errors.push({ file: fileOf(kind), path, message });
  const warn = (kind, path, message) => warnings.push({ file: fileOf(kind), path, message });

  // 1. 形（スキーマ）。形が崩れていたら参照の確かめはしない
  const ajv = getAjv();
  for (const [kind, { schema }] of Object.entries(KINDS)) {
    const validate = ajv.getSchema(schema);
    if (!validate(data[kind])) {
      for (const e of validate.errors) {
        const extra = e.params?.additionalProperty ?? e.params?.unevaluatedProperty;
        err(kind, e.instancePath, `形が違う：${e.message}${extra ? `（${extra}）` : ''}`);
      }
    }
  }
  if (errors.length) return { errors, warnings };

  // 2. 出典の記号が重ならない
  const sourceIds = new Set();
  data.sources.forEach((s, i) => {
    if (sourceIds.has(s.id)) err('sources', `/${i}/id`, `出典の記号が重なる：${s.id}`);
    sourceIds.add(s.id);
  });

  // 3. 艦種の記号が重ならない
  const typeCodes = new Set();
  data.shipTypes.forEach((t, i) => {
    if (typeCodes.has(t.code)) err('shipTypes', `/${i}/code`, `艦種の記号が重なる：${t.code}`);
    typeCodes.add(t.code);
  });

  // 4. ID が全体で重ならず、接頭辞の国が country と合う
  const ids = new Map(); // id → kind
  for (const kind of ROW_KINDS) {
    data[kind].forEach((row, i) => {
      if (ids.has(row.id)) err(kind, `/${i}/id`, `ID が重なる：${row.id}`);
      ids.set(row.id, kind);
      const prefix = row.id.split('-')[0];
      if (prefix !== row.country) err(kind, `/${i}/id`, `ID の国（${prefix}）が country（${row.country}）と違う`);
    });
  }

  const usedSources = new Set();
  const refKind = (id) => ID_KIND[id.split('-')[1]];

  for (const kind of ROW_KINDS) {
    data[kind].forEach((row, i) => {
      walk(row, `/${i}`, (node, ptr) => {
        // 5. 出典の記号が出典の表にある
        if (node && typeof node === 'object' && Array.isArray(node.src)) {
          for (const s of node.src) {
            usedSources.add(s);
            if (!sourceIds.has(s)) err(kind, `${ptr}/src`, `出典の表に無い記号：${s}`);
          }
        }
        if (isClaim(node)) {
          // 6. from ≦ to
          if (node.from && node.to && lowerBound(node.from) > upperBound(node.to)) {
            err(kind, ptr, `from（${node.from}）が to（${node.to}）より後`);
          }
          // 7. 参照（〇〇-cls- など）の先がある
          if (typeof node.v === 'string' && /^[A-Z]{2}-(cls|ship|unit|place|evt)-/.test(node.v)) {
            if (!ids.has(node.v)) err(kind, `${ptr}/v`, `参照の先が無い：${node.v}`);
          }
        }
        // 8. 暦として正しい日付（2月30日などを弾く）
        if (typeof node === 'string' && DATE_RE.test(node) && /\/(v|asof|from|to|date|date_end)$/.test(ptr)) {
          if (!isRealDate(node)) err(kind, ptr, `ありえない日付：${node}`);
        }
      });
    });
  }

  // 9. 艦種の記号が語彙にある
  data.classes.forEach((c, i) => {
    c.type.forEach((t, j) => {
      if (!typeCodes.has(t.v)) err('classes', `/${i}/type/${j}/v`, `艦種の語彙に無い記号：${t.v}`);
    });
  });

  // 10. 活動の参照の先がある
  data.events.forEach((e, i) => {
    for (const key of ['ships', 'units', 'places']) {
      (e[key] ?? []).forEach((id, j) => {
        if (!ids.has(id)) err('events', `/${i}/${key}/${j}`, `参照の先が無い：${id}`);
      });
    }
    if (e.date_end && lowerBound(e.date) > upperBound(e.date_end)) {
      err('events', `/${i}`, `date（${e.date}）が date_end（${e.date_end}）より後`);
    }
  });

  // 11. 参照の種類が合う（形で縛っているが、念のため ID の種類でも確かめる）
  const expectKind = { class: 'classes', unit: 'units', homeport: 'places', parent: 'units', garrison: 'places' };
  for (const kind of ['ships', 'units']) {
    data[kind].forEach((row, i) => {
      for (const [key, want] of Object.entries(expectKind)) {
        (row[key] ?? []).forEach((c, j) => {
          if (ids.has(c.v) && ids.get(c.v) !== want) {
            err(kind, `/${i}/${key}/${j}/v`, `参照の種類が違う：${c.v} は ${refKind(c.v)}`);
          }
        });
      }
    });
  }

  // 12. 部隊の上下関係が輪にならない
  const parents = new Map(data.units.map((u) => [u.id, (u.parent ?? []).map((p) => p.v)]));
  const state = new Map(); // 1 = たどり中, 2 = 済み
  const visit = (id, stack) => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) {
      const idx = data.units.findIndex((u) => u.id === id);
      err('units', `/${idx}/parent`, `上下関係が輪になる：${[...stack.slice(stack.indexOf(id)), id].join(' → ')}`);
      return;
    }
    state.set(id, 1);
    for (const p of parents.get(id) ?? []) if (parents.has(p)) visit(p, [...stack, id]);
    state.set(id, 2);
  };
  for (const id of parents.keys()) visit(id, []);

  // 13. 同じ国で同じ艦番号を別の艦が同時に使っていない（改番・番号の再使用は from / to で分ける）
  const hulls = new Map(); // `${country}:${番号}` → [{ ship, i, j, start, end }]
  data.ships.forEach((s, i) => {
    s.hull_numbers.forEach((h, j) => {
      const key = `${s.country}:${h.v}`;
      const start = h.from ? lowerBound(h.from) : '0000-01-01';
      const end = h.to ? lowerBound(h.to) : '9999-12-31';
      if (!hulls.has(key)) hulls.set(key, []);
      hulls.get(key).push({ ship: s.id, i, j, start, end });
    });
  });
  for (const [key, list] of hulls) {
    for (let a = 0; a < list.length; a++) {
      for (let b = a + 1; b < list.length; b++) {
        const x = list[a];
        const y = list[b];
        if (x.ship === y.ship) continue;
        if (x.start < y.end && y.start < x.end) {
          err('ships', `/${y.i}/hull_numbers/${y.j}`,
            `艦番号 ${key.split(':')[1]} を ${x.ship} と ${y.ship} が同じ時期に使っている（from / to で期間を分ける）`);
        }
      }
    }
  }

  // 注意：使われていない出典
  data.sources.forEach((s, i) => {
    if (!usedSources.has(s.id)) warn('sources', `/${i}`, `どこからも使われていない出典：${s.id}`);
  });

  return { errors, warnings };
}

/** 置き場 1 つぶんを読んで確かめる */
export function checkDir(dir) {
  const { data, files, errors: loadErrors } = loadData(dir);
  if (loadErrors.length) return { errors: loadErrors, warnings: [] };
  return checkData(data, files);
}

// ---- コマンドとして動かしたとき ----

function escapeAnnotation(s) {
  return s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ['data', 'examples'];
  const inActions = process.env.GITHUB_ACTIONS === 'true';
  let failed = false;
  for (const d of dirs) {
    const { errors, warnings } = checkDir(resolve(ROOT, d));
    for (const w of warnings) {
      console.warn(`注意 ${w.file}${w.path}：${w.message}`);
      if (inActions) console.log(`::warning file=${w.file}::${escapeAnnotation(`${w.path} ${w.message}`)}`);
    }
    for (const e of errors) {
      console.error(`誤り ${e.file}${e.path}：${e.message}`);
      if (inActions) console.log(`::error file=${e.file}::${escapeAnnotation(`${e.path} ${e.message}`)}`);
    }
    console.log(`${d}：誤り ${errors.length} 件、注意 ${warnings.length} 件`);
    if (errors.length) failed = true;
  }
  process.exit(failed ? 1 : 0);
}
