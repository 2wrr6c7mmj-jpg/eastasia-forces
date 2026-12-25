// 共有の頁：項ごとに s/<ID>.html を作る（開くとその項の # へ移る）。SNS はこの頁の題と絵を見てカードを出す。
// - 絵は profiles/share/<ID>.jpg（艦級と機種。1200×630。profiles/tools/share_cards.py で描く）。個艦は艦級の絵、
//   装備・部隊・場所と絵の無い項は、サイト共通の絵（site.jpg）
// - 絵の無い艦級・機種があっても公開は止めない（共通の絵になる）
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { esc } from '../site/js/html.js';
import { SITE_NAME, SITE_URL } from '../site/js/config.js';
import { hrefOf } from '../site/js/route.js';
import { nameOf, eqHome } from '../site/js/db.js';
import { firstValue, currentValues } from '../site/js/claims.js';
import { primaryType, shipTag, shipParts } from '../site/js/names.js';
import { EQ_KIND_JA, AC_KIND_JA, PLACE_KIND_JA, STATUS_JA, countryInfo } from '../site/js/labels.js';
import { lengthText } from '../site/js/fleet.js';

const line = (list, sep = '・') => list.filter(Boolean).join(sep);
/** 項のカード：{ title, desc, img（絵の ID） } */
export function cardOf(db, r) {
  const cty = countryInfo(r.country).name;
  const status = (x) => STATUS_JA[currentValues(x.status)[0]];
  const len = (id) => { const t = lengthText(db, id).replace('（割れ）', ''); return t && `全長 ${t}`; };
  if (/-cls-/.test(r.id)) {
    const n = (db.shipsByClass.get(r.id) ?? []).length;
    return { title: nameOf(db, r.id), desc: line([cty, db.typeByCode.get(primaryType(r))?.name_ja, len(r.id), n && `${n} 隻`]), img: r.id };
  }
  if (/-ship-/.test(r.id)) {
    const cls = firstValue(r.class), kana = shipParts(db, r).kana;
    return { title: `${shipTag(db, r)}${kana ? `（${kana}）` : ''}`, desc: line([cty, cls && nameOf(db, cls), status(r), ...currentValues(r.homeport).slice(0, 1).map((p) => `母港 ${nameOf(db, p)}`)]), img: cls };
  }
  if (/-ac-/.test(r.id)) return { title: nameOf(db, r.id), desc: line([cty, AC_KIND_JA[firstValue(r.kind)], len(r.id)]), img: r.id };
  if (/-eq-/.test(r.id)) return { title: nameOf(db, r.id), desc: line([EQ_KIND_JA[firstValue(r.kind)], `載せている艦級 ${new Set((db.eqUsedBy.get(r.id) ?? []).map((u) => u.cls.id)).size}`]), img: null };
  if (/-unit-/.test(r.id)) return { title: nameOf(db, r.id), desc: line([cty, '部隊']), img: null };
  return { title: nameOf(db, r.id), desc: line([cty, PLACE_KIND_JA[firstValue(r.kind)]]), img: null };
}
/** 1 つの項の頁 */
export function sharePage(db, r, cards) {
  const c = cardOf(db, r);
  const img = `${SITE_URL}/share/${cards.has(c.img) ? c.img : 'site'}.jpg`;
  const to = `/${hrefOf(r.id, /-eq-/.test(r.id) ? eqHome(db, r.id) : undefined)}`;
  const m = (k, v, a = 'property') => `<meta ${a}="${k}" content="${esc(v)}">`;
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>${esc(c.title)}｜${esc(SITE_NAME)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
${[m('og:type', 'article'), m('og:site_name', SITE_NAME), m('og:title', c.title), m('og:description', c.desc), m('og:url', `${SITE_URL}/s/${r.id}`), m('og:image', img), m('og:image:width', '1200'), m('og:image:height', '630'), m('twitter:card', 'summary_large_image', 'name')].join('\n')}
<meta http-equiv="refresh" content="0;url=${esc(to)}"></head>
<body><a href="${esc(to)}">${esc(c.title)}</a></body></html>
`;
}
/** 共有の頁と絵の一覧：[{ path, buf }] */
export function buildShare(root, db) {
  const dir = join(root, 'profiles/share');
  const jpgs = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.jpg')) : [];
  const cards = new Set(jpgs.map((f) => f.slice(0, -4)));
  const rows = [...db.classes, ...db.ships, ...db.equipment, ...db.aircraft, ...db.units, ...db.places];
  return [
    ...jpgs.map((f) => ({ path: `share/${f}`, buf: readFileSync(join(dir, f)) })),
    ...rows.map((r) => ({ path: `s/${r.id}.html`, buf: sharePage(db, r, cards) })),
  ];
}
