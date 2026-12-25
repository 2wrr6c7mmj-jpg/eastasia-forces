// 国ごとの色：陣営でまとめず、中国は赤・日本は青（所有者の決定、2026-12-25）。立体・頁の枠・データの国がそろっているか。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NATION_COLOR, holoTint } from '../site/js/holo-geom.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('国ごとの色：データにある国の全部に別々の色があり、中国は赤・日本は青', () => {
  const nations = [...new Set(JSON.parse(read('data/classes.json')).map((c) => c.country))].sort();
  assert.deepEqual(Object.keys(NATION_COLOR).sort(), nations);
  assert.equal(new Set(Object.values(NATION_COLOR)).size, nations.length);
  const [r, g, b] = holoTint('CN'), [jr, jg, jb] = holoTint('JP');
  assert.ok(r > 0.9 && g < 0.4 && b < 0.4, '中国が赤でない');
  assert.ok(jb > 0.9 && jr < 0.4 && jg < 0.7, '日本が青でない');
});

test('国ごとの色：頁の枠の色は立体と同じ値。陣営の分けが残っていない', () => {
  const css = read('site/css/site.css'), got = Object.fromEntries([...css.matchAll(/\.book\[data-nation="(\w+)"\] \{ --hud: (#[0-9a-f]{6}); \}/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual(got, NATION_COLOR);
  for (const f of ['site/js/book.js', 'site/js/aircraft.js', 'site/js/fleet.js', 'site/css/site.css']) assert.doesNotMatch(read(f), /data-side|sideOf/, f);
});

test('国ごとの色：手元で見る立体の頁（profiles/holo/index.html）も同じ値', () => {
  const m = /const NATION=\{([^}]*)\}/.exec(read('profiles/holo/index.html'));
  assert.deepEqual(Object.fromEntries([...m[1].matchAll(/(\w+):'(#[0-9a-f]{6})'/g)].map((x) => [x[1], x[2]])), NATION_COLOR);
});
