// 写真の縮小画像を Wikimedia から取り込み、公開の出力（img/）に置く。公開のときだけ使う（リポジトリに画像を入れない）。
// - 1 枚ずつ、間を空けて取る。429・503 は待って取り直す（Retry-After があれば従う）
// - 名乗り（User-Agent）にはサイトの URL だけを入れる。運営の身元・連絡先は入れない
// - 取り込めなかった写真は飛ばし、ID と HTTP の番号を返す（公開は止めない）
// - 全体の持ち時間（budgetMs）を過ぎたら、残りの写真は取らずに「time」で返す（公開を待たせすぎない）
// - cacheDir を渡すと、前回取り込んだ画像（Actions のキャッシュから戻したもの）を使う。
//   同じ写真の ID で同じ URL（幅を含む）の画像は取り直さず、足りない分だけ取る。今の media.json に無い写真はキャッシュから消す
import { mkdirSync, writeFileSync, readFileSync, existsSync, copyFileSync, rmSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

/** Wikimedia の決まりに従う名乗り。サイトの URL だけ */
export const USER_AGENT = 'eastasia-forces-build/1.0 (+https://eastasia-forces.pages.dev/)';
/** 取り込む縮小の幅（Wikimedia の標準の幅） */
export const IMG_WIDTH = 500;
/** 出力の中の置き場 */
export const IMG_DIR = 'img';
/** 取り込めた写真の一覧（写真の ID → 出力からの道筋）。画面はこれを読む */
export const IMG_INDEX = 'img/files.json';

const EXTS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp']);
const RETRY_STATUS = new Set([429, 503]);

/** Wikimedia の縮小の URL。元の幅が求める幅以下なら元の URL。Commons の画像でなければ null */
export function thumbUrl(m, width = IMG_WIDTH) {
  const re = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f]\/[0-9a-f]{2})\/([^/]+)$/;
  const hit = re.exec(m.image_url ?? '');
  if (!hit) return null;
  if (m.width && m.width <= width) return m.image_url;
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${hit[1]}/${hit[2]}/${width}px-${hit[2]}`;
}

/** 出力に置くファイル名（img/<写真の ID>.<拡張子>）。ID・拡張子が使えなければ null */
export function imgPath(m) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(m.id ?? '')) return null;
  const ext = /\.([A-Za-z0-9]+)$/.exec(m.image_url ?? '')?.[1]?.toLowerCase();
  if (!ext || !EXTS.has(ext)) return null;
  return `${IMG_DIR}/${m.id}.${ext === 'jpeg' ? 'jpg' : ext}`;
}

/** Retry-After（秒か日付）を ms に。読めなければ既定の ms */
function retryAfterMs(res, fallback) {
  const v = res.headers?.get?.('retry-after');
  if (!v) return fallback;
  const s = Number(v);
  if (Number.isFinite(s)) return Math.max(0, s * 1000);
  const t = Date.parse(v);
  return Number.isFinite(t) ? Math.max(0, t - Date.now()) : fallback;
}

/** キャッシュの中の一覧（写真の ID → { url, file }） */
export const CACHE_INDEX = 'index.json';

const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);

/** media.json の取り込みに関わる部分（写真の ID・画像の URL・幅）の hash。キャッシュの鍵に使う */
export function mediaKey(media, width = IMG_WIDTH) {
  return sha(JSON.stringify(media.map((m) => [m.id, thumbUrl(m, width)])));
}

/** キャッシュの中身の hash（中身が変われば違う鍵で残す） */
export function cacheKey(cacheDir) {
  const p = join(cacheDir, CACHE_INDEX);
  return existsSync(p) ? sha(readFileSync(p, 'utf8')) : 'empty';
}

function readCacheIndex(cacheDir) {
  try {
    const j = JSON.parse(readFileSync(join(cacheDir, CACHE_INDEX), 'utf8'));
    return j && typeof j === 'object' && !Array.isArray(j) ? j : {};
  } catch {
    return {};
  }
}

const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * 写真を 1 枚ずつ取り込み、outDir/img/ に書く。
 * fetchFn・sleep は試験で差し替える（ネットワークを使わない）。
 * 返り値：{ files: { 写真の ID: 出力からの道筋 }, written: [{path, bytes}], failed: [{id, status}] }
 */
export async function fetchImages(media, outDir, {
  fetchFn = globalThis.fetch,
  sleep = realSleep,
  delayMs = 1000,
  retries = 3,
  retryWaitMs = 30_000,
  maxWaitMs = 120_000,
  timeoutMs = 60_000,
  width = IMG_WIDTH,
  budgetMs = 15 * 60_000,
  now = Date.now,
  cacheDir = null,
} = {}) {
  const t0 = now();
  const files = {};
  const written = [];
  const failed = [];
  const cached = [];
  const old = cacheDir ? readCacheIndex(cacheDir) : {};
  const next = {};
  let first = true;
  const put = (m, rel, buf, url) => {
    mkdirSync(join(outDir, IMG_DIR), { recursive: true });
    writeFileSync(join(outDir, rel), buf);
    files[m.id] = rel;
    written.push({ path: rel, bytes: buf.length });
    if (cacheDir) {
      const name = rel.slice(IMG_DIR.length + 1);
      mkdirSync(cacheDir, { recursive: true });
      if (!old[m.id] || old[m.id].file !== name || old[m.id].url !== url) writeFileSync(join(cacheDir, name), buf);
      next[m.id] = { url, file: name };
    }
  };
  for (const m of media) {
    const url = thumbUrl(m, width);
    const rel = imgPath(m);
    if (!url || !rel) {
      failed.push({ id: m.id, status: 'URL' });
      continue;
    }
    // キャッシュに同じ ID・同じ URL の画像があれば取り直さない
    const hit = old[m.id];
    const name = rel.slice(IMG_DIR.length + 1);
    if (cacheDir && hit && hit.url === url && hit.file === name && existsSync(join(cacheDir, name))) {
      const buf = readFileSync(join(cacheDir, name));
      if (buf.length > 0) {
        put(m, rel, buf, url);
        cached.push(m.id);
        continue;
      }
    }
    if (now() - t0 > budgetMs) {
      failed.push({ id: m.id, status: 'time' });
      continue;
    }
    let status = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (!first) await sleep(delayMs);
      first = false;
      let res;
      try {
        res = await fetchFn(url, {
          headers: { 'User-Agent': USER_AGENT, Accept: 'image/*' },
          redirect: 'follow',
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        status = 'network';
        break;
      }
      status = res.status;
      if (res.ok) {
        const type = res.headers?.get?.('content-type') ?? '';
        if (!type.startsWith('image/')) {
          status = `${res.status} ${type || 'type?'}`;
          break;
        }
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length === 0) {
          status = `${res.status} empty`;
          break;
        }
        put(m, rel, buf, url);
        status = null;
        break;
      }
      if (!RETRY_STATUS.has(res.status) || attempt === retries || now() - t0 > budgetMs) break;
      await sleep(Math.min(maxWaitMs, retryAfterMs(res, retryWaitMs * (attempt + 1))));
    }
    if (status !== null) failed.push({ id: m.id, status });
  }
  if (cacheDir) {
    // 今の media.json に無い写真・URL の変わった古い画像はキャッシュから消す
    mkdirSync(cacheDir, { recursive: true });
    const keep = new Set(Object.values(next).map((e) => e.file));
    for (const f of readdirSync(cacheDir)) if (f !== CACHE_INDEX && !keep.has(f)) rmSync(join(cacheDir, f), { force: true });
    writeFileSync(join(cacheDir, CACHE_INDEX), JSON.stringify(Object.fromEntries(Object.keys(next).sort().map((k) => [k, next[k]]))));
  }
  return { files, written, failed, cached };
}

/** 取り込めた写真の一覧を書く */
export function writeImgIndex(outDir, files) {
  const buf = JSON.stringify(files);
  mkdirSync(join(outDir, IMG_DIR), { recursive: true });
  writeFileSync(join(outDir, IMG_INDEX), buf);
  return { path: IMG_INDEX, bytes: Buffer.byteLength(buf) };
}

// 使い方（Actions のキャッシュの鍵）：
//   node scripts/fetch-images.mjs --media-key        … media.json の取り込みに関わる部分の hash
//   node scripts/fetch-images.mjs --cache-key <dir>  … キャッシュの中身の hash
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === '--media-key') {
    const root = join(fileURLToPath(new URL('..', import.meta.url)));
    console.log(mediaKey(JSON.parse(readFileSync(join(root, 'data/media.json'), 'utf8'))));
  } else if (cmd === '--cache-key' && arg) {
    console.log(cacheKey(arg));
  } else {
    console.error('使い方：--media-key | --cache-key <dir>');
    process.exit(2);
  }
}
