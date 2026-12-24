// 足どり：統合幕僚監部の発表にある海峡などの通過を、個艦（data/ships.json）に結びつける。
// 元は東アジア情勢観測の公開データ（passages.json）。画面が開いたときに直接読むので、新しい発表はサイトを公開し直さなくても出る。
// ここは読んだデータから引く所だけ（DOM に触れない。node の試験でも回せる）。
import { firstValue } from './claims.js';

/** 通過のデータの置き場（CSP の connect-src もこの道筋だけを許す） */
export const TRACKS_URL = 'https://2wrr6c7mmj-jpg.github.io/observatory-data/data/jso/passages.json';
/** 発表の PDF の置き場（この下でない URL には link しない） */
const PDF_BASE = 'https://www.mod.go.jp/js/';
/** 通過の国 → 個艦を探す国（中露が一緒の発表は両方） */
const NATIONS = { CN: ['CN'], RU: ['RU'], CNRU: ['CN', 'RU'] };
/** 足どりを引く国 */
export const TRACK_COUNTRIES = ['CN', 'RU'];
export const DIR_JA = { N: '北', NE: '北東', E: '東', SE: '南東', S: '南', SW: '南西', W: '西', NW: '北西' };

/**
 * 艦級の名をそろえる：発表は「スラバ級」「ヴィシニャ級」「ステレグシチーⅡ級」、こちらは「スラヴァ級」「グリシャIII／V級」など。
 * 「級」「型」から後ろと括弧を落とし、ローマ数字と ヴ の書き方をそろえる
 */
