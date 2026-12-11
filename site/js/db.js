// 読み込んだデータから、画面で引く索引を作る。
import { firstValue, setSourceTitles } from './claims.js';

/** 読み込むファイル（data/ からの道筋） */
export const DATA_FILES = {
  classes: 'classes.json',
  ships: 'ships.json',
  equipment: 'equipment.json',
  units: 'units.json',
  places: 'places.json',
  sources: 'sources.json',
  media: 'media.json',
  shipTypes: 'vocab/ship-types.json',
};

const push = (m, k, v) => {
  if (!m.has(k)) m.set(k, []);
  m.get(k).push(v);
};

/** claim を深さ優先でたどる */
function eachClaim(node, fn) {
  if (Array.isArray(node)) {
    for (const x of node) eachClaim(x, fn);
  } else if (node && typeof node === 'object') {
    if ('v' in node && Array.isArray(node.src)) fn(node);
    else for (const k of Object.keys(node)) eachClaim(node[k], fn);
  }
}

export function buildDb(raw) {
  const db = { ...raw };
  db.byId = new Map();
  for (const k of ['classes', 'ships', 'equipment', 'units', 'places']) for (const r of raw[k]) db.byId.set(r.id, r);
  db.sourceById = new Map(raw.sources.map((s) => [s.id, s]));
  setSourceTitles(new Map(raw.sources.map((s) => [s.id, s.title])));
  db.typeByCode = new Map(raw.shipTypes.map((t) => [t.code, t]));

  db.shipsByClass = new Map();
  db.shipsByUnit = new Map();
  db.shipsByPort = new Map();
  for (const s of raw.ships) {
    for (const v of new Set((s.class ?? []).map((c) => c.v))) push(db.shipsByClass, v, s);
    for (const v of new Set((s.unit ?? []).map((c) => c.v))) push(db.shipsByUnit, v, s);
    for (const v of new Set((s.homeport ?? []).map((c) => c.v))) push(db.shipsByPort, v, s);
  }

  db.classVariants = new Map();
  db.classesByBuilder = new Map();
  db.eqUsedBy = new Map(); // 装備 → [{ cls, field, claim }]
  for (const c of raw.classes) {
    for (const v of new Set((c.variant_of ?? []).map((x) => x.v))) push(db.classVariants, v, c);
    for (const v of new Set((c.builders ?? []).map((x) => x.v))) push(db.classesByBuilder, v, c);
    const lists = [['armament', c.armament], ...Object.entries(c.sensors ?? {}).map(([k, v]) => [`sensors.${k}`, v])];
    for (const [field, claims] of lists) {
      for (const cl of claims ?? []) for (const e of cl.equipment ?? []) push(db.eqUsedBy, e, { cls: c, field, claim: cl });
    }
  }
  db.eqVariants = new Map();
  db.eqFcUsers = new Map();
  for (const e of raw.equipment) {
    for (const v of new Set((e.variant_of ?? []).map((x) => x.v))) push(db.eqVariants, v, e);
    for (const v of new Set((e.fire_control_radar ?? []).map((x) => x.v))) push(db.eqFcUsers, v, e);
  }

  db.unitChildren = new Map();
  db.unitsByPlace = new Map();
  for (const u of raw.units) {
    for (const v of new Set((u.parent ?? []).map((x) => x.v))) push(db.unitChildren, v, u);
    for (const v of new Set((u.garrison ?? []).map((x) => x.v))) push(db.unitsByPlace, v, u);
  }
  db.placeChildren = new Map();
  for (const p of raw.places) for (const v of new Set((p.part_of ?? []).map((x) => x.v))) push(db.placeChildren, v, p);

  // 場所 → それを使う国（場所そのものの国と、母港・駐屯地・建造所として指す行の国。含む区域にも足す）
  db.placeCountries = new Map();
  const addPlace = (id, country, seen = new Set()) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    if (!db.placeCountries.has(id)) db.placeCountries.set(id, new Set());
    db.placeCountries.get(id).add(country);
    for (const x of db.byId.get(id)?.part_of ?? []) addPlace(x.v, country, seen);
  };
  for (const p of raw.places) addPlace(p.id, p.country);
  for (const s of raw.ships) for (const c of [...(s.homeport ?? []), ...(s.builder ?? [])]) addPlace(c.v, s.country);
  for (const u of raw.units) for (const c of u.garrison ?? []) addPlace(c.v, u.country);
  for (const c of raw.classes) for (const b of c.builders ?? []) addPlace(b.v, c.country);

  // 装備 → 国（作った国と、載せている艦級の国）
  db.eqCountries = new Map();
  for (const e of raw.equipment) db.eqCountries.set(e.id, new Set([e.country, ...(db.eqUsedBy.get(e.id) ?? []).map((u) => u.cls.country)]));

  // 取り込めた写真の一覧（写真の ID → img/ の道筋）。無ければどの写真も「読み込めません」
  db.imgFiles = new Map(Object.entries(raw.imgFiles ?? {}));
  db.mediaFor = new Map();
  for (const m of raw.media) for (const d of m.depicts) push(db.mediaFor, d, m);

  // 出典 → その出典を使う行の ID
  db.srcUses = new Map();
  for (const k of ['classes', 'ships', 'equipment', 'units', 'places']) {
    for (const r of raw[k]) {
      eachClaim(r, (c) => {
        for (const s of c.src) {
          if (!db.srcUses.has(s)) db.srcUses.set(s, new Set());
          db.srcUses.get(s).add(r.id);
        }
      });
    }
  }
  return db;
}

/** 下の部隊を自分を含めてすべて */
export function unitDescendants(db, id) {
  const out = new Set([id]);
  const stack = [id];
  while (stack.length) {
    for (const u of db.unitChildren.get(stack.pop()) ?? []) {
      if (!out.has(u.id)) { out.add(u.id); stack.push(u.id); }
    }
  }
  return out;
}

