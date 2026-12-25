// ヘリコプター甲板に 1 機を置く所を探して、甲板の艦載機の並べ方（profiles/deck/<艦級>.json）の下書きを作る。
//   node profiles/tools/deck_pad.mjs <艦級> <機種の ID> [--write [--force]] [--of "<搭載機の行の名>" --note "<断り>"] [--range <x の下>,<x の上>]
// - 標識（着艦の円・枠）のある艦は、その真ん中に近い所。無ければ、置ける範囲の真ん中
// - 回転翼を広げて置けなければ、畳んで置く。中心線（z = 0）に置けなければ、左右へずらす
// - すでに並べ方のある艦では、--force を付けると、1 機だけの置き場所を選び直す（of・note は残す。2 機以上の艦は手で直す）
// 書いたら、profiles/tools/deck_plan.mjs の図で見る
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { heightMap, lightAircraft, padText, readDecks, standOn } from '../../scripts/deck.mjs';
import { glbTris } from '../../scripts/glb.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i < 0 ? undefined : args[i + 1]; };
const [id, ac] = args;
if (!id || !ac) { console.error('使い方：node profiles/tools/deck_pad.mjs <艦級> <機種の ID> [--write [--force]] [--of "<行の名>" --note "<断り>"] [--range <x の下>,<x の上>]'); process.exit(1); }
const ship = readFileSync(join(ROOT, 'profiles/glb', `${id}.glb`)), map = heightMap(ship), spec = readDecks(ROOT).folds[ac];
if (!spec) { console.error(`${ac} の畳み方が profiles/deck/aircraft.json に無い`); process.exit(1); }
const names = new Map(JSON.parse(readFileSync(join(ROOT, 'profiles/glb', `${id}.json`), 'utf8')).parts.map((p) => [p.node, p.name]));
/** 着艦の標識の x の真ん中（無ければ null） */
function markCenter() {
  let lo = Infinity, hi = -Infinity;
  for (const [n, t] of glbTris(ship)) if (/(飛行甲板|ヘリ甲板|ヘリコプターの甲板).*(標識|円|枠)/.test(names.get(n) ?? '') && !/網|柵|扉|室|柱/.test(names.get(n))) for (let i = 0; i < t.length; i += 3) { lo = Math.min(lo, t[i]); hi = Math.max(hi, t[i]); }
  return hi > lo ? (lo + hi) / 2 : null;
}
const L = map.nx * 0.25 - 24, [x0, x1] = (opt('--range') ?? `0,${L * 0.45}`).split(',').map(Number), mid = opt('--range') ? null : markCenter();
for (const how of ['open', ...(spec.fold ? ['fold'] : [])]) {
  const m = lightAircraft(ROOT, ac, spec, how === 'fold');
  for (const z of [0, -1, 1, -2, 2, -3, 3]) {
    const ok = [];
    for (let x = x0; x <= x1; x += 0.5) { const s = standOn(map, m, x, z, 0); if (!s.bad.length) ok.push([x, s.y]); }
    // 甲板の高さごとに分け、一番広い（続く）所を採る
    const runs = [];
    for (const [x, y] of ok) { const r = runs.at(-1); if (r && x - r.at(-1)[0] <= 0.5 && Math.abs(y - r.at(-1)[1]) < 0.3) r.push([x, y]); else runs.push([[x, y]]); }
    const near = (r) => (mid === null ? -r.length : Math.min(...r.map(([x]) => Math.abs(x - mid))));
    const run = runs.sort((a, b) => near(a) - near(b) || b.length - a.length)[0];
    if (!run) continue;
    const c = (run[0][0] + run.at(-1)[0]) / 2, x = mid === null ? c : Math.min(run.at(-1)[0], Math.max(run[0][0], mid));
    const put = [Math.round(x * 2) / 2, z, 0, how], of = opt('--of'), note = opt('--note');
    console.log(`${id} ${ac} ${JSON.stringify(put)} 甲板 ${run[0][1].toFixed(1)} m 置ける範囲 ${run[0][0]}〜${run.at(-1)[0]}${mid === null ? '（標識なし）' : ` 標識の真ん中 ${mid.toFixed(1)}`}`);
    const p = join(ROOT, 'profiles/deck', `${id}.json`);
    if (args.includes('--write')) {
      const old = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : undefined;
      if (old && !args.includes('--force')) { console.error(`${p} がすでにある（置き場所を選び直すなら --force）`); process.exit(1); }
      try { writeFileSync(p, padText(id, ac, put, { of, note, old })); } catch (e) { console.error(e.message); process.exit(1); }
    }
    process.exit(0);
  }
}
console.error(`${id} ${ac}：置ける所が見つからない`);
process.exit(2);
