// 端末に残す機能：ホーム画面に置く、全部のデータを先に入れて電波の無い所で遊ぶ、進み具合を別の所へ移す。
// 残す仕組みは sw.js。ファイルの印（files.js）が無い所（組み立てる前、サーバーの無い所）では、進み具合を移す所だけが出る
const App = (() => {
  const C = 'fib', files = Object.keys(asset.v), can = files.length > 0 && isSecureContext && 'serviceWorker' in navigator && 'caches' in window;
  let ask = null, busy = 0;
  const { el } = Yard, abs = u => new URL(u, location.href).href, mb = k => (k / 1024).toFixed(k < 10240 ? 1 : 0);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; });
  const home = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  // つないだ js（game.xxxx.js）。大きさは印の表に無いので、おおよそ
  const own = () => [...document.scripts].map(s => s.getAttribute('src')).find(u => /^game\./.test(u || ''));
  const list = () => [...files.map(p => [asset(p), asset.v[p][1]]), [own(), 1100], ['./', 100]].filter(q => q[0]);
  async function left() {
    const have = new Set((await (await caches.open(C)).keys()).map(r => r.url));
    return list().filter(([u]) => !have.has(abs(u)));
  }
  // 残りを 4 本ずつ読む。on(入った KB, 全部の KB)
  async function fill(on) {
    const c = await caches.open(C), L = await left(), all = L.reduce((s, q) => s + q[1], 0); let n = 0;
    navigator.storage?.persist?.().catch(() => { });
    await Promise.all([0, 1, 2, 3].map(async () => {
      for (let q; (q = L.pop());) { const r = await fetch(q[0]); if (r.status !== 200) throw new Error(q[0]); await c.put(q[0], r); n += q[1]; on(n, all); }
    }));
  }
  // 前の版のファイルを消す。残したページが、いま動いている版と同じ時だけにする
  // （電波が切れて前の版で開いた時に、新しい版の物を消さないため）
  async function tidy() {
    const c = await caches.open(C), p = await c.match('./'), me = own(); if (!p || !me || !(await p.text()).includes(me)) return;
    const keep = new Set(list().map(q => abs(q[0]))); for (const r of await c.keys()) if (!keep.has(r.url)) await c.delete(r);
  }
  if (can) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(e => console.warn(e));
    setTimeout(() => tidy().catch(() => { }), 25e3);
  }

  // ───── 進み具合を移す。受け取った文字は信用せず、形を決めて 1 つずつ写す
  const TAG = 'FIBS';
  function clean(o) {
    if (!o || typeof o !== 'object' || o.v !== S.v || !Array.isArray(o.ok)) return null;
    let n = 0;
    const copy = (v, d) => {
      if (++n > 80000 || d > 8) throw new Error('形が違う');
      if (typeof v === 'boolean') return v;
      if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
      if (typeof v === 'string') return v.slice(0, 300);
      if (Array.isArray(v)) return v.slice(0, 400).map(x => copy(x, d + 1));
      if (!v || typeof v !== 'object') return null;
      const r = {}; for (const k of Object.keys(v).slice(0, 400)) if (/^[\w:@./-]{1,120}$/.test(k) && !/^(__proto__|constructor|prototype)$/.test(k)) r[k] = copy(v[k], d + 1);
      return r;
    };
    try {
      const r = copy(o, 0); r.yd = (Array.isArray(r.yd) ? r.yd : []).slice(0, Yard.MAXS).map(q => { const a = q && Yard.safe(q); return a ? { ...a, q: q.q } : null; });
      return r;
    } catch { return null; }
  }
  const write = () => Yard.code(S, TAG);
  async function read(t) { return clean(await Yard.uncode(t, TAG, 9e5)); }
  function take(n) { for (const k in S) delete S[k]; Object.assign(S, n); save(); location.reload(); }

  function give() {
    const { dlg, H, P, acts, B, toast } = UI.yd, a = el('textarea', { className: 'yin yta', readOnly: true, value: '', 'aria-label': '進み具合のコード' });
    dlg(H('進み具合を書き出す'), P('この文字を写して、移す先で「読み込む」に貼る。作戦、建造費、造った艦、設定が全部入っている。'), a, acts(B('戻る', win), B('写す', async () => { try { await navigator.clipboard.writeText(a.value); toast('写した'); } catch { a.focus(); a.select(); toast('選んだ文字を、長押しで写す'); } }, 'pri')));
    write().then(t => { a.value = t; });
  }
  function get() {
    const { dlg, H, P, acts, B } = UI.yd, a = el('textarea', { className: 'yin yta', placeholder: 'FIBS1-…', 'aria-label': '進み具合のコード' }), m = P('書き出した文字を、ここに貼る。いまの進み具合は、読み込んだ物に入れ替わる。');
    dlg(H('進み具合を読み込む'), m, a, acts(B('戻る', win), B('読み込む', async () => { const n = await read(a.value); if (n) return take(n); Wrap.put(m, '読めない。文字が途中で切れていないか確かめて、もう一度貼る。'); Snd.play('ng'); }, 'pri')));
    a.focus();
  }

  // ───── 画面
  const HOW = () => home() ? 'いまは、ホーム画面から開いている。' : ask ? 'アプリのように、画面いっぱいで開けるようになる。'
    : /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ブラウザの共有ボタンを押して、「ホーム画面に追加」を選ぶ。画面いっぱいで開けるようになる。進み具合は別になるので、下の「書き出す」で移す。'
      : 'ブラウザのメニューから、「ホーム画面に追加」か「インストール」を選ぶ。画面いっぱいで開けるようになる。';
  function win() {
    const { dlg, H, P, acts, B, shut } = UI.yd, h3 = t => el('h3', { className: 'dh', textContent: t }), row = (...b) => el('div', { className: 'acts apr' }, ...b.filter(Boolean));
    const st = el('p', { textContent: '調べている' }), go = B('全部入れる', async () => {
      if (busy) return; busy = 1; go.disabled = true;
      try { await fill((n, all) => { Wrap.put(st, `入れている　${mb(n)}／${mb(all)} MB`); }); } catch { Wrap.put(st, '途中で止まった。電波の良い所で、もう一度押すと、続きから入れる。'); busy = 0; go.disabled = false; return; }
      busy = 0; show();
    });
    const show = () => left().then(L => { const a = list().reduce((s, q) => s + q[1], 0), n = L.reduce((s, q) => s + q[1], 0); go.hidden = !n; Wrap.put(st, n ? `全部で ${mb(a)} MB。いま ${mb(a - n)} MB が端末に入っている。全部入れると、電波の無い所でも遊べる。` : `全部（${mb(a)} MB）入っている。電波の無い所でも遊べる。`); }).catch(() => { Wrap.put(st, 'この端末では、データを残せない。'); go.hidden = true; });
    dlg(H('アプリのように使う'),
      ...(can ? [h3('ホーム画面に置く'), P(HOW()), ask && !home() ? row(B('ホーム画面に置く', async () => { const e = ask; ask = null; e.prompt(); await e.userChoice.catch(() => { }); win(); })) : null, h3('電波の無い所で遊ぶ'), st, row(go)] : []),
      h3('進み具合を移す'), P('進み具合は、この端末の、このブラウザの中だけにある。'), row(B('書き出す', give), B('読み込む', get)), acts(B('戻る', () => UI.yd.sound())));
    if (can && !busy) show();
  }
  return { win, fill, left, read, write, clean, can };
})();
