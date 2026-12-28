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

// index.html に並んだ js の名前（three は別のファイルのまま読む）
export function scripts(html) {
  return [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
}

export function build(out) {
  rmSync(out, {recursive: true, force: true});
  mkdirSync(out, {recursive: true});
  const html = readFileSync(join(SRC, 'index.html'), 'utf8');
  const list = scripts(html);
  if (list[0] !== 'three.min.js') throw new Error('index.html の最初の js が three.min.js ではない');
  const own = list.slice(1);
  const loose = readdirSync(SRC).filter(n => n.endsWith('.js') && !list.includes(n));
  if (loose.length) throw new Error('index.html が読んでいない js がある：' + loose.join('、'));
  const code = own.map(n => `// ${n}\n${readFileSync(join(SRC, n), 'utf8')}\n;\n`).join('');
  const name = `game.${createHash('sha256').update(code).digest('hex').slice(0, 12)}.js`;
  cpSync(SRC, out, {recursive: true, filter: p => !own.includes(relative(SRC, p))});
  writeFileSync(join(out, name), code);
  const first = `<script src="${own[0]}"></script>`;
  let page = html.replace(first, `<script src="${name}"></script>`);
  for (const n of own.slice(1)) page = page.replace(`<script src="${n}"></script>`, '');
  writeFileSync(join(out, 'index.html'), page);
  const all = files(out);
  for (const f of all) if (statSync(f).size > LIMIT) throw new Error('大きすぎるファイル：' + relative(out, f));
  return {name, count: all.length, bytes: all.reduce((s, f) => s + statSync(f).size, 0)};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = build(process.argv[2] || 'dist-game');
  console.log(`${r.count} ファイル、${(r.bytes / 1048576).toFixed(1)} MB、${r.name}`);
}
