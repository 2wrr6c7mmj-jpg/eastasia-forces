// 1 本の長い頁（本）。艦種の順 → 艦級の節（側面図・写真・諸元・武装・個艦の行）→ 巻末の装備編と出典。
// どの節・行にも # の印（#/book/<ID>）がある。節の中身は見えてきた所から描く（app.js が bookBody で埋める）。
// 飛ぶ先は locate で節と行を引き、その節を先に描いてから飛ぶ。
// 長い頁は国ごと（#/book?country=JP）。その国の艦級と、その国の艦級が載せる装備、その国の行が使う出典を載せる。
import { esc, extLink, join } from './html.js';
import { bookHref, idCountry, routeCountry, hashOf, countryParams } from './route.js';
import { confBadge, srcLinks, renderClaims, rangeCompatible, currentValues, firstValue, nonShipborneLabel, withSourceCountry, metaHtml, fmtN, claimGroups, numQual, numText } from './claims.js';
import { STATUS_JA, EQ_KIND_JA, SOURCE_KIND_JA, SPEC_FIELDS, PERF_FIELDS, COUNTRIES, DEFAULT_COUNTRY, countryInfo } from './labels.js';
import { unitCompatible, nameOf, countryScope, eachClaim } from './db.js';
import { galleryHtml } from './media.js';
import { profileHtml, holoHtml, INLINE_RATIO } from './profile.js';
import {
  link, sec, kv, claimsRow, rowNote, statusesHtml, collator, fText, fNum, fDate, fRef, fStatus, fPower, fRange,
  fGear, fCapacity, fHull, fTransfer, fRangeT, fBand, fReading, fName, sortShips,
} from './parts.js';
import { shareMark } from './share.js';
import { groupOfKind } from './gear.js';
import { TRACK_COUNTRIES, hasModel } from './tracks.js';
import { litExtra } from './lit.js';
import { primaryType, classParts, classLabelHtml, shipLabelHtml, typeCodeHtml, eqLabelHtml, eqLabel } from './names.js';

export { bookHref };
/** # の印（節・行への link。country は長い頁の国） */
const anchor = (id, country) => `<a class="anchor" href="${esc(bookHref(id, country))}" aria-label="この場所へのリンク">#</a>`;

/** 要素の id。出典は行の ID と重ならないよう s- を付ける */
export function elementId(db, id) {
  return !db.byId.has(id) && db.sourceById.has(id) ? `s-${id}` : id;
}

const OTHER = '_other';
/** 国の色の側（立体と同じ分け：露・中・朝は赤、日・米・韓は青、ほかは緑）。HUD の枠の色に使う */
export const sideOf = (country) => (['CN', 'RU', 'KP'].includes(country) ? 'red' : ['JP', 'US', 'KR'].includes(country) ? 'blue' : 'green');
/** 個艦が自国の海警へ移っているか（行は海軍のまま、transferred_to で持つ） */
export const inCoastGuard = (s) => s.service === 'coast_guard' || (s.transferred_to ?? []).some((c) => c.v.country === s.country && c.v.service === 'coast_guard');
/** 海軍に 1 隻も残らず、海警へ移った艦のある艦級（056型・053H2G型）。一覧では海警の大型巡視船に並べる */
export function movedToCoastGuard(db, c) {
  if (c.service !== 'navy' || !currentValues(c.status).includes('transferred')) return false;
  return (db.shipsByClass.get(c.id) ?? []).some(inCoastGuard);
}
/** 一覧に並べる艦種の記号 */
const listType = (db, c) => (movedToCoastGuard(db, c) ? 'WPS' : primaryType(c));
/** 国の艦級の並び：艦種（語彙の順。role の無い先頭の記号）→ 型式（数の順） */
export function bookOrder(db, country = DEFAULT_COUNTRY) {
  const groups = new Map(db.shipTypes.map((t) => [t.code, []]));
  groups.set(OTHER, []);
  for (const c of countryScope(db, country).classes) {
    const code = listType(db, c);
    (groups.has(code) ? groups.get(code) : groups.get(OTHER)).push(c);
  }
  // 052型 → 052B型 → 052D型 の順。中国以外と海上民兵・公船は見出しの名の順
  const local = (c) => String((c.country === 'CN' && !['militia', 'government'].includes(c.service) ? firstValue(c.name_local) : classParts(c).local) ?? c.id).replace(/型$/, '');
  // 海警と公船は型式の無い船が多いので、艦種ごとに全長の長い順（全長の無い艦級は最後）
  const len = (c) => { const v = firstValue(c.specs?.length_m); return typeof v === 'number' ? v : v?.max ?? 0; };
  const byName = (a, b) => collator.compare(local(a), local(b));
  return [...groups].filter(([, l]) => l.length).map(([code, list]) => ({
    code,
    ja: code === OTHER ? '艦種の記載なし' : db.typeByCode.get(code)?.name_ja ?? code,
    classes: [...list].sort((a, b) => (['coast_guard', 'government'].includes(db.typeByCode.get(code)?.category) ? len(b) - len(a) || byName(a, b) : byName(a, b))),
  }));
}

const EQ_ORDER = Object.keys(EQ_KIND_JA);
/** 装備編の並び：種類の順 → 名前 */
export function eqOrder(db, country = DEFAULT_COUNTRY) {
  const rank = (e) => {
    const i = EQ_ORDER.indexOf(firstValue(e.kind));
    return i < 0 ? 999 : i;
  };
  return [...countryScope(db, country).equipment].sort((a, b) => rank(a) - rank(b) || collator.compare(eqLabel(a), eqLabel(b)));
}

/**
 * 飛ぶ先：ID（艦級・個艦・装備・出典、または type-XXX・part-eq・part-src）→ { sec: 描く節の id, row: 開く行の要素の id }
 * country の長い頁に無ければ null（行の ID は ID の国の頁にある）
 */
