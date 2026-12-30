// 一度読んだファイルを端末に残し、電波が無くても開けるようにする。
// 印（?xxxxxxxx）の付いた物と game.xxxx.js は、残した物を先に使う（中身が変われば住所も変わる）。
// ページそのものは、いつも新しい物を先に読みに行く。4 秒待っても来ない時と、電波が無い時だけ、残した物を使う
const C = 'fib';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  if (r.mode === 'navigate') { if (u.pathname === '/' || u.pathname === '/index.html') e.respondWith(page(e)); return; }
  if (/^\?[0-9a-f]{8}$/.test(u.search) || /\/game\.[0-9a-f]+\.js$/.test(u.pathname)) e.respondWith(file(e));
});
async function file(e) {
  const c = await caches.open(C), h = await c.match(e.request.url);
  if (h) return h;
  const q = await fetch(e.request);
  if (q.status === 200) { const k = q.clone(); e.waitUntil(c.put(e.request.url, k).catch(() => { })); }
  return q;
}
async function page(e) {
  const c = await caches.open(C), old = await c.match('./');
  const net = fetch(e.request).then(q => {
    if (q.status !== 200 || q.redirected) return q.status >= 500 && old || q;
    e.waitUntil(keep(c, q.clone()).catch(() => { }));
    return q;
  });
  if (!old) return net;
  net.catch(() => { });
  return Promise.race([net.catch(() => old), new Promise(y => setTimeout(y, 4000, old))]);
}
// 新しいページは、それが使う js を先に残してから残す。途中で電波が切れても、残した組はいつもそろっている
async function keep(c, q) {
  const t = await q.clone().text(), l = [...t.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  await Promise.all(l.map(async u => { if (await c.match(u)) return; const r = await fetch(u); if (r.status !== 200) throw new Error(u); await c.put(u, r); }));
  await c.put('./', q);
}
