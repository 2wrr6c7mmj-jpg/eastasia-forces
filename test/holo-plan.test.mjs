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
import { buildHolo, holoGeometry, holoPlan, threeBundle, planShapeHash, viewsSpread, PLAN_SAT_CREDIT, PLAN_MIN_PHOTOS, PLAN_MIN_KEYPOINTS, PLAN_FOV_DEG } from '../scripts/holo.mjs';
import { buildHolo as buildShape } from '../site/js/holo-geom.js';
import { holoHtml, holoDialogHtml, holoPlanHtml } from '../site/js/profile.js';
import { holoEstimate, EST } from '../site/js/book.js';
import { holoDigest } from './holo-digest.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const ships = readJson('profiles/holo/ships.json');
const classIds = new Set(readJson('data/classes.json').map((c) => c.id));
/** 向きの違う写真が 3 枚に足りなくても、理由（photo_shortage）を書けば入れてよい艦級（増やすときは理由を PR に書く） */
const SHORTAGE_OK = ['CN-cls-003'];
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
const without = (s) => { const g = { ...s }; delete g.plan; return g; };

test('平面：plan/ の艦級だけが ships.json と出力に plan を持つ', () => {
  assert.deepEqual(plans.sort(), ['CN-cls-003', 'CN-cls-052D', 'CN-cls-052DL', 'CN-cls-054A', 'CN-cls-055', 'JP-cls-hyuga']);
  assert.deepEqual(ships.filter((s) => s.plan).map((s) => s.id).sort(), plans.sort());
  const { classes } = built().index;
  for (const s of ships) assert.equal(!!classes[s.id].plan, !!s.plan, s.id);
  for (const id of plans) {
    const f = built().files.find((x) => x.path === classes[id].data);
    const geo = JSON.parse(f.buf);
    assert.ok(geo.plan, id);
    // 画面に送るのは形だけ（出典・確かめの点・注記は送らない）
    assert.deepEqual(Object.keys(geo.plan).sort().filter((k) => !['hull_beam', 'clear'].includes(k)), ['blocks', 'decks', 'hull', 'length_m']);
    assert.ok(!JSON.stringify(geo.plan).includes('keypoints') && !JSON.stringify(geo.plan).includes('"src"'), id);
  }
});

test('平面の無い艦級：形の座標（0.001 m に丸めた digest）と三角形・線の数が今までの組み立て（平面を入れる前）と同じ', () => {
  // test/fixtures/holo-noplan-digest.json は平面を入れる前の holo-geom.js（PR #33 の main）で組んだ形。
  // 側面図を作り直した艦級は入力の hash が変わるので比べない（100 艦級以上は比べる）
  const fx = readJson('test/fixtures/holo-noplan-digest.json');
  let n = 0;
  for (const s of ships) {
    const geo = holoGeometry(without(s));
    const f = fx[s.id];
    if (!f || f.input !== createHash('sha256').update(JSON.stringify(geo)).digest('hex').slice(0, 16)) continue;
    assert.deepEqual(holoDigest(buildShape(THREE(), geo)), { tris: f.tris, segs: f.segs, digest: f.digest }, s.id);
    n++;
  }
  assert.ok(n >= 100, `比べた艦級が ${n}`);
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
  const zAt = (b, x, y) => {
    // x・y を通る面の z の範囲（三角形を x で切り、y の線との交わり）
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
  };
  const mk = (id) => { const s = ship(id); const geo = holoGeometry(s); const b = buildShape(T, geo); const PX = (xs) => b.xa + (xs * (b.xb - b.xa)) / geo.plan.length_m; return { b, geo, PX }; };
  // ひゅうが：アイランドは右舷の縁（衛星画像 z +3.5〜+16.5）。旧は中央（±11.7）
  {
    const { b, PX } = mk('JP-cls-hyuga');
    const [lo, hi] = zAt(b, PX(95), 24);
    assert.ok(lo > 2 && hi < 17.5, `ひゅうがのアイランドの z ${lo}〜${hi}`);
    // アイランドの側面は plan の profile（2 つの塊の上を斜めにつなぐ三角を消す）。x=95 m の高さ 29.8 m には何も無く、29 m より下は塊
    const [tlo] = zAt(b, PX(95), 29.8);
    assert.equal(tlo, Infinity, 'ひゅうがのアイランドの 2 つの塊の上に三角が残っている');
    const old = buildShape(T, holoGeometry(without(ship('JP-cls-hyuga'))));
    assert.ok(zAt(old, PX(95), 29.8)[0] < Infinity, '旧には三角がある（試験が何も見ていない）');
    // 甲板の上に何も無い範囲（clear）には自動の柱を作らない
    for (const c of ship('JP-cls-hyuga').plan.clear) {
      const inClear = (bb) => bb.auto.filter((a) => a.rb > PX(c.x[0]) + 0.3 && a.ra < PX(c.x[1]) - 0.3 && a.y1 > c.y[0] + 0.3 && a.y0 < c.y[1] - 0.3);
      assert.deepEqual(inClear(b), [], `clear ${c.x} に自動の柱がある`);
    }
    assert.ok(old.auto.some((a) => a.ra < PX(55) && a.y1 > 17), '旧には甲板の上の柱がある（試験が何も見ていない）');
    const [hlo, hhi] = zAt(b, PX(100), 15);
    assert.ok(Math.abs(hhi - 16.5) < 0.8 && Math.abs(hlo + 16.5) < 0.8, `ひゅうがの甲板の縁 ${hlo}〜${hhi}`);
  }
  // 福建：飛行甲板は左舷へ張り出し（x=200 で −40〜+32）、船体は細い（±20）。アイランドは右舷
  {
    const { b, geo, PX } = mk('CN-cls-003');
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
    const old = buildShape(T, holoGeometry(without(ship('CN-cls-003'))));
    assert.ok(plate(old).length > 0, '旧の組み立てに甲板の細い板が無い（試験が何も見ていない）');
  }
  // 055：格納庫の幅（衛星画像 ±9.4、旧 ±6.9）
  {
    const { b, PX } = mk('CN-cls-055');
    const [lo, hi] = zAt(b, PX(40), 8);
    assert.ok(hi > 8.6 && hi < 9.6 && lo < -8.6 && lo > -9.6, `055 の格納庫 ${lo}〜${hi}`);
  }
});

