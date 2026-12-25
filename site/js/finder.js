// 最初の画面（国の選択と 6 つの探し方）と、条件の札を押して絞る画面（#/find?by=…）。
// 札を押すほど条件が足され、最後は長い頁（#/book/<ID>）の節・行へ飛ぶ。
// どの画面も選んだ国（routeCountry。国を選ぶまでは中国）の分だけを出す。
import { esc, join } from './html.js';
import { hashOf, routeCountry, countryParams } from './route.js';
import { currentValues, firstValue, fmtN, confBadge } from './claims.js';
import { SITE_NAME } from './config.js';
import { COUNTRIES, DEFAULT_COUNTRY, CATEGORY_JA, countryInfo } from './labels.js';
import { gearIndex, gearList, gearEquipment, gearText, groupOfKind } from './gear.js';
import { nameOf, eqHome, unitPath, unitDescendants, placeDescendants, countryScope } from './db.js';
import { head, searchBox, sortShips, sortClasses, collator, statusesHtml, countText, matches, norm, eqText } from './parts.js';
import { bookOrder, bookHref, eqOrder } from './book.js';
import { searchAll, searchSections } from './search.js';
import { aircraftOf } from './aircraft.js';
import { classLabel, shipLabel, shipParts, hullNumberText, classParts, primaryType, hullText, eqLabel } from './names.js';

/** 探し方：[鍵, 名, 例]。例は中国のもの（ほかの国はデータから作る：pathExample） */
export const FIND_PATHS = [
  ['type', '艦種記号から', 'CV・DDG・FFG・SSN …'],
  ['class', '艦級から', 'レンハイ級・ルーヤンⅢ級 …'],
  ['eq', '装備から', 'YJ-18A・HHQ-9・346A型 …'],
  ['hull', '艦番号から', '101・535・北救121 …'],
  ['base', '基地から', '戦区 → 基地 → 艦'],
  ['unit', '部隊から', '海軍 → 戦区 → 支隊 → 艦'],
];
const PATH_JA = Object.fromEntries(FIND_PATHS.map(([k, t]) => [k, t]));

/** 国を付けた絞る画面の #（中国は国を付けない） */
const findHref = (params, country = DEFAULT_COUNTRY) => {
  const { by, ...rest } = params;
  return esc(hashOf('find', null, { by, ...countryParams(country), ...rest }));
};
const fchip = (href, label, n, cls = '') => `<a class="fchip${cls ? ` ${cls}` : ''}" href="${href}">${label}${n !== undefined ? `<span class="fn">${fmtN(n)}</span>` : ''}</a>`;
/** 選んだ条件の札（押すとその条件を外す） */
const cond = (label, href) => `<a class="cond" href="${href}" title="この条件を外す">${label}<span class="x" aria-hidden="true">×</span></a>`;
const step = (title, body) => (body ? `<section class="fstep"><h2>${esc(title)}</h2>${body}</section>` : '');
/** 飛ぶ先の札（長い頁へ） */
const goChip = (id, label, country) => `<a class="fchip fgo" href="${esc(bookHref(id, country))}">${label}<span class="go" aria-hidden="true">→</span></a>`;

/**
 * 1 行 1 項目の一覧（艦種記号の一覧と同じ形）：左に記号（等幅）、名前、右に隻数か状態、› 。
 * items：{ href, code, name（HTML）, count（隻数）, side（右の HTML）, off（退役など淡く） }
 */
export function rowList(items, cls = '') {
  return `<div class="tlist${cls ? ` ${cls}` : ''}">${items.map((x) => `<a class="trow${x.off ? ' off' : ''}" href="${x.href}"><span class="tc">${x.code ?? ''}</span><span class="tn">${x.name}</span><span class="tk">${x.side ?? (x.count !== undefined ? `${fmtN(x.count)} 隻` : '')}</span></a>`).join('')}</div>`;
}
/** 艦級の行：記号（中国は型式の数字、ほかの国は艦種の記号）と名前 */
function classRow(db, c, href) {
  const { nato, local } = classParts(c);
  const cn = !c.country || c.country === 'CN';
  // 型式の無い海警・海上民兵・公船の船は、左を艦種の記号にし、名前に呼び方を添える
  const plain = cn && ['coast_guard', 'militia', 'government'].includes(c.service) && !/^[0-9A-Z]+[Ⅰ-Ⅻ]?型$/.test(local);
  const code = cn && !plain ? String(local).replace(/型$/, '') : primaryType(c) ?? '';
  const name = cn && !plain ? (nato ? `${nato}級` : `${local}`) : classLabel(c);
  return { href, code: esc(code), name: esc(name), count: (db.shipsByClass.get(c.id) ?? []).length };
}

