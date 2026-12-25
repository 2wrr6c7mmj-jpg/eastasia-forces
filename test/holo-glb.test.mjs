// 艦級の立体を glTF（.glb）から出す土台の試験（scripts/glb.mjs・scripts/holo.mjs の holoGlb・site/js/holo-glb.js・site/js/holo.js の読み込み）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, mkdtempSync, rmSync, cpSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import vm from 'node:vm';
import { glbStats, glbRange, parseGlb, encodeGlb, boxTris } from '../scripts/glb.mjs';
import {
  buildHolo, holoGlb, threeBundle, gltfBundle, GLB_MAX_BYTES, GLB_SIZE_TOL, GLB_SUB_SPAN_MAX, GLB_SUB_BEAM_LEGACY, GLB_SQUARE_RIG, GLB_YARD_SPAN_MAX, HOLO_MAX_TRIS, GLB_DIR, GLB_KINDS, HOLO_DIR, VENDOR_DIR,
} from '../scripts/holo.mjs';
import { buildGlbHolo, lineLod } from '../site/js/holo-glb.js';
import { buildHolo as buildShape } from '../site/js/holo-geom.js';
import { holoHtml, holoCaptionHtml, isLocalGlb } from '../site/js/profile.js';
import { Viewer, setupHolo, loadModel, loadGltf, setGlbCaption, lineScale, outerPoints } from '../site/js/holo.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const ships = readJson('profiles/holo/ships.json');
const classIds = new Set(readJson('data/classes.json').map((c) => c.id));
const CLS = 'CN-cls-052C';
const S = ships.find((s) => s.id === CLS);

/** 052C の大きさに合わせた小さな試験用の形：船体・上部構造・装備 */
const hull = () => ({ name: 'hull', tris: boxTris([0, -5, -S.B / 2], [S.L, 8, S.B / 2]) });
const sup = () => ({ name: 'sup', tris: boxTris([60, 8, -5], [90, 22, 5]) });
const eq = () => ({ name: 'eq-gun', parent: 'sup', tris: boxTris([95, 8, -1], [99, 11, 1]) });
const goodGlb = () => encodeGlb([hull(), sup(), { name: 'eq-gun', tris: boxTris([95, 8, -1], [99, 11, 1]) }]);
const goodSide = () => ({
  class: CLS,
  sources: [
    { id: 'M1', kind: 'drawing', name: '模型の説明書（試験用）', url: 'https://example.com/manual', license: '試験用' },
    { id: 'E1', kind: 'analysis', name: '運営の推定' },
  ],
  src: 'M1', conf: 'B',
  parts: [
    { node: 'hull', kind: 'hull', name: '船体', src: 'M1', conf: 'A' },
    { node: 'sup', kind: 'superstructure', name: '上部構造', src: 'M1', conf: 'B' },
    { node: 'eq-gun', kind: 'equipment', name: '装備', src: 'E1', conf: 'C' },
  ],
});
function editGlb(f, buf = goodGlb()) {
  {
    const { json, bin } = parseGlb(buf);
    f(json);
    const jb = Buffer.from(JSON.stringify(json).padEnd(Math.ceil(JSON.stringify(json).length / 4) * 4, ' '));
    const h = (len, t) => { const x = Buffer.alloc(8); x.writeUInt32LE(len, 0); x.writeUInt32LE(t, 4); return x; };
    const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jb.length + 8 + bin.length, 8);
    return Buffer.concat([head, h(jb.length, 0x4e4f534a), jb, h(bin.length, 0x004e4942), bin]);
  }
}
const fails = (buf, side, re, s = S) => assert.throws(() => holoGlb(buf, side, s, {}), re);

test('.glb：入れ物を読み、節ごとの範囲・三角形の数・全体の範囲を出す。親の変換も掛ける', () => {
  const st = glbStats(goodGlb());
  assert.equal(st.tris, 36);
  assert.deepEqual(st.min, [0, -5, -S.B / 2].map(Math.fround));
  assert.equal(st.max[1], 22);
  assert.deepEqual(st.nodes.map((n) => n.name), ['hull', 'sup', 'eq-gun']);
  // 親の変換（translation）を子の範囲に掛ける
  const moved = glbStats(encodeGlb([{ name: 'p', translation: [10, 0, 0], tris: boxTris([0, 0, 0], [1, 1, 1]) }, { name: 'c', parent: 'p', tris: boxTris([0, 0, 0], [1, 1, 1]) }]));
  assert.deepEqual(moved.nodes.find((n) => n.name === 'c').min, [10, 0, 0]);
  // 崩れた入れ物
  const b = goodGlb();
  assert.throws(() => parseGlb(b.subarray(0, 30)), /長さ|切れ|崩れ/);
  assert.throws(() => parseGlb(Buffer.concat([Buffer.from('xxxx'), b.subarray(4)])), /印/);
});

test('.glb：画像・拡張・動き・名前の無い節・index の外・三角形でない面は止める', () => {
  const edit = editGlb;
  assert.throws(() => glbStats(edit((j) => { j.images = [{ uri: 'a.png' }]; })), /画像/);
  assert.throws(() => glbStats(edit((j) => { j.extensionsRequired = ['KHR_draco_mesh_compression']; })), /拡張/);
  assert.throws(() => glbStats(edit((j) => { j.animations = [{}]; })), /動き/);
  assert.throws(() => glbStats(edit((j) => { delete j.nodes[0].name; })), /名前が無い/);
  assert.throws(() => glbStats(edit((j) => { j.meshes[0].primitives[0].mode = 1; })), /三角形でない/);
  assert.throws(() => glbStats(edit((j) => { j.accessors[0].count = 99999; })), /外を読む/);
});

