// 公開の出力を組む：site/ と data/ を 1 つの置き場（既定は dist/）にまとめる。
// 使い方：node scripts/build-site.mjs [出力の置き場] [--images] [--cache <キャッシュの置き場>]
// - site/ の中身をそのまま写す（index.html の {{SITE_NAME}} は site/js/config.js のサイト名に置き換える）
// - data/ の JSON は空白を除いて写す（値は変えない）。data/README.md も写す
// - 解説：艦級の解説（data/articles/<国>.json）に、その国の頁に載る装備の解説（data/articles/equipment.json）を合わせて置く。解説の無い国には空のファイルを置き、
//   解説が使う出典の一覧（国 → 出典の記号）を articles.json に置く（画面は開いた国の解説だけを読む）
// - profiles/ の側面図（index.json の drawn）を profiles/<艦級>.<hash>.svg に、一覧を profiles.json に置く（scripts/profiles.mjs）。
//   色はサイトの色の段に合わせて直す。出典の文字は図に残す
// - profiles/holo/ の立体のデータを艦級ごとに holo/<艦級>.<hash>.json に、一覧を holo.json に、
//   描く道具（npm の three）を vendor/three.<hash>.js に置く（scripts/holo.mjs）
// - 共有の頁を s/<ID>.html に、カードの絵を share/ に置く（scripts/share-pages.mjs）
// - 甲板の艦載機（profiles/deck）を holo/<艦級>.deck.<hash>.json に置く（scripts/deck.mjs）
// - --images のときだけ、data/media.json の写真の縮小画像を Wikimedia から取り込み img/ に置く（scripts/fetch-images.mjs）。
//   統幕の発表の PDF の中の写真（pdf_image のある行）は、PDF を取って画像を取り出し、同じ幅に縮める（OS の pdfimages と ImageMagick。無ければその写真だけ飛ばす）。
//   取り込めた写真の一覧は img-files.json。取り込めなかった写真は ::warning 注釈に出し、公開は止めない
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync, copyFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fetchImages, writeImgIndex, warningLine } from './fetch-images.mjs';
import { buildProfiles, PROFILE_INDEX } from './profiles.mjs';
import { buildHolo, HOLO_INDEX } from './holo.mjs';
import { buildAircraft } from './aircraft.mjs';
import { buildDecks } from './deck.mjs';
import { buildShare } from './share-pages.mjs';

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

/**
 * 出力を組み、写したファイルの一覧（出力からの道筋と大きさ）を返す。
 * images が真なら写真を取り込む（imageOptions は fetchImages に渡す。試験で取り込む関数を差し替える）。
 * 取り込めなかった写真は返り値の failedImages（{id, status} の配列）に入れる。
 */