export function locate(db, id, country = idCountry(id) ?? DEFAULT_COUNTRY) {
  if (!id) return null;
  const scope = countryScope(db, country);
  if (id === 'top' || id === 'part-src') return { sec: null, row: id };
  if (id === 'part-eq') return scope.equipment.length ? { sec: null, row: id } : null;
  if (/^type-/.test(id)) return bookOrder(db, country).some((g) => `type-${g.code}` === id) ? { sec: null, row: id } : null;
  const r = db.byId.get(id);
  if (r && /-cls-/.test(id)) return r.country === country ? { sec: id, row: id } : null;
  if (r && /-eq-/.test(id)) return db.eqCountries.get(id)?.has(country) ? { sec: id, row: id } : null;
  if (r && /-ship-/.test(id)) {
    const cls = db.byId.get(homeClass(r));
    return cls && cls.country === country ? { sec: cls.id, row: id } : null;
  }
  if (db.sourceById.has(id)) return db.srcCountries.get(id)?.has(country) ? { sec: 'part-src', row: `s-${id}` } : null;
  return null;
}

// ---- 骨組み（どの節も見出しと空の中身。中身は見えてきた所から描く） ----

/** claim の数（値の数。中身の高さの見込みに使う） */
export function claimCount(node) {
  if (Array.isArray(node)) return node.reduce((n, x) => n + claimCount(x), 0);
  if (node && typeof node === 'object') return 'v' in node && Array.isArray(node.src) ? 1 : Object.values(node).reduce((n, x) => n + claimCount(x), 0);
  return 0;
}
/**
 * 中身の高さの見込み（px）：[幅 720px 未満, 720px 以上]。描く前の場所取りで、描いたら差を詰める。
 * 係数は、全節を描いて測った高さに合わせた（本体・1 隻・値 1 つ・写真があれば）
 */
export const EST = {
  // 本体と値の係数は、概要と個艦も畳んだ 2026-12-25 の画面で測り直した（個艦は畳んだので 1 隻あたりは 0）。下は 2026-12-23 の画面（要点の札と道筋・立体は幅いっぱい・写真・図の出典は畳んだ 1 行・値ごとの出典の記号は隠す・諸元・武装などは畳む・狭い画面の写真は横の帯・
  // 広い画面は写真が左で値が右・巻末の出典は畳む）で、7 か国の全節を幅 375px と 1280px で描いて測った高さに合わせた（最小二乗）。
  // 写真の分だけは 2026-12-22 の測り（実物と同じ縦横比の絵を置いた）を元にした見積もり。写真は狭い画面では横の帯 1 段なので、枚数でなく「あるか」で数える
  cls: { narrow: [350, 0, 10.7, 252], wide: [230, 0, 3.4, 190] },
  eq: { narrow: [296, 0, 12.8, 314], wide: [287, 0, 1.4, 377] },
  // 巻末の出典の 1 件（部は畳んであり、開いたときの場所取りに使う）
  src: { narrow: 120, wide: 112 },
  // 側面図：[図の幅, 畳んだ出典の行]。高さは 図の幅 × 図の縦横比 ＋ 畳んだ「図の出典」の行
  prof: { narrow: [390, 37], wide: [1230, 37] },
  // 立体：[絵の幅, 畳んだ出典の行]。出典と作り方は畳んであるので、文の長さに依らない
  holo: { narrow: [390, 29], wide: [1230, 29] },
  // 解説（閉じた所）：[見出しと余白, 1 行の字数, 1 行の高さ, 「続きを読む」の字数]。広い画面は図の右の段に入る
  // 1 行の字数と高さは本文 15px（2026-12-23）のもの
  art: { narrow: [59, 30, 28, 6], wide: [63, 46, 28, 6] },
};
/** 立体の高さの見込み（絵 ＋ 畳んだ出典の行） */
export function holoEstimate(h, [w, cap], wide = 0) {
  return w * INLINE_RATIO[wide] + cap;
}
export function estimate(db, r) {
  const k = /-eq-/.test(r.id) ? EST.eq : EST.cls;
  const ships = (db.shipsByClass.get(r.id) ?? []).length;
  const claims = claimCount(r);
  const photos = (db.mediaFor.get(r.id) ?? []).length ? 1 : 0;
  const p = db.profiles?.get(r.id);
  const h = db.holo?.get(r.id);
  const prof = ([w, extra], ho, wide) => (h ? holoEstimate(h, ho, wide ? 1 : 0) : p && p.w > 0 ? (w * p.h) / p.w + extra : 0);
  const f = (w) => {
    const [a, b, c, d] = k[w];
    return Math.round(a + b * ships + c * claims + d * photos + prof(EST.prof[w], EST.holo[w], w === 'wide') + articleEstimate(db, r.id, EST.art[w]));
  };
  return [f('narrow'), f('wide')];
}
const estAttr = ([n, w]) => `data-est="${n}" data-estw="${w}"`;

/** 見出しの上の道筋：国 → 艦種の一覧（押すとそこへ移る） */
function crumbs(db, c) {
  const cp = countryParams(c.country);
  const code = listType(db, c);
  const type = db.typeByCode.get(code);
  return `<nav class="crumbs" aria-label="道筋"><a href="${esc(hashOf('home', null, cp))}">${esc(countryInfo(c.country).title)}</a>${
    type ? `<span class="sep">›</span><a href="${esc(hashOf('find', null, { by: 'type', ...cp, type: code }))}">${esc(code)} ${esc(type.name_ja)}</a>` : ''}</nav>`;
}
/** 装備の見出しの上の道筋：国 → 装備の一覧 → 種類 */
function eqCrumbs(e, country) {
  const cp = countryParams(country);
  const kind = firstValue(e.kind);
  return `<nav class="crumbs" aria-label="道筋"><a href="${esc(hashOf('home', null, cp))}">${esc(countryInfo(country).title)}</a><span class="sep">›</span><a href="${esc(hashOf('find', null, { by: 'eq', ...cp }))}">装備</a><span class="sep">›</span><a href="${esc(hashOf('find', null, { by: 'eq', ...cp, g: groupOfKind(kind) }))}">${esc(EQ_KIND_JA[kind] ?? '')}</a></nav>`;
}
function classHead(db, c) {
  const n = (db.shipsByClass.get(c.id) ?? []).length;
  return `${crumbs(db, c)}<h3 class="bk-h"><span class="bk-name">${classLabelHtml(c)}</span><span class="bk-meta">${typeCodeHtml(db, primaryType(c))}${statusesHtml(c.status)}${n ? `<span class="bk-n">${n} 隻</span>` : ''}</span>${shareMark(bookHref(c.id, c.country), nameOf(db, c.id), c.id)}</h3>`;
}

