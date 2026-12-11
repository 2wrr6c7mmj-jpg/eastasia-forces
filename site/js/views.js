// 頁ごとの HTML。どれも (db, route) → { title, html } の純な関数（node の試験でも回せる）。
import { esc, extLink, join } from './html.js';
import { SITE_NAME } from './config.js';
import { hashOf, hrefOf, COUNTRY_LISTS } from './route.js';
import {
  renderClaims, rangeCompatible, numText, numQual, dateText, dateQual, fmtN, currentValues, firstValue, nonShipborneLabel,
} from './claims.js';
import {
  STATUS_JA, STATUS_ORDER, SERVICE_JA, PLACE_KIND_JA, EQ_KIND_JA, EQ_GROUPS, NAME_KIND_JA, CAPACITY_KIND_JA,
  SOURCE_KIND_JA, SPEC_FIELDS, PERF_FIELDS, COUNTRIES, COUNTRY_CODES,
} from './labels.js';
import {
  nameOf, shipHull, hullText, hullFormat, shipTitle, inCountry, unitDescendants, placeDescendants, unitPath, unitCompatible,
} from './db.js';
import { galleryHtml } from './media.js';

// ---- 小さな部品 ----

const link = (db, id) => (db.byId.has(id) ? `<a href="${hrefOf(id)}">${esc(nameOf(db, id))}</a>` : `<span class="mono">${esc(id)}</span>`);
const sec = (title, body, cls = '') => (body ? `<section class="sec${cls ? ` ${cls}` : ''}"><h2>${esc(title)}</h2>${body}</section>` : '');
const kv = (rows) => {
  const rs = rows.filter(([, v]) => v);
  return rs.length ? `<dl class="kv">${rs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : '';
};
const claimsRow = (label, claims, o) => [label, claims && claims.length ? renderClaims(claims, o) : ''];
const head = (title, sub = '', kicker = '') => `<header class="ph-head">${kicker ? `<div class="kicker">${kicker}</div>` : ''}<h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</header>`;
const rowNote = (note) => (note ? `<details class="note rownote"><summary>補足</summary><span>${esc(note)}</span></details>` : '');
const norm = (s) => String(s ?? '').normalize('NFKC').toLowerCase();
const count = (n) => `<div class="count"><span class="num">${fmtN(n)}</span> 件</div>`;
const statusHtml = (v) => `<span class="st st-${esc(v)}">${esc(STATUS_JA[v] ?? v)}</span>`;
const statusesHtml = (claims) => currentValues(claims).map(statusHtml).join('');

function selectHtml(name, label, options, value) {
  const opts = options.map(([v, t, depth = 0]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${'　'.repeat(depth)}${esc(t)}</option>`).join('');
  return `<label class="fld"><span>${esc(label)}</span><select name="${esc(name)}" data-f>${`<option value="">すべて</option>`}${opts}</select></label>`;
}
function searchBox(value, placeholder) {
  return `<label class="fld fld-q"><span>文字</span><input type="search" name="q" data-f value="${esc(value ?? '')}" placeholder="${esc(placeholder)}" autocomplete="off" spellcheck="false"></label>`;
}
const filterForm = (list, fields) => `<form class="filters" data-list="${list}" role="search">${fields.join('')}</form>`;

// ---- 国 ----

const COUNTRY_BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));
/** 問いの国（知らない記号は無いものとして扱う） */
export const countryParam = (p) => (COUNTRY_CODES.includes(p?.country) ? p.country : '');
const countryName = (code) => COUNTRY_BY_CODE.get(code)?.name ?? '';
/** 国の選択。件数は rows のうちその国のもの */
function countrySelect(db, rows, value) {
  return selectHtml('country', '国', COUNTRIES.map((c) => [c.code, `${c.name}（${fmtN(rows.filter((r) => inCountry(db, r, c.code)).length)}）`]), value);
}
/** 一覧の見出し。国を選んでいれば国の名と範囲を添える */
function listHead(title, country) {
  const c = COUNTRY_BY_CODE.get(country);
  return head(esc(title), c ? `<span>${esc(c.name)}</span><span class="lbl">${esc(c.scope)}</span>` : '');
}
const listTitle = (title, country) => (country ? `${title}（${countryName(country)}）` : title);
/**
 * 今の国（ナビと戻るの行き先に付ける）。一覧では問いの国、艦級・個艦・部隊の頁ではその行の国、
 * 最初の頁ではすべての国（''）、ほかの頁（検索・装備・場所・出典の頁など）では前の国（last）のまま
 */
export function navCountry(db, route, last = '') {
  if (route.page === 'home') return '';
  if (COUNTRY_LISTS.includes(route.page) && !route.id) return countryParam(route.params);
  if (['class', 'ship', 'unit'].includes(route.page)) {
    const r = db?.byId.get(route.id);
    if (r && COUNTRY_CODES.includes(r.country)) return r.country;
  }
  return last;
}
/** 個々の頁の見出しの上の小さな字に国の名を添える */
const kickerOf = (r, text) => join([esc(countryName(r.country)), text], ' ');

// ---- 値の整形 ----

const fText = (v) => esc(v);
const fNum = (unit) => (v, c) => esc(numQual(numText(v, unit), c.qualifier));
const fDate = (v, c) => esc(dateQual(dateText(v), c.qualifier));
const fRef = (db) => (v) => link(db, v);
const fStatus = (v) => statusHtml(v);
const fPower = (v, c) => esc(numQual(numText(v.value, v.unit), c.qualifier));
function fRange(v, c) {
  const d = v.nmi !== undefined ? numText(v.nmi, 'nmi') : numText(v.km, 'km');
  return esc(numQual(d, c.qualifier) + (v.at_kn !== undefined ? `（${numText(v.at_kn, 'kn')}）` : ''));
}
const countText = (n, c) => `×${numQual(numText(n), c.qualifier)}`;