/** 個艦の行（長い頁の行へ飛ぶ）：左に番号、右に状態 */
function shipChips(db, ships) {
  if (!ships.length) return '<p class="none">該当なし</p>';
  return rowList(sortShips(db, ships).map((s) => {
    const st = currentValues(s.status);
    const sp = shipParts(db, s);
    const code = hullText(sp);
    const label = shipLabel(db, s);
    const name = code && label.startsWith(String(code)) ? label.slice(String(code).length).trim() : label;
    // 名前の無い艦は番号を 1 度だけ出す（名前の欄は空）
    return { href: esc(bookHref(s.id)), code: esc(code ?? ''), name: esc(code ? name : name || label), side: statusesHtml(s.status), off: st.length && !st.includes('active') };
  }), 'ships');
}

// ---- 国 ----

/** 国の最上位の部隊（parent の無い部隊） */
const topUnits = (db, country) => db.units.filter((u) => u.country === country && !u.parent).map((u) => u.id);
const topUnit = (db, country) => topUnits(db, country)[0] ?? null;
/** 国の艦番号のある個艦 */
const hullShips = (db, country) => countryScope(db, country).ships.filter((s) => hullOf(db, s) !== null);

/** 国で使える探し方（艦番号・母港・部隊の無い国では、その探し方を出さない） */
export function pathsFor(db, country) {
  return FIND_PATHS.filter(([k]) => {
    if (k === 'eq') return equipmentGroups(db, country).length > 0;
    if (k === 'hull') return hullShips(db, country).length > 0;
    if (k === 'base') return baseIndex(db, country).size > 0;
    if (k === 'unit') return topUnit(db, country) !== null;
    return bookOrder(db, country).length > 0;
  });
}

/** 探し方の例（中国は FIND_PATHS の例。ほかの国はその国のデータから） */
export function pathExample(db, country, key) {
  if (country === DEFAULT_COUNTRY) return FIND_PATHS.find(([k]) => k === key)?.[2] ?? '';
  const more = (list) => `${list.join('・')} …`;
  // 隻数の多い艦種・艦級を例にする（並びは艦種の順のまま）
  const nShips = (c) => (db.shipsByClass.get(c.id) ?? []).length;
  const order = bookOrder(db, country).filter((g) => db.typeByCode.has(g.code));
  const size = (g) => g.classes.reduce((n, c) => n + nShips(c), 0);
  const big = [...order].sort((a, b) => size(b) - size(a)).slice(0, 4);
  const top = order.filter((g) => big.includes(g));
  if (key === 'type') return more(top.map((g) => g.code));
  if (key === 'class') return more(top.slice(0, 2).map((g) => classLabel([...g.classes].sort((a, b) => nShips(b) - nShips(a))[0])));
  if (key === 'hull') {
    // 例の艦種ごとに 1 隻ずつ（同じ艦種の番号ばかりにしない）
    const codes = new Set(top.map((g) => g.code));
    const seen = new Set();
    const picks = [];
    for (const s of sortShips(db, hullShips(db, country))) {
      const t = firstValue(db.byId.get(firstValue(s.class))?.type);
      if (!codes.has(t) || seen.has(t)) continue;
      seen.add(t);
      picks.push(shipParts(db, s));
      if (picks.length === 3) break;
    }
    return more(picks.map((p) => hullNumberText(p.country, p.prefix, p.number)));
  }
  if (key === 'eq') return more(equipmentGroups(db, country).filter((g) => ['missile', 'gun', 'radar'].includes(g.group)).map((g) => g.items[0].name));
  if (key === 'base') return '基地 → 艦';
  if (key === 'unit') {
    // 最上位の部隊の名 → 下の部隊の階層（同じ階層名は 1 つ）→ 艦
    const top = topUnit(db, country);
    const chain = [nameOf(db, top)];
    let cur = top;
    for (;;) {
      const kids = db.unitChildren.get(cur) ?? [];
      const next = kids.find((u) => (db.unitChildren.get(u.id) ?? []).length) ?? kids[0];
      if (!next) break;
      const ech = firstValue(next.echelon);
      if (ech && ech !== chain[chain.length - 1]) chain.push(ech);
      cur = next.id;
    }
    return [...chain, '艦'].join(' → ');
  }
  return '';
}

