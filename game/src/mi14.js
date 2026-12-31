// 作戦 14「氷山空母ユミル」：季節はずれの氷山の間から、滑走路を載せた氷山が現れる → 塔 4 本を壊しても溶けない → 水面の近くの穴を、攻撃機ガネットと交代で撃つ → 氷が割れる
// 薄曇りの、寒い朝の空。日の光が弱く、海が光りすぎない
W.SKY.ice ||= { ...W.SKY.cold, sunC: [1.35, 1.3, 1.26], zen: [0.085, 0.15, 0.25], hor: [0.34, 0.42, 0.49], haz: [0.55, 0.6, 0.63], cov: 0.7, dark: 0.2 };
Story.add(14, (K, Q, t) => {
  const { W, fx, clamp, rnd, wrap } = K,
    hyp = Math.hypot,
    Y = BsYmir(K, Q),
    my = () => K.B.my;
  // 穴が開いている秒と、次が開くまでの秒。ガネットを待たせる最長の秒
  const OPEN = 5.8,
    GAP = 3.4,
    WAIT = 32,
    AIR = 30;
  // 氷山 [x, z, 半径]。始めは間を抜け、ユミルの前は広く空ける
  const ICE = [
    [620, 330, 90],
    [560, -640, 120],
    [1330, -1220, 105],
    [1420, 760, 150],
    [2500, 1050, 170],
    [2800, -1450, 190],
    [3300, 420, 120],
    [3000, -2000, 210],
    [900, 1350, 180],
    [4700, -1900, 220],
    [5000, 300, 200],
    [-300, -700, 130],
    [3500, 1400, 160],
    [1750, -1850, 140]
  ];
  const far = (a, b = K.P) => hyp(a.x - b.x, a.z - b.z),
    vents = () => (Y.e ? Y.e.drn.filter(q => q.hp > 0) : []);

  // ───────── 攻撃機ガネット 4 機。自艦の近くを回って待ち、敵機が減ると突入して、開いた穴へ誘導弾を 2 本ずつ放つ
  function flight() {
    const e = Y.e,
      P = K.P,
      a = Math.atan2(P.z - e.z, P.x - e.x),
      m = my();
    m.g = { st: 0, t: 0, a, c: { x: e.x + Math.cos(a) * 1500, z: e.z + Math.sin(a) * 1500 } };
    m.g.l = [0, 1, 2, 3].map(i => ({
      i,
      k: 'j',
      x: m.g.c.x + Math.cos(a) * 2600 + i * 60,
      z: m.g.c.z + Math.sin(a) * 2600 - i * 60,
      y: 150 + i * 14,
      h: a + Math.PI,
      bk: 0,
      hp: 100,
      dead: 0,
      vx: 0,
      vz: 0
    }));
    Snd.at('jet', P.x, P.z, 1.3);
    // 迎え撃つ敵の無人機。自艦ではなく、ガネットへ向かう
    m.dr = [];
    for (let i = 0; i < 12; i++)
      K.after(1 + (i % 6) * 0.5 + (i > 5 ? 11 : 0), () => {
        if (!Y.e || Y.e.dying || K.B.over) return;
        const [x, , z] = K.loc(Y.e, 380, 0, 0),
          u = K.uav(x + rnd(-40, 40), z + rnd(-40, 40), 34, m.g.l[i % 4], { cd: 1e9, hp: 84, max: 84, v: 155 });
        u.h = Y.e.h;
        u.gn = 1;
        m.dr.push(u);
        fx.muzzle(x, 28, z, Math.cos(u.h), Math.sin(u.h), 1);
        Snd.at('msl', x, z, 0.7);
      });
  }
  const drones = () => (my().dr || []).filter(u => !u.dead && !u.gone),
    flying = () => (my().g ? my().g.l.filter(p => !p.dead) : []);
  function gannets(dt) {
    const m = my(),
      g = m.g;
    if (!g || g.st > 3) return;
    g.t += dt;
    const e = Y.e,
      q = g.q,
      V = g.st ? 205 : 150;
    for (const p of g.l) {
      if (p.off) continue;
      let w;
      if (p.dead) {
        w = p.h + 0.3;
        p.y += dt * 4;
        if (Math.random() < dt * 20) fx.puff(p.x, p.y, p.z, W.C.dark, 6, 3, 2);
      } else if (g.st === 0) {
        const a = Math.atan2(p.z - g.c.z, p.x - g.c.x),
          D = hyp(p.x - g.c.x, p.z - g.c.z),
          R = 560 + p.i * 45;
        w = a + Math.PI / 2 + clamp((D - R) / 260, -1.2, 1.45);
      } else if (g.st === 1) {
        const s = (p.i - 1.5) * 62,
          a = Math.atan2(q.z - p.z, q.x - p.x);
        w = Math.atan2(q.z + Math.cos(a) * s - p.z, q.x - Math.sin(a) * s - p.x);
      } else w = g.w + (p.i < 2 ? -1 : 1) * 1.5;
      const d = clamp(wrap(w - p.h), -0.75 * dt, 0.75 * dt);
      p.h += d;
      p.bk += (clamp((d / dt) * 1.5, -1.1, 1.1) - p.bk) * dt * 3;
      p.y += ((g.st === 1 ? 62 : g.st === 2 ? 240 : 150) + p.i * 12 - p.y) * dt * 0.6;
      p.vx = Math.cos(p.h) * V;
      p.vz = Math.sin(p.h) * V;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      W.prop('ps', p.x, p.y, p.z, Math.cos(p.h), g.st === 1 ? -0.04 : 0, Math.sin(p.h), 1.9, p.bk);
      W.line(p.x - Math.cos(p.h) * 23, p.y, p.z - Math.sin(p.h) * 23, p.x - Math.cos(p.h) * 14, p.y, p.z - Math.sin(p.h) * 14, 1.1, 0.9, 0.42, 0.14);
    }
    // 無人機に追い付かれた機は傷つき、離れていく。隊長機は残る
    for (const u of drones()) {
      const p = u.goal && !u.goal.dead ? u.goal : (u.goal = flying()[0]);
      if (!p || g.st > 1) continue;
      const d = hyp(u.x - p.x, u.z - p.z);
      if (d > 560 || K.B.cine) continue;
      p.hp -= dt * 10 * DF().dm;
      if (Math.random() < dt * 16) W.line(u.x, u.alt, u.z, p.x + rnd(-14, 14), p.y + rnd(-6, 6), p.z + rnd(-14, 14), 0.5, 1, 0.5, 0.2);
      if (p.hp <= 0 && p.i) {
        p.dead = 1;
        fx.boom(p.x, p.y, p.z, 0.8);
        UI.alert('ガネット 1 機、離脱');
      }
    }
    if (g.st === 0 && g.t > 7 && ((m.dr.length > 11 && drones().length < 2) || g.t > WAIT)) {
      g.st = 1;
      g.q = vents().sort((a, b) => far(a, g.c) - far(b, g.c))[0];
      g.go = 0;
      if (!g.q) return (g.st = 4);
      Snd.at('jet', K.P.x, K.P.z, 1.2);
    }
    if (g.st === 1) {
      const p = flying()[0];
      if (!p || !e || e.dying) return (g.st = 4);
      if (far(p, g.q) < 1500 && !g.go) {
        g.go = 1;
        Y.open(e.drn.indexOf(g.q), 9.5);
      }
      if (far(p, g.q) < 1080) {
        g.st = 2;
        g.w = p.h;
        g.t2 = g.t;
        for (const p of flying())
          for (const k of [0, 1])
            K.after(p.i * 0.12 + k * 0.35, () => {
              if (K.B.over || !Y.e) return;
              K.missile({
                x: p.x,
                y: p.y - 4,
                z: p.z,
                dx: Math.cos(p.h),
                dy: 0,
                dz: Math.sin(p.h),
                up: 0.3,
                v: 262,
                dmg: 132,
                sz: 1.7,
                tg: g.q,
                own: 1,
                ally: 1,
                sk: 1,
                pop: 0
              });
              Snd.at('asm', p.x, p.z, 0.8);
            });
      }
    }
    if (g.st === 2 && g.t - g.t2 > 8.5 && !g.end) {
      g.end = 1;
      K.B.stk = 0;
      m.st = 3;
      Y.set({ tot: 1 });
      Q.must(t.say('mine'));
      m.nx = 2.5;
    }
    if (g.st === 2 && g.t - g.t2 > 22) g.st = 4;
  }

  // ───────── 自分の番：穴が 1 つずつ開く
  function turn(dt) {
    const m = my(),
      l = vents();
    if (m.st !== 3 || !l.length || (m.nx -= dt) > 0) return;
    const q = l[(m.no = (m.no || 0) + 1) % l.length];
    Y.open(Y.e.drn.indexOf(q), OPEN);
    m.nx = OPEN + GAP;
  }
  function boss(o) {
    Y.spawn({
      x: 2200,
      z: -640,
      h: 1.75,
      hid: 1,
      auto: 0,
      find: 0,
      hp: { twr: 900, drn: 1800 },
      gun: { t: [4.4, 4], r: 52, dm: 0.75 },
      wing: { t: [14, 15], n: 4, max: 5 },
      msl: { t: [24, 24], n: [8, 8] },
      side: 0.8,
      ...o,
      on: {
        half: () => {
          const m = my();
          m.st = 1;
          Q.at(1.5, () => Q.must(t.say('fake')));
          Q.at(13, () => K.go(2));
        },
        broke: (q, n) => {
          if (q.dr && n === 1) Q.must(t.say('half'));
        },
        dead: () => {
          K.B.tEnd ||= K.B.t;
          K.B.stk = 0;
          Q.hush();
        },
        sunk: () => K.go(3)
      }
    });
  }
  // 降りる場所をなくした敵機が、割れた氷の手前の海へ、1 機ずつ降りていく。n 番目は、場面が始まって 3 + 2.1n 秒で着水する
  function ditch(dt) {
    const m = my(),
      e = Y.e;
    if (!e) return;
    m.ft = (m.ft || 0) + dt;
    if (!m.fall)
      m.fall = Array.from({ length: 9 }, (_, n) => {
        const u = [0.62, 0.4, 0.75, 0.5, 0.3, 0.68, 0.44, 0.8, 0.56][n],
          [x, , z] = K.loc(e, 330 * (1 - u) + 40, 0, 520 * (e.cs || 1) * (1 - u)),
          d = n % 3 === 1 ? 1 : -1,
          a = e.h + d * 0.25 + (d < 0 ? Math.PI : 0) + rnd(-0.15, 0.15);
        return { x, z, h: a, T: 3 + n * 2.1, v: 72, s: 0, n };
      });
    for (const p of m.fall) {
      const w = m.ft - p.T,
        c = Math.cos(p.h),
        s = Math.sin(p.h);
      if (w > 0) {
        if (!p.on) {
          p.on = 1;
          fx.splash(p.x, p.z, 3.6);
          Snd.at('column', p.x, p.z, 0.5);
        }
        p.v *= Math.exp(-dt * 1.3);
        p.s += p.v * dt;
        if (p.v > 5 && Math.random() < dt * 30) fx.spray(p.x + c * p.s, 1, p.z + s * p.s, rnd(-9, 9), rnd(3, 9), rnd(-9, 9), 1.8);
      }
      const u = w > 0 ? p.s : w * p.v,
        x = p.x + c * u,
        z = p.z + s * u,
        y = w > 0 ? W.height(x, z) + 0.3 : 1 - w * 8.5;
      if (u > -900) W.prop('pe', x, y, z, c, w > 0 ? 0.02 : -0.05, s, 1.9, w > 0 ? 0.07 * Math.sin(m.ft + p.n) : Math.sin(p.n + m.ft) * 0.12);
    }
  }

  return {
    ...Y.tab,
    sky: 'ice',
    cpMax: 2,
    mob: { s: 'm', f: 4, e: 5, n: 14, t: AIR },
    gl: { 2: ['水面の近くの穴を撃つ', '湯気が出ている間だけ、扉が開く'] },
    open(ph) {
      const P = K.P,
        B = K.B;
      B.my = { st: 0 };
      B.stk = 1;
      K.M.mob.t = AIR;
      K.M.nosup = 0;
      Y.bergs(ICE);
      K.put(P, { x: ph > 1 ? 1150 : 200, z: ph > 1 ? 350 : -20, h: ph > 1 ? -0.6 : 0, v: 17 });
      boss(ph > 1 ? { from: 'drain', hid: 1 } : {});
    },
    CINE: {
      ...Y.tab.CINE,
      // 氷山のわきから、近づいてくる自艦を見る。その後、自艦の後ろから、行く手の氷山を見る
      ice(u) {
        const P = K.P,
          w = innerWidth < innerHeight ? 1 : 0.8;
        if (u < 0.5) {
          const k = u / 0.5;
          Q.eye(560 + k * 14, 8 + k * 5, 150 - k * 26, P.x + 60, 24, P.z + 30);
        } else {
          const k = (u - 0.5) / 0.5;
          Q.eye(P.x - (260 - k * 30) * w, 40 + k * 8, P.z + 52 - k * 10, P.x + 500, 22, P.z - 30);
        }
      }
    },
    marks() {
      const m = my(),
        l = [...Y.marks()],
        g = m.g;
      if (K.B.over || K.B.ph > 2) return l;
      if (g && g.st < 2)
        for (const p of g.l)
          if (!p.dead)
            l.push({
              x: p.x,
              z: p.z,
              y: p.y + 12,
              n: p.i ? '' : 'ガネット',
              v: clamp(p.hp / 100, 0, 1),
              c: '#7fd0ff',
              ...(p.i ? {} : { ar: 1, t: 'ガネット' })
            });
      return l;
    },
    radar(g, M) {
      const q = my().g;
      if (q && q.st < 3)
        for (const p of q.l)
          if (!p.dead) {
            const [x, y] = M(p.x, p.z);
            g.fillStyle = '#7fd0ff';
            g.beginPath();
            g.moveTo(x, y - 6);
            g.lineTo(x + 5, y + 4);
            g.lineTo(x - 5, y + 4);
            g.fill();
          }
    },
    bar: () => {
      const e = Y.e;
      if (!e || e.hid || e.dying) return null;
      const l = e.ymir.stage === 'tower' ? e.twr : e.drn;
      return [1 - l.reduce((n, q) => n + Math.max(0, q.hp), 0) / l.reduce((n, q) => n + q.max, 0), '', 1];
    },
    tick(dt) {
      Y.step(dt);
      const m = my(),
        B = K.B;
      if (!m) return;
      if (B.ph === 3) ditch(dt);
      if (B.over) return;
      // ユミルのまわりは、海の上に冷気の霧が出る
      const D = Y.dist(),
        f = 0.00013 + 0.0003 * clamp(1.3 - D / 1700, 0, 1);
      W.U.uFog.value += (f - W.U.uFog.value) * dt * 0.4;
      // 時間がかかると、攻撃が激しくなる
      if (m.hot !== B.ph && Y.e && !Y.e.hid && B.pt > 125) {
        m.hot = B.ph;
        Y.set({ gun: { t: [3.4, 3.2], dm: 1 }, msl: { t: [15, 15], n: [11, 11] }, side: 1.8 });
      }
      gannets(dt);
      if (!B.cine) turn(dt);
    },
    PH: {
      1: {
        goal: () => {
          const e = Y.e;
          if (!e || e.hid) return '氷山の間を東へ進む';
          const n = e.twr.filter(q => q.hp > 0).length;
          return n ? `甲板の塔を壊す　残り ${n}` : '溶けない理由を探す';
        },
        enter() {
          Snd.music('low');
          K.cine('ice', 7);
          t.run('go', 0, 1);
          Q.at(12, () => {
            Snd.music('fight', 2);
            Q.must(t.say('near'));
            Y.reveal({ t: 10 });
            Q.at(12.5, () => {
              Q.must(t.say('tower'));
              UI.goal('甲板の塔を壊す', '湯気の出ている塔が 4 本ある');
            });
          });
        },
        step() {}
      },
      2: {
        goal: () => {
          const m = my(),
            e = Y.e,
            g = m.g;
          if (!e || e.dying) return '';
          const o = e.drn.find(q => q.hp > 0 && q.open > 0);
          if (g && g.st === 0) return `ガネットを守る　敵機 残り ${drones().length}`;
          if (m.st < 3) return g ? 'ガネットが穴を撃つ' : '船体の横の湯気を見る';
          return `湯気の出た穴を撃つ　残り ${vents().length}　${o ? `閉じるまで ${Math.ceil(o.open)} 秒` : `次が開くまで ${Math.max(0, Math.ceil(m.nx))} 秒`}`;
        },
        enter(re) {
          const m = my();
          m.st = 2;
          Y.set({ tot: 0, side: 0.8, gun: { t: [4.4, 4], dm: 0.75 }, msl: { t: [24, 24], n: [8, 8] } });
          Snd.music('last', 1.5);
          if (re) {
            Y.wake();
            K.B.stk = 1;
          }
          // 3 つの穴が一度に湯気を出す。その後、ガネットが来る
          for (const i of [0, 1, 2]) Q.at(0.6 + i * 0.7, () => Y.open(i, 7));
          Q.must(t.say('vent'));
          Q.at(4.5, () => Y.find());
          Q.at(9.5, () => {
            Q.must(t.say('jet'));
            flight();
          });
        },
        step() {}
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B;
          B.tEnd ||= B.t;
          UI.cut();
          K.sh = [];
          K.ms = [];
          K.tp = [];
          K.rings = [];
          K.I.thr = K.I.thrS = 0.2;
          for (const e of K.E) if (e.k === 'a') e.gone = 1;
          // 割れた船体を隠す氷山は、絵が切り替わる時に消す
          for (const m of W.isl) if (far(m.userData, Y.e) < 950) m.visible = false;
          K.cine('ymirCalm', 1e9, { hold: 1 });
          Snd.music('done', 0.8);
          UI.card('08 時 40 分', '足摺岬の南');
          K.after(3.6, () => UI.card(null));
          K.after(3.2, () =>
            K.talk(t.say('end'), () =>
              K.after(1.2, () => {
                if (K.B === B && !B.over) K.win(0);
              })
            )
          );
        },
        step() {}
      }
    }
  };
});
