// コンソールの映像の再生（src/console.js）。コマを開くのが遅い端末、途中で端末を回した時、読めない時を、時計を手で進めて確かめる
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {SRC} from '../build.mjs';

const N = 80, TALL = .58, WIDE = 2.1, code = readFileSync(join(SRC, 'console.js'), 'utf8');
// 裏の仕事（読み込みと、コマを開く約束）が進むのを待つ
const rest = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r)); };
// 1 つのファイル。コマの中身は、向き（横長なら 1）と番号だけの偽物
function pack(wide) {
  const b = new ArrayBuffer(4 + N * 6), d = new DataView(b); d.setUint32(0, N, true);
  for (let i = 0; i < N; i++) { d.setUint32(4 + i * 4, 2, true); d.setUint8(4 + N * 4 + i * 2, wide); d.setUint8(5 + N * 4 + i * 2, i); }
  return b;
}
// fail：初めの何回を読めなくするか
function world(fail = 0) {
  const w = {t: 0, made: [], jobs: [], most: 0, drawn: [], sound: [], asked: 0, later: []};
  const env = {
    console: {warn() {}}, asset: u => u, VW: () => 390, VH: () => 675, setTimeout: f => { w.later.push(f); },
    Blob: class { constructor([u]) { this.wide = u[0]; this.i = u[1]; } },
    fetch: async u => { if (w.asked++ < fail) throw new Error('切れた'); return {ok: true, arrayBuffer: async () => pack(/con-l/.test(u) ? 1 : 0)}; },
    createImageBitmap: b => new Promise(ok => { w.jobs.push([b, ok]); w.most = Math.max(w.most, w.jobs.length); }),
    THREE: {LinearFilter: 0, CanvasTexture: class { constructor(c) { this.image = c; } dispose() {} }},
    document: {createElement: () => ({getContext: () => ({drawImage: m => { assert.ok(!m.shut, `閉じたコマ ${m.i} を描いている`); w.drawn.push(m); }})})},
    Snd: {play: k => w.sound.push([k, w.t]), blip: () => w.sound.push(['blip', w.t])},
  };
  vm.createContext(env); vm.runInContext(`${code}\nglobalThis.Con = Con;`, env); w.con = env.Con;
  // 開きかけを、頼まれた順に n 枚だけ開く
  w.open = async (n = N) => { for (const [b, ok] of w.jobs.splice(0, n)) { const m = {i: b.i, wide: b.wide, width: b.wide ? 16 : 9, height: b.wide ? 9 : 16, close() { this.shut = true; }}; w.made.push(m); ok(m); } await rest(); };
  w.load = async a => { w.con.want(a); await rest(); await w.open(); assert.ok(w.con.ready(a), '映像を読めていない'); };
  // 1 秒に 60 回描く。コマは every 回ごとに 1 枚だけ開く。a は画面の横÷縦（時刻で変えてもよい）
  w.play = async (a, every, to = w.con.T, each) => { for (let f = 0; f < to * 60; f++) { w.t = f / 60; w.con.frame(typeof a === 'function' ? a(w.t) : a, w.t); each?.(); if (f % every === 0) await w.open(1); } };
  return w;
}

test('ふつうの端末では、コマが 1 つも抜けずに、終わりまで出る', async () => {
  const w = world(); await w.load(TALL); await w.play(TALL, 1);
  assert.deepEqual(w.drawn.map(m => m.i), [...Array(Math.floor(w.con.T * w.con.FPS) + 1).keys()]); const left = w.made.filter(m => !m.shut).length; assert.ok(left <= 12, `終わった後に ${left} 枚が開いたまま`);
});

test('1 コマ開くのに 0.1 秒かかる端末でも、映像は止まらずに進み続ける', async () => {
  const w = world(); await w.load(TALL); let was = -1, still = 0, worst = 0;
  await w.play(TALL, 6, w.con.T, () => { still = w.con.at === was ? still + 1 : 0; was = w.con.at; worst = Math.max(worst, still); });
  assert.ok(worst / 60 < .5, `${(worst / 60).toFixed(2)} 秒止まった`); assert.ok(w.con.at >= w.con.T * w.con.FPS - 14, `${w.con.at} コマ目までしか進まない`); assert.ok(w.most <= 4, `開きかけが ${w.most} 枚たまった`);
});

