// 艦級の立体の下の出典の行・注記の高さを、全艦級について幅 375px と 1280px で測り、test/holo-heights/<艦級>.json に書く
// （艦級ごとのファイルなので、別々の枝で別の艦級を測り直しても衝突しない。値の変わらない艦級のファイルは書き換わらない）。
// 試験（test/holo.test.mjs）は、画面の見込みの高さ（site/js/book.js の holoEstimate）とこの値のずれを確かめる。
// 立体の艦級を足したとき・出典や注記の文を変えたとき・CSS を変えたときに測り直す。
//
// 使い方：node profiles/tools/holo_heights.mjs [Chrome の道筋]
// - playwright が要る（リポジトリの依存には入れない。手元で npx playwright install chromium か、npm i -g playwright）
// - 組み立てた出力（scripts/build-site.mjs）を手元で配り、艦級の節の幅（.bk-body）で立体の枠を描いて測る
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { buildSite } from '../../scripts/build-site.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = await import('playwright')); }

const out = mkdtempSync(join(tmpdir(), 'eaf-heights-'));
const dist = join(out, 'dist');
await buildSite(dist);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = join(dist, p);
  if (!f.startsWith(dist) || !existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': types[extname(f)] ?? 'application/octet-stream' });
  r.end(readFileSync(f));
}).listen(0);
const port = server.address().port;
const browser = await chromium.launch(process.argv[2] ? { executablePath: process.argv[2] } : {});
const res = {};
try {
  for (const w of [375, 1280]) {
    const page = await (await browser.newContext({ viewport: { width: w, height: 900 } })).newPage();
    await page.goto(`http://localhost:${port}/#/book/CN-cls-055`);
    await page.waitForSelector('#CN-cls-055 .bk-body[data-filled]');
    res[w] = await page.evaluate(async () => {
      const m = await import('/js/profile.js');
      const holo = await (await fetch('/holo.json')).json();
      const box = document.createElement('div');
      document.querySelector('#CN-cls-055 .bk-body').appendChild(box);
      const o = {};
      for (const [id, h] of Object.entries(holo.classes)) {
        box.innerHTML = m.holoHtml(id, h, id);
        const f = box.firstElementChild;
        o[id] = f.offsetHeight + parseFloat(getComputedStyle(f).marginBottom) - f.querySelector('.holo-open').offsetHeight;
      }
      box.remove();
      return o;
    });
  }
} finally {
  await browser.close();
  server.close();
  rmSync(out, { recursive: true, force: true });
}
mkdirSync(join(ROOT, 'test/holo-heights'), { recursive: true });
for (const id of Object.keys(res[375])) writeFileSync(join(ROOT, 'test/holo-heights', `${id}.json`), `${JSON.stringify({ 375: res[375][id], 1280: res[1280][id] })}\n`);
console.log(`測った：${Object.keys(res[375]).length} 艦級 → test/holo-heights/<艦級>.json`);
