// 公開する形を dist に組み立てる。 node game/build.mjs <出す先>
// js は順番どおりに 1 つへつなぎ、中身で決まる名前にする（公開の切り替え中に、古い js と新しい js が混ざらないように）。
import {createHash} from 'node:crypto';
import {cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

export const SRC = join(dirname(fileURLToPath(import.meta.url)), 'src');
const LIMIT = 25 * 1024 * 1024; // Cloudflare Pages の 1 ファイルの上限

export const files = dir =>
  readdirSync(dir, {withFileTypes: true}).flatMap(e => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));

// index.html に並んだ js の名前
export function scripts(html) {
  return [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
}

// 端末に残すファイル（遊ぶのに要る物）。住所に中身の印を付けて、中身が変わった物だけが読み直されるようにする
const KEEP = /^(m|snd|font)\/|^[\w-]+\.webp$|^(three\.min|wait)\.js$/;
// 空母打撃群と戦闘機だけが使う形と絵。凍結中（src/deck.js の OPEN が 0）は、公開に入れない
const ICE = /^m\/(cv-|csgair\.|f-(ankou|levi)[-.]|c-(ab|e2|ea18|fa18|hi|j15|j35|kj6|ku|mh60|ya|yo|z20)[-.])|^silcv\.webp$/;
const mark = b => createHash('sha256').update(b).digest('hex').slice(0, 8);

// css は別のファイルで書き、公開する時にページの中へ入れる（最初の表示を待たせないため）
export const styled = html => html.replace(/<link rel="stylesheet" href="([\w.-]+\.css)">/g, (_, n) => `<style>${readFileSync(join(SRC, n), 'utf8')}</style>`);

export function build(out) {
  rmSync(out, {recursive: true, force: true});
  mkdirSync(out, {recursive: true});
  const html = readFileSync(join(SRC, 'index.html'), 'utf8');
  const list = scripts(html);
  // wait.js（js が読めなかった時の待ち方）と three は、本体につながず、別のファイルのまま先に読む
  if (list[0] !== 'wait.js' || list[1] !== 'three.min.js') throw new Error('index.html の js が wait.js、three.min.js の順で始まっていない');
  const own = list.slice(2);
  const loose = readdirSync(SRC).filter(n => n.endsWith('.js') && n !== 'sw.js' && !list.includes(n));
  if (loose.length) throw new Error('index.html が読んでいない js がある：' + loose.join('、'));
  const table = {}, name0 = f => relative(SRC, f).replaceAll('\\', '/'), iced = /const OPEN = 0;/.test(readFileSync(join(SRC, 'deck.js'), 'utf8')), gone = p => iced && ICE.test(p);
  for (const f of files(SRC)) {
    const p = name0(f);
    if (KEEP.test(p) && !gone(p)) table[p] = [mark(readFileSync(f)), Math.ceil(statSync(f).size / 1024)];
  }
  const slot = 'asset.v = {/*V*/};';
  const code = own.map(n => `// ${n}\n${readFileSync(join(SRC, n), 'utf8')}\n;\n`).join('').replace(slot, `asset.v = ${JSON.stringify(table)};`);
  if (code.includes(slot) || !code.includes(`asset.v = {"`)) throw new Error('ファイルの印を書き込めない（files.js）');
  const name = `game.${createHash('sha256').update(code).digest('hex').slice(0, 12)}.js`;
  cpSync(SRC, out, {recursive: true, filter: p => !own.includes(relative(SRC, p)) && !p.endsWith('.css') && !gone(name0(p))});
  // 出典の頁からも、公開していない形の節を外す
  if (iced) { const f = join(out, 'models.html'); writeFileSync(f, readFileSync(f, 'utf8').replace(/<!--ice-->[^]*?<!--\/ice-->/g, '')); }
  writeFileSync(join(out, name), code);
  const first = `<script src="${own[0]}"></script>`;
  let page = styled(html).replace(first, `<script src="${name}"></script>`);
  for (const n of own.slice(1)) page = page.replace(`<script src="${n}"></script>`, '');
  // ページの中の住所（書体・絵・three）にも、同じ印を付ける
  for (const [p, [h]] of Object.entries(table)) page = page.replaceAll(`url(${p})`, `url(${p}?${h})`).replaceAll(`src="${p}"`, `src="${p}?${h}"`);
  writeFileSync(join(out, 'index.html'), page);
  const all = files(out);
  for (const f of all) if (statSync(f).size > LIMIT) throw new Error('大きすぎるファイル：' + relative(out, f));
  return {name, count: all.length, bytes: all.reduce((s, f) => s + statSync(f).size, 0)};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = build(process.argv[2] || 'dist-game');
  console.log(`${r.count} ファイル、${(r.bytes / 1048576).toFixed(1)} MB、${r.name}`);
}
