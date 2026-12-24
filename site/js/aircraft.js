// 航空機：機種の一覧（#/aircraft）と、国ごとの長い頁（#/aircraft/<ID>。種類の順に機種の節が並び、開いた機種へ飛ぶ）。
// 節の見出し・立体・要点・飛ぶ札・写真・解説・畳み・出典の出し方と、下の帯・目次は、艦級の長い頁（book.js・app.js）と同じ。載せている艦級は、艦級の搭載機の名前から引く（データは変えない）。
import { esc, join } from './html.js';
import { hashOf, hrefOf, countryParams, routeCountry } from './route.js';
import { renderClaims, numText, numQual, confBadge, claimGroups, firstValue, withSourceCountry } from './claims.js';
import { rowList } from './finder.js';
import { AC_KIND_JA, AC_NAME_KIND_JA, AC_SPEC_FIELDS, countryInfo } from './labels.js';
import { nameOf, acIdOf } from './db.js';
import { galleryHtml } from './media.js';
import { holoHtml } from './profile.js';
import { sec, kv, claimsRow, rowNote, statusesHtml, fText, fNum, fDate, fStatus, fReading, collator, link } from './parts.js';
import { sizeLink, fold, articleHtml, srcSummaryHtml, sideOf, claimCount, holoEstimate, articleEstimate, EST } from './book.js';

/** 国の機種（種類の順 → 名の順） */
export function aircraftOf(db, country) {
  const order = Object.keys(AC_KIND_JA);
  return (db.aircraft ?? []).filter((a) => a.country === country)
    .sort((a, b) => order.indexOf(firstValue(a.kind)) - order.indexOf(firstValue(b.kind)) || collator.compare(nameOf(db, a.id), nameOf(db, b.id)));
}

/** 国の機種を種類ごとに分けた並び：{ kind, ja, list } */
export const aircraftGroups = (db, country) => {
  const list = aircraftOf(db, country);
  return Object.entries(AC_KIND_JA).map(([kind, ja]) => ({ kind, ja, list: list.filter((a) => firstValue(a.kind) === kind) })).filter((g) => g.list.length);
};

/** 機種の別名のうち、その種類の先頭 */
const alias = (a, kind) => a.names?.find((c) => c.v.kind === kind)?.v.name ?? '';

/** 機種の一覧の行 */
export function aircraftRows(db, list) {
  return `<div class="rows classes">${list.map((a) => `<a class="row" href="${esc(hrefOf(a.id))}">
<span class="c-type">${esc(alias(a, 'designation'))}</span>
<span class="c-name">${esc(nameOf(db, a.id))}</span>
<span class="c-nato">${esc(AC_KIND_JA[firstValue(a.kind)] ?? '')}</span>
<span class="c-st">${statusesHtml(a.status)}</span>
</a>`).join('')}</div>`;
}

/** 要点の札 */
const FACTS = ['length_m', 'span_m', 'rotor_diameter_m', 'height_m', 'weight_max_to_kg', 'speed_mach', 'speed_kmh', 'combat_radius_km', 'range_km', 'endurance_h'];
const FACTS_MAX = 6;
function factsHtml(db, a) {
  const label = new Map(AC_SPEC_FIELDS.map(([k, l, u]) => [k, [l, u]]));
  const tiles = FACTS.filter((k) => a.specs?.[k]?.length && !(k === 'speed_kmh' && a.specs.speed_mach)).slice(0, FACTS_MAX).map((k) => {
    const [l, u] = label.get(k);
    const x = a.specs[k][0];
    const own = a.specs[k].filter((c) => c.role === x.role);
    return `<div class="fact"><dt>${esc(l)}</dt><dd>${esc(numQual(numText(x.v, u), x.qualifier))}<span class="fact-m">${confBadge(x.conf)}${claimGroups(own).some((g) => g.split) ? '<span class="split-badge">割れ</span>' : ''}${x.role ? `<span class="lbl">${esc(x.role)}</span>` : ''}</span></dd></div>`;
  });
  const go = [
    db.articles?.get(a.id)?.length && ['art', '解説'],
    Object.keys(a.specs ?? {}).length && ['specs', '諸元'],
    a.armament?.length && ['arm', '武装'],
    a.sensors?.length && ['sens', '搭載機器'],
    a.variants?.length && ['var', '派生型'],
    carriersOf(db, a.id).length && ['ships', '載せている艦'],
  ].filter(Boolean);
  return `<div class="facts">${go.length ? `<div class="facts-go" role="group" aria-label="この機種の中で飛ぶ">${sizeLink(db, a.id)}${go.map(([k, l]) => `<button type="button" data-go="${k}">${esc(l)}</button>`).join('')}</div>` : ''}${tiles.length ? `<dl class="facts-l">${tiles.join('')}</dl>` : ''}</div>`;
}

