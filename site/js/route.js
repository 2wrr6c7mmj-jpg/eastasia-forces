// URL の # の読み方と組み方。
// 形：#/<頁>[/<ID>][?鍵=値&...]（例：#/book/CN-cls-055、#/find?by=type&type=DDG）
// 長い頁は #/book（飛ぶ先の ID は #/book/<ID>）、条件で絞る画面は #/find?by=…。
// 前の形（#/class/<ID>・#/ship/<ID>・#/eq/<ID>・#/source/<ID> と一覧の頁）は長い頁・絞る画面に読み替える
// 国は問いの country（例 #/?country=JP・#/book?country=JP・#/find?by=type&country=JP）。無ければ行の ID の国、それも無ければ中国
import { COUNTRY_CODES, DEFAULT_COUNTRY } from './labels.js';

/** 頁の名 → ID を取るか */
export const PAGES = {
  '': false,
  book: 'optional',
  find: false,
  classes: false,
  class: true,
  ships: false,
  ship: true,
  eq: 'optional', // 前の形：#/eq は装備編、#/eq/<ID> は長い頁のその装備
  places: false,
  aircraft: 'optional', // 航空機の一覧と機種の頁
  place: true,
  units: false,
  unit: true,
  sources: false,
  source: true,
  search: false,
  guide: false,
  fleet: false, // 編隊（p は通過の番号）
  size: false, // 大きさ比べ（ids は艦級・機種の ID を , で並べた物）
  about: false, // 前の形：使い方へ
};

/**
 * # の文字列を読む。読めないときは page: 'notfound'
 * @returns {{ page: string, id: string|null, params: Record<string,string> }}
 */
export function parseHash(hash) {
  let s = String(hash ?? '');
  if (s.startsWith('#')) s = s.slice(1);
  if (s.startsWith('/')) s = s.slice(1);
  const qi = s.indexOf('?');
  const path = qi < 0 ? s : s.slice(0, qi);
  const query = qi < 0 ? '' : s.slice(qi + 1);
  const params = {};
  for (const [k, v] of new URLSearchParams(query)) if (v !== '') params[k] = v;
  const parts = path.split('/').filter((p) => p !== '');
  let page = parts[0] ?? '';
  let id = null;
  try {
    id = parts.length > 1 ? decodeURIComponent(parts.slice(1).join('/')) : null;
  } catch {
    return { page: 'notfound', id: null, params };
  }
  if (!(page in PAGES)) return { page: 'notfound', id, params };
  const needs = PAGES[page];
  if (needs === true && !id) return { page: 'notfound', id, params };
  if (needs === false && id) return { page: 'notfound', id, params };
  if (page === '') page = 'home';
  return LEGACY[page] ? LEGACY[page](id, params) : { page, id, params };
}

/** 前の形（タブの頁）の読み替え：頁の名 → (ID, 鍵) → 今の形 */
const LEGACY = {
  class: (id) => ({ page: 'book', id, params: {} }),
  ship: (id) => ({ page: 'book', id, params: {} }),
  source: (id) => ({ page: 'book', id, params: {} }),
  eq: (id) => ({ page: 'book', id: id ?? 'part-eq', params: {} }), // 一覧は装備編へ
  sources: () => ({ page: 'book', id: 'part-src', params: {} }), // 一覧は巻末の出典へ
  classes: (id, p) => (p.type ? { page: 'find', id: null, params: { by: 'type', type: p.type } } : { page: 'book', id: null, params: {} }),
  ships: (id, p) => (p.class ? { page: 'find', id: null, params: { by: 'class', cls: p.class } }
    : p.unit ? { page: 'find', id: null, params: { by: 'unit', unit: p.unit } }
      : { page: 'book', id: null, params: {} }),
  places: () => ({ page: 'find', id: null, params: { by: 'base' } }),
  units: () => ({ page: 'find', id: null, params: { by: 'unit' } }),
  about: () => ({ page: 'guide', id: null, params: {} }), // 読み方は使い方の頁にまとめた
};

/** 前の形の # なら今の形の #（開いたら replaceState で書き直す）。今の形・読めない形なら null */
export function canonicalHash(hash) {
  let s = String(hash ?? '');
  if (s.startsWith('#')) s = s.slice(1);
  if (s.startsWith('/')) s = s.slice(1);
  const first = s.split(/[/?]/)[0];
  if (!LEGACY[first]) return null;
  const r = parseHash(hash);
  return r.page === 'notfound' ? null : hashOf(r.page, r.id, r.params);
}

