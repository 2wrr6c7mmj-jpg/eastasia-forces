// 装備の対応表（profiles/gear/<艦級>.json）：艦級の .glb の部分と、データの武装・搭載機器を結ぶ。
// 画面はこれを使って、立体の装備を押すと名前と性能を出し、装備の名前からは立体のその場所を光らせる（site/js/lit.js）。
// ここは確かめと、公開の出力（holo/<艦級>.parts.<hash>.json）を組む所。
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** 対応表の置き場 */
export const GEAR_DIR = 'profiles/gear';
/** 艦級の行の、装備の載る項目 */
export const GEAR_LISTS = ['armament', 'radar', 'fire_control', 'ew', 'sonar'];
const claimsOf = (c, list) => (list === 'armament' ? c.armament : c.sensors?.[list]) ?? [];

/** 対応表を全部読む：艦級の ID → 中身 */
export function readGears(root) {
  const dir = join(root, GEAR_DIR), out = new Map();
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json')) throw new Error(`${GEAR_DIR}/${f}：艦級の JSON のほかは置かない`);
    out.set(f.slice(0, -5), JSON.parse(readFileSync(join(dir, f), 'utf8')));
  }
  return out;
}

/** 対応表だけがあって .glb の無い艦級を止める */
export function gearOwners(gears, glbs) {
  for (const id of gears.keys()) if (!glbs.has(id)) throw new Error(`${id}：装備の対応表（${GEAR_DIR}）があるのに .glb が無い`);
}

/**
 * 1 艦級の対応表を確かめ、公開の出力の中身を返す。side は .glb の横の JSON、cls は data/classes.json の行、equipmentIds は装備の表の ID の集まり（どちらも、データの無い見本のリポジトリでは無く、名前は確かめない）。
 * 返り値：{ parts: [[節の名, 部分の名, 種類の頭の字, 確度]], gear: [{ list, name, n: [parts の番号] } | { equipment, n }] }
 * 船体は光らせないので入れない
 */
export function gearFile(id, table, side, cls, equipmentIds) {
  const fail = (m) => { throw new Error(`${id}：装備の対応表（${GEAR_DIR}/${id}.json）：${m}`); };
  const parts = side.parts.filter((p) => p.kind !== 'hull').map((p) => [p.node, p.name, p.kind[0], p.conf]);
  if (!table) return { parts, gear: [] };
  if (table.class !== id) fail(`class（${table.class}）が艦級と違う`);
  if (Object.keys(table).some((k) => !['class', 'gear'].includes(k)) || !Array.isArray(table.gear) || !table.gear.length) fail('class と gear（1 つ以上の並び）だけを書く');
  const at = new Map(parts.map((p, i) => [p[0], i])), seen = new Set();
  const gear = table.gear.map((g, i) => {
    const w = `gear[${i}]`, byEq = g?.equipment !== undefined;
    const keys = byEq ? ['equipment', 'nodes'] : ['list', 'name', 'nodes'];
    if (!g || Object.keys(g).sort().join() !== [...keys].sort().join()) fail(`${w} は list・name・nodes か、equipment・nodes だけを書く`);
    const key = byEq ? g.equipment : `${g.list}|${g.name}`;
    if (seen.has(key)) fail(`${w}（${byEq ? g.equipment : g.name}）が 2 度ある`);
    seen.add(key);
    if (byEq) {
      if (equipmentIds && !equipmentIds.has(g.equipment)) fail(`${w} の装備 ${g.equipment} が data/equipment.json に無い`);
    } else {
      if (!GEAR_LISTS.includes(g.list)) fail(`${w} の list（${g.list}）が ${GEAR_LISTS.join('・')} に無い`);
      if (cls && !claimsOf(cls, g.list).some((c) => c.v?.name === g.name)) fail(`${w} の名前「${g.name}」が data/classes.json の ${g.list} に無い（データの名前を変えたら、対応表も合わせる）`);
    }
    if (!Array.isArray(g.nodes) || !g.nodes.length || new Set(g.nodes).size !== g.nodes.length) fail(`${w} の nodes が、重なりの無い 1 つ以上の並びでない`);
    for (const n of g.nodes) if (!at.has(n)) fail(`${w} の部分 ${n} が .glb に無いか、船体`);
    const n = g.nodes.map((x) => at.get(x));
    return byEq ? { equipment: g.equipment, n } : { list: g.list, name: g.name, n };
  });
  return { parts, gear };
}

/** 一覧（holo.json）に置く分：名前から立体を開ける装備。{ armament: [名前], radar: [...] } */
export function gearNames(file) {
  const out = {};
  for (const g of file.gear) if (g.list) (out[g.list] ??= []).push(g.name);
  return out;
}
