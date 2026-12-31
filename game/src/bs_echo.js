// 無人の多弾艦：弾を見ると必ず左へ曲がり、曲がり終わりに横腹の扉が開く。沖の港へ向けて、誘導弾をまとめて撃つ
// 作戦の表に ...E.tab を広げ、open で E.spawn({…}) を呼べば出る。tick を自分で書く時は、中で E.step(dt) を呼ぶ
const BsEcho = (K, Q) => {
  const { W, fx, rnd, clamp, wrap, loc, after } = K;
  // 段ごとの値。k 残りの割合、shut 曲がる間隔、gap 曲射の間隔、n 自艦への誘導弾、mg その間隔、pn 港への誘導弾、pg その間隔、fish 魚雷の間隔（0 は撃たない）
  const STEP = [
    { k: 1, shut: 11, gap: 6, n: 5, mg: 23, pn: 8, pg: 34, fish: 0 },
    { k: 0.68, shut: 11, gap: 6, n: 6, mg: 23, pn: 10, pg: 30, fish: 26 },
    { k: 0.34, shut: 8.5, gap: 4.6, n: 7, mg: 21, pn: 12, pg: 27, fish: 17 },
  ];
  let e = null, o = {}, on = {}, V = [], leaks = 0;
  const tell = (k, ...a) => on[k]?.(...a), live = () => e && e.of === K.B && K.E.includes(e);

  function clear() {
    if (live()) {
      K.E.splice(K.E.indexOf(e), 1);
      e.s.dispose();
    }
    for (const v of V) K.ms = K.ms.filter((m) => !v.l.some((q) => q.m === m));
    e = null;
    V = [];
    leaks = 0;
  }
  // port：港の場所 {x, z, n: 印の名前}。渡さなければ、港へは撃たない。k：途中からやり直す時の、残りの割合
  function spawn({ x = 1500, z = -500, h = Math.PI, n = 'カスケード', hp = 16000, k = 1, port = null, on: f, ...q } = {}) {
    clear();
    on = f || {};
    o = { form: STEP, arm: 0.34, open: 4.6, vm: 34, near: 300, first: 16, val: 12000, port: port && { y: 14, vx: 0, vz: 0, site: 1, ...port }, ...q };
    e = K.agent(Giant.echo(), 'l');
    const max = hp * DF().hp;
    Object.assign(e, { n, x, z, h, v: 30, vm: o.vm, hp: max * k, max, sc: 1, tr: 0.2, val: o.val, side: 1, mc: 1e9, pc: 9, g: [], pd: 0 });
    Object.assign(e, { boss2: 1, arm: o.arm, R: 1200, top: 26, id: 'echo', nom: 1, of: K.B, i: 0, tm: { dodge: 7, lob: 5, gun: 8, ms: 14, port: o.first, fish: 8 }, hf: k < 0.5 });
    while (e.i + 1 < o.form.length && k <= o.form[e.i + 1].k) e.i++;
    hold();
    e.s.place(x, z, h, 30, 0, 0);
    e.gun = e.s.items.filter((i) => i.w.k === 'gun' && i.w.cal > 100);
    e.stp = move;
    K.E.push(e);
    return e;
  }
  // 1 回の攻撃で段を飛ばさないように、次の段の少し下で耐久を止める
  function hold() {
    const q = o.form[e.i + 1];
    e.keep = q ? e.max * Math.max(0, q.k - 0.06) : 0;
  }
  function sinking(dt) {
    e.dt += dt;
    e.down -= dt * (0.35 + e.dt * 0.06);
    e.s.down = e.down;
    e.s.pitchK = (e.s.pitchK || 0) - dt * 0.0045 * Math.min(1, e.dt * 0.3);
    e.roll += dt * 0.014;
    e.v *= Math.exp(-dt * 0.3);
    e.x += Math.cos(e.h) * e.v * dt;
    e.z += Math.sin(e.h) * e.v * dt;
    e.s.place(e.x, e.z, e.h, e.v, e.roll, dt);
    for (let i = 0; i < 2; i++)
      if (Math.random() < dt * 16) {
        const p = loc(e, rnd(-110, 90), 9, rnd(-10, 10));
        fx.burn(p[0], Math.max(4, p[1] + e.down), p[2], 1.8);
      }
    if (e.dt > 60) e.gone = 1;
  }
  function move(e, dt) {
    if (e.dead) return sinking(dt);
    const B = K.B, P = K.P, F = o.form[e.i], t = e.tm, still = B.cine && B.cine.frz;
    const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz), be = Math.atan2(dz, dx);
    let want = d > 1500 ? be : d < 650 ? be + 2.2 : be - 1.35, tr = 0.13;
    t.dodge -= dt;
    const seen = () => K.sh.some((s) => s.own && !s.ally && Math.hypot(s.ex - e.x, s.ez - e.z) < 260);
    if (!still && !B.over && t.dodge < 0 && !(e.lt > 0) && seen()) {
      e.lt = 5.2;
      t.dodge = F.shut;
      tell('turn', (e.tn = (e.tn || 0) + 1), e);
    }
    if (e.lt > 0) {
      e.lt -= dt;
      want = e.h - 1.2;
      tr = 0.34;
      if (e.lt < 2.2 && !(e.open > 0)) {
        e.open = o.open;
        tell('open', e);
      }
    }
    if (Land.on) want = Land.steer(e, want);
    if (!still) {
      const w = wrap(want - e.h);
      e.h += clamp(w, -tr * dt, tr * dt);
      e.v += ((e.hp < e.max * 0.2 ? 18 : e.vm) - e.v) * dt * 0.4;
      e.roll += (clamp(w, -1, 1) * -0.07 - e.roll) * dt * 2;
    }
    e.vx = Math.cos(e.h) * e.v;
    e.vz = Math.sin(e.h) * e.v;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    if (Land.on) Land.push(e);
    e.s.place(e.x, e.z, e.h, e.v, e.roll, dt);
    for (const f of e.fires)
      if (Math.random() < 0.24) {
        const p = loc(e, f[0], f[1], f[2]);
        fx.burn(p[0], p[1], p[2], 1.1);
      }
    if (e.open > 0)
      for (let i = 0; i < 2; i++)
        if (Math.random() < dt * 26) {
          const p = loc(e, rnd(-50, 60), 5, 15);
          fx.puff(p[0], p[1], p[2], W.C.white, 6, 4, rnd(3, 8));
        }
    for (const i of e.gun) {
      if (i.off) continue;
      const [x, , z] = loc(e, i.x, i.y, i.z), w = wrap(Math.atan2(P.z - z, P.x - x) - e.h - i.yaw - i.a);
      i.a = wrap(i.a + clamp(w, -0.7 * dt, 0.7 * dt));
      i.o.rotation.y = -(i.yaw + i.a);
      i.on = Math.abs(w) < 0.2;
    }
    if (!B.over && !B.cine) attack(dt, d, F);
  }
  function attack(dt, d, F) {
    const P = K.P, t = e.tm, l = e.gun.filter((i) => i.on && !i.off);
    for (const k in t) if (k !== 'dodge') t[k] -= dt;
    // 曲射：着弾の円を先に出す
    if (t.lob < 0 && d < 2600 && l.length) {
      t.lob = F.gap;
      const T = clamp(d / 430, 3.2, 7) * 1.4, q = rnd(-54, 54), i = l[(e.gn = (e.gn || 0) + 1) % l.length];
      const x = P.x + P.vx * T * 0.5 - Math.sin(P.h) * q, z = P.z + P.vz * T * 0.5 + Math.cos(P.h) * q;
      K.lob(e, i, x, z, { n: 3, r: 52, dm: 0.36, ck: 0.6 });
    }
    // 直接の砲
    if (t.gun < 0 && d < 2100) {
      t.gun = 2.9;
      for (const i of l) {
        const [x, y, z] = K.muzzle(i), q = d / 470, s = 13 + d * 0.012;
        for (let k = 0; k < 2; k++) {
          const ex = P.x + P.vx * q + rnd(-s, s) + rnd(-s, s), ez = P.z + P.vz * q + rnd(-s, s) + rnd(-s, s);
          K.shell({ sx: x, sy: y, sz: z, ex, ey: 5, ez, v: 470, dmg: 9, spl: 5, cal: 155, w: 1.5 });
        }
        fx.muzzle(x, y, z, (P.x - e.x) / d, (P.z - e.z) / d, 1.2);
        Snd.at('gun', e.x, e.z, 1);
      }
    }
    // 自艦への誘導弾。港へ撃った弾が飛んでいる間は、重ねない
    if (t.ms < 0 && !V.length) {
      t.ms = F.mg;
      UI.alert('対艦誘導弾');
      Snd.play('alarm');
      tell('salvo', F.n, e);
      eject(F.n, () => K.missile(shot(null, 40)));
    }
    if (o.port && t.port < 0) {
      t.port = F.pg;
      volley(F.pn);
    }
    if (F.fish && t.fish < 0 && d < 1400) {
      t.fish = F.fish;
      K.fish(e, P, 3);
    }
  }
  // 甲板の筒から、少しずつ間を空けて打ち上げる
  function eject(n, f) {
    const q = e;
    for (let i = 0; i < n; i++)
      after(i * 0.22, () => {
        if (q !== e || !live() || e.dead || K.B.over) return;
        e.sp = loc(e, -60 + ((i * 23) % 130), 9, i % 2 ? 6 : -6);
        f(i);
        fx.vls(...e.sp, 1);
        Snd.at('vls', e.sp[0], e.sp[2], 1);
      });
  }
  const shot = (at, dmg) => {
    const [x, y, z] = e.sp;
    return { x, y, z, dx: rnd(-0.2, 0.2), dy: 1, dz: rnd(-0.2, 0.2), up: 1.1, v: rnd(198, 216), dmg, sz: 1.7, sk: 1, pop: at ? 0 : Math.random() < 0.33, at };
  };
  // 港へまとめて撃つ。自艦のそばを通る点を先に目ざし、通り過ぎてから港へ向かう
  function volley(n) {
    const P = K.P, g = o.port, L = Math.hypot(g.x - e.x, g.z - e.z) || 1, c = (g.x - e.x) / L, s = (g.z - e.z) / L;
    const al = clamp((P.x - e.x) * c + (P.z - e.z) * s, 300, L * 0.8), wx = e.x + c * al - P.x, wz = e.z + s * al - P.z;
    // 自艦の、弾道に近い側を通す。真上は通らない
    const sd = Math.sign(-wx * s + wz * c) || 1, v = { n, down: 0, leak: 0, l: [], wait: n };
    V.push(v);
    UI.alert('那覇へ向かう誘導弾');
    Snd.play('alarm');
    tell('port', n, e);
    eject(n, (i) => {
      const w = sd * (o.near * 0.55 + (i % 4) * o.near * 0.3), p = K.P, lead = 5;
      const at = { x: p.x + p.vx * lead - s * w, z: p.z + p.vz * lead + c * w, y: 12, vx: 0, vz: 0 }, m = shot(at, 40);
      m.port = 1;
      K.missile(m);
      v.wait--;
      if (K.ms.includes(m)) v.l.push({ m, st: 0 });
    });
    // 打ち上げが途中で止まった時に、いつまでも待たない
    after(n * 0.22 + 0.5, () => (v.wait = 0));
  }
  // 港へ向かう弾を追う。落とされた数と、抜けられた数を数える
  function track() {
    const g = o.port;
    for (const v of V) {
      v.l = v.l.filter((q) => {
        const m = q.m;
        if (m.dead || !K.ms.includes(m)) {
          if (m.dn || K.B.over) v.down++;
          else {
            v.leak++;
            tell('leak', ++leaks, e);
          }
          return false;
        }
        const D = Math.hypot(m.at.x - m.x, m.at.z - m.z), back = (m.at.x - m.x) * m.dx + (m.at.z - m.z) * m.dz < 0;
        if (!q.st && m.t > 1.6 && (D < 260 || (back && D < 900))) {
          q.st = 1;
          m.at = g;
        }
        return true;
      });
    }
    V = V.filter((v) => {
      if (v.wait > 0 || v.l.length) return true;
      if (v.down + v.leak) tell('wave', { n: v.n, down: v.down, leak: v.leak });
      return false;
    });
  }
  function step() {
    if (!e) return;
    if (e.of !== K.B) return (e = null), (V = []);
    if (V.length) track();
    if (!K.E.includes(e)) {
      if (!e.end) tell('gone', e);
      e.end = 1;
      return;
    }
    if (e.dead) {
      if (!e.dd) dead();
      return;
    }
    const k = e.hp / e.max, q = o.form[e.i + 1];
    if (!e.hf && k < 0.5) {
      e.hf = 1;
      tell('half', e);
    }
    if (q && k < q.k) {
      e.i++;
      hold();
      tell('form', e.i, e);
    }
  }
  function dead() {
    const q = e;
    e.dd = 1;
    K.sh = K.sh.filter((s) => s.own);
    K.rings = [];
    K.ms = K.ms.filter((m) => m.own || m.port);
    K.tp = K.tp.filter((t) => !t.foe);
    for (let i = 0; i < 9; i++)
      after(i * 0.55, () => {
        if (e !== q || !live()) return;
        const p = loc(e, rnd(-110, 110), 8, rnd(-12, 12));
        fx.boom(p[0], p[1], p[2], 3.4);
        Snd.at('blast', p[0], p[2], 0.9);
      });
    tell('dead', e);
  }
  const view = (a, D, y, ly) => {
    K.cq.set(e.x + Math.cos(a) * D, y, e.z + Math.sin(a) * D);
    K.cl.set(e.x, ly, e.z);
  };
  const CINE = {
    ecoIn(u) {
      if (e) view(e.h + 0.7 - u * 0.5, VW() < VH() ? 330 : 270, 9 + u * 9, 17);
    },
    ecoEnd(u, C) {
      if (e) view(2.2 + C.t * 0.02, VW() < VH() ? 400 : 330, 22, 12);
    },
  };
  const marks = () => (o.port && live() && !e.dead ? [{ x: o.port.x, z: o.port.z, y: 60, n: o.port.n || '港', c: '#7fd0ff', ar: V.length ? 1 : 0, nf: 1 }] : []); // nf：行き先ではない印
  const tag = (t) => t === e && t.open > 0 && '側面の扉 開放', broke = () => {};
  return {
    spawn, step, broke, marks, tag, CINE, clear, FORM: STEP,
    // 作戦の表に ...E.tab で広げる
    tab: { broke, marks, tag, CINE, tick: step },
    // 途中で数字を変える。渡す物は spawn と同じ
    set(p) {
      Object.assign(o, p);
      if (e) Object.assign(e, { vm: o.vm, arm: o.arm });
    },
    // 間隔を待たずに、港へ n 発撃たせる
    volley: (n = 8) => live() && !e.dead && o.port && volley(n),
    get e() {
      return live() ? e : null;
    },
    get k() {
      return e ? clamp(e.hp / e.max, 0, 1) : 0;
    },
    get leaks() {
      return leaks;
    },
    // いま港へ向かって飛んでいる数
    get fly() {
      return V.reduce((a, v) => a + v.l.length, 0);
    },
  };
};
