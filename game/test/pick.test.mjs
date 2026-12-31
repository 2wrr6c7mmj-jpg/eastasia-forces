// 設計室の一覧：種類の札・並べ替え・絞り込みの元になる表（src/arsenal.js の TABS と Pick）
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {SRC} from '../build.mjs';

const read = f => readFileSync(join(SRC, f), 'utf8');
const box = vm.createContext({
  W: {clamp: (v, a, b) => Math.min(b, Math.max(a, v))}, Arms: {SPEC: {}}, Gear: {OPT: {}}, Perf: {name: k => k}, Yard: {},
  asset: f => f, fetch: async f => ({ok: true, json: async () => JSON.parse(read(f))}),
});
vm.runInContext(read('arsenal.js') + ';globalThis.A = Arsenal; globalThis.P = Pick;', box);
const {A, P} = box;
await A.load();
const gear = JSON.parse(read('m/gear.json')).gear;
const cats = A.CAT.map(c => c[0]).filter(c => c !== 'pnt');

test('どの装備の小見出しも、どれか 1 つの種類の札に入っている', () => {
  const heads = c => c === 'top' ? A.TOP.map(t => t[0]) : [...A.list(c).map(l => l[0]), ...(c === 'eng' ? Object.values(A.ENG).map(e => e.sub) : c === 'asw' ? Object.values(A.OPT).map(o => o[8].sub) : [])];
  for (const c of cats) {
    const all = A.TABS[c].flatMap(t => t[1]);
    assert.equal(new Set(all).size, all.length, `${c}：同じ小見出しが 2 つの札にある`);
    for (const h of heads(c)) assert.ok(P.tabOf(c, h), `${c}：「${h}」の入る札が無い`);
  }
  // 実在の艦の上部構造（yard.js の BLK）は、種類と、日本か外国かで分ける。小見出しの名は yardui.js の headOf が作る
  const kd = {b: '艦橋', f: '煙突', h: '格納庫', p: '甲板室'}, blk = [...read('yard.js').matchAll(/'[\w]+-[bfhp]': \[(V \+ '|')([\w-]+)', [^\]]*?, '([bfhp])'/g)].map(m => `${kd[m[3]]}（${m[1] === "'" && !m[2].startsWith('JP-') ? '外国' : '日本'}の艦）`);
  assert.ok(blk.length > 45, `上部構造が ${blk.length} 点しか見つからない`);
  for (const h of new Set(blk)) assert.ok(P.tabOf('top', h), h);
});

test('札の名と数が、横画面の 2 段に収まる', () => {
  // 横画面の一覧の幅は 216。札は 2 段で、5 つ以上なら 3 列、4 つまでなら 2 列（「すべて」を含む）
  const em = t => [...t].reduce((n, c) => n + (/[ -~]/.test(c) ? .56 : 1), 0);
  for (const c of cats) {
    const T = ['すべて', ...P.tabs(c)], n = T.length > 4 ? 3 : 2;
    assert.ok(T.length <= 6, `${c}：札が ${T.length} 個`);
    const w = Array.from({length: n}, (_, i) => Math.max(...T.filter((_, k) => k % n === i).map(em))).reduce((a, b) => a + b, 0);
    assert.ok(w <= 11.6, `${c}：札の幅 ${w.toFixed(1)} 字`);
  }
});

test('並べ替えの値：幅は大きい方で比べ、数の無い物は後ろへ、同じ値は元の並びのまま', () => {
  assert.equal(P.most('16〜20'), 20); assert.equal(P.most('3,900〜4,200'), 4200); assert.equal(P.most('6／12'), 12); assert.equal(P.most('低周波'), null); assert.equal(P.most(undefined), null); assert.equal(P.most(0.85), 0.85);
  const L = [{id: 'a', v: 2}, {id: 'b', v: null}, {id: 'c', v: 5}, {id: 'd', v: 2}, {id: 'e', v: null}], f = r => r.v == null ? null : [r.v, ''], ids = d => P.sort(L, f, d).map(q => q.map(r => r.id).join(''));
  assert.deepEqual([...ids(1)], ['cad', 'be']); assert.deepEqual([...ids(-1)], ['adc', 'be']);
});

test('1 門あたりの発射速度は、門数を掛けて比べ、行には「× 2 門」と出す', () => {
  const [v, t] = P.val({cat: 'gun', key: 'mk38-5in38'}, 'rof'); assert.equal(v, 44); assert.equal(t, '15〜22 発/分 × 2 門');
  assert.equal(P.val({cat: 'gun', key: 'ak130'}, 'rof')[0], 90);
});

test('並べ替えに使う諸元の名が、台帳にある', () => {
  const have = new Set(Object.values(gear).flatMap(g => g.s.map(s => s[0]))), src = read('arsenal.js').match(/const SPEC = \{.*\n/)[0];
  for (const m of src.matchAll(/'([^']+)'/g)) assert.ok(have.has(m[1]), m[1]);
  // どの区分でも、2 つ以上の項目で並べ替えられる
  for (const c of cats.filter(c => !['hull', 'top', 'in'].includes(c))) { const L = [...A.list(c).flatMap(l => l[1]), ...(c === 'eng' ? Object.keys(A.ENG) : [])].map(k => ({cat: c, key: k, ct: A.I[k]?.ct ?? A.ENG[k]?.ct, m: gear[k]?.m, cal: P.spec(k, ['口径'])?.[0]})); assert.ok(P.keys(c, '', L).filter(k => !k.p).length >= 2, c); }
});
