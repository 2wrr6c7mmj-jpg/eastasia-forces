// 光る装備（立体の装備を押すと名前と性能、装備の名前を押すと立体のその場所が光る）の試験。ネットワークは使わない
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDb, DATA_FILES } from '../site/js/db.js';
import { readGears, gearFile, gearNames, gearOwners, GEAR_DIR, GEAR_LISTS } from '../scripts/gear.mjs';
import { nodeThree } from '../scripts/holo.mjs';
import { findItem, litBarHtml, litCardHtml, litExtra, litItems, perfDigest, plainItem, rowValues, shortGear } from '../site/js/lit.js';
import { Lit, lens } from '../site/js/lit3d.js';
import { mountLit } from '../site/js/lit-panel.js';
import { holoDialogHtml, openProfile } from '../site/js/profile.js';
import { bookBody } from '../site/js/book.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const json = (f) => JSON.parse(read(f));
const raw = Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, json(`data/${f}`)]));
const rows = new Map(raw.classes.map((c) => [c.id, c])), eqIds = new Set(raw.equipment.map((e) => e.id));
const gears = readGears(ROOT);
const side = (id) => json(`profiles/glb/${id}.json`);
const files = new Map([...gears].map(([id, g]) => [id, gearFile(id, g, side(id), rows.get(id), eqIds)]));
const db = buildDb({ ...raw, holo: { classes: Object.fromEntries([...files].map(([id, f]) => [id, { data: `holo/${id}.00000000.json`, credit: '図', glb: { path: `holo/${id}.00000000.glb`, text: '', parts: `holo/${id}.parts.00000000.json`, gear: gearNames(f) } }])) } });

// ---- 対応表 ----

test('対応表：全部の表が、.glb の部分・武装と搭載機器の名前・装備の表と合う', () => {
  assert.ok(files.size >= 170, `${files.size} 艦級`);
  gearOwners(gears, new Set(readdirSync(join(ROOT, 'profiles/glb')).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4))));
  for (const [id, f] of files) {
    assert.equal(f.gear.length, gears.get(id).gear.length, id);
    for (const g of f.gear) for (const i of g.n) assert.ok(f.parts[i], `${id}：部分の番号 ${i}`);
    assert.ok(!f.parts.some((p) => p[2] === 'h'), `${id}：船体を入れない`);
  }
});

test('対応表：主な艦級の対応（VLS・主砲・レーダーの面）', () => {
  const nodes = (id, list, name) => { const f = files.get(id), g = f.gear.find((x) => x.list === list && x.name === name); return g?.n.map((i) => f.parts[i][1]).join('・') ?? ''; };
  assert.match(nodes('CN-cls-055', 'armament', 'GJB 5860-2006（H/HT-1）汎用 VLS'), /前の垂直発射機.*後ろの垂直発射機/);
  assert.match(nodes('CN-cls-055', 'armament', 'H/PJ-45 130 mm'), /主砲/);
  assert.match(nodes('CN-cls-055', 'armament', 'HHQ-10'), /紅旗-10/);
  assert.match(nodes('JP-cls-maya', 'radar', 'AN/SPY-1D(V)'), /SPY-1/);
  assert.match(nodes('CN-cls-052C', 'radar', '517B'), /^517 型レーダーの空中線/, '塔の梯子でなく空中線');
  assert.match(nodes('RU-cls-1164', 'armament', 'AK-630 CIWS'), /近接防御（AK-630、後ろ.*中ほど/);
});

