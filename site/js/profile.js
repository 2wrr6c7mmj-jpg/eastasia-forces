// 艦級の側面図。艦級の節の写真の上に出し、押すと拡大の枠（dialog）で大きく見せる。
// 図は公開の出力の profiles/<艦級>.<hash>.svg を <use> で読む（外形の線と面は currentColor なので、強調の色が当たる）。
// 図の左上の出典の文字は小さいので、同じ文を読める大きさで下に添え、元の図・写真の頁と利用条件の条文へ link する。
import { esc, extLink } from './html.js';

/** 公開の出力に置いた側面図の道筋か（profiles/ の下の svg だけ。外部の URL は使わない） */
export const isLocalProfile = (p) => typeof p === 'string' && /^profiles\/[A-Za-z0-9][A-Za-z0-9._-]*\.[0-9a-f]{8}\.svg$/.test(p);

/** 図そのもの（<svg> の中に <use>）。大きさは viewBox で決まり、幅は CSS で決める */
export function profileSvg(p, label) {
  return `<svg class="prof-svg" viewBox="0 0 ${Number(p.w)} ${Number(p.h)}" role="img" aria-label="${esc(label)}"><use href="${esc(p.svg)}#p" width="${Number(p.w)}" height="${Number(p.h)}"/></svg>`;
}

/** 出典の行（図の左上と同じ文・元の頁・利用条件） */
export function profileCreditHtml(p) {
  const links = [p.page ? extLink(p.page, p.page_label ?? '元の頁') : '', p.license?.url ? extLink(p.license.url, p.license.name) : esc(p.license?.name ?? '')].filter(Boolean);
  return `<div class="prof-credit">${esc(p.credit)}</div><div class="prof-lic">${links.join('<span class="sep">｜</span>')}</div>`;
}

/**
 * 艦級の節の側面図（押すと拡大）。p は profiles.json の 1 行、name は艦級の名前（読み上げと拡大の題）。
 * 図が無い・道筋が崩れているときは何も出さない。
 */
export function profileHtml(cls, p, name) {
  if (!p || !isLocalProfile(p.svg) || !(p.w > 0) || !(p.h > 0) || !p.credit) return '';
  return `<figure class="prof" data-prof="${esc(cls)}">
<button type="button" class="prof-open" aria-haspopup="dialog" aria-label="側面図を拡大：${esc(name)}">${profileSvg(p, `${name}の側面図`)}<span class="prof-zoom" aria-hidden="true">拡大</span></button>
<figcaption>${profileCreditHtml(p)}</figcaption>
</figure>`;
}

/** 拡大の枠の中身 */
export function profileDialogHtml(p, name) {
  return `<div class="prof-dh"><h2>${esc(name)}　側面図</h2><button type="button" class="prof-x">閉じる ×</button></div>
<p class="prof-hint">図は横に送って見られます</p>
<div class="prof-big">${profileSvg(p, `${name}の側面図`)}</div>
<div class="prof-dc">${profileCreditHtml(p)}</div>`;
}

/** 枠 → 開いたボタン（閉じたらそこへ戻る） */
const opener = new WeakMap();

/**
 * 拡大の枠を開く。fig は押された .prof、db は索引（図の一覧）、nameOf は艦級の名前。
 * 閉じるのは「閉じる」・Esc・枠の外（背景）を押したとき。閉じたら押したボタンへ戻る。
 */
export function openProfile(doc, fig, db, nameOf) {
  const cls = fig.dataset.prof;
  const p = db.profiles.get(cls);
  if (!p) return null;
  let dlg = doc.querySelector('dialog.prof-dlg');
  if (!dlg) {
    dlg = doc.createElement('dialog');
    dlg.className = 'prof-dlg';
    dlg.setAttribute('aria-label', '側面図');
    doc.body.appendChild(dlg);
    dlg.addEventListener('click', (e) => {
      // 枠の外（::backdrop）を押すと、押した所は dialog そのものになる
      if (e.target === dlg || e.target.closest('.prof-x')) dlg.close();
    });
    dlg.addEventListener('close', () => {
      dlg.innerHTML = '';
      opener.get(dlg)?.focus?.();
    });
  }
  opener.set(dlg, fig.querySelector('.prof-open'));
  dlg.dataset.prof = cls;
  dlg.innerHTML = profileDialogHtml(p, nameOf(cls));
  dlg.showModal();
  // 狭い画面では図を画面より広く出すので、横に送れる箱の真ん中から見せる
  const big = dlg.querySelector('.prof-big');
  big.scrollLeft = (big.scrollWidth - big.clientWidth) / 2;
  dlg.querySelector('.prof-x').focus();
  return dlg;
}