/** 国の本の骨組みの HTML */
export function bookSkeleton(db, country = DEFAULT_COUNTRY) {
  const scope = countryScope(db, country);
  const order = bookOrder(db, country);
  const eqList = eqOrder(db, country);
  const href = (id) => esc(bookHref(id, country));
  const an = (id) => anchor(id, country);
  const toc = `<nav class="toc" aria-label="目次">${order.map((g) => `<a class="toc-a" href="${href(`type-${g.code}`)}"><span class="mono">${esc(g.code === OTHER ? '—' : g.code)}</span><span class="toc-n">${g.classes.length}</span></a>`).join('')}${eqList.length ? `<a class="toc-a" href="${href('part-eq')}">装備編</a>` : ''}<a class="toc-a" href="${href('part-src')}">出典</a></nav>`;
  const parts = order.map((g) => `<section class="bk-type" id="type-${esc(g.code)}">
<h2 class="bk-th">${an(`type-${g.code}`)}${g.code === OTHER ? '' : typeCodeHtml(db, g.code)}<span class="bk-tja">${esc(g.ja)}</span><span class="bk-n">${g.classes.length} 艦級</span></h2>
${g.classes.map((c) => `<section class="bk-cls" id="${esc(c.id)}">${classHead(db, c)}<div class="bk-body" data-fill="${esc(c.id)}" ${estAttr(estimate(db, c))}></div></section>`).join('\n')}
</section>`);
  const eqs = eqList.map((e) => `<section class="bk-eq" id="${esc(e.id)}">${eqCrumbs(e, country)}<h3 class="bk-h"><span class="bk-name">${eqLabelHtml(e)}</span><span class="bk-meta"><span class="lbl">${esc(EQ_KIND_JA[firstValue(e.kind)] ?? '')}</span></span>${shareMark(bookHref(e.id, country), eqLabel(e), e.id)}</h3><div class="bk-body" data-fill="${esc(e.id)}" ${estAttr(estimate(db, e))}></div></section>`);
  const n = scope.sources.length;
  return `<div class="book" id="top" data-side="${sideOf(country)}">
<header class="ph-head"><div class="kicker">${esc(countryInfo(country).title)}</div><h1>${eqList.length ? '艦艇と装備' : '艦艇'}</h1><div class="sub">艦種の順に艦級、その中に個艦。巻末に${eqList.length ? '装備編と' : ''}出典（押すと開く）。値ごとの出典の記号は表示の設定で出せる</div></header>
${toc}
${parts.join('\n')}
${eqList.length ? `<section class="bk-part" id="part-eq"><h2 class="bk-th">${an('part-eq')}<span class="bk-tja">装備編</span><span class="bk-n">${eqList.length}</span></h2>
${eqs.join('\n')}
</section>` : ''}
<section class="bk-part" id="part-src"><details class="bk-srcfold"><summary><h2 class="bk-th">${an('part-src')}<span class="bk-tja">出典</span><span class="bk-n">${n}</span></h2></summary>
<div class="bk-body" data-fill="part-src" ${estAttr([n * EST.src.narrow, n * EST.src.wide])}></div>
</details></section>
</div>`;
}

// ---- 節の中身 ----

/** 国の本の節の中身の HTML（艦級・装備・出典）。無ければ空。出典の記号はその国の巻末へ飛ぶ */
export function bookBody(db, id, country = idCountry(id) ?? DEFAULT_COUNTRY) {
  return withSourceCountry(country, () => {
    if (id === 'part-src') return sourcesBody(db, country);
    const r = db.byId.get(id);
    if (!r) return '';
    if (/-cls-/.test(id)) return classBody(db, r);
    if (/-eq-/.test(id)) return eqBody(db, r, country);
    return '';
  });
}

/** 個艦の行を置く艦級（艦級が出典で割れていれば、見出しの先頭の艦級。飛ぶ先の locate と同じ） */
export const homeClass = (s) => firstValue(s.class);

/** 艦級が割れている個艦の、もう一方の艦級の側の行（id を持たない link。行は本来の艦級の節にある） */
export function shipLinkHtml(db, s) {
  const home = db.byId.get(homeClass(s));
  return `<a class="bk-shiplink" href="${bookHref(s.id)}"><span class="bk-sname">${esc(nameOf(db, s.id))}</span><span class="lbl">→ ${esc(home ? nameOf(db, home.id) : '')} の節</span><span class="lbl">（艦級が出典で割れる）</span></a>`;
}

/** 個艦の行（押すと開く。中身は開いたときに shipBody で描く） */
export function shipRowHtml(db, s) {
  const st = currentValues(s.status);
  return `<details class="bk-ship" id="${esc(s.id)}"${st.length && !st.includes('active') ? ' data-inactive' : ''}><summary><span class="bk-sname">${shipLabelHtml(db, s)}</span><span class="bk-meta">${statusesHtml(s.status)}</span>${shareMark(bookHref(s.id, s.country), nameOf(db, s.id), s.id)}</summary><div class="bk-sbody" data-ship="${esc(s.id)}"></div></details>`;
}

