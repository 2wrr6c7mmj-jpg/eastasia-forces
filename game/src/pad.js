// 戦闘中のボタンと計器の部品。右手の操作は、右下の主兵装を中心に、丸いボタンを弧に並べる
const Pad = (() => {
  const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg', RAD = Math.PI / 180, B = {}, f1 = n => +n.toFixed(2);
  const sv = (t, a = {}, ...c) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); e.append(...c); return e; };
  // 兵装の絵：横から見た形を塗りで。枠は 60×30
  const IC = {
    gun: 'M4 25h30l1-13-4-5H15L5 14zM33 11h25v2.6H34zM2 26h35v2.5H2z',
    ssm: 'M3 13.5h42c5 0 9 .8 13 2.5-4 1.7-8 2.5-13 2.5H3zM8 13l-5-7h5l7 7zM8 19l-5 7h5l7-7zM26 13l-4-6h4l7 6zM26 19l-4 6h4l7-6z',
    sam: 'M30 0c1.600 2 2.2 4 2.2 7v15h-4.4V7c0-3 .6-5 2.2-7zM27 8l-4 4v3l4-2zM33 8l4 4v3l-4-2zM27 17l-5 6v3l5-3zM33 17l5 6v3l-5-3zM28.500 24h3v5h-3z',
    asr: 'M8 6h32l9 2.5-9 2.5H8zM5 2.5l6 3v6l-6 3zM8 20q5.500-4 11 0t11 0 11 0 11 0v2.500q-5.5 4-11 0t-11 0-11 0-11 0z',
    tor: 'M10 11.5h38c5 0 8 2 8 4.5s-3 4.5-8 4.5H10L4 17v-2zM2 9h2v14H2zM5 11l5 1v8l-5 1z',
    dec: 'M28 27h4l1-7h-6zM29.200 17h1.600V5h-1.6zM24.500 18.3l1.500-.7-5-11-1.5.7zM35.500 18.3l-1.5-.7 5-11 1.5.7zM21 20.5l1.200-1-8.2-9-1.2 1zM39 20.5l-1.2-1 8.2-9 1.2 1z',
    min: 'M30 6a9 9 0 1 1 0 18a9 9 0 1 1 0-18zM29 1h2v5h-2zM29 24h2v5h-2zM16 14h5v2h-5zM39 14h5v2h-5zM20.500 6.9l1.400-1.4 3.5 3.5-1.4 1.4zM38.100 5.5l1.400 1.4-3.5 3.5-1.4-1.4zM20.500 23.1l3.500-3.5 1.4 1.4-3.5 3.5zM39.500 23.1l-1.4 1.4-3.5-3.5 1.4-1.4z',
    co: 'M30 10l5 5-5 5-5-5zM4 4l17 7-1 2L3 6zM56 4l-17 7 1 2 17-7zM4 26l17-7-1-2L3 24zM56 26l-17-7 1-2 17 7z',
    awa: 'M30 28a1.800 1.8 0 1 1 0-3.6a1.800 1.8 0 1 1 0 3.6zM21 22l-1.5-1.3a14 14 0 0 1 21 0L39 22a12 12 0 0 0-18 0zM15.500 17l-1.5-1.3a21.500 21.5 0 0 1 32 0L44.500 17a19.500 19.5 0 0 0-29 0zM29.200 4.5h1.600v7h-1.6zM26.500 5l3.500-5 3.5 5z',
    hat: 'M13 3h34v1.500H13zM29 4.5h2v3h-2zM19 7.5h15c6 0 10 2.5 11 6.5H27l-3-2.5h-8l-3-4.5h2.500l2 2.5zM24 16l-1.3-1.3 1.3-1.2 1.3 1.2zM24 19c1.100 0 1.6 1.2 1.6 3v5l-1.6 2.5-1.6-2.5v-5c0-1.8.5-3 1.6-3zM36 19c1.100 0 1.6 1.2 1.6 3v5l-1.6 2.5-1.6-2.5v-5c0-1.8.5-3 1.6-3z',
    tgt: 'M14 4h9v2h-7v7h-2zM46 4h-9v2h7v7h2zM14 26h9v-2h-7v-7h-2zM46 26h-9v-2h7v-7h2zM26 14h6v-3l6 4-6 4v-3h-6z',
    png: 'M13 13h7v4h-7zM24 8.5l1.700-1.2a13 13 0 0 1 0 15.4L24 21.5a11 11 0 0 0 0-13zM31 5.5l1.700-1.2a19 19 0 0 1 0 21.4L31 24.5a17 17 0 0 0 0-19zM38 2.5l1.700-1.2a25 25 0 0 1 0 27.4L38 27.5a23 23 0 0 0 0-25z',
    hel: 'M8 5h40v1.800H8zM27 6.8h3v3h-3zM14 10h20c7 0 12 3 13 8H24l-4-3H8L4 9h3l3 3zM36 12v4h8c-1.5-2.5-4-4-8-4zM18 20.5h26v1.800H18zM24 18h2v2.500h-2zM37 18h2v2.500h-2z',
    ill: 'M18 10a12 9 0 0 1 24 0zM19 11h1.600l8.600 9h1.600l8.600-9H41l-9.5 10h-3zM28 21.5h4v3.500h-4zM20 23h5v1.600h-5zM35 23h5v1.600h-5zM29.200 26.5h1.600v3.500h-1.6z',
    gat: 'M4 10h26v2H4zM4 14h26v2H4zM4 18h26v2H4zM28 8h5v14h-5zM34 6h14v18H34zM48 10h8v10h-8z',
    aam: 'M4 13.5h44l8 1.5-8 1.5H4zM6 13L2 6h4l7 7zM6 17l-4 7h4l7-7zM38 13l-5-5h3l6 5zM38 17l-5 5h3l6-5z',
    flr: 'M29 2h2v8h-2zM16 5l1.400-1.4 6 6L22 11zM42.600 3.6L44 5l-6 6-1.4-1.4zM12 14h8v2h-8zM40 14h8v2h-8zM30 12a3 3 0 1 1 0 6a3 3 0 1 1 0-6zM24.500 20l1.800.8-3 7.2-1.8-.8zM35.500 20l3 7.2-1.8.8-3-7.2z',
    jet: 'M30 0l2 6 1 6.5 12 7v3l-12-3-.6 4.5 4 2.5v1.500L30 27l-6.4 1v-1.5l4-2.5-.6-4.5-12 3v-3l12-7 1-6.5z',
    wng: 'M20 2l1.300 4 .6 4 8 4.6v2l-8-2-.4 2.7 2.7 1.7v1L20 19.4l-4.2.6v-1l2.700-1.7-.4-2.7-8 2v-2l8-4.6.6-4zM40 10l1.300 4 .6 4 8 4.6v2l-8-2-.4 2.7 2.7 1.7v1l-4.2-.6-4.2.6v-1l2.700-1.7-.4-2.7-8 2v-2l8-4.6.6-4z',
    cap: 'M30 2l1.300 4 .6 4 8 4.6v2l-8-2-.4 2.7 2.7 1.7v1L30 19.4l-4.2.6v-1l2.700-1.7-.4-2.7-8 2v-2l8-4.6.6-4zM10 22l1.600-1.2a24 24 0 0 0 36.8 0L50 22a26 26 0 0 1-40 0z',
    rtb: 'M4 20h52l-5 7H10zM42 3c-10-1-18 3-21 10h-4l6 5 4.5-6h-4C26 7 32 4 42 5z',
    cam: 'M8 15C15 7 23 4 30 4s15 3 22 11c-7 8-15 11-22 11S15 23 8 15zM30 7.5a7.500 7.5 0 1 0 0 15a7.500 7.5 0 1 0 0-15zM30 11a4 4 0 1 1 0 8a4 4 0 1 1 0-8z' };
  // 線で描く小さい絵（応急・中断）
  const IL = { fix: 'M-9 9L1 -1A6 6 0 0 1 8 -9L4 -5L5 -1L9 0L12 -4A6 6 0 0 1 4 4L-6 11A2 2 0 0 1 -9 9', pau: 'M-4 -8V8M4 -8V8' };
  const at = (r, d) => [f1(r * Math.cos(d * RAD)), f1(r * Math.sin(d * RAD))];
  const seg = (r0, r1, a, b) => { const [p, q] = at(r1, a), [s, t] = at(r1, b), [u, v] = at(r0, b), [w, z] = at(r0, a), L = b - a > 180 ? 1 : 0; return `M${p} ${q}A${r1} ${r1} 0 ${L} 1 ${s} ${t}L${u} ${v}A${r0} ${r0} 0 ${L} 0 ${w} ${z}Z`; };
  const arc = (r, a, b) => { const [p, q] = at(r, a), [s, t] = at(r, b); return `M${p} ${q}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${s} ${t}`; };
  const icon = (k, s = 1) => IL[k] ? sv('svg', { class: 'ico', viewBox: '-16 -16 32 32', width: 32 * s, height: 32 * s, 'aria-hidden': 'true' }, sv('path', { d: IL[k] })) : sv('svg', { viewBox: '0 0 60 30', width: 44 * s, height: 22 * s, fill: 'currentColor', 'fill-rule': 'evenodd', 'aria-hidden': 'true' }, sv('path', { d: IC[k] || '' }));

  // ───────── ボタン 1 つ。中身は変わった時だけ書き換える
  function make(id) {
    if (B[id]) return B[id];
    const b = $(id); if (!b) return null;
    const bg = sv('path', { class: 'bg' }), tk = sv('path', { class: 'tk' }), ar = sv('path', { class: 'ar', pathLength: 100 }), ic = sv('path', { class: 'ic' }), tx = sv('text', { class: 'tx' }), ct = sv('text', { class: 'ct' });
    const sg = sv('svg', { class: 'pb', 'aria-hidden': 'true' }, bg, tk, ar, ic, tx, ct);
    b.classList.add('fb'); b.replaceChildren(sg);
    b.addEventListener('pointerdown', () => b.classList.add('dn'));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) b.addEventListener(t, () => b.classList.remove('dn'));
    return B[id] = { b, sg, bg, tk, ar, ic, tx, ct, v: {}, g: '' };
  }
  const CL = { on: 'on', no: 'no', hot: 'hot', am: 'am', sp: 'sp' };
  // l 名前、n 数か状態、i 絵、k 次に撃てるまで（0〜1）、sp 特殊攻撃
  function set(id, o) {
    const q = make(id); if (!q) return; const v = q.v;
    if (o.l != null && o.l !== v.l) { v.l = o.l; q.tx.textContent = o.l; q.fit = 1; }
    const n = o.n == null ? '' : String(o.n); if (n !== v.n) { v.n = n; q.ct.textContent = n; q.fit = 1; }
    if (o.i != null && o.i !== v.i) { v.i = o.i; q.ic.setAttribute('d', IC[o.i] || ''); }
    const lb = (o.al || v.l || '') + (n ? '　' + n + (o.sp ? ' 回' : '') : ''); if (lb !== v.lb) { v.lb = lb; q.b.setAttribute('aria-label', lb); }
    if (o.k != null) { const k = Math.round(Math.max(0, Math.min(1, o.k)) * 100); if (k !== v.k) { v.k = k; q.ar.setAttribute('stroke-dasharray', k >= 100 ? 'none' : `${k} 200`); q.b.classList.toggle('ld', k < 100); } }
    for (const c in CL) if (c in o && !!o[c] !== !!v[c]) { v[c] = !!o[c]; q.b.classList.toggle(CL[c], v[c]); }
    if (q.fit && q.g) place(q);
  }
  // 絵・名前・数を、円の中に上から並べる
  function place(q) {
    q.fit = 0; const g = q.G, T = (e, x, y, s) => { e.setAttribute('x', f1(x)); e.setAttribute('y', f1(y)); e.setAttribute('font-size', s); };
    if (g.t !== 'c') { const [x, y] = at(g.rm, g.m); T(q.tx, x, y + 4.2, 11.5); return; }
    const r = g.r, n = q.v.n || '', L = [...(q.v.l || '')].reduce((s, c) => s + (c.charCodeAt(0) < 256 ? .55 : 1), 0), fs = Math.min(r > 36 ? 11.5 : r > 28 ? 10.5 : 9.8, r * 1.72 / Math.max(L, 1)), z = r > 36 ? .8 : r > 28 ? .62 : .48;
    q.ic.setAttribute('transform', `translate(0 ${f1(-r * (n ? .4 : .24))}) scale(${z}) translate(-30 -15)`);
    T(q.tx, 0, r * (n ? .2 : .42), fs); T(q.ct, 0, r * .66, /[^\d.,%]/.test(n) ? 10 : r > 28 ? 13.5 : 12);
  }
  // 形を決める。c 丸、t 舵の横の弧（戦闘機の加速・減速）
  function shape(id, G, k, pos) {
    const q = make(id); if (!q) return; const key = JSON.stringify([G, k, pos]); if (q.g === key) return; q.g = key; q.G = G;
    const s = q.b.style, R = G.t === 'c' ? G.r + 4 : G.R + 8; q.sg.setAttribute('viewBox', `${-R} ${-R} ${2 * R} ${2 * R}`); s.width = s.height = 2 * R * k + 'px';
    if (G.t === 'c') { for (const e of [q.bg, q.tk, q.ar]) e.setAttribute('d', arc(G.r, -90, 269.9)); s.clipPath = s.webkitClipPath = ''; s.borderRadius = '50%'; q.b.classList.remove('arc'); }
    else { const a = G.m - G.w / 2, b = G.m + G.w / 2, H = [G.r0 - 8, G.R + 8], c = R * k, S = (r, d) => at(r * k, d).map(v => f1(v + c)); q.bg.setAttribute('d', seg(G.r0, G.R, a + 1.5, b - 1.5)); q.b.classList.add('arc'); s.clipPath = s.webkitClipPath = `path('M${S(H[1], a)}A${f1(H[1] * k)} ${f1(H[1] * k)} 0 0 1 ${S(H[1], b)}L${S(H[0], b)}L${S(H[0], a)}Z')`; s.borderRadius = '0'; }
    for (const e of ['left', 'right', 'bottom', 'top']) s[e] = 'auto'; for (const e in pos) s[e] = e === 'bottom' ? `calc(var(--Bt) + ${f1(pos[e])}px)` : `calc(var(--s${e[0]}) + ${f1(pos[e])}px)`; place(q);
  }
  // ───────── 並べ方：big 右下の角、mid その左、ring は big を囲む弧（内側 3 つ、残りは外側）、thr は舵の横。中心は、右下からの距離で持つ
  const IN = { 1: [122], 2: [142, 102], 3: [147, 113, 79] }, OUT = { 1: [101], 2: [121, 98], 3: [125, 102, 79] }, BIG = [58, 54], RB = 40, RM = 32, RS = 25;
  let lay = '', geo = { mw: 210, k: 1, top: 200, side: 190 };
  function layout(o) {
    const w = VW(), h = VH(), land = w > h, key = [w, h, o.big, o.mid, o.ring, o.thr, $('hud').className.includes('csg')].join(); if (key === lay) return geo; lay = key;
    const ids = o.ring.filter(Boolean), a = ids.slice(0, 3), b = ids.slice(3), map = $('map'), st = $('stk'), foot = $('hud').offsetHeight - st.offsetTop - st.offsetHeight;
    const need = b.length ? 250 : 196; let k = land ? Math.min(1.08, (h - map.offsetTop - map.offsetHeight - foot + 4) / need) : Math.min(1.12, w / 376); k = Math.max(.78, k);
    const C = (id, r, x, y) => shape(id, { t: 'c', r }, k, { right: (x - r - 4) * k, bottom: (y - r - 4) * k }), on = (R, d) => [BIG[0] - R * Math.cos(d * RAD), BIG[1] + R * Math.sin(d * RAD)];
    C(o.big, RB, ...BIG); C(o.mid, RM, 157, 44); a.forEach((id, i) => C(id, RS, ...on(108, IN[a.length][i]))); b.forEach((id, i) => C(id, RS, ...on(162, OUT[b.length][i])));
    if (o.thr) { const c = st.offsetWidth / 2, L = parseFloat(getComputedStyle(st).getPropertyValue('--sx')) || 18; o.thr.forEach((id, i) => shape(id, { t: 't', R: 100, r0: 70, rm: 85, m: i ? -17 : -63, w: 43 }, 1, { left: L + c - 108, bottom: c - 108 })); }
    geo = { mw: 191 * k, k, top: (b.length ? 242 : 190) * k, side: 176 * k }; const s = $('hud').style; s.setProperty('--mw', geo.mw + 'px'); s.setProperty('--pw', geo.side + 'px'); s.setProperty('--pt', geo.top + 'px'); return geo;
  }

  // ───────── 計器の文字。明るい海と空の上でも読めるように、細く暗い縁を付ける
  const GR = '#cfe9da', FF = 'N,L,J,"Hiragino Sans","Noto Sans CJK JP",sans-serif', F = (s, w = 400) => `${w} ${s}px ${FF}`;
  function txt(g, s, x, y, c, font, al = 'center', w = 2.4) { g.font = font; g.textAlign = al; g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = 'rgba(4,12,12,.76)'; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); }
  // 名札。同じコマの中で先に置いた字と重なる時は、上へ 1 段ずつずらす。up 段でも入らなければ書かない（0 は必ず書く、-1 は空いている時だけ）
  let LB = []; const wipe = (K = []) => { LB = [...K]; };
  function tag(g, s, x, y, c, font, up = 3) {
    g.font = font; const q = g.measureText(s).width / 2 + 3; x = Math.max(q + 16, Math.min(View.w - q - 4, x));
    // 必ず書く名札は、誘導弾の警告の行（5 つ目が 1 の箱）に掛かる時、その下へずらす
    if (!up) { const h = LB.find(b => b[4] && x - q < b[1] && x + q > b[0] && y - 11 < b[3] && y + 2 > b[2]); if (h) y = h[3] + 12; }
    for (let i = 0; i <= Math.max(0, up); i++) { const v = y - i * 14; if (up && LB.some(b => x - q < b[1] && x + q > b[0] && v - 11 < b[3] && v + 2 > b[2])) continue; LB.push([x - q, x + q, v - 11, v + 2]); txt(g, s, x, v, c, font); return 1; } return 0;
  }
  // 数値と単位を 1 行に、その下に補足を小さく
  function num(g, x, y, v, u, c = '#fff', sub = '') {
    LB.push([x - 38, x + 38, y - 14, y + 24]); g.font = F(19, 500); const a = g.measureText(v).width; g.font = F(10); const x0 = x - (a + 3 + g.measureText(u).width) / 2;
    txt(g, v, x0, y + 6, c, F(19, 500), 'left'); txt(g, u, x0 + a + 3, y + 6, GR, F(10), 'left'); if (sub) txt(g, sub, x, y + 20, GR, F(10.5));
  }
  // 方位の目盛り。端へ行くほど薄くする
  function tape(g, x, y, hw, hd, pp) {
    for (let a = Math.floor(hd / 5) * 5 - 60; a <= hd + 60; a += 5) {
      const u = (a - hd) * pp; if (Math.abs(u) > hw) continue; g.globalAlpha = Math.min(1, (hw - Math.abs(u)) / 36 + .08);
      const l = a % 30 === 0 ? 7 : a % 10 ? 3 : 5; for (const [c, w] of [['rgba(4,12,12,.45)', 2.6], [GR, 1]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x + u, y); g.lineTo(x + u, y + l); g.stroke(); }
      if (a % 10 === 0 && Math.abs(u) > 25) txt(g, String(((a % 360) + 360) % 360).padStart(3, '0'), x + u, y - 5, GR, F(a % 30 ? 9.5 : 10.5), 'center', 2);
    }
    g.globalAlpha = 1; g.fillStyle = GR; g.beginPath(); g.moveTo(x, y + 10); g.lineTo(x + 3.5, y + 15); g.lineTo(x - 3.5, y + 15); g.closePath(); g.fill(); txt(g, String(Math.round(hd) % 360).padStart(3, '0'), x, y - 5, '#fff', F(14, 500));
  }
  // 残りの帯。数、名前、棒
  const bars = {};
  function bar(id, name, v, bad, n = Math.max(0, Math.round(v * 100)), u = '%') { const e = $(id), k = [name, n, u, bad, Math.round(v * 200)].join(); if (bars[id] === k) return; bars[id] = k; e.className = bad ? 'bad' : ''; e.querySelector('b').textContent = n; e.querySelector('small').textContent = u; e.querySelector('span').textContent = name; e.querySelector('i').style.width = Math.max(0, Math.min(1, v)) * 100 + '%'; }
  // 任務と、残り・時刻の行
  let g0 = '';
  function goal(t, tail, clock) { const k = t + '|' + tail, o = $('obj'), m = o.querySelector('b'), s = o.querySelector('em'); if (k !== g0) { g0 = k; const [a, ...r] = (t || '').split('　'); Wrap.put(m, a); Wrap.put(s, [...r, ...(tail || '').split('　')].filter(Boolean).join('　')); } const h = $('hL').firstChild; if (h.textContent !== clock) h.textContent = clock; }
  function tools(heals, off) { const q = $('bHeal'); if (!q.firstChild) { q.append(icon('fix', .7), document.createElement('em')); $('bPause').replaceChildren(icon('pau', .8)); $('bPause').setAttribute('aria-label', '中断'); } if (q.dataset.v !== heals + '|' + off) { q.dataset.v = heals + '|' + off; q.lastChild.textContent = heals; q.disabled = off; q.setAttribute('aria-label', `応急修理　残り ${heals} 回`); } }
  return { set, layout, icon, txt, tag, wipe, num, tape, bar, goal, tools, IC, F, FF, GR, get geo() { return geo; }, reset() { lay = ''; } };
})();
