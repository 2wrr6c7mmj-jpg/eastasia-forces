// 甲板の艦載機の並べ方（profiles/deck/<艦級>.json）を、真上から見た図（SVG）にする。並べ方を決めるときに見る。
//   node profiles/tools/deck_plan.mjs CN-cls-001 out.svg
// 並べ方がまだ無い艦級は、甲板だけの図になる（どこに置くかを決めるのに使う）。
// 並べ方に誤りがあれば、何機目がどこに当たるかを言って止まる。--loose を付けると、誤りがあっても図を出す（誤りは標準エラーに出す）
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CELL, deckFile, heightMap, lightAircraft, readDecks } from '../../scripts/deck.mjs';
import { glbTris } from '../../scripts/glb.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const [id, out, loose] = process.argv.slice(2);
if (!id || !out) { console.error('使い方：node profiles/tools/deck_plan.mjs <艦級> <出力.svg> [--loose]'); process.exit(1); }
const json = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const { folds, decks } = readDecks(ROOT), deck = decks.get(id) ?? { class: id, air: [] }, ship = readFileSync(join(ROOT, 'profiles/glb', `${id}.glb`));
if (deck.air.length) try {
  const f = deckFile(ROOT, id, deck, folds, ship, json('data/classes.json').find((c) => c.id === id), json('data/aircraft.json'));
  console.log(f.air.map((a) => `${a.ac} ${a.put.length} 機`).join('・'), `${Math.round(JSON.stringify(f).length / 1024)} KB`);
} catch (e) { if (loose !== '--loose') throw e; console.error(e.message.replaceAll('／', '\n  ')); }

const m = heightMap(ship), hist = new Map();
for (const h of m.top) if (h > 5) { const k = Math.round(h * 2) / 2; hist.set(k, (hist.get(k) ?? 0) + 1); }
const deckY = [...hist].sort((a, b) => b[1] - a[1])[0][0]; // 一番広い高さ＝飛行甲板
const kind = (h) => (h < deckY - 1.5 ? (h < 1 ? 0 : 1) : h < deckY + 0.8 ? 2 : 3), COL = [null, '#25303a', '#5b646c', '#e08a2e'];
const s = [];
for (let j = 0; j < m.nz; j++) for (let i = 0; i < m.nx;) {
  const k = kind(m.top[j * m.nx + i]);
  let e = i + 1;
  while (e < m.nx && kind(m.top[j * m.nx + e]) === k) e++;
  if (k) s.push(`<rect x="${(m.x0 + i * CELL).toFixed(2)}" y="${(m.z0 + j * CELL).toFixed(2)}" width="${((e - i) * CELL).toFixed(2)}" height="${CELL}" fill="${COL[k]}"/>`);
  i = e;
}
for (const [node, t] of glbTris(ship)) if (/mark|spots|lines|catap|arrest|jbd|elevator/.test(node)) for (let i = 0; i < t.length; i += 9) if (Math.max(t[i + 1], t[i + 4], t[i + 7]) > deckY - 0.6) s.push(`<path d="M${t[i].toFixed(1)} ${t[i + 2].toFixed(1)}L${t[i + 3].toFixed(1)} ${t[i + 5].toFixed(1)}L${t[i + 6].toFixed(1)} ${t[i + 8].toFixed(1)}z" fill="${/elevator/.test(node) ? 'none' : '#fff'}" stroke="${/elevator/.test(node) ? '#4aa3ff' : 'none'}" stroke-width=".25"/>`);
for (const a of deck.air) a.put.forEach(([x, z, deg, how], n) => {
  const g = lightAircraft(ROOT, a.ac, folds[a.ac], how === 'fold'), L = Math.max(...g.v.filter((_, i) => i % 3 === 0)), d = [];
  const area = ([a, b, c]) => (g.v[3 * b] - g.v[3 * a]) * (g.v[3 * c + 2] - g.v[3 * a + 2]) - (g.v[3 * c] - g.v[3 * a]) * (g.v[3 * b + 2] - g.v[3 * a + 2]);
  for (let i = 0; i < g.t.length; i += 3) d.push(`M${(area(g.t.slice(i, i + 3)) < 0 ? g.t.slice(i, i + 3).reverse() : g.t.slice(i, i + 3)).map((k) => `${(g.v[3 * k] - L / 2).toFixed(1)} ${g.v[3 * k + 2].toFixed(1)}`).join('L')}z`);
  s.push(`<g transform="translate(${x} ${z}) rotate(${deg})"><path d="${d.join('')}" fill="#7fe0ff" fill-opacity=".85"/></g><text x="${x}" y="${z}" font-size="3" fill="#c00" text-anchor="middle">${n + 1}</text>`);
});
const X0 = Math.ceil(m.x0 / 10) * 10;
for (let x = X0; x < m.x0 + m.nx * CELL; x += 10) s.push(`<path d="M${x} ${m.z0}v${m.nz * CELL}" stroke="#fff" stroke-opacity="${x % 50 ? 0.12 : 0.4}" stroke-width=".15"/><text x="${x + 0.3}" y="${m.z0 + 3}" font-size="2.6" fill="#ff9">${x}</text>`);
for (let z = Math.ceil(m.z0 / 10) * 10; z < m.z0 + m.nz * CELL; z += 10) s.push(`<path d="M${m.x0} ${z}h${m.nx * CELL}" stroke="#fff" stroke-opacity=".12" stroke-width=".15"/><text x="${m.x0}" y="${z}" font-size="2.6" fill="#9f9">${z}</text>`);
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${m.x0} ${m.z0} ${m.nx * CELL} ${m.nz * CELL}"><rect x="${m.x0}" y="${m.z0}" width="100%" height="100%" fill="#10151a"/>${s.join('')}</svg>`);
