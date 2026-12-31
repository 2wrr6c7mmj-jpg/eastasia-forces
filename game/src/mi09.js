// 作戦 9「海峡の夜戦」：灯りを消して待ち、東へ走る敵を、撃って自分の機雷の上へ寄せる（4 隻を 2 回） → カリュブディスを機雷へ引っ張る → 割れた装甲を撃って沈める
Story.add(9, (K, Q, t) => {
  const { W, clamp, rnd } = K,
    hyp = Math.hypot,
    Y = BsKary(K, Q),
    M = BsMine(K, Q),
    my = () => K.B.my;
  // 敵の速さ（25 ノット）、敵の艦が触れたとみなす機雷からの間、進む線がずれきるまでに進む距離
  const FAST = 25 * K.KN,
    TOUCH = 62,
    BEND = 240;
  // 作戦 8 で敷いた場所が無い時の 8 か所
  const M0 = [
    [-2700, 900],
    [-2300, 2250],
    [-1250, 250],
    [-950, 1450],
    [-600, 2800],
    [650, 700],
    [950, 1950],
    [2150, 1250]
  ];
  // 4 隻ずつの組。最後の組は、カリュブディスと一緒に来る
  const HP = { haze: 190, ida: 190, okoze: 900, kajika: 900 },
    FLEET = [
      ['okoze', 'haze', 'kajika', 'okoze'],
      ['kajika', 'okoze', 'ida', 'okoze'],
      ['haze', 'okoze', 'ida', 'haze']
    ];
  const far = (a, b = K.P) => hyp(a.x - b.x, a.z - b.z);
  // まだ動いている敵（沈んだ・止まった・抜けた艦は入らない）
  const moving = () => my().foe.filter(e => !e.dead && !e.gone && !e.stuck),
    stopped = () => my().foe.filter(e => e.dead || e.stuck).length;

  // ───────── 敵の艦。東へ走り抜けようとする。砲弾が当たるか近くに落ちると、撃った艦から離れる側へ、進む線がずれる
  // l は艦ごとの機雷。その機雷と自艦の間を通る線で来るので、撃てば機雷の方へ寄っていく
  const lane = (q, z = K.P.z) => clamp(q.z + (z < q.z ? -1 : 1) * 165, -330, 4300);
  function fleet(i, l, x) {
    const w = Q.wave(
      FLEET[i].map((id, k) => [id, x - k * 70 - (k % 2) * 190, lane(l[k % l.length]), { hp: HP[id] }]),
      { g: () => null }
    );
    w.forEach(e => {
      for (const g of (e.g = e.g.slice(0, 2))) g.edmg *= 0.7;
    });
    w.forEach((e, k) =>
      Object.assign(e, {
        nv: 1,
        h: 0,
        v: FAST,
        vm: FAST,
        lz: lane(l[k % l.length]),
        path: [[e.x + BEND, e.z, 1]],
        g0: e.g,
        a0: (e, dt) => Q.atk(e, dt * 0.55),
        g: [],
        act: null,
        nof: 1,
        h0: e.hp
      })
    );
    my().foe.push(...w);
    return w;
  }
  // 撃たれるまでは、灯りを消したこちらに気付かない。気付くと撃ち返す
  function alarm() {
    for (const e of my().foe) if (e.nof && !e.dead) Object.assign(e, { g: e.g0, act: e.a0, nof: 0, ac: rnd(3, 8) });
    my().al = 1;
  }
  // 進む線の先（u m 東）での、北南の位置
  const at = (e, u) => e.lz + (e.z - e.lz) * Math.exp(-u / BEND);
  // 寄せる先の機雷。d は、線が輪に入るまでの横の間（m）、ok は、いまの側から撃てば寄るか
  function near(e) {
    const s = Math.sign(e.z - K.P.z) || 1,
      v = q => q.x + Math.abs(q.z - e.lz) * 3 + (Math.sign(q.z - e.lz) === s ? 0 : 5000);
    const q = M.l
      .filter(q => {
        const u = q.x - e.x,
          d = Math.abs(q.z - e.lz);
        return u < 2400 && d < 480 && u > 200 + d;
      })
      .sort((a, b) => v(a) - v(b))[0];
    return q && { q, d: Math.max(5, Math.abs(q.z - e.lz) - TOUCH + 8), ok: Math.sign(q.z - e.lz) === s };
  }
  // 線が輪に入っている機雷
  const ahead = e =>
    M.l
      .filter(q => {
        const u = q.x - e.x;
        return u > -10 && u < 1500 && Math.abs(at(e, u) - q.z) < TOUCH - 8;
      })
      .sort((a, b) => a.x - b.x)[0];
  function push(e, n = 1) {
    if (e.stuck || e.dead) return;
    const was = ahead(e);
    e.lz = clamp(e.lz + (Math.sign(e.z - K.P.z) || 1) * n * (e.k === 's' ? 17 : 13) * (was ? 0.15 : 1), -330, 4300);
    // 線に乗ったら知らせて、次の敵へねらいを移す
    if (was || e.on || !ahead(e)) return;
    e.on = 1;
    Snd.play('ok');
    UI.mark('機雷の線に乗った', 1);
    const o = moving()
      .filter(o => o !== e && !ahead(o) && far(o) < 2600)
      .sort((a, b) => far(a) - far(b))[0];
    if (o && K.B.lock === e) {
      K.B.lock = o;
      K.cam.off = 0;
    }
  }
  function foes() {
    const m = my(),
      B = K.B;
    for (const e of m.foe) {
      if (e.dead || e.gone || e.stuck || e.tru) continue;
      e.jk = 0;
      e.path[0][0] = e.x + BEND;
      e.path[0][1] = e.lz;
      // 誘導弾が当たった時は、大きくずれる
      if (e.h0 - e.hp > 40 && !B.cine) push(e, 3);
      if (e.hp < e.h0 - 0.5) alarm();
      e.h0 = e.hp;
      if (e.x > m.line) {
        e.gone = 1;
        pass();
        if (B.over) return;
      }
    }
    // 自艦の主砲が当たった分
    if (B.hit > m.hits && B.lock && B.lock.nv) push(B.lock, Math.min(3, B.hit - m.hits));
    m.hits = B.hit;
    // 味方も、こちらが撃つまで撃たない
    if (!m.al)
      for (const a of Mob.S) {
        a.sc2 = Math.max(a.sc2, 3);
        for (const i of a.s.items) i.cd = Math.max(i.cd || 0, 1.5);
      }
  }
  function pass() {
    const m = my();
    m.pass++;
    Snd.play('alarm');
    UI.alert('抜けられた');
    if (m.pass > 3) K.fail('敵 4 隻に抜けられた');
    else Q.must(t.say('pass.' + (m.pass - 1)));
  }
  // 2 組目は、照明弾を上げてこちらを探す。照らされると気付かれる
  function search(dt) {
    const m = my(),
      P = K.P,
      l = moving().filter(e => far(e) < 3200);
    if (m.w !== 2 || K.B.ph !== 1 || !l.length) return;
    if ((m.st -= dt) < 0) {
      m.st = rnd(6, 9);
      const e = K.pick(l);
      K.star(e.x, 14, e.z, P.x + rnd(-380, 380), P.z + rnd(-380, 380));
    }
    m.li = K.lit(P.x, P.z) > 0.3 ? m.li + dt : 0;
    if (m.li > 1.6) alarm();
  }

  // ───────── 機雷
  // 敵の艦は、そばを通るだけで触れる。最後の 2 個と、カリュブディスが来た後の分は、カリュブディスのために残す。味方と自艦のそばでは、触れた時だけ
  function mines(dt) {
    const l = [K.P, K.A, ...Mob.S];
    for (const q of M.l) q.rad = l.some(a => a && !a.out && far(a, q) < 230) ? 5 : K.B.ph === 1 && M.left(1) > 2 ? TOUCH - 12 : -999;
    M.step(dt);
  }
  const on = {
    hit(a) {
      const m = my();
      if (!a.nv) return;
      m.hit++;
      if (m.hit < 3) Q.must(t.say('mine.' + (m.hit - 1)));
      UI.mark('機雷に触れた', 1);
      alarm();
    }
  };
  // カリュブディスが自艦へまっすぐ来る時に、通り道に入る機雷
  function under(e, w) {
    const P = K.P,
      dx = P.x - e.x,
      dz = P.z - e.z,
      D = hyp(dx, dz) || 1;
    return M.l.filter(q => {
      const u = ((q.x - e.x) * dx + (q.z - e.z) * dz) / D;
      return u > 0 && u < D - 40 && Math.abs((q.x - e.x) * dz - (q.z - e.z) * dx) / D < w;
    });
  }
  const ring = (q, c, all) => {
    const N = 20;
    for (let i = 0; i < N; i += all ? 1 : 2) {
      const a = (i / N) * 6.283,
        b = ((i + 1) / N) * 6.283,
        x = q.x + Math.cos(a) * TOUCH,
        z = q.z + Math.sin(a) * TOUCH,
        u = q.x + Math.cos(b) * TOUCH,
        v = q.z + Math.sin(b) * TOUCH;
      W.line(x, W.height(x, z) + 1.5, z, u, W.height(u, v) + 1.5, v, 1.6, ...c, 0);
    }
  };
  // 敵が進む線と、機雷の輪を海の上に描く。線が輪に入ると、緑になる
  function draw() {
    const B = K.B,
      P = K.P,
      m = my(),
      hot = new Set();
    m.hot = null;
    if (B.cine || B.over || B.ph > 2) return;
    if (B.ph === 1)
      for (const e of moving()) {
        if (far(e) > 2700) continue;
        const q = ahead(e),
          lk = B.lock === e,
          k = lk ? 1 : 0.3,
          c = q ? [0.2 * k, 0.85 * k, 0.5 * k] : [0.9 * k, 0.45 * k, 0.15 * k],
          U = q ? q.x - e.x : 1100;
        if (q) hot.add(q);
        if (q && lk) m.hot = { q, s: U / FAST };
        for (let u = 60; u < U; u += 75) {
          const x = e.x + u,
            z = at(e, u),
            w = Math.min(U, u + 44),
            z1 = at(e, w);
          W.line(x, W.height(x, z) + 1.8, z, e.x + w, W.height(e.x + w, z1) + 1.8, z1, lk ? 2 : 1.4, ...c, 0);
        }
      }
    else if (Y.e && !Y.e.hid && Y.e.kary.stage === 'arm') {
      const l = under(Y.e, 95),
        e = Y.e;
      l.forEach(q => hot.add(q));
      Q.lane(
        [
          [e.x, e.z],
          [P.x, P.z]
        ],
        95,
        l.length ? [0.25, 0.95, 0.6] : [1, 0.55, 0.2],
        l.length ? 0.4 : 0.2
      );
    }
    for (const q of M.l) if (far(q) < 2300) ring(q, hot.has(q) ? [0.16, 0.7, 0.42] : [0.09, 0.24, 0.2], hot.has(q));
  }
  // 踏ませる機雷：カリュブディスから見て、自艦の側にある、いちばん近い物。
  // 自艦が横切る間に通り過ぎてしまう物は後回しにする。印がちらつかないように、いまの物を少し優先する
  function next() {
    const e = Y.e,
      tq = my().tq,
      D = far(e),
      b = Math.atan2(K.P.z - e.z, K.P.x - e.x);
    const v = q => {
      const d = far(q, e),
        a = Math.abs(K.wrap(Math.atan2(q.z - e.z, q.x - e.x) - b)),
        w = Math.max(0, d * Math.sin(Math.min(a, 1.57)) - 90);
      return (d + (a > 1.4 || d - Kary.R < ((D * w) / d) * 0.75 ? 2500 : 0)) * (q === tq ? 0.8 : 1);
    };
    return M.l.slice().sort((a, b) => v(a) - v(b))[0];
  }
  // 次に使う機雷：自艦から D くらい離れた物
  const pickMine = D => M.l.slice().sort((a, b) => Math.abs(far(a) - D) - Math.abs(far(b) - D))[0] || { x: K.P.x - D, z: K.P.z };

  // ───────── カリュブディス
  function boss(o) {
    Y.spawn({
      x: -9000,
      z: 1500,
      h: 0,
      hid: 1,
      arm: 1,
      lit: 1,
      v: 28,
      vn: 26,
      rn: 700,
      rng: 3200,
      pr: 520,
      gun: { rl: 2.1, dm: 0.5 },
      hp: { tur: 270, ctr: 1150 },
      core: { hold: 8, keep: 350 },
      val: 8000,
      ...o,
      on: {
        bounce: n => n > 3 && armor(),
        dead: () => {
          K.B.tEnd ||= K.B.t;
          retreat();
          Q.hush();
        },
        sunk: () => K.go(4)
      }
    });
  }
  function armor() {
    const m = my();
    if (m.arm) return;
    m.arm = 1;
    Q.must(t.say('armor'));
    lure();
  }
  function lure() {
    const m = my();
    if (m.lu) return;
    m.lu = 1;
    Q.must(t.say('lure'));
    Snd.play('ok');
  }
  // 船底で機雷が爆発する。場面を見せてから、撃ち合いへ
  function crack(q) {
    const m = my(),
      e = Y.e;
    m.q = { x: q.x, z: q.z };
    if (q.e) q.e.dead = 1;
    if (!Y.crack(q.x, q.z)) return;
    const a = Math.atan2(K.P.z - q.z, K.P.x - q.x);
    m.eye = a + (Land.sd(q.x + Math.cos(a + 0.7) * 430, q.z + Math.sin(a + 0.7) * 430) > -40 ? -0.7 : 0.7);
    m.q.a = Math.atan2(e.z - q.z, e.x - q.x);
    K.cine('under', 4.6);
    K.sh = [];
    K.rings = [];
    Q.must(t.say('boom'));
    K.after(0.2, () => K.go(3));
  }
  // 残った敵は西へ引き返す
  function retreat() {
    for (const e of my().foe)
      if (!e.dead && !e.gone && !e.stuck) Object.assign(e, { tru: 1, act: null, g: [], goal: null, vm: 34, path: [[e.x - 5000, e.z + 300]] });
  }

  return {
    ...Y.tab,
    sky: 'night',
    night: 1,
    cpMax: 3,
    land: ['sata'],
    mob: { s: 'm', f: 0, e: 0, n: 0, t: 1 / 0 },
    gl: {
      1: ['敵を機雷へ追い込む', '4 隻に抜けられると失敗'],
      2: ['カリュブディスを機雷の上へ引っ張る', '弾は通らない。前を横切って、後ろを追わせる'],
      3: ['割れた装甲を撃つ', '砲塔を全部壊すと、中央砲をねらえる']
    },
    open(ph) {
      K.M.nosup = 0;
      const P = K.P,
        B = K.B,
        l = (S.mine || window.MINES8 || M0).slice().sort((a, b) => a[0] - b[0]);
      // line は抜けられる線（東）。機雷が東に寄っている時は、少し東へずらす
      B.my = { foe: [], get n() { return (ph > 1 ? 8 : 0) + stopped(); }, hit: 0, hits: 0, pass: 0, w: 0, st: 1.5, li: 0, line: clamp(l.reduce((n, q) => n + q[0] / l.length, 0) + 3700, 4800, 5700) };
      M.spawn({ l: ph > 1 ? l.slice(2) : l, own: 1, dmg: 110, on });
      // 1 組目に使う機雷 4 個の東で待つ。どの進む線からも 600 m くらい離れた、近い所
      const a = M.l.slice(0, 4),
        c = a.reduce((n, q) => n + q.z / a.length, 0);
      my().a = a;
      let z = 0,
        bd = -1e9;
      for (let i = 0; i < 3700; i += 100) {
        const d = Math.min(600, ...a.map(q => Math.abs(lane(q, i) - i))) - Math.abs(i - c) * 0.1;
        if (d > bd) {
          bd = d;
          z = i;
        }
      }
      const [x, y] = Land.sea(a[0].x + 800, z, 200);
      K.put(P, { x, z: y, h: -2.7, v: 8 });
      K.I.thr = K.I.thrS = ph > 1 ? 0.7 : 0.25;
      W.U.uAmp.value = 0.8;
      boss();
      // 登場の場面までは描かない
      Y.e.s.root.visible = ph > 2;
    },
    CINE: {
      ...Y.tab.CINE,
      // 波に揺れる機雷の向こうに、敵の列が見える。その後、灯りを消した自艦へ
      wait(u) {
        const a = my().a[0],
          P = K.P,
          e = my().foe[0] || a,
          w = innerWidth < innerHeight ? 1 : 0.8;
        if (u < 0.56) {
          const b = Math.atan2(e.z - a.z, e.x - a.x);
          Q.eye(
            a.x - Math.cos(b - 0.25) * (34 + u * 26) * w,
            6.5 + u * 5,
            a.z - Math.sin(b - 0.25) * (34 + u * 26) * w,
            a.x + Math.cos(b) * 200,
            9,
            a.z + Math.sin(b) * 200
          );
        } else {
          const v = (u - 0.56) / 0.44,
            b = P.h + 0.75 - v * 0.2,
            D = P.L * (w === 1 ? 1.35 : 1);
          Q.eye(P.x + Math.cos(b) * D, 12, P.z + Math.sin(b) * D, P.x, 16, P.z);
        }
      },
      // 縁の爆発から、傾いた甲板へ
      under(u) {
        const q = my().q,
          e = Y.e || q,
          k = K.sm(0.3, 0.9, u),
          w = innerWidth < innerHeight ? 1 : 0.8,
          D = (440 - k * 60) * w,
          a = my().eye;
        Q.eye(
          q.x + (e.x - q.x) * k + Math.cos(a) * D,
          20 + k * 105,
          q.z + (e.z - q.z) * k + Math.sin(a) * D,
          q.x + (e.x - q.x) * k,
          34 - k * 14,
          q.z + (e.z - q.z) * k
        );
      }
    },
    tag(e) {
      if (!e.nv) return Y.tab.tag(e);
      if (K.B.ph !== 1 || e.stuck) return e.stuck ? '止まった艦' : null;
      const q = ahead(e),
        n = q ? null : near(e);
      return q
        ? `機雷まで ${Math.max(1, Math.round((q.x - e.x) / FAST))} 秒`
        : !n
          ? null
          : n.ok
            ? `機雷の線まで ${Math.ceil(n.d / 5) * 5} m`
            : '反対側から撃つ';
    },
    // レーダーに、敵が進む線と機雷の輪を描き足す
    radar(g, M2) {
      if (K.B.ph > 1) return;
      const hot = new Set();
      g.lineWidth = 2;
      for (const e of moving()) {
        const q = ahead(e);
        if (q) hot.add(q);
        g.strokeStyle = q ? '#6ff0bd' : '#ffb45c';
        g.globalAlpha = q ? 1 : 0.6;
        g.beginPath();
        for (let u = 0; u <= (q ? q.x - e.x : 1100); u += 100) {
          const [x, y] = M2(e.x + u, at(e, u));
          u ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
      for (const q of M.l) {
        const [x, y] = M2(q.x, q.z);
        g.strokeStyle = hot.has(q) ? '#6ff0bd' : '#7fbfb0';
        g.globalAlpha = hot.has(q) ? 1 : 0.7;
        g.beginPath();
        g.arc(x, y, 6, 0, 7);
        g.stroke();
      }
      g.globalAlpha = 1;
    },
    marks() {
      const B = K.B,
        l = [...Y.marks()];
      if (B.over || B.ph > 3) return l;
      const own = B.ph === 2 ? my().tq : my().hot && my().hot.q;
      if (B.ph < 3) l.push(...M.marks().filter(q => !own || q.x !== own.x));
      if (my().hot) {
        const { q, s } = my().hot;
        l.push({ x: q.x, z: q.z, y: 14, n: `機雷まで ${Math.max(1, Math.round(s))} 秒`, c: '#7fe3c6' });
      }
      if (B.ph === 2 && Y.e && !Y.e.hid && my().tq) {
        const q = my().tq;
        l.push({ x: q.x, z: q.z, y: 16, n: '踏ませる機雷', c: '#7fe3c6', br: 1, t: '機雷' });
      }
      return l;
    },
    bar: () => (K.B.ph < 4 ? [stopped() / 12, my().pass ? `　抜けた ${my().pass}` : '', my().pass < 2 ? 1 : 0] : null),
    miss(e) {
      if (e.nv && K.B.lock === e) push(e);
      alarm();
    },
    tick(dt) {
      Y.step(dt);
      const m = my();
      if (!m || K.B.over) return;
      foes();
      if (K.B.over) return;
      search(dt);
      mines(dt);
      draw();
    },
    // 自動操縦：段階 1 は、敵の列と並んで走る。段階 2 は、カリュブディスとの間に機雷をはさむ
    ap() {
      const B = K.B,
        P = K.P,
        bad = (x, z) => M.l.some(q => hyp(x - q.x, z - q.z) < 85),
        to = (x, z, near) => {
          const d = hyp(x - P.x, z - P.z);
          return [x, z, { h: Q.veer(Land.steer(P, Math.atan2(z - P.z, x - P.x)), bad), thr: d < 160 ? 0.15 : d < near ? 0.5 : 1 }];
        };
      if (B.ph === 1) {
        const e = moving().sort((a, b) => far(a) - far(b))[0];
        return e ? to(e.x + 260, e.z + (Math.sign(P.z - e.z) || 1) * 780, 300) : null;
      }
      const e = Y.e,
        q = my().tq;
      if (B.ph !== 2 || !e || e.hid || !q) return null;
      const a = Math.atan2(q.z - e.z, q.x - e.x);
      return to(q.x + Math.cos(a) * 620, q.z + Math.sin(a) * 620, 260);
    },
    PH: {
      1: {
        goal() {
          const m = my(),
            l = moving();
          if (!l.length) return '次の敵を待つ';
          if (!m.al) {
            const d = Math.min(...m.a.flatMap(q => l.map(e => q.x - e.x)).filter(d => d > 0));
            return d > 750 ? `灯りを消して待つ　敵は機雷まで ${(d / 1852).toFixed(1)} マイル` : '撃つ　敵が機雷の手前に来た';
          }
          return `敵を機雷へ追い込む　残り ${l.length} 隻`;
        },
        enter() {
          const m = my();
          Snd.music('dark');
          m.w = 1;
          fleet(0, m.a, m.a[0].x - 1450);
          K.cine('wait', 7);
          t.run('go', 0, 1);
          Q.seq([
            [11, () => UI.tip('撃つと、敵はこちらから離れる側へよける。進む線を、機雷の輪に重ねる')],
            [30, () => Snd.music('strait', 2)]
          ]);
        },
        step() {
          const m = my(),
            B = K.B,
            n = moving().length;
          if (B.done) return;
          if (m.w === 1 && B.pt > 26 && (n < 2 || B.pt > 58)) {
            m.w = 2;
            m.t2 = B.pt;
            Snd.music('fight', 1.5);
            Q.must(t.say('two'));
            const x = K.P.x - 1900,
              l = M.l.filter(q => q.x > x + 900);
            m.a = l.length ? l.slice(0, 4) : M.l.slice();
            fleet(1, m.a, x);
          }
          if (m.w === 2 && B.pt - m.t2 > 14 && (n < 2 || B.pt - m.t2 > 56)) {
            B.done = 1;
            Q.at(2, () => K.go(2));
          }
        }
      },
      2: {
        goal() {
          const q = my().tq,
            e = Y.e;
          return !e || e.hid
            ? ''
            : my().lu && q
              ? `カリュブディスを機雷の上へ引っ張る　あと ${Math.max(0, (far(q, e) - Kary.R) / 1852).toFixed(1)} マイル`
              : 'カリュブディスを止める';
        },
        enter() {
          const m = my(),
            P = K.P,
            q = pickMine(800),
            e = Y.e;
          m.w = 3;
          m.tq = q;
          // まっすぐ来ても機雷に触れない所から来る。通り道のすぐ横（180 m くらい）に機雷があるので、自艦が横切れば踏ませられる
          let best = null;
          for (let i = 0; i < 24; i++)
            for (const D of [1500, 1750]) {
              const c = Math.cos((i / 24) * 6.283),
                n = Math.sin((i / 24) * 6.283),
                x = P.x + c * D,
                z = P.z + n * D,
                l = M.l.map(q => ({ u: (x - q.x) * c + (z - q.z) * n, w: Math.abs((q.x - x) * n - (q.z - z) * c), d: hyp(q.x - x, q.z - z) }));
              const w = (a, b) => Math.min(900, ...l.filter(q => q.u > a && q.u < D - b).map(q => q.w));
              const s =
                (Land.sd(x, z) > -160 ? 9 : 0) +
                (Land.block(x, z, P.x, P.z) ? 5 : 0) +
                (w(0, 200) < 130 || l.some(q => q.d < 300) ? 4 : 0) +
                Math.abs(w(450, 300) - 190) / 90 +
                (x > P.x ? 1.2 : 0) +
                (D > 1500 ? 0.3 : 0);
              if (!best || s < best[0]) best = [s, x, z];
            }
          Object.assign(e, { x: best[1], z: best[2], dr: Math.atan2(P.z - best[2], P.x - best[1]) });
          K.sh = [];
          K.rings = [];
          Snd.music('whirl', 1);
          Q.must(t.say('kary'));
          e.s.root.visible = true;
          Y.reveal({ t: 8.4 });
          Q.at(17, () => fleet(2, [{ z: e.z - 700 }, { z: e.z + 500 }, { z: e.z + 800 }, { z: e.z - 1000 }], e.x - 600));
          Q.at(24, lure);
        },
        step() {
          const m = my(),
            e = Y.e,
            B = K.B;
          if (B.done || !e || e.hid || B.cine) return;
          if (!M.l.length) M.put((e.x * 2 + K.P.x) / 3, (e.z * 2 + K.P.z) / 3, { own: 1, dmg: 110, on });
          m.tq = next();
          const q = M.l.find(q => Y.touch(q.x, q.z, 8));
          if (q) {
            B.done = 1;
            return crack(q);
          }
          // 引っ張れないまま時間がたつと、近くの機雷の方へ自分から来る
          if (B.pt > 54 && !m.to) {
            m.to = 1;
            Y.set({ v: 34, to: () => (my().tq ? [my().tq.x, my().tq.z] : null) });
          }
        }
      },
      3: {
        goal() {
          const e = Y.e;
          if (!e || e.dying) return '';
          const n = e.tur.filter(q => q.hp > 0).length;
          return n ? `割れた装甲を撃つ　砲塔 残り ${n}` : '中央砲を壊す';
        },
        enter(re) {
          const P = K.P,
            e = Y.e,
            m = my();
          m.w = 3;
          Snd.music('last', 1);
          if (re) {
            const [x, z] = Land.sea(P.x - 900, P.z - 300, 200);
            Object.assign(e, { x, z });
            Y.wake();
            Y.crack();
          }
          Y.set({ v: 14, vn: 6, rn: 1400, to: null, gun: { rl: 1.15 } });
        },
        step() {}
      },
      4: {
        goal: () => '',
        enter() {
          Y.clear();
          Q.calm(t.say('end'), null, { c: ['02 時 20 分', '大隅海峡'], a: K.P.h + 2.3, y: 12, d: K.P.L * (innerWidth < innerHeight ? 1.4 : 1.1) });
        },
        step() {}
      }
    }
  };
});
