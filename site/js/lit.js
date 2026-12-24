// 光る装備：拡大した立体の下に並べる装備の札と、押した装備の名前・性能の札（HTML を組むだけ。光らせるのは js/lit3d.js、繋ぎは js/holo.js）。
// どの部分がどの装備かは、公開の出力の holo/<艦級>.parts.<hash>.json（scripts/gear.mjs が profiles/gear から作る）。
import { esc } from './html.js';
import { claimGroups, confBadge, nonShipborneLabel, numQual, numText, rangeCompatible } from './claims.js';
import { PERF_FIELDS } from './labels.js';
import { fGear, targetText } from './parts.js';
import { eqLabel } from './names.js';
import { hrefOf } from './route.js';

const claimsOf = (c, list) => (list === 'armament' ? c?.armament : c?.sensors?.[list]) ?? [];

/** 札のまとまり（この順に並べ、始めに小さく名を添える。「364」「艦首」のような名でも何の装備か分かるように） */
const GROUPS = [['armament', '武装'], ['radar', 'レーダー'], ['fire_control', '射撃管制'], ['ew', '電子戦'], ['sonar', 'ソナー']];
/** 装備の表の種類 → まとまり（ほかは武装） */
const KIND_GROUP = { radar_search: 'radar', radar_nav: 'radar', radar_fc: 'fire_control', fcs: 'fire_control', eo: 'fire_control', ew: 'ew', decoy: 'ew', sonar: 'sonar' };
/** 魚雷発射管の口径（mm）。口径だけの名の、ほかは砲 */
const TUBE_MM = new Set(['324', '400', '533', '650']);
/** 札に出す短い名：括弧の補足を落とす（「346B型 C/S 帯 AESA（4 面）」→「346B型 C/S 帯 AESA」）。口径だけの名（「30 mm」）には何かを足す */
export function shortGear(name) {
  const s = trimGear(name), m = /^([\d.]+) mm(\/\d+)?$/.exec(s);
  return m ? `${s} ${TUBE_MM.has(m[1]) ? '魚雷発射管' : '砲'}` : s;
}
const trimGear = (name) => String(name).replace(/(\w)（[^（）]*）(?=\S)/g, '$1 ').replace(/（[^（）]*）/g, '').trim() || String(name);

/**
 * 部分の表（file）から、光らせる物の並びを作る。同じ部分を指す行は 1 つにまとめる（出典で名が割れている装備・載せ替えた発射機）。
 * 返り値：{ items: [{ key, group, label, nodes, rows: [{ list, name, claims } | { equipment }] }], part: 節の名 → { name, conf }, of: 節の名 → item }
 */
export function litItems(db, cls, file) {
  const c = db.byId.get(cls), parts = Array.isArray(file?.parts) ? file.parts : [];
  const part = new Map(parts.filter((p) => Array.isArray(p)).map(([node, name, , conf]) => [node, { name, conf }]));
  const items = [];
  for (const g of Array.isArray(file?.gear) ? file.gear : []) {
    const nodes = (g.n ?? []).map((i) => parts[i]?.[0]).filter(Boolean);
    const e = g.equipment ? db.byId.get(g.equipment) : null;
    const claims = g.list ? claimsOf(c, g.list).filter((x) => x.v?.name === g.name) : [];
    if (!nodes.length || (!e && !claims.length)) continue;
    const row = e ? { equipment: e } : { list: g.list, name: g.name, claims }, label = e ? eqLabel(e).replace(/（[^（）]*）$/, '') : shortGear(g.name);
    const key = nodes.join('|'), have = items.find((x) => x.key === key);
    if (have) { have.rows.push(row); if (!have.labels.includes(label)) have.labels.push(label); } else items.push({ key, group: g.list ?? KIND_GROUP[e.kind?.[0]?.v] ?? 'armament', labels: [label], nodes, rows: [row] });
  }
  for (const x of items) x.label = x.labels.join('／');
  const at = (x) => GROUPS.findIndex(([k]) => k === x.group);
  items.sort((a, b) => at(a) - at(b));
  const of = new Map();
  for (const x of items) for (const n of x.nodes) if (!of.has(n)) of.set(n, x);
  return { items, part, of };
}
/** 装備の表に無い部分（艦橋・煙突など）を押したときの物：名前だけ */
export function plainItem(lit, node) {
  const p = lit.part.get(node);
  return p ? { key: node, label: p.name, nodes: [node], rows: [] } : null;
}
/** 節の「立体で見る」から開くとき：その名の行を持つ物 */
export const findItem = (lit, list, name) => lit.items.find((x) => x.rows.some((r) => r.list === list && r.name === name)) ?? null;

// ---- 性能の 1 行 ----

