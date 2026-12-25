// 光る装備：拡大した立体の下に並べる装備の札と、押した装備の名前・性能の札（HTML を組むだけ。光らせるのは js/lit3d.js、繋ぎは js/holo.js）。
// どの部分がどの装備かは、公開の出力の holo/<艦級>.parts.<hash>.json（scripts/gear.mjs が profiles/gear から作る）。
import { esc } from './html.js';
import { claimGroups, confBadge, nonShipborneLabel, numQual, numText, periodText, rangeCompatible, roleChip } from './claims.js';
import { AC_SPEC_FIELDS, PERF_FIELDS } from './labels.js';
import { fGear, targetText } from './parts.js';
import { eqLabel } from './names.js';
import { acLabel, airRows } from './db.js';
import { deckNode } from './deck3d.js';
import { hrefOf } from './route.js';

const claimsOf = (c, list) => (list === 'armament' || list === 'aircraft' ? c?.[list] : c?.sensors?.[list]) ?? [];

/** 札のまとまり（この順に並べ、始めに小さく名を添える。「364」「艦首」のような名でも何の装備か分かるように） */
const GROUPS = [['aircraft', '艦載機'], ['armament', '武装'], ['radar', 'レーダー'], ['fire_control', '射撃管制'], ['ew', '電子戦'], ['sonar', 'ソナー']];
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
 * air は甲板の艦載機（holo/<艦級>.deck.<hash>.json の中身。js/deck3d.js）で、1 機種を 1 つの物にする。
 * 返り値：{ items: [{ key, group, label, nodes, rows: [{ list, name, claims } | { equipment }], deck?: 艦載機の並べ方と機種の行 }], part: 節の名 → { name, conf }, of: 節の名 → item }
 */