test('途中で端末を回すと、合う方のいまのコマが開いてから切り替わり、前へは戻らない', async () => {
  const w = world(); await w.load(TALL); await w.load(WIDE); await w.play(t => t < 1.5 ? TALL : WIDE, 4);
  const k = w.drawn.findIndex(m => m.wide); assert.ok(k > 0, '切り替わらない'); assert.ok(w.drawn.slice(k).every(m => m.wide), '元の向きへ戻る');
  w.drawn.forEach((m, n) => assert.ok(!n || m.i >= w.drawn[n - 1].i, `${w.drawn[n - 1]?.i} コマ目の次に ${m.i} コマ目が出る`)); assert.ok(w.drawn[k].i >= 36);
});

test('途中で端末を回すと、使わなくなった向きのコマを閉じる', async () => {
  const w = world(); await w.load(TALL); await w.load(WIDE); await w.play(t => t < 1.5 ? TALL : WIDE, 1); const left = w.made.filter(m => !m.wide && !m.shut).length; assert.ok(left <= 7, `${left} 枚が開いたまま`);
});

test('途中で飛ばしても、次の回は絵も音も頭から始まり、押す音は押す時刻に 1 度だけ鳴る', async () => {
  const w = world(); await w.load(TALL); await w.play(TALL, 1, 1.4); w.drawn.length = w.sound.length = 0; await w.play(TALL, 1);
  assert.equal(w.drawn[0].i, 0); assert.equal(w.sound[0][0], 'tick'); assert.ok(w.sound[0][1] < .1, `最初の音が ${w.sound[0][1]} 秒`); const hit = w.sound.filter(q => q[0] === 'clunk'), push = +code.match(/PUSH = ([\d.]+)/)[1];
  assert.equal(hit.length, 1); assert.ok(hit[0][1] >= push && hit[0][1] < push + .02, `押す音が ${hit[0][1]} 秒`);
});

test('読めない時は 3 回でやめ、次の戦闘でまた読む', async () => {
  const w = world(3); for (let i = 0; i < 6; i++) { w.con.want(TALL); await rest(); for (const f of w.later.splice(0)) f(); }
  assert.equal(w.asked, 3); assert.ok(!w.con.ready(TALL)); assert.equal(w.con.frame(TALL, .1), null);
  w.con.fresh(); await w.load(TALL); assert.equal(w.asked, 4);
});

test('読み直しの途中で次の戦闘へ移っても、二重には読まない', async () => {
  const w = world(1); w.con.want(TALL); await rest(); for (const f of w.later.splice(0)) f(); w.con.want(TALL); w.con.fresh(); w.con.want(TALL); await rest(); assert.equal(w.asked, 2);
});

test('両手の音は、どれも決めた時刻に鳴る', async () => {
  const w = world(); await w.load(TALL); await w.play(TALL, 1); const at = ['KEY', 'PICK', 'VIEW', 'SEL', 'SW', 'DIAL', 'LID', 'PUSH'].flatMap(k => JSON.parse(code.match(new RegExp(`\\b${k} = (\\[[^\\]]*\\]|[\\d.]+)`))[1].replace(/(^|[^\d])\./g, '$10.')));
  for (const t of at) assert.ok(w.sound.some(q => q[1] >= t && q[1] < t + .02), `${t} 秒の音が鳴らない`); assert.ok(at.length > 15);
});

test('1 コマ開くのに 0.067 秒かかる端末では、押すコマまで出る', async () => {
  const w = world(); await w.load(TALL); await w.play(TALL, 4); const push = Math.floor(+code.match(/PUSH = ([\d.]+)/)[1] * w.con.FPS); assert.ok(w.con.at >= push, `${w.con.at} コマ目まで（押すのは ${push}）`);
});