test('.glb：BIN の外を取りに行く uri・拡張（extensionsUsed・どこかの extensions）・VEC3 の float でない位置・整数でない index を止める', () => {
  assert.throws(() => glbStats(editGlb((j) => { j.buffers[0].uri = 'https://evil.example/x.bin'; })), /uri/);
  assert.throws(() => glbStats(editGlb((j) => { j.buffers.push({ byteLength: 4 }); })), /uri か 2 つ目/);
  assert.throws(() => glbStats(editGlb((j) => { j.extensionsUsed = ['KHR_lights_punctual']; })), /拡張.*使う/);
  assert.throws(() => glbStats(editGlb((j) => { j.nodes[0].extensions = { EXT_mesh_gpu_instancing: {} }; })), /extensions/);
  assert.throws(() => glbStats(editGlb((j) => { j.materials = [{ extensions: { KHR_materials_emissive_strength: {} } }]; })), /extensions/);
  assert.throws(() => glbStats(editGlb((j) => { j.accessors[0].type = 'VEC2'; })), /VEC3 の float/);
  assert.throws(() => glbStats(editGlb((j) => { j.accessors[0].componentType = 5123; })), /VEC3 の float/);
  assert.throws(() => glbStats(editGlb((j) => { j.accessors[0].max = [1, 2, null]; })), /有限/);
  assert.throws(() => glbStats(editGlb((j) => { delete j.accessors[0].min; })), /有限/);
  // index の型
  const idx = encodeGlb([{ name: 'hull', verts: [[0, -1, -1], [1, 0, 1], [0, 1, 0]], idx: [0, 1, 2] }]);
  assert.doesNotThrow(() => glbStats(idx));
  assert.throws(() => glbStats(editGlb((j) => { j.accessors[1].componentType = 5126; }, idx)), /index が SCALAR の整数/);
  assert.throws(() => glbStats(editGlb((j) => { j.accessors[1].type = 'VEC2'; }, idx)), /index が SCALAR の整数/);
});

test('.glb の確かめ：船体の下の端が水線より下でなければ止める（全体が浮いた座標を弾く）', () => {
  const lift = encodeGlb([{ name: 'hull', tris: boxTris([0, 0, -S.B / 2], [S.L, 13, S.B / 2]) }, sup(), { name: 'eq-gun', tris: boxTris([95, 8, -1], [99, 11, 1]) }]);
  fails(lift, goodSide(), /船体の下の端は水線より下/);
});

test('.glb の確かめ：正しい物は通り、出典と確度が部分ごとに一覧の行になる（C は推定、B は一部推定）', () => {
  const r = holoGlb(goodGlb(), goodSide(), S, {});
  assert.equal(r.tris, 36);
  assert.deepEqual(r.meta.est, ['装備']);
  assert.deepEqual(r.meta.part, ['上部構造']);
  assert.equal(r.meta.conf, 'B');
  assert.match(r.meta.text, /最後に形を決めた材料は 模型の説明書（試験用）（試験用）/);
  assert.match(r.meta.text, /船体 A・上部構造 B・装備 C/);
  assert.match(r.meta.note, /推定の部分（確度 C）：装備/);
  assert.match(r.meta.note, /一部推定の部分（確度 B）：上部構造/);
  assert.deepEqual(r.meta.links, [['模型の説明書（試験用）', 'https://example.com/manual']]);
  assert.deepEqual(Object.keys(GLB_KINDS), ['hull', 'superstructure', 'equipment']);
});

test('.glb の確かめ：全長・全幅・艦尾・水線・喫水がデータの諸元と合わなければ止める（5%）', () => {
  assert.equal(GLB_SIZE_TOL, 0.05);
  const L = S.L, B = S.B;
  const rest = [sup(), { name: 'eq-gun', tris: boxTris([95, 8, -1], [99, 11, 1]) }];
  const make = (x0, x1, z) => encodeGlb([{ name: 'hull', tris: boxTris([x0, -5, -z], [x1, 8, z]) }, ...rest]);
  // 4% 長いのは通る、6% は止まる
  assert.doesNotThrow(() => holoGlb(make(0, L * 1.04, B / 2), goodSide(), S, {}));
  fails(make(0, L * 1.06, B / 2), goodSide(), /全長.*5%/);
  fails(make(0, L * 0.94, B / 2), goodSide(), /全長.*5%/);
  fails(make(0, L, B * 0.6), goodSide(), /全幅.*5%/);
  // 艦尾が 0 でない（艦の中央を 0 にした座標。全体を同じだけずらして長さは合わせる）
  const shifted = encodeGlb([{ name: 'hull', translation: [-L / 2, 0, 0], tris: boxTris([0, -5, -B / 2], [L, 8, B / 2]) }, { ...rest[0], translation: [-L / 2, 0, 0] }, { ...rest[1], translation: [-L / 2, 0, 0] }]);
  fails(shifted, goodSide(), /艦尾の端/);
  // 全体が水面の下（y の向き違い）・深すぎる喫水
  fails(encodeGlb([{ name: 'hull', tris: boxTris([0, -20, -B / 2], [L, -1, B / 2]) }, sup(), { name: 'eq-gun', tris: boxTris([95, 8, -1], [99, 11, 1]) }]), goodSide(), /水線 0/);
});

// ---- 潜水艦の全幅：艇体（船体の部分）の幅で見る ----
const SUB = ships.find((s) => s.id === 'US-cls-SSN21');
/** 潜水艦の試験用の形：艇体（半幅 hz）・司令塔・潜舵（全体の幅 span。planeParent を付ければその節の子にする） */
const subGlb = (hz, span, { s = SUB, planeParent } = {}) => encodeGlb([
  { name: 'hull', tris: boxTris([0, -5, -hz], [s.L, 3, hz]) },
  { name: 'sup', tris: boxTris([60, 3, -1.5], [72, 10, 1.5]) },
  { name: 'eq-gun', ...(planeParent ? { parent: planeParent } : {}), tris: boxTris([80, 0, -span / 2], [84, 0.4, span / 2]) },
]);
const subSide = (id = SUB.id) => ({ ...goodSide(), class: id });

