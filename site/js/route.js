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
