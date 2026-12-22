// 艦級の立体の平面のデータ（profiles/plan/<艦級>.json）の試験：
// 平面の無い艦級は今の形のまま・平面のある艦級は平面のとおりに組む・崩れた平面を弾く・画面の出典の行。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, mkdtempSync, cpSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { buildHolo, holoGeometry, holoPlan, threeBundle, planShapeHash, viewsSpread, PLAN_SAT_CREDIT, PLAN_MIN_PHOTOS, PLAN_MIN_KEYPOINTS, PLAN_FOV_DEG, PLAN_DECK_TOL, planDetailed, planPointGaps, holoPlanBuild, triDist2, PLAN_POINT_TOL, PLAN_PROFILE_TOL } from '../scripts/holo.mjs';
import { buildHolo as buildShape, deckLine, HULL_FORMS, hullFlareMax } from '../site/js/holo-geom.js';
import { holoHtml, holoDialogHtml, holoPlanHtml, holoNoteHtml } from '../site/js/profile.js';
import { holoEstimate, EST } from '../site/js/book.js';
import { holoDigest } from './holo-digest.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const ships = readJson('profiles/holo/ships.json');
const classIds = new Set(readJson('data/classes.json').map((c) => c.id));
/**
 * 向きの違う写真が 3 枚に足りなくても、理由（photo_shortage）を書けば入れてよい艦級。
 * test/plan-shortage/<艦級>.txt に認めた理由を書く（艦級ごとのファイルなので、束ごとの枝で衝突しない。足すときは理由を PR に書く）
 */
const SHORTAGE_OK = readdirSync(join(ROOT, 'test/plan-shortage')).filter((f) => f.endsWith('.txt')).map((f) => f.replace(/\.txt$/, ''));
const plans = readdirSync(join(ROOT, 'profiles/plan')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
let threeCache;
function THREE() {
  if (!threeCache) {
    const ctx = {};
    ctx.globalThis = ctx;
    ctx.self = ctx;
    vm.createContext(ctx);
    vm.runInContext(threeBundle(ROOT).buf.toString('utf8'), ctx);
    threeCache = ctx.THREE;
  }
  return threeCache;
}
let cache;
const built = () => (cache ??= buildHolo(ROOT, classIds));
const ship = (id) => ships.find((s) => s.id === id);
/**
 * 前の作り（1 ブロック 1 平面・直線の船体。段も船体の型も無い）の艦級の写し（test/fixtures/holo-coarse-ships.json）。
 * 052D 型・054A 型・003 型（福建）・ひゅうが型を精密にする前（2026-12-15）の ships.json の行をそのまま凍らせた物で、艦級を精密にしても、
 * 前の作りの組み立てを見る試験が同じ入力で動き続ける。実物のデータの確かめではない（実物は ship で読む）
 */
const coarseShips = readJson('test/fixtures/holo-coarse-ships.json');
const coarse = (id) => { const s = coarseShips.find((x) => x.id === id); assert.ok(s, `${id} の前の作りの写しが無い`); return structuredClone(s); };
const without = (s) => { const g = { ...s }; delete g.plan; return g; };
/** 組んだ立体の面を x で切り、高さ y の線と交わる z の範囲（面が無ければ [Infinity, -Infinity]） */
function zAt(b, x, y) {
  const T = THREE();
  let lo = Infinity, hi = -Infinity;
  const v = new T.Vector3(), w = new T.Vector3(), u = new T.Vector3();
  b.G.traverse((o) => {
    if (!o.isMesh || o.isLineSegments2 || o.userData.car || o.userData.noSlice) return;
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i += 3) {
      const P = [0, 1, 2].map((k) => (k === 0 ? v : k === 1 ? w : u).fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).clone());
      const pts = [];
      for (let k = 0; k < 3; k++) { const a = P[k], c = P[(k + 1) % 3]; if ((a.x - x) * (c.x - x) < 0) pts.push(a.clone().lerp(c, (x - a.x) / (c.x - a.x))); }
      if (pts.length !== 2) continue;
      const [a, c] = pts;
      if ((a.y - y) * (c.y - y) > 0 || a.y === c.y) continue;
      const z = a.z + ((c.z - a.z) * (y - a.y)) / (c.y - a.y);
      lo = Math.min(lo, z); hi = Math.max(hi, z);
    }
  });
  return [lo, hi];
}
/**
 * 試験用の潜水艦の平面（RU-cls-955。値は架空で、データには入れない）。出典と写真の確かめはひゅうがの plan を借り、形の hash だけ付け直す
 */
function subPlan(id = 'RU-cls-955') {
  const s = ship(id);
  const h = coarse('JP-cls-hyuga').plan;
  const p = {
    class: id, length_m: s.L,
    sources: structuredClone(h.sources),
    hull: { deck: { half: [[0, 1], [12, 5], [40, 6.75], [150, 6.75], [170, 0.5]] }, src: ['S1'], conf: 'B' },
    blocks: [
      { name: '帆', x: [106, 127], half: [[106, 1.5], [127, 1.5]], src: ['S1'], conf: 'B' },
      { name: 'ミサイル区画の膨らみ', x: [40, 100], half: [[40, 4], [100, 4]], src: ['S1'], conf: 'C' },
    ],
    fins: [{ name: '帆の潜舵', x: [114, 120], tip: [115, 118], y: 24, span: 5.5, t: 0.5, src: ['S1'], conf: 'C' }],
    checks: structuredClone(h.checks).map((c) => { delete c.shape_from; return c; }),
  };
  const rehash = (q) => { const sh = planShapeHash(q, s.outline); for (const c of q.checks) c.shape = sh; return q; };
  return { s, p: rehash(p), rehash };
}

test('平面：plan/ の艦級だけが ships.json と出力に plan を持つ', () => {
  // plan の一覧は profiles/plan/ から読む（艦級を足すときに試験を書き換えない）
  for (const id of ['CN-cls-003', 'CN-cls-055', 'JP-cls-hyuga']) assert.ok(plans.includes(id), id);
  for (const id of SHORTAGE_OK) assert.ok(plans.includes(id) && readFileSync(join(ROOT, 'test/plan-shortage', `${id}.txt`), 'utf8').trim(), `${id}：写真不足を認めた艦級に plan か理由が無い`);
  assert.deepEqual(ships.filter((s) => s.plan).map((s) => s.id).sort(), plans.sort());
  const { classes } = built().index;
  for (const s of ships) assert.equal(!!classes[s.id].plan, !!s.plan, s.id);
  for (const id of plans) {
    const f = built().files.find((x) => x.path === classes[id].data);
    const geo = JSON.parse(f.buf);
    assert.ok(geo.plan, id);
    // 画面に送るのは形だけ（出典・確かめの点・注記は送らない）
    assert.deepEqual(Object.keys(geo.plan).sort().filter((k) => !['hull_beam', 'clear', 'y_scale', 'fins'].includes(k)), ['blocks', 'decks', 'hull', 'length_m']);
    assert.ok(!JSON.stringify(geo.plan).includes('keypoints') && !JSON.stringify(geo.plan).includes('"src"'), id);
  }
});

test('平面：profiles/plan のファイルと ships.json の plan は同じ（holo_data.py の回し忘れ・手で ships.json を直したのを止める）', () => {
  for (const id of plans) {
    const file = readJson(`profiles/plan/${id}.json`);
    const inShips = ship(id).plan;
    if (file.from) {
      // 流用は holo_data.py が元の平面を展開する。自分の側に書いた出典・確かめ・流用の指しは同じ
      assert.deepEqual(inShips.from, file.from, id);
      assert.deepEqual(inShips.checks, file.checks, id);
    } else assert.deepEqual(inShips, file, `${id}：ships.json の plan が profiles/plan と違う（python3 profiles/tools/holo_data.py）`);
  }
});

test('派生の艦級の全幅・喫水：データに無ければ元の艦級（variant_of）の値を使い、est に記す（全長からの粗い推定にしない）', () => {
  const classes = readJson('data/classes.json');
  // 粗い外形の行に書いた測った値：自分の行にあればそちらを使う（test/holo.test.mjs が見る）。元の艦級の行の値は継ぐ
  const rough = readJson('profiles/tools/holo_rough.json').classes;
  const seen = { beam_m: [], draft_m: [] };
  for (const c of classes) {
    const pid = c.variant_of?.[0]?.v, s = ship(c.id), p = ship(pid);
    if (!pid || !s || !p) continue;
    const pc = classes.find((x) => x.id === pid);
    for (const [key, k, name] of [['beam_m', 'B', '全幅'], ['draft_m', 'T', '喫水']]) {
      if (c.specs?.[key]?.length || rough[c.id]?.[key] || !(pc.specs?.[key]?.length || rough[pid]?.[key])) continue;
      assert.equal(s[k], p[k], `${c.id}：${name}が元の艦級 ${pid} の値と違う（python3 profiles/tools/holo_data.py）`);
      assert.ok(s.est.includes(name), `${c.id}：est に「${name}」が無い`);
      if (pc.specs?.[key]?.length) assert.ok(!p.est.includes(name), `${pid}：データに${name}があるのに推定になっている`);
      seen[key].push(c.id);
    }
  }
  for (const id of ['CN-cls-052DL', 'CN-cls-726A', 'CN-cls-815A', 'CN-cls-903A', 'RU-cls-1124M']) assert.ok(seen.beam_m.includes(id), `${id} の全幅を見ていない`);
  assert.ok(seen.draft_m.length >= 10, `喫水を見た艦級が ${seen.draft_m.length}`);
  assert.equal(ship('CN-cls-052DL').B, 18);
});

test('平面の無い艦級：形の座標（0.001 m に丸めた digest）と三角形・線の数が今までの組み立て（平面を入れる前）と同じ', () => {
  // test/fixtures/holo-noplan-digest.json は平面を入れる前の holo-geom.js（PR #33 の main）で組んだ形。
  // 側面図を作り直した艦級は入力の hash が変わるので比べない（100 艦級以上は比べる）
  const fx = readJson('test/fixtures/holo-noplan-digest.json');
  let n = 0, nSub = 0;
  for (const s of ships) {
    const geo = holoGeometry(without(s));
    const f = fx[s.id];
    if (!f || f.input !== createHash('sha256').update(JSON.stringify(geo)).digest('hex').slice(0, 16)) continue;
    assert.deepEqual(holoDigest(buildShape(THREE(), geo)), { tris: f.tris, segs: f.segs, digest: f.digest }, s.id);
    n++;
    if (s.sub) nSub++;
  }
  assert.ok(n >= 100, `比べた艦級が ${n}`);
  // 潜水艦も平面が無ければ今までと同じ（潜水艦の平面の組み立てを足しても変わらない）
  assert.ok(nSub >= 20, `比べた潜水艦が ${nSub}`);
  // 平面のある艦級も、平面を外せば今までと同じ
  for (const id of plans) {
    const geo = holoGeometry(without(ship(id)));
    const f = fx[id];
    assert.equal(f.input, createHash('sha256').update(JSON.stringify(geo)).digest('hex').slice(0, 16), id);
    assert.deepEqual(holoDigest(buildShape(THREE(), geo)), { tris: f.tris, segs: f.segs, digest: f.digest }, id);
  }
  // digest は座標の小さな違いも拾う（試験が効く）
  const s = holoGeometry(without(ship('CN-cls-052D')));
  const moved = { ...s, outline: s.outline.map(([x, y], i) => (i === 3 ? [x, y + 0.01] : [x, y])) };
  assert.notEqual(holoDigest(buildShape(THREE(), moved)).digest, fx['CN-cls-052D'].digest);
});

test('平面のある艦級：船体の幅・右舷寄せのアイランド・張り出す板は平面のとおりで、甲板の高さに自動の細い板を作らない', () => {
  const T = THREE();
  const mk = (s) => { const geo = holoGeometry(s); const b = buildShape(T, geo); const PX = (xs) => b.xa + (xs * (b.xb - b.xa)) / geo.plan.length_m; return { b, geo, PX }; };
  // ひゅうが：アイランドは右舷の縁（衛星画像 z +3.5〜+16.5）。旧は中央（±11.7）
  {
    const { b, PX } = mk(coarse('JP-cls-hyuga'));
    const [lo, hi] = zAt(b, PX(95), 24);
    assert.ok(lo > 2 && hi < 17.5, `ひゅうがのアイランドの z ${lo}〜${hi}`);
    // アイランドの側面は plan の profile（2 つの塊の上を斜めにつなぐ三角を消す）。x=95 m の高さ 29.8 m には何も無く、29 m より下は塊
    const [tlo] = zAt(b, PX(95), 29.8);
    assert.equal(tlo, Infinity, 'ひゅうがのアイランドの 2 つの塊の上に三角が残っている');
    const old = buildShape(T, holoGeometry(without(coarse('JP-cls-hyuga'))));
    assert.ok(zAt(old, PX(95), 29.8)[0] < Infinity, '旧には三角がある（試験が何も見ていない）');
    // 甲板の上に何も無い範囲（clear）には自動の柱を作らない
    for (const c of coarse('JP-cls-hyuga').plan.clear) {
      const inClear = (bb) => bb.auto.filter((a) => a.rb > PX(c.x[0]) + 0.3 && a.ra < PX(c.x[1]) - 0.3 && a.y1 > c.y[0] + 0.3 && a.y0 < c.y[1] - 0.3);
      assert.deepEqual(inClear(b), [], `clear ${c.x} に自動の柱がある`);
    }
    assert.ok(old.auto.some((a) => a.ra < PX(55) && a.y1 > 17), '旧には甲板の上の柱がある（試験が何も見ていない）');
    const [hlo, hhi] = zAt(b, PX(100), 15);
    assert.ok(Math.abs(hhi - 16.5) < 0.8 && Math.abs(hlo + 16.5) < 0.8, `ひゅうがの甲板の縁 ${hlo}〜${hhi}`);
  }
  // 福建：飛行甲板は左舷へ張り出し（x=200 で −40〜+32）、船体は細い（±20）。アイランドは右舷
  {
    const { b, geo, PX } = mk(coarse('CN-cls-003'));
    const [dlo, dhi] = zAt(b, PX(200), 18.5);
    assert.ok(dlo < -37 && dlo > -41.5 && dhi > 29 && dhi < 34, `福建の飛行甲板 ${dlo}〜${dhi}`);
    const [hlo, hhi] = zAt(b, PX(200), 8);
    assert.ok(hlo > -21.5 && hhi < 21.5, `福建の船体 ${hlo}〜${hhi}`);
    const [ilo, ihi] = zAt(b, PX(126), 30);
    assert.ok(ilo > 15 && ihi < 36, `福建のアイランド ${ilo}〜${ihi}`);
    // 張り出す板の高さ（±0.5 m）には自動の柱を作らない（飛行甲板の上の細い板を出さない）
    const dk = geo.plan.decks[0];
    const x0 = PX(dk.port[0][0]), x1 = PX(dk.port[dk.port.length - 1][0]);
    // 甲板の高さから立つ長い（10 m を超える）柱＝甲板の上の細い板
    const plate = (bb) => bb.auto.filter((a) => a.rb > x0 && a.ra < x1 && a.y0 < dk.y[1] + 0.5 && a.rb - a.ra > 10);
    assert.deepEqual(plate(b), [], '飛行甲板の高さに自動の細い板がある');
    const old = buildShape(T, holoGeometry(without(coarse('CN-cls-003'))));
    assert.ok(plate(old).length > 0, '旧の組み立てに甲板の細い板が無い（試験が何も見ていない）');
    // 高さの倍率（y_scale）を掛けたら、板の高さも倍率を掛けた側面図の甲板に合わせる（holoPlan が ±0.5 m で確かめる）。
    // 合わせないと、板の高さ ±0.5 m の外に側面図の甲板が残り、甲板の上の細い板がまた出る
    const ys = 1.084;
    const top = +(dk.y[1] * ys).toFixed(2);
    const plateAt = (bb) => bb.auto.filter((a) => a.rb > x0 && a.ra < x1 && a.y0 < top + 0.5 && a.rb - a.ra > 10);
    const scaled = { ...geo.plan, y_scale: ys, decks: [{ ...dk, y: [+(dk.y[0] * ys).toFixed(2), top] }] };
    assert.deepEqual(plateAt(buildShape(T, { ...geo, plan: scaled })), [], '倍率に合わせた板の高さで甲板の細い板が出た');
    assert.ok(plateAt(buildShape(T, { ...geo, plan: { ...geo.plan, y_scale: ys } })).length > 0, '倍率だけ掛けて板の高さが合わないときに細い板が出ない（試験が何も見ていない）');
  }
  // 055：格納庫の幅（屋根の縁は衛星画像の ±9.4、舷の折れの高さでは ±10.2。高さ 8 m ではその間。旧 ±6.9）
  {
    const { b, PX } = mk(ship('CN-cls-055'));
    const [lo, hi] = zAt(b, PX(40), 8);
    assert.ok(hi > 9.4 && hi < 10.2 && lo < -9.4 && lo > -10.2, `055 の格納庫 ${lo}〜${hi}`);
  }
});

