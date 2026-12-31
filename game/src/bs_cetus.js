// 規格外艦モンスーン：大砲を積んだ潜水艦（全長 270 m）。潜って近づき、砲身だけを海から出して撃ち、また潜る。
// 傷が増えると潜れなくなり、浮いたまま撃ち合う。作戦の表には asw: 1 が要る
const BsCetus = (K, Q) => {
  const { W, T, fx, rnd, wrap, clamp, after, loc } = K, SC = 3, COL = '#363e3c';
  let art = null;
  // いまの 1 隻。戦闘ごとに新しくなる K.B に置くので、前の出撃の物は残らない
  const me = () => K.B?.bs?.cetus || null;
  const tell = (e, k, ...a) => e.c.on?.[k]?.(...a);
  // ねらう船。沈んだ船や空が返ったら自艦
  const prey = e => { const t = e.c.prey?.(e); return t && !t.dead && !t.gone ? t : K.P; };

  // ───────── 出す・片付ける
  // hp 耐久、keep 潜れなくなる割合、R 潜って回る距離、first 初めに潜っている秒、dive 潜っている秒の幅、out 砲身を出している秒
  // n・n2 潜れる間・浮いた後の弾の数、r 円、dm 威力、cd 浮いた後の間隔（ふだん・残りわずか）、fd 味方の船への傷、er ねらいの散り
  // fish・fcd 魚雷の数と間隔、v 浮いた後の速さ、big ソーナーが見つけた時の言い添え、up 1 なら浮いたまま始める
  function spawn(o = {}) {
    clear();
    const P = K.P, c = {
      hp: 2900, keep: .4, val: 6000, nz: 1.3, R: 1350, first: 6, dive: [13, 17], out: 9,
      n: 2, n2: 3, r: 84, dm: 1.05, cd: [7.4, 5.6], fd: 110, er: 45, fish: 3, fcd: 17, v: 15, ...o,
    };
    const hp = c.hp * DF().hp, [x, z] = Land.sea(c.x ?? P.x + 1700, c.z ?? P.z - 700, 170);
    const e = K.AS.spawn(x, z, {
      h: c.h ?? Math.atan2(P.z - z, P.x - x), prey: 'P', n: 'モンスーン', L: 90 * SC, B: 9 * SC, top: 28, hp, max: hp, val: c.val,
      am: 1.7, dc: 0, rise: 17, big: c.big, nz: c.nz, boss2: 1, keep: hp * c.keep, brain, c, md: 'go', mt: c.first,
    });
    const r = e.s.root, body = Giant.mesh('cetus', COL, SC), gun = new T.Mesh(Giant.shape('cetgun'), body.material), gg = new T.Group();
    r.children[0].visible = false;
    gun.scale.setScalar(.01 * SC);
    gun.castShadow = true;
    gg.position.set(12 * SC, 5.8 * SC, 0);
    gg.add(gun);
    r.add(body, gg);
    e.s.mat.dispose();
    e.s.mat = body.material;
    e.s.dispose = () => { W.scene.remove(r); body.material.dispose(); };
    e.gg = gg;
    e.i = { o: gg, muzzle: 14.2 * SC, h: 0 };
    e.stp = run;
    (K.B.bs ||= {}).cetus = e;
    if (c.up) { e.hp = hp * c.keep; e.dp = 14; surface(); }
    return e;
  }
  function clear() {
    const e = me();
    if (!e) return;
    Object.assign(e, { gone: 1, dead: 1, dn: 1, hid: 1 });
    e.s.root.visible = false;
    K.B.bs.cetus = null;
  }
  function run(e, dt) {
    if (e.k === 'u') K.AS.sub(e, dt);
    else surf(e, dt);
    if (e.dead && !e.dn) fell(e);
  }

  // ───────── 砲
  // 味方の船への大弾。K.lob は自艦の動きに合わせてずらすので、船の進む先をここで取る
  function lobAt(e, g, n) {
    const c = e.c, [mx, my, mz] = K.muzzle(e.i), T0 = clamp(Math.hypot(g.x - mx, g.z - mz) / 430, 3.2, 7) * 1.4 * DF().rt, q = T0 * rnd(.8, 1.05);
    const tx = g.x + (g.vx || 0) * q + rnd(-c.er, c.er), tz = g.z + (g.vz || 0) * q + rnd(-c.er, c.er), D = Math.hypot(tx - mx, tz - mz);
    for (let k = 0; k < n; k++) {
      const b = k * 2.4 + rnd(6), r = Math.sqrt((k + .5) / n) * c.r * .75;
      K.shell({
        sx: mx, sy: my, sz: mz, ex: tx + Math.cos(b) * r, ey: 0, ez: tz + Math.sin(b) * r, T: T0 * rnd(.97, 1.03), H: D * .12, v: D / T0,
        dmg: 1, big: 1, dm: c.dm, ck: 1.5, cal: 203, w: 3, cb: (x, z) => burst(x, z, c.fd * DF().dm),
      });
    }
    fx.muzzle(mx, my, mz, (tx - mx) / D, (tz - mz) / D, 2.6);
    Snd.at('gun', mx, mz, 1.8);
    K.rings.push({ x: tx, z: tz, r: c.r * .75 + 10, t: 0, T: T0 });
  }
  // 大弾の着水で、味方の船が受ける傷。共通の着水は自艦だけを見る
  function burst(x, z, d) {
    for (const f of K.F) {
      if (f.dead) continue;
      if (K.inside(f, x, f.alt + 3, z, 3)) { fx.boom(x, 9, z, 2.6); K.hitF(f, d); }
      else if (Math.hypot(f.x - x, f.z - z) < f.L * .4 + 40) K.hitF(f, d * .25);
    }
  }
  function shot(e, n) {
    const c = e.c, P = K.P, g = e.aim, q = 5, cs = Math.cos(e.h), sn = Math.sin(e.h);
    if (g === P) {
      K.lob(e, e.i, P.x + P.vx * q * rnd(.4, .9) + rnd(-18, 18), P.z + P.vz * q * rnd(.4, .9) + rnd(-18, 18), { n, r: c.r, dm: c.dm, ck: 1.5 });
    } else lobAt(e, g, n);
    W.shake = Math.max(W.shake, .7);
    K.B.fl = .8;
    Snd.at('giant', e.x, e.z, .8);
    for (let i = 0; i < 12; i++) {
      fx.spray(e.x + cs * 70 + rnd(-20, 20), 2, e.z + sn * 70 + rnd(-20, 20), cs * rnd(4, 20), rnd(6, 20), sn * rnd(4, 20), 2.6);
    }
    tell(e, 'shot', g, e);
  }
  const shade = (e, g) => Land.on && Land.hid(e, g.x, g.z, K.B.t, 'bf');

  // ───────── 潜れる間：回り込む → 浮く → 砲身を出して撃つ → 潜る
  function brain(e, dt) {
    const B = K.B, c = e.c;
    if (!e.aim || e.aim.dead) e.aim = prey(e);
    const g = e.aim, dx = g.x - e.x, dz = g.z - e.z, d = Math.hypot(dx, dz), be = Math.atan2(dz, dx);
    let q;
    e.mt -= dt;
    e.gg.rotation.z = .16;
    if (!e.half && e.hp <= e.keep + 2) {
      e.half = 1;
      if (c.on?.half) tell(e, 'half', e);
      else after(1.6, () => me() === e && surface());
    }
    if (e.md === 'go') {
      const a = Math.atan2(-dz, -dx) + e.side * .5;
      if (e.mt < 0 && d > c.R * .52 && d < c.R * 1.56 && !B.cine) { e.md = 'rise'; e.mt = 5.4; tell(e, 'rise', e); }
      q = [Math.atan2(g.z + Math.sin(a) * c.R - e.z, g.x + Math.cos(a) * c.R - e.x), 24, 95];
    } else if (e.md === 'rise') {
      e.noisy = Math.max(e.noisy || 0, 2);
      if (e.mt < 0) {
        Object.assign(e, { md: 'up', mt: c.out, sf: 0 });
        UI.alert('砲身 露出');
        Snd.play('alarm');
        tell(e, 'up', e);
      }
      q = [be, 9, 13];
    } else {
      e.det = 1.25;
      e.hold = 1;
      e.open = .3;
      if (!e.sf && e.mt < c.out - 2.8 && Math.abs(wrap(be - e.h)) < .5 && !shade(e, g)) { e.sf = 1; shot(e, c.n); }
      if (e.mt < 0) {
        Object.assign(e, { md: 'go', mt: rnd(...c.dive), side: -e.side, open: 0, aim: null });
        tell(e, 'dive', e);
      }
      if (Math.random() < dt * 30) { const [x, , z] = loc(e, rnd(-10, 50), 0, 0); fx.wash(x, z); }
      q = [be, 6, 13];
    }
    if (Land.on) { q[0] = Land.steer(e, q[0]); Land.push(e); }
    return q;
  }

  // ───────── 潜れなくなった後
  function surface() {
    const e = me();
    if (!e || e.dead || e.k === 'l') return e;
    return Object.assign(e, { brain: null, keep: 0, k: 'l', open: 0, top: 30, cd: 4, g: [], det: 0, half: 1, aim: null });
  }
  function surf(e, dt) {
    const B = K.B, c = e.c, r = e.s.root;
    if (e.dead) return sink(e, dt);
    if (!e.aim || e.aim.dead) e.aim = prey(e);
    const g = e.aim, d = Math.hypot(g.x - e.x, g.z - e.z), be = Math.atan2(g.z - e.z, g.x - e.x);
    if (!B.cine) {
      const want = Land.steer(e, d > 1500 ? be : be + e.side * .75);
      e.h += clamp(wrap(want - e.h), -.075 * dt, .075 * dt);
      e.v += (c.v - e.v) * dt * .3;
    }
    e.dp += (3 - e.dp) * dt * .7;
    e.alt = -e.dp;
    e.vx = Math.cos(e.h) * e.v;
    e.vz = Math.sin(e.h) * e.v;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    Land.push(e);
    r.visible = true;
    r.position.set(e.x, -e.dp + Math.sin(B.t * .7) * .6, e.z);
    r.rotation.set(0, -e.h, 0);
    r.rotateZ(.02 + Math.sin(B.t * .5) * .008);
    e.ga = (e.ga || 0) + clamp(clamp(wrap(be - e.h), -.42, .42) - (e.ga || 0), -.4 * dt, .4 * dt);
    e.gg.rotation.set(0, -e.ga, 0);
    e.gg.rotateZ(.13);
    for (const s of [-1, 1]) if (Math.random() < dt * 26) {
      const p = loc(e, rnd(60, 125), 0, s * rnd(5, 12));
      fx.spray(p[0], 1.5, p[2], e.vx * .3 + rnd(-4, 4), rnd(2, 6), e.vz * .3 + rnd(-4, 4), 1.8);
    }
    if (Math.random() < dt * 9) { const p = loc(e, rnd(-60, 20), 0, 0); fx.burn(p[0], 9, p[2], 1.1); }
    if (B.over || B.cine) return;
    e.cd -= dt;
    if (e.cd < 0 && Math.abs(wrap(be - e.h - e.ga)) < .12 && d < 2900 && !shade(e, g)) {
      e.cd = c.cd[e.hp < e.max * .2 ? 1 : 0];
      shot(e, c.n2);
      e.aim = null;
      after(.7, () => { if (!e.dead) e.open = 4; });
    }
    e.td = (e.td ?? 9) - dt;
    if (e.td < 0 && d < 1500 && c.fish) { e.td = c.fcd; K.fish(e, g, c.fish); }
  }

  // ───────── 沈む：艦首から、泡を噴きながら沈む。26 秒で片付ける
  function fell(e) {
    e.dn = 1;
    e.open = 0;
    for (let i = 0; i < 8; i++) after(i * .45, () => {
      if (me() !== e) return;
      const p = loc(e, rnd(-90, 90), 0, rnd(-12, 12));
      fx.boom(p[0], 10, p[2], 3);
      fx.column(p[0], p[2], 1);
      Snd.at('blast', p[0], p[2], .8);
    });
    tell(e, 'dead', e);
  }
  function sink(e, dt) {
    const r = e.s.root;
    e.dt += dt;
    e.dp += dt * (1.4 + e.dt * .5);
    e.v *= Math.exp(-dt * .5);
    r.rotation.set(0, -e.h, 0);
    r.rotateZ(-Math.min(.5, e.dt * .035));
    r.position.set(e.x, -e.dp, e.z);
    for (let i = 0; i < 2; i++) if (Math.random() < dt * 16) {
      const p = loc(e, rnd(-60, 100), 0, rnd(-12, 12));
      fx.puff(p[0], 3, p[2], W.C.white, rnd(8, 15), 4, rnd(4, 14));
    }
    if (e.dt > 26) e.gone = 1;
  }

  // ───────── 作戦の表へ渡す物
  const marks = () => {
    const e = me(), l = K.AS.lt.filter(m => m.a === K.P).map(m => ({ x: m.x, z: m.z, y: 3, n: '魚雷', c: '#cfe9da' }));
    if (e && !e.dead && e.k === 'u' && e.md !== 'go' && e !== K.B.lock) l.push({ x: e.x, z: e.z, y: 26, n: e.md === 'up' ? '砲身' : 'ブロー音', br: 1 });
    return l;
  };
  return {
    spawn, clear, surface, marks, step() { }, broke() { },
    // 形を先に作る。作戦の open で呼んでおくと、出る時に引っかからない
    prep: () => ['cetus', 'cetgun'].forEach(Giant.shape),
    get e() { return me(); },
    tag: t => t === me() && t.open > 0 && '弱点',
    CINE: {
      cetus(u) {
        const e = me();
        if (!e) return;
        const a = e.h + 2.5 - u * .5;
        K.cq.set(e.x + Math.cos(a) * 250, 14 + u * 16, e.z + Math.sin(a) * 250);
        K.cl.set(e.x, 14, e.z);
      },
    },
    // 詳報の線画（作戦の表の plan.draw）
    draw: (...a) => {
      art ||= Hydra.lineArt(() => [[Giant.shape('cetus'), 0, 0, 0, 0, 1], [Giant.shape('cetgun'), 12, 5.8, 0, 0, 1]], 100, { y0: 0 });
      return art(...a);
    },
  };
};
