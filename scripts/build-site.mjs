// 公開の出力を組む：site/ と data/ を 1 つの置き場（既定は dist/）にまとめる。
// 使い方：node scripts/build-site.mjs [出力の置き場]
// - site/ の中身をそのまま写す（index.html の {{SITE_NAME}} は site/js/config.js のサイト名に置き換える）
// - data/ の JSON は空白を除いて写す（値は変えない）。data/README.md も写す
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync, copyFileSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function files(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...files(p));
    else out.push(p);
  }
  return out;
}

/** 出力を組み、写したファイルの一覧（出力からの道筋と大きさ）を返す */
export async function buildSite(outDir = join(ROOT, 'dist'), { root = ROOT } = {}) {
  const out = resolve(outDir);
  if (out === resolve(root) || !relative(resolve(root), out) || out === '/') throw new Error(`出力の置き場が不正：${out}`);
  rmSync(out, { recursive: true, force: true });
  const { SITE_NAME } = await import(pathToFileURL(join(root, 'site/js/config.js')).href);
  const written = [];
  const put = (rel, buf) => {
    const p = join(out, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, buf);
    written.push({ path: rel, bytes: Buffer.byteLength(buf) });
  };
  for (const f of files(join(root, 'site'))) {
    const rel = relative(join(root, 'site'), f);
    if (rel === 'index.html') put(rel, readFileSync(f, 'utf8').replaceAll('{{SITE_NAME}}', SITE_NAME));
    else put(rel, readFileSync(f));
  }
  for (const f of files(join(root, 'data'))) {
    const rel = join('data', relative(join(root, 'data'), f));
    if (f.endsWith('.json')) put(rel, JSON.stringify(JSON.parse(readFileSync(f, 'utf8'))));
    else if (f.endsWith('.md')) put(rel, readFileSync(f));
  }
  return written;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const written = await buildSite(process.argv[2] ? resolve(process.argv[2]) : undefined);
  const total = written.reduce((a, f) => a + f.bytes, 0);
  console.log(`出力 ${written.length} ファイル・${(total / 1024).toFixed(0)} KiB`);
}
