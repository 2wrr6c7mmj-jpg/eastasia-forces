// 設計室：艦内の部屋と隔壁。位置は、全長に対する割合（‰、艦首が +）で持つので、船体を伸ばしても並びが残る
const YIn = (() => {
  const { clamp } = W, PM = 1000;
  // 種類：[名前, 説明, 色, 足した時の長さ, 初めに置く層（0 水面より下、1 上）]
  const ROOM = {
    eng: ['機関室', '長いほど速力が出る。2 つに分けると、片方に当たっても走れる', '#a4584a', 120, 0], gen: ['発電機室', '電力を作る。電磁砲やレーザーには、多く要る', '#3c8d84', 60, 0], mag: ['弾薬庫', '砲と発射筒に弾を送る。離れるほど装填が遅い。当たると誘爆する', '#b3852e', 90, 0], fuel: ['燃料', '全速で走れる時間が延びる。当たると燃えやすい', '#5a529a', 70, 0],
    cic: ['戦闘指揮所', '狙いと迎撃を指示する。当たると、直るまで狙いが遅くなる', '#5c8f58', 70, 1], dc: ['応急指揮所', '火災・浸水・故障が早く直る', '#3b7da0', 50, 1], crew: ['居住区', '乗員が増えて、装填と修理が速くなる', '#66727a', 110, 1]
  };
  // 使える範囲。艦首と艦尾の細い所には置けない
  const X0 = -455, X1 = 415, STEP = 5, snap = v => Math.round(v / STEP) * STEP;
  const E0 = 265, G0 = 105, M0 = 215, F0 = 150, C0 = 330; // おまかせの時の、長さの合計（これを 1 とする）

  // ───────── おまかせ：砲と発射筒の下に弾薬庫、真ん中に機関室
  function auto(R, dim, ITEM) {
    const L = dim.L, g = R.p.map(p => [p, ITEM[p[0]]]).filter(([, i]) => i && (i.c === 'gun' && !i.r || i.cell)), at = s => { const l = g.filter(([p]) => p[1] * s > L * .1).map(([p]) => p[1] / L * PM); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null; }, f = snap(clamp(at(1) ?? 260, 215, 320)), a = snap(clamp(at(-1) ?? -290, -345, -235)), r = [];
    const put = (k, x0, x1, l) => { if (x1 - x0 >= 25) r.push([k, snap(x0), snap(x1), l]); };
    put('mag', f - 60, f + 60, 0); put('mag', a - 48, a + 47, 0); const e0 = a + 47, e1 = f - 60, w = e1 - e0, u = v => e0 + w * v; put('eng', u(.02), u(.02) + 130, 0); put('gen', u(.02) + 135, u(.02) + 190, 0); put('eng', u(.02) + 195, u(.02) + 330, 0); put('gen', u(.02) + 335, u(.02) + 385, 0); put('fuel', Math.min(u(.02) + 390, e1 - 60), e1 - 5, 0); put('fuel', X0 + 5, Math.max(a - 53, X0 + 60), 0);
    put('crew', -400, -265, 1); put('dc', -180, -120, 1); put('cic', 20, 105, 1); put('crew', 130, 325, 1); const cl = r.filter(q => !q[3]).sort((p, q) => p[1] - q[1]); for (let i = 1; i < cl.length; i++) if (cl[i][1] < cl[i - 1][2]) cl[i][1] = cl[i - 1][2]; const ok = r.filter(q => q[2] - q[1] >= 25), b = [...new Set(ok.filter(q => !q[3]).flatMap(q => [q[1], q[2]]))].sort((p, q) => p - q), h = []; for (const x of b) if (!h.length || x - h.at(-1) >= 45) h.push(x); const nr = x => h.reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a, h[0]); ok.filter(q => q[3]).sort((p, q) => p[1] - q[1]).forEach((q, i, A) => { const lo = i ? A[i - 1][2] : X0, a = Math.max(lo, nr(q[1])), b = nr(q[2]); if (b - a >= 40) { q[1] = a; q[2] = b; } else if (q[1] < lo) q[1] = lo; }); return { r: ok, h };
  }
  const get = (R, dim, ITEM) => R.i && Array.isArray(R.i.r) ? R.i : auto(R, dim, ITEM), sum = (I, k) => I.r.reduce((s, q) => s + (q[0] === k ? q[2] - q[1] : 0), 0);

  // ───────── 効き目
  function stat(R, dim, ITEM, power = 1) {
    const I = get(R, dim, ITEM), L = dim.L, own = !!(R.i && R.i.r), er = own ? sum(I, 'eng') / E0 : 1, gr = own ? sum(I, 'gen') / G0 : 1, mr = own ? sum(I, 'mag') / M0 : 1, fr = own ? sum(I, 'fuel') / F0 : 1, cr = own ? sum(I, 'crew') / C0 : 1, mags = I.r.filter(q => q[0] === 'mag');
    // 砲と発射筒ごとの、弾薬庫までの遠さ → 装填の間隔の倍率
    const mg = R.p.map(p => { const it = ITEM[p[0]]; if (!it || !(it.c === 'gun' && !it.r || it.cell)) return 1; if (!own) return 1; const x = p[1] / L * PM, d = Math.min(900, ...mags.map(q => Math.max(q[1] - x, x - q[2], 0))); return +(d <= 0 ? .94 : 1 + clamp((d - 15) * .0021, 0, .75)).toFixed(3); });
    const cut = [X0, ...I.h, X1].sort((a, b) => a - b), gs = cut.slice(1).map((x, i) => x - cut[i]), gap = gs.reduce((s, v) => s + v * v, 0) / Math.max(1, gs.reduce((s, v) => s + v, 0)), n = I.r.filter(q => q[0] === 'eng').length;
    return { I, own, r0: k => sum(I, k), er, gr, mr, fr, cr, mg, gap, bh: clamp(gap / 130, .55, 1.9), nb: I.h.length, n, cic: I.r.some(q => q[0] === 'cic'), dc: Math.min(2, I.r.filter(q => q[0] === 'dc').length), own: own ? 1 : 0, fuel: Math.round(clamp(600 * fr / Math.max(.5, Math.sqrt(power) * Math.max(.4, er)), 20, 2400)), wt: own ? (I.h.length - 8) * .0035 : 0 };
  }
  const gapAt = (I, l) => { const x = clamp(l * PM, X0, X1), c = [X0, ...I.h, X1].sort((a, b) => a - b); for (let i = 1; i < c.length; i++) if (x <= c[i] && c[i] > c[i - 1]) return c[i] - c[i - 1]; return 130; };
  // 応急指揮所と居住区で、直る速さが変わる
  const fix = o => clamp((.62 + .38 * Math.min(1, o.dc) + (o.dc > 1 ? .12 : 0)) * Math.pow(clamp(o.cr, .3, 2), .25), .45, 1.5);
  // 当たった所の部屋。l は全長に対する位置（-.5〜.5）。船体の下の層を先に見る
  function at(I, l, up) { const x = l * PM, f = v => I.r.find(q => q[3] === v && x >= q[1] && x <= q[2]); return (up ? f(1) || f(0) : f(0) || f(1)) || null; }
  // 並べ替えた時に、同じ層の隣と重ならない範囲
  function room(I, i) { const q = I.r[i], s = I.r.filter((r, j) => j !== i && r[3] === q[3]), lo = Math.max(X0, ...s.filter(r => r[2] <= q[1] + 2).map(r => r[2])), hi = Math.min(X1, ...s.filter(r => r[1] >= q[2] - 2).map(r => r[1])); return [lo, hi]; }
  // 空いている所を探す
  function gapFor(I, len, lv, x) { const s = I.r.filter(r => r[3] === lv).sort((a, b) => a[1] - b[1]), G = []; let e = X0; for (const r of [...s, [0, X1, X1]]) { if (r[1] - e >= 25) G.push([e, r[1]]); e = Math.max(e, r[2]); } return G.map(([a, b]) => { const l = Math.min(len, b - a), c = clamp(x - l / 2, a, b - l); return [snap(c), snap(c + l), Math.abs(c + l / 2 - x) + (l < len ? 400 : 0)]; }).sort((a, b) => a[2] - b[2])[0] || null; }
  // 引いて動かす：同じ層では隣と入れ替わり、違う層では空いている所へ入る
  function slide(I, i, c, lv, len) {
    const q = I.r[i]; if (lv !== q[3]) { const f = gapFor({ r: I.r.filter(r => r !== q) }, len, lv, c); if (f && f[2] < 160 + (f[1] - f[0] < len ? 400 : 0)) { q[1] = f[0]; q[2] = f[1]; q[3] = lv; } else return; } const w = q[2] - q[1], mid = r => (r[1] + r[2]) / 2;
    for (let n = 0; n < 12; n++) {
      const s = I.r.filter(r => r[3] === q[3]).sort((a, b) => a[1] - b[1]), k = s.indexOf(q), a = s[k - 1], b = s[k + 1], sw = (l, r) => { const x0 = l[1], x1 = r[2], ll = l[2] - l[1], lr = r[2] - r[1], g0 = l[2], g1 = r[1], h = I.h.findIndex(v => v >= g0 - 2 && v <= g1 + 2); r[1] = x0; r[2] = x0 + lr; l[2] = x1; l[1] = x1 - ll; if (h >= 0 && q[3] === 0) I.h[h] = snap((r[2] + l[1]) / 2); };
      if (a && c < mid(a)) sw(a, q); else if (b && c > mid(b)) sw(q, b); else break;
    }
    const [lo, hi] = room(I, i), x = snap(clamp(c - w / 2, lo, Math.max(lo, hi - w))); q[1] = x; q[2] = x + w;
  }
  return { slide, fix, gapAt, ROOM, X0, X1, STEP, PM, snap, auto, get, sum, stat, at, room, gapFor };
})();
// 設計室：装甲。艦の長さを 24 に分け、舷側と甲板の厚さを場所ごとに持つ。艦橋と砲塔は 1 つずつ
const YArm = (() => {
  const { clamp } = W, N = 24, TH = [0, 25, 50, 100, 150, 200, 300], COL = ['#0b1418', '#24577a', '#23888c', '#5f9440', '#b98a28', '#d8742c', '#b8392c'], Z = '0'.repeat(N);
  const of = R => R.ar && typeof R.ar.s === 'string' && R.ar.s.length === N && typeof R.ar.d === 'string' && R.ar.d.length === N ? R.ar : null, own = R => R.ar = of(R) || { s: Z, d: Z, b: 0, t: 0 }, th = c => TH[+c] || 0;
  const seg = l => clamp(Math.floor((l + .5) * N), 0, N - 1), put = (s, i, j, v) => { const a = Math.min(i, j), b = Math.max(i, j); return s.slice(0, a) + String(v).repeat(b - a + 1) + s.slice(b + 1); }, cut = t => 1 / (1 + t / 130);
  // 重さ（t）と、上下の釣り合いへの効き（t·m、船底から）。half は x の所の幅の半分
  function stat(R, dim, half, guns) {
    const A = of(R), o = { w: 0, my: 0, cov: 0, on: 0 }; if (!A) return o; o.on = 1; const l = dim.L / N, h = dim.F + 1.8, q = 7.85e-3; let c = 0;
    for (let i = 0; i < N; i++) { const x = ((i + .5) / N - .5) * dim.L, b = Math.max(1, half(x)), s = th(A.s[i]), d = th(A.d[i]), ws = s * l * h * 2 * q, wd = d * l * b * 2 * .82 * q; o.w += ws + wd; o.my += ws * (dim.T + dim.F * .5 - .9) + wd * (dim.T + dim.F - .6); if (s >= 50) c++; }
    const k = Math.pow(dim.L / 165, 1.5), wb = th(A.b) * 380 * k * q, wt = th(A.t) * q * 62 * guns.reduce((s, p) => s + Math.pow(p, .9), 0); o.w += wb + wt; o.my += wb * (dim.T + dim.F + 11) + wt * (dim.T + dim.F + 3); o.cov = c / N; return o;
  }
  // 当たった所の厚さ → 被害の倍率。魚雷と機雷は水面の下なので、装甲では止まらない
  function hit(R, l, kd) { const A = of(R); if (!A || kd === 'to') return 1; const i = seg(l); return cut(th((Math.random() < (kd === 'ms' ? .7 : .55) ? A.s : A.d)[i])); }
  // 部屋の横の、被害の倍率（舷側と甲板の平均）
  function room(R, I, k) { const A = of(R); if (!A) return 1; let s = 0, n = 0; for (const q of I.r) { if (q[0] !== k) continue; for (let i = seg(q[1] / 1000 + 1e-4); i <= seg(q[2] / 1000 - 1e-4); i++) { s += .6 * cut(th(A.s[i])) + .4 * cut(th(A.d[i])); n++; } } return n ? s / n : 1; }
  // 弾薬庫と機関室を囲む。重さの余り（t）に収まる、いちばん厚い組み合わせ
  function guard(R, I, dim, half, guns, left) { const A = own(R), T = [[5, 3], [4, 3], [4, 2], [3, 2], [2, 1], [1, 1]]; for (const [m, e] of T) { let s = Z, d = Z; for (const [k, v] of [['eng', e], ['gen', e], ['mag', m]]) for (const q of I.r) if (q[0] === k) { const a = seg(q[1] / 1000 + 1e-4), b = seg(q[2] / 1000 - 1e-4); for (let i = a; i <= b; i++) { if (+s[i] < v) s = put(s, i, i, v); if (+d[i] < v - 1) d = put(d, i, i, Math.max(0, v - 1)); } } R.ar = { ...A, s, d }; if (stat(R, dim, half, guns).w <= left) return T.length; } R.ar = A; return 0; }
  return { N, TH, COL, Z, of, own, th, seg, put, cut, stat, hit, room, guard };
})();