/** 艦級の節の一番上の図：立体があれば立体、無ければ側面図 */
export function figureHtml(db, id) {
  const name = nameOf(db, id);
  return holoHtml(id, db.holo?.get(id), name) || profileHtml(id, db.profiles?.get(id), name);
}


/**
 * 節の末尾の出典のまとめ（畳む）。値ごとの記号と時点は既定で隠すので、節で使った出典と時点の幅をここにまとめる。
 * 記号は巻末の出典のその行へ飛ぶ。records は艦級・装備・個艦の行（claim をたどる）
 */
export function srcSummaryHtml(db, records, country, label = 'この節の出典') {
  const used = new Map();
  const asof = new Map();
  for (const r of records) eachClaim(r, (c) => {
    for (const s of c.src) {
      used.set(s, (used.get(s) ?? 0) + 1);
      if (c.asof) asof.set(s, [...(asof.get(s) ?? []), String(c.asof)]);
    }
  });
  const span = (s) => {
    const d = [...new Set(asof.get(s) ?? [])].sort();
    return d.length ? `<span class="srcsum-d">${esc(d.length > 1 ? `${d[0]}〜${d[d.length - 1]}` : d[0])}</span>` : '<span></span>';
  };
  if (!used.size) return '';
  const items = [...used].sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0])).map(([s, n]) => {
    const row = db.sourceById.get(s);
    return `<li><a class="srcsum-a" href="${esc(bookHref(s, country))}">${esc(s)}</a><span class="srcsum-t">${esc(row?.title ?? '')}</span>${span(s)}<span class="srcsum-n">${n} 件</span></li>`;
  });
  return `<details class="srcsum"><summary><span>${esc(label)}</span><span class="srcsum-c">${used.size}</span></summary><ul>${items.join('')}</ul></details>`;
}


/**
 * 畳んだ節（艦級の諸元・武装など。初めは閉じ、見出しの横に短い要約）。開くと中身
 */
export const fold = (title, body, digest = '', k = '', cls = '') => (body ? `<details class="sec sec-fold${cls ? ` ${cls}` : ''}"${k ? ` data-k="${k}"` : ''}><summary><h2>${esc(title)}</h2>${digest ? `<span class="fold-d">${digest}</span>` : ''}</summary>${body}</details>` : '');
/** 一覧の項目の数（item ごとに 1 つ） */
const itemsN = (claims) => {
  if (!claims?.length) return '';
  const n = new Set(claims.map((c, i) => c.item ?? `#${i}`)).size;
  return `${n} 項目`;
};
/** 諸元の要約：満載排水量（無ければ排水量・基準）と全長。約・以上などは付け、出典で割れていれば「割れ」と添える */
function specDigest(c) {
  const parts = [];
  const one = (k, unit, label) => {
    const claims = (c.specs?.[k] ?? []).filter((x) => x.role === undefined);
    if (!claims.length) return false;
    const x = claims[0];
    const split = claimGroups(claims).some((g) => g.split);
    parts.push(`${label}${numQual(numText(x.v, unit), x.qualifier)}${split ? '（割れ）' : ''}`);
    return true;
  };
  [['displacement_full_t', '満載 '], ['displacement_t', '排水量 '], ['displacement_standard_t', '基準 ']].find(([k, l]) => one(k, 't', l));
  one('length_m', 'm', '全長 ');
  return esc(parts.join('・'));
}

/**
 * 艦級・装備の解説（写真のすぐ下・「概要」の表の上）。初めは 1 節目（概要）の本文だけを見せ、
 * 「続きを読む（節の名）」を押すと残りの節が小見出し付きで開く。確度の印は小見出しの横（1 節目は「解説」の見出しの下の本文の末尾）。
 * 値ごとの出典の記号と時点は、ほかの値と同じく表示の設定に従う（既定は隠す）。解説の無い艦級は何も出さない
 */
const artMeta = (c) => `<span class="meta art-m">${srcLinks(c.src)}${c.asof ? `<span class="asof">${esc(c.asof)}</span>` : ''}</span>`;
export function articleHtml(db, id) {
  const secs = db.articles?.get(id);
  if (!secs?.length) return '';
  const [lead, ...rest] = secs;
  const more = rest.length
    ? `<details class="art-more"><summary><span class="art-more-l">続きを読む</span><span class="art-more-n">（${esc(rest.map((c) => c.role).join('・'))}）</span></summary>${
      rest.map((c) => `<h3 class="art-h">${esc(c.role)}${confBadge(c.conf)}</h3><p class="art-p">${esc(c.v)}${artMeta(c)}</p>`).join('')}</details>`
    : '';
  return `<section class="sec art" data-k="art"><h2>解説</h2><p class="art-p">${esc(lead.v)}<span class="art-c">${confBadge(lead.conf)}</span>${artMeta(lead)}</p>${more}</section>`;
}
/** 解説の高さの見込み（閉じた所）：[見出しと「続きを読む」の行, 1 行の字数, 1 行の高さ]。本文は 1 節目だけを数える */
export function articleEstimate(db, id, [base, perLine, lineH, moreChars]) {
  const secs = db.articles?.get(id);
  if (!secs?.length) return 0;
  const lines = (n) => Math.ceil(n / perLine);
  const more = secs.length > 1 ? lines(moreChars + secs.slice(1).reduce((n, c) => n + [...c.role].length + 1, 0)) * 21 + 22 : 0;
  return base + lines([...secs[0].v].length) * lineH + more;
}

/** 武装・搭載機器などの要約：名前の並び（長ければ CSS で省略）。1 項目（item）は 1 つ */
function namesDigest(claims) {
  const seen = new Set();
  const names = [];
  for (const c of claims ?? []) {
    const name = c.v?.name;
    if (!name || seen.has(name) || (c.item !== undefined && seen.has(`#${c.item}`))) continue;
    seen.add(name);
    if (c.item !== undefined) seen.add(`#${c.item}`);
    names.push(name);
  }
  return esc(names.join('・'));
}

