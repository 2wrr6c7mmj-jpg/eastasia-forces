// 精密にした艦級（平面に船体の型か段を書いた艦級）の「形の見本」（test/fixtures/holo-plan-digest.json）を出す・書き直す。
// 見本は、写真と比べて数を測ったときの形（船体と上部構造。部品は含まない）。平面を直して測り直したら、ここで見本も書き直す。
// 平面が同じなのに見本と違う形になったら、組み立て（site/js/holo-geom.js）を変えたということ（その型の艦級を測り直す）。
// 使い方: node profiles/tools/holo_digest.mjs <艦級> [<艦級> …] [--write]
//   --write が無ければ、今の形と見本を並べて出すだけ。先に python3 profiles/tools/holo_data.py（平面を ships.json に付け直す）
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { holoGeometry, nodeThree, planDetailed } from '../../scripts/holo.mjs';
import { buildHolo } from '../../site/js/holo-geom.js';
import { holoDigest } from '../../test/holo-digest.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2), write = args.includes('--write'), ids = args.filter((a) => a !== '--write');
if (!ids.length) { console.error('使い方: node profiles/tools/holo_digest.mjs <艦級> [<艦級> …] [--write]'); process.exit(2); }
const FX = join(ROOT, 'test/fixtures/holo-plan-digest.json');
const fx = JSON.parse(readFileSync(FX, 'utf8'));
const ships = JSON.parse(readFileSync(join(ROOT, 'profiles/holo/ships.json'), 'utf8'));
let changed = 0;
for (const id of ids) {
  const s = ships.find((x) => x.id === id);
  if (!s) { console.error(`${id}：ships.json に無い`); process.exit(1); }
  if (!planDetailed(s.plan)) { console.error(`${id}：平面に船体の型も段も無い（見本は精密にした艦級だけ。python3 profiles/tools/holo_data.py を回したか）`); process.exit(1); }
  const geo = holoGeometry(s);
  const now = { input: createHash('sha256').update(JSON.stringify(geo)).digest('hex').slice(0, 16), ...holoDigest(buildHolo(nodeThree(ROOT), geo)) };
  const row = { input: now.input, tris: now.tris, segs: now.segs, digest: now.digest };
  const same = JSON.stringify(fx[id]) === JSON.stringify(row);
  console.log(id, same ? '見本と同じ' : fx[id] ? `見本と違う（入力 ${fx[id].input === row.input ? '同じ' : '違う'}・形 ${fx[id].digest === row.digest ? '同じ' : '違う'}）` : '見本が無い', JSON.stringify(row));
  if (!same) { fx[id] = row; changed++; }
}
if (write && changed) { writeFileSync(FX, `${JSON.stringify(Object.fromEntries(Object.entries(fx).sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0))), null, 1)}\n`); console.log(`${FX} を書き直した（${changed} 艦級）`); }
else if (changed) { console.log('書き直すには --write を付ける'); process.exitCode = 1; }