/** 武装・搭載機器・搭載機・発艦・舟艇の 1 項目 */
const fGear = (db) => (v, c) => {
  const parts = [];
  if (v.section) parts.push(`<span class="sect">${esc(v.section)}</span>`);
  parts.push(`<span class="nm">${esc(v.name)}${v.designation ? `<span class="des">（${esc(v.designation)}）</span>` : ''}</span>`);
  const nums = [];
  if (v.per_mount !== undefined) nums.push(`${numText(v.per_mount)} 連装`);
  if (v.cells !== undefined) nums.push(`${numText(v.cells)} セル`);
  if (v.barrels !== undefined) nums.push(`${numText(v.barrels)} 砲身`);
  if (v.count !== undefined) nums.push(countText(v.count, c));
  if (v.rounds !== undefined) nums.push(`${numText(v.rounds)} 発`);
  if (v.count === undefined && c.qualifier) nums.push(numQual('', c.qualifier).trim());
  if (nums.length) parts.push(`<span class="n">${esc(nums.join(' '))}</span>`);
  for (const e of c.equipment ?? []) parts.push(`<a class="eqlink" href="${hrefOf(e)}">${esc(nameOf(db, e))}</a>`);
  return parts.join(' ');
};
function fCapacity(v, c) {
  const nums = [];
  if (v.count !== undefined) nums.push(countText(v.count, c));
  if (v.tonnage_t !== undefined) nums.push(numQual(numText(v.tonnage_t, 't'), v.count === undefined ? c.qualifier : undefined));
  return `<span class="sect">${esc(CAPACITY_KIND_JA[v.kind] ?? v.kind)}</span> <span class="nm">${esc(v.name)}</span> <span class="n">${esc(nums.join(' '))}</span>`;
}
const fHull = (db, ship) => (v, c) => {
  let s = `<span class="hull">${esc(hullFormat(ship.country, { ...c, v }))}</span>`;
  if (c.conflicts_with?.length) s += ` <span class="lbl">同じ番号：</span>${c.conflicts_with.map((id) => link(db, id)).join('・')}`;
  return s;
};
function fTransfer(v) {
  const svc = v.country === 'CN' && v.service === 'coast_guard' ? '海警' : (SERVICE_JA[v.service] ?? v.service);
  return esc(join([v.country, svc, v.hull_number, v.name], ' '));
}
function targetText(t) {
  if (!t) return '前提なし';
  return join([t.type, t.rcs_m2 !== undefined ? `RCS ${fmtN(t.rcs_m2)} m²` : ''], '・');
}
const fRangeT = (unit) => (v, c) => `${esc(numQual(numText(v.value, unit), c.qualifier))} <span class="tgt">${esc(targetText(v.target))}</span>`;
const fBand = (v) => esc(`${v.band} 帯（${v.system === 'nato' ? 'NATO' : 'IEEE'}）`);
/** 中国名の読み（鷹撃＝インジー、Yīngjī） */
const fReading = (v) => `${esc(v.of)}＝${esc(v.kana)} <span class="lbl">${esc(v.pinyin)}</span>`;
const fName = (v) => `${esc(v.name)} <span class="lbl">${esc(NAME_KIND_JA[v.kind] ?? v.kind)}</span>`;

// ---- 探す文字 ----

function claimTexts(claims) {
  return (claims ?? []).map((c) => (typeof c.v === 'string' ? c.v : c.v?.name ?? '')).join(' ');
}
function classText(db, c) {
  const hulls = (db.shipsByClass.get(c.id) ?? []).map((s) => (s.hull_numbers ?? []).map((h) => `${h.prefix ?? ''}${h.v}`).join(' ')).join(' ');
  return norm([c.id, claimTexts(c.name_ja), claimTexts(c.name_local), claimTexts(c.name_nato), claimTexts(c.name_nato_ja), hulls].join(' '));
}
function shipText(s) {
  return norm([s.id, (s.hull_numbers ?? []).map((h) => `${h.prefix ?? ''}${h.v}`).join(' '), claimTexts(s.name_ja), claimTexts(s.name_latin), claimTexts(s.name_local), claimTexts(s.name_ja_kana), claimTexts(s.name_pinyin)].join(' '));
}
function eqText(e) {
  return norm([e.id, claimTexts(e.name_ja), claimTexts(e.names), (e.name_reading ?? []).map((c) => c.v.kana).join(' ')].join(' '));
}
const matches = (text, q) => !q || norm(q).split(/\s+/).filter(Boolean).every((w) => text.includes(w));

// ---- 並び ----

const typeRank = (db) => {
  const order = new Map(db.shipTypes.map((t, i) => [t.code, i]));
  return (c) => order.get(firstValue(c.type)) ?? 999;
};
const collator = new Intl.Collator('ja', { numeric: true });
function sortClasses(db, list) {
  const rank = typeRank(db);
  return [...list].sort((a, b) => rank(a) - rank(b) || collator.compare(nameOf(db, a.id), nameOf(db, b.id)));
}
function sortShips(db, list) {
  const rank = typeRank(db);
  return [...list].sort((a, b) => {
    const ca = db.byId.get(firstValue(a.class));
    const cb = db.byId.get(firstValue(b.class));
    return (ca ? rank(ca) : 999) - (cb ? rank(cb) : 999) || collator.compare(shipHull(a), shipHull(b)) || collator.compare(a.id, b.id);
  });
}

// ---- 一覧の行 ----

/** 部隊のツリーの上下にある値は、下（細かい方）だけを残す */
function specificUnits(db, ids) {
  return ids.filter((a) => !ids.some((b) => b !== a && unitPath(db, b).some((u) => u.id === a)));
}

