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

/**
 * el の中身を html に替え、伸び縮みした分を 1 度だけ送り直す（scrollDelta）。
 * prepare(el) は替えた直後・測る前（場所取りの高さを外すなど）、after(el) は送った後に呼ぶ。
 * after の中で中身をさらに替える（立体を側面図に替えるなど）ときは、その分は after の側で送る。
 * 先に after を呼ぶと、ここで測る高さに after の分が入り、after の側の送りと 2 重になる
 */
export function fillKeepingScroll(el, html, win, { ref = null, prepare = null, after = null } = {}) {
  const r = ref && ref.isConnected && !el.contains(ref) ? ref : null;
  const refTopBefore = r?.getBoundingClientRect().top;
  const top = el.getBoundingClientRect().top;
  const heightBefore = el.offsetHeight;
  el.innerHTML = html;
  prepare?.(el);
  const d = scrollDelta({ refTopBefore, refTopAfter: r?.getBoundingClientRect().top, top, heightBefore, heightAfter: el.offsetHeight });
  if (d) win.scrollBy(0, d);
  after?.(el);
  return d;
}

/** 場所取りの高さの見込み：幅 720px 未満は data-est、以上は data-estw */
export function estimateFor(dataset, viewportWidth) {
  const v = viewportWidth >= 720 ? dataset.estw ?? dataset.est : dataset.est;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
