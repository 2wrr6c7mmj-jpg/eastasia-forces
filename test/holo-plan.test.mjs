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
import { buildHolo, holoGeometry, holoPlan, threeBundle, PLAN_SAT_CREDIT, PLAN_MIN_PHOTOS } from '../scripts/holo.mjs';
import { buildHolo as buildShape } from '../site/js/holo-geom.js';
import { holoHtml, holoDialogHtml, holoPlanHtml } from '../site/js/profile.js';
import { holoEstimate, EST } from '../site/js/book.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const ships = readJson('profiles/holo/ships.json');
const classIds = new Set(readJson('data/classes.json').map((c) => c.id));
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
const counts = (b) => {
  let tris = 0;
  b.G.traverse((o) => { if (o.isMesh && !o.isLineSegments2) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
  return { tris, segs: b.segs };
};
const ship = (id) => ships.find((s) => s.id === id);
const without = (s) => { const g = { ...s }; delete g.plan; return g; };

test('平面：plan/ の艦級だけが ships.json と出力に plan を持つ（3 艦級：055・003・ひゅうが）', () => {
  assert.deepEqual(plans.sort(), ['CN-cls-003', 'CN-cls-055', 'JP-cls-hyuga']);
  assert.deepEqual(ships.filter((s) => s.plan).map((s) => s.id).sort(), plans.sort());
  const { classes } = built().index;
  for (const s of ships) assert.equal(!!classes[s.id].plan, !!s.plan, s.id);
  for (const id of plans) {
    const f = built().files.find((x) => x.path === classes[id].data);
    const geo = JSON.parse(f.buf);
    assert.ok(geo.plan, id);
    // 画面に送るのは形だけ（出典・確かめの点・注記は送らない）
    assert.deepEqual(Object.keys(geo.plan).sort().filter((k) => !['hull_beam'].includes(k)), ['blocks', 'decks', 'hull', 'length_m']);
    assert.ok(!JSON.stringify(geo.plan).includes('keypoints') && !JSON.stringify(geo.plan).includes('"src"'), id);
  }
});

test('平面の無い艦級：三角形と線の数が今までの組み立て（平面を入れる前）と同じ', () => {
  // test/fixtures/holo-noplan-counts.json は平面を入れる前の holo-geom.js（PR #33 の main）で数えた値。
  // 側面図を作り直した艦級は入力の hash が変わるので比べない（100 艦級以上は比べる）
  const fx = readJson('test/fixtures/holo-noplan-counts.json');
  let n = 0;
  for (const s of ships) {
    const geo = holoGeometry(without(s));
    const f = fx[s.id];
    if (!f || f.input !== createHash('sha256').update(JSON.stringify(geo)).digest('hex').slice(0, 16)) continue;
    assert.deepEqual(counts(buildShape(THREE(), geo)), { tris: f.tris, segs: f.segs }, s.id);
    n++;
  }
  assert.ok(n >= 100, `比べた艦級が ${n}`);
  // 平面のある艦級も、平面を外せば今までと同じ
  for (const id of plans) {
    const geo = holoGeometry(without(ship(id)));
    assert.deepEqual(counts(buildShape(THREE(), geo)), { tris: fx[id].tris, segs: fx[id].segs }, id);
  }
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
    // 写真が 3 枚に足りない艦級（福建）は、理由を photo_shortage に書いたときだけ通す
    assert.ok(photos.length >= PLAN_MIN_PHOTOS || (p.photo_shortage && photos.length >= 1), id);
    assert.equal(p.checks.length, photos.length, id);
    for (const c of p.checks) {
      assert.equal(c.pose, 'keypoints', `${id} ${c.photo}`);
      assert.ok(c.keypoints.length >= 6, `${id} ${c.photo}`);
      assert.ok(c.iou >= c.old_iou - 0.005, `${id} ${c.photo}：全体の重なりが旧より悪い（${c.old_iou} → ${c.iou}）`);
      assert.ok(c.upper_iou >= c.old_upper_iou - 0.005, `${id} ${c.photo}：上部の重なりが旧より悪い（${c.old_upper_iou} → ${c.upper_iou}）`);
    }
    const mean = p.checks.reduce((a, c) => a + c.upper_iou, 0) / p.checks.length;
    if (!p.photo_shortage) assert.ok(mean >= 0.6, `${id}：上部の重なりの平均 ${mean}`);
    // 衛星画像の出典は、画像を保存・公開しない扱いを書く
    for (const r of p.sources.filter((x) => x.kind === 'satellite')) assert.match(r.terms, /保存・公開しない/, id);
  }
});

test('崩れた平面は組み立てで止める（x の範囲の逆・半幅の負・port>stbd・未知の鍵・出典・確度・写真の数・向きの決め方・全長）', () => {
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
  bad((p) => { p.sources = p.sources.filter((r) => r.id !== 'P3'); p.checks = p.checks.filter((c) => c.photo !== 'P3'); }, /3 枚以上/);
  bad((p) => { p.photo_shortage = ''; }, /photo_shortage/);
  {
    // 理由を書けば 3 枚未満でも通し、画面に足りないと出す。0 枚は通さない
    const p = structuredClone(P);
    p.sources = p.sources.filter((r) => r.id !== 'P3'); p.checks = p.checks.filter((c) => c.photo !== 'P3');
    p.photo_shortage = '斜め後上の写真が無い';
    assert.match(holoPlan(p, s).meta.text, /写真 2 枚.*確かめは不十分/);
    p.sources = p.sources.filter((r) => r.kind !== 'photo'); p.checks = [];
    assert.throws(() => holoPlan(p, s), /写真の確かめが 0 枚/);
  }
  bad((p) => { p.checks[0].pose = 'silhouette'; }, /点（keypoints）/);
  bad((p) => { p.checks[0].keypoints = p.checks[0].keypoints.slice(0, 5); }, /6 個より少ない/);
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
      assert.ok(html.includes('主甲板より上の平面と幅を衛星画像・写真で測った値で組んだ推定'), id);
    }
    // 高さの見込みに平面の出典の行も入る
    assert.ok(holoEstimate(h, EST.holo.narrow) > holoEstimate({ ...h, plan: undefined }, EST.holo.narrow), id);
  }
  // 平面の無い艦級は行を出さない
  const none = classes['CN-cls-052D'];
  assert.equal(holoPlanHtml(none), '');
  assert.ok(!holoHtml('CN-cls-052D', none, 'X').includes('holo-plan'));
  // 崩れた行：外の URL でない link は捨て、文字は esc を通す
  const evil = { ...classes['CN-cls-055'], plan: { text: '<img src=x onerror=alert(1)>', links: [['写真1', 'javascript:alert(1)'], ['写真2', 'https://example.com/a?b=1&c=2']] } };
  const html = holoPlanHtml(evil);
  assert.ok(!html.includes('<img') && html.includes('&lt;img'));
  assert.ok(!html.includes('javascript:'));
  assert.ok(html.includes('href="https://example.com/a?b=1&amp;c=2"'));
});
