// 艦種の記号（DDG など）を押すと小さく日本語の訳を出す。もう一度押すか、外を押すと消す（スマホでも触って出す）。
// root は querySelectorAll を持つもの（document）。target は押された要素。

/** 押されたときの動き。記号を押したなら true（既定の動き＝行の開閉などを止める） */
export function onTipClick(root, target) {
  const btn = target?.closest?.('.tcode') ?? null;
  for (const b of root.querySelectorAll('.tcode[aria-expanded="true"]')) {
    if (b !== btn) b.setAttribute('aria-expanded', 'false');
  }
  if (!btn) return false;
  btn.setAttribute('aria-expanded', btn.getAttribute('aria-expanded') === 'true' ? 'false' : 'true');
  return true;
}

/** 開いている訳をすべて閉じる（Esc・頁の描き直し） */
export function closeTips(root) {
  for (const b of root.querySelectorAll('.tcode[aria-expanded="true"]')) b.setAttribute('aria-expanded', 'false');
}

/**
 * 訳の吹き出しを横にずらす量（px）。画面の右端（margin を残す）からはみ出す分だけ左へ、左端より左へは出さない。
 * left・width は、ずらす前（ボタンの左端にそろえた）の吹き出しの画面での位置と幅
 */
export function tipShift(left, width, viewportWidth, margin = 8) {
  let shift = 0;
  if (left + width > viewportWidth - margin) shift = viewportWidth - margin - (left + width);
  if (left + shift < margin) shift = margin - left;
  return Math.round(shift);
}

/** 開いた吹き出しを画面の中に収める（幅は CSS で画面の幅までに限り、折り返す） */
export function placeTip(tip, viewportWidth) {
  tip.style.left = '0px';
  const r = tip.getBoundingClientRect();
  tip.style.left = `${tipShift(r.left, r.width, viewportWidth)}px`;
}
