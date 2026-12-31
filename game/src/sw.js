// 一度読んだファイルを端末に残し、電波が無くても開けるようにする。
// 印（?xxxxxxxx。中身の sha256 の頭）の付いた物と game.xxxx.js は、残した物を先に使う。中身が変われば住所も変わる。
// ページそのものは、いつも新しい物を先に読みに行く。4 秒待っても来ない時と、電波が無い時だけ、残した物を使う。
// 決まり：残す前に、印と中身が合うかを必ず確かめる（公開の切り替えの最中は、新しい住所で古い中身が返る事がある。それを残すと、その端末ではずっと直らない）
const C = 'fib';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  if (r.mode === 'navigate') { if (u.pathname === '/' || u.pathname === '/index.html') e.respondWith(page(e)); return; }
  if (/^\?[0-9a-f]{8}$/.test(u.search) || /\/game\.[0-9a-f]+\.js$/.test(u.pathname)) e.respondWith(file(e));
});
// 残す場所が壊れていても、ふつうに読めるように、失敗は「無い」と同じに扱う
const box = () => caches.open(C).catch(() => null);
const find = (c, u) => c ? c.match(u).catch(() => null) : null;
// 住所の印と、届いた中身が合うか
async function right(u, r) {
  const a = new URL(u, self.location.href), m = a.search.slice(1) || (a.pathname.match(/\/game\.([0-9a-f]+)\.js$/) || [])[1];
  if (!m) return false;
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()));
  return [...h].map(v => v.toString(16).padStart(2, '0')).join('').startsWith(m);
}
async function file(e) {
  const u = e.request.url, c = await box(), h = await find(c, u);
  if (h) return h;
  const q = await fetch(e.request);
  if (c && q.status === 200) { const a = q.clone(), b = q.clone(); e.waitUntil(right(u, a).then(ok => ok && c.put(u, b)).catch(() => { })); }
  return q;
}
async function page(e) {
  const c = await box(), old = await find(c, './'), get = fetch(e.request), good = q => q.status === 200 && !q.redirected;
  // 遅くて前のページを出した時も、後から届いた新しいページを残す（次に開いた時から使う）
  if (c) e.waitUntil(get.then(q => good(q) ? keep(c, q.clone()) : 0).catch(() => { }));
  const net = get.then(q => !good(q) && q.status >= 500 && old || q);
  if (!old) return net;
  return Promise.race([net.catch(() => old), new Promise(y => setTimeout(y, 4000, old))]);
}
// 新しいページに替えるのは、それが使う js と、いまこの端末にあるファイルの新しい中身が、全部そろってから。
// 途中で電波が切れたら、前のページと前の一式がそのまま残る
async function keep(c, q) {
  const t = await q.clone().text(), old = await c.match('./');
  if (old && await old.text() === t) return;
  const js = [...t.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]), me = js.find(u => /^game\./.test(u));
  if (!me) return;
  for (const u of js) await add(c, u);
  const V = JSON.parse((await (await c.match(me)).text()).match(/asset\.v = (\{.*?\});/)[1]);
  // 「全部入れる」を済ませた端末（印 all）では、新しい版で増えた物も入れる
  const have = new Set((await c.keys()).map(r => new URL(r.url).pathname)), all = await c.match('all');
  const L = Object.keys(V).filter(p => all || have.has(new URL(p, self.location.href).pathname)).map(p => `${p}?${V[p][0]}`), M = [...js, ...L];
  await Promise.all([0, 1, 2, 3].map(async () => { while (L.length) await add(c, L.pop()); }));
  // そろえている間に、開いている前の版の画面が、古い物の片付けで消した物が無いか
  for (const u of M) if (!await c.match(u)) throw new Error(u);
  await c.put('./', q);
}
async function add(c, u) {
  if (await c.match(u)) return;
  const r = await fetch(u, { cache: 'no-cache' });
  if (r.status !== 200 || !await right(u, r.clone())) throw new Error(u);
  await c.put(u, r);
}