/** 国ごとの数（艦級・個艦・装備） */
export function countryCounts(db, country) {
  const s = countryScope(db, country);
  return { classes: s.classes.length, ships: s.ships.length, equipment: s.equipment.length, coastGuard: s.ships.filter((x) => x.service === 'coast_guard').length, militia: s.ships.filter((x) => x.service === 'militia').length, government: s.ships.filter((x) => x.service === 'government').length };
}

// ---- 最初の画面 ----

/** 最初の画面の検索の候補（打つたびに出す。種類ごとに HOME_HITS 件まで、残りは検索の頁へ） */
export const HOME_HITS = 5;
export function homeHits(db, params) {
  const r = searchAll(db, params.q);
  if (!r) return '';
  return `<div class="hits">${searchSections(db, r, HOME_HITS)}${r.total ? `<p class="fgo-row"><a class="fchip fgo" href="${esc(hashOf('search', null, { q: params.q }))}">すべての結果 ${fmtN(r.total)} 件<span class="go" aria-hidden="true">→</span></a></p>` : '<p class="none">該当なし</p>'}</div>`;
}

/** 航空機の一覧への行（機種のある国だけ） */
function acPath(db, country) {
  const list = aircraftOf(db, country);
  return list.length ? `<a class="path" href="${esc(hashOf('aircraft', null, countryParams(country)))}"><span class="t">航空機から</span><span class="ex">${esc(list.slice(0, 3).map((a) => nameOf(db, a.id)).join('・'))}</span></a>` : '';
}

/** 海警・海上民兵・公船の艦級の一覧への行（その艦級のある国だけ） */
const cgPath = (db, country) => ['coast_guard', 'militia', 'government'].map((k) => catPath(db, country, k)).join('');
function catPath(db, country, cat) {
  const g = bookOrder(db, country).find((x) => db.typeByCode.get(x.code)?.category === cat);
  // 公船は艦種が 6 つに分かれるので、機関ごとに並ぶ部隊の画面へ送る
  if (g && cat === 'government') return `<a class="path" href="${findHref({ by: 'unit', unit: 'CN-unit-gov' }, country)}"><span class="t">公船から</span><span class="ex">海巡・調査船・砕氷船・救助船 …</span></a>`;
  return g ? `<a class="path" href="${findHref({ by: 'type', type: g.code }, country)}"><span class="t">${CATEGORY_JA[cat]}から</span><span class="ex">${esc(g.classes.slice(0, 3).map((c) => (classParts(c).nato ? `${classParts(c).nato}級` : classLabel(c))).join('・'))} …</span></a>` : '';
}

export function home(db, route = { params: {} }) {
  const country = routeCountry(route);
  const n = countryCounts(db, country);
  const ctys = `<nav class="ctys" aria-label="国">${COUNTRIES.map((c) => `<a class="cty" href="${esc(hashOf('home', null, countryParams(c.code)))}"${c.code === country ? ' aria-current="true"' : ''}>${esc(c.name)}<span class="fn">${fmtN(countryCounts(db, c.code).ships)} 隻</span></a>`).join('')}</nav>`;
  const counts = [`艦級 ${fmtN(n.classes)}`, n.coastGuard ? `個艦 ${fmtN(n.ships)}（海軍 ${fmtN(n.ships - n.coastGuard - n.militia - n.government)}・海警 ${fmtN(n.coastGuard)}${n.militia ? `・海上民兵 ${fmtN(n.militia)}` : ''}${n.government ? `・公船 ${fmtN(n.government)}` : ''}）` : `個艦 ${fmtN(n.ships)}`, n.equipment ? `装備 ${fmtN(n.equipment)}` : ''].filter(Boolean).join('・');
  // 題の下：使い方（ほかのサイトへの link は上の帯だけに置く）
  const links = `<nav class="homelinks" aria-label="案内"><a href="${hashOf('guide')}">使い方</a></nav>`;
  const html = `<header class="ph-head"><h1>${esc(SITE_NAME)}</h1>${links}</header>
<form class="filters gsearch" data-go="search" data-live="home-hits" role="search">${searchBox(route.params.q ?? '', '艦名・艦番号・装備（055、南昌、HHQ-9）')}</form>
<div id="home-hits">${route.params.q ? homeHits(db, route.params) : ''}</div>
${ctys}
<nav class="paths" aria-label="探し方">${pathsFor(db, country).map(([k, t]) => `<a class="path" href="${findHref({ by: k }, country)}"><span class="t">${esc(t)}</span><span class="ex">${esc(pathExample(db, country, k))}</span></a>`).join('')}${acPath(db, country)}${cgPath(db, country)}</nav>
<nav class="paths" aria-label="立体で見る"><a class="path" href="${hashOf('fleet')}"><span class="t">編隊</span><span class="ex">統幕の発表の艦を並べる</span></a><a class="path" href="${hashOf('size')}"><span class="t">大きさ比べ</span><span class="ex">艦と航空機を同じ縮尺で</span></a></nav>
<p class="readall"><a href="${esc(bookHref('top', country))}">はじめから通して読む</a><span class="sep">｜</span>${esc(countryInfo(country).title)}：${counts}</p>`;
  return { title: '', html };
}

