// 連邦の爆撃機と、鹿児島へ向かう輸送機の形（作戦 7）。+x が前、単位は m。はじめて使う時に作る
const Avia = (() => {
  const G = {},
    S = {
      // 4 発の爆撃機：角ばった胴、翼の下に発動機、尾翼は 2 枚
      bom(b) {
        b.skin(
          [
            [-19, 0.5, 3.2, 4],
            [-14, 1.5, 1.9, 4.6],
            [-4, 1.9, 1.2, 5],
            [9, 1.9, 1.2, 5],
            [15, 1.5, 1.5, 4.4],
            [19, 0.8, 2, 3.4],
            [21, 0.2, 2.4, 2.8]
          ].map(([x, w, y0, y1]) => [
            [x, y0, -w * 0.7],
            [x, (y0 + y1) / 2, -w],
            [x, y1, -w * 0.6],
            [x, y1, w * 0.6],
            [x, (y0 + y1) / 2, w],
            [x, y0, w * 0.7]
          ]),
          1
        );
        b.fr(13.6, 17.4, -1, 1, 3.9, 14, 16.4, -0.7, 0.7, 5.1, 3);
        b.box(-6, 6, 1.02, 1.24, -1.2, 1.2, 7);
        for (const z of [-1, 1]) {
          b.skin(
            [
              [1.2, 7.4, -5.6, 1.1, 3.8],
              [12, 1.8, -6.4, 0.7, 4.1],
              [24, -5.4, -9, 0.25, 4.6]
            ].map(([w, f, a, t, y]) => [
              [f, y, z * w],
              [f * 0.4 + a * 0.6, y + t, z * w],
              [a, y, z * w],
              [f * 0.4 + a * 0.6, y - 0.3, z * w]
            ]),
            1
          );
          for (const [w, x] of [
            [7, 2.2],
            [13.6, -1.6]
          ]) {
            b.at(x, 2.7, z * w, {}, b => {
              b.latx(
                [
                  [0.6, -4.4],
                  [1.05, -3],
                  [1.2, 0],
                  [1.15, 2.4],
                  [0.95, 3.3]
                ],
                2,
                0,
                0,
                12
              );
              b.latx(
                [
                  [0.86, 3.2],
                  [0.1, 3.5]
                ],
                7,
                0,
                0,
                12
              );
              b.box(-2, 1.6, 1, 2, -0.18, 0.18, 1);
            });
          }
          b.skin(
            [
              [1.2, -13, -18, 4],
              [8.6, -16, -19.4, 4.6]
            ].map(([w, f, a, y]) => [
              [f, y, z * w],
              [(f + a) / 2, y + 0.4, z * w],
              [a, y, z * w],
              [(f + a) / 2, y - 0.2, z * w]
            ]),
            1
          );
          b.at(0, 0, z * 8.4, {}, b =>
            b.prism(
              [
                [-19.8, 3.4],
                [-15, 3.6],
                [-17.6, 9.2],
                [-20.4, 9.2]
              ],
              0.24,
              2
            )
          );
          b.box(-14.8, -13.4, 3, 3.7, z * 1.5 - 0.1, z * 1.5 + 0.1, 10);
        }
      },
      // 双発の輸送機：太い胴、高い翼、T の字の尾翼
      tra(b) {
        b.latx(
          [
            [0.2, -21.4],
            [0.9, -18.5],
            [1.8, -13],
            [2.5, -7],
            [2.65, 0],
            [2.65, 9],
            [2.4, 14],
            [1.7, 18],
            [0.8, 20.6],
            [0.1, 21.6]
          ],
          1,
          3,
          0,
          18
        );
        b.fr(16, 19.4, -1.35, 1.35, 3.7, 16, 18.4, -1, 1, 5.05, 3);
        for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.box(-3 + i * 2.6, -2.4 + i * 2.6, 3.6, 4.2, s * 2.56 - 0.06, s * 2.56 + 0.06, 3);
        for (const z of [-1, 1]) {
          b.skin(
            [
              [0, 7, -4.6, 1.3, 5.2],
              [12, 3.6, -3.6, 0.8, 5.1],
              [23, -0.4, -3.9, 0.25, 4.6]
            ].map(([w, f, a, t, y]) => [
              [f, y, z * w],
              [f * 0.4 + a * 0.6, y + t, z * w],
              [a, y, z * w],
              [f * 0.4 + a * 0.6, y - 0.3, z * w]
            ]),
            1
          );
          b.at(4.4, 3.6, z * 7.4, {}, b => {
            b.latx(
              [
                [0.6, -4],
                [1.2, -2],
                [1.45, 1],
                [1.4, 2.8],
                [1.15, 3.6]
              ],
              2,
              0,
              0,
              14
            );
            b.latx(
              [
                [1.05, 3.5],
                [0.1, 3.8]
              ],
              7,
              0,
              0,
              14
            );
            b.box(-2.4, 1.4, 1.2, 2, -0.2, 0.2, 1);
          });
          b.skin(
            [
              [0, -17.4, -22.6, 12.4],
              [8.4, -20, -23, 12.7]
            ].map(([w, f, a, y]) => [
              [f, y, z * w],
              [(f + a) / 2, y + 0.4, z * w],
              [a, y, z * w],
              [(f + a) / 2, y - 0.2, z * w]
            ]),
            1
          );
          b.fr(-7, 6, z * 2.2 - 0.7, z * 2.2 + 0.7, 0.5, -6, 5, z * 2.3 - 0.6, z * 2.3 + 0.6, 2.4, 1);
        }
        b.prism(
          [
            [-21, 4.6],
            [-13.6, 5],
            [-18.2, 12.6],
            [-22.4, 12.6]
          ],
          0.36,
          1
        );
      }
    };
  const geo = k => (G[k] ||= W.weld(Parts.build(S[k])));
  // 向きと傾きを付けて置ける、1 機分の物
  function mesh(k, col, s) {
    const m = new THREE.Mesh(geo(k), W.shipMat({ pat: 0, col }, W.rnd(0, 50))),
      g = new THREE.Group();
    m.scale.setScalar(0.01 * s);
    m.position.y = -3 * s;
    g.add(m);
    g.rotation.order = 'YZX';
    return {
      g,
      m,
      set(x, y, z, h, p = 0, r = 0) {
        g.position.set(x, y, z);
        g.rotation.set(r, -h, p);
      }
    };
  }
  return { mesh };
})();

