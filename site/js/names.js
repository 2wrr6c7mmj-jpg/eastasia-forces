// 見出しの名前の形（README の「名前の出し方」）。
// 艦級「レンハイ級（055型）」、個艦「DDG-101 南昌（ナンチャン）」、装備「YJ-82 鷹撃-82（インジー）」。
import { esc } from './html.js';
import { firstValue } from './claims.js';

/** いまの値の claim の位置（to が無く role の無い最初。無ければ 0） */
function currentIndex(claims) {
  const i = (claims ?? []).findIndex((c) => c.to === undefined && c.role === undefined);
  return i < 0 ? 0 : i;
}

/** 艦級の艦種の記号（role の無い先頭の claim） */
export const primaryType = (c) => firstValue(c?.type);

/** 艦級の名の部分：{ nato: 'レンハイ', local: '055型' } */
export function classParts(c) {
  return { nato: firstValue(c.name_nato_ja), local: firstValue(c.name_local) ?? firstValue(c.name_ja) ?? c.id };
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
 * code：艦種の記号（接頭辞のある艦・番号の無い艦では null）、number：「121」「101」、prefix：「北救」、
 * lead：番号の無い艦の頭（艦級の型式）、name：艦名、kana：読み、order：番号も艦名も無い艦の建造順
 */
export function shipParts(db, s) {
  const cls = db.byId.get(firstValue(s.class));
  const h = currentHull(s);
  const ni = currentIndex(s.name_ja);
  const name = s.name_ja?.[ni]?.v ?? firstValue(s.name_latin) ?? null;
  const kana = s.name_ja ? s.name_ja_kana?.[ni]?.v ?? null : null;
  const local = cls ? classParts(cls).local : null;
  const out = { code: null, number: null, prefix: null, lead: null, name, kana, order: null, cls };
  if (h) {
    out.number = h.v;
    if (h.prefix) out.prefix = h.prefix;
    else out.code = cls ? primaryType(cls) ?? null : null;
  } else {
    out.lead = local;
    if (!name) out.order = /-(\d+)$/.exec(s.id)?.[1] ?? null;
  }
  return out;
}

/** 番号の部分（文字）：DDG-101・北救121・093B型・004型 */
export function hullText(p) {
  if (p.number !== null) return p.prefix ? `${p.prefix}${p.number}` : p.code ? `${p.code}-${p.number}` : p.number;
  return p.lead ?? '';
}

/** 個艦の名（文字）：DDG-101 南昌（ナンチャン）・北救121 長興島（チャンシンダオ）・093B型 長征3号（…）・004型 1番艦 */
export function shipLabel(db, s) {
  const p = shipParts(db, s);
  const head = hullText(p);
  if (p.name) return [head, `${p.name}${p.kana ? `（${p.kana}）` : ''}`].filter(Boolean).join(' ');
  if (p.order) return `${head} ${p.order}番艦`;
  return head || s.id;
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
  if (p.number !== null) head = p.prefix ? `<span class="hull">${esc(p.prefix + p.number)}</span>` : p.code ? `<span class="hull">${typeCodeHtml(db, p.code)}-${esc(p.number)}</span>` : `<span class="hull">${esc(p.number)}</span>`;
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
  return { designation: des && des !== name ? des : null, name, kana: reading?.v.kana ?? null };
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