test('平面の確かめ：写真は 3 枚以上（足りなければ理由）、向きは点で決め、どの写真でも旧より悪くない（0.005 の揺れまで）。上部の重なりの平均は 0.60 以上（写真の足りない艦級を除く）', () => {
  for (const id of plans) {
    const p = readJson(`profiles/plan/${id}.json`);
    const photos = p.sources.filter((r) => r.kind === 'photo');
    // 写真が足りない艦級は、一覧（SHORTAGE_OK）に載せ、理由を photo_shortage に書いたときだけ通す
    assert.equal(!!p.photo_shortage, SHORTAGE_OK.includes(id), `${id}：photo_shortage は一覧の艦級だけ`);
    if (!p.photo_shortage) {
      assert.ok(photos.length >= PLAN_MIN_PHOTOS, id);
      assert.ok(viewsSpread(photos.map((r) => r.view)), `${id}：写真の向きが散らばっていない`);
    }
    assert.equal(p.checks.length, photos.length, id);
    const shape = planShapeHash(ship(id).plan, ship(id).outline);
    for (const c of p.checks) {
      assert.equal(c.pose, 'keypoints', `${id} ${c.photo}`);
      assert.ok(c.keypoints.length >= PLAN_MIN_KEYPOINTS, `${id} ${c.photo}`);
      assert.equal(c.shape, shape, `${id} ${c.photo}：数を測った形が今の形と違う（holo_fit.py check --write）`);
      assert.ok(c.fov_deg >= PLAN_FOV_DEG[0] - 0.05 && c.fov_deg <= PLAN_FOV_DEG[1] + 0.05, `${id} ${c.photo}：画角 ${c.fov_deg}`);
      assert.ok(c.iou >= c.old_iou - 0.005, `${id} ${c.photo}：全体の重なりが旧より悪い（${c.old_iou} → ${c.iou}）`);
      assert.ok(c.upper_iou >= c.old_upper_iou - 0.005, `${id} ${c.photo}：上部の重なりが旧より悪い（${c.old_upper_iou} → ${c.upper_iou}）`);
    }
    const mean = p.checks.reduce((a, c) => a + c.upper_iou, 0) / p.checks.length;
    if (!p.photo_shortage) assert.ok(mean >= 0.6, `${id}：上部の重なりの平均 ${mean}`);
    // 衛星画像の出典は、画像を保存・公開しない扱いを書く
    for (const r of p.sources.filter((x) => x.kind === 'satellite')) assert.match(r.terms, /保存・公開しない/, id);
  }
});