test('対応表：崩れた表を止める', () => {
  const id = 'CN-cls-055', ok = gears.get(id), s = side(id), c = rows.get(id);
  const bad = (f, re) => { const t = structuredClone(ok); const r = f(t) ?? t; assert.throws(() => gearFile(id, r, s, c, eqIds), re); };
  bad((t) => { t.class = 'CN-cls-052D'; }, /class（CN-cls-052D）/);
  bad((t) => { t.memo = 'x'; }, /class と gear/);
  bad((t) => { t.gear = []; }, /class と gear/);
  bad((t) => { t.gear[0].note = 'x'; }, /だけを書く/);
  bad((t) => { t.gear.push(structuredClone(t.gear[0])); }, /2 度ある/);
  bad((t) => { t.gear[0].list = 'aircraft'; }, /list（aircraft）/);
  bad((t) => { t.gear[0].name = '無い砲'; }, /「無い砲」が data\/classes\.json/);
  bad((t) => { t.gear[0].nodes = []; }, /nodes/);
  bad((t) => { t.gear[0].nodes = ['eq-gun', 'eq-gun']; }, /nodes/);
  bad((t) => { t.gear[0].nodes = ['nothing']; }, /部分 nothing/);
  bad((t) => { t.gear[0].nodes = [s.parts.find((p) => p.kind === 'hull').node]; }, /船体/);
  bad((t) => { t.gear[0] = { equipment: 'CN-eq-nope', nodes: t.gear[0].nodes }; }, /CN-eq-nope/);
  assert.throws(() => gearOwners(new Map([['CN-cls-nope', {}]]), new Map()), /\.glb が無い/);
  // 表の無い艦級は、部分の名前だけ
  assert.deepEqual(gearFile(id, undefined, s, c, eqIds).gear, []);
  assert.deepEqual(GEAR_LISTS, ['armament', 'radar', 'fire_control', 'ew', 'sonar']);
  assert.equal(GEAR_DIR, 'profiles/gear');
});

// ---- 札 ----

test('札：同じ部分の行は 1 つにまとめ、武装・レーダー・射撃管制・電子戦・ソナーの順に並べる', () => {
  const lit = litItems(db, 'TW-cls-chengkung', files.get('TW-cls-chengkung'));
  const hf = lit.items.find((x) => /雄風/.test(x.label));
  assert.equal(hf.rows.length, 2, '雄風二型と三型は同じ発射筒');
  assert.equal(new Set(lit.items.map((x) => x.key)).size, lit.items.length);
  const order = lit.items.map((x) => GEAR_LISTS.indexOf(x.group));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  const html = litBarHtml(lit);
  assert.equal([...html.matchAll(/class="lit-chip"/g)].length, lit.items.length);
  assert.match(html, /aria-label="武装"/);
  for (const n of hf.nodes) assert.equal(lit.of.get(n), hf);
});

