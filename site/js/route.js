// URL の # の読み方と組み方。
// 形：#/<頁>[/<ID>][?鍵=値&...]（例：#/book/CN-cls-055、#/find?by=type&type=DDG）
// 長い頁は #/book（飛ぶ先の ID は #/book/<ID>）、条件で絞る画面は #/find?by=…。
// 前の形（#/class/<ID>・#/ship/<ID>・#/eq/<ID>・#/source/<ID> と一覧の頁）は長い頁・絞る画面に読み替える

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

/** 行の ID → その頁の # */
export function hrefOf(id) {
  if (/^[A-Z]{2}-unit-/.test(id)) return hashOf('unit', id);
  if (/^[A-Z]{2}-place-/.test(id)) return hashOf('place', id);
  return hashOf('book', id); // 艦級・個艦・装備・出典は長い頁の節・行
}

/**
 * 1 つ上の頁（戻る履歴が無いときの行き先）。最初の頁は null。
 * 絞る画面は 1 つ前の条件（最後の条件を外す）、部隊・場所の頁はその探し方、それ以外（長い頁など）は最初の頁
 */
const FIND_STEPS = { type: ['type', 'cls'], class: ['cls'], hull: ['n'], base: ['th', 'base'], unit: ['unit'] };
export function upOf(route) {
  if (!route || route.page === 'home') return null;
  if (route.page === 'find') {
    const keys = FIND_STEPS[route.params.by] ?? [];
    const set = keys.filter((k) => route.params[k]);
    if (!set.length) return hashOf('home');
    const params = { by: route.params.by };
    for (const k of set.slice(0, -1)) params[k] = route.params[k];
    return hashOf('find', null, params);
  }
  if (route.page === 'unit') return hashOf('find', null, { by: 'unit', unit: route.id });
  if (route.page === 'place') return hashOf('find', null, { by: 'base' });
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