/** # の文字列を組む。空の値の鍵は落とす */
export function hashOf(page, id = null, params = {}) {
  let s = `#/${page === 'home' ? '' : page}`;
  if (id) s += `/${encodeURIComponent(id)}`;
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== '' && v != null) q.set(k, v);
  const qs = q.toString();
  return qs ? `${s}?${qs}` : s;
}

// ---- 国 ----

/** 行の ID の国（艦級・個艦・部隊・場所の ID の頭。「国と範囲」の国だけ）。装備・出典などは null */
export function idCountry(id) {
  const m = /^([A-Z]{2})-(cls|ship|unit|place|ac)-/.exec(String(id ?? ''));
  return m && COUNTRY_CODES.includes(m[1]) ? m[1] : null;
}
/** 頁の国：行の ID（飛ぶ先・艦級・部隊・基地・戦区）の国 → 問いの country → 中国 */
export function routeCountry(route) {
  const p = route?.params ?? {};
  for (const id of [route?.id, p.cls, p.unit, p.base, p.th]) {
    const c = idCountry(id);
    if (c) return c;
  }
  return COUNTRY_CODES.includes(p.country) ? p.country : DEFAULT_COUNTRY;
}
/** # がいま country の長い頁か（遅れて届いた解説を、読んでいる別の頁の上に描き直さないために確かめる） */
export function onBookOf(hash, country) {
  const r = parseHash(hash);
  return r.page === 'book' && routeCountry(r) === country;
}
/** URL に付ける国の問い（中国は付けない） */
export const countryParams = (country) => (country && country !== DEFAULT_COUNTRY && COUNTRY_CODES.includes(country) ? { country } : {});

/** 長い頁の飛ぶ先の #。行の ID は国が ID で分かるので country を付けない。出典・艦種の節などは国を付ける */
export function bookHref(id, country = DEFAULT_COUNTRY) {
  return hashOf('book', id, idCountry(id) ? {} : countryParams(country));
}

/** 行の ID → その頁の #（country は長い頁の国） */
export function hrefOf(id, country = DEFAULT_COUNTRY) {
  if (/^[A-Z]{2}-unit-/.test(id)) return hashOf('unit', id);
  if (/^[A-Z]{2}-place-/.test(id)) return hashOf('place', id);
  if (/^[A-Z]{2}-ac-/.test(id)) return hashOf('aircraft', id);
  return bookHref(id, country); // 艦級・個艦・装備・出典は長い頁の節・行
}

/**
 * 1 つ上の頁（戻る履歴が無いときの行き先）。最初の頁は null。
 * 絞る画面は 1 つ前の条件（最後の条件を外す）、部隊・場所の頁はその探し方、それ以外（長い頁など）は最初の頁。
 * 中国以外の国の画面なら、行き先にもその国を付ける
 */
const FIND_STEPS = { type: ['type', 'cls'], class: ['cls'], hull: ['n'], base: ['th', 'base'], unit: ['unit'], eq: ['g', 'eq'] };
export function upOf(route) {
  if (!route || route.page === 'home') return null;
  // 選んだ国は上の画面にも付ける（検索・使い方は国を持たない）
  const cp = countryParams(routeCountry(route));
  if (route.page === 'find') {
    const keys = FIND_STEPS[route.params.by] ?? [];
    const set = keys.filter((k) => route.params[k]);
    if (!set.length) return hashOf('home', null, cp);
    const params = { by: route.params.by, ...cp };
    for (const k of set.slice(0, -1)) params[k] = route.params[k];
    return hashOf('find', null, params);
  }
  if (route.page === 'unit') return hashOf('find', null, { by: 'unit', ...cp, unit: route.id });
  if (route.page === 'place') return hashOf('find', null, { by: 'base', ...cp });
  if (route.page === 'aircraft' && route.id) return hashOf('aircraft', null, cp);
  if (route.page === 'book' || route.page === 'aircraft') return hashOf('home', null, cp);
  return hashOf('home');
}

/**
 * 戻るボタンを押したときの動き。
 * このサイトの中で進んだ履歴があれば（depth > 0）ブラウザの履歴を 1 つ戻る。無ければ 1 つ上の頁へ。
 * @returns {{ kind: 'history' } | { kind: 'href', href: string } | null}
 */
export function backAction(depth, route) {
  if (Number.isInteger(depth) && depth > 0) return { kind: 'history' };
  const href = upOf(route);
  return href ? { kind: 'href', href } : null;
}
