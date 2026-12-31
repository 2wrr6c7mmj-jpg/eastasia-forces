// 作戦 12「志布志湾」：浜へ向かう揚陸艦を湾の中で沈める → カテドラルが浜の陣地を撃つ。砲を自艦に引き付けて、日没まで持ちこたえる → 30 機の爆撃機と一緒に、カテドラルの砲塔を減らして折る
Story.add(12, (K, Q, t) => {
  const { W, fx, clamp, rnd, wrap } = K,
    hyp = Math.hypot,
    Y = BsHydra(K, Q),
    my = () => K.B.my;
  // 浜の陣地（西から順。揚陸艦は、その前の岸に着く）、上陸を許せる数、段階 2 の始まりから日没までの秒、カテドラルが自艦を忘れて浜を撃ち直すまでの秒
  const POS = [
      [-2112, -1002],
      [-1718, -1208],
      [-1372, -1373],
      [-780, -1587],
      [-420, -1620],
      [142, -1306]
    ],
    LIM = 5,
    SUN = 100,
    FORGET = 15,
    AIR = 26;
  const HARBOR = { x: -800, z: -1420 },
    SEA = { x: 1850, z: 2750 };
  const far = (a, b = K.P) => hyp(a.x - b.x, a.z - b.z);
  // 浜へ向かっている揚陸艦、近い順
  const coming = () =>
    my()
      .l.filter(e => !e.dead && !e.gone && !e.ok)
      .sort((a, b) => a.eta - b.eta);

  // ───────── 揚陸艦
  // p は着く岸の番号（西から順）
  function lst(p, x, z, v) {
    const e = K.agent(merc('f:lst', '#59615c'), 'm'),
      hp = 800 * DF().hp,
      [bx, bz] = Land.sea(...POS[p], 78);
    Object.assign(e, {
      x,
      z,
      h: Math.atan2(bz - z, bx - x),
      n: '揚陸艦',
      pd: 0.3,
      hp,
      max: hp,
      sc: 1,
      vm: v,
      v,
      val: 700,
      side: p % 2 ? 1 : -1,
      g: [],
      lst: 1,
      bx,
      bz,
      eta: 999,
      stp: sail
    });
    e.s.place(e.x, e.z, e.h, 0, 0, 0);
    K.E.push(e);
    my().l.push(e);
    return e;
  }
  // 決まった岸へ、まっすぐ進む
  function sail(e, dt) {
    if (e.dead) return K.sinking(e, dt);
    e.h += clamp(wrap(Math.atan2(e.bz - e.z, e.bx - e.x) - e.h), -0.12 * dt, 0.12 * dt);
    e.v += ((e.ok ? 0 : e.vm * (e.hp < e.max * 0.35 ? 0.75 : 1)) - e.v) * dt * 0.6;
    e.vx = Math.cos(e.h) * e.v;
    e.vz = Math.sin(e.h) * e.v;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    e.s.place(e.x, e.z, e.h, e.v, 0, dt);
    for (const f of e.fires) if (Math.random() < 0.24) fx.burn(...K.loc(e, f[0], f[1], f[2]), f[3]);
  }
  // 5 隻が 2 列で来る。進む道が交わらないように、西の列は西の岸へ、東の列は東の岸へ向かう。w は、使う岸の始まりの番号
  function wave(x, z, v, w) {
    const a = Math.atan2(z - HARBOR.z, x - HARBOR.x),
      c = Math.cos(a),
      s = Math.sin(a);
    [
      [4, 1],
      [2, 1],
      [0, 1],
      [3, -1],
      [1, -1]
    ].forEach(([i, d], k) => lst(w + k, x + c * i * 175 - s * d * 170, z + s * i * 175 + c * d * 170, v));
  }
  function landing() {
    const m = my();
    for (const e of m.l) {
      if (e.dead || e.gone || e.ok) continue;
      const d = hyp(e.bx - e.x, e.bz - e.z);
      e.eta = d / Math.max(6, e.vm);
      if (d > 40) continue;
      e.ok = e.tru = 1;
      m.land++;
      Snd.play('alarm');
      UI.alert('揚陸艦が達着');
      if (m.land >= LIM) return K.fail('揚陸艦 5 隻が達着');
      Q.must(t.say('land.' + (m.land - 1)));
    }
  }

  // ───────── 志布志守備隊。近づいた揚陸艦を撃つ。カテドラルの弾が落ちるたびに、陣地が 1 つなくなる
  const posts = () => my().pos.filter(p => !p.out);
  function shore(dt) {
    const m = my(),
      l = coming();
    for (const p of m.pos) {
      if (p.out) {
        if (far(p, W.cam.position) < 4200 && Math.random() < dt * 5) fx.burn(p.x + rnd(-14, 14), p.y + 2, p.z + rnd(-14, 14), 1.8);
        continue;
      }
      if ((p.cd -= dt) > 0) continue;
      const e = l.filter(e => far(e, p) < 1700)[0];
      if (!e || K.B.cine || K.B.over) continue;
      p.cd = rnd(2.6, 3.6);
      const D = far(e, p),
        q = D / 420,
        x = e.x + e.vx * q + rnd(-26, 26),
        z = e.z + e.vz * q + rnd(-26, 26);
      K.shell({ sx: p.x, sy: p.y + 5, sz: p.z, ex: x, ey: 6, ez: z, v: 420, dmg: 17, spl: 4, own: 1, ally: 1, cal: 100, w: 1.2 });
      fx.muzzle(p.x, p.y + 5, p.z, (x - p.x) / D, (z - p.z) / D, 1.1);
      Snd.at('gun', p.x, p.z, 0.8);
    }
  }
  function struck(x, z) {
    const p = posts().sort((a, b) => hyp(a.x - x, a.z - z) - hyp(b.x - x, b.z - z))[0];
    fx.boom(x, Land.y(x, z) + 8, z, 5);
    fx.dome(x, z, 0.9);
    if (K.B.t < (my().hc || 0)) return;
    my().hc = K.B.t + 4;
    if (p) {
      p.out = 1;
      W.lamp(p.x, p.y + 30, p.z, 260, [2.4, 1, 0.3], 3);
      if (posts().length === 0) Y.aim(null);
    }
  }

  // ───────── 爆撃機 30 機。5 機ずつの組で、向き a へ飛びながら (x, z) に落とす。hit は、着弾した時に 1 回呼ぶ
  function raid(o) {
    my().runs.push({ y: 260, n: 30, t: -9, dn: new Set(), ...o });
    Snd.at('jet', o.x, o.z, 1.4);
  }
  function planes(dt) {
    const m = my(),
      V = 165,
      FALL = 2.3;
    for (const r of m.runs) {
      r.t += dt;
      const c = Math.cos(r.a),
        s = Math.sin(r.a);
      for (let i = 0; i < r.n; i++) {
        const g = (i / 5) | 0,
          k = (i % 5) - 2,
          u = r.t * V - g * 95 - Math.abs(k) * 36,
          w = k * 58 + (g % 2 ? 34 : -34),
          y = r.y + g * 9 + Math.max(0, u) * 0.16 + Math.sin(K.B.t * 0.8 + i) * 4;
        const x = r.x + c * u - s * w,
          z = r.z + s * u + c * w;
        W.prop('bmb', x, y, z, c, u > 0 ? 0.1 : 0, s, 1.15, Math.sin(K.B.t * 0.7 + i * 2) * 0.06);
        if (Math.random() < 0.3) fx.trail(x - c * 24, y, z - s * 24, 0, 0.5);
        if (u > -V * FALL && !r.dn.has(i)) {
          r.dn.add(i);
          m.bombs.push({ x, y, z, c, s, t: 0, y0: y, r, i });
        }
      }
    }
    m.runs = m.runs.filter(r => r.t < 17);
    for (const b of m.bombs) {
      b.t += dt;
      const u = b.t / FALL;
      b.x += b.c * V * dt;
      b.z += b.s * V * dt;
      b.y = b.y0 * (1 - u * u);
      W.prop('msl', b.x, b.y, b.z, b.c, -u * 1.4, b.s, 2.2);
      if (u < 1) continue;
      b.out = 1;
      const x = b.x + rnd(-30, 30),
        z = b.z + rnd(-30, 30);
      fx.boom(x, 6, z, 2.4);
      if (b.i % 2) fx.column(x, z, 0.7);
      if (b.i % 3 === 0) Snd.at('column', x, z, 1);
      W.lamp(x, 24, z, 170, [2.4, 1.3, 0.5], 0.3);
      b.r.hit?.(b);
    }
    m.bombs = m.bombs.filter(b => !b.out);
  }
  // 日没。残っている揚陸艦の列へ、30 機が一度に落とす
  function sunset() {
    const l = coming(),
      e = l[l.length >> 1] || { x: 700, z: 1500 },
      a = l.length > 1 ? Math.atan2(l[0].z - l[l.length - 1].z, l[0].x - l[l.length - 1].x) : -2.4,
      m = my();
    m.t0 = { x: e.x, z: e.z, a };
    raid({ x: e.x, z: e.z, a, t: -4.8, y: 210 });
    l.forEach((e, i) =>
      K.after(5 + i * 0.55, () => {
        if (!e.dead && !e.ok) K.hurt(e, 9e4, e.x, 8, e.z, { own: 1, ally: 1 });
      })
    );
  }
  // カテドラルへの爆撃。砲塔が減るほど低く来て、よく当たる
  function bomb() {
    const e = Y.e,
      m = my();
    if (!e || e.dying) return;
    const l = e.tur.filter(q => q.hp > 0),
      n = l.length,
      q = K.pick(l),
      k = [0, 0.5, 0.42, 0.3, 0.12][n];
    let on = 0;
    raid({
      x: q.x,
      z: q.z,
      a: rnd(6.28),
      t: -6.5,
      n: 10,
      y: 130 + n * 62,
      hit: b => {
        if (on || e.dying || K.Y !== e) return;
        const p = e.tur.filter(q => q.hp > 0).sort((c, d) => far(c, b) - far(d, b))[0];
        if (!p) return;
        on = 1;
        if (n < 4) {
          UI.mark('爆弾命中', 1);
          if (!m.bt) {
            m.bt = 1;
            Q.must(t.say('bomber'));
          }
        }
        K.hurt(e, p.max * k * rnd(0.85, 1.15), p.x, p.y, p.z, { own: 1, ally: 1, pt: p });
      }
    });
  }
  // 爆撃機を撃つ、カテドラルの対空砲火
  function flak() {
    const e = Y.e,
      r = my().runs[0];
    if (!e || e.hid || e.dying || !r || Math.abs(r.t) > 7 || Math.random() > 0.5) return;
    const p = K.loc(e, rnd(-200, 200), 40, rnd(-20, 20)),
      u = r.t * 165,
      x = r.x + Math.cos(r.a) * u + rnd(-160, 160),
      y = r.y + rnd(-40, 60),
      z = r.z + Math.sin(r.a) * u + rnd(-160, 160),
      a = rnd(0.1, 0.8);
    W.line(...p.map((v, i) => v + ([x, y, z][i] - v) * a), ...p.map((v, i) => v + ([x, y, z][i] - v) * (a + 0.12)), 0.8, 1.2, 0.8, 0.35);
    if (Math.random() < 0.25) fx.burst(x, y, z, 0.5);
  }

  // ───────── カテドラル
  function hydra(o) {
    Y.spawn({
      ...SEA,
      h: -2.5,
      hid: 1,
      aim: HARBOR,
      near: 2300,
      v0: 4,
      v: 6,
      v2: 10,
      far: 3600,
      rg: 900,
      hp: 1050,
      side: 0.6,
      gun: { rl: 1.25, dm: 0.7 },
      shot: { t: 8, r: 420 },
      ...o,
      on: {
        turn: () => {
          const m = my();
          m.last = K.B.t;
          if (!m.tn) {
            m.tn = 1;
            Q.must(t.say('aim').slice(1));
          }
        },
        beach: struck,
        broke: (q, n) => {
          if (n) Q.must(t.say('tur', { n }));
        },
        dead: () => {
          K.B.tEnd ||= K.B.t;
          retreat();
          Q.hush();
        },
        sunk: () => K.go(4)
      }
    });
  }
  function retreat() {
    for (const e of K.E)
      if (e !== K.Y && !e.dead && !e.ok && e.k !== 'a') Object.assign(e, { tru: 1, act: null, g: [], goal: null, vm: 34, path: [[3600, 5200]] });
  }
  // 自艦が離れて、しばらく当てないと、カテドラルはまた浜を撃つ
  function recall() {
    const e = Y.e,
      m = my();
    if (!e || e.hid || e.dying || K.B.ph !== 2 || !posts().length) return;
    const h = e.tur.reduce((n, q) => n + q.hp, 0);
    if (h < (m.hh ?? h) - 1) m.last = K.B.t;
    m.hh = h;
    if (!e.hyd.aim && K.B.t - m.last > FORGET && far(e) > 2400) {
      Y.aim(HARBOR);
      m.last = K.B.t;
      UI.alert('カテドラルの砲が海岸へ指向');
    }
  }
  // 日が傾いていく
  function sun() {
    const B = K.B,
      k = B.ph === 1 ? Math.min(0.35, B.t / 200) : B.ph === 2 ? 0.35 + 0.65 * clamp(B.pt / SUN, 0, 1) : 1;
    B.ph < 3 ? W.skyMix('noon', 'dusk', k) : W.skyMix('dusk', 'night', clamp((B.ph === 3 ? B.pt : 90) / 90, 0, 1) * 0.5);
  }

  return {
    ...Y.tab,
    sky: 'noon',
    cpMax: 3,
    land: ['shibushi'],
    need: [],
    mob: { s: 'm', f: 3, e: 4, n: 9, t: AIR },
    gl: {
      1: ['揚陸艦を達着前に撃沈', '5 隻の達着で失敗'],
      2: ['日没まで敵を湾内で阻止', '日没後、爆撃機 30 機が到着する'],
      3: ['カテドラルの砲塔を破壊', '砲塔が減るほど、爆撃機が低高度で投弾できる']
    },
    open(ph) {
      K.M.nosup = 0;
      K.M.mob.t = AIR;
      const P = K.P,
        B = K.B;
      B.my = {
        l: [],
        land: 0,
        runs: [],
        bombs: [],
        last: 0,
        tn: ph > 2 ? 1 : 0,
        pos: POS.map(([x, z], i) => ({ x, z, y: Land.y(x, z), cd: rnd(3), out: ph > 2 && i % 2 }))
      };
      B.stk = 1;
      W.props(
        {
          bmb: b => {
            b.latx(
              [
                [0.2, 21],
                [1.5, 17.5],
                [2.1, 12],
                [2.1, -11],
                [0.5, -21]
              ],
              0
            );
            for (const s of [-1, 1]) {
              b.at(0, 0.7, 0, { rx: (s * Math.PI) / 2 }, b =>
                b.prism(
                  [
                    [6, 1],
                    [-9, 25],
                    [-13, 25],
                    [-6, 1]
                  ],
                  0.35,
                  0
                )
              );
              b.at(-16, 1, 0, { rx: (s * Math.PI) / 2 }, b =>
                b.prism(
                  [
                    [3, 0.4],
                    [-3, 9],
                    [-5.5, 9],
                    [-3, 0.4]
                  ],
                  0.25,
                  0
                )
              );
              for (const [x, z] of [
                [1, 8],
                [-4, 15.5]
              ])
                b.latx(
                  [
                    [0.6, x + 3],
                    [1, x + 2],
                    [0.9, x - 2.4]
                  ],
                  7,
                  -1.3,
                  s * z
                );
            }
            b.prism(
              [
                [-13, 1.4],
                [-18.5, 9.5],
                [-21.5, 9.5],
                [-20, 1.4]
              ],
              0.3,
              0
            );
          }
        },
        { bmb: { pat: 0, col: '#5d666c' } }
      );
      K.put(P, { x: ph > 2 ? 500 : 60, z: ph > 2 ? 900 : 420, h: 0.95, v: 16 });
      sun();
      hydra(ph > 2 ? { dead: [0], aim: null, hid: 1 } : {});
      // 登場の場面までは描かない
      Y.e.s.root.visible = ph > 2;
    },
    CINE: {
      ...Y.tab.CINE,
      // 揚陸艦の列の後ろから、浜の方を見る。その後、湾の真ん中の自艦へ
      bay(u) {
        const l = my().l,
          e = l[l.length - 1],
          P = K.P,
          w = innerWidth < innerHeight ? 1 : 0.8;
        if (u < 0.56 && e) {
          const c = Math.cos(e.h),
            s = Math.sin(e.h),
            k = u / 0.56,
            D = (330 - k * 60) * w;
          Q.eye(e.x - c * D - s * 70, 26 + k * 10, e.z - s * D + c * 70, e.x + c * 300, 20, e.z + s * 300);
        } else {
          const k = (u - 0.56) / 0.44,
            a = P.h + 2.5 - k * 0.25,
            D = P.L * (w === 1 ? 1.5 : 1.1);
          Q.eye(P.x + Math.cos(a) * D, 15 + k * 4, P.z + Math.sin(a) * D, P.x + Math.cos(P.h) * 60, 14, P.z + Math.sin(P.h) * 60);
        }
      },
      // 夕焼けの空から 30 機が来て、揚陸艦の列に落とす
      raid(u, C) {
        const o = my().t0,
          c = Math.cos(o.a),
          s = Math.sin(o.a),
          w = innerWidth < innerHeight ? 1.25 : 1,
          r = my().runs[0],
          f = r ? r.t * 165 : 900;
        if (C.t < 3.6) {
          const k = C.t / 3.6;
          Q.eye(o.x + c * 240 - s * 120, 12 + k * 4, o.z + s * 240 + c * 120, o.x + c * (f - 120), 150 - k * 30, o.z + s * (f - 120));
        } else {
          const k = (C.t - 3.6) / 5;
          Q.eye(o.x - s * (560 + k * 90) * w - c * 160, 60 + k * 26, o.z + c * (560 + k * 90) * w - s * 160, o.x + c * 60, 34, o.z + s * 60);
        }
      }
    },
    tag(e) {
      return e.lst ? (e.ok ? '達着' : `海岸まで ${Math.round(e.eta)} 秒`) : Y.tab.tag?.(e);
    },
    marks() {
      const B = K.B,
        l = Y.tab.marks ? [...Y.marks()] : [];
      if (B.over || B.ph > 3) return l;
      for (const e of coming().slice(0, 3))
        if (e.eta < 45 && e !== B.lock) l.push({ x: e.x, z: e.z, y: 44, n: `海岸まで ${Math.round(e.eta)} 秒`, c: '#f3a48a', br: 1, t: '揚陸艦' });
      if (B.ph === 2 && Y.e && !Y.e.hid && Y.e.hyd.aim) l.push({ x: Y.e.x, z: Y.e.z, y: 130, n: '海岸を砲撃中', c: '#dcb566', br: 1, t: 'カテドラル' });
      return l;
    },
    // レーダーに、残っている陣地を描き足す
    radar(g, M) {
      for (const p of my().pos) {
        const [x, y] = M(p.x, p.z);
        g.fillStyle = p.out ? '#7a4a42' : '#9fd4e6';
        g.fillRect(x - 3, y - 3, 6, 6);
      }
    },
    bar: () => (K.B.ph === 2 ? [posts().length / POS.length, `　陣地 ${posts().length}`, posts().length > 2 ? 1 : 0] : null),
    tick(dt) {
      Y.step(dt);
      const m = my();
      if (!m) return;
      sun();
      planes(dt);
      if (K.B.over) return;
      shore(dt);
      landing();
      recall();
      if (K.B.ph === 3) flak();
    },
    ap() {
      const B = K.B,
        P = K.P,
        e = Y.e;
      let x,
        z,
        D = 0;
      if (B.ph < 3) {
        const l = coming()[0];
        if (!l) return [200, 700, { h: Q.veer(Land.steer(P, Math.atan2(700 - P.z, 200 - P.x))), thr: 0.6 }];
        const c = Math.cos(l.h),
          s = Math.sin(l.h),
          g = Math.sign((P.x - l.x) * -s + (P.z - l.z) * c) || 1;
        x = l.x + c * 260 - s * g * 760;
        z = l.z + s * 260 + c * g * 760;
      } else {
        if (!e || e.hid) return null;
        const a = Math.atan2(P.z - e.z, P.x - e.x) + 0.4;
        D = 1250;
        x = e.x + Math.cos(a) * D;
        z = e.z + Math.sin(a) * D;
      }
      return [x, z, { h: Q.veer(Land.steer(P, Math.atan2(z - P.z, x - P.x))), thr: hyp(x - P.x, z - P.z) < 200 ? 0.5 : 1 }];
    },
    PH: {
      1: {
        goal: () => {
          const l = coming();
          return l.length ? `揚陸艦を撃沈　残り ${l.length}　達着まで ${Math.round(l[0].eta)} 秒` : '次の船団に備える';
        },
        enter() {
          Snd.music('strait');
          wave(950, 1450, 29, 1);
          K.cine('bay', 7.4);
          t.run('go', { n: 5 }, 1);
          Q.at(8, () =>
            Q.wave(
              [
                ['haze', 1500, 1500],
                ['ida', 900, 2300],
                ['haze', 1900, 1000]
              ],
              { g: () => null }
            )
          );
        },
        step() {
          const B = K.B;
          if (!B.done && B.pt > 14 && (!coming().length || B.pt > 92)) {
            B.done = 1;
            Q.at(coming().length ? 0 : 2, () => K.go(2));
          }
        }
      },
      2: {
        goal: () => {
          const s = Math.max(0, Math.ceil(SUN - K.B.pt)),
            a = Y.e && !Y.e.hid && Y.e.hyd.aim;
          return a ? `カテドラルを射撃し、砲を本艦に引き付ける　日没まで ${s} 秒` : coming().length ? `揚陸艦を撃沈　残り ${coming().length}　日没まで ${s} 秒` : `日没まで敵を湾内で阻止　残り ${s} 秒`;
        },
        enter() {
          Snd.music('fight', 1.5);
          wave(1050, 1750, 31, 0);
          Q.wave(
            [
              ['okoze', 1700, 1900, { hp: 560 }],
              ['okoze', 700, 2500, { hp: 560 }]
            ],
            { g: () => null }
          );
          Q.must(t.say('two', { n: 5 }));
          Q.at(9, () => {
            Snd.music('last', 1.5);
            Q.must(t.say('hydra'));
            Y.e.s.root.visible = true;
            Y.reveal({ t: 9 });
            Q.at(16, () => Q.must(t.say('aim').slice(0, 1)));
          });
        },
        step() {
          const B = K.B,
            e = Y.e,
            m = my();
          if (B.done) return;
          // 日没までは、砲塔は壊れない（引き付ける所まで）
          if (e) for (const q of e.tur) q.keep = q.max * 0.55;
          // 日没の前に、次の船団が湾の入口に見えてくる
          if (!m.w3 && B.pt > SUN - 24) {
            m.w3 = 1;
            wave(1900, 2500, 23, 1);
          }
          if (B.pt > SUN && !B.cine && (!B.ST || B.pt > SUN + 6)) {
            B.done = 1;
            K.go(3);
          }
        }
      },
      3: {
        goal: () => {
          const e = Y.e;
          if (!e || e.dying) return '';
          const m = my();
          return `カテドラルの砲塔を破壊　残り ${e.tur.filter(q => q.hp > 0).length}　次の爆撃まで ${Math.max(0, Math.ceil(m.nb - K.B.pt))} 秒`;
        },
        enter(re) {
          const m = my(),
            e = Y.e,
            P = K.P;
          Snd.music('last', 1);
          m.nb = 15;
          P.ml = Math.min(P.ml0, P.ml + Math.round(P.ml0 * 0.3));
          for (const q of e.tur) q.keep = 0;
          Q.must(t.say('night'));
          if (re) {
            Y.wake();
            Y.aim(null);
            m.nb = 11;
          } else {
            K.sh = [];
            K.rings = [];
            K.B.ST = null;
            K.cine('raid', 8.6);
            sunset();
          }
          Y.aim(null);
          Y.set({ far: 2600, v2: 12 });
          Y.light(1);
        },
        step() {
          const B = K.B,
            m = my();
          if (!Y.e || Y.e.dying) return;
          if (B.pt > m.nb) {
            m.nb = B.pt + 17;
            bomb();
          }
        }
      },
      4: {
        goal: () => '',
        enter() {
          Y.clear();
          my().runs = [];
          Q.calm(t.say('end'), null, { c: ['1750', '志布志湾'], a: K.P.h + 2.4, y: 12, d: K.P.L * (innerWidth < innerHeight ? 1.4 : 1.1) });
        },
        step() {}
      }
    }
  };
});
