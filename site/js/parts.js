// 頁の部品と値の整形（艦級・個艦・装備の節、検索、部隊・場所の頁で共に使う）。
import { esc, join } from './html.js';
import { hrefOf, hashOf, countryParams } from './route.js';
import {
  renderClaims, numText, numQual, dateText, dateQual, fmtN, currentValues, firstValue, nonShipborneLabel,
} from './claims.js';
import { STATUS_JA, EQ_KIND_JA, NAME_KIND_JA, CAPACITY_KIND_JA, SERVICE_JA, DEFAULT_COUNTRY, countryInfo } from './labels.js';
import { nameOf, eqHome, unitPath, shipHull, acIdOf } from './db.js';
import { gearKey, gearIndex } from './gear.js';
import { shipParts, hullText, hullNumberText } from './names.js';

// ---- 小さな部品 ----

/** 行への link。country は長い頁の国（装備・出典の飛ぶ先をその国の頁にする） */
export const link = (db, id, country) => (db.byId.has(id) ? `<a href="${hrefOf(id, eqHome(db, id, country))}">${esc(nameOf(db, id))}</a>` : `<span class="mono">${esc(id)}</span>`);
export const sec = (title, body, cls = '') => (body ? `<section class="sec${cls ? ` ${cls}` : ''}"><h2>${esc(title)}</h2>${body}</section>` : '');
export const kv = (rows) => {
  const rs = rows.filter(([, v]) => v);
  return rs.length ? `<dl class="kv">${rs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : '';
};
export const claimsRow = (label, claims, o) => [label, claims && claims.length ? renderClaims(claims, o) : ''];
export const head = (title, sub = '', kicker = '') => `<header class="ph-head">${kicker ? `<div class="kicker">${kicker}</div>` : ''}<h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</header>`;
export const rowNote = (note) => (note ? `<details class="note rownote"><summary>補足</summary><span>${esc(note)}</span></details>` : '');
export const norm = (s) => String(s ?? '').normalize('NFKC').toLowerCase();
export const count = (n) => `<div class="count"><span class="num">${fmtN(n)}</span> 件</div>`;
export const statusHtml = (v) => `<span class="st st-${esc(v)}">${esc(STATUS_JA[v] ?? v)}</span>`;
export const statusesHtml = (claims) => currentValues(claims).map(statusHtml).join('');

export function selectHtml(name, label, options, value) {
  const opts = options.map(([v, t, depth = 0]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${'　'.repeat(depth)}${esc(t)}</option>`).join('');
  return `<label class="fld"><span>${esc(label)}</span><select name="${esc(name)}" data-f>${`<option value="">すべて</option>`}${opts}</select></label>`;
}
export function searchBox(value, placeholder) {
  return `<label class="fld fld-q"><span>文字</span><input type="search" name="q" data-f value="${esc(value ?? '')}" placeholder="${esc(placeholder)}" autocomplete="off" spellcheck="false"></label>`;
}
export const filterForm = (list, fields) => `<form class="filters" data-list="${list}" role="search">${fields.join('')}</form>`;

// ---- 値の整形 ----

export const fText = (v) => esc(v);
export const fNum = (unit) => (v, c) => esc(numQual(numText(v, unit), c.qualifier));
export const fDate = (v, c) => esc(dateQual(dateText(v), c.qualifier));
export const fRef = (db, country) => (v) => link(db, v, country);
export const fStatus = (v) => statusHtml(v);
export const fPower = (v, c) => esc(numQual(numText(v.value, v.unit), c.qualifier));
export function fRange(v, c) {
  const d = v.nmi !== undefined ? numText(v.nmi, 'nmi') : numText(v.km, 'km');
  return esc(numQual(d, c.qualifier) + (v.at_kn !== undefined ? `（${numText(v.at_kn, 'kn')}）` : ''));
}
export const countText = (n, c) => `×${numQual(numText(n), c.qualifier)}`;