test('.glb：節の並びとその子孫だけの範囲を出す（glbRange）。親の変換も掛かり、面の無い並びは null', () => {
  const st = glbStats(encodeGlb([
    { name: 'hull', tris: boxTris([0, -5, -6], [100, 3, 6]) },
    { name: 'keel', parent: 'hull', translation: [0, -1, 0], tris: boxTris([10, -5, -1], [20, -4, 1]) },
    { name: 'planes', tris: boxTris([80, 0, -9], [84, 1, 9]) },
  ]));
  const r = glbRange(st, ['hull']);
  assert.deepEqual(r.nodes, ['hull', 'keel']);
  assert.deepEqual([r.min, r.max], [[0, -6, -6], [100, 3, 6]]);
  assert.deepEqual(glbRange(st, ['planes']).max, [84, 1, 9]);
  assert.deepEqual(glbRange(st, ['hull', 'planes']).min, [0, -6, -9]);
  assert.deepEqual(glbRange(st, ['none']), { min: null, max: null, nodes: [] });
  // 全体の範囲は変わらない（潜舵を含む）
  assert.equal(st.max[2] - st.min[2], 18);
});

test('.glb の確かめ（潜水艦）：艇体の幅がデータの全幅から 5% を超えたら止まる（潜舵で全体の幅を合わせても通らない）', () => {
  assert.equal(SUB.sub, true);
  const B = SUB.B;
  fails(subGlb(B * 1.06 / 2, B), subSide(), /艇体の幅.*5%/, SUB);
  fails(subGlb(B * 0.94 / 2, B * 0.94), subSide(), /艇体の幅.*5%/, SUB);
  // 細い艇体に、潜舵の先を延ばして全体の幅だけデータの全幅に合わせた形（今までの確かめなら通った）
  fails(subGlb(B * 0.8 / 2, B), subSide(), /艇体の幅.*5%/, SUB);
  // 4% は通る
  assert.doesNotThrow(() => holoGlb(subGlb(B * 1.04 / 2, B), subSide(), SUB, {}));
  assert.doesNotThrow(() => holoGlb(subGlb(B * 0.96 / 2, B), subSide(), SUB, {}));
  // 潜舵を船体の部分の中（子の節）に入れると、艇体の幅に数えて止まる
  fails(subGlb(B / 2, B * 1.5, { planeParent: 'hull' }), { ...subSide(), parts: subSide().parts.slice(0, 2) }, /艇体の幅.*5%/, SUB);
});

test('.glb の確かめ（潜水艦）：潜舵・横舵が艇体より広くても、艇体の幅が合えば通る。注記は艇体の幅と書く', () => {
  const B = SUB.B;
  // シーウルフ級の図面の幅：艇体 12.2 m に潜舵 18.1 m
  const r = holoGlb(subGlb(12.2 / 2, 18.1), subSide(), SUB, {});
  assert.match(r.meta.note, /全長と艇体の幅（潜舵・横舵を除く）はデータの諸元と 5% 以内/);
  assert.doesNotThrow(() => holoGlb(subGlb(B / 2, B * 1.99), subSide(), SUB, {}));
  // 水上艦の注記は今までのまま
  assert.match(holoGlb(goodGlb(), goodSide(), S, {}).meta.note, /全長・全幅はデータの諸元と 5% 以内/);
});

test('.glb の確かめ（潜水艦）：全体の幅（潜舵・横舵を含む）がデータの全幅の 2 倍を超えたら止まる', () => {
  assert.equal(GLB_SUB_SPAN_MAX, 2);
  fails(subGlb(SUB.B / 2, SUB.B * 2.01), subSide(), /全体の幅.*2 倍を超える/, SUB);
  fails(subGlb(SUB.B / 2, SUB.B * 10), subSide(), /全体の幅.*2 倍を超える/, SUB);
});

test('.glb の確かめ（水上艦）：今までどおり .glb 全体の幅で止まる（船体の幅が合っていても、張り出した部品で止まる）', () => {
  assert.notEqual(S.sub, true);
  const B = S.B;
  const wide = (span) => encodeGlb([hull(), sup(), { name: 'eq-gun', tris: boxTris([95, 8, -span / 2], [99, 11, span / 2]) }]);
  fails(wide(B * 1.5), goodSide(), /全幅 .*（z の幅）が、データの全幅 .* から 5% を超えて離れる/);
  fails(wide(B * 1.06), goodSide(), /全幅.*5%/);
  assert.doesNotThrow(() => holoGlb(wide(B * 1.04), goodSide(), S, {}));
  // 同じ形でも、潜水艦の行なら通る（潜水艦かどうかは立体のデータの sub で決まる）
  assert.doesNotThrow(() => holoGlb(wide(B * 1.5), goodSide(), { ...S, sub: true }, {}));
});

test('.glb の確かめ（潜水艦）：艇体の幅で見ない艦級（GLB_SUB_BEAM_LEGACY）は今までどおり全体の幅で見る。一覧は、要る艦級だけ', () => {
  for (const id of GLB_SUB_BEAM_LEGACY) {
    const s = ships.find((x) => x.id === id);
    assert.ok(s?.sub === true, `${id} が潜水艦の立体のデータに無い`);
    // 今までの確かめ：細い艇体でも全体の幅が合えば通り、全体が広ければ止まる
    assert.doesNotThrow(() => holoGlb(subGlb(s.B * 0.8 / 2, s.B, { s }), subSide(id), s, {}));
    fails(subGlb(s.B / 2, s.B * 1.5, { s }), subSide(id), /全幅.*5%/, s);
    // 実の .glb の艇体の幅がデータの全幅と 5% 以内で合うようになったら、一覧から外す
    const st = glbStats(readFileSync(join(ROOT, GLB_DIR, `${id}.glb`)));
    const hr = glbRange(st, readJson(`${GLB_DIR}/${id}.json`).parts.filter((p) => p.kind === 'hull').map((p) => p.node));
    assert.ok(Math.abs(hr.max[2] - hr.min[2] - s.B) > s.B * GLB_SIZE_TOL, `${id}：艇体の幅がデータの全幅と合っている。GLB_SUB_BEAM_LEGACY から外す`);
  }
});

