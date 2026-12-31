// 規格外艦クレバス（氷山空母、全長 915 m）。作戦の表に ...Y.tab を広げ、open で Y.bergs()（氷山）と Y.spawn({…}) を呼べば出る。
// 進み方：tower 甲板の冷却塔 4 基（壊しても溶けない）→ hunt 弱い所が分かるまで → drain 水線の排水口 3 か所（開いている間だけ効く）→ 割れる
const BsYmir = (K) => {
  const { W, fx, clamp, rnd, wrap, sm, loc, LP, cq, cl } = K,
    G = Big(K),
    hyp = Math.hypot,
    HL = Ymir.L / 2,
    HB = 66,
    // 割れる所（船体の中心から前へ）
    CUT = -60,
    me = () => (K.Y && K.Y.ymir && !K.Y.gone ? K.Y : null);
  // 氷山の並び [x, z, 半径]。前の作戦と同じ
  const BG = [
    [620, 330, 90], [760, -420, 120], [1250, -40, 70], [1420, 640, 150], [1500, -760, 105], [2050, 300, 95], [2250, -360, 60], [2500, 900, 170],
    [2500, -1250, 190], [3300, 420, 120], [3000, -1800, 210], [900, 1250, 180], [4700, -1900, 220], [5000, 300, 200], [-300, -700, 130], [3500, 1400, 160],
  ];
  // 数字の既定は、前の作戦と同じ強さ
  const DEF = {
    // 速さ：冷却塔の間、排水口の間（far より遠い時は v2）
    v: 6, v1: 8, v2: 14, far: 2200, val: 9000,
    // 1 なら reveal() か wake() まで動かない。from 'drain' なら、冷却塔が全部壊れた所から
    hid: 0, from: '',
    // 塔が全部止まってから、排水口をねらえるようになるまでの秒。0 なら find() を待つ
    find: 28,
    // 1 なら排水口が順に開く。0 なら open(番号, 秒) だけで開く。tot は、TOT の弾着に合わせて開く
    auto: 1, tot: 1,
    // 飛行甲板の縁の機関砲：激しさ（0 なら撃たない）、届く距離
    side: 0, srg: 2300,
    // 割れる場面の秒
    film: 16.8,
  };
  const PART = {
    hp: { twr: 1000, drn: 1150 },
    // 備砲の 2 発：冷却塔の間と排水口の間の間隔、円の半径、威力。t が [0, 0] なら撃たない
    gun: { t: [7.2, 6], r: 44, dm: 0.5 },
    // 無人機：n 機ずつ。空に max 機いる間は出さない
    wing: { t: [21, 24], n: 3, max: 3 },
    // 甲板からの誘導弾。to は、警告の無線に付ける文
    msl: { t: [38, 40], n: [5, 6], to: undefined },
    // 排水口：開いている秒、次が開くまでの秒
    vent: { open: 5.8, t: 7.4 },
  };

  function spawn(o = {}) {
    G.drop(me());
    const s = { ...DEF, ...o, stage: 'tower', vt: 6, wt: 9, mt: 19, nt: 2, no: 0, on: o.on || {} };
    for (const k in PART) s[k] = { ...PART[k], ...o[k] };
    const a = K.agent(Ymir.design(), 'Y'), h = o.h ?? Math.PI + 0.5, k = G.hpk(), x = o.x ?? K.P.x + 3000, z = o.z ?? K.P.z;
    Object.assign(a, {
      ymir: s, n: 'クレバス', x, z, h, v: s.v, boss: 1, ice: 1, hp: 9e9, max: 9e9, top: 90, hid: s.hid, val: s.val, vc: 4, hc: null, lamps: [],
    });
    a.s.mat.userData.u.uCol.value.set('#77817f');
    a.prof = (l, w) => {
      if (Math.abs(w) > HB || Math.abs(l) > HL) return null;
      if (l > 0 && l < 100 && w > 34) return 62;
      for (const [x, z] of Ymir.TW) if (hyp(l - x * 1.5, w - z * 1.5) < 14) return 66;
      return 24;
    };
    a.pt = a.s.items.map((i, no) => {
      const tur = i.p.t === 'x:twin', dr = i.p.t === 'x:drain', hp = tur ? 9e9 : (dr ? s.hp.drn : s.hp.twr) * k;
      return { i, par: a, n: i.p.tg, no, tur, dr, hp, max: hp, k: 'p', L: dr ? 60 : 50, B: 30, r: dr ? 30 : 26, val: dr ? 2000 : 1000 };
    });
    a.twr = a.pt.filter((p) => !p.tur && !p.dr);
    a.drn = a.pt.filter((p) => p.dr);
    a.tur = a.pt.filter((p) => p.tur);
    a.tl = () => (s.stage === 'tower' ? a.twr : s.stage === 'drain' ? a.drn : []);
    a.s.place(x, z, h, 0, 0, 0);
    K.Y = a;
    K.E.push(a);
    if (s.from === 'drain') {
      a.twr.forEach(G.wreck);
      hunt(a);
    }
    return a;
  }

  // ───────── 氷山を並べる。l は [x, z, 半径] の列、x z は並び全体のずれ。前の島と氷山は消える
  let own = [];
  function bergs(l = BG, x = 0, z = 0) {
    melt();
    own = l.map(([a, b, r], i) => Ymir.berg(x + a, z + b, r, i));
    return own;
  }
  function melt() {
    W.islands([]);
    for (const m of own) m.material.dispose();
    own = [];
  }
  // 進む船体に当たった氷山は、横へ押しのけられる
  function shove(e, dt) {
    const c = Math.cos(e.h), n = Math.sin(e.h);
    for (const m of own) {
      const o = m.userData, dx = o.x - e.x, dz = o.z - e.z, l = dx * c + dz * n, w = -dx * n + dz * c, q = HB + o.r * 0.95 - Math.abs(w);
      if (Math.abs(l) > HL + o.r * 0.6 || q < 0) continue;
      const d = (w < 0 ? -1 : 1) * Math.min(q, 14 * dt);
      o.x = m.position.x -= n * d;
      o.z = m.position.z += c * d;
    }
  }

  // ───────── 排水口
  // i 番（0 後ろ、1 中、2 前）を t 秒開く。壊れた所は開かない
  function open(i, t = me()?.ymir.vent.open) {
    const e = me(), q = e && !e.dying && e.drn[i];
    if (!q || q.hp <= 0) return null;
    q.open = t;
    return q;
  }
  // i 番を閉じる。省くと全部
  const shut = (i) => me()?.drn.forEach((q, n) => { if (i == null || i === n) q.open = 0; });
  function vents(e, s, dt) {
    const B = K.B;
    if (s.tot && B.ST && !s.oq) {
      const g = B.ST.tg;
      s.oq = 1;
      if (g && g.dr) G.later(e, Math.max(0.1, B.ST.tot - B.t - 1.2), () => { if (g.hp > 0) g.open = Math.max(g.open || 0, 4); });
    }
    if (!B.ST) s.oq = 0;
    if (!s.auto || (s.nt -= dt) > 0) return;
    const l = e.drn.filter((q) => q.hp > 0);
    if (l.length) l[++s.no % l.length].open = s.vent.open;
    s.nt = s.vent.t;
  }
  // 開いた排水口から、湯気と湯が両舷へ噴き出す。sd は自艦のいる舷
  function steam(e, dt, sd) {
    const c0 = -Math.sin(e.h), n0 = Math.cos(e.h);
    for (const q of e.drn) {
      if (!(q.hp > 0 && q.open > 0)) {
        if (q.l) W.lampOff(q.l);
        q.l = null;
        continue;
      }
      for (const d of [-1, 1]) {
        const [x, , z] = loc(e, q.i.x + rnd(-11, 11), 0, d * (HB + 4)), c = c0 * d, n = n0 * d;
        if (Math.random() < dt * 26) fx.puff(x + c * 6, rnd(3, 9), z + n * 6, W.C.white, 11, 4.5, rnd(8, 15));
        if (Math.random() < dt * 40) fx.spray(x, rnd(2, 8), z, c * rnd(14, 26), rnd(0, 5), n * rnd(14, 26), 1.5);
      }
      q.l ||= W.lamp(0, 0, 0, 150, [1.6, 0.7, 0.22]);
      Object.assign(q.l, { x: q.x + c0 * sd * 16, y: 9, z: q.z + n0 * sd * 16, k: Math.min(1, q.open) });
    }
  }
  // 塔が全部止まった後。排水口は開き始めるが、まだねらえない
  function hunt(e) {
    const s = e.ymir, re = s.from === 'drain';
    s.stage = 'hunt';
    Object.assign(s, { vt: Math.max(s.vt, 9), wt: Math.max(s.wt, 16), mt: Math.max(s.mt, 24), nt: 2 });
    if (re || s.find) G.later(e, re ? 1 : s.find, find);
  }
  // 排水口をねらえるようにする
  function find() {
    const e = me(), s = e && e.ymir;
    if (!e || e.dying || s.stage !== 'hunt') return;
    s.stage = 'drain';
    s.on.core?.();
  }

  // ───────── 攻撃
  const air = () => K.E.filter((e) => e.k === 'a' && !e.dead).length;
  function wing(n = 3) {
    const e = me();
    for (let i = 0; i < n && e; i++)
      G.later(e, i * 0.7, () => {
        if (K.B.over || e.dying) return;
        const [x, , z] = loc(e, 380, 0, 0), u = K.uav(x + rnd(-10, 10), z + rnd(-10, 10), 30, K.P);
        u.h = e.h;
        Snd.at('msl', x, z, 0.7);
        fx.muzzle(x, 28, z, Math.cos(e.h), Math.sin(e.h), 1);
      });
  }
  function missiles(n = 5) {
    const e = me(), P = K.P;
    if (!e) return;
    K.vampire(n, Math.atan2(e.z - P.z, e.x - P.x), hyp(e.x - P.x, e.z - P.z) + 60, { sp: 0.16, gap: 0.5, to: e.ymir.msl.to });
    for (let i = 0; i < n; i++) G.later(e, i * 0.5, () => fx.vls(...loc(e, -20 + i * 26, 26, 0)));
  }
  // 近いほうの舷の縁から、細かい弾幕
  function edge(e, s, dt) {
    const P = K.P, dx = P.x - e.x, dz = P.z - e.z, D = hyp(dx, dz);
    if (!s.side || (s.cs = (s.cs || 0) - dt) > 0 || D > s.srg) return;
    s.cs = rnd(0.5, 0.9) / s.side;
    const d = Math.sign(-dx * Math.sin(e.h) + dz * Math.cos(e.h)) || 1, [x, y, z] = loc(e, (((Math.random() * 7) | 0) - 3) * 104, 27, d * (HB - 5)), v = 420, q = D / v, r = 22 + D * 0.02;
    for (let n = 0; n < 2; n++)
      K.shell({
        sx: x, sy: y, sz: z, ex: P.x + P.vx * q + rnd(-r, r) + rnd(-r, r), ey: 5, ez: P.z + P.vz * q + rnd(-r, r) + rnd(-r, r),
        v: v * rnd(0.95, 1.05), dmg: 6, spl: 5, cal: 130, w: 1.3,
      });
    fx.muzzle(x, y, z, dx / D, dz / D, 1.2);
    Snd.at('gun', x, z, 1);
  }
  function attack(e, s, dt) {
    edge(e, s, dt);
    const j = s.stage === 'tower' ? 0 : 1, { t: g, ...o } = s.gun, w = s.wing, m = s.msl;
    if (g[j] && (s.vt -= dt) < 0) {
      G.volley({ n: 2, gap: 6, ck: 0.7, fk: 0.5, open: 0, ...o });
      s.vt = g[j];
    }
    if (w.t[j] && (s.wt -= dt) < 0) {
      s.wt = w.t[j];
      if (air() < w.max) wing(w.n);
    }
    if (m.t[j] && (s.mt -= dt) < 0) {
      s.mt = m.t[j];
      missiles(m.n[j]);
    }
  }

  // ───────── 毎コマ
  function step(dt) {
    const e = me();
    if (!e) return;
    G.run(e, dt);
    if (me() !== e) return;
    const s = e.ymir, P = K.P, B = K.B;
    if (e.mask && !B.cine) {
      e.mask = 0;
      for (const m of own) m.visible = true;
    }
    if (e.dying) return crumble(e, dt);
    if (s.show && !B.cine) wake();
    const D = hyp(P.x - e.x, P.z - e.z), late = s.stage !== 'tower' && !B.cine;
    if (late) {
      const b = Math.atan2(P.z - e.z, P.x - e.x);
      e.hc = b + (Math.sign(Math.sin(e.h - b)) || 1) * 1.3;
    }
    e.v += ((late ? (D > s.far ? s.v2 : s.v1) : s.v) - e.v) * dt * 0.1;
    if (e.hc != null) e.h += clamp(wrap(e.hc - e.h), -0.022 * dt, 0.022 * dt);
    e.vx = Math.cos(e.h) * e.v;
    e.vz = Math.sin(e.h) * e.v;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    e.s.place(e.x, e.z, e.h, e.v, 0, dt);
    shove(e, dt);
    G.turrets(dt, 0.5, 2.2);
    const sd = (P.x - e.x) * -Math.sin(e.h) + (P.z - e.z) * Math.cos(e.h) > 0 ? 1 : -1;
    for (const q of e.drn) {
      [q.x, q.y, q.z] = loc(e, q.i.x, 5, sd * HB);
      q.sh = 1;
    }
    for (const q of e.twr) q.y = 46;
    G.fires(dt);
    if (D < 4200)
      for (const q of e.twr)
        if (q.hp > 0 && Math.random() < dt * 11) {
          const [x, , z] = loc(e, q.i.x, 0, q.i.z);
          fx.puff(x + rnd(-5, 5), 66, z + rnd(-5, 5), W.C.white, 15, 7, rnd(9, 15));
        }
    if (late) vents(e, s, dt);
    steam(e, dt, sd);
    if (!e.hid && !B.cine && !B.over) attack(e, s, dt);
  }
  function broke(q) {
    const e = me();
    if (!e) return;
    G.broke(q);
    if (me() !== e) return;
    const s = e.ymir, n = (q.dr ? e.drn : e.twr).filter((p) => p.hp > 0).length;
    if (q.dr)
      for (let i = 0; i < 5; i++)
        G.later(e, i * 0.3, () => {
          const p = loc(e, q.i.x + rnd(-40, 40), 0, rnd(-70, 70));
          fx.column(p[0], p[2], 0.9);
          Snd.at('column', p[0], p[2], 1);
        });
    s.on.broke?.(q, n);
    if (n || me() !== e) return;
    if (q.dr) return dead(e, s);
    hunt(e);
    s.on.half?.();
  }
  function dead(e, s) {
    G.down(e);
    shut();
    for (const p of e.drn) if (p.l) p.l = W.lampOff(p.l);
    // 母艦を失った無人機は、順に落ちる
    G.later(e, 0.1, () => K.E.filter((q) => q.k === 'a' && !q.dead).forEach((q, i) =>
      G.later(e, 0.5 + i * 0.4, () => K.hurt(q, 999, q.x, q.alt, q.z, { ally: 1 }))));
    G.later(e, 0.6, () => {
      view(e, [[60, 13, 268], [15, 13, 268], [75, 57, 458]]);
      G.film(e, 'ymirSplit', s.film, () => s.on.sunk?.());
    });
    s.on.dead?.();
  }

  // ───────── 沈没ではなく、割れて氷山に戻る
  function crumble(e, dt) {
    const t = (e.dt += dt);
    e.v *= Math.exp(-dt * 0.4);
    if (t < 4.6 && Math.random() < dt * 7) {
      const p = loc(e, CUT + rnd(-40, 40), rnd(10, 26), rnd(-60, 60));
      fx.puff(p[0], p[1], p[2], W.C.white, 18, 5, rnd(8, 26));
      if (Math.random() < 0.4) {
        fx.column(p[0], p[2], 0.5);
        Snd.at('column', p[0], p[2], 0.8);
      }
    }
    if (t > 4.8 && e.br == null) split(e);
    if (e.br == null) return e.s.place(e.x, e.z, e.h, 0, 0, dt);
    const b = (e.br += dt), k = sm(0, 10, b), c = Math.cos(e.h), s = Math.sin(e.h), f = Math.min(b, 40);
    // 前半分は横倒しになり、後ろ半分は少し傾いて離れる
    Object.assign(e.s, { rollK: -1.15 * sm(1.5, 13, b), down: -10 * k, pitchK: 0.05 * k });
    Object.assign(e.s2, { rollK: 0.13 * k, pitchK: -0.05 * k, down: -4 * k });
    e.s.place(e.x + c * f * 5, e.z + s * f * 5, e.h - 0.02 * f, 0, 0, dt);
    e.s2.place(e.x - c * f * 3.4, e.z - s * f * 3.4, e.h + 0.012 * f, 0, 0, dt);
    if (b > 1.4 && b < 12 && Math.random() < dt * 24) {
      const q = loc(e, rnd(CUT, HL), 0, (Math.random() < 0.5 ? -1 : 1) * 72);
      fx.puff(q[0], 4, q[2], W.C.white, 24, 4, rnd(8, 26));
      fx.spray(q[0], 3, q[2], rnd(-14, 14), rnd(8, 22), rnd(-14, 14), 2.6);
    }
  }
  function split(e) {
    e.br = 0;
    for (const f of e.fires) W.lampOff(f.l);
    e.fires = [];
    e.s2 = Ship.make(e.s.d, { hm: false });
    e.s2.mat.userData.u.uCol.value.set('#77817f');
    e.s2.items.forEach((q, i) => { if (q.x > CUT || e.s.items[i].off) e.s2.tilt.remove(q.o); });
    for (const q of e.s.items) if (q.x <= CUT) e.s.tilt.remove(q.o);
    e.s.mat.userData.u.uCt.value.set(CUT, -1);
    e.s2.mat.userData.u.uCt.value.set(CUT, 1);
    for (let i = 0; i < 26; i++) {
      const q = loc(e, CUT + rnd(-30, 30), rnd(4, 40), rnd(-70, 70));
      fx.puff(q[0], q[1], q[2], W.C.white, 34, 6, rnd(20, 60));
    }
    for (let i = 0; i < 6; i++) {
      const q = loc(e, CUT + rnd(-20, 20), 0, (i - 2.5) * 26);
      fx.column(q[0], q[2], 1.6);
    }
    const p = loc(e, CUT, 20, 0);
    W.shake = 2.4;
    Snd.at('blast', p[0], p[2], 1.5);
    Snd.at('giant', p[0], p[2], 1);
    UI.white();
  }

  // ───────── 場面のカメラ。自艦のいる舷から見る。氷山に埋まる時は反対の舷
  function view(e, l) {
    const d = Math.sign(-(K.P.x - e.x) * Math.sin(e.h) + (K.P.z - e.z) * Math.cos(e.h)) || 1;
    e.cs = G.side(e, l, d);
    // それでもカメラに重なる氷山は、場面の間だけ消す
    for (const m of own) {
      const o = m.userData;
      m.visible = l.every(([a, , b]) => {
        const p = loc(e, a, 0, b * e.cs), q = loc(e, a * 0.4, 0, HB * e.cs), x = q[0] - p[0], z = q[2] - p[2],
          u = clamp(((o.x - p[0]) * x + (o.z - p[2]) * z) / (x * x + z * z || 1), 0, 1);
        return hyp(p[0] + x * u - o.x, p[2] + z * u - o.z) > o.r + 20;
      });
    }
    e.mask = 1;
  }
  // 登場の場面。t 秒、card 0 で題の札なし。終わると動き出す
  function reveal(o = {}) {
    const e = me();
    if (!e) return;
    const s = e.ymir;
    e.hid = s.show = 1;
    view(e, [[620, 9, 250], [290, 16, 190]]);
    K.cine('ymirIn', o.t || 11.5);
    if (o.card !== 0) G.later(e, 4.6, () => { if (s.show) UI.card('氷山空母・全長 915 m', 'クレバス'); });
  }
  function wake() {
    const e = me();
    if (!e) return;
    e.hid = e.ymir.show = 0;
    e.ymir.on.ready?.();
  }
  const CINE = {
    ymirIn(u) {
      const e = me();
      if (!e) return;
      const d = e.cs;
      if (u < 0.5) {
        const w = u / 0.5;
        LP(e, 620 - w * 330, 9 + w * 7, (250 - w * 60) * d, cq);
        LP(e, 60 - w * 120, 40, 0, cl);
      } else {
        const w = (u - 0.5) / 0.5;
        LP(e, -620 + w * 260, 120 + w * 26, (210 - w * 60) * d, cq);
        LP(e, 60 + w * 60, 20, 0, cl);
      }
    },
    ymirSplit(u, C) {
      const e = me(), t = C.t, w = sm(4.6, 13, t);
      if (!e) return;
      LP(e, 60 - Math.min(t, 5) * 9 + w * 60, 13 + w * 44, (268 + w * 190) * e.cs, cq);
      LP(e, -58 + w * 52, 24 + w * 4, 0, cl);
    },
    // 割れた後の海を、ゆっくり見る場面。K.cine('ymirCalm', 60, {hold: 1}) で使う
    ymirCalm(u, C) {
      const e = me(), w = Math.min(1, C.t / 30);
      if (!e) return;
      LP(e, 330 - w * 130, 16 + w * 16, 520 * (e.cs || 1), cq);
      LP(e, 60, 26, 0, cl);
    },
  };
  const isOpen = (q) => q.dr && q.hp > 0 && q.open > 0,
    tag = (t) => t.par && t.par.ymir && isOpen(t) && '排水口 開放',
    marks = () => {
      const e = me();
      if (!e || e.dying || e.hid || e.ymir.stage !== 'drain') return [];
      return e.drn.filter((q) => isOpen(q) && q !== K.B.lock).map((q) => ({ x: q.x, z: q.z, y: 22, n: '排水口 開放' }));
    };
  return {
    spawn, step, broke, marks, tag, CINE, open, shut, find, wing, missiles, reveal, wake, bergs, BG,
    impact: G.impact,
    clear: () => G.drop(me()),
    dist: () => (me() ? hyp(me().x - K.P.x, me().z - K.P.z) : 9e9),
    set: (o) => me() && G.tune(me().ymir, o),
    get e() { return me(); },
    tab: { broke, marks, tag, CINE, impact: G.impact, tick: step, close: melt, weak: 1.9 },
  };
};