test('札：全部の艦級の札と中身が描け、欠けた値の跡が無い', () => {
  let n = 0;
  for (const [id, f] of files) {
    const lit = litItems(db, id, f);
    assert.ok(lit.items.length, id);
    for (const x of lit.items) {
      n++;
      const html = litCardHtml(db, id, lit, x);
      assert.ok(x.label && !/undefined|NaN|\[object|>null/.test(html + x.label), `${id} ${x.label}：${html}`);
      assert.match(html, /光っている所：/);
      assert.match(html, /形は(確かめた|一部推定|推定)/, `${id} ${x.label}`);
    }
  }
  assert.ok(n > 650, `${n}`);
});

test('札の名前：括弧の補足を落とし、口径だけの名には砲か魚雷発射管を足す', () => {
  assert.equal(shortGear('346B型 C/S 帯 AESA（4 面）'), '346B型 C/S 帯 AESA');
  assert.equal(shortGear('GJB 5860-2006（H/HT-1）汎用 VLS'), 'GJB 5860-2006 汎用 VLS');
  assert.equal(shortGear('光学（電子光学）射撃管制'), '光学射撃管制');
  assert.equal(shortGear('30 mm'), '30 mm 砲');
  assert.equal(shortGear('100 mm/56'), '100 mm/56 砲');
  assert.equal(shortGear('533 mm'), '533 mm 魚雷発射管');
  assert.equal(shortGear('（名）'), '（名）');
});

test('札の性能：3 つまで。割れは並べて割れと書き、前提（1 門・輸出型など）を添え、同じ項目を 2 度出さない', () => {
  const c = (v, o = {}) => ({ v, src: ['X'], conf: 'medium', ...o });
  assert.deepEqual(perfDigest({ perf: { caliber_mm: [c(30)], range_km: [c({ value: 3 }), c({ value: 4 })] } }), [
    { label: '射程', role: '', text: '3 km・4 km', split: true, conf: 'medium' }, { label: '口径', role: '', text: '30 mm', split: false, conf: 'medium' },
  ]);
  const two = perfDigest({ perf: { range_km: [c({ value: 24 })], range_m: [c({ value: 23130 })] } });
  assert.equal(two.length, 1);
  assert.deepEqual(perfDigest({ perf: {} }), []);
  assert.deepEqual(perfDigest({}), []);
  // 前提の付いた値しか無ければ前提を添える（連装砲の「1 門」の発射速度を、砲塔の値と読ませない）
  assert.deepEqual(perfDigest({ perf: { rate_rpm: [c(200, { role: '1 門' })] } })[0], { label: '発射速度', role: '1 門', text: '200 発/分', split: false, conf: 'medium' });
  // 艦載型の値を先に、無ければ輸出型の値を前提と一緒に
  const ns = '輸出型';
  assert.equal(perfDigest({ perf: { range_km: [c({ value: 50 }, { role: ns })] } })[0].role, ns);
  const mix = perfDigest({ perf: { range_km: [c({ value: 50 }, { role: ns }), c({ value: 80 }, { role: '最大' }), c({ value: 90 })] } })[0];
  assert.deepEqual([mix.role, mix.text], ['', '90 km ほか']);
  assert.equal(perfDigest({ perf: { range_km: [c({ value: 50 }, { role: ns }), c({ value: 80 }, { role: '最大' })] } })[0].role, '最大');
  // 前提が装備自身の名の値は、前提の無い値と並べる（YJ-62 の射程 400 km と 300 km は割れ）
  const yj = perfDigest(raw.equipment.find((e) => e.id === 'CN-eq-YJ-62')).find((x) => x.label === '射程');
  assert.ok(yj.split && yj.role === '' && /400/.test(yj.text) && /300/.test(yj.text), yj.text);
  const twin = raw.equipment.find((e) => e.perf?.rate_rpm?.length && e.perf.rate_rpm.every((x) => /1 門/.test(x.role ?? '')));
  assert.match(perfDigest(twin).find((x) => x.label === '発射速度').role, /1 門/);
});

test('札の性能：確度は、出している値の中で一番低い物（隠れた値と文字の順に引きずられない）', () => {
  const c = (value, conf, o = {}) => ({ v: { value }, src: ['X'], conf, ...o });
  const conf = (...cs) => perfDigest({ perf: { range_km: cs } })[0].conf;
  assert.equal(conf(c(10, 'high'), c(12, 'medium'), c(14, 'low')), 'medium', '3 つ目（ほか）の低は数えない');
  assert.equal(conf(c(10, 'high'), c(12, 'low')), 'low');
  assert.equal(conf(c(10, 'low'), c(10, 'medium')), 'medium', '同じ値の出典は、一番高い確度で支えられる');
});

test('札の名前と数：同じ名の値を全部並べる（前後の VLS・艦ごとの数・出典の割れ・選べる積み方）', () => {
  const card = (id, re) => { const lit = litItems(db, id, files.get(id)), x = lit.items.find((y) => re.test(y.label)); return litCardHtml(db, id, lit, x).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); };
  assert.match(card('US-cls-DDG51-III', /^Mk 41/), /Mk 41 VLS（前部）.*32 セル.*Mk 41 VLS（後部）.*64 セル/);
  assert.match(card('CN-cls-054B', /^H\/AKJ-16/), /1・2 番艦.*32 セル.*3 番艦以降.*48 セル/);
  assert.match(card('KR-cls-KDX-III', /^SSM-700K/), /×4 .*割れ.*×2 .*割れ/);
  assert.match(card('TW-cls-chengkung', /雄風/), /雄風二型 ×4 .*いずれか：雄風二型 8 雄風二型 ×8/);
  assert.match(card('US-cls-DDG51-IIA', /^ファランクス/), /DDG-79〜84 .*×2 .*DDG-85 以降 .*×1/);
  // 割れの相手が別の名のときは、何の割れかが分かるよう、まとまりの名を出す
  assert.match(card('TW-cls-chengkung', /^Mk 75/), /76 mm Mk 75 76 mm 砲.*割れ/);
  assert.match(card('CN-cls-054', /^HQ-10/), /2020/, '載せ替えの期間');
  // 全部の艦級で、一覧の行の数字が札にもある
  for (const [id, f] of files) {
    const lit = litItems(db, id, f), cls = rows.get(id);
    for (const x of lit.items) for (const r of x.rows.filter((y) => y.list)) {
      const all = r.list === 'armament' ? cls.armament : cls.sensors[r.list], vals = rowValues(all, r.name);
      const want = new Set(all.filter((c) => c.v.name === r.name).map((c) => JSON.stringify([c.v, c.qualifier ?? ''])));
      assert.deepEqual(new Set(vals.map((v) => JSON.stringify([v.c.v, v.c.qualifier ?? '']))), want, `${id} ${r.name}`);
    }
  }
});

