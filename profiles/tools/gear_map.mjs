// 装備の対応表（profiles/gear/<艦級>.json）の下書きを作る道具。
// 艦級の .glb の部分（profiles/glb/<艦級>.json の parts の名前）と、データの武装・搭載機器（data/classes.json）の名前を突き合わせる。
//   node profiles/tools/gear_map.mjs [艦級の ID …]            … 下書きを画面に出す（結べなかった装備と部分も）
//   node profiles/tools/gear_map.mjs --write [艦級の ID …]    … まだ対応表の無い艦級にだけ書く（ある物は --force で書き直す）
// 結ぶのは、(1) 型番が部分の名前と同じとき、(2) その種類の装備も部分も 1 種類ずつしか無いとき、だけ。迷う物は結ばない。書いた後に人が読んで直す
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
export const LISTS = ['armament', 'radar', 'sonar', 'ew', 'fire_control'];
export const claimsOf = (c, list) => (list === 'armament' ? c.armament : c.sensors?.[list]) ?? [];

/** 文字をそろえる：全角と半角・中国名と英字の型式 */
const flat = (s) => String(s ?? '').normalize('NFKC').toUpperCase()
  .replace(/海?紅旗-?/g, 'HHQ-').replace(/\bHQ-/g, 'HHQ-').replace(/鷹撃-?/g, 'YJ-').replace(/長剣-?/g, 'CJ-').replace(/巨浪-?/g, 'JL-').replace(/魚-(?=\d)/g, 'YU-').replace(/AN\//g, '').replace(/劍/g, '剣');
/** 口径・砲の長さなど、型の印にならない語 */
const WEAK = /^(?:\d+(?:\.\d+)?MM|\d+MM\/\d+|\d+次元|\d+式?連装|\d+(?:門|基|面|セル|筒|枚|つ|本|帯|番艦|番|型)?)$/;
const STOP = new Set(['AESA', 'CIWS', 'BLOCK', 'SONAR', 'RADAR', 'SIGINT', 'ELINT', 'COMINT', 'HULL', 'TOWED', 'MODE', 'BAND', 'EOTS', 'MISSILE', 'SYSTEM', 'TYPE', 'MOUNT', 'SLBM', 'SLCM', 'VERSION', 'OTHO']);
/** 型の印：英字と数字の型番・「730型」「90式」・固有の名 */
export function marks(name) {
  const s = flat(name), out = new Set();
  for (const m of s.matchAll(/[A-Z][A-Z/]*[- ]?\d+[A-Z]*(?:[-/]\d+[A-Z]*)*/g)) out.add(m[0].replace(/[- /]/g, ''));
  for (const m of s.matchAll(/(?<![A-Z\d-])(\d{2,4}[A-Z]?)(?:-\d+)? ?(?:型|式)/g)) out.add(`#${m[1]}`);
  const bare = /^(\d{3}[A-Z]?)(?:-\d[A-Z]?)?(?: |\(|$)(?!MM)/.exec(s); // 「364」「726-4A デコイ」
  if (bare) out.add(`#${bare[1]}`);
  for (const w of ['ファランクス', 'ハープーン', 'ゴールキーパー', '海星', '海竜', 'カシュタン', 'グラニト', 'シースパロー', 'アスロック', 'SEARAM', 'DARDO', 'ノルカ', 'NULKA', 'SRBOC', 'STIR', 'MINERAL', 'トマホーク', 'ポセイドン', 'シースカ', 'ボフォース', 'エリコン', 'ラダメック', 'BAND STAND', 'TOP PLATE', 'TOP STEER', 'ESSM', '天弓', '天剣', 'KDAGAIE', 'DAGAIE', 'モスキート', 'バザリト', 'ブルカン', 'カシタン', 'クリノーク', 'キンジャール', 'ラドゥガ', '海剣', 'チャパラル', '天馬', '紅鮫', '青鮫', '白鮫', '白頭鵰', '玄武', '黒龍', 'ミストラル', 'ノドン', '金星', 'STYX', 'BRAMOS', 'ペトレル', 'フォルト', 'リーフ', 'ウラガン', 'オサ', 'シルカ', 'NSM', 'RWS', 'PAP', 'FAJ', 'カリブル', 'オーニクス', 'TRIDENT', 'ペチョラ', 'パンツィリ', '雷石', '海虎']) if (s.includes(w)) out.add(w);
  for (const m of s.matchAll(/雄風([一二三])型/g)) out.add(`雄風${m[1]}`);
  for (const m of s.matchAll(/[A-Z]{4,}(?![A-Z]*-?\d)/g)) if (!STOP.has(m[0])) out.add(m[0]);
  if (/(?:^|[^A-Z])RAM(?:[^A-Z]|$)/.test(s)) out.add('RAM');
  return [...out].filter((x) => !WEAK.test(x) && !/^(?:MK|MOD|X|S|C|L|P|M|F)\d$/.test(x));
}
/** 砲の口径（mm） */
const calibre = (name) => [...flat(name).matchAll(/(\d+(?:\.\d+)?) ?MM/g)].map((m) => m[1]);
/** 番号だけの型の、末尾の英字の違い（517 と 517B）。片方に英字が無く、艦級の中でその番号が 1 つだけのときに使う */
const digits = (m) => (m.startsWith('#') ? m.replace(/[A-Z]$/, '') : null);
/** 同じ型か：末尾の英字 1 つの違い（OPS-28 と OPS-28D、346 と 346B は別の型なので # の印では見ない）は、片方に無いときだけ同じとみる */
const same = (a, b) => a === b || (!a.startsWith('#') && !b.startsWith('#') && a.length > 3 && b.length > 3 && (a.replace(/(?<=\d)[A-Z]$/, '') === b || b.replace(/(?<=\d)[A-Z]$/, '') === a));

/** 部分の名前 → 種類 */
const KIND = [
  ['vls', /垂直発射|VLS|弾道ミサイルの発射筒|巡航ミサイルの発射筒/],
  ['ciws', /近接防御|近接防空|CIWS|ファランクス|SeaRAM/],
  ['asw', /対潜ロケット|対潜ミサイル|アスロック|RBU|爆雷/],
  ['torpedo', /魚雷/],
  ['decoy', /デコイ|チャフ|おとり|囮|726 ?型|SRBOC/],
  ['ssm', /艦対艦|対艦(?:・対地)?ミサイル|ハープーン|鷹撃|SSM/],
  ['sam', /対空ミサイル|艦対空|防空ミサイル|シースパロー|紅旗/],
  ['mine', /機雷|掃海|掃討/],
  ['esm', /電子戦|ESM|ECM|妨害/],
  ['fc', /射撃指揮|指揮装置|照射|追尾レーダー/],
  ['navradar', /航海(?:用)?レーダー/],
  ['radar', /レーダー/],
  ['towed', /曳航(?:式)?ソナー|可変深度|曳航ソナー/],
  ['sonar', /ソナー/],
  ['smallgun', /機関銃|機銃|12\.7/],
  ['gun', /主砲|砲塔|[^火]砲(?!台|門)|機関砲/],
];
const partKind = (name) => { const s = name.normalize('NFKC'); return KIND.find(([, re]) => re.test(s))?.[0] ?? null; };
/** 装備の行 → 種類 */
function claimKind(list, v) {
  const s = `${v.name} ${v.section ?? ''}`.normalize('NFKC');
  if (list === 'sonar') return /曳航|可変深度|TACTASS|吊下/.test(s) ? 'towed' : 'sonar';
  if (list === 'ew') return /デコイ|チャフ|SRBOC|726|Mk 13[57]|Mk 36|KDAGAIE|DAGAIE|PK-|発射機|Nulka|MASS/.test(s) ? 'decoy' : 'esm';
  if (list === 'fire_control') return 'fc';
  if (list === 'radar') return /航海/.test(s) ? 'navradar' : /射撃|照射|指揮|管制/.test(s) ? 'fc' : 'radar';
  if (v.kind === 'close_in' || /CIWS|ファランクス|近接防御|SeaRAM|ゴールキーパー/.test(s)) return 'ciws';
  if (/VLS 発射の|垂直発射魚雷投射/.test(s) || v.section === 'VLS 搭載') return null; // 弾の側の行
  if (v.kind === 'vls' || /VLS|垂直/.test(s)) return 'vls';
  if (v.kind === 'torpedo' || /魚雷発射管|魚雷/.test(s) || /(?:324|533|650) mm/.test(s)) return 'torpedo';
  if (v.kind === 'asw_rocket' || /RBU|対潜ロケット|爆雷|87型 240/.test(s)) return 'asw';
  if (/掃海|掃討|機雷/.test(s)) return 'mine';
  if (v.kind === 'anti_ship' || /対艦|ハープーン|鷹撃|(?<!E)SSM|海星|雄風|NSM/.test(s)) return 'ssm';
  if (/12\.7|機関銃|機銃/.test(s)) return 'smallgun';
  if (/ ?mm|砲/.test(s)) return 'gun';
  if (/対空|紅旗|HHQ|シースパロー|RAM|ESSM/.test(s)) return 'sam';
  return null;
}
/** 光らせない部分：そばの手すり・台のまわりの小物（装備そのものでない） */
const SIDE = /手すり|係船|囲い|波よけ|受け$|砲身の受け|の横の|の後ろの覆い|の継ぎ目|の足元|甲板室|弾薬|の通路|(?<!と(?:円い|丸い|小さい)?)台$|座$|座と|輪$|整流|はしご|の柵|の足場|砲の後ろの|の後ろの低い|噴煙|囲む|支柱|の前の(?:低い|立った|両舷の横棒|黒い|箱形|張り出し|舷の扉の)|の柱$|の外の壁|近接防御は無し|の間の(?:小さい覆い|箱)|ホイップ|の高まり|枠$|台・柵|台・階段|の台の(?:箱|前)|台と次発|格子のマスト$|^前の塔$|柵$|壁$|救命筏|階段|の筒\($|甲板の柱と索|甲板の縁の筒/;

/** 種類の大きな組。武装の名と、射撃指揮レーダーの部分は結ばない */
const SIDEOF = { vls: 'w', ciws: 'w', asw: 'w', torpedo: 'w', ssm: 'w', sam: 'w', mine: 'w', smallgun: 'w', gun: 'w', decoy: 'e', esm: 'e', fc: 'r', navradar: 'r', radar: 'r', towed: 's', sonar: 's' };
const LISTSIDE = { armament: 'w', radar: 'r', fire_control: 'r', sonar: 's', ew: 'e' };
const fits = (list, kind) => !kind || SIDEOF[kind] === LISTSIDE[list] || (kind === 'decoy' && list === 'armament');
/** 括弧の補足を落とした名（「魚雷発射管の台（両舷）」→「魚雷発射管の台」） */
const bareName = (n) => n.normalize('NFKC').replace(/\([^()]*\)/g, '').replace(/\s+/g, '').trim();

/** 装備の表の行 → 型の印（名前と別名） */
const EQ_LIST = { radar_search: 'radar', radar_fc: 'radar', radar_nav: 'radar', fcs: 'fire_control', eo: 'fire_control', sonar: 'sonar', ew: 'ew', decoy: 'ew' };
export const eqMarks = (rows) => rows.map((e) => {
  const names = [...(e.name_ja ?? []).map((c) => c.v), ...(e.names ?? []).map((c) => c.v?.name)].filter(Boolean);
  return { id: e.id, country: e.country, kind: e.kind?.[0]?.v, label: names[0], marks: [...new Set(names.flatMap(marks))] };
});

/** 1 艦級の下書き。{ gear, left（結べなかった装備の名）, free（結べなかった装備らしい部分） } */
export function propose(cls, side, equipment = []) {
  const parts = side.parts.filter((p) => p.kind === 'equipment').map((p) => ({ node: p.node, name: p.name, kind: partKind(p.name), marks: marks(p.name), cal: calibre(p.name), side: SIDE.test(bareName(p.name)) }));
  const claims = [];
  for (const list of LISTS) for (const c of claimsOf(cls, list)) {
    const name = c.v?.name;
    if (!name || claims.some((x) => x.list === list && x.name === name)) continue;
    claims.push({ list, name, kind: claimKind(list, c.v), marks: marks(name), nodes: new Set() });
  }
  const free = new Set(parts.filter((p) => p.kind && !p.side));
  for (const c of claims) for (const p of parts) {
    if (p.side || !fits(c.list, p.kind)) continue;
    const loose = (a, b) => digits(a) && digits(a) === digits(b) && (a === digits(a) || b === digits(b)) && new Set(claims.flatMap((x) => x.marks).filter((m) => digits(m) === digits(b))).size === 1;
    if (!p.marks.some((a) => c.marks.some((b) => same(a, b) || loose(a, b)))) continue;
    c.nodes.add(p.node); c.by = '型番'; free.delete(p);
  }
  // 砲：口径が同じで、その口径の砲が武装に 1 つだけ
  const guns = claims.filter((c) => c.list === 'armament' && ['gun', 'ciws', 'smallgun'].includes(c.kind) && calibre(c.name).length);
  for (const p of [...free].filter((x) => ['gun', 'smallgun'].includes(x.kind) && x.cal.length)) {
    const hit = guns.filter((c) => calibre(c.name).some((x) => p.cal.includes(x)));
    if (hit.length === 1) { hit[0].nodes.add(p.node); hit[0].by ??= '口径'; free.delete(p); }
  }
  for (const kind of new Set(claims.map((c) => c.kind).filter(Boolean))) {
    let cs = claims.filter((c) => c.kind === kind);
    if (kind === 'torpedo' && cs.length > 1) cs = cs.filter((c) => /mm|発射管/.test(c.name)); // 発射管の扉は、弾でなく発射管の行へ
    const ps = [...free].filter((p) => p.kind === kind && (!p.marks.length || kind === 'vls' || kind === 'torpedo' || (cs.length === 1 && !cs[0].marks.length)));
    if (!ps.length) continue;
    if (cs.length === 1 && !cs[0].nodes.size) { for (const p of ps) { cs[0].nodes.add(p.node); free.delete(p); } cs[0].by ??= '1 種類だけ'; }
  }
  // 武装・搭載機器の行に無いが、部分の名前の型番が装備の表（data/equipment.json）の 1 つの行と同じ物（派生の艦級は、元の艦級と同じ装備の行を持たない）
  const eqs = [];
  for (const p of [...free]) {
    const all = equipment.filter((e) => fits(EQ_LIST[e.kind] ?? 'armament', p.kind) && p.marks.some((a) => e.marks.includes(a)));
    const own = all.filter((e) => e.country === cls.country), hit = own.length ? own : all; // 自国の行を先に
    if (hit.length !== 1) continue;
    const e = eqs.find((x) => x.equipment === hit[0].id) ?? eqs[eqs.push({ equipment: hit[0].id, nodes: new Set(), label: hit[0].label }) - 1];
    e.nodes.add(p.node); free.delete(p);
  }
  // 砲身・台座は砲塔と別の部分になっている。型番が書かれていないので、「主砲」の砲塔を結んだ行へ添える
  const main = (name) => /^(?:前の|後ろの)?(?:主砲|127 mm 砲)/.test(name.normalize('NFKC'));
  const guns2 = [...claims, ...eqs].filter((c) => (c.equipment || c.list === 'armament') && parts.some((p) => c.nodes.has(p.node) && main(p.name) && /砲塔|砲室|覆い|\)$|）$/.test(p.name)));
  if (guns2.length === 1) for (const p of parts) if (/^(?:前の|後ろの)?(?:主砲|127 mm 砲)の(?:台座と|台と)?砲身/.test(p.name.normalize('NFKC')) || (main(p.name) && /台座の縦の溝/.test(p.name))) { guns2[0].nodes.add(p.node); free.delete(p); }
  const order = (set) => side.parts.map((p) => p.node).filter((n) => set.has(n));
  return { eqs: eqs.map((e) => ({ ...e, nodes: order(e.nodes) })), gear: claims.filter((c) => c.nodes.size).map((c) => ({ list: c.list, name: c.name, nodes: side.parts.map((p) => p.node).filter((n) => c.nodes.has(n)), by: c.by })), left: claims.filter((c) => !c.nodes.size).map((c) => `${c.name}〔${c.kind ?? '-'}〕`), free: [...free].map((p) => `${p.node}＝${p.name}〔${p.kind}〕`) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), write = args.includes('--write'), force = args.includes('--force');
  const want = args.filter((a) => !a.startsWith('--'));
  const classes = new Map(read('data/classes.json').map((c) => [c.id, c]));
  const eq = eqMarks(read('data/equipment.json'));
  const dir = join(ROOT, 'profiles/gear');
  mkdirSync(dir, { recursive: true });
  for (const f of readdirSync(join(ROOT, 'profiles/glb')).filter((x) => x.endsWith('.json'))) {
    const id = f.slice(0, -5), cls = classes.get(id);
    if (!cls || (want.length && !want.includes(id))) continue;
    const side = read(`profiles/glb/${f}`), r = propose(cls, side, eq);
    if (!r.gear.length && !r.eqs.length && !r.left.length && !r.free.length) continue;
    const names = new Map(side.parts.map((p) => [p.node, p.name]));
    console.log(`${id}\n${r.gear.map((g) => `  ${g.name} ← ${g.nodes.map((n) => names.get(n)).join('｜')}${g.by === '型番' ? '' : `（${g.by}）`}`).join('\n')}${r.eqs.map((e) => `\n  ＋${e.label}〔${e.equipment}〕 ← ${e.nodes.map((n) => names.get(n)).join('｜')}`).join('')}${r.left.length ? `\n  × ${r.left.join('、')}` : ''}${r.free.length ? `\n  ？ ${r.free.join('、')}` : ''}`);
    const out = join(dir, `${id}.json`);
    if (write && (r.gear.length || r.eqs.length) && (force || !existsSync(out))) writeFileSync(out, `${JSON.stringify({ class: id, gear: [...r.gear.map(({ list, name, nodes }) => ({ list, name, nodes })), ...r.eqs.map(({ equipment, nodes }) => ({ equipment, nodes }))] }, null, 1)}\n`);
  }
}