/** 載せている艦級：[艦級, 搭載機の claim の並び]（名前がこの機種か派生の名に当たる物） */
export function carriersOf(db, id) {
  return db.classes.map((c) => [c, (c.aircraft ?? []).filter((x) => String(x.v?.name).split('／').some((n) => acIdOf(db, n, c.country) === id))]).filter(([, l]) => l.length);
}

/** 畳んだ節の見出しの横の要約 */
const digest = (list) => esc([...new Set(list.filter(Boolean))].join('・'));
const specDigest = (a) => digest([['length_m', '全長 ', 'm'], ['span_m', '全幅 ', 'm'], ['rotor_diameter_m', '回転翼 ', 'm']].map(([k, l, u]) => {
  const x = a.specs?.[k]?.[0];
  return x && `${l}${numQual(numText(x.v, u), x.qualifier)}`;
}));

function body(db, a) {
  const name = nameOf(db, a.id);
  const arm = (v, c) => `<span class="sect">${esc(v.section)}</span> <span class="nm">${esc(v.name)}</span>${(c.equipment ?? []).map((e) => ` <a class="eqlink" href="${esc(hrefOf(e, a.country))}">${esc(nameOf(db, e))}</a>`).join('')}`;
  const specs = AC_SPEC_FIELDS.map(([k, l, u]) => claimsRow(l, a.specs?.[k], { fmt: k === 'engine' ? fText : fNum(u) }));
  const ships = carriersOf(db, a.id);
  return join([
    holoHtml(a.id, db.holo?.get(a.id), name),
    factsHtml(db, a),
    galleryHtml(db.mediaFor.get(a.id), db.imgFiles),
    articleHtml(db, a.id),
    sec('概要', kv([
      claimsRow('種類', a.kind, { fmt: (v) => esc(AC_KIND_JA[v] ?? v) }),
      claimsRow('統幕の呼び名', a.name_jso, { fmt: fText }),
      claimsRow('名前', a.name_ja, { fmt: fText }),
      claimsRow('別名', a.names?.filter((c) => c.v.kind !== 'variant'), { fmt: (v) => `${esc(v.name)} <span class="lbl">${esc(AC_NAME_KIND_JA[v.kind] ?? v.kind)}</span>`, list: true }),
      claimsRow('読み', a.name_reading, { fmt: fReading, list: true }),
      claimsRow('使っている軍', a.operators, { fmt: fText, list: true }),
      claimsRow('状態', a.status, { fmt: fStatus, qualOn: 'from' }),
      claimsRow('製造', a.maker, { fmt: fText }),
      claimsRow('元の機体', a.derived_from, { fmt: fText }),
      claimsRow('初飛行', a.first_flight, { fmt: fDate }),
      claimsRow('配備', a.in_service, { fmt: fDate }),
      claimsRow('保有', a.inventory, { fmt: fNum('機') }),
      claimsRow('生産', a.built, { fmt: fNum('機') }),
    ]) + rowNote(a.note)),
    fold('諸元', kv(specs), specDigest(a), 'specs'),
    fold('武装', a.armament ? renderClaims(a.armament, { fmt: arm, list: true }) : '', digest((a.armament ?? []).map((c) => c.v.name)), 'arm'),
    fold('搭載機器', a.sensors ? renderClaims(a.sensors, { fmt: fText, list: true }) : '', digest((a.sensors ?? []).map((c) => c.v)), 'sens'),
    fold('派生型', a.variants ? kv(a.variants.map((c) => [c.v.name, `${esc(c.v.text)} <span class="meta">${confBadge(c.conf)}</span>`])) : '', digest((a.variants ?? []).map((c) => c.v.name)), 'var'),
    ships.length ? sec(`載せている艦 ${ships.length}`, kv(ships.map(([c, l]) => [firstValue(c.name_local) ?? '艦級', `${link(db, c.id)} ${renderClaims(l, { fmt: (v, x) => `${esc(v.name)}${v.count !== undefined ? ` <span class="n">×${esc(numQual(numText(v.count), x.qualifier))}</span>` : ''}`, list: true })}`])), 'sec-wide').replace('<section ', '<section data-k="ships" ') : '',
    srcSummaryHtml(db, [a, db.articles?.get(a.id) ?? []], a.country),
  ]);
}

