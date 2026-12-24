// 「編隊」（#/fleet）と「大きさ比べ」（#/size）の頁の HTML と、個艦の行の「足どり」。
// どれもデータから文字を組むだけの関数（描くのは js/stage.js と js/fleet3d.js）。
import { esc, extLink } from './html.js';
import { hashOf, bookHref, hrefOf } from './route.js';
import { firstValue, numText } from './claims.js';
import { COUNTRY_CODES, countryInfo } from './labels.js';
import { nameOf } from './db.js';
import { classLabel, primaryType, shipTag, shipParts } from './names.js';
import { collator, matches, norm } from './parts.js';
import { fact, sideOf } from './book.js';
import { rowList } from './finder.js';
import { shortDay, dayText, wayText, modelOf, hasModel, canLineUp } from './tracks.js';

/** 大きさ比べに一度に並べる数 */
export const SIZE_MAX = 6;
/** 個艦の行に初めから出す足どりの数 */
export const TRACK_ROWS = 8;
/** 最近の編隊の一覧に初めから出す数 */
export const FLEET_ROWS = 12;

export const fleetHref = (p) => hashOf('fleet', null, p ? { p: p.id } : {});
export const sizeHref = (ids) => hashOf('size', null, ids?.length ? { ids: ids.join(',') } : {});

/** 発表の 1 隻の名：決まった艦は「DDG 123 淮南」（番号は発表の番号）、決まらない艦は発表の書き方（フーチン級補給艦 881・ドゥブナ級補給艦・キロ級潜水艦 2隻） */
export const memberName = (db, m) => (m.ship ? shipTag(db, db.byId.get(m.ship), { hull: m.hull }) : `${m.cls} ${m.hull ?? (m.n > 1 ? `${m.n}隻` : '')}`.trim());
/** 同じ発表の、同じ海峡・同じ向きの別の日の通過：「12/18 に DDG 123 淮南」（に は to）。skip の艦は除く */
function nearText(db, p, skip, year, to) {
  return p.near.map((q) => {
    const names = memberOrder(db, q.members.filter((m) => !m.ship || !skip.has(m.ship))).map((m) => keep(memberName(db, m)));
    return names.length ? `${shortDay(q.date, year, q.end)} ${to} ${names.join('、')}` : '';
  }).filter(Boolean).join('、');
}

/** 名前の途中（「DDG 123」と艦名の間）で行を折らない */
const keep = (t) => t.replace(/ /g, '\u00a0');

// ---- 編隊 ----

/** 編隊の艦の順：空母・揚陸艦（大きい艦）→ 水上戦闘艦 → ほか → 補給艦など。先頭が先導の位置に来る（並びは演出） */
const lead = (code) => {
  const c = String(code ?? '');
  if (/^CV/.test(c)) return 0;
  if (/^LH/.test(c)) return 1;
  if (/^(CG|DD|FF|K)/.test(c)) return 2;
  if (/^(AO|AG|AS|AH|AT|AR|AP|AK)/.test(c)) return 4;
  return 3;
};
/** 発表の艦を、編隊の順（大きい艦が先、補給艦は後）に並べる */
const memberOrder = (db, ms) => {
  const code = (m) => (m.ship ? primaryType(db.byId.get(firstValue(db.byId.get(m.ship).class))) : null);
  return [...ms].sort((a, b) => lead(code(a)) - lead(code(b)) || collator.compare(memberName(db, a), memberName(db, b)));
};
/** 通過 → 場に並べる艦（立体のある艦だけ）と、立体が無くて並べない艦の名 */
export function fleetOf(db, p) {
  const items = [], without = [];
  for (const m of p.members) {
    const model = m.ship ? modelOf(db, m.ship) : null;
    if (!model) { without.push(memberName(db, m)); continue; }
    const s = db.byId.get(m.ship);
    if (items.some((x) => x.key === s.id)) continue;
    items.push({ key: s.id, model, country: s.country, tag: shipTag(db, s, { hull: m.hull }), brief: shipTag(db, s, { hull: m.hull, brief: true }), sub: lengthText(db, model), len: lengthNum(db, model), code: primaryType(db.byId.get(model)) });
  }
  // 同じ役目の中は、長い順・番号の順
  items.sort((a, b) => lead(a.code) - lead(b.code) || (b.len ?? 0) - (a.len ?? 0) || collator.compare(a.tag, b.tag));
  return { items, without };
}
/** 頁の題：「12/19 宮古海峡を北西へ」 */
export const fleetTitle = (p, year = new Date().getFullYear()) => `${shortDay(p.date, year, p.end)} ${wayText(p)}`;
/** 艦名の分からない艦・同じ発表の別の日の通過があれば、その文（無ければ空） */
export function fleetNear(db, p, year = new Date().getFullYear()) {
  const t = nearText(db, p, new Set(p.members.map((m) => m.ship).filter(Boolean)), year, 'の');
  return `${p.more ? `ほかの${p.more}隻は、データに艦名がありません。` : ''}${t ? `同じ発表に、${t} の通過もあります。` : ''}`;
}
/** 題の下の 1 行：「CV 16 遼寧 ほか2隻。太平洋から東シナ海へ」 */
export function fleetSub(db, p, items) {
  const n = p.count;
  const head = items[0]?.tag ?? memberName(db, p.members[0]);
  return `${head}${n > 1 ? ` ほか${n - 1}隻` : ''}。${p.from && p.to ? `${p.from}から${p.to}へ` : '統合幕僚監部の発表'}`;
}