// ---- 絞る画面 ----

export function find(db, route) {
  const p = route.params;
  const by = p.by;
  const fn = FINDERS[by];
  if (!fn) return home(db, route);
  const country = routeCountry(route);
  const { conds = [], body } = fn(db, p, country);
  // 見出しは「探す」、その上に国。探し方は先頭の条件の札（押すと最初の画面へ）
  const html = `${head('探す', '', esc(countryInfo(country).title))}
<div class="conds">${cond(esc(PATH_JA[by]), esc(hashOf('home', null, countryParams(country))))}${conds.join('')}</div>
${body}`;
  return { title: PATH_JA[by], html };
}

// 艦種記号から：記号 → 艦級 → 個艦
function byType(db, p, country) {
  const order = bookOrder(db, country).filter((g) => db.typeByCode.has(g.code));
  const href = (params) => findHref({ by: 'type', ...params }, country);
  const g = order.find((x) => x.code === p.type);
  if (!g) return { body: typeList(db, order, href) };
  const conds = [cond(`<span class="mono">${esc(g.code)}</span> ${esc(g.ja)}`, href({}))];
  const c = g.classes.find((x) => x.id === p.cls);
  if (!c) {
    return {
      conds,
      body: join([
        step('艦級', rowList(g.classes.map((x) => classRow(db, x, esc(bookHref(x.id, country)))))),
        `<p class="fgo-row">${goChip(`type-${g.code}`, `${esc(g.code)} の節へ`, country)}</p>`,
      ]),
    };
  }
  conds.push(cond(esc(classLabel(c)), href({ type: g.code })));
  return { conds, body: classEnd(db, c) };
}

/** 艦種のまとまりの隻数（艦級が割れる個艦は 1 隻に数える） */
export const typeShipCount = (db, g) => new Set(g.classes.flatMap((c) => (db.shipsByClass.get(c.id) ?? []).map((s) => s.id))).size;

/** 艦種記号の一覧：区分（戦闘艦艇・補助艦艇）の見出しの下に 1 行 1 艦種（記号・名前・隻数）。並びは語彙の順 */
export function typeList(db, order, href) {
  return Object.entries(CATEGORY_JA).map(([cat, title]) => {
    const rows = order.filter((g) => db.typeByCode.get(g.code)?.category === cat);
    const list = step(title, rows.length ? `<div class="tlist">${rows.map((g) => `<a class="trow" href="${href({ type: g.code })}"><span class="tc">${esc(g.code)}</span><span class="tn">${esc(g.ja)}</span><span class="tk">${fmtN(typeShipCount(db, g))} 隻</span></a>`).join('')}</div>` : '');
    return cat === 'coast_guard' && rows.length ? list + movedToCoastGuard(db, rows[0].classes[0].country) : list;
  }).join('');
}

/** 海軍から海警へ移った艦の、艦級ごとの一覧。行は海軍のままなので、海警の隻数には数えない */
export function movedToCoastGuard(db, country) {
  const by = new Map();
  for (const s of countryScope(db, country).ships) {
    if (!(s.transferred_to ?? []).some((c) => c.v.country === country && c.v.service === 'coast_guard')) continue;
    const cls = db.byId.get(firstValue(s.class));
    if (cls) by.set(cls, (by.get(cls) ?? 0) + 1);
  }
  return by.size ? step('海軍から海警へ移った艦', rowList(sortClasses(db, [...by.keys()]).map((c) => ({ ...classRow(db, c, esc(bookHref(c.id, country))), count: by.get(c) })))) : '';
}

