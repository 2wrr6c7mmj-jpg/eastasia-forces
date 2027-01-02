import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, existsSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, relative} from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {brotliDecompressSync} from 'node:zlib';
import {SRC, build, files, scripts, styled} from '../build.mjs';

const read = f => readFileSync(join(SRC, f), 'utf8');
const texts = files(SRC).filter(f => /\.(js|html|txt|json|webmanifest)$/.test(f) && !f.endsWith('three.min.js'));

test('js がどれも文法どおりで、つないだ 1 つのファイルも読める', () => {
  const out = mkdtempSync(join(tmpdir(), 'game-'));
  try {
    for (const n of scripts(read('index.html'))) new vm.Script(read(n), {filename: n});
    const r = build(out);
    new vm.Script(readFileSync(join(out, r.name), 'utf8'), {filename: r.name});
    const page = readFileSync(join(out, 'index.html'), 'utf8');
    // 本体が読めない時に待つ wait.js は、ほかの js より先に、別のファイルで読む
    assert.match(scripts(page)[0], /^wait\.js\?[0-9a-f]{8}$/);
    assert.match(scripts(page)[1], /^three\.min\.js\?[0-9a-f]{8}$/);
    assert.deepEqual(scripts(page).slice(2), [r.name]);
    // 書体・絵・three の住所に、中身の印が付いている（端末に残した物と新しい物が混ざらないように）
    assert.ok(!/url\((font|m)\/[^)?]+\)|src="[^"?]+\.webp"/.test(page));
    new vm.Script(readFileSync(join(out, 'sw.js'), 'utf8'), {filename: 'sw.js'});
    assert.ok(!existsSync(join(out, 'ui.js')));
    for (const f of ['_headers', '404.html', 'card.jpg', 'lic.txt', 'models.html', 'manifest.webmanifest']) assert.ok(existsSync(join(out, f)), f);
  } finally {
    rmSync(out, {recursive: true, force: true});
  }
});

test('ページと一覧が指すファイルがそろっている', () => {
  const html = styled(read('index.html'));
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]);
  refs.push(...[...html.matchAll(/url\(([\w./-]+)\)/g)].map(m => m[1]));
  refs.push(...JSON.parse(read('manifest.webmanifest')).icons.map(i => i.src));
  for (const r of refs) assert.ok(existsSync(join(SRC, r)), r);
  const index = JSON.parse(read('m/index.json'));
  for (const b of new Set(Object.values(index.b))) assert.ok(existsSync(join(SRC, `m/${b}.json`)), b);
});