function shipRows(db, ships, { showClass = true, showUnit = true, showPort = false } = {}) {
  if (!ships.length) return '<p class="none">該当なし</p>';
  const rows = sortShips(db, ships).map((s) => {
    const cls = currentValues(s.class);
    const unit = specificUnits(db, currentValues(s.unit));
    const port = currentValues(s.homeport);
    return `<a class="row" href="${hrefOf(s.id)}">
<span class="c-hull">${esc(hullText(s) || '—')}</span>
<span class="c-name">${esc(firstValue(s.name_ja) ?? firstValue(s.name_latin) ?? '')}</span>
${showClass ? `<span class="c-cls">${esc(cls.map((id) => nameOf(db, id)).join('／'))}</span>` : ''}
<span class="c-st">${statusesHtml(s.status)}</span>
${showUnit ? `<span class="c-sub">${esc(unit.map((id) => nameOf(db, id)).join('／'))}</span>` : ''}
${showPort ? `<span class="c-sub">${esc(port.map((id) => nameOf(db, id)).join('／'))}</span>` : ''}
</a>`;
  });
  return `<div class="rows ships">${rows.join('')}</div>`;
}

// ---- 頁 ----

function home(db) {
  const tiles = [
    ['classes', '艦級', db.classes.length],
    ['ships', '個艦', db.ships.length],
    ['eq', '装備', db.equipment.length],
    ['places', '場所', db.places.length],
    ['units', '部隊', db.units.length],
    ['sources', '出典', db.sources.length],
  ];
  const countries = COUNTRIES.map((c) => {
    const nCls = db.classes.filter((r) => r.country === c.code).length;
    const nShips = db.ships.filter((r) => r.country === c.code).length;
    const to = (p) => hashOf(p, null, { country: c.code });
    return `<div class="row">
<a class="c-name" href="${to('classes')}">${esc(c.name)}</a>
<span class="c-sub">${esc(c.scope)}</span>
<span class="c-cnt"><a href="${to('classes')}">艦級 <span class="num">${fmtN(nCls)}</span></a><a href="${to('ships')}">個艦 <span class="num">${fmtN(nShips)}</span></a></span>
</div>`;
  }).join('');
  const html = `${head(esc(SITE_NAME), `${COUNTRIES.length} か国の海軍`)}
<form class="filters gsearch" data-go="search" role="search">${searchBox('', '055、南昌、いずも、HHQ-9')}</form>
${sec('国', `<div class="rows countries">${countries}</div>`)}
${sec('すべての国', `<nav class="tiles">${tiles.map(([p, t, n]) => `<a class="tile" href="${hashOf(p)}"><span class="t">${t}</span><span class="num">${fmtN(n)}</span></a>`).join('')}</nav>`)}
<p class="foot-note">値ごとに出典と確度。<a href="${hashOf('about')}">読み方</a></p>`;
  return { title: '', html };
}

function search(db, route) {
  const q = route.params.q ?? '';
  return { title: '検索', html: `${head('検索')}${filterForm('search', [searchBox(q, '055、南昌、いずも、HHQ-9')])}<div id="results">${searchResults(db, route.params)}</div>` };
}
function searchResults(db, params) {
  const q = params.q ?? '';
  if (!norm(q).trim()) return '<p class="none">文字を入れてください</p>';
  const cls = db.classes.filter((c) => matches(classText(db, c), q));
  const ships = db.ships.filter((s) => matches(shipText(s), q));
  const eq = db.equipment.filter((e) => matches(eqText(e), q));
  const units = db.units.filter((u) => matches(norm([u.id, claimTexts(u.name_ja), claimTexts(u.name_local), claimTexts(u.name_en)].join(' ')), q));
  const places = db.places.filter((p) => matches(norm([p.id, claimTexts(p.name_ja), claimTexts(p.name_local)].join(' ')), q));
  const simple = (list) => `<div class="rows">${list.map((r) => `<a class="row" href="${hrefOf(r.id)}"><span class="c-name">${esc(nameOf(db, r.id))}</span></a>`).join('')}</div>`;
  return join([
    count(cls.length + ships.length + eq.length + units.length + places.length),
    sec(`艦級 ${cls.length}`, cls.length ? classRows(db, sortClasses(db, cls)) : ''),
    sec(`個艦 ${ships.length}`, ships.length ? shipRows(db, ships) : ''),
    sec(`装備 ${eq.length}`, eq.length ? eqRows(db, eq) : ''),
    sec(`部隊 ${units.length}`, units.length ? simple(units) : ''),
    sec(`場所 ${places.length}`, places.length ? simple(places) : ''),
  ]);
}

// 艦級の一覧
function classes(db, route) {
  const p = route.params;
  const country = countryParam(p);
  const pool = db.classes.filter((c) => inCountry(db, c, country));
  const types = db.shipTypes.filter((t) => pool.some((c) => (c.type ?? []).some((x) => x.v === t.code)));
  const statuses = STATUS_ORDER.filter((s) => pool.some((c) => currentValues(c.status).includes(s)));
  const html = `${listHead('艦級', country)}${filterForm('classes', [
    countrySelect(db, db.classes, country),
    selectHtml('type', '艦種', types.map((t) => [t.code, `${t.code} ${t.name_ja}`]), p.type),
    selectHtml('status', '状態', statuses.map((s) => [s, STATUS_JA[s]]), p.status),
    searchBox(p.q, '名前・型式・NATO 名・艦番号'),
  ])}<div id="results">${classResults(db, p)}</div>`;
  return { title: listTitle('艦級', country), html };
}
function classResults(db, p) {
  const country = countryParam(p);
  const list = db.classes.filter((c) =>
    inCountry(db, c, country) &&
    (!p.type || (c.type ?? []).some((x) => x.v === p.type)) &&
    (!p.status || currentValues(c.status).includes(p.status)) &&
    matches(classText(db, c), p.q));
  return `<div class="count"><span class="num">${fmtN(list.length)}</span> 件<span class="sep">｜</span>隻数は就役中／計</div>` + classRows(db, sortClasses(db, list));
}
function classRows(db, list) {
  if (!list.length) return '<p class="none">該当なし</p>';
  return `<div class="rows classes">${list.map((c) => {
    const ships = db.shipsByClass.get(c.id) ?? [];
    const act = ships.filter((s) => currentValues(s.status).includes('active')).length;
    const code = firstValue(c.type);
    return `<a class="row" href="${hrefOf(c.id)}">
<span class="c-type">${esc(code ?? '')}</span>
<span class="c-name">${esc(nameOf(db, c.id))}</span>
<span class="c-nato">${esc(currentValues(c.name_nato).join('／'))}</span>
<span class="c-st">${statusesHtml(c.status)}</span>
<span class="c-cnt">${ships.length ? `<span class="num">${act}</span>／${ships.length}` : ''}</span>
</a>`;
  }).join('')}</div>`;
}

