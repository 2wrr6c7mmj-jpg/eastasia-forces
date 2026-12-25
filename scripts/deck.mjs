// 甲板の艦載機：空母などの立体の甲板に、搭載機の立体を並べる（profiles/deck）。
// - profiles/deck/aircraft.json：機種ごとの畳み方（折り線・羽根の数）
// - profiles/deck/<艦級>.json：どの機種を、甲板のどこに、どの向きで、畳んで置くか
// - 機体は profiles/aircraft の .glb を軽くした形（scripts/light.mjs）。甲板の高さは艦級の .glb から測る
// - 組み立てのたびに、車輪が甲板の上にあること・艦の上部構造やほかの機体と重ならないこと・データの搭載数を超えないことを確かめる
// 公開の出力は holo/<艦級>.deck.<hash>.json の 1 つ（拡大の枠を開いたときだけ読む）
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { glbTris } from './glb.mjs';
import { creases, foldBack, foldRotor, foldUp, simplify, weld } from './light.mjs';
import { acNames, airRows } from '../site/js/db.js';

export const DECK_DIR = 'profiles/deck';
/** 機種の畳み方のファイル */
export const FOLD_FILE = 'aircraft.json';
/** 並べる形に入れない部分（細かすぎて、並べると線が潰れる）。機首の先など、無いと形が欠ける機種は、畳み方の表の with で残す */
const DROP = new Set(['panels', 'details', 'stores']);
/** 軽くするときの形のずれの限り（m）と、三角形の数の上限 */
export const LIGHT = { tol: 0.015, max: 4000 };
/** 1 艦級の出力の大きさの上限（圧縮すると約 3 割になる） */
export const DECK_MAX_BYTES = 640 * 1024;
/** 重なりを見る升目（m） */
export const CELL = 0.25;
/** 甲板とみなす高さの下限（水線からの m。海面や舷の張り出しに置かない） */
const DECK_MIN = 1.5;
/** 車輪の下の甲板の高さのそろい方（m） */
const LEVEL = 0.2;
const OPS = { up: [foldUp, ['z', 'y', 'deg']], back: [foldBack, ['z', 'x', 'y']], rotor: [foldRotor, ['blades', 'root', 'width']] };
const cm = (x) => Math.round(x * 100);

/** 並べ方を全部読む：{ folds: 機種 → 畳み方, decks: 艦級 → 並べ方 }（置き場が無ければ空） */
export function readDecks(root) {
  const dir = join(root, DECK_DIR), decks = new Map();
  if (!existsSync(dir)) return { folds: {}, decks };
  for (const f of readdirSync(dir).sort()) {
    if (!f.endsWith('.json')) throw new Error(`${DECK_DIR}/${f}：JSON のほかは置かない`);
    if (f !== FOLD_FILE) decks.set(f.slice(0, -5), JSON.parse(readFileSync(join(dir, f), 'utf8')));
  }
  return { folds: JSON.parse(readFileSync(join(dir, FOLD_FILE), 'utf8')), decks };
}

/** 機種の立体（.glb）の道筋。ほかの国の同じ機体の立体を使う機種（same_as）は、その元。無ければ null */
export function planeGlb(root, id) {
  const dir = join(root, 'profiles/aircraft'), side = join(dir, `${id}.json`);
  if (!existsSync(side)) return null;
  const p = join(dir, `${JSON.parse(readFileSync(side, 'utf8')).same_as ?? id}.glb`);
  return existsSync(p) ? p : null;
}
const lightP = new Map();
let recipeP = null;
/** 作り方の印：部品（scripts/light.mjs）か決まりを変えたら、控えを使わずに作り直す */
const recipe = () => [readFileSync(new URL('./light.mjs', import.meta.url), 'utf8'), String(makeLight), String(wheelsOf), JSON.stringify([LIGHT, [...DROP]])].join('|');
/**
 * 機種の軽い形（同じ中身は 1 度だけ作る）：{ v: [x, y, z, …]（m）, t: 頂点の番号, e: 稜線の対 }。
 * 作るのに 1 機種 0.5 秒ほどかかるので、node_modules/.cache に控えを置く（鍵は元の .glb・畳み方・この部品の中身。どれかが変われば作り直す）
 */