test('札：装備の表に無い部分は名前だけ。文字は esc に通す', () => {
  const lit = litItems(db, 'CN-cls-055', files.get('CN-cls-055'));
  const node = files.get('CN-cls-055').parts.find(([n]) => !lit.of.has(n))[0];
  const p = plainItem(lit, node);
  assert.equal(p.rows.length, 0);
  assert.ok(litCardHtml(db, 'CN-cls-055', lit, p).includes(p.label));
  assert.equal(plainItem(lit, 'hull'), null);
  const X = '"><img src=x onerror=alert(1)>';
  const evil = { parts: [['n1', X, 'e', X], ['n2', X, 'e', 'C']], gear: [{ list: 'armament', name: 'H/PJ-45 130 mm', n: [0] }, { list: 'armament', name: X, n: [1] }, { equipment: X, n: [1] }] };
  const l2 = litItems(db, 'CN-cls-055', evil);
  assert.equal(l2.items.length, 1, 'データに無い名前の行は出さない');
  for (const h of [litBarHtml(l2), litCardHtml(db, 'CN-cls-055', l2, l2.items[0]), litCardHtml(db, 'CN-cls-055', l2, plainItem(l2, 'n2'))]) assert.ok(!h.includes('<img'), h);
  for (const f of [null, {}, { parts: 'x', gear: 3 }, { parts: [1], gear: [{}] }]) assert.equal(litItems(db, 'CN-cls-055', f).items.length, 0);
});

test('一覧の「立体で見る」：対応表にある行にだけ出し、押すと同じ名の装備が見つかる', () => {
  const html = bookBody(db, 'CN-cls-055');
  const names = [...html.matchAll(/data-lit-list="(\w+)" data-lit-name="([^"]+)"/g)].map((m) => [m[1], m[2]]);
  const want = gears.get('CN-cls-055').gear.filter((g) => g.list);
  assert.deepEqual(new Set(names.map(([l, n]) => `${l}|${n}`)), new Set(want.map((g) => `${g.list}|${g.name}`)));
  const lit = litItems(db, 'CN-cls-055', files.get('CN-cls-055'));
  for (const [l, n] of names) assert.ok(findItem(lit, l, n), n);
  assert.equal(findItem(lit, 'radar', '無い'), null);
  assert.equal(litExtra(db, 'CN-cls-nope', 'armament'), undefined);
  assert.match(html, /aria-label="立体で見る：HHQ-10"/, '読み上げで、どの装備のボタンか分かる');
  // 側面図に替わった端末では、開く立体が無いのでボタンも消す
  assert.match(read('site/js/holo.js'), /querySelectorAll\('\.lit-go'\)[^\n]*remove\(\)/);
});

// ---- 描く側 ----