// 艦級の頁
function cls(db, route) {
  const c = db.byId.get(route.id);
  if (!c || !/-cls-/.test(c.id)) return notfound();
  const typeF = (v) => esc(`${v} ${db.typeByCode.get(v)?.name_ja ?? ''}`);
  const variants = db.classVariants.get(c.id) ?? [];
  const ships = db.shipsByClass.get(c.id) ?? [];
  const gear = fGear(db);
  const specs = SPEC_FIELDS.map(([k, label, unit]) => {
    const claims = c.specs?.[k];
    if (!claims) return [label, ''];
    const fmt = k === 'propulsion' ? fText : k === 'power' ? fPower : k === 'range' ? fRange : fNum(unit);
    return claimsRow(label, claims, { fmt, list: k === 'range' });
  });
  const sensors = [['radar', 'レーダー'], ['sonar', 'ソナー'], ['ew', '電子戦'], ['fire_control', '射撃管制']]
    .map(([k, label]) => claimsRow(label, c.sensors?.[k], { fmt: gear, list: true }));
  const html = join([
    head(esc(nameOf(db, c.id)), join([esc(currentValues(c.name_nato).join('／')), statusesHtml(c.status)], ' '), kickerOf(c, `<span class="mono">${esc(firstValue(c.type) ?? '')}</span> 艦級`)),
    sec('概要', kv([
      claimsRow('名前', c.name_ja, { fmt: fText }),
      claimsRow('艦種', c.type, { fmt: typeF }),
      claimsRow('型式', c.name_local, { fmt: fText }),
      claimsRow('NATO 名', c.name_nato, { fmt: fText }),
      claimsRow('NATO 名（カタカナ）', c.name_nato_ja, { fmt: fText }),
      claimsRow('状態', c.status, { fmt: fStatus, qualOn: 'from' }),
      claimsRow('派生の元', c.variant_of, { fmt: fRef(db) }),
      ['派生', variants.map((v) => link(db, v.id)).join('・')],
      ['個艦', ships.length ? `<a href="${hashOf('ships', null, { class: c.id })}">${ships.length} 隻</a>` : ''],
    ]) + rowNote(c.note)),
    sec('諸元', kv(specs)),
    sec('建造所', c.builders ? renderClaims(c.builders, { fmt: fRef(db), list: true }) : ''),
    sec('武装', c.armament ? renderClaims(c.armament, { fmt: gear, list: true }) : ''),
    sec('搭載機器', kv(sensors)),
    sec('搭載機', c.aircraft ? renderClaims(c.aircraft, { fmt: gear, list: true }) : ''),
    sec('発艦の設備', c.aviation_facilities ? renderClaims(c.aviation_facilities, { fmt: gear, list: true }) : ''),
    sec('舟艇', c.boats ? renderClaims(c.boats, { fmt: gear, list: true }) : ''),
    sec('搭載力・補給能力', c.capacity ? renderClaims(c.capacity, { fmt: fCapacity, list: true }) : ''),
    sec('写真', galleryHtml(db.mediaFor.get(c.id), db.imgFiles)),
    sec(`個艦 ${ships.length}`, ships.length ? shipRows(db, ships, { showClass: false }) : ''),
  ]);
  return { title: nameOf(db, c.id), html };
}

// 個艦の一覧
function ships(db, route) {
  const p = route.params;
  const country = countryParam(p);
  const pool = db.ships.filter((s) => inCountry(db, s, country));
  const classOpts = sortClasses(db, db.classes.filter((c) => inCountry(db, c, country) && db.shipsByClass.has(c.id))).map((c) => [c.id, `${firstValue(c.type) ?? ''} ${nameOf(db, c.id)}`]);
  const statuses = STATUS_ORDER.filter((s) => pool.some((x) => currentValues(x.status).includes(s)));
  const unitOpts = [];
  const walkU = (u, d) => {
    unitOpts.push([u.id, nameOf(db, u.id), d]);
    for (const ch of db.unitChildren.get(u.id) ?? []) walkU(ch, d + 1);
  };
  for (const u of db.units.filter((x) => !x.parent && inCountry(db, x, country))) walkU(u, 0);
  const portOpts = [];
  const walkP = (pl, d) => {
    const has = [...placeDescendants(db, pl.id)].some((id) => (db.shipsByPort.get(id) ?? []).some((s) => inCountry(db, s, country)));
    if (!has) return;
    portOpts.push([pl.id, nameOf(db, pl.id), d]);
    for (const ch of db.placeChildren.get(pl.id) ?? []) walkP(ch, d + 1);
  };
  for (const pl of db.places.filter((x) => !x.part_of)) walkP(pl, 0);
  const html = `${listHead('個艦', country)}${filterForm('ships', [
    countrySelect(db, db.ships, country),
    selectHtml('class', '艦級', classOpts, p.class),
    selectHtml('status', '状態', statuses.map((s) => [s, STATUS_JA[s]]), p.status),
    unitOpts.length || p.unit ? selectHtml('unit', '所属', unitOpts, p.unit) : '',
    portOpts.length || p.port ? selectHtml('port', '母港', portOpts, p.port) : '',
    searchBox(p.q, '艦番号・艦名'),
  ])}<div id="results">${shipResults(db, p)}</div>`;
  return { title: listTitle('個艦', country), html };
}
function shipResults(db, p) {
  const country = countryParam(p);
  const units = p.unit ? unitDescendants(db, p.unit) : null;
  const ports = p.port ? placeDescendants(db, p.port) : null;
  const list = db.ships.filter((s) =>
    inCountry(db, s, country) &&
    (!p.class || (s.class ?? []).some((c) => c.v === p.class)) &&
    (!p.status || currentValues(s.status).includes(p.status)) &&
    (!units || (s.unit ?? []).some((c) => units.has(c.v))) &&
    (!ports || (s.homeport ?? []).some((c) => ports.has(c.v))) &&
    matches(shipText(s), p.q));
  return count(list.length) + shipRows(db, list);
}

