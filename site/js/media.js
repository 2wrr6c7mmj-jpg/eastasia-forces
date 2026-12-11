// 写真の表示。credit・利用条件（条文への link）・元の頁を必ず添える。切り抜かない。
import { esc, extLink } from './html.js';
import { confBadge } from './claims.js';

/** Wikimedia の縮小の URL。元の幅が求める幅以下なら元の URL */
export function thumbUrl(m, width) {
  const re = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f]\/[0-9a-f]{2})\/([^/]+)$/;
  const hit = re.exec(m.image_url);
  if (!hit || (m.width && m.width <= width)) return m.image_url;
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${hit[1]}/${hit[2]}/${width}px-${hit[2]}`;
}

/** CC の 3.0 以前（題も出す） */
export function isOldCc(code) {
  const hit = /^CC-BY(?:-SA)?-([0-9.]+)$/.exec(code ?? '');
  return !!hit && Number(hit[1]) <= 3;
}

/** 写真 1 枚（縮小・credit・利用条件・元の頁・題・確度と根拠） */
export function photoHtml(m, { width = 330 } = {}) {
  const alt = m.caption ?? m.commons_file ?? '';
  return `<figure class="photo">
<a class="ph" href="${esc(m.image_url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(thumbUrl(m, width))}" alt="${esc(alt)}" loading="lazy" decoding="async"${m.width && m.height ? ` width="${m.width}" height="${m.height}"` : ''}></a>
<figcaption>
${m.caption ? `<div class="cap">${esc(m.caption)}</div>` : ''}
<div class="credit">${esc(m.credit)}</div>
<div class="lic">${extLink(m.license.url, m.license.name)}<span class="sep">｜</span>${extLink(m.page_url, '元の頁')}</div>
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

/** 写真の並び */
export function galleryHtml(list) {
  if (!list || list.length === 0) return '';
  return `<div class="gallery">${list.map((m) => photoHtml(m)).join('')}</div>`;
}
