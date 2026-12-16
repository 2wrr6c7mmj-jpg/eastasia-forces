// 写真の表示。credit・利用条件（条文への link）・元の頁を必ず添える。切り抜かない。
// 画像は公開のときに取り込んだ縮小（このサイトの img/）を読む。取り込めなかった写真は画像を出さず、その旨を出す。
import { esc, extLink } from './html.js';
import { confBadge } from './claims.js';

/** 写真を読み込めないときの文言 */
export const MISSING_TEXT = '写真を読み込めません';

/** 画像の代わりに出す箱 */
export const missingHtml = () => `<div class="ph ph-missing">${MISSING_TEXT}</div>`;

/** CC の 3.0 以前（題も出す） */
export function isOldCc(code) {
  const hit = /^CC-BY(?:-SA)?-([0-9.]+)$/.exec(code ?? '');
  return !!hit && Number(hit[1]) <= 3;
}

/** このサイトに置いた画像の道筋か（img/ の下だけ。外部の URL は使わない） */
const isLocalImg = (p) => typeof p === 'string' && /^img\/[A-Za-z0-9][A-Za-z0-9._-]*\.(jpg|png|gif|webp)$/.test(p);

/**
 * 写真 1 枚（縮小・credit・利用条件・元の頁・題・確度と根拠）。
 * src は取り込んだ画像の道筋（img/<写真の ID>.<拡張子>）。無ければ画像の代わりに「写真を読み込めません」を出す。
 * 押して開く先は Commons の頁（page_url）。
 */
export function photoHtml(m, { src } = {}) {
  const alt = m.caption ?? m.commons_file ?? '';
  const img = isLocalImg(src)
    ? `<a class="ph" href="${esc(m.page_url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async"${m.width && m.height ? ` width="${m.width}" height="${m.height}"` : ''}></a>`
    : missingHtml();
  return `<figure class="photo">
${img}
<figcaption>
${m.caption ? `<div class="cap">${esc(m.caption)}</div>` : ''}
<div class="phsrc"><span class="credit" title="${esc(m.credit)}">${esc(m.credit)}</span><span class="lic">${extLink(m.license.url, m.license.name)}<span class="sep">｜</span>${extLink(m.page_url, '元の頁')}</span></div>
${isOldCc(m.license.code) && m.commons_file ? `<div class="ttl">題：${esc(m.commons_file)}</div>` : ''}
<details class="basis"><summary>写っている物 ${confBadge(m.conf)}</summary>
<dl><dt>根拠</dt><dd>${esc(m.basis)}</dd>
<dt>目視</dt><dd>${m.visually_checked ? '済' : '未'}</dd>
${m.date ? `<dt>撮影</dt><dd>${esc(m.date)}</dd>` : ''}
${m.note ? `<dt>注</dt><dd>${esc(m.note)}</dd>` : ''}
<dt>改変</dt><dd>${esc(m.modification)}</dd></dl>
</details>
</figcaption>
</figure>`;
}

/** 写真の並び。files は取り込めた写真の一覧（写真の ID → 道筋） */
export function galleryHtml(list, files) {
  if (!list || list.length === 0) return '';
  return `<div class="gallery">${list.map((m) => photoHtml(m, { src: files?.get?.(m.id) })).join('')}</div>`;
}