// 個艦の頁
function ship(db, route) {
  const s = db.byId.get(route.id);
  if (!s || !/-ship-/.test(s.id)) return notfound();
  const ref = fRef(db);
  const html = join([
    head(esc(shipTitle(db, s)), join([currentValues(s.class).map((id) => link(db, id)).join('／'), statusesHtml(s.status)], ' '), kickerOf(s, '個艦')),
    sec('概要', kv([
      claimsRow('艦番号', s.hull_numbers, { fmt: fHull(db, s), qualOn: 'from' }),
      claimsRow('艦名', s.name_ja, { fmt: fText, qualOn: 'from' }),
      claimsRow('読み', s.name_ja_kana, { fmt: fText, qualOn: 'from' }),
      claimsRow('ピンイン', s.name_pinyin, { fmt: fText, qualOn: 'from' }),
      claimsRow('現地名', s.name_local, { fmt: fText, qualOn: 'from' }),
      claimsRow('ローマ字', s.name_latin, { fmt: fText, qualOn: 'from' }),
      claimsRow('艦級', s.class, { fmt: ref }),
      claimsRow('状態', s.status, { fmt: fStatus, qualOn: 'from' }),
      claimsRow('移管先', s.transferred_to, { fmt: fTransfer, qualOn: 'from' }),
      claimsRow('所属', s.unit, { fmt: ref, qualOn: 'from', compatible: unitCompatible(db) }),
      claimsRow('母港', s.homeport, { fmt: ref, qualOn: 'from' }),
      claimsRow('建造所', s.builder, { fmt: ref }),
      claimsRow('起工', s.laid_down, { fmt: fDate }),
      claimsRow('進水', s.launched, { fmt: fDate }),
      claimsRow('就役', s.commissioned, { fmt: fDate }),
      claimsRow('退役', s.decommissioned, { fmt: fDate }),
    ]) + rowNote(s.note)),
    sec('写真', galleryHtml(db.mediaFor.get(s.id), db.imgFiles)),
  ]);
  return { title: shipTitle(db, s), html };
}

