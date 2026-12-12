// 最初の画面（5 つの探し方）と、条件の札を押して絞る画面（#/find?by=…）。
// 札を押すほど条件が足され、最後は長い頁（#/book/<ID>）の節・行へ飛ぶ。
import { esc, join } from './html.js';
import { hashOf } from './route.js';
import { currentValues, firstValue, fmtN } from './claims.js';
import { SITE_NAME } from './config.js';
import { nameOf, unitPath, unitDescendants, placeDescendants } from './db.js';
import { head, searchBox, sortShips, collator } from './parts.js';
import { bookOrder, bookHref } from './book.js';
import { classLabel, shipLabel, shipParts } from './names.js';

/** 探し方：[鍵, 名, 例] */
export const FIND_PATHS = [
  ['type', '艦種記号から', 'CV・DDG・FFG・SSN …'],
  ['class', '艦級から', 'レンハイ級・ルーヤンⅢ級 …'],
  ['hull', '艦番号から', '101・535・北救121 …'],
  ['base', '基地から', '戦区 → 基地 → 艦'],
  ['unit', '部隊から', '海軍 → 戦区 → 支隊 → 艦'],
];
const PATH_JA = Object.fromEntries(FIND_PATHS.map(([k, t]) => [k, t]));

const findHref = (params) => esc(hashOf('find', null, params));
const fchip = (href, label, n, cls = '') => `<a class="fchip${cls ? ` ${cls}` : ''}" href="${href}">${label}${n !== undefined ? `<span class="fn">${fmtN(n)}</span>` : ''}</a>`;
/** 選んだ条件の札（押すとその条件を外す） */
const cond = (label, href) => `<a class="cond" href="${href}" title="この条件を外す">${label}<span class="x" aria-hidden="true">×</span></a>`;
const step = (title, body) => (body ? `<section class="fstep"><h2>${esc(title)}</h2>${body}</section>` : '');
/** 飛ぶ先の札（長い頁へ） */
const goChip = (id, label) => `<a class="fchip fgo" href="${bookHref(id)}">${label}<span class="go" aria-hidden="true">→</span></a>`;

/** 個艦の札（長い頁の行へ飛ぶ） */
function shipChips(db, ships) {
  if (!ships.length) return '<p class="none">該当なし</p>';
  return `<div class="fchips ships">${sortShips(db, ships).map((s) => {
    const st = currentValues(s.status);
    return `<a class="fchip fship${st.length && !st.includes('active') ? ' off' : ''}" href="${bookHref(s.id)}">${esc(shipLabel(db, s))}</a>`;
  }).join('')}</div>`;
}

// ---- 最初の画面 ----

export function home(db) {
  const html = `${head(esc(SITE_NAME), '中国海軍の艦艇・装備。値ごとに出典と確度')}
<nav class="paths" aria-label="探し方">${FIND_PATHS.map(([k, t, ex]) => `<a class="path" href="${findHref({ by: k })}"><span class="t">${esc(t)}</span><span class="ex">${esc(ex)}</span></a>`).join('')}</nav>
<p class="readall"><a href="${bookHref('top')}">はじめから通して読む</a><span class="sep">｜</span>艦級 ${fmtN(db.classes.length)}・個艦 ${fmtN(db.ships.length)}・装備 ${fmtN(db.equipment.length)}</p>
<form class="filters gsearch small" data-go="search" role="search">${searchBox('', '文字で探す（055、南昌、HHQ-9）')}</form>
<p class="foot-note"><a href="${hashOf('about')}">読み方</a></p>`;
  return { title: '', html };
}

// ---- 絞る画面 ----

export function find(db, route) {
  const p = route.params;
  const by = p.by;
  const fn = FINDERS[by];
  if (!fn) return home(db);
  const { conds = [], body } = fn(db, p);
  // 見出しは「探す」。探し方は先頭の条件の札（押すと最初の画面へ）
  const html = `${head('探す')}
<div class="conds">${cond(esc(PATH_JA[by]), hashOf('home'))}${conds.join('')}</div>
${body}`;
  return { title: PATH_JA[by], html };
}

