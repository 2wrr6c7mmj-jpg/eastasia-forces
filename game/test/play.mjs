// 本物のブラウザ（Chrome）で遊び始めて、戦闘の画面が最後まで動くかを見る。
//   node game/test/play.mjs [--dist 組み立て済みの置き場 | --url 公開中のアドレス] [場面の名前の一部（「,」で区切って、いくつでも）]
// 場面ごとに、保存の無いまっさらなページを開く。前の場面で作られた部品が残っていると、
// 「無い部品を読みに行って止まる」誤りを見逃す（2026-12-30、#465）。
import {AsyncLocalStorage} from 'node:async_hooks';
import {spawn} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, rmSync, statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {availableParallelism, tmpdir} from 'node:os';
import {extname, join, normalize} from 'node:path';

const arg = process.argv.slice(2);
const opt = k => { const i = arg.indexOf(k); return i < 0 ? '' : arg.splice(i, 2)[1]; };
const given = opt('--dist'), live = opt('--url'), only = arg[0] || '';
const wait = ms => new Promise(r => setTimeout(r, ms));
const work = mkdtempSync(join(tmpdir(), 'play-')), dist = given || join(work, 'dist');
if (!given && !live) (await import('../build.mjs')).build(dist);

// ───── 公開と同じ見出し（CSP など）を付けて配る
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8'};
const heads = () => Object.fromEntries(readFileSync(join(dist, '_headers'), 'utf8').split('\n\n')[0].split('\n').slice(1).filter(Boolean).map(l => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const head = live ? {} : heads();
const net = {cut: 0}; // cut を 1 にすると、電波が切れたのと同じになる
const over = new Map(); // 住所 → 代わりに返す中身。null なら、そこだけ電波が切れる。404 なら、まだ無い
const server = createServer((q, s) => {
  const name = q.url.split('?')[0].replace(/^\/$/, '/index.html');
  if (net.cut || over.get(name) === null) return q.socket.destroy();
  if (over.get(name) === 404) return s.writeHead(404, {'Cache-Control': 'no-store'}).end();
  if (over.has(name)) return s.writeHead(200, {...head, 'Content-Type': MIME[extname(name)] || 'application/octet-stream'}).end(over.get(name));
  const f = join(dist, normalize(decodeURIComponent(q.url.split('?')[0])));
  const p = existsSync(f) && statSync(f).isDirectory() ? join(f, 'index.html') : f;
  if (!existsSync(p)) return s.writeHead(404).end();
  s.writeHead(200, {...head, 'Content-Type': MIME[extname(p)] || 'application/octet-stream'}).end(readFileSync(p));
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const HOME = live || `http://127.0.0.1:${server.address().port}/`;

// ───── Chrome を起こして、開発者用の口（CDP）で動かす
const bin = [process.env.CHROME_BIN, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => p && existsSync(p));
if (!bin) throw new Error('Chrome が見つからない（CHROME_BIN に場所を渡す）');
const chrome = spawn(bin, ['--headless=new', '--no-sandbox', '--no-first-run', '--mute-audio', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--remote-debugging-port=0', `--user-data-dir=${join(work, 'prof')}`, 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
// 途中で止められた時も、起こした Chrome と置き場を残さない
process.on('exit', () => { chrome.kill('SIGKILL'); try { rmSync(work, {recursive: true, force: true}); } catch { } });
for (const g of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(g, () => process.exit(1));
const wsUrl = await new Promise((ok, ng) => {
  let t = '';
  chrome.stderr.on('data', d => { t += d; const m = t.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]); });
  chrome.once('exit', c => ng(new Error(`Chrome が起動しない（${c}）${t.slice(-400)}`)));
  setTimeout(() => ng(new Error('Chrome が 60 秒で起動しない')), 6e4).unref();
});
const ws = new WebSocket(wsUrl), calls = new Map(), hear = new Set();
let seq = 0, dead = '';
await new Promise((ok, ng) => { ws.onopen = ok; ws.onerror = () => ng(new Error('Chrome につながらない')); });
ws.onclose = () => { dead = 'Chrome が落ちた'; for (const c of calls.values()) c.ng(new Error(dead)); calls.clear(); };
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (!m.id) { for (const f of hear) f(m); return; }
  const c = calls.get(m.id); if (!c) return;
  calls.delete(m.id); clearTimeout(c.t); if (m.error) c.ng(new Error(m.error.message)); else c.ok(m.result);
};
const send = (method, params = {}, sessionId) => new Promise((ok, ng) => {
  if (dead) return ng(new Error(dead)); const id = ++seq;
  const t = setTimeout(() => { calls.delete(id); ng(new Error(`90 秒たっても返事が無い（${method}）。ページが落ちたか、処理が終わらない`)); }, 9e4);
  calls.set(id, {ok, ng, t}); ws.send(JSON.stringify({id, method, params, sessionId}));
});

// ───── ページの中で使う道具（T$）。関数のまま書き、文字にして渡す。ページが開き直しても入る
function inPage() {
  window.__pano = 512; // 空の絵を小さくして、開くのを速くする
  // 待っている間は描かない（__lazy が 1 の時）。描画が遅い機械では、開いた時の 1 コマ目だけで 4 秒かかる。描く回数（__r）は数え、絵を見る所（pic）では本当に描く
  window.__r = 0; addEventListener('DOMContentLoaded', () => { if (typeof W === 'undefined') return; const f = W.render, v = W.view; W.render = (...a) => { window.__r++; return window.__lazy ? v(null) : f(...a); }; W.view = (...a) => v(...(window.__lazy ? [null] : a)); });
  const css = e => getComputedStyle(e), box = e => e.getBoundingClientRect(), mid = r => [(r.left + r.right) / 2, (r.top + r.bottom) / 2], turn = () => typeof View !== 'undefined' && View.rot;
  const name = e => String(e.textContent.trim().replace(/\s+/g, ' ') || e.getAttribute('aria-label') || e.id || (e.className.baseVal ?? e.className) || e.tagName).slice(0, 18);
  const seen = e => { if (!e || !e.getClientRects().length || css(e).visibility === 'hidden') return false; for (let a = e; a; a = a.parentElement) if (+css(a).opacity < .05) return false; return true; };
  // 押す所の上にある別の物の名。何もかぶっていなければ ''
  const over = e => { const t = document.elementFromPoint(...mid(box(e))); return t && (t === e || e.contains(t)) ? '' : t ? t.id || name(t) : '画面の外'; };
  // 送って見る箱の [横, 縦] に、続きがあるか。画面を 90 度回している時は、縦と横が入れ替わる
  const rolls = (a, s = css(a)) => { const x = /auto|scroll/.test(s.overflowX) && a.scrollWidth > a.clientWidth + 1, y = /auto|scroll/.test(s.overflowY) && a.scrollHeight > a.clientHeight + 1; return turn() ? [y, x] : [x, y]; };
  const bring = e => { for (let a = e.parentElement; a; a = a.parentElement) if (rolls(a).some(Boolean)) { const [x, y] = mid(box(e)), [u, v] = mid(box(a)); a.scrollLeft += turn() ? y - v : x - u; a.scrollTop += turn() ? u - x : y - v; } };
  // 指で押せる時（見えていて、上に別の物が無い）だけ押す。押せなければ、その理由を返す
  const press = (q, t) => {
    const e = t ? [...document.querySelectorAll(q + ' button')].find(b => b.textContent.trim() === t && b.getClientRects().length) : document.querySelector(q); if (!e) return '画面に無い'; if (e.disabled) return '押せない印が付いている'; if (!seen(e)) return '見えていない';
    if (over(e)) bring(e); const o = over(e); if (o) return `上に「${o}」がある`; e.click(); return '';
  };
  // 要素の中の割合（左から u、上から v）を、画面の座標にする
  const at = (q, u, v = .5) => { const r = box(typeof q === 'string' ? document.querySelector(q) : q); return turn() ? [r.right - v * r.width, r.top + u * r.height] : [r.left + u * r.width, r.top + v * r.height]; };
  // 画面の字とボタンを調べる：字が切れる・枠からはみ出す・同じ札の中で重なる、ボタンが画面の外か小さすぎるか隠れている、undefined や NaN。
  // 送って見る箱の中では、送れる向きに出ていてよい。「…」で終わる省略は、2 行目の説明だけに許す
  const fit = q => {
    const root = document.querySelector(q), out = new Set(), add = (t, e) => out.add(`${t}「${name(e)}」`), pad = 2;
    // 「…」で終わる箱は、右の余白の手前で字が切れる
    const inner = (a, s) => { const b = box(a), p = s.textOverflow === 'ellipsis' ? parseFloat(s.paddingRight) || 0 : 0; return {left: b.left, top: b.top, right: b.right - (turn() ? 0 : p), bottom: b.bottom - (turn() ? p : 0)}; };
    const cut = (e, r) => { let fx = 0, fy = 0; for (let a = e; a && a !== document.body; a = a.parentElement) { const s = css(a); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue; const b = inner(a, s), [x, y] = rolls(a, s), dots = s.textOverflow === 'ellipsis' ? '省略' : '切れる'; if (!fx && (r.left < b.left - pad || r.right > b.right + pad)) { if (!x) return dots; fx = 1; } if (!fy && (r.top < b.top - pad || r.bottom > b.bottom + pad)) { if (!y) return dots; fy = 1; } }
      return !fx && (r.left < -pad || r.right > innerWidth + pad) || !fy && (r.top < -pad || r.bottom > innerHeight + pad) ? '画面の外' : fx || fy ? '送れば見える' : ''; };
    const T = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), kin = e => e.closest('button,tr,.hd,.yh,.yo,.ysl,.yop,.ygz,.act') || e.parentElement;
    while (w.nextNode()) { const n = w.currentNode, e = n.parentElement; if (!n.data.trim() || !seen(e)) continue; const g = document.createRange(), b = box(e.closest('button,th,td,p,h3') || e); g.selectNodeContents(n);
      for (const r of g.getClientRects()) { if (r.width < .5) continue; const c = cut(e, r); if (c === '省略') { if (!e.closest('small,.yo,.yh')) add('途中で切れる', e); } else if (c && c !== '送れば見える') add(c === '切れる' ? '字が切れる' : '字が画面の外', e); else if (!c && (r.left < b.left - pad || r.right > b.right + pad || Math.max(b.top - r.top, r.bottom - b.bottom) > Math.max(pad + 1, r.height * .16))) add('枠からはみ出す', e); if (!c) T.push([e, r]); } }
    T.forEach(([e, a], i) => { for (const [f, b] of T.slice(i + 1)) if (e !== f && kin(e) === kin(f) && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) add(`「${name(f)}」と重なる`, e); });
    for (const b of root.querySelectorAll('button,[role=slider]')) { if (!seen(b)) continue; const r = box(b), c = cut(b, r); if (c === '送れば見える') continue; if (c) { add('画面に出ていないボタン', b); continue; } if (Math.min(r.width, r.height) < 22) add(`小さすぎるボタン（${Math.round(r.width)}×${Math.round(r.height)}）`, b); const o = over(b); if (o && !(b.closest('.yls') && document.elementFromPoint(...mid(r))?.closest('.yfo,.ypn'))) add(`「${o}」に隠れたボタン`, b); }
    const m = [root.textContent, ...[...root.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label'))].join('\n').match(/.{0,14}(undefined|NaN|\[object|Infinity).{0,14}/); if (m) out.add(`書き損じ「${m[0]}」`); return [...out];
  };
  // 1 コマ描いて（dt 秒進める。0 なら海もカメラも止まったまま）、その絵を n×n に写した色の並び。ink はその明るさの幅（真っ黒や 1 色は 2 以下、30 作戦はどれも 70 以上）
  const pic = (n, dt = .03, id = 'gl') => { const z = window.__lazy; window.__lazy = 0; try { UI.tick(dt); } finally { window.__lazy = z; } const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.drawImage(document.getElementById(id), 0, 0, n, n); return [...x.getImageData(0, 0, n, n).data]; };
  const ink = (n, dt, id) => { const d = pic(n, dt, id), l = []; for (let i = 0; i < d.length; i += 4) l.push((d[i] + d[i + 1] + d[i + 2]) / 3); return Math.round(Math.max(...l) - Math.min(...l)); };
  // 描かずに s 秒進める（描画の遅い機械で、待ち時間の大半を占めるため）。f は 1 コマごとに呼び、true を返すと止まる
  const pass = (s, f, dt = .05) => { const z = window.__lazy; window.__lazy = 1; try { for (let i = 0; i < s / dt; i++) { UI.tick(dt); if (f?.(i)) return i + 1; } return 0; } finally { window.__lazy = z; } };
  // canvas に書いた字の場所を覚える。計器（ov）と、特殊攻撃の画面と結果（spv）
  const inked = {ov: [], spv: []}; let tag = 0;
  const spy = () => {
    if (inked.on) return; inked.on = 1; const t0 = Pad.tag; Pad.tag = (...a) => { tag = 1; try { return t0(...a); } finally { tag = 0; } };
    for (const id of ['ov', 'spv']) { const g = document.getElementById(id).getContext('2d'), L = inked[id], c0 = g.clearRect, f0 = g.fillText; g.clearRect = function (...a) { L.length = 0; return c0.apply(this, a); };
      g.fillText = function (t, x, y, ...o) { const m = this.getTransform(), k = this.measureText(t), l = this.textAlign === 'center' ? x - k.width / 2 : this.textAlign === 'right' ? x - k.width : x, q = devicePixelRatio, P = [[l, y - k.actualBoundingBoxAscent], [l + k.width, y + k.actualBoundingBoxDescent]].map(([x, y]) => [(m.a * x + m.c * y + m.e) / q, (m.b * x + m.d * y + m.f) / q]).map(([x, y]) => turn() ? [innerWidth - y, x] : [x, y]), X = P.map(v => v[0]), Y = P.map(v => v[1]); if (this.globalAlpha > .25 && String(t).trim()) L.push({t: String(t), tag, left: Math.min(...X), right: Math.max(...X), top: Math.min(...Y), bottom: Math.max(...Y)}); return f0.call(this, t, x, y, ...o); }; }
  };
  // いま画面に出ている物 [名, 四角, 円か]。背景のある札はその箱、無い物は字の範囲で測る
  const items = () => {
    const o = [], all = q => [...document.querySelectorAll('#hud ' + q)].filter(e => seen(e)), put = (n, r, c) => { if (r && r.right - r.left > 1 && r.bottom - r.top > 1) o.push([n, {left: r.left, right: r.right, top: r.top, bottom: r.bottom}, c]); }, sum = L => L.length ? {left: Math.min(...L.map(r => r.left)), right: Math.max(...L.map(r => r.right)), top: Math.min(...L.map(r => r.top)), bottom: Math.max(...L.map(r => r.bottom))} : null;
    const text = e => { const s = css(e); if (s.backgroundImage !== 'none' || !/rgba\(.*, 0\)|transparent/.test(s.backgroundColor)) return box(e); const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
    for (const [n, q] of [['無線', '#rad .rb'], ['特殊攻撃の説明', '#spx'], ['故障の一覧', '#dmg'], ['ヒント', '#tip'], ['任務の札', '#gol'], ['警報', '#al'], ['知らせ', '#mk'], ['特殊攻撃の札', '#cop'], ['作戦名', '#card']]) for (const e of all(q)) if (e.textContent.trim()) put(n, text(e));
    if (!document.getElementById('spv').hidden) put('結果の帯', sum(inked.spv)); for (const [n, q] of [['船体', '#hbO'], ['被害', '#sts'], ['守る物', '#hbP'], ['任務', '#obj']]) for (const e of all(q)) if (e.textContent.trim()) put(n, text(e));
    for (const [n, q] of [['応急修理', '#bHeal'], ['中断', '#bPause'], ['レーダー', '#map'], ['舵', '#stk'], ['ボタン', '.fb']]) for (const e of all(q)) put(n + (e.matches('.fb') ? name(e) : ''), box(e), 1);
    for (const q of inked.ov) if (!q.tag) put('計器「' + q.t + '」', q); return o;
  };
  // 字の札どうし、字の札とボタンや計器が重なっている組。計器の中では、秒読みと、接近する誘導弾の警告も札に数える
  const TX = /^(無線|特殊攻撃|故障|ヒント|任務の札|警報|知らせ|作戦名|結果|計器「(TOT|AW AUTO|HATS|[^」]*対艦誘導弾 \d))/, hits = (a, b, ca, cb) => { if (ca && cb) return false; if (ca) [a, b, ca, cb] = [b, a, cb, ca]; const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w <= 1 || h <= 1) return false; if (!cb) return true; const [x, y] = mid(b), r = Math.min(b.right - b.left, b.bottom - b.top) / 2 - 4; return Math.hypot(Math.max(a.left - x, 0, x - a.right), Math.max(a.top - y, 0, y - a.bottom)) < r - 1; };
  const meet = () => { const L = items(), o = []; L.forEach(([n, a, ca], i) => { for (const [m, b, cb] of L.slice(i + 1)) if ((TX.test(n) || TX.test(m)) && n !== m && hits(a, b, ca, cb)) o.push(`${n} と ${m}`); }); return o; };
  window.T$ = {css, box, name, seen, press, at, fit, pic, ink, pass, spy, items, meet};
}

const pages = new Set(), scene = new AsyncLocalStorage(); // 開いているページ。場面ごとに分けて覚え（2 つ並べて回すため）、失敗した場面の分も、場面の終わりに閉じる
// ───── ページ 1 枚。誤り（例外、console.error、読めないファイル、CSP で止められた物）を集める。touch を 1 にすると、画面に触れて音も始め、待っている間も遊ぶ人と同じに描く
async function open(w, h, save, touch = 0, keep = 0, pre = '') {
  const {browserContextId} = await send('Target.createBrowserContext');
  const {targetId} = await send('Target.createTarget', {url: 'about:blank', browserContextId});
  const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
  const cmd = (m, p) => send(m, p, sessionId), bad = [], top = t => String(t).split('\n').slice(0, 3).join(' ');
  const on = m => {
    if (m.sessionId !== sessionId) return; const q = m.params;
    if (m.method === 'Runtime.exceptionThrown') bad.push(top(q.exceptionDetails.exception?.description || q.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && q.type === 'error') bad.push('console.error ' + top(q.args.map(a => a.description || a.value).join(' ')));
    if (m.method === 'Log.entryAdded' && q.entry.level === 'error' && !q.entry.text.includes('navigator.vibrate')) bad.push(`${q.entry.text} ${q.entry.url || ''}`);
  };
  const mine = scene.getStore() || pages, close = async () => { mine.delete(close); hear.delete(on); await send('Target.disposeBrowserContext', {browserContextId}); };
  mine.add(close); hear.add(on);
  for (const d of ['Runtime', 'Page', 'Log', 'Network']) await cmd(d + '.enable');
  // 端末に残す仕組み（sw.js）は、それを見る場面（keep）だけで動かす。動いていると、hold で通信を止められない
  if (!keep) await cmd('Network.setBypassServiceWorker', {bypass: true});
  await cmd('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: true});
  await cmd('Emulation.setTouchEmulationEnabled', {enabled: true});
  const mem = save && JSON.stringify(JSON.stringify({v: 4, ok: [], bs: {}, sb: {}, ...save})), key = save?.v === 3 ? 'ashen.g' : 'ashen.g4'; // 前の版（3）は、保存の場所が違う
  await cmd('Page.addScriptToEvaluateOnNewDocument', {source: `${pre}window.__lazy=${touch ? 0 : 1};(${inPage})();${mem ? `if(!localStorage.getItem('${key}'))localStorage.setItem('${key}',${mem});` : ''}`});
  const ev = async x => {
    const r = await cmd('Runtime.evaluate', {expression: x, returnByValue: true, awaitPromise: true});
    if (r.exceptionDetails) throw new Error(`${x.slice(0, 80)} → ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  };
  const until = async (x, what, sec = 120) => {
    for (const t0 = Date.now(); ;) {
      // ページが開き直す最中の問い合わせは、答えが返らない。次の回で聞き直す
      if (await ev(`!!(${x})`).catch(e => { if (/navigated or closed|context was destroyed|Cannot find context/.test(e.message)) return 0; throw e; })) return;
      if (Date.now() - t0 > sec * 1e3) throw new Error(`${what}：${sec} 秒待っても来ない${bad.length ? '　' + bad[0] : ''}`);
      await wait(150);
    }
  };
  // 関数のまま書いた JS を、ページの中で動かす
  const run = (f, ...a) => ev(`(${f})(${a.map(v => JSON.stringify(v)).join(',')})`);
  // 画面のボタンを、id か、窓の中の文字で押す。指で押せるようになるまで待つ
  const tap = async (q, text = '') => { for (const t0 = Date.now(); ;) { const no = await run('T$.press', q, text).catch(e => e.message); if (!no) return; if (Date.now() - t0 > 6e4) throw new Error(`「${text || q}」を押せない（${q}）：${no}${bad.length ? '　' + bad[0] : ''}`); await wait(150); } };
  // 本物の指。a から b へなぞる。座標は画面の [x, y]
  const finger = (type, ...l) => cmd('Input.dispatchTouchEvent', {type, touchPoints: l.map(([x, y], id) => ({x, y, id}))});
  const swipe = async (a, b, n = 5) => { await finger('touchStart', a); for (let i = 1; i <= n; i++) await finger('touchMove', a.map((v, k) => v + (b[k] - v) * i / n)); await finger('touchEnd'); };
  await cmd('Page.navigate', {url: HOME});
  await until('typeof UI!=="undefined"&&UI.ready', '表題');
  if (touch) { await finger('touchStart', [w / 2, 120]); await finger('touchEnd'); } // 画面に触れて、音も始める
  // 名前に part を含むファイルを、返す関数を呼ぶまで届けない（通信が止まった時の場面）
  const hold = async part => {
    const q = [], f = m => { if (m.sessionId === sessionId && m.method === 'Fetch.requestPaused') q.push(m.params.requestId); }; hear.add(f); await cmd('Fetch.enable', {patterns: [{urlPattern: `*${part}*`}]});
    return async () => { for (const requestId of q) await cmd('Fetch.continueRequest', {requestId}); hear.delete(f); await cmd('Fetch.disable'); return q.length; };
  };
  const go = url => cmd('Page.navigate', {url});
  // 遊んでいる途中で、端末を回す
  const size = async (w, h) => { await cmd('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: true}); await until(`innerWidth===${w}&&innerHeight===${h}&&document.getElementById('gl').clientWidth===${w}`, `画面の大きさ ${w}×${h}`, 20); };
  return {ev, run, until, tap, finger, swipe, hold, go, size, bad, close};
}

// 演出を「スキップ」のボタンで飛ばし、甲板にいる機は発艦させて、操作できる所まで進める。早送りは UI.tick の中（Battle.rush）で進むので、Battle.step だけを回しても終わらない
const SKIP = `(()=>{const $=id=>document.getElementById(id);
  if(!T$.pass(60,()=>{const B=Battle.B;if(!B||!B.cine&&!B.adv0)return true;if(!B.adv0&&!$('sk2').hidden)$('sk2').click()}))throw new Error('「スキップ」を押しても、操作できる所まで進まない');
  T$.pass(20,()=>{if(!$('hud').classList.contains('gnd'))return true;const a=Flight.me;if(a&&a.st==='deck'&&a.t0>.6)CSG.ctx()})})()`;
// 終わりの場面を「スキップ」で飛ばし、結果の画面（詳報）まで進める
const FINISH = "T$.pass(60,()=>{const $=id=>document.getElementById(id);if(!$('sk2').hidden)$('sk2').click();return !$('rep').hidden}),0";
// 右手のボタンが画面の中にあって、押す所に別の物がかぶっていないか。絵の縦横が画面と合っているか
const LOOK = ids => `(()=>{const out=[];for(const id of ${JSON.stringify(ids)}){const b=document.getElementById(id);if(!b){out.push(id+' が無い');continue}
  const r=b.getBoundingClientRect();if(r.width<34||r.height<34||r.left<-3||r.top<0||r.right>innerWidth+3||r.bottom>innerHeight+3){out.push(id+' が画面に出ていない '+[r.left,r.top,r.width,r.height].map(Math.round));continue}
  const t=b.querySelector('.tx').getBoundingClientRect(),e=document.elementFromPoint((t.left+t.right)/2,(t.top+t.bottom)/2);if(!e||e.closest('.fb')!==b)out.push(id+' の上に '+(e?e.id||e.className||e.tagName:'何も無い'))}
  const c=document.getElementById('gl'),k=c.width/c.height/(View.w/View.h);if(Math.abs(k-1)>.02)out.push('絵の縦横が画面と合わない '+k.toFixed(2));return out})()`;

// 戦闘の画面を見る。real：ゲーム自身のループを回したまま見る。ok：わざと起こした誤りの文
async function battle(p, ids, what, {real = 0, ok = ''} = {}) {
  const wrong = () => p.bad.find(t => !ok || !t.includes(ok)) || '', ng = t => new Error(`${what}：${t}${wrong() ? '　' + wrong() : ''}`);
  await p.until("UI.mode==='hud'&&Battle.B", `${what}：戦闘の画面`); await p.ev(SKIP);
  if (real) { const a = await p.ev('window.__lazy=0,__r'); await p.until(`__r>=${a + 3}`, `${what}：ゲームのループで絵が 3 コマ進む`, 60); } // 1 コマに 1 秒かかる機械もある
  else { await p.ev('UI.stopLoop()'); // 12 コマは描く手前まで進めて数え、本当に描くのは下の ink の 1 回だけ（描画の遅い機械では 1 コマに 1 秒かかる）
    const n = await p.ev('(()=>{const f=W.render;let n=0;W.render=()=>{n++};try{for(let i=0;i<12;i++)UI.tick(.05)}finally{W.render=f}return n})()'); if (n < 12) throw ng(`絵が進まない（12 コマのうち ${n} コマ）`); }
  const ink = await p.run('T$.ink', 32); if (ink < 20) throw ng(`絵が真っ黒か 1 色（明るさの幅 ${ink}）`);
  const miss = await p.ev(LOOK(ids)); if (miss.length) throw ng(miss.join('、'));
  if (wrong()) throw ng('誤りが出た');
}
// ボタンを押したまま n コマ進める
const press = (p, id, n) => p.ev(`(()=>{const b=document.getElementById('${id}'),f=t=>b.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:7}));f('pointerdown');for(let i=0;i<${n};i++)Battle.step(.05);f('pointerup')})()`);
const SHIP = ['fG', 'fM', 'fN', 'fD'], CV = ['fG', 'fM', 'fN', 'fD', 'fJ'], GROUP = ['zA', 'zC', 'zV', 'zD'], JET = ['yG', 'yM', 'yA', 'yF'];

// ───── 場面
// 設計室を開き、艦の立体が描かれたら、描画を止める（字とボタンを見る間は要らない。要る所では T$.pic が 1 コマ描く）
const yard = async p => { await p.tap('#bYard'); await p.until('Yard.R&&Yard.Q&&Yard.O', '設計室'); const n = await p.ev('__r'); await p.until(`__r>${n}`, '設計室に出る艦の立体', 60); await p.ev('UI.stopLoop()'); };
// いまの設計を 1 行の文字にする。画面が持つ物と、端末に保存した物が違えば '' になる
const PLAN = `(()=>{const [a,b]=[Yard.R,JSON.parse(localStorage.getItem(KEY)).yd.find(r=>r&&r.n===Yard.R.n)].map(r=>JSON.stringify([r.n,r.h,r.p,r.o||[],r.en||0,r.a||0,r.ar||0,r.c||0]));return a===b?a:''})()`;
const plan = async p => { const t = await p.ev(PLAN); if (!t) throw new Error('画面の設計と、保存した設計が違う'); return t; };
// 一覧の札を 1 つずつ選ぶ（番号を all で割った余りが no の物だけ）。選んだだけでは設計が変わらず、性能と諸元の表に書き損じやはみ出しが無く、寸法のつまみは船体と砲だけに出る
const pickAll = async (no, all) => {
  const $ = q => document.querySelector(q), nap = ms => new Promise(r => setTimeout(r, ms)), keep = JSON.stringify(Yard.R), cat = Yard._.cat, out = [];
  for (const [i, id] of [...document.querySelectorAll('#yard .yls .yi')].map(b => b.dataset.id).entries()) {
    if (i % all !== no || id === 'old' || id.startsWith('b:')) continue; // b: は上部構造と一体の物で、押すと上部構造の区分へ移る
    const e = $(`#yard .yls .yi[data-id="${id}"]`), nm = e.firstChild.textContent, add = (t, l) => { if (l.length) out.push(`${nm}（${t}）${l[0]}`); }; e.click();
    for (let k = 0; k < 150 && !(Yard._.C && Yard._.X && $('#toast').hidden); k++) await nap(20);
    if (!Yard._.X) { out.push(`${nm}：選んでも性能が出ない`); Yard._.cat = cat; continue; }
    add('性能', T$.fit('#yard')); const b = [...document.querySelectorAll('#yard .yh button')].find(b => b.textContent === '諸元'); if (b) { b.click(); add('諸元', T$.fit('#yard')); }
    const n = document.querySelectorAll('#yard .ysl').length; if (n > 0 !== (id === 'd:' || id === 'free')) out.push(`${nm}：寸法のつまみが ${n} 個`);
    if (JSON.stringify(Yard.R) !== keep) out.push(`${nm}：選んだだけで設計が変わった`);
    $('#yard .hd .bk').click(); if (Yard._.C) out.push(`${nm}：「戻る」で選択が外れない`);
  }
  return out;
};

// 区分を開いた時に、搭載中・使用中の物のどれかが、一覧の見える所にある（使っている物が無い区分は、よい）
const seeUse = () => { const l = document.querySelector('#yard .yls'), b = T$.box(l), e = [...l.querySelectorAll('.yi')].filter(b => /^[ib]:/.test(b.dataset.id) || b.classList.contains('eq')); return !e.length || e.some(e => { const r = T$.box(e); return r.left > b.left - 3 && r.right < b.right + 3 && r.top > b.top - 3 && r.bottom < b.bottom + 3; }); };
// 設計室の一覧から選び出す：種類の札、並べ替え、絞り込み、見出しの開け閉め。区分ごとに覚えていて、設計は変わらない
const sift = async (p, {act, cat, fit, ng}) => {
  const rows = () => p.run(() => [...document.querySelectorAll('#yard .yls .yi')].filter(b => b.getClientRects().length).map(b => b.dataset.id).filter(i => i.startsWith('p:'))), vals = () => p.run(() => [...document.querySelectorAll('#yard .yls .yi em')].map(e => Math.max(...e.textContent.replace(/,/g, '').match(/\d+(\.\d+)?/g).map(Number))));
  const tab = n => act('#yard .ytp', n), tool = n => act('#yard .yto', n), opt = n => act('#yard .ymn', n), calc = () => p.until('!Yard._.left', '一覧の性能の計算', 60), A = await plan(p); await cat('レーダー'); const all = await rows(), sum = [];
  for (const t of await p.run(() => [...document.querySelectorAll('#yard .ytp button')].slice(1).map(b => b.textContent))) { await tab(t); await fit(`レーダーの「${t}」`); const l = await rows(); if (!l.length) ng(`種類の札「${t}」に装備が無い`); sum.push(...l); }
  if (all.length < 20 || [...sum].sort().join() !== [...all].sort().join()) ng(`種類の札を合わせても、レーダーの全部にならない（${all.length} と ${sum.length}）`);
  await tab('すべて'); await tool('並べ替え'); await opt('探知距離'); await fit('並べ替えの窓'); const a = await vals(); await opt('短い順'); const b = await vals(); if (a.length < 20 || a.some((v, i) => i && v > a[i - 1]) || b.some((v, i) => i && v < b[i - 1])) ng(`探知距離の順に並ばない（${a.slice(0, 5)}、逆は ${b.slice(0, 5)}）`);
  // 性能の増減で並べた行の値は、その装備を選んだ時の表と同じ。装備を選ぶと、窓は閉じる
  await cat('砲熕武器'); await tool('並べ替え'); await opt('主砲火力'); await calc(); const [id, t] = await p.run(() => { const b = [...document.querySelectorAll('#yard .yls .yi')].find(b => b.dataset.id.startsWith('p:') && b.querySelector('em')); return [b.dataset.id, b.querySelector('em').textContent]; }); await act(`#yard .yls .yi[data-id="${id}"]`, '', id); await p.until('Yard._.C&&Yard._.X', `${id} の性能`, 20);
  const [d, off] = await p.run(() => [[...document.querySelectorAll('#yard .ypn .pt tr')].find(r => r.firstChild.textContent === '主砲火力')?.children[3].textContent, document.querySelector('#yard .ymn').hidden]); if (!/^\+/.test(d) || t !== `主砲火力 ${d}`) ng(`一覧の「${t}」と、選んだ時の表の「${d}」が違う`); if (!off) ng('装備を選んでも、並べ替えの窓が閉じない'); await act('#yard .hd .bk', '', '戻る');
  await cat('レーダー'); if (!await p.run(() => /探知距離\s*短い順/.test(document.querySelector('#yard .yls').textContent))) ng('区分を移ると、並べ替えを忘れる'); await tool('絞り込み'); await opt('日本'); await fit('絞り込みの窓'); const jp = await rows(); if (!jp.length || jp.length >= all.length || !await p.run(l => l.every(i => Arsenal.db(i.slice(2)).c === 'JP'), jp)) ng(`国を日本にしても、日本の装備だけにならない（${jp}）`);
  await opt('日本'); await opt('韓国'); await opt('搭載中'); if ((await rows()).length || !await p.run(() => document.querySelector('#yard .yem')?.textContent.includes('該当する装備なし'))) ng('該当が無い時の知らせが出ない'); await fit('該当が無い一覧'); await act('#yard .yls', '絞り込みを解除'); if ((await rows()).length !== all.length) ng('「絞り込みを解除」で、全部に戻らない');
  // もがみ型に載らない 46 cm 砲は「搭載可」で消え、76 mm 砲は残る。畳んだ見出しは、区分を移っても畳んだまま
  await cat('砲熕武器'); await tool('絞り込み'); await opt('搭載可'); await calc(); const g = await rows(); if (g.includes('p:type94-46cm') || !g.includes('p:oto76-sr')) ng(`「搭載可」で残る砲が違う（${g}）`); await opt('すべて'); await opt('閉じる'); await act('#yard .yls h3 button', '', '見出し'); const shut = () => p.run(() => document.querySelector('#yard .yls h3+div').hidden); if (!await shut()) ng('見出しを押しても畳まない');
  await cat('レーダー'); await tool('並べ替え'); await opt('種類順'); await cat('砲熕武器'); if (!await shut()) ng('区分を移ると、畳んだ見出しが開く'); await tool('並べ替え'); await opt('種類順'); await opt('見出しを畳む'); await fit('見出しだけの一覧'); if ((await rows()).length) ng('「見出しを畳む」で、装備の行が残る'); await opt('見出しを開く'); await opt('閉じる'); if (await shut()) ng('「見出しを開く」で開かない');
  // 中が長い札（艦橋）は、見出しだけで始まり、押した見出しが開く。「すべて」の側は開いたまま
  await cat('上部構造'); const n0 = (await rows()).length; await tab('艦橋'); await fit('「艦橋」の見出し'); if ((await rows()).length) ng('「艦橋」を選んだ時に、見出しが畳まれていない'); await act('#yard .yls h3', '艦橋（外国の艦）11'); const n1 = (await rows()).length; await tab('すべて'); if (n1 !== 11 || (await rows()).length !== n0) ng(`見出しを押した後の行の数が違う（${n1}、すべては ${n0} → ${(await rows()).length}）`);
  if (await plan(p) !== A) ng('一覧の並べ替えや絞り込みで、設計が変わった');
};

// 窓が開く・閉じるのを待つ。clean は、その画面の字とボタンに、はみ出し・重なり・書き損じが無いことを見る
const dlg = (p, t) => p.until(`!document.getElementById('dlg').hidden&&document.querySelector('#dbox h2')?.textContent===${JSON.stringify(t)}`, `「${t}」の窓`, 60), shut = p => p.until("document.getElementById('dlg').hidden", '窓を閉じる', 60);
const clean = async (p, what, q = '#dbox') => { const l = await p.run('T$.fit', q); if (l.length) throw new Error(`${what}：${l.slice(0, 3).join('、')}`); };
// 空母と戦闘機は凍結中（src/deck.js の OPEN が 0）。その間、空母の場面は飛ばし、「どこにも出ない」の場面を回す
const ice = {}, frozen = async () => { if (ice.air == null) { const p = await open(390, 675); ice.air = await p.ev('Deck.OPEN'); await p.close(); } return !ice.air; };
// 作戦を 1 つずつ、まっさらなページで始める
const start = async (from, to) => {
  const ng = [];
  for (let m = from; m <= to; m++) { const p = await open(390, 675, {tut: 1, all: 1}); try { await p.ev(`UI.sortie(1,${m}),0`); await battle(p, SHIP, `作戦 ${m}`);
    // 作戦の ap() は、自動操縦の試験で使う行き先。ねらいや引き金を書き換える物があるので、遊んでいる間に呼ばない
    await p.ev(`(()=>{const M=Battle.B.M,f=M.ap;M.ap=()=>{throw new Error('作戦 ${m}：遊んでいる間に ap() を呼んだ')};try{for(let i=0;i<70&&Battle.B;i++)Battle.step(.05)}finally{M.ap=f}})()`); } catch (e) { ng.push(e.message); } await p.close(); }
  if (ng.length) throw new Error(`${ng.length} 作戦で止まる　${ng.slice(0, 3).join(' ／ ')}`);
};

const PLAY = {
  '初めて来た人が作戦 1 を始める': async () => {
    const p = await open(390, 675, null, 1); await p.tap('#bCamp'); await p.until("UI.mode==='chart'&&document.querySelector('#ord .act .plate.pri')", '作戦を選ぶ画面');
    await p.tap('#ord .act .plate.pri'); await p.until("document.querySelector('#bf .sk')", '作戦説明'); await p.tap('#bf .sk'); await p.until("document.querySelector('#bf .go .red')", '作戦説明の終わり'); await p.tap('#bf .go .red');
    await battle(p, SHIP, '作戦 1', {real: 1});
    // 艦橋の会話と被弾の場面を抜け、敵が出て誘導弾が届く所まで進めてから、右手のボタンを順に押す
    if (!await p.ev('T$.pass(80,()=>Battle.B.lock&&Battle.B.mok)')) throw new Error('敵が射程に入らない');
    for (const [id, name, x, n] of [['fG', '主砲', 'Battle.B.shot', 60], ['fM', '誘導弾', 'Battle.P.ml', 40], ['fD', '囮', 'Battle.P.chn', 6]]) { const a = await p.ev(x); await press(p, id, n); if (await p.ev(x) === a) throw new Error(`${name}のボタンを押しても働かない`); }
    const was = await p.ev("(()=>{window.__l=Battle.B.lock;return Battle.B.tg.length})()"); await p.tap('#fN'); if (was > 1 && await p.ev('Battle.B.lock===__l')) throw new Error('目標のボタンを押しても切り替わらない');
    return p;
  },
  '画面を順に開く': async () => {
    const p = await open(390, 675, {tut: 1, ok: [1, 2]}, 1), chart = () => p.until("UI.mode==='chart'&&document.querySelector('#ord .act .plate')", '作戦を選ぶ画面', 60), title = () => p.until("UI.mode==='title'", '表題', 60);
    await clean(p, '表題', '#title');
    await p.tap('#bSnd'); await dlg(p, '設定'); await clean(p, '設定'); await p.tap('#dbox', '端末への保存・データの引き継ぎ'); await dlg(p, '端末への保存・データの引き継ぎ'); await clean(p, '端末への保存'); await p.tap('#dbox', '戻る'); await dlg(p, '設定'); await p.tap('#dbox', '閉じる'); await shut(p);
    // 資料は、全部の項目を開いて戻る
    await p.tap('#bInfo'); await p.until("document.querySelectorAll('#dbox .lst button').length>3", '資料の窓', 60); const top = await p.ev("document.querySelector('#dbox h2').textContent"), all = await p.run(() => [...document.querySelectorAll('#dbox .lst button')].map(b => b.textContent.trim())); await clean(p, '資料');
    for (const t of all) { await p.tap('#dbox', t); await dlg(p, t); await clean(p, t); await p.tap('#dbox', '戻る'); await dlg(p, top); }
    await p.tap('#dbox', '戻る'); await shut(p);
    // 艦を選ぶ。題名から来たら題名へ、作戦から来たら作戦へ戻る
    const ship = async (i, id) => { await p.until('UI.shipReady()', '艦を選ぶ画面', 60); await p.tap(`#dk .dl [data-i="${i}"]`); await p.until('UI.shipReady()', '艦の入れ替え', 60); await clean(p, id, '#dk'); await p.tap('#dk .di', 'この艦を使用'); await p.until(`S.id==='${id}'`, '選んだ艦になる', 20); };
    await p.tap('#bShip'); await ship(3, 'JP-cls-akizuki'); await p.tap('#dk .bk'); await title(); if (!await p.ev("document.getElementById('title').textContent.includes('あきづき')")) throw new Error('題名の画面に、選んだ艦の名前が出ない');
    await p.tap('#bCamp'); await chart(); await clean(p, '作戦を選ぶ画面', '#chart'); await p.tap('#ord .st2 .lk'); await ship(1, 'JP-cls-murasame'); await chart();
    await p.ev('UI.sortie(1,1),0'); await battle(p, SHIP, '作戦 1', {real: 1});
    await p.tap('#bPause'); await dlg(p, '中断'); await clean(p, '中断'); await p.tap('#dbox', '操作'); await dlg(p, '操作'); await p.tap('#dbox', '戻る'); await shut(p); await p.tap('#bPause'); await dlg(p, '中断'); await p.tap('#dbox', '再開'); await shut(p);
    await p.ev("Battle.K.fail('試し'),T$.pass(20,()=>!document.getElementById('rep').hidden),0"); await p.until("!document.getElementById('rep').hidden", '負けた結果の画面', 60); await clean(p, '負けた結果', '#rep');
    await p.tap('#rep', '作戦一覧'); await chart(); await p.tap('#chp .bk'); await title();
    await p.tap('#bYard'); await p.until("Yard.R&&document.querySelector('#yard .yls .yi')", '設計室'); await p.tap('#yard .hd .bk'); await title(); return p;
  },
  '作戦を終えて、次の作戦に出る': async () => {
    // 遊ぶ人と同じに、端末に残す仕組みを動かしたまま回す
    const p = await open(390, 675, {tut: 1}, 0, 1); await p.ev('UI.sortie(1,1),0'); await battle(p, SHIP, '作戦 1'); await p.ev('Battle.K.win(4),0'); await p.ev(FINISH); await p.until("!document.getElementById('rep').hidden", '結果の画面', 60);
    await p.tap('#rep', '次の作戦'); await p.until("UI.mode==='chart'", '作戦を選ぶ画面'); if (await p.ev('UI.mid') !== 2) throw new Error('次の作戦が選ばれていない');
    await p.ev('UI.sortie(1,2),0'); await p.until('Battle.B&&Battle.B.id===2', '作戦 2'); await battle(p, SHIP, '作戦 2'); return p;
  },
  '会話と映像は、触れば次へ進み、ボタンで飛ばせる': async () => {
    // 所有者の指摘（2027-01-01「スキップできないし、触っても進まない。ミッションの始まる直前と終わった瞬間のムービーも同様」）の再発を防ぐ。
    // 横画面の設定（中身を 90 度回す）で、本物の指で触る。ゲームの時間は試験が進め、触ってから 0.5 秒の間に、台詞が替わるか場面が進むことを見る。触らなければ、その間には何も変わらない
    const p = await open(390, 675, {tut: 1, all: 1, land: 1}), out = [], bad = new Set(); await p.ev("UI.stopLoop(),window.__n=0,addEventListener('click',()=>{__n++},true),0");
    const touch = async ([x, y], what) => { const n = await p.ev('__n'); await p.finger('touchStart', [x, y]); await p.finger('touchEnd'); await p.until(`__n>${n}`, `${what}：指で触った事がページに届く`, 5); };
    // s 秒進める。a を渡すと、その時の様子（出した台詞の数、字幕の有無、場面、詳報）から変わった所で止まる。[変わったか, いまの様子, 話し手, 文] を返す
    const pass = (s, a) => p.run((s, a) => { const see = () => { const C = Battle.B && Battle.B.cine; if (C) C.no ||= window.__c = (window.__c || 0) + 1; return [UI.said, document.querySelector('#rad p') ? 1 : 0, C ? C.no : 0, document.getElementById('rep').hidden ? 0 : 1].join(); }, q = T$.pass(s, () => a != null && see() !== a), e = i => (document.querySelector('#rad ' + i) || {textContent: ''}).textContent; return [q, see(), e('b'), e('p')]; }, s, a);
    // last があれば、1 秒だけ戦ってボタンを並べてから、作戦の最後の局面（終わりの場面）へ飛ぶ
    const begin = async (m, last) => { await p.ev(`window.__b=Battle.B,UI.sortie(1,${m}),0`); await p.until(`UI.mode==='hud'&&Battle.B&&Battle.B!==__b&&Battle.B.id===${m}`, `作戦 ${m}`); if (last) { await p.ev(SKIP); await p.ev('T$.pass(1),Battle.go(Math.max(...Object.keys(Battle.M.PH)),1),0'); } };
    // 触る所。親指が乗っている、舵と主砲の所も入れる（見えない間も、触ると次へ進むこと）
    const SPOT = [['真ん中', .5, .5], ['舵の所', '#stk', .16], ['主砲の所', '#fG', .84], ['字幕の所', .5, .92], ['左上寄り', .3, .35]];
    for (const [m, last, name] of [[1, 0, '作戦 1 の始まりの会話'], [2, 0, '作戦 2 の始まりの映像'], [4, 1, '作戦 4 の終わり'], [6, 1, '作戦 6 の終わり']]) {
      const end = last ? "!document.getElementById('rep').hidden" : '!Battle.B.cine&&!Battle.B.adv0', ok = async what => { if (last) return; const l = await p.ev(LOOK(SHIP)); if (l.length) throw new Error(`${name}を${what}後、操作できない：${l[0]}`); };
      await begin(m, last); let n = 0, still = 0; const said = [], dead = new Set();
      for (; n < 120; n++) {
        const [, a, , t] = await pass(.3); if (await p.ev(end)) break;
        // 見えない舵やボタンが触る所を取っていないか。触らなければ進まないか。どちらも、長めの台詞が出ている時に 1 回だけ見る
        if (!still && t.length > 14) { still = 1; const l = await p.run(() => [...document.querySelectorAll('#hud button,#stk')].filter(e => { if (!e.getClientRects().length || T$.seen(e)) return false; const o = document.elementFromPoint(...T$.at(e, .5)); return o && (o === e || e.contains(o)); }).map(e => e.getAttribute('aria-label') || e.id)); if (l.length) bad.add(`${name}：見えないのに触れる物がある（${l.join('・')}）`); if ((await pass(.5, a))[0]) throw new Error(`${name}：触らなくても 0.5 秒で進む（この試験の見方が合っていない）`); }
        const [w, x, y] = SPOT[n % 5]; await touch(await p.run((x, y) => typeof x !== 'string' ? T$.at('#hud', x, y) : T$.box(document.querySelector(x)).width ? T$.at(x, .5) : T$.at('#hud', y, .72), x, y), name); const b = await pass(.5, a); if (!b[0] && !await p.ev(end)) dead.add(w); if (b[3]) said.push(b[2] + '：' + b[3]);
      }
      if (dead.size) bad.add(`${name}：触っても進まない所がある（${[...dead].join('・')}）`); if (n >= 120) throw new Error(`${name}：120 回触っても終わらない`); if (!n) throw new Error(`${name}：触る間も無く終わる（この試験が何も見ていない）`); await ok('触って進めた');
      // 作戦 4 の終わりでは、艦長が戦死し、当直士官が指揮を継ぐ
      if (m === 4) { const miss = (await p.ev("Story.T[4].say.hitcap.map(q=>q[1].slice(0,9))")).filter(t => !said.some(s => s.includes(t))); if (miss.length) throw new Error(`${name}：艦長が戦死する場面の台詞が出ない（「${miss[0]}…」）`); }
      // 右上の「スキップ」を 1 回だけ触る
      await begin(m, last); await pass(.6); const no = await p.run(() => { const e = document.getElementById('sk2'), [x, y] = T$.at(e, .5); return T$.seen(e) && document.elementFromPoint(x, y) === e ? '' : '「スキップ」が見えていないか、上に別の物がある'; }); if (no) throw new Error(`${name}：${no}`);
      await touch(await p.run('T$.at', '#sk2', .5), `${name}の「スキップ」`); if (!await p.run(end => T$.pass(10, () => eval(end)), end)) throw new Error(`${name}：「スキップ」を 1 回押しても、${last ? '詳報' : '操作できる所'}まで進まない`); await ok('飛ばした'); out.push(`${name} ${n} 回`);
    }
    console.log('　触った数：' + out.join('、')); if (p.bad.length) bad.add(p.bad[0]); if (bad.size) throw new Error([...bad].join(' ／ ')); return p;
  },
  '作戦 1 で、操作を 1 つずつ覚えて、詳報まで進む': async () => {
    // 段（my.st）が 1 から 5 へ進み、段ごとに、使う物へ枠（.tch）と説明が付く。枠の付いた物を使って進める。艦と「あきさめ」は、沈まないようにしておく
    const p = await open(390, 675, {tut: 1}); await p.ev('UI.sortie(1,1),0'); await battle(p, SHIP, '作戦 1'); const keep = 'Battle.P.hp=Battle.P.max,Battle.B.gauge=100', out = [];
    const go = (s, x) => p.ev(`T$.pass(${s},()=>{${keep};return ${x}})`), use = async (st, id, name, act, x) => {
      if (!await go(90, `Battle.B.my.st===${st}&&document.getElementById('${id}').classList.contains('tch')`)) throw new Error(`「${name}」の段に進まないか、枠が出ない（いまは段 ${await p.ev('Battle.B.my.st')}）`); out.push(name);
      await go(1, 0); const [on, tip] = await p.run(() => [[...document.querySelectorAll('#hud .tch')].filter(e => T$.seen(e)).map(e => e.id).join('・'), document.getElementById('tip').textContent]); if (on !== id) throw new Error(`「${name}」の段で、枠の付いた物が違う（${on || 'なし'}）`); if (tip.length < 9) throw new Error(`「${name}」の段で、説明が出ない`);
      const a = await p.ev(x); await act(); if (await p.ev(x) === a) throw new Error(`「${name}」の段で、枠の付いた物を使っても働かない`);
    }, push = (id, n) => press(p, id, n);
    await use(1, 'stk', '舵と速力', async () => { const h = await p.ev('[Battle.P.h,Battle.P.v]'), c = await p.run('T$.at', '#stk', .5); await p.finger('touchStart', c); await p.finger('touchMove', [c[0] + 40, c[1] - 45]); await go(5, 0); await p.finger('touchEnd'); const [a, b] = await p.ev('[Battle.P.h,Battle.P.v]'); if (!(a > h[0] + .05 && b > h[1] + 1)) throw new Error(`左スティックを右上へ倒しても、面舵と増速にならない（針路 ${(a - h[0]).toFixed(2)} rad、速力 ${(b - h[1]).toFixed(1)}）`); }, 'Battle.P.h');
    // TOT を教える前の、まだ使えない間から、1 枚目のコンソールの素材を、ゲームが自分で裏で読む。絵は戦闘の 1 コマごとに 1 枚ずつ GPU へ上がるので、待つ間も時間を進める（試験から Con.want を呼ぶと、ゲームが読んでいる事の確かめにならない）
    if (!await p.ev('!!Battle.B.M.quiet')) throw new Error('作戦 1 の初めから、協同攻撃が使えてしまう'); await p.until(`(T$.pass(.05,()=>{${keep}}),Con.ready(innerWidth/innerHeight))`, 'TOT を教える前の、コンソールの素材', 90);
    await use(2, 'fG', '主砲', () => push('fG', 80), 'Battle.B.shot'); await use(3, 'fM', '対艦誘導弾', () => push('fM', 40), 'Battle.P.ml');
    await use(4, 'fM', '対空誘導弾', async () => { if (!await go(20, "Battle.B.inb.length&&/対空/.test(document.getElementById('fM').textContent)")) throw new Error('敵の誘導弾が来ても、ボタンが「対空誘導弾」に替わらない'); await push('fM', 20); }, 'Battle.P.ml');
    await use(5, 'fS', 'TOT', () => push('fS', 1), "Battle.B.SP?Battle.B.SP.k:''"); if (await p.run(() => { T$.pic(8); return Battle.B.ins?.sp?.k; }) !== 'con') throw new Error('初めての TOT で、コンソールの映像が出ない');
    // 残りは 1 発で沈む所まで弱めておき、終わりの場面を飛ばして、詳報まで行く
    if (!await p.ev(`T$.pass(150,i=>{${keep};for(const e of Battle.E)if(!e.dead)e.hp=Math.min(e.hp,30);if(i%60===0)document.getElementById('fM').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:7}));if(i%60===8)document.getElementById('fM').dispatchEvent(new PointerEvent('pointerup',{bubbles:true,cancelable:true,pointerId:7}));return Battle.B.ph===4||Battle.outro})`)) throw new Error('残りの敵を沈めても、終わりの場面にならない');
    await p.ev(FINISH); await p.until("!document.getElementById('rep').hidden&&S.ok.includes(1)", '詳報', 20); if (p.bad.length) throw new Error(p.bad[0]);
    // 1 度覚えた人には、枠を出さない
    await p.ev('window.__b=Battle.B,UI.sortie(1,1),0'); await p.until("UI.mode==='hud'&&Battle.B&&Battle.B!==__b", '2 度目の作戦 1'); await p.ev(SKIP); await go(3, 0); if (await p.ev("Battle.B.my.st!==1||!!document.querySelector('#hud .tch')")) throw new Error('2 度目の作戦 1 でも、枠が出る'); return p;
  },
  '前の版の進み具合を引き継ぎ、前の版に消されない': async () => {
    // 前の版で 12 作戦を終え、電磁砲と 28 cm 砲塔の艦を造った人。図面の番号が入れ替わっても、使えたままにする。設計は、前の版（2026-12-31 に公開していた物）が保存した形のまま
    const yd = {"n":"電磁砲","h":"JP-cls-maya","e":"gt","ep":1,"a":0,"p":[["maya-b",20.5,0,0,0],["rail",58.5,0,0,0],["maya-f",-4,0,0,0],["maya-h",-34,0,0,0],["vls64",47,0,0,0],["phal",34.5,0,0,0],["t90",2,8,1,1],["sram",-44,0,0,0],["tt",-9.5,8,0,1],["dec",13.5,8.5,0,1],["vls32",-58,0,0,0],["g280",0,0,0,0]],"q":{"ok":true,"y":[[5.4,null,1.02,0,0],[7.89,null,1,"ffffffff10ffffffff",0],[5.39,null,0.98,0,0],[5.37,null,0.98,0,0],[7.33,null,1,0,0],[13,null,1,"fffffff00008ffffff",0],[9.14,9.14,1,0,0],[14.07,null,1,"cffffffffffffffff7",0],[12.29,11.54,1,0,0],[12.2,12.2,1,0,0],[5.36,null,1,0,0]],"ml":116,"hp":1436,"kn":30.4,"d":8320,"li":0.05,"arm":0,"td":0.01,"rad":3.6,"tp":6,"chn":2,"cw":2,"hel":1,"gn":1,"gp":1,"st":0,"tube":8,"cell":96,"in":{"r":[["mag",250,370,0],["mag",-390,-295,0],["eng",-280,-150,0],["gen",-145,-90,0],["eng",-85,50,0],["gen",55,105,0],["fuel",110,245,0],["fuel",-450,-395,0],["crew",-395,-295,1],["dc",-180,-120,1],["cic",50,105,1],["crew",105,370,1]],"h":[-450,-395,-295,-150,-90,50,105,245,370],"mg":[1,1,1,1,1,1,1,1,1,1,1],"bh":0.86,"fuel":600,"cr":1,"dc":1,"n":2,"own":0}}};
    const p = await open(390, 675, {v: 3, tut: 1, ok: Array.from({length: 12}, (_, i) => i + 1), bs: {1: [5000, 'A']}, yd: [yd]});
    await p.until("document.querySelector('#dbox').textContent.includes('全面改訂')", '作戦が新しくなった知らせ', 60); await p.tap('#dbox', '閉じる');
    if (!await p.ev('S.v===4&&!S.ok.length&&S.old.ok.length===12')) throw new Error('前の版の進み具合の移り方が違う');
    const no = await p.ev("(async()=>{const r=S.yd[0];await Yard.need0(Yard.needOf(r));return Yard.calc(Yard.solve(r)).errs.filter(t=>t.includes('未解放'))})()"); if (no.length) throw new Error('前の版で使えた部品が使えない：' + no[0]);
    // 新しい版で 1 つ終えた後に、残っていた前の版のタブが、古い中身を書く
    await p.ev("S.ok.push(1),save(),localStorage.setItem('ashen.g',JSON.stringify({v:3,ok:[],bs:{}})),window.__was=1"); await p.go(HOME); await p.until('typeof UI!=="undefined"&&!window.__was&&UI.ready', '開き直した表題');
    if (!await p.ev('S.ok.length===1&&S.old&&S.old.ok.length===12')) throw new Error('前の版のタブが書いた中身で、進み具合が消えた'); return p;
  },
  '機雷を敷く作戦を、どの艦でも始められる': async () => {
    // 主砲が船体と一体の艦、まだ立体を読んでいない艦、囮の発射機を積んでいない設計の艦。開いてすぐの出撃で、機雷が 8 個ある
    const ids = ['US-cls-DDG1000', 'JP-cls-asagiri', '']; let last;
    for (const id of ids) {
      if (last) await last.close(); const p = last = await open(390, 675, {tut: 1, all: 1, cvn: 1}), n = id || '設計の艦'; if (id) await p.ev(`S.id='${id}',0`);
      if (!id && !await p.ev("(async()=>{let r=Yard.blankRec(0);r.h='JP-cls-hayabusa';r=await Yard.auto(r);r.p=r.p.filter(q=>q[0]!=='dec');await Yard.need0(Yard.needOf(r));Yard.seal(r);Yard.slots()[0]=r;Yard.reg();save();S.id=Yard.id(0);return r.q.ok})()")) throw new Error('設計が出撃できる形にならない');
      await p.ev('UI.sortie(1,8),0'); await battle(p, SHIP, `作戦 8（${n}）`); const c = await p.ev('Battle.P.chn'); if (c !== 8) throw new Error(`${n}：機雷が ${c} 個しか無い`);
    }
    return last;
  },
  '設計室で造った艦で出る': async () => {
    const p = await open(390, 675, {tut: 1});
    if (!await p.ev("(async()=>{let r=Yard.blankRec(0);r.h='JP-cls-mogami';r=await Yard.auto(r);await Yard.need0(Yard.needOf(r));Yard.seal(r);Yard.slots()[0]=r;Yard.reg();save();return r.q.ok})()")) throw new Error('設計が出撃できる形にならない');
    await p.ev('S.id=Yard.id(0),UI.sortie(1,2),0'); await battle(p, SHIP, '設計室の艦');
    // 作戦を 1 つも終えていない人の設計室：書き損じが無く、まだ使えない物は、選んで性能を見られるだけで載せられない
    const q = await open(390, 675, {tut: 1}); await yard(q); const A = await plan(q); let n = 0;
    for (const c of await q.run(() => [...document.querySelectorAll('#yard .yct button')].map(b => b.textContent))) {
      await q.tap('#yard .yct', c); await clean(q, c, '#yard'); const id = await q.run(() => document.querySelector('#yard .yls .yi.lk')?.dataset.id || ''); if (!id) continue;
      await q.tap(`#yard .yls .yi[data-id="${id}"]`); await q.until('Yard._.C&&Yard._.X', `${c}の、まだ使えない物の性能`, 20); const [t, off] = await q.run(() => { const b = document.querySelector('#yard .yfo .pri'); return [b.textContent, b.disabled]; });
      if (!off || !/作戦 \d+/.test(t)) throw new Error(`${c}：まだ使えない物なのに「${t}」が押せる`); if (await plan(q) !== A) throw new Error(`${c}：まだ使えない物で設計が変わった`); await q.tap('#yard .hd .bk'); n++;
    }
    if (n < 5) throw new Error(`まだ使えない物が ${n} 区分にしか無い（この試験が何も見ていない）`); if (q.bad.length) throw new Error(q.bad[0]); return p;
  },
  '設計室を、4 つの画面で使う': async () => {
    let last; const bad = [];
    for (const [no, [w, h, land]] of [[390, 675, 0], [360, 640, 0], [667, 375, 0], [390, 675, 1]].entries()) {
      if (last) await last.close();
      const p = last = await open(w, h, {tut: 1, all: 1, land}), at = `${w}×${h}${land ? '（横画面の設定）' : ''}`, did = [], ng = t => { throw new Error(t); }, act = (q, n, what = n) => { did.push(what); return p.tap(q, n); };
      const fit = async (what, q = '#yard') => bad.push(...(await p.run('T$.fit', q)).map(t => `${at}の${what}：${t}`)), row = id => act(`#yard .yls .yi[data-id="${id}"]`, '', id), cat = n => act('#yard .yct', n), go = n => act('#yard .yfo', n), put1 = n => act('#ypl .act', n);
      try {
      const perf = () => p.run(() => Perf.yard(Yard.R, Yard.O)), same = async (a, what) => { if (await plan(p) !== a) ng(what); };
      await yard(p); if (await p.run('T$.ink', 24) < 40) ng('艦の立体が出ない');
      // 全部の区分を開いて、装備を 1 つずつ選ぶ。装備は 4 つの画面で分け合い、全部を 1 回ずつ見る
      for (const c of await p.run(() => [...document.querySelectorAll('#yard .yct button')].map(b => b.textContent))) { await cat(c); if (!await p.run(seeUse)) bad.push(`${at}の${c}：開いた時に、搭載中の物が見えない`); await fit(c); bad.push(...(await p.run(pickAll, no, 4)).map(t => `${at}の${c}：${t}`)); }
      await sift(p, {act, cat, fit, ng});
      // 選んで、位置を決めて、「搭載」を押した時だけ設計が変わる。「取消」なら元のまま、「元に戻す」で前の設計に戻る
      const A = await plan(p), back = async what => { await act('#yard', '元に戻す'); await p.until(`${PLAN}===${JSON.stringify(A)}`, `${what}の後、「元に戻す」で戻る`, 15); };
      await cat('上部構造'); await row('p:@mast/14/2'); await go('位置決め'); await p.until('Yard._.G', '位置決めの画面', 20); await fit('位置決め'); const x = await p.ev('Yard._.G.x');
      const tr = u => p.run('T$.at', '#ytr', u); await p.swipe(await tr(.5), await tr(.2)); if (await p.ev('Yard._.G.x') === x) ng('位置決めの帯をなぞっても、装備が動かない');
      await p.swipe(await tr(.9), await tr(.998)); if (!await p.ev("Yard._.G.err&&document.querySelector('#ypl .act .pri').disabled&&document.querySelector('#ypl .ywy').textContent.length>3")) ng('載せられない所で、理由が出ないか「搭載」が押せる');
      await put1('取消'); await same(A, '「取消」を押したのに、設計が変わった'); await go('位置決め'); await p.until('Yard._.G', '位置決めの画面', 20); await put1('搭載');
      const B = JSON.parse(await plan(p))[2]; if (B.length !== JSON.parse(A)[2].length + 1 || B.at(-1)[0] !== '@mast/14/2') ng('「搭載」を押しても、マストが載らない'); await back('搭載');
      // 換装、艦内装備の搭載、装甲の変更も、押した時だけ変わって、元に戻る
      for (const [c, id, b, ok] of [['砲熕武器', 'p:oto76-sr', '換装', a => a[2].some(q => q[0] === 'oto76-sr')], ['艦内装備', 'o:aid', '搭載', a => a[3].includes('aid')], ['船体', 'r:3', '変更', a => /3/.test(a[6].s)]]) { await cat(c); await row(id); await same(A, `${c}を選んだだけで、設計が変わった`); await go(b); if (!ok(JSON.parse(await plan(p)))) ng(`${c}の「${b}」を押しても変わらない`); await back(`${c}の${b}`); }
      // 船体の寸法：つまみを引くと見込みの性能が変わり、「変更」で全長と性能が変わる。見込みは少し間引いて計算されるので、いまの寸法に追い付くのを待つ
      const bar = (n, u) => p.run((n, u) => T$.at(`#yard .ysl[aria-label="${n}"] .tk`, u), n, u), P0 = await perf(), L0 = await p.ev('Yard.O.d.L');
      await cat('船体'); await row('d:'); await p.swipe(await bar('全長', .3), await bar('全長', .5)); await p.until(`Yard._.X.R.h===YForm.hkey(Yard._.C.q)&&Yard._.X.O.d.L>${L0}+40&&document.querySelectorAll('#yard .ypn .pt tr').length>2`, '全長のつまみに合わせて、見込みの性能が出る', 15);
      await fit('船体の寸法'); await same(A, '寸法のつまみを引いただけで、設計が変わった'); await go('変更'); const P1 = await perf(), L1 = await p.ev('Yard.O.d.L'); if (!(L1 > L0 + 40 && P1.D > P0.D * 1.1 && P1.turn < P0.turn && P1.kn !== P0.kn)) ng(`船体の寸法を変えても、性能が変わらない（全長 ${L0} → ${L1} m、旋回率 ${P0.turn.toFixed(1)} → ${P1.turn.toFixed(1)}）`); await back('船体の寸法の変更');
      // 船体を選ぶ：「船体のみ」は装備をそのまま移し、「標準装備」は、その船体の兵装で組み直す
      if (!no) for (const [b, ok] of [['船体のみ', (a, b) => a[2].some(q => b[2].some(r => r[0] === q[0]))], ['標準装備', (a, b) => a[2].length > 3]]) { await cat('船体'); await row('h:JP-cls-akizuki'); await p.until("Yard._.C?.k==='h'&&Yard._.X&&document.getElementById('toast').hidden", '選んだ船体の性能', 40); await fit(`船体の「${b}」`); await same(A, '船体を選んだだけで、設計が変わった'); await go(b); await p.until(`${PLAN}&&${PLAN}!==${JSON.stringify(A)}`, `船体の「${b}」で変わる`, 40); const r = JSON.parse(await plan(p)); if (r[1] !== 'JP-cls-akizuki' || !ok(r, JSON.parse(A))) ng(`船体の「${b}」で、船体か装備が違う`); await back(`船体の「${b}」`); }
      // 砲の寸法：口径を変えると、火力と射撃間隔が変わる
      await cat('砲熕武器'); await row('free'); await p.until('Yard._.X', '砲塔の寸法', 15); const g0 = await p.ev('[Yard._.X.P.gun,Yard._.X.P.rl]'); await p.swipe(await bar('口径', .3), await bar('口径', .15)); await p.until(`Yard._.X.R.p[Yard._.X.ix][0]===YForm.key('gun',Yard._.C.q)&&Yard._.X.P.gun!==${g0[0]}&&Yard._.X.P.rl!==${g0[1]}`, '口径のつまみに合わせて、砲の性能が変わる', 15); await fit('砲塔の寸法');
      await same(A, '砲の寸法を変えただけで、設計が変わった'); await go('位置決め'); await p.until('Yard._.G', '位置決めの画面', 20); await put1('搭載'); const P2 = await perf(); if (!(P2.gun > P0.gun * 1.02)) ng(`寸法を決めた砲を載せても、火力が変わらない（${P0.gun.toFixed(0)} → ${P2.gun.toFixed(0)}）`); await back('砲の搭載');
      // 塗装：押すと、すぐ艦の色が変わる。海もカメラも止めて、色だけを替えた絵を比べる
      await cat('塗装'); await p.run(() => T$.pass(4)); const look = () => p.run(() => T$.pic(64, 0)), dif = (a, b) => a.reduce((q, v, i) => q + Math.abs(v - b[i]), 0) / a.length, c0 = await look(), c1 = await look();
      await p.tap('#yard .ycl button[aria-label="黒"]'); const c2 = await look(), still = dif(c0, c1), moved = dif(c1, c2); if (!(moved > .8 && moved > still * 3)) ng(`塗装を変えても、艦の色が変わらない（絵の差 ${still.toFixed(2)} → ${moved.toFixed(2)}）`); await fit('塗装');
      // 設計コード：渡して、同じ艦が造れる。壊れた文字は受け付けない
      const now = await plan(p), list = async n => { await p.tap('#yard .ynm'); await fit('設計一覧', '#dbox'); await p.tap('#dbox', n); }, put = async t => { await list('設計コード入力'); await p.run(t => { document.querySelector('#dbox textarea').value = t; }, t); await p.tap('#dbox', '読み込む'); };
      await list('設計コード出力'); await p.until("/^FIB[01]-/.test(document.querySelector('#dbox textarea')?.value)", '設計コード', 20); const code = await p.ev("document.querySelector('#dbox textarea').value"); await p.tap('#dbox', '閉じる');
      for (const t of ['違う', code.slice(0, 50)]) { await p.ev("UI.toast('')"); await put(t); await p.until("document.getElementById('toast').textContent.includes('不正')", '壊れた設計コードを断る', 20); await p.tap('#dbox', '戻る'); await same(now, '壊れた設計コードで、設計が変わった'); }
      await put(`これ　${code}　です`); await p.until(`Yard.slots().filter(Boolean).length===2&&Yard.R&&document.getElementById('toast').hidden`, '設計コードの艦が開く', 40); if (JSON.stringify(JSON.parse(await plan(p))) !== now) ng('設計コードで、同じ艦が造れない');
      } catch (e) { throw new Error(`${at}：${e.message}（直前の操作：${did.slice(-4).join(' → ')}）`); }
      if (p.bad.length) bad.push(`${at}：${p.bad[0]}`);
    }
    if (bad.length) throw new Error(`${bad.length} 件　${bad.slice(0, 4).join(' ／ ')}`); return last;
  },
  '設計した艦を、試航してから使う': async () => {
    const p = await open(390, 675, {tut: 1, all: 1}); await yard(p); await p.tap('#yard .yfo', '試航'); await p.until('window.Trial&&Trial.on', '試航の画面', 60); await p.ev('UI.stopLoop()'); if (await p.run('T$.ink', 24) < 20) throw new Error('試航の画面が真っ黒');
    const go = s => p.run(s => { T$.pass(s); UI.tick(.01); return document.querySelector('#tri .tp').textContent; }, s), hit = t => p.tap('#tri .tc', t), out = [], want = (what, t, re) => { out.push(what); if (!re.test(t)) throw new Error(`${what}：結果が出ない（${t}）`); if (p.bad.length) throw new Error(`${what}：${p.bad[0]}`); };
    await clean(p, '試航', '#tri'); await hit('前進一杯'); want('前進一杯', await go(40), /[\d.]+\s*(kt|ノット)/); await clean(p, '前進一杯の結果', '#tri'); await hit('面舵一杯'); want('面舵一杯', await go(25), /旋回/); const v = await p.ev('Battle.P.v'); if (!(v > 3)) throw new Error(`前進一杯なのに進まない（${v}）`);
    const n = await p.ev('Battle.B.shot'); await hit('斉射'); want('斉射', await go(8), /\d+\s*\/\s*\d+\s*基/); if (!(await p.ev('Battle.B.shot') > n)) throw new Error('斉射を押しても、砲が撃たない'); await clean(p, '斉射の結果', '#tri');
    await hit('被弾試験'); want('被弾試験', await go(1), /−\s*\d/); await p.tap('#tri .tp .sg', '機関室'); await hit('被弾試験'); want('機関室への被弾', await go(1), /−\s*\d/); await clean(p, '被弾の結果', '#tri'); if (!(await p.ev('Battle.P.hp/Battle.P.max') < .99)) throw new Error('被弾しても船体が減らない'); await hit('復旧'); if (await p.ev('Battle.P.hp<Battle.P.max')) throw new Error('「復旧」で直らない');
    await p.tap('#tri .hd .bk'); await p.until('Yard.on&&!Trial.on&&Yard.R&&Yard.Q', '設計室に戻る'); await p.tap('#yard .yfo', 'この艦を使用'); await p.until("S.id.startsWith('Y-')", '設計した艦を使う', 20); await p.tap('#yard .hd .bk'); await p.until("UI.mode==='title'", '表題'); await p.ev('UI.sortie(1,2),0'); await battle(p, SHIP, '設計した艦'); return p;
  },
  '試航の読み込みを中止しても、設計室に残る': async () => {
    const p = await open(390, 675, {tut: 1, all: 1}); await yard(p); const free = await p.hold('/m/'); await p.tap('#yard .yfo', '試航'); await p.until("!document.getElementById('quit').hidden", '「中止」', 40); await p.tap('#quit'); await p.until('Yard.on&&Yard.R&&Yard.Q', '設計室に戻る');
    if (!await free()) throw new Error('読み込みを止められていない'); await wait(1800); if (await p.ev("Trial.on||!Yard.on||document.getElementById('yard').hidden||document.getElementById('yard').inert")) throw new Error('中止した後に届いた読み込みで、設計室が消えた');
    await p.tap('#yard .yfo', '試航'); await p.until('window.Trial&&Trial.on', 'もう一度、試航'); return p;
  },
  '横画面で始めて、縦画面に戻す': async () => {
    const p = await open(390, 675, {land: 1, tut: 1}, 1); await p.ev('UI.sortie(1,1),0'); await battle(p, SHIP, '横画面', {real: 1});
    await p.tap('#bPause'); await p.tap('#dbox', '縦画面にする'); await battle(p, SHIP, '縦画面', {real: 1}); return p;
  },
  '画面の一部が壊れても、残りは動く': async () => {
    // 左上の表示、計器の途中、戦闘の処理。どれが壊れても、絵とボタンは続き、勝てば結果まで進める
    for (const [what, x] of [['左上の表示', 'Pad.goal=E'], ['計器の途中', 'Battle.M.marks=E'], ['戦闘の処理', 'Battle.M.tick=E']]) {
      const p = await open(390, 675, {tut: 1}); await p.ev('UI.sortie(1,1),0'); await p.until("UI.mode==='hud'&&Battle.B", '戦闘の画面'); await p.ev(SKIP);
      await p.ev(`(()=>{const E=()=>{throw new Error('わざと起こした誤り')};${x}})()`);
      await battle(p, SHIP, what, {ok: 'わざと'}); if (!p.bad.length) throw new Error(`${what}：誤りが記録に残っていない`);
      await p.ev('Battle.K.win(4),0'); await p.ev(FINISH); await p.until("!document.getElementById('rep').hidden", `${what}：勝った後の結果`, 30);
      const other = p.bad.find(t => !t.includes('わざと')); if (other) throw new Error(`${what}：${other}`); await p.close();
    }
  },
  '空母で出た後に、普通の艦で出る': async () => {
    if (await frozen()) return {skip: '空母は凍結中（src/deck.js の OPEN が 0）'};
    const p = await open(390, 675, {tut: 1, all: 1, cvt: 1}); await p.ev("S.id='US-cls-CVN68',UI.sortie(1,2),0"); await battle(p, CV, '空母');
    await p.ev("S.id='JP-cls-maya',UI.sortie(1,2),0"); await p.until("UI.mode==='hud'&&Battle.B&&!CSG.nm", '艦の入れ替え'); await battle(p, SHIP, '普通の艦'); return p;
  },
  '空母打撃群で出る': async () => {
    if (await frozen()) return {skip: '空母は凍結中（src/deck.js の OPEN が 0）'};
    const p = await open(390, 675, {tut: 1}); await p.ev('S.csg.tut=1,CSG.open(),0'); await p.until("!document.getElementById('csg').hidden", '編成の画面');
    await p.ev('CSG.start(),0'); await p.until("UI.mode==='hud'&&Battle.B&&CSG.on", '打撃群'); await battle(p, await p.ev("CSG.ctl==='jet'") ? JET : GROUP, '打撃群'); return p;
  },
  '凍結中の空母と戦闘機が、どこにも出ない': async () => {
    if (!await frozen()) return {skip: '空母は凍結中でない（src/deck.js の OPEN が 1）'};
    // 前に空母で遊んでいた人。30 作戦を全部終え、空母を選んだまま保存してある
    const p = await open(390, 675, {tut: 1, all: 1, cvn: 1, cvt: 1, id: 'US-cls-CVN68', ok: Array.from({length: 30}, (_, i) => i + 1)}), NO = '空母|航空母艦|戦闘機の操縦|着艦|発艦|艦載機|操縦', none = async (what, q, re = NO) => { const m = await p.run((q, re) => { const t = [...document.querySelectorAll(q)].filter(e => T$.seen(e)).map(e => e.innerText).join('\n').match(new RegExp(`.{0,12}(${re}).{0,12}`)); return t && t[0]; }, q, re); if (m) throw new Error(`${what}に「${m}」と出る`); };
    if (await p.ev("T$.seen(document.getElementById('bCsg'))")) throw new Error('題名に、空母打撃群の入口が出ている'); await none('題名', '#title'); if (await p.ev('!!Deck.CV[S.id]')) throw new Error('空母を選んだままになっている');
    await p.tap('#bShip'); await p.until('UI.shipReady()', '艦を選ぶ画面', 60); const cv = await p.run(() => { const l = document.querySelector('#dk .dl'), t = l.textContent; return Object.values(Deck.CV).map(c => c.n).filter(n => t.includes(n)); }); if (cv.length) throw new Error(`艦艇の一覧に「${cv[0]}」が出ている`); await none('艦艇の一覧', '#dk'); await p.tap('#dk .bk'); await p.until("UI.mode==='title'", '表題', 60);
    await p.tap('#bSnd'); await dlg(p, '設定'); await none('設定', '#dbox'); await p.tap('#dbox', '閉じる'); await shut(p);
    // 敵の大型兵器の原型（実在の空母の計画など）は、説明なので出てよい
    await p.tap('#bInfo'); await p.until("document.querySelectorAll('#dbox .lst button').length>3", '資料の窓', 60); const top = await p.ev("document.querySelector('#dbox h2').textContent"); await none('資料', '#dbox');
    for (const t of await p.run(() => [...document.querySelectorAll('#dbox .lst button')].map(b => b.textContent.trim()))) { await p.tap('#dbox', t); await dlg(p, t); if (t !== '敵の大型兵器') await none(t, '#dbox', t === '操作' ? NO : '空母打撃群|戦闘機の操縦|着艦'); await p.tap('#dbox', '戻る'); await dlg(p, top); } await p.tap('#dbox', '戻る'); await shut(p);
    // 空母を選んだ保存のまま出撃しても、普通の艦で始まる
    await p.ev('UI.sortie(1,2),0'); await battle(p, SHIP, '空母を選んだ保存での出撃'); const odd = await p.run(() => [Battle.P.air && '航空隊がある', T$.seen(document.getElementById('fJ')) && '発艦のボタンが出る', (CSG.nm || CSG.on) && '空母打撃群が始まる'].filter(Boolean)); if (odd.length) throw new Error(`空母を選んだ保存での出撃：${odd[0]}`);
    await p.tap('#bPause'); await dlg(p, '中断'); await none('中断の窓', '#dbox'); await p.tap('#dbox', '操作'); await dlg(p, '操作'); await none('戦闘中の操作の窓', '#dbox'); return p;
  },
  '僚艦の弾が、艦から出る': async () => {
    const p = await open(390, 675, {tut: 1, all: 1}); await p.ev('UI.sortie(1,2),0'); await battle(p, SHIP, '作戦 2');
    // 敵の誘導弾を何度か来させ、あきさめが撃った迎撃弾が現れた所を、あきさめの真ん中から測る
    const r = await p.ev(`(()=>{const K=Battle.K,A=K.A,got=new Map();for(let i=0;i<1200&&got.size<6&&Battle.B&&!Battle.B.over;i++){if(i%160===0){K.P.hp=K.P.max;K.raid(6,.4,2300,{just:1,at:K.P})}Battle.step(.05);for(const s of K.sam)if(s.a===A&&!got.has(s))got.set(s,Math.hypot(s.x-A.x,s.z-A.z))}
      return {n:got.size,far:Math.round(Math.max(0,...got.values())),half:Math.round(A.L/2)}})()`);
    if (r.n < 3) throw new Error(`あきさめが迎撃弾を撃たない（${r.n} 発）`); if (r.far > r.half + 12) throw new Error(`あきさめの弾が、艦の真ん中から ${r.far} m の所に出る（艦首まで ${r.half} m）`); return p;
  },
  '特殊攻撃（TOT・AW AUTO・HATS）を使う': async () => {
    // 始まった特殊攻撃を、何も押さずに終わりまで進める。映像のカットを 1 枚ずつ写し（名前と明るさの幅。計算の画面も、センサーの映像と同じく立体の側の絵に映る）、結果の帯の中身を控える。後ろの 5 つは、どの見え方のカットか、ふつうの映像の仕上げ、センサーの映像の仕上げ、字の面、無線の字幕の下の空きの余り（要る高さは、縦 60 px・横 48 px）
    const watch = p => p.run(() => {
      const o = {cut: []}, say = Film.result, P = Battle.P, name = X => X.o2 ? '計算の画面' : X.deep ? '水中' : X.g ? '命中' : X.cap?.a || 'カット'; Film.result = (r, t) => { o.res = {...o.res, ...r}; return say(r, t); };
      try { for (let i = 0; i < 30; i++) { const ok = T$.pass(60, () => { P.hp = P.max; const B = Battle.B, X = B.ins; return B.over || !B.SP && !B.ST && !X && !Film.busy || X && !X.shot && X.t > .4; }), X = Battle.B.ins; if (!ok) { o.stuck = 1; break; } if (!X || X.shot) break; X.shot = 1; o.cut.push([name(X), T$.ink(24, .03, 'gl'), (X.sp || X.sn)?.k, W.film, !!Sensor.on, !document.getElementById('spv').hidden, !X.o2 ? Math.round(innerHeight - document.getElementById('rad').getBoundingClientRect().bottom) - (innerWidth < innerHeight ? 60 : 48) : 99]); } } finally { Film.result = say; } return o;
    });
    // k を使える相手が来て、ボタンの名前もそれに変わる所まで進める（押すと、ボタンに出ている物が始まる）
    const near = (p, k, btn = 'fS') => p.run((k, btn) => T$.pass(150, () => { const B = Battle.B; Battle.P.hp = Battle.P.max; B.co = 2; return !B.SP && !B.ST && !B.ins && Coop.best() === k && (document.getElementById(btn)?.getAttribute('aria-label') || '').includes(Coop.KIND[k].n); }), k, btn);
    const go = async (p, k, btn = 'fS') => { const n = await p.ev('Battle.B.co'), eye = await p.ev('Math.hypot(W.cam.position.x-Battle.P.x,W.cam.position.y,W.cam.position.z-Battle.P.z)'); await press(p, btn, 1); if (await p.ev('Battle.B.SP&&Battle.B.SP.k') !== k) throw new Error(`${k}：ボタンを押しても始まらない（${await p.ev(`Coop.KIND['${k}'].why()||'理由なし'`)}）`); if (await p.ev('Battle.B.co') !== n - 1) throw new Error(`${k}：使っても、残りの回数が減らない`);
      // 押してから暗くなるまで（dk の間）は、いまの戦闘の絵のまま。次のカットのカメラへ、先に飛ばない
      const off = await p.run(eye => { const P = Battle.P, c = W.cam.position, X = Battle.B.ins; let m = 0, n = 0; if (!X) return 0; for (; Battle.B.ins === X && X.t < X.dk && n < 12; n++) { T$.pass(.02, null, .02); if (X.t < X.dk) m = Math.max(m, Math.abs(Math.hypot(c.x - P.x, c.y, c.z - P.z) / eye - 1)); } return n ? m : 9; }, eye); if (off > .2) throw new Error(off === 9 ? `${k}：押した直後の絵を見られない` : `${k}：押した直後に、次のカットの構図へ飛ぶ（自艦との距離が ${Math.round(off * 100)}% 変わる）`); };
    const done = (o, k, cuts) => { if (o.stuck) throw new Error(`${k}：終わらない`); const L = o.cut.map(c => c[0]), dark = o.cut.find(c => c[1] < 16); if (dark) throw new Error(`${k}：「${dark[0]}」のカットが真っ黒（明るさの幅 ${dark[1]}）`); if (!cuts && L.length) throw new Error(`${k}：映像を切ったのに「${L[0]}」が出る`); if (cuts && (L[0] !== '計算の画面' || !cuts.every(c => L.includes(c)))) throw new Error(`${k}：映像のカットが足りない（${L.join('・') || 'なし'}）`);
      // コンソール → 発射はふつうの映像 → 弾頭の視点だけが赤外線（HATS は、水中の音響画像） → 弾着はふつうの映像
      if (cuts) { const V = o.cut.slice(1).map(c => c[2]).join(' '), odd = o.cut.slice(1).find(c => c[2] === 'vis' ? c[3] !== 1 || c[4] || !c[5] : c[3] || !c[4]), ok = {tot: /^vis( ir)+( vis)+$/, aaw: /^vis( ir)+$/, hat: /^vis vis snr( vis)+$/}[k]; if (!ok.test(V)) throw new Error(`${k}：映像の見え方の並びが違う（${V}）`); if (odd) throw new Error(`${k}：「${odd[0]}」のカットの仕上げが、見え方（${odd[2]}）と合わない`); const low = o.cut.find(c => c[6] < 0); if (low) throw new Error(`${k}：「${low[0]}」のカットで、無線の字幕が、兵装と秒読みの字に重なる（空きが ${-low[6]} px 足りない）`); }
      if (!o.res || typeof o.res.a !== 'number' || !o.res.r) throw new Error(`${k}：結果が出ない`); return `${k} ${o.res.l} ${o.res.a}${o.res.b ? '／' + o.res.b : ''}　${o.res.r}`; }, out = [];
    // 1 枚目のコンソール：画面の向きに合う素材が出て、画面の中身が動き、無線の字幕も隠れず、発射で灯りが赤へ替わり、主画面の窓に次のカットの映像が映る
    const load = async p => { await p.run(() => { T$.pass(5, () => { Battle.P.hp = Battle.P.max; }); }); await p.until('(Con.want(),Con.ready(innerWidth/innerHeight))', 'コンソールの素材', 90); };
    const reel = async (p, wide) => {
      // low は、下の 4 分の 1（操作盤。主画面の字の色に引きずられない所）の赤÷青。win は、窓に映す絵の明るさの幅
      const see = t => p.run(t => {
        T$.pass(9, () => !Battle.B.ins || Battle.B.ins.t >= t, .02); const X = Battle.B.ins, d = T$.pic(80, .001), tv = Con.feed(X); let r = 0, b = 0, h = 0, win = 0; for (let i = 0; i < d.length; i += 4) { h = (h * 31 + d[i + 1]) | 0; if (i >= d.length * .75) { r += d[i]; b += d[i + 2]; } }
        if (tv) { const u = new Uint8Array(tv.width * tv.height * 4); W.R.readRenderTargetPixels(tv, 0, 0, tv.width, tv.height, u); let lo = 999, hi = 0; for (let i = 0; i < u.length; i += 252) { const v = u[i] + u[i + 1] + u[i + 2]; lo = Math.min(lo, v); hi = Math.max(hi, v); } win = Math.round((hi - lo) / 3); }
        return {k: X?.sp?.k, wide: Con.q?.js.asp > 1, low: r / b, h, tv: !!tv, win, nx: X?.nx?.sn?.k, rad: getComputedStyle(document.getElementById('rad')).opacity};
      }, t);
      const o = await see(.9), a = await see(1.9), b = await see(2.09), c = await see(2.25); for (const q of [o, a, b, c]) if (q.k !== 'con') throw new Error(`コンソールが出ない（${q.k}）`); if (o.wide !== wide) throw new Error(`${wide ? '横' : '縦'}の画面で、${o.wide ? '横長' : '縦長'}の素材が出る`); if (o.rad !== '1') throw new Error('コンソールの間、無線の字幕が隠れる'); if (o.h === a.h) throw new Error('コンソールの画面が動かない');
      // 飛び込みの終わりのコマと、次のカットの始まりのコマの差。窓の映像が、次のカットのカメラで描かれ、終わりには全画面に替わっていれば、同じ絵につながる
      const j = await p.run(() => { const X = Battle.B.ins; T$.pass(9, () => Battle.B.ins !== X || X.t >= X.T - .012, .01); const a = T$.pic(48, .001), k = Battle.B.ins === X && X.sp?.k; T$.pass(.2, () => Battle.B.ins !== X, .01); const b = T$.pic(48, .001); return {k, n: Battle.B.ins?.sn?.k, d: a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length * 4 / 3}; });
      if (process.env.SHOWNUM) console.log('　測った値', JSON.stringify({low: [o, a, b, c].map(q => +q.low.toFixed(2)), win: c.win, ...j, d: +j.d.toFixed(1)}));
      if (b.low < a.low * 1.6) throw new Error(`発射で、室内の灯りが赤へ替わらない（操作盤の赤÷青 ${a.low.toFixed(2)} → ${b.low.toFixed(2)}）`); if (a.tv) throw new Error('発射の前から、次のカットを描いている'); if (!c.tv || c.nx !== 'vis' || c.win < 30) throw new Error(`主画面の窓に、次のカットの映像が無い（${c.nx}、明るさの幅 ${c.win}）`);
      if (j.k !== 'con' || j.n !== 'vis' || j.d > 14) throw new Error(`飛び込みの終わりと、次のカットの始まりの絵がつながらない（${j.k} → ${j.n}、差 ${j.d.toFixed(1)}）`);
      const w = await watch(p); w.cut.unshift(['計算の画面', c.win, 'con', 0, false, false, 99]); return w; // 1 枚目はここで見終えたので、並びの頭に足す
    };
    let p = await open(390, 675, {tut: 1, all: 1}); await p.ev('UI.sortie(2,30),0'); await battle(p, SHIP, '作戦 30');
    await load(p);
    // コンソールの途中で、GPU の中身が失われて、作り直しになる事がある（ほかのアプリから戻った時など。ゲームは中断の窓を出す）。上げた絵も消えるので、捨てて読み直す。読み終わるまでは、代わりの画面の中身が出て、真っ黒にならない。そのあとの 1 枚目は、元と同じに出る（下の reel）
    if (!await near(p, 'tot')) throw new Error('初めの TOT を使う相手が来ない'); await go(p, 'tot'); await p.run(() => { T$.pass(9, () => !Battle.B.ins || Battle.B.ins.t >= .8, .02); }); const free = await p.hold('con-');
    await p.run(() => { const x = W.R.getContext().getExtension('WEBGL_lose_context'), f = W.onLost; window.__gl = 0; W.onLost = v => { f(v); if (!v) { window.__gl = Con.any ? 2 : 1; W.onLost = f; } }; x.loseContext(); setTimeout(() => x.restoreContext(), 300); });
    await p.until('window.__gl', 'GPU の中身の作り直し', 90); if (await p.ev('window.__gl') === 2) throw new Error('GPU の中身が失われても、コンソールの素材を捨てない（筐体の無い絵が出る）'); await dlg(p, '中断'); await p.tap('#dbox', '再開'); await shut(p); await p.ev('UI.stopLoop()');
    const dim = await p.run(() => { T$.pass(.09, null, .03); const ink = T$.ink(24, .03, 'gl'); /* 字の面は 1 秒に 24 回しか描かないので、少し進めてから見る */ return [Battle.B.ins?.sp?.k, Con.any, ink]; }); if (dim[0] !== 'con' || dim[1]) throw new Error(`コンソールの途中で、素材の無い所を見られない（${dim}）`); if (dim[2] < 40) throw new Error(`コンソールの途中で素材が消えると、真っ黒になる（明るさの幅 ${dim[2]}）`);
    await free(); await p.run(() => { T$.pass(60, () => { const B = Battle.B; Battle.P.hp = Battle.P.max; return B.over || !B.SP && !B.ST && !B.ins && !Film.busy; }); }); await load(p);
    // 主画面の目標の札：いちばん長い敵の名前でも、8 方位と遠近のどこにいても、海図の中に収まる（右の表・下の帯・枠の外に隠れない）
    const hid = await p.run(() => {
      const P = Battle.P, C = CanvasRenderingContext2D.prototype, f = C.fillText, g = Object.assign(document.createElement('canvas'), {width: ConUI.MW, height: ConUI.MH}).getContext('2d'), n = 'クレリン級電磁砲搭載艦', o = []; let at; C.fillText = function (t, x, y, ...r) { if (t === n) at = [x, y, this.measureText(t).width].map(Math.round); return f.call(this, t, x, y, ...r); };
      try { for (const D of [900, 4100]) for (let d = 0; d < 8; d++) { at = null; const a = d * Math.PI / 4 + .2; ConUI.tot({tg: {k: 's', n, x: P.x + Math.cos(a) * D, z: P.z + Math.sin(a) * D}, tot: Battle.B.t + 8, T: 6.6, plan: [{a: P, x: P.x, z: P.z, n: 'まや', w: '17 式対艦誘導弾', v: 8, t: 0}]}).main(g, 1.7, [0, 0, 1, 1], false, null); if (!at || at[0] < 4 || at[0] + at[2] > 648 || at[1] < 85 || at[1] > 640) o.push(`${D} m・${d * 45} 度（${at}）`); } } finally { C.fillText = f; } return o;
    });
    if (hid.length) throw new Error(`TOT の主画面で、目標の名前が海図からはみ出す：${hid.join('、')}`);
    if (!await near(p, 'tot')) throw new Error('TOT を使う相手が来ない'); await go(p, 'tot'); out.push(done(await reel(p, false), 'tot', ['命中']));
    // 映像は、画面に触れると終わる。その後も攻撃は続き、結果が出る
    if (!await near(p, 'tot')) throw new Error('2 度目の TOT を使う相手が来ない'); await go(p, 'tot'); await p.ev('T$.pass(1),0'); if (!await p.ev('!!Battle.B.ins')) throw new Error('TOT の映像が始まらない'); await p.finger('touchStart', [195, 250]); await p.finger('touchEnd'); if (await p.ev('!!Battle.B.ins')) throw new Error('映像が、画面に触れても終わらない'); done(await watch(p), 'tot', null);
    const raid = async () => { await p.run(() => { T$.pass(20, () => { Battle.P.hp = Battle.P.max; return !Battle.B.SP && !Battle.B.ST; }); Battle.K.vampire(8, .35, 2600, {sp: 1.1, gap: .22}); T$.pass(3); Battle.B.co = 2; }); if (!await near(p, 'aaw')) throw new Error('AW AUTO を使う相手が来ない'); await go(p, 'aaw'); };
    // コンソールの途中で端末を回しても、いまある素材で続け、合う方が読めたら替えて、使わない方を捨てる。見せ場は終わりまで進む
    await raid(); const spin = async (w, h, wide) => { await p.size(w, h); const q = await p.run(() => { const ink = T$.ink(24, .02, 'gl'); return [Battle.B.ins?.sp?.k, Con.q?.js.asp > 1, ink]; }); if (q[0] !== 'con' || q[1] !== wide || q[2] < 40) throw new Error(`途中で ${w}×${h} に回すと、コンソールが続かない（${q}）`); };
    await p.run(() => { T$.pass(9, () => !Battle.B.ins || Battle.B.ins.t >= .8, .02); }); await spin(675, 390, false); await p.until('(Con.want(),Con.ready(innerWidth/innerHeight))', '回した後の、合う方の素材', 90); await spin(675, 390, true); if (await p.ev('(Con.want(),Con.ready(.5))')) throw new Error('端末を回した後も、使わない向きの素材を捨てない');
    out.push(done(await watch(p), 'aaw', ['迎撃'])); await p.size(390, 675);
    // 中断の窓で映像を切ると、カットを出さずに同じ攻撃をする
    await p.tap('#bPause'); await dlg(p, '中断'); await p.tap('#dbox .ck input'); await p.tap('#dbox', '再開'); await shut(p); await p.ev('UI.stopLoop()'); await raid(); out.push(done(await watch(p), 'aaw', null)); await battle(p, [...SHIP, 'fS'], '特殊攻撃の後'); if (p.bad.length) throw new Error(p.bad[0]); await p.close();
    // 半精度の描画先が使えない端末でも、センサーの映像が写る（8 ビットの描画先に落ちる）。コンソールの映像を読めない時は、代わりに計算の画面が出る
    p = await open(390, 675, {tut: 1, all: 1}, 0, 0, "{const g=WebGL2RenderingContext.prototype.getExtension;WebGL2RenderingContext.prototype.getExtension=function(n){return /color_buffer_(half_)?float/.test(n)?null:g.call(this,n)};const f=fetch;window.fetch=(u,...a)=>/con-[lp]/.test(u)?Promise.reject(Error('切れた')):f(u,...a)};"); await p.ev('UI.sortie(2,30),0'); await battle(p, SHIP, '作戦 30（半精度なし）');
    if (await p.ev('W.HF===THREE.HalfFloatType')) throw new Error('半精度の描画先を、試験で使えなくできていない'); if (!await near(p, 'tot')) throw new Error('半精度なし：TOT を使う相手が来ない'); await go(p, 'tot'); if (await p.run(() => { T$.pic(8); return Battle.B.ins?.sp?.k; }) !== 'crt') throw new Error('コンソールの映像を読めない時に、代わりの計算の画面が出ない');
    if (!await p.run(() => T$.pass(60, () => { Battle.P.hp = Battle.P.max; const X = Battle.B.ins; return X && X.sn?.k === 'ir' && X.t > .4; }))) throw new Error('半精度なし：センサーの映像のカットが来ない'); await p.ev('T$.ink(24,.03,"gl"),0'); if (!await p.ev('!!Sensor.on&&!Sensor.dead')) throw new Error('半精度の描画先が使えない端末で、センサーの映像の描画先を作れない'); if (p.bad.length) throw new Error(p.bad[0]); await p.close();
    p = await open(675, 390, {tut: 1, all: 1}); await p.ev('UI.sortie(1,10),0'); await battle(p, SHIP, '作戦 10（横の画面）'); await load(p); await p.ev('Film.want(),0'); await p.until('Film.want.ok', '水中の形', 60);
    if (!await p.run(() => { const sub = () => Battle.E.find(e => e.k === 'u' && !e.dead); T$.pass(60, () => { Battle.P.hp = Battle.P.max; return sub(); }); const u = sub(); if (!u) return 0; Object.assign(u, {det: 1.25, hold: 60, ex: u.x, ez: u.z}); Battle.step(.05); Battle.B.M.quiet = 0; return 1; })) throw new Error('潜水艦が来ない');
    if (!await near(p, 'hat', 'fC')) throw new Error(`HATS を使えない（${await p.ev("Coop.KIND.hat.why()||'理由なし'")}）`); await go(p, 'hat', 'fC'); out.push(done(await reel(p, true), 'hat', ['水中'])); console.log('　' + out.join('　／　')); return p;
  },
  '無線の略語に、注釈が付く': async () => {
    const p = await open(390, 675, {tut: 1, all: 1}); await p.ev('UI.sortie(1,2),0'); await battle(p, SHIP, '作戦 2');
    // 文を無線に流し、字幕に出た文と注釈を集める。戦闘は進めないので、ほかの無線は混ざらない
    const say = t => p.run(t => { UI.cut(); for (let i = 0; i < 200; i++) UI.hud(.1); UI.radio('CIC', t); const o = {t: '', n: ''}; for (let i = 0; i < 400; i++) { UI.hud(.05); const a = document.querySelector('#rad p'), b = document.querySelector('#rad .bv'); if (!a) { if (o.t) break; continue; } if (!o.t.includes(a.textContent)) o.t += a.textContent; if (b && T$.seen(b) && !o.n.includes(b.textContent)) o.n += b.textContent; } return o; }, t);
    const V = 'ヴァンパイア、2 発。方位 090。', look = async (what, t, re) => { const o = await say(t); if (!o.t.includes(t.slice(0, 5))) throw new Error(`${what}：無線が流れない（${o.t}）`); if (re ? !re.test(o.n) : o.n) throw new Error(`${what}：注釈が${re ? '出ない' : '出る'}（${o.n || 'なし'}）`); }, W = /VAMPIRE.*誘導弾/;
    await p.ev('S.bv={},S.bn=1,0'); await look('1 回目', V, W); await look('2 回目', V, W); await look('3 回目', V, null); await look('別の語の 1 回目', 'スプラッシュ、1。', /SPLASH/); await look('略語の無い無線', '各部、異状なし。', null);
    // 中断の窓で変える。「常時」では何度でも出て、「なし」では、初めての語でも出ない
    const set = async (i, t) => { await p.tap('#bPause'); await dlg(p, '中断'); await p.tap('#dbox .gq .sg', t); await p.until(`(S.bn??1)===${i}`, `注釈の設定「${t}」`, 10); await p.tap('#dbox', '再開'); await shut(p); await p.ev('UI.stopLoop()'); };
    await set(2, '常時'); for (let i = 1; i <= 3; i++) await look(`「常時」の ${i} 回目`, V, W); await set(0, 'なし'); await look('「なし」', V, null); await p.ev('S.bv={},0'); await look('「なし」で、初めての語', V, null); return p;
  },
  '無線の注釈と特殊攻撃の表示が、ほかの表示に重ならない': async () => {
    // 説明の 1 行・計算の後の結果・無線と注釈・故障の一覧・ヒントなどを、縦と横の画面で同時に出し、0.3 秒より長く重なる組を集める。動く印の数だけの字は、名札と違って避けないので除く
    const bad = new Set(), seen = new Set();
    for (const [w, h, land, m] of [[390, 844, 0, 2], [390, 675, 0, 10], [360, 640, 0, 17], [667, 375, 0, 2], [390, 675, 1, 17]]) {
      const p = await open(w, h, {tut: 1, all: 1, land, bn: 2, spm: 0}), at = `${w}×${h}${land ? '（横画面の設定）' : ''} 作戦 ${m}`; await p.ev(`UI.sortie(1,${m}),0`); await battle(p, SHIP, at);
      const r = await p.run(() => {
        T$.spy(); const run = new Map(), bad = new Set(), seen = new Set(), B = Battle.B, P = Battle.P; let next = 6; if (B.M.asw) B.M.quiet = 0;
        T$.pass(70, i => {
          P.hp = P.max; if (B.over) return true; if (i % 100 === 0) Object.assign(P.dm, {gun: 9, rdr: 13, eng: 15}); if (i % 80 === 40) UI.radio('CIC', 'ヴァンパイア、2 発。ディップ、ホット。'); const u = Battle.E.find(e => e.k === 'u' && !e.dead); if (u && !B.SP) Object.assign(u, {det: 1.25, hold: 60, ex: u.x, ez: u.z});
          if ((next -= .1) < 0 && !B.SP && !B.ST && !B.cine) { next = 7; B.co = 2; const k = Coop.best(); if (k) Coop.run(k); } if (B.cine || B.ins) { run.clear(); return; }
          for (const [n] of T$.items()) seen.add(n); const now = new Set(T$.meet().filter(t => !/計器「[\d.]+」/.test(t))); for (const t of [...run.keys()]) if (!now.has(t)) run.delete(t); for (const t of now) { run.set(t, (run.get(t) || 0) + 1); if (run.get(t) === 3) bad.add(t.replace(/(ボタン.*?)[\d.]+( 秒)?(?= と|$)/g, '$1').replace(/\d+/g, 'N')); }
        }, .1); return {bad: [...bad], seen: [...seen], x: document.documentElement.scrollWidth > innerWidth + 1};
      });
      for (const t of r.bad) bad.add(`${at}：${t}`); for (const t of r.seen) seen.add(t); if (r.x) bad.add(`${at}：画面の横にはみ出す`); if (p.bad.length) bad.add(`${at}：${p.bad[0]}`); await p.close();
    }
    for (const k of ['無線', '特殊攻撃の説明', '結果の帯', '故障の一覧', 'ヒント']) if (!seen.has(k)) throw new Error(`「${k}」が一度も出ない（この試験が何も見ていない）`); for (const t of bad) console.log('　' + t); if (bad.size) throw new Error(`${bad.size} 件　${[...bad].slice(0, 6).join(' ／ ')}`);
  },
  '公開の切り替えで js がまだ無い時は、届いてから自分で始まる': async () => {
    if (live) return; // 公開中のページでは、js を消せない
    const p = await open(390, 675), up = '(()=>{try{return UI.ready}catch{return 0}})()'; // three が無いと、UI は名前だけできて、触ると例外になる
    for (const f of ['/' + readFileSync(join(dist, 'index.html'), 'utf8').match(/game\.[0-9a-f]+\.js/)[0], '/three.min.js']) {
      over.set(f, 404);
      try {
        await p.go(HOME); await p.until("document.querySelector('#lt')?.textContent.includes('まだ読み込めていません')", `${f} が無いと知らせる`, 20);
        await wait(4000); if (await p.ev(up)) throw new Error(`${f} が無いのに始まった`);
      } finally { over.delete(f); }
      await p.until(up, `${f} が届いた後に始まる`, 40);
    }
    // よその js（SNS のアプリの中のブラウザなどが差し込む物）が読めないだけで、遊んでいる途中に開き直さないこと
    await p.ev("(()=>{window.__same=1;const s=document.createElement('script');s.src='https://example.com/x.js';document.head.append(s)})()"); await wait(8000); if (!await p.ev('window.__same')) throw new Error('よその js が読めないだけで、開き直した');
    p.bad.length = 0; // 届かない間に、読みに行って失敗した分
    await p.tap('#bCamp'); await p.until("UI.mode==='chart'", '作戦を選ぶ画面'); return p;
  },
  '電波が無くても遊べて、進み具合を移せる': async () => {
    if (live) return; // 公開中のページは、電波を切った形を作れない
    const box = '#dbox', busy = async (p, x, what) => p.until(x, what, 90), done = Array.from({length: 22}, (_, i) => i + 1), p = await open(390, 675, {ok: done, bs: {1: [5000, 'S']}, tut: 1}, 0, 1);
    const again = async what => { await p.go(HOME); await busy(p, 'typeof UI!=="undefined"&&UI.ready', what); }, keeps = u => p.ev(`caches.open('fib').then(c=>c.match('${u}')).then(r=>!!r)`);
    await busy(p, 'navigator.serviceWorker.controller', '残す仕組みが動き始める'); await again('2 回目に開く');
    await p.tap('#bSnd'); await p.tap(box, '端末への保存・データの引き継ぎ'); await p.tap(box, '全データをダウンロード'); await busy(p, "document.querySelector('#dbox').textContent.includes('全データ（')", '全データをダウンロード');
    if (await p.ev('App.left().then(l=>l.length)')) throw new Error('入れ終わったのに、残りがある');
    // 22 作戦を終えた人の建造費でしか造れない艦を、1 隻造っておく
    if (!await p.ev(`(async()=>{const R=await Yard.auto({...Yard.blankRec(0),h:'o:/192/21.5/7/0/14/3/0/0/4/0'});await Yard.need0(Yard.needOf(R));Yard.seal(R);S.yd=[R];save();return R.q.ok})()`)) throw new Error('大きい艦を造れない');
    await p.tap(box, '書き出し'); await busy(p, "/^FIBS[01]-/.test(document.querySelector('#dbox textarea').value)", 'データのコード'); const code = await p.ev("document.querySelector('#dbox textarea').value");
    // 中身が 1 つ変わり、ファイルが 1 つ増えた、次の版を作る
    const file = f => readFileSync(join(dist, f), 'utf8'), sha = t => createHash('sha256').update(t).digest('hex'), F = 'm/parts.json', html = file('index.html'), A = html.match(/game\.[0-9a-f]+\.js/)[0], body = file(F) + ' ', mark = sha(body).slice(0, 8), add = '{"new":1}', mark2 = sha(add).slice(0, 8);
    const js = file(A).replace(new RegExp(`("${F}":\\[")[0-9a-f]{8}`), `$1${mark}`).replace('asset.v = {', `asset.v = {"m/zz.json":["${mark2}",1],`), B = `game.${sha(js).slice(0, 12)}.js`, runs = async (g, what) => { await again(what); if (!await p.ev(`[...document.scripts].some(s=>s.src.endsWith('${g}'))`)) throw new Error(`${what}：違う版が開いた`); };
    const news = {'/index.html': html.replace(A, B), [`/${B}`]: js, [`/${F}`]: body, '/m/zz.json': add}, give = o => { over.clear(); for (const [k, v] of Object.entries(o)) over.set(k, v); };
    try {
      // 新しい版のページと js だけが届いて、残りの途中で電波が切れた：前の版の一式で開ける
      give({...news, [`/${F}`]: null}); await p.go(HOME); await wait(4000); net.cut = 1; await runs(A, '新しい版の途中で電波が切れた後'); if (await p.ev('S.ok.length') !== 22) throw new Error('進み具合が残っていない');
      await p.ev('UI.sortie(1,2),0'); await battle(p, SHIP, '電波が切れた後の作戦 2', {ok: '127.0.0.1'});
      const miss = await p.ev(`Promise.all(Object.keys(asset.v).map(k=>fetch(asset(k)).then(r=>r.ok?0:k,()=>k))).then(l=>l.filter(Boolean).slice(0,3))`); if (miss.length) throw new Error('残っていないファイル：' + miss.join('、'));
      // 公開の切り替えの最中：新しい住所で古い中身が返った。それは残さず、切り替えが済めば、新しい版の一式がそろう
      net.cut = 0; give({...news, [`/${F}`]: file(F)}); await p.go(HOME); await wait(4000); if (await keeps(`${F}?${mark}`)) throw new Error('印と違う中身を残した');
      give(news); await runs(B, '新しい版'); await busy(p, `caches.open('fib').then(c=>c.match('./')).then(r=>r.text()).then(t=>t.includes('${B}'))`, '新しい版が残る'); if (!await keeps(`${F}?${mark}`)) throw new Error('変わったファイルが残っていない'); if (!await keeps(`m/zz.json?${mark2}`)) throw new Error('全部入れた端末に、増えたファイルが入っていない');
      net.cut = 1; await runs(B, '新しい版を、電波が無い所で開く');
    } finally { net.cut = 0; over.clear(); }
    p.bad.length = 0; // 電波が切れている間に、読みに行って失敗した分
    // 別の端末：途中で切れたコードは受け取らず、正しいコードは、前後に字が付いていても読む。読む前に戻せる
    const q = await open(390, 675); await q.tap('#bSnd'); await q.tap(box, '端末への保存・データの引き継ぎ'); await q.tap(box, '読み込み'); const put = t => q.ev(`document.querySelector('#dbox textarea').value=${JSON.stringify(t)}`);
    await put(code.slice(0, 120)); await q.tap(box, '読み込み'); await busy(q, "document.querySelector('#dbox').textContent.includes('読み取れ')", '途中で切れたコードを断る'); if (await q.ev('S.ok.length')) throw new Error('途中で切れたコードを読んだ');
    const odd = await q.ev(`(()=>{const c=App.clean({v:S.v,ok:[1,1,-3,'2',7],id:'toString',yd:[{h:'x'},{h:'constructor'}],csg:{cv:'toString'},bs:{__proto__x:1,1:[1e99,'<b>'],2:'x'},evil:{a:1},df:9});return JSON.stringify([c.id,c.ok,c.yd,c.csg||0,c.evil||0,c.df,App.clean({v:99,ok:[1]}),App.clean([])])})()`);
    if (odd !== JSON.stringify(['JP-cls-maya', [1, 7], [null, null], 0, 0, 1, null, null])) throw new Error('形の違うコードの扱いが違う：' + odd);
    await q.ev('window.__was=1'); await put(`送ります　${code} です`); await q.tap(box, '読み込み'); await busy(q, 'typeof UI!=="undefined"&&!window.__was&&UI.ready&&S.ok.length===22&&S.bs[1][0]===5000', '読み込んだ進み具合で始まる');
    if (!await q.ev(`!!(S.yd[0]&&S.yd[0].q.ok&&W.IDX['Y-0'])`)) throw new Error('造った艦が、移した先で使えない');
    // 読み込んだ後に作戦を 1 つ進めてから戻し、もう一度押すと、進めた所へ返る
    await q.ev('S.ok.push(23);save();window.__was=1'); const back = async (n, what) => { await q.tap('#bSnd'); await q.tap(box, '端末への保存・データの引き継ぎ'); await q.tap(box, '読み込み前に戻す'); await busy(q, `typeof UI!=="undefined"&&!window.__was&&UI.ready&&S.ok.length===${n}`, what); await q.ev('window.__was=1'); };
    await back(0, '読み込む前に戻る'); await back(23, 'もう一度押して、進めた所へ返る'); return q;
  },
  '作戦 1〜15 を、1 つずつまっさらなページで始める': () => start(1, 15),
  '作戦 16〜30 を、1 つずつまっさらなページで始める': () => start(16, 30),
};

// CPU が 4 つ以上なら、2 つずつ並べて回す（2 つの機械では、描画で CPU を使い切っていて、並べても速くならない）。長い場面から始める。
// 電波を切る場面と、公開の切り替えの場面は、ほかの場面の通信も止めるので、最後に 1 つずつ回す
const ALONE = /^公開の切り替え|^電波/, most = n => /^作戦 \d/.test(n) ? 800 : n.startsWith('設計室を、') ? 480 : 300;
let ran = 0, fail = 0; const took = [], t00 = Date.now();
const one = async ([name, f]) => {
  const t0 = Date.now(), max = most(name), sec = () => Math.round((Date.now() - t0) / 1e3), mine = new Set(); ran++; let clock;
  try {
    const p = await Promise.race([scene.run(mine, f), new Promise((_, ng) => { clock = setTimeout(() => ng(new Error(`${max} 秒たっても終わらない`)), max * 1e3); })]);
    if (p?.bad?.length) throw new Error(p.bad[0]); console.log(p?.skip ? `－ ${name}：${p.skip}` : `○ ${name}（${sec()} 秒）`);
  } catch (e) { fail++; console.log(`× ${name}（${sec()} 秒）：${e.message}`); if (process.env.GITHUB_ACTIONS) console.log(`::error::${name}：${e.message.replace(/\n/g, ' ')}`); }
  clearTimeout(clock); took.push(`${name.slice(0, 9)}… ${sec()}`); for (const close of [...mine]) await close().catch(() => {});
};
const list = Object.entries(PLAY).filter(([n]) => only.split(',').some(t => n.includes(t))), alone = list.filter(([n]) => ALONE.test(n)), pair = list.filter(([n]) => !ALONE.test(n)).sort((a, b) => most(b[0]) - most(a[0]));
const lane = async () => { while (pair.length && !dead) await one(pair.shift()); };
await Promise.all(Array.from({length: availableParallelism() < 4 ? 1 : 2}, lane)); for (const s of alone) if (!dead) await one(s);
if (dead) { fail++; console.log(`× ${dead}`); }
if (process.env.GITHUB_ACTIONS) console.log(`::notice::場面ごとの秒　${took.join('、')}`); // ログの本文は外から読めないので、注釈に出す
if (!ran) { fail = 1; console.log(`「${only}」に当たる場面が無い`); }
console.log(`${ran} 場面、${Math.round((Date.now() - t00) / 1e3)} 秒`);
ws.close(); chrome.kill(); server.close(); await wait(500);
try { rmSync(work, {recursive: true, force: true, maxRetries: 8, retryDelay: 250}); } catch { }
process.exit(fail ? 1 : 0);