// 作戦 7「ドックの空襲」：修理中の艦は動けない。ドックの中から砲と誘導弾で空を守り、修理が終わるまで扉を持たせる
Story.add(7, (K, Q, t) => {
  const { W, T, fx, clamp, rnd, mix, wrap } = K,
    hyp = Math.hypot,
    my = () => K.B.my;
  // 敵がねらうドックの扉。修理が終わるまでの秒と、段階 2 に入る時の残り
  const DOOR = { x: 122, y: 5, z: 0, vx: 0, vz: 0, site: 1 },
    T1 = 142,
    T2 = 78,
    AA = [
      [-190, -430],
      [-150, 470]
    ];
  const air = () => K.E.filter(e => e.k === 'a' && !e.dead && !e.gone),
    bombers = () => air().filter(e => e.bmb);

  // ───────── 場所：ドック、岸壁、街
  function site() {
    const P = K.P,
      L = Land.on,
      I = W.dock({ L: P.L, B: P.B, T: P.s.H.T }),
      X = I.a + 2,
      sm = v => v * v * (3 - 2 * v);
    // 港のまわりの丘を平らにする。陸の表は写しを書き換えるので、ほかの作戦には残らない
    const flat = (x, z) => sm(clamp(hyp(Math.max(0, -x - 1000, x - 500), Math.max(0, Math.abs(z) - 1300)) / 900, 0, 1)),
      H = (L.H = L.H.slice()),
      D = (L.S = L.S.slice()),
      N = L.n;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const x = (i + 0.5) * L.px - L.half + L.x,
          z = (j + 0.5) * L.px - L.half + L.z,
          k = j * N + i;
        H[k] = mix(Math.min(H[k], 1), H[k], flat(x, z));
        if (Math.abs(z) < 3400 && x < X) D[k] = Math.max(D[k], X - x);
      }
    // 渠のまわりでは陸の面を深く下げ、コンクリートの床まで見えるようにする
    Land.mold((x, z, y) => (x > -700 && x < X + 300 && Math.abs(z) < 300 ? -60 : y > 1 ? mix(1, y, flat(x, z)) : y));
    // 倉庫、建物、油のタンク。艦の真後ろは空けておく
    let s = 4711;
    const r = (a, b) => ((s = (s * 16807) % 2147483647), a + (s / 2147483647) * (b - a)),
      S = 4;
    const m = Q.put(
      new T.Mesh(
        W.weld(
          Parts.build(b => {
            const box = (x, z, w, d, h, k) => b.box((x - w) / S, (x + w) / S, 2.4 / S, (2.6 + h) / S, (z - d) / S, (z + d) / S, k);
            for (let i = 0; i < 14; i++)
              for (const q of [-1, 1]) {
                const z = q * (330 + i * 62),
                  h = r(9, 16);
                box(62 - r(0, 12), z, 34, 24, h, [15, 24, 31, 27][i % 4]);
                b.box(28 / S, 96 / S, (2.6 + h) / S, (4.2 + h) / S, (z - 3) / S, (z + 3) / S, 24);
              }
            for (let i = 0; i < 130; i++) {
              const z = r(-1200, 1200),
                x = r(-1150, -90);
              if (hyp(x, z) < 350) continue;
              const big = r(0, 1) < 0.2;
              box(x, z, big ? r(9, 14) : r(8, 17), big ? r(9, 16) : r(8, 20), big ? r(26, 58) : r(6, 17), [15, 24, 24, 31, 15][i % 5]);
            }
            for (let i = 0; i < 8; i++) {
              const x = -70 - (i % 2) * 62,
                z = 340 + i * 33;
              b.drum(x / S, z / S, 2.4 / S, 17 / S, 14 / S, 14 / S, 15, 18);
            }
          })
        ),
        W.shipMat({ pat: 9, col: '#8d9693' }, 7)
      )
    );
    m.scale.setScalar(0.01 * S);
    m.castShadow = false;
    m.receiveShadow = true;
    // 修理の足場。終わりが近づくと外れる。小さい艦が隠れないように、長さと高さを艦に合わせる
    const n = clamp(Math.round((P.L * 0.38) / 13), 1, 5),
      F = P.s.H.F + 4.5,
      sc = Q.put(
      new T.Mesh(
        W.weld(
          Parts.build(b => {
            for (const q of [-1, 1])
              for (let i = -n; i < n; i++) {
                const x = i * 13,
                  w = q * (P.B * 0.5 + 3.4),
                  L = [2, 6, 10, 14].filter(y => y < F),
                  t = L[L.length - 1];
                for (const d of [0, 3]) b.bar([x, -6, w + q * d], [x, t + 1, w + q * d], 0.16, 11);
                for (const y of L) {
                  b.bar([x, y, w], [x + 13, y, w], 0.1, 11);
                  b.box(x, x + 13, y - 0.1, y, Math.min(w, w + q * 3), Math.max(w, w + q * 3), 14);
                }
                b.bar([x, 2, w + q * 3], [x + 13, t, w + q * 3], 0.09, 11);
              }
          })
        ),
        W.shipMat({ pat: 9, col: '#a9a18c' }, 3)
      )
    );
    sc.scale.setScalar(0.01);
    my().sc = sc;
    my().own = [m, sc];
    my().I = I;
    // 渠の中の艦は、波でも砲の反動でも揺れない
    const pl = P.s.place;
    P.s.place = (x, z, h, v, ro, dt, st) => {
      pl(0, 0, 0, 0, 0, dt, st);
      P.s.tilt.position.y = 0;
      P.s.tilt.rotation.set(0, 0, 0);
      if (P.s.wake) P.s.wake.m.visible = P.s.skirt.visible = false;
    };
    return I;
  }

  // ───────── 敵機と爆弾
  // a は来る向き。扉をねらう機と、艦をねらう機を混ぜる
  function wing(n, a, D = 2700, door = 0.5) {
    for (let i = 0; i < n; i++) {
      const w = (i - (n - 1) / 2) * 105,
        x = Math.cos(a) * (D + (i % 2) * 130) - Math.sin(a) * w,
        z = Math.sin(a) * (D + (i % 2) * 130) + Math.cos(a) * w;
      K.uav(x, z, 70 + rnd(60), i < n * door ? DOOR : K.P, { n: '連邦の無人機', ga: 58, hp: 52 * DF().hp, max: 52 * DF().hp, cd: rnd(0.2, 1.4) });
    }
  }
  // 扉をねらう対艦誘導弾
  const raid = (n, a, sp, gap = 0.2) => K.raid(n, a, 3100, { at: DOOR, just: 1, gap, sp, pop: 0.3 });
  // 爆撃機：高い所から来て、低く降り、扉から艦へかけて爆弾を落とす
  function bomber(a, D, w, k = 1) {
    const v = Avia.mesh('bom', '#4b5249', 2.1),
      hp = 330 * k * DF().hp;
    W.scene.add(v.g);
    K.E.push({
      k: 'a',
      n: '連邦の爆撃機',
      bmb: 1,
      x: DOOR.x + Math.cos(a) * D - Math.sin(a) * w,
      z: Math.sin(a) * D + Math.cos(a) * w,
      h: a + Math.PI,
      v: 128,
      alt: 270,
      vx: 0,
      vz: 0,
      hp,
      max: hp,
      L: 86,
      B: 96,
      top: 20,
      sc: 1,
      val: 500,
      nb: 0,
      bt: 0,
      tilt: 0,
      fires: [],
      v3: v,
      stp: fly,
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
  // 落とし終わった爆撃機は、狙いから外れて横へ逃げる
  const pass = e => {
    if (!e.past) {
      e.past = e.tru = 1;
      e.to = e.h + (e.z > 0 ? 1.1 : -1.1);
    }
  };
  function fly(e, dt) {
    const P = K.P,
      c = () => {
        e.vx = Math.cos(e.h) * e.v;
        e.vz = Math.sin(e.h) * e.v;
        e.x += e.vx * dt;
        e.z += e.vz * dt;
      };
    if (e.dead) {
      e.dt += dt;
      e.alt -= (14 + e.dt * 30) * dt;
      e.tilt += dt * 0.5;
      c();
      e.v3.set(e.x, e.alt, e.z, e.h, -Math.min(0.6, e.dt * 0.2), e.tilt);
      fx.burn(e.x + rnd(-9, 9), e.alt, e.z + rnd(-9, 9), 1.3);
      const g = Math.max(Land.y(e.x, e.z), 0);
      if (e.alt < g + 3) {
        e.gone = 1;
        if (g > 0) {
          fx.boom(e.x, g + 6, e.z, 3.4);
          Snd.at('blast', e.x, e.z, 0.8);
        } else {
          fx.column(e.x, e.z, 1);
          Snd.at('column', e.x, e.z, 1);
        }
      }
      return;
    }
    const d = hyp(DOOR.x - e.x, DOOR.z - e.z),
      a = Math.atan2(DOOR.z - e.z, DOOR.x - e.x);
    if (Math.cos(a - e.h) < 0) pass(e);
    const w = wrap((e.past ? e.to : a) - e.h);
    e.h += clamp(w, -0.22 * dt, 0.22 * dt);
    e.tilt += (clamp(w * 2, -0.5, 0.5) - e.tilt) * dt * 2;
    const ga = e.past ? 420 : d > 1900 ? 230 : 84;
    e.alt += clamp(ga - e.alt, -34, 44) * dt;
    c();
    e.v3.set(e.x, e.alt, e.z, e.h, clamp((ga - e.alt) * 0.004, -0.16, 0.12), e.tilt);
    if (Math.random() < dt * 14) for (const q of [-28, 28]) fx.trail(e.x - Math.cos(e.h) * 16 - Math.sin(e.h) * q, e.alt - 2, e.z - Math.sin(e.h) * 16 + Math.cos(e.h) * q, 0, 0.5);
    if (e.past && d > 2600) {
      e.gone = 1;
      return;
    }
    if (K.B.over || K.B.cine) return;
    if (!e.past && d < 390 && e.nb < 5 && (e.bt -= dt) < 0) {
      e.bt = 0.26;
      e.nb++;
      my().bm.push({ x: e.x, y: e.alt - 8, z: e.z + rnd(-8, 8), vx: e.vx, vy: -3, vz: e.vz });
      Snd.at('msl', e.x, e.z, 0.5);
    }
    if (P.bw && hyp(e.x - P.x, e.z - P.z) < 520) K.hurt(e, 11 * P.bw * dt, e.x, e.alt, e.z, { ally: 1 });
  }
  function bombs(dt) {
    const g = my();
    for (const b of g.bm) {
      b.vy -= 21 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      W.prop('msl', b.x, b.y, b.z, b.vx, b.vy, b.vz, 2.8);
      if (b.y > 4) continue;
      b.d = 1;
      if (K.B.over) continue;
      if (Math.abs(b.x - DOOR.x) < 36 && Math.abs(b.z) < 44) K.M.site(b.x, 6, b.z, 7);
      else if (b.x > DOOR.x) {
        fx.column(b.x, b.z, 0.9);
        Snd.at('column', b.x, b.z, 0.9);
        W.shake = Math.max(W.shake, 0.5);
      } else {
        fx.boom(b.x, 6, b.z, 2.4);
        Snd.at('blast', b.x, b.z, 0.7);
        W.shake = Math.max(W.shake, 0.9);
        for (let i = 0; i < 6; i++) fx.puff(b.x + rnd(-14, 14), 5, b.z + rnd(-14, 14), [0.3, 0.28, 0.25], rnd(9, 16), rnd(8, 16), 4);
        if (Math.abs(b.z) < 24 && Math.abs(b.x) < K.P.L * 0.5) K.wound(58, b.x, 8, b.z, '爆弾が艦に当たった');
      }
    }
    if (g.bm.some(b => b.d)) g.bm = g.bm.filter(b => !b.d);
  }
  // 街の高射砲。曳光弾と、空で開く煙
  function flak(dt) {
    const l = air().filter(e => hyp(e.x, e.z) < 1900);
    if (!l.length || K.B.cine || K.B.over) return;
    AA.forEach(([x, z], i) => {
      const e = l[(i + ((K.B.t / 3) | 0)) % l.length],
        dx = e.x + e.vx * 1.1 - x,
        dy = e.alt - 20,
        dz = e.z + e.vz * 1.1 - z,
        d = hyp(dx, dy, dz),
        g = my().aa[i];
      if ((K.B.t * 0.8 + i * 0.5) % 1 < 0.55) Battle.tracer(g, x, 20, z, dx / d, dy / d, dz / d, 0.03, dt, 34);
    });
    if (Math.random() < dt * 5) {
      const e = l[(Math.random() * l.length) | 0];
      fx.puff(e.x + rnd(-90, 90), e.alt + rnd(-40, 40), e.z + rnd(-90, 90), W.C.dark, 9, 5, 1);
    }
  }
  // 扉の傷みに合わせて、渠に水が入る
  function water(dt) {
    const g = my(),
      k = clamp((56 - K.B.gauge) / 56, 0, 1),
      y = g.fill ?? (k > 0 ? mix(-g.I.dp + 1.4, -2.2, k) : -g.I.dp - 1);
    g.wl += clamp(y - g.wl, -dt, dt * (g.fill != null ? 2.4 : 0.8));
    W.flood(g.wl > -g.I.dp ? g.wl : null);
    if (k > 0 && !K.B.cine && Math.random() < dt * (9 + k * 24)) {
      const z = rnd(-14, 14);
      fx.spray(g.I.a - 2, rnd(-4, 1), z, rnd(-26, -12), rnd(2, 9), rnd(-4, 4), 1.5);
    }
  }
  // 桜島の向こうで上がる黒煙
  const smoke = dt => {
    if (my().sm && Math.random() < dt * 7) {
      const u = Math.random() ** 1.6;
      fx.puff(4950 + u * 260 + rnd(-40, 40), 170 + u * 620, -3150 + rnd(-50, 50), W.C.dark, 20 + u * 44, 11, 14);
    }
  };
  // 特殊攻撃の間は待ち、終わってから流す。next は言い終わってからの続き。段階が変わったら流さない
  const tell = (k, next) => {
    const B = K.B,
      ph = B.ph,
      f = () => {
        if (K.B !== B || B.ph !== ph || B.over || B.done) return;
        if (B.SP || B.ST) K.after(0.6, f);
        else t.talk(k, next && (() => K.B === B && B.ph === ph && next()));
      };
    f();
  };
  // 言い終わるまで続く場面。段階の始まりで艦橋の絵が出ないように、少し遅らせて会話にする
  const act = (k, key, f) => {
    const B = K.B;
    K.cine(k, 1e9, { hold: 1 });
    K.after(0.15, () => {
      if (K.B !== B || !B.cine) return;
      B.cine.talk = 1;
      t.talk(key, () => {
        if (K.B === B && B.cine && B.cine.k === k) {
          B.cine = null;
          f();
        }
      });
    });
  };

  return {
    sky: 'dock',
    land: ['sakura', 2050, -2000],
    kn: 0.001,
    need: ['L-JP-cls-akizuki'],
    gauge: 'ドックの扉',
    cpMax: 2,
    lone: 1,
    mr: 1850,
    sal: 4,
    gl: { 1: ['修理が終わるまでドックを守る', '扉が壊れると失敗'], 2: ['爆撃機から扉を守る', '爆弾を落とす前に撃つ'] },
    open(ph) {
      const B = K.B,
        P = K.P;
      B.my = { bm: [], aa: AA.map(() => ({ a: 0, q: 0 })), T: ph > 1 ? T2 : T1, wl: -99 };
      Object.assign(P, { x: 0, z: 0, h: 0, v: 0 });
      K.I.thr = K.I.thrS = 0;
      W.U.uAmp.value = 0.32;
      W.U.uFoam.value = 0.25;
      W.U.uFog.value = 0.00004;
      site();
      my().wl = -my().I.dp - 1;
      // 修理中なので、動く近接防御は自艦の 1 基だけ。ドックの中では魚雷も使えない
      P.bq = 0;
      if (P.fit && P.fit.c) P.fit.c = P.fit.c.slice(0, 1);
      if (K.A.fit && K.A.fit.c) K.A.fit.c = [];
      Q.mate('L-JP-cls-akizuki', { n: 'ベガ 6', nm: 1, nosam: 1, x: 148, z: 246, h: Math.PI / 2, v: 0, vm: 0, hp: 5000, max: 5000, path: [[148, 9000]] });
      const v = (my().tr = Avia.mesh('tra', '#8d9ba3', 1.9));
      Q.put(v.g);
      v.g.visible = false;
    },
    close() {
      W.dock(null);
      W.flood(null);
      for (const o of my()?.own || []) {
        o.geometry.dispose();
        o.material.dispose();
      }
    },
    CINE: {
      // ドックと艦の向こうに桜島を見る
      dock(u) {
        if (VW() < VH()) Q.eye(-196 + u * 40, 66 - u * 20, 156 - u * 26, 34, 9, -40);
        else Q.eye(-186 + u * 34, 64 - u * 20, 84 - u * 16, 40, 2, -34);
      },
      // 動けない艦の主砲だけが、空へ向けて回る
      gun(u) {
        const P = K.P,
          i = P.s.items.find(i => i.w.k === 'gun' && !i.off),
          x = i ? i.x : P.L * 0.33;
        if (i) i.o.rotation.y = -(i.yaw - 1 + u * 1.1);
        Q.eye(x - 33 + u * 3, 22.5, 15, x + 3, 13.5, -1);
      },
      // 後ろに敵機が付いた輸送機を、前から見る
      trans(u, C) {
        const T = C.t,
          v = my().tr,
          x = 2500 + T * 74,
          y = 330 - T * 10 - Math.max(0, T - 6) ** 2 * 1.2,
          z = -5000 + T * 52,
          h = 0.61,
          c = Math.cos(h),
          s = Math.sin(h),
          r = Math.sin(T * 0.9) * 0.22 + Math.max(0, T - 6) * 0.06;
        v.g.visible = true;
        v.set(x, y, z, h, -0.08 - Math.max(0, T - 6) * 0.02, r);
        for (const [b, w, up, i] of [
          [190, -26, 10, 0],
          [262, 34, 24, 1]
        ]) {
          const X = x - c * b - s * (w + Math.sin(T * 1.3 + i) * 16),
            Y = y + up,
            Z = z - s * b + c * (w + Math.sin(T * 1.3 + i) * 16);
          W.prop('pe', X, Y, Z, c, -0.05, s, 2.1, Math.sin(T * 1.7 + i) * 0.4);
          if ((T * 2 + i) % 1 < 0.5) {
            const q = Math.random();
            W.line(mix(X, x, q * 0.8), mix(Y, y, q * 0.8), mix(Z, z, q * 0.8), mix(X, x, q * 0.8 + 0.14), mix(Y, y, q * 0.8 + 0.14), mix(Z, z, q * 0.8 + 0.14), 0.5, 1, 0.5, 0.2);
          }
        }
        if (T > 3.6) {
          const w = 14;
          fx.burn(x - s * -w, y + 1, z + c * -w, 0.9);
        }
        const p = VW() < VH(),
          D = p ? 118 : 92,
          a = h + 0.52 - T * 0.02;
        Q.eye(x + Math.cos(a) * D, y + 11, z + Math.sin(a) * D, x - c * 44, y + 3, z - s * 44);
      },
      // 桜島の向こうに黒煙が上がる
      far(u, C) {
        Q.eye(-150 + C.t * 3, 52, 122, 900, 118, -760);
      },
      // 水が入って、艦が浮く
      fill(u, C) {
        const a = Math.min(1, C.t / 7),
          p = VW() < VH();
        Q.eye(172 - a * 26, (p ? 92 : 62) - a * 16, 84 - a * 14, p ? 34 : 22, -4, p ? -4 : 0);
      }
    },
    cineEnd(k) {
      if (k === 'dock') K.cine('gun', 4.8);
      else if (k === 'gun') UI.tip('艦は動かない。画面をなぞって向きを変え、敵を選ぶ');
    },
    // 扉に当たった時。p は弾ごとの重さ
    site(x, y, z, p) {
      const B = K.B,
        g = my();
      if (B.over || B.cine || B.done) return;
      B.gauge = Math.max(0, B.gauge - p * 1.15 * DF().dm);
      UI.portHit();
      fx.boom(DOOR.x + 4, 7, z, 1.7);
      fx.column(DOOR.x + 16, z, 0.35);
      Snd.at('blast', DOOR.x, z, 0.8);
      W.shake = Math.max(W.shake, 0.8);
      if (!g.dr && B.gauge < 56) {
        g.dr = 1;
        t.talk('door');
      } else UI.alert('扉に命中');
      if (B.gauge <= 0) {
        g.fill = -0.4;
        K.fail('ドックの扉が壊れた');
      }
    },
    tick(dt) {
      const P = K.P,
        B = K.B,
        g = my(),
        y = Math.sin(K.cam.yaw);
      P.x = P.z = P.h = P.v = P.kx = P.kz = P.rk = P.rv = P.pk = P.pv = 0;
      B.last = { x: 2600, z: -300 };
      Object.assign(K.A, { x: 146, z: -238, h: -Math.PI / 2, v: 0 });
      // カメラの手前に来る上屋とクレーンは、設計室と同じやり方で隠す
      W.dockView(B.cine ? 0 : y > 0.45 ? -1 : y < -0.8 ? 1 : 0, 0);
      bombs(dt);
      flak(dt);
      water(dt);
      smoke(dt);
      if (g.off) {
        g.off += dt;
        g.sc.position.y = -9 * Math.max(0, g.off - 0.4) ** 2;
        if (g.off > 2.4) g.sc.visible = false;
      }
      if (B.cine || B.over || B.ph > 2) return;
      g.T = Math.max(0, g.T - dt);
    },
    marks: () =>
      bombers()
        .filter(e => !e.past && !e.nb && e !== K.B.lock)
        .sort((a, b) => hyp(a.x, a.z) - hyp(b.x, b.z))
        .slice(0, 1)
        .map(e => ({ x: e.x, z: e.z, y: e.alt + 24, n: `爆撃機　投下まで ${Math.max(0, (hyp(DOOR.x - e.x, e.z) - 390) / e.v).toFixed(0)} 秒`, c: '#ff8d7a', br: 1 })),
    tag: e => (e.bmb && !e.past && !e.nb ? `爆撃機　投下まで ${Math.max(0, (hyp(DOOR.x - e.x, e.z) - 390) / e.v).toFixed(0)} 秒` : null),
    bar: () => [1 - my().T / T1, '', 1],
    rad(c) {
      c.fillStyle = K.B.gauge < 40 ? '#ff6a5a' : '#7fd0ff';
      c.fillRect(DOOR.x - 20, -110, 60, 220);
    },
    PH: {
      1: {
        goal: () => `ドックを守る　修理が終わるまで ${Math.ceil(my().T)} 秒`,
        enter() {
          const n = Q.wn(5);
          Snd.music('strait');
          K.cine('dock', 5.2);
          Q.at(3.4, () => wing(5, -0.46, 3600, 0.4));
          Q.at(0.6, () => t.run('go', { tb: K.tb(2600, -1290), n }, 1));
          Q.seq([
            [12, () => Snd.music('fight', 1.5)],
            [
              14,
              () => {
                tell('north', () => Q.at(1, () => tell('plane.0')));
                wing(6, -1.05, 2600, 0.8);
              }
            ],
            [20, () => raid(5, 0.55, 0.3, 1)],
            [25, () => wing(6, 0.35, 2500, 0.5)],
            [33, () => wing(7, -0.3, 2600, 0.5)],
            [
              41,
              () => {
                raid(15, 0.72, 0.45);
                K.after(1.2, () => K.raid(6, 0.2, 3000, { just: 1, f: 0 }));
                t.talk('asm', null, { tb: K.tb(2300, 2040), n: 21 });
                UI.tip('「AW AUTO」を押すと、3 隻が手分けして落とす');
              }
            ],
            [48, () => wing(7, 0.1, 2500, 0.5)],
            [54, () => raid(15, -0.3, 0.9)],
            [57, () => wing(7, -0.6, 2400, 0.6)]
          ]);
        },
        step() {
          const B = K.B;
          if (!B.done && !B.cine && !B.ST && !B.SP && my().T <= T2) {
            B.done = 1;
            K.go(2);
          }
        }
      },
      2: {
        goal: () => (my().T > 0 ? `ドックを守る　修理が終わるまで ${Math.ceil(my().T)} 秒` : ''),
        enter(re) {
          const B = K.B,
            g = my();
          K.ms = K.ms.filter(m => m.own);
          for (const e of air()) {
            e.away = 99;
            e.ah = e.h;
          }
          if (!re) K.rest(0.2, 30);
          B.co = Math.max(B.co || 0, 2);
          g.sm = 1;
          const go = () => {
            g.t0 = 1;
            g.tr.g.visible = false;
            for (const e of air()) if (!e.bmb) e.gone = 1;
            Snd.music('last', 1);
            const s = [
              [
                1,
                () => {
                  for (const [i, w] of [
                    [0, 0],
                    [1, 150],
                    [2, -150]
                  ])
                    bomber(0.06, 3100 + i * 420, w);
                  Q.must(t.say('bomb', { n: 3, tb: K.tb(2700, 160) }));
                }
              ],
              [7, () => wing(5, 0.6, 2500, 0.5)],
              [11, () => raid(7, 0.8, 0.5, 1.1)],
              [20, () => wing(7, -0.5, 2500, 0.5)],
              [25, () => raid(14, 0.5, 0.7)],
              [32, () => wing(6, -0.2, 2500, 0.5)],
              [
                38,
                () => {
                  [-0.3, 0.34, -0.12, 0.42, 0.05].forEach((a, i) =>
                    K.after(i * 4.6, () => {
                      if (!B.done && !B.over) bomber(a, 3000, 0, i > 3 ? 1.35 : 0.85);
                    })
                  );
                  UI.alert('爆撃機 5 機が続けて来る');
                }
              ],
              [46, () => raid(8, 0.9, 0.4, 1)],
              [52, () => wing(6, 0, 2400, 0.5)],
              [
                58,
                () => {
                  raid(12, 0.1, 1.2);
                  K.raid(4, 0.9, 3000, { just: 1, f: 0 });
                }
              ],
              [64, () => wing(6, 0.3, 2400, 0.6)]
            ];
            for (const [a, f] of s) Q.at(a, f);
          };
          if (re) {
            Q.at(1, go);
            return;
          }
          // 代わりの艦長を乗せた輸送機が、桜島の向こうに落ちる
          Snd.music('dark', 1);
          act('trans', 'plane.1', () => {
            g.tr.g.visible = false;
            act('far', 'plane.2', go);
          });
        },
        step() {
          const B = K.B,
            g = my();
          if (B.done || B.cine) return;
          if (g.T < 24 && !g.nr) {
            g.nr = 1;
            Q.must(t.say('near'));
            g.off = 0.01;
            Snd.play('clunk', 1);
          }
          if (g.T > 0 || B.SP) return;
          B.done = 1;
          K.ms = K.ms.filter(m => m.own);
          g.bm = [];
          for (const e of air()) {
            if (e.bmb) pass(e);
            else {
              e.away = 99;
              e.ah = 1.2;
            }
          }
          UI.mark('修理　終わった', 1);
          Snd.play('ok');
          Snd.music(null, 3);
          Q.at(3.6, () => K.go(3));
        }
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B,
            g = my(),
            l = t.say('end');
          B.tEnd ||= B.t;
          g.sc.visible = false;
          g.fill = -0.4;
          UI.fade(1);
          K.after(1.2, () => {
            if (K.B !== B) return;
            for (const e of air()) e.gone = 1;
            UI.fade(0);
            g.wl = Math.max(g.wl, -7);
            K.cine('fill', 1e9, { hold: 1, talk: 1 });
            Snd.music('morning', 2);
            K.talk(l.slice(0, 1), () =>
              K.after(1.6, () => {
                UI.fade(1);
                K.after(1.6, () => {
                  if (K.B !== B) return;
                  B.cine = null;
                  UI.fade(0);
                  Q.scene('emp', l.slice(1), () => K.win(0), { a: -0.66, t: 2.2 });
                  UI.card('16 時 05 分', '鹿児島のドック');
                });
              })
            );
          });
        },
        step() {}
      }
    }
  };
});