export function lightAircraft(root, id, spec, folded) {
  const buf = readFileSync(planeGlb(root, id)), fold = folded ? spec.fold : null, keep = spec?.with ?? [];
  const key = createHash('sha256').update(buf).update(JSON.stringify([fold, keep])).update(recipeP ??= recipe()).digest('hex');
  if (!lightP.has(key)) lightP.set(key, kept(root, key, () => makeLight(buf, fold, keep)));
  return lightP.get(key);
}
function makeLight(buf, fold, keep) {
  const body = [], gear = [];
  for (let [node, tris] of glbTris(buf)) {
    if (DROP.has(node) && !keep.includes(node)) continue;
    for (const { op, nodes, ...a } of fold ?? []) if (nodes.includes(node)) tris = OPS[op][0](tris, a);
    const to = node === 'gear' ? gear : body;
    for (const x of tris) to.push(x);
  }
  const a = simplify(weld(body), LIGHT), g = simplify(weld(gear), LIGHT), n = a.v.length / 3;
  // 稜線は機体だけに引く（脚は細かく、遠くから見ると塗りつぶしに見える）
  return { v: [...a.v, ...g.v], t: [...a.t, ...g.t.map((i) => i + n)], e: creases(a), wheels: wheelsOf(g.v) };
}
/** 控えがあれば読み、無ければ作って置く（node_modules の無い所では置かない。途中で止まっても壊れた控えが残らないよう、別の名で書いてから替える） */
function kept(root, key, make) {
  const mod = join(root, 'node_modules'), dir = join(mod, '.cache/deck'), p = join(dir, `${key}.json`);
  if (existsSync(p)) { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { /* 作り直す */ } }
  const v = make();
  if (existsSync(mod)) try {
    mkdirSync(dir, { recursive: true });
    const tmp = join(dir, `${key}.${process.pid}`);
    writeFileSync(tmp, JSON.stringify(v));
    renameSync(tmp, p);
  } catch { /* 控えは無くてもよい */ }
  return v;
}
/** 車輪の接地点（地面から 4 cm までの点）：[[x, z], …] */
const wheelsOf = (v) => { const out = []; for (let i = 0; i < v.length; i += 3) if (v[i + 1] < 0.04) out.push([v[i], v[i + 2]]); return out; };

/** 三角形の並びを升目に落とす：fn(升の番号, その升での高さ)。面の中と縁の両方を拾う */
function raster(tris, nx, x0, z0, nz, fn) {
  const at = (x, y, z) => { const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL); if (i >= 0 && j >= 0 && i < nx && j < nz) fn(j * nx + i, y); };
  for (let t = 0; t < tris.length; t += 9) {
    const ax = tris[t], ay = tris[t + 1], az = tris[t + 2], bx = tris[t + 3], by = tris[t + 4], bz = tris[t + 5], cx = tris[t + 6], cy = tris[t + 7], cz = tris[t + 8];
    for (const [px, py, pz, qx, qy, qz] of [[ax, ay, az, bx, by, bz], [bx, by, bz, cx, cy, cz], [cx, cy, cz, ax, ay, az]]) {
      const n = Math.max(1, Math.ceil((Math.hypot(qx - px, qz - pz) / CELL) * 1.5));
      for (let i = 0; i <= n; i++) at(px + ((qx - px) * i) / n, py + ((qy - py) * i) / n, pz + ((qz - pz) * i) / n);
    }
    const d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(d) < 1e-9) continue;
    const i0 = Math.floor((Math.min(ax, bx, cx) - x0) / CELL), i1 = Math.floor((Math.max(ax, bx, cx) - x0) / CELL), j0 = Math.floor((Math.min(az, bz, cz) - z0) / CELL), j1 = Math.floor((Math.max(az, bz, cz) - z0) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL, u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / d, w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / d;
      if (u >= 0 && w >= 0 && u + w <= 1) at(x, ay + u * (by - ay) + w * (cy - ay), z);
    }
  }
}
/** 艦の一番上の面の高さの升目 */
export function heightMap(buf) {
  const parts = [...glbTris(buf).values()];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of parts) for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]); }
  x0 -= 12; x1 += 12; z0 -= 12; z1 += 12; // 尾部が甲板の外へ出る分
  const nx = Math.ceil((x1 - x0) / CELL), nz = Math.ceil((z1 - z0) / CELL), top = new Float32Array(nx * nz).fill(-1e3);
  for (const p of parts) raster(p, nx, x0, z0, nz, (k, y) => { if (y > top[k]) top[k] = y; });
  return { top, nx, nz, x0, z0, y: (x, z) => top[Math.floor((z - z0) / CELL) * nx + Math.floor((x - x0) / CELL)] ?? -1e3 };
}

