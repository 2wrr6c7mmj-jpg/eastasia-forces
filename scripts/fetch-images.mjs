// 写真の縮小画像を Wikimedia から取り込み、公開の出力（img/）に置く。公開のときだけ使う（リポジトリに画像を入れない）。
// 海上保安庁の海上保安レポートと話題の頁・台湾の海巡署・DVIDS（米軍の広報）の写真は、許した置き場の画像の URL（DIRECT_IMAGE_RES）だけを、そのまま取り込む。転送は追わない。
// 統合幕僚監部の発表の PDF の中の写真（media.json の pdf_image のある行）は、PDF を取り、頁の中の画像を取り出して同じ幅に縮める。
// - PDF は 1 つを 1 回だけ取る（同じ PDF の写真が何枚あっても）。取りに行く先は www.mod.go.jp/js/ の PDF だけ
// - 取り出しと縮小は OS の道具（poppler の pdfimages・ImageMagick の convert）。npm の依存は足さない。
//   道具が無ければ PDF の写真だけを飛ばし（「PDF の道具が無い」）、公開は止めない
// - 取り出した画像の大きさが行の width・height と違えば取り込まない（PDF が差し替わって別の画像になったときの守り）
// - 1 枚ずつ、間を空けて取る。429・503 は待って取り直す（Retry-After があれば従う）
// - 名乗り（User-Agent）にはサイトの URL だけを入れる。運営の身元・連絡先は入れない
// - 取り込めなかった写真は飛ばし、ID と HTTP の番号を返す（公開は止めない）
// - 全体の持ち時間（budgetMs）を過ぎたら、残りの写真は取らずに「time」で返す（公開を待たせすぎない）
// - cacheDir を渡すと、前回取り込んだ画像（Actions のキャッシュから戻したもの）を使う。
//   同じ写真の ID で同じ URL（幅を含む）の画像は取り直さず、足りない分だけ取る。今の media.json に無い写真はキャッシュから消す
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** Wikimedia の決まりに従う名乗り。サイトの URL だけ */
export const USER_AGENT = 'eastasia-forces-build/1.0 (+https://eastasia-forces.pages.dev/)';
/** 取り込む縮小の幅（Wikimedia の標準の幅） */
export const IMG_WIDTH = 500;
/** 出力の中の置き場 */
export const IMG_DIR = 'img';
/** 取り込めた写真の一覧（写真の ID → 出力からの道筋）。画面はこれを読む。
 * 写真の差し替えがすぐ出るよう、長くキャッシュする img/ の外に置く */
export const IMG_INDEX = 'img-files.json';

const EXTS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp']);
const RETRY_STATUS = new Set([429, 503]);

/**
 * Commons と統幕の PDF のほかに、画像の URL（image_url）をそのまま取りに行ける置き場。もともと小さい画像だけなので縮めない。
 * - 海上保安レポート（海上保安庁。公共データ利用規約）
 * - 海上保安庁の話題の頁（調査船の確認の写真など。公共データ利用規約）
 * - 台湾の海巡署の発表（政府資料開放授權條款－第1版）
 * - DVIDS の幅 1000 px の縮小（米国政府の職員が職務で撮った写真）
 */
export const DIRECT_IMAGE_RES = [
  /^https:\/\/www\.kaiho\.mlit\.go\.jp\/info\/books\/report\d{4}\/html\/[a-z]+\/images\/[0-9a-z-]+\.jpg$/,
  /^https:\/\/www\.kaiho\.mlit\.go\.jp\/info\/topics\/files\/[0-9a-z_]+\.jpg$/,
  /^https:\/\/www\.cga\.gov\.tw\/GipOpen\/wSite\/public\/(?:Data|Attachment)\/[0-9a-z]+\.jpg$/,
  /^https:\/\/d1ldvf68ux039x\.cloudfront\.net\/thumbs\/photos\/\d{4}\/\d+\/1000w_q95\.jpg$/,
];
export const isDirectImageUrl = (url) => typeof url === 'string' && DIRECT_IMAGE_RES.some((re) => re.test(url));