/** 艦の見本：船体の箱の上に、中央の家・左舷の箱・右舷の箱（家の陰） */
function viewer() {
  const T = nodeThree(ROOT), G = new T.Group();
  const add = (name, x, y, z, w, h, d) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); const m = new T.Mesh(g); m.name = name; G.add(m); };
  add('hull', 0, 0, 0, 100, 6, 14); add('sup', 0, 7, 0, 20, 8, 10); add('eq-port', 20, 5, -5, 3, 3, 3); add('eq-star', 20, 5, 5, 3, 3, 3); add('eq-gun', 40, 5, 0, 2, 2, 2);
  const camera = new T.PerspectiveCamera(30, 1.6, 0.5, 6000);
  camera.position.set(0, 300, 0.01); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const v = { T, camera, cur: { G, L: 100 }, post: { uniforms: { uHi: { value: 0 }, uDim: { value: 0 }, tH: { value: null } } }, target: new T.Vector3() };
  v.lit = new Lit(v); v.litOf = () => v.lit; v.lit.setSize(800, 500, 1);
  return v;
}
/** 空間の点が、画面のどこ（px）に見えるか（仕上げの絵の歪みを戻して） */
function screen(v, x, y, z, w = 800, h = 500) {
  const p = new v.T.Vector3(x, y, z).project(v.camera), u = (p.x + 1) / 2, q = (p.y + 1) / 2;
  let a = u, b = q;
  for (let i = 0; i < 20; i++) { const [lu, lv] = lens(a, b); a += u - lu; b += q - lv; }
  return [a * w, (1 - b) * h];
}

test('光らせる：選んだ部分だけの絵を足し、明るさが上がり、やめると消えて片づく', () => {
  const v = viewer(), l = v.lit;
  assert.equal(l.set(['nothing']), false);
  assert.equal(l.set(['eq-gun']), true);
  assert.equal(v.post.uniforms.uDim.value, 0, '描く前は今までの絵のまま');
  for (let i = 0; i < 60; i++) l.step(1 / 30, i / 30, false);
  assert.ok(v.post.uniforms.uDim.value > 0.98 && v.post.uniforms.uHi.value > 0.75);
  assert.ok(l.scene.children.includes(l.group));
  l.set(null);
  for (let i = 0; i < 60; i++) l.step(1 / 30, i / 30, false);
  assert.equal(v.post.uniforms.uDim.value, 0);
  assert.equal(l.group, null, '光る絵を残さない');
  // 動きを減らす設定：すぐ変わり、脈打たない
  l.set(['eq-port']); l.step(0, 99, true);
  assert.equal(v.post.uniforms.uHi.value, 1);
  l.reset();
  assert.equal(v.post.uniforms.uDim.value, 0);
});

test('押した所：見えている部分を引き、装備の近くは少し外れても拾う。船体と何も無い所を分ける', () => {
  const v = viewer(), has = (n) => n.startsWith('eq-');
  const at = (x, y, z, dx = 0, reach = 20) => { const [a, b] = screen(v, x, y, z); return v.lit.pick(a + dx, b, 800, 500, has, reach); };
  assert.equal(at(40, 6, 0), 'eq-gun');
  assert.equal(at(0, 11, 0), 'sup');
  assert.equal(at(-40, 3, 0), 'hull');
  assert.equal(v.lit.pick(5, 5, 800, 500, has), null);
  const [x0] = screen(v, 41, 6, 0), [x1] = screen(v, 40, 6, 0);
  assert.equal(at(40, 6, 0, x0 - x1 + 9), 'eq-gun', '砲の横 9px');
  assert.equal(at(40, 6, 0, x0 - x1 + 9, 5), 'hull', 'マウスは狭く');
  // 押した所の計算は、仕上げの絵の歪みと同じ式
  assert.match(read('site/js/holo.js'), /uv=\.5\+c\*\(1\.\+\.035\*dot\(c,c\)\)/);
});

