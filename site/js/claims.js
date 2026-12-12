// claim の読み方と値の整形。README の「claim が 2 つ以上あるとき」の読み方どおりに見せる。
import { esc, join } from './html.js';
import { CONF_JA } from './labels.js';
import { bookHref } from './route.js';

/** 艦載型でない数字の札（scripts/check.mjs と同じ。試験で突き合わせる） */
export const NON_SHIPBORNE_LABELS = ['陸上型', '輸出型', '空中発射型'];

/**
 * claim の配列を「1 つの値のまとまり」に分ける（scripts/check.mjs の claimGroups と同じ。試験で突き合わせる）。
 * - 一覧の項目：item ごと（item が無ければ claim ごとに別の項目）
 * - role・期間・choice・option が違えば別のまとまり
 * - 同じまとまりで v が合わなければ割れ（split）
 */
export function claimGroups(claims, { list = false, compatible = (a, b) => a === b } = {}) {
  const groups = new Map();
  claims.forEach((c, i) => {
    const item = list ? (c.item ?? `#${i}`) : '';
    const key = JSON.stringify([item, c.role ?? '', c.from ?? '', c.to ?? '', c.choice ?? '', c.option ?? '']);
    if (!groups.has(key)) {
      groups.set(key, { item: c.item, role: c.role, from: c.from, to: c.to, choice: c.choice, option: c.option, claims: [] });
    }
    groups.get(key).claims.push(c);
  });
  return [...groups.values()].map((g) => {
    const values = [...new Set(g.claims.map((c) => JSON.stringify(c.v)))].map((v) => JSON.parse(v));
    const conflicts = [];
    for (let a = 0; a < values.length; a++) {
      for (let b = a + 1; b < values.length; b++) {
        if (!compatible(values[a], values[b])) conflicts.push([values[a], values[b]]);
      }
    }
    return { ...g, split: conflicts.length > 0, conflicts };
  });
}

/** 選択の組：choice → option → claim の配列 */
export function choiceOptions(claims) {
  const out = new Map();
  for (const c of claims) {
    if (c.choice === undefined) continue;
    if (!out.has(c.choice)) out.set(c.choice, new Map());
    const opts = out.get(c.choice);
    if (!opts.has(c.option)) opts.set(c.option, []);
    opts.get(c.option).push(c);
  }
  return out;
}

/** role に艦載型でない数字の札があれば、その札 */
export function nonShipborneLabel(role) {
  if (!role) return null;
  return NON_SHIPBORNE_LABELS.find((l) => role.includes(l)) ?? null;
}

// ---- 数と日付 ----

/** 数を丸めずに桁区切りで書く */
export function fmtN(n) {
  const s = String(n);
  const [i, f] = s.split('.');
  const neg = i.startsWith('-');
  const body = (neg ? i.slice(1) : i).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + body + (f !== undefined ? `.${f}` : '');
}

/** 数か幅 {min, max} */
export function numText(v, unit = '') {
  const u = unit ? ` ${unit}` : '';
  if (v && typeof v === 'object') return `${fmtN(v.min)}〜${fmtN(v.max)}${u}`;
  return `${fmtN(v)}${u}`;
}

/** 数の qualifier：approx＝約、min＝以上、max＝以下 */
export function numQual(text, q) {
  if (q === 'approx') return `約 ${text}`;
  if (q === 'min') return `${text} 以上`;
  if (q === 'max') return `${text} 以下`;
  return text;
}

/** 日付か幅 {min, max} */
export function dateText(d) {
  if (d && typeof d === 'object') return `${d.min}〜${d.max}`;
  return String(d);
}

/** 日付の qualifier：approx＝頃、min＝以後、max＝以前 */
export function dateQual(text, q) {
  if (q === 'approx') return `${text} 頃`;
  if (q === 'min') return `${text} 以後`;
  if (q === 'max') return `${text} 以前`;
  return text;
}

/** 期間（from を含み to を含まない）。qualifier は from に掛ける */
export function periodText(from, to, qualifier) {
  if (from === undefined && to === undefined) return '';
  const f = from !== undefined ? dateQual(dateText(from), qualifier) : null;
  const t = to !== undefined ? dateText(to) : null;
  if (f && t) return `${f} から ${t} まで`;
  if (f) return `${f} から`;
  return `${t} まで`;
}

// ---- claim の印 ----

/** 確度の印 */
export function confBadge(conf) {
  return `<span class="cf cf-${esc(conf)}" title="確度 ${esc(CONF_JA[conf] ?? conf)}">${esc(CONF_JA[conf] ?? conf)}</span>`;
}

// 出典の記号 → 記事名（buildDb が入れる）。記号の title に出す
let sourceTitles = new Map();
export function setSourceTitles(map) {
  sourceTitles = map;
}

// 出典の記号の飛ぶ先の国（その国の長い頁の巻末の出典）。頁の中身を描く関数が withSourceCountry で決める
let sourceCountry = 'CN';
/** 出典の記号の飛ぶ先を country の長い頁にして fn を描く（描き終えたら戻す） */
export function withSourceCountry(country, fn) {
  const before = sourceCountry;
  sourceCountry = country || 'CN';
  try {
    return fn();
  } finally {
    sourceCountry = before;
  }
}

