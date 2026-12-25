// 統幕の発表の PDF から取り出した写真（pdf_image）は、押して開く先と「元の頁」が発表の PDF のその頁。切り出した写真には「加工して作成」を credit の下に出す。
// 写真の表示。credit・利用条件（条文への link）・元の頁を必ず添える（写真の下の畳んだ「写真の出典」の中。畳んだ行には作者と利用条件の名前）。切り抜かない。
// 画像は公開のときに取り込んだ縮小（このサイトの img/）を読む。取り込めなかった写真は画像を出さず、その旨を出す。
import { esc, extLink } from './html.js';
import { confBadge } from './claims.js';
import { CONF_JA } from './labels.js';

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
 * 畳んだ 1 行に出す利用条件の短い名（全文の名前と条文への link は開いた中）。
 * CC は名前のまま（CC BY-SA 4.0）。ほかは略した名（パブリックドメインは「PD」。作者の名に幅を残す）。決まりの外の記号は、名前の括弧の前まで
 */
export function licenseShort(license) {
  const code = license?.code ?? '';
  if (/^PD-/.test(code)) return 'PD';
  if (code === 'PDL-1.0') return 'PDL1.0';
  if (code === 'GSTOU-2.0') return '政府標準利用規約 2.0';
  if (code === 'OGL-UK-3.0') return 'OGL v3.0';
  if (code === 'OGDL-TW-1.0') return '台湾 OGDL 1.0';
  return String(license?.name ?? '').split('（')[0];
}

/**
 * 写真の頁への link の先。PDF の中の写真は、発表の PDF のその頁（#page=<頁>）
 */
export function pageHref(m) {
  const page = m.pdf_image?.page;
  return Number.isInteger(page) && page >= 1 && !String(m.page_url).includes('#') ? `${m.page_url}#page=${page}` : m.page_url;
}

/** 畳んだ 1 行に出す、加工した写真の一語（全文は開いた中と title） */
export const PROCESSED_SHORT = '切り出し';

/**
 * 加工したことの表示（PDL1.0 第1.1.2：出典とは別に書く）。切り出した写真だけ。縮小だけなら出さない（null）
 */
export function processedText(m) {
  if (!m.pdf_image?.crop) return null;
  return `${m.author}ウェブサイトの写真を加工して作成（一部を切り出し）`;
}

/** 画面に出す画像の大きさ（切り出した写真は切り出した範囲） */
function shownSize(m) {
  const c = m.pdf_image?.crop;
  if (c) return { width: c.w, height: c.h };
  return m.width && m.height ? { width: m.width, height: m.height } : null;
}

/**
 * 写真 1 枚（縮小と、畳んだ「写真の出典」）。
 * 畳んだ 1 行は「写真の出典」・作者（長ければ省略記号。title に全文）・利用条件の短い名（title に名前の全文）・写っている物の確度の印。
 * 開くと credit・利用条件の名前（条文への link）・元の頁・題（CC 3.0 以前）と、写っている物の根拠。
 * src は取り込んだ画像の道筋（img/<写真の ID>.<拡張子>）。無ければ画像の代わりに「写真を読み込めません」を出す。
 * 押して開く先は Commons の頁（page_url）。PDF の中の写真は発表の PDF のその頁。
 */
export function photoHtml(m, { src } = {}) {
  const alt = m.caption ?? m.commons_file ?? '';
  const href = pageHref(m);
  const size = shownSize(m);
  const processed = processedText(m);
  const img = isLocalImg(src)
    ? `<a class="ph" href="${esc(href)}" target="_blank" rel="noopener noreferrer"><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async"${size ? ` width="${size.width}" height="${size.height}"` : ''}></a>`
    : missingHtml();
  return `<figure class="photo">
${img}
<figcaption>
${m.caption ? `<div class="cap">${esc(m.caption)}</div>` : ''}
<details class="phsrc"><summary><span class="phsrc-l">写真の出典</span><span class="phsrc-s" title="${esc(m.author)}">${esc(m.author)}</span><span class="phsrc-k" title="${esc(m.license?.name ?? '')}">${esc(licenseShort(m.license))}</span>${processed ? `<span class="phsrc-m" title="${esc(processed)}">${PROCESSED_SHORT}</span>` : ''}${confBadge(m.conf)}</summary>
<div class="credit">${esc(m.credit)}</div>
${processed ? `<div class="credit processed">${esc(processed)}</div>` : ''}
<div class="lic">${extLink(m.license.url, m.license.name)}<span class="sep">｜</span>${extLink(href, '元の頁')}</div>
${isOldCc(m.license.code) && m.commons_file ? `<div class="ttl">題：${esc(m.commons_file)}</div>` : ''}
<div class="basis"><div class="basis-h">写っている物</div>
<dl><dt>確度</dt><dd>${esc(CONF_JA[m.conf] ?? m.conf)}</dd>
<dt>根拠</dt><dd>${esc(m.basis)}</dd>
<dt>目視</dt><dd>${m.visually_checked ? '済' : '未'}</dd>
${m.date ? `<dt>撮影</dt><dd>${esc(m.date)}</dd>` : ''}
${m.pdf_image?.released ? `<dt>発表</dt><dd>${esc(m.pdf_image.released)}</dd>` : ''}
${m.note ? `<dt>注</dt><dd>${esc(m.note)}</dd>` : ''}
<dt>改変</dt><dd>${esc(m.modification)}</dd></dl>
</div>
</details>
</figcaption>
</figure>`;
}

/** 写真の並び。files は取り込めた写真の一覧（写真の ID → 道筋） */
export function galleryHtml(list, files) {
  if (!list || list.length === 0) return '';
  return `<div class="gallery">${list.map((m) => photoHtml(m, { src: files?.get?.(m.id) })).join('')}</div>`;
}