// 艦種記号から：記号 → 艦級 → 個艦
function byType(db, p) {
  const order = bookOrder(db).filter((g) => db.typeByCode.has(g.code));
  const g = order.find((x) => x.code === p.type);
  if (!g) {
    return { body: step('艦種記号', `<div class="fchips">${order.map((x) => fchip(findHref({ by: 'type', type: x.code }), `<span class="mono">${esc(x.code)}</span> ${esc(x.ja)}`, x.classes.length)).join('')}</div>`) };
  }
  const conds = [cond(`<span class="mono">${esc(g.code)}</span> ${esc(g.ja)}`, findHref({ by: 'type' }))];
  const c = g.classes.find((x) => x.id === p.cls);
  if (!c) {
    return {
      conds,
      body: join([
        step('艦級', `<div class="fchips">${g.classes.map((x) => fchip(findHref({ by: 'type', type: g.code, cls: x.id }), esc(classLabel(x)), (db.shipsByClass.get(x.id) ?? []).length)).join('')}</div>`),
        `<p class="fgo-row">${goChip(`type-${g.code}`, `${esc(g.code)} の節へ`)}</p>`,
      ]),
    };
  }
  conds.push(cond(esc(classLabel(c)), findHref({ by: 'type', type: g.code })));
  return { conds, body: classEnd(db, c) };
}

/** 艦級を選んだ後：艦級の節へ・個艦の札 */
function classEnd(db, c) {
  return join([
    `<p class="fgo-row">${goChip(c.id, `${esc(classLabel(c))} の節へ`)}</p>`,
    step('個艦', shipChips(db, db.shipsByClass.get(c.id) ?? [])),
  ]);
}

// 艦級から：艦級 → 個艦
function byClass(db, p) {
  const c = db.byId.get(p.cls);
  if (!c || !/-cls-/.test(c.id)) {
    const groups = bookOrder(db).map((g) => `<div class="fgroup"><div class="fgh"><span class="mono">${esc(g.code)}</span> ${esc(g.ja)}</div><div class="fchips">${g.classes.map((x) => fchip(findHref({ by: 'class', cls: x.id }), esc(classLabel(x)), (db.shipsByClass.get(x.id) ?? []).length)).join('')}</div></div>`);
    return { body: step('艦級', groups.join('')) };
  }
  return { conds: [cond(esc(classLabel(c)), findHref({ by: 'class' }))], body: classEnd(db, c) };
}

// 艦番号から：数字の入力（打つたびに絞る）か、桁の札
/** 個艦のいまの艦番号（接頭辞を除いた番号）。無ければ null */
function hullOf(db, s) {
  return shipParts(db, s).number;
}
/** 入れた艦番号の頭（前後の空白を除き、英字は大文字にそろえる） */
export const hullQuery = (n) => String(n ?? '').trim().toUpperCase();
/** 艦番号の頭 n で絞った結果（条件の札・艦・次の桁の札）。入力のたびに #results に描き直す */
export function hullResults(db, p) {
  const n = hullQuery(p.n);
  const key = (s) => String(hullOf(db, s)).toUpperCase();
  const all = db.ships.filter((s) => hullOf(db, s) !== null);
  const hits = all.filter((s) => key(s).startsWith(n));
  // 次の 1 文字（数字でも英字でも）。番号に英字が入っていても行き止まりにしない
  const next = [...new Set(hits.map(key).filter((h) => h.length > n.length).map((h) => h[n.length]))].sort();
  const digits = next.length ? step(n ? `${n} の次の桁` : '最初の桁', `<div class="fchips digits">${next.map((d) => fchip(findHref({ by: 'hull', n: n + d }), `<span class="mono">${esc(n)}<b>${esc(d)}</b></span>`, hits.filter((s) => key(s).startsWith(n + d)).length)).join('')}</div>`) : '';
  const exact = hits.filter((s) => key(s) === n);
  let list = '';
  if (n && !hits.length) list = '<p class="none">該当なし</p>';
  else if (n && (hits.length <= 40 || exact.length)) list = step(`艦番号 ${n}${hits.length > exact.length ? ' で始まる' : ''}`, shipChips(db, hits.length <= 40 ? hits : exact));
  else if (n) list = `<p class="none">${fmtN(hits.length)} 隻。もう 1 桁選んでください</p>`;
  const conds = n ? `<div class="conds">${cond(`<span class="mono">${esc(n)}</span>`, findHref({ by: 'hull' }))}</div>` : '';
  return conds + list + digits;
}
function byHull(db, p) {
  const n = hullQuery(p.n);
  // data-list="find"：打つたびに # を書き換え（履歴は増やさない）、#results だけ描き直す。決定のボタンでも絞れる（iPhone のテンキーに Enter が無い）
  const form = `<form class="filters hullform" data-list="find" role="search"><input type="hidden" name="by" value="hull" data-f><label class="fld fld-q"><span>艦番号</span><span class="hull-in"><input type="search" name="n" inputmode="numeric" data-f value="${esc(n)}" placeholder="101" autocomplete="off" spellcheck="false" enterkeyhint="search"><button type="submit">絞る</button></span></label></form>`;
  return { body: `${form}<div id="results">${hullResults(db, p)}</div>` };
}