test('平面のブロック：平面の表の x の折れ目で区間に切って面を張り、面（三角）は平面の表の z に乗る（折れ目をまたぐ大きな三角の面を出さない）', () => {
  const T = THREE();
  // 三角の重心の z が、ブロックの z（平面の表の半幅と傾き）と合うかを見る。表と裏をつなぐ縁の壁は除く
  const offSurface = (b) => {
    let n = 0, worst = 0, cuts = 0;
    b.G.traverse((o) => {
      const pb = o.userData.planBlock; if (!o.isMesh || !pb) return;
      n++; cuts += pb.cuts.length;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        const V = [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]);
        const side = V.map(([x, y, z]) => (Math.abs(z - pb.z(x, y, 1)) < Math.abs(z - pb.z(x, y, -1)) ? 1 : -1));
        if (side[0] !== side[1] || side[1] !== side[2]) continue;
        const c = [0, 1, 2].map((k) => (V[0][k] + V[1][k] + V[2][k]) / 3);
        worst = Math.max(worst, Math.abs(c[2] - pb.z(c[0], c[1], side[0])));
      }
    });
    return { n, worst, cuts };
  };
  for (const id of plans) {
    const s = ship(id); if (!s.plan.blocks?.some((b) => !b.levels) || s.sub) continue; // 段（levels）で組むブロックは別の試験
    const { n, worst } = offSurface(buildShape(T, holoGeometry(s)));
    assert.ok(n > 0, id);
    assert.ok(worst < 0.01, `${id}：ブロックの面が平面の表の z から ${worst.toFixed(3)} m 離れる（折れ目をまたぐ三角）`);
  }
  // 半幅が大きく折れるブロック（6 m → 1 m → 6 m）でも面は表に乗り、折れ目で区間に切る
  const s = coarse('CN-cls-054A'), geo = holoGeometry(s);
  const bk = geo.plan.blocks.find((b) => !b.profile && (b.half || b.stbd));
  const [a, c] = bk.x, m = (a + c) / 2;
  const folded = { ...geo, plan: { ...geo.plan, blocks: [{ ...bk, half: [[a, 6], [m, 1], [c, 6]], center: 0, port: undefined, stbd: undefined, slope_deg: 10 }] } };
  const r = offSurface(buildShape(T, folded));
  assert.equal(r.n, 1);
  assert.ok(r.worst < 0.01, `折れたブロックの面が ${r.worst.toFixed(3)} m 離れる`);
  assert.ok(r.cuts >= 3, '折れ目で区間に切っていない');
});