/** 取り込む画像の URL。Commons は縮小の URL（元の幅が求める幅以下なら元の URL）、許した置き場（DIRECT_IMAGE_RES）は元の URL。ほかは null */
export function thumbUrl(m, width = IMG_WIDTH) {
  if (isDirectImageUrl(m.image_url)) return m.image_url;
  const re = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f]\/[0-9a-f]{2})\/([^/]+)$/;
  const hit = re.exec(m.image_url ?? '');
  if (!hit) return null;
  if (m.width && m.width <= width) return m.image_url;
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${hit[1]}/${hit[2]}/${width}px-${hit[2]}`;
}

/** 統幕の発表の PDF の URL（PDF を取りに行く先はここだけ） */
export const PDF_URL_RE = /^https:\/\/www\.mod\.go\.jp\/js\/[A-Za-z0-9_/.-]+\.pdf$/;

/**
 * 統幕の発表の PDF の URL か。形（PDF_URL_RE）に加えて、道筋をさかのぼる書き方を弾く：
 * 「..」「.」だけの段・重なった「/」・「%」（%2e・%2f など）があれば偽。
 * URL として読み直した後も、同じ文字のまま・ホストが www.mod.go.jp・道筋が /js/ で始まることを確かめる
 * （https://www.mod.go.jp/js/../j/press/a.pdf は本省の /j/press/ へ行くので弾く）
 */
export function isPdfUrl(url) {
  if (typeof url !== 'string' || !PDF_URL_RE.test(url) || url.includes('%')) return false;
  const path = url.slice('https://www.mod.go.jp'.length);
  if (path.includes('//') || path.split('/').some((seg) => seg === '..' || seg === '.')) return false;
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  return u.href === url && u.protocol === 'https:' && u.hostname === 'www.mod.go.jp' && u.port === '' && u.username === '' && u.pathname.startsWith('/js/') && u.search === '' && u.hash === '';
}
/** PDF の大きさの上限（これを超える PDF は取り込まない） */
export const PDF_MAX_BYTES = 40 * 1024 * 1024;

/**
 * PDF の中の画像を指す行なら { url, page, index, crop }。そうでなければ（Commons の行）null。
 * PDF は origin_url、頁と画像の番号（頁の中で pdfimages が並べる順、1 から）は pdf_image。
 * 形が使えない行（URL が統幕の PDF でない・番号が無い）は { bad: true }
 */
export function pdfSource(m) {
  const p = m?.pdf_image;
  if (!p) return null;
  const int = (v) => Number.isInteger(v) && v >= 1;
  const c = p.crop;
  const cropOk = c === undefined || (c && [c.x, c.y].every((v) => Number.isInteger(v) && v >= 0) && int(c.w) && int(c.h));
  if (!isPdfUrl(m.origin_url) || !int(p.page) || !int(p.index) || !int(m.width) || !int(m.height) || !cropOk) return { bad: true };
  // 切り出す範囲が画像をはみ出す行は取り込まない（check.mjs が弾くことを当てにしない。道具は黙って小さい画像を出す）
  if (c && (c.x + c.w > m.width || c.y + c.h > m.height)) return { bad: true };
  return { url: m.origin_url, page: p.page, index: p.index, crop: c ? { x: c.x, y: c.y, w: c.w, h: c.h } : null, width: m.width, height: m.height };
}

/**
 * 取り込む画像を決める文字（キャッシュとファイル名の hash の元）。
 * Commons の行は縮小の URL（前からの形のまま）。PDF の行は PDF の URL・頁・画像の番号・切り出し・幅。使えなければ null
 */
export function sourceKey(m, width = IMG_WIDTH) {
  const p = pdfSource(m);
  if (!p) return thumbUrl(m, width);
  if (p.bad) return null;
  const crop = p.crop ? `&crop=${p.crop.x},${p.crop.y},${p.crop.w},${p.crop.h}` : '';
  return `pdf:${p.url}#page=${p.page}&image=${p.index}&size=${p.width}x${p.height}${crop}&width=${width}`;
}

