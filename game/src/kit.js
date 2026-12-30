// 作戦の部品：波、漂流者、並走、砲台、機雷、味方の艦、見張りの輪、場面の終わり
const Op = (id, f) => Battle.add(id, K => { const m = f(K, K.KT); return Object.assign({ aaw: 1, sat: 1, kt: 16, cpMax: 1, code: `第 ${id} 作戦`, gauge: null, isl: [], impact: Big(K).impact, broke() { }, site() { }, CINE: {}, open() { } }, m); });
const Kit = K => {
  const { W, T, fx, clamp, rnd, wrap, mix, sm, say, chat, lines, after, tb, brg, side, loc, foe, fish, lob, missile, friend, uav, H, O, L } = K, G = {}; let ob = [];
  const reset = () => { for (const o of ob) { W.scene.remove(o); o.traverse(q => q.material && q.material.dispose()); } ob = []; };
  const shape = k => G[k] ||= W.weld(Parts.build(b => {
    if (k === 'raft') { b.lat([[2.5, 0], [2.9, .35], [2.9, .8], [2.5, 1.15]], 8, 0, 0, 18, false); b.lat([[2.6, 1], [2.2, 2.1], [1.2, 2.9], [.1, 3.1]], 19, 0, 0, 14); b.box(-3, -2.2, .8, 2, -.7, .7, 7); b.box(-.15, .15, 3, 3.9, -.15, .15, 9); }
    if (k === 'fort') { b.fr(-13, 13, -12, 12, -9, -11, 11, -10, 10, 3.2, 24); b.fr(-9, 5, -8.5, 8.5, 3.2, -8, 4, -7, 7, 5.6, 24); b.box(4.4, 5.4, 3.9, 4.9, -6, 6, 16); for (const z of [-9.4, 9.4]) b.box(-11, 9, 3.2, 4.5, z - .5, z + .5, 24); b.box(-12, -10.8, 3.2, 8.2, -.4, .4, 7); b.drum(-11.4, 0, 8, 9, 1.4, 1.4, 5, 12); b.fr(-15, -10, 6, 11, -9, -14, -11, 7, 10, 4, 24); }
    if (k === 'tur') { b.fr(-4.2, 4.6, -4, 4, 0, -3.4, 2.6, -3.1, 3.1, 3.6, 5); for (const z of [-1.4, 1.4]) { b.tube(2.4, 13.5, 1.9, z, .5, .34, 7, 10); b.tube(2.4, 5, 1.9, z, .8, .7, 5, 10); } b.box(-3.6, -1.4, 3.6, 4.4, -1, 1, 7); }
    if (k === 'post') { b.fr(-26, 26, -20, 20, -30, -22, 22, -16, 16, 0, 24); b.fr(-12, 8, -9, 9, 0, -11, 7, -8, 8, 7, 1); b.at(12, 0, 6, {}, b => { b.tower(30, 2, .6, 8, .2, [10, 15]); b.disc(1.2, 23, -1, -.6, 2.2, 15, 14); }); b.drum(-18, 9, 0, 5, 3.4, 3.4, 15, 16); }
  }));
  const mesh = (k, col, s = .01) => { const m = new T.Mesh(shape(k), W.shipMat({ pat: 0, col }, rnd(50))); m.scale.setScalar(s); m.castShadow = true; return m; }, put = o => { W.scene.add(o); ob.push(o); return o; };
  // 場面と時刻を確かめてから動かす予約
  const at = (t, f) => { const B = K.B, p = B.ph; after(t, () => { if (K.B === B && !B.over && B.ph === p) Array.isArray(f) ? lines(f) : f(); }); }, seq = l => l.forEach(([t, f]) => at(t, f));
  // ───────── 敵の波。g は守る相手（船、場所、または自艦）
  const afloat = () => K.F.filter(f => !f.dead && !f.neu);
  function atk(e, dt) {
    let g = e.goal; if (g && g.dead) { const a = afloat(); g = e.goal = a.length ? a.reduce((p, q) => Math.hypot(p.x - e.x, p.z - e.z) < Math.hypot(q.x - e.x, q.z - e.z) ? p : q) : null; } const t = g || K.P, d = Math.hypot(t.x - e.x, t.z - e.z); e.ac = (e.ac ?? rnd(2, 6)) - dt; if (e.ac > 0) return; const own = t === K.P, at = own ? null : t;
    if (e.id === 'ida') { if (d < 900) { e.ac = rnd(12, 16); fish(e, t, 2); if (!own) chat('fish', 11, 'ソーナー', [`魚雷音、${brg(e.x, e.z)}。2 本、${t.n || '味方'}に向かう！`]); } }
    else if (e.id === 'haze') { if (d < 1550 && d > 260) { e.ac = rnd(10, 14); missile({ x: e.x, y: 10, z: e.z, dx: Math.cos(e.h), dy: .6, dz: Math.sin(e.h), up: .7, v: 190, dmg: 36, sz: 1.4, at, sk: 1 }); fx.asm(e.x, 7, e.z, Math.cos(e.h), Math.sin(e.h)); Snd.at('asm', e.x, e.z, .6); if (own) UI.alert('対艦誘導弾'); } }
    else if (e.id === 'okoze') { if (d < 2500) { e.ac = rnd(15, 19); salvo(e, 4, t); } }
    else if (e.id === 'kajika') { if (d < 2000) { e.ac = rnd(5.5, 7); const i = big(e); if (i) lob(e, i, t.x + rnd(-24, 24), t.z + rnd(-24, 24), { n: 2, r: 36, dm: .22, ck: .4 }); } }
    else if (e.k === 'l' && e.id !== 'ankou') { if (d < 2500) { e.ac = e.hp < e.max * .5 ? 4.4 : 5.8; const i = big(e), q = 4 * rnd(.4, 1); if (i) lob(e, i, t.x + (t.vx || 0) * q + rnd(-25, 25), t.z + (t.vz || 0) * q + rnd(-25, 25), { n: 3, r: 42, dm: .25, ck: .42 }); } }
    else if (e.id === 'ankou') { e.ac = 9; if (K.E.filter(q => q.k === 'a' && !q.dead).length < (e.cap || 5)) { const p = loc(e, -60, 24, 0); for (let i = 0; i < 2; i++) after(i * .8, () => { if (e.dead) return; const u = uav(p[0], p[2], 30, g || K.P); u.h = e.h; fx.muzzle(p[0], 28, p[2], Math.cos(e.h), Math.sin(e.h), 1); Snd.at('msl', p[0], p[2], .8); }); } }
  }
  const big = e => { const g = e.s.items.filter(i => i.w.k === 'gun' && !i.off); return g[(e.gn = (e.gn || 0) + 1) % g.length]; };
  function salvo(e, n, t) { for (let i = 0; i < n; i++) after(i * .45, () => { if (e.dead || !K.B) return; const p = loc(e, -8 + i * 3, 9, e.side * 4), h = e.h + e.side * 1.2; missile({ x: p[0], y: p[1], z: p[2], dx: Math.cos(h) * .8, dy: .6, dz: Math.sin(h) * .8, up: 1.1, v: rnd(200, 215), dmg: 40, sz: 1.7, at: t === K.P ? null : i % 2 ? null : t, sk: 1, pop: i % 2 }); fx.asm(p[0], p[1], p[2], Math.cos(h), Math.sin(h)); Snd.at('asm', p[0], p[2], .8); }); chat('salvo', 13, 'CIC', [`${brg(e.x, e.z)}の敵、対艦誘導弾を発射。${n} 発。`, `新たな目標。${brg(e.x, e.z)}、${n} 発、突っ込んでくる！`]); UI.alert('対艦誘導弾'); Snd.play('alarm'); }
  const RD = { okoze: 1000, ida: 500, haze: 640, kajika: 1100, hata: 1500, kue: 1600, ankou: 2300 }, VM = { haze: 36, ida: 38, okoze: 20, kajika: 21, hata: 17, kue: 16, ankou: 15 }, HPS = { haze: 96, ida: 96, okoze: 850, kajika: 800, hata: 1900, kue: 2600, ankou: 1600 };
  // l：[艦級, x, z, 追加]。o.g は守る相手を返す関数
  // 水上の敵が出た時：識別 → 割り当て → 攻撃始め。ほかの無線が静かな時だけ
  function assign(l, k = 0) { const B = K.B; after(k ? 2 : 4, () => { const r = l.filter(e => !e.dead && !e.gone && !e.tru); if (K.B !== B || B.over || B.cine || r.length < 2 || B.t - (B.asg ?? -99) < 45) return; if (!UI.quiet()) return k < 8 && assign(l, k + 1); B.asg = B.t; const e = r[0], t = `方位 ${tb(e.x, e.z)}`; lines(K.pickLn('asg', [
    [['CIC', `${t}、水上目標 ${r.length}。応答なし、敵と識別。`], ['砲術士', '対水上戦闘、CIC 指示の目標。主砲、攻撃始め。']],
    ...(K.A && !K.A.out && !K.A.hold ? [[['砲術士', `{A}、ポラリス。${t} の敵、先頭は本艦が取る。後続を頼む。`], [H, '{A}、了解。後続は本艦が撃つ。']]] : []),
    [['CIC', `${t} の ${r.length} 隻、識別よし。敵です。射線に味方なし。`], ['砲術士', '近い目標から取る。主砲、攻撃始め。']]])); }); }
  function wave(l, o = {}) { l = Mob.more(l, o); const r = l.map(([id, x, z, q = {}]) => { const e = foe(id, (o.x ?? 0) + x, (o.z ?? 0) + z), hp = (q.hp || HPS[id]) * DF().hp; Object.assign(e, { id, act: atk, rd: RD[id], R: RD[id], vm: VM[id] * rnd(.94, 1.06), hp, max: hp, nom: 1, goal: o.g ? o.g() : null }, q, q.hp ? { hp, max: hp } : {}); e.v = e.vm * .8; if (e.k === 'l') e.g = e.g.slice(0, 1); return e; }); Mob.share(r, o); assign(r); return r; }
  const wn = n => Mob.on ? Math.ceil(n * 1.5) : n, wing = (n, x, z, g, o) => { n = wn(n); for (let i = 0; i < n; i++) uav(x + (i % 2) * 60 + i * 70, z + (i % 2 ? 1 : -1) * i * 55, 40 + rnd(10), g || K.P, o); }, planes = () => K.E.filter(e => e.k === 'a' && !e.dead).length, subs = () => K.E.filter(e => e.k === 'u' && !e.dead).length, ships = () => K.E.filter(e => !e.dead && !e.gone && 'sml'.includes(e.k)).length;
  // 敵の一部を、味方の艦に向かわせる
  const share = l => { l.forEach((e, i) => { if (i % 2) { const m = K.F.filter(f => f.nm && !f.dead); if (m.length) { e.goal = m[(i >> 1) % m.length]; e.gl = 1; } } }); return l; };
  // 攻撃機が使えるようになる
  function jets(t, l) { at(t, () => { K.B.stk = 1; lines(l || [[L, 'ポラリス、アルゴス 21。攻撃機ガネット 2 機を、貴艦の統制下に入れます。']]); lines(K.pickLn('jt', [[['ガネット 1', 'ポラリス、ガネット 1。F-2、2 機、対艦誘導弾 4 本ずつ。30 分いられる。'], ['砲術士', 'ガネット、ポラリス、感明よし。南で待て。目標は、こちらで割り当てる。']], [['ガネット 1', 'ポラリス、ガネット 1、到着。高度は低い。マストに気を付けて飛ぶ。'], ['砲術士', 'ガネット、感明よし。本艦の周り 3 マイルは、対空射撃区域。外で待て。']], [['ガネット 1', 'ガネット 1、チェックイン。弾は満載、燃料は半分だ。早めに頼む。'], ['砲術士', 'ガネット、ポラリス、了解。すぐに目標を割り当てる。']]])); if (!S.tj) { S.tj = 1; UI.tip('「TOT」に、攻撃機ガネット 2 機が加わる'); } }); }
  // ───────── 漂流者：艦を止めて、内火艇で拾う
  function rafts(l) { const B = K.B; B.rf = l.map(([x, z, n, o]) => { const m = mesh('raft', '#c65a1c', .021), g = put(new T.Group()); g.add(m); return { x, z, n, p: 0, m: g, l: B.night ? W.lamp(x, 7, z, 60, [2.6, .5, .2]) : null, ...o }; }); B.saved ||= 0; B.all = B.rf.reduce((a, r) => a + r.n, 0) + (B.all || 0); }
  function stepRafts(dt) {
    const B = K.B, P = K.P; for (const r of B.rf || []) {
      if (r.ok) continue; r.x += dt * 1.1; r.z += dt * .5; const y = W.height(r.x, r.z); r.m.position.set(r.x, y - .4, r.z); r.m.rotation.set(Math.sin(B.t * 1.1 + r.x) * .1, r.x, Math.sin(B.t * .9 + r.z) * .1); if (r.l) Object.assign(r.l, { x: r.x, z: r.z, k: (B.t * 1.3 + r.x | 0) % 2 ? 1 : .15 }); if (!B.night && Math.random() < dt * 4) fx.puff(r.x, 4, r.z, W.C.fire, 3, 2.4, 6); const d = Math.hypot(r.x - P.x, r.z - P.z); r.d = d;
      const near = d < P.L * .5 + 75; if (near && P.v > 13 && !B.sl1) { B.sl1 = 1; UI.tip('速力を落として、いかだのそばで止まる'); } if (near && P.v < 13 && !B.cine) {  if (!r.p) chat('boat', 6, '見張り', ['いかだ、至近。人が手を振っています！', 'いかだ、すぐ横に来ました。中に人がいます！']); r.p += dt / 3.2 * (1 + .45 * Math.min(3, P.gx?.boat || 0)); for (let i = 0; i < 2; i++) if (Math.random() < dt * 20) { const u = Math.random(); fx.wash(mix(P.x, r.x, u), mix(P.z, r.z, u)); } } else if (r.p < 1) r.p = Math.max(0, r.p - dt * .3);
      if (r.p >= 1) { r.ok = 1; r.m.visible = false; if (r.l) W.lampOff(r.l); B.saved += r.n; B.score += r.n * 60; UI.mark(`${r.n} 名　救助`, 1); Snd.play('ok'); K.M.saved?.(r); }
    }
  }
  const raftMarks = R => (K.B.rf || []).filter(r => !r.ok && (!R || r.d < R || r.seen)).map(r => ({ x: r.x, z: r.z, y: 8, n: `${r.n} 名`, v: r.p, c: '#ffd9a0', br: r.p > 0 || r.d < 900 ? 0 : 1 })), raftsLeft = () => (K.B.rf || []).filter(r => !r.ok).length;
  // ───────── 並走（洋上補給）：給油艦の横の枠に入り続ける
  function ras(dt, f, o = {}) {
    const P = K.P, B = K.B, c = Math.cos(f.h), s = Math.sin(f.h), dx = P.x - f.x, dz = P.z - f.z, l = dx * c + dz * s - (o.l || 0), w = -dx * s + dz * c, sd = o.sd || 1, w0 = f.B * f.sc * .5 + P.B * .5 + 34, W1 = 92, ok = Math.abs(l) < 78 && w * sd > w0 - 24 && w * sd < w0 + W1 && Math.abs(wrap(P.h - f.h)) < .35, k = ok ? [.3, .9, .6] : [.95, .7, .25], q = ok ? .34 : .5, R = (a, b) => [f.x + c * a - s * b * sd, f.z + s * a + c * b * sd], C = [R(-78 + (o.l || 0), w0 - 24), R(78 + (o.l || 0), w0 - 24), R(78 + (o.l || 0), w0 + W1), R(-78 + (o.l || 0), w0 + W1)];
    for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4], n = 10; for (let j = 0; j < n; j++) { if (!ok && j % 2) continue; const x0 = mix(a[0], b[0], j / n), z0 = mix(a[1], b[1], j / n), x1 = mix(a[0], b[0], (j + 1) / n), z1 = mix(a[1], b[1], (j + 1) / n); W.line(x0, W.height(x0, z0) + 1.6, z0, x1, W.height(x1, z1) + 1.6, z1, 1.4, k[0] * q, k[1] * q, k[2] * q, 0); } }
    if (ok) { const u = clamp((B.rk = (B.rk || 0) + dt) / 2, 0, 1); for (const e of [-26, 0, 26]) { const a = loc(f, (o.l || 0) + e, 22, sd * f.B * .4), b = loc(P, e, 12, -sd * P.B * .4); let p = null; for (let i = 0; i <= 10; i++) { const t = i / 10 * u, y = mix(a[1], b[1], t) - 26 * t * (1 - t), n = [mix(a[0], b[0], t), y, mix(a[2], b[2], t)]; if (p) W.line(...p, ...n, .3, .35, .33, .3, 1); p = n; } } } else B.rk = 0; return ok;
  }
  // ───────── 陸の砲台
  function fort(x, z, y, o = {}) {
    const g = put(new T.Group()), m = mesh('fort', '#8b8d82', .017), t = mesh('tur', '#6d756e', .019), tg = new T.Group(); m.material.dispose(); m.material = W.shipMat({ pat: 9, col: '#8b8d82' }, rnd(50)); tg.position.set(-2, 8.6, 0); tg.add(t); g.add(m, tg); g.position.set(x, y, z); const face = o.h ?? Math.atan2(-z, -x); g.rotation.y = -face;
    const e = { k: 'f', x, z, h: face, v: 0, vx: 0, vz: 0, alt: y - 4, gy: y + 9, hp: (o.hp || 520) * DF().hp, max: (o.hp || 520) * DF().hp, L: 52, B: 46, top: 24, sc: 1, val: 500, n: '沿岸砲台', cd: rnd(3, 7), i: { o: tg, muzzle: 24, h: 3.6 }, a: 0, s: { root: g, tilt: g, mat: m.material, items: [], place() { }, dispose() { W.scene.remove(g); } }, fires: [], ...o };
    e.stp = (e, dt) => { const [fxx, fy, fz] = [e.x, e.gy, e.z]; if (e.dead) { e.dt = (e.dt || 0) + dt; if (Math.random() < dt * 14) fx.burn(e.x + rnd(-9, 9), e.gy - 2, e.z + rnd(-9, 9), 1.1); tg.rotation.z = Math.min(.5, e.dt * .6); return; } if (K.B.over || K.B.cine) return; const P = e.aim && !e.aim.dead ? e.aim : K.P, d = Math.hypot(P.x - e.x, P.z - e.z), w = wrap(Math.atan2(P.z - e.z, P.x - e.x) - e.h - e.a); e.a += clamp(w, -.6 * dt, .6 * dt); tg.rotation.y = -e.a; e.cd -= dt; if (e.cd < 0 && d < (e.rng || 2700) && Math.abs(w) < .1) { e.cd = (e.rl || 7) * rnd(.9, 1.15); if (e.act2) e.act2(e, P, d); else lob(e, e.i, P.x + rnd(-30, 30), P.z + rnd(-30, 30), { n: 2, r: 40, dm: .3, ck: .45 }); } };
    K.E.push(e); return e;
  }
  // 島の岸で、海を向いて砲台を置ける所を探す
  function shoreAt(i, a) { const m = W.isl[i], o = m.userData; for (let r = o.r; r > o.r * .2; r -= 12) { const x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r, y = Port.land(m, x, z); if (y > 13) return [x, z, y]; } return [o.x + Math.cos(a) * o.r * .5, o.z + Math.sin(a) * o.r * .5, 20]; }
  // ───────── 機雷
  function mine(x, z, o = {}) { const e = { k: 'n', x, z, h: 0, v: 0, vx: 0, vz: 0, alt: -2, gy: 2, hp: 8, max: 8, L: 9, B: 9, top: 7, sc: 1, val: 30, n: '機雷', fires: [], s: { root: new T.Group(), tilt: null, mat: { userData: { u: { uHit: { value: 0 }, uChar: { value: 0 } } } }, items: [], place() { }, dispose() { } }, ...o }; e.stp = e => { if (e.dead) { e.gone = 1; return; } const P = K.P, y = W.height(e.x, e.z) + .5; if (Math.hypot(e.x - P.x, e.z - P.z) < 2600) W.prop('mine', e.x, y, e.z, 1, 0, 0, 4.2); for (const a of [P, ...K.F]) if (!a.dead && K.inside(a, e.x, 1, e.z, 5)) { e.dead = 1; fx.boom(e.x, 4, e.z, 2.6); fx.column(e.x, e.z, .7); Snd.at('column', e.x, e.z, .8); if (a === P) { K.wound(e.dmg || 170, e.x, 0, e.z, '機雷に触れて沈没した', 'to'); say('応急指揮所', '触雷！　触雷！'); } else K.hitF(a, 150); } }; K.E.push(e); return e; }
  // ───────── 一緒に戦う味方の艦
  const MT = { n: '味方艦', hp: 900 };
  function mate(id, o = {}) { const d = typeof id === 'string' ? Ship.blank(id) : id, a = K.agent(d, 'F'); Object.assign(a, { x: K.P.x, z: K.P.z, h: K.P.h, v: 12, vm: 38, hp: MT.hp, max: MT.hp, n: MT.n, slot: [-200, 260], uc: rnd(4, 9) }, o); a.stp = stepMate; a.s.place(a.x, a.z, a.h, 0, 0, 0); K.F.push(a); return a; }
  function stepMate(a, dt) {
    if (a.dead) return K.sinking(a, dt); if (a.mob) { Mob.sail(a, dt); return mateAct(a, dt); } const P = K.P, B = K.B; let tx, tz, v = 20; if (a.path && a.path[a.pi || 0]) { const q = a.path[a.pi || 0];[tx, tz] = q; v = a.vm * .7; if (Math.hypot(tx - a.x, tz - a.z) < 170) a.pi = (a.pi || 0) + 1; } else { const c = Math.cos(P.h), s = Math.sin(P.h); tx = P.x + c * a.slot[0] - s * a.slot[1]; tz = P.z + s * a.slot[0] + c * a.slot[1]; const d = Math.hypot(tx - a.x, tz - a.z); v = clamp(P.v + (d - 60) * .14, 3, a.vm); }
    const d = Math.hypot(tx - a.x, tz - a.z), be = d > 80 ? Math.atan2(tz - a.z, tx - a.x) : a.path ? a.h : P.h; a.h += clamp(wrap(be - a.h), -.2 * dt, .2 * dt); a.v += (v - a.v) * dt * .5; a.vx = Math.cos(a.h) * a.v; a.vz = Math.sin(a.h) * a.v; a.x += a.vx * dt; a.z += a.vz * dt; K.shore(a); a.s.place(a.x, a.z, a.h, a.v, 0, dt); mateAct(a, dt); }
  function mateAct(a, dt) {
    const B = K.B; for (const f of a.fires) if (Math.random() < .22) { const p = loc(a, f[0], f[1], f[2]); fx.burn(p[0], p[1], p[2], .5); } if (B.over || B.cine) return;
    const t = B.tg.filter(t => 'smlaf'.includes(t.k)).reduce((b, t) => { const q = Math.hypot(Battle.TX(t) - a.x, Battle.TZ(t) - a.z); return !b || q < b[1] ? [t, q] : b; }, null); if (t && t[1] < 2500) for (const i of a.s.items) { if (i.w.k !== 'gun' || i.off) continue; i.cd -= dt; const [e, D] = t, q = D / 430, px = Battle.TX(e) + e.vx * q, pz = Battle.TZ(e) + e.vz * q, [wx, , wz] = loc(a, i.x, i.y, i.z), w = wrap(Math.atan2(pz - wz, px - wx) - a.h - i.yaw - i.a); i.a = wrap(i.a + clamp(w, -dt, dt)); i.o.rotation.y = -(i.yaw + i.a); if (i.cd < 0 && Math.abs(w) < .15) { i.cd = rnd(2.2, 3.4); const [mx, my, mz] = K.muzzle(i), s = 14 + D * .02; K.shell({ sx: mx, sy: my, sz: mz, ex: px + rnd(-s, s), ey: Battle.TY(e), ez: pz + rnd(-s, s), v: 460, dmg: a.pw || 11, spl: 4, own: 1, ally: 1, cal: 100, w: 1.1 }); fx.muzzle(mx, my, mz, (px - mx) / D, (pz - mz) / D, .9); Snd.at('gun', a.x, a.z, .7); } }
    a.uc -= dt; if (a.uc < 0 && !a.nosam) { a.uc = 3.4; if (!a.fit) K.fitOut(a); const m = K.ms.filter(m => !m.own && !m.lost && (m.eng || 0) < 1 && m.t > .8 && Math.hypot(m.x - a.x, m.z - a.z) < 1700)[0]; if (m) K.vls(a, m); }
  }
  // ───────── 見つからずに通る：敵の探知の輪
  function sense(dt, l, o = {}) { const P = K.P, B = K.B; let mx = 0; for (const e of l) { if (e.dead) continue; const R = (e.sr || 900) * (.55 + .6 * clamp(P.v / (30 * K.KN), 0, 1)) * (K.I.fire ? 1.8 : 1) * (P.st > 1 ? .8 : 1) * (K.st.some(s => s.own) ? 1.7 : 1), d = Math.hypot(e.x - P.x, e.z - P.z), k = clamp(1.25 - d / R, 0, 1); mx = Math.max(mx, k); const N = 40, c = d < R * 1.12 ? [.95, .3, .16] : [.5, .42, .2]; for (let i = 0; i < N; i += 2) { const a = i / N * TAU, b = (i + 1) / N * TAU, x0 = e.x + Math.cos(a) * R, z0 = e.z + Math.sin(a) * R, x1 = e.x + Math.cos(b) * R, z1 = e.z + Math.sin(b) * R; W.line(x0, 2 + W.height(x0, z0), z0, x1, 2 + W.height(x1, z1), z1, 1.6, c[0] * .24, c[1] * .24, c[2] * .24, 0); } e.Rn = R; } B.sus = clamp((B.sus || 0) + (mx > 0 ? mx * .25 * (o.k || 1) : -.1) * dt * DF().dm, 0, 1); return B.sus; }
  // ───────── 進む道：左右の線
  function lane(P, w = 90, c = [.25, .75, .5], k = .3) { for (const s of [-1, 1]) for (let i = 1; i < P.length; i++) { const [x0, z0] = P[i - 1], [x1, z1] = P[i], D = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / D * w * s, nz = (x1 - x0) / D * w * s, n = Math.max(1, D / 70 | 0); for (let j = 0; j < n; j += 2) { const a = j / n, b = Math.min(1, (j + 1) / n), ax = mix(x0, x1, a) + nx, az = mix(z0, z1, a) + nz, bx = mix(x0, x1, b) + nx, bz = mix(z0, z1, b) + nz; if (Math.hypot(ax - K.P.x, az - K.P.z) > 1900) continue; W.line(ax, W.height(ax, az) + 1.5, az, bx, W.height(bx, bz) + 1.5, bz, 1.5, c[0] * k, c[1] * k, c[2] * k, 0); } } }
  // ───────── 話の場面
  // 僚艦のいない作戦
  function solo() { const A = K.A; A.out = 1; A.s.root.visible = false; A.x = 9e5; }
  // 艦橋の絵を手前に置いて話す。終わったら f
  function scene(st, l, f, o = {}) { const P = K.P, B = K.B; B.da = o.a ?? P.h; P.s.root.visible = false; if (K.A) K.A.s.root.visible = !o.solo && !K.A.out; UI.stage(st); K.cine('deck', 1e9, { hold: 1, talk: 1, roll: t => Math.sin(t * .62) * .02 + Math.sin(t * .37) * .011 }); after(o.t ?? 1.6, () => { if (K.B !== B) return; UI.card(null); K.talk(l, () => { if (K.B !== B) return; UI.stage(0); P.s.root.visible = true; if (K.A) K.A.s.root.visible = !K.A.out; if (B.cine && B.cine.k === 'deck') B.cine = null; f && f(); }); }); }
  // 戦いのあと：海を回りながら無線を聞いて終わる
  function calm(l, T0, o = {}) { const B = K.B; B.tEnd ||= B.t; K.sh = []; K.ms = []; K.tp = []; K.rings = []; K.I.thr = K.I.thrS = o.thr ?? .25; K.cine('orb', 1e9, { hold: 1, a0: o.a ?? rnd(6.28), o: o.o, d: o.d, y: o.y }); Snd.music(o.m ?? 'done', .8); if (o.c) { UI.card(...o.c); after(3.6, () => UI.card(null)); } const end = () => { if (K.B === B && !B.nw) K.win(0); }; after(o.c ? 3.2 : 1.4, () => T0 == null ? K.talk(l, () => after(1.2, end)) : lines(l)); if (T0 != null) after(T0, end); }
  // 沈みかけて燃えている船。動かず、敵にもねらわれない。ほかの船は、よけて通る
  function wreck(d, x, z, o = {}) {
    const f = K.friend(typeof d === 'string' ? Ship.blank(d) : d, x, z, { n: o.n || '', h: o.h || 0, v: 0, neu: 1, wk: 1, hp: 9999, max: 9999 }), roll = o.roll ?? .2, down = o.down ?? -2.4, k = o.fire ?? 1;
    f.stp = () => { f.s.down = down + Math.sin(K.B.t * .5) * .3; f.s.place(f.x, f.z, f.h, 0, roll, 0); if (Math.random() < .5 * k) { const p = loc(f, rnd(-.26, .2) * f.L, 11, rnd(-4, 4)); fx.burn(p[0], p[1], p[2], rnd(1.2, 2.4)); } if (Math.random() < .22 * k) { const p = loc(f, -.07 * f.L, 18, 0); fx.puff(p[0], p[1], p[2], W.C.dark, 14, 9, 8); } };
    return f;
  }
  // カメラの位置と、見る点（作戦の CINE の中で使う）
  const eye = (x, y, z, a, b, c) => { K.cq.set(x, y, z); K.cl.set(a, b, c); };
  return { reset, wn, share, at, seq, atk, wave, wing, planes, subs, ships, jets, salvo, big, rafts, stepRafts, raftMarks, raftsLeft, ras, fort, shoreAt, mine, mate, sense, lane, solo, scene, calm, wreck, eye, mesh, put, shape, afloat };
};