/** 節の中身の HTML（見えてきた所から描く）。機種でなければ空 */
export function aircraftBody(db, id) {
  const a = db.byId.get(id);
  return a && /-ac-/.test(a.id) ? withSourceCountry(a.country, () => body(db, a)) : '';
}
/** 飛ぶ先（book.js の locate と同じ形）。その国の機種でなければ null */
export function locateAircraft(db, id, country) {
  if (id === 'top') return { sec: null, row: id };
  const a = db.byId.get(id);
  return a && /-ac-/.test(a.id) && a.country === country ? { sec: id, row: id } : null;
}

/** 中身の高さの見込み（px）：[狭い画面, 広い画面]。係数の並びは EST.cls と同じ（本体・使わない・値 1 つ・写真があれば） */
const AC_EST = { narrow: [660, 0, 39, 210], wide: [470, 0, 37, 75] };
function estimate(db, a) {
  const n = claimCount([a.kind, a.name_jso ?? [], a.name_ja ?? [], a.names ?? [], a.operators ?? [], a.inventory ?? [], a.status ?? [], a.maker ?? [], a.first_flight ?? [], a.in_service ?? [], a.built ?? []]);
  const photo = (db.mediaFor.get(a.id) ?? []).length ? 1 : 0;
  const h = db.holo?.get(a.id);
  const ships = carriersOf(db, a.id).length;
  return ['narrow', 'wide'].map((w, i) => Math.round(AC_EST[w][0] + AC_EST[w][2] * n + AC_EST[w][3] * photo + 60 * ships + (h ? holoEstimate(h, EST.holo[w], i) : 0) + articleEstimate(db, a.id, EST.art[w])));
}

const listHref = (country) => esc(hashOf('aircraft', null, countryParams(country)));
/** 国の航空機の長い頁の骨組み */
export function aircraftSkeleton(db, country) {
  const info = countryInfo(country);
  return `<div class="book ac-book" id="top" data-side="${sideOf(country)}">
<header class="ph-head"><div class="kicker">${esc(info.name)}</div><h1>航空機</h1></header>
${aircraftGroups(db, country).map((g) => `<section class="bk-type"><h2 class="bk-th"><span class="bk-tja">${esc(g.ja)}</span><span class="bk-n">${g.list.length} 機種</span></h2>
${g.list.map((a) => {
    const [n, w] = estimate(db, a);
    return `<section class="bk-cls" id="${esc(a.id)}"><nav class="crumbs" aria-label="道筋"><a href="${esc(hashOf('home', null, countryParams(country)))}">${esc(info.name)}</a><span class="sep">›</span><a href="${listHref(country)}">航空機</a><span class="sep">›</span><span>${esc(g.ja)}</span></nav>
<h3 class="bk-h"><a class="anchor" href="${esc(hrefOf(a.id))}" aria-label="この場所へのリンク">#</a><span class="bk-name">${esc(nameOf(db, a.id))}</span><span class="bk-meta">${statusesHtml(a.status)}</span></h3><div class="bk-body" data-fill="${esc(a.id)}" data-est="${n}" data-estw="${w}"></div></section>`;
  }).join('\n')}
</section>`).join('\n')}
</div>`;
}

/** 機種の一覧（探す画面の「艦級から」と同じ形） */
function aircraftList(db, country) {
  const groups = aircraftGroups(db, country);
  const html = `<header class="ph-head"><div class="kicker">${esc(countryInfo(country).name)}</div><h1>探す</h1></header>
<div class="conds"><a class="cond" href="${esc(hashOf('home', null, countryParams(country)))}" title="この条件を外す">航空機から<span class="x" aria-hidden="true">×</span></a></div>
${groups.map((g) => `<section class="fstep"><h2>${esc(g.ja)}</h2>${rowList(g.list.map((a) => ({ href: esc(hrefOf(a.id)), name: esc(nameOf(db, a.id)), side: statusesHtml(a.status), off: firstValue(a.status) === 'retired' })))}</section>`).join('') || '<p class="none">この国の機種はまだありません</p>'}`;
  return { title: '航空機', html };
}

/** #/aircraft（一覧）と #/aircraft/<ID>（長い頁のその機種）。ID が無い機種なら null */
export function aircraftView(db, route) {
  if (!route.id) return aircraftList(db, routeCountry(route));
  const a = db.byId.get(route.id);
  if (!a || !/-ac-/.test(a.id)) return null;
  return { title: nameOf(db, a.id), html: aircraftSkeleton(db, a.country), jump: a.id, book: true, kind: 'aircraft', country: a.country };
}