export function litItems(db, cls, file, air = null) {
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
  for (const d of air?.air ?? []) {
    const plane = db.byId.get(d.ac), node = deckNode(d.ac), claims = airRows(db, c, d);
    if (!plane || !claims.length) continue;
    const rows = [...new Set(claims.map((x) => x.v.name))].map((name) => ({ list: 'aircraft', name, claims: claims.filter((x) => x.v.name === name) }));
    items.push({ key: node, group: 'aircraft', labels: [acLabel(plane).replace(/（[^（）]*）$/, '')], nodes: [node], rows, deck: { ...d, plane, names: rows.map((r) => r.name) } });
    part.set(node, { name: acLabel(plane) });
  }
  for (const x of items) x.label = x.labels.join('／');
  // 艦載機は、何機も並ぶ艦（空母・揚陸艦）では先頭、1・2 機の艦では武装などの後
  const many = items.reduce((n, x) => n + (x.deck?.put.length ?? 0), 0) > 2;
  const at = (x) => (x.deck && !many ? GROUPS.length : GROUPS.findIndex(([k]) => k === x.group));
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
const RANK = { high: 0, medium: 1, low: 2 };
/** 確度のうち一番高い物・一番低い物 */
const best = (cs) => [...cs].sort((a, b) => (RANK[a] ?? 3) - (RANK[b] ?? 3))[0];
const worst = (cs) => [...cs].sort((a, b) => (RANK[b] ?? 3) - (RANK[a] ?? 3))[0];
function perfText(k, claims) {
  const [, label, unit, shape] = FIELD.get(k) ?? [k, k, null, 'text'];
  return valueText(label, claims, (c) => {
    if (shape === 'range') return `${numQual(numText(c.v.value, unit), c.qualifier)}${c.v.target ? `（${targetText(c.v.target)}）` : ''}`;
    if (shape === 'band') return `${c.v.band} 帯`;
    return numQual(numText(c.v, unit), c.qualifier);
  }, shape === 'range' ? rangeCompatible : undefined);
}
/** 1 項目の値の文：1 つの前提の値を 2 つまで並べ、割れは割れ、ほかの値があれば「ほか」と書く。one は値 1 つの文 */
function valueText(label, claims, one, compatible) {
  // 前提（role）の無い値を先に、次に艦載型の値。陸上型・輸出型の値しか無ければそれを出す。どれも前提は札で添える
  const groups = claimGroups(claims, { compatible });
  const g = groups.find((x) => !x.role) ?? groups.find((x) => !nonShipborneLabel(x.role)) ?? groups[0];
  if (!g) return null;
  // 同じ値の出典は 1 つにまとめ、2 つまで並べる。確度は、出している値の中で一番低い物
  const vals = new Map();
  for (const c of g.claims) { const t = one(c); vals.set(t, [...(vals.get(t) ?? []), c.conf]); }
  const shown = [...vals].slice(0, 2);
  return { label, role: g.role ?? '', text: shown.map(([t]) => t).join('・') + (vals.size > 2 || groups.length > 1 ? ' ほか' : ''), split: !!g.split, conf: worst(shown.map(([, cs]) => best(cs))) };
}
/** 装備の性能の要点（3 つまで）：[{ label: '射程', role: '1 門', text: '3〜4 km（空中目標）', split, conf }]。値が無ければ空 */
export function perfDigest(e) {
  // 前提が、その装備自身の名（YJ-62 の「YJ-62」）か項目の名（「口径」）と同じ値は、前提の無い値と同じに扱う
  const own = new Set(e.names ? eqLabel(e).split(/[\s（）]+/) : []);
  const plain = (k) => e.perf[k].map((c) => (c.role && (own.has(c.role) || c.role === FIELD.get(k)?.[1]) ? { ...c, role: undefined } : c));
  const all = DIGEST.filter((k) => e.perf?.[k]?.length).map((k) => perfText(k, plain(k))).filter(Boolean);
  return all.filter((t, i) => all.findIndex((x) => x.label === t.label) === i).slice(0, 3); // 単位違いの同じ項目（km と m の射程）は 1 つ
}
const perfHtml = (t) => `<span class="lit-k">${esc(t.label)}</span> ${t.role ? `${roleChip(t.role)} ` : ''}${esc(t.text)}${t.split ? ' <span class="split-badge">割れ</span>' : ''} ${confBadge(t.conf)}`;

/**
 * 艦級の行の、その名の値を全部（一覧の行と同じまとめ方）。前後の VLS・艦ごとの数の違い・出典の割れを、1 つ目だけにしない。
 * 返り値：[{ c, item, role, option, split, conf }]（同じ値は 1 つ。role が違えばつなぐ）
 */
export function rowValues(all, name) {
  const out = [], push = (c, o) => {
    const key = JSON.stringify([c.v, c.qualifier ?? '', c.item ?? '', c.from ?? '', c.to ?? '', o.option ?? '']), have = out.find((x) => x.key === key);
    if (!have) { out.push({ key, c, item: c.item, role: c.role, confs: [c.conf], ...o }); return; }
    have.confs.push(c.conf);
    if (c.role && have.role && !have.role.split('・').includes(c.role)) have.role += `・${c.role}`;
  };
  for (const g of claimGroups(all.filter((c) => c.choice === undefined), { list: true })) for (const c of g.claims) if (c.v?.name === name) push(c, { split: g.split });
  for (const c of all) if (c.choice !== undefined && c.v?.name === name) push(c, { split: false, option: c.option });
  return out.map(({ key, confs, ...x }) => ({ ...x, conf: best(confs) }));
}

// ---- HTML ----

/** 押せる札の並び（横に送れる 1 行） */
export const litBarHtml = (lit) => [...new Set(lit.items.map((x) => x.group))].map((g) => GROUPS.find(([k]) => k === g)).map(([k, name]) => {
  const chips = lit.items.map((x, i) => (x.group === k ? `<button type="button" class="lit-chip" data-lit-i="${i}" aria-pressed="false">${esc(x.label)}</button>` : '')).join('');
  const head = k === 'aircraft' ? `<button type="button" class="lit-deck" aria-pressed="true" aria-label="甲板に艦載機を並べる">${name}</button>` : `<span class="lit-gn" aria-hidden="true">${name}</span>`;
  return chips && `<div class="lit-g" role="group" aria-label="${name}">${head}${chips}</div>`;
}).join('');

const MAX_PARTS = 3;
/** 立体の形の確度（図の出典の欄と同じ言い方）。データの値の確度の印（高・中・低）とは別の物なので、言葉で書く */
const shapeText = (conf) => ({ A: '形は確かめた（確度 A）', B: '形は一部推定（確度 B）', C: '形は推定（確度 C）' })[conf] ?? '';
/** 艦載機の札に出す諸元（この順に 4 つまで）。全幅は、翼を畳んだ幅も添える */
const AC_DIGEST = ['length_m', 'span_m', 'rotor_diameter_m', 'speed_mach', 'speed_kmh', 'combat_radius_km', 'range_km'];
export function acDigest(a) {
  return AC_DIGEST.filter((k) => a.specs?.[k]?.length && !(k === 'speed_kmh' && a.specs.speed_mach)).slice(0, 4).map((k) => {
    const [, label, unit] = AC_SPEC_FIELDS.find((f) => f[0] === k), mach = k === 'speed_mach', all = a.specs[k], text = (c) => (mach ? 'マッハ ' : '') + numQual(numText(c.v, unit), c.qualifier);
    const folded = k === 'span_m' ? all.filter((c) => c.role === '折り畳み') : [];
    const t = valueText(mach ? '最大速度' : label, all.filter((c) => !folded.includes(c)), text);
    return t && folded.length ? { ...t, role: t.role === '展張' ? '' : t.role, text: `${t.text}（畳むと ${text(folded[0])}）` } : t;
  }).filter(Boolean);
}
/** 名前に並ぶ型：「／」の並びと、「SH-60J/K/L」のように末尾の字だけを並べた書き方を分ける。「陸軍のZ-10」は「Z-10」 */
export function variantsOf(name) {
  return String(name).replace(/^.+の/, '').split('／').flatMap((n) => { const m = /^(.*?)([A-Z])((?:\/[A-Z])+)$/.exec(n); return [n, ...(m ? [m[2], ...m[3].slice(1).split('/')].map((x) => m[1] + x) : [])]; });
}
/** 立体の元の型の断り（「形は J-15（J-15D の立体は無い）。」）。搭載の名がどれも立体の型そのものなら空 */
export function shapeNote(d) {
  if (d.of) return ''; // 機種の書かれていない行に結んだ物は、note で断る
  const same = new Set([d.shape, ...(d.same ?? [])]), others = d.names.filter((n) => !variantsOf(n).some((v) => same.has(v)));
  const wide = (name) => { const [n] = name.split(' '); return /系$/.test(name) || (d.shape.startsWith(n) && /[A-Z]/.test(d.shape[n.length] ?? '')); }, none = others.filter((n) => !wide(n)); // 「Z-20 系」「Z-20」「MQ-8 ファイアスカウト」は、立体の型（Z-20F・MQ-8C）も含む呼び方
  return others.length ? `形は ${d.shape}${none.length ? `（${none.join('・')} の立体は無い）` : ''}。` : '';
}
/** 艦載機の札の断り：並びは演出であること・立体の元の型・機体と畳んだ形の確度 */
function deckHtml(db, d) {
  const own = db.holo?.get(d.ac)?.glb?.conf, conf = shapeText(own), same = own && own === d.fold;
  return `<p class="lit-p">甲板の ${d.put.length} 機は一例（並び方と数は演出）。${esc(shapeNote(d))}${d.note ? `${esc(d.note)}。` : ''}${same ? `機体の形と畳んだ${esc(conf)}。` : `${conf ? `機体の${esc(conf)}。` : ''}${d.fold ? `畳んだ${esc(shapeText(d.fold))}。` : ''}`}</p>`;
}
/** 出典の欄に足す行：艦載機の形の出典は各機種の節にある */
export function deckSourceHtml(db, items) {
  const ds = items.filter((x) => x.deck).map((x) => x.deck);
  return ds.length ? `甲板の艦載機の形の出典と確度は、各機種の節の立体の下にあります：${ds.map((d) => `<a href="${esc(hrefOf(d.ac, d.plane.country))}">${esc(acLabel(d.plane))}</a>`).join('・')}。並び方と数は演出、翼と回転翼を畳んだ形は推定です` : '';
}
/** 光っている部分の名：多ければ 3 つと残りの数。確度は形の確度 */
function partsHtml(lit, item) {
  const ps = item.nodes.map((n) => lit.part.get(n)).filter(Boolean), names = [...new Set(ps.map((p) => p.name))];
  if (!names.length || (!item.rows.length && names[0] === item.label)) return ps[0] ? `<p class="lit-p">${esc(shapeText(ps[0].conf))}</p>` : '';
  const worst = ps.map((p) => p.conf).sort().pop();
  return `<p class="lit-p">光っている所：${esc(names.slice(0, MAX_PARTS).join('、'))}${names.length > MAX_PARTS ? ` ほか${names.length - MAX_PARTS}` : ''}<span class="lit-c">${esc(shapeText(worst))}</span></p>`;
}
/** 艦載機の札の上：機種の名（機種の節への link）・並びと形の断り・諸元の要点。断りは、低い画面でも送らずに見える所に置く */
function planeHtml(db, d) {
  const a = d.plane;
  const t = acDigest(a);
  return `<div class="lit-r"><div class="lit-n"><a class="eqlink" href="${esc(hrefOf(a.id, a.country))}">${esc(acLabel(a))}</a></div>${deckHtml(db, d)}${t.length ? `<div class="lit-v">${t.map(perfHtml).join('<span class="sep">｜</span>')}</div>` : ''}</div>`;
}
/** 選んだ装備の札：名前（装備の節・載せている艦級への link）・数・性能の要点・光っている所 */
export function litCardHtml(db, cls, lit, item) {
  const c = db.byId.get(cls), country = c?.country, gear = fGear(db, country);
  /** 1 つの名の値を並べる。2 つ目からは、前と同じ装備への link を繰り返さない */
  const valuesHtml = (r) => {
    const vals = rowValues(claimsOf(c, r.list), r.name), seen = new Set();
    return vals.map((x) => {
      const key = (x.c.equipment ?? []).join(), html = gear({ ...x.c.v, section: undefined }, x.c), again = key && seen.has(key);
      seen.add(key);
      const tags = `${(vals.length > 1 || x.split) && x.item && x.item !== r.name ? `<span class="item">${esc(x.item)}</span> ` : ''}${x.option ? `<span class="chip chip-opt">いずれか：${esc(x.option)}</span> ` : ''}${x.role ? `${roleChip(x.role)} ` : ''}`;
      const per = periodText(x.c.from, x.c.to);
      return `<div class="lit-n">${tags}${again ? html.replace(/ <a class="eqlink"[^>]*>[^<]*<\/a>/g, '') : html}${per ? ` <span class="per">${esc(per)}</span>` : ''}${x.split ? ' <span class="split-badge">割れ</span>' : ''} ${confBadge(x.conf)}</div>`;
    }).join('');
  };
  const rows = item.rows.map((r) => {
    const es = r.equipment ? [r.equipment] : [...new Set(r.claims.flatMap((c) => c.equipment ?? []))].map((id) => db.byId.get(id)).filter(Boolean);
    const head = r.equipment ? `<a class="eqlink" href="${esc(hrefOf(r.equipment.id, country))}">${esc(eqLabel(r.equipment))}</a>`
      : '';
    const perf = es.map((e) => [e, perfDigest(e)]).filter(([, t]) => t.length);
    return `<div class="lit-r">${head ? `<div class="lit-n">${head}</div>` : valuesHtml(r)}${perf.map(([e, t]) => `<div class="lit-v">${perf.length > 1 ? `<span class="lbl">${esc(eqLabel(e).replace(/（[^（）]*）$/, ''))}</span> ` : ''}${t.map(perfHtml).join('<span class="sep">｜</span>')}</div>`).join('')}</div>`;
  });
  const x = '<button type="button" class="lit-x" aria-label="光らせるのをやめる">×</button>';
  if (item.deck) return `${x}${planeHtml(db, item.deck)}<div class="lit-r"><div class="lit-k">この艦級の搭載</div>${item.rows.map(valuesHtml).join('')}</div>`;
  return `${x}${rows.length ? rows.join('') : `<div class="lit-r"><div class="lit-n">${esc(item.label)}</div></div>`}${partsHtml(lit, item)}`;
}

/** 艦級の節の武装・搭載機器の行に添える「立体で見る」（対応表にある装備だけ）。renderClaims の extra に渡す */
export function litExtra(db, cls, list) {
  const names = new Set(db.holo?.get(cls)?.glb?.gear?.[list] ?? []);
  if (!names.size) return undefined;
  return (cs) => (names.has(cs[0].v?.name) ? { meta: `<button type="button" class="lit-go" data-lit-list="${esc(list)}" data-lit-name="${esc(cs[0].v.name)}" aria-haspopup="dialog" aria-label="立体で見る：${esc(cs[0].v.name)}">立体で見る</button>` } : {});
}
