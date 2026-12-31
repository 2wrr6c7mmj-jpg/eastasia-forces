// 規格外艦カテドラル（最大戦艦、全長 713 m、六連装砲塔 4 基）。作戦の表に ...Y.tab を広げ、open で Y.spawn({…}) を呼べば出る。
// aim を渡すと、その点（浜など）を撃つ。自艦が近づくか当てると、砲を自艦に向ける。砲塔 4 基を壊すと、真ん中から折れて沈む
const BsHydra = (K) => {
  const { W, fx, clamp, rnd, wrap, sm, mix, loc, LP, cq, cl } = K,
    G = Big(K),
    hyp = Math.hypot,
    // 折れる所（船体の中心から前へ）
    CUT = -26,
    me = () => (K.Y && K.Y.hyd && !K.Y.gone ? K.Y : null),
    // 縦長の画面では、離れて全体を入れる
    far = (k) => (VW() < VH() ? k : 1);
  // 数字の既定は、前の作戦と同じ強さ
  const DEF = {
    // 撃つ点 {x, z}。無ければ初めから自艦を撃つ。near より近づくか、当てられると自艦へ向ける
    aim: null, near: 2600,
    // 速さ：点を撃っている間、自艦と向き合う間（far より遠い時は v2）。出た場所から離れてよい距離（点を撃つ間は半分）
    v0: 4, v: 7, v2: 16, far: 3000, rg: 1500,
    // 1 砲塔の耐久、点、副砲の激しさ（0 で撃たない）、副砲の届く距離
    hp: 1240, val: 8000, side: 1, srg: 2500,
    // 1 なら探照灯をつける・reveal() か wake() まで動かない。dead は、初めから壊れている砲塔の番号
    lt: 0, hid: 0, dead: [],
    // 沈む場面の秒
    film: 13.6,
  };
  const PART = {
    // 自艦への 6 発：間隔の倍率、円の半径、威力
    gun: { rl: 1, r: 78, dm: 1 },
    // 点への 6 発：間隔（秒）、散らばり、作戦の site に渡る威力
    shot: { t: 9, r: 170, dm: 1.4 },
  };

  function spawn(o = {}) {
    G.drop(me());
    const s = { ...DEF, ...o, vt: 5, cs: 0, on: o.on || {} };
    for (const k in PART) s[k] = { ...PART[k], ...o[k] };
    const a = K.agent(Hydra.design(), 'Y'), h = o.h ?? Math.PI, hp = s.hp * G.hpk();
    let x = o.x ?? K.P.x + 2600, z = o.z ?? K.P.z;
    if (Land.on) [x, z] = Land.sea(x, z, 420);
    Object.assign(a, {
      hyd: s, n: 'カテドラル', x, z, h, v: s.aim ? s.v0 : s.v, boss: 1, hp: 9e9, max: 9e9, top: 112, val: s.val, vc: 5, hid: s.hid, lamps: [],
    });
    s.x0 = x;
    s.z0 = z;
    a.pt = a.s.items.filter((i) => i.p.t === 'x:six').map((i, no) => (
      { i, par: a, n: i.p.tg, no, tur: 1, hp, max: hp, k: 'p', L: 90, B: 60, r: 30, val: 1500 }));
    a.tur = a.pt;
    a.tl = () => a.tur;
    a.prof = (l, w) => {
      let top = 21;
      for (const [x0, x1, y] of [[60, 135, 62], [-150, -100, 58], [-110, 60, 84], [135, 262, 44], [-262, -150, 40]])
        if (l > x0 && l < x1) top = Math.abs(w) < 34 ? y : top;
      if (Math.abs(l - 91) < 14 || Math.abs(l + 120) < 13) top = Math.abs(w) < 13 ? 118 : top;
      return top;
    };
    a.s.place(x, z, h, 0, 0, 0);
    K.Y = a;
    K.E.push(a);
    for (const i of s.dead) if (a.tur[i]) G.wreck(a.tur[i]);
    s.sum = sum(a);
    return a;
  }
  const sum = (e) => e.tur.reduce((n, q) => n + Math.max(0, q.hp), 0);
  // 砲を向ける相手。点 {x, z} か、何も渡さなければ自艦
  function aim(p) {
    const e = me();
    if (!e) return;
    e.hyd.aim = p ? { x: p.x, z: p.z } : null;
    e.hyd.vt = Math.max(e.hyd.vt, 3.5);
  }

  // ───────── 動き
  // 向き a へ進む先に、陸が無いか。艦が長く、曲がるのが遅いので、1 km 先まで見る
  const free = (e, a) => !Land.on || [300, 480, 680, 900, 1150].every((d) => Land.sd(e.x + Math.cos(a) * d, e.z + Math.sin(a) * d) < -140);
  // 行きたい向き w が陸でふさがっていれば、いちばん近い空いた向きにする。回る側は、抜けるまで変えない
  function way(e, w) {
    const s = e.hyd, g = s.sd || (Math.sin(w - e.h) < 0 ? -1 : 1);
    if (free(e, w)) return (s.sd = 0), w;
    for (let i = 1; i < 12; i++) for (const d of [g, -g]) if (free(e, w + d * i * 0.26)) return (s.sd = d), w + d * i * 0.26;
    const [x, z] = Land.grad(e.x, e.z);
    return Math.atan2(-z, -x);
  }
  function move(e, s, dt, D) {
    const P = K.P, home = hyp(e.x - s.x0, e.z - s.z0);
    let w, v;
    if (e.hid) [w, v] = [e.h, s.v0];
    else {
      // 相手に横腹を向けて、全部の砲塔で撃つ。離れすぎたら、出た場所へ戻る
      const t = s.aim || P, b = Math.atan2(t.z - e.z, t.x - e.x), d = Math.sign(Math.sin(e.h - b)) || 1;
      w = home > s.rg * (s.aim ? 0.5 : 1) ? Math.atan2(s.z0 - e.z, s.x0 - e.x) : b + d * 1.45;
      v = s.aim ? s.v0 : D > s.far ? s.v2 : s.v;
    }
    if (K.B.t > (s.wt || 0)) {
      s.wt = K.B.t + 0.6;
      s.hc = way(e, w);
      s.slow = !free(e, e.h);
    }
    // 先に陸がある間は、行き足を落として回る
    if (s.slow) v = Math.min(v, 3);
    e.v += (v - e.v) * dt * 0.12;
    e.h += clamp(wrap(s.hc - e.h), -0.034 * dt, 0.034 * dt);
    e.vx = Math.cos(e.h) * e.v;
    e.vz = Math.sin(e.h) * e.v;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    if (Land.on) Land.push(e);
    e.roll *= Math.exp(-dt * 0.5);
    e.s.place(e.x, e.z, e.h, e.v * 1.5, e.roll, dt);
  }

  // ───────── 見た目：艦首の波、煙突の煙、探照灯 3 本
  function smoke(e, dt) {
    if (e.v > 5)
      for (let i = 0; i < 2; i++)
        if (Math.random() < e.v / 40) {
          const p = loc(e, 340 - rnd(0, 40), 3, (i ? 1 : -1) * rnd(8, 26));
          fx.puff(p[0], 3, p[2], W.C.white, 8, 1.7, rnd(4, 9));
        }
    for (const [x, h] of [[17, 35.4], [-4, 35.4], [-25, 34.4]])
      if (Math.random() < dt * (e.v > 15 ? 16 : 8)) {
        const p = loc(e, x * 2.4, h * 2.4, 0);
        fx.puff(p[0], p[1], p[2], W.C.smoke, 17, 5, 13);
        if (e.v > 15 && Math.random() < 0.3) fx.dot(p[0] + rnd(-8, 8), p[1] + 4, p[2] + rnd(-8, 8), W.C.fire, 9, 0.5);
      }
  }
  function beams(e, s) {
    [[26, 27, 4], [-15, 25, -4], [-35, 25, 4]].forEach((l, n) => {
      const [x, y, z] = loc(e, l[0] * 2.4, (l[1] + 1.6) * 2.4, l[2] * 2.4), P = K.P,
        a = Math.atan2(P.z - z, P.x - x) + Math.sin(K.B.t * (0.5 + n * 0.13) + n * 2) * (0.16 + n * 0.07),
        r = hyp(P.x - x, P.z - z) + 120, bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r;
      for (const [w, k] of [[30, 0.0035], [11, 0.009]]) W.line(bx, 2, bz, x, y, z, w, k, k, k * 0.94);
      fx.dot(x, y, z, [14, 14, 12], 13, 0.05);
      if (n) return;
      if (!s.lamp) e.lamps.push((s.lamp = W.lamp(0, 40, 0, 120, [0.9, 0.9, 0.8])));
      Object.assign(s.lamp, { x: bx - Math.cos(a) * 120, y: 34, z: bz - Math.sin(a) * 120 });
    });
  }
  function light(on) {
    const e = me(), s = e && e.hyd;
    if (!e) return;
    s.lt = on;
    if (!on && s.lamp) {
      W.lampOff(s.lamp);
      s.lamp = null;
    }
  }

  // ───────── 攻撃
  // 点を撃つ。着弾は作戦の表の site に届く
  function bombard(e, s) {
    const l = e.tur.filter((q) => q.hp > 0 && q.on), t = s.aim;
    if (!l.length) return;
    const q = l[(s.no = (s.no || 0) + 1) % l.length], D = hyp(t.x - q.x, t.z - q.z), n = K.sh.length;
    G.salvo(q, t.x + rnd(-1, 1) * s.shot.r, t.z + rnd(-1, 1) * s.shot.r, { T: clamp(D / 520, 4.3, 9) + 2, r: 110, port: s.shot.dm });
    for (const m of K.sh.slice(n)) m.ey = Math.max(3, Land.y(m.ex, m.ez) + 3);
    s.vt = s.shot.t;
  }
  // 副砲：近いほうの舷側から、細かい弾幕
  function broadside(e, s, dt, D) {
    if ((s.cs -= dt) > 0 || D > s.srg || !s.side) return;
    s.cs = rnd(0.5, 0.95) / s.side;
    const P = K.P, dx = P.x - e.x, dz = P.z - e.z, d = Math.sign(-dx * Math.sin(e.h) + dz * Math.cos(e.h)) || 1,
      [x, y, z] = loc(e, 47 * 2.4 - ((Math.random() * 9) | 0) * 11.6 * 2.4, 13.5, d * 41), v = 400, q = D / v, r = 24 + D * 0.02;
    for (let n = 0; n < 2; n++)
      K.shell({
        sx: x, sy: y, sz: z, ex: P.x + P.vx * q + rnd(-r, r) + rnd(-r, r), ey: 5, ez: P.z + P.vz * q + rnd(-r, r) + rnd(-r, r),
        v: v * rnd(0.95, 1.05), dmg: 5, spl: 5, cal: 180, w: 1.5,
      });
    fx.muzzle(x, y, z, dx / D, dz / D, 1.7);
    Snd.at('gun', x, z, 1.2);
  }

  // ───────── 毎コマ
  function step(dt) {
    const e = me();
    if (!e) return;
    G.run(e, dt);
    if (me() !== e) return;
    const s = e.hyd, P = K.P, B = K.B;
    if (e.dying) return sink(e, s, dt);
    if (s.show && !B.cine) wake();
    const D = hyp(P.x - e.x, P.z - e.z) || 1;
    for (const q of e.tur) [q.ax, q.az] = s.aim ? [s.aim.x, s.aim.z] : [null, null];
    move(e, s, dt, D);
    G.turrets(dt);
    G.fires(dt);
    smoke(e, dt);
    if (s.lt) beams(e, s);
    if (e.hid || B.cine || B.over) return;
    const b = Land.hid(e, P.x, P.z, B.t), n = sum(e);
    for (const q of e.tur) q.bk = b;
    s.vt -= dt;
    if (s.aim) {
      if (D < s.near || n < s.sum - 1) {
        aim(null);
        s.on.turn?.();
      } else if (s.vt < 0) bombard(e, s);
    } else if (!b) {
      const { rl, ...o } = s.gun;
      if (s.vt < 0 && G.volley(o)) s.vt = [0, 8.6, 7, 5.9, 5.1][e.tur.filter((q) => q.hp > 0).length] * rl;
      broadside(e, s, dt, D);
    }
    s.sum = sum(e);
  }
  function broke(q) {
    const e = me();
    if (!e) return;
    G.broke(q);
    if (me() !== e) return;
    const s = e.hyd, n = e.tur.filter((p) => p.hp > 0).length;
    s.on.broke?.(q, n);
    if (n === 2) s.on.half?.();
    if (n) return;
    light(0);
    G.down(e);
    G.later(e, 0.8, () => {
      e.cs = G.side(e, [[330, 40, 520 * far(1.55)], [-90, 24, 760 * far(1.55)], [-10, 50, 820 * far(1.55)]], flank(e));
      G.film(e, 'hydSink', s.film, () => s.on.sunk?.());
    });
    s.on.dead?.();
  }
  // 自艦のいる舷。1 が右
  const flank = (e) => Math.sign(-(K.P.x - e.x) * Math.sin(e.h) + (K.P.z - e.z) * Math.cos(e.h)) || 1;

  // ───────── 沈む艦を 2 つに折る
  function split(e) {
    const b = (e.s2 = Ship.make(e.s.d, { hm: false })), U = (s) => s.mat.userData.u;
    b.items.forEach((q, i) => { if (q.x > CUT || e.s.items[i].off) b.tilt.remove(q.o); });
    for (const q of e.s.items) if (q.x <= CUT && q.o.parent === e.s.tilt) e.s.tilt.remove(q.o);
    U(e.s).uChar.value = U(b).uChar.value = 0.5;
    U(e.s).uCt.value.set(CUT, -1);
    U(b).uCt.value.set(CUT, 1);
    e.br = 0;
    const p = loc(e, CUT, 30, 0);
    W.lamp(p[0], 120, p[2], 1900, [7, 5, 3], 2.4);
    W.skyFlash(0, p[0] - W.cam.position.x, p[2] - W.cam.position.z, 160, [1.5, 0.85, 0.4], 1);
    K.B.fl = 1.4;
    for (let i = 0; i < 9; i++) fx.boom(...loc(e, CUT + rnd(-60, 60), rnd(20, 130), rnd(-30, 30)), rnd(5, 8));
    fx.bigflash(p[0], 60, p[2], 0, 0, 1.6);
    fx.column(p[0], p[2], 1.6);
    W.shake = 2.2;
    Snd.at('blast', p[0], p[2], 1.6);
    UI.white();
  }
  function sink(e, s, dt) {
    const t = (e.dt += dt);
    e.v *= Math.exp(-dt * 0.5);
    e.x += Math.cos(e.h) * e.v * dt;
    e.z += Math.sin(e.h) * e.v * dt;
    for (const f of e.fires) {
      const y = f.q.i.y + 14, [x, , z] = loc(e, f.q.i.x, y, 0);
      Object.assign(f.l, { x, y: y + 18, z, k: Math.max(0, 0.9 - (e.br || 0) * 0.07) });
      if (Math.random() < dt * 10 && t < 12) fx.burn(x + rnd(-14, 14), y, z + rnd(-14, 14), 3.4);
    }
    if (t > 1.6 && t < 5.2 && Math.random() < dt * 5.5) {
      const p = loc(e, rnd(-260, 240), rnd(14, 40), rnd(-24, 24));
      fx.boom(...p, rnd(2, 4));
      Snd.at('boom', p[0], p[2], 2);
    }
    if (t > 5.4 && e.br == null) split(e);
    if (e.br == null) return e.s.place(e.x, e.z, e.h, e.v, (e.roll += dt * 0.004), dt);
    const b = (e.br += dt), k = sm(0, 9, b), c = Math.cos(e.h), n = Math.sin(e.h), dn = -26 * k - Math.max(0, b - 4) * 4.4 - Math.max(0, b - 9) ** 2 * 0.3;
    // 前半分（e.s）は艦首を、後ろ半分（e.s2）は艦尾を上げて、離れながら沈む
    Object.assign(e.s, { down: dn, pitchK: 0.36 * sm(0, 9.5, b) });
    Object.assign(e.s2, { down: dn, pitchK: -0.4 * k });
    e.s.place(e.x + c * b * 1.8, e.z + n * b * 1.8, e.h + 0.02 * b, 0, -0.09 * k, dt);
    e.s2.place(e.x - c * b * 1.4, e.z - n * b * 1.4, e.h, 0, 0.06 * k, dt);
    if (b < 16 && Math.random() < 0.8) {
      const p = loc(e, CUT + rnd(-30, 30), 0, rnd(-34, 34));
      fx.puff(p[0], 3, p[2], W.C.white, 22, 3, rnd(10, 34));
    }
    if (b < 6 && Math.random() < 0.3) {
      const p = loc(e, CUT + rnd(-50, 50), 24, 0);
      fx.burn(p[0], Math.max(4, 40 + dn), p[2], 5);
    }
    if (b > 32) G.drop(e);
  }

  // ───────── 場面のカメラ。自艦のいる舷から見る。陸に埋まる時は反対の舷
  // 登場の場面。点を撃っている時は、後半で砲の向く先を映して 1 回撃つ。t 秒、card 0 で題の札なし、star は照明弾 3 発（夜の作戦では、既定で上がる）。終わると動き出す
  function reveal(o = {}) {
    const e = me();
    if (!e) return;
    const s = e.hyd, q = far(1.5);
    e.hid = s.show = 1;
    e.cs = G.side(e, [[420, 10, 300 * q], [330, 20, 350 * q]], flank(e));
    K.cine('hydIn', o.t || 9.6);
    if (s.aim) G.later(e, (o.t || 9.6) * 0.68, () => { if (s.show && s.aim) bombard(e, s); });
    if (o.star ?? K.B.night) G.stars(e, [230, -20, -250].map((x) => [x, 250 * e.cs]));
    if (o.card !== 0) G.later(e, 4.3, () => { if (s.show) UI.card('全長 713 m・六連装砲塔 4 基', 'カテドラル'); });
  }
  function wake() {
    const e = me();
    if (!e) return;
    e.hid = e.hyd.show = 0;
    e.hyd.vt = Math.max(e.hyd.vt, 3);
    e.hyd.on.ready?.();
  }
  const CINE = {
    hydIn(u) {
      const e = me(), P = K.P;
      if (!e) return;
      if (u < 0.62) {
        const w = u / 0.62, q = far(1.5);
        LP(e, mix(420, 330, w) * q, mix(10, 20, w), e.cs * mix(300, 350, w) * q, cq);
        LP(e, mix(110, 40, w), mix(40, 50, w), 0, cl);
      } else {
        const w = (u - 0.62) / 0.38, t = e.hyd.aim;
        if (t) {
          // 艦の後ろの上から、撃たれている点の方を見る
          const a = Math.atan2(t.z - e.z, t.x - e.x), c = Math.cos(a), n = Math.sin(a), L = far(1.35) * (800 - w * 60);
          cq.set(e.x - c * L - n * 120, 250 + w * 20, e.z - n * L + c * 120);
          cl.set(e.x + c * 900, 0, e.z + n * 900);
          return;
        }
        const a = Math.atan2(e.z - P.z, e.x - P.x), c = Math.cos(a), n = Math.sin(a), L = P.L * 0.95;
        cq.set(P.x - c * L - n * P.L * 0.5, 13 + w * 5, P.z - n * L + c * P.L * 0.5);
        cl.set(P.x + c * 900, 40, P.z + n * 900);
      }
    },
    hydSink(u, C) {
      const e = me(), t = C.t, q = far(1.55);
      if (!e) return;
      if (t < 5.3) {
        const w = t / 5.3;
        LP(e, 330 - w * 40, 40 + w * 8, (520 - w * 40) * q * e.cs, cq);
        LP(e, 10, 46, 0, cl);
      } else {
        const w = (t - 5.3) / 8.2;
        LP(e, -90 + w * 80, 24 + w * 26, (760 + w * 60) * q * e.cs, cq);
        LP(e, 0, 70 - w * 30, 0, cl);
      }
    },
  };
  const isOpen = (q) => q.hp > 0 && q.open > 0,
    tag = (t) => t.par && t.par.hyd && isOpen(t) && '装甲扉 開放',
    marks = () => {
      const e = me();
      if (!e || e.dying || e.hid || K.B.cine) return [];
      return e.tur.filter((q) => isOpen(q) && q !== K.B.lock).map((q) => ({ x: q.x, z: q.z, y: q.y + 34, n: '装甲扉 開放' }));
    };
  // 点への着弾：土煙と火。作戦の側は on.beach で数える
  function site(x, y, z, dmg) {
    const e = me();
    fx.boom(x, y, z, 3.4);
    for (let i = 0; i < 6; i++) fx.puff(x + rnd(-16, 16), y + 5, z + rnd(-16, 16), [0.3, 0.26, 0.2], rnd(12, 20), rnd(7, 13), rnd(6, 26));
    Snd.at('boom', x, z, 1.5);
    e?.hyd.on.beach?.(x, z, dmg);
  }
  return {
    spawn, step, broke, marks, tag, CINE, aim, light, reveal, wake, site,
    impact: G.impact,
    clear: () => G.drop(me()),
    dist: () => (me() ? hyp(me().x - K.P.x, me().z - K.P.z) : 9e9),
    set: (o) => me() && G.tune(me().hyd, o),
    get e() { return me(); },
    tab: { broke, marks, tag, CINE, site, impact: G.impact, tick: step, weak: 1.7 },
  };
};