/** 艦級を選んだ後：艦級の節へ・個艦の札 */
function classEnd(db, c) {
  return join([
    `<p class="fgo-row">${goChip(c.id, `${esc(classLabel(c))} の節へ`, c.country)}</p>`,
    step('個艦', shipChips(db, db.shipsByClass.get(c.id) ?? [])),
  ]);
}

// 艦級から：艦級 → 個艦
function byClass(db, p, country) {
  const c = db.byId.get(p.cls);
  if (!c || !/-cls-/.test(c.id) || c.country !== country) {
    const groups = bookOrder(db, country).map((g) => step(`${g.code === '_other' ? '' : `${g.code} `}${g.ja}`, rowList(g.classes.map((x) => classRow(db, x, esc(bookHref(x.id, country)))))));
    return { body: groups.join('') };
  }
  return { conds: [cond(esc(classLabel(c)), findHref({ by: 'class' }, country))], body: classEnd(db, c) };
}

// 艦番号から：数字の入力（打つたびに絞る）か、桁の札
/** 個艦のいまの艦番号（接頭辞を除いた番号）。無ければ null */
function hullOf(db, s) {
  return shipParts(db, s).number;
}
/** 入れた艦番号の頭（前後の空白を除き、英字は大文字にそろえる） */
export const hullQuery = (n) => String(n ?? '').trim().toUpperCase();
/** 艦番号の頭 n で絞った結果（条件の札・艦・次の桁の札）。入力のたびに #results に描き直す。国は p.country */
export function hullResults(db, p) {
  const country = routeCountry({ params: p });
  const href = (params) => findHref({ by: 'hull', ...params }, country);
  const n = hullQuery(p.n);
  const key = (s) => String(hullOf(db, s)).toUpperCase();
  const all = hullShips(db, country);
  const hits = all.filter((s) => key(s).startsWith(n));
  // 次の 1 文字（数字でも英字でも）。番号に英字が入っていても行き止まりにしない
  const next = [...new Set(hits.map(key).filter((h) => h.length > n.length).map((h) => h[n.length]))].sort();
  const digits = next.length ? step(n ? `${n} の次の桁` : '最初の桁', `<div class="fchips digits">${next.map((d) => fchip(href({ n: n + d }), `<span class="mono">${esc(n)}<b>${esc(d)}</b></span>`, hits.filter((s) => key(s).startsWith(n + d)).length)).join('')}</div>`) : '';
  const exact = hits.filter((s) => key(s) === n);
  let list = '';
  if (n && !hits.length) list = '<p class="none">該当なし</p>';
  else if (n && (hits.length <= 40 || exact.length)) list = step(`艦番号 ${n}${hits.length > exact.length ? ' で始まる' : ''}`, shipChips(db, hits.length <= 40 ? hits : exact));
  else if (n) list = `<p class="none">${fmtN(hits.length)} 隻。もう 1 桁選んでください</p>`;
  const conds = n ? `<div class="conds">${cond(`<span class="mono">${esc(n)}</span>`, href({}))}</div>` : '';
  return conds + list + digits;
}
function byHull(db, p, country) {
  const n = hullQuery(p.n);
  // data-list="find"：打つたびに # を書き換え（履歴は増やさない）、#results だけ描き直す。決定のボタンでも絞れる（iPhone のテンキーに Enter が無い）
  const cty = country === DEFAULT_COUNTRY ? '' : `<input type="hidden" name="country" value="${esc(country)}" data-f>`;
  const form = `<form class="filters hullform" data-list="find" role="search"><input type="hidden" name="by" value="hull" data-f>${cty}<label class="fld fld-q"><span>艦番号</span><span class="hull-in"><input type="search" name="n" inputmode="numeric" data-f value="${esc(n)}" placeholder="${esc(hullPlaceholder(db, country))}" autocomplete="off" spellcheck="false" enterkeyhint="search"><button type="submit">絞る</button></span></label></form>`;
  return { body: `${form}<div id="results">${hullResults(db, { ...p, ...countryParams(country) })}</div>` };
}
/** 艦番号の入力の見本（中国は 101。ほかの国は先頭の艦の番号） */
function hullPlaceholder(db, country) {
  if (country === DEFAULT_COUNTRY) return '101';
  const s = sortShips(db, hullShips(db, country))[0];
  return s ? String(hullOf(db, s)) : '';
}

