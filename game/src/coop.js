// 特殊攻撃：水上と陸の目標に TOT、経空目標に AW AUTO、潜水艦に HATS。1 回押すと、いまの目標に合う物を始める。
// 始まると、戦闘指揮所の画面 → 発射 → 弾着までを、数カットで見せる（絵は film.js）。画面に触れると飛ばす。撃つ時機を合わせる操作は無い
const Coop = (() => {
  const { fx, clamp } = W, K = Battle.K, { rnd, wrap, after, loc, sm, mix, tb } = K, hyp = Math.hypot, $ = i => document.getElementById(i), TAU = Math.PI * 2, MAX = 2, RE = () => DF().co / (1 + .3 * (K.P?.gx?.com || 0)), left = B => Math.max(1, Math.ceil((1 - (B.coT || 0)) * RE())); // RE：1 回分がたまるまでの秒
  let open = 0, box = null, sig = '', hold = null, HS = [], last = 'tot', hk = '', ht = 0;
  // 短魚雷（頭部、胴、舵と輪、推進器）と、その減速傘。傘は後ろ（x の先）へ開く
  Object.assign(Battle.PROPS, {
    tor: b => { b.latx([[.01, 1.33], [.08, 1.3], [.13, 1.22], [.158, 1.08], [.163, .98]], 7, 0, 0, 18); b.latx([[.1645, .98], [.1645, .93]], 11, 0, 0, 18); b.latx([[.162, .93], [.162, .12]], 5, 0, 0, 18); b.latx([[.165, .12], [.165, .08]], 7, 0, 0, 18); b.latx([[.162, .08], [.162, -.82], [.14, -1], [.095, -1.17], [.05, -1.28]], 5, 0, 0, 18); for (let i = 0; i < 4; i++) b.at(0, 0, 0, { rx: i / 4 * TAU + .785 }, b => b.prism([[-1.17, .08], [-.94, .12], [-1.02, .21], [-1.17, .21]], .016, 7)); b.latx([[.2, -1.2], [.215, -1.19], [.215, -1.1], [.2, -1.09]], 7, 0, 0, 24); for (let i = 0; i < 5; i++) b.at(-1.24, 0, 0, { rx: i / 5 * TAU }, b => b.box(-.02, .02, .04, .17, -.035, .035, 17)); },
    chute2: b => { b.latx([[1, 4.0], [.93, 4.22], [.72, 4.42], [.4, 4.55], [.03, 4.6]], 22, 0, 0, 16); b.latx([[.97, 4.0], [.9, 4.2], [.68, 4.38], [.03, 4.54]], 27, 0, 0, 16); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.bar([.1, 0, 0], [4, Math.cos(a) * .98, Math.sin(a) * .98], .011, 4); } }
  });
  const top = () => MAX + (K.P?.gx?.cmax || 0), TX = t => Battle.TX(t), TY = t => Battle.TY(t), TZ = t => Battle.TZ(t), gone = t => t.k === 'p' ? t.hp <= 0 : t.dead || t.gone, dist = (a, t) => hyp(TX(t) - a.x, TZ(t) - a.z);
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

  // ───────── 加わる味方と、ねらう相手
  const ships = () => { const A = K.A; return [...(A && !A.out && !A.tow && !A.hold && A.s.root.visible ? [A] : []), ...K.F.filter(f => f.nm && !f.dead && !f.lv && f.s && f.s.d), ...Mob.live().filter(a => a.s)].slice(0, K.M.team || 6).map(a => (a.fit || K.fitOut(a), a)); };
  const nm = a => a === K.A ? K.M.an || 'あきさめ' : a === K.P && !(window.CSG && CSG.on) ? 'いしづち' : a.tag || (a === K.P ? 'いしづち' : a.n.split(' ')[0]), cn = t => window.CSG && CSG.on ? t.replace('パイク', 'マレット').replace('ウィロー', 'アスペン') : t, who1 = a => /^友軍/.test(nm(a)) ? (W.IDX[cls(a)]?.n || nm(a)).replace(/（.*/, '') : nm(a), wpn = a => Arms.of(a).ssm.n.replace(/（.*/, ''), cs = a => a === K.A ? (K.M.an || 'あきさめ') + ' 艦長' : a.tag || a.n, cls = a => a.s.d.h.id.replace('L-', '');
  const surf = () => K.E.filter(e => !e.dead && !e.gone && !e.hid && !e.tru && !e.dying && e !== K.Y && 'sml'.includes(e.k)), subs = () => K.E.filter(e => e.k === 'u' && !e.dead && e.det >= 1);
  // 水上の目標：照準中の敵か、規格外艦の弱点。照準中が小型艇で、射程内に大きい艦がいれば、そちらを選ぶ。無ければ、いちばん近い敵
  function mark() { const l = K.B.lock, ok = l && !gone(l) && (l.k === 'p' || 'smlf'.includes(l.k)), g0 = Battle.strikeAt(), g = g0 && !gone(g0) && !g0.tru ? g0 : null; if (ok && !(l.k === 's' && g && dist(K.P, g) < 4200)) return l; if (g) return g; const p = K.B.tg.find(t => t.k === 'p'); if (p && !surf().length) return p; return surf().sort((a, b) => dist(K.P, a) - dist(K.P, b))[0] || p || null; }
  const inb = () => K.ms.filter(m => !m.own && !m.dead && !m.lost && hyp(m.x - K.P.x, m.z - K.P.z) < 3600), air = () => K.E.filter(e => e.k === 'a' && !e.dead && !e.hid && e !== K.Y && hyp(e.x - K.P.x, e.z - K.P.z) < 2600).concat(Mob.A.filter(p => p.o === 'e' && !p.dead && hyp(p.x - K.P.x, p.z - K.P.z) < 1700).slice(0, 5));
  const sub = () => { const l = K.B.lock; return l && l.k === 'u' && !l.dead ? l : subs().sort((a, b) => hyp(a.ex - K.P.x, a.ez - K.P.z) - hyp(b.ex - K.P.x, b.ez - K.P.z))[0]; };
  const KIND = {
    tot: { n: 'TOT', l: 'TOT', d: '同時弾着射撃', un: 1, why: () => { const m = mark(); return !m ? '水上目標なし' : dist(K.P, m) > 4200 ? '射程外' : ships().length || K.B.stk ? '' : K.P.air ? K.P.air.idle() ? '' : '攻撃機、準備中' : K.P.ml < 1 ? '誘導弾、残弾なし' : ''; } },
    aaw: { n: 'AW AUTO', l: 'AW\nAUTO', d: '全艦自動交戦', un: 2, why: () => inb().length + air().length < 1 ? '経空目標なし' : K.M.aml && K.P.ml < 1 && !ships().length ? '誘導弾、残弾なし' : '' },
    hat: { n: 'HATS', l: 'HATS', d: 'ヘリ 2 機で対潜攻撃', un: 10, why: () => !subs().length ? '潜水艦の位置、不明' : '' }
  };
  const has = k => S.all || K.B.id >= KIND[k].un || [...S.ok, ...S.old?.ok || []].some(i => i >= KIND[k].un), kinds = () => Object.keys(KIND).filter(has), ready = () => { const B = K.B; return !!(B && !B.over && !B.cine && !B.M.quiet && B.co != null); };
  // いまの相手に合う 1 つ：弾が迫っていれば AW AUTO、潜水艦をねらっていれば HATS、ほかは TOT
  function best() { const l = K.B.lock, a = inb(), d = Math.min(9e9, ...a.map(m => hyp(m.x - K.P.x, m.z - K.P.z))), m = mark(), ok = k => k && has(k) && !KIND[k].why(); return [a.length > 3 || a.length > 1 && d < 1100 ? 'aaw' : 0, l && l.k === 'u' ? 'hat' : 0, l && l.k === 'a' && !a.length ? 'aaw' : 0, m ? 'tot' : 0, 'hat', 'aaw'].find(ok) || null; }
  // 押す前の 1 行：参加する部隊
  function who(k) { if (k === 'hat') return `${cn('ウィロー 71')}・72`; const L = ships().map(nm), n = L.length, j = K.P.air ? K.P.air.idle() ? '攻撃隊' : '' : K.B.stk ? cn('パイク') + ' 2 機' : ''; if (k === 'aaw') return n ? `対空可動 ${n + 1} 隻` : '自艦単独'; const w = n > 2 || n > 1 && j ? `${L[0]}ほか ${n - 1} 隻` : L.join('・'); return [w, j].filter(Boolean).join('、') || '自艦単独'; }

  // ───────── カット。T 長さ（実際の秒）、m 望遠、f 視点、k 戦闘の時間の進み方、cap 字幕、o2 計器の画面。設定で切れる
  const film = () => S.spm !== 0, narrow = () => VW() < VH(), cut = (T, m, f, o) => ({ t: 0, T, m, f, ...o }), chain = L => { L = L.filter(Boolean); L.forEach((x, i) => { x.nx = L[i + 1] || null; }); return L[0] || null; }, keep = () => { };
  const play = x => { if (x && K.B && !K.B.cine && !K.B.over && !(window.CSG && CSG.ctl === 'jet')) { K.B.ins = x; x.on?.(x); return true; } return false; };
  // カメラが島や岸壁の中に入らない向き。間にほかの艦が入らない向きを先に選ぶ
  const clear = (x, z) => W.isl.every(m => { const o = m.userData; return hyp(x - o.x, (z - o.z) * (o.e || 1)) > o.r * .85 + 25; }) && !(K.M.port && x < Port.QX + 60) && !(Land.on && Land.sd(x, z) > -30), way = (x, z, D, L, g) => { const ok = b => [.72, 1].every(u => clear(x + Math.cos(b) * D * u, z + Math.sin(b) * D * u)), S = [K.P, K.A, ...K.F, ...K.E, ...Mob.S].filter(a => a && a !== g && !a.gone && a.L && a.k !== 'a' && a.k !== 'u' && a !== K.Y && a.x < 5e5); const free = b => S.every(a => { const dx = a.x - x, dz = a.z - z, c = Math.cos(b), s = Math.sin(b), t = dx * c + dz * s, r = a.L * (a.sc || 1) * .5 + 16; return t < 24 || t > D + r || Math.abs(dz * c - dx * s) > r; }); return L.find(b => ok(b) && free(b)) ?? L.find(ok); };
  const brg = (a, g) => Math.atan2(TZ(g) - a.z, TX(g) - a.x), secs = () => { const R = K.B.ST; return R ? `弾着まで ${Math.max(0, R.tot - K.B.t).toFixed(1)} 秒` : ''; };
  // 高い所から全体を写す。寄れる場所が無い時の代わり
  const wide = (a, T, o) => { const L = a.L * (a.sc || 1), b = a.h + .5; return cut(T, 1.25, (q, l, u) => { const D = L * (1.15 - u * .1); q.set(a.x + Math.cos(b) * D, L * .42, a.z + Math.sin(b) * D); l.set(a.x, L * .06, a.z); }, { o: a, a, ...o }); };
  // 対艦誘導弾の発射：発射筒の舷外、低い所から見上げる。弾は手前へ抜けていく。v 1 は後ろから、敵の方を見る
  function fireCut(a, g, T, o = {}) {
    const f = a.fit.s, k = clamp(a.L / 150, .45, 1.1), sd = Math.sin(brg(a, g) - a.h) > 0 ? 1 : -1, v = o.v, at = u => v ? loc(a, f.x - mix(38, 33, u) * k, mix(11, 14, u) * k, sd * mix(17, 22, u) * k) : loc(a, f.x + mix(31, 25, u) * k, mix(5.5, 9, u) * k, sd * mix(34, 43, u) * k), p = at(.5); if (!clear(p[0], p[2])) return wide(a, T, o);
    return cut(T, 1.08, (q, l, u) => { const p = at(u), t = v ? loc(a, f.x + 26 * k, f.y + mix(3, 8, u), sd * mix(30, 44, u) * k) : loc(a, f.x - 3 * k, f.y + mix(2, 9, u), sd * a.B * .3); q.set(p[0], p[1] - a.alt, p[2]); l.set(t[0], t[1] - a.alt, t[2]); }, { o: a, a, ...o });
  }
  // 垂直発射装置：前部の発射区画を、舷側のすぐ外から見上げる
  const fore = a => a.fit.v.reduce((b, v, i) => v.x > a.fit.v[b].x ? i : b, 0);
  function vlsCut(a, T, o = {}) { const p = a.fit.v[fore(a)], k = clamp(a.L / 150, .5, 1.1), sd = o.sd || 1, at = u => loc(a, p.x + mix(19, 14, u) * k, p.y + mix(1.5, 3, u), sd * (a.B * .5 + mix(9, 13, u) * k)), c = at(.5); if (!clear(c[0], c[2])) return wide(a, T, o); return cut(T, 1.02, (q, l, u) => { const c = at(u), t = loc(a, p.x - 1, p.y + mix(4, 17, sm(0, .8, u)) * k, 0); q.set(...c); l.set(...t); }, { o: a, a, ...o }); }
  // 攻撃機：1 番機の斜め前から、2 番機を奥に入れる。誘導弾を放って離れるまで
  function jetCut(R, T, o) { let j = null; return cut(T, 1.12, (q, l, u) => { j = Battle.jets.find(v => v.S === R && !v.i) || j; if (!j) return; const c = Math.cos(j.be), s = Math.sin(j.be), e = sm(0, 1, u), A = mix(37, -13, e), b = mix(-20, -31, e); q.set(j.x + c * A - s * b, j.y + mix(-7, 5, e), j.z + s * A + c * b); l.set(j.x + c * mix(-4, 13, e), j.y + mix(1, -3, e), j.z + s * mix(-4, 13, e)); }, o); }
  // センサーの映像の指定。n 画面の左上に出す名、rt 照準の形、tk 追尾の枠を付ける物
  const ir = (n, o) => ({ k: 'ir', n, rt: 'c', ...o }), box9 = (g, f = .34) => ({ x: TX(g), y: Math.max(6, TY(g)), z: TZ(g), r: Math.max(16, (g.k === 'p' ? 26 : (g.L || 60) * (g.sc || 1) * .5)), f, l: g.tn ? 'TN ' + g.tn : '' });
  // 飛んでいる弾を、離れた所から望遠で追う。海面が後ろへ流れる
  function chaseCut(T, o) {
    let m = null, sg = 1; const sn = ir('哨戒機　光学装置', { rt: 'x', tk: () => m && { x: m.x, y: m.y, z: m.z, r: 4.6, f: .5, d: dist(m, m.tg) }, ...o.sn });
    return cut(T, 5, (q, l, u, X) => {
      if (!m || m.dead || !K.ms.includes(m)) { const L = K.ms.filter(v => v.tot && v.own && v.tg && v.t > .9).sort((a, b) => dist(a, a.tg) - dist(b, b.tg)); m = L.find(v => dist(v, v.tg) > 420 && v.y < 60) || L[L.length - 1] || m; if (m) sg = Math.sin(Math.atan2(K.P.z - m.z, K.P.x - m.x) - Math.atan2(m.dz, m.dx)) > 0 ? -1 : 1; sn.t0 = X.t; } if (!m) return;
      const r = hyp(m.dx, m.dz) || 1, c = m.dx / r, s = m.dz / r, a = 1.9 - u * .5, D = 190; X.m = mix(3.2, narrow() ? 6 : 8.5, sm(.06, .3, X.t)); q.set(m.x + (c * Math.cos(a) - s * Math.sin(a) * sg) * D, m.y + 46, m.z + (s * Math.cos(a) + c * Math.sin(a) * sg) * D); l.set(m.x + Math.sin(X.t * 9) * .35, m.y + Math.sin(X.t * 12.7) * .3, m.z + Math.cos(X.t * 7.7) * .35);
    }, { ...o, sn });
  }
  // 弾頭の画像：いちばん先を行く弾から目標を見る。落とされたら信号が切れ、次の弾の画像に替わる
  function seekCut(g, T, o) {
    let m = null, t1 = -9, n = 0; const q0 = new THREE.Vector3(0, 9, 0), l0 = new THREE.Vector3(1, 9, 0), pick = () => K.ms.filter(v => v.own && v.tot && v.tg && v.t > .9 && !v.dead).sort((a, b) => (a.tg !== g) - (b.tg !== g) || dist(a, a.tg) - dist(b, b.tg));
    const sn = ir('弾頭画像', { rt: 'x', bh: 1, z: t => t - t1 < .2 ? .62 - (t - t1) * 2 : .035, tk: () => m && { ...box9(m.tg), d: dist(m, m.tg) } });
    return cut(T, 1.25, (q, l, u, X) => {
      if (!m || m.dead || !K.ms.includes(m)) { const L = pick(), p = L[Math.min(2, L.length - 1)]; if (p) { if (m) { t1 = X.t; sn.t0 = X.t; Snd.hiss?.(.2, .1); } m = p; n++; } else if (!m) { X.cut = 1; return; } }
      if (m && K.ms.includes(m)) { const r = hyp(m.dx, m.dy || 0, m.dz) || 1, a = m.dx / r, b = (m.dy || 0) / r, c = m.dz / r, G = m.tg, D = Math.max(1, dist(m, G)), k = sm(0, .3, u) * .75; q0.set(m.x + a * 6, Math.max(4.2, m.y + .6), m.z + c * 6); l0.set(m.x + mix(a, (TX(G) - m.x) / D, k) * 400, m.y + mix(b * 400, (Math.max(5, TY(G)) - m.y) / D * 400, k), m.z + mix(c, (TZ(G) - m.z) / D, k) * 400); X.m = D > 700 ? 1.25 : 2.2; }
      q.copy(q0); l.copy(l0); X.r = Math.sin(X.t * 7.3) * .02 + Math.sin(X.t * 17) * .008;
    }, { sn, ...o });
  }
  const lostCut = (T, o) => cut(T, 1.25, keep, { k: .04, dark: 1, sn: ir('弾頭画像', { rt: 'x', bh: 1, hold: 1, hz: 24, z: t => t < .05 ? .45 : 1, lost: t => t > .1 }), on: () => Snd.hiss?.(T, .3), ...o });
  // 当たる瞬間：敵艦の横腹を、弾の来る側の低い所から。当たった所で時間をほとんど止める
  function nearCut(g, T, o) { const x0 = TX(g), z0 = TZ(g), L = (g.L || 80) * (g.sc || 1), D = clamp(L * 1.16, 96, 260) * (narrow() ? 1.2 : 1), a0 = Math.atan2(K.P.z - z0, K.P.x - x0), b = way(x0, z0, D, [.72, -.72, 1.05, -1.05, .4, -.4, 1.4, -1.4, 1.9, -1.9].map(v => a0 + v), g) ?? a0; return cut(T, 1.3, (q, l, u) => { const a = b + u * .1, x = TX(g), z = TZ(g), d = D * (1.04 - u * .1); q.set(x + Math.cos(a) * d, 6.5 + u * 2, z + Math.sin(a) * d); l.set(x, L * .06 + 4, z); }, { o: { x: x0, z: z0, L }, g, ...o }); }
  // 当たった後：少し引いて、火柱と船体の全部を入れる
  function hitCut(g, T, o) {
    const x0 = TX(g), z0 = TZ(g), p = g.k === 'p', fort = g.k === 'f', L = p ? 90 : (g.L || 80) * (g.sc || 1), a0 = Math.atan2(K.P.z - z0, K.P.x - x0), D = clamp(L * 1.85, 190, 400) * (narrow() ? 1 : 1.15), side = [g.h + 1.08, g.h - 1.08].sort((a, b) => Math.abs(wrap(a - a0)) - Math.abs(wrap(b - a0))), b0 = way(x0, z0, D, p || fort ? [a0 + .35, a0 - .35, a0] : [...side, ...[.3, -.3, .7, -.7, 1.2, -1.2, 1.8, -1.8].map(v => a0 + v)], g); if (b0 == null) return null;
    let y0 = p ? Math.max(30, TY(g) + 24) : fort ? 60 : 16, i = 0; const Y = K.Y; if (Y && !Y.hid) while (i++ < 9 && Y.s && Y.s.root && K.inside(Y, x0 + Math.cos(b0) * D, y0, z0 + Math.sin(b0) * D, 24)) y0 += 34; if (i > 9) return null;
    return cut(T, narrow() ? 1.15 : 1.5, (q, l, u) => { const b = b0 + u * .12, d = D * (.96 + u * .1), k = sm(.1, .5, u), gy = p || fort ? TY(g) : 0, x = TX(g), z = TZ(g); q.set(x + Math.cos(b) * d, y0 + k * 18, z + Math.sin(b) * d); l.set(x, gy + mix(L * .09, narrow() ? 52 : 34, k), z); }, { o: { x: x0, z: z0, L }, g, ...o });
  }
  // 迎撃：自艦の光学照準器から、向かってくる弾を望遠で追う。落ちたら、次の弾へ振る
  function eyeCut(T, o) {
    let m = null, t1 = 0, tz = 0, zi = 4, A = null; const P = K.P, D3 = m => hyp(m.x - P.x, m.z - P.z), ht = m => m.k === 'a' ? m.alt || 60 : m.y || 6, sn = ir('いしづち　光学照準器', { rt: 'x', tk: () => m && !t1 && { x: m.x, y: ht(m), z: m.z, r: m.k === 'a' ? 12 : 5, f: .7, l: m.tn ? 'TN ' + m.tn : '', d: D3(m) } });
    // 味方の弾がもうすぐ当たる物を先に、無ければ近い物を
    const next = () => { const L = [...inb().filter(m => D3(m) > 160), ...K.E.filter(e => e.k === 'a' && !e.dead && !e.hid && e !== K.Y && D3(e) < 2600)], a = K.sam.filter(s => s.t > .5 && L.includes(s.tg)).sort((a, b) => hyp(a.x - a.tg.x, a.y - a.tg.y, a.z - a.tg.z) - hyp(b.x - b.tg.x, b.y - b.tg.y, b.z - b.tg.z))[0]; return a && hyp(a.x - a.tg.x, a.z - a.tg.z) < 1100 ? a.tg : L.sort((a, b) => D3(a) - D3(b))[0] || null; };
    return cut(T, 4, (q, l, u, X) => {
      const dt = Math.max(0, X.t - tz); tz = X.t; if (m && (m.dead || m.k !== 'a' && !K.ms.includes(m))) { t1 ||= X.t; if (X.t - t1 > .55) m = null; } if (!m) { const n = next(); if (n) { m = n; t1 = 0; sn.t0 = X.t; A ||= [m.x, ht(m), m.z]; } else { X.cut = 1; if (!A) return; } }
      if (m && !t1) { const k = 1 - Math.exp(-dt * 13), n = hyp(m.x - A[0], m.z - A[2]) < 45 ? .85 : k; A[0] += (m.x - A[0]) * n; A[1] += (ht(m) - A[1]) * n; A[2] += (m.z - A[2]) * n; }
      // 立つ所：艦の縁のすぐ外。船橋や帆柱が写り込まない
      const be = Math.atan2(A[2] - P.z, A[0] - P.x), c = Math.abs(Math.cos(be - P.h)), s = Math.abs(Math.sin(be - P.h)), e = 1 / Math.max(c / (P.L * .56), s / (P.B * .75)), z = clamp(hyp(A[0] - P.x, A[2] - P.z) * (narrow() ? .007 : .0105), 1.6, 14); zi = z > zi * 1.5 ? zi * 1.41 : z < zi / 1.5 ? zi / 1.41 : zi; X.m = zi; q.set(P.x + Math.cos(be) * e, 19, P.z + Math.sin(be) * e); l.set(A[0], Math.max(1, A[1]), A[2]);
    }, { sn, ...o });
  }
  function skip() { const B = K.B; if (!B || !B.ins) return false; if (B.ins.t < .3) return true; B.ins.off?.(B.ins); B.ins = null; W.jolt = .7 * Sensor.calm; Snd.unmute(); return true; }

  // ───────── 始める時
  const T1 = 2.45, K1 = .05, brief = o2 => cut(T1, 1, keep, { k: K1, dark: 1, dk: .15, o2, on: () => { W.jolt = Sensor.calm; Snd.boot?.(); } });
  // 呼び方：何々級 → 敵巡洋艦、連邦の何々・敵の何々 → 敵何々、名前だけの物（敵司令駆逐艦、砲台など）→ そのまま
  const call = g => { const n = g.n || '敵艦'; return g.k === 'p' ? g.n || '弱点' : /級/.test(n) ? '敵' + n.split('級').pop().replace(/^改/, '') : /^(連邦|敵)の/.test(n) ? '敵' + n.replace(/^(連邦|敵)の/, '') : n; };
  const RUN = {
    // TOT：発射時刻をずらし、全弾を同じ時刻に着ける。戦闘の時間で、発射 → 並走 → 弾着が T 秒に収まる
    tot(Q) {
      const B = K.B, P = K.P, g = Q.g = mark(), sh = ships(), jet = B.stk && !P.air, far = Math.max(dist(P, g), ...sh.map(a => dist(a, g))), nP = P.air ? 0 : Math.min(sh.length ? 4 : 8, P.ml | 0), num = a => a === K.A ? 4 : a.mob ? 2 : 3, t0 = Q.film ? T1 * K1 : 0, T = P.air ? clamp(far / 400 + 2.9, 8.5, 12) : 6.6, tot = B.t + t0 + T;
      const near = g.k === 's' ? surf().filter(e => e !== g && e.k === 's' && hyp(e.x - g.x, e.z - g.z) < 1300).slice(0, 2) : [], R = B.ST = { tg: g, gs: [g, ...near], t0: B.t, tot, T, lost: 0, hit: 0, n: 0, jl: 4.35, plan: [] };
      const fire = (a, t, n, dmg) => { R.plan.push({ a, x: a.x, z: a.z, n: who1(a), w: wpn(a), v: n, t }); for (let i = 0; i < n; i++) after(t0 + t + i * .2, () => { if (K.B !== B || B.over || a.dead || a === P && P.ml < 1) return; const q = R.gs[i % R.gs.length], tg = gone(q) ? R.gs.find(e => !gone(e)) : q; if (!tg) return; if (a === P) P.ml--; R.n++; K.asm(a, tg, { tot: tot + rnd(-.16, .2), dmg, vmx: 1500 }); if (B.ins && B.ins.a === a) { const f = a.fit.s, p = loc(a, f.x, f.y + 1.8, 0); fx.deck(...p, a.h, 60); } }); };
      // 1 枚目は自艦（撃てなければ僚艦）、2 枚目は攻撃機か僚艦。ほかの艦は、その裏で撃つ
      const one = nP ? P : sh[0], two = jet ? null : sh.find(a => a !== one), tA = one ? 1.5 : 0, tB = jet ? 1.95 : two ? 1.35 : one ? 1.15 : 0, wp = (a, n) => ({ a: who1(a), b: `${wpn(a)}　${n} 発`, r: secs }); if (one) fire(one, .25, one === P ? nP : num(one), one === P || one === K.A ? 250 : 140); if (two) fire(two, tA + .2, num(two), two === K.A ? 250 : 140); for (const a of sh) if (a !== one && a !== two) fire(a, rnd(.4, 1.9), num(a), 140);
      if (jet) { K.jets(g, R); R.n += 4; R.plan.push({ x: P.x - Math.cos(brg(P, g)) * 900, z: P.z - Math.sin(brg(P, g)) * 900, n: cn('パイク') + ' 11・14', w: '93 式空対艦誘導弾', v: 4, t: T - 4.35, air: 1 }); } if (P.air) { R.air = P.air.joint(g, tot); if (R.air) R.plan.push({ x: P.x, z: P.z, n: '攻撃隊', w: Arms.of(P).air?.n || '攻撃機', v: R.air, t: Math.max(.5, T - 5), air: 1 }); }
      const big = 'pf'.includes(g.k), lead = .14, rest = T - tA - tB - lead, rT = clamp(rest, 1.4, 2.5), rA = rT > 1.9 ? .85 : 0, rB = rT - rA, t2 = `弾着 ${Film.clk(tot)}`, CA = one && fireCut(one, g, tA, { cap: wp(one, one === P ? nP : num(one)), sn: ir(`${who1(one)}　甲板監視`, { t2 }) }), CB = jet ? jetCut(R, tB, { cap: { a: cn('パイク 11'), b: 'F-2　93 式空対艦誘導弾　4 発', r: secs }, sn: ir(`${cn('パイク 14')}　照準ポッド`, { t2 }) }) : one ? fireCut(two || one, g, tB, { v: 1, cap: wp(two || one, two ? num(two) : nP), sn: ir(`${who1(two || one)}　甲板監視`, { t2 }) }) : null;
      if (Q.film) play(chain([brief(Film.tot(R)), CA, CB, rA ? chaseCut(rA, { k: rest / rT, cap: { a: '対艦誘導弾', b: '巡航', r: secs }, sn: { t2 } }) : null, seekCut(g, rB, { k: rest / rT, cap: { a: '対艦誘導弾', b: '終末誘導', r: secs } }), lostCut(.26), big ? null : nearCut(g, 1.3, { k: u => u < .32 ? 1 : .22, sn: ir('哨戒機　光学装置', { rt: 'x', tk: () => box9(g) }) }), hitCut(g, big ? 3.3 : 2.7, { k: big ? null : u => u < .2 ? .45 : 1, sn: ir('哨戒機　光学装置', { rt: 'x', tk: () => gone(g) ? null : box9(g) }) })]));
      const w = call(g); return sh.length ? [['いしづち', `各艦、「いしづち」。目標、${w}。TOT、${Film.clk(tot)}。攻撃始め。`], [cs(sh[0]), `${nm(sh[0])}、了解。ブルドッグ、${num(sh[0])}。`]] : [[K.GO(), `目標、${w}。TOT、${Film.clk(tot)}。SSM、攻撃始め。`], ['射管員', '発射用意。てー！']];
    },
    // AW AUTO：決めた時間、全部の艦が経空目標を自動で撃ち続ける
    aaw(Q) {
      const B = K.B, L = Q.arm = [K.P, ...ships()].filter(a => a.fit && a.fit.v && a.fit.v.length); Q.T = 9; Q.q = .3; Q.i = 0; Q.idle = 0; Q.all = new Set(); B.aw = Q.T; const a = L[0], b = L[1], c = q => ({ a: who1(q), b: Arms.of(q).sam.n }), D = inb().concat(air()).slice(0, 14), hot9 = inb().some(m => hyp(m.x - K.P.x, m.z - K.P.z) < 1500); // 弾が近い時は、2 隻目の発射を見せずに、照準器へ急ぐ
      if (Q.film && a) play(chain([brief(Film.aaw(Q, D, L, who1)), vlsCut(a, 1.4, { cap: c(a), k: .75, vl: 1, sn: ir(`${who1(a)}　甲板監視`) }), b && !hot9 && vlsCut(b, 1, { cap: c(b), k: .7, sd: -1, vl: 1, sn: ir(`${who1(b)}　甲板監視`) }), eyeCut(3, { k: .62, cap: { a: '迎撃', b: '対空誘導弾', r: () => `撃墜 ${Q.dn || 0}` } })]));
      return b ? [['いしづち', `全艦、${nm(K.P)}。ウェポンズ・フリー。AW AUTO、経空目標、自動交戦。`], [cs(b), `${nm(b)}、AW AUTO。バーズ・アウェイ。`]] : [[K.GO(), 'AW AUTO。経空目標、自動交戦。'], ['射管員', 'AW AUTO、作動。']];
    },
    // HATS：ヘリが空中で止まって魚雷を落とし、決めた方位へ走らせる
    hat(Q) {
      const B = K.B, P = K.P, u = Q.u = sub(), be = Math.atan2(u.ez - P.z, u.ex - P.x), t0 = Q.film ? T1 * K1 : 0; Film.want(); Q.n = 4; Q.fall = []; Q.ln = []; Q.T = 7; HS = [1, -1].map((s, i) => { const a = way(u.ex, u.ez, 290, [be + Math.PI + s * 1.15, be + Math.PI + s * .5, be + s * 1.1]) ?? be + Math.PI + s * 1.15, c = Math.cos(a), n = Math.sin(a); return { x: u.ex + c * 450, z: u.ez + n * 450, sx: u.ex + c * 450, sz: u.ez + n * 450, gx: u.ex + c * 290, gz: u.ez + n * 290, h: a + Math.PI, y: 46, r: rnd(6), g: 0, t: 0, i, B }; });
      [1.75, 1.87, 2.2, 2.32].forEach((t, i) => after(t0 + t, () => { const h = HS[i % 2]; if (B.SP !== Q || !h) return; Q.fall.push({ x: h.x + Math.cos(h.h) * 2, z: h.z + Math.sin(h.h) * 2, y: h.y - 2.4, v: 5, h, t: 0 }); Snd.at('clunk', h.x, h.z, .7); }));
      const H = HS[0], w = { a: cn('ウィロー 71'), b: 'SH-60K　短魚雷 2 本' }; if (Q.film) play(chain([brief(Film.hat(Q, HS, i => cn(`ウィロー 7${i + 1}`))),
        cut(1.6, 1.2, (q, l, u) => { const a = H.h + mix(.95, .5, u), D = mix(33, 25, u); q.set(H.x + Math.cos(a) * D, H.y + mix(-5, -2.5, u), H.z + Math.sin(a) * D); l.set(H.x, H.y + .6, H.z); }, { o: H, cap: w, sn: ir(`${cn('ウィロー 72')}　赤外線`, { tk: () => ({ x: H.x, y: H.y + 1, z: H.z, r: 11, f: .6 }) }) }),
        cut(1.7, 1.1, (q, l, u) => { const a = H.h + 2.3 - u * .2, D = mix(23, 27, u); q.set(H.x + Math.cos(a) * D, 5, H.z + Math.sin(a) * D); l.set(H.x + Math.cos(H.h) * 3, mix(H.y - .5, 6, sm(.3, .85, u)), H.z + Math.sin(H.h) * 3); }, { o: H, cap: { a: w.a, b: '短魚雷　投下' }, sn: ir(`${cn('ウィロー 72')}　赤外線`) }),
        cut(5, 1, keep, { deep: 1, sc: X => { const dt = X.t - (X.t1 ?? X.t); X.t1 = X.t; return Film.want.ok ? Film.deep(X, Q.near ?? 290, dt) : null; }, on: X => { if (!Film.want.ok) X.cut = 1; else { Snd.mute(9, 640); Snd.play('torp'); } }, off: () => Snd.unmute(), sn: { k: 'snr', n: 'ソーナー　音響画像', rt: '' }, cap: { a: '短魚雷', b: '捕捉', r: () => Q.near < 280 ? `命中まで ${(Math.max(0, Q.near - 12) / 80).toFixed(1)} 秒` : '' } })]));
      return [['いしづち', `ウィロー、「いしづち」。プロブサブ、方位 ${tb(u.ex, u.ez)}。HATS、始め。`], ['ウィロー 71', 'ウィロー 71、ディップ、ホット。ウェポン・アウェイ、短魚雷。']];
    }
  };
  // 攻撃機が撃った時
  const away = () => { if (K.B.SP) UI.first([['パイク 11', 'パイク 11、ブルーザー、4。離脱する。']]); };
  // TOT の弾が当たった所の絵。最初の 1 発で輪と破片、沈めた時に火柱と、折れる船体
  function land(m, e) {
    const B = K.B, R = B.ST, big = e === K.Y || 'pf'.includes(e.k); if (R) R.hit++; fx.boom(m.x, m.y + 3, m.z, big ? 2.1 : 1.7); Snd.at('blast', m.x, m.z, .5); if (big) fx.column(m.x, m.z, .3); if (!R || !e.L) return;
    if (!R.b1) { R.b1 = 1; if (B.ins && B.ins.g) { Film.flash(.85); W.shake = Math.max(W.shake, 1.6); } if (!big) fx.ring(e.x, e.z, clamp(e.L * 1.1, 70, 170)); fx.shards(m.x, Math.max(10, m.y + 6), m.z, big ? 14 : 18, 60, 165); }
    if (e.dead && !big && !e.b2) { e.b2 = 1; const k = clamp(e.L * (e.sc || 1) / 135, .42, 1.35), x = e.x, z = e.z; for (let i = 0; i < 4; i++) after(.03 + i * .07, () => fx.tower(x + rnd(-6, 6) * k, z + rnd(-6, 6) * k, 250 * k * (1.1 - i * .04), .24 * Math.max(.6, k))); fx.shards(x, 14, z, 12, 70, 170); snap(e); }
  }
  // 船体が 2 つに折れて、両端を上げて沈む
  function snap(e) {
    if (e.s2 || e === K.Y || !'ml'.includes(e.k) || !e.s.items.length) return; const x0 = rnd(-.05, .1) * e.L, b = e.s2 = Ship.make(e.s.d, { hm: false }), U = s => s.mat.userData.u; b.root.scale.setScalar(e.sc || 1); b.items.forEach((q, i) => { if (q.x < x0 || e.s.items[i]?.off) b.tilt.remove(q.o); }); for (const q of e.s.items) if (q.o.parent === e.s.tilt && q.x >= x0) e.s.tilt.remove(q.o);
    U(e.s).uCt.value.set(x0, 1); U(b).uCt.value.set(x0, -1); U(b).uChar.value = U(e.s).uChar.value; e.snap = { x0, t: 0 };
  }
  function sink(e, dt) {
    const q = e.snap; e.dt += dt; q.t += dt; const u = sm(0, 1, q.t), v = Math.max(0, q.t - .9), a = .25 * u + v * .05; e.down = -2 * u - Math.pow(v, 1.6) * .5; for (const [s, k] of [[e.s, -1], [e.s2, 1]]) { s.down = e.down; s.pitchK = k * Math.min(1.1, a * (k > 0 ? 1.15 : .9)); s.place(e.x, e.z, e.h, 0, (e.roll || 0) + k * .06 * u, dt); }
    if (e.dt < 9 && Math.random() < dt * 15) { const p = loc(e, q.x0 + rnd(-16, 16), 5, rnd(-5, 5)); fx.burn(p[0], Math.max(3, p[1] + e.down), p[2], 1.2); } if (e.dt < 11 && Math.random() < dt * 24) { const p = loc(e, q.x0 + rnd(-24, 24), 0, rnd(-10, 10)); fx.puff(p[0], 1, p[2], W.C.white, rnd(4, 8), 1.8, rnd(2, 6)); } if (e.dt > 13) e.gone = 1;
  }

  // ───────── 進み方
  const STEP = {
    tot(Q) {
      const B = K.B, R = B.ST; if (!R) return end(Q); const g = R.tg, q = R.tot - B.t, x = Q.x, name = g.n || '敵艦', all = Math.max(R.hit, R.n + (R.air ? CSG.J?.n || 0 : 0)), c = B.ins; Q.f = 1 - clamp(q / R.T, 0, 1); if (q < 3.4 && !x.a) { x.a = 1; if (!c) UI.first([['射管員', '弾着、スタンバイ。']]); }
      // 当たる直前に音を落とし、最初の 1 発で戻す
      if (c && c.g && q < .32 && !x.m) { x.m = 1; Snd.mute(.42); } if (!Q.film && q < .9 && !x.b && !gone(g)) { x.b = 1; R.sl = 1; if (B.lock?.k !== 'u') B.lock = g; K.cam.hot = 2.6; K.cam.off = null; }
      if (q < -.55) { const d = R.gs.filter(e => e.k !== 'p' && e.dead).length, hp = Math.max(1, Math.ceil(g.hp / g.max * 100)); Film.result({ l: '命中', a: R.hit, b: all || null, n: name, r: d > 1 ? `${d} 隻撃沈` : gone(g) && !R.hit ? '弾着前に沈没' : gone(g) ? 'pf'.includes(g.k) ? '破壊' : '撃沈' : R.hit ? `残存 ${hp}%` : '命中なし', m: R.lost ? `被撃墜 ${R.lost}` : '', ok: gone(g) }, x.res ? 0 : 3); x.res = 1; }
      if (q < -1.5 && !x.r) { x.r = 1; const w = gone(g), p = 'pf'.includes(g.k); UI.first([['CIC', w && !R.hit ? '目標、弾着前に沈没。残弾、海没。' : w ? `弾着。命中 ${R.hit}。${p ? '目標、沈黙。' : '目標、撃沈。'}` : R.hit ? `弾着。命中 ${R.hit}。目標、${p ? '健在' : 'なお航行中'}。` : '命中なし。全弾、撃墜された模様。']]); } if (q < -2.2) end(Q);
    },
    aaw(Q, dt) {
      const B = K.B, P = K.P, X = B.ins; if (X && X.o2) { Q.t = 0; return; } B.aw = Math.max(0, Q.T - Q.t); Q.f = Q.t / Q.T; const M = inb().filter(m => m.t > .12), A = air(); for (const m of M) Q.all.add(m); for (const a of A) Q.all.add(a); const lim = X && X.vl ? 4 : X ? 3 : 2, to = a => hyp(a.x - P.x, a.z - P.z);
      if ((Q.q -= dt) < 0 && Q.t < Q.T) { Q.q = X && X.vl ? .13 : .15; const m = M.concat(A).filter(m => (m.eng || 0) < lim).sort((a, b) => (a.eng || 0) - (b.eng || 0) || (a.k === 'a') - (b.k === 'a') || to(a) - to(b))[0], N = Q.arm.filter(a => !a.dead && !a.wd), c = X && X.a, a = c || N[Q.i % Math.max(1, N.length)]; Q.i++; if (m && a && (a !== K.P || !K.M.aml || (K.P.ml > 0 && K.P.ml--))) K.vls(a, m, c ? fore(a) : undefined); }
      Q.idle = M.length || A.some(a => !a.mob) ? 0 : Q.idle + dt; const S0 = [...Q.all], sh = S0.filter(m => m.k !== 'a'), dn = sh.filter(m => m.dn).length, hit = sh.filter(m => m.dead && !m.dn).length, ac = S0.filter(m => m.k === 'a' && m.dead).length; Q.dn = dn + ac;
      if (Q.t > Q.T || Q.t > 2.8 && Q.idle > .9 && !X) { const left = M.length, n = dn + hit; Film.result(n ? { l: '撃墜', a: dn, b: n, n: 'AW AUTO', r: hit ? `突破 ${hit}` : left ? `残り ${left}` : '全目標撃墜', m: ac ? `敵機 ${ac}` : '', ok: !hit && !left } : { l: '撃墜', a: ac, b: null, n: 'AW AUTO', r: ac ? '敵機撃墜' : '目標なし', m: '', ok: !!ac }, 3); UI.first([['CIC', `${Q.dn ? `撃墜 ${Q.dn}。` : ''}${left ? `残り ${left}。交戦を続ける。` : '新たな目標なし。AW AUTO、解除。'}`]]); end(Q); }
    },
    hat(Q, dt) {
      const B = K.B, u = Q.u, x = Q.x, L = K.AS.lt.filter(m => m.hs === Q); for (let n = Q.fall.length - 1; n >= 0; n--) { const f = Q.fall[n]; f.t += dt; f.v += (16 - f.v) * dt; f.y -= f.v * dt; { const n = clamp(f.t * 1.6, 0, 1), c = Math.cos(f.h.h), s = Math.sin(f.h.h), l = hyp(1 - n * .72, n), a = (1 - n * .72) / l, b = -n / l; W.prop('tor', f.x, f.y, f.z, c * a, b, s * a, 1.35); if (f.t > .3) W.prop('chute2', f.x - c * a * 1.8, f.y - b * 1.8, f.z - s * a * 1.8, -c * a, -b, -s * a, 1.1 * Math.min(1, (f.t - .3) * 4.5), 0); } if (f.y < .5) { Q.fall.splice(n, 1); const q = hyp(u.ex - f.x, u.ez - f.z) / 80, h = Math.atan2(u.ez + (u.vz || 0) * q - f.z, u.ex + (u.vx || 0) * q - f.x); fx.splash(f.x, f.z, 2.2); Snd.at('splash', f.x, f.z, 1); if (!x.w) { x.w = 1; Snd.at('torp', f.x, f.z); } K.AS.light(f.x, f.z, u, K.P, { hs: Q, h }); Q.ln.push([f.x, f.z, h]); Q.at ??= B.t + q; } }
      // 魚雷の針路を、海面に破線で引く
      if (!B.ins) for (const [a, b, h] of Q.ln) { const c = Math.cos(h), s = Math.sin(h); for (let d = 10; d < 280; d += 26) { const x0 = a + c * d, z0 = b + s * d, x1 = x0 + c * 13, z1 = z0 + s * 13; W.line(x0, W.height(x0, z0) + 1.2, z0, x1, W.height(x1, z1) + 1.2, z1, .8, .16, .34, .27, 0); } }
      Q.f = Q.at ? 1 - clamp((Q.at - B.t) / 4, 0, 1) : 0; const near = Math.min(9e9, ...L.map(m => hyp(m.x - u.x, m.z - u.z))); if (L.length) Q.near = near;
      // 命中：水中から海面へ切り替え、盛り上がりと水柱をもう 1 度見せる
      if ((near < 17 || Q.hit) && !x.b) { x.b = 1; Snd.unmute(); if (Q.film && (B.ins ? B.ins.deep : 1)) { const P = K.P, a0 = Math.atan2(P.z - u.z, P.x - u.x), b0 = way(u.x, u.z, 150, [a0 + .3, a0 - .3, a0 + 1.2, a0 - 1.2]) ?? a0; if (B.ins) Film.flash(.9); play(cut(3, 1, (q, l, k) => { const a = b0 + k * .12, D = 158 * (narrow() ? 1 : .92); q.set(u.x + Math.cos(a) * D, 10 + k * 6, u.z + Math.sin(a) * D); l.set(u.x, mix(6, narrow() ? 34 : 25, sm(.08, .4, k)), u.z); }, { o: { x: u.x, z: u.z }, k: k => k < .3 ? .6 : 1, sn: ir(`${cn('ウィロー 72')}　赤外線`, { rt: 'x' }) })); after(.22, () => { fx.dome(u.x, u.z, .95); Snd.at('deep', u.x, u.z, 1); }); after(.62, () => { fx.column(u.x, u.z, .8); fx.column(u.x + 14, u.z - 9, .5); Snd.at('column', u.x, u.z, 1.1); W.shake = Math.max(W.shake, .8); }); } }
      const all = Q.hit + Q.miss >= Q.n; if (Q.hit && (!B.ins || B.ins.t > .7)) { Film.result({ l: '命中', a: Q.hit, b: Q.n, n: u.n || '潜水艦', r: u.dead ? '撃沈' : `残存 ${Math.max(1, Math.ceil(u.hp / u.max * 100))}%`, m: '', ok: u.dead }, x.res ? 0 : 3); x.res = 1; }
      if ((all || Q.t > 13) && (Q.z = (Q.z || 0) + dt) > .9) { if (B.ins && B.ins.deep) { B.ins.cut = 1; Snd.unmute(); } if (!Q.hit) Film.result({ l: '命中', a: 0, b: Q.n, n: u.n || '潜水艦', r: '命中なし', m: '' }, 2.6); UI.first([['ソーナー', Q.hit ? `命中音、${Q.hit}。${u.dead ? '' : '推進器音、継続中。'}` : '命中音なし。魚雷、目標を失探。']]); end(Q); }
    }
  };
  function end(Q) { const B = K.B; if (B && B.SP === Q) { B.SP = null; B.aw = 0; } }
  function run(k) {
    if (!ready() || !KIND[k]) return false; const B = K.B, q = KIND[k]; if (B.SP || B.ST || !has(k) || q.why() || B.co < 1) { Snd.play('ng'); return false; }
    B.co--; B.coN = (B.coN || 0) + 1; close(); Snd.play('ok'); UI.mark('', 1); const Q = B.SP = { k, t: 0, f: 0, x: {}, hit: 0, miss: 0, n: 0, film: film() && !(window.CSG && CSG.ctl === 'jet') }; UI.first(RUN[k](Q)); return true;
  }

  // ───────── 押す：すぐ離せば今の 1 つを始める。押し続けると、3 つから選ぶ札を出す
  function press(off) { hold = !off && ready() ? { t: performance.now(), k: 0, b: best() && last } : null; }
  function release() { const h = hold; hold = null; if (h && !h.k) tap(h.b); }
  function tap(b) { if (!ready()) return; if (open) return close(); const B = K.B, k = b && has(b) && !KIND[b].why() ? b : best(), no = t => { Snd.play('ng'); UI.tip(t); }; if (B.SP || B.ST) return Snd.play('ng'); if (B.co < 1) return no(`協同攻撃、準備中。あと ${left(B)} 秒`); if (!k) { const q = K.M.asw && has('hat') ? 'hat' : 'tot'; return no(`${KIND[q].n}　${KIND[q].why() || '使用不可'}`); } run(k); }
  function show() { if (!ready()) return; $('hud').classList.add('pick'); open = 1; sig = ''; K.B.coO = 0; draw(); box.hidden = false; Snd.play('click'); }
  function close() { if (open) $('hud').classList.remove('pick'); open = 0; hold = null; if (box) box.hidden = true; const e = $('spx'); if (e) { e.hidden = true; $('hud').classList.remove('hnt'); } }
  function draw() { box ||= $('cop'); const B = K.B, b = best(), L = kinds().map(k => [k, KIND[k].why() || (B.SP || B.ST ? '攻撃中' : B.co < 1 ? '準備中' : ''), k === b]), q = JSON.stringify(L); if (q === sig) return; sig = q; box.replaceChildren(...L.map(([k, w, on]) => { const e = el('button', (w ? 'no' : '') + (on ? ' hot' : '')), d = el('small'); e.disabled = !!w; Wrap.put(d, w || KIND[k].d); e.append(el('b', '', KIND[k].n), d); e.addEventListener('pointerdown', v => { v.preventDefault(); run(k); }); return e; })); }
  // 攻撃が終わるまでの秒。低い縦画面では、計器の中に行を置く場所が無いので、ボタンの中に出す
  const cnt = () => { const B = K.B, Q = B.SP; return Q.k === 'tot' ? B.ST ? B.ST.tot - B.t : 0 : Q.k === 'aaw' ? Q.T - Q.t : Q.at ? Q.at - B.t : 1; }, tiny = () => VH() < 700 && VH() > VW();
  // 低い横画面で、無線の帯が長くて秒の行に届く時も、ボタンの中に出す。帯の上の端は、無線の文が替わった時だけ測る
  let inB = 0, rN = null, rY = 1e9; const radTop = () => { const c = $('rad').firstChild?.firstChild?.children[1]?.firstChild || null; if (c !== rN) { rN = c; rY = c ? $('rad').offsetTop : 1e9; } return rY; };
  // ボタンに出す中身と、その横の 1 行
  function tag() { const B = K.B, Q = B.SP, b = ready() ? best() : null; if (b) last = b; else if (!Q && K.M.asw && has('hat') && !surf().length) last = 'hat'; const k = Q ? Q.k : last, n = B.co || 0, ok = !Q && !B.ST && n > 0 && b; return { l: KIND[k].l, n: Q && (tiny() || inB) && cnt() > .05 && (Q.k !== 'hat' || Q.at) ? `${Math.ceil(cnt())} 秒` : n || Q || B.ST ? n : `${left(B)} 秒`, i: { tot: 'co', aaw: 'awa', hat: 'hat' }[k] || 'co', sp: 1, al: `協同攻撃 ${KIND[k].n}`, k: Q ? Q.f : n >= top() ? 1 : B.coT || 0, on: !!(ok || Q || open), no: !ok && !Q, hot: !!(ok && ht > 0 && (B.t * 3 | 0) % 2 === 0) }; }
  function hint() { const B = K.B, e = $('spx'), dt = Math.max(0, B.t - (hint.t ?? B.t)); hint.t = B.t; const b = ready() && !B.SP && !B.ST && B.co > 0 && !open && B.t > 5 ? best() : null, k = b ? b + who(b) : '', wait = Film.busy || !!$('tip').firstChild || !!$('mk').querySelector('small') || $('app').classList.contains('land') && !!$('rad').firstChild; /* 横画面では、無線の帯と同じ所に出る */ if (b !== hk) { hk = b; if (b) ht = 5; } if (!wait) ht = Math.max(0, ht - dt); const on = !!b && ht > 0 && !wait; if (on && e.dataset.k !== k) { e.dataset.k = k; Wrap.put(e, `${KIND[b].n}　${who(b)}`); hint.h = 0; } if (e.hidden === on) { e.hidden = !on; $('hud').classList.toggle('hnt', on); hint.h = 0; } if (on && !hint.h) { hint.h = e.offsetHeight; $('hud').style.setProperty('--xh', hint.h + 'px'); } }
  // 計器の中の 1 行。カットの間は出さない
  function hud(g, { cx, cy, w, land, np, low = 0 }) {
    const B = K.B, Q = B.SP, { txt } = Pad; inB = 0; if (!Q || B.ins || tiny()) return; const x = w < 350 ? cx - 32 : cx, busy = B.adv || np || B.inb && B.inb.length, y = cy + (land ? Math.max(B.adv ? 63 : 52, low) : B.adv ? 112 : busy ? 98 : 76) + ($('mk').firstChild ? 30 : 0), q = cnt(); if (land && y + 10 > radTop()) { inB = 1; return; } if (q <= .05) return; txt(g, Q.k === 'tot' ? `TOT　弾着まで ${Math.ceil(q)} 秒` : Q.k === 'aaw' ? `AW AUTO　残り ${Math.ceil(q)} 秒　撃墜 ${Q.dn || 0}` : Q.at ? `HATS　命中まで ${Math.ceil(q)} 秒` : 'HATS　ヘリ、進入中', x, y + 4, '#cfe9da', '500 13px N,L,J,"Hiragino Sans","Noto Sans CJK JP",sans-serif', 'center', 4);
  }

  // ───────── 毎フレーム
  function helos(dt) {
    for (let n = HS.length - 1; n >= 0; n--) { const h = HS[n]; if (h.B !== K.B) { HS.splice(n, 1); continue; } h.t += dt; h.r += dt * 23; if (h.t < 6.4) { const u = 1 - Math.pow(1 - clamp(h.t / 1.5, 0, 1), 2.2); h.x = mix(h.sx, h.gx, u); h.z = mix(h.sz, h.gz, u); h.y += (17 - h.y) * dt * 2.4; h.g += ((h.t < 1.4 ? .16 : .02) - h.g) * dt * 3; h.x += Math.sin(h.t * 1.7 + h.i) * .5; h.y += Math.sin(h.t * 2.1 + h.i) * .02; } else { h.v = (h.v || 0) + dt * 22; h.h += dt * (h.i ? .5 : -.5); h.g += (-.16 - h.g) * dt * 2; h.x += Math.cos(h.h) * h.v * dt; h.z += Math.sin(h.h) * h.v * dt; h.y += dt * 9; if (h.t > 15) { HS.splice(n, 1); continue; } }
      const c = Math.cos(h.h), s = Math.sin(h.h), S1 = 1.35; W.helo('ph', h.x, h.y, h.z, c, h.g, s, S1, h.r); if (h.y < 30) for (let i = 0; i < 3; i++) if (Math.random() < dt * 34) { const a = rnd(6.28), r = rnd(6, 15); fx.spray(h.x + Math.cos(a) * r, .8, h.z + Math.sin(a) * r, Math.cos(a) * 15, rnd(1, 4), Math.sin(a) * 15, 1.3); } if ((h.sn = (h.sn || 0) - dt) < 0) { h.sn = 2.5; Snd.at('heli', h.x, h.z, .8); } }
  }
  function step(dt) {
    const B = K.B; if (!B) return close(); if (B.coT == null) { B.co ??= 1; B.coT = 0; B.spt = B.t; } const g = Math.max(0, B.t - (B.spt ?? B.t)); B.spt = B.t;
    if (!B.over && !B.cine && B.co < top()) { B.coT += dt / RE() + ((B.kills || 0) - (B.coK || 0)) * .05; if (B.coT >= 1) { B.co++; B.coT = 0; } } B.coK = B.kills || 0; if (B.co >= top()) B.coT = 0; if (B.stk && !B.coS) { B.coS = 1; B.co = Math.min(top(), B.co + 1); }
    if (!B.coN0 && B.t > 16 && !B.cine && !B.over && !B.M.quiet) { B.coN0 = 1; const q = Object.values(KIND).find(k => k.un === B.id && B.id > 1); if (q && !S.ok.includes(B.id)) UI.tip(`協同攻撃「${q.n}」使用可能　${q.d}`); }
    const Q = B.SP; if (Q) { Q.t += g; if (B.over || B.cine) { B.ins = null; end(Q); } else if (g > 0) STEP[Q.k](Q, g); } if (B.ST && (B.t - B.ST.tot > 2.1 || B.over)) B.ST = null; if (B.over || B.cine) B.ins = null; helos(g);
    if (hold && !hold.k && performance.now() - hold.t > 420) { hold.k = 1; show(); } if (open) { if (!ready()) close(); else { B.coO += dt; if (B.coO < 1.2) B.sl = Math.max(B.sl, .1); if (B.coO > 6) close(); else draw(); } } if (K.I.co) { K.I.co = 0; tap(); }
  }
  function reset() { HS = []; hk = ''; ht = 0; hint.t = null; last = 'tot'; Film.reset(); if ($('spx')) { $('spx').hidden = true; $('hud').classList.remove('ins'); } close(); }
  const s0 = Battle.step, x0 = Battle.stop, a0 = Battle.start; Battle.start = (...a) => { reset(); return a0(...a); }; Battle.step = dt => { s0(dt); step(dt); }; Battle.stop = () => { reset(); x0(); };
  // 戦闘機から見た TOT の弾着（csg.js が呼ぶ）
  const strike = g => { const B = K.B; if (!film() || !B || B.ins || B.cine || B.over) return false; const X = hitCut(g, 2.5, { k: u => u < .2 ? .45 : 1, sn: ir('照準ポッド', { rt: 'x' }) }); if (!X) return false; B.ins = X; X.on?.(X); return true; };
  return { strike, tap, run, best, close, show, press, release, skip, land, away, sink, tag, hint, hud, KIND, has, ready, get open() { return open; }, get MAX() { return top(); }, get helos() { return HS; } };
})();