// ---- 要点：節の頭に、代表の値を札で並べる（全部の値と注は諸元・武装の節）----

/** VLS の項目か（セルの数があり、種類・項目名・名前のどれかで VLS と分かるもの） */
const isVls = (c) => c.v?.cells !== undefined && (c.v.kind === 'vls' || c.v.section === 'VLS' || /VLS|Mk ?4[18]/.test(c.v.name ?? ''));
/** 1 つの諸元の要点：役目の無い先頭の値（無ければ役目を添えた先頭の値）。割れは印を付ける */
export function fact(claims, unit) {
  if (!claims?.length) return null;
  const plain = claims.filter((x) => x.role === undefined);
  const role = plain.length ? undefined : claims[0].role;
  const own = plain.length ? plain : claims.filter((x) => x.role === role);
  const x = own[0];
  return { v: numQual(numText(x.v, unit), x.qualifier), conf: x.conf, split: claimGroups(own).some((g) => g.split), role };
}
/** 乗員が「士官 31・下士官・兵 332」のような内訳だけのとき、1 つを全体のように見せず全部を並べる（足し合わせない） */
function crewFact(claims) {
  if (!claims?.length || claims.some((x) => x.role === undefined) || !claims.every((x) => /士官|兵/.test(x.role))) return fact(claims, '名');
  const groups = claimGroups(claims);
  return {
    v: `${groups.map((g) => `${g.role} ${numQual(numText(g.claims[0].v), g.claims[0].qualifier)}`).join('／')} 名`,
    conf: ['low', 'medium', 'high'].find((k) => groups.some((g) => g.claims[0].conf === k)),
    split: groups.some((g) => g.split),
  };
}
/** VLS のセルの数：項目ごとに 1 つ、前後や種類で分かれていれば「32＋64 セル」。役目の付いた値だけなら先頭の役目の分 */
function vlsFact(c) {
  const all = (c.armament ?? []).filter(isVls);
  if (!all.length || all.some((x) => x.choice !== undefined)) return null;
  const plain = all.filter((x) => x.role === undefined);
  const role = plain.length ? undefined : all[0].role;
  const groups = claimGroups(all.filter((x) => x.role === role), { list: true });
  const one = (g) => {
    const x = g.claims[0];
    return `${numQual(numText(x.v.cells), x.v.count === undefined ? x.qualifier : undefined)}${x.v.count > 1 ? `×${x.v.count}` : ''}`;
  };
  const conf = ['low', 'medium', 'high'].find((k) => groups.some((g) => g.claims[0].conf === k));
  return { v: `${groups.map(one).join('＋')} セル`, conf, split: groups.some((g) => g.split), role };
}
const FACT_DISPL = ['displacement_full_t', 'displacement_submerged_t', 'displacement_t', 'displacement_standard_t', 'displacement_normal_t', 'displacement_surfaced_t', 'displacement_light_t'];
const FACT_SPEED = ['speed_kn', 'speed_submerged_kn', 'speed_surfaced_kn'];
/** 要点の値：[名, { v, conf, split, role }] の並び */
export function factsOf(db, c) {
  const s = c.specs ?? {};
  const label = new Map(SPEC_FIELDS.map(([k, l, u]) => [k, [l, u]]));
  const pick = (keys) => {
    const k = keys.find((x) => s[x]?.length);
    return k ? [label.get(k)[0], fact(s[k], label.get(k)[1])] : null;
  };
  return [pick(FACT_DISPL), pick(['length_m']), pick(['beam_m']), pick(FACT_SPEED), ['乗員', crewFact(s.crew)], ['VLS', vlsFact(c)]].filter((x) => x && x[1]);
}
/** 艦級・機種の節から大きさ比べを開く札（立体のある物だけ） */
export const sizeLink = (db, id) => (hasModel(db, id) ? `<a class="facts-a" href="${esc(hashOf('size', null, { ids: id }))}">大きさ比べ</a>` : '');
/** 要点の札と、節の中へ飛ぶ札（押すと畳んだ節を開いてそこへ送る。js/app.js） */
function factsHtml(db, c) {
  const ships = db.shipsByClass.get(c.id) ?? [];
  const act = ships.filter((x) => currentValues(x.status).includes('active')).length;
  const tiles = factsOf(db, c).map(([l, f]) => `<div class="fact"><dt>${esc(l)}</dt><dd>${esc(f.v)}<span class="fact-m">${confBadge(f.conf)}${f.split ? '<span class="split-badge">割れ</span>' : ''}${f.role ? `<span class="lbl">${esc(f.role)}</span>` : ''}</span></dd></div>`);
  if (ships.length) tiles.push(`<div class="fact"><dt>就役中／全体</dt><dd>${act}<span class="fact-s">／${ships.length} 隻</span></dd></div>`);
  const go = [
    db.articles?.get(c.id)?.length && ['art', '解説'],
    Object.keys(c.specs ?? {}).length && ['specs', '諸元'],
    c.armament?.length && ['arm', '武装'],
    Object.values(c.sensors ?? {}).some((x) => x?.length) && ['sens', '搭載機器'],
    c.aircraft?.length && ['air', '搭載機'],
    ships.length && ['ships', `個艦 ${ships.length}`],
  ].filter(Boolean);
  return `<div class="facts">${go.length ? `<div class="facts-go" role="group" aria-label="この艦級の中で飛ぶ">${sizeLink(db, c.id)}${go.map(([k, l]) => `<button type="button" data-go="${k}">${esc(l)}</button>`).join('')}</div>` : ''}${tiles.length ? `<dl class="facts-l">${tiles.join('')}</dl>` : ''}</div>`;
}