/** 機体を置く：機体の真ん中（全長の半分の所）を [x, z] に、機首を艦首から時計回りに deg の向きへ */
const placer = (L, x, z, deg) => { const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180); return (px, pz) => [x + (px - L / 2) * c - pz * s, z + (px - L / 2) * s + pz * c]; };
/**
 * 機体（軽い形 m）を甲板（heightMap の返り値 map）に置いてみる。返り値：{ y: 甲板の高さ, low: 機体の升 → その升で一番低い所, bad: [置けない理由] }。
 * 車輪が平らな甲板の上に無ければ low は空
 */
export function standOn(map, m, x, z, deg) {
  let L = 0;
  for (let k = 0; k < m.v.length; k += 3) L = Math.max(L, m.v[k]);
  const at = placer(L, x, z, deg);
  let y = -Infinity, y0 = Infinity;
  for (const [a, b] of m.wheels) { const h = map.y(...at(a, b)); y = Math.max(y, h); y0 = Math.min(y0, h); }
  if (y < DECK_MIN || y - y0 > LEVEL) return { y, low: new Map(), bad: [`車輪が、平らな甲板の上に無い（車輪の下の高さ ${y0.toFixed(1)}〜${y.toFixed(1)} m）`] };
  // 機体の升ごとの一番低い所と、艦の一番上の面を比べる
  const tris = [], low = new Map(), bad = new Set();
  for (const j of m.t) { const [a, b] = at(m.v[3 * j], m.v[3 * j + 2]); tris.push(a, y + m.v[3 * j + 1], b); }
  raster(tris, map.nx, map.x0, map.z0, map.nz, (k, h) => { if (!(low.get(k) <= h)) low.set(k, h); });
  for (const [k, h] of low) if (map.top[k] > Math.max(h, y + LEVEL) + 0.05) bad.add(`艦の構造（高さ ${map.top[k].toFixed(0)} m）に当たる`);
  return { y, low, bad: [...bad] };
}

/**
 * 1 艦級の並べ方を確かめ、公開の出力の中身を返す。ship は艦級の .glb、cls は data/classes.json の行、aircraft は data/aircraft.json の並び。
 * データの直しで合わなくなった分（搭載機の行が無くなった・搭載数が並べた数より減った）は、公開を止めずに並べる機体を減らし、warn で知らせる。
 * 返り値：{ air: [{ ac, shape: 立体の元の型, shapes: [{ p: [cm], t, e }], put: [[形の番号, x, y, z, 向き（度）]], same?: 外形が同じ型, of?: 結んだ行の名, fold?: 畳んだ形の確度, note?: 札に出す断り }] }。x は艦尾からの m（.glb と同じ向き）
 */
