// 置いた部品の根元の真下にある別の部品（holo_export.mjs の roof の on_part・in_part）。THREE に頼らない純粋な計算（npm test が値を直に確かめる）。
// 部品は { n, id, at: [x, y, z], tris, wires }（立体の座標、holo_export.mjs の placedParts）。囲み（boxes）は部品ごとの [[最小 xyz], [最大 xyz]]。

/** 置いた部品 1 つずつの囲み（三角形と線の頂点） */
export function partBoxes(placed) {
  return placed.map((q) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const a of [q.tris, q.wires]) for (let k = 0; k + 2 < a.length; k += 3) for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d], a[k + d]); hi[d] = Math.max(hi[d], a[k + d]); }
    return [lo, hi];
  });
}

/**
 * i 番の部品の根元（at）の真下（x・z が別の部品の囲みの中）にある別の部品：
 * - onPart：上端が根元以下の物のうち一番高い上端（根元がその上に立つ。根元より上に伸びる物は含めない）
 * - inPart：下端が根元より下で、上端が根元より上の物のうち一番高い上端（根元がその中に刺さる）
 * どちらも { n, id, bottom, top } か null。根元より上にだけある物・x か z が囲みの外の物は、どちらにも入れない
 */
export function partsUnder(i, placed, boxes) {
  const q = placed[i];
  let onPart = null, inPart = null;
  placed.forEach((o, j) => {
    if (j === i) return;
    const [lo, hi] = boxes[j];
    if (q.at[0] < lo[0] || q.at[0] > hi[0] || q.at[2] < lo[2] || q.at[2] > hi[2]) return;
    const info = { n: o.n, id: o.id, bottom: +lo[1].toFixed(3), top: +hi[1].toFixed(3) };
    if (lo[1] < q.at[1] - 1e-6 && q.at[1] < hi[1] - 1e-6) { if (!inPart || info.top > inPart.top) inPart = info; }
    else if (hi[1] <= q.at[1] + 1e-6 && (!onPart || info.top > onPart.top)) onPart = info;
  });
  return { onPart, inPart };
}
