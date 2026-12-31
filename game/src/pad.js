// 戦闘中のボタンと計器の部品。右手の操作は、丸いボタン 2 つと、4〜6 に分けた輪にまとめる
const Pad = (() => {
  const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg', RAD = Math.PI / 180, B = {}, f1 = n => +n.toFixed(2);
  const sv = (t, a = {}, ...c) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); e.append(...c); return e; };
  // 兵装の絵：横から見た形だけを線で
  const IC = {
    gun: 'M-12 9H8V5H12V-1L5 -7H-7L-12 -1ZM5 -4L-14 -10M5 -1.5L-14 -7.5',
    ssm: 'M-14 0L-9 -3H9L14 0L9 3H-9ZM-9 -3L-13 -8H-9L-5 -3M-9 3L-13 8H-9L-5 3M1 -3L-1 -7H2L5 -3M1 3L-1 7H2L5 3',
    sam: 'M0 -12L3 -7V8H-3V-7ZM-3 3L-7 9H-3M3 3L7 9H3M-3 -2L-5 1H-3M3 -2L5 1H3M-2 11V13M2 11V13',
    asr: 'M-14 -7L-10 -9.500H7L12 -7L7 -4.500H-10ZM-10 -9.500V-4.500M12 -2Q13 2 9 5M12.500 5.500H8.500V1.500M-14 9Q-10.500 6 -7 9T0 9T7 9T14 9',
    tor: 'M-10 -3.5H9Q14 -3.5 14 0Q14 3.5 9 3.5H-10L-13 1.2V-1.2ZM-13 -5V5M4 -3.5V3.5',
    dec: 'M0 9V3M-3 9H3M0 -1V-10M-4 0L-10 -6M4 0L10 -6M-5 4L-13 2M5 4L13 2', min: 'M0 -7A7 7 0 1 1 0 7A7 7 0 1 1 0 -7M0 -7V-12M5 -5L8.500 -8.500M7 0H12M5 5L8.500 8.500M0 7V12M-5 5L-8.500 8.500M-7 0H-12M-5 -5L-8.500 -8.500',
    co: 'M-13 8L-4 1M-7 1H-4V4M13 8L4 1M7 1H4V4M0 -12V-3M-2.6 -5.6L0 -3L2.6 -5.6M0 2V4M-1 3H1',
    tgt: 'M-11 -5V-10H-6M6 -10H11V-5M11 5V10H6M-6 10H-11V5M-4 0H4M1 -3L4 0L1 3',
    png: 'M-10 0H-7M-5 -3.500A5 5 0 0 1 -5 3.500M-1 -6.500A9 9 0 0 1 -1 6.500M3 -9.500A13 13 0 0 1 3 9.500',
    hel: 'M-14 -8H10M-2 -8V-5M-9 -5H3Q9 -5 9 0Q9 4 4 4H-5L-9 -1ZM9 0H15M15 -4V3M-6 7H7M-3 4V7M4 4V7',
    ill: 'M-8 -6A8 8 0 0 1 8 -6ZM-8 -6L0 2M8 -6L0 2M0 2V4M-4 6L-6 8M4 6L6 8M0 6V9',
    gat: 'M-13 -3H4M-13 0H4M-13 3H4M4 -5H13V5H4ZM-9 -4.500V4.500M8 5V9',
    aam: 'M-14 0L-10 -2H12L15 0L12 2H-10ZM-10 -2L-13 -7H-10L-6 -2M-10 2L-13 7H-10L-6 2M6 -2L4 -5M6 2L4 5',
    flr: 'M-9 -9L-4 -4M0 -11V-5M9 -9L4 -4M-11 -1H-6M11 -1H6M-3 0A3 3 0 1 1 3 0A3 3 0 1 1 -3 0M-2 6L-4 11M2 6L4 11',
    wng: 'M-6 -10L-4 -3L2 0V2L-4 1L-5 5L-3 7H-9L-7 5L-8 1L-14 2V0L-8 -3ZM8 -4L9.500 1L14 3.500V5L9.500 4.200L9 7L10.500 9H5.500L7 7L6.500 4.200L2 5V3.500L6.500 1Z',
    jet: 'M0 -12L1.600 -5.500L10 1V3.500L2 1.200L1.600 5L4 7.300V8.600L0 7.800L-4 8.600V7.300L-1.600 5L-2 1.200L-10 3.500V1L-1.600 -5.500Z',
    cap: 'M0 -7L1.500 -2L8 3V5L1.700 3.200L1.300 6L3 8H-3L-1.300 6L-1.700 3.200L-8 5V3L-1.500 -2ZM-13 6A14 14 0 0 1 13 6',
    rtb: 'M-14 8H14L11 12H-11ZM11 -9Q2 -10 -2 2M-6 -2L-2 3L3 0',
    cam: 'M-13 0Q0 -12 13 0Q0 12 -13 0ZM-4 0A4 4 0 1 1 4 0A4 4 0 1 1 -4 0',
    fix: 'M-9 9L1 -1A6 6 0 0 1 8 -9L4 -5L5 -1L9 0L12 -4A6 6 0 0 1 4 4L-6 11A2 2 0 0 1 -9 9',
    pau: 'M-4 -8V8M4 -8V8' };
  const at = (r, d) => [f1(r * Math.cos(d * RAD)), f1(r * Math.sin(d * RAD))], seg = (r0, r1, a, b) => { const [p, q] = at(r1, a), [s, t] = at(r1, b), [u, v] = at(r0, b), [w, z] = at(r0, a), L = b - a > 180 ? 1 : 0; return `M${p} ${q}A${r1} ${r1} 0 ${L} 1 ${s} ${t}L${u} ${v}A${r0} ${r0} 0 ${L} 0 ${w} ${z}Z`; }, arc = (r, a, b) => { const [p, q] = at(r, a), [s, t] = at(r, b); return `M${p} ${q}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${s} ${t}`; };
  const icon = (k, s = 1) => sv('svg', { class: 'ico', viewBox: '-16 -16 32 32', width: 32 * s, height: 32 * s, 'aria-hidden': 'true' }, sv('path', { d: IC[k] }));

  // ───────── ボタン 1 つ。中身は変わった時だけ書き換える
  function make(id) {
    if (B[id]) return B[id]; const b = $(id); if (!b) return null; const bg = sv('path', { class: 'bg' }), tk = sv('path', { class: 'tk' }), ar = sv('path', { class: 'ar', pathLength: 100 }), ic = sv('path', { class: 'ic' }), tx = sv('text', { class: 'tx' }), ct = sv('text', { class: 'ct' }), bx = sv('rect', { class: 'bx', width: 0, height: 0 }), sg = sv('svg', { class: 'pb', 'aria-hidden': 'true' }, bg, tk, ar, ic, tx, bx, ct); b.classList.add('fb'); b.replaceChildren(sg);
    b.addEventListener('pointerdown', () => b.classList.add('dn')); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) b.addEventListener(t, () => b.classList.remove('dn'));
    return B[id] = { b, sg, bg, tk, ar, ic, tx, ct, bx, v: {}, g: '' };
  }
  const CL = { on: 'on', no: 'no', hot: 'hot', am: 'am' };
  // l 名前、n 数か状態、i 絵、k 次に撃てるまで（0〜1）
  function set(id, o) {
    const q = make(id); if (!q) return; const v = q.v; if (o.l != null && o.l !== v.l) { v.l = o.l; q.tx.replaceChildren(...(o.l.includes('\n') ? o.l.split('\n').map(t => { const s = sv('tspan'); s.textContent = t; return s; }) : [o.l])); q.fit = 1; } if (!!o.bx !== !!v.bx) { v.bx = !!o.bx; q.b.classList.toggle('sp', v.bx); q.fit = 1; } const n = o.n == null ? '' : String(o.n); if (n !== v.n) { v.n = n; q.ct.textContent = n; q.ct.classList.toggle('jp', /[^\d.,%]/.test(n)); q.fit = 1; } if (o.i != null && o.i !== v.i) { v.i = o.i; q.ic.setAttribute('d', IC[o.i] || ''); }
    const lb = (o.al || v.l || '') + (n ? '　' + n + (o.bx ? ' 回' : '') : ''); if (lb !== v.lb) { v.lb = lb; q.b.setAttribute('aria-label', lb); }
    if (o.k != null) { const k = Math.round(Math.max(0, Math.min(1, o.k)) * 100); if (k !== v.k) { v.k = k; q.ar.setAttribute('stroke-dasharray', k >= 100 ? 'none' : `${k} 200`); q.b.classList.toggle('ld', k < 100); } }
    for (const c in CL) if (c in o && !!o[c] !== !!v[c]) { v[c] = !!o[c]; q.b.classList.toggle(CL[c], v[c]); } if (q.fit && q.g) place(q);
  }
  // 文字と絵の置き場所
  function place(q) {
    q.fit = 0; if (!q.v.bx) q.bx.setAttribute('width', 0); const g = q.G, T = (e, x, y, s) => { e.setAttribute('x', f1(x)); e.setAttribute('y', f1(y)); e.setAttribute('font-size', s); }, n = q.v.n || '', jp = /[^\d.,%]/.test(n), L = (q.v.l || '').length;
    if (g.t === 'c') { const big = g.r > 42; q.ic.setAttribute('transform', `translate(0 ${n ? -g.r * .33 : -g.r * .2}) scale(${big ? 1.4 : 1.1})`); T(q.tx, 0, n ? g.r * .3 : g.r * .45, big ? 17 : L > 4 ? 11.5 : 13); T(q.ct, 0, g.r * (n && big ? .66 : .74), jp ? 11.5 : 14); q.ct.setAttribute('text-anchor', 'middle'); }
    else if (g.t === 's' && q.v.bx) { const [x, y] = at(g.rm + .5, g.m), L2 = q.tx.children, z = L2.length ? 12.5 : L > 3 ? 14 : 15.5, w = 14.5; T(q.tx, x, y + (L2.length ? 4 : 11), z); for (let i = 0; i < L2.length; i++) { L2[i].setAttribute('x', f1(x)); L2[i].setAttribute('y', f1(y + 4.5 + i * 12.5)); } q.bx.setAttribute('width', w); q.bx.setAttribute('height', w); q.bx.setAttribute('x', f1(x - w / 2)); q.bx.setAttribute('y', f1(y - (L2.length ? 23.5 : 18))); T(q.ct, x, y - (L2.length ? 12 : 6.4), 14); q.ct.setAttribute('text-anchor', 'middle'); }
    else if (g.t === 's') { const side = Math.cos(g.m * RAD), nar = g.w < 80 && Math.abs(side) > .8 && !!n && !jp && L < 3, [x, y] = at(g.rm + (nar && L > 1 ? 5.5 : 0), g.m); q.ic.setAttribute('transform', `translate(${f1(x + (L > 2 && n && g.w < 80 && side > .8 ? 5 : 0))} ${f1(y - 6.5)}) scale(.82)`); T(q.tx, x, y + 13.5, L > 3 ? 11 : 12.5); if (nar) { const [u, v] = at(g.r0 + (n.length > 1 ? 11.5 : 9.5), g.m); T(q.ct, u, v + 4.4, n.length > 1 ? 11.5 : 13); q.ct.setAttribute('text-anchor', 'middle'); } else if (g.w < 80 && Math.abs(side) > .2 && Math.abs(side) < .8 && !jp) { T(q.ct, x + (side > 0 ? 13 : -13), y - 2, 13); q.ct.setAttribute('text-anchor', side > 0 ? 'start' : 'end'); } else { T(q.ct, x + (side > .2 ? -14 : 14) + (L > 2 && g.w < 80 && side > .8 ? 3 : 0), y - (L > 2 ? 7 : 9), jp ? 10.5 : L > 2 ? 12.5 : 13.5); q.ct.setAttribute('text-anchor', side > .2 ? 'end' : 'start'); } }
    else { const [x, y] = at(g.rm, g.m); T(q.tx, x, y + 4.5, 12.5); }
  }
  // 形を決める。c 丸、s 輪の 1 区切り、t 舵の横の弧
  function shape(id, G, k, pos) {
    const q = make(id); if (!q) return; const key = JSON.stringify([G, k, pos]); if (q.g === key) return; q.g = key; q.G = G; const s = q.b.style, R = G.t === 'c' ? G.r + 4 : G.R + 8; q.sg.setAttribute('viewBox', `${-R} ${-R} ${2 * R} ${2 * R}`); const px = 2 * R * k; s.width = s.height = px + 'px';
    if (G.t === 'c') { q.bg.setAttribute('d', arc(G.r, -90, 269.9) + 'Z'); q.tk.setAttribute('d', arc(G.r, -90, 269.9)); q.ar.setAttribute('d', arc(G.r, -90, 269.9)); s.clipPath = s.webkitClipPath = ''; s.borderRadius = '50%'; }
    else { const h = G.t === 's' ? 1.6 : 1.5, a = G.m - G.w / 2, b = G.m + G.w / 2; q.bg.setAttribute('d', seg(G.r0, G.R, a + h * (G.t === 's' ? 1.4 : 1), b - h * (G.t === 's' ? 1.4 : 1))); q.tk.setAttribute('d', arc(G.R + 4, a + 4, b - 4)); q.ar.setAttribute('d', arc(G.R + 4, a + 4, b - 4)); const H = G.t === 's' ? [3, G.R + 7] : [G.r0 - 8, G.R + 8], c = R * k, S = (r, d) => at(r * k, d).map(v => f1(v + c)), [p0, p1, p2, p3] = [S(H[1], a), S(H[1], b), S(H[0], b), S(H[0], a)], cp = `path('M${p0}A${f1(H[1] * k)} ${f1(H[1] * k)} 0 0 1 ${p1}L${p2}L${p3}Z')`; s.clipPath = s.webkitClipPath = cp; s.borderRadius = '0'; q.b.classList.toggle('arc', G.t === 't'); }
    for (const e of ['left', 'right', 'bottom', 'top']) s[e] = 'auto'; for (const e in pos) s[e] = e === 'bottom' ? `calc(var(--Bt) + ${f1(pos[e])}px)` : `calc(var(--s${e[0]}) + ${f1(pos[e])}px)`; q.b.classList.toggle('sec', G.t === 's'); place(q);
  }
  // ───────── 並べ方。big・mid は丸、ring は上から右回り（null は空き）、thr は舵の横
  let lay = '', geo = { mw: 210, k: 1, top: 200 };
  function layout(o) {
    const w = VW(), h = VH(), land = w > h, key = [w, h, o.big, o.mid, o.ring, o.thr, $('hud').className.includes('csg')].join(); if (key === lay) return geo; lay = key;
    const n = o.ring.length, R = n > 5 ? 69 : n > 4 ? 64 : 59, map = $('map'), st = $('stk'), foot = $('hud').offsetHeight - st.offsetTop - st.offsetHeight + 4, need = 107 + 2 * R + 14; let k = land ? Math.min(1, (h - map.offsetTop - map.offsetHeight - foot - 4) / need) : Math.min(1, w / 372, h < 700 ? Math.max(.84, h / 720) : 1); k = Math.max(land ? .74 : .8, k);
    const C = (id, r, x, y) => shape(id, { t: 'c', r }, k, { right: (x - r - 4) * k, bottom: (y - r - 4) * k }), x0 = Math.max(66, R + 10), y0 = 107 + R + 6; C(o.big, 48, 64, 50); C(o.mid, 37, 164, 41); const W1 = 360 / n;
    o.ring.forEach((id, i) => { if (id) shape(id, { t: 's', R, r0: 17, rm: n > 5 ? R * .66 : R * .62, m: -90 + i * W1, w: W1 }, k, { right: (x0 - R - 8) * k, bottom: (y0 - R - 8) * k }); });
    // 輪の下地：真ん中の丸と、使わない区切り
    let p = $('pad0'); if (!p) { p = sv('svg', { id: 'pad0', class: 'pb', 'aria-hidden': 'true' }); $('hud').insertBefore(p, $('fN')); } const Q = R + 8; p.setAttribute('viewBox', `${-Q} ${-Q} ${2 * Q} ${2 * Q}`); p.style.cssText = `width:${2 * Q * k}px;height:${2 * Q * k}px;right:calc(var(--sr) + ${f1((x0 - Q) * k)}px);bottom:calc(var(--Bt) + ${f1((y0 - Q) * k)}px)`; p.replaceChildren(sv('circle', { r: 14, class: 'hub' }), ...o.ring.map((id, i) => id ? null : sv('path', { d: seg(17, R, -90 + i * W1 - W1 / 2 + 2.2, -90 + i * W1 + W1 / 2 - 2.2), class: 'emp' })).filter(Boolean));
    if (o.thr) { const c = st.offsetWidth / 2, L = parseFloat(getComputedStyle(st).getPropertyValue('--sx')) || 16; o.thr.forEach((id, i) => shape(id, { t: 't', R: 100, r0: 69, rm: 84.5, m: i ? -17 : -63, w: 43 }, 1, { left: L + c - 108, bottom: c - 108 })); }
    geo = { mw: (164 + 41) * k, k, top: (y0 + R + 8) * k, side: (x0 + R + 8) * k }; const s = $('hud').style; s.setProperty('--mw', geo.mw + 'px'); s.setProperty('--pw', geo.side + 'px'); s.setProperty('--pt', geo.top + 'px'); s.setProperty('--py', f1(y0 * k) + 'px'); return geo;
  }

  // ───────── 計器の文字。明るい爆発の上でも読めるように、暗い縁を付ける
  const GR = '#a9f0cf', MO = 'Num,"DejaVu Sans Mono",monospace', JP = 'UI,"Hiragino Sans","Noto Sans CJK JP",sans-serif';
  function txt(g, s, x, y, c, font, al = 'center', w = 3.2) { g.font = font; g.textAlign = al; g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = 'rgba(0,10,8,.62)'; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); }
  // 名札。同じコマの中で先に置いた字と重なる時は、上へ 1 段ずつずらす。up 段でも入らなければ書かない（0 は必ず書く、-1 は空いている時だけ）
  let LB = []; const wipe = (K = []) => { LB = [...K]; }; function tag(g, s, x, y, c, font, up = 3) { g.font = font; const q = g.measureText(s).width / 2 + 3; x = Math.max(q + 22, Math.min(View.w - q - 4, x)); for (let i = 0; i <= Math.max(0, up); i++) { const v = y - i * 15; if (up && LB.some(b => x - q < b[1] && x + q > b[0] && v - 12 < b[3] && v + 2 > b[2])) continue; LB.push([x - q, x + q, v - 12, v + 2]); txt(g, s, x, v, c, font); return 1; } return 0; }
  const num = (g, x, y, v, u, c = '#fff', s = 26) => { LB.push([x - 34, x + 34, y - 14, y + 28]); txt(g, v, x, y + s * .34, c, `${s}px ${MO}`, 'center', 4); txt(g, u, x, y + s * .34 + 17, GR, '12px ' + JP); };
  // 方位の目盛り。端へ行くほど薄くする
  function tape(g, x, y, hw, hd, pp) {
    g.lineWidth = 1.4; for (let a = Math.floor(hd / 5) * 5 - 60; a <= hd + 60; a += 5) { const u = (a - hd) * pp; if (Math.abs(u) > hw) continue; const q = 1 - Math.pow(Math.abs(u) / hw, 3); g.globalAlpha = q * .95; g.strokeStyle = 'rgba(0,10,8,.5)'; g.lineWidth = 3.4; const l = a % 30 === 0 ? 9 : a % 10 ? 3.5 : 6; g.beginPath(); g.moveTo(x + u, y); g.lineTo(x + u, y + l); g.stroke(); g.strokeStyle = GR; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x + u, y); g.lineTo(x + u, y + l); g.stroke(); if (a % 30 === 0 && Math.abs(u) > 34 && Math.abs(u) < hw - 8) txt(g, String(((a % 360) + 360) % 360).padStart(3, '0'), x + u, y - 5, GR, '12px ' + MO); } g.globalAlpha = 1;
    g.fillStyle = GR; g.beginPath(); g.moveTo(x, y + 11); g.lineTo(x + 5, y + 19); g.lineTo(x - 5, y + 19); g.closePath(); g.fill(); txt(g, String(Math.round(hd) % 360).padStart(3, '0'), x, y - 5, '#fff', '17px ' + MO);
  }
  // 残りの帯。名前と数と棒
  const bars = {}; function bar(id, name, v, bad, n = Math.max(0, Math.round(v * 100)), u = '%') { const e = $(id), k = [name, n, u, bad, Math.round(v * 200)].join(); if (bars[id] === k) return; bars[id] = k; e.className = bad ? 'bad' : ''; e.querySelector('b').textContent = n; e.querySelector('small').textContent = u; e.querySelector('span').textContent = name; e.querySelector('i').style.width = Math.max(0, Math.min(1, v)) * 100 + '%'; }
  // 目標と、残り・時刻・得点の行
  let g0 = ''; function goal(t, tail, T, sc) { const k = t + '|' + tail, o = $('obj'), m = o.querySelector('b'), s = o.querySelector('em'); if (k !== g0) { g0 = k; const [a, ...r] = (t || '').split('　'); Wrap.put(m, a); Wrap.put(s, [...r, ...(tail || '').split('　')].filter(Boolean).join('　')); } const L = `${T / 60 | 0}:${String(Math.floor(T % 60)).padStart(2, '0')}`, h = $('hL'); if (h.dataset.v !== L + sc) { h.dataset.v = L + sc; h.firstChild.textContent = L; h.lastChild.textContent = sc.toLocaleString(); } }
  function tools(heals, off) { const q = $('bHeal'); if (!q.firstChild) { q.append(icon('fix', .84), document.createElement('em')); $('bPause').replaceChildren(icon('pau', .9)); $('bPause').setAttribute('aria-label', '中断'); } if (q.dataset.v !== heals + '|' + off) { q.dataset.v = heals + '|' + off; q.lastChild.textContent = heals; q.disabled = off; q.setAttribute('aria-label', `修理　残り ${heals} 回`); } }
  return { set, layout, icon, txt, tag, wipe, num, tape, bar, goal, tools, IC, get geo() { return geo; }, reset() { lay = ''; } };
})();