test('.glb の確かめ（横帆の帆船）：船体の幅で見て、帆の桁は船体より広くてよい（上限あり）。一覧は、要る艦級だけ', () => {
  for (const id of GLB_SQUARE_RIG) {
    const s = ships.find((x) => x.id === id);
    assert.ok(s && s.sub !== true, `${id} が水上艦の立体のデータに無い`);
    const g = (hz, span) => subGlb(hz, span, { s });
    assert.match(holoGlb(g(s.B / 2, s.B * (GLB_YARD_SPAN_MAX - 0.01)), subSide(id), s, {}).meta.note, /全長と船体の幅（帆の桁を除く）はデータの諸元と 5% 以内/);
    fails(g(s.B * 0.8 / 2, s.B), subSide(id), /艇体の幅.*5%/, s);
    fails(g(s.B / 2, s.B * (GLB_YARD_SPAN_MAX + 0.01)), subSide(id), /全体の幅.*帆の桁.*倍を超える/, s);
    // 実の .glb の全体の幅がデータの全幅と 5% 以内で合うなら、一覧から外す
    const st = glbStats(readFileSync(join(ROOT, GLB_DIR, `${id}.glb`)));
    assert.ok(st.max[2] - st.min[2] > s.B * (1 + GLB_SIZE_TOL), `${id}：全体の幅がデータの全幅と合っている。GLB_SQUARE_RIG から外す`);
  }
});

test('.glb の確かめ：出典・確度・部分の節の食い違いを止める（出典は最後に形を決めた材料 1 つ）', () => {
  const g = goodGlb();
  const side = (f) => { const s = goodSide(); f(s); return s; };
  fails(g, side((s) => { s.src = ['M1']; }), /出典の id（1 つ）/);
  fails(g, side((s) => { s.src = 'ZZ'; }), /出典の id（1 つ）/);
  fails(g, side((s) => { s.conf = 'D'; }), /確度/);
  fails(g, side((s) => { delete s.conf; }), /確度/);
  fails(g, side((s) => { s.parts[1].src = ['M1', 'E1']; }), /parts\[1\] の src/);
  fails(g, side((s) => { s.parts[0].conf = 'X'; }), /parts\[0\] の確度/);
  fails(g, side((s) => { s.parts[1].node = 'nothing'; }), /節の名前に無い/);
  fails(g, side((s) => { s.parts[1].kind = 'sail'; }), /kind/);
  fails(g, side((s) => { s.parts = s.parts.filter((p) => p.kind !== 'hull'); }), /船体/);
  fails(g, side((s) => { s.parts.pop(); }), /どの部分.*にも入らない/);
  fails(g, side((s) => { s.parts[2].node = 'sup'; }), /2 度ある/);
  fails(g, side((s) => { s.sources.push({ id: 'U1', kind: 'analysis', name: '使わない' }); }), /使われていない/);
  fails(g, side((s) => { s.class = 'CN-cls-054A'; }), /class/);
  fails(g, side((s) => { s.extra = 1; }), /未知の鍵/);
  // 部分の節の入れ子（装備を上部構造の子にして、両方を部分にする）
  const nested = encodeGlb([hull(), sup(), eq()]);
  fails(nested, goodSide(), /ほかの部分の節/);
  // 上部構造の子の装備は、上部構造だけを部分にすれば入る（部分は祖先でもよい）
  const s2 = goodSide(); s2.parts.pop(); s2.sources.pop();
  assert.doesNotThrow(() => holoGlb(nested, s2, S, {}));
});

test('.glb の確かめ：大きさと三角形の上限（データの上限の考え方：1 艦級 60000 三角形）', () => {
  assert.equal(HOLO_MAX_TRIS, 60000);
  assert.ok(GLB_MAX_BYTES >= 512 * 1024);
  // 頂点を共有する形で 60001 枚（index だけで 720 KB。大きさの上限の中）
  const n = 60001;
  const body = { name: 'hull', verts: [[0, -5, -S.B / 2], [S.L, 8, S.B / 2], [0, 8, 0]], idx: Array.from({ length: n * 3 }, (_, i) => i % 3) };
  const big = encodeGlb([body, sup(), { name: 'eq-gun', tris: boxTris([95, 8, -1], [99, 11, 1]) }]);
  assert.ok(big.length < GLB_MAX_BYTES, `${big.length}`);
  fails(big, goodSide(), /三角形が \d+ 枚で、60000 枚を超える/);
  // 頂点を共有しない形で大きさの上限を超える
  const fat = encodeGlb([{ name: 'hull', tris: Array.from({ length: Math.ceil(GLB_MAX_BYTES / 36) + 1 }, () => [[0, -5, -S.B / 2], [S.L, 8, S.B / 2], [0, 8, 0]]) }, sup(), { name: 'eq-gun', tris: boxTris([95, 8, -1], [99, 11, 1]) }]);
  fails(fat, goodSide(), /バイトで、上限/);
});

