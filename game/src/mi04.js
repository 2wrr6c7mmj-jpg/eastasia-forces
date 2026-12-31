// 作戦 4「徳之島沖のしんがり」：北へ走る敵 7 隻に、決まった線を越えさせない。前に出て塞ぎ、1 隻ずつ TOT で沈める
Story.add(4, (K, Q, t) => {
  const { W, fx, clamp, wrap, rnd, mix } = K,
    hyp = Math.hypot,
    my = () => K.B.my;
  // 通さない線の z と、西と東の端。フェリーが奄美の陰に入るまでの秒と、段階 2 に入る時の残り。敵の速さ（30 ノット）
  const LZ = -600,
    LX = [-1750, 1420],
    T1 = 158,
    T2 = 82,
    VR = 43;
  const live = () => my().e.filter(e => !e.dead && !e.gone && !e.out && !e.bye),
    runs = () =>
      live()
        .filter(e => e.run)
        .sort((a, b) => a.z - b.z),
    lost = () => my().e.filter(e => e.out).length;
  const gap = e => Math.max(0, e.z - LZ);

  // 線へ走る艦。gx は線を越える所
  function runner(n, x, z, gx, hp = 780) {
    const e = K.foe('okoze', x, z, { id: 'okoze', nom: 1, n, h: -Math.PI / 2, rd: 40, tr: 0.26, run: 1, gx, act: shoot, ac: rnd(7, 13) });
    e.hp = e.max = hp * DF().hp;
    e.vm = VR;
    e.v = VR * 0.95;
    e.goal = { x: gx, z: LZ - 900, site: 1 };
    my().e.push(e);
    return e;
  }
  // 走りながら、舷側から誘導弾を撃つ
  function shoot(e, dt, d) {
    e.ac -= dt;
    if (e.ac > 0 || d > 2400 || d < 320) return;
    e.ac = rnd(20, 28);
    Q.salvo(e, 3, K.P);
  }
  // 前に味方の艦がいると速さが落ち、あいた側へよける。あきさめの前では、いつも東側へよける
  function steer(e, dt) {
    let k = 1,
      gx = e.gx;
    e.bq = Math.max(0, (e.bq || 0) - dt);
    for (const a of [K.P, K.A]) {
      const d = hyp(a.x - e.x, a.z - e.z),
        w = wrap(Math.atan2(a.z - e.z, a.x - e.x) - e.h);
      if (d > 700 || Math.abs(w) > 0.85) continue;
      if (!e.bq) {
        e.bs = a === K.A ? 1 : w > 0 ? -1 : 1;
        if (a.x + e.bs * 420 > LX[1] - 60) e.bs = -1;
        e.bq = 5;
      }
      k = Math.min(k, clamp(0.3 + (d / 700) * 0.4, 0.34, 0.7));
      gx = a.x + e.bs * 430;
    }
    e.blk = k < 1;
    e.vm = VR * k * (e.hp < e.max * 0.5 ? 0.8 : 1);
    e.goal.x = gx;
    e.goal.z = Math.min(LZ - 900, e.z - 700);
  }
  function cross(e) {
    const n = lost() + 1;
    Object.assign(e, { out: 1, tru: 1, nof: 1, act: null, g: [], vm: VR, goal: { x: e.x + 700, z: -9000, site: 1 } });
    Snd.play('alarm');
    UI.alert(`阻止線突破　${n}／3`);
    if (n >= 3) return K.fail('敵 3 隻が阻止線を突破');
    // 1 隻目の知らせは「あきさめの東側」なので、位置が合う時だけ流す
    if (n > 1 || e.x > K.A.x) t.run('pass.' + (n - 1));
  }
  // あきさめは、自艦から遠い方の敵の前に出て塞ぐ
  function sirius(dt) {
    const A = K.A,
      P = K.P,
      g = my().a,
      l = runs()
        .filter(e => e.z < 2300)
        .slice(0, 2),
      e = l.length > 1 ? (Math.abs(l[0].x - P.x) > Math.abs(l[1].x - P.x) ? l[0] : l[1]) : l[0];
    my().se = l.length > 1 ? e : null;
    let x = 720,
      z = -260;
    if (e) {
      x = clamp(e.x - 40, -1100, LX[1] - 150);
      z = clamp(e.z - 560, LZ + 120, 900);
    }
    const d = hyp(x - g.x, z - g.z),
      q = hyp(P.x - g.x, P.z - g.z);
    let be = d > 90 ? Math.atan2(z - g.z, x - g.x) : 0,
      v = clamp(d * 0.09, 5, 42);
    if (q < 300) be = Math.atan2(g.z - P.z, g.x - P.x);
    g.h = wrap(g.h + clamp(wrap(Land.steer({ ...g, L: A.L, B: A.B }, be) - g.h), -0.26 * dt, 0.26 * dt));
    g.v += (v - g.v) * dt * 0.5;
    g.x += Math.cos(g.h) * g.v * dt;
    g.z += Math.sin(g.h) * g.v * dt;
    Object.assign(A, g);
  }
  // 通さない線を、海の上に描く。敵が近いと赤くなる
  function line() {
    const c = W.cam.position,
      hot = runs().some(e => gap(e) < 650),
      k = hot ? [0.5, 0.11, 0.07].map(v => v * (0.7 + 0.3 * Math.sin(K.B.t * 9))) : [0.05, 0.2, 0.32];
    for (let x = LX[0]; x < LX[1]; x += 130) if (hyp(x - c.x, LZ - c.z) < 2700) W.line(x, W.height(x, LZ) + 2.4, LZ, x + 82, W.height(x + 82, LZ) + 2.4, LZ, 2.6, ...k, 0);
  }
  // 司令駆逐艦（作戦 1 で誘導弾を撃ってきたのと同じ艦）。線へは走らず、自艦の前に出て撃ち合う。半分になると煙を張って下がる
  function hound(x, z) {
    const e = K.foe('hound', x, z, { id: 'hound', nom: 1, n: '敵司令駆逐艦', ace: 1, boss2: 1, h: -Math.PI / 2, R: 1000, tr: 0.24, val: 1200, act: duel, ac: 5, bc: 8 });
    e.hp = e.max = 1500 * DF().hp;
    e.keep = e.max * 0.45;
    e.vm = 33;
    e.v = 40;
    my().e.push(e);
    return (my().h1 = e);
  }
  function duel(e, dt, d) {
    e.ac -= dt;
    e.bc -= dt;
    const i = Q.big(e);
    if (e.ac < 0 && d < 2300) {
      const P = K.P,
        T = clamp(d / 430, 3.2, 7) * DF().rt;
      e.ac = rnd(5.5, 7.5);
      // 同じ向きに走り続けると、ねらいが合ってくる。舵を切ると外れる
      e.aim = Math.abs(wrap(P.h - (e.was ?? 9))) < 0.2 ? Math.min(4, (e.aim || 0) + 1) : Math.max(0, (e.aim || 0) - 2);
      e.was = P.h;
      if (i) K.lob(e, i, P.x + P.vx * T * e.aim * 0.26 + rnd(-30, 30), P.z + P.vz * T * e.aim * 0.26 + rnd(-30, 30), { n: 3, r: 46 - e.aim * 4, dm: 0.2 + e.aim * 0.22, ck: 0.5 });
    }
    if (e.bc < 0 && d > 350) {
      e.bc = rnd(16, 20);
      Q.salvo(e, 4, K.P);
    }
    if (e.hp <= e.keep + 1 && !e.bye) {
      Object.assign(e, {
        bye: 1,
        tru: 1,
        nof: 1,
        act: null,
        g: [],
        vm: 40,
        path: [
          [e.x + 500, e.z + 900],
          [e.x + 900, 7000]
        ]
      });
      K.SY.cloud(e, 6);
      UI.mark('敵司令駆逐艦　後退', 1);
      K.B.score += 800;
    }
  }
  // 残った敵は、南へ引き返す
  const home = () => {
    for (const e of my().e)
      if (!e.dead && !e.out && !e.bye) {
        Object.assign(e, {
          bye: 1,
          tru: 1,
          nof: 1,
          act: null,
          g: [],
          goal: null,
          vm: 40,
          path: [
            [e.x + (e.x < K.P.x ? -500 : 500), e.z + 1100],
            [e.x * 1.3, 7500]
          ]
        });
      }
    K.ms = K.ms.filter(m => m.own);
  };
  const COL = ['#1f3a5c', '#2c5a4a', '#5c2f2a', '#3b3f58'];

  return {
    sky: 'dawn',
    land: ['tokuno', 3000, 900],
    cpMax: 2,
    lone: 1,
    gl: { 1: ['敵駆逐隊の北上を阻止', '失敗条件　敵 3 隻の突破'], 2: ['後続の 3 隻を阻止', 'フェリーが島陰に入るまで'] },
    open(ph) {
      const P = K.P,
        B = K.B,
        two = ph > 1;
      K.M.quiet = two ? 0 : 1;
      W.U.uAmp.value = 0.62;
      W.U.uFog.value = 0.000075;
      Object.assign(P, { x: -380, z: -230, h: Math.PI / 2, v: 14 });
      B.my = { e: [], T: two ? T2 : T1, all: T1, a: { x: 640, z: -260, h: Math.PI / 2, v: 14 }, f: [], run: two };
      // 北へ逃げるフェリー。敵にはねらわれない
      B.my.f = [0, 1, 2, 3].map(i =>
        K.friend(merc('f:ferry', COL[i]), -120 + i * 175 + (two ? 1500 : 0), -1130 + i * 165 - (two ? 2500 : 0), {
          n: `フェリー ${i + 1} 番船`,
          neu: 1,
          h: -1.25,
          v: 26,
          vm: 26,
          hp: 9999,
          max: 9999,
          path: [
            [1700, -5200],
            [3500, -9000]
          ]
        })
      );
    },
    CINE: {
      // 逃げるフェリーの前から、反対へ向かう 2 隻を見る
      flee(u) {
        const f = my().f[0],
          P = K.P,
          c = (my().c1 ||= [f.x - 50, f.z - 385]);
        Q.eye(c[0] - 30 + u * 24, 12 + u * 4, c[1], mix(f.x, P.x, 0.16), 14, mix(f.z, P.z, 0.5));
      },
      // 全速で来る敵の横を、低い所から見る
      pack(u) {
        const e = my().e[0],
          c = (my().c0 ||= [e.x - 120, e.z - VR * 3.7]);
        Q.eye(c[0], 7, c[1], e.x + 10, 12, e.z - 30);
      },
      hound(u, C) {
        const e = my().h1,
          k = Math.min(1, C.t / 13),
          a = e.h - 0.62 + k * 0.42,
          p = VW() < VH(),
          D = p ? 205 : 140,
          f = p ? 26 : 10,
          c = Math.cos(e.h) * f,
          s = Math.sin(e.h) * f;
        Q.eye(e.x + c + Math.cos(a) * D, 7 + k * 6, e.z + s + Math.sin(a) * D, e.x + c, 17, e.z + s);
      }
    },
    cineEnd(k) {
      if (k === 'flee') K.cine('pack', 4.6);
      else if (k === 'pack') {
        K.cine('in', 3.8);
        Snd.music('fight', 1);
      }
    },
    tick(dt) {
      const B = K.B,
        g = B.my;
      sirius(dt);
      if (B.ph < 3) line();
      if (Math.random() < dt * 3) {
        const x = 2600 + rnd(-300, 300);
        fx.puff(x, 60, -5200 + rnd(-200, 200), W.C.dark, 60, 16, 14);
      }
      for (const e of g.e)
        if (!e.dead && !e.gone) {
          if (e.out && e.z < -4600) e.gone = 1;
          if (B.cine || B.over || e.out || e.bye) continue;
          if (e.run) {
            steer(e, dt);
            if (e.z < LZ) cross(e);
          }
        }
      if (B.cine || B.over || B.ph > 2) return;
      g.T -= dt;
      if (g.T < g.all / 2 && !g.hf && (B.ph === 1 || g.bs > 1)) {
        g.hf = 1;
        t.run('half', null, 1);
      }
    },
    // 線にいちばん近い敵の前へ出る。1 隻はあきさめに任せる
    ap() {
      const P = K.P,
        l = runs(),
        e = l.find(e => e !== my().se) || l[0];
      if (!e) return [-100, 300, { thr: 0.5 }];
      const x = e.x + e.vx * 2,
        z = clamp(e.z - 460, LZ + 150, 1400),
        d = hyp(x - P.x, z - P.z);
      return [x, z, { thr: d < 160 ? 0.25 : 1 }];
    },
    // ねらっている敵には、名前の代わりに線までの距離を出す
    tag: e => (e.run && !e.dead ? (e.blk ? `${e.n}　阻止中` : `${e.n}　阻止線まで ${(gap(e) / 1852).toFixed(1)} NM`) : null),
    marks: () => [
      ...runs()
        .filter(e => e !== K.B.lock)
        .slice(0, 2)
        .map((e, i) => ({
          x: e.x,
          z: e.z,
          y: 40,
          n: e.blk ? '阻止中' : `阻止線まで ${(gap(e) / 1852).toFixed(1)} NM`,
          c: e.blk ? '#9fd4e6' : gap(e) < 800 ? '#ff7a66' : '#dcb566',
          ar: !i
        })),
      ...(K.B.lock ? [] : [{ x: 0, z: LZ, y: 14, n: '阻止線', c: '#9fd4e6', a: 0.6 }])
    ],
    bar: () => [1 - clamp(my().T / my().all, 0, 1), `　突破 ${lost()}／3`, 1],
    rad(g) {
      g.strokeStyle = runs().some(e => gap(e) < 650) ? '#ff6a5a' : '#9fd4e6';
      g.lineWidth = 60;
      g.beginPath();
      g.moveTo(LX[0], LZ);
      g.lineTo(LX[1], LZ);
      g.stroke();
    },
    PH: {
      1: {
        goal: () => `敵駆逐隊の北上を阻止　フェリーが島陰に入るまで ${Math.max(0, Math.ceil(my().T))} 秒`,
        enter() {
          const g = my();
          Snd.music('strait');
          runner('コルダ級フリゲート', 900, 3000, 980);
          runner('コルダ級フリゲート', 60, 3120, -120);
          runner('コルダ級フリゲート', -950, 3750, -820);
          runner('コルダ級フリゲート', 480, 3900, 420);
          K.cine('flee', 4);
          Q.at(1, () => t.run('go', { tb: K.tb(g.e[0].x, g.e[0].z) }, 1));
          Q.at(21, () =>
            t.talk('tot', () => {
              K.M.quiet = 0;
              Snd.play('ok');
              UI.tip('敵の前方を塞ぐと、敵は減速する。減速した艦に TOT を使用');
            })
          );
        },
        step() {
          const B = K.B;
          if (B.done || B.cine || B.ST || K.M.quiet) return;
          if (!live().length || my().T < T2) {
            B.done = 1;
            Q.at(live().length ? 0.1 : 3, () => K.go(2));
          }
        }
      },
      2: {
        goal: () => `後続の 3 隻を阻止　フェリーが島陰に入るまで ${Math.max(0, Math.ceil(my().T))} 秒`,
        enter(re) {
          const B = K.B,
            g = my();
          K.M.quiet = 0;
          B.co = Math.max(B.co || 0, 1);
          if (!re) {
            K.rest(0.12, 20);
            g.T = Math.min(g.T, T2 + 4);
          }
          const x = clamp(K.P.x, -700, 300);
          runner('コルダ級フリゲート', x - 420, 2900, -900, 840);
          runner('コルダ級フリゲート', x + 620, 2900, 860, 840);
          hound(x + 80, 2750);
          // 後続の 3 隻を望遠で写し、司令駆逐艦と分かるまで
          K.cine('hound', 1e9, { hold: 1 });
          Snd.music('duel', 1);
          K.after(0.15, () => {
            if (K.B !== B || !B.cine) return;
            B.cine.talk = 1;
            UI.card('連邦海軍第 3 駆逐隊', '敵司令駆逐艦');
            K.after(3.6, () => UI.card(null));
            t.talk('two', () => {
              if (K.B === B && B.cine && B.cine.k === 'hound') {
                B.cine = null;
                UI.card(null);
              }
            });
          });
        },
        step(dt) {
          const B = K.B,
            g = my();
          if (B.done || B.cine) return;
          g.op = (g.op || 0) + dt;
          if (g.op > 5 && !g.bs && !B.ST) {
            g.bs = 1;
            t.talk('boss', () => {
              g.bs = 2;
            });
          }
          if (!live().length && g.T > 5) g.T = 5;
          if (g.T > 0 || B.ST) return;
          B.done = B.fin = 1;
          home();
          UI.mark('フェリー　島陰に到着', 1);
          Snd.play('ok');
          Snd.music(null, 3);
          Q.at(4.5, () => K.go(3));
        }
      },
      3: {
        goal: () => '',
        enter() {
          // 退く敵の最後の斉射が、艦橋の右舷と CIC の後部に当たる。艦長を失い、当直士官が指揮を継ぐ
          const B = K.B, P = K.P; B.tEnd ||= B.t; K.sh = []; K.ms = []; K.tp = []; K.rings = []; K.I.thr = K.I.thrS = .5; K.cine('orb', 1e9, { hold: 1, talk: 1, a0: P.h + 2.7, d: P.L * 1.5, y: 18 });
          K.after(.8, () => t.talk('fall', () => Q.struck(t.say('hitcap'), () => { UI.fade(1); K.after(1.2, () => { if (K.B !== B) return; UI.fade(0); Q.calm(t.say('end'), null, { c: ['0840', '徳之島北西'], a: 2.9, d: 300, y: 18 }); }); }, { n: 2, a: 1.1, at: [[.16, .3, 17], [.02, .1, 14]] })));
        },
        step() {}
      }
    }
  };
});