/** 個艦の節の要約：状態ごとの隻数（多い順。「就役中 28・試験中 3」） */
function shipsDigest(ships) {
  const n = new Map();
  for (const s of ships) for (const v of currentValues(s.status)) n.set(v, (n.get(v) ?? 0) + 1);
  return esc([...n].sort((a, b) => b[1] - a[1]).map(([v, k]) => `${STATUS_JA[v] ?? v} ${k}`).join('・'));
}

function classBody(db, c) {
  const typeF = (v) => esc(`${v} ${db.typeByCode.get(v)?.name_ja ?? ''}`);
  const variants = db.classVariants.get(c.id) ?? [];
  const ships = db.shipsByClass.get(c.id) ?? [];
  const gear = fGear(db, c.country);
  const specs = SPEC_FIELDS.map(([k, label, unit]) => {
    const claims = c.specs?.[k];
    if (!claims) return [label, ''];
    const fmt = k === 'propulsion' ? fText : k === 'power' ? fPower : k === 'range' ? fRange : fNum(unit);
    return claimsRow(label, claims, { fmt, list: k === 'range' });
  });
  const sensors = [['radar', 'レーダー'], ['sonar', 'ソナー'], ['ew', '電子戦'], ['fire_control', '射撃管制']]
    .map(([k, label]) => claimsRow(label, c.sensors?.[k], { fmt: gear, list: true, extra: litExtra(db, c.id, k) }));
  return join([
    figureHtml(db, c.id),
    factsHtml(db, c),
    galleryHtml(db.mediaFor.get(c.id), db.imgFiles),
    articleHtml(db, c.id),
    fold('概要', kv([
      claimsRow('名前', c.name_ja, { fmt: fText }),
      claimsRow('艦種', c.type, { fmt: typeF }),
      claimsRow('型式', c.name_local, { fmt: fText }),
      claimsRow('NATO 名', c.name_nato, { fmt: fText }),
      claimsRow('NATO 名（カタカナ）', c.name_nato_ja, { fmt: fText }),
      claimsRow('状態', c.status, { fmt: fStatus, qualOn: 'from' }),
      claimsRow('派生の元', c.variant_of, { fmt: fRef(db) }),
      ['派生', variants.map((v) => link(db, v.id)).join('・')],
    ]) + rowNote(c.note), esc([typeF(primaryType(c) ?? ''), ...currentValues(c.status).map((v) => STATUS_JA[v] ?? v)].map((x) => x.trim()).filter(Boolean).join('・')), 'over'),
    fold('諸元', kv(specs), specDigest(c), 'specs'),
    fold('建造所', c.builders ? renderClaims(c.builders, { fmt: fRef(db), list: true }) : '', itemsN(c.builders)),
    fold('武装', c.armament ? renderClaims(c.armament, { fmt: gear, list: true, extra: litExtra(db, c.id, 'armament') }) : '', namesDigest(c.armament), 'arm'),
    fold('搭載機器', kv(sensors), namesDigest(Object.values(c.sensors ?? {}).flat()), 'sens'),
    fold('搭載機', c.aircraft ? renderClaims(c.aircraft, { fmt: gear, list: true, extra: litExtra(db, c.id, 'aircraft') }) : '', namesDigest(c.aircraft), 'air'),
    fold('発艦の設備', c.aviation_facilities ? renderClaims(c.aviation_facilities, { fmt: gear, list: true }) : '', itemsN(c.aviation_facilities)),
    fold('舟艇', c.boats ? renderClaims(c.boats, { fmt: gear, list: true }) : '', itemsN(c.boats)),
    fold('搭載力・補給能力', c.capacity ? renderClaims(c.capacity, { fmt: fCapacity, list: true }) : '', itemsN(c.capacity)),
    fold(`個艦 ${ships.length}`, ships.length ? `<div class="bk-ships">${sortShips(db, ships).map((s) => (homeClass(s) === c.id ? shipRowHtml(db, s) : shipLinkHtml(db, s))).join('')}</div>` : '', shipsDigest(ships), 'ships', 'sec-wide'),
    srcSummaryHtml(db, [c, db.articles?.get(c.id) ?? []], c.country),
  ]);
}

/** 個艦の行を開いたときの中身（写真は出さない） */
export function shipBody(db, id) {
  const s = db.byId.get(id);
  if (!s) return '';
  // 足どりは通過のデータを読んでから js/app.js が入れる（中国とロシアの艦だけ。通過が無ければ場所ごと消す）
  const track = TRACK_COUNTRIES.includes(s.country) ? `<section class="fl-track" data-track="${esc(s.id)}"><p class="fl-note">足どりを読み込み中</p></section>` : '';
  return track + withSourceCountry(s.country, () => shipKv(db, s));
}

/**
 * 艦名と読みを 1 行に：「太原（タイユエン）」「世宗大王（세종대왕・Sejong the Great）」「もがみ（Mogami）」。
 * 読みは中国の艦名なら name_ja_kana（name_ja と同じ数・同じ順）。読みの無い国は、同じ期間・同じ role の
 * 現地名とローマ字を括弧に入れる（艦名と同じ文字は省き、印だけ並べる）。括弧に入れた claim は used に入れ、現地名・ローマ字の行には出さない。
 * 印は艦名のものの後に「読み」「現地名」「ローマ字」の印を並べる
 */