// ---- 出力に組む ----
let tmp;
function root() {
  if (!tmp) {
    tmp = mkdtempSync(join(tmpdir(), 'eaf-glb-'));
    cpSync(join(ROOT, 'profiles'), join(tmp, 'profiles'), { recursive: true });
    rmSync(join(tmp, 'profiles/gear'), { recursive: true, force: true }); // 装備の対応表は実の .glb の部分を指す（試験は test/lit.test.mjs）
    cpSync(join(ROOT, 'data'), join(tmp, 'data'), { recursive: true });
    mkdirSync(join(tmp, 'node_modules'), { recursive: true });
    cpSync(join(ROOT, 'node_modules/three'), join(tmp, 'node_modules/three'), { recursive: true });
  }
  return tmp;
}
const put = (id, glb, side) => {
  mkdirSync(join(root(), GLB_DIR), { recursive: true });
  if (glb) writeFileSync(join(root(), GLB_DIR, `${id}.glb`), glb);
  if (side) writeFileSync(join(root(), GLB_DIR, `${id}.json`), JSON.stringify(side));
};
const clearGlb = () => rmSync(join(root(), GLB_DIR), { recursive: true, force: true });

test('.glb の無い艦級・無いリポジトリは、今までと出力が変わらない（一覧に glb も gltf も出ない・vendor は three だけ）', () => {
  // 実のリポジトリには 052C 型の .glb がある（試作）ので、写しから glb/ を除いて「.glb の無いリポジトリ」にする
  clearGlb();
  const real = buildHolo(root(), classIds);
  assert.equal(real.index.gltf, undefined);
  assert.ok(Object.values(real.index.classes).every((h) => h.glb === undefined));
  assert.equal(real.files.filter((f) => f.path.startsWith(`${VENDOR_DIR}/`)).length, 1);
  // 同じ艦級の別の艦級に .glb を置いても、ほかの艦級の行は変わらない
  clearGlb();
  put(CLS, goodGlb(), goodSide());
  const withGlb = buildHolo(root(), classIds);
  for (const [id, h] of Object.entries(real.index.classes)) {
    if (id === CLS) continue;
    assert.deepEqual(withGlb.index.classes[id], h, `${id} の行が変わった`);
  }
  const mine = withGlb.index.classes[CLS];
  assert.deepEqual({ ...mine, glb: undefined }, { ...real.index.classes[CLS], glb: undefined }, '艦級の今の組み立ての行（data・出典・plan・parts）は残す');
  assert.ok(isLocalGlb(mine.glb.path), mine.glb.path);
  assert.match(mine.glb.path, new RegExp(`^${HOLO_DIR}/${CLS}\\.[0-9a-f]{8}\\.glb$`));
  assert.equal(withGlb.files.find((f) => f.path === mine.glb.path).buf.length, mine.glb.bytes);
  assert.match(withGlb.index.gltf, /^vendor\/gltf\.[0-9a-f]{8}\.js$/);
  const g = gltfBundle(root());
  assert.equal(g.path, withGlb.index.gltf);
  assert.ok(g.buf.toString('utf8').includes('Permission is hereby granted'));
  assert.ok(g.buf.toString('utf8').includes('GLTFLoader'));
  // 今の three の載せ方は変えない
  assert.equal(withGlb.index.three, real.index.three);
});

test('.glb の置き場の食い違いは出力の組み立てを止める（片方だけ・立体のデータの無い艦級・知らないファイル）', () => {
  clearGlb();
  put(CLS, goodGlb(), null);
  assert.throws(() => buildHolo(root(), classIds), /横の JSON が無い/);
  clearGlb();
  put(CLS, null, goodSide());
  assert.throws(() => buildHolo(root(), classIds), /.glb が無い/);
  clearGlb();
  put('CN-cls-nothing', goodGlb(), { ...goodSide(), class: 'CN-cls-nothing' });
  assert.throws(() => buildHolo(root(), classIds), /立体のデータ.*が無い/);
  clearGlb();
  put(CLS, goodGlb(), goodSide());
  writeFileSync(join(root(), GLB_DIR, 'memo.txt'), 'x');
  assert.throws(() => buildHolo(root(), classIds), /のほかは置かない/);
  clearGlb();
});

test('実のリポジトリの .glb（試作の艦級すべて）：確かめを通り、一覧の艦級の行に glb が付く。ほかの艦級の行は .glb の無いときと同じ', () => {
  const real = buildHolo(ROOT, classIds);
  const dir = join(ROOT, GLB_DIR);
  const ids = readdirSync(dir).filter((f) => f.endsWith('.glb')).map((f) => f.replace(/\.glb$/, ''));
  assert.ok(ids.length > 0, '.glb が 1 つも無い');
  for (const id of ids) {
    const h = real.index.classes[id]?.glb;
    assert.ok(h && isLocalGlb(h.path), `${id} の行に glb が無い`);
    assert.ok(h.tris > 0 && h.tris <= 60000, `${id}：三角形 ${h.tris}`);
    assert.ok(h.bytes <= 1024 * 1024, `${id}：${h.bytes} バイト`);
    assert.match(h.text, /Blender で作った模型/);
    // 横の JSON の部分は .glb の節を指し、船体を含む
    const side = readJson(`${GLB_DIR}/${id}.json`);
    assert.ok(side.parts.some((p) => p.kind === 'hull'), `${id}：横の JSON に船体が無い`);
  }
  assert.match(real.index.gltf, /^vendor\/gltf\.[0-9a-f]{8}\.js$/);
  clearGlb();
  const none = buildHolo(root(), classIds);
  for (const [id, row] of Object.entries(none.index.classes)) {
    if (ids.includes(id)) continue;
    assert.deepEqual(real.index.classes[id], row, `${id} の行が変わった`);
  }
});