/** 並べて見られる通過の一覧（いま見ている通過に印） */
export function fleetListHtml(db, tracks, cur, year = new Date().getFullYear()) {
  const list = tracks.list.filter((p) => canLineUp(db, p));
  const row = (p) => {
    const { items, without } = fleetOf(db, p);
    const names = [...items.map((x) => x.tag), ...without];
    return `<a class="fl-row" href="${esc(fleetHref(p))}"${p.id === cur ? ' aria-current="true"' : ''}><span class="fl-d">${esc(shortDay(p.date, year, p.end))}</span><span class="fl-w">${esc(wayText(p))}</span><span class="fl-n">${esc(names.map(keep).join('、'))}</span></a>`;
  };
  const more = list.slice(FLEET_ROWS);
  // 古い編隊を開いているときは、畳んだ中にあっても見えるように開いておく
  const open = more.some((p) => p.id === cur);
  return `${list.slice(0, FLEET_ROWS).map(row).join('')}${more.length ? `<details class="fl-more"${open ? ' open' : ''}><summary>前の編隊 ${more.length} 件</summary>${more.map(row).join('')}</details>` : ''}`;
}

/** 並んでいる艦の一覧（押すとその艦に寄る） */
export const membersHtml = (items) => `<div class="fl-ms">${items.map((x) => `<button type="button" class="fchip" data-pick="${esc(x.key)}">${esc(x.tag)}</button>`).join('')}</div>`;

// ---- 足どり ----

/** 足どりの 1 行 */
function trackRow(db, id, p, here) {
  const others = memberOrder(db, p.members.filter((m) => m.ship !== id));
  const names = others.map((m) => (m.ship ? `<a href="${esc(bookHref(m.ship))}">${esc(keep(memberName(db, m)))}</a>` : esc(keep(memberName(db, m)))));
  const day = p.url ? extLink(p.url, dayText(p.date, p.end)) : esc(dayText(p.date, p.end));
  const near = nearText(db, p, new Set([id]), Number(p.date.slice(0, 4)), 'に');
  const rest = p.more ? `ほかに${p.more}隻` : '';
  const same = [names.length ? `一緒に ${names.join('、')}${rest && `、${rest}`}` : rest || (near ? '' : p.lack ? '発表にはほかの艦もあります' : '単独'), near ? esc(`同じ発表で ${near}`) : ''].filter(Boolean);
  const go = canLineUp(db, p) ? (p.id === here ? '<span class="fl-here">表示中</span>' : `<a class="fl-go" href="${esc(fleetHref(p))}">並べる</a>`) : '';
  return `<li><span class="fl-d">${day}</span><span class="fl-w">${esc(wayText(p))}${same.map((t) => `<small>${t}</small>`).join('')}</span>${go}</li>`;
}
/** 個艦の足どり（新しい順）。通過が無ければ空。here はいま並べている通過 */
export function trackHtml(db, tracks, id, here = null) {
  const list = tracks.byShip.get(id) ?? [];
  if (!list.length) return '';
  const more = list.slice(TRACK_ROWS);
  return `<h4 class="fl-h">足どり<span class="fl-c">${list.length} 回</span></h4>
<ol class="fl-tr">${list.slice(0, TRACK_ROWS).map((p) => trackRow(db, id, p, here)).join('')}</ol>${more.length ? `<details class="fl-more"><summary>前の ${more.length} 回</summary><ol class="fl-tr">${more.map((p) => trackRow(db, id, p, here)).join('')}</ol></details>` : ''}
<p class="fl-note">統合幕僚監部の発表で、この艦の海峡などの通過が分かるものです。日付を押すと発表が開きます。</p>`;
}
/** 編隊の頁で艦を選んだときの札 */
export function shipCardHtml(db, tracks, item, here) {
  const s = db.byId.get(item.key), kana = shipParts(db, s).kana;
  return `<div class="fl-ch"><h2 id="fl-ship-h">${esc(item.tag)}${kana ? `<span class="kana">（${esc(kana)}）</span>` : ''}</h2><button type="button" class="fl-x" data-pick="">戻る</button></div>
<p class="fl-cls"><a href="${esc(bookHref(s.id))}">${esc(classLabel(db.byId.get(item.model)))}</a>${item.sub ? `　全長 ${esc(item.sub)}` : ''}</p>
${trackHtml(db, tracks, s.id, here)}`;
}

