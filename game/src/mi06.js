// 作戦 6「佐多岬」：弾は 8 発。横に並んだ敵 6 隻のすき間を走り抜け、陸の誘導弾が届く線まで逃げ切る
Story.add(6, (K, Q, t) => {
  const { W, fx, clamp, rnd, mix, wrap } = K,
    hyp = Math.hypot,
    my = () => K.B.my;
  // 陸から撃てる線、敵の列、始まりの所（どれも z。北が小さい）
  const GZ = 900,
    RZ = 3420,
    SZ = 5530,
    XS = [-2060, -1340, -640, 90, 800, 1500];
  // 列を抜けた後、敵が自艦の左右と後ろに付く所 [前後, 右]
  const SLOT = [
    [-330, -640],
    [-820, -330],
    [-980, 60],
    [-1240, 420],
    [-560, 420],
    [-260, 700]
  ];
  const foes = () => my().e.filter(e => !e.dead && !e.gone),
    left = () => Math.max(0, K.P.z - GZ);

  function ship(i, x, z) {
    const h1 = i === 3,
      // 敵司令駆逐艦だけは、第 3 駆逐隊の艦の形（作戦 1・4 と同じ）
      id = h1 ? 'hound' : 'okoze',
      e = K.foe(id, x, z, {
        id,
        nom: 1,
        n: h1 ? '敵司令駆逐艦' : 'ケルマ級駆逐艦',
        h: i % 2 ? 0 : Math.PI,
        rd: 50,
        tr: 0.3,
        act: shoot,
        ac: rnd(9, 30),
        i,
        ace: h1 ? 1 : 0,
        boss2: h1 ? 1 : 0
      });
    e.hp = e.max = (h1 ? 1500 : 700) * DF().hp;
    if (h1) e.keep = e.max * 0.4;
    e.v = e.vm = 9;
    e.goal = { x, z, site: 1 };
    for (const q of e.g) q.edmg *= 0.5;
    if (i % 2) e.g = [];
    my().e.push(e);
    return e;
  }
  function shoot(e, dt, d) {
    e.ac -= dt;
    if (e.ac > 0 || d > 2200 || d < 260) return;
    e.ac = rnd(28, 40);
    Q.salvo(e, 2, K.P);
  }
  // 段階 1：いまの針路で通る所へ、近い 2 隻が寄ってきて塞ぐ。手前で向きを変えると、隣のすき間が広く開く
  function row() {
    const P = K.P,
      s = Math.sin(P.h),
      T = s < -0.25 ? clamp((P.z - RZ) / (-s * Math.max(P.v, 14)), 0, 50) : 30,
      X = clamp(P.x + Math.cos(P.h) * P.v * T, -2500, 1950),
      l = foes(),
      near = l
        .slice()
        .sort((a, b) => Math.abs(a.x - X) - Math.abs(b.x - X))
        .slice(0, 2);
    for (const e of l) {
      const to = near.includes(e) ? X + (e.x < X ? -70 : 70) : XS[e.i];
      e.goal.x = to;
      e.goal.z = RZ + (e.i % 2 ? 70 : -70);
      e.vm = Math.abs(to - e.x) > 90 ? 15 : 3;
    }
  }
  // 段階 2：左右と後ろに並んで走りながら撃つ。自艦が遅くなると、前へ回り込む
  function chase() {
    const P = K.P,
      c = Math.cos(P.h),
      s = Math.sin(P.h),
      fwd = P.v < 26 ? 520 : 0;
    for (const e of foes()) {
      const [u, w] = SLOT[e.i],
        x = P.x + c * (u + fwd) - s * w,
        z = P.z + s * (u + fwd) + c * w;
      e.goal.x = x + c * 160;
      e.goal.z = z + s * 160;
      e.vm = clamp(P.v + ((x - e.x) * c + (z - e.z) * s) * 0.09, 8, 50);
    }
  }
  // いちばん通りやすいすき間 [真ん中の x, 幅]
  function gap() {
    const xs = foes()
      .map(e => e.x)
      .sort((a, b) => a - b);
    if (xs.length < 2) return [K.P.x, 900];
    let b = null;
    for (let i = 1; i < xs.length; i++) {
      const w = xs[i] - xs[i - 1],
        m = (xs[i] + xs[i - 1]) / 2,
        v = w - Math.abs(m - K.P.x) * 0.4;
      if (!b || v > b[0]) b = [v, m, w];
    }
    return [b[1], b[2]];
  }
  // 全部の艦の一斉射撃。行く手に円が横一列に並び、片側に 1 か所だけ、広いすき間が空く
  function volley() {
    const P = K.P,
      g = my(),
      l = foes();
    if (!l.length) return;
    const T = 6.4 * DF().rt,
      v = Math.max(P.v, 22),
      c = Math.cos(P.h),
      s = Math.sin(P.h),
      x0 = P.x + c * v * T,
      z0 = P.z + s * v * T;
    let sd = g.vn++ % 2 ? 1 : -1;
    if (K.B.ph === 1) {
      const [m] = gap(),
        w = -(m - P.x) * s + (RZ - P.z) * c;
      if (Math.abs(w) > 60) sd = Math.sign(w);
    }
    [-20, -170, -320, 252, 402, 552].forEach((o, i) => {
      const e = l[i % l.length],
        w = o * sd,
        x = x0 - s * w,
        z = z0 + c * w,
        d = hyp(x - e.x, z - e.z);
      K.rings.push({ x, z, r: 54, t: 0, T });
      for (let k = 0; k < 2; k++) {
        const a = k * 3 + rnd(1),
          r = 12 + k * 20;
        K.shell({
          sx: e.x,
          sy: 14,
          sz: e.z,
          ex: x + Math.cos(a) * r,
          ey: 0,
          ez: z + Math.sin(a) * r,
          T: T * rnd(0.98, 1.03),
          H: 260 + d * 0.08,
          v: d / T,
          dmg: 1,
          big: 1,
          dm: 0.72,
          ck: 0.55,
          cal: 203,
          w: 3
        });
      }
      fx.muzzle(e.x, 14, e.z, (x - e.x) / d, (z - e.z) / d, 2.4);
      Snd.at('gun', e.x, e.z, 1.4);
    });
    g.gp = { x: x0 - s * 116 * sd, z: z0 + c * 116 * sd, t: K.B.t + T };
  }
  // 陸から撃てる線を、海の上に描く
  function line() {
    const c = W.cam.position;
    for (let x = -2600; x < 2600; x += 140)
      if (hyp(x - c.x, GZ - c.z) < 2600) W.line(x, W.height(x, GZ) + 2.4, GZ, x + 90, W.height(x + 90, GZ) + 2.4, GZ, 2.6, 0.05, 0.22, 0.34, 0);
  }
  // 佐多岬の山から飛ぶ 12 発。自艦の上を越えて、敵に当たる
  function fly(dt) {
    const g = my();
    if (!g.fl) return;
    for (const m of g.fl) {
      const u = (K.B.t - m.t0) / m.T;
      if (u < 0 || m.d) continue;
      const e = m.e,
        X = e.x,
        Z = e.z,
        y = q => mix(m.y, 8, q) + 4 * 118 * q * (1 - q),
        p = q => [mix(m.x, X, q), y(q), mix(m.z, Z, q)],
        a = p(u),
        b = p(Math.min(1, u + 0.01)),
        l = hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1,
        D = [0, 1, 2].map(i => (b[i] - a[i]) / l);
      if (!m.s) {
        m.s = 1;
        Snd.at('asm', m.x, m.z, 1.4);
        for (let i = 0; i < 5; i++) fx.puff(m.x + rnd(-8, 8), m.y, m.z + rnd(-8, 8), W.C.white, 14, 5, 5);
      }
      if (u >= 1) {
        m.d = 1;
        fx.boom(X + rnd(-22, 22), 10, Z + rnd(-14, 14), 2.6);
        Snd.at('blast', X, Z, 0.8);
        W.shake = Math.max(W.shake, 0.5);
        if (!e.dead) K.hurt(e, 9999, X, 8, Z, { ally: 1 });
        continue;
      }
      W.prop('msl', ...a, ...D, 2.4, u * 9);
      fx.dot(a[0] - D[0] * 9, a[1] - D[1] * 9, a[2] - D[2] * 9, W.C.hot, 7, 0.05);
      const st = ((l / 0.01) * dt) / m.T;
      for (let r = 0; r < st; r += 9) fx.trail(a[0] - D[0] * (r + 8), a[1] - D[1] * (r + 8), a[2] - D[2] * (r + 8), 0, 0.9);
    }
  }

  return {
    sky: 'polar',
    land: ['sata'],
    cpMax: 2,
    nosup: 1,
    aml: 1,
    few: 8, // 空母で出た時も、対空誘導弾は 8 発
    gl: { 1: ['敵の隊列を突破', '対艦誘導弾は 8 発。撃滅は求めない'], 2: ['佐多岬沖へ到達', '射撃線を越えると、地対艦誘導弾が発射される'] },
    open(ph) {
      const P = K.P,
        two = ph > 1;
      W.U.uAmp.value = 0.95;
      W.U.uFog.value = 0.00007;
      P.ml = P.ml0 = 8;
      // はじめは遅い。自分で速力を上げないと、敵の列の前で沈む
      K.I.thr = K.I.thrS = 0.4;
      Object.assign(P, { x: -330, z: two ? RZ - 330 : SZ, h: -Math.PI / 2, v: two ? 34 : 22 });
      K.B.my = { e: [], vn: 0, vc: 99 };
      XS.forEach((x, i) => ship(i, x, RZ + (i % 2 ? 70 : -70)));
    },
    CINE: {
      // 横一列に並んで待つ 6 隻を、列の端の前から見る
      row(u) {
        const z = RZ + 260 - u * 30,
          x = 640 - u * 70;
        Q.eye(x, 11 + u * 4, z, x - 470, 15, RZ - 40);
      },
      // 山から上がった 12 発が、頭の上を越える
      over(u) {
        const P = K.P,
          p = VW() < VH();
        Q.eye(P.x + 120, 7 + u * 3, P.z + (p ? 330 : 250), P.x - 90 - u * 40, 40 + u * u * 190, P.z - 420);
      },
      // 追ってきた敵に、順に当たる
      burn(u) {
        const g = my(),
          e = g.tg[1];
        Q.eye(e.x + 470 - u * 50, 15 + u * 9, e.z - 330, e.x - 60, 26, e.z);
      }
    },
    cineEnd(k) {
      const B = K.B;
      if (k === 'row') {
        my().e.forEach((e, i) => K.put(e, { x: XS[i], z: RZ + (i % 2 ? 70 : -70), h: i % 2 ? 0 : Math.PI }));
        K.cine('in', 3.8);
        return;
      }
      if (k === 'over') {
        K.cine('burn', 5.6);
        t.run('hit', null, 1);
        return;
      }
      if (k === 'burn') {
        UI.fade(1);
        K.after(1.6, () => {
          if (K.B !== B) return;
          my().fl = null;
          K.put(K.P, { x: -1700, z: -300, h: -1.9, v: 12 });
          UI.fade(0);
          Snd.music('morning', 2);
          Q.scene('emp', t.say('end'), () => K.win(0), { solo: 1, a: -1.75, t: 2.4 });
          UI.card('0725', '佐多岬沖');
        });
      }
    },
    tick(dt) {
      const B = K.B,
        g = B.my;
      if (B.ph < 3) line();
      fly(dt);
      if (B.cine || B.over || B.ph > 2) return;
      // 止まったり回り続けたりしていると、だんだん深い傷を受ける
      K.M.soft = 1 + Math.max(0, B.pt - 110) / 40;
      g.sl = K.P.v < 5 ? (g.sl || 0) + dt : 0;
      if (g.sl > 25) {
        g.sl = -20;
        UI.tip(B.ph === 1 ? '左スティックを上に倒し、敵の間隙へ進む' : '左スティックを上に倒し、佐多岬沖へ進む');
      }
      if (B.ph === 1) row();
      else chase();
      if (!B.lock) {
        const e = foes().sort((a, b) => hyp(a.x - K.P.x, a.z - K.P.z) - hyp(b.x - K.P.x, b.z - K.P.z))[0];
        if (e) B.last = { x: e.x, z: e.z };
      }
      if ((g.vc -= dt) < 0) {
        g.vc = B.ph === 1 ? 8.8 : 9;
        if (B.ph > 1 || K.P.z - RZ > 620) volley();
      }
    },
    ap() {
      const P = K.P;
      if (K.B.ph === 1) {
        const [x] = gap();
        return [x, Math.min(RZ - 200, P.z - 300)];
      }
      return [clamp(P.x, -900, 700), GZ - 900];
    },
    marks: () => {
      const g = my(),
        B = K.B,
        l = [];
      if (g.gp && B.t < g.gp.t) l.push({ x: g.gp.x, z: g.gp.z, y: 6, n: '間隙', c: '#8dffb0' });
      if (B.ph === 1) {
        const [x, w] = gap();
        l.push({ x, z: RZ, y: 34, n: `間隙 ${Math.round(w / 10) * 10} m`, c: '#9fd4e6', ar: 1 });
      } else if (B.ph === 2) l.push({ x: clamp(K.P.x, -1200, 900), z: GZ, y: 20, n: '地対艦誘導弾 射撃線', c: '#9fd4e6', ar: 1 });
      return l;
    },
    bar: () => [1 - left() / (SZ - GZ), `　対艦誘導弾 残り ${K.P.ml}`, 1],
    rad(g) {
      g.strokeStyle = '#9fd4e6';
      g.lineWidth = 60;
      g.beginPath();
      g.moveTo(-2600, GZ);
      g.lineTo(2600, GZ);
      g.stroke();
      if (K.B.ph === 1) {
        const [x] = gap();
        g.setLineDash([120, 90]);
        g.beginPath();
        g.moveTo(K.P.x, K.P.z);
        g.lineTo(x, RZ);
        g.stroke();
        g.setLineDash([]);
      }
    },
    PH: {
      1: {
        goal: () => `敵の隊列を突破　佐多岬沖まで ${(left() / 1852).toFixed(1)} マイル`,
        enter() {
          Q.solo();
          Snd.music('strait');
          my().e.forEach((e, i) => K.put(e, { x: -620 + i * 236, z: RZ, h: Math.PI / 2, v: 3 }));
          K.cine('row', 5.4);
          t.run('go', null, 1);
          // 「各艦、撃て」の声で、最初の一斉射撃が来る
          Q.at(11.5, () => {
            K.lines(
              t.say('h1').map(([w, s], i) => [
                w,
                s,
                i
                  ? () => {
                      my().vc = 1.2;
                    }
                  : null
              ])
            );
            Snd.music('fight', 1);
          });
          Q.at(23, () => {
            if (my().vc > 50) my().vc = 0.1;
          });
          Q.at(9.6, () => UI.tip('左スティックを上に倒し、最大戦速で間隙へ向かう'));
          Q.at(20, () => UI.tip('敵は本艦の針路を塞ぎに来る。手前で転舵すると、隣の間隙が広がる'));
        },
        step() {
          const B = K.B;
          if (!B.done && !B.cine && !B.ST && K.P.z < RZ - 240) {
            B.done = 1;
            K.go(2);
          }
        }
      },
      2: {
        goal: () => `佐多岬沖へ到達　残り ${Math.max(0.1, left() / 1852).toFixed(1)} マイル`,
        enter(re) {
          const g = my(),
            P = K.P;
          Q.solo();
          Snd.music('last', 1.2);
          g.vc = 6;
          if (re) {
            K.cine('in', 3.4);
            K.B.co = Math.max(K.B.co || 0, 1);
          }
          UI.mark('敵の隊列を突破', 1);
          Snd.play('ok');
          Q.at(re ? 4 : 2.5, () => t.run('half', null, 1));
          // 右から魚雷 2 本
          Q.at(re ? 16 : 13, () => {
            const a = P.h + 1.25,
              x = P.x + Math.cos(a) * 980,
              z = P.z + Math.sin(a) * 980;
            t.run('torp');
            K.fish({ x, z }, P, 2);
          });
        },
        step() {
          const B = K.B;
          if (B.done || B.cine || B.over || K.P.z > GZ) return;
          B.done = 1;
          K.go(3);
        }
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B,
            g = my(),
            P = K.P;
          B.tEnd ||= B.t;
          B.ST = null;
          B.SP = null;
          K.sh = [];
          K.ms = [];
          K.tp = [];
          K.rings = [];
          // 追ってきた 3 隻を、自艦の後ろに並べる。敵司令駆逐艦 とほかの艦は、南へ下がる
          let l = foes().filter(e => e.i !== 3);
          while (l.length < 3) l.push(ship(l.length, P.x, P.z + 2600));
          g.tg = l.slice(0, 3).sort((a, b) => a.x - b.x);
          g.tg.forEach((e, i) =>
            K.put(e, {
              x: P.x + (i - 1) * 330,
              z: P.z + 980 + (i % 2) * 130,
              h: -Math.PI / 2,
              v: 36,
              vm: 36,
              act: null,
              g: [],
              tru: 1,
              goal: { x: P.x + (i - 1) * 330, z: P.z - 3000, site: 1 }
            })
          );
          for (const e of foes())
            if (!g.tg.includes(e)) {
              K.put(e, { x: e.x + (e.x < P.x ? -500 : 500), z: P.z + 1700 });
              Object.assign(e, { tru: 1, act: null, g: [], goal: null, vm: 40, path: [[e.x * 1.4, 9000]] });
            }
          g.fl = [];
          for (let i = 0; i < 12; i++) {
            const x = -640 + (i % 6) * 34,
              z = -1240 - ((i / 6) | 0) * 70;
            g.fl.push({ x, z, y: Land.y(x, z) + 6, e: g.tg[i % 3], t0: B.t + 0.5 + i * 0.17, T: 5.3 });
          }
          t.run('line', null, 1);
          K.cine('over', 5.4);
          Snd.music(null, 5);
        },
        step() {}
      }
    }
  };
});