test('高さの倍率（y_scale）：組み立ては数でも {v, src, conf} の物でも同じ形にし、道具（holo_export.mjs）も物の倍率で座標を NaN にしない', () => {
  const T = THREE();
  const s = ship('CN-cls-055'), geo = holoGeometry(s);
  const flat = (b) => { const out = []; b.G.traverse((o) => { if (o.isMesh) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) out.push(p.getX(i), p.getY(i), p.getZ(i)); } }); return out; };
  const byNum = flat(buildShape(T, { ...geo, plan: { ...geo.plan, y_scale: 0.9 } }));
  const byObj = flat(buildShape(T, { ...geo, plan: { ...geo.plan, y_scale: { v: 0.9, src: ['P2'], conf: 'B' } } }));
  assert.ok(byObj.every(Number.isFinite), '物の y_scale で座標が NaN');
  assert.deepEqual(byObj, byNum);
  assert.notDeepEqual(byNum, flat(buildShape(T, geo)));
  // 道具：ships.json の plan の形（物の y_scale）を平面のファイルとして渡して書き出す
  const tmp = mkdtempSync(join(tmpdir(), 'eaf-ysc-'));
  try {
    const planFile = join(tmp, 'plan.json');
    writeFileSync(planFile, JSON.stringify({ ...s.plan, y_scale: { v: 0.9, src: ['P2'], conf: 'B' } }));
    execFileSync(process.execPath, [join(ROOT, 'profiles/tools/holo_export.mjs'), 'CN-cls-055', 'new', join(tmp, 'o.json'), planFile], { cwd: ROOT });
    const tris = JSON.parse(readFileSync(join(tmp, 'o.json'), 'utf8')).tris;
    assert.ok(tris.length > 1000 && tris.every((v) => v !== null && Number.isFinite(v)), '道具の書き出しに NaN がある');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('平面の確かめ：写真は 3 枚以上（足りなければ理由）、向きは点で決め、どの写真でも旧より悪くない（0.005 の揺れまで）。上部の重なりの平均は 0.60 以上（写真の足りない艦級を除く）', () => {
  for (const id of plans) {
    const p = readJson(`profiles/plan/${id}.json`);
    const photos = p.sources.filter((r) => r.kind === 'photo');
    // 写真が足りない艦級は、一覧（SHORTAGE_OK）に載せ、理由を photo_shortage に書いたときだけ通す
    assert.equal(!!p.photo_shortage, SHORTAGE_OK.includes(id), `${id}：photo_shortage は一覧の艦級だけ`);
    // 形（profile）を読んだ写真（shape_from）は、確かめの枚数・平均・良し悪しの判断に入れない
    const from = new Set(p.checks.filter((c) => c.shape_from).map((c) => c.photo));
    assert.equal(from.size > 0, p.blocks.some((b) => b.profile || b.levels), `${id}：profile・levels と shape_from は対`);
    const verify = photos.filter((r) => !from.has(r.id));
    if (!p.photo_shortage) {
      assert.ok(verify.length >= PLAN_MIN_PHOTOS, id);
      assert.ok(viewsSpread(verify.map((r) => r.view)), `${id}：写真の向きが散らばっていない`);
    }
    assert.equal(p.checks.length, photos.length, id);
    const shape = planShapeHash(ship(id).plan, ship(id).outline);
    for (const c of p.checks) {
      assert.equal(c.pose, 'keypoints', `${id} ${c.photo}`);
      assert.ok(c.keypoints.length >= PLAN_MIN_KEYPOINTS, `${id} ${c.photo}`);
      assert.equal(c.shape, shape, `${id} ${c.photo}：数を測った形が今の形と違う（holo_fit.py check --write）`);
      assert.ok(c.fov_deg >= PLAN_FOV_DEG[0] - 0.05 && c.fov_deg <= PLAN_FOV_DEG[1] + 0.05, `${id} ${c.photo}：画角 ${c.fov_deg}`);
      assert.ok(c.max_px <= c.size[0] * 0.02, `${id} ${c.photo}：一番悪い点のずれ ${c.max_px} px`);
      if (from.has(c.photo)) continue;
      assert.ok(c.iou >= c.old_iou - 0.005, `${id} ${c.photo}：全体の重なりが旧より悪い（${c.old_iou} → ${c.iou}）`);
      // 焦点を変えると新−旧の符号が変わる写真は、良くなった・悪くなったの判断に使わない（どの焦点でも差が −0.005 を下回らないことだけ見る）
      if (c.sign_stable) assert.ok(c.delta_upper[0] > 0, `${id} ${c.photo}：どの焦点でも上部の重なりが旧より悪い（${c.delta_upper}）`);
      else assert.ok(c.upper_iou >= c.old_upper_iou - 0.005, `${id} ${c.photo}：上部の重なりが旧より悪い（${c.old_upper_iou} → ${c.upper_iou}）`);
    }
    // 符号の保てる写真が 1 枚以上あり、そのどれでも良くなった（写真の足りない艦級を除く）
    if (!p.photo_shortage) assert.ok(p.checks.some((c) => !from.has(c.photo) && c.sign_stable), `${id}：符号の保てる写真が無い（良し悪しが言えない）`);
    const vc = p.checks.filter((c) => !from.has(c.photo));
    const mean = vc.reduce((a, c) => a + c.upper_iou, 0) / vc.length;
    if (!p.photo_shortage) assert.ok(mean >= 0.6, `${id}：上部の重なりの平均 ${mean}`);
    // 衛星画像の出典は、画像を保存・公開しない扱いを書く
    for (const r of p.sources.filter((x) => x.kind === 'satellite')) assert.match(r.terms, /保存・公開しない/, id);
  }
});

test('崩れた平面は組み立てで止める（x の範囲の逆・半幅の負・port>stbd・甲板の長さ・船体の外のブロック・未知の鍵・出典・確度・写真の数と向き・点・size・hint・点のずれ・焦点距離・形の hash・参照・clear・profile）', () => {
  const s = coarse('JP-cls-hyuga');
  const P = s.plan;
  const ok = () => holoPlan(structuredClone(P), s);
  assert.doesNotThrow(ok);
  const bad = (f, re) => { const p = structuredClone(P); f(p); assert.throws(() => holoPlan(p, s), re); assert.throws(() => holoGeometry({ ...s, plan: p }), re); };
  bad((p) => { p.blocks[0].x = [120, 66]; }, /x の範囲の逆/);
  bad((p) => { p.blocks[0].half[0][1] = -1; }, /半幅が負/);
  bad((p) => { p.hull.deck = { port: [[0, 5], [197, 5]], stbd: [[0, 4], [197, 4]] }; }, /port>stbd/);
  bad((p) => { p.hull.deck = { half: [[0, 16]], port: [[0, -1], [1, -1]] }; }, /どちらか一方/);
  bad((p) => { p.hull.deck.half = [[100, 16], [50, 16]]; }, /艦尾から艦首へ並んでいない/);
  bad((p) => { p.hull.deck.half.push([400, 1]); }, /0〜全長/);
  bad((p) => { p.blocks[0].width = 3; }, /未知の鍵 width/);
  bad((p) => { p.colour = 'red'; }, /未知の鍵 colour/);
  bad((p) => { p.hull.deck.wide = 1; }, /未知の鍵 wide/);
  bad((p) => { p.blocks[0].src = ['S9']; }, /出典を指さない/);
  bad((p) => { p.blocks[0].conf = 'high'; }, /確度/);
  bad((p) => { p.hull.conf = { deck: 'B', flare_deg: 'D' }; }, /確度/);
  bad((p) => { p.blocks[0].y = [30, 20]; }, /下が上より高い/);
  bad((p) => { p.blocks[0].slope_deg = 60; }, /slope_deg/);
  bad((p) => { p.blocks[0].profile_dx = 20; }, /profile_dx/);
  bad((p) => { p.length_m = 250; }, /length_m/);
  bad((p) => { p.class = 'JP-cls-izumo'; }, /class/);
  bad((p) => { p.hull_beam = 80; }, /hull_beam/);
  bad((p) => { p.sources.push({ ...p.sources[1] }); }, /2 つある/);
  bad((p) => { p.sources[1].url = 'http://example.com/x.jpg'; }, /https/);
  bad((p) => { delete p.sources[0].terms; }, /衛星画像の出典/);
  bad((p) => { p.checks.pop(); }, /確かめ（checks）が無い/);
  bad((p) => { p.sources = p.sources.filter((r) => r.id !== 'P3'); p.checks = p.checks.filter((c) => c.photo !== 'P3'); }, /向きの違う 3 枚/);
  bad((p) => { p.photo_shortage = ''; }, /photo_shortage/);
  {
    // 理由を書けば 3 枚未満でも通し、画面に足りないと出す。0 枚は通さない
    const p = structuredClone(P);
    p.sources = p.sources.filter((r) => r.id !== 'P3'); p.checks = p.checks.filter((c) => c.photo !== 'P3');
    p.photo_shortage = '斜め後上の写真が無い';
    assert.match(holoPlan(p, s).meta.text, /写真 2 枚.*確かめは不十分/);
    p.sources = p.sources.filter((r) => r.kind !== 'photo'); p.checks = [];
    for (const o of [p.hull, ...p.blocks, ...(p.clear ?? [])]) o.src = o.src.filter((x) => !/^P\d/.test(x)).concat('S1');
    for (const b of p.blocks) delete b.profile;
    assert.throws(() => holoPlan(p, s), /写真の確かめが 0 枚/);
  }
  {
    // 確かめの写真が 0 枚（どの写真も形を読むのに使った）：理由を書いてあれば通し、「確かめた」とは書かない。理由が無ければ止める
    const s5 = ship('CN-cls-055'), p = structuredClone(s5.plan);
    assert.ok(p.photo_shortage && p.checks.some((c) => !c.shape_from));
    assert.match(holoPlan(structuredClone(p), s5).meta.text, /写真 \d+ 枚（.+）と重ねて確かめた（向きの違う写真が足りず、確かめは不十分）。確度/);
    for (const c of p.checks) c.shape_from = true;
    const m = holoPlan(structuredClone(p), s5).meta;
    assert.equal(m.photos, 0);
    assert.match(m.text, new RegExp(`上部構造の形は写真 ${p.checks.length} 枚（.+）から読んだ。形を読んだ写真のほかに重ねて確かめる写真が無く、確かめは不十分（写真での確かめはできていない）。確度 [ABC]`));
    assert.doesNotMatch(m.text, /重ねて確かめた/);
    assert.match(holoNoteHtml({ plan: m }), /重ねて確かめる写真はまだありません/);
    assert.doesNotMatch(holoNoteHtml({ plan: m }), /重ねて確かめた/);
    assert.match(holoNoteHtml({ plan: { ...m, photos: 1 } }), /ほかの写真と重ねて確かめた/);
    // 段でない艦級（側面の一部の形だけを写真から読んだ艦級）も、0 枚なら「確かめた」と書かない。写真から形を読んでいない平面は 0 枚にならない
    const np = { text: 'x', shape_photos: 2, photos: 0 };
    assert.match(holoNoteHtml({ plan: np }), /一部の側面の形を足して組んだ推定です。形を読んだ写真のほかに、重ねて確かめる写真はまだありません/);
    assert.doesNotMatch(holoNoteHtml({ plan: np }), /重ねて確かめた/);
    assert.match(holoNoteHtml({ plan: { ...np, photos: 2 } }), /写真と重ねて確かめた推定/);
    for (const k of [{ levels: true }, {}]) for (const n of [0, 1]) assert.equal(/重ねて確かめた/.test(holoNoteHtml({ plan: { text: 'x', shape_photos: 1, photos: n, ...k } })), n > 0);
    delete p.photo_shortage;
    assert.throws(() => holoPlan(p, s5), /写真の確かめが 0 枚/);
  }
  bad((p) => { p.checks[0].pose = 'silhouette'; }, /点（keypoints）/);
  bad((p) => { p.checks[0].keypoints = p.checks[0].keypoints.slice(0, 7); }, /8 個より少ない/);
  // 平面の形を直したのに数を測り直していない
  bad((p) => { p.blocks[0].slope_deg = 7; }, /今の形で測ったものでない/);
  bad((p) => { p.clear[0].y = [15.9, 33]; }, /今の形で測ったものでない/);
  bad((p) => { delete p.checks[0].shape; }, /今の形で測ったものでない/);
  // 甲板が全長を覆わない・ブロックが船体の外に出る
  bad((p) => { p.hull.deck.half = p.hull.deck.half.filter(([x]) => x < 190); }, /全長を覆わない/);
  bad((p) => { p.blocks[0].center = 14; }, /船体の幅.*の外に出る/);
  // conf の項目・点・size・hint・点のずれ・焦点距離
  bad((p) => { p.hull.conf = { deck: 'B', beam: 'C' }; }, /conf に無い項目 beam/);
  bad((p) => { p.blocks[0].conf = { outline: 'B', colour: 'C' }; }, /conf に無い項目 colour/);
  bad((p) => { p.checks[0].keypoints[0].at = ['197', 14, 0]; }, /at が \[x, y, z\] の数でない/);
  bad((p) => { delete p.checks[0].keypoints[0].px; }, /px が写真の中の画素でない/);
  bad((p) => { p.checks[0].keypoints[0].px = [5000, 10]; }, /px が写真の中の画素でない/);
  bad((p) => { for (const k of p.checks[0].keypoints) k.px = [100, 100]; }, /全部同じ所/);
  bad((p) => { for (const k of p.checks[0].keypoints) k.at = [100, 20, 0]; }, /前後に散らばっていない/);
  bad((p) => { p.checks[0].size = [0, 100]; }, /size/);
  bad((p) => { delete p.checks[0].size; }, /size/);
  bad((p) => { delete p.checks[0].hint; }, /hint/);
  bad((p) => { p.checks[0].hint.az_deg = 400; }, /hint/);
  bad((p) => { p.checks[0].reproj_px = 200; }, /点のずれ/);
  bad((p) => { delete p.checks[0].reproj_px; }, /点のずれ/);
  bad((p) => { p.checks[0].fov_deg = 115; }, /画角/);
  bad((p) => { p.checks[0].f_px = 9.7e6; }, /f_px と fov_deg が合わない/);
  bad((p) => { delete p.checks[0].f_px; }, /焦点距離/);
  bad((p) => { delete p.sources.find((r) => r.id === 'P4').view; }, /向き（view）が無い/);
  // 向きの散らばり：全部が片舷の低い所から（仰角 10° 未満）なら足りない
  bad((p) => { for (const r of p.sources.filter((x) => x.kind === 'photo')) r.view = { az_deg: 270, el_deg: 5 }; }, /向きの違う 3 枚/);
  assert.ok(viewsSpread([{ az_deg: 90, el_deg: 2 }, { az_deg: 270, el_deg: 2 }]));
  assert.ok(viewsSpread([{ az_deg: 270, el_deg: 2 }, { az_deg: 300, el_deg: 15 }]));
  assert.ok(!viewsSpread([{ az_deg: 250, el_deg: 2 }, { az_deg: 300, el_deg: 8 }]));
  // 写真が足りているのに photo_shortage
  bad((p) => { p.photo_shortage = '念のため'; }, /足りているのに photo_shortage/);
  // 写真の利用条件の URL・media・流用の元
  bad((p) => { delete p.sources.find((r) => r.id === 'P2').license_url; }, /利用条件/);
  const ctx = { classIds, mediaIds: new Set(readJson('data/media.json').map((m) => m.id)) };
  assert.doesNotThrow(() => holoPlan(structuredClone(P), s, ctx));
  { const p = structuredClone(P); p.sources.find((r) => r.id === 'P4').media = 'JP-img-cls-hyuga-99'; assert.throws(() => holoPlan(p, s, ctx), /media.*media\.json に無い/); }
  { const p = structuredClone(P); p.sources.find((r) => r.id === 'P4').media = 'JP-img-cls-hyuga-1'; assert.doesNotThrow(() => holoPlan(p, s, ctx)); }
  { const p = structuredClone(P); p.from = { class: 'JP-cls-nope', scale: 'length' }; assert.throws(() => holoPlan(p, s, ctx), /from が別の艦級を指さない/); }
  { const p = structuredClone(P); p.from = { scale: 'length' }; assert.throws(() => holoPlan(p, s, ctx), /from/); }
  // clear・profile の崩れ
  bad((p) => { p.clear[0].x = [55, 0]; }, /clear\[0\]\.x/);
  bad((p) => { p.clear[0].z = 1; }, /未知の鍵 z/);
  bad((p) => { p.blocks[0].profile = [[66, 15], [70, 30]]; }, /3 点以上の多角形/);
  bad((p) => { p.blocks[0].profile.push([150, 20]); }, /profile がブロックの x の範囲の外/);
  bad((p) => { p.blocks[0].profile_dx = 2; }, /profile と profile_dx は併せて使わない/);
  // 側面図の高さの倍率（y_scale）
  bad((p) => { p.y_scale = 0.8; }, /y_scale が \{v, src, conf\} でない/);
  bad((p) => { p.y_scale = { v: 0.4, src: ['P2'], conf: 'B' }; }, /0\.6〜1\.5 の外/);
  bad((p) => { p.y_scale = { v: 1.02, src: ['P2'], conf: 'B' }; }, /3% 未満/);
  bad((p) => { p.y_scale = { v: 0.8, src: ['P2'], conf: 'B', how: 'x' }; }, /y_scale に未知の鍵 how/);
  bad((p) => { p.y_scale = { v: 0.8, src: ['P9'], conf: 'B' }; }, /y_scale の src/);
  bad((p) => { p.y_scale = { v: 0.8, src: ['P2'], conf: { v: 'Z' } }; }, /y_scale の確度/);
  // 倍率は形の一部（数を測り直さないと止まる）で、組むと高さが倍率どおりに変わる
  bad((p) => { p.y_scale = { v: 0.8, src: ['P2'], conf: 'B' }; }, /今の形で測ったものでない/);
  {
    const base = holoGeometry(without(s));
    const shape = holoPlan(structuredClone(P), s).geo;
    const b1 = buildShape(THREE(), { ...base, plan: shape }), b2 = buildShape(THREE(), { ...base, plan: { ...shape, y_scale: 0.8 } });
    assert.ok(Math.abs(b2.H - b1.H * 0.8) < 1e-6, `倍率を掛けた高さ ${b2.H}`);
  }
  // 一番悪い点のずれ・形を読んだ写真の印・焦点を変えた差の幅
  bad((p) => { p.checks[0].max_px = 40; }, /一番悪い点のずれ/);
  bad((p) => { delete p.checks[0].max_px; }, /一番悪い点のずれ/);
  bad((p) => { p.checks[0].max_px = p.checks[0].reproj_px - 1; }, /一番悪い点のずれ/);
  bad((p) => { for (const c of p.checks) delete c.shape_from; }, /profile・levels を読んだ写真を checks の shape_from で示す/);
  bad((p) => { delete p.blocks[0].profile; p.blocks[0].y = [null, 33]; }, /shape_from の写真があるのに/);
  bad((p) => { p.checks[0].shape_from = 'yes'; }, /shape_from は true だけ/);
  bad((p) => { p.checks[0].shape_from = true; }, /写真の確かめが 2 枚/);
  bad((p) => { delete p.checks[0].delta_upper; }, /差の幅/);
  bad((p) => { p.checks[0].sign_stable = !p.checks[0].sign_stable; }, /差の幅/);
  // clear の下限は甲板より上・profile の自己交差と y の範囲
  bad((p) => { p.clear[0].y = [10, 32]; }, /clear\[0\]\.y の下限 10 が .* の甲板/);
  bad((p) => { const q = p.blocks[0].profile; [q[1], q[2]] = [q[2], q[1]]; }, /自分と交わる/);
  bad((p) => { p.blocks[0].y = [null, 30]; }, /ブロックの y の上限 30 を超える/);
  bad((p) => { p.checks[0].iou = 1.2; }, /0〜1/);
  bad((p) => { p.checks[0].photo = 'S1'; }, /写真の出典を指さない/);
  bad((p) => { p.decks = [{ name: 'x', y: [20, 16], half: [[0, 1], [10, 1]], src: ['S1'], conf: 'B' }]; }, /decks\[0\]\.y/);
  // 張り出す板の上（実際の高さ）は、倍率を掛けた側面図の甲板と ±0.5 m で合う
  {
    const f = coarse('CN-cls-003');
    const badF = (fn, re) => { const p = structuredClone(f.plan); fn(p); assert.throws(() => holoPlan(p, f), re); };
    assert.doesNotThrow(() => holoPlan(structuredClone(f.plan), f));
    badF((p) => { p.decks[0].y = [16.8, 20.6 + PLAN_DECK_TOL + 0.2]; }, /decks\[0\]\.y の上 21\.3 が、倍率（y_scale 1）を掛けた側面図の甲板 20\.\d\d m と ±0\.5 m で合わない/);
    badF((p) => { p.y_scale = { v: 1.084, src: ['P1'], conf: 'B' }; }, /decks\[0\]\.y の上 20\.6 が、倍率（y_scale 1\.084）を掛けた側面図の甲板 22\.\d\d m/);
    // 板の高さを倍率に合わせれば、板の確かめは通る（あとは形を測り直していないことだけで止まる）
    badF((p) => { p.y_scale = { v: 1.084, src: ['P1'], conf: 'B' }; p.decks[0].y = [18.21, 22.33]; }, /今の形で測ったものでない/);
    badF((p) => { p.decks[0].y = [16.8, 20.3]; p.checks[0].shape = 'x'; }, /今の形で測ったものでない/);
  }
  // 組み立て（ships.json から）でも止まる
  const tmp = mkdtempSync(join(tmpdir(), 'eaf-plan-bad-'));
  try {
    cpSync(join(ROOT, 'profiles'), join(tmp, 'profiles'), { recursive: true });
    mkdirSync(join(tmp, 'node_modules'), { recursive: true });
    cpSync(join(ROOT, 'node_modules/three'), join(tmp, 'node_modules/three'), { recursive: true });
    const list = structuredClone(ships);
    const hy = list.findIndex((x) => x.id === 'JP-cls-hyuga'); list[hy] = coarse('JP-cls-hyuga'); list[hy].plan.blocks[0].half[1][1] = -2;
    writeFileSync(join(tmp, 'profiles/holo/ships.json'), JSON.stringify(list));
    assert.throws(() => buildHolo(tmp, classIds), /JP-cls-hyuga：平面（plan）：.*半幅が負/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('潜水艦の平面：艇体の幅（断面は楕円か超楕円）・帆の位置と幅・潜舵・甲板の上の膨らみを平面のとおりに組み、崩れを止める', () => {
  const T = THREE();
  const { s, p, rehash } = subPlan();
  assert.doesNotThrow(() => holoPlan(structuredClone(p), s));
  const geo = holoGeometry({ ...s, plan: p });
  assert.deepEqual(geo.plan.fins, [{ x: [114, 120], y: 24, span: 5.5, tip: [115, 118], t: 0.5 }]);
  assert.ok(!JSON.stringify(geo.plan).includes('"src"'));
  const b = buildShape(T, geo), old = buildShape(T, holoGeometry(without(s)));
  const PX = (xs) => b.xa + (xs * (b.xb - b.xa)) / p.length_m;
  const widest = (bb, x) => { let w = [Infinity, -Infinity]; for (let y = -12; y < 30; y += 0.25) { const [lo, hi] = zAt(bb, x, y); if (hi > w[1]) w = [lo, hi]; } return w; };
  // 艇体の幅は平面の半幅（x=20 m で 12→40 m の 5→6.75 の間の 5.5）
  {
    const [lo, hi] = widest(b, PX(20));
    assert.ok(Math.abs(hi - 5.5) < 0.3 && Math.abs(lo + 5.5) < 0.3, `艇体の幅 ${lo}〜${hi}`);
    assert.ok(Math.abs(widest(old, PX(20))[1] - 5.5) > 0.5, '旧も同じ幅（試験が何も見ていない）');
  }
  // 帆は平面の幅（±1.5）。旧は自動の幅
  {
    const [lo, hi] = zAt(b, PX(116), 19);
    assert.ok(hi > 1.2 && hi < 1.7 && lo < -1.2 && lo > -1.7, `帆の幅 ${lo}〜${hi}`);
    assert.ok(zAt(old, PX(116), 19)[1] > 2, '旧の帆も細い（試験が何も見ていない）');
  }
  // 潜舵：高さ 24 m で左右に ±5.5 m（帆の前後の外には無い）
  {
    const [lo, hi] = zAt(b, PX(116.5), 24);
    assert.ok(Math.abs(hi - 5.5) < 0.2 && Math.abs(lo + 5.5) < 0.2, `潜舵 ${lo}〜${hi}`);
    assert.ok(zAt(b, PX(116.5), 25)[1] < 2, '潜舵の厚さが板より厚い');
    assert.ok(zAt(old, PX(116.5), 24)[1] < 3, '旧にも潜舵がある（試験が何も見ていない）');
  }
  // 甲板の上の膨らみ（ミサイル区画）は平面の幅（±4）で、艇体の楕円の上に乗る（旧は艇体の楕円の頂で細い）
  {
    const top = deckLine(s.outline, true).deckAt(PX(70));
    const [lo, hi] = zAt(b, PX(70), top - 0.3);
    assert.ok(hi > 3.6 && hi < 4.1 && lo < -3.6 && lo > -4.1, `膨らみの幅 ${lo}〜${hi}`);
    assert.ok(zAt(old, PX(70), top - 0.3)[1] < 3, '旧の膨らみも幅がある（試験が何も見ていない）');
  }
  // 断面の形：section_n を大きくすると角張り、艇体の上の方が広くなる
  {
    const q = structuredClone(p); q.hull.section_n = 4;
    assert.doesNotThrow(() => holoPlan(rehash(q), s));
    const b4 = buildShape(T, holoGeometry({ ...s, plan: q }));
    const y = deckLine(s.outline, true).deckAt(PX(145)) - 1.5;
    assert.ok(zAt(b4, PX(145), y)[1] > zAt(b, PX(145), y)[1] + 0.3, '超楕円が楕円より広くない');
  }
  // 崩れ
  const bad = (fn, re, ss = s) => { const q = structuredClone(p); fn(q); assert.throws(() => holoPlan(q, ss), re); assert.throws(() => holoGeometry({ ...ss, plan: q }), re); };
  bad((q) => { q.hull.deck = { port: [[0, -6], [170, -6]], stbd: [[0, 6], [170, 6]] }; }, /潜水艦の hull\.deck は艇体の半幅 half/);
  bad((q) => { q.hull.deck.center = 1; }, /潜水艦の hull\.deck は艇体の半幅 half/);
  bad((q) => { q.hull.flare_deg = 4; }, /潜水艦の hull に flare_deg は使わない/);
  bad((q) => { q.hull.wl = { half: [[0, 1], [170, 1]] }; }, /潜水艦の hull に wl は使わない/);
  bad((q) => { q.hull.section_n = 9; }, /section_n（9）が 2〜6 の外/);
  bad((q) => { q.hull.section_n = '4'; }, /section_n/);
  bad((q) => { q.decks = [{ name: 'x', y: [14, 15], half: [[0, 1], [10, 1]], src: ['S1'], conf: 'B' }]; }, /潜水艦は decks を持たない/);
  // 船体の上の線（hull.top）は潜水艦に使わない（組み立てと確かめで比べる甲板の線がずれる）。範囲が正しくても止める
  bad((q) => { q.hull.top = [{ x: [20, 60], y: 5.8, src: ['S1'], conf: 'C', note: '試験' }]; }, /潜水艦の hull に top は使わない/);
  bad((q) => { q.fins[0].x = [120, 114]; }, /fins\[0\]\.x が/);
  bad((q) => { q.fins[0].x = [160, 175]; }, /fins\[0\]\.x が/);
  bad((q) => { q.fins[0].tip = [118, 115]; }, /fins\[0\]\.tip/);
  bad((q) => { q.fins[0].y = 100; }, /fins\[0\]\.y/);
  bad((q) => { delete q.fins[0].y; }, /fins\[0\]\.y/);
  bad((q) => { q.fins[0].span = 0; }, /fins\[0\]\.span/);
  bad((q) => { q.fins[0].span = 40; }, /fins\[0\]\.span/);
  bad((q) => { q.fins[0].t = 5; }, /fins\[0\]\.t/);
  bad((q) => { q.fins[0].wing = 1; }, /fins\[0\] に未知の鍵 wing/);
  bad((q) => { q.fins[0].src = ['S9']; }, /fins\[0\] の src が出典を指さない/);
  bad((q) => { q.fins[0].conf = { span: 'B', chord: 'C' }; }, /fins\[0\] の conf に無い項目 chord/);
  bad((q) => { q.fins = {}; }, /fins が並びでない/);
  bad((q) => { q.blocks[0].half = [[106, 9], [127, 9]]; }, /blocks\[0\].*船体の幅.*の外に出る/);
  // 潜舵・艇体の断面・膨らみの形を直したら測り直す
  bad((q) => { q.fins[0].span = 6; }, /今の形で測ったものでない/);
  bad((q) => { q.hull.section_n = 3; }, /今の形で測ったものでない/);
  bad((q) => { q.blocks[1].half[0][1] = 3.5; }, /今の形で測ったものでない/);
  // 潜舵・断面は潜水艦だけ
  {
    const h = coarse('JP-cls-hyuga');
    for (const [fn, re] of [[(q) => { q.fins = structuredClone(p.fins); }, /fins（潜舵）は潜水艦だけ/], [(q) => { q.hull.section_n = 3; }, /section_n は潜水艦だけ/]]) {
      const q = structuredClone(h.plan); fn(q); assert.throws(() => holoPlan(q, h), re);
    }
  }
  // 組み立て（ships.json から）でも、潜水艦の平面が組めて出力に形が入る
  const tmp = mkdtempSync(join(tmpdir(), 'eaf-plan-sub-'));
  try {
    cpSync(join(ROOT, 'profiles'), join(tmp, 'profiles'), { recursive: true });
    mkdirSync(join(tmp, 'node_modules'), { recursive: true });
    cpSync(join(ROOT, 'node_modules/three'), join(tmp, 'node_modules/three'), { recursive: true });
    const list = structuredClone(ships);
    list.find((x) => x.id === s.id).plan = p;
    writeFileSync(join(tmp, 'profiles/holo/ships.json'), JSON.stringify(list));
    const out = buildHolo(tmp, classIds);
    const g = JSON.parse(out.files.find((x) => x.path === out.index.classes[s.id].data).buf);
    assert.deepEqual(g.plan.fins, geo.plan.fins);
    assert.match(out.index.classes[s.id].plan.text, /写真 4 枚/);
    list.find((x) => x.id === s.id).plan.fins[0].span = -1;
    writeFileSync(join(tmp, 'profiles/holo/ships.json'), JSON.stringify(list));
    assert.throws(() => buildHolo(tmp, classIds), /RU-cls-955：平面（plan）：fins\[0\]\.span/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('画面の出典の行：平面の出典（衛星画像の提供元の表示）・写真の枚数・確度を出し、写真の頁へ link する。文字は esc を通す', () => {
  const { classes } = built().index;
  for (const id of plans) {
    const h = classes[id];
    const p = readJson(`profiles/plan/${id}.json`);
    const n = p.sources.filter((r) => r.kind === 'photo').length;
    assert.equal(h.plan.photos, n - p.checks.filter((c) => c.shape_from).length, id);
    assert.ok(h.plan.text.includes(PLAN_SAT_CREDIT), `${id}：衛星画像の提供元の表示が無い`);
    assert.ok(h.plan.text.includes(h.plan.photos ? `写真 ${h.plan.photos} 枚` : '重ねて確かめる写真が無く'), id);
    assert.equal(h.plan.text.includes('重ねて確かめた'), h.plan.photos > 0, `${id}：確かめの写真が無いのに「確かめた」と書いている`);
    assert.equal(h.plan.text.includes('確かめは不十分'), !!p.photo_shortage, id);
    assert.match(h.plan.text, /確度 [ABC](〜[ABC])?$/, id);
    for (const html of [holoHtml(id, h, 'X'), holoDialogHtml(h, 'X')]) {
      assert.ok(html.includes('class="holo-plan"'), id);
      assert.ok(html.includes('Esri, Maxar, Earthstar Geographics ほか World Imagery の提供元'), id);
      for (const r of p.sources.filter((x) => x.kind === 'photo')) assert.ok(html.includes(`href="${r.url.replaceAll('&', '&amp;')}"`), `${id}：写真 ${r.id} の link が無い`);
      const pj = readJson(`profiles/plan/${id}.json`);
      const lv = pj.blocks.some((b) => b.levels), read = lv || pj.blocks.some((b) => b.profile);
      // 段で組んだ艦級は、上部構造の高さと前後を写真から読んだこと・船体の断面と読めない幅が推定であることを言う（「一部の側面の形」とは言わない）
      if (lv) {
        // 確かめの写真が 0 枚の艦級は「確かめた」と言わず、確かめる写真がまだ無いと言う
        const nShape = pj.checks.filter((c) => c.shape_from).length;
        if (h.plan.photos === 0) {
          assert.ok(html.includes('衛星画像で測った平面に、写真から読んだ上部構造の形を合わせて組んだ推定です。形を読んだ写真のほかに、重ねて確かめる写真はまだありません'), id);
          assert.ok(!html.includes('重ねて確かめた'), id);
          assert.ok(h.plan.text.includes(`上部構造の形は写真 ${nShape} 枚（`) && h.plan.text.includes('確かめは不十分（写真での確かめはできていない）'), id);
        } else {
          assert.ok(html.includes('衛星画像で測った平面に、真横の写真から読んだ上部構造の高さと前後を合わせて組み、ほかの写真と重ねて確かめた推定です'), id);
          assert.ok(h.plan.text.includes(`上部構造の高さと前後は別の写真 ${nShape} 枚から読んだ`), id);
        }
        assert.ok(html.includes('船体の断面と水面下は型の既定の形で、衛星画像で読めない幅・舷の傾き・細部とともに推定'), id);
        assert.ok(!html.includes('一部の側面の形'), id);
        assert.equal(h.plan.text.includes('（衛星画像で読めない幅は推定）'), pj.blocks.some((b) => b.src.includes('EST')), id);
      } else {
        assert.ok(html.includes(read ? '衛星画像で測った平面と幅に、写真から読んだ一部の側面の形を足して組み、写真と重ねて確かめた推定です' : '衛星画像で測った平面と幅で組んで写真と重ねて確かめた推定です'), id);
        assert.ok(html.includes('舷や上部構造の側面の傾き・断面・細部は推定'), id);
        assert.equal(h.plan.text.includes('側面の一部の形は別の写真'), read, id);
      }
      assert.ok(!/写真で(測|決め)/.test(html), `${id}：写真は確かめに使っただけ`);
    }
    // 出典と作り方は畳んであるので、高さの見込みは平面の出典の行に依らない
    assert.equal(holoEstimate(h, EST.holo.narrow), holoEstimate({ ...h, plan: undefined }, EST.holo.narrow), id);
  }
  // 平面の無い艦級は行を出さない
  // 例は平面の無い艦級から選ぶ（艦級に平面を足しても試験を書き換えない）
  const noneId = ships.map((s) => s.id).sort().find((id) => !plans.includes(id));
  const none = classes[noneId];
  assert.equal(holoPlanHtml(none), '', noneId);
  assert.ok(!holoHtml(noneId, none, 'X').includes('holo-plan'), noneId);
  // 崩れた行：外の URL でない link は捨て、文字は esc を通す
  const evil = { ...classes['CN-cls-055'], plan: { text: '<img src=x onerror=alert(1)>', links: [['写真1', 'javascript:alert(1)'], ['写真2', 'https://example.com/a?b=1&c=2']] } };
  const html = holoPlanHtml(evil);
  assert.ok(!html.includes('<img') && html.includes('&lt;img'));
  assert.ok(!html.includes('javascript:'));
  assert.ok(html.includes('href="https://example.com/a?b=1&amp;c=2"'));
});

// ---- 船体の型（hull.form）・舷の折れ（knuckle）・上部構造の段（levels）----

test('船体の型や段を書かない平面の艦級：形の座標（digest）が、船体の曲面と段を入れる前の組み立てと同じ', () => {
  // test/fixtures/holo-plan-digest.json は、船体の型・段を入れる前の holo-geom.js（PR #40 の main）で組んだ形
  const fx = readJson('test/fixtures/holo-plan-digest.json');
  // 前の作りの写し（003 型・ひゅうが型）は、凍らせた見本（test/fixtures/holo-coarse-digest.json。精密にする前の holo-plan-digest.json の行）と必ず比べる。
  // 実物を精密にすると holo-plan-digest.json のその艦級の行は精密の形に書き換わるので、前の作りの見張りは写しが受け持つ
  const cfx = readJson('test/fixtures/holo-coarse-digest.json');
  assert.deepEqual(Object.keys(cfx).sort(), ['CN-cls-003', 'JP-cls-hyuga']);
  for (const [id, f] of Object.entries(cfx)) {
    const geo = holoGeometry(coarse(id));
    assert.equal(createHash('sha256').update(JSON.stringify(geo)).digest('hex').slice(0, 16), f.input, `${id}：写しの入力が見本と違う`);
    assert.deepEqual(holoDigest(buildShape(THREE(), geo)), { tris: f.tris, segs: f.segs, digest: f.digest }, `${id}（写し）`);
  }
  // 実物のうち、まだ前の作りの艦級も比べる（精密にした艦級・平面を測り直した艦級は比べない。全部が精密になれば 0 でよい）
  for (const id of plans) {
    const p = ship(id).plan;
    if (p.hull.form || (p.blocks ?? []).some((b) => b.levels)) continue;
    const geo = holoGeometry(ship(id)), f = fx[id];
    if (!f || f.input !== createHash('sha256').update(JSON.stringify(geo)).digest('hex').slice(0, 16)) continue; // 平面を測り直した艦級は比べない
    assert.deepEqual(holoDigest(buildShape(THREE(), geo)), { tris: f.tris, segs: f.segs, digest: f.digest }, id);
  }
});

test('船体の型（hull.form）と舷の折れ：一番広い所は折れの高さで平面の縁のとおり、水線と甲板の縁はそれより狭い。艦首は上ほど前へ出て、水線の近くは細い', () => {
  const T = THREE();
  const s = ship('CN-cls-055'), geo = holoGeometry(s);
  assert.equal(geo.plan.hull.form, 'destroyer');
  // 船体だけを見る（上部構造・部品を外す）
  const bare = { ...geo, parts: undefined, fit: undefined, plan: { ...geo.plan, blocks: [] } };
  const b = buildShape(T, bare), PX = (x) => b.xa + (x * (b.xb - b.xa)) / geo.plan.length_m;
  const half = (x, y) => { const [lo, hi] = zAt(b, PX(x), y); return hi === -Infinity ? null : (hi - lo) / 2; };
  // 中央（艦尾から 80 m）：折れ（5.3 m）のすぐ下で平面の半幅 10.2 m、水線の近くと甲板の縁の近くは狭い、水面下はさらに狭く、喫水より下に面は無い
  const kn = half(80, 5.2), wl = half(80, 0.3), dk = half(80, b.deck[Math.round((80 / geo.plan.length_m) * (b.deck.length - 1))] - 0.15);
  assert.ok(Math.abs(kn - 10.2) < 0.15, `折れの高さの半幅 ${kn}`);
  assert.ok(wl < kn - 0.4 && wl > kn - 2, `水線の半幅 ${wl}（折れ ${kn}）`);
  if (dk !== null) assert.ok(dk <= kn + 1e-6, `甲板の縁 ${dk} が折れ ${kn} より広い`);
  assert.ok(half(80, -s.T * 0.8) < wl - 0.5, '水面下が水線より狭くない');
  assert.equal(half(80, -s.T - 0.5), null, '喫水より下に面がある');
  // 艦首：水線の前の端（169.6 m）より前では、低い所に面が無く、甲板の近くには面がある（艦首の反り）
  assert.equal(half(175, 1.0), null, '艦首の先の低い所に面がある（層の前の端が側面図の艦首の線になっていない）');
  assert.ok(half(175, 7.6) > 0.2, '艦首の先の甲板の近くに面が無い');
  // 艦首寄り（160 m）：水線の近くは、折れの高さの 6 割より細い（艦首の舷の開き）
  assert.ok(half(160, 0.4) < half(160, 5.5) * 0.6, `艦首寄りの水線 ${half(160, 0.4)}・折れ ${half(160, 5.5)}`);
  // 左右対称
  { const [lo, hi] = zAt(b, PX(120), 3); assert.ok(Math.abs(lo + hi) < 1e-6); }
  // 型と折れを外すと形が変わる（上の確かめが型の組み立てを見ている）
  const { form, knuckle, ...hull0 } = geo.plan.hull;
  const flat = buildShape(T, { ...bare, plan: { ...bare.plan, hull: hull0 } });
  assert.notEqual(holoDigest(flat).digest, holoDigest(b).digest);
  // 上部構造を込めた形の三角形は上限まで（部品込みの形は test/holo-parts.test.mjs の配置の試験が見る）
  assert.ok(holoDigest(buildShape(T, geo)).tris <= 60000);
});

test('船体の型の表（HULL_FORMS）：どの型も同じ鍵を持ち、表は艦尾（0）から艦首（1）へ並び、値が組み立ての受け付ける範囲にある', () => {
  const keys = Object.keys(HULL_FORMS.destroyer).sort();
  assert.deepEqual(Object.keys(HULL_FORMS).sort(), ['amphib', 'auxiliary', 'carrier', 'craft', 'destroyer', 'frigate']);
  const bad = (F) => {
    if (JSON.stringify(Object.keys(F).sort()) !== JSON.stringify(keys)) return '鍵';
    if (!(F.up.length >= 3 && F.up[0] === 1 && F.up.at(-1) === 0 && F.up.every((v, i) => i === 0 || v < F.up[i - 1]))) return 'up';
    if (!(F.down.length >= 2 && F.down.at(-1) === 1 && F.down[0] > 0 && F.down.every((v, i) => i === 0 || v > F.down[i - 1]))) return 'down';
    for (const [k, lo, hi] of [['flare', 0, 60], ['bow', 1, 3], ['n', 1, 8], ['tumble', 0, 1]]) {
      const t = F[k];
      if (!(Array.isArray(t) && t.length >= 2 && t[0][0] === 0 && t.at(-1)[0] === 1)) return `${k} の両端`;
      if (!t.every(([x, v], i) => (i === 0 || x > t[i - 1][0]) && v >= lo && v <= hi)) return `${k} の値`;
    }
    // flare_mid は表の 0.4 の位置の角（README の表の「約 N°」と plan の flare_deg の基準）。艦首はその 2 倍以上に開き、断面も反る
    const at = (t, u) => { for (let i = 1; i < t.length; i++) if (u <= t[i][0]) return t[i - 1][1] + ((t[i][1] - t[i - 1][1]) * (u - t[i - 1][0])) / (t[i][0] - t[i - 1][0]); return t.at(-1)[1]; };
    if (!(F.flare_mid > 0 && F.flare_mid <= 16 && Math.abs(at(F.flare, 0.4) - F.flare_mid) < 0.01)) return 'flare_mid';
    if (!(F.flare.at(-1)[1] >= 2 * F.flare_mid && F.flare.at(-1)[1] >= 20 && F.bow.at(-1)[1] >= 1.5 && F.bow[0][1] === 1)) return '艦首の開き';
    if (!(hullFlareMax(F) >= F.flare_mid && (hullFlareMax(F) * Math.max(...F.flare.map((q) => q[1]))) / F.flare_mid <= 60)) return 'flare_deg の上限';
    if (!(F.run > 0 && F.entry > 0 && F.run + F.entry < 0.6)) return 'run・entry';
    return null;
  };
  for (const [name, F] of Object.entries(HULL_FORMS)) assert.equal(bad(F), null, name);
  // 確かめそのものが崩れた表を弾く
  const D = HULL_FORMS.destroyer, br = (f) => { const F = structuredClone(D); f(F); return bad(F); };
  assert.equal(br((F) => { delete F.run; }), '鍵');
  assert.equal(br((F) => { F.up = [1, 0.5, 0.6, 0]; }), 'up');
  assert.equal(br((F) => { F.down = [0.5, 0.9]; }), 'down');
  assert.equal(br((F) => { F.flare[0][0] = 0.1; }), 'flare の両端');
  assert.equal(br((F) => { F.flare[2][1] = 61; }), 'flare の値');
  assert.equal(br((F) => { F.n[1][1] = 0.9; }), 'n の値');
  assert.equal(br((F) => { F.bow[2][0] = F.bow[1][0]; }), 'bow の値');
  assert.equal(br((F) => { F.flare_mid = 0; }), 'flare_mid');
  assert.equal(br((F) => { F.flare_mid = 9; }), 'flare_mid');
  assert.equal(br((F) => { F.flare.at(-1)[1] = 15; }), '艦首の開き');
  assert.equal(br((F) => { for (const q of F.bow) q[1] = 1; }), '艦首の開き');
  assert.deepEqual(Object.fromEntries(Object.entries(HULL_FORMS).map(([k, F]) => [k, hullFlareMax(F)])), { destroyer: 16, frigate: 16, carrier: 6, amphib: 6.9, auxiliary: 6.9, craft: 16 });
  assert.equal(br((F) => { F.run = 0.5; }), 'run・entry');
});

test('船体の型ごとの形：同じ平面でも型で断面が変わる（舷の立ち方・水面下の箱形の度合い）。どの型でも水線は甲板の縁より広くならず、左右対称で、喫水より下に面が無い', () => {
  const T = THREE();
  const s = ship('CN-cls-055'), geo = holoGeometry(s);
  const { knuckle, flare_deg, wl: _wl, ...hull0 } = geo.plan.hull; // 折れ・舷の傾きの指定・水線の平面を外し、型の既定の傾きで組む
  const X = 80, T8 = s.T * 0.8;
  const r = {};
  for (const form of Object.keys(HULL_FORMS)) {
    const b = buildShape(T, { ...geo, parts: undefined, fit: undefined, plan: { ...geo.plan, blocks: [], hull: { ...hull0, form } } });
    const PX = (x) => b.xa + (x * (b.xb - b.xa)) / geo.plan.length_m;
    const cut = (x, y) => zAt(b, PX(x), y), half = (x, y) => { const [lo, hi] = cut(x, y); return hi === -Infinity ? null : (hi - lo) / 2; };
    const deckY = b.deck[Math.round((X / geo.plan.length_m) * (b.deck.length - 1))];
    const dk = half(X, deckY - 0.15), wl = half(X, 0.3), lowv = half(X, -T8);
    assert.ok(dk !== null && Math.abs(dk - 10.2) < 0.3, `${form}：甲板の縁の半幅 ${dk}（平面は 10.2）`);
    assert.ok(wl !== null && wl <= dk + 1e-6 && wl > dk * 0.6, `${form}：水線の半幅 ${wl}（甲板 ${dk}）`);
    assert.ok(lowv !== null && lowv < wl, `${form}：水面下 ${lowv} が水線 ${wl} より狭くない`);
    assert.equal(half(X, -s.T - 0.5), null, `${form}：喫水より下に面がある`);
    for (const x of [20, 80, 140]) { const [lo, hi] = cut(x, 2); assert.ok(Math.abs(lo + hi) < 1e-6, `${form}：${x} m で左右が違う`); }
    // 艦首寄り（160 m）は水線の近くが甲板の近くより細い（どの型も艦首は開く）
    assert.ok(half(160, 0.4) < half(160, deckY - 0.3) * 0.8, `${form}：艦首寄りで舷が開いていない`);
    const pos = []; b.G.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position) pos.push(...o.geometry.attributes.position.array); });
    assert.ok(pos.length > 0 && pos.every(Number.isFinite), `${form}：面の座標に数でない値`);
    r[form] = { gap: dk - wl, box: lowv / wl, digest: holoDigest(b).digest };
  }
  assert.equal(new Set(Object.values(r).map((v) => v.digest)).size, Object.keys(HULL_FORMS).length, '形の同じ型がある');
  // 中央の舷の立ち方（甲板の縁と水線の半幅の差）：小型艇 ＞ 駆逐艦 ＞ フリゲート ＞ 空母・揚陸艦・補助艦
  assert.ok(r.craft.gap > r.destroyer.gap + 0.2 && r.destroyer.gap > r.frigate.gap + 0.05, JSON.stringify(r));
  for (const f of ['carrier', 'amphib', 'auxiliary']) assert.ok(r[f].gap < r.frigate.gap - 0.2 && r[f].gap < 0.6, `${f}：舷が立っていない（${r[f].gap}）`);
  // 水面下の箱形の度合い（喫水の 8 割の深さの半幅 ÷ 水線の半幅）：補助艦・揚陸艦・空母 ＞ 駆逐艦・フリゲート ＞ 小型艇
  for (const f of ['carrier', 'amphib', 'auxiliary']) assert.ok(r[f].box > Math.max(r.destroyer.box, r.frigate.box) + 0.08, `${f}：箱形でない（${r[f].box}）`);
  assert.ok(r.craft.box < Math.min(r.destroyer.box, r.frigate.box) - 0.08, `小型艇が V 字でない（${r.craft.box}）`);
});

test('上部構造の段（levels）：高さごとの平面を直線で結ぶ。段の前後の範囲が違えば前後の面が傾き、囲みの中に自動の柱を作らない', () => {
  const T = THREE();
  const s = ship('CN-cls-055'), geo = holoGeometry(s);
  const blk = { name: '試験の段', x: [60, 80], levels: [{ y: 8, half: [[60, 6], [80, 6]] }, { y: 14, half: [[64, 3], [78, 3]] }] };
  const g = { ...geo, parts: undefined, fit: undefined, plan: { ...geo.plan, blocks: [blk] } };
  const b = buildShape(T, g), PX = (x) => b.xa + (x * (b.xb - b.xa)) / geo.plan.length_m;
  const near = (v, w, e, m) => assert.ok(Math.abs(v - w) <= e, `${m}：${v}（見込み ${w}）`);
  // 幅は段の間で直線（8 m で ±6、11 m で ±4.5、14 m で ±3）
  near(zAt(b, PX(70), 8.2)[1], 5.9, 0.05, '下の段のすぐ上の右舷');
  near(zAt(b, PX(70), 11)[1], 4.5, 0.05, '真ん中の右舷');
  near(zAt(b, PX(70), 11)[0], -4.5, 0.05, '真ん中の左舷');
  near(zAt(b, PX(70), 13.8)[1], 3.1, 0.05, '上の段のすぐ下の右舷');
  // 後ろの面は前へ傾く：艦尾から 61 m は、低い所（8.5 m）にブロックがあり、高い所（13 m）には無い
  assert.ok(zAt(b, PX(61), 8.5)[1] > 5, '下の段の後ろの端の近くに面が無い');
  assert.equal(zAt(b, PX(61), 13)[0], Infinity, '傾いた後ろの面の外に面がある');
  // 一番上の段より上には何も無い（側面図の柱も作らない）
  assert.deepEqual(b.auto.filter((a) => a.rb > PX(60) + 0.3 && a.ra < PX(80) - 0.3 && a.y1 > 8.3 && a.y0 < 13.7), [], '段の囲みの中に自動の柱がある');
  // 左右に寄せた段（port・stbd）も書ける
  const off = { ...blk, levels: [{ y: 8, port: [[60, 1], [80, 1]], stbd: [[60, 7], [80, 7]] }, { y: 14, port: [[60, 2], [80, 2]], stbd: [[60, 6], [80, 6]] }] };
  const bo = buildShape(T, { ...g, plan: { ...g.plan, blocks: [off] } });
  near(zAt(bo, PX(70), 11)[0], 1.5, 0.05, '右舷寄せの段の左舷の面'); near(zAt(bo, PX(70), 11)[1], 6.5, 0.05, '右舷寄せの段の右舷の面');
  // 3 段：真ん中の段で折れる（8 m ±6 → 11 m ±2 → 14 m ±5）。上の段を捨てたり、段を飛ばして結んだりしない
  const three = { name: '試験の 3 段', x: [60, 80], levels: [{ y: 8, half: [[60, 6], [80, 6]] }, { y: 11, half: [[60, 2], [80, 2]] }, { y: 14, half: [[60, 5], [80, 5]] }] };
  const b3 = buildShape(T, { ...g, plan: { ...g.plan, blocks: [three] } });
  near(zAt(b3, PX(70), 10.9)[1], 2.13, 0.06, '3 段の真ん中の段のすぐ下'); near(zAt(b3, PX(70), 12.5)[1], 3.5, 0.06, '3 段の上の帯の真ん中'); near(zAt(b3, PX(70), 13.9)[1], 4.95, 0.06, '3 段の一番上のすぐ下');
  // 前後の端にも壁がある：艦尾から 60 m と 80 m の面（頂点の x が全部その端にある三角）が、段の幅いっぱいに張ってある
  const endWall = (bb, x) => { let zmax = 0; bb.G.traverse((o) => { if (!o.userData.planLevels) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) if ([0, 1, 2].every((k) => Math.abs(p.getX(i + k) - x) < 1e-3)) for (let k = 0; k < 3; k++) zmax = Math.max(zmax, Math.abs(p.getZ(i + k))); }); return zmax; };
  near(endWall(b3, PX(60)), 6, 0.01, '後ろの端の壁'); near(endWall(b3, PX(80)), 6, 0.01, '前の端の壁');
  // 055 の平面は全部のブロックを段で書いてあり、どの段も組める
  let n = 0; buildShape(T, geo).G.traverse((o) => { if (o.userData.planLevels) n++; });
  assert.equal(n, geo.plan.blocks.length);
  assert.ok(n >= 10);
});

test('崩れた船体の型・舷の折れ・段・輪郭のずれは組み立てで止め、形の hash はこれらの値で変わる', () => {
  const s = coarse('JP-cls-hyuga');
  const P = s.plan;
  const h055 = planShapeHash(ship('CN-cls-055').plan, ship('CN-cls-055').outline);
  const bad = (f, re) => { const p = structuredClone(P); f(p); assert.throws(() => holoPlan(p, s), re); };
  bad((p) => { p.hull.form = 'battleship'; }, /船体の型（destroyer.*）に無い/);
  bad((p) => { p.hull.knuckle = { y: 5, in_deg: 8 }; }, /hull\.form（船体の型）と書く/);
  bad((p) => { p.hull.form = 'destroyer'; p.hull.knuckle = { y: 5, in_deg: 40 }; }, /in_deg（40）が 0〜30 の外/);
  bad((p) => { p.hull.form = 'destroyer'; p.hull.knuckle = { y: [[10, 5], [5, 5]], in_deg: 5 }; }, /表でない/);
  bad((p) => { p.hull.form = 'destroyer'; p.hull.knuckle = { y: 5, in_deg: 5, z: 1 }; }, /hull\.knuckle に未知の鍵 z/);
  // ブロックを段に書き換える
  const lv = (f) => (p) => { const b = p.blocks[0]; const [x0, x1] = b.x; for (const k of ['half', 'center', 'port', 'stbd', 'y', 'slope_deg', 'profile', 'profile_dx']) delete b[k]; b.levels = [{ y: 20, port: [[x0, 4], [x1, 4]], stbd: [[x0, 16], [x1, 16]] }, { y: 26, port: [[x0, 5], [x1, 5]], stbd: [[x0, 15], [x1, 15]] }]; f(b, x0, x1); };
  // 段に書き換えただけの平面は、段の確かめを通り、形が変わったので測り直しを求める所で止まる（下の崩れは段の確かめで止まる）
  bad(lv(() => {}), /今の形で測ったものでない/);
  bad(lv((b) => { b.levels.pop(); }), /2〜12 段の並びでない/);
  bad(lv((b) => { b.levels[1].y = 20; }), /下の段（20）より高くない/);
  bad(lv((b) => { b.slope_deg = 5; }), /levels と slope_deg は併せて使わない/);
  bad(lv((b) => { b.half = [[b.x[0], 3], [b.x[1], 3]]; }), /levels と half は併せて使わない/);
  bad(lv((b) => { b.levels[0].tilt = 1; }), /levels\[0\] に未知の鍵 tilt/);
  bad(lv((b, x0, x1) => { b.levels[1].port[0][0] = x0 - 5; b.levels[1].stbd[0][0] = x0 - 5; }), /ブロックの x の範囲 .* の外/);
  bad(lv((b, x0, x1) => { b.x = [x0, x1 + 3]; }), /段の前後の範囲（.*）と合わない/);
  bad(lv((b) => { for (const q of b.levels[0].stbd) q[1] = 60; }), /船体の幅 .* の外に出る/);
  bad((p) => { p.checks[0].contour_m = -1; }, /輪郭のずれ、m）が 0〜50 の数でない/);
  bad((p) => { p.checks[0].old_contour_m = 60; }, /輪郭のずれ、m）が 0〜50 の数でない/);
  bad((p) => { p.hull.form = 'destroyer'; p.hull.knuckle = { y: 0, in_deg: 5 }; }, /hull\.knuckle\.y が高さ/);
  bad((p) => { p.hull.form = 'destroyer'; p.hull.knuckle = { y: 80, in_deg: 5 }; }, /hull\.knuckle\.y が高さ/);
  bad((p) => { p.hull.form = 'destroyer'; p.hull.flare_deg = 20; }, /destroyer と書くときの 0〜16 の外/);
  // 舷の立つ型は、艦首の角が 60° に届く手前まで（空母は 6°。6 は通り、6.1 は止まる）
  bad((p) => { p.hull.form = 'carrier'; p.hull.flare_deg = 6.1; }, /carrier と書くときの 0〜6 の外/);
  { const p = structuredClone(P); p.hull.form = 'carrier'; p.hull.flare_deg = 6; let m = ''; try { holoPlan(p, s); } catch (e) { m = e.message; } assert.doesNotMatch(m, /と書くときの/); }
  bad(lv((b) => { b.levels[1].y = 250; }), /levels\[1\]\.y が 0〜200 の高さでない/);
  bad(lv((b, x0) => { b.levels[1].port = [[x0, 5], [x0 + 0.01, 5]]; b.levels[1].stbd = [[x0, 15], [x0 + 0.01, 15]]; }), /前後の長さが無い/);
  // 潜水艦に船体の型は書けない（艇体の半幅だけの平面にして潜水艦として読ませる）
  { const p = structuredClone(P); p.hull = { ...p.hull, deck: { half: [[0, 5], [p.length_m, 5]] }, form: 'destroyer' }; delete p.hull.wl; delete p.hull.flare_deg; p.decks = []; assert.throws(() => holoPlan(p, { ...s, sub: true }), /潜水艦の hull に form は使わない/); }
  // 段の出典に挙げた写真は、形を読んだ印（shape_from）が要る
  { const s5 = ship('CN-cls-055'), p = structuredClone(s5.plan); assert.doesNotThrow(() => holoPlan(structuredClone(p), s5)); const c = p.checks.find((q) => q.shape_from); delete c.shape_from; assert.throws(() => holoPlan(p, s5), new RegExp(`段）の出典の写真 ${c.photo} に shape_from が無い`)); }
  // 型の表の値を直すと、型を書いた艦級の形の hash が変わる（書かない艦級は変わらない）
  { const f = HULL_FORMS.destroyer.flare, keep = f[1][1], hy = coarse('JP-cls-hyuga'), hh = planShapeHash(hy.plan, hy.outline);
    try { f[1][1] = keep + 1; assert.notEqual(planShapeHash(ship('CN-cls-055').plan, ship('CN-cls-055').outline), h055); assert.equal(planShapeHash(hy.plan, hy.outline), hh); } finally { f[1][1] = keep; } }
  // 形の hash：型・折れ・段の値で変わる
  const h = (f) => { const p = structuredClone(ship('CN-cls-055').plan); f(p); return planShapeHash(p, ship('CN-cls-055').outline); };
  const h0 = h(() => {});
  assert.notEqual(h((p) => { delete p.hull.form; delete p.hull.knuckle; }), h0);
  assert.notEqual(h((p) => { p.hull.knuckle.in_deg = 9; }), h0);
  assert.notEqual(h((p) => { p.blocks[0].levels[1].y += 0.1; }), h0);
  assert.equal(h((p) => { p.blocks[0].note = '別の注'; }), h0);
});

test('精密にした艦級（平面に船体の型か段を書いた艦級）：面と線の座標が、写真で測ったときの形と同じ（型の表・段の結び方・壁の無い線の扱いを変えたら測り直す）', () => {
  // test/fixtures/holo-plan-digest.json の精密にした艦級の行は、checks の数を測ったときの船体と上部構造の形（部品は含まない）。
  // 入力（平面）を直したら測り直して見本を書き直す（node profiles/tools/holo_digest.mjs <艦級> --write）。入力が同じで形だけ変わったら、組み立てを変えたということ
  const fx = readJson('test/fixtures/holo-plan-digest.json');
  const ids = plans.filter((id) => planDetailed(ship(id).plan));
  assert.ok(ids.includes('CN-cls-055'), '055 型が精密にした艦級に入っていない');
  assert.equal(planDetailed(coarse('CN-cls-052D').plan), false);
  assert.equal(planDetailed(undefined), false);
  for (const id of ids) {
    const f = fx[id];
    assert.ok(f, `${id}：形の見本が無い（node profiles/tools/holo_digest.mjs ${id} --write）`);
    const geo = holoGeometry(ship(id));
    assert.equal(createHash('sha256').update(JSON.stringify(geo)).digest('hex').slice(0, 16), f.input, `${id} の入力が見本と違う（測り直して node profiles/tools/holo_digest.mjs ${id} --write）`);
    assert.deepEqual(holoDigest(buildShape(THREE(), geo)), { tris: f.tris, segs: f.segs, digest: f.digest }, id);
  }
});

test('精密にした艦級：確かめの点（checks の keypoints）が形の面から 0.5 m を超えて離れたら止める。前の作りの艦級は見ない', () => {
  const T = THREE();
  const s = ship('CN-cls-055'), geo = holoGeometry(s);
  const ok = holoPlanBuild(T, geo, s.plan, s.id);
  assert.equal(ok.points, s.plan.checks.reduce((n, c) => n + c.keypoints.length, 0));
  assert.ok(ok.points >= 30 && ok.max <= PLAN_POINT_TOL, JSON.stringify(ok));
  // 離れの値：屋根の真上 2 m の点は 2 m（艦橋の窓の階の屋根 18.3 m・格納庫の屋根 10.7 m）、屋根の上の点は 0、舷の外の水線の点は舷までの距離
  const probe = (at, g = geo) => planPointGaps(T, g, { ...s.plan, checks: [{ photo: 'X', keypoints: [{ what: '試し', at, px: [0, 0] }] }] })[0].gap;
  assert.ok(Math.abs(probe([110, 20.3, 6]) - 2) < 0.01, `窓の階の屋根の上 2 m：${probe([110, 20.3, 6])}`);
  assert.ok(Math.abs(probe([45, 12.7, 8]) - 2) < 0.01, `格納庫の屋根の上 2 m：${probe([45, 12.7, 8])}`);
  assert.ok(probe([110, 18.3, 6]) < 0.01 && probe([45, 10.7, 8]) < 0.01);
  assert.ok(probe([60, 0, 14]) > 3.5 && probe([60, 0, 14]) < 5, `舷の外：${probe([60, 0, 14])}`);
  // 配置のある形で測っても、部品そのものは面に数えない（近接防御の機関砲の胴の中の点は、台の屋根 10.2 m から 3.3 m 離れたまま）
  const d55 = JSON.parse(buildHolo(ROOT, classIds).files.find((f) => /\/CN-cls-055\./.test(f.path)).buf.toString('utf8'));
  assert.ok(d55.fit && d55.parts);
  assert.ok(Math.abs(probe([124.2, 13.5, 0]) - 3.3) < 0.05 && Math.abs(probe([124.2, 13.5, 0], d55) - 3.3) < 0.05, `${probe([124.2, 13.5, 0])}・${probe([124.2, 13.5, 0], d55)}`);
  // 一番高い点を 1.5 m 上げる・舷の点を外へ 1.5 m 出す → 止まる（写真と点の名前を言う）
  const top = s.plan.checks[0].keypoints.map((k, i) => [k.at[1], i]).sort((p, q) => q[0] - p[0])[0][1];
  const side = s.plan.checks[0].keypoints.findIndex((k) => k.at[2] !== 0);
  assert.ok(side >= 0);
  for (const f of [(k) => { k[top].at[1] += 1.5; }, (k) => { k[side].at[2] += Math.sign(k[side].at[2]) * 1.5; }]) {
    const p = structuredClone(s.plan); f(p.checks[0].keypoints);
    assert.throws(() => holoPlanBuild(T, geo, p, s.id), new RegExp(`CN-cls-055：平面（plan）：確かめの点「.+」（写真 ${p.checks[0].photo}）が形の面から 1\\.\\d\\d m 離れている`));
  }
  // 幅は 0.5 m：屋根の真上 0.45 m の点は通り、0.55 m の点は止まる。道具（holo_fit.py）の知らせも同じ値
  assert.equal(PLAN_POINT_TOL, 0.5); assert.equal(PLAN_PROFILE_TOL, 0.3);
  const one = (at, over = {}) => ({ ...s.plan, ...over, checks: [{ photo: 'X', keypoints: [{ what: '試し', at, px: [0, 0] }] }] });
  assert.ok(Math.abs(holoPlanBuild(T, geo, one([110, 18.75, 6]), s.id).max - 0.45) < 0.005);
  assert.throws(() => holoPlanBuild(T, geo, one([110, 18.85, 6]), s.id), /形の面から 0\.55 m 離れている（0\.5 m まで/);
  { const py = readFileSync(join(ROOT, 'profiles/tools/holo_fit.py'), 'utf8');
    assert.equal(Number(/^POINT_TOL = ([\d.]+)$/m.exec(py)[1]), PLAN_POINT_TOL); assert.equal(Number(/^PROFILE_TOL = ([\d.]+)$/m.exec(py)[1]), PLAN_PROFILE_TOL); }
  // 前後：点の x は艦尾からの m（length_m）で、立体の長さ（側面図の長さ）へ比で写す。055 は 179.5 m と 180 m で違うので、艦首の先の 2 m 前の点は、比で写すと 2 m、そのまま足すと 0.5 m ずれる
  const b0 = buildShape(T, geo);
  assert.ok(Math.abs((b0.xb - b0.xa) - s.plan.length_m) > 0.3, '055 の立体の長さと length_m が同じ（この試しが効かない）');
  const bowTip = s.plan.checks[0].keypoints.find((k) => k.what === '艦首の先').at;
  assert.ok(probe(bowTip) < 0.1, `艦首の先：${probe(bowTip)}`);
  assert.ok(Math.abs(probe([bowTip[0] + 2, bowTip[1], 0]) - 2) < 0.1, `艦首の先の 2 m 前：${probe([bowTip[0] + 2, bowTip[1], 0])}`);
  // 高さ：側面図の点は y_scale を掛け、profile（写真から読んだ側面の形）の中か縁から 0.3 m までの点には掛けない（holo_fit.py の kp_y と同じ決まり）
  const g1 = (at, over) => planPointGaps(T, geo, one(at, over))[0].gap;
  assert.ok(Math.abs(g1([110, 20, 6], { y_scale: { v: 1.1 } }) - (22 - 18.3)) < 0.01);
  assert.ok(Math.abs(g1([110, 20, 6], { y_scale: 1.1 }) - (22 - 18.3)) < 0.01);
  const prof = { y_scale: { v: 1.1 }, blocks: [...s.plan.blocks, { name: '試しの形', profile: [[105, 19], [115, 19], [115, 21], [105, 21]] }] };
  assert.ok(Math.abs(g1([110, 20, 6], prof) - 1.7) < 0.01, 'profile の中の点に倍率を掛けている');
  assert.ok(Math.abs(g1([110, 21.25, 6], prof) - 2.95) < 0.01, 'profile の縁から 0.25 m の点に倍率を掛けている');
  assert.ok(Math.abs(g1([110, 21.35, 6], prof) - (21.35 * 1.1 - 18.3)) < 0.01, 'profile の縁から 0.35 m の点に倍率を掛けていない');
  // 段（levels）のブロックの範囲（x の範囲と段の高さの範囲、外 0.3 m まで）の中の点も、実際の高さとして倍率を掛けない
  const lvb = { y_scale: { v: 1.1 }, blocks: [...s.plan.blocks, { name: '試しの段', x: [105, 115], levels: [{ y: 19, half: [[105, 1], [115, 1]] }, { y: 21, half: [[105, 1], [115, 1]] }] }] };
  assert.ok(Math.abs(g1([110, 20, 6], lvb) - 1.7) < 0.01, '段のブロックの範囲の中の点に倍率を掛けている');
  assert.ok(Math.abs(g1([110, 21.25, 6], lvb) - 2.95) < 0.01, '段の高さの範囲の外 0.25 m の点に倍率を掛けている');
  assert.ok(Math.abs(g1([110, 21.35, 6], lvb) - (21.35 * 1.1 - 18.3)) < 0.01, '段の高さの範囲の外 0.35 m の点に倍率を掛けていない');
  assert.ok(Math.abs(g1([115.35, 20, 6], lvb) - g1([115.35, 20, 6], { y_scale: { v: 1.1 } })) < 1e-9, '段の x の範囲の外 0.35 m の点に倍率を掛けていない');
  // 舷の外に置く大きさの物差しの車は、面に数えない（車の中の点は、舷まで離れたまま）
  assert.ok(Math.abs(b0.carPos.z - probe([s.plan.length_m / 2, 0.7, b0.carPos.z]) - 10.2) < 1.5 && probe([s.plan.length_m / 2, 0.7, b0.carPos.z]) > 6, `車の中の点：${probe([s.plan.length_m / 2, 0.7, b0.carPos.z])}（車の z ${b0.carPos.z}）`);
  // 精密の見分け：型だけ・段だけでも精密
  { const p = structuredClone(s.plan); delete p.hull.form; delete p.hull.knuckle; assert.equal(planDetailed(p), true, '段だけ'); for (const k of p.blocks) delete k.levels; assert.equal(planDetailed(p), false); p.hull.form = 'destroyer'; assert.equal(planDetailed(p), true, '型だけ'); }
  // 点と三角形の距離：面の真上・辺の外・頂点の外・つぶれた三角形（一直線・1 点）
  { const A = [0, 0, 0], B = [4, 0, 0], C = [0, 3, 0], d = (p, a = A, b = B, c = C) => Math.sqrt(triDist2(p, a, b, c));
    assert.ok(Math.abs(d([1, 1, 2]) - 2) < 1e-12); assert.ok(Math.abs(d([2, -3, 0]) - 3) < 1e-12); assert.ok(Math.abs(d([-3, -4, 0]) - 5) < 1e-12);
    assert.ok(Math.abs(d([4, 3, 0]) - 2.4) < 1e-12, '斜辺の外'); assert.ok(Math.abs(d([7, 0, 4]) - 5) < 1e-12); assert.ok(Math.abs(d([0, 6, 4]) - 5) < 1e-12);
    assert.ok(Math.abs(d([0.5, 1, 0], [0, 0, 0], [1, 0, 0], [2, 0, 0]) - 1) < 1e-12, '一直線'); assert.ok(Math.abs(d([3, 4, 0], A, A, A) - 5) < 1e-12, '1 点'); }
  // 前の作り（側面図の押し出し）の艦級は、離れた点があっても止めない（精密にするときに点も読み直す）
  const d = coarse('CN-cls-052D'), dg = holoGeometry(d);
  assert.ok(planPointGaps(T, dg, d.plan).some((g) => g.gap > PLAN_POINT_TOL));
  assert.deepEqual(holoPlanBuild(T, dg, d.plan, d.id), { points: 0, max: 0 });
  // 型か段を書けば見る
  assert.throws(() => holoPlanBuild(T, dg, { ...d.plan, hull: { ...d.plan.hull, form: 'destroyer' } }, d.id), /確かめの点/);
  // 公開の出力の組み立て（ships.json から）でも止まる
  const tmp = mkdtempSync(join(tmpdir(), 'eaf-plan-pt-'));
  try {
    cpSync(join(ROOT, 'profiles'), join(tmp, 'profiles'), { recursive: true });
    mkdirSync(join(tmp, 'node_modules'), { recursive: true });
    cpSync(join(ROOT, 'node_modules/three'), join(tmp, 'node_modules/three'), { recursive: true });
    const list = structuredClone(ships);
    list.find((x) => x.id === 'CN-cls-055').plan.checks[0].keypoints[top].at[1] += 1.5;
    writeFileSync(join(tmp, 'profiles/holo/ships.json'), JSON.stringify(list));
    assert.throws(() => buildHolo(tmp, classIds), /CN-cls-055：平面（plan）：確かめの点/);
    // 画面と同じ形（部品込み）で測る：主砲の胴の囲みでは側面図の柱を作らないので、柱の上 0.3 m の点は、部品なしの形なら 0.30 m（通る）、部品込みなら 0.57 m（止まる）
    assert.ok(Math.abs(probe([149.6, 8.3, 0]) - 0.3) < 0.02 && Math.abs(probe([149.6, 8.3, 0], d55) - 0.57) < 0.02, `${probe([149.6, 8.3, 0])}・${probe([149.6, 8.3, 0], d55)}`);
    const l2 = structuredClone(ships);
    l2.find((x) => x.id === 'CN-cls-055').plan.checks[0].keypoints[top].at = [149.6, 8.3, 0];
    writeFileSync(join(tmp, 'profiles/holo/ships.json'), JSON.stringify(l2));
    assert.throws(() => buildHolo(tmp, classIds), /CN-cls-055：平面（plan）：確かめの点「.+」（写真 .+）が形の面から 0\.5[5-9] m 離れている/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('道具（holo_export.mjs）：HOLO_PARTS=0 は部品を置かずに書き出し、既定は画面と同じ部品込み。置いた部品 1 つずつの形と、確かめの点の離れも書き出す', () => {
  const dir = mkdtempSync(join(tmpdir(), 'holo-export-'));
  try {
    const run = (env) => { const out = join(dir, 'o.json'); execFileSync('node', [join(ROOT, 'profiles/tools/holo_export.mjs'), 'CN-cls-055', 'new', out], { cwd: ROOT, env: { ...process.env, ...env }, stdio: 'pipe' }); return JSON.parse(readFileSync(out, 'utf8')); };
    const w = run({ HOLO_PARTS: '1' }), bare = run({ HOLO_PARTS: '0' });
    assert.ok(bare.tris.length / 9 > 1000 && w.tris.length > bare.tris.length + 900, `部品込み ${w.tris.length / 9}・部品なし ${bare.tris.length / 9}`);
    // 部品 1 つずつ：配置の行（左右に置く物は 2 つ）の数だけあり、三角形の合計は、部品込みと部品なしの差
    const fit = readJson('profiles/fit/CN-cls-055.json');
    assert.equal(w.parts.length, fit.mounts.reduce((n, m) => n + (m.grid ? m.grid.n[0] * m.grid.n[1] : m.mirror && m.at[2] !== 0 ? 2 : 1), 0));
    // 部品の三角形の合計は、部品込みと部品なしの差とほぼ同じ（部品の囲みで側面図の柱の切り方が変わる分だけ違う）
    { const sum = w.parts.reduce((n, q) => n + q.tris.length, 0), diff = w.tris.length - bare.tris.length; assert.ok(sum > 900 * 9 && Math.abs(sum - diff) < diff * 0.05, `部品の合計 ${sum / 9}・差 ${diff / 9}`); }
    assert.deepEqual(w.parts.map((q) => q.n), w.parts.map((_, i) => i));
    assert.ok(w.parts.every((q) => q.at.every(Number.isFinite) && q.tris.length % 9 === 0 && q.wires.length % 6 === 0 && q.tris.length + q.wires.length > 0));
    assert.deepEqual(bare.parts, []); assert.deepEqual(w.partErrors, []);
    // 高さを書かない部品（主砲）は、組んだ結果の高さ（甲板）に置かれている
    const gun = w.parts.find((q) => q.id === 'CN-eq-H-PJ-45'); assert.ok(Math.abs(gun.at[1] - 7.7) < 0.4, `主砲の底 ${gun.at[1]}`);
    // 確かめの点の離れ：055 はどの点も 0.5 m まで
    assert.equal(w.kp.length, ship('CN-cls-055').plan.checks.reduce((n, c) => n + c.keypoints.length, 0));
    assert.ok(w.kp.every((k) => typeof k.photo === 'string' && typeof k.what === 'string' && k.gap >= 0 && k.gap <= PLAN_POINT_TOL));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('052D：主砲の前から艦首の手前までの甲板の上に、側面図の細い板・砲身の高さの板を残さない（2026-12-16 のスマホの画面写真の指摘）', () => {
  const T = THREE();
  const s = ship('CN-cls-052D'), geo = holoGeometry(s);
  const b = buildShape(T, geo), PX = (x) => b.xa + (x * (b.xb - b.xa)) / geo.plan.length_m;
  // 主砲（128.2 m）の前、131 m から艦首の先の 1.5 m の手前まで、甲板（約 8.0 m）より上の柱
  const ahead = (bb) => bb.auto.filter((a) => a.rb > PX(131) && a.ra < PX(155.4) && a.y1 > 8.3);
  assert.deepEqual(ahead(b), [], '主砲の前の甲板の上に側面図の柱が残っている');
  // この 2 つの clear を外した平面（直す前の平面）では柱が残る
  const pre = { ...geo, plan: { ...geo.plan, clear: geo.plan.clear.filter((c) => c.x[0] < 130) } };
  assert.ok(ahead(buildShape(T, pre)).length > 0, '直す前の平面に主砲の前の柱が無い（試験が何も見ていない）');
  // 艦首の先は、甲板の反りの高さ（約 10 m）までの柱だけ残し、その上（側面図の旗竿の名残り）は作らない
  const tip = b.auto.filter((a) => a.rb > PX(155.5) && a.y1 > 10.2);
  assert.deepEqual(tip, [], '艦首の先に約 10 m より高い側面図の柱が残っている');
  assert.ok(b.auto.some((a) => a.rb > PX(155.5) && a.y1 > 9.2), '艦首の先の甲板の反りの高さの柱が無い（確かめの点「艦首の先」が乗らない）');
});

test('052D：格納庫のわきの通路は 9.1 m、屋根の箱の前の壁は 38.7 m で、屋根の上・箱の前・煙突の頭の後ろに側面図の片を残さない（PR #54・#56 の残り）', () => {
  const T = THREE();
  const s = ship('CN-cls-052D'), geo = holoGeometry(s);
  const b = buildShape(T, geo), PX = (x) => b.xa + (x * (b.xb - b.xa)) / geo.plan.length_m;
  // 通路（半幅 8.8 m）の上の面は 9.1 m：9.0 m には通路の幅があり、9.2 m には屋根の箱（半幅 2.8 m）だけ
  assert.ok(zAt(b, PX(25), 9.0)[1] > 8.0, '25 m・9.0 m に通路が無い（通路が低い）');
  assert.ok(zAt(b, PX(25), 9.2)[1] < 3.0, '25 m・9.2 m に通路より広い面がある（通路が高い）');
  // 屋根の箱の前の壁は 38.7 m：38.5 m の 11.0 m には箱があり、39.0 m には何も無い
  assert.ok(zAt(b, PX(38.5), 11.0)[1] > 2.5, '38.5 m・11.0 m に屋根の箱が無い');
  assert.ok(!(zAt(b, PX(39.0), 11.0)[1] > 0.5), '39.0 m・11.0 m に面がある（箱の前の壁か側面図の柱が前に出ている）');
  // 側面図の片：格納庫の屋根の後ろ寄りの上（22.9〜23.5 m、12.8 m より上）、箱の前（38.7〜39.6 m、10.0 m より上）、煙突の頭の後ろ（68.2〜69.3 m、14.3 m より上）
  const left = (bb) => bb.auto.filter((a) => (a.rb > PX(22.6) && a.ra < PX(23.9) && a.y1 > 12.9) || (a.rb > PX(38.8) && a.ra < PX(39.6) && a.y1 > 10.1) || (a.rb > PX(68.1) && a.ra < PX(69.4) && a.y1 > 14.1));
  assert.deepEqual(left(b), [], '格納庫の屋根の上・箱の前・煙突の頭の後ろに側面図の片が残っている');
  // この 3 つの clear を外した平面（直す前の平面）では片が残る
  const keep = (c) => !([22.5, 38.7, 68.0].includes(c.x[0]));
  const pre = { ...geo, plan: { ...geo.plan, clear: geo.plan.clear.filter(keep) } };
  assert.equal(left(buildShape(T, pre)).length, 3, '直す前の平面に片が 3 つ無い（試験が何も見ていない）');
});

test('055：統合マストの頂上の箱は台（27.6 m）から続き、間が空かない（2026-12-16 のスマホの画面写真の指摘）', () => {
  const T = THREE();
  const s = ship('CN-cls-055'), geo = holoGeometry(s);
  const b = buildShape(T, geo), PX = (x) => b.xa + (x * (b.xb - b.xa)) / geo.plan.length_m;
  // 台のすぐ上（27.8〜29.8 m）に頂上の箱の面がある
  for (const y of [27.8, 28.5, 29.2, 29.8]) assert.ok(zAt(b, PX(101.6), y)[1] < Infinity && zAt(b, PX(101.6), y)[1] > 0.5, `統合マストの頂上の ${y} m に面が無い（台との間が空いている）`);
  // 頂上の箱より上に側面図の箱を残さない（柱は部品）
  assert.deepEqual(b.auto.filter((a) => a.rb > PX(100.0) && a.ra < PX(103.2) && a.y1 > 30.3), [], '統合マストの頂上の箱の上に側面図の柱が残っている');
  // 直す前の平面では、台の上 28.5 m に何も無く、その上に側面図の箱が浮く
  const pre = { ...geo, plan: { ...geo.plan, blocks: geo.plan.blocks.filter((k) => !(k.x[0] === 100.6 && k.x[1] === 102.6)), clear: undefined } };
  const bp = buildShape(T, pre);
  assert.ok(!(zAt(bp, PX(101.6), 28.5)[1] > 0.5), '直す前の平面で台の上が空いていない（試験が何も見ていない）');
});

test('054A：艦首寄りの甲板の中心線に側面図の細い板を残さず、舷墻は甲板の縁に置く（2026-12-16 のスマホの画面写真の指摘）', () => {
  const T = THREE();
  const s = ship('CN-cls-054A'), geo = holoGeometry(s);
  const b = buildShape(T, geo), PX = (x) => b.xa + (x * (b.xb - b.xa)) / geo.plan.length_m;
  const strip = (bb) => bb.auto.filter((a) => a.rb > PX(116.5) && a.y1 > 7.2);
  assert.deepEqual(strip(b), [], '艦首寄りの甲板の上に側面図の柱が残っている');
  const pre = { ...geo, plan: { ...geo.plan, clear: geo.plan.clear.filter((c) => c.x[0] !== 116.0), blocks: geo.plan.blocks.filter((k) => !(k.x[0] === 103 && k.x[1] === 134.6)) } };
  assert.ok(strip(buildShape(T, pre)).length > 0, '直す前の平面に中心線の細い板が無い（試験が何も見ていない）');
  // 舷墻は甲板の縁（120 m の半幅 4.5 m）の近くにあり、中心線には無い
  const [lo, hi] = zAt(b, PX(120), 7.2);
  assert.ok(hi > 4.0 && hi < 4.6 && lo < -4.0 && lo > -4.6, `120 m・7.2 m の舷墻の位置 ${lo}〜${hi}`);
  // 上の端は甲板の反りに沿う：後ろ（104 m）では 6.6 m に舷墻が無く、艦首寄り（130 m）では 7.7 m にある
  assert.ok(!(zAt(b, PX(104), 6.6)[1] > 6), '104 m の 6.6 m に舷墻がある（後ろの舷墻が高すぎる）');
  assert.ok(zAt(b, PX(130), 7.7)[1] > 1.5, '130 m の 7.7 m に舷墻が無い（艦首寄りの舷墻が低すぎる）');
  // 艦首で、舷墻が船体より前・外へ出ない（下の端が宙に浮かない）。舷墻を外した形と、艦首の近くの幅が同じ
  const bare = buildShape(T, { ...geo, plan: { ...geo.plan, blocks: geo.plan.blocks.filter((k) => !(k.x[0] === 103 && k.x[1] === 134.6)) } });
  for (const [x, y] of [[133.0, 5.8], [133.5, 6.0], [134.0, 6.2]]) {
    const w = zAt(b, PX(x), y), w0 = zAt(bare, PX(x), y);
    assert.ok(w[1] <= Math.max(w0[1], 0) + 0.02 && w[0] >= Math.min(w0[0], 0) - 0.02, `艦首 ${x} m・${y} m で舷墻が船体の外に出る（${w} / 船体 ${w0}）`);
  }
});

// ---- 船体の上の線（hull.top）----

test('船体の上の線（hull.top）：書いた範囲だけ船体の上の面を書いた高さに下げ、下げた帯に側面図の柱を残さない。範囲の外と書かない艦級の形は変えない', () => {
  const T = THREE();
  // 051C 型の平面は hull.top を書いている。この試験は hull.top を外した平面（側面図の線のまま）から組む
  const s = ship('CN-cls-051C'), geo1 = holoGeometry(s);
  assert.ok(geo1.plan.hull.top?.length, '051C 型の平面に hull.top が無い（試験の前提が変わった）');
  const { top: _top, ...hull0 } = geo1.plan.hull, geo = { ...geo1, plan: { ...geo1.plan, hull: hull0 } };
  const b0 = buildShape(T, geo), PX = (x) => b0.xa + (x * (b0.xb - b0.xa)) / geo.plan.length_m;
  const top = [{ x: [128, 134], y: 5.8 }, { x: [140, 146], y: [[140, 7.0], [146, 6.4]] }];
  const b1 = buildShape(T, { ...geo, plan: { ...geo.plan, hull: { ...geo.plan.hull, top } } });
  const dx = (b0.xb - b0.xa) / 360;
  let inside = 0;
  b0.deck.forEach((d, i) => {
    const x = b0.xa + i * dx, m = ((x - b0.xa) * geo.plan.length_m) / (b0.xb - b0.xa);
    if (m >= 128 - 1e-9 && m <= 134 + 1e-9) { inside++; assert.equal(b1.deck[i], 5.8, `${m.toFixed(2)} m の船体の上の線`); }
    else if (m >= 140 - 1e-9 && m <= 146 + 1e-9) assert.ok(Math.abs(b1.deck[i] - (7.0 - (0.6 * (m - 140)) / 6)) < 1e-9, `${m.toFixed(2)} m の船体の上の線（表）`);
    else assert.equal(b1.deck[i], d, `${m.toFixed(2)} m の船体の上の線が範囲の外で変わった`);
  });
  assert.ok(inside > 5, '範囲の中の点が無い（試験が何も見ていない）');
  // 前（側面図の線 約 7.1 m）は 6.5 m に船体の面があり、下げた後は無い（側面図の帯の柱も作らない）。範囲の外（120 m）は変わらない
  assert.ok(zAt(b0, PX(131), 6.5)[1] > 3, '下げる前の 131 m・6.5 m に船体の面が無い（試験が何も見ていない）');
  assert.ok(!(zAt(b1, PX(131), 6.5)[1] > -Infinity), '下げた範囲の 131 m・6.5 m に面が残る（船体か側面図の帯の柱）');
  assert.ok(zAt(b1, PX(131), 5.5)[1] > 3, '下げた範囲の 131 m・5.5 m に船体の面が無い');
  assert.deepEqual(zAt(b1, PX(120), 6.5), zAt(b0, PX(120), 6.5), '範囲の外の 120 m の船体の幅が変わった');
  assert.deepEqual(b1.auto.filter((a) => a.rb > PX(128.5) && a.ra < PX(133.5) && a.y0 < 7.0), [], '下げた帯に側面図の柱が残る');
  // 書かない平面は、hull.top を空にしても形が同じ（形の見本の試験が全艦級を守る。ここは鍵の有無で組み方が分かれないこと）
  assert.deepEqual(holoDigest(buildShape(T, { ...geo, plan: { ...geo.plan, hull: { ...geo.plan.hull, top: [] } } })), holoDigest(b0));
});

test('崩れた船体の上の線（hull.top）は組み立てで止め、形の hash は範囲と高さで変わる（注では変わらない）', () => {
  const s = ship('CN-cls-051C');
  // 051C 型の平面の hull.top（122.2〜133.5 m で 6.4 m）と、その上の clear の下限（6.5 m）に合わせて、範囲は 122.2〜134 m で置き換える
  const ok = { x: [122.2, 134], y: 5.8, src: ['EST-OPS'], conf: 'C', note: '試験' };
  const srcId = s.plan.sources.find((q) => q.kind === 'analysis')?.id;
  assert.ok(srcId, '051C 型の平面に分析の出典が無い');
  ok.src = [srcId];
  const run = (f) => { const p = structuredClone(s.plan); p.hull.top = [structuredClone(ok)]; f(p); return () => holoPlan(p, s); };
  // 正しく書いた鍵は形の確かめまで進み、形が変わったので測り直しを求める所で止まる
  assert.throws(run(() => {}), /今の形で測ったものでない/);
  assert.throws(run((p) => { p.hull.top[0].y = [[122.2, 6.0], [134, 5.6]]; }), /今の形で測ったものでない/);
  const bad = (f, re) => assert.throws(run(f), re);
  bad((p) => { p.hull.top = []; }, /hull\.top が範囲の並びでない/);
  bad((p) => { p.hull.top = { x: [1, 2], y: 5 }; }, /hull\.top が範囲の並びでない/);
  bad((p) => { p.hull.top[0].z = 1; }, /hull\.top\[0\] に未知の鍵 z/);
  bad((p) => { p.hull.top[0].x = [134, 122.2]; }, /hull\.top\[0\]\.x が 0〜全長の中の/);
  bad((p) => { p.hull.top[0].x = [122.2, 200]; }, /hull\.top\[0\]\.x が 0〜全長の中の/);
  bad((p) => { p.hull.top.push({ ...structuredClone(ok), x: [130, 140] }); }, /hull\.top\[1\]\.x が前の範囲と重なる/);
  bad((p) => { p.hull.top[0].y = '5.8'; }, /hull\.top\[0\]\.y が高さ/);
  bad((p) => { p.hull.top[0].y = [[122.2, 6.0], [133, 5.6]]; }, /両端の m が x の範囲の両端/);
  bad((p) => { p.hull.top[0].y = [[122.2, 6.0], [122.2, 5.6], [134, 5.6]]; }, /艦尾から艦首へ並ぶ/);
  // 側面図の甲板の線（範囲の中で 7.07〜7.31 m）から 3 m まで：4.4 m は通り、4.0 m は止まる。下は水線より上
  assert.throws(run((p) => { p.hull.top[0].y = 4.4; }), /今の形で測ったものでない/);
  bad((p) => { p.hull.top[0].y = 4.0; }, /から 3 m を超えて離れる/);
  bad((p) => { p.hull.top[0].y = 10.5; }, /から 3 m を超えて離れる/);
  bad((p) => { delete p.hull.top[0].src; }, /hull\.top\[0\] の src が出典を指さない/);
  bad((p) => { p.hull.top[0].conf = { z: 'C' }; }, /hull\.top\[0\] の conf に無い項目 z/);
  bad((p) => { p.hull.top[0].conf = 'D'; }, /hull\.top\[0\] の確度/);
  // 張り出す板・clear の下限は、置き換えた後の線と比べる：下げた範囲では、前の甲板より低い clear を書ける
  // hull.top を外した平面（側面図の線のまま。下げた範囲の上の clear も外す）では止まり、hull.top で下げると通る
  { const p = structuredClone(s.plan); delete p.hull.top; p.clear = [...(p.clear ?? []).filter((c) => c.x[1] <= 122.2 || c.x[0] >= 133), { x: [129, 133], y: [6.0, 9], src: [srcId], conf: 'C' }];
    assert.throws(() => holoPlan(p, s), /甲板（.*）より下/);
    p.hull.top = [structuredClone(ok)];
    assert.throws(() => holoPlan(p, s), /今の形で測ったものでない/); }
  // 形の hash
  const h = (f) => { const p = structuredClone(s.plan); f(p); return planShapeHash(p, s.outline); };
  const h0 = h(() => {}), h1 = h((p) => { p.hull.top = [structuredClone(ok)]; });
  assert.notEqual(h1, h0);
  assert.notEqual(h((p) => { p.hull.top = [{ ...structuredClone(ok), y: 5.9 }]; }), h1);
  assert.notEqual(h((p) => { p.hull.top = [{ ...structuredClone(ok), x: [122.2, 135] }]; }), h1);
  assert.equal(h((p) => { p.hull.top = [{ ...structuredClone(ok), note: '別の注', conf: 'B' }]; }), h1);
});

test('051C 型：船体の上の線（hull.top）を写真の主甲板に下げ、主砲と魚雷発射管の根元が船体の上の面に載る（埋まり・浮きが 0.15 m 以内）', () => {
  const T = THREE();
  const s = ship('CN-cls-051C'), geo = holoGeometry(s), b = buildShape(T, geo);
  const Lm = geo.plan.length_m, dx = (b.xb - b.xa) / 360;
  const deckAt = (m) => { const f = ((m * (b.xb - b.xa)) / Lm) / dx, i = Math.floor(f), u = f - i; return b.deck[i] * (1 - u) + b.deck[i + 1] * u; };
  const fit = readJson('profiles/fit/CN-cls-051C.json');
  const roots = fit.mounts.filter((m) => m.part === 'CN-eq-H-PJ-87' || m.part === 'gen-torpedo-324-triple');
  assert.equal(roots.length, 2, '051C 型の配置に主砲と魚雷発射管が無い');
  for (const m of roots) {
    assert.ok(typeof m.at[1] === 'number', `${m.part} の高さが書いていない（船体の上の線に落とすと根元の比べにならない）`);
    const d = deckAt(m.at[0]);
    assert.ok(Math.abs(m.at[1] - d) <= 0.15, `${m.part}（艦尾から ${m.at[0]} m）の根元 ${m.at[1]} m が船体の上の面 ${d.toFixed(2)} m から 0.15 m を超えて離れる`);
  }
  // 前の煙突の真横（魚雷発射管の所）と主砲の所は、側面図の線（7.1〜7.3 m）より 0.6 m 以上下がっている
  const { top: _top, ...hull0 } = geo.plan.hull, b0 = buildShape(T, { ...geo, plan: { ...geo.plan, hull: hull0 } });
  for (const x of [85.85, 126.7]) {
    const i = Math.round(((x * (b.xb - b.xa)) / Lm) / dx);
    assert.ok(b0.deck[i] - b.deck[i] >= 0.6, `${x} m の船体の上の線が側面図の線（${b0.deck[i].toFixed(2)} m）から下がっていない（${b.deck[i].toFixed(2)} m）`);
  }
});

// ---- 舷の壁（hull.top の bulwark）----

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}：${a} と ${b} の差が ${tol} を超える`);
/** 組んだ立体の面を x で切り、高さ y の線と交わる z を全部（小さい順、0.01 m に丸めて重ねを除く） */
function zCross(b, x, y) {
  const T = THREE(), out = [];
  const v = new T.Vector3();
  b.G.traverse((o) => {
    if (!o.isMesh || o.isLineSegments2 || o.userData.car || o.userData.noSlice) return;
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i += 3) {
      const P = [0, 1, 2].map((k) => v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).clone());
      const pts = [];
      for (let k = 0; k < 3; k++) { const a = P[k], c = P[(k + 1) % 3]; if ((a.x - x) * (c.x - x) < 0) pts.push(a.clone().lerp(c, (x - a.x) / (c.x - a.x))); }
      if (pts.length !== 2) continue;
      const [a, c] = pts;
      if ((a.y - y) * (c.y - y) > 0 || a.y === c.y) continue;
      out.push(+(a.z + ((c.z - a.z) * (y - a.y)) / (c.y - a.y)).toFixed(2));
    }
  });
  return [...new Set(out)].sort((p, q) => p - q);
}

test('舷の壁（hull.top の bulwark）：下げた甲板の両舷に、甲板の縁から上の縁（書かなければ側面図の線）まで厚さ t の壁を立てる。範囲の外と bulwark を書かない範囲の形は変えない', () => {
  const T = THREE();
  // 051C 型の平面から hull.top を外し（側面図の線のまま）、試しの範囲を書いて組む
  const s = ship('CN-cls-051C'), geo1 = holoGeometry(s);
  const { top: _top, ...hull0 } = geo1.plan.hull, geo = { ...geo1, plan: { ...geo1.plan, hull: hull0 } };
  const b0 = buildShape(T, geo), Lm = geo.plan.length_m, PX = (x) => b0.xa + (x * (b0.xb - b0.xa)) / Lm, dx = (b0.xb - b0.xa) / 360;
  const mk = (top) => buildShape(T, { ...geo, plan: { ...geo.plan, hull: { ...geo.plan.hull, top } } });
  const bt = mk([{ x: [128, 134], y: 5.8 }]);
  const bw = mk([{ x: [128, 134], y: 5.8, bulwark: { t: 0.3 } }]);
  // 甲板の線は bulwark が無いときと同じ。上の縁は範囲の中だけ側面図の線（下げる前の線）で、外は null
  assert.deepEqual(bw.deck, bt.deck);
  assert.equal(bt.rim, undefined, 'bulwark を書かない範囲で rim が出る');
  let inside = 0;
  bw.rim.forEach((r, i) => {
    const m = (i * dx * Lm) / (b0.xb - b0.xa);
    if (m >= 128 - 1e-9 && m <= 134 + 1e-9) { inside++; assert.equal(r, b0.deck[i], `${m.toFixed(2)} m の壁の上の縁が側面図の線でない`); }
    else assert.equal(r, null, `${m.toFixed(2)} m（範囲の外）に壁の上の縁がある`);
  });
  assert.ok(inside > 5, '範囲の中の点が無い（試験が何も見ていない）');
  // 131 m：甲板（5.8 m）と上の縁（側面図の線 約 7.1 m）の間の 6.5 m で、両舷に壁の外と内の面（4 つ）。内の面は外から 0.3 m 内。
  // bulwark が無ければ 6.5 m に面は無い。甲板より下（5.5 m）は船体の両舷だけで、bulwark の有無で同じ
  const x = PX(131), top = b0.deck[Math.round((x - b0.xa) / dx)];
  assert.ok(top > 6.8, '131 m の側面図の線が 6.8 m より低い（試験の前提が変わった）');
  const w = zCross(bw, x, 6.5);
  assert.equal(w.length, 4, `131 m・6.5 m の壁の面が 4 つでない（${w}）`);
  near(w[1] - w[0], 0.3, 0.02, '左舷の壁の厚さ'); near(w[3] - w[2], 0.3, 0.02, '右舷の壁の厚さ');
  assert.deepEqual(zCross(bt, x, 6.5), [], 'bulwark が無いのに 6.5 m に面がある');
  assert.deepEqual(zCross(bw, x, 5.5), zCross(bt, x, 5.5), '甲板より下の船体の幅が変わった');
  // 壁の外の面は船体の甲板の縁（甲板の高さの直上の船体の幅）と同じ
  const hz = zAt(bw, x, 5.75);
  near(w[0], hz[0], 0.05, '左舷の壁の外の面'); near(w[3], hz[1], 0.05, '右舷の壁の外の面');
  // 上の縁より上には面が無い。範囲の外（120 m・6.5 m）と bulwark の無い範囲の形は変わらない
  assert.deepEqual(zCross(bw, x, top + 0.05), [], '壁の上の縁より上に面がある');
  assert.deepEqual(zCross(bw, PX(120), 6.5), zCross(b0, PX(120), 6.5), '範囲の外の 120 m の面が変わった');
  assert.deepEqual(holoDigest(mk([{ x: [128, 134], y: 5.8 }])), holoDigest(bt), 'bulwark を書かない範囲の形が鍵の有無で変わる');
  // 上の縁を書けば（表）その高さ。艦首へ細る所でも内の面は中心線を越えない
  const by = mk([{ x: [128, 134], y: 5.8, bulwark: { t: 0.3, y: [[128, 6.6], [134, 6.6]] } }]);
  assert.equal(zCross(by, x, 6.55).length, 4); assert.deepEqual(zCross(by, x, 6.65), []);
  const bb = mk([{ x: [146, 154], y: [[146, 6.6], [154, 6.4]], bulwark: { t: 1 } }]);
  for (const m of [150, 153]) { const z = zCross(bb, PX(m), 6.9); assert.ok(z.length >= 2 && z.every((v, i) => !i || v >= z[i - 1]), `${m} m の壁`); }
  // 壁は甲板に落とす物の落ちる先になる（中心線は甲板、舷の縁の内は壁の上の縁）
  const ray = new T.Raycaster(), meshes = []; bw.G.traverse((o) => { if (o.isMesh && !o.isLineSegments2 && !o.userData.car && !o.userData.noSlice && !o.userData.part) meshes.push(o); });
  const drop = (z) => { ray.set(new T.Vector3(x, 50, z), new T.Vector3(0, -1, 0)); return ray.intersectObjects(meshes, false)[0]?.point.y; };
  near(drop(0), 5.8, 0.01, '中心線の甲板');
  near(drop(w[3] - 0.15), top, 0.05, '右舷の壁の上の縁');
});

test('崩れた舷の壁（hull.top の bulwark）は組み立てで止め、形の hash は厚さと上の縁で変わる', () => {
  const s = ship('CN-cls-051C');
  const srcId = s.plan.sources.find((q) => q.kind === 'analysis')?.id;
  // 051C 型の hull.top の艦首の範囲（122.2〜133.5 m を 6.4 m に下げる）に壁を足す。側面図の線はここで 7.07〜7.2 m
  const i = s.plan.hull.top.findIndex((t) => t.x[0] === 122.2);
  assert.ok(i >= 0, '051C 型の hull.top に 122.2 m からの範囲が無い（試験の前提が変わった）');
  const run = (f) => { const p = structuredClone(s.plan); p.hull.top[i].bulwark = { t: 0.3 }; f(p, p.hull.top[i]); return () => holoPlan(p, s); };
  const bad = (f, re) => assert.throws(run(f), re);
  // 正しく書いた鍵は形の確かめまで進み、形が変わったので測り直しを求める所で止まる。conf は bulwark の項目を持てる
  assert.throws(run(() => {}), /今の形で測ったものでない/);
  assert.throws(run((p, t) => { t.bulwark.y = [[122.2, 7.0], [133.5, 7.3]]; t.conf = { x: 'B', y: 'B', bulwark: 'C' }; }), /今の形で測ったものでない/);
  bad((p, t) => { t.bulwark = 0.3; }, /hull\.top\[\d\]\.bulwark が \{t, y\} でない/);
  bad((p, t) => { t.bulwark.z = 1; }, /hull\.top\[\d\]\.bulwark に未知の鍵 z/);
  bad((p, t) => { delete t.bulwark.t; }, /bulwark\.t（undefined）が 0\.05〜1 m の外/);
  bad((p, t) => { t.bulwark.t = 0.04; }, /bulwark\.t（0\.04）が 0\.05〜1 m の外/);
  bad((p, t) => { t.bulwark.t = 1.2; }, /bulwark\.t（1\.2）が 0\.05〜1 m の外/);
  bad((p, t) => { t.bulwark.y = '7'; }, /bulwark\.y が高さ/);
  bad((p, t) => { t.bulwark.y = [[122.2, 7.0], [133, 7.3]]; }, /bulwark\.y の表の両端の m が x の範囲の両端/);
  bad((p, t) => { t.bulwark.y = [[122.2, 7.0], [122.2, 7.1], [133.5, 7.3]]; }, /bulwark\.y の表が、艦尾から艦首へ並ぶ/);
  // 上の縁は甲板（6.4 m）より 0.1 m 以上上：6.5 m は通り、6.45 m は止まる。側面図の線から 3 m まで
  assert.throws(run((p, t) => { t.bulwark.y = 6.5; }), /今の形で測ったものでない/);
  bad((p, t) => { t.bulwark.y = 6.45; }, /bulwark の上の縁（x .* で 6\.45 m）が、甲板（6\.4 m）より 0\.1 m 以上高くない/);
  bad((p, t) => { t.bulwark.y = 10.5; }, /bulwark\.y（x .* で 10\.5 m）が、側面図の甲板の線（.*）から 3 m を超えて離れる/);
  bad((p, t) => { t.conf = { bulwarkx: 'C' }; }, /conf に無い項目 bulwarkx/);
  // 形の hash：壁の有無・厚さ・上の縁で変わる（注・確度では変わらない）
  const h = (f) => { const p = structuredClone(s.plan); f(p.hull.top[i]); return planShapeHash(p, s.outline); };
  const h0 = h(() => {}), h1 = h((t) => { t.bulwark = { t: 0.3 }; });
  assert.notEqual(h1, h0);
  assert.notEqual(h((t) => { t.bulwark = { t: 0.4 }; }), h1);
  assert.notEqual(h((t) => { t.bulwark = { t: 0.3, y: 7.2 }; }), h1);
  assert.equal(h((t) => { t.bulwark = { t: 0.3 }; t.note = '別の注'; t.conf = 'C'; }), h1);
  assert.ok(srcId);
});

test('052C・052D 型：艦首の甲板を舷の壁（bulwark）の内に下げ、主砲の根元が甲板に載る（0.15 m 以内）。壁の上の縁は側面図の線のまま', () => {
  const T = THREE();
  for (const [id, part] of [['CN-cls-052C', 'CN-eq-H-PJ-87'], ['CN-cls-052D', 'CN-eq-H-PJ-45']]) {
    const s = ship(id), geo = holoGeometry(s), b = buildShape(T, geo);
    const Lm = geo.plan.length_m, dx = (b.xb - b.xa) / 360;
    const at = (arr, m) => { const f = ((m * (b.xb - b.xa)) / Lm) / dx, i = Math.floor(f), u = f - i; return arr[i] * (1 - u) + arr[i + 1] * u; };
    const { top: _top, ...hull0 } = geo.plan.hull, b0 = buildShape(T, { ...geo, plan: { ...geo.plan, hull: hull0 } });
    const gun = readJson(`profiles/fit/${id}.json`).mounts.find((m) => m.part === part);
    assert.ok(gun && typeof gun.at[1] === 'number', `${id} の主砲の高さが書いていない`);
    const d = at(b.deck, gun.at[0]);
    assert.ok(Math.abs(gun.at[1] - d) <= 0.15, `${id} の主砲の根元 ${gun.at[1]} m が甲板 ${d.toFixed(2)} m から 0.15 m を超えて離れる`);
    // 主砲の所の壁：上の縁は側面図の線で、甲板より 0.6 m 以上高い。両舷に壁の面がある
    const r = at(b.rim, gun.at[0]), r0 = at(b0.deck, gun.at[0]);
    near(r, r0, 1e-6, `${id} の主砲の所の壁の上の縁が側面図の線でない`);
    assert.ok(r - d >= 0.6, `${id} の主砲の所の壁が甲板より 0.6 m 以上高くない（${(r - d).toFixed(2)} m）`);
    const x = b.xa + (gun.at[0] * (b.xb - b.xa)) / Lm;
    assert.equal(zCross(b, x + 3, (r + d) / 2).filter((z) => Math.abs(z) > 2).length, 4, `${id} の主砲の前の壁の面が 4 つでない`);
  }
});

test('道具（holo_export.mjs）：写真の「上部」を切り分ける線（deck）は、舷の壁のある範囲では壁の上の縁（壁は船体で上部に数えない）、ほかは甲板の線', () => {
  const T = THREE();
  const dir = mkdtempSync(join(tmpdir(), 'holo-rim-'));
  try {
    const out = join(dir, 'o.json');
    execFileSync('node', [join(ROOT, 'profiles/tools/holo_export.mjs'), 'CN-cls-052C', 'new', out], { cwd: ROOT, stdio: 'pipe' });
    const o = JSON.parse(readFileSync(out, 'utf8'));
    const b = buildShape(T, holoGeometry(ship('CN-cls-052C')));
    assert.ok(b.rim, '052C 型に舷の壁が無い（試験の前提が変わった）');
    let inRim = 0;
    o.deck.forEach(([x, y], k) => {
      const i = k * 6, r = b.rim[i];
      assert.ok(Math.abs(x - (b.xa + i * ((b.xb - b.xa) / 360))) < 0.01);
      if (r === null) assert.equal(y, +b.deck[i].toFixed(2));
      else { inRim++; assert.equal(y, +Math.max(r, b.deck[i]).toFixed(2), `${x} の切り分けの線が壁の上の縁でない`); assert.ok(y > b.deck[i] + 0.3); }
    });
    assert.ok(inRim >= 3, '壁の範囲の点が無い（試験が何も見ていない）');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('054A 型：対潜ロケット発射機（CN-eq-87）が船体の上の面に載り（埋まらない）、塔の上の柱の根元が覆いの台の外にある', () => {
  const T = THREE();
  const s = ship('CN-cls-054A'), geo = holoGeometry(s), b = buildShape(T, geo);
  const Lm = geo.plan.length_m, dx = (b.xb - b.xa) / 360;
  const deckAt = (m) => { const f = ((m * (b.xb - b.xa)) / Lm) / dx, i = Math.floor(f), u = f - i; return b.deck[i] * (1 - u) + b.deck[i + 1] * u; };
  const fit = readJson('profiles/fit/CN-cls-054A.json');
  const rl = fit.mounts.filter((m) => m.part === 'CN-eq-87');
  assert.equal(rl.length, 1, '054A 型の配置に対潜ロケット発射機（両舷の 1 行）が無い');
  const box = readJson('profiles/parts/CN-eq-87.json').shapes[0];
  for (const m of rl) {
    const d = deckAt(m.at[0]), y = m.at[1] ?? d;
    assert.ok(Math.abs(y - d) <= 0.15, `対潜ロケット発射機（艦尾から ${m.at[0]} m）の根元 ${y} m が船体の上の面 ${d.toFixed(2)} m から 0.15 m を超えて離れる`);
    // 右舷の斜め上の写真で、箱の上の縁は約 7.9 m
    assert.ok(Math.abs(y + box.size[1] - 7.9) <= 0.2, `対潜ロケット発射機の箱の上の縁 ${(y + box.size[1]).toFixed(2)} m が写真の約 7.9 m から 0.2 m を超えて離れる`);
  }
  const ped = fit.mounts.find((m) => m.part === 'gen-054a-radome-pedestal');
  const pole = fit.mounts.find((m) => m.part === 'gen-054a-tower-pole');
  assert.ok(ped && pole, '054A 型の配置に塔の上の覆いの台か柱が無い');
  const pp = readJson('profiles/parts/gen-054a-radome-pedestal.json').shapes;
  const sphereR = Math.max(...pp.find((g) => g.kind === 'lathe').prof.map((q) => q[0]));
  const fr = pp.find((g) => g.kind === 'frustum');
  assert.ok(pole.at[0] - ped.at[0] > sphereR, `塔の上の柱の根元（艦尾から ${pole.at[0]} m）が覆いの球（中心 ${ped.at[0]} m・半径 ${sphereR} m）の中にある`);
  assert.ok(pole.at[1] >= ped.at[1] + fr.h, `塔の上の柱の根元 ${pole.at[1]} m が覆いの台（${ped.at[1]}〜${ped.at[1] + fr.h} m）の高さの中にある`);
});