test('寄る視点：片舷の装備はその舷から見る。斜め上から、艦の 5 分の 1 より狭くは映さない', () => {
  const v = viewer(), T = v.T, from = new T.Vector3(80, 60, 90), o = new T.Vector3();
  v.lit.set(['eq-port']);
  const a = v.lit.aim(from, o, 30, 1.6);
  assert.ok(a.position.z < a.target.z, '左舷の装備は左舷から');
  assert.ok(a.position.x > a.target.x, '前後の向きは保つ');
  v.lit.set(['eq-star']);
  assert.ok(v.lit.aim(from, o, 30, 1.6).position.z > 0);
  v.lit.set(['eq-gun']);
  const c = v.lit.aim(from, o, 30, 1.6);
  assert.ok(c.position.y > 10, '海面より上');
  const wide = 2 * Math.tan(Math.PI / 12) * c.position.distanceTo(c.target);
  assert.ok(wide > 20 && wide < 100, `${wide}`);
});

test('寄る視点：離れた装備も、札に隠れない所に全部が収まる。見る所は艦から離れない', () => {
  const v = viewer(), T = v.T;
  v.cur.G.children.find((m) => m.name === 'eq-port').geometry.translate(-60, 0, 0); // 艦尾の左舷と、艦首の砲
  for (const [aspect, safe] of [[0.5, { x0: -1, x1: 1, y0: -0.1, y1: 0.86 }], [2.1, { x0: -1, x1: 0.28, y0: -0.4, y1: 1 }], [1.6, undefined]]) {
    v.lit.set(['eq-port', 'eq-gun']);
    const { position, target } = v.lit.aim(new T.Vector3(80, 60, 90), new T.Vector3(), 40, aspect, safe), s = safe ?? { x0: -1, x1: 1, y0: -1, y1: 1 };
    const cam = new T.PerspectiveCamera(40, aspect, 0.5, 6000);
    cam.position.copy(position); cam.lookAt(target); cam.updateMatrixWorld();
    for (const b of v.lit.boxes) for (const q of [b.min, b.max]) {
      const p = q.clone().project(cam);
      assert.ok(p.x > s.x0 && p.x < s.x1 && p.y > s.y0 && p.y < s.y1, `${aspect}：${p.x.toFixed(2)}, ${p.y.toFixed(2)}`);
    }
    assert.ok(target.y >= -4.01 && target.y <= 12.01, `${target.y}`);
  }
  // 小さく映る 2 か所に目印の輪。大きく映れば消える
  v.lit.step(1, 1, true);
  assert.equal(v.lit.marks.length, 2);
  v.camera.position.set(0, 2000, 0.01); v.lit.sizeRings(v.camera);
  assert.equal(v.lit.rings.geometry.attributes.aS.getX(0), 1);
  v.camera.position.set(-40, 40, 0.01); v.lit.sizeRings(v.camera);
  assert.equal(v.lit.rings.geometry.attributes.aS.getX(0), 0);
});

// ---- 枠の中の繋ぎ ----