// 装備
function eqGroupOf(kind) {
  return EQ_GROUPS.find((g) => g.kinds.includes(kind))?.key;
}
function eqList(db, route) {
  const p = route.params;
  const country = countryParam(p);
  const html = `${listHead('装備', country)}${filterForm('eq', [
    countrySelect(db, db.equipment, country),
    selectHtml('kind', '種類', EQ_GROUPS.map((g) => [g.key, g.label]), p.kind),
    searchBox(p.q, '名前・別名'),
  ])}<div id="results">${eqResults(db, p)}</div>`;
  return { title: listTitle('装備', country), html };
}
function eqResults(db, p) {
  const country = countryParam(p);
  const list = db.equipment.filter((e) =>
    inCountry(db, e, country) &&
    (!p.kind || (e.kind ?? []).some((k) => eqGroupOf(k.v) === p.kind)) && matches(eqText(e), p.q));
  return count(list.length) + eqRows(db, list);
}
function eqRows(db, list) {
  if (!list.length) return '<p class="none">該当なし</p>';
  const sorted = [...list].sort((a, b) => {
    const ka = Object.keys(EQ_KIND_JA).indexOf(firstValue(a.kind));
    const kb = Object.keys(EQ_KIND_JA).indexOf(firstValue(b.kind));
    return ka - kb || collator.compare(nameOf(db, a.id), nameOf(db, b.id));
  });
  return `<div class="rows eqs">${sorted.map((e) => {
    const alt = (e.names ?? []).filter((n) => ['designation', 'nato', 'export'].includes(n.v.kind)).map((n) => n.v.name);
    const used = new Set((db.eqUsedBy.get(e.id) ?? []).map((u) => u.cls.id)).size;
    const ns = Object.values(e.perf ?? {}).flat().some((c) => nonShipborneLabel(c.role));
    return `<a class="row" href="${hrefOf(e.id)}">
<span class="c-type">${esc(EQ_KIND_JA[firstValue(e.kind)] ?? '')}</span>
<span class="c-name">${esc(nameOf(db, e.id))}${ns ? ' <span class="chip chip-ns">艦載型以外の数字</span>' : ''}</span>
<span class="c-nato">${esc([...new Set(alt)].slice(0, 3).join('・'))}</span>
<span class="c-cnt">${used ? `<span class="num">${used}</span> 艦級` : ''}</span>
</a>`;
  }).join('')}</div>`;
}
function eq(db, route) {
  if (!route.id) return eqList(db, route);
  const e = db.byId.get(route.id);
  if (!e || !/-eq-/.test(e.id)) return notfound();
  const kinds = (e.kind ?? []).map((k) => k.v);
  const fk = (v) => esc(EQ_KIND_JA[v] ?? v);
  const perfClaims = Object.values(e.perf ?? {}).flat();
  const labels = [...new Set(perfClaims.map((c) => nonShipborneLabel(c.role)).filter(Boolean))];
  const known = new Set(PERF_FIELDS.map(([k]) => k));
  const perfRows = [
    ...PERF_FIELDS.map(([k, label, unit, shape]) => {
      const claims = e.perf?.[k];
      if (!claims) return [label, ''];
      const fmt = shape === 'range' ? fRangeT(unit) : shape === 'band' ? fBand : shape === 'date' ? fDate : shape === 'num' ? fNum(unit) : fText;
      return claimsRow(unit && shape !== 'range' && shape !== 'num' ? `${label}（${unit}）` : label, claims, { fmt, compatible: shape === 'range' ? rangeCompatible : undefined });
    }),
    ...Object.keys(e.perf ?? {}).filter((k) => !known.has(k)).map((k) => claimsRow(k, e.perf[k], { fmt: (v) => esc(JSON.stringify(v)) })),
  ];
  // 載せている艦級：この装備を指す claim と、同じ item のまとまり（割れの相手）をごと出す
  const byCls = new Map();
  for (const u of db.eqUsedBy.get(e.id) ?? []) {
    if (!byCls.has(u.cls.id)) byCls.set(u.cls.id, new Map());
    const fields = byCls.get(u.cls.id);
    const all = u.field === 'armament' ? u.cls.armament : u.cls.sensors[u.field.slice('sensors.'.length)];
    const group = u.claim.item !== undefined ? all.filter((x) => x.item === u.claim.item) : [u.claim];
    if (!fields.has(u.field)) fields.set(u.field, new Set());
    for (const x of group) fields.get(u.field).add(x);
  }
  const gear = fGear(db);
  const noSelf = (v, c) => gear(v, { ...c, equipment: (c.equipment ?? []).filter((x) => x !== e.id) });
  const usersHtml = [...byCls].map(([id, fields]) => `<div class="user"><div class="user-h">${link(db, id)}</div>${
    [...fields.values()].map((set) => {
      const all = [...set];
      return renderClaims(all, { fmt: noSelf, list: true });
    }).join('')}</div>`).join('');
  const fcUsers = db.eqFcUsers.get(e.id) ?? [];
  const variants = db.eqVariants.get(e.id) ?? [];
  const html = join([
    head(esc(nameOf(db, e.id)), join([kinds.map((k) => `<span class="lbl">${esc(EQ_KIND_JA[k] ?? k)}</span>`).join(''), labels.map((l) => `<span class="chip chip-ns">${esc(l)}の数字あり</span>`).join('')], ' '), '装備'),
    sec('概要', kv([
      claimsRow('種類', e.kind, { fmt: fk }),
      claimsRow('名前', e.name_ja, { fmt: fText }),
      claimsRow('別名', e.names, { fmt: fName, list: true }),
      claimsRow('中国名の読み', e.name_reading, { fmt: fReading, list: true }),
      claimsRow('派生の元', e.variant_of, { fmt: fRef(db) }),
      ['派生', variants.map((v) => link(db, v.id)).join('・')],
      claimsRow('射撃管制レーダー', e.fire_control_radar, { fmt: fRef(db) }),
      ['組む砲', fcUsers.map((v) => link(db, v.id)).join('・')],
    ]) + rowNote(e.note)),
    sec('性能', (labels.length ? `<p class="ns-note">${labels.map((l) => `<span class="chip chip-ns">${esc(l)}</span>`).join('')}<span>の札の値は艦載型の数字ではない</span></p>` : '') + kv(perfRows)),
    sec(`載せている艦級 ${byCls.size}`, usersHtml),
    sec('写真', galleryHtml(db.mediaFor.get(e.id), db.imgFiles)),
  ]);
  return { title: nameOf(db, e.id), html };
}

// 場所
function places(db, route) {
  const p = route.params;
  const country = countryParam(p);
  const html = `${listHead('場所', country)}${filterForm('places', [countrySelect(db, db.places, country)])}<div id="results">${placeResults(db, p)}</div>`;
  return { title: listTitle('場所', country), html };
}
function placeResults(db, p) {
  const country = countryParam(p);
  const mine = (r) => inCountry(db, r, country);
  const node = (pl, depth) => {
    const ids = placeDescendants(db, pl.id);
    const nShips = new Set([...ids].flatMap((id) => (db.shipsByPort.get(id) ?? []).filter(mine).map((s) => s.id))).size;
    const nUnits = new Set([...ids].flatMap((id) => (db.unitsByPlace.get(id) ?? []).filter(mine).map((u) => u.id))).size;
    const nCls = (db.classesByBuilder.get(pl.id) ?? []).filter(mine).length;
    const counts = join([nShips ? `艦 <span class="num">${nShips}</span>` : '', nUnits ? `部隊 <span class="num">${nUnits}</span>` : '', nCls ? `艦級 <span class="num">${nCls}</span>` : ''], ' ');
    const kids = (db.placeChildren.get(pl.id) ?? []).filter(mine).map((ch) => node(ch, depth + 1)).join('');
    return `<a class="row d${Math.min(depth, 3)}" href="${hrefOf(pl.id)}"><span class="c-name">${esc(nameOf(db, pl.id))}</span><span class="c-cnt">${counts}</span></a>${kids}`;
  };
  const tops = db.places.filter((x) => !x.part_of && mine(x));
  const bases = tops.filter((x) => firstValue(x.kind) !== 'shipyard').sort((a, b) => collator.compare(nameOf(db, a.id), nameOf(db, b.id)));
  const yards = tops.filter((x) => firstValue(x.kind) === 'shipyard').sort((a, b) => collator.compare(nameOf(db, a.id), nameOf(db, b.id)));
  return join([
    count(db.places.filter(mine).length),
    sec('港・基地', bases.length ? `<div class="rows tree">${bases.map((x) => node(x, 0)).join('')}</div>` : ''),
    sec('造船所', yards.length ? `<div class="rows tree">${yards.map((x) => node(x, 0)).join('')}</div>` : ''),
  ]) || '<p class="none">該当なし</p>';
}
function place(db, route) {
  const pl = db.byId.get(route.id);
  if (!pl || !/-place-/.test(pl.id)) return notfound();
  const ids = placeDescendants(db, pl.id);
  const ships = [...new Map([...ids].flatMap((id) => db.shipsByPort.get(id) ?? []).map((s) => [s.id, s])).values()];
  const units = [...new Map([...ids].flatMap((id) => db.unitsByPlace.get(id) ?? []).map((u) => [u.id, u])).values()];
  const built = db.classesByBuilder.get(pl.id) ?? [];
  const kids = db.placeChildren.get(pl.id) ?? [];
  const html = join([
    head(esc(nameOf(db, pl.id)), esc(PLACE_KIND_JA[firstValue(pl.kind)] ?? ''), '場所'),
    sec('概要', kv([
      claimsRow('種類', pl.kind, { fmt: (v) => esc(PLACE_KIND_JA[v] ?? v) }),
      claimsRow('名前', pl.name_ja, { fmt: fText }),
      claimsRow('現地名', pl.name_local, { fmt: fText }),
      claimsRow('含む区域', pl.part_of, { fmt: fRef(db) }),
      ['中の場所', kids.map((k) => link(db, k.id)).join('・')],
    ]) + rowNote(pl.note)),
    sec(`部隊 ${units.length}`, units.length ? `<div class="rows">${units.map((u) => `<a class="row" href="${hrefOf(u.id)}"><span class="c-name">${esc(nameOf(db, u.id))}</span><span class="c-sub">${esc(firstValue(u.echelon) ?? '')}</span></a>`).join('')}</div>` : ''),
    sec(`母港の個艦 ${ships.length}`, ships.length ? shipRows(db, ships) : ''),
    sec(`建造した艦級 ${built.length}`, built.length ? classRows(db, sortClasses(db, built)) : ''),
  ]);
  return { title: nameOf(db, pl.id), html };
}

