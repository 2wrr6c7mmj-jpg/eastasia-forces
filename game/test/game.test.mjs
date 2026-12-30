import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, existsSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, relative} from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {SRC, build, files, scripts} from '../build.mjs';

const read = f => readFileSync(join(SRC, f), 'utf8');
const texts = files(SRC).filter(f => /\.(js|html|txt|json|webmanifest)$/.test(f) && !f.endsWith('three.min.js'));

test('js がどれも文法どおりで、つないだ 1 つのファイルも読める', () => {
  const out = mkdtempSync(join(tmpdir(), 'game-'));
  try {
    for (const n of scripts(read('index.html'))) new vm.Script(read(n), {filename: n});
    const r = build(out);
    new vm.Script(readFileSync(join(out, r.name), 'utf8'), {filename: r.name});
    const page = readFileSync(join(out, 'index.html'), 'utf8');
    assert.deepEqual(scripts(page), ['three.min.js', r.name]);
    assert.ok(!existsSync(join(out, 'ui.js')));
    for (const f of ['_headers', '404.html', 'share.jpg', 'lic.txt', 'models.html', 'manifest.webmanifest']) assert.ok(existsSync(join(out, f)), f);
  } finally {
    rmSync(out, {recursive: true, force: true});
  }
});

test('ページと一覧が指すファイルがそろっている', () => {
  const html = read('index.html');
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]);
  refs.push(...[...html.matchAll(/url\(([\w./-]+)\)/g)].map(m => m[1]));
  refs.push(...JSON.parse(read('manifest.webmanifest')).icons.map(i => i.src));
  for (const r of refs) assert.ok(existsSync(join(SRC, r)), r);
  const index = JSON.parse(read('m/index.json'));
  for (const b of new Set(Object.values(index.b))) assert.ok(existsSync(join(SRC, `m/${b}.json`)), b);
});

test('外のサイトから部品を読まない', () => {
  assert.ok(scripts(read('index.html')).every(s => !/^https?:/.test(s)));
  for (const f of texts.filter(f => f.endsWith('.js'))) {
    const t = readFileSync(f, 'utf8');
    assert.ok(!/fetch\(\s*['"`]https?:/.test(t), relative(SRC, f));
  }
});

test('利用条件の表示がある', () => {
  const lic = read('lic.txt');
  for (const w of ['MIT License', 'SIL OPEN FONT LICENSE', 'BIZ UDGothic', 'B612', 'Rajdhani', 'League Gothic', 'three.js', 'Apache License', 'BudouX'])
    assert.ok(lic.includes(w), w);
  const ui = read('ui.js');
  for (const w of ['CC BY-NC 4.0', 'Freesound', 'MuseScore', 'Natural Earth', 'すべて架空', 'models.html', 'lic.txt', 'BudouX']) assert.ok(ui.includes(w), w);
});

test('使っている部品と用語の出典がそろっている', () => {
  const page = read('models.html');
  for (const id of Object.keys(JSON.parse(read('m/parts.json')))) assert.match(page, new RegExp(`<h3 id="p-${id}">[^<]+</h3><ul><li>`), id);
  const ui = read('ui.js');
  for (const w of ['ATP 1-02.1', 'NDS Y 0012B', 'JP 3-32', 'MAMOR', 'ASW Lexicon', 'Rotor Review']) assert.ok(ui.includes(w), w);
});

test('運営の身元につながる文字列や、作業場のパスが無い', () => {
  for (const f of texts) {
    const t = readFileSync(f, 'utf8');
    assert.ok(!/\/home\/|同じ作者|作業場|手元の一覧|github\.io|github\.com\/2w|noreply@/.test(t), relative(SRC, f));
  }
});

test('ページに初めから無い部品（空母のモードが後から作る物）は、あるかを確かめてから読む', () => {
  const html = read('index.html');
  const ids = new Set([...html.matchAll(/\bid="?([\w-]+)/g)].map(m => m[1]));
  for (const f of scripts(html).filter(f => !['csg.js', 'pad.js'].includes(f))) {
    for (const [, v, id, next] of read(f).matchAll(/(?:(?:const|let) (\w+) = )?\$\('([\w-]+)'\)(.{0,40})/g)) {
      if (ids.has(id)) continue;
      assert.ok(v ? next.startsWith(`; if (${v} && `) : /^(\)|\?\.)/.test(next), `${f}：#${id} が無い時に止まる`);
    }
  }
});