/** 出力に置くファイル名（img/<写真の ID>.<URL・幅の hash 8 桁>.<拡張子>）。
 * 名前に hash を入れるので、写真を差し替えればすぐ新しい画像が出る（画像は長くキャッシュしてよい）。
 * PDF から取り出した写真はいつも JPEG に直して置く。
 * ID・拡張子・URL が使えなければ null */
export function imgPath(m, width = IMG_WIDTH) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(m.id ?? '')) return null;
  if (m.pdf_image) {
    const key = sourceKey(m, width);
    return key ? `${IMG_DIR}/${m.id}.${sha(key).slice(0, 8)}.jpg` : null;
  }
  const ext = /\.([A-Za-z0-9]+)$/.exec(m.image_url ?? '')?.[1]?.toLowerCase();
  if (!ext || !EXTS.has(ext)) return null;
  const url = thumbUrl(m, width);
  if (!url) return null;
  return `${IMG_DIR}/${m.id}.${sha(url).slice(0, 8)}.${ext === 'jpeg' ? 'jpg' : ext}`;
}

/** 中身の先頭のバイトから画像の種類（拡張子）を読む。読めなければ null */
export function sniffExt(buf) {
  if (!buf || buf.length < 3) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  const head = buf.subarray(0, 6).toString('latin1');
  if (head === 'GIF87a' || head === 'GIF89a') return 'gif';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

/** 道筋の拡張子と中身が合うか */
export const extMatches = (rel, buf) => sniffExt(buf) === /\.([a-z]+)$/.exec(rel)?.[1];

/** 取り込めなかった理由（注釈の括弧の中）。HTTP の番号があれば「HTTP <番号>」 */
const REASONS = { network: '通信の失敗', time: '持ち時間切れ', stop: '429 が続き打ち切り', URL: 'URL が使えない', tool: 'PDF の道具が無い' };
export function failReason(status) {
  if (typeof status === 'number' || /^\d{3}\b/.test(String(status))) return `HTTP ${status}`;
  return REASONS[status] ?? String(status);
}

/** 取り込めなかった写真の注釈（Actions の ::warning）。書式は固定（あとで注釈を読んで切り分ける） */
export function warningLine({ id, status }) {
  return `::warning::写真を取り込めない：${id}（${failReason(status)}）`;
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
  return sha(JSON.stringify(media.map((m) => [m.id, sourceKey(m, width)])));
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

/** 道具を呼ぶ（shell を通さない）。失敗は例外 */
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'ignore'], timeout: 60_000, maxBuffer: 1 << 20 }).toString();
const has = (cmd, args) => {
  try {
    run(cmd, args);
    return true;
  } catch {
    return false;
  }
};

/**
 * PDF から画像を取り出して縮める OS の道具（poppler の pdfimages と ImageMagick）。試験では差し替える。
 * - available()：道具がそろっているか
 * - extract(pdf, page, index, dir)：その頁の index 番目（1 から。pdfimages が並べる順）の画像を dir に書き、道筋を返す。無ければ null。
 *   JPEG はそのまま、ほかは PNG で出る
 * - size(file)：{ width, height }
 * - shrink(file, out, { crop, width })：切り出し（あれば）と縮小（幅が width を超えるときだけ）をして JPEG で書く。画像の付帯情報は落とす
 */