// ---- 画面 ----
let threeCache;
function THREEG() {
  if (!threeCache) {
    const c = { TextDecoder, TextEncoder, console, ArrayBuffer }; // ArrayBuffer は node 側のもの（GLTFLoader が instanceof で見る）
    c.globalThis = c; c.self = c;
    vm.createContext(c);
    vm.runInContext(threeBundle(ROOT).buf.toString('utf8'), c);
    clearGlb(); put(CLS, goodGlb(), goodSide());
    vm.runInContext(gltfBundle(root()).buf.toString('utf8'), c);
    clearGlb();
    threeCache = c.THREE;
  }
  return threeCache;
}
const parseScene = (T, buf) => new Promise((res, rej) => new T.GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '', (g) => res({ glb: g.scene }), rej));
const sig = (b) => {
  const fills = [], lines = [];
  b.G.traverse((o) => { if (o.isMesh && !o.isLineSegments2) fills.push(`${o.material.color.getHex()}|${o.material.emissive.getHex()}|${o.material.flatShading}|${o.material.side}|${o.material.opacity}`); if (o.isLineSegments2) lines.push(`${o.material.color.getHex()}|${o.material.linewidth}|${o.material.opacity}`); });
  return { fills: [...new Set(fills)].sort(), lines: [...new Set(lines)].sort() };
};

test('画面：.glb を今の立体と同じ見た目（面の色・白い稜線・輪切りの線・中央寄せ）で組む。横に自動車を置かない', async () => {
  const T = THREEG();
  const buf = goodGlb();
  const data = await parseScene(T, buf);
  const clip = { line: new T.Plane(new T.Vector3(-1, 0, 0), 1e5), fill: new T.Plane(new T.Vector3(-1, 0, 0), 1e5) };
  const b = buildGlbHolo(T, data, clip);
  assert.ok(Math.abs(b.L - S.L) < 0.01 && Math.abs(b.B - S.B) < 0.01, `${b.L} ${b.B}`);
  assert.equal(b.xa, -b.L / 2);
  let tris = 0; const box = new T.Box3();
  b.G.traverse((o) => { if (o.isMesh && !o.isLineSegments2) { tris += o.geometry.attributes.position.count / 3; o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox); } });
  assert.equal(tris, 36);
  assert.ok(Math.abs(box.min.x + b.L / 2) < 0.01 && Math.abs(box.max.x - b.L / 2) < 0.01, 'x を中央に寄せていない');
  assert.ok(box.max.z > 0 && box.min.z < 0 && Math.abs(box.max.z + box.min.z) < 0.01, 'z（右舷が +）の向きが保たれていない');
  assert.ok(b.segs.b > 0 && b.segs.sw > 0, `${JSON.stringify(b.segs)}`);
  // 組み立てを繰り返しても、読んだ scene は変わらない
  const b2 = buildGlbHolo(T, data, clip);
  assert.equal(b2.L, b.L);
  // 今の組み立ての見た目（面の材質・線の色と太さ・透明度）と同じ
  const old = buildShape(T, S, clip);
  const [sg, so] = [sig(b), sig(old)];
  assert.deepEqual(sg.fills, so.fills);
  assert.ok(sg.lines.length >= 2 && sg.lines.every((l) => so.lines.includes(l)), `線の見た目が今と違う ${sg.lines}`); // 窓などの細い線（m・d）は .glb に無い
  assert.deepEqual(Object.keys(b).filter((k) => !['glb'].includes(k)).sort(), Object.keys(old).filter((k) => k !== 'rim').sort());
});

test('画面：出典の欄は .glb の無い艦級は今のまま、ある艦級は今の欄と .glb の欄を並べて .glb を使ったときだけ見せる', () => {
  const h = { data: 'holo/CN-cls-052C.12345678.json', credit: '図：Shipbucket', est: [], nc: true };
  const plain = holoHtml(CLS, h, '艦');
  assert.ok(!plain.includes('data-glb') && !plain.includes('holo-cap'), '.glb の無い艦級の欄が変わった');
  const glb = { path: 'holo/CN-cls-052C.12345678.glb', text: '形は Blender で作った模型で、最後に形を決めた材料は X。確度 B', links: [['X', 'https://example.com/x'], ['悪', 'javascript:alert(1)']], note: '推定の部分（確度 C）：装備。<b>' };
  const html = holoHtml(CLS, { ...h, glb }, '艦');
  assert.match(html, /<div class="holo-cap" data-glb-std>/);
  assert.match(html, /<div class="holo-cap" data-glb hidden>/);
  assert.match(html, /最後に形を決めた材料は X/);
  assert.ok(!html.includes('javascript:') && !html.includes('<b>'), '出典の文・link を逃がしていない');
  assert.equal(holoCaptionHtml({ ...h, glb: { ...glb, path: 'https://evil.example/a.glb' } }), holoCaptionHtml(h), '道筋が不正な .glb の欄は出さない');
  assert.ok(!isLocalGlb('holo/../x.glb') && !isLocalGlb('holo/a.json'));
  // 欄の切り替え
  const mk = (a) => ({ hidden: a === 'glb', dataset: {} });
  const std = mk('std'), g = mk('glb');
  const rootEl = { querySelectorAll: (sel) => (sel === '[data-glb-std]' ? [std] : sel === '[data-glb]' ? [g] : []) };
  setGlbCaption(rootEl, true);
  assert.equal(std.hidden, true); assert.equal(g.hidden, false);
  setGlbCaption(rootEl, false);
  assert.equal(std.hidden, false); assert.equal(g.hidden, true);
});