// 部隊
function units(db, route) {
  const p = route.params;
  const country = countryParam(p);
  const html = `${listHead('部隊', country)}${filterForm('units', [countrySelect(db, db.units, country)])}<div id="results">${unitResults(db, p)}</div>`;
  return { title: listTitle('部隊', country), html };
}
function unitResults(db, p) {
  const country = countryParam(p);
  const node = (u, depth) => {
    const n = new Set([...unitDescendants(db, u.id)].flatMap((id) => (db.shipsByUnit.get(id) ?? []).map((s) => s.id))).size;
    const kids = (db.unitChildren.get(u.id) ?? []).map((ch) => node(ch, depth + 1)).join('');
    return `<a class="row d${Math.min(depth, 4)}" href="${hrefOf(u.id)}"><span class="c-name">${esc(nameOf(db, u.id))}</span><span class="c-sub">${esc(firstValue(u.echelon) ?? '')}</span><span class="c-cnt">${n ? `<span class="num">${n}</span> 隻` : ''}</span></a>${kids}`;
  };
  const list = db.units.filter((u) => inCountry(db, u, country));
  const tops = db.units.filter((u) => !u.parent && inCountry(db, u, country));
  return count(list.length) + `<div class="rows tree">${tops.map((u) => node(u, 0)).join('')}</div>`;
}
function unit(db, route) {
  const u = db.byId.get(route.id);
  if (!u || !/-unit-/.test(u.id)) return notfound();
  const ids = unitDescendants(db, u.id);
  const ships = [...new Map([...ids].flatMap((id) => db.shipsByUnit.get(id) ?? []).map((s) => [s.id, s])).values()];
  const kids = db.unitChildren.get(u.id) ?? [];
  const path = unitPath(db, u.id).map((x) => link(db, x.id)).join(' <span class="sep">›</span> ');
  const html = join([
    head(esc(nameOf(db, u.id)), path, kickerOf(u, esc(firstValue(u.echelon) ?? '部隊'))),
    sec('概要', kv([
      claimsRow('名前', u.name_ja, { fmt: fText, qualOn: 'from' }),
      claimsRow('現地名', u.name_local, { fmt: fText, qualOn: 'from' }),
      claimsRow('英語名', u.name_en, { fmt: fText, qualOn: 'from' }),
      claimsRow('階層', u.echelon, { fmt: fText }),
      claimsRow('上の部隊', u.parent, { fmt: fRef(db), qualOn: 'from' }),
      claimsRow('駐屯地', u.garrison, { fmt: fRef(db), qualOn: 'from' }),
      claimsRow('任務', u.mission, { fmt: fText, list: true }),
      ['下の部隊', kids.map((k) => link(db, k.id)).join('・')],
    ]) + rowNote(u.note)),
    sec(`個艦 ${ships.length}`, ships.length ? shipRows(db, ships, { showPort: true }) : ''),
  ]);
  return { title: nameOf(db, u.id), html };
}

// 出典
function sources(db, route) {
  const p = route.params;
  const html = `${head('出典')}${filterForm('sources', [
    selectHtml('kind', '種類', Object.entries(SOURCE_KIND_JA), p.kind),
    searchBox(p.q, '記号・名前'),
  ])}<div id="results">${sourceResults(db, p)}</div>`;
  return { title: '出典', html };
}
function sourceResults(db, p) {
  const list = db.sources.filter((s) => (!p.kind || s.kind === p.kind) && matches(norm([s.id, s.title, s.url].join(' ')), p.q));
  return count(list.length) + `<div class="rows srcs">${list.map((s) => `<a class="row" href="${hrefOf(s.id)}">
<span class="c-hull">${esc(s.id)}</span>
<span class="c-name">${esc(s.title)}</span>
<span class="c-sub">${esc(SOURCE_KIND_JA[s.kind] ?? s.kind)}・${esc(s.retrieved)}</span>
</a>`).join('')}</div>`;
}
function source(db, route) {
  const s = db.sourceById.get(route.id);
  if (!s) return notfound();
  const uses = [...(db.srcUses.get(s.id) ?? [])];
  const groups = [['-cls-', '艦級'], ['-ship-', '個艦'], ['-eq-', '装備'], ['-unit-', '部隊'], ['-place-', '場所']]
    .map(([k, t]) => [t, uses.filter((id) => id.includes(k))]).filter(([, l]) => l.length);
  const html = join([
    head(esc(s.title), `<span class="mono">${esc(s.id)}</span>`, '出典'),
    sec('概要', kv([
      ['記号', `<span class="mono">${esc(s.id)}</span>`],
      ['種類', esc(SOURCE_KIND_JA[s.kind] ?? s.kind)],
      ['名前', esc(s.title)],
      ['URL', s.url ? extLink(s.url) : ''],
      ['取得日', esc(s.retrieved)],
      ['版', s.revision ? esc(s.revision) : ''],
      ['言語', esc(s.lang ?? '')],
      ['利用条件', esc(s.license ?? '')],
      ['注', esc(s.note ?? '')],
    ])),
    ...groups.map(([t, l]) => sec(`使っている${t} ${l.length}`, `<div class="links">${l.map((id) => link(db, id)).join('')}</div>`)),
  ]);
  return { title: s.id, html };
}

