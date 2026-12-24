// 航空機：機種の一覧（#/aircraft）と機種の頁（#/aircraft/<ID>）。1 機種 1 頁。
// 立体・写真・解説・出典の出し方は艦級の節と同じ部品を使う。載せている艦級は、艦級の搭載機の名前から引く（データは変えない）。
import { esc, join } from './html.js';
import { hashOf, hrefOf, countryParams, routeCountry } from './route.js';
import { renderClaims, numText, numQual, confBadge, claimGroups, firstValue, withSourceCountry } from './claims.js';
import { AC_KIND_JA, AC_NAME_KIND_JA, AC_SPEC_FIELDS, countryInfo } from './labels.js';
import { nameOf, acIdOf } from './db.js';
import { galleryHtml } from './media.js';
import { holoHtml } from './profile.js';
import { sec, kv, claimsRow, head, rowNote, statusesHtml, fText, fNum, fDate, fStatus, fReading, collator, link } from './parts.js';
import { fold, articleHtml, srcSummaryHtml } from './book.js';

/** 国の機種（種類の順 → 名の順） */
export function aircraftOf(db, country) {
  const order = Object.keys(AC_KIND_JA);
  return (db.aircraft ?? []).filter((a) => a.country === country)
    .sort((a, b) => order.indexOf(firstValue(a.kind)) - order.indexOf(firstValue(b.kind)) || collator.compare(nameOf(db, a.id), nameOf(db, b.id)));
}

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
function factsHtml(a) {
  const label = new Map(AC_SPEC_FIELDS.map(([k, l, u]) => [k, [l, u]]));
  const tiles = FACTS.filter((k) => a.specs?.[k]?.length && !(k === 'speed_kmh' && a.specs.speed_mach)).slice(0, FACTS_MAX).map((k) => {
    const [l, u] = label.get(k);
    const x = a.specs[k][0];
    const own = a.specs[k].filter((c) => c.role === x.role);
    return `<div class="fact"><dt>${esc(l)}</dt><dd>${esc(numQual(numText(x.v, u), x.qualifier))}<span class="fact-m">${confBadge(x.conf)}${claimGroups(own).some((g) => g.split) ? '<span class="split-badge">割れ</span>' : ''}${x.role ? `<span class="lbl">${esc(x.role)}</span>` : ''}</span></dd></div>`;
  });
  return tiles.length ? `<div class="facts"><dl class="facts-l">${tiles.join('')}</dl></div>` : '';
}

/** 載せている艦級：[艦級, 搭載機の claim の並び]（名前がこの機種か派生の名に当たる物） */
export function carriersOf(db, id) {
  return db.classes.map((c) => [c, (c.aircraft ?? []).filter((x) => String(x.v?.name).split('／').some((n) => acIdOf(db, n, c.country) === id))]).filter(([, l]) => l.length);
}

function body(db, a) {
  const name = nameOf(db, a.id);
  const arm = (v, c) => `<span class="sect">${esc(v.section)}</span> <span class="nm">${esc(v.name)}</span>${(c.equipment ?? []).map((e) => ` <a class="eqlink" href="${esc(hrefOf(e, a.country))}">${esc(nameOf(db, e))}</a>`).join('')}`;
  const specs = AC_SPEC_FIELDS.map(([k, l, u]) => claimsRow(l, a.specs?.[k], { fmt: k === 'engine' ? fText : fNum(u) }));
  const ships = carriersOf(db, a.id);
  return join([
    holoHtml(a.id, db.holo?.get(a.id), name),
    factsHtml(a),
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
    fold('諸元', kv(specs), ''),
    fold('武装', a.armament ? renderClaims(a.armament, { fmt: arm, list: true }) : '', esc([...new Set((a.armament ?? []).map((c) => c.v.section))].join('・'))),
    fold('レーダー・センサー', a.sensors ? renderClaims(a.sensors, { fmt: fText, list: true }) : '', ''),
    a.variants ? sec('派生型', kv(a.variants.map((c) => [c.v.name, `${esc(c.v.text)} <span class="meta">${confBadge(c.conf)}</span>`]))) : '',
    ships.length ? sec('載せている艦', kv(ships.map(([c, l]) => [firstValue(c.name_local) ?? '艦級', `${link(db, c.id)} ${renderClaims(l, { fmt: (v, x) => `${esc(v.name)}${v.count !== undefined ? ` <span class="n">×${esc(numQual(numText(v.count), x.qualifier))}</span>` : ''}`, list: true })}`]))) : '',
    srcSummaryHtml(db, [a, db.articles?.get(a.id) ?? []], a.country, 'この頁の出典'),
  ]);
}

/** #/aircraft（一覧）と #/aircraft/<ID>（機種の頁）。ID が無い機種なら null */
export function aircraftView(db, route) {
  if (!route.id) {
    const country = routeCountry(route);
    const list = aircraftOf(db, country);
    return {
      title: '航空機',
      html: `${head('航空機', '', esc(countryInfo(country).name))}${list.length ? Object.entries(AC_KIND_JA).map(([k, ja]) => {
        const l = list.filter((a) => firstValue(a.kind) === k);
        return l.length ? sec(`${ja} ${l.length}`, aircraftRows(db, l)) : '';
      }).join('') : '<p class="none">この国の機種はまだありません</p>'}`,
    };
  }
  const a = db.byId.get(route.id);
  if (!a || !/-ac-/.test(a.id)) return null;
  const crumb = `<a href="${esc(hashOf('home', null, countryParams(a.country)))}">${esc(countryInfo(a.country).name)}</a> <span class="sep">›</span> <a href="${esc(hashOf('aircraft', null, countryParams(a.country)))}">航空機</a>`;
  return withSourceCountry(a.country, () => ({ title: nameOf(db, a.id), html: `${head(esc(nameOf(db, a.id)), '', crumb)}<div class="ac-body">${body(db, a)}</div>` }));
}
