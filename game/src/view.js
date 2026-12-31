// 画面の向き。端末が縦に固定されていても、中身を 90 度回して横画面にできる
const View = (() => {
  const el = () => document.getElementById('app'), st = document.documentElement.style, V = { w: innerWidth, h: innerHeight, rot: 0, land: 0, k: 1 };
  const q = (v, a, b) => Math.min(b, Math.max(a, v));
  function apply() {
    const a = el(), up = innerWidth < innerHeight; V.rot = V.land && up ? 1 : 0; V.w = V.rot ? innerHeight : innerWidth; V.h = V.rot ? innerWidth : innerHeight;
    // パソコンやタブレットの広い画面では、全体を k 倍に広げる。px で書いた戦闘の計器も、読める大きさになる
    V.k = q(V.w > V.h ? Math.min(V.w / 1040, V.h / 585) : Math.min(V.w / 520, V.h / 860), 1, 1.9); V.w = Math.ceil(V.w / V.k); V.h = Math.ceil(V.h / V.k);
    if (a) { a.style.width = V.w + 'px'; a.style.height = V.h + 'px'; a.style.transform = (V.rot ? `translateX(${innerWidth}px) rotate(90deg)` : '') + (V.k > 1 ? ` scale(${V.k})` : ''); a.classList.toggle('land', V.w > V.h); a.classList.toggle('rot', !!V.rot); a.classList.toggle('low', V.h < 480); a.classList.toggle('short', V.h < 700); a.classList.toggle('tight', V.w > V.h && V.w < 660); a.classList.toggle('cmp', V.w > V.h && V.w < 730 && V.h < 400); }
    // 1 rem：戦闘以外の画面の大きさの元。横に持ったスマホ（高さ 390）で 16 px、縦とパソコンでは画面に合わせて大きくする
    st.fontSize = 16 * (V.w > V.h ? V.h < 480 ? q(V.h / 390, .82, 1.1) : q(Math.min(V.w / 960, V.h / 540), 1, 1.9) : q(Math.min(V.w / 368, V.h / 600), .84, 1.7)) + 'px';
    st.setProperty('--vw', V.w / 100 + 'px'); st.setProperty('--vh', V.h / 100 + 'px'); const e = k => V.k > 1 ? `calc(env(safe-area-inset-${k},0px) / ${V.k})` : `env(safe-area-inset-${k},0px)`, m = V.rot ? ['top', 'bottom', 'right', 'left'] : ['left', 'right', 'top', 'bottom']; ['--sl', '--sr', '--st', '--sb'].forEach((k, i) => st.setProperty(k, e(m[i])));
  }
  // 指の位置を、回した後の座標へ直す
  V.pt = e => V.rot ? [e.clientY / V.k, (innerWidth - e.clientX) / V.k] : [e.clientX / V.k, e.clientY / V.k];
  V.box = n => { const r = n.getBoundingClientRect(), k = V.k; return V.rot ? { left: r.top / k, top: (innerWidth - r.right) / k, width: r.height / k, height: r.width / k } : k > 1 ? { left: r.left / k, top: r.top / k, width: r.width / k, height: r.height / k } : r; };
  V.apply = apply; V.set = v => { V.land = v; apply(); }; return V;
})(), VW = () => View.w, VH = () => View.h;