/** 武装・搭載機器・搭載機・発艦・舟艇の 1 項目（country は長い頁の国。装備への link をその国の頁にする） */
export const fGear = (db, country) => (v, c) => {
  const parts = [];
  if (v.section) parts.push(`<span class="sect">${esc(v.section)}</span>`);
  // 性能の節の無い装備は、名前から「この装備を載せている艦級」へ（総称には付けない）
  const g = c.equipment?.length ? null : gearIndex(db).get(gearKey(v.name));
  // 航空機の頁のある機種は、名前からその頁へ（「殲-15／殲-35」は ／ ごと）
  const whole = acIdOf(db, v.name, country), planes = whole ? [[v.name, whole]] : String(v.name).split('／').map((n) => [n, acIdOf(db, n, country)]);
  const label = planes.some(([, id]) => id) ? planes.map(([n, id]) => (id ? `<a class="glink" href="${esc(hrefOf(id))}">${esc(n)}</a>` : esc(n))).join('／') : g && !g.generic ? `<a class="glink" href="${esc(hashOf('find', null, { by: 'eq', ...countryParams(country), eq: g.key }))}">${esc(v.name)}</a>` : esc(v.name);
  parts.push(`<span class="nm">${label}${v.designation ? `<span class="des">（${esc(v.designation)}）</span>` : ''}</span>`);
  const nums = [];
  if (v.per_mount !== undefined) nums.push(`${numText(v.per_mount)} 連装`);
  if (v.cells !== undefined) nums.push(`${numText(v.cells)} セル`);
  if (v.barrels !== undefined) nums.push(`${numText(v.barrels)} 砲身`);
  if (v.count !== undefined) nums.push(countText(v.count, c));
  if (v.rounds !== undefined) nums.push(`${numText(v.rounds)} 発`);
  if (v.count === undefined && c.qualifier) nums.push(numQual('', c.qualifier).trim());
  if (nums.length) parts.push(`<span class="n">${esc(nums.join(' '))}</span>`);
  for (const e of c.equipment ?? []) parts.push(`<a class="eqlink" href="${hrefOf(e, country)}">${esc(nameOf(db, e))}</a>`);
  return parts.join(' ');
};
export function fCapacity(v, c) {
  const nums = [];
  if (v.count !== undefined) nums.push(countText(v.count, c));
  if (v.tonnage_t !== undefined) nums.push(numQual(numText(v.tonnage_t, 't'), v.count === undefined ? c.qualifier : undefined));
  return `<span class="sect">${esc(CAPACITY_KIND_JA[v.kind] ?? v.kind)}</span> <span class="nm">${esc(v.name)}</span> <span class="n">${esc(nums.join(' '))}</span>`;
}
/** 艦番号（country は個艦の国。接頭辞の書き方が国で違う） */
export const fHull = (db, country) => (v, c) => {
  let s = `<span class="hull">${esc(hullNumberText(country ?? 'CN', c.prefix, v))}</span>`;
  if (c.conflicts_with?.length) s += ` <span class="lbl">同じ番号：</span>${c.conflicts_with.map((id) => link(db, id)).join('・')}`;
  return s;
};
export function fTransfer(v) {
  const svc = v.country === 'CN' && v.service === 'coast_guard' ? '海警' : (SERVICE_JA[v.service] ?? v.service);
  return esc(join([v.country, svc, v.hull_number, v.name], ' '));
}
export function targetText(t) {
  if (!t) return '前提なし';
  return join([t.type, t.rcs_m2 !== undefined ? `RCS ${fmtN(t.rcs_m2)} m²` : ''], '・');
}
export const fRangeT = (unit) => (v, c) => `${esc(numQual(numText(v.value, unit), c.qualifier))} <span class="tgt">${esc(targetText(v.target))}</span>`;
export const fBand = (v) => esc(`${v.band} 帯（${v.system === 'nato' ? 'NATO' : 'IEEE'}）`);
/** 中国名の読み（鷹撃＝インジー、Yīngjī） */
export const fReading = (v) => `${esc(v.of)}＝${esc(v.kana)} <span class="lbl">${esc(v.pinyin)}</span>`;
export const fName = (v) => `${esc(v.name)} <span class="lbl">${esc(NAME_KIND_JA[v.kind] ?? v.kind)}</span>`;

// ---- 探す文字 ----

export function claimTexts(claims) {
  return (claims ?? []).map((c) => (typeof c.v === 'string' ? c.v : c.v?.name ?? '')).join(' ');
}
/** 艦番号の探す文字：接頭辞を続けた形と、画面の形（DDH 183・K-550） */
const hullWords = (s) => (s.hull_numbers ?? []).map((h) => `${h.prefix ?? ''}${h.v} ${hullNumberText(s.country ?? 'CN', h.prefix, h.v)}`).join(' ');
export function classText(db, c) {
  const hulls = (db.shipsByClass.get(c.id) ?? []).map(hullWords).join(' ');
  return norm([c.id, claimTexts(c.name_ja), claimTexts(c.name_local), claimTexts(c.name_nato), claimTexts(c.name_nato_ja), hulls].join(' '));
}
export function shipText(s) {
  return norm([s.id, hullWords(s), claimTexts(s.name_ja), claimTexts(s.name_latin), claimTexts(s.name_local), claimTexts(s.name_ja_kana), claimTexts(s.name_pinyin)].join(' '));
}
export function eqText(e) {
  return norm([e.id, claimTexts(e.name_ja), claimTexts(e.names), (e.name_reading ?? []).map((c) => c.v.kana).join(' ')].join(' '));
}
export const acText = (a) => norm([a.id, claimTexts(a.name_jso), claimTexts(a.name_ja), claimTexts(a.names), (a.name_reading ?? []).map((c) => c.v.kana).join(' ')].join(' '));
export const matches = (text, q) => !q || norm(q).split(/\s+/).filter(Boolean).every((w) => text.includes(w));

