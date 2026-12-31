// 作戦 5「トカラの嵐」：片方の機関で、沈められない円形の艦に追われる → 島を挟んで機関を直す → 次の島まで走る → 全速で引き離す
// 雨の降る、夜の嵐の空（作戦 15 と同じ）
W.SKY.gale ||= {
  ...W.SKY.night,
  sunC: [0.06, 0.078, 0.115],
  zen: [0.0052, 0.0078, 0.013],
  hor: [0.017, 0.023, 0.032],
  haz: [0.036, 0.042, 0.052],
  scat: [0.006, 0.015, 0.019],
  fog: 0.00022,
  amp: 1.75,
  foam: 1.35,
  cov: 0.95,
  dark: 0.85,
  exp: 2.7,
  sat: 0.82,
  tint: [0.96, 1, 1.05],
  rain: 1
};
// 自動操縦（確かめの道具）の舵。後の作戦でも使う：行きたい向き w から、着弾の円と陸をよける分だけずらす。bad(x, z) が真の所も通らない
Battle.KT.veer = (w, bad) => {
  const { clamp, wrap } = Battle.K,
    P = Battle.P,
    hyp = Math.hypot;
  let b = w,
    q = -1e9;
  for (const d of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
    let s = -Math.abs(d) * 40;
    const c = Math.cos(w + d),
      n = Math.sin(w + d);
    if (Land.on && Land.sd(P.x + c * 220, P.z + n * 220) > -40) s -= 200;
    if (bad) for (const u of [90, 160, 240]) if (bad(P.x + c * u, P.z + n * u)) s -= 150;
    for (const r of Battle.rings) {
      const L = r.T - r.t,
        h = P.h + clamp(wrap(w + d - P.h), -0.09 * L, 0.09 * L);
      s -= Math.max(0, r.r + P.L * 0.32 + 20 - hyp(P.x + Math.cos(h) * P.v * L - r.x, P.z + Math.sin(h) * P.v * L - r.z)) * 2;
    }
    if (s > q) {
      q = s;
      b = w + d;
    }
  }
  return b;
};
// 話の筋で必ず聞かせる台詞（t.say で取り出した配列）。特殊攻撃の無線に押し出されたり、段階の切り替えで消えたら、もう一度流す。後の作戦でも使う
Battle.KT.must = l => {
  const B = Battle.B,
    q = (B.mq ||= []);
  // q はまだ流れ始めていない台詞。流れ始めたら外し、言い終わるまで（mw 秒）待つ
  for (const [w, t] of l) {
    const x = [
      w,
      t,
      () => {
        q.splice(0, q.indexOf(x) + 1);
        B.mw = 0.5 + Math.ceil(t.length / 32) * 0.95 + t.length * 0.08;
      }
    ];
    q.push(x);
  }
  if (B.mr) return;
  B.mr = 1;
  B.mw = 0;
  const go = () => {
    if (Battle.B !== B) return;
    if (!q.length || B.over) {
      B.mr = 0;
      return;
    }
    if (!(B.cine && B.cine.talk) && (B.mw -= 0.5) <= 0) {
      B.mw = 2.6;
      UI.first(q);
    }
    Battle.K.after(0.5, go);
  };
  go();
};
// 規格外艦が沈み始めた後に、前の戦いの無線や補給の知らせが流れないようにする。次の出撃では open で戻す（mob.t と nosup）
Battle.KT.hush = () => {
  const M = Battle.M;
  UI.cut();
  M.nosup = 1;
  if (M.mob) M.mob.t = 1 / 0;
};
Story.add(5, (K, Q, t) => {
  const { W, clamp, rnd, wrap } = K,
    hyp = Math.hypot,
    Y = BsKary(K, Q),
    my = () => K.B.my;
  // 隠れる島の中心と、陰とみなす広さ（南から順に。段階 1 と 2）
  const ISLE = [
    { x: 1250, z: -1290, r: 1500 },
    { x: 1900, z: -3520, r: 1100 }
  ];
  // 片方の機関で出せる速力（ノット。段階 1 と、半分直った段階 2）、段階 2 へ進む修理の割合、島の陰で全部直すのにかかる秒、敵が見えなくなる距離
  const SLOW = [16, 20],
    HALF = 0.5,
    REPAIR = 40,
    FAR = 1950;
  const isle = () => ISLE[K.B.ph - 1],
    slow = ph => (K.M.kn = SLOW[ph - 1] / K.P.c.kn),
    left = () => Math.ceil((1 - my().fix) * 100),
    mile = () => Math.max(0.1, (my().rt ? my().rt.D : 900) / 1852).toFixed(1);

  // ───────── 敵の居場所。間に島がある時は分からず、稲光の時だけ見える
  function seen() {
    const e = Y.e,
      a = my().at;
    if (e) {
      a.x = e.x;
      a.z = e.z;
      a.t = K.B.t;
    }
  }
  // 稲光：敵のいる方の空が光る
  function thunder() {
    Snd.play('thunder');
    const e = Y.e,
      B = K.B;
    if (!e || !B) return;
    const D = Y.dist();
    W.skyFlash(0, e.x - K.P.x, e.z - K.P.z, D * 0.12, [2.6, 3.1, 4.2], 1);
    B.fl = 1.3;
    W.lamp(e.x, 380, e.z, 1500, [1.2, 1.5, 2], 0.4);
    Y.show(3.6);
    if (!B.cine) seen();
    my().bt = rnd(8, 13);
  }
  // 島をはさんで、敵の反対側になる沖の点
  function lee(m = 130) {
    const o = isle(),
      a = my().at,
      D = hyp(o.x - a.x, o.z - a.z) || 1,
      c = (o.x - a.x) / D,
      s = (o.z - a.z) / D;
    let d = 200;
    while (d < 1500 && Land.sd(o.x + c * d, o.z + s * d) > -m) d += 40;
    return [o.x + c * d, o.z + s * d];
  }
  // 島のまわりを、敵から遠い側へたどる道。すぐ先の点 x z と、陰までの道のり D。回る向きは、途中で変えない
  function route() {
    const P = K.P,
      m = my(),
      o = isle(),
      g = Math.atan2(m.lee[1] - o.z, m.lee[0] - o.x),
      a = Math.atan2(P.z - o.z, P.x - o.x);
    let d = wrap(g - a),
      r = 200;
    if (Math.abs(d) > 2.4 && m.dir && Math.sign(d) !== m.dir) d -= Math.sign(d) * 6.283;
    m.dir = Math.sign(d) || 1;
    const q = a + clamp(d, -0.42, 0.42);
    while (r < 1500 && Land.sd(o.x + Math.cos(q) * r, o.z + Math.sin(q) * r) > -170) r += 40;
    const x = o.x + Math.cos(q) * r,
      z = o.z + Math.sin(q) * r;
    return { x, z, d, D: hyp(x - P.x, z - P.z) + Math.max(0, Math.abs(d) - 0.42) * r };
  }
  // 島の陰にいるか。目当ての島の近くで、敵との間に陸がある
  const safe = () => my().sh && K.B.ph < 3 && hyp(K.P.x - isle().x, K.P.z - isle().z) < isle().r;
  // 隠れないまま、この秒数がたつと、敵は間合いを詰め、よく狙って撃つようになる
  const late = m => m.ex - (K.B.ph > 1 ? 165 : 105),
    press = m => Math.max(0, (m.amb ? 480 : 1700) - Math.max(0, late(m)) * 12);

  // ───────── 追ってくる 2 隻のフリゲート
  function hounds(x, z) {
    my().dog = Q.wave([
      ['okoze', x, z, { hp: 430 }],
      ['okoze', x + 260, z - 420, { hp: 430 }]
    ]);
    for (const e of my().dog) {
      e.h = Math.atan2(K.P.z - e.z, K.P.x - e.x);
      e.vm = 27;
    }
  }
  // 砲弾が通らないと分かったら、照準を外して、逃げる方を見る
  function armor(k) {
    const m = my();
    if (m.arm) return;
    m.arm = 1;
    Q.must(t.say('armor').slice(k ? 0 : 1));
    Q.at(4, () => Y.set({ free: 1 }));
  }
  // 後ろに灯りが見える
  function show() {
    const m = my(),
      P = K.P;
    if (m.show || K.B.ph > 1) return;
    m.show = 1;
    Object.assign(Y.e, { x: P.x + 90, z: P.z + 1700, dr: -1.6 });
    seen();
    m.lee = lee();
    Snd.music('whirl', 1.2);
    Y.reveal({ t: 10.4, card: 0, bolt: 1 });
    Q.at(28, () => armor(0));
  }
  // 見えない間に、島を回り込んで近くへ来る
  function ambush() {
    const m = my(),
      e = Y.e,
      P = K.P;
    if (m.amb) return;
    m.amb = 1;
    const o = isle(),
      b = Math.atan2(P.z - o.z, P.x - o.x);
    // 島の岸をたどり、自艦から 640 m ほど離れた所に置く
    let best = null;
    for (const d of [-1, 1])
      for (let i = 3; i < 14; i++) {
        const a = b + d * i * 0.16;
        let q = 300;
        while (q < 1500 && Land.sd(o.x + Math.cos(a) * q, o.z + Math.sin(a) * q) > -150) q += 30;
        const x = o.x + Math.cos(a) * q,
          z = o.z + Math.sin(a) * q,
          s = Math.abs(hyp(x - P.x, z - P.z) - 640) + hyp(x - e.x, z - e.z) * 0.12;
        if (!best || s < best[0]) best = [s, x, z];
      }
    if (Y.dist() > 760) Object.assign(e, { x: best[1], z: best[2], trail: [], dr: Math.atan2(P.z - best[2], P.x - best[1]) });
    W.bolt();
    K.star(e.x, 30, e.z, (e.x + P.x) / 2, (e.z + P.z) / 2);
  }

  const on = {
    ready: () => UI.goal('島の陰で機関を直す', '島を挟めば撃たれない。修理は、波の低い島の陰で進む'),
    bounce: n => n > 3 && armor(1),
    shade: b => {
      const m = my();
      m.sh = b;
      if (b) return m.s1 ? 0 : ((m.s1 = 1), t.run('shade'));
      if (K.B.ph === 2 && !m.o1) {
        m.o1 = 1;
        t.run('out');
      }
    },
    pull: () => {
      const m = my();
      if (!m.w1) {
        m.w1 = 1;
        Q.must(t.say('whirl'));
      }
    }
  };

  return {
    ...Y.tab,
    sky: 'gale',
    night: 1,
    cpMax: 3,
    lone: 1,
    land: ['tokara'],
    gl: { 2: ['北の島の陰へ走る', '半分直って、20 ノットまで出せる。着いたら残りを直す'], 3: ['全速で引き離す', '敵がレーダーから消えるまで走る'] },
    open(ph) {
      const P = K.P,
        B = K.B,
        [x, z, h, bx, bz] = [
          [225, -880, -1.57, 330, 1000],
          [1500, -2150, -1.1, 330, -1450],
          [2420, -4180, -1.3, 1960, -3560]
        ][ph - 1];
      K.put(P, { x, z, h, v: 18 });
      B.my = {
        fix: ph > 2 ? 1 : ph > 1 ? HALF : 0,
        at: { x: bx, z: bz, t: -99 },
        bt: 5,
        sh: 0,
        amp: 2.05,
        ex: 0,
        arm: ph > 1 ? 1 : 0,
        s1: ph > 1 ? 1 : 0,
        w1: ph > 2 ? 1 : 0
      };
      if (ph > 2) {
        K.M.kn = 1;
        // 直ったばかりの所から。自分で速力を上げないと、追い付かれる
        K.I.thr = K.I.thrS = 0.25;
      } else slow(ph);
      W.onThunder = thunder;
      Y.spawn({
        x: bx,
        z: bz,
        h: -1.6,
        hid: ph > 1 ? 0 : 1,
        v: 26,
        gap: 1700,
        rng: 2700,
        arm: 1,
        lit: 1,
        cut: 1,
        veil: 1,
        free: ph > 1 ? 1 : 0,
        gun: { rl: 3.2, r: 32, dm: 0.7, wild: 0.78 },
        core: { dm: 0.75, r: 56 },
        sweep: { n: 0 },
        on
      });
    },
    close() {
      if (K.M) K.M.kn = 1;
      W.onThunder = () => Snd.play('thunder');
    },
    // 大波の中を進む自艦を、前の海面近くから見る
    CINE: {
      ...Y.tab.CINE,
      sail(u) {
        const P = K.P,
          a = P.h + 0.62 - u * 0.3,
          D = P.L * (innerWidth < innerHeight ? 1.25 : 0.95) * (1.1 - u * 0.15);
        Q.eye(P.x + Math.cos(a) * D, 6 + u * 5, P.z + Math.sin(a) * D, P.x, 17, P.z);
      }
    },
    marks() {
      const m = my(),
        B = K.B,
        e = Y.e,
        l = [...Y.marks()],
        P = K.P;
      if (B.over || B.ph > 3 || !e || e.kary.off) return l;
      const vis = !e.hid,
        a = vis ? e : m.at,
        old = B.t - m.at.t,
        D = hyp(a.x - P.x, a.z - P.z);
      if (vis || old < 9)
        l.push({
          x: a.x,
          z: a.z,
          y: 62,
          n: vis ? 'カリュブディス' : '最後に見えた所',
          c: '#ff8b7d',
          a: vis ? 1 : clamp(1.2 - old / 9, 0.2, 0.8),
          ar: 1,
          t: B.wasR ? '' : `${vis ? '敵' : '敵？'} ${(D / 1852).toFixed(1)}`
        });
      if (B.ph < 3 && !safe() && !m.amb && m.rt) l.push({ x: m.rt.x, z: m.rt.z, y: 26, n: '島の陰', c: '#7fe3c6', br: 1, t: '島の陰' });
      return l;
    },
    // レーダーに、隠れる所と、最後に見えた敵を描き足す
    radar(g, M) {
      const m = my(),
        B = K.B;
      if (B.ph > 3 || !m.lee) return;
      g.lineWidth = 2.5;
      if (B.ph < 3) {
        const [x, y] = M(...m.lee);
        g.strokeStyle = '#7fe3c6';
        g.beginPath();
        g.arc(x, y, 9, 0, 7);
        g.stroke();
      }
      const old = B.t - m.at.t;
      if (Y.e && Y.e.hid && old < 9) {
        const [x, y] = M(m.at.x, m.at.z);
        g.globalAlpha = clamp(1.2 - old / 9, 0.15, 0.8);
        g.strokeStyle = '#ff5a45';
        g.beginPath();
        g.arc(x, y, 6 + old * 1.5, 0, 7);
        g.stroke();
        g.globalAlpha = 1;
      }
    },
    bar: () => (K.B.ph < 3 && Y.e && !Y.e.kary.off ? [my().fix, '', safe() ? 1 : 0] : null),
    tick(dt) {
      Y.step(dt);
      const B = K.B,
        P = K.P,
        m = my(),
        e = Y.e;
      if (!m) return;
      if (K.A.x < 8e5) Q.solo();
      // 島の陰は波が低い
      const w = B.ph > 3 ? 0.95 : safe() ? 1.05 : 2.05;
      m.amp += (w - m.amp) * dt * 0.5;
      W.U.uAmp.value = m.amp;
      if (B.cine || B.over || !e || e.kary.off || B.ph > 3) return;
      if ((m.bt -= dt) < 0) W.bolt();
      if (!e.hid) seen();
      if (B.ph < 3) {
        m.lee = lee();
        m.rt = route();
      }
      if (safe() || m.amb) {
        m.fix = Math.min(1, m.fix + dt / REPAIR);
        m.ex = 0;
      } else m.ex += dt;
      if (B.ph < 3) Y.set({ gap: press(m), gun: { wild: late(m) > 0 ? 0.1 : 0.78 } });
      // 照準する相手がいない時は、行き先の方を見る（最後の段階は、後ろの敵を見る）
      if (!B.lock && !K.I.drag && K.cam.idle > 1.6) {
        const [x, z] = B.ph < 3 && !safe() ? [m.rt.x, m.rt.z] : [m.at.x, m.at.z],
          a = Math.atan2(z - P.z, x - P.x),
          to = B.ph < 3 && !safe() ? P.h + clamp(wrap(a - P.h), -0.7, 0.7) : a;
        K.cam.yaw += wrap(to - K.cam.yaw) * (1 - Math.exp(-dt * 0.9));
        K.cam.pit += (-0.08 - K.cam.pit) * (1 - Math.exp(-dt));
      }
    },
    // 自動操縦：島の陰へ向かう。最後の段階は、敵から離れる
    ap() {
      const P = K.P,
        m = my(),
        r = m.rt;
      if (K.B.ph > 2 || !r) return [P.x, P.z, { h: Q.veer(Land.steer(P, Math.atan2(P.z - m.at.z, P.x - m.at.x))) }];
      return [r.x, r.z, { h: Q.veer(Land.steer(P, Math.atan2(r.z - P.z, r.x - P.x))), thr: safe() && Math.abs(r.d) < 0.3 && r.D < 260 ? 0.3 : 1 }];
    },
    PH: {
      1: {
        goal: () => (!Y.e || Y.e.kary.off ? '北へ進む　機関の修理を待つ' : safe() ? `島の陰で機関を直す　あと ${left()} %` : `島の陰へ入る　${mile()} マイル`),
        enter() {
          Snd.music('dark');
          K.cine('sail', 6.6);
          for (const s of [1.4, 5]) K.after(s, () => W.bolt());
          t.run('go', 0, 1);
          // 見張りの声と一緒に、登場の場面を出す。艦の名前が無線に出た時に、題の札を出す
          const l = t.say('see');
          l[0].push(show);
          l[2].push(() => K.B.cine && UI.card('円形装甲艦・直径 191 m', 'カリュブディス'));
          K.lines(l);
          Q.at(30, show);
        },
        step() {
          const B = K.B,
            m = my();
          if (B.done || !Y.e || Y.e.kary.off) return;
          if (!m.dog && safe()) {
            m.dog = [];
            Q.at(3, () => hounds(3050, -2350));
          }
          if (m.fix >= HALF) {
            B.done = 1;
            K.go(2);
          }
        }
      },
      2: {
        goal: () =>
          my().amb ? `敵の渦から離れる　機関の修理 あと ${left()} %` : safe() ? `島の陰で機関を直す　あと ${left()} %` : `北の島の陰へ走る　${mile()} マイル`,
        enter(re) {
          const m = my();
          slow(2);
          m.lee = lee();
          Y.set({ big: 14, gun: { rl: 2.9 } });
          Q.must(t.say('near'));
          if (re) {
            Snd.music('whirl', 1);
            seen();
            hounds(3050, -1900);
          }
          Q.at(16, () => {
            if (!m.o1 && !m.sh) {
              m.o1 = 1;
              t.run('out');
            }
          });
        },
        step() {
          const B = K.B,
            m = my();
          if (B.done) return;
          if (m.fix > 0.8) ambush();
          if (m.fix >= 1) {
            B.done = 1;
            K.go(3);
          }
        }
      },
      3: {
        goal: () => `敵を引き離す　あと ${Math.max(0.1, (FAR - Y.dist()) / 1852).toFixed(1)} マイル`,
        enter(re) {
          K.M.kn = 1;
          my().fix = 1;
          Snd.play('ok');
          Q.must(t.say('fix'));
          if (re) {
            Snd.music('whirl', 1);
            seen();
          }
          Y.set({ v: 19, vn: 19, gap: 300, rng: 3000, big: 11, veil: 0, gun: { rl: 2.6, wild: 0.6 }, sweep: { n: 6, t: 18 } });
        },
        step() {
          const B = K.B;
          if (B.done || Y.dist() < FAR) return;
          B.done = 1;
          K.go(4);
        }
      },
      4: {
        goal: () => '',
        enter() {
          for (const e of K.E)
            if (e !== K.Y && !e.dead) {
              e.act = null;
              e.g = [];
              e.path = [[e.x * 0.3 - 4000, e.z + 5000]];
            }
          // 雨が上がり、空が少し明るくなる
          Y.clear();
          Snd.music(null, 2);
          W.calm();
          W.skyMix('gale', 'night', 0.75);
          Q.calm(t.say('end'), null, { c: ['22 時 00 分', 'トカラ列島の北'], a: K.P.h + 2.2, y: 11, d: K.P.L * (innerWidth < innerHeight ? 1.35 : 1.1) });
        },
        step() {}
      }
    }
  };
});
