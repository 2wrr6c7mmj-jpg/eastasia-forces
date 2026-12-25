// 見出しの名前の形（README の「名前の出し方」）。
// 艦級「レンハイ級（055型）」、個艦「DDG-101 南昌（ナンチャン）」、装備「YJ-82 鷹撃-82（インジー）」。
// ほかの国は艦級「もがみ型」、個艦「DDH 183 いずも」「K-550 アレクサンドル・ネフスキー」「51 崔賢」「崔賢級 3番艦」。
import { esc } from './html.js';
import { firstValue } from './claims.js';

/** いまの値の claim の位置（to が無く role の無い最初。無ければ 0） */
function currentIndex(claims) {
  const i = (claims ?? []).findIndex((c) => c.to === undefined && c.role === undefined);
  return i < 0 ? 0 : i;
}

/** 艦級の艦種の記号（role の無い先頭の claim） */
export const primaryType = (c) => firstValue(c?.type);

/**
 * 艦級の名の部分：{ nato: 'レンハイ', local: '055型' }。
 * 中国以外は日本語の名前（もがみ型・世宗大王級・ニミッツ級）。name_local は自国の文字なので見出しに使わない
 */
export function classParts(c) {
  if (c.country && c.country !== 'CN') return { nato: firstValue(c.name_nato_ja), local: firstValue(c.name_ja) ?? firstValue(c.name_local) ?? c.id };
  // 型式の無い海警・海上民兵・公船の船は、自国の文字の呼び方（1500吨级海监船）でなく日本語の呼び方を出す
  const local = firstValue(c.name_local);
  return { nato: firstValue(c.name_nato_ja), local: (['coast_guard', 'militia', 'government'].includes(c.service) && !/型$/.test(local ?? '') ? firstValue(c.name_ja) : null) ?? local ?? firstValue(c.name_ja) ?? c.id };
}
/** 艦級の名（文字）：レンハイ級（055型）。NATO 名のカタカナが無ければ型式だけ */
export function classLabel(c) {
  const { nato, local } = classParts(c);
  return nato ? `${nato}級（${local}）` : local;
}

/** 個艦のいまの艦番号の claim（終わりの無いものの最後。無ければ最後） */
function currentHull(s) {
  const hs = s.hull_numbers ?? [];
  const cur = hs.filter((c) => c.to === undefined);
  return cur[cur.length - 1] ?? hs[hs.length - 1];
}

/**
 * 個艦の名の部分。
 * code：艦種の記号（中国の接頭辞の無い番号だけ）、number：「121」「101」、prefix：「北救」「DDH」、country：国、
 * lead：番号の無い艦の頭（中国は艦級の型式、ほかの国は艦名も無いときの艦級の名）、name：艦名、kana：読み、
 * order：番号も艦名も無い艦の建造順
 */
export function shipParts(db, s) {
  const cls = db.byId.get(firstValue(s.class));
  const h = currentHull(s);
  const ni = currentIndex(s.name_ja);
  const name = s.name_ja?.[ni]?.v ?? firstValue(s.name_latin) ?? null;
  const kana = s.name_ja ? s.name_ja_kana?.[ni]?.v ?? null : null;
  const local = cls ? classParts(cls).local : null;
  const cn = !s.country || s.country === 'CN';
  const out = { code: null, number: null, prefix: null, country: s.country ?? 'CN', lead: null, name, kana, order: null, cls };
  if (h) {
    out.number = h.v;
    if (h.prefix) out.prefix = h.prefix;
    else if (cn) out.code = cls ? primaryType(cls) ?? null : null; // 艦種の記号を付けるのは中国だけ
  } else {
    if (cn || !name) out.lead = local; // ほかの国は艦名があれば艦名だけ
    if (!name) out.order = /-(\d+)$/.exec(s.id)?.[1] ?? null;
  }
  return out;
}

/**
 * 接頭辞と番号（文字）。漢字の接頭辞は続け（北救121）、英字は空白を挟む（DDH 183）。
 * ロシアの潜水艦の K・B は「-」を挟む（K-550）
 */
export function hullNumberText(country, prefix, number) {
  if (!prefix) return String(number);
  if (/^[A-Za-z]/.test(prefix)) return `${prefix}${country === 'RU' ? '-' : ' '}${number}`;
  return `${prefix}${number}`;
}

/** 番号の部分（文字）：DDG-101・北救121・DDH 183・K-550・51・093B型・004型 */
export function hullText(p) {
  if (p.number !== null) return p.prefix ? hullNumberText(p.country, p.prefix, p.number) : p.code ? `${p.code}-${p.number}` : p.number;
  return p.lead ?? '';
}