export async function buildSite(outDir = join(ROOT, 'dist'), { root = ROOT, images = false, imageOptions = {} } = {}) {
  const out = resolve(outDir);
  if (out === resolve(root) || !relative(resolve(root), out) || out === '/') throw new Error(`出力の置き場が不正：${out}`);
  rmSync(out, { recursive: true, force: true });
  const { SITE_NAME, SITE_URL } = await import(pathToFileURL(join(root, 'site/js/config.js')).href);
  const written = [];
  const put = (rel, buf) => {
    const p = join(out, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, buf);
    written.push({ path: rel, bytes: Buffer.byteLength(buf) });
  };
  for (const f of files(join(root, 'site'))) {
    const rel = relative(join(root, 'site'), f);
    if (rel === 'index.html') put(rel, readFileSync(f, 'utf8').replaceAll('{{SITE_NAME}}', SITE_NAME).replaceAll('{{SITE_URL}}', SITE_URL));
    else put(rel, readFileSync(f));
  }
  for (const f of files(join(root, 'data'))) {
    if (/^articles[\\/]/.test(relative(join(root, 'data'), f))) continue; // 解説は下で国ごとにまとめて置く
    const rel = join('data', relative(join(root, 'data'), f));
    if (f.endsWith('.json')) put(rel, JSON.stringify(JSON.parse(readFileSync(f, 'utf8'))));
    else if (f.endsWith('.md')) put(rel, readFileSync(f));
  }
  // 艦級の解説：どの国にもファイルを置き（無い国は空）、使う出典の一覧を作る
  const { COUNTRY_CODES } = await import(pathToFileURL(join(root, 'site/js/labels.js')).href);
  const { articleSources, buildDb, DATA_FILES, withEquipmentArticles } = await import(pathToFileURL(join(root, 'site/js/db.js')).href);
  const { ARTICLE_DIR, ARTICLE_INDEX } = await import(pathToFileURL(join(root, 'site/js/config.js')).href);
  const readArticles = (name) => {
    const p = join(root, 'data', ARTICLE_DIR, `${name}.json`);
    return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {};
  };
  const rowsDb = buildDb(Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, JSON.parse(readFileSync(join(root, 'data', f), 'utf8'))])));
  const articles = withEquipmentArticles(rowsDb, Object.fromEntries(COUNTRY_CODES.map((c) => [c, readArticles(c)])), readArticles('equipment'));
  for (const c of COUNTRY_CODES) put(join('data', ARTICLE_DIR, `${c}.json`), JSON.stringify(articles[c]));
  // 航空機の解説：1 つのファイルのまま置き（機種の頁だけが読む）、使う出典は機種の国の分に数える
  const acArticles = readArticles('aircraft');
  put(join('data', ARTICLE_DIR, 'aircraft.json'), JSON.stringify(acArticles));
  const withAc = Object.fromEntries(Object.entries(articles).map(([c, a]) => [c, { ...a, ...Object.fromEntries(Object.entries(acArticles).filter(([id]) => rowsDb.byId.get(id)?.country === c)) }]));
  put(ARTICLE_INDEX, JSON.stringify(articleSources(withAc)));
  const classIds = new Set(JSON.parse(readFileSync(join(root, 'data/classes.json'), 'utf8')).map((c) => c.id));
  const profiles = buildProfiles(root, classIds);
  for (const f of profiles.files) put(f.path, f.buf);
  put(PROFILE_INDEX, JSON.stringify(profiles.index));
  const holo = buildHolo(root, classIds);
  for (const f of holo.files) put(f.path, f.buf);
  // 航空機の立体（.glb だけ）を同じ一覧に足す
  const planes = buildAircraft(root);
  for (const f of planes.files) put(f.path, f.buf);
  Object.assign(holo.index.classes, planes.classes);
  // 甲板の艦載機：艦級の行の glb に道筋を足す
  for (const f of buildDecks(root, holo.index.classes)) put(f.path, f.buf);
  put(HOLO_INDEX, JSON.stringify(holo.index));
  // 共有の頁（s/<ID>.html）とカードの絵（share/）
  for (const f of buildShare(root, rowsDb)) put(f.path, f.buf);
  let imgFiles = {};
  let failedImages = [];
  if (images) {
    const media = JSON.parse(readFileSync(join(root, 'data/media.json'), 'utf8'));
    const got = await fetchImages(media, out, imageOptions);
    imgFiles = got.files;
    failedImages = got.failed;
    written.cachedImages = got.cached;
    written.push(...got.written);
  }
  written.push(writeImgIndex(out, imgFiles));
  written.failedImages = failedImages;
  written.cachedImages ??= [];
  return written;
}

/** 台本の引数を読む：[出力の置き場] [--images] [--cache <キャッシュの置き場>] */
export function parseArgs(args) {
  let dir = null;
  let images = false;
  let cacheDir = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--images') images = true;
    else if (args[i] === '--cache' && args[i + 1] && !args[i + 1].startsWith('--')) cacheDir = resolve(args[++i]);
    else if (!args[i].startsWith('--') && dir === null) dir = resolve(args[i]);
    else throw new Error(`読めない引数：${args[i]}`);
  }
  return { dir: dir ?? undefined, images, cacheDir };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { dir, images, cacheDir } = parseArgs(process.argv.slice(2));
  const t0 = Date.now();
  const written = await buildSite(dir ? resolve(dir) : undefined, { images, imageOptions: { cacheDir } });
  const total = written.reduce((a, f) => a + f.bytes, 0);
  const img = written.filter((f) => f.path.startsWith('img/') && !f.path.endsWith('.json'));
  const imgBytes = img.reduce((a, f) => a + f.bytes, 0);
  const sec = ((Date.now() - t0) / 1000).toFixed(0);
  console.log(`出力 ${written.length} ファイル・${(total / 1024).toFixed(0)} KiB（写真 ${img.length} 枚・${(imgBytes / 1024).toFixed(0)} KiB、${sec} 秒）`);
  if (images) {
    // Actions のログ本文は外から読めないので、取り込めなかった写真は注釈に出す
    for (const f of written.failedImages) console.log(warningLine(f));
    console.log(`::notice::写真 ${img.length} 枚を出した（うちキャッシュから ${written.cachedImages.length} 枚、${(imgBytes / 1024).toFixed(0)} KiB・${sec} 秒）。取り込めない写真 ${written.failedImages.length} 枚`);
  }
}
