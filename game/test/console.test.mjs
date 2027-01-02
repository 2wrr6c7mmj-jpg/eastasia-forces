// 戦闘指揮所のコンソール（src/console.js）。素材の読み込み、時刻の並び、音、目の動きを、絵を描かずに確かめる
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {SRC} from '../build.mjs';

const TALL = .525, WIDE = 1.73, code = readFileSync(join(SRC, 'console.js'), 'utf8');
const rest = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r)); };
const bin = k => readFileSync(join(SRC, `m/con-${k}.bin`)), json = k => { const b = bin(k), n = b.readUInt32LE(0); return JSON.parse(b.subarray(4 + n * 4, 4 + n * 4 + b.readUInt32LE(4)).toString('utf8')); };
// fail：初めの何回を読めなくするか
function world(fail = 0) {
  const w = {t: 0, sound: [], asked: 0, opened: 0, later: []}, env = {
    console: {warn() {}}, asset: u => u, VW: () => 390, VH: () => 743, setTimeout: f => { w.later.push(f); }, TextDecoder, Blob: class {}, createImageBitmap: async () => { w.opened++; return {width: 1, height: 1}; },
    fetch: async u => { if (w.asked++ < fail) throw new Error('切れた'); const b = bin(/con-l/.test(u) ? 'l' : 'p'); return {ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length)}; },
    Snd: {play: k => w.sound.push([k, w.t]), blip: () => w.sound.push(['blip', w.t]), sweep: () => w.sound.push(['sweep', w.t]), hiss: () => w.sound.push(['hiss', w.t])},
  };
  vm.createContext(env); vm.runInContext(`${code}\nglobalThis.Con = Con;`, env); w.con = env.Con; w.run = to => { for (let f = 0; f < to * 60; f++) { w.t = f / 60; w.con.ring(w.t); } }; return w;
}
const C = world().con, sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], uni = a => a.map(v => v / Math.hypot(...a));
// 目の向きから、右・上・前と、画面の端までの広がりを出す
const eye = (p, at, up, fov, r) => { const f = uni(sub(at, p)), x = uni(cross(f, up)), y = cross(x, f), t = Math.tan(fov * Math.PI / 360); return {p, f, x, y, t, r}; };
const put = (e, q) => { const d = sub(q, e.p), z = dot(d, e.f); return [dot(d, e.x) / z / e.t / e.r, dot(d, e.y) / z / e.t, z]; };
const faces = js => js.q.map(a => [0, 1, 2, 3].map(i => a.slice(1 + i * 3, 4 + i * 3).map(v => v / 1e4)));

test('時刻は、灯り → 画面 → 照合 → 海図 → 僚艦 → 枠 → 用意よし → 発射 → 窓 → 飛び込みの順に並ぶ', () => {
  const L = [C.KEY, Math.max(...C.SCR), C.CHK, C.MAP, C.NET[0], C.AIM, C.SET, C.OK, C.GO, C.WIN, C.DIVE, C.T]; L.forEach((v, i) => assert.ok(!i || v > L[i - 1], `${i} 番目の ${v} 秒`)); assert.ok(C.T < 3.2, `${C.T} 秒は長い`);
});

test('飛び込みの終わりで、窓の四隅が画面の四隅に重なる', () => {
  for (const r of [.4, .43, .46, TALL, .58, .75, 1.33, WIDE, 2.17]) {
    const js = json(r < 1 ? 'p' : 'l'), M = C.face(js), v = C.win(M, r), e = C.pose(js, C.T, r, 1), E = eye([...e.p], [...e.at], [...e.up], e.fov, r); assert.ok(v.every(n => n >= 0 && n <= 1), `${r}：窓が主画面からはみ出す`);
    for (const [i, j, x, y] of [[0, 1, -1, -1], [2, 1, 1, -1], [2, 3, 1, 1], [0, 3, -1, 1]]) { const q = [0, 1, 2].map(n => M.c[n] + M.x[n] * (v[i] - .5) * M.w + M.y[n] * (v[j] - .5) * M.h), s = put(E, q); assert.ok(Math.hypot(s[0] - x, s[1] - y) < .012, `${r}：隅が ${s.slice(0, 2).map(n => n.toFixed(3))}（${x},${y} のはず）`); }
  }
});

test('目の動きは、途中で飛ばない', () => {
  for (const r of [TALL, WIDE]) { const js = json(r < 1 ? 'p' : 'l'); let was = null; for (let t = 0; t <= C.T; t += 1 / 60) { const e = C.pose(js, t, r, 1); assert.ok([...e.p, ...e.at, ...e.up, e.fov].every(Number.isFinite), `${t} 秒`); if (was) assert.ok(Math.hypot(...sub([...e.p], was)) < .05, `${r}：${t.toFixed(2)} 秒で ${Math.hypot(...sub([...e.p], was)).toFixed(3)} m 動く`); was = [...e.p]; } }
});

