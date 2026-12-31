// 作戦 11「早期警戒機を守る」：甑島の北西の海で、真上を飛ぶモナーク 21 が敵の船団を調べ終わるまで守る。
// 敵機に近づかれると、調べるのが遅れる。山の陰から来る敵は、モナーク 21 が先に知らせる
Story.add(11, (K, Q, t) => {
  const { W, T, fx, clamp, wrap, rnd, mix } = K,
    hyp = Math.hypot,
    my = () => K.B.my,
    far = (a, b) => hyp(a.x - b.x, a.z - b.z);
  // 調べ終わるまでの秒（じゃまが無い時）、敵機がこれより近いと調べるのが遅れる（m）、真下とみなす半径（m）、攻撃機が撃つ距離（m）
  const RATE = 138,
    NEAR = 940,
    UNDER = 420,
    SHOOT = 900;
  // 島の南の海（山の陰）、夕日の方角
  const LEE = [
      [-260, 3500],
      [500, 3450],
      [1250, 3300]
    ],
    SUN = 2.62;

  // ───────── モナーク 21。m.c を中心に円を描いて飛ぶ。段階 2 は左の翼を傷め、低くなって西へ流れる
  function plane(x, z) {
    const S = 2.6,
      g = Q.put(new T.Group()),
      b = Giant.mesh('awacs', '#8b959b', S),
      ps = [-1, 1].map(s => {
        const p = Giant.mesh('prop', '#2b2f31', S);
        p.position.set(3.7 * S, 0.9 * S, s * 4.8 * S);
        g.add(p);
        return p;
      });
    g.add(b);
    g.rotation.order = 'YZX';
    const hp = 560 / DF().dm;
    const f = {
      k: 'F',
      x,
      z,
      y: 150,
      alt: 142,
      h: Math.PI,
      v: 62,
      vx: 0,
      vz: 0,
      hp,
      max: hp,
      L: 46,
      B: 58,
      top: 17,
      sc: 1,
      n: 'モナーク 21',
      fires: [],
      air: 1,
      rl: 0,
      pt: 0,
      s: {
        root: g,
        tilt: g,
        mat: b.material,
        items: [],
        place() {},
        dispose() {
          W.scene.remove(g);
        }
      }
    };
    f.show = () => {
      g.position.set(f.x, f.y, f.z);
      g.rotation.set(f.rl, -f.h, f.pt);
    };
    f.stp = (f, dt) => {
      const m = my();
      f.t = (f.t || 0) + dt;
      if (!f.dead) for (const [i, p] of ps.entries()) p.rotation.x += dt * (i || !m.hurt ? 27 : 9);
      if (f.dead) return fall(f, dt);
      if (!m.film) fly(f, dt);
      f.fires.length = 0;
      f.show();
      if (m.hurt) smoke(f, dt);
    };
    K.F.push(f);
    return f;
  }
  function fly(f, dt) {
    const m = my(),
      c = m.c,
      R = m.hurt ? 220 : 300;
    if (m.hurt && !K.B.cine) {
      m.c.x -= 11 * dt;
      m.c.z += Math.sin(K.B.pt * 0.07) * 7 * dt;
    }
    const d = far(f, c) || 1,
      a = Math.atan2(f.z - c.z, f.x - c.x) + 0.62,
      w = wrap(Math.atan2(c.z + Math.sin(a) * R - f.z, c.x + Math.cos(a) * R - f.x) - f.h),
      k = d > R * 1.6 ? 0.5 : 0.32;
    const tr = clamp(w, -k, k);
    f.h += tr * dt;
    f.rl += (clamp(tr * 1.5, -0.5, 0.5) - f.rl) * dt * 1.6;
    f.v += ((m.hurt ? 47 : 60) - f.v) * dt * 0.5;
    const y = (m.hurt ? 84 : 128) + Math.sin(f.t * 0.7) * 4 * (m.hurt ? 2 : 1);
    f.pt = clamp((y - f.y) * 0.006, -0.12, 0.12);
    f.y += clamp(y - f.y, -11, 9) * dt;
    f.alt = f.y - 8;
    f.vx = Math.cos(f.h) * f.v;
    f.vz = Math.sin(f.h) * f.v;
    f.x += f.vx * dt;
    f.z += f.vz * dt;
  }
  // 左の発動機からの煙と火
  function smoke(f, dt) {
    const [x, , z] = K.loc(f, -6, 0, -12);
    if (Math.random() < dt * 26) fx.puff(x, f.y + 3, z, W.C.dark, rnd(5, 8), 4, 4.5);
    if (Math.random() < dt * 14) fx.burn(x + rnd(-2, 2), f.y + 2, z, 0.55);
  }
  function fall(f, dt) {
    f.dt += dt;
    f.y -= (10 + f.dt * 22) * dt;
    f.rl += dt * 0.7;
    f.pt = -Math.min(0.5, f.dt * 0.2);
    f.x += f.vx * dt;
    f.z += f.vz * dt;
    f.show();
    fx.burn(f.x, f.y, f.z, 1.4);
    if (f.y < 2 && !f.gone) {
      f.gone = 1;
      fx.column(f.x, f.z, 1.3);
      Snd.at('column', f.x, f.z, 1.4);
    }
  }

  // ───────── 敵機と誘導弾
  const air = () => K.E.filter(e => e.k === 'a' && !e.dead && !e.gone),
    hunters = () => air().filter(e => e.goal === my().f && !(e.away > 20));
  // 無人機の編隊。4 機に 1 機は自艦へ向かう。from は出てくる所
  function wing(n, from, o = {}) {
    const [x, z] = from;
    for (let i = 0; i < n; i++)
      K.uav(x + ((i % 4) - 1.5) * 130 + rnd(-30, 30), z + (i >> 2) * 150 + rnd(-30, 30), 60, i % 4 === 3 ? K.P : my().f, {
        n: '連邦軍無人機',
        hp: 76 * DF().hp,
        max: 76 * DF().hp,
        cd: rnd(0.1, 1.4),
        v: rnd(140, 156),
        ...o
      });
  }
  const lee = (n, i) => wing(n, LEE[i], { lo: 1, ga: -92 });
  const west = (a, D) => [my().c.x + Math.cos(a) * D, my().c.z + Math.sin(a) * D];
  // 上（高い所から落ちてくる）と下（海面すれすれ）の誘導弾
  const raid = (n, a, o = {}) => K.raid(n, a, 3000, { at: my().f, just: 1, gap: 0.22, sp: 0.5, pop: 0, dmg: 38, ...o });
  // 自艦へ向かう誘導弾
  const own = (n, a) => K.raid(n, a, 3000, { just: 1, f: 0, gap: 0.3, sp: 0.6 });
  // 大型の攻撃機。島の陰から山を越えて来て、近づいてから誘導弾を 4 発撃つ
  function striker(x, z) {
    const v = Avia.mesh('bom', '#4b5249', 1.7),
      hp = 560 * DF().hp;
    if (!my().bg) {
      my().bg = 1;
      t.run('big', { tb: K.tb(x, z) }, 1);
    }
    W.scene.add(v.g);
    K.E.push({
      k: 'a',
      n: '連邦軍攻撃機',
      big: 1,
      goal: my().f,
      x,
      z,
      h: -Math.PI / 2,
      v: 122,
      alt: 70,
      vx: 0,
      vz: 0,
      hp,
      max: hp,
      L: 70,
      B: 78,
      top: 16,
      sc: 1,
      val: 500,
      tilt: 0,
      sn: 0,
      st: 0,
      fires: [],
      v3: v,
      stp: bomber,
      s: {
        root: v.g,
        tilt: v.g,
        mat: v.m.material,
        items: [],
        place() {},
        dispose() {
          W.scene.remove(v.g);
          v.m.material.dispose();
        }
      }
    });
  }
  function bomber(e, dt) {
    const f = my().f,
      P = K.P,
      go = () => {
        e.vx = Math.cos(e.h) * e.v;
        e.vz = Math.sin(e.h) * e.v;
        e.x += e.vx * dt;
        e.z += e.vz * dt;
      };
    if (e.dead) {
      e.dt += dt;
      e.alt -= (12 + e.dt * 30) * dt;
      e.tilt += dt * 0.6;
      go();
      e.v3.set(e.x, e.alt, e.z, e.h, -Math.min(0.6, e.dt * 0.2), e.tilt);
      fx.burn(e.x + rnd(-7, 7), e.alt, e.z + rnd(-7, 7), 1.2);
      const g = Land.y(e.x, e.z);
      if (e.alt < g + 2) {
        e.gone = 1;
        if (g > 0) fx.boom(e.x, g + 6, e.z, 3);
        else fx.column(e.x, e.z, 1);
        Snd.at(g > 0 ? 'blast' : 'column', e.x, e.z, 0.9);
      }
      return;
    }
    const d = far(e, f),
      a = e.away ? e.ah : Math.atan2(f.z - e.z, f.x - e.x),
      w = wrap(a - e.h);
    e.h += clamp(w, -0.3 * dt, 0.3 * dt);
    e.tilt += (clamp(w * 2, -0.6, 0.6) - e.tilt) * dt * 2;
    const ga = Math.max(e.away ? 240 : 120, Land.y(e.x + e.vx * 1.2, e.z + e.vz * 1.2) + 46);
    e.alt += clamp(ga - e.alt, -26, 40) * dt;
    go();
    e.v3.set(e.x, e.alt, e.z, e.h, clamp((ga - e.alt) * 0.005, -0.16, 0.2), e.tilt);
    if (Math.random() < dt * 12)
      for (const q of [-23, 23]) fx.trail(e.x - Math.cos(e.h) * 14 - Math.sin(e.h) * q, e.alt - 2, e.z - Math.sin(e.h) * 14 + Math.cos(e.h) * q, 0, 0.45);
    if (e.away && d > 3400) {
      e.gone = 1;
      return;
    }
    if (K.B.over || K.B.cine) return;
    if (!e.away && d < SHOOT && (e.st -= dt) < 0) {
      e.st = 0.4;
      e.sn++;
      K.missile({ x: e.x, y: e.alt - 7, z: e.z, dx: Math.cos(e.h), dy: 0, dz: Math.sin(e.h), up: 0.1, v: 185, dmg: 40, sz: 1.4, at: f, sd: 2.4 });
      Snd.at('msl', e.x, e.z, 0.8);
      if (e.sn === 1) {
        UI.alert('攻撃機、誘導弾発射');
        Snd.play('alarm');
      }
      if (e.sn > 3) {
        e.away = 99;
        e.ah = e.h + (e.x > f.x ? 1.9 : -1.9);
      }
    }
    if (P.bw && hyp(e.x - P.x, e.z - P.z) < 500) K.hurt(e, 11 * P.bw * dt, e.x, e.alt, e.z, { ally: 1 });
  }
  // 山の陰にいる敵機が、こちらから見えるようになるまでの秒。見えていれば 0。
  // bb は、撃っても山に当たるか。共通の判定は敵機の高さを見ないので、ここで決め直す
  function veil(e) {
    const P = K.P,
      B = K.B;
    if (B.t < (e.vt || 0)) return e.vs;
    e.vt = B.t + 0.4 + Math.random() * 0.2;
    e.vs = 0;
    e.bb = Land.block(e.x, e.z, P.x, P.z, Math.max(16, e.alt)) ? 1 : 0;
    const hid = (x, z, y) => Land.block(x, z, P.x, P.z, y, 24, 0);
    if (!hid(e.x, e.z, e.alt)) return 0;
    for (let i = 1; i < 15; i++) {
      const x = e.x + e.vx * i,
        z = e.z + e.vz * i;
      if (!hid(x, z, Math.max(e.alt, Land.y(x, z) + 40))) return (e.vs = i);
    }
    return (e.vs = 15);
  }
  // 山の陰から来る編隊は、島を越えるまで低く飛ぶ
  function masks() {
    const f = my().f;
    for (const e of air()) {
      veil(e);
      e.bk = e.bb;
      e.bkt = K.B.t + 1;
      if (e.lo && (e.z < 1500 || far(e, f) < 1300)) {
        e.lo = 0;
        e.ga = 46;
      }
    }
  }
  // 400 m まで近づいた敵機は、機関砲でモナーク 21 を撃つ
  function strafe(dt) {
    const m = my(),
      f = m.f,
      B = K.B;
    let n = 0;
    for (const e of hunters()) {
      const d = far(e, f);
      if (e.big || d > 400 || Math.cos(Math.atan2(f.z - e.z, f.x - e.x) - e.h) < 0.5) continue;
      n++;
      if ((B.t * 7 + e.x * 0.01) % 1 < 0.6) {
        const q = Math.random() * 0.8;
        W.line(mix(e.x, f.x, q), mix(e.alt, f.y, q), mix(e.z, f.z, q), mix(e.x, f.x, q + 0.18), mix(e.alt, f.y, q + 0.18), mix(e.z, f.z, q + 0.18), 0.5, 1, 0.5, 0.2);
      }
    }
    if (!n) return;
    f.hp -= n * 7.5 * DF().dm * dt;
    m.h0 = f.hp;
    B.gauge = Math.max(0, (f.hp / f.max) * 100);
    if (B.t > (m.sa || 0)) {
      m.sa = B.t + 0.6;
      UI.portHit();
      Snd.at('brrt', f.x, f.z, 0.7);
      if (Math.random() < 0.6) fx.burn(f.x + rnd(-9, 9), f.y, f.z + rnd(-9, 9), 0.4);
    }
    if (B.t > (m.sb || 0)) {
      m.sb = B.t + 9;
      UI.alert('モナーク 21、射撃を受けている');
      if (!m.gk) {
        m.gk = 1;
        must('gun');
      }
    }
    if (f.hp <= 0) K.hitF(f, 1);
  }
  // 残った敵機を帰らせる
  const home = () => {
    for (const e of air()) {
      e.away = 99;
      e.ah = e.x < K.P.x ? 2.7 : 0.4;
      e.goal = K.P;
    }
    K.ms = K.ms.filter(m => m.own);
  };

  // ───────── 味方：あきさめは南、うすづきは西
  function sirius(dt) {
    const A = K.A,
      P = K.P,
      g = my().a,
      x = P.x - 90,
      z = Math.min(P.z + 470, 1080),
      d = hyp(x - g.x, z - g.z),
      q = far(P, g);
    let be = d > 90 ? Math.atan2(z - g.z, x - g.x) : P.h,
      v = clamp(P.v + (d - 80) * 0.07 * Math.cos(wrap(be - g.h)), 5, 42);
    if (q < 280) be = Math.atan2(g.z - P.z, g.x - P.x);
    g.h = wrap(g.h + clamp(wrap(Land.steer({ ...g, L: A.L, B: A.B }, be) - g.h), -0.2 * dt, 0.2 * dt));
    g.v += (v - g.v) * dt * 0.5;
    g.x += Math.cos(g.h) * g.v * dt;
    g.z += Math.sin(g.h) * g.v * dt;
    Object.assign(A, g);
  }
  // モナーク 21 が回る所の真下の輪。入っていると、近接防御が届く
  function shade() {
    const f = my().c,
      e = W.cam.position,
      on = (my().on = far(K.P, f) < UNDER),
      c = on ? [0.03, 0.16, 0.13] : [0.24, 0.13, 0.03];
    for (let i = 0; i < 36; i += on ? 1 : 2) {
      const a = (i / 36) * TAU,
        b = ((i + 1) / 36) * TAU,
        x = f.x + Math.cos(a) * UNDER,
        z = f.z + Math.sin(a) * UNDER,
        u = f.x + Math.cos(b) * UNDER,
        v = f.z + Math.sin(b) * UNDER;
      W.line(x, W.height(x, z) + 1.6, z, u, W.height(u, v) + 1.6, v, Math.min(2.4, hyp(u - e.x, v - e.z) * 0.0055), ...c);
    }
  }
  // 必ず聞かせる台詞。特殊攻撃の無線で消えたら、もう一度流す
  const must = (k, v) => Q.must(t.say(k, v));
  // 特殊攻撃の間は待ち、終わってから流す。段階が変わったら流さない
  const tell = (k, next, v) => {
    const B = K.B,
      ph = B.ph,
      f = () => {
        if (K.B !== B || B.ph !== ph || B.over || B.done) return;
        if (B.SP || B.ST) K.after(0.6, f);
        else t.talk(k, next, v);
      };
    f();
  };
  const pct = () => Math.min(100, Math.floor(my().q * 100));

  return {
    sky: 'dusk',
    land: ['koshiki', 2600, 2900],
    need: ['L-JP-cls-akizuki'],
    gauge: 'モナーク 21',
    cpMax: 2,
    lone: 1,
    mob: { s: 'm', f: 4, e: 6, n: 16, t: 9 },
    rr: 2700,
    gl: { 1: ['モナーク 21 を直衛', '敵機の接近を許すと、針路の特定が遅れる'], 2: ['損傷したモナーク 21 を直衛', '直下に占位すると、CIWS の射程に入る'] },
    open(ph) {
      const B = K.B,
        P = K.P,
        two = ph > 1;
      Object.assign(P, { x: 60, z: 60, h: Math.PI, v: 22 });
      K.I.thr = K.I.thrS = 0.5;
      W.U.uAmp.value = 0.62;
      W.U.uFog.value = 0.00008;
      B.my = { q: two ? 0.5 : 0, hurt: 0, c: { x: -300, z: 260 }, a: { x: -40, z: 540, h: Math.PI, v: 22 }, film: 0, on: 1, h0: 0, bw: 0 };
      const f = (my().f = plane(300, -260));
      my().h0 = f.hp;
      if (two) wound();
    },
    CINE: {
      // 夕日の海。3 隻の上を、モナーク 21 が越えていく
      over(u, C) {
        // カメラの後ろから頭の上を越えて、夕日の方へ抜ける
        const m = my(),
          f = m.f,
          P = K.P,
          p = VW() < VH(),
          x = P.x + 250 - u * 50,
          z = P.z - (p ? 210 : 170),
          a = Math.atan2(P.z + 130 - z, P.x - 210 - x),
          D = 20 + u * 470,
          o = 26 - u * 60;
        m.film = 1;
        Object.assign(f, {
          x: x + Math.cos(a) * D - Math.sin(a) * o,
          z: z + Math.sin(a) * D + Math.cos(a) * o,
          y: 44 + u * 52,
          h: a - 0.1,
          rl: Math.sin(u * 4) * 0.14,
          pt: 0.05,
          v: 60
        });
        Q.eye(x, 13 + u * 5, z, P.x - 210, p ? 58 : 40, P.z + 130);
      },
      // 夕日の中から降りてきた敵機が、モナーク 21 の左の翼を撃つ
      dive(u, C) {
        const m = my(),
          f = m.f,
          c = Math.cos(f.h),
          s = Math.sin(f.h),
          k = C.t;
        m.film = 1;
        f.x += c * 0.9;
        f.z += s * 0.9;
        f.y = Math.max(96, f.y - 0.1);
        f.rl = k > 2.1 ? -0.34 * Math.min(1, k - 2.1) + Math.sin(k * 5) * 0.05 : 0;
        for (const i of [0, 1]) {
          const D = 420 - k * 210 - i * 70,
            a = SUN,
            x = f.x + Math.cos(a) * D + i * 34,
            z = f.z + Math.sin(a) * D,
            y = f.y + 26 + Math.max(0, D) * 0.32 + i * 12;
          W.prop('pe', x, y, z, -Math.cos(a) * 0.94, -0.3 * Math.sign(D || 1), -Math.sin(a) * 0.94, 2.3, 0.3 - i * 0.5);
          if (k > 0.5 && k < 2.2 && (k * 9 + i) % 1 < 0.6) {
            const q = Math.random() * 0.8;
            W.line(mix(x, f.x, q), mix(y, f.y, q), mix(z, f.z, q), mix(x, f.x, q + 0.16), mix(y, f.y, q + 0.16), mix(z, f.z, q + 0.16), 0.5, 1, 0.5, 0.2);
          }
        }
        if (k > 2.1 && !m.hurt) {
          wound();
          const [x, , z] = K.loc(f, 2, 0, -12);
          fx.boom(x, f.y, z, 1.4);
          Snd.play('blast', 1);
          W.shake = Math.max(W.shake, 1.2);
        }
        const p = VW() < VH(),
          D = p ? 150 : 118,
          a = f.h + 2.5 + k * 0.05;
        Q.eye(f.x + Math.cos(a) * D, f.y + 9 - k, f.z + Math.sin(a) * D, f.x, f.y + (p ? 6 : 3), f.z);
      },
      // モナーク 21 から見た、60 隻の船団
      fleet(u, C) {
        const m = my(),
          f = m.f,
          k = C.t,
          X = -7600,
          Z = -7600,
          p = VW() < VH(),
          x0 = X + 1180 - k * 20,
          z0 = Z + 520 - k * 11,
          y0 = 330,
          a = Math.atan2(Z - 80 - z0, X - 900 - x0),
          D = p ? 135 : 100,
          o = p ? 4 : 26;
        m.film = 1;
        Object.assign(f, {
          x: x0 + Math.cos(a) * D - Math.sin(a) * o,
          z: z0 + Math.sin(a) * D + Math.cos(a) * o,
          y: y0 - (p ? 6 : 8) + Math.sin(k * 0.8) * 1.5,
          h: a + 0.3,
          rl: -0.12 + Math.sin(k * 0.6) * 0.03,
          pt: 0
        });
        for (let i = 0; i < 60; i++) {
          const r = i % 6,
            c = (i / 6) | 0,
            x = X - 1700 + r * 380 + (c % 2) * 150,
            z = Z + 1150 - c * 270 - k * 9 + Math.sin(i * 7.3) * 34;
          W.prop('cargo', x, 1, z, 0, 0, -1, 1.15);
          W.line(x, 1.5, z + 330, x, 1.5, z + 70, 13, 0.028, 0.02, 0.015);
        }
        Q.eye(x0, y0, z0, X - 900, p ? 30 : 0, Z - 80);
      },
      // 翼を振って、夕日の方へ帰る
      bye(u, C) {
        const m = my(),
          f = m.f,
          P = K.P,
          k = C.t;
        m.film = 1;
        Object.assign(f, {
          x: P.x + 340 - k * 50,
          z: P.z - 130 + k * 20,
          y: 58 + k * k * 0.55,
          h: Math.PI - 0.38,
          rl: Math.sin(Math.max(0, k - 2) * 2.4) * 0.42 * clamp(1.5 - k / 9, 0, 1),
          pt: 0.06
        });
        const p = VW() < VH();
        Q.eye(P.x + (p ? 330 : 270), 30, P.z - 120, P.x - 300, p ? 62 : 44, P.z + 100);
      }
    },
    cineEnd(k) {
      const m = my();
      m.film = 0;
      if (k === 'over') UI.tip('敵機と誘導弾を、モナーク 21 に接近する前に撃墜');
    },
    hitF(f) {
      const m = my();
      if (f !== m.f) return;
      if (m.on && f.hp > 0) f.hp += (m.h0 - f.hp) * 0.35;
      m.h0 = f.hp;
      K.B.gauge = Math.max(0, (f.hp / f.max) * 100);
      UI.portHit();
      UI.alert('モナーク 21、被弾');
      Snd.at('blast', f.x, f.z, 0.7);
    },
    lostF(f) {
      if (f === my().f) K.fail('モナーク 21 を喪失');
    },
    tick(dt) {
      const B = K.B,
        m = my(),
        f = m.f;
      sirius(dt);
      const v = Mob.S && Mob.S[0];
      if (v && v.slot) v.slot = [640, 90];
      if (B.cine || B.over || B.ph > 2) return;
      shade();
      masks();
      strafe(dt);
      if (B.over) return;
      const l = hunters();
      m.bw = l.filter(e => far(e, f) < NEAR).length;
      m.q = Math.min(B.ph > 1 ? 1 : 0.5, m.q + (dt / RATE) * (m.bw ? 0.3 : 1) * (m.go ? 1 : 0));
    },
    // 自動操縦：輪の中を、ゆっくり回る
    ap() {
      const m = my(),
        P = K.P,
        c = m.c,
        d = far(P, c),
        a = Math.atan2(P.z - c.z, P.x - c.x) + 0.7;
      return d > UNDER * 0.8 ? [c.x - 80, c.z, { thr: 1 }] : [c.x + Math.cos(a) * 240, c.z + Math.sin(a) * 240, { thr: 0.42 }];
    },
    tag(e) {
      if (e.k !== 'a') return null;
      if (e.vs) return `山陰　出現まで ${e.vs} 秒`;
      return e.big && !e.away ? `攻撃機　発射まで ${Math.max(0, (far(e, my().f) - SHOOT) / e.v).toFixed(0)} 秒` : null;
    },
    marks() {
      const m = my(),
        f = m.f,
        B = K.B,
        o = [];
      if (B.ph > 2) return o;
      o.push({ x: f.x, z: f.z, y: f.y + 12, n: m.on ? 'モナーク 21' : 'モナーク 21　直下へ', c: m.bw ? '#ff8d7a' : '#9fd4e6', v: clamp(f.hp / f.max, 0, 1), ar: 1 });
      const l = air().filter(e => e !== B.lock && !(e.away > 20)),
        h = l.filter(e => e.vs).sort((a, b) => a.vs - b.vs)[0];
      if (h) o.push({ x: h.x, z: h.z, y: Math.max(h.alt, 120) + 24, n: `山陰　出現まで ${h.vs} 秒`, c: '#dcb566', br: 1 });
      const g = l.filter(e => e.big && !e.away && !e.vs).sort((a, b) => far(a, f) - far(b, f))[0];
      if (g) o.push({ x: g.x, z: g.z, y: g.alt + 22, n: `攻撃機　発射まで ${Math.max(0, (far(g, f) - SHOOT) / g.v).toFixed(0)} 秒`, c: '#ff8d7a', br: 1 });
      return o;
    },
    bar: () => [my().q, '', my().bw ? 0 : 1],
    rad(g) {
      const m = my(),
        f = m.c;
      if (K.B.ph > 2) return;
      g.strokeStyle = m.on ? 'rgba(127,227,200,.8)' : '#ffb45c';
      g.lineWidth = 40;
      g.beginPath();
      g.arc(f.x, f.z, UNDER, 0, 7);
      g.stroke();
    },
    PH: {
      1: {
        goal: () => `${my().on ? 'モナーク 21 を直衛' : 'モナーク 21 の直下へ'}　針路の特定 ${pct()} %${my().q > 0.498 ? '、旋回中' : my().bw ? '、敵機接近' : ''}`,
        enter() {
          const m = my(),
            B = K.B,
            n = 8;
          Snd.music('strait');
          K.cine('over', 6.6);
          t.run('go', null, 1);
          m.go = 1;
          Q.seq([
            [
              7.4,
              () => {
                lee(n, 1);
                must('w1', { tb: K.tb(...LEE[1]), n });
              }
            ],
            [12, () => UI.tip('山陰の敵も、モナーク 21 が先に探知して知らせる')],
            [17, () => wing(7, west(SUN, 2700))],
            [
              26,
              () => {
                lee(6, 0);
                raid(6, SUN + 0.5, { pop: 1 });
                own(6, SUN);
              }
            ],
            // 敵が途切れたところで、モナーク 21 の管制員が話す
            [
              34,
              function calm() {
                if (B.pt < 50 && (hunters().length > 1 || m.bw || K.ms.some(q => !q.own))) Q.at(0.6, calm);
                else
                  tell('talk', () => {
                    m.tk = 1;
                  });
              }
            ]
          ]);
        },
        step() {
          const B = K.B,
            m = my();
          if (!m.w2 && (m.tk || B.pt > 82)) {
            m.w2 = 1;
            const n = 21,
              a = SUN;
            K.after(1.2, () => {
              if (K.B !== B || B.ph > 1) return;
              raid(9, a + 0.15);
              raid(6, a - 0.35, { pop: 1, gap: 0.3 });
              own(n - 15, a + 0.5);
              must('asm', { tb: K.tb(...west(a, 3000)), n });
              UI.tip('「AW AUTO」を押すと、3 隻の対空誘導弾で分担して迎撃する');
            });
            Q.at(9, () => lee(8, 2));
            Q.at(17, () => {
              wing(7, west(SUN + 0.5, 2600));
              own(6, SUN + 1);
            });
            Q.at(24, () => {
              lee(7, 0);
              m.w3 = 1;
            });
          }
          if (B.done || B.cine || B.SP || B.ST || !m.w3 || m.q < 0.499) return;
          B.done = 1;
          must('half');
          const go = () => (B.SP || B.ST ? Q.at(0.5, go) : K.go(2));
          Q.at(5.2, go);
        }
      },
      2: {
        goal: () => `${my().on ? 'モナーク 21 を直衛' : 'モナーク 21 の直下へ'}　針路の特定 ${pct()} %${my().bw ? '、敵機接近' : ''}`,
        enter(re) {
          const B = K.B,
            m = my(),
            f = m.f;
          m.go = 1;
          B.co = Math.max(B.co || 0, 1);
          K.ms = K.ms.filter(m => m.own);
          for (const e of air()) {
            e.away = 99;
            e.ah = e.h;
          }
          if (!re) K.rest(0.2, 30);
          const go = () => {
            const n = 8;
            Snd.music('last', 1);
            Q.seq([
              [
                0.6,
                () => {
                  lee(n, 1);
                  must('last', { n });
                }
              ],
              [
                10,
                () => {
                  raid(9, SUN + 0.3, { sp: 0.7 });
                  own(6, SUN);
                }
              ],
              [17, () => striker(LEE[2][0], LEE[2][1])],
              [25, () => wing(8, west(SUN, 2600))],
              [
                33,
                () => {
                  striker(LEE[0][0], LEE[0][1]);
                  striker(LEE[1][0], LEE[1][1] + 260);
                }
              ],
              [
                42,
                () => {
                  raid(9, SUN);
                  raid(8, SUN + 0.8, { pop: 1 });
                  own(7, SUN + 0.4);
                }
              ],
              [50, () => lee(8, 1)],
              [
                58,
                () => {
                  striker(LEE[2][0], LEE[2][1]);
                  wing(6, west(SUN + 0.6, 2600));
                }
              ],
              [
                68,
                () => {
                  raid(13, SUN + 0.2, { sp: 0.9 });
                  own(7, SUN + 1);
                }
              ],
              [
                78,
                () => {
                  lee(8, 0);
                  striker(LEE[1][0], LEE[1][1]);
                }
              ]
            ]);
          };
          if (re) {
            t.run('hit');
            Q.at(4.5, go);
            return;
          }
          // 夕日の中から来た敵機に、左の翼を撃たれる
          Object.assign(f, { h: Math.PI });
          K.cine('dive', 1e9, { hold: 1 });
          Snd.music('dark', 0.6);
          Q.at(2.5, () =>
            t.talk('hit', () => {
              if (K.B !== B || B.over) return;
              B.cine = null;
              m.film = 0;
              go();
            })
          );
        },
        step() {
          const B = K.B,
            m = my();
          if (B.done || B.cine || m.q < 1) return;
          B.done = B.fin = 1;
          home();
          UI.mark('敵船団の針路を特定', 1);
          Snd.play('ok');
          Snd.music(null, 3);
          Q.at(3.2, () => K.go(3));
        }
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B,
            m = my(),
            l = t.say('end');
          B.tEnd ||= B.t;
          UI.fade(1);
          K.after(1.3, () => {
            if (K.B !== B) return;
            for (const e of air()) e.gone = 1;
            K.ms = [];
            K.sh = [];
            const fog = W.U.uFog.value;
            W.U.uFog.value = 0.00004;
            UI.fade(0);
            K.cine('fleet', 1e9, { hold: 1, talk: 1 });
            Snd.music('done', 1.5);
            UI.card('1738', '奄美東方');
            K.after(3, () => UI.card(null));
            K.after(1.6, () =>
              K.talk(l.slice(0, 2), () => {
                UI.fade(1);
                K.after(1.3, () => {
                  if (K.B !== B) return;
                  W.U.uFog.value = fog;
                  K.cine('bye', 1e9, { hold: 1, talk: 1 });
                  UI.fade(0);
                  K.after(0.8, () => K.talk(l.slice(2), () => K.after(1.6, () => K.B === B && K.win(0))));
                });
              })
            );
          });
        },
        step() {}
      }
    }
  };
  function wound() {
    const m = my(),
      f = m.f;
    m.hurt = 1;
    f.hp = Math.min(f.hp, f.max * 0.75);
    f.hp = Math.max(f.hp, f.max * 0.55);
    m.h0 = f.hp;
    K.B.gauge = (f.hp / f.max) * 100;
  }
});