test('画面：.glb を読めなければ今の組み立ての JSON に戻る。.glb の無い艦級は JSON だけを読む', async () => {
  const T = THREEG();
  const calls = [];
  const buf = goodGlb();
  const real = globalThis.fetch;
  const json = { L: 1, B: 1, T: 1, sub: false, outline: [], holes: [], lines: [] };
  const make = (glbOk) => async (p) => {
    calls.push(p);
    if (p.endsWith('.glb')) return glbOk ? { ok: true, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) } : { ok: false, status: 404 };
    return { ok: true, json: async () => json };
  };
  const win = { THREE: T, navigator: {}, requestAnimationFrame: () => 0 };
  const db = { holo: new Map(), profiles: new Map(), holoThree: 'vendor/three.12345678.js', holoGltf: 'vendor/gltf.12345678.js' };
  setupHolo({ db, nameOf: (id) => id, doc: {}, win, root: { addEventListener() {} } });
  try {
    const vp = Promise.resolve({ T });
    // .glb が読めた：JSON は読まない
    globalThis.fetch = make(true);
    const ok = await loadModel({ data: 'holo/a.11111111.json', glb: { path: 'holo/a.11111111.glb' } }, vp);
    assert.ok(ok.glb?.isScene || ok.glb?.isGroup || ok.glb?.type, '.glb の scene が返らない');
    assert.deepEqual(calls, ['holo/a.11111111.glb']);
    // .glb が 404：今の JSON に戻る
    calls.length = 0; globalThis.fetch = make(false);
    const back = await loadModel({ data: 'holo/b.22222222.json', glb: { path: 'holo/b.22222222.glb' } }, vp);
    assert.equal(back, json); assert.deepEqual(calls, ['holo/b.22222222.glb', 'holo/b.22222222.json']);
    // .glb の中身が崩れている：今の JSON に戻る
    calls.length = 0; globalThis.fetch = async (p) => { calls.push(p); return p.endsWith('.glb') ? { ok: true, arrayBuffer: async () => new ArrayBuffer(40) } : { ok: true, json: async () => json }; };
    assert.equal(await loadModel({ data: 'holo/c.33333333.json', glb: { path: 'holo/c.33333333.glb' } }, vp), json);
    // 道筋が不正・一覧に glTF の道具が無い：.glb を読まず JSON
    calls.length = 0; globalThis.fetch = make(true);
    await loadModel({ data: 'holo/d.44444444.json', glb: { path: 'https://evil.example/x.glb' } }, vp);
    assert.deepEqual(calls, ['holo/d.44444444.json']);
    // .glb の無い艦級：JSON だけ
    calls.length = 0;
    await loadModel({ data: 'holo/e.55555555.json' }, vp);
    assert.deepEqual(calls, ['holo/e.55555555.json']);
    db.holoGltf = null; calls.length = 0;
    await loadModel({ data: 'holo/f.66666666.json', glb: { path: 'holo/f.66666666.glb' } }, vp);
    assert.deepEqual(calls, ['holo/f.66666666.json']);
  } finally { globalThis.fetch = real; }
  // glTF の道具の道筋が不正なら読まない
  await assert.rejects(loadGltf('https://example.com/g.js', { createElement() { throw new Error('読んだ'); } }, {}), /道筋が不正/);
});

test('配信：.glb と glTF の道具は holo/・vendor/ の下（長くキャッシュ）に置き、既存の CSP のまま', () => {
  const h = readFileSync(join(ROOT, 'site/_headers'), 'utf8');
  assert.match(h, /\n\/holo\/\*\n {2}Cache-Control: public, max-age=\d+, immutable/);
  assert.match(h, /\n\/vendor\/\*\n {2}Cache-Control: public, max-age=\d+, immutable/);
  assert.ok(!/blob:|unsafe/.test(h), 'CSP を緩めている');
  const pkg = readJson('package.json');
  assert.deepEqual(Object.keys(pkg.dependencies), ['three']);
  assert.deepEqual(Object.keys(pkg.devDependencies), ['ajv']);
});

test('画面：組んだ立体の覚えは艦級と元の種類（.glb か JSON）の組で持ち、種類が替われば組み直す', async () => {
  const T = THREEG();
  const clip = { line: new T.Plane(new T.Vector3(-1, 0, 0), 1e5), fill: new T.Plane(new T.Vector3(-1, 0, 0), 1e5) };
  const fake = { T, clip, built: new Map(), cur: null, scene: new T.Scene(), makeGrid() {}, setDeck() {}, post: { uniforms: { uTint: { value: new T.Vector3() } } }, target: new T.Vector3() };
  const glb = await parseScene(T, goodGlb());
  const b1 = Viewer.prototype.use.call(fake, CLS, S, 'CN');
  assert.ok(!b1.glb, '.glb が読めない間は JSON の形');
  const b2 = Viewer.prototype.use.call(fake, CLS, glb, 'CN');
  assert.ok(b2.glb && b2 !== b1, '.glb が読めたのに JSON の形のまま');
  assert.equal(Viewer.prototype.use.call(fake, CLS, glb, 'CN'), b2, '同じ種類は覚えを使う');
  assert.equal(Viewer.prototype.use.call(fake, CLS, S, 'CN'), b1);
});

test('Blender の道具：座標の決まりを道具と README に書き、bpy は依存に入れない', () => {
  const py = readFileSync(join(ROOT, 'profiles/tools/blender/export_glb.py'), 'utf8');
  const md = readFileSync(join(ROOT, 'profiles/tools/blender/README.md'), 'utf8');
  assert.match(py, /export_yup=True/);
  assert.match(py, /type == 'EMPTY'/, '見える Empty も書き出す（親子が消えない）');
  assert.match(py, /export_materials='NONE'/);
  for (const w of ['艦尾からの m', '水線 0', '右舷が +', '(X, Z, −Y)']) assert.ok(md.includes(w), `README に ${w} が無い`);
  assert.ok(md.includes('pip install --break-system-packages bpy'));
  const lock = readFileSync(join(ROOT, 'package-lock.json'), 'utf8');
  assert.ok(!/"bpy"|blender/i.test(lock), 'bpy・Blender が依存に入っている');
});

test.after(() => { if (tmp) rmSync(tmp, { recursive: true, force: true }); });

