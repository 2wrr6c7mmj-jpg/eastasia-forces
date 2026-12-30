// 設計室で、寸法から作る物。船体と部品の寸法を 1 つの鍵（文字列）に書き、形・重さ・費用・強さをここで出す
const YForm = (() => {
  const { clamp } = W, pw = Math.pow, NUM = ['', '単装', '連装', '三連装', '四連装', '五連装', '六連装', '七連装', '八連装', '九連装', '十連装', '十一連装', '十二連装'], calN = c => c >= 240 ? `${Math.round(c / 10)} cm` : `${c} mm`;

  // ───────── 足りない形
  // 階：前の面と、左右の壁の傾きを別々に決める
  Parts.GF.deckh = (b, { l, w, h, fk, rk, win }) => {
    const x = l / 2, z = w / 2, tn = d => Math.tan(d / 57.3), X1 = Math.max(-x * .2, x - tn(fk) * h), X0 = -x + tn(Math.min(rk, 12)) * h, Z = Math.max(z * .25, z - tn(rk) * h), side = y => z - (z - Z) * y / h, fore = y => x - (x - X1) * y / h;
    b.fr(-x, x, -z, z, 0, X0, X1, -Z, Z, h, 1); b.box(X0 - .12, X1 + .12, h, h + .14, -Z - .12, Z + .12, 2); const t = .05, H = 1; for (const s of [-1, 1]) { b.bar([X0, h + H, s * Z], [X1, h + H, s * Z], t, 2); for (let i = 0, n = Math.max(1, Math.round((X1 - X0) / 3)); i <= n; i++) b.bar([X0 + (X1 - X0) * i / n, h, s * Z], [X0 + (X1 - X0) * i / n, h + H, s * Z], t, 2); } for (const e of [X0, X1]) b.bar([e, h + H, -Z], [e, h + H, Z], t, 2);
    const fl = Math.max(1, Math.floor(h / 2.6)); for (let f = 0; f < fl; f++) { const y = f * 2.7, n = Math.max(1, Math.floor(l / 6)); for (let i = 0; i < n; i++) { const u = -x + (i + .5) * l / n; if (u > fore(y + 2) - 1) continue; for (const s of [-1, 1]) if ((i + f) % 3 === 0) b.box(u - .42, u + .42, y + .2, y + 2.1, s * side(y + 1.1) - .1, s * side(y + 1.1) + .1, 2); else if (win) b.box(u - 1.9, u + 1.9, y + 1.1, y + 1.85, s * side(y + 1.5) - .09, s * side(y + 1.5) + .09, 3); } if (win && h - y > 2) { const q = fore(y + 1.5); b.box(q - .1, q + .1, y + 1.1, y + 1.85, -side(y + 1.5) * .86, side(y + 1.5) * .86, 3); } }
  };
  // 艦橋：階数と幅で決まる塔に、選んだレーダーを付ける
  Parts.GF.brgt = (b, { fl, w, sty, rd }) => {
    Parts.GF.pagoda(b, { fl, w, sty }); const H = 2.7, l = w * .9, y = H * Math.max(1, fl - 1); if (rd >= 2) { const s = clamp(w * (rd > 2 ? .2 : .155), .9, 3.2), q = sty ? .4 : .47, yy = sty ? H * Math.max(1.2, fl * .62) : Math.max(s + .3, y - s * .9); for (const [a, c, r] of [[l * q, w * q, .785], [l * q, -w * q, -.785], [-l * q, w * q, 2.356], [-l * q, -w * q, -2.356]]) b.at(a, yy, c, { ry: -r }, b => { b.fr(-.7, .35, -s * 1.08, s * 1.08, -s, -.7, .2, -s, s, s, 1); b.box(.18, .34, -s * .84, s * .84, -s * .84, s * .84, 5); }); }
    if (rd === 1) b.at(-l * .2, y + H * 1.2 + (sty ? 1.6 : 0), 0, {}, b => { b.drum(0, 0, 0, 1.4, .34, .3, 2, 10); b.box(-.24, .24, 1.4, 1.4 + w * .13, -w * .2, w * .2, 5); b.box(-.5, -.24, 1.5, 1.8, -w * .16, w * .16, 2); });
  };
  Parts.GF.vlsn = (b, { nx, nz }) => { const a = nx * .62, w = nz * .62; b.box(-a - .7, a + .7, 0, .9, -w - .7, w + .7, 1); b.box(-a - .3, a + .3, .9, 1, -w - .3, w + .3, 7); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.box(-a + i * 1.24 + .1, -a + i * 1.24 + 1.14, .98, 1.12, -w + j * 1.24 + .1, -w + j * 1.24 + 1.14, 2); };
  const D0 = (t, n, k, dq) => { Parts.D[t] = { t, n, cat: '構造', k, tier: 0, m: 1, bk: 0, dq }; }; D0('x:deckh', '階', 'armor', { l: 20, w: 12, h: 2.8, fk: 14, rk: 6, win: 0 }); D0('x:brgt', '艦橋', 'armor', { fl: 6, w: 10, sty: 0, rd: 1 }); D0('x:vlsn', '発射筒', 'msl', { nx: 4, nz: 4 });

  // ───────── 部品の種類。P は、数なら [記号, 名前, 最小, 最大, 刻み, 単位, 初め]、選ぶ物なら [記号, 名前, [言葉…], 初め]
  const vol = q => q.l * q.w * q.h, KIND = {
    house: { n: '階', t: 'x:deckh', P: [['l', '長さ', 3, 110, 1, 'm', 20], ['w', '幅', 3, 44, .5, 'm', 12], ['h', '高さ', 2.2, 14, .2, 'm', 2.8], ['fk', '前の傾き', 0, 60, 1, '度', 14], ['rk', '左右の傾き', 0, 30, 1, '度', 6], ['win', '窓', ['なし', 'あり'], 0]], f: q => ({ n: `階　${q.l} × ${q.w} m`, d: '上に砲や艦橋を置ける。何段でも重ねられる', c: 'str', hou: 1, ct: 2 + vol(q) * .0104 }) },
    brg: { n: '艦橋', t: 'x:brgt', P: [['fl', '階数', 1, 40, 1, '階', 6], ['w', '幅', 5, 26, .5, 'm', 10], ['sty', '形', ['一体', '積み重ね'], 0], ['rd', 'レーダー', ['なし', '三次元', '四面', '大型四面'], 1]], f: q => ({ n: `艦橋　${q.fl} 階`, d: '高いほど遠くまで見える。重心は上がる', c: 'b', kd: 'b', hou: 1, rad: [.5, 1.5, 2.6, 3.7][q.rd] + Math.min(.8, q.fl * .03), pw: [0, .5, 1.8, 3.4][q.rd], ct: 14 + q.fl * q.w * .85 + [0, 46, 130, 255][q.rd] }) },
    mast: { n: 'マスト', t: 'x:mast', P: [['h', '高さ', 8, 64, 1, 'm', 22], ['sty', '形', ['格子', '柱', '角すい'], 0]], f: q => ({ n: `マスト　${q.h} m`, d: '見張りの位置が高くなり、一度に撃てる誘導弾が少し増える', c: 'ele', rad: .18 + q.h * .0075, m: q.h * .55, ct: 3 + q.h * .28 }) },
    stack: { n: '煙突', t: 'x:stack', P: [['h', '高さ', 3, 26, .5, 'm', 9], ['r', '太さ', .8, 5, .1, 'm', 2.2], ['n', '本数', 1, 4, 1, '本', 1]], f: q => ({ n: `煙突　${q.n} 本`, d: '太さと本数が足りないと、機関の出力が落ちる', c: 'eng', ex: +(q.n * q.r * q.r * .1136 * pw(clamp(q.h / 9, .4, 1.8), .25)).toFixed(3), m: q.n * q.r * q.r * q.h * .5, ct: q.n * (3 + q.r * q.r * 1.2) }) },
    hangar: { n: '格納庫', t: 'x:hangar', P: [['l', '長さ', 8, 80, 1, 'm', 16], ['w', '幅', 6, 36, .5, 'm', 11], ['h', '高さ', 4, 12, .5, 'm', 6]], f: q => { const n = q.l < 14 ? 0 : Math.floor(q.l * q.w / 170); return { n: `格納庫　${q.l} × ${q.w} m`, d: n ? `ヘリ ${n} 機。応急修理が 1 回増える` : '短くて、ヘリが入らない', c: 'str', hou: 1, hel: n, ct: 4 + vol(q) * .019 }; } },
    pad: { n: '張り出し甲板', t: 'x:pad', P: [['l', '長さ', 6, 120, 1, 'm', 24], ['w', '幅', 5, 50, .5, 'm', 14]], f: q => ({ n: `張り出し甲板　${q.l} × ${q.w} m`, d: '砲や機関砲を、舷側の外まで張り出して置ける', c: 'str', hou: 1, ct: 1 + q.l * q.w * .012 }) },
    gun: { n: '砲塔', t: 'x:free', P: [['cal', '口径', 40, 460, 1, 'mm', 127], ['brl', '砲身の数', 1, 12, 1, '本', 2], ['len', '砲身の長さ', 25, 65, 1, '口径', 50], ['ar', '前面装甲', 0, 600, 10, 'mm', 50]], Q: q => ({ cal: q.cal, brl: q.brl, len: +(q.len / 45).toFixed(3) }), f: gun },
    vls: { n: '垂直発射筒', t: 'x:vlsn', P: [['nx', '前後', 1, 16, 1, '列', 4], ['nz', '左右', 1, 12, 1, '列', 4], ['k', '積む弾', ['標準', '大型', '小型'], 0]], f: q => { const c = q.nx * q.nz; return { n: `垂直発射筒　${c} セル`, d: ['スタンダード。遠くの誘導弾から落とせる', '大型の対空誘導弾。加速するまでに少し間がある', '小型の対空誘導弾。加速が早い'][q.k], c: 'msl', cell: c, sam: ['sm', 'hq', 'es'][q.k], m: 2 + c * [3.8, 4.1, 3][q.k], ct: 4 + c * [3.1, 2.8, 2.4][q.k] }; } }
  };
  // 砲塔：口径と本数から、威力・間隔・重さを出す
  function gun(q) {
    const c = q.cal, k = c / 127, n = q.brl, L = q.len / 45, rows = n > 8 ? 2 : 1, cm = c / 1000, len = 4 + cm * 11, h = 1.6 + cm * 6 * rows, wd = Math.ceil(n / rows) * Math.max(cm * 3.3, .55) + cm * 3.8 + 1.1, ar = (2 * (len * 1.6 + wd) * h + len * 1.6 * wd) * q.ar / 1000 * 7.85 * .45, m = 40 * pw(k, 2.3) * pw(n, .85) * Math.sqrt(L) + ar, rl = 1.05 * pw(k, k < 1 ? 1.5 : 1.62) * (1 + .03 * (n - 1)) * pw(L, .15);
    return { n: `${calN(c)} ${NUM[n]}砲`, d: `${rl < .6 ? '連射が速い' : rl < 2 ? '間隔も威力もほどほど' : rl < 5 ? '1 発が重く、次の斉射まで間がある' : '1 斉射の威力がとても大きく、間隔は長い'}`, c: 'gun', p: +(pw(k, .95) * pw(n, .36) * pw(L, .3)).toFixed(3), m, ct: 32 * pw(k, 1.75) * pw(n, .55) * pw(L, .4) + ar * .06, brl: n, cal: c, far: q.ar, g: { n: `${calN(c)} ${NUM[n]}砲塔`, d: n > 1 ? `${n} 発ずつ撃つ` : '1 発ずつ撃つ', rl: +rl.toFixed(2), k: +clamp(.62 + .62 * pw(k, .95), .8, 3).toFixed(2), s: c < 90 ? Arms.SPEC['JP-cls-murasame'].gun.s : c < 170 ? Arms.SPEC['JP-cls-maya'].gun.s : c < 250 ? ['gh', 'gh2'] : ['gh2', 'gun3'], cs: +clamp(.3 + k * .32, .3, 1.6).toFixed(2), sm: Math.round(clamp(10 + k * 6.6, 9, 34)), v: Math.round(1000 * pw(L, .4)) } };
  }

  // ───────── 使える上限：[作戦の番号のあと, 上限]
  const LIM = { 'gun.cal': [[0, 130], [8, 155], [12, 203], [16, 280], [20, 406], [25, 460]], 'gun.brl': [[0, 3], [12, 6], [20, 12]], 'brg.fl': [[0, 8], [8, 18], [16, 40]], 'brg.rd': [[0, 1], [5, 2], [10, 3]], 'vls.nx': [[0, 8], [10, 16]], 'hull.L': [[0, 150], [6, 200], [12, 280], [20, 350], [26, 420]], 'hull.n': [[0, 0], [3, 1], [9, 2]] }, needOf = (k, q) => { let u = 0; for (const s in q) { const l = LIM[k + '.' + s]; if (l) u = Math.max(u, (l.find(a => q[s] <= a[1]) || l.at(-1))[0]); } return u; }, topOf = (k, s, open) => { const l = LIM[k + '.' + s]; if (!l) return [Infinity, null]; let b = l[0], n = null; for (const a of l) if (open(a[0])) b = a; else { n ||= a; } return [b[1], n]; };

  // ───────── 鍵と寸法。'@house/20/12/…'、'o:元の艦/長さ/…'
  const HP = [['L', '全長', 40, 420, 1, 'm', 150], ['B', '幅', 5, 64, .5, 'm', 18], ['F', '乾舷', 1.6, 14, .2, 'm', 6], ['n', '船体の数', ['1 本', '2 本', '3 本'], 0], ['gap', '船体の間隔', 5, 60, .5, 'm', 14], ['bow', '艦首', Parts.BOW, 1], ['stern', '艦尾', Parts.STERN, 0], ['st', '甲板の段差', Parts.STEP, 0], ['fl', '舷側の張り出し', -10, 10, 1, '', 4], ['fat', '太さ', ['細い', '太い'], 0]];
  const norm = (P, q) => Object.fromEntries(P.map(p => { const v = Number.isFinite(q[p[0]]) ? q[p[0]] : undefined; if (Array.isArray(p[2])) return [p[0], clamp(Math.round(v ?? p[3]), 0, p[2].length - 1)]; const s = p[4]; return [p[0], +clamp(Math.round((v ?? p[6]) / s) * s, p[2], p[3]).toFixed(2)]; })), key = (k, q) => { const K = KIND[k], n = norm(K.P, q); return '@' + k + '/' + K.P.map(p => n[p[0]]).join('/'); }, read = s => { const a = s.slice(1).split('/'), K = KIND[a[0]]; return K ? { k: a[0], K, q: norm(K.P, Object.fromEntries(K.P.map((p, i) => [p[0], +a[i + 1]]))) } : null; };
  const hkey = q => { const n = norm(HP, q); return 'o:' + [q.base || '', ...HP.map(p => n[p[0]])].join('/'); }, hread = h => { const a = h.slice(2).split('/'); return { base: a[0], ...norm(HP, Object.fromEntries(HP.map((p, i) => [p[0], +a[i + 1]]))) }; }, free = h => typeof h === 'string' && h[0] === 'o' && h[1] === ':';
  function item(s) { const r = read(s); if (!r) return undefined; const { K, q, k } = r, e = K.f(q); return { k: s, un: needOf(k, q), ct: 0, m: 0, t: K.t, q: K.Q ? K.Q(q) : q, fr: k, fq: q, ...e, ct: Math.max(1, Math.round(e.ct)) }; }

  // ───────── 船体
  // 寸法 → 喫水・排水量・速力。元の艦があれば、その値を伸ばした分だけ変える
  function dim(h, of) {
    const q = hread(h), b = q.base && of(q.base); if (b) { const sL = q.L / b.L, sB = q.B / b.B, T = +(b.T * pw(sB, .55)).toFixed(2), D = Math.round(b.D * sL * sB * T / b.T); return { L: q.L, B: q.B, T, F: q.F, D, kn: b.kn * pw(sL, .22) * pw(sL / sB, .24), t: D > 30000 ? 'BB' : b.t, q }; }
    const n = q.n + 1, b1 = q.B, B = n > 1 ? +(q.gap * (n - 1) + b1).toFixed(1) : b1, T = +(b1 * (n > 1 ? .36 : .3) * (q.fat ? 1.1 : 1)).toFixed(2), D = Math.round(1.025 * q.L * b1 * T * (q.fat ? .66 : .49) * [1, 2, 1.62][q.n] + 20), sl = q.L / b1; return { L: q.L, B, T, F: q.F, D, kn: 30 * pw(q.L / 160, .12) * pw(sl / 8, .3) * (q.L < 90 ? 1 + .0185 * (90 - q.L) : 1) * (q.fat ? .8 : 1), t: D > 30000 ? 'BB' : 'DD', q, b1 };
  }
  const cost = d => Math.round((8 + 1.55 * pw(d.D, .55)) * (d.q.n ? 1.16 : 1) * (d.q.fl < -2 ? 1.1 : 1));
  function info(h, of, HULL) { const d = dim(h, of), b = d.q.base && HULL[d.q.base], u = needOf('hull', { L: d.q.L, n: d.q.n }); return b ? [Math.max(u, b[0]), cost(d), b[2] + '改', `${b[2]}の船体を、長さ ${d.q.L} m、幅 ${d.q.B} m に変えた物`, b[4]] : [u, cost(d), ['自由船体', '双胴船体', '三胴船体'][d.q.n], `長さ ${d.q.L} m、幅 ${d.B} m`, d.q.fl < -2 ? 1 : 0]; }
  // 形。元の艦がある時は、船体の中ほどを伸ばし縮めする（艦首と艦尾の形はそのまま）
  function geo(h, of, baseGeo) {
    const d = dim(h, of), q = d.q; if (q.base) { const b = of(q.base), g0 = baseGeo(q.base), P = g0.attributes.position.array, A = new Int16Array(P.length), m = b.L * 30, e = (q.L - b.L) * 50, sB = q.B / b.B, sF = q.F / b.F, sT = d.T / b.T, g = new THREE.BufferGeometry(); for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1]; A[i] = clamp(Math.round(x + e * clamp(x / m, -1, 1)), -32767, 32767); A[i + 1] = Math.round(y * (y > 0 ? sF : sT)); A[i + 2] = Math.round(P[i + 2] * sB); } for (const k in g0.attributes) g.setAttribute(k, k === 'position' ? new THREE.BufferAttribute(A, 3) : g0.attributes[k]); g.setIndex(g0.index); const bb = g0.boundingBox, v = (x, y, z) => new THREE.Vector3(x + e * clamp(x / m, -1, 1), y * (y > 0 ? sF : sT), z * sB); g.boundingBox = new THREE.Box3(v(bb.min.x, bb.min.y, bb.min.z), v(bb.max.x, bb.max.y, bb.max.z)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return g; }
    const o = { L: q.L, B: d.b1, T: d.T, F: q.F, bow: q.bow, stern: q.stern, st: q.st, fl: q.fl / 10, full: q.fat }; return W.weld(Parts.build(b => {
      if (!q.n) return void Parts.form(b, o); const g = q.gap, L = q.L, three = q.n === 2, y1 = q.F, y0 = Math.max(1.2, q.F * .52), w = g * (three ? 1 : .5) + d.b1 * .3, xa = three ? -L * .47 : -L * .47, xb = three ? L * .06 : L * .24;
      for (const z of three ? [0, -g, g] : [-g / 2, g / 2]) b.at(three && z ? -L * .19 : 0, 0, z, {}, b => Parts.form(b, three && z ? { ...o, L: L * .56, B: d.b1 * .62, T: d.T * .62, st: 0 } : o));
      b.skin([[xa, y0 + .6, y1], [xb, y0, y1], [xb + (y1 - y0) * 1.3, y1 - .5, y1]].map(([x, a, c]) => [[x, a, -w], [x, c, -w], [x, c, w], [x, a, w]]), 0); for (let i = 0; i < 9; i++) b.box(xa + (xb - xa) * (i + .5) / 9 - .2, xa + (xb - xa) * (i + .5) / 9 + .2, y0 - .4, y0 + .7, -w, w, 0);
    }));
  }
  // 艦の一覧に載せる形
  const idx = (h, of, HULL) => { const d = dim(h, of); return { n: info(h, of, HULL)[2], l: d.L, b: d.B, k: d.T, fb: d.F, d: d.D, kn: Math.round(d.kn), t: d.t, tier: 9, bk: 0 }; };
  // 元の艦と同じ寸法から始める
  const from = (id, d) => hkey({ base: id, L: Math.round(d.L), B: d.B, F: d.F });

  return { KIND, HP, LIM, NUM, calN, norm, key, read, hkey, hread, free, item, dim, cost, info, geo, idx, from, needOf, topOf };
})();
