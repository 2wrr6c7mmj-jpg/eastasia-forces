'use strict';
// ページの js が読めなかった時だけ働く。公開の切り替えの最中は、新しいページが呼ぶ本体が、1〜2 分のあいだ 404 になる事がある（2026-12-31）。
// 全部読めるようになるのを待って、自分で開き直す。ほかの js が 1 つも読めていなくても動くように、ここだけで書き切る。
(() => {
  const KEY = 'fib.re', mem = (f, d) => { try { return f(sessionStorage); } catch { return d; } };
  let bad = 0;
  // いまのページと、それが呼ぶ js が、全部返ってくるか
  const there = async () => {
    const q = await fetch(location.pathname, { cache: 'no-store' }), t = await q.text();
    const L = [...t.matchAll(/<script src="([^"]+)"/g)].map(m => new URL(m[1], location.href)).filter(u => u.origin === location.origin);
    return q.ok && L.length > 0 && (await Promise.all(L.map(u => fetch(u, { method: 'HEAD', cache: 'no-store' })))).every(r => r.ok);
  };
  const look = async () => { if (await there().catch(() => 0)) location.reload(); else setTimeout(look, 3000); };
  addEventListener('error', e => {
    if (bad || e.target?.tagName !== 'SCRIPT') return;
    bad = 1;
    // 続けて 5 回開き直しても駄目なら、自分ではもう開き直さない
    const n = mem(s => +s.getItem(KEY) || 0, 9), t = document.getElementById('lt'), b = document.createElement('button'), br = () => document.createElement('br');
    mem(s => s.setItem(KEY, n + 1));
    b.className = 'plate'; b.textContent = '開き直す'; b.style.marginTop = '14px'; b.onclick = () => location.reload();
    t.replaceChildren('まだ読み込めていません。', br(), n < 5 ? '読み込めたら、自動で始まります。' : '電波を確かめて、開き直してください。', br(), b);
    if (n < 5) setTimeout(look, 3000);
  }, true);
  addEventListener('load', () => { if (!bad) mem(s => s.removeItem(KEY)); });
})();
