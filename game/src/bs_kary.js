// 規格外艦カリュブディス（円い装甲艦、直径 191 m）。作戦の表に ...Y.tab を広げ、open で Y.spawn({…}) を呼べば出る。
// 進み方：arm 装甲が割れる前（弾が効かない）→ gun 周りの砲塔 6 基 → core 中央砲 → 沈む。arm のままなら、倒せない追っ手になる
const BsKary = (K) => {
  const { W, T, fx, clamp, rnd, wrap, sm, loc, LP, cq, cl } = K,
    G = Big(K),
    R = Kary.R,
    // 陸との間に空ける幅
    RM = R + 24,
    hyp = Math.hypot,
    vv = new T.Vector3(),
    me = () => (K.Y && K.Y.kary && !K.Y.gone ? K.Y : null);
  // 数字の既定は、前の作戦と同じ強さ
  const DEF = {
    // 追う速さ（v 遠い時、vn は rn より近い時。v だけ渡せば、ずっと同じ速さ）、これより近づかない距離、回る速さ
    v: 13, vn: 5, rn: 1500, gap: 0, sp: 0.5,
    // 弾が届く距離、渦の強さと届く距離、船体に触れた時の損傷（毎秒）、点、沈む場面の秒
    rng: 4200, pull: 1, pr: 700, dps: 26, val: 6000, film: 17.6,
    // 向かう先を返す関数。無ければ自艦を追う
    to: null,
    // 1 なら弾が効かない（crack() を呼ぶまで）・reveal() か wake() まで動かない・縁に灯りを並べる
    arm: 0, hid: 0, lit: 0,
    // 陸に遮られた時：cut が 1 なら、島を回る近い方の側を選ぶ（0 は自艦の跡をたどる）。veil が 1 なら、姿が消える（show(秒) の間だけ見える）
    cut: 0, veil: 0,
    // free が 1 なら照準が合わない。big は、装甲が割れる前に中央砲を撃つ間隔（秒。0 なら撃たない）
    free: 0, big: 0,
    // 'core' なら、砲塔が全部壊れた所から
    from: '',
  };
  const PART = {
    hp: { tur: 560, ctr: 2700 },
    // 砲塔の 2 発：間隔の倍率、威力、円の半径、わざと横へ外す割合（逃げる作戦で、水柱に囲まれても前へ進めるように）
    gun: { rl: 1, dm: 0.7, r: 34, wild: 0 },
    // 弧に並ぶ 9 つの円：残りが n 基から、t 秒ごと。t が 0 なら無し
    sweep: { n: 4, t: 17, dm: 0.55, r: 30 },
    // 中央砲：間隔、威力、円の半径、撃った後に開く秒、初めの hold 秒は keep より減らない
    core: { t: 5, dm: 1.15, r: 62, open: 4.4, hold: 19, keep: 700 },
  };

  function spawn(o = {}) {
    G.drop(me());
    const s = { ...DEF, vn: o.v ?? DEF.vn, ...o, vt: 3, sw: 4, ct: 4.5, bn: 0, stage: 'gun', on: o.on || {}, off: o.hid || 0 };
    for (const k in PART) s[k] = { ...PART[k], ...o[k] };
    const a = K.agent(Kary.design(), 'Y'), h = o.h ?? 0, k = G.hpk();
    let x = o.x ?? K.P.x + 2000, z = o.z ?? K.P.z;
    if (Land.on) [x, z] = Land.sea(x, z, RM);
    Object.assign(a, {
      kary: s, n: 'カリュブディス', x, z, h, dr: h, sp: 0.24, goalSp: s.sp, v: s.hid ? 0 : s.v * 0.7, boss: 1, round: 1,
      hp: 9e9, max: 9e9, top: 100, hid: s.hid, val: s.val, vc: 4, L: R * 2, B: R * 2, trail: [], lamps: [],
    });
    a.prof = (l, w) => {
      const r = hyp(l, w);
      return r > R ? null : r < 28 ? 40 : r < 44 && l < -20 ? 96 : r < 62 ? 25 : 20;
    };
    a.pt = a.s.items.filter((i) => i.p.tg).map((i, n) => {
      const c = n === 6, hp = (c ? s.hp.ctr : s.hp.tur) * k;
      return { i, par: a, n: i.p.tg, no: n, tur: 1, ctr: c, hp, max: hp, k: 'p', L: c ? 70 : 50, B: 40, r: c ? 34 : 20, val: c ? 2500 : 900 };
    });
    a.tur = a.pt.slice(0, 6);
    a.ctr = a.pt[6];
    a.tl = () => (s.free ? [] : s.stage === 'core' ? [a.ctr] : a.tur);
    a.s.place(x, z, h, 0, 0, 0);
    K.Y = a;
    K.E.push(a);
    if (s.arm) {
      s.stage = 'arm';
      a.mute = 1;
      for (const q of a.pt) q.sh = 1, q.keep = q.max * 0.99;
    }
    if (s.from === 'core') {
      a.tur.forEach(G.wreck);
      core(a);
    }
    return a;
  }

  // ───────── 動き
  // 船体の幅を入れて、陸に触れずに行けるか
  function free(e, x, z) {
    const D = hyp(x - e.x, z - e.z), n = Math.min(40, Math.ceil(D / 70)), m = Math.max(-RM * 0.85, Land.sd(e.x, e.z) - 6);
    for (let i = 1; i <= n; i++) if (Land.sd(e.x + ((x - e.x) * i) / n, e.z + ((z - e.z) * i) / n) > m) return false;
    return true;
  }
  // 向かう点。陸に遮られたら、自艦の通った跡をたどる
  function aim(e, s) {
    const g = s.to && s.to(), P = K.P, [x, z] = g || [P.x, P.z];
    if (!Land.on) return [x, z];
    if (s.cut) return round(e, s, x, z);
    const L = e.trail, l = L[L.length - 1];
    if (!l || hyp(l[0] - x, l[1] - z) > 90) {
      L.push(Land.sea(x, z, RM));
      if (L.length > 160) L.shift();
    }
    if (K.B.t < (s.at || 0)) return s.go;
    s.at = K.B.t + 0.5;
    if (free(e, x, z)) {
      L.splice(0, L.length - 1);
      return (s.go = [x, z]);
    }
    for (let i = L.length - 1; i >= 0; i--)
      if (free(e, ...L[i])) {
        L.splice(0, i);
        return (s.go = L[0]);
      }
    return (s.go = L[0]);
  }
  // 島を回る道：海岸線に沿って左右へたどり、目標が見える所までが短い方を選ぶ。選んだ側は、もう一方がはっきり短くなるまで変えない
  function round(e, s, x, z) {
    if (K.B.t < (s.at || 0)) return s.go;
    s.at = K.B.t + 0.8;
    const g = Land.sea(x, z, RM);
    if (free(e, ...g)) {
      s.rd = 0;
      return (s.go = [x, z]);
    }
    const go = (d) => {
      let a = e.x, b = e.z, l = 0, on = 0;
      const r = [];
      for (let i = 0; i < 90; i++) {
        if (i && free({ x: a, z: b }, ...g)) return { l: l + hyp(g[0] - a, g[1] - b), r };
        const q = hyp(g[0] - a, g[1] - b) || 1;
        let u = (g[0] - a) / q, w = (g[1] - b) / q;
        if (on || Land.sd(a + u * 90, b + w * 90) > -RM) {
          const [gx, gz] = Land.grad(a, b), k = clamp((Land.sd(a, b) + RM + 12) / 50, -1, 1);
          on = 1;
          u = -gz * d - gx * k;
          w = gx * d - gz * k;
          const m = hyp(u, w) || 1;
          u /= m;
          w /= m;
        }
        a += u * 70;
        b += w * 70;
        l += 70;
        r.push([a, b]);
      }
      return { l: 9e4, r };
    };
    const A = go(1), B = go(-1);
    s.rd = !s.rd ? (A.l < B.l ? 1 : -1) : s.rd > 0 ? (B.l < A.l * 0.75 ? -1 : 1) : A.l < B.l * 0.75 ? 1 : -1;
    const r = (s.rd > 0 ? A : B).r;
    for (let i = r.length - 1; i > 0; i--) if (free(e, ...r[i])) return (s.go = r[i]);
    return (s.go = r[0]);
  }
  // 進む向き。すぐ前が陸なら、いちばん近い空いた向きへ回る。回る側は、抜けるまで変えない
  function way(e, s) {
    const [x, z] = aim(e, s), b = Math.atan2(z - e.z, x - e.x);
    if (!Land.on) return b;
    if (K.B.t < (s.wt || 0)) return s.hd;
    s.wt = K.B.t + 0.4;
    const D = Math.min(420, hyp(x - e.x, z - e.z)), ok = (a) => free(e, e.x + Math.cos(a) * D, e.z + Math.sin(a) * D);
    if (ok(b)) s.sd = 0;
    else {
      const g = s.sd || (Math.sin(b - e.dr) < 0 ? -1 : 1);
      for (let i = 1; i < 13; i++) for (const d of [g, -g]) if (ok(b + d * i * 0.24)) return (s.sd = d), (s.hd = b + d * i * 0.24);
    }
    return (s.hd = b);
  }
  function move(e, s, dt, D) {
    const b = way(e, s), near = D < s.rn;
    let w = s.off ? 0 : near ? s.vn : s.v;
    // gap より詰めない：自艦が離れていく速さに合わせる
    if (s.gap && !s.to) w = Math.min(w, Math.max(0, ((K.P.x - e.x) * K.P.vx + (K.P.z - e.z) * K.P.vz) / D + (D - s.gap) * 0.06));
    e.sp += ((e.goalSp ?? 0.24) - e.sp) * dt * 0.5;
    e.h = wrap(e.h + e.sp * dt);
    e.v += (w - e.v) * dt * (w < e.v ? 0.8 : 0.3);
    e.dr += clamp(wrap(b - e.dr), -0.1 * dt, 0.1 * dt) * (e.v > 9 ? 2.4 : 1);
    e.vx = Math.cos(e.dr) * e.v;
    e.vz = Math.sin(e.dr) * e.v;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    const d = Land.on ? Land.sd(e.x, e.z) + R + 10 : 0;
    if (d > 0) {
      const [gx, gz] = Land.grad(e.x, e.z), q = Math.min(d, 60 * dt);
      e.x -= gx * q;
      e.z -= gz * q;
    }
    list(e, s, dt);
    e.s.place(e.x, e.z, e.h, 0, (e.roll *= Math.exp(-dt)), dt);
  }
  // 装甲が割れた後の傾き。水の入った側が下がり、船体と一緒に回る
  function list(e, s, dt) {
    const c = s.crk;
    if (!c) return;
    c.t += dt;
    const a = 0.07 * sm(0, 3, c.t) * (1 + 0.5 * Math.exp(-c.t * 0.6) * Math.sin(c.t * 2.4));
    e.s.pitchK = -a * Math.cos(c.a);
    e.s.rollK = a * Math.sin(c.a);
    e.s.down = -2.2 * sm(0, 4, c.t);
  }

  // ───────── 見た目：縁の波、渦、灯り、割れ目
  function foam(e, s) {
    const n = Math.min(4, (1 + e.sp * 3) | 0), q = R + 2;
    for (let i = 0; i < n; i++) {
      const a = rnd(6.283), c = Math.cos(a), m = Math.sin(a);
      fx.spray(e.x + c * q, 3, e.z + m * q, -m * 52 * e.sp + c * 7, rnd(5, 11) * (1 + e.sp * 0.5), c * 52 * e.sp + m * 7, 1.1 + e.sp * 0.5);
      if (Math.random() < 0.5) {
        const u = R + rnd(10, 150), g = a + 1;
        fx.puff(e.x + Math.cos(g) * u, 0.8, e.z + Math.sin(g) * u, W.C.gray, 3, 2, 0.3);
      }
    }
    // 進む側に盛り上がる波
    if (e.v > 8)
      for (let i = 0; i < 2; i++) {
        const a = e.dr + rnd(-1.1, 1.1), c = Math.cos(a), m = Math.sin(a), u = R + rnd(0, 9);
        fx.spray(e.x + c * u, 2, e.z + m * u, c * e.v * 0.9, rnd(5, 13), m * e.v * 0.9, 2.4);
        if (i && Math.random() < 0.6) fx.puff(e.x + c * u, 2, e.z + m * u, W.C.white, 6, 1.6, rnd(2, 6));
      }
    // 縁に並ぶ灯り。遠くからも点に見えるように、離れるほど大きく描く
    if (s.lit) {
      const q = clamp(hyp(e.x - W.cam.position.x, e.z - W.cam.position.z) / 125, 6, 15);
      for (let i = 0; i < 14; i++) fx.dot(...deck(e, R * 0.965, (i / 14) * 6.283, 8), [15, 10.5, 5], q, 0.05);
    }
  }
  // 船体の上の点（中心からの距離、船体から見た向き、甲板からの高さ）。傾きも入る
  const deck = (e, r, a, y = 1) => {
    vv.set(Math.cos(a) * r, (1 + 0.62 * (1 - (r / R) ** 2)) * Kary.S + y, Math.sin(a) * r);
    e.s.tilt.localToWorld(vv);
    return [vv.x, vv.y, vv.z];
  };
  function seams(e, s, dt) {
    const c = s.crk;
    const k = Math.min(1, c.t * 2) * (0.75 + 0.25 * Math.sin(c.t * 9) * Math.sin(c.t * 5.3));
    for (const l of c.l)
      for (let i = 1; i < l.length; i++) {
        const u = k * (1 - i / (l.length + 1));
        W.line(...deck(e, ...l[i - 1]), ...deck(e, ...l[i]), 2.6 * (1 - i * 0.12), 1.5 * u, 0.55 * u, 0.12 * u);
      }
    const l = c.l[(Math.random() * c.l.length) | 0], p = deck(e, ...l[(Math.random() * 4) | 0]);
    if (Math.random() < dt * 12) fx.burn(...p, 2.6);
    if (Math.random() < dt * 5) fx.puff(...p, W.C.white, 9, 4, rnd(9, 20));
    const q = deck(e, R * 0.8, c.a, 16);
    Object.assign(c.lamp, { x: q[0], y: q[1], z: q[2], k: k * 0.9 });
  }

  // ───────── 渦に引かれ、船体に触れると損傷する
  function whirl(e, s, dt, D) {
    const P = K.P, ux = (e.x - P.x) / D, uz = (e.z - P.z) / D, lim = R + P.L * 0.32;
    if (D < s.pr) {
      const k = (1 - D / s.pr) * (2 + e.sp * 7) * dt * s.pull;
      P.kx += (ux * 0.8 - uz * 1.1) * k;
      P.kz += (uz * 0.8 + ux * 1.1) * k;
      if (K.B.t > (s.pt || 0)) s.on.pull?.(D);
      s.pt = K.B.t + 15;
    }
    if (D < lim) {
      P.x = e.x - ux * lim;
      P.z = e.z - uz * lim;
      K.wound(s.dps * dt, P.x, 5, P.z, 'カリュブディスの船体に巻き込まれて沈没した');
      if (Math.random() < 0.3) fx.spark(P.x + ux * 30, 9, P.z + uz * 30);
    }
  }

  // 味方の艦と、ほかの敵艦は、船体の外へ押し出す
  function part(e) {
    for (const a of [K.A, ...K.F, ...K.E]) {
      if (a === e || a.dead || a.gone || !'AFsml'.includes(a.k)) continue;
      const D = hyp(a.x - e.x, a.z - e.z) || 1, q = Math.min(R + a.L * 0.3 - D, 2);
      if (q > 0) {
        a.x += ((a.x - e.x) / D) * q;
        a.z += ((a.z - e.z) / D) * q;
      }
    }
  }

  // ───────── 攻撃
  // 自艦との間に陸があるか。出入りは 1 秒続いてから知らせる
  function shade(e, s, dt) {
    const b = Land.hid(e, K.P.x, K.P.z, K.B.t);
    for (const q of e.pt) q.bk = b;
    s.bt = b === (s.bk || 0) ? 0 : (s.bt || 0) + dt;
    if (s.bt > 1) {
      s.bk = b;
      s.bt = 0;
      s.on.shade?.(b);
    }
    if (b) s.vt = Math.max(s.vt, 1.4);
    e.hid = s.veil && s.bk && K.B.t > (s.sn || 0) ? 1 : 0;
    return b;
  }
  function guns(e, s, dt) {
    const l = e.tur.filter((q) => q.hp > 0), n = l.length, P = K.P;
    s.vt -= dt;
    if (s.vt < 0) {
      const o = l.filter((q) => q.on);
      if (o.length) {
        const q = K.pick(o), t = clamp(hyp(P.x - q.x, P.z - q.z) / 420, 3.8, 6.5), k = rnd(0.5, 1),
          w = Math.random() < s.gun.wild ? rnd(140, 240) * (Math.random() < 0.5 ? -1 : 1) : 0;
        G.salvo(q, P.x + P.vx * t * k + rnd(-30, 30) - Math.sin(P.h) * w, P.z + P.vz * t * k + rnd(-30, 30) + Math.cos(P.h) * w, {
          n: 2, gap: 7, r: s.gun.r, dm: s.gun.dm, ck: 0.7, fk: 0.62, T: t, open: 0,
        });
        e.sp += 0.16;
        s.vt = [0, 5.4, 4.8, 4.2, 3.6, 3.1, 2.8][n] * s.gun.rl;
      }
    }
    if (!s.sweep.t || n > s.sweep.n || (s.sw -= dt) > 0) return;
    s.sw = s.sweep.t;
    s.vt = 8;
    sweep(e, s);
  }
  // 回りながら全周へ撒く：着弾の円が、弧を描いて順に並ぶ
  function sweep(e, s) {
    e.goalSp = 1.15;
    UI.alert('敵艦の回転が上昇');
    Snd.play('alarm');
    s.on.sweep?.();
    G.later(e, 2.2, () => {
      const P = K.P, b = Math.atan2(P.z - e.z, P.x - e.x), D = hyp(P.x - e.x, P.z - e.z), d = Math.random() < 0.5 ? 1 : -1, n = 9;
      for (let i = 0; i < n; i++)
        G.later(e, i * 0.3, () => {
          const l = e.tur.filter((q) => q.hp > 0), a = b + d * (i - (n - 1) / 2) * 0.17;
          if (!l.length || e.dying || K.B.over || K.B.cine || s.bk) return;
          G.salvo(l[i % l.length], e.x + Math.cos(a) * D, e.z + Math.sin(a) * D, {
            n: 2, gap: 7, r: s.sweep.r, dm: s.sweep.dm, ck: 0.6, fk: 0.55, T: 4.4, open: 0,
          });
        });
    });
    G.later(e, 6.5, () => { if (s.stage !== 'core') e.goalSp = s.sp * 0.68; });
  }
  // 中央砲：船体ごと向けて撃ち、撃った後に根元が開く
  function central(e, s, dt) {
    const P = K.P, q = e.ctr, c = s.core, b = Math.atan2(P.z - e.z, P.x - e.x), df = wrap(b - e.h), D = hyp(P.x - e.x, P.z - e.z), arm = s.stage === 'arm';
    q.on = Math.abs(df) < 0.12;
    if (!arm && q.keep && (c.hold -= dt) < 0) q.keep = 0;
    s.ct -= dt;
    if (s.ct < 0 && q.on && !e.bk) {
      const t = clamp(D / 420, 3.4, 6), k = rnd(0.6, 1), w = arm && Math.random() < s.gun.wild ? rnd(170, 260) * (Math.random() < 0.5 ? -1 : 1) : 0;
      s.ct = arm ? s.big : c.t;
      G.salvo(q, P.x + P.vx * t * k - Math.sin(P.h) * w, P.z + P.vz * t * k + Math.cos(P.h) * w, { n: 2, gap: 13, r: c.r, dm: c.dm, ck: 1.05, fk: 1.05, T: t });
      e.sp += 0.55;
      W.shake = Math.max(W.shake, 0.8);
      if (arm) q.open = 0;
      else {
        q.open = c.open;
        s.on.open?.((s.no = (s.no || 0) + 1));
      }
    }
    // 撃つ前は、船体ごと相手へ向ける
    if (s.ct < (arm ? 3 : 1.4)) e.goalSp = clamp(Math.abs(df) * 0.8, 0.1, 0.9) * Math.sign(df || 1);
    else if (!arm) e.goalSp = 0.62;
    else if (s.ct > s.big - 1) e.goalSp = s.sp;
  }
  function core(e) {
    const s = e.kary;
    s.stage = 'core';
    s.ct = 4.5;
    e.goalSp = 0.62;
    e.ctr.keep = Math.min(s.core.keep, e.ctr.max * 0.5);
    if (s.from === 'core') return;
    UI.alert('中央砲が動く');
    s.on.core?.();
  }

  // 機雷などで装甲を割る。x z は触れた所（省くと進む側）。割れた時だけ真を返す
  function crack(x, z) {
    const e = me(), s = e && e.kary;
    if (!e || e.dying || s.stage !== 'arm') return false;
    const w = x == null ? e.dr : Math.atan2(z - e.z, x - e.x), a = wrap(w - e.h), c = Math.cos(w), m = Math.sin(w);
    // 割れ目 3 本：縁から内へ、折れながら細くなる
    const l = [-0.34, 0.02, 0.3].map((d, j) => Array.from({ length: 6 }, (_, i) => (
      [R * (0.99 - i * (0.1 + j * 0.012)), a + d * (1 + i * 0.12) + rnd(-0.05, 0.05)])));
    s.crk = { a, t: 0, l, lamp: W.lamp(e.x + c * R, 20, e.z + m * R, 210, [2.2, 0.9, 0.22]) };
    e.lamps.push(s.crk.lamp);
    s.stage = 'gun';
    s.vt = Math.max(s.vt, 5.5);
    s.sw = 9;
    e.goalSp = 0.12;
    e.mute = 0;
    for (const q of e.pt) q.sh = q.keep = 0;
    const px = e.x + c * (R + 4), pz = e.z + m * (R + 4);
    fx.dome(px, pz, 1.5);
    fx.boom(px, 8, pz, 5);
    fx.shards(px - c * 14, 14, pz - m * 14, 18, 60, 160);
    W.lamp(px, 40, pz, 700, [4.4, 2.6, 1.2], 1.2);
    W.shake = Math.max(W.shake, 1.6);
    Snd.at('blast', px, pz, 1.4);
    Snd.at('column', px, pz, 1.4);
    K.B.sl = Math.max(K.B.sl, 0.8);
    G.later(e, 0.12, () => { fx.column(px, pz, 1.5); fx.column(px - m * 40, pz + c * 40, 0.8); });
    for (let i = 0; i < 5; i++)
      G.later(e, 0.35 + i * 0.3, () => {
        e.s.tilt.updateWorldMatrix(true, false);
        const p = deck(e, ...l[i % 3][Math.min(4, i)]);
        fx.boom(p[0], p[1] + 2, p[2], rnd(2, 3.4));
        Snd.at('boom', p[0], p[2], 1.8);
      });
    G.later(e, 6, () => { if (s.stage === 'gun') e.goalSp = s.sp; });
    s.on.crack?.();
    return true;
  }
  // 点が船体に触れているか（機雷の当たりを作戦の側で見る時に使う）
  const touch = (x, z, m = 6) => {
    const e = me();
    return !!e && !e.dying && !e.kary.off && hyp(x - e.x, z - e.z) < R + m;
  };

  // ───────── 毎コマ
  function step(dt) {
    const e = me();
    if (!e) return;
    G.run(e, dt);
    if (me() !== e) return;
    const s = e.kary, P = K.P, B = K.B;
    if (e.dying) return sink(e, s, dt);
    if (s.show && !B.cine) wake();
    const D = hyp(P.x - e.x, P.z - e.z) || 1;
    move(e, s, dt, D);
    G.turrets(dt, 0.5, 1.15);
    if (!e.ctr.i.off) {
      e.ctr.i.a = 0;
      e.ctr.i.o.rotation.y = 0;
    }
    G.fires(dt);
    if (s.lit || s.crk) e.s.tilt.updateWorldMatrix(true, false);
    foam(e, s);
    if (s.crk) seams(e, s, dt);
    part(e);
    if (s.off || B.cine || B.over) return;
    whirl(e, s, dt, D);
    // 弾が当たると、部位の耐久が少し減って戻る。それで「効いていない弾」を数える
    if (s.stage === 'arm' && e.tur.some((q) => q.hp < q.max)) {
      for (const q of e.tur) q.hp = q.max;
      s.on.bounce?.(++s.bn);
    }
    const b = shade(e, s, dt);
    if (D > s.rng) return;
    if (s.stage === 'core') central(e, s, dt);
    else if (!b) {
      guns(e, s, dt);
      if (s.big && s.stage === 'arm') central(e, s, dt);
    }
  }
  function broke(q) {
    const e = me();
    if (!e) return;
    G.broke(q);
    if (me() !== e) return;
    const s = e.kary, n = q.ctr ? 0 : e.tur.filter((p) => p.hp > 0).length;
    e.sp += 0.3;
    s.on.broke?.(q, n);
    if (q.ctr) return dead(e, s);
    if (n === 3) s.on.half?.();
    if (n === 0) G.later(e, 3, () => core(e));
  }
  function dead(e, s) {
    G.down(e);
    if (s.crk) W.lampOff(s.crk.lamp);
    G.later(e, 0.7, () => {
      frame(e, [[300, 60, -260], [210, 160, -260]]);
      G.film(e, 'karySink', s.film, () => s.on.sunk?.());
    });
    s.on.dead?.();
  }
  // 沈む：回転が上がり、火災と爆発の後、渦の中へ下がっていく
  function sink(e, s, dt) {
    if ((e.dw = (e.dw || 0) + dt) < 0.7) return e.s.place(e.x, e.z, (e.h += e.sp * dt), 0, 0, dt);
    e.dt += dt;
    const t = e.dt;
    e.sp += (2.4 * sm(0, 5, t) - e.sp) * dt * 0.8;
    e.h += e.sp * dt;
    e.s.down = (s.crk ? -2.2 : 0) - 1.2 * t - Math.max(0, t - 6) * 7;
    const [p0, r0] = (e.ls ||= [e.s.pitchK || 0, e.s.rollK || 0]), k = Math.exp(-t * 0.5);
    e.s.pitchK = p0 * k;
    e.s.rollK = r0 * k + 0.16 * sm(2, 9, t);
    e.s.place(e.x, e.z, e.h, 0, 0, dt);
    if (t < 6) {
      G.fires(dt);
      if (Math.random() < dt * 5) {
        const p = loc(e, rnd(-70, 70), 14, rnd(-70, 70));
        fx.boom(...p, rnd(2, 4));
        Snd.at('boom', p[0], p[2], 2);
      }
    } else {
      for (const f of e.fires) W.lampOff(f.l);
      e.fires = [];
      const a = e.h + rnd(6.283), q = R * rnd(0.2, 0.95);
      if (Math.random() < dt * (17 - t)) fx.burn(e.x + Math.cos(a) * q, 1, e.z + Math.sin(a) * q, rnd(1.4, 2.6));
    }
    if (t >= 5.6 && !e.blast) {
      e.blast = 1;
      for (let i = 0; i < 7; i++) fx.boom(e.x + rnd(-40, 40), rnd(20, 70), e.z + rnd(-40, 40), rnd(4, 7));
      W.lamp(e.x, 90, e.z, 1500, [6, 4, 2.4], 2);
      // 海面に残る火の明かり。だんだん消える
      W.lamp(e.x, 36, e.z, 460, [3.4, 1.5, 0.45], 13);
      Snd.at('blast', e.x, e.z, 1.4);
      UI.white();
    }
    if (t < 20)
      for (let i = 0; i < 2; i++) {
        const a = rnd(6.283), q = R * rnd(0.95, 1.7), c = Math.cos(a), m = Math.sin(a);
        fx.spray(e.x + c * q, 2, e.z + m * q, -m * 44 - c * 9, rnd(4, 12), c * 44 - m * 9, 1.5);
        if (!i) fx.puff(e.x + c * q, 1.5, e.z + m * q, W.C.gray, 7, 2.2, rnd(1, 7));
      }
    else G.drop(e);
  }

  // ───────── 場面のカメラ。自艦のいる方から見る。陸に埋まる時は、反対側へ振る
  function frame(e, l) {
    const f = { x: e.x, z: e.z, h: Math.atan2(K.P.z - e.z, K.P.x - e.x), sc: 1, alt: 0 };
    e.cam = { f, d: G.side(f, l) };
  }
  // 登場の場面。t 秒、card は題の札を出す秒（0 なら無し）、bolt 1 で稲妻、star は照明弾（夜の作戦では、既定で上がる）。終わると動き出す
  function reveal(o = {}) {
    const e = me();
    if (!e) return;
    const T0 = o.t || 9.4;
    e.hid = e.kary.off = 1;
    e.kary.show = 1;
    frame(e, [[330, 8, -150], [210, 150, -190]]);
    K.cine('karyIn', T0);
    if (o.star ?? K.B.night) G.stars(e, [[0, -190], [40, 210]]);
    if (o.bolt) for (const t of [0.9, 3.1, 5.6]) G.later(e, t, () => W.bolt());
    if (o.card !== 0) G.later(e, o.card || 3.4, () => { if (e.kary.show) UI.card('円形装甲艦・直径 191 m', 'カリュブディス'); });
  }
  function wake() {
    const e = me();
    if (!e) return;
    e.hid = e.kary.off = e.kary.show = 0;
    e.kary.vt = 3;
    e.kary.on.ready?.();
  }
  const CINE = {
    karyIn(u) {
      const e = me();
      if (!e) return;
      const { f, d } = e.cam;
      f.x = e.x;
      f.z = e.z;
      if (u < 0.6) {
        const w = u / 0.6;
        LP(f, 330 - w * 50, 8 + w * 10, -(150 + w * 30) * d, cq);
        cl.set(e.x, 34, e.z);
      } else {
        const w = (u - 0.6) / 0.4;
        LP(f, 210 + w * 60, 150 + w * 26, -(190 - w * 40) * d, cq);
        cl.set(e.x, 6, e.z);
      }
    },
    karySink(u, C) {
      const e = me(), t = C.t;
      if (!e) return;
      LP(e.cam.f, 300 - t * 6, 60 + t * 9, -260 * e.cam.d, cq);
      cl.set(e.x, 26 - Math.min(20, t * 2), e.z);
    },
  };
  const tag = (t) => {
      const e = t.par;
      return e && e.kary && (e.kary.stage === 'arm' ? e.kary.bn > 0 && '弾が効かない' : t.open > 0 && '根元が開いた');
    },
    marks = () => {
      const e = me(), q = e && !e.dying && !e.hid && e.kary.stage === 'core' && e.ctr;
      return q && q.open > 0 && q !== K.B.lock ? [{ x: q.x, z: q.z, y: 74, n: '根元が開いた' }] : [];
    };
  return {
    spawn, step, broke, marks, tag, CINE, crack, touch, reveal, wake,
    impact: G.impact,
    clear: () => G.drop(me()),
    // veil の時に、陸の向こうにいても見えるようにする秒数
    show: (t) => me() && (me().kary.sn = K.B.t + t),
    // 自艦からの距離。いなければ、とても大きい数
    dist: () => (me() ? hyp(me().x - K.P.x, me().z - K.P.z) : 9e9),
    // 途中で数字を変える（v だけ渡すと、近い時の速さも同じになる）
    set: (o) => me() && G.tune(me().kary, o.v != null ? { vn: o.v, ...o } : o),
    get e() { return me(); },
    tab: { broke, marks, tag, CINE, impact: G.impact, tick: step, weak: 2.2 },
  };
};
