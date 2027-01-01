// 特殊攻撃の見せ場：戦闘指揮所の画面（TOT・AW AUTO）、ソーナーの画面（HATS）、カットの字幕、水中の場面。
// 進み方とカメラは coop.js。ここは絵だけを描く。#spv の 1 枚に、案 A の色と書体で描く
const Film = (() => {
  const T = THREE, { clamp } = W, K = Battle.K, { mix, sm, wrap } = K, hyp = Math.hypot, TAU = Math.PI * 2, NM = 1852;
  const C = { bg: '#060b0e', gd: 'rgba(122,160,170,.1)', ln: 'rgba(150,186,196,.36)', tx: '#e6e9e5', mu: '#8d9a9d', ac: '#a9d3dc', en: '#e08468', ye: '#dcb566', ok: '#8fc79f' };
  const F = (z, b = 400) => `${b} ${z}px N,L,J,"Hiragino Sans","Noto Sans CJK JP",sans-serif`;
  let cv, g, w = 0, h = 0, s = 1, fl = 0, land = true;
  const tx = (t, x, y, c = C.tx, z = 11, al = 'left', b = 400) => { g.font = F(z * s, b); g.textAlign = al; g.fillStyle = c; g.fillText(t, x, y); }, wd = (t, z, b = 400) => { g.font = F(z * s, b); return g.measureText(t).width; };
  const cutTo = (t, z, W1) => { while (t.length > 2 && wd(t, z) > W1) t = t.slice(0, -2) + '…'; return t; };
  const ln = (x0, y0, x1, y1, c = C.ln, lw = 1) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const deg = a => ((a * 57.2958 + 90 + (K.M.nr || 0)) % 360 + 360) % 360, d3 = a => String(Math.round(deg(a)) % 360).padStart(3, '0');
  // 作戦の時刻（0412:38）。日時の無い作戦は、始まってからの分と秒
  const clk = t => { const q = /　(\d\d)(\d\d)$/.exec(K.M.date || ''), p = v => String(v).padStart(2, '0'), n = Math.floor(t), m = q ? (+q[1] * 60 + +q[2] + Math.floor(n / 60)) % 1440 : 0; return q ? `${p(m / 60 | 0)}${p(m % 60)}:${p(n % 60)}` : `${p(n / 60 | 0)}:${p(n % 60)}`; };
  // 戦術記号：味方は円、敵はひし形。航空機と弾は上半分、潜水艦は下半分だけを描く
  function sym(x, y, k, c, r = 7, lw = 1.5) { r *= s; g.strokeStyle = c; g.lineWidth = lw * s; g.beginPath(); if (k === 'f') g.arc(x, y, r, 0, TAU); else if (k === 'fa') g.arc(x, y, r, Math.PI, 0); else if (k === 'e') { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); } else if (k === 'ea') { g.moveTo(x - r, y); g.lineTo(x, y - r); g.lineTo(x + r, y); } else { g.moveTo(x - r, y); g.lineTo(x, y + r); g.lineTo(x + r, y); } g.stroke(); g.fillStyle = c; g.beginPath(); g.arc(x, y, 1.4 * s, 0, TAU); g.fill(); }
  // 海図：北が上。点が全部入る縮尺にする
  function chart(L, x0, y0, x1, y1, pad = 30, min = 900) {
    const a = (K.M.nr || 0) / 57.2958, c = Math.cos(a), q = Math.sin(a), R = L.map(([x, z]) => [x * c - z * q, x * q + z * c]), X = R.map(p => p[0]), Y = R.map(p => p[1]), mx = (Math.min(...X) + Math.max(...X)) / 2, my = (Math.min(...Y) + Math.max(...Y)) / 2, k = Math.min((x1 - x0 - pad * 2 * s) / Math.max(min, Math.max(...X) - Math.min(...X)), (y1 - y0 - pad * 2 * s) / Math.max(min * .6, Math.max(...Y) - Math.min(...Y))), ox = (x0 + x1) / 2 - mx * k, oy = (y0 + y1) / 2 - my * k;
    return { k, p: (x, z) => [ox + (x * c - z * q) * k, oy + (x * q + z * c) * k], back() {
      g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); g.strokeStyle = C.gd; g.lineWidth = 1; g.beginPath(); const S = NM / 2 * k; for (let x = ox % S; x < x1; x += S) if (x > x0) { g.moveTo(x, y0); g.lineTo(x, y1); } for (let y = oy % S; y < y1; y += S) if (y > y0) { g.moveTo(x0, y); g.lineTo(x1, y); } g.stroke();
      if (Land.on) { const o = Land.on; g.save(); g.setTransform(g.getTransform().multiply(new DOMMatrix([c * k, q * k, -q * k, c * k, ox, oy]))); g.globalAlpha = .3; try { g.drawImage(Land.pic(), o.x - o.half, o.z - o.half, o.half * 2, o.half * 2); } catch { } g.restore(); } else { g.fillStyle = 'rgba(120,140,140,.16)'; g.strokeStyle = 'rgba(160,184,184,.4)'; for (const m of W.isl) { const u = m.userData, [x, y] = this.p(u.x, u.z); g.beginPath(); for (let i = 0; i < 40; i++) { const b = i / 40 * TAU, r = u.r * .74 * k * (1 + .06 * Math.sin(b * 3 + u.r) + .03 * Math.sin(b * 7)), X = x + Math.cos(b) * r, Y = y + Math.sin(b) * r / (u.e || 1); i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.closePath(); g.fill(); g.stroke(); } }
      g.restore(); } };
  }
  // 名札の置き場：記号とほかの名札に重ならない側を選ぶ。N は { t, x, y, r 記号の半径, z 字の大きさ, b 太さ, pf 先に試す側 }。返すのは、左端と字の下端
  function lay(N, x0, y0, x1, y1) {
    const B = N.map(n => [n.x - n.r, n.y - n.r, n.x + n.r, n.y + n.r]), over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    return N.map((n, i) => {
      if (!n.t) return null; const W1 = wd(n.t, n.z, n.b || 400), H = n.z * s * .56, d = n.r + 4 * s, P = [[n.x + d, n.y], [n.x - d - W1, n.y], [n.x - W1 / 2, n.y - d - H * .8], [n.x - W1 / 2, n.y + d + H * .8], [n.x + d * .75, n.y - d * .95], [n.x + d * .75, n.y + d * .95], [n.x - d * .75 - W1, n.y - d * .95], [n.x - d * .75 - W1, n.y + d * .95]]; let b = null, m = 1e18;
      P.forEach(([x, y], j) => { const R = [x - 2 * s, y - H, x + W1 + 2 * s, y + H]; let q = j * 3 - (n.pf === j ? 40 : 0); B.forEach((o, k) => { if (k !== i) q += over(R, o) * 5; }); q += (Math.max(0, x0 - R[0]) + Math.max(0, R[2] - x1) + Math.max(0, y0 - R[1]) + Math.max(0, R[3] - y1)) * 90; if (q < m) { m = q; b = [x, y, R]; } }); B.push(b[2]); return [b[0], b[1] + n.z * s * .36];
    });
  }
  // 上の帯：名前と、右端の 1 行
  function top(n, d, r) { const y = 23 * s; g.font = `600 ${19 * s}px C,L,J,sans-serif`; g.textAlign = 'left'; g.fillStyle = C.tx; g.fillText(n, X0, y); const a = X0 + g.measureText(n).width + 11 * s; tx(d, a, y - 1 * s, C.mu, 11); if (r) tx(r, X1, y - 1 * s, C.tx, 11, 'right'); ln(X0, 32 * s, X1, 32 * s); }
  let X0 = 18, X1 = 0; const bar = (x, y, t, W1 = 62) => { ln(x, y, x + W1 * s, y, 'rgba(150,186,196,.22)', 2); ln(x, y, x + W1 * s * clamp(t, 0, 1), y, C.ac, 2); };
  // 行が出るたびに、計器の音を小さく鳴らす
  const beep = (X, n, f = 1650) => { if ((X.bn || 0) < n) { X.bn = n; Snd.blip(f, .028, .035); } };

  // ───────── TOT：攻撃計画。各艦の発射時刻をずらし、全弾を同じ時刻に着ける
  function tot(R) {
    const G = R.tg, gx = Battle.TX(G), gz = Battle.TZ(G), L = R.plan.slice().sort((a, b) => a.t - b.t), nm = G.n || '敵艦', own = K.P, be = Math.atan2(gz - own.z, gx - own.x), sum = L.reduce((n, q) => n + q.v, 0), t1 = K.B.t + R.T; let LB = null, lk = '';
    return (t, X) => {
      const u = X.t, wide = land, mx = wide ? w * .585 : w, my = wide ? h - 14 * s : h * .5, M = chart([[gx, gz], ...L.map(q => [q.x, q.z])], X0, 40 * s, mx - 8 * s, my), q0 = M.p(gx, gz), a0 = sm(0, .25, u); if (lk !== (lk = w + ',' + h)) LB = lay([{ t: nm, x: q0[0], y: q0[1], r: 8.5 * s, z: 10.5, b: 500, pf: 2 }, ...L.map(q => { const [x, y] = M.p(q.x, q.z); return { t: q.n, x, y, r: (q.a === own ? 8 : 6.5) * s, z: 10, pf: x > q0[0] - 4 * s ? 0 : 1 }; })], X0, 38 * s, mx - 4 * s, my - 16 * s); g.globalAlpha = a0; M.back();
      { const e = NM / 2 * M.k, y = my - 9 * s; ln(X0, y, X0 + e, y, C.mu); ln(X0, y - 3 * s, X0, y + 3 * s, C.mu); ln(X0 + e, y - 3 * s, X0 + e, y + 3 * s, C.mu); tx('0.5 NM', X0 + e + 5 * s, y + 3.4 * s, C.mu, 9.5); }
      const run = clamp((u - 1.05) / .85, 0, 1) * R.T; L.forEach((q, i) => {
        const [x, y] = M.p(q.x, q.z), dx = q0[0] - x, dy = q0[1] - y, bd = (i % 2 ? .15 : -.15) * (q.air ? .35 : 1), cx = (x + q0[0]) / 2 - dy * bd, cy = (y + q0[1]) / 2 + dx * bd, at = k => [(1 - k) * (1 - k) * x + 2 * k * (1 - k) * cx + k * k * q0[0], (1 - k) * (1 - k) * y + 2 * k * (1 - k) * cy + k * k * q0[1]], dr = sm(.25 + i * .07, .8 + i * .07, u), v = clamp((run - q.t) / Math.max(.1, R.T - q.t), 0, 1);
        g.strokeStyle = 'rgba(169,211,220,.42)'; g.lineWidth = 1 * s; g.setLineDash([4 * s, 3 * s]); g.beginPath(); for (let j = 0; j <= 24 * dr; j++) { const p = at(j / 24); j ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); g.setLineDash([]); if (v > 0) { g.strokeStyle = C.ac; g.lineWidth = 1.6 * s; g.beginPath(); for (let j = 0; j <= 24; j++) { const p = at(j / 24 * v); j ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); const p = at(v); g.fillStyle = C.tx; g.fillRect(p[0] - 1.8 * s, p[1] - 1.8 * s, 3.6 * s, 3.6 * s); }
        sym(x, y, q.air ? 'fa' : 'f', C.ac, q.a === own ? 8 : 6.5); tx(q.n, ...LB[i + 1], C.ac, 10);
      });
      const hot = u > 1.88 && (u * 12 | 0) % 2 === 0; sym(q0[0], q0[1], 'e', hot ? '#fff' : C.en, 8.5, 1.8); tx(nm, ...LB[0], C.en, 10.5, 'left', 500); g.globalAlpha = 1;
      top('TOT', '同時弾着射撃', `目標　${nm}　方位 ${d3(be)}　${(hyp(gx - own.x, gz - own.z) / NM).toFixed(2)} NM`);
      const x = wide ? mx + 6 * s : X0, W1 = X1 - x, y0 = (wide ? 52 : my / s + 22) * s, H = 19.5 * s, c1 = x + W1 * .33, c2 = x + W1 * .77; tx('攻撃艦', x, y0, C.mu, 10); tx('弾種', c1, y0, C.mu, 10); tx('発数', c2, y0, C.mu, 10, 'right'); tx('発射', X1, y0, C.mu, 10, 'right'); ln(x, y0 + 6 * s, X1, y0 + 6 * s);
      const N = Math.min(L.length, wide ? 10 : 12); for (let i = 0; i < N; i++) { const q = L[i], a = sm(.28 + i * .075, .38 + i * .075, u); if (a <= 0) break; if (a > .5) beep(X, i + 1); const y = y0 + (i + 1) * H, go = run >= q.t && u > 1.05; g.globalAlpha = a; tx(cutTo(q.n, 11.5, c1 - x - 6 * s), x, y, go ? C.ac : C.tx, 11.5); tx(cutTo(q.w, 11, c2 - c1 - 34 * s), c1, y, C.tx, 11); tx(String(q.v), c2, y, C.tx, 12, 'right', 500); tx(clk(t1 - Math.max(0, R.T - q.t)), X1, y, go ? C.ye : C.tx, 11.5, 'right', 500); g.globalAlpha = 1; }
      const y = y0 + (N + 1) * H + 3 * s; if (u > .95) { ln(x, y - H + 7 * s, X1, y - H + 7 * s); tx('計', x, y, C.mu, 11); tx(String(sum), c2, y, C.tx, 12.5, 'right', 500); }
      const yb = h - (wide ? 24 : 34) * s; tx('弾着', x, yb, C.mu, 11); tx(clk(t1), X1, yb, C.tx, 23, 'right', 500); bar(x, yb + 9 * s, u / X.T, W1 / s); if (u > X.T - .13) { g.fillStyle = `rgba(0,0,0,${(u - X.T + .13) / .13})`; g.fillRect(0, 0, w, h); }
    };
  }

  // ───────── AW AUTO：脅威の順位と、目標の割り当て
  function aaw(Q, D, arm, nm, wn) {
    const P = K.P, L = D.map((m, i) => { const x = m.x, z = m.z, d = hyp(x - P.x, z - P.z), v = m.k === 'a' ? hyp(m.vx || 0, m.vz || 0) || 180 : m.vv || m.v || 220; return { m, x, z, d, v, s: d / v, tn: m.tn ??= (K.B.tn = (K.B.tn || 4010) + 1), air: m.k === 'a' }; }).sort((a, b) => a.s - b.s); L.forEach((q, i) => { q.a = arm[i % Math.max(1, arm.length)] || P; }); const Rm = Math.max(1500, ...L.map(q => q.d)) * 1.06; let LB = null, lk = '';
    return (t, X) => {
      const u = X.t, wide = land, mx = wide ? w * .52 : w, my = wide ? h - 12 * s : h * .5, a = Math.min(mx - X0, my - 40 * s) / 2, cx = (X0 + mx) / 2 - (wide ? 6 * s : 0), cy = (40 * s + my) / 2, k = (a - 12 * s) / Rm, nr = (K.M.nr || 0) / 57.2958, c = Math.cos(nr), q0 = Math.sin(nr), p = (x, z) => { const X9 = x - P.x, Z9 = z - P.z; return [cx + (X9 * c - Z9 * q0) * k, cy + (X9 * q0 + Z9 * c) * k]; };
      const AR = arm.filter(a => a !== P); if (lk !== (lk = w + ',' + h)) LB = lay([{ x: cx, y: cy, r: 7.5 * s }, ...AR.map(a => { const [x, y] = p(a.x, a.z); return { t: nm(a), x, y, r: 5.5 * s, z: 9.5, pf: 0 }; }), ...L.map((q, i) => { const [x, y] = p(q.x, q.z); return { t: i < 7 ? String(q.tn) : '', x, y, r: 6 * s, z: 9, pf: 4 }; })], X0, 38 * s, mx - 2 * s, my);
      g.globalAlpha = sm(0, .25, u); g.strokeStyle = C.gd; g.lineWidth = 1; for (let r = NM / 2; r < Rm * 1.1; r += NM / 2) { g.beginPath(); g.arc(cx, cy, r * k, 0, TAU); g.stroke(); tx((r / NM).toFixed(1), cx + 3 * s, cy - r * k + 11 * s, 'rgba(141,154,157,.65)', 9); } for (let i = 0; i < 12; i++) { const b = i / 12 * TAU, r = Rm * k; ln(cx + Math.cos(b) * r * .96, cy + Math.sin(b) * r * .96, cx + Math.cos(b) * r, cy + Math.sin(b) * r, C.ln); }
      const sw = u * 5.2 % TAU; g.strokeStyle = 'rgba(169,211,220,.32)'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(sw) * Rm * k, cy + Math.sin(sw) * Rm * k); g.stroke();
      L.forEach((q, i) => { const e = sm(.12 + i * .03, .3 + i * .03, u), [x, y] = p(q.x, q.z), [ox, oy] = p(P.x, P.z), l = hyp(ox - x, oy - y) || 1, on = u > 1.2 + i * .05; if (e <= 0) return; g.globalAlpha = e; if (on) { const [ax, ay] = p(q.a.x, q.a.z), v = sm(1.2 + i * .05, 1.42 + i * .05, u); ln(ax, ay, mix(ax, x, v), mix(ay, y, v), 'rgba(169,211,220,.55)', 1 * s); } ln(x, y, x + (ox - x) / l * 17 * s, y + (oy - y) / l * 17 * s, C.en, 1.2 * s); sym(x, y, 'ea', on ? '#fff' : C.en, 6); if (i < 7) tx(String(q.tn), ...LB[AR.length + 1 + i], C.en, 9); g.globalAlpha = 1; });
      AR.forEach((a, i) => { const [x, y] = p(a.x, a.z); sym(x, y, 'f', C.ac, 5.5); tx(nm(a), ...LB[i + 1], C.ac, 9.5); }); sym(cx, cy, 'f', C.tx, 7.5); g.globalAlpha = 1;
      top('AW AUTO', '全艦自動交戦', `目標 ${L.length}　対空可動 ${arm.length} 隻`);
      const x = wide ? mx + 6 * s : X0, W1 = X1 - x, y0 = (wide ? 52 : my / s + 22) * s, H = 19 * s, cl = [x, x + W1 * .27, x + W1 * .42, x + W1 * .57, x + W1 * .64], hd = ['目標', '方位', '距離', '秒', '割当']; hd.forEach((n, i) => tx(n, cl[i], y0, C.mu, 10, i && i < 4 ? 'right' : 'left')); tx('状態', X1, y0, C.mu, 10, 'right'); ln(x, y0 + 6 * s, X1, y0 + 6 * s);
      const N = Math.min(L.length, Math.floor((h - y0 - 34 * s) / H)); for (let i = 0; i < N; i++) { const q = L[i]; if (u < .22 + i * .055) break; beep(X, i + 1, 1900); const y = y0 + (i + 1) * H, on = u > 1.2 + i * .05; tx(String(q.tn), cl[0], y, C.tx, 12, 'left', 500); tx(d3(Math.atan2(q.z - P.z, q.x - P.x)), cl[1], y, C.tx, 12, 'right'); tx((q.d / NM).toFixed(1), cl[2], y, C.tx, 12, 'right'); tx(q.s.toFixed(0), cl[3], y, q.s < 8 ? C.en : C.tx, 12, 'right', 500); if (u > .75 + i * .04) tx(cutTo(nm(q.a), 11, X1 - cl[4] - 34 * s), cl[4], y, C.ac, 11); tx(on ? '交戦' : '追尾', X1, y, on ? C.ye : C.mu, 11, 'right'); }
      const yb = h - 15 * s; if (L.length > N) tx(`ほか ${L.length - N}`, x, yb, C.mu, 10.5); bar(X1 - 90 * s, yb - 3 * s, u / X.T, 90); if (u > X.T - .13) { g.fillStyle = `rgba(0,0,0,${(u - X.T + .13) / .13})`; g.fillRect(0, 0, w, h); }
    };
  }

  // ───────── HATS：受波の履歴（方位と時間）と、目標の動きの解析
  let WF = null; function fall(b0, dr) {
    // 横が方位、縦が時間。雑音の上に、目標の線と、ほかの船の線を引く
    const a = 240, b = 230, c = WF ||= document.createElement('canvas'); c.width = a; c.height = b; const q = c.getContext('2d'), I = q.createImageData(a, b), D = I.data, col = Array.from({ length: a }, (_, i) => .5 + .5 * Math.sin(i * .21) * Math.sin(i * .047 + 1)); for (let y = 0; y < b; y++) { const t = (y - 50) / 170, x0 = (b0 / 360 + dr * Math.max(0, t) + .006 * Math.sin(t * 9)) * a, x1 = (((b0 + 118) % 360) / 360 + .05 * t) * a, x2 = (((b0 + 231) % 360) / 360 - .03 * t) * a; for (let x = 0; x < a; x++) { const df = m => { let d = Math.abs(x - m); d = Math.min(d, a - d); return d; }; let v = .1 * col[x] + Math.random() * .24; v += .95 * Math.exp(-((df(x0) / 1.5) ** 2)) * (.62 + .38 * Math.random()) + .34 * Math.exp(-((df(x1) / 2.4) ** 2)) * Math.random() + .28 * Math.exp(-((df(x2) / 1.3) ** 2)); v = clamp(v, 0, 1); const i = (y * a + x) * 4; D[i] = 8 + v * v * 200; D[i + 1] = 20 + v * 176; D[i + 2] = 22 + v * 158; D[i + 3] = 255; } } q.putImageData(I, 0, 0); return c;
  }
  function hat(Q, H, nm) {
    const P = K.P, u0 = Q.u, be = Math.atan2(u0.ez - P.z, u0.ex - P.x), b0 = deg(be), D = hyp(u0.ex - P.x, u0.ez - P.z), img = fall(b0, .07), kt = clamp(Math.abs(u0.v || 9) / 1.45, 4, 24), hd = deg(u0.h), dp = Math.max(30, u0.dp || 70) * 1.6, J = Array.from({ length: 6 }, () => Math.random() * 2 - 1), pk = [92, 148, 215].map((f, i) => [f / 400, [.95, .6, .44][i]]);
    return (t, X) => {
      const u = X.t, wide = land, mx = wide ? w * .56 : X1, y0 = 42 * s, hh = wide ? h * .5 : h * .28, W1 = mx - X0 - (wide ? 10 * s : 0), ap = sm(0, .22, u); g.globalAlpha = ap; g.imageSmoothingEnabled = true; g.drawImage(img, 0, clamp(50 - u * 18, 0, 50), 240, 170, X0, y0, W1, hh); g.strokeStyle = C.ln; g.lineWidth = 1; g.strokeRect(X0 + .5, y0 + .5, W1, hh); for (let i = 0; i <= 6; i++) tx(String(i * 60).padStart(3, '0'), X0 + W1 * i / 6, y0 + hh + 13 * s, C.mu, 9.5, i ? i === 6 ? 'right' : 'center' : 'left');
      const xm = X0 + W1 * b0 / 360, lk = sm(.35, .62, u); g.globalAlpha = lk; ln(xm, y0, xm, y0 + hh, 'rgba(220,181,102,.85)', 1.2 * s); tx(`方位 ${d3(be)}`, clamp(xm + 6 * s, X0, mx - 70 * s), y0 + 15 * s, C.ye, 11, 'left', 500); g.globalAlpha = ap; if (u > .4) beep(X, 1, 720);
      // 周波数の分布
      const ys = y0 + hh + 24 * s, hs = (wide ? h - 16 * s : h * .5) - ys; ln(X0, ys + hs, X0 + W1, ys + hs); g.strokeStyle = 'rgba(169,211,220,.75)'; g.lineWidth = 1 * s; g.beginPath(); const N = 150; for (let i = 0; i <= N; i++) { const f = i / N; let v = .13 + .12 * Math.exp(-f * 4) + .1 * Math.abs(Math.sin(i * 12.9898 + (u * 20 | 0) * 7.1) * 43.7 % 1); for (const [c, m] of pk) v += m * lk * Math.exp(-(((f - c) / .006) ** 2)); const y = ys + hs - clamp(v, 0, 1.05) * hs * .86; i ? g.lineTo(X0 + W1 * f, y) : g.moveTo(X0, y); } g.stroke(); for (const [c] of pk) if (lk > .5) { ln(X0 + W1 * c, ys, X0 + W1 * c, ys + 5 * s, C.ye, 1.4 * s); } tx('Hz', X0 + W1, ys + 10 * s, C.mu, 9.5, 'right'); g.globalAlpha = 1;
      top('HATS', 'ヘリコプター対潜攻撃', `目標　${u0.n || '潜水艦'}`);
      // 目標の動き：値が揺れながら決まる
      const x = wide ? mx + 6 * s : X0, y1 = (wide ? 54 : h * .5 / s + 24) * s, HR = 21 * s, set = i => sm(.55 + i * .13, 1.05 + i * .16, u), jt = (v, r, i) => v + J[i] * r * (1 - set(i)) + (set(i) < 1 ? Math.sin(u * 31 + i * 2) * r * .12 : 0), row = [['種別', u > .55 ? '潜水艦' : '解析中', ''], ['距離', (Math.max(.1, jt(D / NM, .5, 0))).toFixed(2), 'NM'], ['針路', String(Math.round((jt(hd, 60, 1) + 720) % 360)).padStart(3, '0'), '度'], ['速力', Math.max(1, jt(kt, 7, 2)).toFixed(1), 'kt'], ['深度', String(Math.round(Math.max(20, jt(dp, 70, 3)))), 'm']];
      tx('目標運動解析', x, y1 - 2 * s, C.mu, 10); tx(u > 1.62 ? '完了' : '計算中', X1, y1 - 2 * s, u > 1.62 ? C.ye : C.mu, 10, 'right'); ln(x, y1 + 5 * s, X1, y1 + 5 * s); row.forEach(([n, v, q], i) => { const y = y1 + (i + 1) * HR; tx(n, x, y, C.mu, 11); const e = q ? wd(q, 10) + 4 * s : 0; if (q) tx(q, X1, y, C.mu, 10, 'right'); tx(v, X1 - e, y, i && set(i - 1) >= 1 || !i && u > .55 ? C.tx : 'rgba(230,233,229,.55)', 13, 'right', 500); if (i && set(i - 1) >= 1) beep(X, i + 1, 1500); });
      // 投下の位置：目標を両側から挟む
      const cx = (x + X1) / 2, cy = (y1 + 5.6 * HR + h - 12 * s) / 2, r = Math.min((X1 - x) * .42, (h - y1 - 5.6 * HR - 12 * s) * .42), v = sm(1.15, 1.6, u), nr = (K.M.nr || 0) / 57.2958; g.globalAlpha = v; sym(cx, cy, 'eu', C.en, 7.5, 1.8); const hx = u0.h + nr; ln(cx, cy, cx + Math.cos(hx) * 20 * s, cy + Math.sin(hx) * 20 * s, C.en, 1.4 * s); H9(H, u0).forEach(([a, n]) => { const b = a + nr, X9 = cx + Math.cos(b) * r, Y9 = cy + Math.sin(b) * r, e = sm(1.4, 1.95, u); g.setLineDash([4 * s, 3 * s]); ln(X9, Y9, mix(X9, cx, e * .86), mix(Y9, cy, e * .86), C.ac, 1.2 * s); g.setLineDash([]); sym(X9, Y9, 'fa', C.ac, 6.5); tx(nm(n), clamp(X9, x + 26 * s, X1 - 26 * s), Y9 + (Math.sin(b) > 0 ? 18 : -11) * s, C.ac, 9.5, 'center'); }); g.globalAlpha = 1;
      if (u > X.T - .13) { g.fillStyle = `rgba(0,0,0,${(u - X.T + .13) / .13})`; g.fillRect(0, 0, w, h); }
    };
  }
  const H9 = (H, u) => H.map((q, i) => [Math.atan2(q.gz - u.ez, q.gx - u.ex), i]);

  // ───────── 水中：短魚雷が、下から潜水艦へ寄っていく
  // 色でなく、音の跳ね返りの強さを描く（面が向いているほど、近いほど強い）。粒立ちと走査は sensor.js が掛ける
  let S3 = null; function sea3() {
    if (S3) return S3; const sc = new T.Scene(), c = new T.PerspectiveCamera(52, 1.7, .3, 900), U = { tN: { value: null }, uA: { value: 1 }, uK: { value: 1 } };
    const VS = 'attribute vec3 tg;varying vec3 vN,vW,vT;varying vec2 vUv;void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);vW=p.xyz;vN=mat3(modelMatrix)*normal;vT=mat3(modelMatrix)*tg;gl_Position=projectionMatrix*viewMatrix*p;}', FS = 'uniform sampler2D tN;uniform float uA,uK;varying vec3 vN,vW,vT;varying vec2 vUv;void main(){vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 V=cameraPosition-vW;float d=length(V);V/=d;vec3 M=N;float ao=1.;if(uA>.5&&vUv.x>1e-5){vec3 a=texture2D(tN,vUv).rgb;ao=a.z*a.z;vec2 q=a.xy*2.-1.;vec3 t=vT-N*dot(vT,N);t/=max(length(t),1e-4);M=normalize(N*sqrt(max(.05,1.-dot(q,q)))+t*q.x+cross(N,t)*q.y);}float r=max(dot(M,V),0.);gl_FragColor=vec4(vec3((.05+.62*r*r+.5*pow(r,14.))*uK*(.35+.65*ao)*exp(-d*.0075)),1.);}';
    const mt = u => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: u, vertexShader: VS, fragmentShader: FS }), sub = new T.Group(), body = new T.Mesh(new T.BufferGeometry(), mt(U)), screw = new T.Mesh(new T.BufferGeometry(), mt({ ...U, uA: { value: 0 } })); body.scale.setScalar(.01); screw.scale.setScalar(.01); sub.add(body, screw); sc.add(sub);
    // 短魚雷：胴、頭部の帯、尾部の舵と、二重反転の推進器
    const tor = () => { const o = new T.Group(), M = k => mt({ ...U, uA: { value: 0 }, uK: { value: k } }), lt = P => { const G = new T.LatheGeometry(P.map(([r, x]) => new T.Vector2(r, x)), 28); G.rotateZ(-Math.PI / 2); o.add(new T.Mesh(G, M(1.5))); }, bx = (a, b, d, x, y, z, rx) => { const m = new T.Mesh(new T.BoxGeometry(a, b, d), M(1.5)); m.position.set(x, y, z); m.rotation.x = rx; o.add(m); return m; }; lt([[.001, 1.3], [.07, 1.285], [.12, 1.25], [.15, 1.18], [.162, 1.05]]); lt([[.163, 1.05], [.163, .92]]); lt([[.162, .92], [.162, .2]]); lt([[.1645, .2], [.1645, .16]]); lt([[.162, .16], [.162, -.85], [.14, -1.02], [.1, -1.18], [.06, -1.28]]); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .785; bx(.2, .11, .012, -1.08, Math.cos(a) * .16, Math.sin(a) * .16, a); } const rg = new T.Mesh(new T.TorusGeometry(.19, .012, 8, 32), M(1.5)); rg.rotation.y = Math.PI / 2; rg.position.x = -1.14; o.add(rg); o.sc = [0, 1].map(j => { const p = new T.Group(); for (let i = 0; i < 6; i++) { const b = new T.Mesh(new T.BoxGeometry(.012, .11, .05), M(1.5)); b.position.set(0, .075, 0); b.rotation.y = j ? .6 : -.6; const q = new T.Group(); q.rotation.x = i / 6 * TAU; q.add(b); p.add(q); } p.position.x = -1.2 - j * .06; o.add(p); return p; }); sc.add(o); return o; }, tr = [tor(), tor()];
    // 泡と、漂う粒。どちらも丸い点
    const pts = (n, col) => { const G = new T.BufferGeometry(), A = new Float32Array(n * 3), B = new Float32Array(n * 2); G.setAttribute('position', new T.BufferAttribute(A, 3)); G.setAttribute('b', new T.BufferAttribute(B, 2)); const m = new T.Points(G, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uCol: { value: new T.Vector3(...col) }, uS: { value: 1 } }, vertexShader: 'attribute vec2 b;varying float a;uniform float uS;void main(){vec4 p=modelViewMatrix*vec4(position,1.);float d=-p.z;a=b.y*exp(-d*d*.0002);gl_PointSize=min(90.,b.x*uS/max(d,.2));gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 uCol;varying float a;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(uCol*a*(.35+.65*r)*(1.-r*r*r),1.);}' })); m.frustumCulled = false; sc.add(m); return { A, B, G, m, n, i: 0 }; }, bub = pts(620, [.5, .5, .5]), dust = pts(420, [.12, .12, .12]); for (let i = 0; i < dust.n; i++) { for (let j = 0; j < 3; j++) dust.A[i * 3 + j] = (Math.random() - .5) * 60; dust.B[i * 2] = .025 + Math.random() * .05; dust.B[i * 2 + 1] = .4 + Math.random() * .6; }
    return S3 = { s: sc, c, U, sub, body, screw, tr, bub, dust, v: [] };
  }
  let subG = null; const want = () => subG ||= W.hqGeo('c-sub', 'g').then(async q => { const p = await W.hqGeo('c-sub', 'trot'), o = sea3(), x = await W.hq('c-sub', {}); o.body.geometry = q.g; o.screw.geometry = p.g; o.screw.position.set(...(x.trot || [-36, 0, 0])); o.U.tN.value = q.n; want.ok = 1; }).catch(e => { console.warn(e); subG = null; });
  const V1 = new T.Vector3(), V2 = new T.Vector3(), V3 = new T.Vector3();
  // d：魚雷から目標までの残り（m）。0 で命中
  function deep(X, d, dt) {
    const o = sea3(), { s: sc, c } = o, t = X.t; c.aspect = VW() / VH(); c.fov = VW() < VH() ? 66 : 50; const r = Math.max(2.5, d * .5), yaw = -.12 * t; o.sub.position.set(0, 0, 0); o.sub.rotation.set(.1 + .05 * Math.sin(t), yaw, .05); o.screw.rotation.x = t * 9;
    const dir = V1.set(-.36, -.44, .82).normalize(), tg = V2.set(6, -1.2, 3.2), k = 1.65; o.tr.forEach((m, i) => { const q = r + i * 9, w9 = 5.4 * i; m.position.set(tg.x + dir.x * q + w9 * .9, tg.y + dir.y * q + Math.sin(t * 5 + i * 2) * .12 + w9 * .16, tg.z + dir.z * q + w9 * .4); m.scale.setScalar(k); m.quaternion.setFromUnitVectors(V3.set(1, 0, 0), dir.clone().negate()); m.sc[0].rotation.x = t * 40; m.sc[1].rotation.x = -t * 40; for (let j = 0; j < 9; j++) if (Math.random() < dt * 60) { const b = o.bub, n = b.i = (b.i + 1) % b.n, e = 2.1 + Math.random() * 3.2; o.v[n] = [(Math.random() - .5) * .8, .5 + Math.random() * .9, (Math.random() - .5) * .8, 1]; b.A[n * 3] = m.position.x + dir.x * e + (Math.random() - .5) * .3; b.A[n * 3 + 1] = m.position.y + dir.y * e + (Math.random() - .5) * .3; b.A[n * 3 + 2] = m.position.z + dir.z * e + (Math.random() - .5) * .3; b.B[n * 2] = .018 + Math.random() ** 3 * .13; b.B[n * 2 + 1] = 1; } });
    const b = o.bub; for (let n = 0; n < b.n; n++) { const v = o.v[n]; if (!v) continue; v[3] -= dt * .42; if (v[3] <= 0) { b.B[n * 2 + 1] = 0; continue; } b.A[n * 3] += v[0] * dt; b.A[n * 3 + 1] += v[1] * dt; b.A[n * 3 + 2] += v[2] * dt; b.B[n * 2 + 1] = v[3]; b.B[n * 2] += dt * .06; } b.G.attributes.position.needsUpdate = b.G.attributes.b.needsUpdate = true;
    // 視点：はじめは頭部の斜め前、すぐ後ろへ回って、上の潜水艦を見上げる
    const m = o.tr[0].position, e = sm(0, .95, t), a = mix(-.9, 2.72, e), D = mix(5.2, 9.2, e), sx = -dir.z, sz = dir.x, l = hyp(sx, sz); c.position.set(m.x - dir.x * Math.cos(a) * D + sx / l * Math.sin(a) * D * .7, m.y - dir.y * Math.cos(a) * D * .55 + mix(.3, -1.9, e), m.z - dir.z * Math.cos(a) * D + sz / l * Math.sin(a) * D * .7); V3.copy(m).lerp(tg, mix(.02, clamp(26 / (r + 26), .12, .7), e)); V3.y += mix(0, 1.4, e); c.lookAt(V3); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const px = VH() * Math.min(devicePixelRatio || 1, 2) * .9; o.bub.m.material.uniforms.uS.value = o.dust.m.material.uniforms.uS.value = px; const u = o.dust; for (let i = 0; i < u.n; i++) for (let j = 0; j < 3; j++) { const p0 = [c.position.x, c.position.y, c.position.z][j], q = u.A[i * 3 + j] - p0; if (q > 30) u.A[i * 3 + j] -= 60; else if (q < -30) u.A[i * 3 + j] += 60; } u.G.attributes.position.needsUpdate = true;
    return o;
  }

  // 戦果：命中や撃墜の数と、目標の状態。カットの間は左下、計器の間は照準の上に出す
  let res = null; const result = (o, t) => { if (t) res = { ...o, t, u: 0 }; else if (res) Object.assign(res, o); };
  function tally(X, dt) {
    if (X && X.o2) return; res.t -= dt; res.u += dt; if (res.t <= 0) { res = null; return; } const a = Math.min(1, res.u * 7, res.t * 3), n = String(res.a), z = 30, W1 = wd(n, z, 500), W2 = res.b != null ? wd('/' + res.b, 16) : 0, L = Math.max(W1 + W2, wd(res.l, 10)) + 15 * s, R = Math.max(wd(res.n, 11.5), wd(res.r, 17, 500) + (res.m ? wd(res.m, 11) + 11 * s : 0)), x = X ? X0 : (w - L - R) / 2, y = X ? h * (1 - .095) - 17 * s : h * (land ? .315 : .29);
    g.globalAlpha = a; const G = g.createLinearGradient(x - 14 * s, 0, x + L + R + 40 * s, 0); G.addColorStop(0, X ? 'rgba(4,8,10,.72)' : 'rgba(4,8,10,0)'); G.addColorStop(.12, 'rgba(4,8,10,.72)'); G.addColorStop(.7, 'rgba(4,8,10,.6)'); G.addColorStop(1, 'rgba(4,8,10,0)'); g.fillStyle = G; g.fillRect(x - 14 * s, y - 35 * s, L + R + 54 * s, 46 * s); ln(x, y - 35 * s, x + (L + R) * sm(0, .35, res.u), y - 35 * s, 'rgba(169,211,220,.7)', 1);
    tx(n, x, y - 8 * s, C.tx, z, 'left', 500); if (W2) tx('/' + res.b, x + W1 + 1.5 * s, y - 8 * s, C.mu, 16); tx(res.l, x + 1 * s, y + 6 * s, C.mu, 10); tx(res.n, x + L, y - 17 * s, C.mu, 11.5); tx(res.r, x + L, y + 4 * s, res.ok ? '#fff' : C.ye, 17, 'left', 500); if (res.m) tx(res.m, x + L + wd(res.r, 17, 500) + 11 * s, y + 4 * s, C.en, 11); g.globalAlpha = 1;
  }

  // ───────── センサーの映像に載る字と印。白だけで描き、黒で縁を取る（雑音と走査線は、映像と一緒に sensor.js が掛ける）
  const ot = (t, x, y, z, al = 'left', b = 600, a = 1) => { g.globalAlpha = a; g.font = F(z * s, b); g.textAlign = al; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 2 * s; g.strokeText(t, x, y); g.fillStyle = '#fff'; g.fillText(t, x, y); g.globalAlpha = 1; };
  const ol = (P, lw = 1.3, a = 1) => { g.globalAlpha = a; for (const [c, k] of [['rgba(0,0,0,.6)', lw + 1.7], ['#fff', lw]]) { g.strokeStyle = c; g.lineWidth = k * s; g.beginPath(); for (const q of P) q.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); } g.globalAlpha = 1; };
  const VP = new T.Vector3(); const pj = (x, y, z) => { VP.set(x, y, z).project(W.cam); return VP.z > 1 ? null : [(VP.x * .5 + .5) * w, (.5 - VP.y * .5) * h]; };
  // 追尾の枠：四隅の括弧。r は半分の幅
  const gate = (x, y, r, q = r * .7, k = .42, lw = 1.5) => { const L = []; for (const a of [-1, 1]) for (const b of [-1, 1]) L.push([[x + a * r, y + b * q * (1 - k)], [x + a * r, y + b * q], [x + a * r * (1 - k * .8), y + b * q]]); ol(L, lw); };
  function osd(X, q) {
    const c = X.cap || {}, cam = W.cam, e = cam.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10], az = deg(Math.atan2(fz, fx)), el = Math.asin(clamp(fy, -1, 1)) * 57.2958, fv = cam.fov, cx = w / 2, cy = h / 2, y0 = Y0 + 11 * s, y1 = h - Y1, big = land ? 13 : 13.5, sm1 = 10.5, tk = q.tk && q.tk();
    // 信号が切れた時は、受ける側の表示だけが残る
    if (q.lost) { if (q.lost(X.t)) { const a = '映像　断'; g.font = F(17 * s, 600); const W9 = g.measureText(a).width; g.fillStyle = '#000'; g.fillRect(cx - W9 / 2 - 16 * s, cy - 19 * s, W9 + 32 * s, 34 * s); ot(a, cx, cy + 4.5 * s, 17, 'center', 600); } return; }
    // 上の段：どのセンサーか、画角、時刻
    ot(q.n, X0, y0 + 2 * s, big); ot(`${q.k === 'snr' ? 'ACT' : q.bh ? 'BHOT' : 'WHOT'}　${q.k === 'snr' ? '' : `FOV ${fv.toFixed(1)}`}`, X0, y0 + 17 * s, sm1, 'left', 500); ot(clk(K.B.t), X1, y0 + 2 * s, big, 'right'); if (q.t2) ot(q.t2, X1, y0 + 17 * s, sm1, 'right', 500);
    // 方位の目盛り。1 度あたりの幅は、映像の画角に合わせる
    if (q.k === 'ir') {
      const hw = (land ? 92 : 62) * s, hf = Math.atan(Math.tan(fv / 114.6) * w / h) * 114.6, st = [1, 2, 5, 10, 20].find(v => v / hf * w > 15 * s) || 20, k = w / hf, L = [], y = y0 + 3 * s; for (let a = Math.ceil((az - hw / k) / st) * st; a <= az + hw / k; a += st) { const x = cx + (a - az) * k, B9 = Math.round(a / st) % 5 === 0; L.push([[x, y], [x, y + (B9 ? 6 : 3.5) * s]]); } ol(L, 1.1, .9); ol([[[cx - 3.5 * s, y + 13 * s], [cx, y + 8.5 * s], [cx + 3.5 * s, y + 13 * s]]], 1.2); ot(d3(Math.atan2(fz, fx)), cx, y - 3.5 * s, 12, 'center');
      // 俯仰の目盛り
      const H9 = (land ? 58 : 78) * s, x = X0 + 5 * s, V = []; for (let a = -90; a <= 90; a += 15) V.push([[x, cy - a / 90 * H9], [x + (a % 45 ? 4 : 7) * s, cy - a / 90 * H9]]); ol(V, 1.1, .85); const yy = cy - clamp(el, -90, 90) / 90 * H9; ol([[[x + 15 * s, yy - 3.5 * s], [x + 10 * s, yy], [x + 15 * s, yy + 3.5 * s]]], 1.2); ot(`${el < 0 ? '−' : '+'}${Math.abs(el).toFixed(0).padStart(2, '0')}`, x + 18 * s, yy + 3.8 * s, 10.5);
    }
    // 照準：x 十字（中を抜く）、c 画面の四隅だけ
    if (q.rt === 'x') { const a = 13 * s, b = (land ? 74 : 62) * s, b2 = 52 * s; ol([[[cx - b, cy], [cx - a, cy]], [[cx + a, cy], [cx + b, cy]], [[cx, cy - b2], [cx, cy - a]], [[cx, cy + a], [cx, cy + b2]], [[cx - b, cy - 5 * s], [cx - b, cy + 5 * s]], [[cx + b, cy - 5 * s], [cx + b, cy + 5 * s]]], 1.4); } else if (q.rt === 'c') { gate(cx, cy, w * .5 - X0 - (land ? 74 : 28) * s, h * .5 - (land ? 58 : 150) * s, .1, 1.2); ol([[[cx - 6 * s, cy], [cx + 6 * s, cy]], [[cx, cy - 6 * s], [cx, cy + 6 * s]]], 1.1, .8); }
    // 目標の枠：捕まえるまでは大きく、縮んで止まる
    if (tk) { const p = pj(tk.x, tk.y, tk.z); if (p) { const D = hyp(tk.x - cam.position.x, tk.y - cam.position.y, tk.z - cam.position.z), px = h / 2 / Math.tan(fv / 114.6) / Math.max(1, D), u = sm(0, .32, X.t - (q.t0 || 0)), r = Math.max(13 * s, tk.r * px) * mix(2.6, 1, u), x = clamp(p[0], X0, X1), y = clamp(p[1], y0 + 24 * s, y1 - 24 * s); if (r < w * .47) { gate(x, y, r, Math.max(11 * s, r * (tk.f || .55)), .42, u < 1 ? 1.1 : 1.6); if (tk.l) ot(tk.l, x + r + 5 * s, y - Math.max(11 * s, r * (tk.f || .55)) + 8 * s, 10.5); if (u >= 1 && tk.d) ot(`${(tk.d / NM).toFixed(2)} NM`, x + r + 5 * s, y - Math.max(11 * s, r * (tk.f || .55)) + 21 * s, 10.5, 'left', 400); } } }
    // 下の段：左に艦と兵装、右に秒読み。結果が出たら、左は命中の数に替わる
    if (res) { const r1 = String(res.a) + (res.b != null ? '/' + res.b : ''); ot(`${res.l}　${r1}`, X0, y1 - 17 * s, 21, 'left', 600); ot(`${res.n}　${res.r}${res.m ? '　' + res.m : ''}`, X0, y1, 12.5); } else { const n = c.a || ''; if (c.b) { ot(n, X0, y1 - 15 * s, 13); ot(c.b, X0, y1, 11, 'left', 500); } else if (n) ot(n, X0, y1, 13); }
    const r = c.r && c.r(); if (r) { const m = /^(\D+?)\s*([\d.]+)\s*(\D*)$/.exec(r); if (m) { ot(m[3], X1, y1, 11, 'right', 500); const a = m[3] ? wd(m[3], 11) + 4 * s : 0; ot(m[2], X1 - a, y1, 25, 'right', 600); ot(m[1], X1, y1 - 23 * s, 11, 'right', 500); } else ot(r, X1, y1, 13, 'right'); }
  }

  // ───────── 毎フレーム：いまのカットの絵
  let cg = null, Y0 = 0, Y1 = 0;
  function frame(X, W1, H1, dt = 0) {
    cv ||= document.getElementById('spv'); w = W1; h = H1; land = w > h; s = land ? Math.min(w / 675, h / 390, 1.9) : Math.min(w / 390, h / 640, 1.9); const cs = getComputedStyle(document.documentElement), px = n => parseFloat(cs.getPropertyValue(n)) || 0; X0 = 18 * s + px('--sl'); X1 = w - 18 * s - px('--sr'); Y0 = 10 * s + px('--st'); Y1 = 14 * s + px('--sb');
    const q = X && (X.o2 ? X.sp ||= { k: X.con ? 'con' : 'crt', hz: 12 } : X.sn), go = q && !(X.t < X.dk); if (go && X.o2) q.on = clamp((X.t - (X.dk || 0)) / .24, 0, 1);
    Sensor.set(go ? q : null, w, h, dt, c => { g = c; c.textBaseline = 'alphabetic'; c.lineJoin = 'miter'; c.setLineDash([]); if (X.o2) { c.fillStyle = C.bg; c.fillRect(0, 0, w, h); W.cam.updateMatrixWorld(); X.o2(X.t, X); } else { W.cam.updateMatrixWorld(); osd(X, q); } });
    if (res && X) { res.t -= dt; res.u += dt; if (res.t <= 0) res = null; }
    const on = !X && (fl > .01 || !!res); if (cv.hidden === on) cv.hidden = !on; if (!on) { fl = 0; return; }
    const r = Math.min(devicePixelRatio || 1, S.gq ? 2 : 1.5), a = Math.round(w * r), b = Math.round(h * r); if (cv.width !== a) cv.width = a; if (cv.height !== b) cv.height = b; g = cg ||= cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); g.textBaseline = 'alphabetic'; g.lineJoin = 'miter'; g.globalAlpha = 1; g.setLineDash([]);
    if (res) tally(null, dt); if (fl > .01) { g.fillStyle = `rgba(255,250,238,${Math.min(.92, fl)})`; g.fillRect(0, 0, w, h); fl *= Math.exp(-Math.max(dt, .016) * 11); if (fl < .02) fl = 0; }
  }
  return { tot, aaw, hat, deep, want, frame, clk, result, get busy() { return !!res; }, flash: v => { if (Sensor.on) Sensor.burn(v * 1.5); else fl = Math.max(fl, v); }, reset() { fl = 0; res = null; Sensor.set(null, 1, 1, 9); if (cv) cv.hidden = true; }, sea3 };
})();
