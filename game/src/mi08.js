// 作戦 8 で機雷を敷ける 15 か所（sata の陸地の座標、m）。1 を付けた所は潮の道の上にある
const SPOT8 = [
  [-1310, 360, 1],
  [-820, 530, 1],
  [-120, 330],
  [-1100, 860],
  [-370, 800, 1],
  [280, 710],
  [-1280, 1300, 1],
  [-680, 1230],
  [-70, 1240, 1],
  [-970, 1690, 1],
  [-390, 1670],
  [210, 1640, 1],
  [-1430, 1850],
  [-600, 2100, 1],
  [-30, 2260, 1]
];
// 敷いた場所は S.mine（[x, z] が 8 つ）に残り、作戦 9 が使う。作戦 8 をせずに来た時は、この 8 か所
window.MINES8 = [0, 1, 4, 8, 11, 6, 9, 13].map(i => SPOT8[i].slice(0, 2));

// 作戦 8「機雷を敷く」：灯りを消した夜の海峡で、印の輪の中へ行き、12 ノット以下で機雷を落とす。
// 光る潮の道に乗ると、東へ速く流される。見回りの艇の光と音の決まりは Watch（作戦 3 の頭）にある
Story.add(8, (K, Q, t) => {
  const { W, fx, clamp, wrap, rnd, mix } = K,
    WT = Watch(K, Q),
    hyp = Math.hypot,
    my = () => K.B.my;
  // 輪の半径（m）、落とせる速さ（m/秒）、照明弾で明るくなる半径（m）、夜明けまでの秒（はじめと、段階 2 からやり直した時）
  const RR = 112,
    SLOW = 12.4 * K.KN,
    LIT = 330,
    T1 = 300,
    T2 = 245;

  // ───────── 潮の道。2 本が西から東へ流れる。夜光虫が光って、海の上に見える
  const TIDE = [
    [
      [-2920, 50],
      [-2060, 210],
      [-1310, 360],
      [-820, 530],
      [-370, 800],
      [-70, 1240],
      [210, 1640],
      [780, 1950],
      [1720, 2110],
      [2670, 2150]
    ],
    [
      [-2920, 1000],
      [-1980, 1100],
      [-1280, 1300],
      [-970, 1690],
      [-600, 2100],
      [-30, 2260],
      [780, 2410],
      [1810, 2540],
      [2670, 2580]
    ]
  ].map(road);
  // 点の列を、40 m ごとの点と向きにする
  function road(P) {
    const o = [],
      q = i => P[clamp(i, 0, P.length - 1)],
      f = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
    for (let i = 0; i < P.length - 1; i++) {
      const [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)],
        n = Math.round(hyp(c[0] - b[0], c[1] - b[1]) / 40);
      for (let j = 0; j < n; j++) o.push([f(a[0], b[0], c[0], d[0], j / n), f(a[1], b[1], c[1], d[1], j / n), 0]);
    }
    o.forEach((p, i) => {
      const n = o[Math.min(i + 1, o.length - 1)],
        m = o[Math.max(i - 1, 0)];
      p[2] = Math.atan2(n[1] - m[1], n[0] - m[0]);
    });
    return o;
  }
  // 海の上に引く線。カメラの近くでは細くして、太さをそろえる
  function streak(x, z, u, v, y, w, r, g, b) {
    const c = W.cam.position;
    W.line(x, y, z, u, y, v, Math.min(w, hyp(u - c.x, v - c.z, y - c.y) * 0.0055), r, g, b);
  }
  // 潮の速さと向き。道の真ん中で 9 ノット、離れると弱い
  function flow(x, z) {
    let b = 1e9,
      h = 0;
    for (const l of TIDE)
      for (let i = 0; i < l.length; i += 2) {
        const d = hyp(l[i][0] - x, l[i][1] - z);
        if (d < b) {
          b = d;
          h = l[i][2];
        }
      }
    const v = 1.2 + 5.2 * Math.exp(-((b / 150) ** 2));
    return [Math.cos(h) * v, Math.sin(h) * v, b];
  }
  // 道を流れる光の筋
  function glow(dt) {
    const g = my(),
      c = W.cam.position,
      w = K.B.cine && K.B.cine.k === 'bay' ? 2.6 : 1;
    TIDE.forEach((l, i) => {
      for (const p of g.gl[i]) {
        p.s += (0.3 + p.k * 0.22) * dt;
        if (p.s >= l.length - 1) p.s -= l.length - 1;
        const n = p.s | 0,
          a = l[n],
          b = l[n + 1],
          u = p.s - n,
          C = Math.cos(a[2]),
          D = Math.sin(a[2]),
          x = mix(a[0], b[0], u) - D * p.o,
          z = mix(a[1], b[1], u) + C * p.o;
        // 手前では短く、暗くする
        const d = hyp(x - c.x, z - c.z);
        if (d > 1700) continue;
        const f = clamp(d / 520, 0.22, 1),
          k = p.k * (0.75 + 0.25 * Math.sin(K.B.t * p.w + p.o)) * (0.45 + f * 0.55);
        streak(x, z, x + C * p.l * f, z + D * p.l * f, 1.4, p.b * w, 0.002 * k, 0.034 * k, 0.03 * k);
      }
    });
  }
  // 船の後ろに残る夜光虫の筋。速いほど長く、明るい
  function wake(e, n, dt) {
    const k = clamp(e.v / 40, 0, 1),
      L = 50 + k * 260,
      C = Math.cos(e.h),
      D = Math.sin(e.h);
    e.wq = (e.wq || 0) + e.v * dt;
    if (k < 0.08) return;
    for (let i = 0; i < n; i++) {
      const d = (((i * 0.618) % 1) * L + e.wq) % L,
        u = d / L,
        o = (((i * 0.7549) % 1) * 2 - 1) * e.B * (0.46 + u * 0.9),
        a = -e.L * 0.5 - d,
        x = e.x + C * a - D * o,
        z = e.z + D * a + C * o,
        b = k * (1 - u) ** 1.4,
        l = 4 + k * 9;
      streak(x - C * l, z - D * l, x, z, 1, 0.8, 0.003 * b, 0.09 * b, 0.075 * b);
    }
    if (Math.random() < dt * k * 26) {
      const [x, , z] = K.loc(e, e.L * rnd(0.1, 0.46), 0, (Math.random() < 0.5 ? -1 : 1) * 0.56 * e.B);
      fx.dot(x, 1, z, [0, 0.2 * k, 0.17 * k], rnd(2, 4), 1.2);
    }
  }

  // ───────── 印と機雷
  const free = () => my().sp.filter(q => !q.on),
    laid = () => my().sp.filter(q => q.on),
    dist = (q, e = K.P) => hyp(q.x - e.x, q.z - e.z);
  // 自艦の真ん中か船尾が入っている輪
  const here = () => {
    const P = K.P,
      [x, , z] = K.loc(P, -P.L * 0.46, 0, 0);
    return free().find(q => dist(q) < RR || hyp(q.x - x, q.z - z) < RR);
  };
  const ready = () => (here() && K.P.v <= SLOW ? 1 : 0);
  function lay() {
    const P = K.P,
      B = K.B,
      g = my(),
      q = here();
    if (!q) {
      P.dcd = P.dcm = 0.5;
      return UI.tip('光る輪の中へ入ってから、「機雷」を押す');
    }
    if (P.v > SLOW) {
      P.dcd = P.dcm = 1;
      UI.alert('速すぎる');
      if (B.t > g.ft) {
        g.ft = B.t + 18;
        t.run('fast');
      }
      return;
    }
    P.chn--;
    P.dcd = P.dcm = 3.5;
    q.on = 1;
    g.n++;
    const m = g.dk.pop(),
      p = K.loc(P, -P.L * 0.5 - 3, 0, 0);
    if (m) {
      m.parent.remove(m);
      p[1] = Math.max(p[1], m.position.y);
    }
    g.fall.push({ x: p[0], y: p[1], z: p[2], vx: P.vx * 0.5 - Math.cos(P.h) * 3, vz: P.vz * 0.5 - Math.sin(P.h) * 3, vy: 1.5, q });
    Snd.play('clunk', 1);
    const v = q.tide ? 600 : 300;
    B.score += v;
    UI.mark(`機雷 ${g.n} 個目`, 1);
    UI.pop(v);
    if (g.n === 1) K.cine('drop', 2.6);
  }
  // 落ちる機雷と、水に入った時に広がる光の輪
  function drops(dt) {
    const g = my(),
      B = K.B;
    for (const m of g.fall) {
      m.vy -= 14 * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.z += m.vz * dt;
      W.prop('mine', m.x, m.y, m.z, 1, 0, 0, 1.7);
      if (m.y > 0) continue;
      m.d = 1;
      fx.splash(m.x, m.z, 1.5);
      Snd.at('splash', m.x, m.z, 0.8);
      g.rip.push({ x: m.x, z: m.z, t: 0 });
      for (let i = 0; i < 26; i++) {
        const a = rnd(6.28),
          r = rnd(3, 18);
        fx.dot(m.x + Math.cos(a) * r, 1, m.z + Math.sin(a) * r, [0.03, 0.9, 0.8], rnd(0.8, 2.2), rnd(1, 3));
      }
      const n = g.n;
      K.after(1.2, () => {
        if (K.B !== B || B.over) return;
        if (n === 1) t.run('drop.0', null, 1);
        else if (n === 7) t.run('drop.2', null, 1);
        if (n === 2) calmly();
        if (n === 3 || n === 6) Q.at(2.5, plane);
      });
    }
    if (g.fall.some(m => m.d)) g.fall = g.fall.filter(m => !m.d);
    for (const r of g.rip) {
      r.t += dt;
      const R = 5 + r.t * 24,
        k = Math.max(0, 1 - r.t / 3);
      ring(r.x, r.z, R, 18, 1, 2.4, [0.004 * k, 0.1 * k, 0.085 * k]);
    }
    if (g.rip.length && g.rip[0].t > 3) g.rip.shift();
  }
  function ring(x, z, R, n, st, w, c, y = 1.6) {
    for (let i = 0; i < n; i += st) {
      const a = (i / n) * TAU,
        b = ((i + 1) / n) * TAU;
      streak(x + Math.cos(a) * R, z + Math.sin(a) * R, x + Math.cos(b) * R, z + Math.sin(b) * R, y, w, ...c);
    }
  }
  // 哨戒機が、自艦の前を横切りながら照明弾を 3 つ落としていく。その下は 25 秒くらい明るい
  function plane() {
    const P = K.P,
      g = my(),
      h = P.h + (Math.random() < 0.5 ? -1 : 1) * rnd(1.2, 1.7),
      x = P.x + Math.cos(P.h) * 640,
      z = P.z + Math.sin(P.h) * 640;
    if (g.av || g.mf || WT.busy() || g.n > 7) return;
    g.av = { x: x - Math.cos(h) * 2300, z: z - Math.sin(h) * 2300, h, u: 0, n: 0 };
    if (!g.t2) {
      g.t2 = 1;
      Q.at(7, () => t.run('flare'));
      Q.at(12, () => UI.tip('黄色い輪の中は照明弾で明るい。離れた艇からも見える'));
    }
  }
  // 照明弾で明るい所か
  const bright = (x, z) => my().fz.some(f => f.t < 25 && hyp(f.x - x, f.z - z) < LIT);
  function flyby(dt) {
    const g = my(),
      a = g.av;
    for (const f of g.fz) {
      f.t += dt;
      if (f.t > 1 && f.t < 25 && dist(f) < 2000) ring(f.x, f.z, LIT, 36, 2, 3, [0.1, 0.085, 0.04]);
    }
    if (g.fz.length && g.fz[0].t > 25) g.fz.shift();
    if (!a) return;
    const c = Math.cos(a.h),
      s = Math.sin(a.h);
    a.u += 150 * dt;
    const x = a.x + c * a.u,
      z = a.z + s * a.u;
    W.prop('pe', x, 400, z, c, 0, s, 3.4);
    fx.dot(x, 396, z, ((K.B.t * 1.4) | 0) % 2 ? [9, 0.6, 0.4] : [0.5, 6, 1.5], 9, 0.06);
    if (Math.random() < dt * 4) Snd.at('jet', x, z, 0.5);
    if (a.n < 3 && a.u > 1960 + a.n * 340) {
      a.n++;
      K.star(x, 400, z, x + c * 40, z + s * 40);
      g.fz.push({ x: x + c * 40, z: z + s * 40, t: 0 });
      if (a.n === 1) {
        UI.alert('照明弾');
        Snd.play('alarm', 0.4);
      }
    }
    if (a.u > 5200) g.av = null;
  }
  // 印の輪。近い 5 つだけ描く。入ると明るくなり、敷いた所は橙の小さい輪に変わる
  function spots() {
    const h = here(),
      T = K.B.t;
    for (const q of free()
      .filter(q => dist(q) < 2200)
      .sort((a, b) => dist(a) - dist(b))
      .slice(0, 5)) {
      const on = q === h,
        k = on ? 1 : 0.42 + 0.1 * Math.sin(T * 2 + q.i);
      ring(q.x, q.z, RR, 28, on ? 1 : 2, on ? 3.2 : 2.6, q.tide ? [0.012 * k, 0.16 * k, 0.13 * k] : [0.06 * k, 0.09 * k, 0.13 * k]);
    }
    for (const q of laid()) if (dist(q) < 1900) ring(q.x, q.z, 34, 10, 1, 1.8, q === my().mf ? [0.2, 0.03, 0.015] : [0.1, 0.05, 0.01]);
  }
  // 甲板に置いた機雷 1 個分の形：つのの付いた球と、索を巻いた四角い台
  let geo = null,
    mat = null,
    lp = null;
  const shape = () =>
    (geo ||= W.weld(
      Parts.build(b => {
        b.ball(0, 0, 0, 1.4, 5, 1, 1, 1, 16, 10);
        b.box(-1.5, 1.5, -2.8, -1.3, -1.3, 1.3, 24);
        b.box(-2.2, 2.2, -3.1, -2.8, -1.5, -1.1, 14);
        b.box(-2.2, 2.2, -3.1, -2.8, 1.1, 1.5, 14);
        for (let i = 0; i < 9; i++) {
          const a = i * 2.4,
            y = 0.06 + (i % 3) * 0.36,
            q = Math.sqrt(1 - y * y),
            P = r => [Math.cos(a) * q * r, y * r, Math.sin(a) * q * r];
          b.bar(P(1.34), P(1.86), 0.13, 10);
        }
      })
    ));
  // 甲板の後ろに、機雷を 2 列に並べる。落とすたびに、船尾の側から 1 つずつ減る
  function deck(n) {
    const P = K.P,
      l = [];
    mat = W.shipMat({ pat: 0, col: '#6a6f6c' }, 3);
    for (let i = 0; i < n; i++) {
      const x = -P.L * 0.5 + 5 + (i >> 1) * 5,
        z = (i % 2 ? 1 : -1) * Math.min(3.2, P.B * 0.17),
        m = new K.T.Mesh(shape(), mat);
      m.scale.setScalar(0.01);
      m.position.set(x, (Ship.drop(P.s, x, z) ?? 6) + 3.1, z);
      m.castShadow = true;
      P.s.tilt.add(m);
      l.push(m);
    }
    return l.reverse();
  }
  // 見回りの艇がそばにいない時を待って、シリウスと機関長の話を流す
  const calmly = (n = 0) =>
    Q.at(n ? 2.5 : 1, () => {
      if (my().tk) return;
      if (WT.near(560) || WT.busy() || !UI.quiet()) return n < 40 && calmly(n + 1);
      my().tk = 1;
      t.run('talk');
    });
  // 艇が離れた知らせ。台詞は 1 度だけ
  const lost = () => {
    const g = my();
    if (g.ls || K.B.ph < 2) return UI.alert('艇が離れた');
    g.ls = 1;
    t.run('lose', null, 1);
  };

  // 見回りの艇が往復する道
  const WAY = [
    [
      [-920, 1130],
      [-260, 1400],
      [140, 1900],
      [-760, 2150]
    ],
    [
      [60, 760],
      [-470, 930],
      [120, 1330],
      [620, 1100]
    ],
    [
      [420, 1980],
      [-120, 1480],
      [340, 1130],
      [820, 1650]
    ],
    [
      [-1190, 1000],
      [-1000, 260],
      [-1700, 640]
    ]
  ];

  // ───────── 自動操縦が次に向かう印：近い所、艇のいない所、潮の道の上を選ぶ
  function next() {
    const g = my(),
      P = K.P;
    if (g.to && !g.to.on && K.B.t < g.tt) return g.to;
    g.tt = K.B.t + 0.5;
    const L = K.B.wt.l.filter(e => !e.dead && !e.gone),
      [u, w] = g.fl;
    let b = null;
    for (const q of free()) {
      const d = dist(q) || 1,
        v = d - (((q.x - P.x) * u + (q.z - P.z) * w) / d) * 20 + (q.tide ? 0 : 200) + (q === g.to ? -160 : 0) + L.reduce((s, e) => s + Math.max(0, 760 - dist(q, e)) * 0.9, 0);
      if (!b || v < b[0]) b = [v, q];
    }
    return (g.to = b && b[1]);
  }

  return {
    sky: 'night',
    land: ['sata'],
    quiet: 1,
    cpMax: 2,
    nosup: 1,
    rr: 1900,
    decN: '機雷',
    decI: 'min',
    decOk: ready,
    dec: lay,
    gl: { 1: ['印の輪の中で機雷を落とす', '12 ノット以下にして「機雷」を押す'], 2: ['艇を機雷から引き離す', '12 ノットより速く走ると、音で寄ってくる'] },
    rad(g) {
      g.lineWidth = 250;
      g.strokeStyle = 'rgba(60,190,170,.2)';
      for (const l of TIDE) {
        g.beginPath();
        for (let i = 0; i < l.length; i += 6) i ? g.lineTo(l[i][0], l[i][1]) : g.moveTo(l[i][0], l[i][1]);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,226,140,.3)';
      for (const f of my().fz) {
        g.beginPath();
        g.arc(f.x, f.z, LIT, 0, 7);
        g.fill();
      }
      WT.rad(g);
      g.lineWidth = 34;
      for (const q of my().sp) {
        g.beginPath();
        g.arc(q.x, q.z, q.on ? 58 : 82, 0, 7);
        if (q.on) {
          g.fillStyle = '#ffb45c';
          g.fill();
        } else {
          g.strokeStyle = q.tide ? '#7fe3d0' : '#9db4c4';
          g.stroke();
        }
      }
    },
    open(ph) {
      const P = K.P,
        B = K.B,
        n = ph > 1 ? 4 : 0;
      K.M.quiet = 1;
      W.U.uAmp.value = 0.36;
      W.U.uFog.value = 0.00008;
      B.my = {
        sp: SPOT8.map(([x, z, k], i) => ({ x, z, i, tide: k, on: 0 })),
        n,
        T: ph > 1 ? T2 : T1,
        ft: 0,
        tt: 0,
        fl: [0, 0, 1e9],
        mt: 0,
        fall: [],
        rip: [],
        fz: [],
        gl: TIDE.map(l =>
          Array.from({ length: 150 }, () => ({ s: rnd(0, l.length - 1), o: (rnd(-1, 1) + rnd(-1, 1)) * 75, l: rnd(26, 90), k: rnd(0.25, 1), b: rnd(1.6, 4.4), w: rnd(0.5, 2) }))
        )
      };
      for (const i of [0, 1, 4, 8].slice(0, n)) my().sp[i].on = 1;
      Object.assign(P, ph > 1 ? { x: 60, z: 1090, h: 1.1, v: 16 } : { x: -1690, z: 20, h: 0.75, v: 16 });
      P.chn = 8 - n;
      P.bq = 0;
      K.I.thr = K.I.thrS = 11.6 / P.c.kn;
      my().dk = deck(8 - n);
      WT.open({ tm: 4.2, dn: 0.12, seen: n => t.run('seen.' + (n - 1), null, 1), lose: lost, prey: () => (my().mf ? [my().mf] : []), sky: () => bright(P.x, P.z) });
    },
    close() {
      if (lp) W.lampOff(lp);
      if (mat) mat.dispose();
      lp = mat = null;
    },
    CINE: {
      // 船尾に並んだ機雷。赤い作業灯だけが点いている
      stern(u) {
        const P = K.P,
          g = my(),
          p = VW() < VH(),
          a = K.loc(P, -P.L * 0.5 - (p ? 24 : 17) + u * 5, 0, (p ? 9 : 13) - u * 5),
          b = K.loc(P, -P.L * 0.5 + 13, 0, 0),
          y = g.dk[0] ? g.dk[0].position.y : 6,
          q = K.loc(P, -P.L * 0.5 + 16, 0, 0);
        lp ||= W.lamp(q[0], y + 9, q[2], 26, [2.6, 0.75, 0.4]);
        Object.assign(lp, { x: q[0], y: y + 9, z: q[2], k: 1 });
        Q.eye(a[0], y + 7 - u * 1.5, a[2], b[0], y + 0.5, b[2]);
      },
      // 潮の道と、佐多岬の影
      bay(u) {
        const p = VW() < VH();
        Q.eye(-1250 + u * 240, 210 - u * 50, 2050 - u * 180, -560, p ? -10 : 20, 150);
      },
      // 1 個目が船尾から落ちる
      drop(u) {
        const P = K.P,
          a = K.loc(P, -P.L * 0.5 - 34, 0, 25 - u * 6),
          b = K.loc(P, -P.L * 0.5 - 5, 0, 0);
        Q.eye(a[0], 12 - u * 3, a[2], b[0], 3.5, b[2]);
      },
      // 機雷へ近づく艇
      scan(u) {
        const e = my().ex,
          m = my().mf,
          a = Math.atan2(m.z - e.z, m.x - e.x),
          s = 26,
          D = VW() < VH() ? 150 : 110;
        Q.eye(e.x - Math.cos(a) * (D - u * 40) - Math.sin(a) * s, 40 - u * 10, e.z - Math.sin(a) * (D - u * 40) + Math.cos(a) * s, m.x, -10, m.z);
      },
      // 西の空から、敷いた機雷と、敵の進む道を見る
      map(u, C) {
        const T = C.t,
          p = VW() < VH();
        Q.eye(-4300 + T * 34, p ? 2300 : 1900, 1330, p ? -900 : -500, 0, 1330);
        for (const q of laid()) ring(q.x, q.z, 90, 16, 1, 26, [0.16, 0.08, 0.015], 8);
        for (let i = 0; i < 9; i++) {
          const z = -60 + i * 340,
            x0 = -3000,
            s = Math.min(
              ...laid()
                .filter(q => Math.abs(q.z - z) < 200)
                .map(q => q.x - 90),
              2600
            ),
            x = Math.min(s, x0 + Math.max(0, T - 0.8 - i * 0.06) * 1150);
          if (x <= x0) continue;
          const st = x >= s && s < 2600;
          W.line(x0, 8, z, x, 8, z, 17, ...(st ? [0.075, 0.012, 0.006] : [0.03, 0.1, 0.085]));
          if (st) {
            const k = 0.6 + 0.4 * Math.sin(T * 6 + i);
            for (const d of [-1, 1]) W.line(x - 60, 9, z - 60 * d, x + 60, 9, z + 60 * d, 15, 0.2 * k, 0.03 * k, 0.015 * k);
          }
        }
      }
    },
    cineEnd(k) {
      if (k === 'stern') {
        if (lp) W.lampOff(lp);
        lp = null;
        K.cine('bay', 4.4);
      } else if (k === 'bay') UI.tip('光る輪へ向かい、12 ノット以下で「機雷」を押す');
    },
    tick(dt) {
      const B = K.B,
        P = K.P,
        g = my(),
        q = g.mf || next();
      // 機雷の残り。空母と設計室の艦は、支度の後で囮の数が書き換わるので、ここで合わせる
      P.chn = Math.max(0, 8 - g.n);
      if (!B.cine && !B.over && B.ph < 3) {
        const [u, w, d] = (g.fl = flow(P.x, P.z));
        P.x += u * dt;
        P.z += w * dt;
        if (d < 170 && !g.t1 && B.pt > 20 && B.ph < 2) {
          g.t1 = 1;
          UI.tip('光る潮の道は、東へ速く流れる。敵もここを通ってくる');
        }
        g.T = Math.max(0, g.T - dt * (K.P.air ? 0.8 : 1)); // 空母は、曲がるのも止まるのも遅い
      }
      WT.step(dt);
      drops(dt);
      flyby(dt);
      glow(dt);
      wake(P, 40, dt);
      for (const e of B.wt.l) if (!e.dead && !e.gone) wake(e, 10, dt);
      // 最後の場面では、印の輪を描かない
      if (B.ph > 2 && B.cine) return;
      spots();
      // シリウスは海峡の入口で待ち、見つかった時だけ撃つ
      Object.assign(K.A, { x: -2650, z: -820, h: 0.55, v: 0, hold: WT.busy() ? 0 : 1 });
      if (q) B.last = { x: q.x, z: q.z };
      // 夜明けが近づくと、東の空から明るくなる
      if (B.ph < 3 && g.T < 120 && B.t > (g.st || 0)) {
        g.st = B.t + 0.25;
        W.skyMix('night', 'first', clamp((120 - g.T) / 120, 0, 1));
      }
      if (B.ph > 2 || B.over) return;
      if (g.T < 88 && !g.lt) {
        g.lt = 1;
        t.run('late', null, 1);
      }
      if (g.T <= 0 && !B.done) K.fail('夜が明けた');
    },
    ap() {
      const P = K.P,
        g = my(),
        SL = 11.3 / P.c.kn;
      // 艇を引く時は、機雷と艇を結ぶ線の横へ全速で走る
      if (g.mf && !WT.busy()) {
        const m = g.mf,
          e = g.ex,
          a = Math.atan2(e.z - m.z, e.x - m.x) + Math.PI / 2,
          s = Math.sign((P.x - m.x) * Math.cos(a) + (P.z - m.z) * Math.sin(a)) || 1;
        return [m.x + Math.cos(a) * s * 800, m.z + Math.sin(a) * s * 800, { thr: e.w.f === m ? 1 : SL }];
      }
      const q = g.to;
      if (!q || q.on) return null;
      const d = dist(q);
      if ((d < 330 && (g.T < 45 || (!bright(q.x, q.z) && !bright(P.x, P.z))) && !(K.B.wt.lit && K.B.wt.s > 0.35)) || WT.busy()) return [q.x, q.z, { thr: d < 330 ? SL : 1 }];
      return WT.plan((x, z, go) => (go ? [q.x, q.z] : -hyp(q.x - x, q.z - z) - (bright(x, z) && g.T > 60 ? 700 : 0)));
    },
    marks: () => {
      const g = my(),
        h = here(),
        l = free()
          .sort((a, b) => dist(a) - dist(b))
          .slice(0, 2);
      return [
        ...l.map((q, i) => ({
          x: q.x,
          z: q.z,
          y: 14,
          n: q === h ? (K.P.v > SLOW ? '速さを 12 ノットに' : 'ここで「機雷」') : `${q.tide ? '潮の道' : '敷く所'}　${Math.round(dist(q) / 10) * 10} m`,
          c: q.tide ? '#7fe3d0' : '#b9cad6',
          a: i ? 0.6 : 1,
          ar: !i && !g.mf
        })),
        ...(g.mf ? [{ x: g.mf.x, z: g.mf.z, y: 14, n: '敷いた機雷', c: g.mf.wv > 0.2 ? '#ff8d7a' : '#ffb45c', v: 1 - g.mf.wv, br: 1 }] : []),
        ...WT.marks()
      ];
    },
    bar: WT.bar,
    PH: {
      1: {
        goal: () => `機雷を落とす　残り ${8 - my().n} 個、夜明けまで ${Math.ceil(my().T)} 秒`,
        enter() {
          K.A.hold = 1;
          Snd.music('strait');
          K.cine('stern', 5);
          t.run('go', null, 1);
          Q.seq([
            [
              13,
              () => {
                WT.add(-420, 2550, WAY[0]);
                WT.add(760, 1420, WAY[1]);
                t.run('patrol', null, 1);
              }
            ]
          ]);
        },
        step() {
          const B = K.B;
          if (!B.done && !B.cine && !WT.busy() && my().n >= 4 && B.t > 5) {
            B.done = 1;
            Q.at(1.2, () => t.talk('drop.1', () => K.go(2)));
          }
        }
      },
      2: {
        goal: () => (my().mf ? `音を出して、艇を機雷から引き離す` : `機雷を落とす　残り ${8 - my().n} 個、夜明けまで ${Math.ceil(my().T)} 秒`),
        enter(re) {
          const g = my(),
            P = K.P,
            B = K.B;
          K.A.hold = 1;
          if (re) Snd.music('strait');
          // はじめの 2 隻は、南へ離れた所から見回りを続ける
          for (const e of B.wt.l) e.gone = 1;
          for (const e of B.wt.l) W.lampOff(e.w.l);
          WT.add(-1250, 2700, WAY[0]);
          WT.add(1150, 2450, WAY[2]);
          // 自艦から 500 m くらいの、敷いた機雷の 1 つへ、別の艇が寄ってくる
          const m = laid().sort((a, b) => Math.abs(dist(a) - 520) - Math.abs(dist(b) - 520))[0],
            a = Math.atan2(m.z - P.z, m.x - P.x);
          let b = null;
          for (let i = -4; i < 5; i++) {
            const h = a + i * 0.3,
              x = m.x + Math.cos(h) * 780,
              z = m.z + Math.sin(h) * 780,
              s = Math.max(Land.sd(x, z), -300) + Math.abs(i) * 40;
            if (!b || s < b[0]) b = [s, x, z];
          }
          g.ex = WT.add(b[1], b[2], WAY[3]);
          g.mf = { x: m.x, z: m.z, L: 30, wv: 0, keep: 1 };
          WT.look(g.ex, m.x, m.z, 99, g.mf);
          Snd.music('dark', 1);
          K.cine('scan', 4.6);
          Q.at(4.8, () => UI.tip('12 ノットより速く走ると、音で艇を引き付けられる'));
        },
        step(dt) {
          const B = K.B,
            g = my(),
            e = g.ex;
          if (g.mf && !B.cine) {
            if (WT.busy() || e.dead) {
              if (!WT.busy()) WT.back(e);
              g.mf = null;
              Snd.music(WT.busy() ? 'fight' : 'strait', 2);
            } else if (e.w.f !== g.mf && (g.mt += dt) > 5) {
              g.mf = null;
              UI.mark('機雷から離れた', 1);
              Snd.play('ok');
              Snd.music('strait', 2);
              lost();
            } else if (!e.w.st) WT.look(e, g.mf.x, g.mf.z, 99, g.mf);
          }
          if (!B.done && !B.cine && !WT.busy() && g.n >= 8) {
            B.done = B.fin = 1;
            Snd.music(null, 3);
            Q.at(3, () => K.go(3));
          }
        }
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B,
            g = my(),
            l = t.say('end');
          B.tEnd ||= B.t;
          g.fz = [];
          g.av = null;
          S.mine = laid().map(q => [q.x, q.z]);
          save();
          UI.fade(1);
          K.after(1.3, () => {
            if (K.B !== B) return;
            WT.clear();
            W.skyMix('first', 'dawn', 0.3);
            W.U.uFog.value = 0.00002;
            UI.fade(0);
            K.cine('map', 1e9, { hold: 1, talk: 1 });
            Snd.music('morning', 2);
            K.after(1.2, () =>
              K.talk(l.slice(0, 2), () =>
                K.after(1.4, () => {
                  UI.fade(1);
                  K.after(1.3, () => {
                    if (K.B !== B) return;
                    B.cine = null;
                    W.U.uFog.value = 0.00008;
                    UI.fade(0);
                    UI.card('05 時 40 分', '大隅海峡の入口');
                    Q.scene('crew', l.slice(2), () => K.win(0), { a: 0.4, t: 2.4 });
                  });
                })
              )
            );
          });
        },
        step() {}
      }
    }
  };
});