function panel(opts = {}) {
  const v = opts.v ?? viewer();
  const file = { parts: [['sup', '中央の家', 's', 'B'], ['eq-port', '左舷の発射機', 'e', 'B'], ['eq-star', '右舷の発射機', 'e', 'C'], ['eq-gun', '主砲', 'e', 'A']], gear: [{ list: 'armament', name: 'H/PJ-45 130 mm', n: [3] }, { list: 'armament', name: 'HHQ-10', n: [1, 2] }] };
  const chip = (i) => ({ i, attrs: {}, offsetLeft: i * 100, offsetWidth: 90, dataset: { litI: String(i) }, setAttribute(k, x) { this.attrs[k] = x; }, focus() { log.push(`focus${i}`); } });
  const chips = [chip(0), chip(1)], log = [];
  const card = { hidden: true, innerHTML: '' }, hint = { hidden: false };
  const bar = { clientWidth: 300, scrollLeft: 0, querySelectorAll: () => chips, querySelector: (s) => chips[Number(/"(-?\d+)"/.exec(s)[1])] ?? null };
  const box = { hidden: true, innerHTML: '', querySelector: (s) => ({ '.lit-card': card, '.lit-hint': hint, '.lit-bar': bar })[s] };
  const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 500 }) };
  let t = 0;
  const p = mountLit({ dlg: { querySelector: (s) => (s === '.lit' ? box : null) }, v, db, cls: 'CN-cls-055', file: 'file' in opts ? opts.file : file, canvas, win: { performance: { now: () => t } }, reduce: true, goTo: () => log.push('go'), stop: () => log.push('stop'), base: () => ({ position: v.camera.position, target: v.target }), want: opts.want });
  const press = (sel) => box.onclick({ target: { closest: (s) => (s === sel ? chips[0] : null) } });
  const chipClick = (i) => box.onclick({ target: { closest: (s) => (s === '.lit-chip' ? chips[i] : null) } });
  const tap = ([x, y], { move = 0, ms = 100, two = false } = {}) => {
    canvas.onpointerdown({ pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y });
    if (two) canvas.onpointerdown({ pointerId: 2, isPrimary: false, button: 0, clientX: x + 50, clientY: y });
    t += ms;
    canvas.onpointerup({ pointerId: 1, clientX: x + move, clientY: y, pointerType: 'touch' });
  };
  return { v, p, box, card, hint, chips, log, canvas, press, chipClick, tap };
}

test('枠：札を押すと光らせて寄り、もう 1 度か × でやめて、押した札へ戻る', () => {
  const f = panel();
  assert.equal(f.box.hidden, false);
  f.chipClick(1);
  assert.deepEqual(f.v.lit.nodes, ['eq-port', 'eq-star']);
  assert.deepEqual(f.log, ['stop', 'go']);
  assert.equal(f.chips[1].attrs['aria-pressed'], 'true');
  assert.equal(f.chips[0].attrs['aria-pressed'], 'false');
  assert.ok(!f.card.hidden && f.hint.hidden && f.card.innerHTML.includes('HHQ-10'));
  assert.deepEqual(f.p.want(), { key: 'eq-port|eq-star' });
  f.chipClick(1);
  assert.ok(f.card.hidden && !f.hint.hidden);
  assert.equal(f.v.lit.nodes, null);
  assert.equal(f.p.want(), null);
  f.chipClick(0);
  f.press('.lit-x');
  assert.ok(f.card.hidden);
  assert.equal(f.log.at(-1), 'focus0');
  f.p.close();
  assert.equal(f.box.onclick, null);
  assert.equal(f.canvas.onpointerup, null);
});

test('枠：立体を押すと、その装備を光らせる（視点は動かさない）。なぞり・長押し・2 本指では選ばない', () => {
  const f = panel(), gun = screen(f.v, 40, 6, 0), sup = screen(f.v, 0, 11, 0), sea = [5, 5];
  f.tap(gun, { move: 30 }); assert.ok(f.card.hidden, 'なぞり');
  f.tap(gun, { ms: 900 }); assert.ok(f.card.hidden, '長押し');
  f.tap(gun, { two: true }); assert.ok(f.card.hidden, '2 本指');
  f.tap(gun);
  assert.ok(f.card.innerHTML.includes('H/PJ-45 130 mm'));
  assert.deepEqual(f.log, [], '視点は動かさない');
  assert.equal(f.chips[0].attrs['aria-pressed'], 'true');
  f.tap(sup);
  assert.ok(f.card.innerHTML.includes('中央の家') && f.chips[0].attrs['aria-pressed'] === 'false');
  f.tap(sea);
  assert.ok(f.card.hidden, '何も無い所で消す');
});