export function osPdfTools() {
  let im = null; // ImageMagick 6 は convert・identify、7 は magick
  const magick = () => {
    if (im === null) im = has('convert', ['-version']) ? 6 : has('magick', ['-version']) ? 7 : 0;
    return im;
  };
  const imRun = (tool, args) => (magick() === 7 ? run('magick', [tool, ...args]) : run(tool, args));
  // 読む形式を拡張子でなく頭の印で決めて渡す（道具に形式を推し量らせない）
  const typed = (file) => {
    const ext = sniffExt(readFileSync(file));
    if (ext !== 'jpg' && ext !== 'png') throw new Error('JPEG・PNG でない');
    return `${ext === 'jpg' ? 'jpeg' : 'png'}:${file}`;
  };
  return {
    available: () => has('pdfimages', ['-v']) && magick() > 0,
    extract(pdf, page, index, dir) {
      const prefix = join(dir, 'x');
      run('pdfimages', ['-f', String(page), '-l', String(page), '-j', '-png', pdf, prefix]);
      // 番号の順（1000 枚を超えると桁が増えるので、名前でなく数で並べる）
      const num = (f) => Number(/^x-(\d+)\./.exec(f)[1]);
      const name = readdirSync(dir).filter((f) => /^x-\d+\.[a-z0-9]+$/.test(f)).sort((a, b) => num(a) - num(b))[index - 1];
      return name ? join(dir, name) : null;
    },
    size(file) {
      const [width, height] = imRun('identify', ['-format', '%w %h', typed(file)]).trim().split(' ').map(Number);
      return { width, height };
    },
    shrink(file, out, { crop, width }) {
      const cut = crop ? ['-crop', `${crop.w}x${crop.h}+${crop.x}+${crop.y}`, '+repage'] : [];
      imRun('convert', [typed(file), '-auto-orient', '-colorspace', 'sRGB', ...cut, '-resize', `${width}x>`, '-strip', '-quality', '85', `jpeg:${out}`]);
    },
  };
}