// サイトについて
function about() {
  const html = join([
    head('このサイトについて'),
    sec('読み方', `<dl class="kv legend">
<dt>確度</dt><dd><span class="cf cf-high">高</span> 公式・メーカー・輸出元の数字 <span class="cf cf-medium">中</span> 信頼できる二次資料（Wikipedia を含む） <span class="cf cf-low">低</span> 推定・出どころの分からない数字・「主張」「要出典」と書かれた数字・Wikipedia の中で割れる数字</dd>
<dt>出典</dt><dd><a class="src" href="${hashOf('sources')}">WE-055</a> のような記号。指すと記事名、押すと出典の頁（記事名・URL・取得日・利用条件）</dd>
<dt>時点</dt><dd><span class="asof">2026-12-10</span> その情報の時点</dd>
<dt>割れ</dt><dd><span class="split-badge">割れ</span> 出典どうしで値が違う。片方に寄せず両方を並べる</dd>
<dt>役目</dt><dd><span class="chip">甲板</span> 同じ項目で両方正しい値（全長と甲板長、改装前と改装後など）</dd>
<dt>札</dt><dd><span class="chip chip-ns">陸上型</span><span class="chip chip-ns">輸出型</span><span class="chip chip-ns">空中発射型</span> 艦載型の数字の公表が無く、その型の数字を載せたもの</dd>
<dt>選択</dt><dd><span class="chip chip-choice">積み方</span> 並んだ積み方のいずれか 1 つ</dd>
<dt>約・以上・以下</dt><dd>出典の書き方のまま。数を丸めず、幅の真ん中も取らない</dd>
<dt>幅</dt><dd>12,000〜13,000 t のように両端を出す</dd>
<dt>期間</dt><dd>「A から B まで」。A を含み B を含まない</dd>
<dt>日付</dt><dd>分かる細かさまで（年・年月・年月日）。頃・以前・以後は出典の書き方</dd>
<dt>前提</dt><dd>射程・探知距離の目標（種類・RCS）。書かれていなければ「前提なし」</dd>
<dt>注</dt><dd>押すと補足が開く</dd>
</dl>`),
    sec('利用条件', `<p>データの多くは Wikipedia の記事を元に変更して作成しました（値を抜き出し、日本語に訳し、表の形に組み替え、複数の記事の値を並べています）。Wikipedia を元にしたデータは ${extLink('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0')} で公開します。元の記事は各値の出典の記号からたどれます。著作者は各記事の履歴で示されます。</p>
<p>Wikipedia 以外の出典の利用条件は、出典の頁に書いています。運営の推定・まとめは出典の種類を「推定・まとめ」にしています。</p>
<p>データの JSON：<a href="data/classes.json">classes</a>・<a href="data/ships.json">ships</a>・<a href="data/equipment.json">equipment</a>・<a href="data/units.json">units</a>・<a href="data/places.json">places</a>・<a href="data/sources.json">sources</a>・<a href="data/media.json">media</a></p>`),
    sec('写真', `<p>写真は参考です。Wikimedia Commons の写真を縮小して、このサイトから出しています。データの利用条件でなく、写真ごとの利用条件で使えます。</p>
<ul class="plain">
<li>写真の下に作者の表示（credit）、利用条件（条文への link）、元の頁への link を出します</li>
<li>CC の 3.0 以前の写真は題（ファイル名）も出します</li>
<li>縮小のほかは加工せず、切り抜きません。透かしは消しません</li>
<li>写真を押すと Commons の写真の頁が開きます。読み込めない写真は、画像の代わりにその旨を出します（作者の表示と元の頁への link は残します）</li>
<li>「写っている物」を開くと、確度・根拠・目視の有無が見られます</li>
</ul>`),
    sec('外部への通信', `<p>写真は公開のときに取り込んで、このサイトから出します。閲覧のときに Wikimedia などの外部には接続しません。外部のスクリプト・フォント・計測も使いません。外部への接続は、利用条件・元の頁・出典の link を押したときだけです。</p>`),
  ]);
  return { title: 'このサイトについて', html };
}

export function notfound() {
  return { title: '見つかりません', html: `${head('見つかりません')}<p><a href="${hashOf('home')}">最初の頁へ</a></p>`, notfound: true };
}

/** 頁の名 → 描く関数 */
export const VIEWS = {
  home, search, classes, class: cls, ships, ship, eq, places, place, units, unit, sources, source, about,
  notfound: () => notfound(),
};
/** 絞り込みの結果だけを描く関数（一覧の頁） */
export const RESULTS = {
  classes: classResults, ships: shipResults, eq: eqResults, places: placeResults, units: unitResults, sources: sourceResults, search: searchResults,
};

/** route → { title, html } */
export function render(db, route) {
  const v = VIEWS[route.page] ?? VIEWS.notfound;
  return v(db, route);
}
