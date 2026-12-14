// 立体の形の digest（試験の道具）：面と線の座標を 0.001 m に丸めて並べた sha256 と、三角形・線の数。
// 平面の無い艦級の形が平面を入れる前と同じことを、test/fixtures/holo-noplan-digest.json と突き合わせて確かめる
import { createHash } from 'node:crypto';

export function holoDigest(b) {
  const h = createHash('sha256');
  let tris = 0;
  b.G.traverse((o) => {
    const g = o.geometry;
    if (o.isMesh && !o.isLineSegments2) tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    const p = g?.attributes?.position ?? g?.attributes?.instanceStart?.data;
    if (p) h.update(Array.from(p.array, (v) => Math.round(v * 1000)).join(','));
    if (g?.index) h.update(Array.from(g.index.array).join(','));
    h.update(`|${o.position.x},${o.position.y},${o.position.z}|`);
  });
  return { tris, segs: b.segs, digest: h.digest('hex').slice(0, 16) };
}