/**
 * 写真を 1 枚ずつ取り込み、outDir/img/ に書く。
 * fetchFn・sleep・pdfTools は試験で差し替える（ネットワークも OS の道具も使わない）。
 * 429 で諦めた写真が stopAfter429 枚続いたら、残りは取らずに status 'stop' で返す（次の公開に回す）。
 * 中身の先頭のバイトが拡張子と合わなければ取り込まない。
 * PDF の写真（pdf_image のある行）は、PDF を 1 回だけ取り（同じ間・取り直し・持ち時間）、画像を取り出して縮める。
 * 道具が無ければ status 'tool'、PDF が取れなければその PDF の写真の全部を同じ status で返す。
 * 返り値：{ files: { 写真の ID: 出力からの道筋 }, written: [{path, bytes}], failed: [{id, status}], cached: [写真の ID] }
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
  stopAfter429 = 2,
  pdfTools = null,
} = {}) {
  const t0 = now();
  const files = {};
  const written = [];
  const failed = [];
  const cached = [];
  const old = cacheDir ? readCacheIndex(cacheDir) : {};
  const next = {};
  let first = true;
  let gap = delayMs; // 次の写真までの間。429 で諦めたら Retry-After 以上に広げる
  let giveUps429 = 0; // 429 で諦めた写真が続いた数
  let stopped = false;
  let tools = pdfTools; // PDF の写真に当たるまで道具を探さない
  let toolsOk = null;
  let work = null; // PDF と取り出した画像を置く一時の置き場
  const pdfs = new Map(); // PDF の URL → { path } か { status }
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
  /**
   * URL を 1 つ取る（間を空け、429・503 は待って取り直す）。check(res, buf) は中身の誤りの文（無ければ null）。
   * 返り値：{ buf } か { status }
   */
  const download = async (url, accept, check, redirect = 'follow') => {
    let status = null;
    let lastWait = 0;
    let buf = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (!first) await sleep(attempt === 0 ? gap : delayMs);
      first = false;
      let res;
      try {
        res = await fetchFn(url, {
          headers: { 'User-Agent': USER_AGENT, Accept: accept },
          redirect,
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        status = 'network';
        break;
      }
      status = res.status;
      if (res.ok) {
        const body = Buffer.from(await res.arrayBuffer());
        const bad = check(res, body);
        if (bad) {
          status = `${res.status} ${bad}`;
          break;
        }
        buf = body;
        status = null;
        break;
      }
      if (!RETRY_STATUS.has(res.status) || attempt === retries || now() - t0 > budgetMs) break;
      lastWait = Math.min(maxWaitMs, retryAfterMs(res, retryWaitMs * (attempt + 1)));
      await sleep(lastWait);
    }
    if (status === 429) {
      // 429 で諦めた：以後の間を Retry-After 以上に広げ、続くなら打ち切る
      gap = Math.max(gap, lastWait, delayMs);
      giveUps429++;
      if (giveUps429 >= stopAfter429) stopped = true;
    } else if (status === null) {
      giveUps429 = 0;
    }
    return status === null ? { buf } : { status };
  };
  /** 打ち切り・持ち時間切れなら、その status。まだ取れるなら null */
  const blocked = () => (stopped ? 'stop' : now() - t0 > budgetMs ? 'time' : null);
  /** PDF の写真 1 枚：PDF を取り（1 回だけ）、画像を取り出し、大きさを確かめ、縮める。返り値：{ buf } か { status } */
  const fromPdf = async (src) => {
    if (toolsOk === null) {
      tools ??= osPdfTools();
      toolsOk = !!tools.available();
    }
    if (!toolsOk) return { status: 'tool' };
    if (!pdfs.has(src.url)) {
      const no = blocked();
      if (no) return { status: no }; // この PDF は次の写真でも取りに行けるよう、覚えない
      work ??= mkdtempSync(join(tmpdir(), 'eaf-pdf-'));
      const got = await download(src.url, 'application/pdf', (res, body) => {
        if (body.length > PDF_MAX_BYTES) return `PDF が大きすぎる：${body.length} バイト`;
        return body.subarray(0, 5).toString('latin1') === '%PDF-' ? null : '中身が PDF でない';
      }, 'manual'); // 転送は追わない（統幕の置き場の外へ連れて行かれない。転送は HTTP 3xx の失敗として数える）
      if (got.buf) {
        const path = join(work, `${pdfs.size}.pdf`);
        writeFileSync(path, got.buf);
        pdfs.set(src.url, { path });
      } else {
        pdfs.set(src.url, { status: got.status });
      }
    }
    const pdf = pdfs.get(src.url);
    if (!pdf.path) return { status: pdf.status };
    const dir = mkdtempSync(join(work, 'i-'));
    try {
      const raw = tools.extract(pdf.path, src.page, src.index, dir);
      if (!raw) return { status: `PDF の ${src.page} 頁に ${src.index} 番の画像が無い` };
      const size = tools.size(raw);
      if (size.width !== src.width || size.height !== src.height) {
        return { status: `PDF の画像の大きさが行と違う：${size.width}×${size.height}（行は ${src.width}×${src.height}）` };
      }
      const out = join(dir, 'out.jpg');
      tools.shrink(raw, out, { crop: src.crop, width });
      const buf = readFileSync(out);
      if (sniffExt(buf) !== 'jpg') return { status: '縮めた画像が JPEG でない' };
      // 出来た画像の大きさを確かめる（切り出した範囲か画像の全体を、幅 width までに縮めた大きさ）
      const from = src.crop ?? { w: src.width, h: src.height };
      const want = from.w > width ? { width, height: Math.round((from.h * width) / from.w) } : { width: from.w, height: from.h };
      const got = tools.size(out);
      if (got.width !== want.width || Math.abs(got.height - want.height) > 1) {
        return { status: `縮めた画像の大きさが違う：${got.width}×${got.height}（見込みは ${want.width}×${want.height}）` };
      }
      return { buf };
    } catch {
      return { status: 'PDF の画像を取り出せない' };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  try {
    for (const m of media) {
      const url = sourceKey(m, width);
      const rel = imgPath(m, width);
      if (!url || !rel) {
        failed.push({ id: m.id, status: 'URL' });
        continue;
      }
      // キャッシュに同じ ID・同じ URL（PDF の写真は同じ PDF・頁・番号・切り出し）の画像があれば取り直さない
      const hit = old[m.id];
      const name = rel.slice(IMG_DIR.length + 1);
      if (cacheDir && hit && hit.url === url && hit.file === name && existsSync(join(cacheDir, name))) {
        const buf = readFileSync(join(cacheDir, name));
        if (extMatches(rel, buf)) {
          put(m, rel, buf, url);
          cached.push(m.id);
          continue;
        }
      }
      const src = pdfSource(m);
      if (src) {
        const got = await fromPdf(src);
        if (got.buf) put(m, rel, got.buf, url);
        else failed.push({ id: m.id, status: got.status });
        continue;
      }
      // 429 が続いたら、残りは取らずに次の公開に回す
      const no = blocked();
      if (no) {
        failed.push({ id: m.id, status: no });
        continue;
      }
      const got = await download(url, 'image/*', (res, buf) => {
        const type = res.headers?.get?.('content-type') ?? '';
        if (!type.startsWith('image/')) return type || 'type?';
        return extMatches(rel, buf) ? null : `中身が ${/\.([a-z]+)$/.exec(rel)[1]} でない：${sniffExt(buf) ?? '不明'}`;
      }, isDirectImageUrl(url) ? 'manual' : 'follow');
      if (got.buf) put(m, rel, got.buf, url);
      else failed.push({ id: m.id, status: got.status });
    }
  } finally {
    if (work) rmSync(work, { recursive: true, force: true });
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

/**
 * PDF の写真のうち、キャッシュに無くて取り出しの要る枚数（0 なら公開の job で OS の道具を入れなくてよい）
 */
export function pdfNeeded(media, cacheDir = null, width = IMG_WIDTH) {
  const old = cacheDir ? readCacheIndex(cacheDir) : {};
  let n = 0;
  for (const m of media) {
    if (!m.pdf_image) continue;
    const url = sourceKey(m, width);
    const rel = imgPath(m, width);
    if (!url || !rel) continue;
    const name = rel.slice(IMG_DIR.length + 1);
    const hit = old[m.id];
    if (!(cacheDir && hit && hit.url === url && hit.file === name && existsSync(join(cacheDir, name)))) n++;
  }
  return n;
}

/** 取り込めた写真の一覧を書く */
export function writeImgIndex(outDir, files) {
  const buf = JSON.stringify(files);
  writeFileSync(join(outDir, IMG_INDEX), buf);
  return { path: IMG_INDEX, bytes: Buffer.byteLength(buf) };
}

// 使い方（Actions のキャッシュの鍵）：
//   node scripts/fetch-images.mjs --media-key        … media.json の取り込みに関わる部分の hash
//   node scripts/fetch-images.mjs --cache-key <dir>  … キャッシュの中身の hash
//   node scripts/fetch-images.mjs --pdf-needed [dir]  … PDF の写真のうち、キャッシュに無くて取り出しの要る枚数
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, arg] = process.argv.slice(2);
  const root = join(fileURLToPath(new URL('..', import.meta.url)));
  const media = () => JSON.parse(readFileSync(join(root, 'data/media.json'), 'utf8'));
  if (cmd === '--media-key') {
    console.log(mediaKey(media()));
  } else if (cmd === '--pdf-needed') {
    console.log(pdfNeeded(media(), arg ?? null));
  } else if (cmd === '--cache-key' && arg) {
    console.log(cacheKey(arg));
  } else {
    console.error('使い方：--media-key | --cache-key <dir> | --pdf-needed [dir]');
    process.exit(2);
  }
}
