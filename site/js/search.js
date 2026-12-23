// 文字の検索：艦級・個艦・装備・部隊・場所をまとめて引く（最初の画面の候補・検索の頁・長い頁の目次で使う）。
import { esc, join } from './html.js';
import { hrefOf } from './route.js';
import { nameOf } from './db.js';
import { shipParts, hullText } from './names.js';
import { sec, norm, claimTexts, classText, shipText, eqText, matches, sortClasses, sortShips, shipRows, classRows, eqRows } from './parts.js';

/** 艦番号・艦名・型式が打った文字とぴったり同じか（先に並べる） */
const exactShip = (db, s, q) => {
  const p = shipParts(db, s);
  return [p.number, hullText(p), p.name].some((x) => x && norm(x) === q);
};
const exactClass = (c, q) => [...(c.name_local ?? []), ...(c.name_nato ?? []), ...(c.name_nato_ja ?? []), ...(c.name_ja ?? [])]
  .some((x) => norm(x.v).replace(/[型級]$/, '') === q.replace(/[型級]$/, ''));
const first = (list, hit) => [...list.filter(hit), ...list.filter((x) => !hit(x))];

/** 検索の結果。文字が空なら null */
export function searchAll(db, text) {
  const q = norm(text).trim();
  if (!q) return null;
  const r = {
    classes: first(sortClasses(db, db.classes.filter((c) => matches(classText(db, c), q))), (c) => exactClass(c, q)),
    ships: first(sortShips(db, db.ships.filter((s) => matches(shipText(s), q))), (s) => exactShip(db, s, q)),
    equipment: db.equipment.filter((e) => matches(eqText(e), q)),
    units: db.units.filter((u) => matches(norm([u.id, claimTexts(u.name_ja), claimTexts(u.name_local), claimTexts(u.name_en)].join(' ')), q)),
    places: db.places.filter((p) => matches(norm([p.id, claimTexts(p.name_ja), claimTexts(p.name_local)].join(' ')), q)),
  };
  // 艦名・艦番号がぴったり合う個艦があり、ぴったり合う艦級が無ければ、個艦を先に出す
  r.shipsFirst = r.ships.some((s) => exactShip(db, s, q)) && !r.classes.some((c) => exactClass(c, q));
  r.total = r.classes.length + r.ships.length + r.equipment.length + r.units.length + r.places.length;
  return r;
}

/** 結果の並び（limit があれば種類ごとにその件数まで。見出しの数は全部の件数） */
export function searchSections(db, r, limit = Infinity) {
  const cut = (l) => l.slice(0, limit);
  const simple = (list) => `<div class="rows">${list.map((x) => `<a class="row" href="${hrefOf(x.id)}"><span class="c-name">${esc(nameOf(db, x.id))}</span></a>`).join('')}</div>`;
  const cls = sec(`艦級 ${r.classes.length}`, r.classes.length ? classRows(db, cut(r.classes), { showCountry: true }) : '');
  const ships = sec(`個艦 ${r.ships.length}`, r.ships.length ? shipRows(db, cut(r.ships), { showCountry: true, sorted: true }) : '');
  return join([
    ...(r.shipsFirst ? [ships, cls] : [cls, ships]),
    sec(`装備 ${r.equipment.length}`, r.equipment.length ? eqRows(db, cut(r.equipment)) : ''),
    sec(`部隊 ${r.units.length}`, r.units.length ? simple(cut(r.units)) : ''),
    sec(`場所 ${r.places.length}`, r.places.length ? simple(cut(r.places)) : ''),
  ]);
}