/** 中の場所を自分を含めてすべて */
export function placeDescendants(db, id) {
  const out = new Set([id]);
  const stack = [id];
  while (stack.length) {
    for (const p of db.placeChildren.get(stack.pop()) ?? []) {
      if (!out.has(p.id)) { out.add(p.id); stack.push(p.id); }
    }
  }
  return out;
}

/** 上の部隊を近い順に（最初の parent をたどる） */
export function unitPath(db, id) {
  const out = [];
  const seen = new Set([id]);
  let u = db.byId.get(id);
  while (u) {
    const p = firstValue(u.parent);
    if (!p || seen.has(p)) break;
    seen.add(p);
    u = db.byId.get(p);
    if (u) out.unshift(u);
  }
  return out;
}

/** 所属の値どうしが合うか（部隊のツリーの上下は割れにしない。scripts/check.mjs の unitCompatible と同じ読み方） */
export function unitCompatible(db) {
  const anc = new Map();
  const ancestors = (id) => {
    if (anc.has(id)) return anc.get(id);
    const seen = new Set();
    const stack = [id];
    while (stack.length) {
      const u = db.byId.get(stack.pop());
      for (const c of u?.parent ?? []) if (!seen.has(c.v) && c.v !== id) { seen.add(c.v); stack.push(c.v); }
    }
    anc.set(id, seen);
    return seen;
  };
  return (a, b) => a === b || ancestors(a).has(b) || ancestors(b).has(a);
}

/** 行がその国のものか（国の指定が無ければどれも当てはまる） */
export function inCountry(db, r, country) {
  if (!country) return true;
  if (/-place-/.test(r.id)) return db.placeCountries.get(r.id)?.has(country) ?? false;
  if (/-eq-/.test(r.id)) return db.eqCountries.get(r.id)?.has(country) ?? false;
  return r.country === country;
}

/** 個艦のいまの艦番号（接頭辞を含む） */
export function shipHull(s) {
  const hs = s.hull_numbers ?? [];
  const cur = hs.filter((c) => c.to === undefined);
  const c = cur[cur.length - 1] ?? hs[hs.length - 1];
  return c ? `${c.prefix ?? ''}${c.v}` : '';
}

/** いまの艦番号の claim（古い順に並ぶので終わりの claim） */
function hullClaim(s) {
  const hs = s.hull_numbers ?? [];
  const cur = hs.filter((c) => c.to === undefined);
  return cur[cur.length - 1] ?? hs[hs.length - 1];
}

/**
 * 艦番号の見せ方。接頭辞が漢字なら続けて（北救121）、英字なら空白を挟む（DDH 183）。
 * ロシアの潜水艦の K・B は慣用の形で「-」を挟む（K-550）
 */
export function hullFormat(country, c) {
  if (!c.prefix) return c.v;
  if (/^[A-Za-z]/.test(c.prefix)) return `${c.prefix}${country === 'RU' ? '-' : ' '}${c.v}`;
  return `${c.prefix}${c.v}`;
}
/** 個艦のいまの艦番号の見せ方 */
export function hullText(s) {
  const c = hullClaim(s);
  return c ? hullFormat(s.country, c) : '';
}

/** 見出しの名前の claim の位置（旧名と期間の終わった claim を除いた先頭） */
function headIndex(claims) {
  const i = (claims ?? []).findIndex((c) => c.to === undefined && c.role === undefined);
  return i < 0 ? 0 : i;
}

/**
 * 個艦の見出し（README の「名前の出し方」）。
 * DDG-101 南昌（ナンチャン）・北救121 長興島（チャンシンダオ）・093B型 長征3号（チャンジョン3ハオ）・004型 1番艦・DDH 183 いずも。
 * 読みは name_ja の同じ位置の name_ja_kana があるときだけ括弧に出す。reading が偽なら読みを付けない（link の文字）
 */
export function shipTitle(db, s, { reading = true } = {}) {
  const cls = db.byId.get(firstValue(s.class));
  let name = '';
  if (s.name_ja?.length) {
    const i = headIndex(s.name_ja);
    name = s.name_ja[i].v;
    const kana = s.name_ja_kana?.[i]?.v;
    if (reading && kana && kana !== name) name += `（${kana}）`;
  } else {
    name = firstValue(s.name_latin) ?? '';
  }
  const c = hullClaim(s);
  if (c) {
    const type = cls ? firstValue(cls.type) : undefined;
    // 艦種の記号を前に付けるのは中国だけ（README の形）。ほかの国の接頭辞の無い番号（ロシアの舷側番号など）は番号だけ
    const hull = c.prefix ? hullText(s) : s.country === 'CN' && type ? `${type}-${c.v}` : c.v;
    return [hull, name].filter(Boolean).join(' ');
  }
  // 艦番号が無い：中国は艦級の型式（093B型）を前に置く。ほかの国は艦名だけ、艦名も無ければ艦級の名と建造順
  const clsName = cls ? (s.country === 'CN' ? firstValue(cls.name_local) : firstValue(cls.name_ja) ?? firstValue(cls.name_local)) : '';
  if (name) return s.country === 'CN' && clsName ? `${clsName} ${name}` : name;
  const n = /-(\d+)$/.exec(s.id)?.[1];
  return clsName && n ? `${clsName} ${n}番艦` : s.id;
}

/** 行の短い名（link の文字） */
export function nameOf(db, id) {
  const r = db.byId.get(id);
  if (!r) return db.sourceById.get(id)?.id ?? id;
  if (/-ship-/.test(id)) return shipTitle(db, r, { reading: false }) || id;
  return firstValue(r.name_ja) ?? id;
}