// 基地から：中国は戦区 → 基地（いちばん外の場所）→ 個艦。ほかの国は戦区の段が無いので 基地 → 個艦
const isTheater = (u) => /戦区/.test(firstValue(u?.echelon) ?? '');
function theaterOf(db, unitId) {
  const u = db.byId.get(unitId);
  if (!u) return null;
  if (isTheater(u)) return u.id;
  return unitPath(db, unitId).filter(isTheater).pop()?.id ?? null;
}
function rootPlace(db, id) {
  const seen = new Set();
  let cur = db.byId.get(id);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    const up = firstValue(cur.part_of);
    if (!up || !db.byId.has(up)) break;
    cur = db.byId.get(up);
  }
  return cur?.id ?? id;
}
/** 段の無い国の、ただ 1 つのまとまりの鍵 */
export const ALL_BASES = 'all';
/**
 * 戦区 → 基地 → 個艦の索引（国ごと）。中国の戦区は個艦の所属から、無ければ基地に駐屯する部隊から。
 * ほかの国は戦区の段を飛ばし、ALL_BASES の 1 つのまとまりに基地を並べる。母港の無い国は空
 */
export function baseIndex(db, country = DEFAULT_COUNTRY) {
  db._baseIndex ??= new Map();
  if (db._baseIndex.has(country)) return db._baseIndex.get(country);
  const out = new Map(); // theater → Map(base → Set(ship))
  const placeTheaters = new Map();
  const theatersAt = (root) => {
    if (!placeTheaters.has(root)) {
      const ts = new Set();
      for (const pid of placeDescendants(db, root)) for (const u of db.unitsByPlace.get(pid) ?? []) {
        const t = theaterOf(db, u.id);
        if (t) ts.add(t);
      }
      placeTheaters.set(root, ts);
    }
    return placeTheaters.get(root);
  };
  const tiered = country === DEFAULT_COUNTRY;
  for (const s of countryScope(db, country).ships) {
    for (const port of currentValues(s.homeport)) {
      const root = rootPlace(db, port);
      let ts;
      if (tiered) {
        ts = new Set(currentValues(s.unit).map((u) => theaterOf(db, u)).filter(Boolean));
        if (!ts.size) ts = theatersAt(root);
        if (!ts.size) ts = new Set(['none']);
      } else {
        ts = new Set([ALL_BASES]);
      }
      for (const t of ts) {
        if (!out.has(t)) out.set(t, new Map());
        const m = out.get(t);
        if (!m.has(root)) m.set(root, new Set());
        m.get(root).add(s);
      }
    }
  }
  db._baseIndex.set(country, out);
  return out;
}
function byBase(db, p, country) {
  const idx = baseIndex(db, country);
  const href = (params) => findHref({ by: 'base', ...params }, country);
  if (!idx.size) return { body: '<p class="none">母港の記載のある艦はありません</p>' };
  const tiered = country === DEFAULT_COUNTRY;
  const tName = (t) => (t === 'none' ? '戦区の記載なし' : nameOf(db, t));
  const conds = [];
  let th = ALL_BASES;
  if (tiered) {
    const theaters = [...idx.keys()].sort((a, b) => (a === 'none') - (b === 'none') || collator.compare(a, b));
    const count = (m) => new Set([...m.values()].flatMap((x) => [...x])).size;
    if (!idx.has(p.th)) {
      return { body: step('戦区', rowList(theaters.map((t) => ({ href: href({ th: t }), name: esc(tName(t)), count: count(idx.get(t)) })))) };
    }
    th = p.th;
    conds.push(cond(esc(tName(th)), href({})));
  }
  const bases = idx.get(th);
  const thp = tiered ? { th } : {};
  if (!bases.has(p.base)) {
    const list = [...bases].sort((a, b) => b[1].size - a[1].size || collator.compare(nameOf(db, a[0]), nameOf(db, b[0])));
    return { conds, body: step('基地・港', rowList(list.map(([pl, set]) => ({ href: href({ ...thp, base: pl }), name: esc(nameOf(db, pl)), count: set.size })))) };
  }
  conds.push(cond(esc(nameOf(db, p.base)), href(thp)));
  const ships = [...bases.get(p.base)];
  return { conds, body: join([`<p class="fgo-row"><a class="fchip" href="${hashOf('place', p.base)}">${esc(nameOf(db, p.base))} の頁</a></p>`, step(`母港の個艦 ${ships.length}`, shipChips(db, ships))]) };
}