export function classKey(name) {
  return String(name ?? '').normalize('NFKC').replace(/[（(].*$/, '').replace(/[級型].*$/, '')
    .replace(/ヴァ/g, 'バ').replace(/ヴィ/g, 'ビ').replace(/ヴェ/g, 'ベ').replace(/ヴォ/g, 'ボ').replace(/ヴ/g, 'ブ').replace(/\s/g, '');
}
/** ローマ数字を落とした名（ウダロイⅢ → ウダロイ） */
const family = (k) => k.replace(/[IVX]+$/, '');

const lo = (x) => (x && typeof x === 'object' ? x.min : x);
const hi = (x) => (x && typeof x === 'object' ? x.max : x);
/** 「2012」「2012-09」の細かさのまま比べる：a の期間の始まりが d より後か */
const after = (a, d) => a !== undefined && a !== null && String(a) > String(d).slice(0, String(a).length);
/** 終わり（含まない）が d 以前か。細かさの粗い日は、その期間の終わりまで有効とみる */
const ended = (a, d) => a !== undefined && a !== null && String(a) < String(d).slice(0, String(a).length);
/** 期間の claim が日付 d に効くか（幅でしか分からない端は、広い方で見る） */
const covers = (c, d) => !after(lo(c.from), d) && !ended(hi(c.to), d);

/** その日に、その番号で就役していたとみてよい艦か */
function servedOn(s, hull, d) {
  if (!(s.hull_numbers ?? []).some((c) => String(c.v) === hull && covers(c, d))) return false;
  const active = (s.status ?? []).filter((c) => c.v === 'active' && c.from !== undefined);
  // 就役の日がどの出典でも通過より後なら、別の艦
  if (active.length && active.every((c) => after(lo(c.from), d))) return false;
  const gone = (s.status ?? []).filter((c) => c.v === 'retired' && c.from !== undefined);
  return !(gone.length && gone.every((c) => ended(hi(c.from), d)));
}

/** 艦番号 → 個艦の並び（国ごと） */
function hullIndex(db) {
  if (db.hullIndex) return db.hullIndex;
  db.hullIndex = new Map();
  for (const s of db.ships) {
    if (!TRACK_COUNTRIES.includes(s.country)) continue;
    for (const v of new Set((s.hull_numbers ?? []).map((c) => String(c.v)))) {
      const k = `${s.country}|${v}`;
      if (!db.hullIndex.has(k)) db.hullIndex.set(k, []);
      db.hullIndex.get(k).push(s);
    }
  }
  return db.hullIndex;
}

/**
 * 発表の 1 隻（艦番号と艦級の名）→ 個艦。番号・艦級の名・時期の 3 つが合い、1 隻に決まるときだけ返す（決まらなければ null）
 */
export function matchShip(db, nation, hull, className, date) {
  const key = classKey(className);
  if (!key) return null;
  const all = (NATIONS[nation] ?? []).flatMap((c) => hullIndex(db).get(`${c}|${hull}`) ?? []).filter((s) => servedOn(s, hull, date));
  const keysOf = (s) => [...new Set((s.class ?? []).map((c) => c.v))].map((id) => db.byId.get(id)).filter(Boolean)
    .flatMap((c) => [...(c.name_nato_ja ?? []), ...(c.name_ja ?? [])].map((x) => classKey(x.v)));
  const exact = all.filter((s) => keysOf(s).includes(key));
  if (exact.length) return exact.length === 1 ? exact[0] : null;
  const near = all.filter((s) => keysOf(s).some((k) => family(k) === family(key)));
  return near.length === 1 ? near[0] : null;
}

/** 「クズネツォフ級空母(16) / レンハイ級ミサイル駆逐艦(103)」→ Map(番号 → 艦級の名) */
function unitNames(units) {
  const out = new Map();
  for (const u of String(units ?? '').split(' / ')) {
    const m = /^(.*?)\((\d+)\)\s*$/.exec(u);
    if (m) out.set(m[2], m[1]);
  }
  return out;
}

/**
 * 通過のデータを読んで結びつける。
 * 返り値：{ list: 新しい順の通過, byId: 番号 → 通過, byShip: 個艦の ID → 通過の並び（新しい順） }
 * 通過：{ id, date, strait, dir, from, to, url, nation, members: [{ hull, cls（発表の艦級の名）, ship（個艦の ID か null） }] }
 * 使わない行：海峡の名が本文に無く位置から当てた行（inferred）、艦番号の無い行、
 * 向きの無い行のうち、同じ発表の同じ海峡に向きのある行があるもの（同じ通過の書き直し）
 */
export function buildTracks(db, json) {
  if (!Array.isArray(json?.fields) || !Array.isArray(json?.rows)) throw new Error('通過のデータの形が違う');
  const at = Object.fromEntries(json.fields.map((f, i) => [f, i]));
  for (const f of ['sighting_id', 'release_id', 'nation', 'date', 'strait_jp', 'dir', 'inferred', 'units', 'hulls', 'url']) if (!(f in at)) throw new Error(`通過のデータに ${f} が無い`);
  const rows = json.rows.filter((r) => Array.isArray(r) && !r[at.inferred] && r[at.hulls] && NATIONS[r[at.nation]] && /^\d{4}-\d\d-\d\d$/.test(r[at.date]));
  const spot = (r) => `${r[at.release_id]}|${r[at.strait_jp]}`;
  const directed = new Set(rows.filter((r) => DIR_JA[r[at.dir]]).map(spot));
  const list = [];
  for (const r of rows) {
    const dir = DIR_JA[r[at.dir]] ? r[at.dir] : null;
    if (!dir && directed.has(spot(r))) continue;
    const names = unitNames(r[at.units]);
    const members = String(r[at.hulls]).split(/\s+/).filter((h) => /^\d+$/.test(h)).map((hull) => {
      const cls = names.get(hull) ?? '';
      return { hull, cls, ship: matchShip(db, r[at.nation], hull, cls, r[at.date])?.id ?? null };
    });
    if (!members.length) continue;
    const url = String(r[at.url] ?? '');
    list.push({ id: String(r[at.sighting_id]), date: r[at.date], order: Number(r[at.order]) || 0, strait: String(r[at.strait_jp] ?? ''), dir, from: r[at.waters_from] ?? null, to: r[at.waters_to] ?? null, url: url.startsWith(PDF_BASE) ? url : null, nation: r[at.nation], members });
  }
  list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.order - a.order));
  const byId = new Map(list.map((p) => [p.id, p]));
  const byShip = new Map();
  for (const p of list) for (const id of new Set(p.members.map((m) => m.ship).filter(Boolean))) {
    if (!byShip.has(id)) byShip.set(id, []);
    byShip.get(id).push(p);
  }
  return { list, byId, byShip };
}

/** 「2026/12/19」 */
export const dayText = (d) => d.split('-').map(Number).join('/');
/** 「12/19」（今年でなければ年も付ける） */
export const shortDay = (d, year) => (d.startsWith(`${year}-`) ? d.slice(5).split('-').map(Number).join('/') : dayText(d));
/** 島の間の通り道の言い方（データは「与那国－西表」） */
const STRAIT_JA = { '与那国－西表': '与那国島と西表島の間', '与那国－台湾': '与那国島と台湾の間', '奄美－横当': '奄美大島と横当島の間' };
/** 「宮古海峡を北西へ」 */
export const wayText = (p) => `${STRAIT_JA[p.strait] ?? p.strait}を${p.dir ? `${DIR_JA[p.dir]}へ` : '通過'}`;

/** 艦級に立体があるか */
export const hasModel = (db, id) => !!db.holo?.has(id);
/** 個艦の立体の艦級（先頭の艦級。無ければ null） */
export const modelOf = (db, shipId) => {
  const c = firstValue(db.byId.get(shipId)?.class);
  return c && hasModel(db, c) ? c : null;
};
/** 編隊にして見られる通過か（立体のある艦が 2 隻以上） */
export const canLineUp = (db, p) => p.members.filter((m) => m.ship && modelOf(db, m.ship)).length >= 2;
