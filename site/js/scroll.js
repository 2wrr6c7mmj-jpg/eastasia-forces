// 長い頁で、節の中身を描いて高さが変わったときに、見ている所を動かさないための送りの量。
// 描く前と後の数（getBoundingClientRect の top・offsetHeight）を渡す。ブラウザなしで試せるよう計算だけを分ける。

/**
 * 送る量（px。正なら下へ）。
 * - 飛んだ直後で、飛ぶ先（ref）が描いた節の外にあるなら、飛ぶ先の画面での位置を元に戻す
 * - それ以外は、描いた節が画面より上から始まっていれば（top < 0）、伸びた分だけ送る
 * - 画面の中や下の節は送らない
 * @param {{ refTopBefore?: number, refTopAfter?: number, top: number, heightBefore: number, heightAfter: number }} m
 */
export function scrollDelta({ refTopBefore, refTopAfter, top, heightBefore, heightAfter }) {
  if (refTopBefore !== undefined && refTopAfter !== undefined) return refTopAfter - refTopBefore;
  return top < 0 ? heightAfter - heightBefore : 0;
}

/** 場所取りの高さの見込み：幅 720px 未満は data-est、以上は data-estw */
export function estimateFor(dataset, viewportWidth) {
  const v = viewportWidth >= 720 ? dataset.estw ?? dataset.est : dataset.est;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