/**
 * 個艦の名（文字）：DDG-101 南昌（ナンチャン）・北救121 長興島（チャンシンダオ）・093B型 長征3号（…）・004型 1番艦・
 * DDH 183 いずも・K-550 アレクサンドル・ネフスキー・ウラジオストク・崔賢級 3番艦
 */
export function shipLabel(db, s) {
  const p = shipParts(db, s);
  const head = hullText(p);
  if (p.name) return [head, `${p.name}${p.kana ? `（${p.kana}）` : ''}`].filter(Boolean).join(' ');
  if (p.order) return `${head} ${p.order}番艦`;
  return head || s.id;
}

/**
 * 編隊・足どりで使う短い名：「DDG 123 淮南」「CV 16 遼寧」「DDG 179 まや」「FFL 343 レズキー」「093B型 長征3号」。
 * 艦種の記号・番号・艦名を空白で区切り、読みは付けない（2026-12-24。長い頁の個艦の名は shipLabel のまま）
 */
export function shipTag(db, s, { brief = false, hull = null } = {}) {
  const p = shipParts(db, s);
  if (hull && p.number !== null) p.number = hull; // 発表に書かれた番号で出すとき（番号を付け替えた艦）
  const num = p.number === null ? null : p.prefix ? hullNumberText(p.country, p.prefix, p.number) : [primaryType(p.cls), p.number].filter(Boolean).join(' ');
  if (brief && num) return num; // 混み合うときの短い札「DDG 123」
  return [num ?? p.lead, p.name ?? (p.order ? `${p.order}番艦` : null)].filter(Boolean).join(' ') || s.id;
}

/** 艦種の記号を押すと日本語の訳が出るボタン */
export function typeCodeHtml(db, code) {
  if (!code) return '';
  const ja = db.typeByCode.get(code)?.name_ja;
  if (!ja) return `<span class="tcode-plain">${esc(code)}</span>`;
  return `<button type="button" class="tcode" aria-expanded="false" title="${esc(ja)}">${esc(code)}<span class="tip" role="tooltip">${esc(ja)}</span></button>`;
}

/** 個艦の名（HTML。記号は押せる） */
export function shipLabelHtml(db, s) {
  const p = shipParts(db, s);
  let head;
  if (p.number !== null) head = p.prefix ? `<span class="hull">${esc(hullNumberText(p.country, p.prefix, p.number))}</span>` : p.code ? `<span class="hull">${typeCodeHtml(db, p.code)}-${esc(p.number)}</span>` : `<span class="hull">${esc(p.number)}</span>`;
  else head = p.lead ? `<span class="hull">${esc(p.lead)}</span>` : '';
  const nm = p.name ? `<span class="nm">${esc(p.name)}</span>${p.kana ? `<span class="kana">（${esc(p.kana)}）</span>` : ''}` : p.order ? `<span class="nm">${esc(p.order)}番艦</span>` : '';
  return [head, nm].filter(Boolean).join(' ') || esc(s.id);
}

/** 艦級の名（HTML） */
export function classLabelHtml(c) {
  const { nato, local } = classParts(c);
  return nato ? `<span class="nm">${esc(nato)}級</span><span class="local">（${esc(local)}）</span>` : `<span class="nm">${esc(local)}</span>`;
}

/** 装備の名の部分：{ designation: 'YJ-82', name: '鷹撃-82', kana: 'インジー' } */
export function eqParts(e) {
  const name = firstValue(e.name_ja) ?? e.id;
  const des = (e.names ?? []).find((n) => n.v.kind === 'designation')?.v.name ?? null;
  const reading = (e.name_reading ?? []).find((r) => name === r.v.of || name.startsWith(`${r.v.of}-`));
  // 型式と名前の片方がもう片方を含むなら（MW 08 と MW08、Mk 49 GMLS と Mk 49）、同じ名を 2 度並べない
  const key = (x) => x.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const twice = des && (key(name).includes(key(des)) || key(des).includes(key(name)));
  return { designation: des && !twice ? des : null, name, kana: reading?.v.kana ?? null };
}
/** 装備の名（文字）：YJ-82 鷹撃-82（インジー） */
export function eqLabel(e) {
  const p = eqParts(e);
  return [p.designation, `${p.name}${p.kana ? `（${p.kana}）` : ''}`].filter(Boolean).join(' ');
}
/** 装備の名（HTML） */
export function eqLabelHtml(e) {
  const p = eqParts(e);
  return [p.designation ? `<span class="des-h">${esc(p.designation)}</span>` : '', `<span class="nm">${esc(p.name)}</span>${p.kana ? `<span class="kana">（${esc(p.kana)}）</span>` : ''}`].filter(Boolean).join(' ');
}