test('崩れた平面は組み立てで止める（x の範囲の逆・半幅の負・port>stbd・甲板の長さ・船体の外のブロック・未知の鍵・出典・確度・写真の数と向き・点・size・hint・点のずれ・焦点距離・形の hash・参照・clear・profile）', () => {
  const s = ship('JP-cls-hyuga');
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
    assert.throws(() => holoPlan(p, s), /写真の確かめが 0 枚/);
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
  bad((p) => { delete p.sources.find((r) => r.id === 'P1').view; }, /向き（view）が無い/);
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
  { const p = structuredClone(P); p.sources.find((r) => r.id === 'P1').media = 'JP-img-cls-hyuga-99'; assert.throws(() => holoPlan(p, s, ctx), /media.*media\.json に無い/); }
  { const p = structuredClone(P); p.from = { class: 'JP-cls-nope', scale: 'length' }; assert.throws(() => holoPlan(p, s, ctx), /from が別の艦級を指さない/); }
  { const p = structuredClone(P); p.from = { scale: 'length' }; assert.throws(() => holoPlan(p, s, ctx), /from/); }
  // clear・profile の崩れ
  bad((p) => { p.clear[0].x = [55, 0]; }, /clear\[0\]\.x/);
  bad((p) => { p.clear[0].z = 1; }, /未知の鍵 z/);
  bad((p) => { p.blocks[0].profile = [[66, 15], [70, 30]]; }, /3 点以上の多角形/);
  bad((p) => { p.blocks[0].profile.push([150, 20]); }, /profile がブロックの x の範囲の外/);
  bad((p) => { p.blocks[0].profile_dx = 2; }, /profile と profile_dx は併せて使わない/);
  bad((p) => { p.checks[0].iou = 1.2; }, /0〜1/);
  bad((p) => { p.checks[0].photo = 'S1'; }, /写真の出典を指さない/);
  bad((p) => { p.decks = [{ name: 'x', y: [20, 16], half: [[0, 1], [10, 1]], src: ['S1'], conf: 'B' }]; }, /decks\[0\]\.y/);
  // 潜水艦の平面はまだ組めない
  const sub = ships.find((x) => x.sub);
  assert.throws(() => holoGeometry({ ...sub, plan: { class: sub.id } }), /潜水艦/);
  // 組み立て（ships.json から）でも止まる
  const tmp = mkdtempSync(join(tmpdir(), 'eaf-plan-bad-'));
  try {
    cpSync(join(ROOT, 'profiles'), join(tmp, 'profiles'), { recursive: true });
    mkdirSync(join(tmp, 'node_modules'), { recursive: true });
    cpSync(join(ROOT, 'node_modules/three'), join(tmp, 'node_modules/three'), { recursive: true });
    const list = structuredClone(ships);
    list.find((x) => x.id === 'JP-cls-hyuga').plan.blocks[0].half[1][1] = -2;
    writeFileSync(join(tmp, 'profiles/holo/ships.json'), JSON.stringify(list));
    assert.throws(() => buildHolo(tmp, classIds), /JP-cls-hyuga：平面（plan）：.*半幅が負/);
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
    assert.equal(h.plan.photos, n, id);
    assert.ok(h.plan.text.includes(PLAN_SAT_CREDIT), `${id}：衛星画像の提供元の表示が無い`);
    assert.ok(h.plan.text.includes(`写真 ${n} 枚`), id);
    assert.equal(h.plan.text.includes('確かめは不十分'), n < PLAN_MIN_PHOTOS, id);
    assert.match(h.plan.text, /確度 [ABC](〜[ABC])?$/, id);
    for (const html of [holoHtml(id, h, 'X'), holoDialogHtml(h, 'X')]) {
      assert.ok(html.includes('class="holo-plan"'), id);
      assert.ok(html.includes('Esri, Maxar, Earthstar Geographics ほか World Imagery の提供元'), id);
      for (const r of p.sources.filter((x) => x.kind === 'photo')) assert.ok(html.includes(`href="${r.url.replaceAll('&', '&amp;')}"`), `${id}：写真 ${r.id} の link が無い`);
      assert.ok(html.includes('衛星画像で測った平面と幅で組んで写真と重ねて確かめた推定です。舷や上部構造の側面の傾き・断面・細部は推定'), id);
      assert.ok(!/写真で(測|決め)/.test(html), `${id}：写真は確かめに使っただけ`);
    }
    // 高さの見込みに平面の出典の行も入る
    assert.ok(holoEstimate(h, EST.holo.narrow) > holoEstimate({ ...h, plan: undefined }, EST.holo.narrow), id);
  }
  // 平面の無い艦級は行を出さない
  const noneId = Object.keys(classes).find((id) => !plans.includes(id));
  const none = classes[noneId];
  assert.equal(holoPlanHtml(none), '');
  assert.ok(!holoHtml(noneId, none, 'X').includes('holo-plan'));
  // 崩れた行：外の URL でない link は捨て、文字は esc を通す
  const evil = { ...classes['CN-cls-055'], plan: { text: '<img src=x onerror=alert(1)>', links: [['写真1', 'javascript:alert(1)'], ['写真2', 'https://example.com/a?b=1&c=2']] } };
  const html = holoPlanHtml(evil);
  assert.ok(!html.includes('<img') && html.includes('&lt;img'));
  assert.ok(!html.includes('javascript:'));
  assert.ok(html.includes('href="https://example.com/a?b=1&amp;c=2"'));
});