// 部隊から：その国の最上位の部隊から木を辿る
function byUnit(db, p, country) {
  const tops = topUnits(db, country);
  const u0 = db.byId.get(p.unit);
  const cur = u0 && /-unit-/.test(u0.id) && u0.country === country ? u0.id : tops[0];
  if (!cur) return { body: '<p class="none">部隊がありません</p>' };
  const href = (unit) => findHref({ by: 'unit', unit }, country);
  const shipsUnder = (id) => [...new Map([...unitDescendants(db, id)].flatMap((u) => db.shipsByUnit.get(u) ?? []).map((s) => [s.id, s])).values()];
  // 最上位の部隊が 2 つ以上ある国（中国の海軍・海警・海上民兵・公船）は、まずそれを選ぶ
  if (tops.length > 1 && cur !== u0?.id) return { body: step('部隊', rowList(tops.map((id) => ({ href: href(id), name: esc(nameOf(db, id)), count: shipsUnder(id).length })))) };
  const path = [...unitPath(db, cur), db.byId.get(cur)];
  const conds = path.slice(1).map((u, i) => cond(esc(nameOf(db, u.id)), href(path[i].id)));
  if (tops.length > 1) conds.unshift(cond(esc(nameOf(db, path[0].id)), findHref({ by: 'unit' }, country)));
  const kids = (db.unitChildren.get(cur) ?? []).map((u) => [u, shipsUnder(u.id).length]);
  const ships = shipsUnder(cur);
  const direct = db.shipsByUnit.get(cur) ?? [];
  const showAll = !kids.length || ships.length <= 60;
  return {
    conds,
    body: join([
      kids.length ? step('下の部隊', rowList(kids.map(([u, n]) => ({ href: href(u.id), name: `${esc(nameOf(db, u.id))} <span class="lbl">${esc(firstValue(u.echelon) ?? '')}</span>`, count: n })))) : '',
      showAll
        ? step(`${nameOf(db, cur)}の個艦 ${ships.length}`, shipChips(db, ships))
        : (direct.length ? step(`${nameOf(db, cur)}に直に属する個艦 ${direct.length}`, shipChips(db, direct)) : `<p class="none">${fmtN(ships.length)} 隻。下の部隊を選んでください</p>`),
      `<p class="fgo-row"><a class="fchip" href="${hashOf('unit', cur)}">${esc(nameOf(db, cur))} の頁</a></p>`,
    ]),
  };
}

