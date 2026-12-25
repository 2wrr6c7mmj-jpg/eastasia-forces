// 読み込んだデータから、画面で引く索引を作る。
import { firstValue, setSourceTitles } from './claims.js';
import { classLabel, shipLabel, eqLabel } from './names.js';
import { COUNTRY_CODES, DEFAULT_COUNTRY } from './labels.js';

/** 読み込むファイル（data/ からの道筋） */
export const DATA_FILES = {
  classes: 'classes.json',
  ships: 'ships.json',
  equipment: 'equipment.json',
  aircraft: 'aircraft.json',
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
export function eachClaim(node, fn) {
  if (Array.isArray(node)) {
    for (const x of node) eachClaim(x, fn);
  } else if (node && typeof node === 'object') {
    if ('v' in node && Array.isArray(node.src)) fn(node);
    else for (const k of Object.keys(node)) eachClaim(node[k], fn);
  }
}

const acKey = (n) => String(n ?? '').normalize('NFKC').replace(/\s/g, '').toLowerCase();
/** 搭載機の名前と艦級の国 → その国の機種の ID（同じ名か、末尾に「系」の付いた名だけ。無ければ null） */
export const acIdOf = (db, name, country = DEFAULT_COUNTRY) => db.acByName?.get(`${country}|${acKey(name)}`) ?? db.acByName?.get(`${country}|${acKey(name).replace(/系$/, '')}`) ?? null;
/** 航空機の名（漢字の名・型式・派生の名）→ 機種の ID（`国|名`）。同じ名が 2 機種にあれば先の行 */
export function acNames(aircraft) {
  const m = new Map();
  for (const a of aircraft) {
    for (const n of [...a.name_ja.map((c) => c.v), ...a.names.filter((c) => ['designation', 'variant'].includes(c.v.kind)).map((c) => c.v.name)]) {
      const k = `${a.country}|${acKey(n)}`;
      if (!m.has(k)) m.set(k, a.id);
    }
  }
  return m;
}
/** 艦級の搭載機の値のうち、名前（「／」で並ぶ名のどれか）がその機種に当たる物 */
export const airClaims = (db, cls, id) => (cls?.aircraft ?? []).filter((x) => airIds(db, x.v?.name, cls.country).includes(id));
/** 搭載機の行の名 → 機種の ID の並び（名前の全体（「Ka-27／28 系」）で引き、無ければ「／」ごと） */
export function airIds(db, name, country) {
  const all = acIdOf(db, name, country);
  return all ? [all] : String(name ?? '').split('／').map((n) => acIdOf(db, n, country)).filter(Boolean);
}
/** 甲板に並べた機種（{ ac, of }。js/deck3d.js）が指す搭載機の値：of（行の名）があればその行、無ければ名前が機種に当たる行 */
export const airRows = (db, cls, d) => (d.of ? (cls?.aircraft ?? []).filter((x) => x.v?.name === d.of) : airClaims(db, cls, d.ac));

export function buildDb(raw) {
  const db = { ...raw };
  db.aircraft = raw.aircraft ?? [];
  db.byId = new Map();
  for (const k of ['classes', 'ships', 'equipment', 'units', 'places', 'aircraft']) for (const r of db[k]) db.byId.set(r.id, r);
  db.acByName = acNames(db.aircraft); // 艦級の搭載機の名前から機種の頁へ飛ぶのに使う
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

  // 取り込めた写真の一覧（写真の ID → img/ の道筋）。無ければどの写真も「読み込めません」
  db.imgFiles = new Map(Object.entries(raw.imgFiles ?? {}));
  // 艦級の側面図の一覧（艦級の ID → 図）。無ければ側面図を出さない
  db.profiles = new Map(Object.entries(raw.profiles ?? {}));
  // 艦級の立体の一覧（艦級の ID → データ・出典）と描く道具の道筋。立体のある艦級は側面図の代わりに立体を出す
  db.holo = new Map(Object.entries(raw.holo?.classes ?? {}));
  db.holoThree = raw.holo?.three ?? null;
  db.holoGltf = raw.holo?.gltf ?? null;
  db.mediaFor = new Map();
  for (const m of raw.media) for (const d of m.depicts) push(db.mediaFor, d, m);

  // 装備 → 長い頁に載せる国（載せている艦級の国。どの艦級にも載らなければ、派生・組む砲の相手の国、
  // それも無ければ装備の国。「国と範囲」に無い国の装備は中国）
  const usedIn = (e) => new Set((db.eqUsedBy.get(e.id) ?? []).map((u) => u.cls.country));
  db.eqCountries = new Map();
  for (const e of raw.equipment) {
    let cs = usedIn(e);
    if (!cs.size) {
      const rel = [...(e.variant_of ?? []), ...(e.fire_control_radar ?? [])].map((x) => db.byId.get(x.v))
        .concat(db.eqVariants.get(e.id) ?? [], db.eqFcUsers.get(e.id) ?? []).filter(Boolean);
      cs = new Set(rel.flatMap((x) => [...usedIn(x)]));
    }
    if (!cs.size) cs.add(COUNTRY_CODES.includes(e.country) ? e.country : DEFAULT_COUNTRY);
    db.eqCountries.set(e.id, cs);
  }

  // 出典 → その出典を使う行の ID
  db.srcUses = new Map();
  for (const k of ['classes', 'ships', 'equipment', 'units', 'places', 'aircraft']) {
    for (const r of db[k]) {
      eachClaim(r, (c) => {
        for (const s of c.src) {
          if (!db.srcUses.has(s)) db.srcUses.set(s, new Set());
          db.srcUses.get(s).add(r.id);
        }
      });
    }
  }
  // 艦級の解説（艦級の ID → 節の並び）。国ごとのファイルを、その国の長い頁を開くときに読んで足す（addArticles）
  db.articles = new Map();
  db.articlesLoaded = new Set();
  // 解説が使う出典の一覧（国 → 出典の記号。公開の出力の articles.json）。解説を読む前から、出典を載せる国が分かる
  const articleSrc = new Map();
  for (const [country, ids] of Object.entries(raw.articleIndex ?? {})) {
    if (!COUNTRY_CODES.includes(country) || !Array.isArray(ids)) continue;
    for (const s of ids) push(articleSrc, s, country);
  }
  // 出典 → 巻末に載せる国（使う行の国と、解説で使う国。装備は載せる国、「国と範囲」に無い国の行と、どの行も使わない出典は中国）
  db.srcCountries = new Map();
  for (const s of raw.sources) {
    const cs = new Set(articleSrc.get(s.id) ?? []);
    for (const id of db.srcUses.get(s.id) ?? []) {
      if (/-eq-/.test(id)) for (const c of db.eqCountries.get(id) ?? []) cs.add(c);
      else cs.add(rowCountry(db.byId.get(id)));
    }
    if (!cs.size) cs.add(DEFAULT_COUNTRY);
    db.srcCountries.set(s.id, cs);
  }
  return db;
}

/** 装備の節を開く国：country の頁に載っていればそのまま。無ければ作った国の頁、それも無ければ載せる国の 1 つ目 */
export function eqHome(db, id, country) {
  const cs = db.eqCountries.get(id);
  if (!cs || cs.has(country)) return country;
  const made = id.slice(0, 2);
  return cs.has(made) ? made : [...cs][0];
}

/**
 * 装備の解説（data/articles/equipment.json）を、装備を載せる国（eqCountries）の解説に合わせる：
 * { 国: { 艦級の ID: [節] } } ＋ { 装備の ID: [節] } → { 国: { 艦級・装備の ID: [節] } }（公開の出力の articles/<国>.json の中身）
 */
export function withEquipmentArticles(db, articlesByCountry, eqArticles) {
  const out = Object.fromEntries(Object.entries(articlesByCountry ?? {}).map(([c, a]) => [c, { ...a }]));
  for (const [id, secs] of Object.entries(eqArticles ?? {})) for (const c of db.eqCountries.get(id) ?? []) if (out[c]) out[c][id] = secs;
  return out;
}

/** 解説が使う出典の一覧：{ 国: { 艦級の ID: [節] } } → { 国: [出典の記号] }（公開の出力の articles.json の形） */
export function articleSources(articlesByCountry) {
  const out = {};
  for (const [country, a] of Object.entries(articlesByCountry ?? {})) {
    const ids = new Set();
    for (const secs of Object.values(a ?? {})) for (const c of Array.isArray(secs) ? secs : []) for (const s of c?.src ?? []) ids.add(s);
    out[country] = [...ids].sort();
  }
  return out;
}

/**
 * 国の解説（data/articles/<国>.json の中身）を db に足す。崩れた中身（配列でない・節に本文が無い）は捨てる。
 * 出典を使う行（srcUses）と載せる国（srcCountries）にも数える
 */
export function addArticles(db, country, articles) {
  db.articlesLoaded.add(country);
  if (!articles || typeof articles !== 'object' || Array.isArray(articles)) return db;
  let added = false;
  for (const [id, secs] of Object.entries(articles)) {
    const row = db.byId.get(id);
    const here = /-(cls|ac)-/.test(id) ? row?.country === country : /-eq-/.test(id) && db.eqCountries.get(id)?.has(country);
    if (!row || !here || !Array.isArray(secs)) continue;
    const ok = secs.filter((c) => c && typeof c.v === 'string' && c.v && typeof c.role === 'string' && Array.isArray(c.src));
    if (!ok.length) continue;
    db.articles.set(id, ok);
    added = true;
    for (const c of ok) for (const s of c.src) {
      if (!db.srcUses.has(s)) db.srcUses.set(s, new Set());
      db.srcUses.get(s).add(id);
      if (db.srcCountries.has(s)) db.srcCountries.get(s).add(country);
    }
  }
  if (added) db._scope?.delete(country);
  return db;
}

/** 航空機の解説（data/articles/aircraft.json）を足す。国の長い頁の解説を読んだ印（articlesLoaded）は付けない */
export function addAircraftArticles(db, articles) {
  const had = new Set(db.articlesLoaded);
  for (const country of new Set((db.aircraft ?? []).map((a) => a.country))) {
    addArticles(db, country, Object.fromEntries(Object.entries(articles ?? {}).filter(([id]) => /-ac-/.test(id) && db.byId.get(id)?.country === country)));
  }
  db.articlesLoaded = had;
  return db;
}

/** 行の国（「国と範囲」に無い国の行は中国。遼寧を起工したウクライナの造船所など） */
export const rowCountry = (r) => (COUNTRY_CODES.includes(r?.country) ? r.country : DEFAULT_COUNTRY);

/** 国の長い頁に載せるもの：艦級・装備・出典（それぞれ data の並び） */
export function countryScope(db, country) {
  db._scope ??= new Map();
  if (!db._scope.has(country)) {
    db._scope.set(country, {
      classes: db.classes.filter((c) => c.country === country),
      ships: db.ships.filter((s) => s.country === country),
      equipment: db.equipment.filter((e) => db.eqCountries.get(e.id)?.has(country)),
      sources: db.sources.filter((s) => db.srcCountries.get(s.id)?.has(country)),
    });
  }
  return db._scope.get(country);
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

/** 個艦のいまの艦番号（接頭辞を含む） */
export function shipHull(s) {
  const hs = s.hull_numbers ?? [];
  const cur = hs.filter((c) => c.to === undefined);
  const c = cur[cur.length - 1] ?? hs[hs.length - 1];
  return c ? `${c.prefix ?? ''}${c.v}` : '';
}

/** 行の名（link の文字。README の「名前の出し方」） */
export function nameOf(db, id) {
  const r = db.byId.get(id);
  if (!r) return db.sourceById.get(id)?.id ?? id;
  if (/-ship-/.test(id)) return shipLabel(db, r);
  if (/-cls-/.test(id)) return classLabel(r);
  if (/-eq-/.test(id)) return eqLabel(r);
  if (/-ac-/.test(id)) return acLabel(r);
  return firstValue(r.name_ja) ?? id;
}

/**
 * 機種の名：統合幕僚監部の発表の呼び名を頭に置き、中国の名は括弧に入れる（艦級の「レンハイ級（055型）」と同じ形）。
 * 「J-15戦闘機（殲-15）」、発表に出ない機種は型式で「J-20（殲-20）」。見出しの名が英字の型式の機種は、統幕の呼び名かその名だけ
 */
export function acLabel(a) {
  const ja = firstValue(a.name_ja) ?? '';
  const jso = firstValue(a.name_jso);
  const des = a.names?.find((c) => c.v.kind === 'designation')?.v.name;
  if (/^[A-Za-z]/.test(ja) || (!jso && (!des || des === ja))) return jso ?? ja;
  return a.country === 'CN' ? `${jso ?? des}（${ja}）` : jso ?? `${des} ${ja}`;
}