// ---- 並び ----

export const typeRank = (db) => {
  const order = new Map(db.shipTypes.map((t, i) => [t.code, i]));
  return (c) => order.get(firstValue(c.type)) ?? 999;
};
export const collator = new Intl.Collator('ja', { numeric: true });
export function sortClasses(db, list) {
  const rank = typeRank(db);
  return [...list].sort((a, b) => rank(a) - rank(b) || collator.compare(nameOf(db, a.id), nameOf(db, b.id)));
}
export function sortShips(db, list) {
  const rank = typeRank(db);
  return [...list].sort((a, b) => {
    const ca = db.byId.get(firstValue(a.class));
    const cb = db.byId.get(firstValue(b.class));
    return (ca ? rank(ca) : 999) - (cb ? rank(cb) : 999) || collator.compare(shipHull(a), shipHull(b)) || collator.compare(a.id, b.id);
  });
}

// ---- 一覧の行 ----

/** 部隊のツリーの上下にある値は、下（細かい方）だけを残す */
export function specificUnits(db, ids) {
  return ids.filter((a) => !ids.some((b) => b !== a && unitPath(db, b).some((u) => u.id === a)));
}

/** 国の名の札（全部の国をまとめて引く検索の行に付ける） */
const cty = (r) => `<span class="c-cty">${esc(countryInfo(r.country).name)}</span>`;

export function shipRows(db, ships, { showClass = true, showUnit = true, showPort = false, showCountry = false, sorted = false } = {}) {
  if (!ships.length) return '<p class="none">該当なし</p>';
  const rows = (sorted ? ships : sortShips(db, ships)).map((s) => {
    const cls = currentValues(s.class);
    const unit = specificUnits(db, currentValues(s.unit));
    const port = currentValues(s.homeport);
    const pt = shipParts(db, s);
    return `<a class="row" href="${hrefOf(s.id)}">
<span class="c-hull">${esc(hullText(pt) || '—')}</span>
<span class="c-name">${esc(pt.name ? `${pt.name}${pt.kana ? `（${pt.kana}）` : ''}` : pt.order ? `${pt.order}番艦` : '')}</span>
${showClass ? `<span class="c-cls">${showCountry ? cty(s) : ''}${esc(cls.map((id) => nameOf(db, id)).join('／'))}</span>` : ''}
<span class="c-st">${statusesHtml(s.status)}</span>
${showUnit ? `<span class="c-sub">${esc(unit.map((id) => nameOf(db, id)).join('／'))}</span>` : ''}
${showPort ? `<span class="c-sub">${esc(port.map((id) => nameOf(db, id)).join('／'))}</span>` : ''}
</a>`;
  });
  return `<div class="rows ships">${rows.join('')}</div>`;
}


export function classRows(db, list, { showCountry = false } = {}) {
  if (!list.length) return '<p class="none">該当なし</p>';
  return `<div class="rows classes">${list.map((c) => {
    const ships = db.shipsByClass.get(c.id) ?? [];
    const act = ships.filter((s) => currentValues(s.status).includes('active')).length;
    const code = firstValue(c.type);
    return `<a class="row" href="${hrefOf(c.id)}">
<span class="c-type">${esc(code ?? '')}</span>
<span class="c-name">${esc(nameOf(db, c.id))}</span>
<span class="c-nato">${showCountry ? cty(c) : ''}${esc(currentValues(c.name_nato).join('／'))}</span>
<span class="c-st">${statusesHtml(c.status)}</span>
<span class="c-cnt">${ships.length ? `<span class="num">${act}</span>／${ships.length}` : ''}</span>
</a>`;
  }).join('')}</div>`;
}


export function eqRows(db, list) {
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
    return `<a class="row" href="${hrefOf(e.id, eqHome(db, e.id, DEFAULT_COUNTRY))}">
<span class="c-type">${esc(EQ_KIND_JA[firstValue(e.kind)] ?? '')}</span>
<span class="c-name">${esc(nameOf(db, e.id))}${ns ? ' <span class="chip chip-ns">艦載型以外の数字</span>' : ''}</span>
<span class="c-nato">${esc([...new Set(alt)].slice(0, 3).join('・'))}</span>
<span class="c-cnt">${used ? `<span class="num">${used}</span> 艦級` : ''}</span>
</a>`;
  }).join('')}</div>`;
}