// 装備から：種類 → 装備 → 載せている艦級。性能まで調べた装備は、長い頁のその装備の節へ飛ぶ
/** 国の装備の、種類ごとの一覧（1 度だけ作る） */
export function equipmentGroups(db, country) {
  db._gearLists ??= new Map();
  if (!db._gearLists.has(country)) db._gearLists.set(country, gearList(db, country, eqOrder(db, country), eqLabel, collator));
  return db._gearLists.get(country);
}
const eqHref = (country) => (params) => findHref({ by: 'eq', ...params }, country);
const eqRow = (x, country, href) => ({ href: x.id ? esc(bookHref(x.id, country)) : href({ g: x.group, eq: x.key }), name: `${esc(x.name)}${x.perf ? '<span class="chip">性能あり</span>' : ''}`, side: x.n ? `${fmtN(x.n)} 艦級` : '' });
/** 装備の名前で絞った結果か、種類の一覧（打つたびに #results に描き直す） */
export function eqResults(db, p) {
  const country = routeCountry({ params: p });
  const href = eqHref(country);
  const groups = equipmentGroups(db, country);
  const q = norm(p.q).trim();
  if (!q) return step('種類', rowList(groups.map((g) => ({ href: href({ g: g.group }), name: esc(g.label), side: `${fmtN(g.items.length)} 件` }))));
  // まとめ名のほかに、艦級の側の元の書き方・装備の別名でも当てる
  const hit = (x) => matches(x.id ? eqText(db.byId.get(x.id)) + norm(x.name) : gearText(gearIndex(db).get(x.key)), q);
  const out = groups.map((g) => ({ ...g, items: g.items.filter(hit) })).filter((g) => g.items.length);
  return out.length ? out.map((g) => step(`${g.label} ${g.items.length}`, rowList(g.items.map((x) => eqRow(x, country, href))))).join('') : '<p class="none">該当なし</p>';
}
function byEq(db, p, country) {
  const href = eqHref(country);
  const groups = equipmentGroups(db, country);
  const g = groups.find((x) => x.group === p.g);
  // 名前だけだった装備に性能の行ができると、まとめ名の索引から消える。前の URL は、結んだ装備の「載せている艦級」として開く
  const known = p.eq && !gearIndex(db).has(p.eq) ? gearEquipment(db, p.eq) : null;
  const one = known ? { key: p.eq, group: groupOfKind(firstValue(known.kind)), uses: [], inside: [] } : p.eq ? gearIndex(db).get(p.eq) : null;
  const group = g ?? groups.find((x) => x.group === one?.group);
  const conds = group ? [cond(esc(group.label), href({}))] : [];
  if (one) return { conds: [...conds, cond(esc(one.key), href(group ? { g: group.group } : {}))], body: gearEnd(db, one, country) };
  if (g) return { conds, body: [false, true].map((gen) => step(gen ? '型の書かれていない物' : g.label, ((l) => (l.length ? rowList(l.map((x) => eqRow(x, country, href))) : ''))(g.items.filter((x) => x.generic === gen)))).join('') };
  const cty = country === DEFAULT_COUNTRY ? '' : `<input type="hidden" name="country" value="${esc(country)}" data-f>`;
  const form = `<form class="filters gsearch" data-list="find" role="search"><input type="hidden" name="by" value="eq" data-f>${cty}${searchBox(p.q ?? '', '装備の名前で絞る')}</form>`;
  return { body: `${form}<div id="results">${eqResults(db, { ...p, ...countryParams(country) })}</div>` };
}
/** 装備を選んだ後：載せている艦級（この国 → ほかの国）。艦級ごとに出典の書き方・数・確度を添える */
function gearEnd(db, g, country) {
  const eq = gearEquipment(db, g.key);
  const uses = [...g.uses, ...(eq ? (db.eqUsedBy.get(eq.id) ?? []) : [])];
  const table = (list) => {
    const by = new Map();
    for (const u of list) {
      if (!by.has(u.cls)) by.set(u.cls, new Map());
      const { v } = u.claim;
      const text = `${u.claim.role ? `${u.claim.role}：` : ''}${v.name}${v.designation ? `（${v.designation}）` : ''}${v.count !== undefined ? ` ${countText(v.count, u.claim)}` : ''}${/撤去|外した|未搭載|計画|予定|全艦の値ではない/.test(u.claim.note ?? '') ? `　注：${u.claim.note}` : ''}`;
      by.get(u.cls).set(text, u.claim.conf);
    }
    const row = (c) => ({ ...classRow(db, c, esc(bookHref(c.id, c.country))), name: `${esc(classLabel(c))}<span class="gear-as">${[...by.get(c)].map(([t, conf]) => `<span>${esc(t)} ${confBadge(conf)}</span>`).join('')}</span>` });
    return (cty) => {
      const l = sortClasses(db, [...by.keys()].filter((c) => c.country === cty));
      return { n: l.length, html: l.length ? rowList(l.map(row)) : '' };
    };
  };
  const direct = table(uses);
  const inside = table(g.inside.filter((u) => !uses.some((x) => x.cls === u.cls)));
  const block = (cty, title, title2) => {
    const [a, b] = [direct(cty), inside(cty)];
    return step(`${title} ${a.n}`, a.html) + step(`${title2} ${b.n}`, b.html);
  };
  return join([
    eq ? `<p class="fgo-row">${goChip(eq.id, `${esc(eqLabel(eq))} の性能`, eqHome(db, eq.id, country))}</p>` : '',
    block(country, '載せている艦級', '発射機などの名前の中に書かれている艦級') || `<p class="none">${esc(countryInfo(country).title)}の艦級のデータには、この名前がありません</p>`,
    ...COUNTRIES.filter((c) => c.code !== country).map((c) => block(c.code, c.name, `${c.name}（発射機などの名前の中）`)),
  ]);
}

export const FINDERS = { type: byType, class: byClass, eq: byEq, hull: byHull, base: byBase, unit: byUnit };
