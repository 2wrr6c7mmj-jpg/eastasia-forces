// 入力の JSON の lib（profiles/parts/ の部品を置く行）を、置いた先の三角形にして書く（build_ship.py が読む）。
// 部品の形は画面と同じ site/js/holo-parts.js の placeParts で組む（線 wire は三角形でないので .glb には入らない）。
// 使い方：node profiles/tools/blender/parts_tris.mjs <入力.json> <出力.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { placeParts } from '../../../site/js/holo-parts.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const [inPath, outPath] = process.argv.slice(2);
const inp = JSON.parse(readFileSync(inPath, 'utf8'));
const out = {};
for (const m of inp.lib ?? []) {
  const def = JSON.parse(readFileSync(join(root, 'profiles/parts', `${m.part}.json`), 'utf8'));
  if (m.at[1] === null) throw new Error(`${m.node}：高さを書く（.glb では落とす先の面を探さない）`);
  const placed = placeParts([{ part: m.part, at: m.at, yaw: m.yaw, tilt: m.tilt, mirror: m.mirror }], { [m.part]: def });
  out[m.node] = placed.map((q) => q.pos);
}
writeFileSync(outPath, JSON.stringify(out));