test('枠：一覧から開いたときは始めから光らせる。描き場が戻ったときも同じ物を光らせる。表が読めなければ断る', () => {
  const a = panel({ want: { list: 'armament', name: 'HHQ-10' } });
  assert.deepEqual(a.v.lit.nodes, ['eq-port', 'eq-star']);
  assert.ok(a.log.includes('go'));
  const b = panel({ want: { key: 'sup' } });
  assert.deepEqual(b.v.lit.nodes, ['sup'], '装備でない部分も戻る');
  const c = panel({ file: null, want: { list: 'armament', name: 'HHQ-10' } });
  assert.equal(c.p, null);
  assert.ok(!c.box.hidden && c.box.innerHTML.includes('読み込めませんでした'));
  const e = panel({ file: null });
  assert.equal(e.p, null);
  assert.ok(e.box.hidden, '頼まれていなければ何も出さない');
  assert.match(read('site/js/holo.js'), /mountHoloDialog\(st\.dlg, st\.cls, st\.lit\?\.want\(\)\)/);
  assert.match(read('site/js/holo.js'), /st\.lit\?\.close\(\)/, '枠を閉じたら片づける');
});

test('枠の link：枠を閉じ、積んだ履歴を戻してから移る。押したボタンへは戻さない。一覧から開いたら、そのボタンへ戻る', () => {
  const listeners = {}, calls = [], pops = [];
  const dlg = {
    open: false, dataset: {}, innerHTML: '', classList: { toggle() {}, remove() {} }, setAttribute() {}, addEventListener: (k, f) => { listeners[k] = f; },
    showModal() { this.open = true; }, close() { this.open = false; listeners.close(); }, querySelector: () => ({ focus() {} }),
  };
  let made = false;
  const doc = { querySelector: () => (made ? dlg : null), createElement: () => dlg, body: { appendChild() { made = true; } }, contains: () => true };
  const win = { history: { state: null, pushState: () => calls.push('push'), back: () => calls.push('back') }, addEventListener: (k, f, o) => { assert.ok(k === 'popstate' && o.once); pops.push(f); } };
  const hooks = { mount: (_, c, want) => calls.push(['mount', c, want]), unmount: () => calls.push('unmount'), leave: (h) => calls.push(['leave', h]) };
  const opener = { focus: () => calls.push('focus') }, fig = { dataset: { holo: 'CN-cls-055' }, querySelector: () => null }, want = { list: 'armament', name: 'HHQ-10' };
  const open = () => openProfile(doc, fig, db, () => '055', win, hooks, { opener, want });
  const link = { getAttribute: () => '#/book/CN-eq-HHQ-10' }, on = (sel) => ({ closest: (s) => (s === sel ? link : null) });
  open();
  assert.deepEqual(calls, ['push', ['mount', 'CN-cls-055', want]]);
  let stopped = 0;
  listeners.click({ target: on('a[href^="#"]'), ctrlKey: true, preventDefault: () => stopped++ });
  assert.ok(dlg.open && !stopped, '新しいタブで開く操作は、ブラウザに任せる');
  listeners.click({ target: on('a[href^="#"]'), preventDefault: () => stopped++ });
  assert.ok(!dlg.open && stopped === 1);
  assert.deepEqual(calls.slice(2), ['unmount', 'back'], '履歴が戻るまで移らない');
  pops[0]();
  assert.deepEqual(calls.at(-1), ['leave', '#/book/CN-eq-HHQ-10']);
  assert.ok(!calls.includes('focus'));
  open();
  dlg.close();
  assert.equal(calls.at(-1), 'focus');
});

test('見た目：札と × は押せる大きさ。札は横に送れ、立体の操作を妨げない', () => {
  const css = read('site/css/site.css');
  assert.match(css, /\.lit-chip \{[^}]*min-height: 40px/);
  assert.match(css, /\.lit-x \{[^}]*width: 44px; height: 44px/);
  assert.match(css, /\.lit-bar \{[^}]*overflow-x: auto[^}]*pointer-events: auto/);
  assert.match(css, /\.lit-card \{[^}]*max-height: 34dvh; overflow: auto/);
  const h = holoDialogHtml(db.holo.get('CN-cls-055'), '055');
  assert.ok(h.indexOf('class="lit" hidden') < h.indexOf('class="holo-bar"'));
});