// ---- 大きさ比べ ----

const isAc = (id) => /-ac-/.test(id);
const rowOf = (db, id) => db.byId.get(id);
/** 全長の claim（役目の無い先頭の値） */
const lenClaims = (db, id) => rowOf(db, id)?.specs?.length_m;
/** 全長の文字：「180 m」「約 162 m（割れ）」。無ければ空 */
export function lengthText(db, id) {
  const f = fact(lenClaims(db, id), 'm');
  return f ? `${f.v}${f.split ? '（割れ）' : ''}` : '';
}
/** 全長の数。幅でしか分からない・無いなら null */
function lengthNum(db, id) {
  const c = lenClaims(db, id);
  const v = (c?.find((x) => x.role === undefined) ?? c?.[0])?.v;
  return typeof v === 'number' ? v : null;
}
/** 札に出す短い名：中国は「055型」、ほかの国は「まや型」。航空機は機種の名 */
export function shortName(db, id) {
  const r = rowOf(db, id);
  if (isAc(id)) return nameOf(db, id).replace(/（[^（）]*）$/, '') || nameOf(db, id); // 「J-20（殲-20）」は「J-20」
  return (r.country === 'CN' ? firstValue(r.name_local) : firstValue(r.name_ja)) ?? nameOf(db, id);
}
/** URL の ids を読む：立体のある艦級・機種だけ、重なりは 1 つ、上限まで */
export function sizeIds(db, params) {
  const ids = String(params?.ids ?? '').split(',').filter((id) => /-(cls|ac)-/.test(id) && rowOf(db, id) && hasModel(db, id));
  return [...new Set(ids)].slice(0, SIZE_MAX);
}
/** 何も選んでいないときの並び */
const SIZE_START = ['CN-cls-003', 'JP-cls-izumo', 'CN-cls-055', 'JP-cls-maya'];
export const sizeStart = (db) => SIZE_START.filter((id) => rowOf(db, id) && hasModel(db, id));

