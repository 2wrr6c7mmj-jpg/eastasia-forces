// 画面の下の帯（戻る・目次・前と次の艦級）と、目次の枠。
// 帯は最初の画面のほかの全部の画面に出す（スマホで親指の届く所に「戻る」を置く）。長い頁では、いま読んでいる節の名と前後の矢印も出す。
import { esc, join } from './html.js';
import { hashOf, bookHref, hrefOf, countryParams } from './route.js';
import { fmtN, firstValue } from './claims.js';
import { COUNTRIES, EQ_KIND_JA, countryInfo } from './labels.js';
import { nameOf } from './db.js';
import { bookOrder, eqOrder } from './book.js';
import { aircraftGroups } from './aircraft.js';
import { classParts, primaryType, eqLabel, classLabel, shipLabel } from './names.js';
import { acText, norm, matches, classText, eqText, shipText, sortShips } from './parts.js';

const ICON = {
  back: '<path d="M10 3 5 8 10 13"/>',
  up: '<path d="M3 10 8 5 13 10"/>',
  down: '<path d="M3 6 8 11 13 6"/>',
  home: '<path d="M2 8 8 2.5 14 8M4 7v6.5h8V7"/>',
  find: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14"/>',
  list: '<path d="M2 4h12M2 8h12M2 12h12"/>',
};
const icon = (k) => `<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">${ICON[k]}</svg>`;

/** 帯の HTML。book は長い頁か（いま読んでいる節の名は js/app.js が入れる） */
export function barHtml({ book, up }) {
  const back = `<a class="bar-back" href="${esc(up)}">${icon('back')}<span>戻る</span></a>`;
  if (!book) return `${back}<a class="bar-b" href="${hashOf('home')}">${icon('home')}<span>最初の画面</span></a><a class="bar-b" href="${hashOf('search')}">${icon('find')}<span>検索</span></a>`;
  return `${back}<button type="button" class="bar-toc" aria-haspopup="dialog" aria-label="目次を開く">${icon('list')}<span class="bar-now">目次</span></button><button type="button" class="bar-s" data-step="-1" aria-label="前へ">${icon('up')}</button><button type="button" class="bar-s" data-step="1" aria-label="次へ">${icon('down')}</button>`;
}

const row = (href, id, code, name, side, cur) => `<a class="trow" href="${esc(href)}" data-toc${id === cur ? ' aria-current="true"' : ''}><span class="tc">${esc(code)}</span><span class="tn">${esc(name)}</span><span class="tk">${side}</span></a>`;
const group = (title, rows) => (rows.length ? `<section class="toc-g"><h3>${esc(title)}</h3><div class="tlist">${rows.join('')}</div></section>` : '');
/** 目次で出す個艦の上限（絞ったときだけ出す） */
export const TOC_SHIPS = 30;

/** 目次の中身：艦種ごとの艦級と、種類ごとの装備。q で絞ると、合う個艦も出す。cur はいま読んでいる節の ID */
export function tocListHtml(db, country, q = '', cur = null, kind = 'ship') {
  const text = norm(q).trim();
  if (kind === 'aircraft') {
    return join(aircraftGroups(db, country).map((g) => group(g.ja, g.list.filter((a) => matches(acText(a), text)).map((a) => row(hrefOf(a.id), a.id, '', nameOf(db, a.id), '', cur))))) || '<p class="none">該当なし</p>';
  }
  const go = (id) => bookHref(id, country);
  const classes = bookOrder(db, country).map((g) => group(`${db.typeByCode.has(g.code) ? `${g.code} ` : ''}${g.ja}`, g.classes.filter((c) => matches(classText(db, c), text)).map((c) => {
    const { nato, local } = classParts(c);
    const cn = c.country === 'CN';
    const n = (db.shipsByClass.get(c.id) ?? []).length;
    return row(go(c.id), c.id, cn ? String(local).replace(/型$/, '') : primaryType(c) ?? '', cn ? (nato ? `${nato}級` : String(local)) : classLabel(c), n ? `${fmtN(n)} 隻` : '', cur);
  })));
  const ships = text ? sortShips(db, db.ships.filter((s) => s.country === country && matches(shipText(s), text))) : [];
  const shipRows = ships.slice(0, TOC_SHIPS).map((s) => row(go(s.id), s.id, '', shipLabel(db, s), esc(nameOf(db, firstValue(s.class))), cur));
  const kinds = new Map();
  for (const e of eqOrder(db, country)) {
    if (!matches(eqText(e), text)) continue;
    const k = EQ_KIND_JA[firstValue(e.kind)] ?? '装備';
    kinds.set(k, [...(kinds.get(k) ?? []), row(go(e.id), e.id, '', eqLabel(e), '', cur)]);
  }
  const html = join([
    ...classes,
    group(`個艦${ships.length > TOC_SHIPS ? `（${fmtN(ships.length)} 隻のうち ${TOC_SHIPS} 隻）` : ''}`, shipRows),
    ...[...kinds].map(([k, rows]) => group(`装備：${k}`, rows)),
    text ? '' : group('巻末', [row(go('part-src'), 'part-src', '', '出典', '', cur)]),
  ]);
  return html || '<p class="none">該当なし</p>';
}

/** 目次の枠の中身 */
export function tocHtml(db, country, cur, kind = 'ship') {
  const ac = kind === 'aircraft';
  return `<div class="toc-h"><h2 id="toc-title">${esc(ac ? `${countryInfo(country).name}の航空機` : countryInfo(country).title)}の目次</h2><button type="button" class="prof-x toc-x">閉じる ×</button></div>
<nav class="toc-c" aria-label="国">${COUNTRIES.map((c) => `<a href="${esc(ac ? hashOf('aircraft', null, countryParams(c.code)) : bookHref('top', c.code))}" data-toc${c.code === country ? ' aria-current="true"' : ''}>${esc(c.name)}</a>`).join('')}</nav>
<label class="toc-q"><input type="search" placeholder="${ac ? '機種の名前で絞る' : '艦級・艦名・艦番号・装備で絞る'}" aria-label="目次を絞る" autocomplete="off" spellcheck="false"></label>
<div class="toc-l">${tocListHtml(db, country, '', cur, kind)}</div>`;
}

/** 画面の上の端（line）に掛かっている節の番号。tops は節の上の端を返す関数（節は上から順）。まだ無ければ -1 */
export function currentIndex(n, topOf, line) {
  let lo = -1, hi = n;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (topOf(m) <= line) lo = m; else hi = m;
  }
  return lo;
}
