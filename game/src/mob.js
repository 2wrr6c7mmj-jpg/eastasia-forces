// にぎやかな海：味方の隊列、空戦、対艦攻撃、補給のヘリコプター。数は作戦ごとの表で決める
const Mob = (() => {
  const { clamp, rnd, fx } = W, K = Battle.K, { wrap, chat, lines, after, brg, tb } = K, TAU = Math.PI * 2, pick = a => a[Math.random() * a.length | 0];
  const NM = { m: 'ベガ 6', h: 'アルタイル 6', s: 'カペラ 6', g: 'リゲル 6' }, CL = { m: 'L-JP-cls-akizuki', h: 'L-US-cls-DDG51-III', s: 'L-JP-cls-mogami', g: 'L-KR-cls-KDX-II' }, SL = { m: [420, -430], h: [180, 560], s: [-240, -620], g: [760, 210] };
  // s 味方の艦、f 味方の戦闘機、e 敵機、n 敵機の控え、t 始まる時刻（秒）。話の都合で 1 隻だけの作戦と、潜水艦を聴く作戦には置かない
  const TAB = {
    1: { s: 'm', f: 4, e: 5, n: 8, t: 70 }, 2: { s: 'mh', f: 4, e: 6, n: 10, t: 14 }, 4: { s: 'm', f: 4, e: 6, n: 10, t: 16 }, 5: { s: 's', f: 4, e: 4, n: 6, t: 24 }, 7: { s: 'ms', f: 4, e: 6, n: 10, t: 18 }, 9: { s: 'mh', f: 4, e: 6, n: 10, t: 26 },
    10: { s: 's', f: 6, e: 5, n: 8, t: 14 }, 11: { s: 'mhg', f: 6, e: 6, n: 12, t: 16 }, 12: { s: 'mh', f: 6, e: 9, n: 18, t: 12 }, 13: { s: 'mh', f: 6, e: 7, n: 14, t: 22 }, 15: { s: 'sg', f: 4, e: 6, n: 10, t: 20 }, 17: { s: 'mh', f: 6, e: 5, n: 10, t: 18 }, 18: { s: '', f: 6, e: 9, n: 20, t: 14 },
    24: { s: '', f: 6, e: 7, n: 16, t: 36, x: 1 }, 25: { s: '', f: 8, e: 10, n: 26, t: 16 }, 26: { s: '', f: 10, e: 12, n: 30, t: 12 }, 27: { s: 'mhs', f: 6, e: 8, n: 18, t: 20 }, 28: { s: '', f: 10, e: 12, n: 30, t: 14 }, 29: { s: '', f: 8, e: 10, n: 26, t: 12 }
  };
  // 補給を呼べない作戦：沈んだことになっている間と、最後の 1 対 1
  const LONE = [6, 8, 16, 19, 20, 21, 22, 23, 30];
  let on = 0, T = null, t = 0, S = [], A = [], R = [], C = [], pf = 0, pe = 0, nf = 0, ne = 0, td = {}, fh = 0, H = null, id = 0, km = {};
  const need = i => TAB[i] ? [...TAB[i].s].map(k => CL[k]) : [], live = () => S.filter(a => !a.dead && !a.wd);
  const gfx0 = () => W.q === 0, q0 = () => gfx0() ? .6 : 1;
  // ───────── 始まりと終わり
  function start(i, ph) {
    stop(); id = i; T = TAB[i]; t = 0; km = {}; const P = K.P; fh = P.h; H = null; td = { shell: 6, run: rnd(9, 13), stk: rnd(20, 26), sup: 0, spf: 0, spe: 4, hs: 0 }; if (!T) return; on = 1; pf = Math.round(T.f * q0()); pe = Math.round(T.e * q0()); nf = pf * 2; ne = T.n; if (ph > 1) t = Math.max(0, T.t - 4);
    for (const k of T.s) { const [u, w] = SL[k], c = Math.cos(P.h), s = Math.sin(P.h), a = K.KT.mate(CL[k], { n: NM[k], slot: [u, w], x: P.x + c * u - s * w, z: P.z + s * u + c * w, h: P.h, v: Math.max(10, P.v), vm: 54, hp: 1500, max: 1500, mob: 1, pw: 6, kk: k, sc2: rnd(16, 24), as: rnd(5, 11) }); K.F.pop(); K.fitOut(a); S.push(a); }
  }
  function stop() { for (const a of S) a.s.dispose(); S = []; A = []; R = []; C = []; on = 0; T = null; if (H) { H = null; } }
  // ───────── 隊列：自艦の向きをゆっくり追い、近づきすぎたら離れる
  function sail(a, dt) {
    const P = K.P, B = K.B, c = Math.cos(fh), s = Math.sin(fh), [u, w] = a.wd ? [-2600, a.slot[1] * 2.4] : a.slot; let tx = P.x + c * u - s * w, tz = P.z + s * u + c * w; const d = Math.hypot(tx - a.x, tz - a.z), dp = Math.hypot(P.x - a.x, P.z - a.z); let be = d > 90 ? Math.atan2(tz - a.z, tx - a.x) : fh, v = clamp(P.v + (d - 80) * .12 * Math.cos(wrap(be - a.h)), 4, a.vm);
    for (const o of [P, K.A, ...S, ...K.F]) if (o && o !== a && !o.dead) { const q = Math.hypot(o.x - a.x, o.z - a.z), l = (o.L + a.L) * .62 + 30; if (q < l) { be = Math.atan2(a.z - o.z, a.x - o.x); if (o === P) v = Math.min(v, 14); } } if (dp < 200 && Math.abs(wrap(Math.atan2(P.z - a.z, P.x - a.x) - a.h)) < .5) v = Math.min(v, 9);
    const e = wrap(be - a.h); a.om = (a.om || 0) + (clamp(e, -.17, .17) - (a.om || 0)) * dt * .9; a.h += a.om * dt; a.v += (v - a.v) * dt * .4; a.vx = Math.cos(a.h) * a.v; a.vz = Math.sin(a.h) * a.v; a.x += a.vx * dt; a.z += a.vz * dt; K.shore(a); a.s.place(a.x, a.z, a.h, a.v, -a.om * .35, dt); if (B.over || B.cine) return;
    if (a.uc > 3.2) a.uc = rnd(5.5, 8); if (!a.wd) K.ciws(a, dt); const E = K.E.filter(e => !e.dead && !e.hid && !e.tru && 'sml'.includes(e.k) && e !== K.Y);
    // 対艦誘導弾
    if ((a.sc2 -= dt) < 0 && !a.wd) { a.sc2 = rnd(20, 32); const g = E.filter(e => e.k !== 's').concat(E).find(e => Math.hypot(e.x - a.x, e.z - a.z) < 2900); if (g) { const f = a.fit.s, sd = Math.sin(Math.atan2(g.z - a.z, g.x - a.x) - a.h) > 0 ? 1 : -1; for (let i = 0; i < 2; i++) after(i * .6, () => { if (a.dead || g.dead || !K.B || K.B.over) return; const p = K.loc(a, f.x + i * 2, f.y + 1.6, sd * a.B * .2), h = a.h + sd * 1.2, dx = Math.cos(h) * .84, dz = Math.sin(h) * .84; K.missile({ x: p[0], y: p[1], z: p[2], dx, dy: .54, dz, up: 1, v: 262, dmg: 34, sz: 1.4, tg: g, own: 1, ally: 1, sk: 1, pop: i, bk: 'ssmb', dk: 'ssmd' }); fx.asm(...p, dx, dz); Snd.at('asm', p[0], p[2], .7); }); say(a, 'ssm', 20, SHIP.ssm); } }
    // 敵機へ対空誘導弾
    if ((a.as -= dt) < 0 && !a.wd) { a.as = rnd(8, 14); const g = near(a.x, a.z, 'e', 1700); if (g && !(g.ms > 0)) { const q = a.fit.v[0], p = K.loc(a, q.x + rnd(-3, 3), q.y + .4, rnd(-2, 2)); R.push({ x: p[0], y: p[1], z: p[2], dx: 0, dy: 1, dz: 0, sp: 60, t: 0, q: g, k: 'f', hit: Math.random() < .55, f: 0, up: .55, pk: 'essm', sc: 1.5 }); g.ms = 3; fx.vls(...p, .6); Snd.at('essm', p[0], p[2], .7); say(a, 'sam', 26, SHIP.sam); } }
  }
  const say = (a, k, cd, pool) => chat('mb' + k, cd, a.n, pool);
  function hit(f, dmg, x, y, z) {
    f.hp -= dmg * .7; f.s.mat.userData.u.uHit.value = .3; if (f.fires.length < 2 && dmg > 14 && Math.random() < .35) f.fires.push([rnd(-.3, .3) * f.L, 9, 0, .8]); if (dmg > 18) say(f, 'hit', 15, SHIP.hit);
    if (f.hp < f.max * .3 && !f.wd) { f.wd = 1; f.hp = Math.max(f.hp, 60); lines([[f.n, pick(SHIP.out)]]); } if (f.wd) f.hp = Math.max(f.hp, 60);
  }
  // ───────── 敵の波を増やし、半分を味方の艦へ向ける
  const more = (l, o) => { if (!on || !live().length || o.g || l.length < 2 || l.some(q => q[3] && (q[3].ace || q[3].boss2))) return l; const L = l.filter(q => ['haze', 'ida'].includes(q[0])); return l.concat(L.slice(0, Math.min(2, Math.ceil(L.length / 2))).map(([i, x, z], n) => [i, x + 180 + n * 90, z + (n ? 230 : -230)])); };
  const share = (r, o) => { if (!on || o.g) return; const L = live(); if (L.length) r.forEach((e, i) => { if (i % 2 && !e.goal && !e.ace) { e.goal = L[(i >> 1) % L.length]; e.gl = 1; } }); };
  // ───────── 航空機
  const near = (x, z, k, D) => { let b = null, bd = D; for (const p of A) if (p.o === k && !p.dead && p.role !== 'stk') { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; b = p; } } return b; }, cnt = k => A.filter(p => p.o === k && !p.dead && p.role !== 'stk').length;
  const stub = () => ({ mat: { userData: { u: { uHit: { value: 0 }, uChar: { value: 0 } } } }, items: [] });
  function add(k, x, y, z, h, o = {}) { const p = { k: 'a', o: k, x, y, z, h, g: 0, w: 0, rl: 0, v: k === 'f' ? rnd(178, 200) : rnd(165, 190), t: rnd(6), tt: 0, cd: rnd(1, 4), br: 0, hp: 40, max: 40, ms: 0, fl: 0, vx: 0, vz: 0, L: 30, sc: 1, n: k === 'e' ? 'カゲロウ級無人戦闘機' : 'ファルコン', mob: 1, val: 60, s: stub(), pk: k === 'f' ? 'pf' : 'pe', no: km.no = (km.no || 0) + 1, ...o }; A.push(p); return p; }
  function front() { const P = K.P, E = K.E.filter(e => !e.dead && !e.hid && e.k !== 'n' && e.k !== 'u'); if (!E.length) return fh; let x = 0, z = 0; for (const e of E) { x += e.x - P.x; z += e.z - P.z; } return Math.hypot(x, z) < 200 ? fh : Math.atan2(z, x); }
  function die(p, own) {
    if (p.dead) return; p.dead = 1; p.dt = 0; p.sp = rnd(-3, 3); p.vy = Math.sin(p.g) * p.v * .4; fx.burst(p.x, p.y, p.z, .75); Snd.at('boom', p.x, p.z, .7); if (p.o === 'e') { if (K.B && !K.B.over) K.B.score += own ? p.val : 10; if (own) { UI.pop(p.val); UI.mark('撃墜', 1); } } else { C.push({ x: p.x, y: p.y + 8, z: p.z, t: 0 }); after(1.6, () => chat('mbej', 18, 'アルゴス 21', ['ファルコンが 1 機、撃墜されました。落下傘を確認。救助を要請します。', '味方機、被撃墜。操縦士の脱出を確認。位置を記録しました。'])); }
  }
  const hurt = (p, dmg, own) => { if (p.dead) return; p.hp -= dmg; if (p.hp <= 0) die(p, own); }, at = (x, y, z) => { if (y < 14 || !A.length) return null; for (const p of A) if (p.o === 'e' && !p.dead && Math.abs(p.x - x) < 22 && Math.abs(p.z - z) < 22 && Math.abs(p.y - y) < 20) return p; return null; };
  function shootAt(p, q) { const l = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) || 1; R.push({ x: p.x, y: p.y - 2, z: p.z, dx: (q.x - p.x) / l, dy: (q.y - p.y) / l, dz: (q.z - p.z) / l, sp: p.v + 60, t: 0, q, k: p.o, hit: Math.random() < (p.o === 'f' ? .5 : .3), f: 0, up: 0, pk: 'rim', sc: 1.9 }); q.ms = 2.6; p.cd = rnd(4.5, 8); Snd.at('msl', p.x, p.z, .5); if (p.o === 'f') chat('mbfox', 9, pick(PIL), AIR.fox); }
  function fly(p, dt, cx, cz) {
    p.t += dt; const P = K.P;
    if (p.dead) { p.dt += dt; p.vy -= 42 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.rl += p.sp * dt; p.g = clamp(p.g - dt * .5, -1.2, 1); if (Math.random() < dt * 26) fx.burn(p.x, p.y, p.z, .5); if (p.y < W.height(p.x, p.z) + 1) { fx.splash(p.x, p.z, 2.6); Snd.at('column', p.x, p.z, .4); p.gone = 1; } W.prop(p.pk, p.x, p.y, p.z, Math.cos(p.h) * Math.cos(p.g), Math.sin(p.g), Math.sin(p.h) * Math.cos(p.g), 1.9, p.rl); return; }
    p.cd -= dt; p.br -= dt; p.tt -= dt; if (p.ms > 0) { p.ms -= dt; if (!(p.br > 0) && p.role !== 'stk') { p.br = rnd(1.4, 2.1); p.bd = p.h + (Math.random() < .5 ? 1 : -1) * rnd(1.4, 2.3); p.bg = rnd(-.2, .4); } if ((p.fl -= dt) < 0) { p.fl = .16; for (const s of [-1, 1]) fx.dot(p.x - Math.cos(p.h) * 9 - Math.sin(p.h) * s * 3, p.y - 3 - p.br * 1.2, p.z - Math.sin(p.h) * 9 + Math.cos(p.h) * s * 3, W.C.hot, 5, .55); } }
    const far = Math.hypot(p.x - cx, p.z - cz); let want = p.h, wg = 0, W1 = 1.05, v = p.v, live0 = !K.B.over && !K.B.cine;
    if (p.role === 'stk') { const g = p.tg, D = g && !g.dead ? Math.hypot(g.x - p.x, g.z - p.z) : 1e9; v = 250; if (!p.rel) { want = g ? Math.atan2(g.z - p.z, g.x - p.x) : p.h; W1 = .5; wg = clamp((p.sy - p.y) * .02, -.3, .3); if (D < 1080 || D > 9e8) { p.rel = 1; p.br = 0; p.sd = p.i % 2 ? 1 : -1; if (D < 9e8 && live0) for (let i = 0; i < 2; i++) after(i * .3, () => { if (g.dead || !K.B || K.B.over) return; K.missile({ x: p.x, y: p.y - 3, z: p.z, dx: Math.cos(p.h), dy: -.12, dz: Math.sin(p.h), up: .35, v: 268, dmg: 60, sz: 1.5, tg: g, own: 1, ally: 1, sk: 1, pop: i, cb: () => { if (p.R) p.R.h++; } }); if (!p.i && !i) chat('mbbr', 12, 'ガネット 1', [`ブルーザー、${p.R ? p.R.n : 4}。離脱する。`, `全弾発射、${p.R ? p.R.n : 4} 本。離脱する。戦果の確認を頼む。`]); }); } } else { want = p.h + p.sd * 1.2; W1 = .75; wg = .32; if (p.t > 14 && Math.hypot(p.x - P.x, p.z - P.z) > 2300) p.gone = 1; } }
    else if (p.role === 'run') { const g = p.rt, D = Math.hypot(g.x - p.x, g.z - p.z), be = Math.atan2(g.z - p.z, g.x - p.x); want = be; wg = clamp((38 - p.y) * .016, -.5, .3); v = 205; if (D < 860 && Math.abs(wrap(be - p.h)) < .3 && live0) { p.role = null; p.br = 2.6; p.bd = p.h + (Math.random() < .5 ? 2 : -2); p.bg = .4; K.missile({ x: p.x, y: p.y - 4, z: p.z, dx: Math.cos(p.h), dy: 0, dz: Math.sin(p.h), up: .1, v: 188, dmg: g === P ? 24 : 40, sz: 1.1, at: g === P ? null : g, sd: 2.6 }); Snd.at('msl', p.x, p.z); if (g === P) { UI.alert('誘導弾'); Snd.play('alarm'); } } else if (D < 240 || g.dead || g.wd) p.role = null; }
    else if (p.br > 0) { want = p.bd; wg = p.bg || 0; W1 = 1.5; }
    else {
      const g = p.tg; if (!g || g.dead || p.tt < 0) { p.tt = rnd(2, 3.6); let b = null, bd = 2400; if (p.o === 'f' && p.no % 2 && live0) for (const e of K.E) if (e.k === 'a' && !e.dead && !e.hid && e !== K.Y) { const d = Math.hypot(e.x - p.x, e.z - p.z) * .8; if (d < bd) { bd = d; b = e; } } for (const q of A) if (q.o !== p.o && !q.dead && q.role !== 'stk') { const d = Math.hypot(q.x - p.x, q.z - p.z) * (1 + .5 * Math.abs(wrap(Math.atan2(q.z - p.z, q.x - p.x) - p.h))) + (q.role === 'run' && p.o === 'f' ? -500 : 0); if (d < bd) { bd = d; b = q; } } p.tg = b; }
      const e = p.tg; if (e) { const ey = e.y ?? e.alt ?? 60, D = Math.hypot(e.x - p.x, e.z - p.z) || 1, q = clamp(D / 420, 0, 2), be = Math.atan2(e.z + (e.vz || 0) * q - p.z, e.x + (e.vx || 0) * q - p.x), df = Math.abs(wrap(be - p.h)); want = be; wg = clamp((ey - p.y) / D * 1.4, -.5, .5); if (D < 130 && df < .8) { p.br = rnd(1.1, 2); p.bd = p.h + (Math.random() < .5 ? 1 : -1) * rnd(.8, 1.8); p.bg = rnd(-.1, .5); } if (live0 && df < .32 && D < 950 && D > 230 && p.cd < 0) { if (e.mob) shootAt(p, e); else { shootAt(p, e); } } if (live0 && D < 230 && df < .16) { const u = Math.random(), a = [p.x, p.y, p.z], b = [e.x, ey, e.z], f = t => a.map((v, i) => v + (b[i] - v) * t); W.line(...f(u * .7), ...f(u * .7 + .2), .4, 1, .8, .45); if (e.mob) hurt(e, 26 * dt); else K.hurt(e, 26 * dt, e.x, ey, e.z, { ally: 1 }); if (Math.random() < dt * 3) Snd.at('brrt', p.x, p.z, .4); } }
      else { want = Math.atan2(cz - p.z, cx - p.x) + (far < 900 ? 1.45 : 0); W1 = .45; wg = clamp((170 + p.no % 5 * 22 - p.y) * .006, -.3, .3); }
      if (far > 1900) { want = Math.atan2(cz - p.z, cx - p.x); W1 = 1.2; }
    }
    let fl = p.role ? 24 : 46; for (const m of W.isl) { const o = m.userData; if (Math.hypot(p.x - o.x, p.z - o.z) < o.r * .9) fl = Math.max(fl, 210); } if (p.y < fl + 26) wg = Math.max(wg, clamp((fl + 14 - p.y) * .05, -.1, .7)); if (p.y > 330) wg = Math.min(wg, -.12);
    const dw = wrap(want - p.h); p.w += (clamp(dw * 2, -W1, W1) - p.w) * Math.min(1, dt * 3.4); p.h += p.w * dt; p.g += clamp(wg - p.g, -1.1 * dt, 1.1 * dt); p.rl += (clamp(p.w * 1.25, -1.4, 1.4) - p.rl) * Math.min(1, dt * 4); const cg = Math.cos(p.g); p.vx = Math.cos(p.h) * cg * v; p.vz = Math.sin(p.h) * cg * v; p.x += p.vx * dt; p.z += p.vz * dt; p.y = Math.max(16, p.y + Math.sin(p.g) * v * dt); p.alt = p.ty = p.y; p.tx = p.x; p.tz = p.z;
    const d = Math.hypot(p.x - W.cam.position.x, p.z - W.cam.position.z); if (d < 3600) { W.prop(p.pk, p.x, p.y, p.z, Math.cos(p.h) * cg, Math.sin(p.g), Math.sin(p.h) * cg, 1.9, p.rl); const tx = p.x - Math.cos(p.h) * 14 * cg, tz = p.z - Math.sin(p.h) * 14 * cg, ty = p.y - Math.sin(p.g) * 14, k = p.role === 'stk' || Math.abs(p.w) > .8 ? 1 : .35; W.line(tx - Math.cos(p.h) * 9 * k, ty, tz - Math.sin(p.h) * 9 * k, tx, ty, tz, 1.1, .9 * k, .42 * k, .14 * k); if (Math.abs(p.w) > .85 && d < 1500 && !gfx0() && Math.random() < dt * 16) for (const s of [-1, 1]) fx.trail(p.x - Math.sin(p.h) * s * 9 * Math.cos(p.rl), p.y + s * 9 * Math.sin(-p.rl), p.z + Math.cos(p.h) * s * 9 * Math.cos(p.rl), 0, .3); }
    const dp = Math.hypot(p.x - P.x, p.z - P.z); if (dp < 300 && td.jet < 0 && live0) { td.jet = 3.4; Snd.at('jet', p.x, p.z, p.role === 'stk' ? 1.2 : .7); }
    // 自艦の近接防御：近い敵機も撃つ
    if (p.o === 'e' && dp < 470 && p.y < 260 && K.P.bw && live0) { const u = rnd(.1, .8), a = [P.x, P.top * .6, P.z], b = [p.x, p.y, p.z], f = t => a.map((v, i) => v + (b[i] - v) * t); W.line(...f(u), ...f(u + .1), .45, 1, .85, .5); hurt(p, 12 * Math.min(3, P.bw) * dt); }
  }
  // 空対空の誘導弾
  function shots(dt) {
    for (let n = R.length - 1; n >= 0; n--) {
      const m = R[n], q = m.q; m.t += dt; m.sp = Math.min(m.pk === 'essm' ? 430 : 400, m.sp + 330 * dt); if (q && !q.dead && m.t > m.up) { const y = q.y ?? q.alt, D = Math.hypot(q.x - m.x, y - m.y, q.z - m.z), u = D / (m.sp + 60), X = q.x + (q.vx || 0) * u - m.x, Y = y - m.y, Z = q.z + (q.vz || 0) * u - m.z, l = Math.hypot(X, Y, Z) || 1, k = 1 - Math.exp(-dt * (m.hit ? 6 : 2.4)); m.dx += (X / l - m.dx) * k; m.dy += (Y / l - m.dy) * k; m.dz += (Z / l - m.dz) * k; const L = Math.hypot(m.dx, m.dy, m.dz) || 1; m.dx /= L; m.dy /= L; m.dz /= L; m.D = D; }
      const st = m.sp * dt; m.x += m.dx * st; m.y += m.dy * st; m.z += m.dz * st; if (m.D < 16 + st && q && !q.dead) { if (m.hit) { if (q.mob) die(q, 0); else K.hurt(q, 60, q.x, q.y ?? q.alt, q.z, { ally: 1 }); if (m.k === 'f') chat('mbkill', 13, pick(PIL), AIR.kill); } else fx.burst(m.x, m.y, m.z, .35); R.splice(n, 1); continue; } if (m.t > 4.6 || m.y < 3) { fx.trail(m.x, m.y, m.z, 1, .8); R.splice(n, 1); continue; }
      W.prop(m.pk, m.x, m.y, m.z, m.dx, m.dy, m.dz, m.sc, m.t); m.f += st; const gap = gfx0() ? 26 : 13; let i = 0; while (m.f > gap && i++ < 4) { m.f -= gap; const l = m.f + 4; fx.trail(m.x - m.dx * l, m.y - m.dy * l, m.z - m.dz * l, 0, .55); } fx.dot(m.x - m.dx * 3, m.y - m.dy * 3, m.z - m.dz * 3, W.C.hot, 3.6, .04);
    }
    for (let n = C.length - 1; n >= 0; n--) { const c = C[n]; c.t += dt; c.y -= 7 * dt; c.x += 2.4 * dt; W.prop('chute', c.x, c.y, c.z, 1, Math.sin(c.t * 1.3) * .08, 0, 1.7, Math.sin(c.t * 1.1) * .1); if (c.y < 0) C.splice(n, 1); }
  }
  // ───────── 補給：残りが少なくなると、ヘリコプターが弾を吊って来る
  function supply(dt) {
    const P = K.P, B = K.B; td.sup -= dt; if (!H) { if (P.ml <= P.ml0 * .3 && td.sup < 0 && !B.over && !B.cine && B.ph && B.t > 6) { if (LONE.includes(id)) { td.sup = 80; const n = Math.round(P.ml0 * .4); chat('mbsp', 1, '砲雷長', ['残弾、わずか。予備弾庫から上げろ。急げ。']); after(13, () => { if (K.B !== B || B.over) return; give(n); K.say('砲雷長', '予備弾、装填よし。'); }); } else { td.sup = 95; const a = P.h + Math.PI + rnd(-.5, .5); H = { x: P.x + Math.cos(a) * 1500, z: P.z + Math.sin(a) * 1500, y: 60, h: a + Math.PI, g: 0, st: 0, t: 0, r: 0 }; lines([['砲雷長', 'ペリカン、ポラリス。誘導弾、残りわずか。補給を頼む。'], ['ペリカン 7', 'ポラリス、ペリカン 7。誘導弾を吊って、そちらに向かっている。艦尾の方から近づく。']]); } } return; }
    H.t += dt; H.r += dt * 21; const c = Math.cos(P.h), s = Math.sin(P.h), gx = P.x - c * P.L * .3, gz = P.z - s * P.L * .3, d = Math.hypot(gx - H.x, gz - H.z); let vx, vz;
    if (H.st < 2) { const v = clamp(d * .55, 0, 92); vx = P.vx + (gx - H.x) / (d || 1) * v; vz = P.vz + (gz - H.z) / (d || 1) * v; const hy = d < 160 ? 34 : 58; H.y += (hy - H.y) * dt * .9; if (d < 26) { H.st = 1; H.dn = (H.dn || 0) + dt; if (H.dn > 3.6 && !B.over) { H.st = 2; H.t = 0; give(Math.max(26, Math.round(P.ml0 * .5))); K.say('ペリカン 7', pick(['投下した。足りなくなったら、また呼んでくれ。', '荷下ろし、終わった。離脱する。'])); } } } else { vx = P.vx * .4 - c * 70 - s * 34; vz = P.vz * .4 - s * 70 + c * 34; H.y += dt * 9; if (H.t > 16) { H = null; return; } }
    H.x += vx * dt; H.z += vz * dt; const w = Math.atan2(vz, vx); H.h += clamp(wrap((Math.hypot(vx, vz) > 12 ? w : P.h) - H.h), -1.3 * dt, 1.3 * dt); H.g += (clamp(-Math.hypot(vx - P.vx, vz - P.vz) * .003, -.24, 0) - H.g) * dt * 2; const cx = Math.cos(H.h), sx = Math.sin(H.h), S1 = 1.35; W.prop('ph', H.x, H.y, H.z, cx, H.g, sx, S1, 0); W.prop('pr', H.x + cx * 4.24 * S1, H.y + 1.25 * S1, H.z + sx * 4.24 * S1, Math.cos(H.r), 0, Math.sin(H.r), S1);
    if (H.st < 2) { const dn = clamp((H.dn || 0) / 3.4, 0, 1), y = H.y - 9 - dn * Math.max(0, H.y - 9 - 12); W.prop('load', H.x, y, H.z, cx, 0, sx, 1.3); W.line(H.x, H.y - 3, H.z, H.x, y + 5, H.z, .12, .1, .1, .1, 1); } if (H.y < 46 && Math.random() < dt * 20) { const a = rnd(TAU); fx.spray(H.x + Math.cos(a) * 16, 1.5, H.z + Math.sin(a) * 16, Math.cos(a) * 16, 2, Math.sin(a) * 16, 1.1); }
    td.hs -= dt; if (td.hs < 0 && d < 900) { td.hs = 2.6; Snd.at('heli', H.x, H.z, .7); }
  }
  const give = n => { const P = K.P; n = Math.min(n, P.ml0 - P.ml); if (n <= 0) return; P.ml += n; UI.mark(`誘導弾　＋${n}`, 1); Snd.play('ok'); };
  // ───────── 毎フレーム
  function step(dt) {
    const B = K.B, P = K.P; if (!B || !P) return; supply(dt); fh += clamp(wrap(P.h - fh), -.07 * dt, .07 * dt); for (const a of S) if (a.stp) a.stp(a, dt); if (!on) return; const busy = !B.cine && !B.over; if (!B.cine || B.cine.k === 'orb') t += dt; for (const k in td) if (k !== 'sup' && k !== 'hs') td[k] -= dt; td.jet ??= 0;
    if (busy && !km.org && S.length && B.t > 9 && UI.quiet()) { km.org = 1; const a = S[0], b = S[1] || S[0], w = a.n.split(' ')[0], v = b.n.split(' ')[0], bb = tb(P.x + Math.cos(front()) * 900, P.z + Math.sin(front()) * 900); lines(K.pickLn('org', [
      [['砲雷長', `各艦、ポラリス。対空戦は本艦が指揮を執る。対潜は${w}${v !== w ? `、対水上は${v}` : ''}。脅威方位、${bb}。`], [a.n, `${w}、了解。対潜は本艦が担当する。`]],
      [['砲雷長', `各艦、脅威方位 ${bb}。武器使用、ウエポンズ・タイト。敵と識別した物だけ撃て。`], [a.n, `${w}、ウエポンズ・タイト、了解。`], ...(v !== w ? [[b.n, `${v}、了解。レーダー、分担区域を捜索中。`]] : [])],
      [[a.n, `ポラリス、${w}、占位よし。貴艦の${a.slot[1] < 0 ? '左' : '右'} 2 マイル。`], ['砲雷長', `${w}、ポラリス。分担は外側 180 度。抜けてきた物は、こちらで落とす。`]]])); }
    if (busy && km.org && !km.free && T.t < t && K.inbound().length > 2 && S.length) { km.free = 1; chat('mbwf', 1, '砲雷長', ['全艦、ウエポンズ・フリー。味方と識別した物以外、撃ってよい。']); }
    const fr = front(), cx = P.x + Math.cos(fr) * 640, cz = P.z + Math.sin(fr) * 640;
    if (busy && t > T.t) {
      if (!km.in) { km.in = 1; td.spf = td.spe = 0; const bb = tb(cx, cz), ml = 18 + (P.x * 7 + P.z | 0 & 7); lines(K.pickLn('pic', [
        [['アルゴス 21', `ファルコン、アルゴス 21。ピクチャー、2 群、方位 ${bb}。敵の無人機と識別、ホスタイル。`], ['ファルコン 1', `ファルコン 1、コミット。${pf} 機、手前の群から行く。`], ['砲雷長', 'ファルコン、ポラリス。CIWS は味方を見分けない。3 マイル以内に入るな。'], ['ファルコン 1', 'ファルコン 1、了解。3 マイルより外で戦う。']],
        [['アルゴス 21', `ファルコン、アルゴス 21。方位 ${bb}、敵無人機。高度 5,000、降下中。`], ['ファルコン 1', 'ファルコン、タリー。高い所の敵はこちらで落とす。低く降りた分は頼む。'], ['砲雷長', 'ポラリス、了解。低く来た物だけ、こちらで撃つ。']],
        [['ファルコン 1', 'ポラリス、ファルコン 1。上空に着いた。ミサイルは 1 機 6 本。'], ['アルゴス 21', `ファルコン、アルゴス 21。方位 ${bb} に敵の群、${pe} 機。`], ['ファルコン 1', 'こちらは ' + pf + ' 機。手前の敵から攻撃する。エンゲージ。']]])); }
      if (td.spe < 0) { const n = cnt('e'); if (n < pe && ne > 0) { const m = Math.min(ne, km.e1 ? 3 : pe, pe - n), a = fr + rnd(-.5, .5); km.e1 = 1; ne -= m; for (let i = 0; i < m; i++) add('e', P.x + Math.cos(a) * (2500 + i * 60) - Math.sin(a) * (i - m / 2) * 95, rnd(90, 240), P.z + Math.sin(a) * (2500 + i * 60) + Math.cos(a) * (i - m / 2) * 95, a + Math.PI); } td.spe = rnd(11, 16); }
      if (td.spf < 0) { const n = cnt('f'); if (n < pf && nf > 0) { const m = Math.min(nf, km.f1 ? 2 : pf, pf - n), a = fr + Math.PI + rnd(-.4, .4); if (km.f1) chat('mbin', 40, 'ファルコン 3', AIR.join); km.f1 = 1; nf -= m; for (let i = 0; i < m; i++) add('f', P.x + Math.cos(a) * (1500 + i * 70) - Math.sin(a) * (i - m / 2) * 80, rnd(100, 220), P.z + Math.sin(a) * (1500 + i * 70) + Math.cos(a) * (i - m / 2) * 80, a + Math.PI); } td.spf = rnd(13, 19); }
      // 敵機が低く降りて、艦を狙う
      if (td.run < 0) { td.run = rnd(8, 13); const L = A.filter(p => p.o === 'e' && !p.dead && !p.role && Math.hypot(p.x - P.x, p.z - P.z) > 700); if (L.length > 1) { const p = pick(L), m = live(); p.role = 'run'; p.br = 0; p.rt = m.length && Math.random() < .66 ? pick(m) : P; if (p.rt === P) chat('mbrun', 14, '見張り', [`敵機、${brg(p.x, p.z)}。低く来る！`, `無人機 1、${brg(p.x, p.z)}から突っ込んでくる！`]); } }
      // 攻撃機が頭の上を越えていく
      if (td.stk < 0) { td.stk = rnd(30, 42); const L = K.E.filter(e => !e.dead && !e.hid && !e.tru && (e.k === 'm' || e.k === 'l') && e !== K.Y && Math.hypot(e.x - P.x, e.z - P.z) < 3600 && !e.boss2); if (L.length) { const g = L.reduce((a, b) => a.hp > b.hp ? a : b), n = gfx0() ? 2 : 3, B1 = K.B, tl = UI.quiet(), nm = g.k === 'l' ? '大型艦' : 'フリゲート'; if (tl) lines(K.pickLn('lsk', [
        [['ガネット 1', `ポラリス、ガネット 1。${n} 機、対艦誘導弾 2 本ずつ。目標をくれ。`], ['砲雷長', `ガネット、ポラリス。目標、方位 ${tb(g.x, g.z)}、${nm}。対空は、本艦が引き付ける。`], ['ガネット 1', '目標、了解。貴艦の真上を抜ける。対空射撃、待ってくれ。']],
        [['砲雷長', `ガネット、ポラリス。方位 ${tb(g.x, g.z)} の${nm}を頼む。本艦の SSM は、まだ撃っていない。`], ['ガネット 1', 'ガネット、了解。低高度で進入する。']],
        [['ガネット 1', 'ポラリス、ガネット 1。進入位置。射線は空いてるか。'], ['砲雷長', `ガネット、ポラリス。射線に味方なし。方位 ${tb(g.x, g.z)}、${nm}、発射はそちらの時刻で。`], ['ガネット 1', '30 秒で撃つ。']]]));
        after(tl ? 7.4 : 0, () => { if (K.B !== B1 || B1.over || B1.cine || g.dead) return; const a = Math.atan2(g.z - P.z, g.x - P.x), R = { g, n: n * 2, h: 0 }; for (let i = 0; i < n; i++) { const w = [-34, 38, -96][i]; add('f', P.x - Math.cos(a) * (1250 + i * 90) - Math.sin(a) * w, 66 + i * 13, P.z - Math.sin(a) * (1250 + i * 90) + Math.cos(a) * w, a, { role: 'stk', tg: g, i, pk: 'ps', sy: 66 + i * 13, n: 'ガネット', R }); }
          after(16, () => { if (K.B !== B1 || B1.over) return; const hd = R.h ? `命中 ${R.h}。` : '命中なし。'; chat('mbbda', 20, 'アルゴス 21', [`戦果確認。${hd}${g.dead ? '目標、沈みます。' : R.h ? '目標、火災。まだ走っています。' : '全部、近接防御に落とされました。'}`]); }); }); } }
      // 敵艦が、味方の艦を撃つ
      if (td.shell < 0) { td.shell = rnd(1.6, 3.2); const m = live(), E = K.E.filter(e => !e.dead && !e.hid && 'ml'.includes(e.k) && e !== K.Y); if (m.length && E.length) { const a = pick(m), e = pick(E), D = Math.hypot(a.x - e.x, a.z - e.z); if (D < 2700) { const q = D / 420, dx = (a.x - e.x) / D, dz = (a.z - e.z) / D; for (let i = 0; i < 3; i++) K.shell({ sx: e.x + dx * 30, sy: 12, sz: e.z + dz * 30, ex: a.x + a.vx * q + rnd(-70, 70), ey: 5, ez: a.z + a.vz * q + rnd(-70, 70), v: rnd(400, 440), dmg: 14, spl: 5, cal: 127, w: 1.2 }); fx.muzzle(e.x + dx * 30, 13, e.z + dz * 30, dx, dz, 1); Snd.at('gun', e.x, e.z, .6); } } }
      if (P.kq > 0) P.kq -= dt; { const w = pick([...PIL, ...live().map(a => a.n)]); chat('mbidle', 30, w, PIL.includes(w) ? AIR.idle : SHIP.idle); }
    }
    if (B.over && A.length && !km.bye) { km.bye = 1; ne = 0; for (const p of A) if (p.o === 'e') { p.br = 60; p.bd = fr + rnd(-.4, .4); p.bg = .06; p.role = null; } }
    for (const p of A) fly(p, dt, cx, cz); for (let n = A.length - 1; n >= 0; n--) { const p = A[n]; if (p.gone || Math.hypot(p.x - P.x, p.z - P.z) > 5200) A.splice(n, 1); } shots(dt);
  }
  // ほかに的がない時だけ、近い敵機に照準が合う
  function tgt(o) { if (!on || !(K.I.drag || K.B.lock && K.B.lock.mob) || o.some(e => !'n'.includes(e.k))) return o; const P = K.P, L = A.filter(p => p.o === 'e' && !p.dead && Math.hypot(p.x - P.x, p.z - P.z) < 1800).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)).slice(0, 3); for (const p of L) o.push(p); if (K.B.lock && K.B.lock.mob && !K.B.lock.dead && !o.includes(K.B.lock)) o.push(K.B.lock); return o; }
  // ───────── 無線
  const PIL = ['ファルコン 1', 'ファルコン 3'];
  const AIR = {
    fox: ['フォックス・ツー。', 'フォックス・ツー。ミサイル、敵機を追っている。', '敵機、射程に入った。フォックス・ツー。', 'ファルコン、フォックス・ツー。右の敵を攻撃した。'],
    kill: ['スプラッシュ・ワン。', '1 機撃墜。次。', 'スプラッシュ。右の雲の下に、もう 1 機いる。', '1 機撃墜。破片が海に落ちる。注意してくれ。'],
    join: ['ファルコン 3、給油して戻った。攻撃に加わる。', 'ファルコン 3、合流する。どの群を取ればいい。', 'ファルコン 3、交代に来た。ファルコン 1 はビンゴだ、下がらせる。'],
    idle: ['敵機の数は多いが、いまのところ抑えている。', 'ポラリス、ファルコン。上空の敵機は、こちらで引き受ける。', '方位を分けよう。南はこっちが持つ。', 'アルゴス、次の群が見えたら方位を教えてくれ。', '燃料はあと 12 分。それまでは上空にいられる。']
  }, SHIP = {
    idle: ['左はこちらで警戒する。そちらは前を頼む。', '隊列を崩すな。間隔、そのまま。', 'こちらのソーナーは探知なし。対空の警戒を続ける。', '誘導弾の残りは半分だ。まだ続けられる。'],
    ssm: ['ブルドッグ、2。', '同じ目標をもらう。ブルドッグ、2。弾着は、そちらの 5 秒後。'], sam: ['敵機 1、バーズ・アウェイ。', '上の 1 機は、こちらで取る。バーズ・アウェイ。'], hit: ['被弾した。速力は落ちていない。戦闘を続ける。', '艦尾に 1 発。火災、消火中。戦闘に支障なし。', '被弾。けが人を確認している。航行に支障なし。'],
    out: ['機関室に浸水。速力が出ないので、隊列を離れる。', '浸水が止まらない。後方へ下がって応急修理をする。', '砲塔が動かなくなった。戦闘を続けられないので、離脱する。']
  };
  return { need, start, stop, step, sail, hit, hurt, at, tgt, live, more, share, TAB, get S() { return S; }, get A() { return A; }, get R() { return R; }, get on() { return on; }, get H() { return H; } };
})();