export function deckFile(root, id, deck, folds, ship, cls, aircraft, warn = (m) => console.warn(m)) {
  const fail = (m) => { throw new Error(`${id}：甲板の艦載機（${DECK_DIR}/${id}.json）：${m}`); };
  if (deck.class !== id) fail(`class（${deck.class}）が艦級と違う`);
  if (Object.keys(deck).some((k) => !['class', 'air'].includes(k)) || !Array.isArray(deck.air) || !deck.air.length) fail('class と air（1 つ以上の並び）だけを書く');
  if (!cls) fail('data/classes.json に無い艦級');
  const db = { acByName: acNames(aircraft) }, map = heightMap(ship), taken = new Map(), seen = new Set(), used = new Map(), bad = []; // 置き方の誤りは、まとめて 1 度に言う
  const air = deck.air.flatMap(({ ac, put, note, of, ...rest }) => {
    if (Object.keys(rest).length || (note !== undefined && (typeof note !== 'string' || !note))) fail(`${ac} は ac・put と、要れば of・note（文字）だけを書く`);
    if (of !== undefined && (typeof of !== 'string' || !note)) fail(`${ac} の of は搭載機の行の名（文字）で、なぜその機種にしたかを note に書く`);
    if (seen.has(ac)) fail(`${ac} が 2 度ある`);
    seen.add(ac);
    if (!planeGlb(root, ac)) fail(`${ac} の立体（profiles/aircraft/${ac}.glb）が無い`);
    const spec = folds[ac];
    if (!Array.isArray(put) || !put.length) fail(`${ac} の put が 1 つ以上の並びでない`);
    if (!spec) fail(`${ac} の畳み方が ${DECK_DIR}/${FOLD_FILE} に無い`);
    const rows = airRows(db, cls, { ac, of });
    // データの搭載数：同じ名で割れていれば多い方。数の無い名があれば上限を決めない
    const most = new Map();
    for (const c of rows) { const n = c.v.count; most.set(c.v.name, Math.max(most.get(c.v.name) ?? 0, n === undefined || c.qualifier === 'min' ? Infinity : typeof n === 'number' ? n : n.max)); }
    // 1 つの行に 2 つの機種を結ぶとき（「計 15」など）は、先に並べた分を引く
    const row = [...most.keys()].join('|'), max = [...most.values()].reduce((a, b) => a + b, 0) - (used.get(row) ?? 0);
    if (!rows.length || max <= 0) { warn(`${id}：${ac} が、データの搭載機（aircraft）のどの名前にも当たらないか、搭載数が 0 なので、甲板に並べない（${DECK_DIR}/${id}.json）`); return []; }
    if (put.length > max) { warn(`${id}：${ac} は ${put.length} 機の並びのうち、データの搭載数の ${max} 機だけを並べる（${DECK_DIR}/${id}.json）`); put = put.slice(0, max); }
    used.set(row, (used.get(row) ?? 0) + put.length);
    const kinds = [], shapes = [];
    const out = put.map((p, i) => {
      const w = `${ac} の ${i + 1} 機目`;
      const [x, z, deg, how] = Array.isArray(p) ? p : [];
      if (p.length !== 4 || ![x, z, deg].every(Number.isFinite) || !['fold', 'open'].includes(how)) fail(`${w} は [艦尾からの m, 右舷への m, 向き（度）, "fold" か "open"] と書く`);
      if (how === 'fold' && !spec.fold) fail(`${w}：畳み方が ${DECK_DIR}/${FOLD_FILE} に無い（open で置く）`);
      const m = lightAircraft(root, ac, spec, how === 'fold');
      if (!kinds.includes(how)) { kinds.push(how); shapes.push({ p: m.v.map(cm), t: m.t, e: m.e }); }
      const { y, low, bad: why } = standOn(map, m, x, z, deg), hits = new Set(why);
      for (const k of low.keys()) if (taken.has(k)) hits.add(`${taken.get(k)}に重なる`);
      if (hits.size) bad.push(`${w}（x ${x}・z ${z}）が置けない：${[...hits].join('、')}`);
      for (const k of low.keys()) for (const d of [0, 1, -1, map.nx, -map.nx]) if (!taken.has(k + d)) taken.set(k + d, w);
      return [kinds.indexOf(how), x, Math.round(y * 100) / 100, z, deg];
    });
    return { ac, shape: spec.shape, ...(spec.same ? { same: spec.same } : {}), ...(of ? { of } : {}), shapes, put: out, ...(kinds.includes('fold') ? { fold: spec.conf } : {}), ...(note ? { note } : {}) };
  });
  if (bad.length) fail(`${bad.join('／')}。艦の立体を直したときは put を直す（真上の図は node profiles/tools/deck_plan.mjs ${id} <出力>.svg --loose、ヘリ甲板に 1 機なら node profiles/tools/deck_pad.mjs ${id} <機種> --write --force が置き場所を選び直す）`);
  return { air };
}

