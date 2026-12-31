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
  // 返事が固まったら、15 秒で見切って聞き直す
  const look = async () => { if (await Promise.race([there().catch(() => 0), new Promise(r => setTimeout(r, 15e3))])) location.reload(); else setTimeout(look, 3000); };
  addEventListener('error', e => {
    // 見るのは、このページが自分で呼ぶ js だけ。よその js（SNS のアプリの中のブラウザなどが差し込む物）は CSP で止まるが、遊ぶのには要らない
    if (bad || e.target?.tagName !== 'SCRIPT' || !/^[\w.]+\.js(\?|$)/.test(e.target.getAttribute('src'))) return;
    bad = 1;
    // 続けて 5 回開き直しても駄目なら、自分ではもう開き直さない。数えを書けない所では、初めから開き直さない
    const n = mem(s => { const v = +s.getItem(KEY) || 0; s.setItem(KEY, v + 1); return v; }, 9), t = document.getElementById('lt'), b = document.createElement('button'), br = () => document.createElement('br');
    b.className = 'plate'; b.textContent = '開き直す'; b.style.marginTop = '14px'; b.onclick = () => location.reload();
    t.replaceChildren('まだ読み込めていません。', br(), n < 5 ? '読み込めたら、自動で始まります。' : '通信状態を確認し、再読み込みしてください。', br(), b);
    // 開き直しても駄目だった時ほど、間を空ける（3・6・12・24・48 秒。切り替えの 1〜2 分を覆う）
    if (n < 5) setTimeout(look, 3000 * 2 ** n);
  }, true);
  // 全部読めたら、もう見張らない
  addEventListener('load', () => { if (!bad) { bad = 1; mem(s => s.removeItem(KEY)); } });
})();