const sameSpan = (a, b) => (a.role ?? '') === (b.role ?? '') && JSON.stringify(a.to ?? null) === JSON.stringify(b.to ?? null);
export function shipNameParts(s) {
  const used = new Set();
  if (!s.name_ja?.length) return { html: '', used };
  const hasKana = !!s.name_ja_kana?.length;
  const extra = (cs) => {
    if (hasKana) {
      const ks = [...new Set(cs.map((c) => s.name_ja_kana?.[s.name_ja.indexOf(c)]).filter(Boolean))];
      if (!ks.length) return {};
      const vals = [...new Set(ks.map((k) => k.v))];
      return {
        v: `<span class="kana">（${esc(vals.join('／'))}）</span>`,
        meta: `<span class="lbl">読み</span>${ks.map(metaHtml).join('')}`,
      };
    }
    const c0 = cs[0];
    const shown = new Set([String(c0.v)]);
    const vals = [];
    const metas = [];
    for (const [key, label] of [['name_local', '現地名'], ['name_latin', 'ローマ字']]) {
      const hit = (s[key] ?? []).filter((x) => !used.has(x) && sameSpan(x, c0));
      if (!hit.length) continue;
      hit.forEach((x) => used.add(x));
      const fresh = [...new Set(hit.map((x) => String(x.v)))].filter((v) => !shown.has(v));
      fresh.forEach((v) => shown.add(v));
      if (fresh.length) vals.push(fresh.join('／'));
      // 艦名と同じ値でも印は残す（どの claim にも確度の印）
      metas.push(`<span class="lbl">${label}</span>${hit.map(metaHtml).join('')}`);
    }
    return {
      v: vals.length ? `<span class="kana">（${esc(vals.join('・'))}）</span>` : '',
      meta: metas.join(''),
    };
  };
  const html = renderClaims(s.name_ja, { fmt: fText, qualOn: 'from', extra });
  return { html, used };
}
export const shipNameHtml = (s) => shipNameParts(s).html;

/** 艦級の武装・搭載機器・搭載機（個艦の行に出す。値と印は艦級の節と同じ） */
const GEAR_FIELDS = [
  ['武装', (c) => c.armament],
  ['レーダー', (c) => c.sensors?.radar],
  ['ソナー', (c) => c.sensors?.sonar],
  ['電子戦', (c) => c.sensors?.ew],
  ['射撃管制', (c) => c.sensors?.fire_control],
  ['搭載機', (c) => c.aircraft],
];
/** 艦級の兵装・装備の claim（個艦の行に出す分。試験で数える） */
export const shipGearClaims = (cls) => GEAR_FIELDS.flatMap(([, get]) => (cls ? get(cls) ?? [] : []));
export function shipGearHtml(db, cls) {
  if (!cls) return '';
  const gear = fGear(db, cls.country);
  const parts = GEAR_FIELDS.map(([label, get]) => [label, get(cls)]).filter(([, cs]) => cs?.length)
    .map(([label, cs]) => `<div class="gear"><div class="gear-h">${esc(label)}</div>${renderClaims(cs, { fmt: gear, list: true })}</div>`);
  return parts.length ? `<div class="gears">${parts.join('')}</div>` : '';
}

/** 並び：艦級 → 艦番号 → 艦名（読み）→ 所属 → 母港 → 兵装・装備 → 状態 → 日付など → 補足 */
function shipKv(db, s) {
  const ref = fRef(db);
  const name = shipNameParts(s);
  // 個艦の行には写真を出さない（2026-12-22。写真は艦級・装備の節に出す。media.json の depicts の個艦は残す）
  return join([
    kv([
      claimsRow('艦級', s.class, { fmt: ref }),
      claimsRow('艦番号', s.hull_numbers, { fmt: fHull(db, s.country), qualOn: 'from' }),
      ['艦名', name.html],
      claimsRow('現地名', s.name_local?.filter((c) => !name.used.has(c)), { fmt: fText, qualOn: 'from' }),
      claimsRow('ローマ字', s.name_latin?.filter((c) => !name.used.has(c)), { fmt: fText, qualOn: 'from' }),
      claimsRow('所属', s.unit, { fmt: ref, qualOn: 'from', compatible: unitCompatible(db) }),
      claimsRow('母港', s.homeport, { fmt: ref, qualOn: 'from' }),
      ['兵装・装備', shipGearHtml(db, db.byId.get(homeClass(s)))],
      claimsRow('状態', s.status, { fmt: fStatus, qualOn: 'from' }),
      claimsRow('移管先', s.transferred_to, { fmt: fTransfer, qualOn: 'from' }),
      claimsRow('建造所', s.builder, { fmt: ref }),
      claimsRow('起工', s.laid_down, { fmt: fDate }),
      claimsRow('進水', s.launched, { fmt: fDate }),
      claimsRow('就役', s.commissioned, { fmt: fDate }),
      claimsRow('退役', s.decommissioned, { fmt: fDate }),
    ]) + rowNote(s.note),
    srcSummaryHtml(db, [s], s.country),
  ]);
}

/** 装備の要点の札に出す項目（数で書ける性能。並びは性能の表の順） */
const EQ_FACTS_MAX = 6;
function eqFacts(db, e, nUsers) {
  const tiles = PERF_FIELDS.filter(([k, , , shape]) => ['range', 'num', 'band'].includes(shape) && e.perf?.[k]?.length)
    .filter(([, l], i, list) => list.findIndex((x) => x[1] === l) === i).slice(0, EQ_FACTS_MAX).map(([k, l, u, shape]) => {
    const own = e.perf[k].filter((x) => x.role === e.perf[k][0].role);
    const x = own[0];
    const v = shape === 'band' ? fBand(x.v) : esc(numQual(numText(shape === 'range' ? x.v.value : x.v, u), x.qualifier));
    return `<div class="fact"><dt>${esc(l)}</dt><dd>${v}<span class="fact-m">${confBadge(x.conf)}${claimGroups(own, { compatible: shape === 'range' ? rangeCompatible : undefined }).some((g) => g.split) ? '<span class="split-badge">割れ</span>' : ''}${x.role ? `<span class="lbl">${esc(x.role)}</span>` : ''}</span></dd></div>`;
  });
  if (nUsers) tiles.push(`<div class="fact"><dt>載せている艦級</dt><dd>${nUsers}</dd></div>`);
  const go = [db.articles?.get(e.id)?.length && ['art', '解説'], Object.keys(e.perf ?? {}).length && ['specs', '性能'], nUsers && ['ships', `載せている艦級 ${nUsers}`]].filter(Boolean);
  return go.length || tiles.length ? `<div class="facts">${go.length ? `<div class="facts-go" role="group" aria-label="この装備の中で飛ぶ">${go.map(([k, l]) => `<button type="button" data-go="${k}">${esc(l)}</button>`).join('')}</div>` : ''}${tiles.length ? `<dl class="facts-l">${tiles.join('')}</dl>` : ''}</div>` : '';
}
/** 性能の節の要約：数で書ける先頭の 2 つ */
const perfDigest = (e) => esc(PERF_FIELDS.filter(([k, , , shape]) => ['range', 'num'].includes(shape) && e.perf?.[k]?.length).slice(0, 2).map(([k, l, u, shape]) => {
  const x = e.perf[k][0];
  return `${l} ${numQual(numText(shape === 'range' ? x.v.value : x.v, u), x.qualifier)}`;
}).join('・'));

