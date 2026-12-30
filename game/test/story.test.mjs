// 話と作戦の突き合わせ：30 作戦に台本と中身があり、戦いの中で呼ぶ台詞が台本にあって、台本の台詞が余っていない
import {test} from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync, existsSync} from 'node:fs'; import vm from 'node:vm';
const R = new URL('../src/', import.meta.url), read = f => readFileSync(new URL(f, R), 'utf8'), T = {};
const who = new Proxy({me: () => ({})}, {get: (t, k) => k in t ? t[k] : String(k)});
for (let i = 1; i <= 5; i++) vm.runInNewContext(read(`st${i}.js`), {Story: {write: f => Object.assign(T, f(who))}});
const mi = n => `mi${String(n).padStart(2, '0')}.js`, all = Array.from({length: 30}, (_, i) => i + 1);

test('30 作戦の台本と中身がそろっている', () => {
  for (const n of all) { assert.ok(T[n], `作戦 ${n} の台本が無い`); assert.ok(existsSync(new URL(mi(n), R)), `作戦 ${n} の中身が無い`); for (const k of ['n', 'no', 'date', 'at', 'way', 'ob', 'brf', 'news', 'after', 'say']) assert.ok(T[n][k], `作戦 ${n} の台本に ${k} が無い`); }
});
test('作戦が呼ぶ台詞は、台本にある', () => {
  for (const n of all) { const say = T[n].say, miss = [...read(mi(n)).matchAll(/\bt\.(?:run|talk|say|at)\(\s*(?:[\d.]+\s*,\s*)?['"`]([a-zA-Z]\w*)/g)].map(m => m[1]).filter(k => !(k in say)); assert.deepEqual(miss, [], `作戦 ${n}`); }
});
test('台本の台詞は、どれも使われている', () => {
  for (const n of all) { const used = new Set([...read(mi(n)).matchAll(/['"`]([a-zA-Z]\w*)(?:\.(?:\d+|\$\{[^}]*\})?)?['"`]/g)].map(m => m[1])); assert.deepEqual(Object.keys(T[n].say).filter(k => !used.has(k)), [], `作戦 ${n}`); }
});
test('台詞の話し手と長さ', () => {
  for (const n of all) for (const [k, v] of Object.entries(T[n].say)) for (const l of Array.isArray(v[0]?.[0]) ? v : [v]) for (const [w, t] of l) { assert.ok(w && t, `作戦 ${n} の ${k}`); assert.ok(t.length <= 90, `作戦 ${n} の ${k}：長すぎる（${t.length} 字）`); assert.ok(!/釦|超兵器/.test(t), `作戦 ${n} の ${k}`); }
});
