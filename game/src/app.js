// 端末に残す機能：ホーム画面に置く、全部のデータを先に入れて電波の無い所で遊ぶ、進み具合を別の所へ移す。
// 残す仕組みは sw.js。ファイルの印（files.js）が無い所（組み立てる前、サーバーの無い所）では、進み具合を移す所だけが出る
const App = (() => {
  const C = 'fib', files = Object.keys(asset.v), can = files.length > 0 && isSecureContext && 'serviceWorker' in navigator && 'caches' in window;
  // ask：Android の「ホーム画面に置く」。job：全部入れている間の [入った KB, 全部の KB]。draw：いま開いている窓を書き直す
  let ask = null, job = null, draw = null;
  const { el } = Yard, abs = u => new URL(u, location.href).href, mb = k => (k / 1024).toFixed(k < 10240 ? 1 : 0), sum = l => l.reduce((s, q) => s + q[1], 0);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; });
  const home = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  // つないだ js（game.xxxx.js）。大きさは印の表に無いので、おおよそ
  const own = () => [...document.scripts].map(s => s.getAttribute('src')).find(u => /^game\./.test(u || ''));
  const list = () => [...files.map(p => [asset(p), asset.v[p][1]]), [own(), 2000], ['./', 100]].filter(q => q[0]);

  // ───── 端末に残す
  // まだ残っていない物。残っているページが別の版の物なら、ページも「まだ」に数える
  async function left() {
    const c = await caches.open(C), have = new Set((await c.keys()).map(r => r.url)), p = await c.match('./');
    if (!p || !(await p.text()).includes(own())) have.delete(abs('./'));
    return list().filter(([u]) => !have.has(abs(u)));
  }
  // 届いた中身が、この版の物か。印は中身の sha256 の頭。ページは、いま動いている js を使う物か
  async function right(u, r) {
    if (u === './') return (await r.text()).includes(own());
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()));
    return [...h].map(v => v.toString(16).padStart(2, '0')).join('').startsWith(u.split('?')[1] || u.split('.')[1]);
  }
  // 残りを 4 本ずつ読む。1 つでも駄目なら全部やめる。新しい版が出ていれば old、空きが無ければ full
  async function fill() {
    const c = await caches.open(C), L = await left(), all = sum(L); let n = 0, bad = null;
    job = [0, all]; draw?.(); navigator.storage?.persist?.().catch(() => { });
    // ページは最後に残す（先に残すと、途中で切れた時に、足りないまま新しい版に替わる）
    const page = L.filter(q => q[0] === './'), rest = L.filter(q => q[0] !== './'), run = async L => {
      while (!bad && L.length) {
        const [u, kb] = L.pop();
        try {
          const r = await fetch(u, { cache: 'no-cache' });
          if (r.status === 404 || r.status === 200 && !await right(u, r.clone())) throw new Error('old');
          if (r.status !== 200) throw new Error('net');
          await c.put(u, r); n += kb; if (!bad) { job = [n, all]; draw?.(); }
        } catch (e) { bad ||= e.message === 'old' ? 'old' : e.name === 'QuotaExceededError' ? 'full' : 'net'; }
      }
    };
    await Promise.all([0, 1, 2, 3].map(() => run(rest))); await run(page);
    // 全部入れた印。これがある端末では、新しい版で増えたファイルも sw.js が入れる
    if (!bad) await c.put('all', new Response('1')).catch(() => { });
    job = null; return bad;
  }
  // 前の版のファイルを消す。残したページが、いま動いている版と同じ時だけにする
  // （電波が切れて前の版で開いた時に、新しい版の物を消さないため）
  async function tidy() {
    const c = await caches.open(C), p = await c.match('./'), me = own(); if (!p || !me || !(await p.text()).includes(me)) return;
    const keep = new Set([...list().map(q => abs(q[0])), abs('all')]); for (const r of await c.keys()) if (!keep.has(r.url)) await c.delete(r);
  }
  if (can) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(e => console.warn(e));
    setTimeout(() => tidy().catch(() => { }), 25e3);
  }

  // ───── 進み具合を移す。受け取った文字は信用せず、決まった欄だけを、形を確かめて 1 つずつ写す。
  // 保存（S）に欄を足したら、ここにも足す（足さないと、移した先で消える）
  const TAG = 'FIBS', BAK = 'ashen.bak', has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const arr = v => Array.isArray(v) ? v : [], obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, num = (v, a, b, d) => typeof v === 'number' && v >= a && v <= b ? v : d;
  const ship = k => typeof k === 'string' && (has(W.IDX, k) || /^Y-\d{1,2}$/.test(k)) ? k : null, idOk = l => [...new Set(arr(l).filter(n => Number.isInteger(n) && n > 0 && n < 100))];
  // 成績：{番号か短い名前: 数か、数と評価の組}
  const marks = o => Object.fromEntries(Object.entries(obj(o)).filter(([k]) => /^\w{1,12}$/.test(k) && k !== '__proto__').slice(0, 99).map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, 2).map(x => typeof x === 'string' ? x.slice(0, 4) : num(x, 0, 1e9, 0)) : num(v, 0, 1e9, 0)]));
  function clean(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.ok)) return null;
    // 前の話の版（3）の物は、作戦を最初からにして受け取る（ui.js の頭と同じ直し方）
    if (o.v === 3) o = { ...o, v: 4, old: o.ok.length ? { ok: o.ok, bs: o.bs } : null, ok: [], bs: {}, sb: {}, hb: [0, 0], seen1: 0 };
    if (o.v !== S.v) return null;
    const r = { v: S.v, vfix: S.vfix, vv: 0, id: ship(o.id) || 'JP-cls-maya', ok: idOk(o.ok), bs: marks(o.bs), sb: marks(o.sb), hb: [0, 1].map(i => num(arr(o.hb)[i], 0, 1e6, 0)), df: num(o.df, 0, 2, 1) | 0, gq: num(o.gq, 0, 2, 1) | 0, vm: num(o.vm, 0, 1, .8), vs: num(o.vs, 0, 1, .9), yd: [] };
    for (const k in o) if (/^(all|land|spm|bn|mc|li|ls|cvn|cvt|ys|yt|tj|o4|tut[12]?|seen\d{1,2})$/.test(k)) r[k] = num(o[k] === true ? 1 : o[k], 0, 99, 0);
    if (o.bv) r.bv = marks(o.bv);
    if (o.old) r.old = { ok: idOk(o.old.ok), bs: marks(o.old.bs) };
    if (o.mine) r.mine = arr(o.mine).slice(0, 15).map(p => [0, 1].map(i => num(arr(p)[i], -2e4, 2e4, 0)));
    const g = obj(o.csg); if (typeof g.cv === 'string' && has(Deck.CV, g.cv)) r.csg = { cv: g.cv, esc: arr(g.esc).slice(0, 4).map(ship).filter(Boolean), m: num(g.m, 0, 99, 7), jet: String(g.jet ?? '').slice(0, 12), as: num(g.as, 0, 9, 1), inv: num(g.inv, 0, 1, 0), tut: num(g.tut, 0, 1, 0), auto: num(g.auto, 0, 1, 1), best: marks(g.best), wing: Object.fromEntries(Object.entries(obj(g.wing)).filter(([k]) => has(Deck.CV, k)).map(([k, w]) => { const d = Deck.CV[k], q = {}; let n = 0; for (const i in d.wing) n += q[i] = num(obj(w)[i], i === 'f' ? 2 : 0, 99, d.wing[i]) | 0; return [k, n > d.cap ? { ...d.wing } : q]; })) };
    // 艦の設計は、設計コードと同じ確かめを通す。性能は受け取らず、後で計算し直す
    r.yd = arr(o.yd).slice(0, Yard.MAXS).map(q => q && Yard.safe(q) || null);
    return r;
  }
  const write = () => Yard.code(S, TAG);
  async function read(t) {
    const n = clean(await Yard.uncode(t, TAG, 9e5)); if (!n) return null;
    // 形が 1 つでも読めなければ、ここで止まる（艦を減らしたまま入れ替えない）
    await Yard.need0([...new Set(n.yd.filter(Boolean).flatMap(Yard.needOf))]);
    // 建造費と、使える部品は、読み込む物の進み具合で決まる
    const now = { ...S }; swap(n);
    try { n.yd.forEach((q, i) => { if (q) try { Yard.seal(q); } catch { n.yd[i] = null; } }); } finally { swap(now); }
    return n;
  }
  const swap = n => { for (const k in S) delete S[k]; Object.assign(S, n); };
  // いまの進み具合を 1 つだけ控えてから入れ替える。「読み込む前に戻す」もこれを使うので、もう一度押せば元へ返る
  function take(n) { try { localStorage.setItem(BAK, JSON.stringify(S)); } catch { } swap(n); save(); location.reload(); }
  const kept = () => { try { return JSON.parse(localStorage.getItem(BAK)); } catch { return null; } };

  function give() {
    const { dlg, H, P, acts, B, toast } = UI.yd, a = el('textarea', { className: 'yin yta', readOnly: true, value: '', 'aria-label': 'データのコード' });
    dlg(H('データの書き出し'), P('このコードをコピーし、移行先の「読み込み」に貼り付けてください。作戦の進行状況、建造費、設計、設定を含みます。'), a, acts(B('戻る', win), B('コピー', async () => { try { await navigator.clipboard.writeText(a.value); toast('コピーしました'); } catch { a.focus(); a.select(); toast('選択した文字を長押しでコピー'); } }, 'pri')));
    write().then(t => { a.value = t; });
  }
  function get() {
    const { dlg, H, P, acts, B } = UI.yd, a = el('textarea', { className: 'yin yta', placeholder: 'FIBS1-…', 'aria-label': 'データのコード' }), m = P('書き出したコードを貼り付けてください。現在のデータは、読み込んだデータに置き換わります。');
    const go = B('読み込み', async () => {
      go.disabled = true; Wrap.put(m, '読み込み中'); let n, net = 0; try { n = await read(a.value); } catch { net = 1; } if (!a.isConnected) return; /* 途中で「戻る」を押した */ if (n) return take(n);
      go.disabled = false; Wrap.put(m, net ? '艦の形を読み込めませんでした。通信状態を確認し、もう一度押してください。' : 'コードを読み取れません。途中で切れていないかを確認し、もう一度貼り付けてください。'); Snd.play('ng');
    }, 'pri');
    dlg(H('データの読み込み'), m, a, acts(B('戻る', win), go)); a.focus();
  }

  // ───── 画面
  const HOW = () => home() ? 'ホーム画面から起動中です。' : ask ? 'ホーム画面に追加すると、全画面で起動します。'
    : /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ブラウザの共有ボタンから「ホーム画面に追加」を選択してください。全画面で起動します。進行状況は引き継がれないため、下の「書き出し」で移行してください。'
      : 'ブラウザのメニューから「ホーム画面に追加」または「インストール」を選択してください。全画面で起動します。';
  const BAD = { old: '新しい版が公開されています。再読み込みの後、もう一度ダウンロードしてください。', full: '端末の空き容量が不足しています。空きを確保してもう一度押すと、続きから再開します。', net: '通信が中断しました。もう一度押すと、続きから再開します。' };
  function win() {
    const { dlg, H, P, acts, B } = UI.yd, h3 = t => el('h3', { className: 'dh', textContent: t }), row = (...b) => el('div', { className: 'acts apr' }, ...b.filter(Boolean));
    const st = el('p', { textContent: '確認中' }), again = B('再読み込み', () => location.reload()), go = B('全データをダウンロード', async () => { if (job) return; const bad = await fill(); if (draw) await draw(bad); });
    again.hidden = go.hidden = true;
    // 窓を閉じて開き直しても、続きの様子が出る。ほかの窓に替わっていたら、何もしない
    const me = draw = async bad => {
      if (draw !== me) return;
      if (job) { go.hidden = false; go.disabled = true; again.hidden = true; return Wrap.put(st, `ダウンロード中　${mb(job[0])}／${mb(job[1])} MB`); }
      let L; try { L = await left(); } catch { go.hidden = true; return Wrap.put(st, 'この端末では、データを保存できません。'); }
      if (job || draw !== me) return; const a = sum(list()), n = sum(L); go.disabled = false; go.hidden = !n || bad === 'old'; again.hidden = bad !== 'old';
      Wrap.put(st, bad ? BAD[bad] : n ? `全 ${mb(a)} MB のうち ${mb(a - n)} MB を端末に保存済みです。全データをダウンロードすると、圏外でも使用できます。` : `全データ（${mb(a)} MB）を端末に保存済みです。圏外でも使用できます。更新があった場合は、変更分だけを自動でダウンロードします。`);
    };
    const bak = kept();
    dlg(H('端末への保存・データの引き継ぎ'),
      ...(can ? [h3('ホーム画面への追加'), P(HOW()), ask && !home() ? row(B('ホーム画面に追加', async () => { const e = ask; ask = null; e.prompt(); await e.userChoice.catch(() => { }); win(); })) : null, h3('端末への保存'), st, row(go, again)] : []),
      h3('データの引き継ぎ'), P('進行状況は、この端末のこのブラウザにだけ保存されています。'), row(B('書き出し', give), B('読み込み', get)),
      bak ? P('読み込み前のデータを 1 件保管しています。押すと、現在のデータと入れ替わります。もう一度押すと元に戻ります。') : null, bak ? row(B('読み込み前に戻す', () => take(bak))) : null,
      acts(B('戻る', () => UI.yd.sound())));
    if (can) me();
  }
  return { win, fill, left, read, write, clean, can };
})();