function eqBody(db, e, country) {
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
  // ほかの国の艦級の値は、link も出典もその国の頁へ
  const userHtml = (cty) => ([id, fields]) => withSourceCountry(cty, () => {
    const gear = fGear(db, cty);
    const noSelf = (v, c) => gear(v, { ...c, equipment: (c.equipment ?? []).filter((x) => x !== e.id) });
    return `<div class="user"><div class="user-h">${link(db, id)}</div>${
    [...fields.values()].map((set) => renderClaims([...set], { fmt: noSelf, list: true })).join('')}</div>`;
  });
  // この国の艦級を先に。ほかの国の艦級は国の名で区切る
  const usersHtml = [...COUNTRIES.filter((c) => c.code === country), ...COUNTRIES.filter((c) => c.code !== country)].map((c) => {
    const l = [...byCls].filter(([id]) => db.byId.get(id).country === c.code);
    return l.length ? `${c.code === country ? '' : `<h4 class="user-c">${esc(c.name)} ${l.length}</h4>`}${l.map(userHtml(c.code)).join('')}` : '';
  }).join('');
  const fcUsers = db.eqFcUsers.get(e.id) ?? [];
  const variants = db.eqVariants.get(e.id) ?? [];
  return join([
    eqFacts(db, e, byCls.size),
    galleryHtml(db.mediaFor.get(e.id), db.imgFiles),
    labels.length ? `<p class="ns-note">${labels.map((l) => `<span class="chip chip-ns">${esc(l)}</span>`).join('')}<span>の札の値は艦載型の数字ではない</span></p>` : '',
    articleHtml(db, e.id),
    fold('概要', kv([
      claimsRow('種類', e.kind, { fmt: fk }),
      claimsRow('名前', e.name_ja, { fmt: fText }),
      claimsRow('別名', e.names, { fmt: fName, list: true }),
      claimsRow('中国名の読み', e.name_reading, { fmt: fReading, list: true }),
      claimsRow('派生の元', e.variant_of, { fmt: fRef(db, country) }),
      ['派生', variants.map((v) => link(db, v.id, country)).join('・')],
      claimsRow('射撃管制レーダー', e.fire_control_radar, { fmt: fRef(db, country) }),
      ['組む砲', fcUsers.map((v) => link(db, v.id, country)).join('・')],
    ]) + rowNote(e.note), esc([EQ_KIND_JA[firstValue(e.kind)], ...(e.names ?? []).map((c) => c.v.name)].filter(Boolean).slice(0, 4).join('・')), 'over'),
    fold('性能', kv(perfRows), perfDigest(e), 'specs'),
    fold(`載せている艦級 ${byCls.size}`, usersHtml, esc([...byCls.keys()].map((id) => nameOf(db, id)).join('・')), 'ships', 'sec-wide'),
    srcSummaryHtml(db, [e, db.articles?.get(e.id) ?? []], country),
  ]);
}

function sourcesBody(db, country) {
  return `<div class="bk-srcs">${countryScope(db, country).sources.map((s) => {
    const uses = db.srcUses.get(s.id)?.size ?? 0;
    return `<div class="bk-src" id="s-${esc(s.id)}">
<div class="bk-src-h">${anchor(s.id, country)}<span class="mono">${esc(s.id)}</span><span class="lbl">${esc(SOURCE_KIND_JA[s.kind] ?? s.kind)}</span></div>
<div class="bk-src-t">${s.url ? extLink(s.url, s.title) : esc(s.title)}</div>
<div class="bk-src-m">取得 ${esc(s.retrieved)}${s.revision ? `・版 ${esc(s.revision)}` : ''}${s.lang ? `・${esc(s.lang)}` : ''}${uses ? `・${uses} 行で使用` : ''}</div>
${s.license ? `<div class="bk-src-m">利用条件：${esc(s.license)}</div>` : ''}
${s.note ? `<details class="note"><summary>注</summary><span>${esc(s.note)}</span></details>` : ''}
</div>`;
  }).join('')}</div>`;
}

/** 本の頁（国は routeCountry）。飛ぶ先（jump）は app.js が描いた後に locate で引く */
export function book(db, route) {
  const id = route.id ?? null;
  const country = routeCountry(route);
  const title = id ? (db.byId.has(id) ? nameOf(db, id) : id) : `${countryInfo(country).title}の艦艇`;
  return { title, html: bookSkeleton(db, country), jump: id, book: true, country };
}


/** 1 つの行の中身（艦級・装備は節の中身、個艦は開いたときの中身、出典は出典の節）。試験と検索の確かめに使う */
export function itemHtml(db, id, country = idCountry(id) ?? DEFAULT_COUNTRY) {
  const loc = locate(db, id, country);
  if (!loc) return '';
  if (/-ship-/.test(id)) return shipBody(db, id);
  return bookBody(db, loc.sec, country);
}
