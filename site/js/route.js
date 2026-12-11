// URL の # の読み方と組み方。
// 形：#/<頁>[/<ID>][?鍵=値&...]（例：#/class/CN-cls-055、#/ships?class=CN-cls-055&q=南）

/** 頁の名 → ID を取るか */
export const PAGES = {
  '': false,
  classes: false,
  class: true,
  ships: false,
  ship: true,
  eq: 'optional', // #/eq は一覧、#/eq/<ID> は装備の頁
  places: false,
  place: true,
  units: false,
  unit: true,
  sources: false,
  source: true,
  search: false,
  about: false,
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
  return { page, id, params };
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

/** 行の ID → その頁の # */
export function hrefOf(id) {
  if (/^[A-Z]{2}-cls-/.test(id)) return hashOf('class', id);
  if (/^[A-Z]{2}-ship-/.test(id)) return hashOf('ship', id);
  if (/^[A-Z]{2}-eq-/.test(id)) return hashOf('eq', id);
  if (/^[A-Z]{2}-unit-/.test(id)) return hashOf('unit', id);
  if (/^[A-Z]{2}-place-/.test(id)) return hashOf('place', id);
  return hashOf('source', id);
}

/** 国で絞れる一覧 */
export const COUNTRY_LISTS = ['classes', 'ships', 'eq', 'places', 'units'];

/**
 * 1 つ上の頁（戻る履歴が無いときの行き先）。個々の頁はその一覧、それ以外は最初の頁。最初の頁は null。
 * country を渡せば、国で絞れる一覧にはその国を付ける
 */
const UP_OF = { class: 'classes', ship: 'ships', eq: 'eq', place: 'places', unit: 'units', source: 'sources' };
export function upOf(route, country = '') {
  if (!route || route.page === 'home') return null;
  const list = route.id && UP_OF[route.page];
  if (list) return hashOf(list, null, COUNTRY_LISTS.includes(list) ? { country } : {});
  return hashOf('home');
}

/**
 * 戻るボタンを押したときの動き。
 * このサイトの中で進んだ履歴があれば（depth > 0）ブラウザの履歴を 1 つ戻る。無ければ 1 つ上の頁へ。
 * @returns {{ kind: 'history' } | { kind: 'href', href: string } | null}
 */
export function backAction(depth, route, country = '') {
  if (Number.isInteger(depth) && depth > 0) return { kind: 'history' };
  const href = upOf(route, country);
  return href ? { kind: 'href', href } : null;
}
