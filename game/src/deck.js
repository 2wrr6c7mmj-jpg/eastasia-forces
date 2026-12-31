// 空母：飛行甲板の寸法と個性、並んでいる機体、発艦と着艦。甲板の数は、立体の標識・カタパルト・昇降機の位置から取った
const Deck = (() => {
  const TAU = 6.28319;
  const T = THREE, { clamp, rnd, fx } = W, K = Battle.K, { wrap, mix } = K, hyp = Math.hypot, F = () => Flight, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  // cx 立体の中心（艦尾から m）、y 甲板の高さ、cats 発艦の線 [始まり x,z, 終わり x,z]、land 着艦の中心線（x,z と角度）、vert 垂直着艦の場所、park 並べる場所 [x, z, 向き, 種類]
  const CV = {
    'CN-cls-003': { n: '福建', c: '003 型', des: '電磁カタパルトが 3 本ある大型の空母。攻撃機を続けて上げられる。船体が大きいので、砲弾をよける時は早めに舵を切る', y: 18.8, cx: 158, hp: 1400, cap: 48, kn: 27, turn: .062, v: [.44, -.46], cw: [[150, 18], [146, -18], [-150, 24], [-146, -26]], cats: [[199, -8.4, 314, -7.7], [204, 13.4, 314, 8.1], [116, -30.3, 227, -30.3]], land: [66, -4.4, -8.35], lift: [181, 30], helo: [178, -28], steam: 0,
      ty: { f: ['j35', 'j15'], a: 'j15', w: 'kj6', e: 'j15d', h: 'z20' }, wing: { f: 14, a: 12, w: 2, e: 4, h: 6 }, mix: { a: 5, e: 1 }, t: '電磁カタパルト 3 本', d: ['発艦', '3 機を続けて上げられる'], w: ['早期警戒機', 'あり。敵を遠くで見つける'],
      park: [[40, 25, -64, 'a'], [49.5, 25, -64, 'a'], [59, 25, -64, 'a'], [87.5, 25, -64, 'f'], [97, 25, -64, 'f'], [106, 22, -64, 'f'], [113, 9.5, -31, 'f'], [129, 8.3, -31, 'f'], [145, 6, -31, 'a'], [160, 4, -31, 'a'], [159, 27.5, -90, 'w'], [200, 28.5, 0, 'h'], [221, 27.5, 0, 'h']], lso: [38, -27], isl: [131, 28] },
    'CN-cls-002': { n: '山東', c: '002 型', des: '艦首の坂から発艦する空母。耐久は高いが、攻撃機が次に上がるまでの間が長い', y: 15.3, cx: 152.5, hp: 1300, cap: 36, kn: 28, turn: .064, v: [.36, -.46], cw: [[60, 22], [58, -30], [-140, 24], [-118, -34]], cats: [[176, -11.6, 303, -3.4], [178, 11.6, 303, 4.4], [100, -21.5, 303, -.8]], ramp: [215, 304, 7.2], land: [62, -6.5, -6.96], lift: [170, 23], helo: [120, -30], steam: 0,
      ty: { f: ['j15'], a: 'j15', w: null, e: 'j15d', h: 'z20' }, wing: { f: 16, a: 10, w: 0, e: 2, h: 8 }, mix: { a: 4 }, t: 'そり甲板', d: ['発艦', '艦首の坂を駆け上がる。間隔は長め'], w: ['早期警戒機', 'なし。敵の発見が遅い'],
      park: [[34, 18.5, -64, 'a'], [43.5, 18.5, -64, 'a'], [53, 18.5, -64, 'a'], [87, 20, -64, 'f'], [98, 7.4, -31, 'f'], [113.5, 6, -31, 'f'], [129, 4.8, -31, 'f'], [144.5, 3.6, -31, 'a'], [184, 18.5, -64, 'f'], [195, 18.5, -64, 'a'], [62, -30.5, -7, 'h'], [92, -32.4, -3, 'h']], lso: [34, -27], isl: [122, 22] },
    'US-cls-CVN68': { n: 'ニミッツ級', c: 'CVN-68', des: 'カタパルトが 4 本ある大型の空母。上空で待つ攻撃機がいちばん多い。船体が大きいので、砲弾をよける時は早めに舵を切る', y: 19.3, cx: 167.9, hp: 1550, cap: 60, kn: 29, turn: .058, v: [.36, -.44], cw: [[84, 34], [130, -24], [-150, 24], [-140, -30]], cats: [[226, -4.8, 328, -7.1], [227, 16.4, 329, 8.4], [142, -21.9, 227, -30.4], [134, -34.3, 214, -33.8]], land: [74, -5.4, -8.62], lift: [195, 27], helo: [215, -36], steam: 1,
      ty: { f: ['fa18', 'f35'], a: 'fa18', w: 'e2', e: 'ea18', h: 'mh60' }, wing: { f: 18, a: 16, w: 2, e: 6, h: 8 }, mix: { a: 6, e: 1 }, t: '蒸気カタパルト 4 本', d: ['発艦', '4 機を続けて上げられる'], w: ['早期警戒機', 'あり。敵を遠くで見つける'],
      park: [[241, 9.5, -30, 'f'], [262.5, 9.2, -30, 'f'], [177, 25, -90, 'f'], [166, 25, -90, 'a'], [120, 5.5, -25, 'a'], [145, 3.5, -25, 'a'], [40, 21, -75, 'a'], [51, 23, -78, 'a'], [95, 8, -25, 'f'], [92, 25, -90, 'e'], [102, 21, -90, 'e'], [69, 25.5, -90, 'w'], [218, 27, -60, 'h'], [228, 25, -60, 'h']], lso: [40, -28], isl: [117, 27] },
    'JP-cls-izumo': { n: 'いずも型', c: 'DDH', des: '小さめの空母。よく曲がり、砲弾をよけやすい。搭載機は少ないが、対潜ヘリが多い', y: 16, cx: 124, hp: 900, cap: 16, kn: 27, turn: .078, v: [.44, -.44], cw: [[116, 0], [-112, 14], [-112, -14]], cats: [[128, -10, 248, -10]], vert: [70, -9.5], lift: [58, 14], helo: [36, -9.5], steam: 0,
      ty: { f: ['f35b'], a: 'f35b', w: null, e: null, h: 'sh60' }, wing: { f: 6, a: 4, w: 0, e: 0, h: 6 }, mix: { a: 2 }, t: '短い滑走で発艦', d: ['着艦', '甲板の上で止まり、まっすぐ降りる'], w: ['対潜', 'ヘリコプターが多く、潜水艦に強い'],
      park: [[14, 9, -60, 'f'], [27.5, 9, -60, 'f'], [41, 9, -60, 'a'], [166, 8.5, -60, 'f'], [179.5, 8.5, -60, 'f'], [193, 8.5, -60, 'a'], [206.5, 8.5, -60, 'f'], [220, 8.5, -60, 'a'], [104, 3, 0, 'h'], [84, 3, 0, 'h']], lso: [60, -17], isl: [116, 14] },
    'US-cls-LHA6': { n: 'アメリカ級', c: 'LHA-6', des: 'F-35B を載せる強襲揚陸艦。搭載機の数は中くらい。足が遅いので、敵に近づきすぎない', y: 18, cx: 128.26, hp: 1050, cap: 24, kn: 24, turn: .07, v: [.4, -.44], cw: [[112, 0], [-118, 12], [-118, -12]], cats: [[130, -9, 256.6, -9]], vert: [62, -8.6], lift: [36, 14], helo: [162, -7], steam: 0,
      ty: { f: ['f35b'], a: 'f35b', w: null, e: null, h: 'mh60' }, wing: { f: 10, a: 8, w: 0, e: 0, h: 4 }, mix: { a: 3 }, t: '短い滑走で発艦', d: ['着艦', '甲板の上で止まり、まっすぐ降りる'], w: ['攻撃', 'F-35B が多く、対艦攻撃に向く'],
      park: [[187, 8, -60, 'f'], [200.5, 8, -60, 'f'], [214, 8, -60, 'a'], [227.5, 8, -60, 'f'], [241, 8, -60, 'a'], [22, 7, -60, 'f'], [80, 8, -60, 'a'], [90, 8, -60, 'a'], [66, 6, -90, 'h']], lso: [52, -15], isl: [120, 9] }
  }, ORD = ['US-cls-CVN68', 'CN-cls-003', 'CN-cls-002', 'JP-cls-izumo', 'US-cls-LHA6'], DIM = { 'CN-cls-003': [316, 79.4, 11.1, 59.7, 80000], 'CN-cls-002': [305, 72.6, 11, 54.8, 70000], 'US-cls-CVN68': [335.8, 77.4, 11, 61.9, 100000], 'JP-cls-izumo': [248, 38.4, 8.9, 50.4, 26000], 'US-cls-LHA6': [257.6, 32.3, 9, 55.2, 45000] };
  // 艦級の表に足す（作戦の艦選びには出ない）
  const reg = () => { for (const id of ORD) { if (W.IDX[id]) continue; const [l, b, k, h, d] = DIM[id], c = CV[id]; W.IDX[id] = { id, n: c.n, c: id.slice(0, 2), t: 'CV', l, b, k, h, fb: c.y, d, kn: c.kn, v: 0, s: 0, w: 3, q: 0, g: 0, mm: 0, light: 1, cv: 1 }; W.BD[id] = 'cv-' + id.split('-cls-')[1].toLowerCase(); } };
  const load0 = W.loadIndex; W.loadIndex = async () => { await load0(); reg(); };
  // 全 30 作戦を終えると、作戦の艦選びに空母が並ぶ
  const won = () => !!S.all || [S, S.old].some(o => o && Array.from({ length: 30 }, (_, i) => i + 1).every(i => o.ok.includes(i)));
  const PROPS = {
    // 甲板員：上着と帽体の色で係が分かる。黄 誘導、緑 射出、赤 兵装。姿勢は、合図・片膝・立ち
    ...Object.fromEntries([['cy', 32], ['cg', 33], ['cr', 34]].map(([k, c]) => [k, b => {
      const nv = 36, bk = 7, sk = 35, sq = Math.hypot;
      // 2 点の間の、太さの変わる円い棒
      const li = (p, q, r0, r1, m, n = 8) => { const d = [0, 1, 2].map(i => q[i] - p[i]), l = sq(...d), u = d.map(v => v / l), a = Math.abs(u[1]) < .9 ? [0, 1, 0] : [1, 0, 0], X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; let e = X(u, a); const z = sq(...e); e = e.map(v => v / z); const f = X(u, e), ring = (o, r) => Array.from({ length: n }, (_, i) => { const t = i / n * TAU, s = Math.sin(t) * r, w = Math.cos(t) * r; return [0, 1, 2].map(j => o[j] + e[j] * w + f[j] * s); }); b.skin([ring(p, r0), ring(q, r1)], m); };
      const ov = (y, rx, rz, x = 0) => Array.from({ length: 10 }, (_, i) => { const t = i / 10 * TAU; return [x + Math.cos(t) * rx, y, Math.sin(t) * rz]; });
      const kn = k === 'cg', dy = kn ? -.42 : 0, lean = kn ? .1 : k === 'cy' ? .02 : 0, Y = y => y + dy;
      // 脚と靴
      if (kn) { li([0, Y(.92), .1], [.4, .5, .13], .095, .07, nv); li([.4, .5, .13], [.34, .1, .13], .068, .05, nv); b.box(.24, .52, 0, .1, .08, .18, bk); li([0, Y(.92), -.1], [.06, .1, -.15], .095, .072, nv); li([.06, .1, -.15], [-.36, .08, -.15], .066, .048, nv); b.box(-.46, -.34, 0, .24, -.2, -.1, bk); }
      else for (const s of [-1, 1]) { const w = k === 'cr' ? .16 : .13, f = s * .05; li([0, .92, s * .095], [.03 + f, .5, s * w], .095, .07, nv); li([.03 + f, .5, s * w], [f - .01, .09, s * (w + .015)], .068, .05, nv); b.box(f - .1, f + .19, 0, .1, s * (w + .015) - .05, s * (w + .015) + .05, bk); }
      // 胴と救命胴衣
      b.skin([ov(Y(.86), .115, .165, 0), ov(Y(.98), .12, .165, lean * .2), ov(Y(1.1), .11, .15, lean * .4)], nv); b.skin([ov(Y(1.02), .135, .18, lean * .3), ov(Y(1.12), .15, .2, lean * .5), ov(Y(1.32), .165, .222, lean * .8), ov(Y(1.42), .14, .205, lean), ov(Y(1.475), .07, .1, lean)], c); b.skin([ov(Y(1.085), .162, .208, lean * .45), ov(Y(1.125), .164, .212, lean * .5)], bk);
      for (const z of [-.1, .1]) b.box(.13 + lean * .7, .2 + lean * .7, Y(1.17), Y(1.31), z - .06, z + .06, bk); b.box(-.18 + lean * .7, -.13 + lean * .7, Y(1.16), Y(1.3), -.1, .1, bk);
      // 首・頭・帽体・防じん眼鏡・耳当て
      const hx = lean * 1.2 + .015, hy = Y(1.635); li([lean, Y(1.45), 0], [hx, hy - .06, 0], .055, .055, sk); b.ball(hx + .012, hy, 0, .096, sk, 1, 1.16, .88, 12, 8); b.skin([ov(hy + .01, .118, .108, hx - .006), ov(hy + .06, .121, .11, hx - .008), ov(hy + .105, .1, .092, hx - .01), ov(hy + .135, .05, .046, hx - .01)], c); b.box(hx + .075, hx + .125, hy + .0, hy + .052, -.075, .075, 3); for (const s of [-1, 1]) b.disc(hx - .005, hy - .012, s * .118 - .022, s * .118 + .022, .046, bk, 12);
      // 腕と手袋
      const arm = (s, e, h) => { li([lean, Y(1.4), s * .2], e, .062, .05, c); li(e, h, .05, .04, c); b.ball(h[0], h[1], h[2], .052, bk, 1, 1, 1, 8, 6); };
      if (k === 'cy') { arm(1, [.1, 1.5, .47], [.16, 1.78, .5]); li([.16, 1.8, .5], [.18, 2.1, .49], .022, .026, 10); arm(-1, [.05, 1.33, -.49], [.2, 1.36, -.76]); li([.2, 1.36, -.78], [.3, 1.37, -1.06], .022, .026, 10); }
      else if (kn) { arm(1, [.28, Y(1.2), .27], [.44, Y(1.02), .16]); arm(-1, [.02, Y(1.16), -.3], [.2, Y(.94), -.26]); }
      else { arm(1, [.03, 1.14, .285], [.14, .9, .27]); arm(-1, [.02, 1.14, -.285], [.12, .9, -.27]); }
    }])),
    jbd: b => { b.at(0, 0, 0, { rz: .92 }, b => { b.box(0, 4.3, -.12, .12, -4.6, 4.6, 5); for (let i = -2; i <= 2; i++) b.box(.2, 4.1, .12, .2, i * 1.8 - .05, i * 1.8 + .05, 7); }); for (const z of [-3, 0, 3]) b.bar([2.2, 2.6, z], [3.4, .1, z], .12, 7); },
    tug: b => { b.box(-1.5, 1.5, .35, 1.0, -.8, .8, 11); b.box(-1.4, -.4, 1.0, 1.5, -.7, .7, 11); for (const x of [-1, 1]) for (const z of [-.8, .8]) b.disc(x, .38, z - .14, z + .14, .38, 7, 10); }
  };
  let made = 0; const load = () => { if (!made) { made = 1; W.props(PROPS); } reg(); };

  // ───────── 甲板の座標
  let cv = null, C = null, M = new T.Matrix4(), Q = new T.Quaternion(), slot = [], q = [], wave = 0, lastT = -9, sp = [], pool = null, crew = []; const v1 = V(), v2 = V(), q1 = new T.Quaternion(), Y = V(0, 1, 0), Z = V(0, 0, 1), s1 = V();
  function start(a, id, p) { cv = a; C = CV[id]; slot = C.cats.map(() => null); q = []; lastT = -9; pool = p; sp = C.park.map(k => ({ k })); crew = []; const [x0, z0] = C.cats[0], cz = C.cats[0][1]; for (const [x, z, h, c] of [[x0 + 13, cz - 8, 2.4, 'cy'], [x0 + 4, cz + 7.4, -1.6, 'cg'], [x0 - 3, cz - 8.6, .9, 'cg'], [x0 - 9, cz + 8.4, -.7, 'cr'], [C.isl[0] + 16, C.isl[1] - 9, .2, 'cy'], [C.isl[0] + 18, C.isl[1] - 8, 1, 'cg'], [C.isl[0] - 14, C.isl[1] - 9, -1, 'cr'], [C.isl[0] - 16, C.isl[1] - 8, .4, 'cg']]) crew.push([x - C.cx, z, h, c]); C.box = cv; }
  const sync = () => { if (!cv) return; cv.s.tilt.updateWorldMatrix(true, false); M.copy(cv.s.tilt.matrixWorld); M.decompose(v1, Q, s1); };
  const yAt = x => { if (!C.ramp) return C.y; const u = clamp((x + C.cx - C.ramp[0]) / (C.ramp[1] - C.ramp[0]), 0, 1); return C.y + C.ramp[2] * u * u; }, slope = x => { if (!C.ramp) return 0; const u = clamp((x + C.cx - C.ramp[0]) / (C.ramp[1] - C.ramp[0]), 0, 1); return Math.atan(2 * C.ramp[2] * u / (C.ramp[1] - C.ramp[0])); };
  // 機体を甲板の上に置く
  function sit(a, x, z, h, up = 0, pit = 0) { const g = F().META[a.T.p].gy; a.lx = x; a.lz = z; a.lh = h; v1.set(x, yAt(x) + g + up, z).applyMatrix4(M); a.x = v1.x; a.y = v1.y; a.z = v1.z; a.q ||= new T.Quaternion(); q1.setFromAxisAngle(Y, -h); a.q.copy(Q).multiply(q1); if (pit) { q1.setFromAxisAngle(Z, pit); a.q.multiply(q1); } F().basis(a); a.h = Math.atan2(a.F.z, a.F.x); a.g = Math.asin(clamp(a.F.y, -1, 1)); a.rl = 0; }
  const pt = (x, y, z) => { v2.set(x, y, z).applyMatrix4(M); return [v2.x, v2.y, v2.z]; };

  // ───────── 発艦：空いた線へ順に出す
  // o.role は上がった後の役目。o は機体にそのまま写す
  function launch(kind, o = {}) { q.push({ kind, o, t: 0 }); }
  function ready(kind, n = 0) { const c = C.cats[n], a = F().player(kind); a.cat = n; slot[n] = a; a.st = 'deck'; a.gear = 1; a.t0 = 0; a.pw = .2; const h = Math.atan2(c[3] - c[1], c[2] - c[0]); sync(); sit(a, c[0] - C.cx, c[1], h); return a; }
  function feed(dt) { for (const e of q) e.t += dt; if (!q.length) return; const e = q[0], T1 = F().TY[e.kind]; if (T1.heli) { q.shift(); const a = F().make(e.kind, e.o); a.st = 'lift'; a.u = 0; a.gear = 1; const [x, z] = C.helo; sit(a, x - C.cx, z + (slot.h ? 0 : 0), 0); F().add(a); return; } const n = C.ramp ? slot.findIndex((s, i) => !s) : slot.findIndex(s => !s); if (n < 0 || n === 0 && F().me && ['app', 'trap', 'svc'].includes(F().me.st)) return; if (C.ramp && slot.some(s => s && s.st === 'stroke')) return; q.shift(); const a = F().make(e.kind, e.o), c = C.cats[n]; a.qe = e; a.cat = n; a.st = 'taxi'; a.gear = 1; a.u = 0; slot[n] = a; const h = Math.atan2(c[3] - c[1], c[2] - c[0]); a.ch = h; const L = C.lift[1] > 0 ? 1 : -1; a.from = [c[0] - 34 - C.cx, c[1] + (n === 0 && C.cats.length > 1 ? 10 : 7) * L]; sit(a, ...a.from, h - .4 * L); F().add(a); }
  // 1 番の線を自分の機体に空ける。並んでいた機体は、列の先頭へ戻す
  function yield0(me) { const o = slot[0]; if (o && o !== me) { if (o.st === 'stroke') o.u = 9; else if (o.qe && !o.dead) { o.gone = 1; o.qe.t = 0; q.unshift(o.qe); } } slot[0] = null; }
  const len = c => hyp(c[2] - c[0], c[3] - c[1]);
  // カタパルトの 1 行程。終わったら 1 を返す
  function stroke(a, dt) { const c = C.cats[a.cat], L = len(c), Tm = C.ramp ? 3.5 : C.vert ? 3.1 : 2.15; a.u += dt; const u = clamp(a.u / Tm, 0, 1), s = u * u, x = mix(c[0], c[2], s) - C.cx, z = mix(c[1], c[3], s), h = Math.atan2(c[3] - c[1], c[2] - c[0]); a.v = 2 * L / Tm * u; sit(a, x, z, h, 0, slope(x) + (C.vert ? .06 * u : 0)); a.pw = 1; a.ab = 1; if (C.steam && Math.random() < dt * 40) { const p = pt(mix(c[0], c[2], s * Math.random()) - C.cx, C.y + .4, z + rnd(-.6, .6)); fx.puff(...p, W.C.white, 1.4, rnd(1, 2.2), rnd(1, 3)); } return u >= 1; }
  function off(a) { a.st = 'air'; if (slot[a.cat] === a) slot[a.cat] = null; const me = a === F().me; F().basis(a); a.v = Math.max(a.v, a.T.mn * 1.16); if (me) { a.p = a.r = 0; a.auto = 1.5; } else { a.q = null; a.g = Math.max(.12, a.g); a.rl = 0; a.t = 0; } a.gu = 1; K.B.lau = (K.B.lau || 0) + 1; Snd.at('jet', a.x, a.z, me ? 1.1 : .8); if (!me) wave++; }

  // 自分の機体（甲板にいる間）
  function mine(a, dt) {
    sync(); a.t0 = (a.t0 || 0) + dt; const c = C.cats[a.cat || 0], h = Math.atan2(c[3] - c[1], c[2] - c[0]); a.ab = a.st === 'stroke' || a.st === 'run' && a.u > .4 ? 1 : 0;
    if (a.st === 'deck') { sit(a, c[0] - C.cx, c[1], h); a.v = 0; a.pw = .24; if (a.auto2 && a.t0 > a.auto2) go(); }
    else if (a.st === 'run') { a.u += dt; a.pw = mix(.3, 1, clamp(a.u / 1, 0, 1)); sit(a, c[0] - C.cx + Math.sin(a.u * 60) * .02, c[1], h, 0, -.012 * clamp(a.u * 2, 0, 1)); W.shake = Math.max(W.shake, .12 * a.u); if (a.u > 1.15) { a.st = 'stroke'; a.u = 0; Snd.play('vls', .9); if (C.steam) Snd.play('column', .3); W.shake = Math.max(W.shake, .7); } }
    else if (a.st === 'stroke') { if (stroke(a, dt)) { off(a); CSG.airborne(); return; } }
    else if (a.st === 'app') { if (glide(a, dt)) { a.st = 'trap'; a.u = 0; Snd.play('hit', 1); W.shake = Math.max(W.shake, .9); K.B.rec = (K.B.rec || 0) + 1; CSG.trapped(); } }
    else if (a.st === 'trap') { if (roll(a, dt)) { a.st = 'svc'; a.u = 0; } }
    else if (a.st === 'svc') { a.u += dt; a.gear = 1; sit(a, a.lx, a.lz, a.lh); if (a.u > 1.3 && !a.fd) { a.fd = 1; if (CSG.ctl === 'jet') UI.fade(1); } if (a.u > 1.75) again(a); }
    if (cv.s.root.visible) F().draw(a);
  }
  function again(a) { const T0 = a.T; UI.fade(0); Object.assign(a, { st: 'deck', t0: 0, u: 0, fd: 0, hp: a.max, sm: 0, aam: T0.aam, asm: T0.asm, gun: T0.gun, fl: T0.fl, cat: 0, tg: null, lk: 0, stall: 0, gear: 1, rail: [0, 0] }); yield0(a); slot[0] = a; CSG.rearmed(); }
  function go() { const a = F().me; if (!a || a.st !== 'deck') return; a.st = 'run'; a.u = 0; }
  function skip() { const a = F().me; if (!a) return; if (a.st === 'run' || a.st === 'stroke') { a.st = 'stroke'; a.u = 9; } else if (['app', 'trap', 'svc'].includes(a.st)) { if (a.st === 'app') { K.B.rec = (K.B.rec || 0) + 1; CSG.trapped(1); } F().cam.set = 0; again(a); } }

  // ───────── 着艦
  const axis = () => { const [x, z, d] = C.land, r = d / 57.2958; return [x - C.cx, z, r]; };
  // 進入：u 秒目の場所。降下角に乗って近づく
  function glide(a, dt) {
    a.u += dt; a.gear = Math.min(1, a.gear + dt * 1.2); a.pw = .4;
    if (C.vert) { const [x, z] = C.vert, X = x - C.cx, T1 = 5.2, T2 = 7.4, T3 = 9.6, u = a.u, e = t => t * t * (3 - 2 * t); let lx, lz, up; if (u < T1) { const t = u / T1, s = 1 - (1 - t) * (1 - t); lx = mix(X - 760, X, s); lz = mix(-150, -44, e(t)); up = mix(84, 17, e(t)); } else if (u < T2) { const t = e((u - T1) / (T2 - T1)); lx = X; lz = mix(-44, z, t); up = 17; } else { const t = clamp((u - T2) / (T3 - T2), 0, 1); lx = X; lz = z; up = 17 * (1 - t * (.4 + .6 * t)); if (Math.random() < dt * 60) { const g = rnd(6.28), p = pt(X + Math.cos(g) * 7, C.y + .4, z + Math.sin(g) * 7); fx.puff(...p, W.C.gray, 1.6, .9, .6); } } a.v = u < T1 ? 2 * 760 / T1 * (1 - u / T1) : 0; sit(a, lx, lz, 0, up, .07); a.rl = 0; return u >= T3; }
    const [x, z, r] = axis(), V0 = a === F().me ? 74 : 66, T1 = a.T1 || 8.4, s = (a.u - T1) * V0, c = Math.cos(r), n = Math.sin(r), up = -s * Math.tan(.061) * (1 - clamp(1 + s / 60, 0, 1) * .15), sw = clamp(-s / 500, 0, 1) * Math.sin(a.u * 1.7) * 2.2; a.v = V0; sit(a, x + c * s - n * sw, z + n * s + c * sw, r, Math.max(0, up), .1); return a.u >= T1;
  }
  // 制動索で止まるまで
  function roll(a, dt) { a.u += dt; if (C.vert) { sit(a, C.vert[0] - C.cx, C.vert[1], 0); a.v = 0; return a.u > .9; } const [x, z, r] = axis(), T1 = 2.3, u = clamp(a.u / T1, 0, 1), L = 74 * T1 / 2 * .92, s = L * (1 - (1 - u) * (1 - u)); a.v = 74 * (1 - u); sit(a, x + Math.cos(r) * s, z + Math.sin(r) * s, r, 0, .1 * (1 - clamp(u * 3, 0, 1)) - .02 * Math.sin(u * 9) * (1 - u)); // 張った索
    if (a.u < T1 + .3) { const w = 12.5, hk = F().at(a, -8, -1.6, 0); for (const e of [-1, 1]) { const p = pt(x - Math.sin(r) * w * e, C.y + .15, z + Math.cos(r) * w * e); W.line(...p, ...hk, .07, .06, .06, .06, 1); } } return a.u > T1 + .25; }
  // 自動で着艦する。空母の近くで押す
  function land() { const a = F().me; if (!a || a.st !== 'air') return; UI.fade(1); a.st = 'pre'; setTimeout(() => { if (F().me !== a || a.dead) return UI.fade(0); a.st = 'app'; a.u = 0; a.T1 = 7.6; a.gear = .3; a.tg = null; a.thr = 0; a.ab = 0; slot[0] = slot[0] === null ? a : slot[0]; UI.fade(0); }, 260); }

  // ───────── AI の機体：甲板の上
  function other(a, dt) {
    sync(); a.t += dt; const c = a.cat != null && C.cats[a.cat];
    if (a.st === 'taxi') { a.u += dt; const T1 = 3.6, t = clamp(a.u / T1, 0, 1), e = t * t * (3 - 2 * t), L = C.lift[1] > 0 ? 1 : -1; sit(a, mix(a.from[0], c[0] - C.cx, e), mix(a.from[1], c[1], Math.min(1, e * 1.25)), a.ch - .4 * L * (1 - e) - Math.sin(e * Math.PI) * .25 * L); a.ab2 = 0; if (a.u > T1 + 1.3) { a.st = 'stroke'; a.u = 0; Snd.at('vls', a.x, a.z, .6); } }
    else if (a.st === 'stroke') { a.ab2 = 1; if (stroke(a, dt)) { off(a); a.ab2 = null; return; } }
    if ((a.st === 'stroke' || a.st === 'taxi' && a.u > 3) && !C.vert && !C.ramp) { const [x, y, z] = pt(c[0] - C.cx - 14.5, C.y, c[1]), h = cv.h + a.ch; W.prop('jbd', x, y, z, -Math.cos(h), 0, -Math.sin(h), 1); } if (a.st === 'taxi' || a.st === 'stroke') { }
    else if (a.st === 'app') { if (glide(a, dt)) { a.st = 'trap'; a.u = 0; Snd.at('hit', a.x, a.z, .7); K.B.rec = (K.B.rec || 0) + 1; } }
    else if (a.st === 'trap') { if (roll(a, dt)) { a.st = 'clr'; a.u = 0; a.c0 = [a.lx, a.lz, a.lh]; } }
    else if (a.st === 'clr') { a.u += dt; const t = clamp(a.u / 4.6, 0, 1), e = t * t * (3 - 2 * t), [x0, z0, h0] = a.c0, tx = C.isl[0] - C.cx - 30, tz = C.isl[1] - 13; sit(a, mix(x0, tx, e), mix(z0, tz, e), h0 + Math.sin(e * 3.14) * 1.1); if (t >= 1) { a.gone = 1; back(a); } }
    else if (a.st === 'lift') { a.u += dt; const [x, z] = C.helo, t = clamp((a.u - 1.6) / 3, 0, 1); sit(a, x - C.cx, z - t * t * 30, 0, t * t * 26); a.rl = 0; if (t >= 1) { a.st = 'air'; a.q = null; a.g = 0; a.v = 10; a.t = 0; a.gear = 0; K.B.lau = (K.B.lau || 0) + 1; } }
    else if (a.st === 'set') { a.u += dt; const [x, z] = C.helo, t = clamp(a.u / 4, 0, 1); sit(a, x - C.cx - (1 - t) * 40, z - (1 - t) * 34, 0, (1 - t) * 24); if (a.u > 5) { a.gone = 1; back(a); K.B.rec = (K.B.rec || 0) + 1; } }
    if (cv.s.root.visible) F().draw(a);
  }
  const back = a => { if (pool && a.pk) pool[a.pk] = (pool[a.pk] || 0) + 1; CSG.stowed?.(a); };
  // 帰ってくる機体：後ろで順番を待ち、空いたら進入する
  function inbound(a, dt) {
    const c = Math.cos(cv.h), s = Math.sin(cv.h); if (a.T.heli) { const x = cv.x - s * -50, z = cv.z + c * -50, D = hyp(x - a.x, z - a.z); if (D < 130) { a.st = 'set'; a.u = 0; } return { h: Math.atan2(z - a.z, x - a.x), g: clamp((46 - a.y) * .01, -.3, .3), v: 60 }; }
    const x = cv.x - c * 1500, z = cv.z - s * 1500, D = hyp(x - a.x, z - a.z), free = K.B.t - lastT > 9 && !(F().me && F().me.st === 'app'); if (D < 420 && free && !K.B.over) { lastT = K.B.t; a.st = 'app'; a.u = 0; a.T1 = 14; a.gear = .2; a.q ||= new T.Quaternion(); if (!CSG.nm) K.chat('pad', 26, 'LSO', ['次の機体、進入コースよし。そのまま。', 'ラジャー・ボール。そのまま降りてきてください。']); return { set: 0, h: a.h }; }
    if (D < 900 && !free) { const w = F().orbit(a, x, z, 700, 260 + a.id % 4 * 60, 1); return w; } return { h: Math.atan2(z - a.z, x - a.x), g: clamp(((D > 4500 ? 70 : 190) - a.y) / Math.max(300, Math.min(D, 1500)) * 2, -.4, .4), v: D < 1500 ? 130 : a.T.cr };
  }

  // ───────── 毎コマ：並んでいる機体と甲板員
  function step(dt) {
    if (!cv || cv.dead) return; sync(); feed(dt); const d = hyp(W.cam.position.x - cv.x, W.cam.position.z - cv.z); if (d > 3200 || !cv.s.root.visible) return; // 艦橋の場面では、艦と一緒に甲板の物も隠す
    const left = { ...pool }, mt = F().META; for (const s of sp) { const [x, z, h, k] = s.k, t = C.ty[k]; const kind = k === 'f' ? CSG.jt() : t; if (!kind || !(left[k] > 0)) continue; left[k]--; const p = F().TY[kind].p; if (Math.abs(x - C.cats[0][0]) < 15 && Math.abs(z - C.cats[0][1]) < 9) continue; const [X, Yy, Zz] = pt(x - C.cx, yAt(x - C.cx) + mt[p].gy, z); const a = cv.h + h / 57.2958 * -1; F().parked(p, X, Yy, Zz, Math.cos(a), Math.sin(a), d); }
    if (d < 700) for (const [x, z, h, c] of crew) { if (F().me && F().me.st === 'stroke' && c === 'cy' && x > 0) { } const [X, Yy, Zz] = pt(x, C.y, z), a = cv.h + h + Math.sin(K.B.t * .8 + x) * .12; W.prop(c, X, Yy, Zz, Math.cos(a), 0, Math.sin(a), 1); } if (d < 900) { const [X, Yy, Zz] = pt(C.isl[0] - C.cx - 24, C.y, C.isl[1] - 11); W.prop('tug', X, Yy, Zz, Math.cos(cv.h), 0, Math.sin(cv.h), 1); }
  }

  // ───────── 発着艦の間のカメラ。使った時は 1 を返す
  let from = null, bt = 0;
  function view(a, dt, c) {
    const pr = VW() < VH(), st = a.st; c.clearViewOffset(); if (st === 'air' || st === 'pre') { if (st === 'pre') return 1; if (from && bt < 1.5) { bt += dt; return 0; } return 0; } if (a.dead) return 0; c.up.set(0, 1, 0); const f = F(), cam = f.cam, P = (x, y, z) => f.at(a, x, y, z), sm = (t) => t * t * (3 - 2 * t);
    if (st === 'deck' || st === 'run' || st === 'stroke') { const u = st === 'stroke' ? clamp(a.u / 2.2, 0, 1) : 0, t = a.t0 || 0, D = (pr ? 26 : 25) + u * (pr ? 13 : 8), sw = Math.sin(t * .16) * (1 - u) * .08, H = (pr ? 4.6 : 5.6) + u * 1.4, s = (pr ? 2.4 : 1.2) * (1 - u), cs = Math.cos(sw), sn = Math.sin(sw), p = P(-D * cs, H, -s - D * sn); c.position.set(p[0], Math.max(p[1], cv.s.root.position.y + C.y + 1.6), p[2]); const l = P(60, (pr ? 1.5 : -5) + u * (pr ? 6 : 10), 0), j = Math.min(W.shake, 2) * .12; c.position.x += rnd(-j, j); c.position.y += rnd(-j, j); c.lookAt(...l); W.zoom(1 - u * .1); cam.p.copy(c.position); return 1; }
    if (st === 'app') { const T1 = C.vert ? 9.6 : a.T1 || 8, u = a.u / T1; if (u < (C.vert ? .5 : .66)) { const D = pr ? 46 : 38, p = P(-D, pr ? 9 : 8, C.vert ? -9 : -6); c.position.set(...p); c.lookAt(...P(140, pr ? 2 : -8, 0)); } else { const [x, z] = C.lso, p = pt(x - C.cx + (C.vert ? -34 : -8), C.y + (C.vert ? 7 : 5), z + (C.vert ? -9 : pr ? 2 : -4)); c.position.set(...p); c.lookAt(a.x, a.y + 1, a.z); } W.zoom(C.vert && u >= .5 ? 1.15 : u >= .66 ? clamp(hyp(a.x - c.position.x, a.z - c.position.z) / 130, 1, 1.9) : 1); return 1; }
    if (st === 'trap' || st === 'svc') { const [x, z] = C.lso, p = pt(x - C.cx + (C.vert ? -34 : -8), C.y + (C.vert ? 7 : 5), z + (C.vert ? -9 : pr ? 2 : -4)); c.position.set(...p); c.lookAt(a.x, a.y + 1, a.z); W.zoom(1.05); return 1; } return 0;
  }
  return { CV, ORD, reg, won, load, start, step, launch, yield0, ready, mine, other, inbound, go, skip, land, view, sync, pt, sit, get q() { return q; }, get C() { return C; }, get cv() { return cv; }, set cv(v) { cv = v; }, get slot() { return slot; }, clear() { cv = null; q = []; slot = []; } };
})();