test('端末が「視差効果を減らす」の時は、主画面へ飛び込まない', () => {
  for (const r of [TALL, WIDE]) { const js = json(r < 1 ? 'p' : 'l'), go = c => Math.hypot(...sub([...C.pose(js, C.T - .01, r, c).p], [...C.pose(js, C.DIVE, r, c).p])); assert.ok(go(1) > .2, `${r}：ふつうの設定で ${go(1).toFixed(3)} m しか寄らない`); assert.ok(go(.3) < .01, `${r}：減らす設定でも ${go(.3).toFixed(3)} m 寄る`); }
});

test('灯りが点いてから飛び込むまで、絵の無い所が見えない', () => {
  // 画面の端を通る線が当たる面を探し、そこが、描いた絵の中に入っているかを見る
  for (const r of [.4, .43, .46, TALL, .75, 1.33, WIDE, 2.17]) {
    const js = json(r < 1 ? 'p' : 'l'), Q = faces(js), B = eye(js.eye, js.eye.map((v, i) => v + js.dir[i]), [0, 1, 0], js.fov, js.asp); let worst = 0, hole = 0;
    for (let t = .15; t < C.DIVE; t += .15) { const c = C.pose(js, t, r, 1), E = eye([...c.p], [...c.at], [...c.up], c.fov, r);
      for (let i = 0; i <= 12; i++) for (const [x, y] of [[-1 + i / 6, -1], [-1 + i / 6, 1], [-1, -1 + i / 6], [1, -1 + i / 6]]) {
        const d = E.f.map((v, n) => v + E.x[n] * x * E.t * r + E.y[n] * y * E.t); let near = 1e9;
        for (const q of Q) { const a = sub(q[1], q[0]), b = sub(q[3], q[0]), n = cross(a, b), k = dot(n, d); if (Math.abs(k) < 1e-9) continue; const s = dot(n, sub(q[0], E.p)) / k; if (s < .02 || s > near) continue; const h = sub(E.p.map((v, m) => v + d[m] * s), q[0]), u = dot(h, a) / dot(a, a), v = dot(h, b) / dot(b, b); if (u >= 0 && u <= 1 && v >= 0 && v <= 1) near = s; }
        if (near > 1e8) { hole++; continue; } const s = put(B, E.p.map((v, n) => v + d[n] * near)); worst = Math.max(worst, Math.abs(s[0]) - 1, Math.abs(s[1]) - 1);
      } }
    assert.equal(hole, 0, `${r}：面の無い所が ${hole} か所見える`); assert.ok(worst < .03, `${r}：絵の外を ${(worst * 50).toFixed(1)}% 写す`);
  }
});

test('音は決めた時刻に鳴り、叩く音は 1 度だけ。途中で飛ばしても、次の回は頭から鳴る', () => {
  const w = world(); w.run(1.2); w.sound.length = 0; w.run(C.T); assert.ok(w.sound[0][1] < .05, `最初の音が ${w.sound[0][1]} 秒`); const hit = w.sound.filter(q => q[0] === 'clunk'); assert.equal(hit.length, 1); assert.ok(hit[0][1] >= C.GO && hit[0][1] < C.GO + .02, `叩く音が ${hit[0][1]} 秒`);
  for (const t of [C.KEY, ...C.SCR.slice(0, 4), C.CHK, ...C.NET, C.AIM, C.SET, C.OK, C.DIVE]) assert.ok(w.sound.some(q => q[1] >= t - 1e-9 && q[1] < t + .02), `${t} 秒の音が鳴らない`);
});

test('画面の向きに合う方だけを、1 度だけ読む', async () => {
  const w = world(); w.con.want(TALL); w.con.want(TALL); await rest(); assert.equal(w.asked, 1); assert.equal(w.opened, 6); assert.ok(!w.con.ready(TALL), '絵を上げる前に、使えることになっている');
});

test('読めない時は 3 回でやめ、次の戦闘でまた読む', async () => {
  const w = world(3); for (let i = 0; i < 6; i++) { w.con.want(TALL); await rest(); for (const f of w.later.splice(0)) f(); }
  assert.equal(w.asked, 3); assert.ok(!w.con.ready(TALL)); w.con.fresh(); w.con.want(TALL); await rest(); assert.equal(w.asked, 4); assert.equal(w.opened, 6);
});

test('読み直しの途中で次の戦闘へ移っても、二重には読まない', async () => {
  const w = world(1); w.con.want(TALL); await rest(); for (const f of w.later.splice(0)) f(); w.con.want(TALL); w.con.fresh(); w.con.want(TALL); await rest(); assert.equal(w.asked, 2);
});