// 基地から：戦区 → 基地（いちばん外の場所）→ 個艦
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
/** 戦区 → 基地 → 個艦の索引。戦区は個艦の所属から、無ければ基地に駐屯する部隊から */
export function baseIndex(db) {
  if (db._baseIndex) return db._baseIndex;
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
  for (const s of db.ships) {
    for (const port of currentValues(s.homeport)) {
      const root = rootPlace(db, port);
      let ts = new Set(currentValues(s.unit).map((u) => theaterOf(db, u)).filter(Boolean));
      if (!ts.size) ts = theatersAt(root);
      if (!ts.size) ts = new Set(['none']);
      for (const t of ts) {
        if (!out.has(t)) out.set(t, new Map());
        const m = out.get(t);
        if (!m.has(root)) m.set(root, new Set());
        m.get(root).add(s);
      }
    }
  }
  db._baseIndex = out;
  return out;
}
function byBase(db, p) {
  const idx = baseIndex(db);
  const tName = (t) => (t === 'none' ? '戦区の記載なし' : nameOf(db, t));
  const theaters = [...idx.keys()].sort((a, b) => (a === 'none') - (b === 'none') || collator.compare(a, b));
  const count = (m) => new Set([...m.values()].flatMap((x) => [...x])).size;
  if (!idx.has(p.th)) {
    return { body: step('戦区', `<div class="fchips">${theaters.map((t) => fchip(findHref({ by: 'base', th: t }), esc(tName(t)), count(idx.get(t)))).join('')}</div>`) };
  }
  const bases = idx.get(p.th);
  const conds = [cond(esc(tName(p.th)), findHref({ by: 'base' }))];
  if (!bases.has(p.base)) {
    const list = [...bases].sort((a, b) => b[1].size - a[1].size || collator.compare(nameOf(db, a[0]), nameOf(db, b[0])));
    return { conds, body: step('基地・港', `<div class="fchips">${list.map(([pl, set]) => fchip(findHref({ by: 'base', th: p.th, base: pl }), esc(nameOf(db, pl)), set.size)).join('')}</div>`) };
  }
  conds.push(cond(esc(nameOf(db, p.base)), findHref({ by: 'base', th: p.th })));
  const ships = [...bases.get(p.base)];
  return { conds, body: join([`<p class="fgo-row"><a class="fchip" href="${hashOf('place', p.base)}">${esc(nameOf(db, p.base))} の頁</a></p>`, step(`母港の個艦 ${ships.length}`, shipChips(db, ships))]) };
}

// 部隊から：木を辿る
function byUnit(db, p) {
  const top = db.units.find((u) => !u.parent)?.id;
  const cur = db.byId.has(p.unit) && /-unit-/.test(p.unit) ? p.unit : top;
  if (!cur) return { body: '<p class="none">部隊がありません</p>' };
  const shipsUnder = (id) => [...new Map([...unitDescendants(db, id)].flatMap((u) => db.shipsByUnit.get(u) ?? []).map((s) => [s.id, s])).values()];
  const path = [...unitPath(db, cur), db.byId.get(cur)];
  const conds = path.slice(1).map((u, i) => cond(esc(nameOf(db, u.id)), findHref({ by: 'unit', unit: path[i].id })));
  const kids = (db.unitChildren.get(cur) ?? []).map((u) => [u, shipsUnder(u.id).length]);
  const ships = shipsUnder(cur);
  const direct = db.shipsByUnit.get(cur) ?? [];
  const showAll = !kids.length || ships.length <= 60;
  return {
    conds,
    body: join([
      kids.length ? step('下の部隊', `<div class="fchips">${kids.map(([u, n]) => fchip(findHref({ by: 'unit', unit: u.id }), `${esc(nameOf(db, u.id))} <span class="lbl">${esc(firstValue(u.echelon) ?? '')}</span>`, n)).join('')}</div>`) : '',
      showAll
        ? step(`${nameOf(db, cur)}の個艦 ${ships.length}`, shipChips(db, ships))
        : (direct.length ? step(`${nameOf(db, cur)}に直に属する個艦 ${direct.length}`, shipChips(db, direct)) : `<p class="none">${fmtN(ships.length)} 隻。下の部隊を選んでください</p>`),
      `<p class="fgo-row"><a class="fchip" href="${hashOf('unit', cur)}">${esc(nameOf(db, cur))} の頁</a></p>`,
    ]),
  };
}

export const FINDERS = { type: byType, class: byClass, hull: byHull, base: byBase, unit: byUnit };