/** 畳み方の表を確かめる。折り畳みの幅（span_m の role「折り畳み」）がデータにあれば、形の幅がそれと 3% 以内か見る */
export function checkFolds(root, folds, aircraft) {
  const rows = new Map(aircraft.map((a) => [a.id, a]));
  for (const [ac, spec] of Object.entries(folds)) {
    const fail = (m) => { throw new Error(`${ac}：機体の畳み方（${DECK_DIR}/${FOLD_FILE}）：${m}`); };
    const glb = planeGlb(root, ac);
    if (!rows.has(ac) || !glb) fail('data/aircraft.json の行か、立体（profiles/aircraft）が無い');
    const { shape, same, fold, conf, note, with: keep, ...rest } = spec;
    if (Object.keys(rest).length || !shape || !note || (same && !(Array.isArray(same) && same.length))) fail('shape（立体の元の型）・note と、要れば same（外形が同じ型の並び）・with（入れる細部の部分）・fold・conf だけを書く');
    if (!fold) { if (conf) fail('fold が無いのに conf（畳んだ形の確度）がある'); continue; }
    if (!Array.isArray(fold) || !fold.length || !['A', 'B', 'C'].includes(conf)) fail('fold は 1 つ以上の並びで、conf（A・B・C）を添える');
    const have = new Set(glbTris(readFileSync(glb)).keys());
    for (const f of spec.fold) {
      const want = OPS[f.op]?.[1];
      if (!want || Object.keys(f).sort().join() !== ['op', 'nodes', ...want].sort().join() || !want.every((k) => Number.isFinite(f[k]))) fail(`op は ${Object.keys(OPS).join('・')} で、要る数だけを書く（${JSON.stringify(f)}）`);
      for (const n of f.nodes) if (!have.has(n)) fail(`部分 ${n} が .glb に無い`);
    }
    if (spec.fold.every((f) => f.op === 'rotor')) continue; // 回転翼だけの機体の「折り畳み」の幅は、水平尾翼も畳んだ値
    const width = (rows.get(ac).specs?.span_m ?? []).filter((c) => c.role === '折り畳み').map((c) => c.v);
    if (!width.length) continue;
    const z = lightAircraft(root, ac, spec, true).v.filter((_, i) => i % 3 === 2), got = Math.max(...z) - Math.min(...z);
    if (!width.some((w) => Math.abs(got - w) <= w * 0.03)) fail(`畳んだ幅 ${got.toFixed(2)} m が、データの ${width.join('・')} m と 3% を超えて違う`);
  }
}

/** 並べ方のある艦級の出力を作り、一覧（holo.json の classes）の glb に、道筋（deck）と、名前から開ける搭載機（gear.aircraft）を足す */
export function buildDecks(root, classes, warn = (m) => console.log(`::warning::${m}`)) {
  const { folds, decks } = readDecks(root);
  if (!decks.size) return [];
  const read = (f) => JSON.parse(readFileSync(join(root, 'data', f), 'utf8'));
  const rows = new Map(read('classes.json').map((c) => [c.id, c])), aircraft = read('aircraft.json'), db = { acByName: acNames(aircraft) };
  checkFolds(root, folds, aircraft);
  return [...decks].map(([id, deck]) => {
    const g = classes[id]?.glb;
    if (!g) throw new Error(`${id}：甲板の艦載機（${DECK_DIR}/${id}.json）があるのに、艦級の .glb が無い`);
    const buf = Buffer.from(JSON.stringify(deckFile(root, id, deck, folds, readFileSync(join(root, 'profiles/glb', `${id}.glb`)), rows.get(id), aircraft, warn)));
    if (buf.length > DECK_MAX_BYTES) throw new Error(`${id}：甲板の艦載機のデータが大きすぎる（${buf.length} バイト。上限 ${DECK_MAX_BYTES}）`);
    g.deck = `holo/${id}.deck.${createHash('sha256').update(buf).digest('hex').slice(0, 8)}.json`;
    g.gear = { ...g.gear, aircraft: [...new Set(deck.air.flatMap((a) => airRows(db, rows.get(id), a)).map((c) => c.v.name))] };
    return { path: g.deck, buf };
  });
}