test('線の濃さと太さ：小さく映るときは細く薄く、輪切りは間が 2 px に満たなければ引かない。寄ると元の濃さと太さに戻る', () => {
  const far = lineLod(1), near = lineLod(20);
  assert.ok(far.op < 0.3 && far.w < 0.7, '全長 300 m ほどの艦を幅 390px で見たとき');
  assert.deepEqual(near, { op: 1, w: 1.4 });
  let was = lineLod(0);
  for (let p = 0.5; p < 30; p += 0.5) { const k = lineLod(p); assert.ok(k.op >= was.op && k.w >= was.w, `${p} px/m`); was = k; }
  assert.equal(lineLod(1, 0.6).op, 0);
  assert.equal(lineLod(2 / 0.5, 0.5).op, 0, '間がちょうど 2 px');
  assert.ok(lineLod(2.1 / 0.5, 0.5).op > 0);
  assert.equal(lineLod(20, 0.3).op, 1);
});

test('線の調整：描くたびに艦との距離で決め直し、.glb でない立体の線は元の濃さのまま', () => {
  const mat = (lod) => ({ opacity: 1, linewidth: 1.4, userData: { op: 0.5, line: { visible: true }, ...(lod ? { lod } : {}) } });
  const edge = mat((p) => lineLod(p)), slice = mat((p) => lineLod(p, 0.6)), plain = mat(null);
  const at = (d, flick) => {
    for (const m of [edge, slice, plain]) m.userData.flick = flick;
    Viewer.prototype.tuneLines.call({ lineMats: Viewer.prototype.lineMats, camera: { fov: 30, position: { distanceTo: () => d } }, target: {}, cssH: 220, cur: { mats: [edge, slice, plain] } });
  };
  at(600);
  assert.ok(edge.opacity < 0.15 && edge.linewidth < 0.7);
  assert.equal(slice.userData.line.visible, false);
  assert.equal(plain.opacity, 0.5); assert.equal(plain.linewidth, 1.4);
  at(20);
  assert.equal(edge.opacity, 0.5); assert.equal(edge.linewidth, 1.4);
  assert.equal(slice.userData.line.visible, true);
  at(20, 0.4);
  assert.equal(edge.opacity, 0.2); assert.equal(plain.opacity, 0.2);
});

test('航空機の線と寄せ方：線は艦と同じ見え方にそろえ、機体は形の端まで画面に収めて大きく映す。艦は変えない', () => {
  assert.equal(lineScale({ L: 15 }), 1, '艦は小さくてもそのまま');
  assert.ok(Math.abs(lineScale({ L: 15, aircraft: true }) - 15 / 55) < 1e-9);
  assert.equal(lineScale({ L: 70, aircraft: true }), 1);
  const T = THREEG();
  const mesh = (l, h, b) => { const m = new T.Mesh(new T.BoxGeometry(l, h, b)); m.geometry.translate(0, h / 2, 0); return m; };
  // 幅の広い機体（長さ 20 m・幅 52 m）、細長い機体、背の高い機体
  for (const [L, H, B] of [[20, 5, 52], [22, 4, 6], [10, 9, 10]]) {
    const G = new T.Group(); G.add(mesh(L, H, B));
    const b = { L, H, B, G, aircraft: true };
    const pts = outerPoints(b);
    assert.ok(pts.every(([x]) => Math.abs(x) <= L / 2), '形の外の点が入っている');
    for (const aspect of [390 / 844, 4 / 3, 2]) {
      const cam = new T.PerspectiveCamera(aspect < 1 ? 40 : 30, aspect, 0.5, 5000);
      const v = Object.assign(Object.create(Viewer.prototype), { T, cur: b, camera: cam, target: new T.Vector3(0, H * 0.42, 0) });
      const seen = (at) => { cam.position.copy(at); cam.lookAt(v.target); cam.updateMatrixWorld(); return Math.max(...G.children[0].geometry.attributes.position.array.reduce((r, _, i, a) => { if (i % 3 === 0) { const p = new T.Vector3(a[i], a[i + 1], a[i + 2]).project(cam); r.push(Math.abs(p.x) / 0.9, Math.abs(p.y) / 0.8); } return r; }, [])); };
      const home = seen(v.isoPosition(0));
      assert.ok(home <= 1.001 && home > 0.9, `${L}×${B} m、縦横比 ${aspect}：${home}`);
      for (const az of [1, 2.5, 4]) assert.ok(seen(v.isoPosition(az)) <= 1.001, `回しても切れない（${az}）`);
      const full = seen(v.fitPosition([150, 120, 58]));
      assert.ok(full <= 1.001 && full > 0.85, `画面いっぱい：${full}`);
    }
  }
});

test('航空機の継ぎ目：名が「panel-」で始まる部品は、面を出さず輪郭より薄い線だけにする', () => {
  const T = THREEG();
  const scene = new T.Group();
  for (const [name, y] of [['wing', 1], ['panel-rib1', 2]]) { const m = new T.Mesh(new T.BoxGeometry(4, 1, 2)); m.position.y = y; m.name = name; scene.add(m); }
  const b = buildGlbHolo(T, { glb: scene });
  assert.equal(b.segs.b, 12); assert.equal(b.segs.m, 12);
  const mesh = (n) => b.G.children.find((o) => o.isMesh && o.name === n);
  assert.equal(mesh('wing').visible, true); assert.equal(mesh('panel-rib1').visible, false);
  const op = b.mats.map((m) => m.userData.op);
  assert.ok(op[1] < op[0], '継ぎ目は輪郭より薄い');
  // 主力の戦闘機には継ぎ目の部品がある
  for (const id of ['CN-ac-J-20', 'CN-ac-J-16', 'CN-ac-J-15', 'CN-ac-Su-35', 'JP-ac-F-35', 'JP-ac-F-15J', 'JP-ac-F-2', 'RU-ac-Su-57']) {
    const parts = JSON.parse(readFileSync(join(ROOT, 'profiles/aircraft/input', `${id}.json`), 'utf8')).parts;
    assert.ok(parts.filter((x) => x.name.startsWith('panel-')).length > 20, id);
  }
});