/** 札に出す性能（この順に 3 つまで）。ほかは装備の節で見る */
const DIGEST = ['range_km', 'range_nmi', 'range_m', 'detection_range_km', 'tracking_range_km', 'altitude_km', 'caliber_mm', 'rate_rpm', 'speed_mach', 'speed_kn', 'tubes', 'cells_per_module', 'cell_size_mm', 'band', 'depth_m', 'warhead_kg'];
const FIELD = new Map(PERF_FIELDS.map((f) => [f[0], f]));
function perfText(k, claims) {
  const [, label, unit, shape] = FIELD.get(k) ?? [k, k, null, 'text'];
  // 陸上型・輸出型などの値しか無いときは、そう書く
  const own = claims.filter((c) => !nonShipborneLabel(c.role)), use = own.length ? own : claims;
  const groups = claimGroups(use, { compatible: shape === 'range' ? rangeCompatible : undefined }), g = groups[0];
  if (!g) return null;
  const one = (c) => {
    if (shape === 'range') return `${numQual(numText(c.v.value, unit), c.qualifier)}${c.v.target ? `（${targetText(c.v.target)}）` : ''}`;
    if (shape === 'band') return `${c.v.band} 帯`;
    return numQual(numText(c.v, unit), c.qualifier);
  };
  const texts = [...new Set(g.claims.map(one))], tag = own.length ? '' : `${nonShipborneLabel(use[0].role)}の値 `;
  // 割れは 2 つまで並べて「割れ」と書く。ほかの前提・役割の値があれば「ほか」（全部は装備の節で見る）
  const more = texts.length > 2 || groups.length > 1 || use.length < claims.length;
  return { label, text: `${tag}${texts.slice(0, 2).join('・')}${more ? ' ほか' : ''}`, split: !!g.split, conf: g.claims.map((c) => c.conf).sort()[0] };
}
/** 装備の性能の要点（3 つまで）：[{ label: '射程', text: '3〜4 km（空中目標）', split, conf }]。値が無ければ空 */
export function perfDigest(e) {
  const all = DIGEST.filter((k) => e.perf?.[k]?.length).map((k) => perfText(k, e.perf[k])).filter(Boolean);
  return all.filter((t, i) => all.findIndex((x) => x.label === t.label) === i).slice(0, 3); // 単位違いの同じ項目（km と m の射程）は 1 つ
}
const perfHtml = (t) => `<span class="lit-k">${esc(t.label)}</span> ${esc(t.text)}${t.split ? ' <span class="split-badge">割れ</span>' : ''} ${confBadge(t.conf)}`;

// ---- HTML ----

/** 押せる札の並び（横に送れる 1 行） */
export const litBarHtml = (lit) => GROUPS.map(([k, name]) => {
  const chips = lit.items.map((x, i) => (x.group === k ? `<button type="button" class="lit-chip" data-lit-i="${i}" aria-pressed="false">${esc(x.label)}</button>` : '')).join('');
  return chips && `<div class="lit-g" role="group" aria-label="${name}"><span class="lit-gn" aria-hidden="true">${name}</span>${chips}</div>`;
}).join('');

const MAX_PARTS = 3;
/** 立体の形の確度（図の出典の欄と同じ言い方）。データの値の確度の印（高・中・低）とは別の物なので、言葉で書く */
const shapeText = (conf) => ({ A: '形は確かめた（確度 A）', B: '形は一部推定（確度 B）', C: '形は推定（確度 C）' })[conf] ?? '';
/** 光っている部分の名：多ければ 3 つと残りの数。確度は形の確度 */
function partsHtml(lit, item) {
  const ps = item.nodes.map((n) => lit.part.get(n)).filter(Boolean), names = [...new Set(ps.map((p) => p.name))];
  if (!names.length || (!item.rows.length && names[0] === item.label)) return ps[0] ? `<p class="lit-p">${esc(shapeText(ps[0].conf))}</p>` : '';
  const worst = ps.map((p) => p.conf).sort().pop();
  return `<p class="lit-p">光っている所：${esc(names.slice(0, MAX_PARTS).join('、'))}${names.length > MAX_PARTS ? ` ほか${names.length - MAX_PARTS}` : ''}<span class="lit-c">${esc(shapeText(worst))}</span></p>`;
}
/** 選んだ装備の札：名前（装備の節・載せている艦級への link）・数・性能の要点・光っている所 */
export function litCardHtml(db, cls, lit, item) {
  const country = db.byId.get(cls)?.country, gear = fGear(db, country);
  const rows = item.rows.map((r) => {
    const es = r.equipment ? [r.equipment] : [...new Set(r.claims.flatMap((c) => c.equipment ?? []))].map((id) => db.byId.get(id)).filter(Boolean);
    const head = r.equipment ? `<a class="eqlink" href="${esc(hrefOf(r.equipment.id, country))}">${esc(eqLabel(r.equipment))}</a>`
      : `${gear({ ...r.claims[0].v, section: undefined }, r.claims[0])} ${confBadge(r.claims[0].conf)}`;
    const perf = es.map((e) => [e, perfDigest(e)]).filter(([, t]) => t.length);
    return `<div class="lit-r"><div class="lit-n">${head}</div>${perf.map(([e, t]) => `<div class="lit-v">${perf.length > 1 ? `<span class="lbl">${esc(eqLabel(e).replace(/（[^（）]*）$/, ''))}</span> ` : ''}${t.map(perfHtml).join('<span class="sep">｜</span>')}</div>`).join('')}</div>`;
  });
  return `<button type="button" class="lit-x" aria-label="光らせるのをやめる">×</button>${rows.length ? rows.join('') : `<div class="lit-r"><div class="lit-n">${esc(item.label)}</div></div>`}${partsHtml(lit, item)}`;
}

/** 艦級の節の武装・搭載機器の行に添える「立体で見る」（対応表にある装備だけ）。renderClaims の extra に渡す */
export function litExtra(db, cls, list) {
  const names = new Set(db.holo?.get(cls)?.glb?.gear?.[list] ?? []);
  if (!names.size) return undefined;
  return (cs) => (names.has(cs[0].v?.name) ? { meta: `<button type="button" class="lit-go" data-lit-list="${esc(list)}" data-lit-name="${esc(cs[0].v.name)}" aria-haspopup="dialog">立体で見る</button>` } : {});
}