test('ゲームの中のファイルは、どれも asset() を通して読む', () => {
  for (const f of texts.filter(f => f.endsWith('.js') && !/(files|sw|app)\.js$/.test(f))) {
    const t = readFileSync(f, 'utf8');
    for (const m of t.matchAll(/.{0,8}(['"`])(?:m|snd|font)\/[^'"`]*\1/g)) assert.ok(m[0].includes('asset('), `${relative(SRC, f)}：${m[0]}`);
  }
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
  for (const w of ['MIT License', 'SIL OPEN FONT LICENSE', 'Barlow', 'Noto Sans JP', 'three.js', 'Apache License', 'BudouX', 'Barlow Condensed', 'Kosugi Maru'])
    assert.ok(lic.includes(w), w);
  const ui = read('ui.js');
  for (const w of ['CC BY-NC 4.0', 'Freesound', 'MuseScore', 'Natural Earth', 'すべて架空', 'models.html', 'lic.txt', 'BudouX', 'Barlow Condensed', 'Kosugi Maru']) assert.ok(ui.includes(w), w);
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

// 切り出した書体（woff2）に入っている字
function glyphs(buf) {
  let p = 48; const tables = [], n = buf.readUInt16BE(12), size = buf.readUInt32BE(20), out = new Set();
  const num = () => { let v = 0; for (;;) { const b = buf[p++]; v = v * 128 + (b & 127); if (!(b & 128)) return v; } };
  for (let i = 0; i < n; i++) { const f = buf[p++], tag = f & 63, ver = f >> 6; if (tag === 63) p += 4; let len = num(); if (tag === 10 || tag === 11 ? ver !== 3 : ver) len = num(); tables.push([tag, len]); }
  const raw = brotliDecompressSync(buf.subarray(p, p + size)); let at = 0; for (const [tag, len] of tables) { if (tag === 0) break; at += len; } // 0 は cmap（字と字形の対応表）
  const c = raw.subarray(at);
  for (let i = 0; i < c.readUInt16BE(2); i++) {
    const o = c.readUInt32BE(8 + i * 8), form = c.readUInt16BE(o);
    if (form === 12) for (let g = 0; g < c.readUInt32BE(o + 12); g++) { const q = o + 16 + g * 12; for (let u = c.readUInt32BE(q); u <= c.readUInt32BE(q + 4); u++) out.add(u); }
    if (form === 4) { const m = c.readUInt16BE(o + 6) / 2; for (let g = 0; g < m; g++) { const e = c.readUInt16BE(o + 14 + g * 2), s = c.readUInt16BE(o + 16 + m * 2 + g * 2); for (let u = s; u <= e && u < 0xffff; u++) out.add(u); } }
  }
  return out;
}
test('画面に出す字は、どれも切り出した書体に入っている（無ければ game/tools/fonts.py で切り出し直す）', () => {
  const use = new Map(), code = t => t.replace(/^\s*\/\/.*$/gm, '').replace(/ \/\/ .*$/gm, ''); // 説明の行の字は数えない
  for (const f of texts.filter(f => /src[\\/][^\\/]+\.(js|html|webmanifest)$/.test(f) && !f.endsWith('models.html'))) for (const ch of code(readFileSync(f, 'utf8'))) if (ch > '\u2fff' && !use.has(ch)) use.set(ch, relative(SRC, f));
  assert.ok(use.size > 1000);
  for (const w of ['j4', 'j5']) { const have = glyphs(readFileSync(join(SRC, `font/${w}.woff2`))); assert.deepEqual([...use].filter(([c]) => !have.has(c.codePointAt(0))).map(([c, f]) => `${c}（${f}）`), [], w); }
});

test('凍結中の空母打撃群と戦闘機が、表題と説明に出ない', () => {
  if (!/const OPEN = 0;/.test(read('deck.js'))) return;
  const html = read('index.html');
  assert.match(html, /<button id="bCsg" hidden>/);
  for (const m of html.matchAll(/<meta [^>]*content="([^"]*)"/g)) assert.ok(!/空母|戦闘機/.test(m[1]), m[1]);
  assert.ok(!/空母|戦闘機/.test(read('manifest.webmanifest')));
});

// 中身の形は src/console.js の頭の説明のとおり
test('コンソールの素材は、縦長と横長の両方に、光の組の絵と画面の面がそろっている', () => {
  for (const k of ['l', 'p']) {
    const b = readFileSync(join(SRC, `m/con-${k}.bin`)), n = b.readUInt32LE(0), size = new Set(), L = []; let p = 4 + n * 4; for (let i = 0; i < n; i++) L.push(b.subarray(p, p += b.readUInt32LE(4 + i * 4)));
    assert.equal(p, b.length, `con-${k} の長さ`); const js = JSON.parse(L[0].toString('utf8')); assert.deepEqual([...js.im].sort(), ['alm', 'amb', 'btn', 'fire', 'scr', 'sub'], `con-${k} の光の組`); assert.equal(n, js.im.length + 1);
    js.im.forEach((m, i) => { const f = L[i + 1]; assert.equal(f.toString('latin1', 0, 4) + f.toString('latin1', 8, 16), 'RIFFWEBPVP8 ', `con-${k} の ${m}`); assert.equal(f.readUInt32LE(4) + 8, f.length); assert.ok(js.k[m] > 0, `con-${k} の ${m} の倍率`); size.add(`${f.readUInt16LE(26) & 0x3fff}x${f.readUInt16LE(28) & 0x3fff}`); });
    assert.equal(size.size, 1, `con-${k} の絵の大きさ：${[...size]}`); const [w, h] = [...size][0].split('x').map(Number); assert.equal(w > h, k === 'l', `con-${k} の向き`); assert.ok(Math.min(w, h) >= 980 && Math.max(w, h) >= 1900, `con-${k} の ${w}×${h} は、スマホの画面で拡大のぼけが見える`); assert.ok(Math.abs(w / h - js.asp) < .01, `con-${k} の縦横の比`);
    for (const d of [1, 2, 3, 4, 5]) assert.equal(js.q.filter(q => q[0] === d).length, 1, `con-${k} の画面 ${d} の面`); for (const q of js.q) assert.equal(q.length, 13); assert.ok(b.length < 2 * 1024 * 1024, `con-${k} が大きすぎる`);
  }
});

// 所有者の決まり（2027-01-01「変えないで。」）
test('特殊攻撃は 3 つで、名前は TOT・AW AUTO・HATS のまま', () => {
  const ui = read('ui.js'), coop = read('coop.js');
  for (const w of ['TOT', 'AW AUTO', 'HATS']) { assert.ok(ui.includes(w), w); assert.ok(coop.includes(`'${w}'`), w); }
  for (const f of texts) assert.ok(!/DTOT|HOVERTAC|VECTAC/.test(readFileSync(f, 'utf8')), relative(SRC, f));
});