/** 並べる順：長い物を奥に（手前の小さい物が隠れない） */
export function sizeItems(db, ids) {
  return ids.map((id) => ({ key: id, model: id, country: rowOf(db, id).country, tag: shortName(db, id), sub: lengthText(db, id), len: lengthNum(db, id) }))
    .sort((a, b) => (b.len ?? 0) - (a.len ?? 0));
}
/** 「福建の長さは055型の約1.8倍」：一番長い物と短い物。どちらも 1 つの数で分かるときだけ */
export function ratioText(items) {
  const xs = [...new Map(items.filter((x) => x.len).map((x) => [x.model, x])).values()];
  if (xs.length < 2) return '';
  const a = xs.reduce((p, q) => (q.len > p.len ? q : p)), b = xs.reduce((p, q) => (q.len < p.len ? q : p));
  const r = a.len / b.len;
  if (r < 1.05) return '長さはほぼ同じ';
  return `${a.tag}の長さは${b.tag}の約${numText(Number(r.toFixed(r < 10 ? 1 : 0)))}倍`;
}
/** 艦種の大まかな組（CV と CVN、DDG と DDH と CG などは同じ組） */
const family = (code) => {
  const c = String(code ?? '');
  return /^CV/.test(c) ? 'CV' : /^(CG|DD)/.test(c) ? 'DD' : /^SS/.test(c) ? 'SS' : /^(FF|K)/.test(c) ? 'FF' : /^L/.test(c) ? 'L' : c.slice(0, 2);
};
/** 航空機の大まかな組：無人機とヘリコプターは先に分ける（攻撃機の相手に攻撃ヘリを出さない） */
const acFamily = (a) => {
  const ks = (a.kind ?? []).flatMap((c) => c.v);
  return ks.includes('uav') ? 'uav' : ks.includes('helicopter') ? 'helicopter' : ks[0] ?? null;
};
/** 比べる相手の候補：同じ艦種（機種なら同じ種類）の、ほかの国の、長さの近い物を国ごとに 1 つ */
export function sizeSuggest(db, ids) {
  const base = ids[ids.length - 1];
  if (!base) return [];
  const ac = isAc(base), r = rowOf(db, base), len = lengthNum(db, base) ?? 0;
  const kind = (x) => (ac ? acFamily(x) : family(primaryType(x)));
  const all = (ac ? db.aircraft : db.classes).filter((x) => !ids.includes(x.id) && hasModel(db, x.id) && kind(x) && kind(x) === kind(r));
  const other = COUNTRY_CODES.filter((c) => c !== r.country);
  return other.map((c) => all.filter((x) => x.country === c).sort((a, b) => Math.abs((lengthNum(db, a.id) ?? 1e4) - len) - Math.abs((lengthNum(db, b.id) ?? 1e4) - len))[0]?.id).filter(Boolean).slice(0, 6);
}
/** 名前で探す：艦級・機種のうち立体のある物 */
export function sizeSearch(db, q, ids, max = 12) {
  if (!norm(q).trim()) return [];
  db.sizeText ??= [...db.classes, ...db.aircraft].filter((x) => hasModel(db, x.id)).map((x) => [x.id, norm([nameOf(db, x.id), shortName(db, x.id), primaryType(x), ...['name_ja', 'name_nato', 'name_nato_ja', 'name_local'].flatMap((k) => (x[k] ?? []).map((c) => c.v)), ...(x.names ?? []).map((c) => c.v?.name)].filter(Boolean).join(' '))]);
  return db.sizeText.filter(([id, t]) => !ids.includes(id) && matches(t, q)).slice(0, max).map(([id]) => id);
}
/** 足すボタン。同じ名が並ぶときは国を添える（「AH-1S（日本）」） */
const addChips = (db, ids) => {
  const names = ids.map((id) => shortName(db, id));
  return ids.map((id, i) => `<button type="button" class="fchip" data-add="${esc(id)}">＋ ${esc(names.indexOf(names[i]) === names.lastIndexOf(names[i]) ? names[i] : `${names[i]}（${countryInfo(rowOf(db, id).country).name}）`)}</button>`).join('');
};
/** 候補の欄：打った文字があればその結果、無ければ似た大きさの物 */
export function sizeHitsHtml(db, ids, q) {
  if (ids.length >= SIZE_MAX) return `<p class="fl-note">一度に並べられるのは ${SIZE_MAX} つまでです。</p>`;
  const typed = norm(q).trim() !== '';
  const hits = typed ? sizeSearch(db, q, ids) : sizeSuggest(db, ids);
  if (!hits.length) return typed ? '<p class="fl-note">立体のある艦級・機種に、合う名前がありません。</p>' : '';
  return `<div class="fl-ms">${addChips(db, hits)}</div>`;
}
/** 並べている物（× で外す。名前は艦級・機種の節へ） */
export const sizeChosenHtml = (db, items) => `<ul class="fl-ch2">${items.map((x) => `<li><a href="${esc(hrefOf(x.model))}" title="${esc(nameOf(db, x.model))}">${esc(x.tag)}</a><button type="button" class="fl-rm" data-rm="${esc(x.model)}" aria-label="${esc(x.tag)}を外す">×</button></li>`).join('')}</ul>`;

// ---- 頁の骨組み ----

const stageHtml = (label, more = '') => `<div class="fl-stage" tabindex="0" role="group" aria-label="${esc(label)}"><div class="fl-tags"></div><div class="fl-head"><h1></h1><p></p></div><div class="fl-load" role="status"><p>読み込み中</p><i></i></div>${more}</div>`;
export function fleetView() {
  return { title: '編隊', html: `<div class="fl" data-side="${sideOf('CN')}">${stageHtml('編隊の立体。なぞるか矢印キーで回り、2 本指か ＋ と − で拡大', '<button type="button" class="fl-still" data-still hidden>動きを止める</button>')}
<div class="fl-panel"><p class="fl-note fl-miss" role="status" hidden></p><div class="fl-ship" role="region" aria-labelledby="fl-ship-h" hidden></div><div class="fl-all">
<div class="fl-seg" role="group" aria-label="見かた"><button type="button" data-mode="fleet" aria-pressed="true">編隊</button><button type="button" data-mode="size" aria-pressed="false">大きさ比べ</button></div>
<div class="fl-mem"></div><p class="fl-note" data-note></p>
<h2 class="fl-h">統幕の発表にある編隊</h2><div class="fl-list"></div></div></div></div>` };
}
export function sizeView() {
  return { title: '大きさ比べ', html: `<div class="fl" data-side="${sideOf('CN')}">${stageHtml('大きさ比べの立体。なぞるか矢印キーで回り、2 本指か ＋ と − で拡大')}
<div class="fl-panel"><div class="fl-all"><h2 class="fl-h">並べている物</h2><div class="fl-cho"></div>
<h2 class="fl-h">比べる相手を足す</h2><label class="fl-q"><input type="search" aria-label="艦級か航空機の名前" placeholder="艦級・航空機の名前（まや、ニミッツ、J-15）" autocomplete="off" spellcheck="false"></label><div class="fl-hits"></div>
<p class="fl-note" data-note></p></div></div></div>` };
}