/** 出典の記号（長い頁の巻末の出典の、その行への link。title に記事名） */
export function srcLinks(src) {
  return (src ?? []).map((s) => {
    const t = sourceTitles.get(s);
    return `<a class="src" href="${bookHref(s, sourceCountry)}"${t ? ` title="${esc(t)}"` : ''}>${esc(s)}</a>`;
  }).join('');
}

/** 射程・探知距離：目標の前提（target）が違う値は割れでなく、前提ごとの値 */
export function rangeCompatible(a, b) {
  return JSON.stringify(a?.target ?? null) !== JSON.stringify(b?.target ?? null) || JSON.stringify(a) === JSON.stringify(b);
}

/** 補足（畳む） */
export function noteHtml(note) {
  if (!note) return '';
  return `<details class="note"><summary>注</summary><span>${esc(note)}</span></details>`;
}

/** claim の印：確度・出典・時点・補足 */
export function metaHtml(c) {
  return `<span class="meta">${confBadge(c.conf)}${srcLinks(c.src)}${c.asof ? `<span class="asof">${esc(c.asof)}</span>` : ''}${noteHtml(c.note)}</span>`;
}

/** role の札（艦載型でない数字の札は目立たせる） */
export function roleChip(role) {
  if (!role) return '';
  const ns = nonShipborneLabel(role);
  return `<span class="chip${ns ? ' chip-ns' : ''}">${esc(role)}</span>`;
}

// ---- claim の配列を見せる ----

/**
 * claim の配列を HTML にする。
 * @param {object[]} claims
 * @param {object} o
 * @param {(v:any, c:object) => string} o.fmt 値の HTML（qualOn が 'from' でなければ qualifier も fmt が書く）
 * @param {boolean} [o.list] 一覧の項目（item・choice/option を使う）
 * @param {'v'|'from'} [o.qualOn] qualifier の掛かる先。履歴の項目は from
 * @param {Function} [o.compatible] 割れにしない値の組
 * @param {(cs:object[]) => {v?:string, meta?:string}} [o.extra] 1 行（同じ値の claim）に添える HTML：v は値の後、meta は印の後
 */
export function renderClaims(claims, { fmt, list = false, qualOn = 'v', compatible, extra } = {}) {
  if (!claims || claims.length === 0) return '<span class="none">—</span>';
  const plain = list ? claims.filter((c) => c.choice === undefined) : claims;
  const groups = claimGroups(plain, { list, compatible });
  const out = groups.map((g) => groupHtml(g, { fmt, list, qualOn, extra }));
  if (list) {
    for (const [choice, opts] of choiceOptions(claims)) {
      const rows = [...opts].map(([opt, cs]) => `<div class="opt"><div class="gh"><span class="chip chip-opt">${esc(opt)}</span></div>${cs.map((c) => rowHtml([c], fmt(c.v, c), qualOn, extra)).join('')}</div>`);
      out.push(`<div class="g choice"><div class="gh"><span class="chip chip-choice">${esc(choice)}</span><span class="lbl">いずれか 1 つ</span></div>${rows.join('<div class="or">または</div>')}</div>`);
    }
  }
  return `<div class="claims">${out.join('')}</div>`;
}

function groupHtml(g, { fmt, list, qualOn, extra }) {
  // 同じ値（と qualifier）の claim は 1 行にまとめ、印を並べる
  const rows = new Map();
  for (const c of g.claims) {
    const key = JSON.stringify([c.v, c.qualifier ?? '', c.prefix ?? '']);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(c);
  }
  const head = join([
    list && g.item !== undefined && g.claims.length > 1 ? `<span class="item">${esc(g.item)}</span>` : '',
    roleChip(g.role),
    g.split ? '<span class="split-badge" title="出典で値が割れる">割れ</span>' : '',
  ]);
  const body = [...rows.values()].map((cs) => rowHtml(cs, fmt(cs[0].v, cs[0]), qualOn, extra)).join('');
  return `<div class="g${g.split ? ' split' : ''}">${head ? `<div class="gh">${head}</div>` : ''}${body}</div>`;
}

function rowHtml(cs, valueHtml, qualOn, extra) {
  // 期間は claim ごと（同じまとまりなら同じ）
  const c0 = cs[0];
  const period = periodText(c0.from, c0.to, qualOn === 'from' ? c0.qualifier : undefined);
  const x = extra ? extra(cs) : {};
  return `<div class="cv"><span class="v">${valueHtml}${x.v ?? ''}</span>${period ? `<span class="per">${esc(period)}</span>` : ''}${cs.map(metaHtml).join('')}${x.meta ?? ''}</div>`;
}

/** 履歴の項目のいまの値（to の無い claim の v。重ならないように） */
export function currentValues(claims) {
  return [...new Set((claims ?? []).filter((c) => c.to === undefined && c.role === undefined).map((c) => c.v))];
}

/** 最初の値（見出し用） */
export function firstValue(claims) {
  const cur = (claims ?? []).filter((c) => c.to === undefined && c.role === undefined);
  return (cur[0] ?? claims?.[0])?.v;
}
