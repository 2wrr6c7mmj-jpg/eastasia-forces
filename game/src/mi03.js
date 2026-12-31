// 見回りの艇（作戦 3・8 で使う部品）。探照灯を振りながら決まった道を往復し、音や灯りに気付くと見に行く。
// 光を当て続けると自艦を見つけ、照明弾を上げて追ってくる。陸の陰にいれば、光も音も届かない
const Watch = (K, Q) => {
  const { W, fx, clamp, wrap, rnd, mix } = K,
    hyp = Math.hypot;
  // 光の届く長さ（m）、光の幅の半分（rad）、これより速く走ると音で気付かれる速さ（ノット）
  const LB = 490,
    HB = 0.1,
    TH = 12.8;
  const w = () => K.B.wt,
    dist = (e, t = K.P) => hyp(t.x - e.x, t.z - e.z);
  const boats = () => w().l.filter(e => !e.dead && !e.gone);
  // max 失敗になる回数、why 失敗の理由、mus 静かな時の曲、tm 光が当たり続けて見つかるまでの秒、dn 光を外れた時に下がる速さ
  // seen(回) 見つかった時、lose() 見失った時、took() 灯りの方へ向かった時、sky() 照明弾の下にいるか
  // keep() 艇が近づかない船、prey() 自艦のほかに照らされて困る船
  function open(o) {
    K.B.wt = {
      l: [],
      rf: [],
      n: 0,
      s: 0,
      R: 0,
      h: null,
      ht: 0,
      hid: 0,
      q: 0,
      ml: K.P.ml,
      sh: 0,
      max: 3,
      why: '3 回見つかった',
      mus: 'strait',
      tm: 3,
      dn: 0.07,
      seen() {},
      lose() {},
      took() {},
      keep: () => [],
      prey: () => [],
      ...o
    };
  }
  function add(x, z, pts, o) {
    const e = K.foe('haze', x, z, { id: 'haze', n: '見回りの艇', nom: 1, tru: 1, nof: 1, rd: 60, R: 460, vm: 15, v: 10, ...o });
    e.hp = e.max = 110 * DF().hp;
    e.tr = 0.5;
    e.gs = e.g;
    e.g = [];
    e.h = Math.atan2(pts[0][1] - z, pts[0][0] - x);
    e.w = { pts, i: 0, st: 0, t: 0, a: e.h, p: rnd(6), q: rnd(0.5, 0.62), L: LB, l: W.lamp(x, 20, z, 80, [1.9, 1.8, 1.45]), f: null, no: w().l.length };
    w().l.push(e);
    return e;
  }
  // 見に行かせる。f が船やいかだなら、動いても付いていく。t は着いてから照らしている秒。hard は、付いてくる船の列があっても近づく
  function look(e, x, z, t, f, hard) {
    if (e.w.st === 2) end();
    Object.assign(e.w, { st: 1, x, z, t, f: f || null, hard: hard || 0 });
  }
  function back(e) {
    Object.assign(e, { tru: 1, nof: 1, act: null, g: [] });
    e.w.st = e.w.hard = 0;
    e.w.f = null;
  }
  // 見つかった：照明弾が上がり、その艇が撃ちながら追ってくる。近くのもう 1 隻も寄ってくる
  function spot(e) {
    const q = w(),
      B = K.B,
      P = K.P;
    if (q.h === e || B.over) return;
    if (q.h && !q.h.dead) back(q.h);
    q.n++;
    q.s = 0;
    q.h = e;
    q.ht = q.hid = 0;
    e.w.st = 2;
    e.w.f = null;
    K.M.quiet = 0;
    Object.assign(e, { tru: 0, nof: 0, act: Q.atk, g: e.gs, goal: null, vm: 34, ac: 2.5 });
    K.star(e.x, 14, e.z, P.x + P.vx * 4, P.z + P.vz * 4);
    Snd.play('alarm');
    UI.alert(`見つかった　${q.n}／${q.max}`);
    if (q.n >= q.max) return K.fail(q.why);
    B.sl = 0.5;
    Snd.music('fight', 0.8);
    q.seen(q.n);
    q.dir = open8();
    q.rt = 4;
    K.after(3, () => {
      if (K.B === B && !B.over && q.h) K.raid(4, q.dir, 2900, { just: 1, f: 0, sp: 0.4 });
    });
    const o = boats()
      .filter(b => b !== e && b.w.st < 2)
      .sort((a, b) => dist(a) - dist(b))[0];
    if (o && dist(o) < 1500) look(o, P.x, P.z, 6);
  }
  // 沖まで山に遮られない向き
  function open8() {
    const P = K.P;
    let b = null;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU,
        x = P.x + Math.cos(a) * 2700,
        z = P.z + Math.sin(a) * 2700,
        v = (Land.on && (Land.block(P.x, P.z, x, z) || Land.sd(x, z) > 0) ? 0 : 1) + rnd(0.5);
      if (!b || v > b[0]) b = [v, a];
    }
    return b[1];
  }
  // 沖の敵艦からの砲撃。見つかっている間だけ、着弾の円が先に出て落ちてくる
  function shells() {
    const P = K.P,
      q = w(),
      T = 4.4 * DF().rt,
      D = 3000,
      sx = P.x + Math.cos(q.dir) * D,
      sz = P.z + Math.sin(q.dir) * D,
      x = P.x + P.vx * T * 0.6 + rnd(-50, 50),
      z = P.z + P.vz * T * 0.6 + rnd(-50, 50);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + rnd(1),
        r = 10 + i * 13;
      K.shell({
        sx,
        sy: 20,
        sz,
        ex: x + Math.cos(a) * r,
        ey: 0,
        ez: z + Math.sin(a) * r,
        T: T * rnd(0.97, 1.03),
        H: 520,
        v: D / T,
        dmg: 1,
        big: 1,
        dm: 0.28,
        ck: 0.5,
        cal: 203,
        w: 3
      });
    }
    K.rings.push({ x, z, r: 46, t: 0, T });
    W.skyFlash(0, sx - P.x, sz - P.z, 60, [1, 0.5, 0.2], 1);
    Snd.at('boom', P.x + Math.cos(q.dir) * 1500, P.z + Math.sin(q.dir) * 1500, 0.7);
  }
  // 追うのをやめる。沈めて終わった時は、見失ったとは言わない
  function end(sunk) {
    const q = w(),
      e = q.h;
    if (!e) return;
    q.h = null;
    q.q = 8;
    q.s = 0;
    q.ml = K.P.ml;
    q.sh = K.B.shot;
    K.M.quiet = 1;
    K.I.fire = 0;
    if (!e.dead && !e.gone) back(e);
    Snd.music(q.mus, 2);
    if (!sunk) q.lose();
  }
  // いかだの灯りを点ける所。横か後ろを見ていれば、その向き。前を見ていれば、近い艇を自艦から引き離せる所を選ぶ
  function spotFor() {
    const P = K.P,
      D = 640,
      d = wrap(K.cam.yaw - P.h),
      e = near(1500);
    const sea = a => {
      for (let r = D; r > 220; r -= 60) {
        const x = P.x + Math.cos(a) * r,
          z = P.z + Math.sin(a) * r;
        if (!Land.on || Land.sd(x, z) < -80) return [x, z, r];
      }
      return null;
    };
    if (Math.abs(d) > 0.7) {
      const q = sea(K.cam.yaw);
      if (q) return q;
    }
    let b = null;
    for (let i = 0; i < 14; i++) {
      const a = P.h + (i / 14) * TAU,
        q = sea(a);
      if (!q) continue;
      let v = (q[2] / D) * 1.6 - Math.cos(a - P.h) * 0.8;
      if (e) v += Math.min(2, Math.abs(wrap(Math.atan2(q[1] - e.z, q[0] - e.x) - Math.atan2(P.z - e.z, P.x - e.x)))) * 1.1 - hyp(q[0] - e.x, q[1] - e.z) / 2200;
      if (!b || v > b[0]) b = [v, q];
    }
    return b ? b[1] : [P.x, P.z];
  }
  // 灯りを付けた救命いかだを流す。離れてから灯りが点く
  function raft() {
    const P = K.P,
      [x, z] = spotFor(),
      a = Math.atan2(z - P.z, x - P.x),
      m = Q.put(new K.T.Group());
    P.chn--;
    P.dcd = P.dcm = 9;
    Snd.play('click');
    m.add(Q.mesh('raft', '#c65a1c', 0.021));
    m.visible = false;
    w().rf.push({ x, z, t: 0, m, l: null });
    fx.splash(P.x + Math.cos(a) * 26, P.z + Math.sin(a) * 26, 1);
    UI.mark('いかだを流した', 1);
  }
  // いかだを流すとよい時（ボタンが点滅する）：追われているか、近くに艇がいて、灯りの付いたいかだが無い
  const ready = () => {
    const q = w();
    return !!q && !q.rf.length && (!!q.h || !!near(620) || q.prey().some(f => boats().some(e => e.w.f === f && dist(e, f) < 900))) ? 1 : 0;
  };
  // 離れた所で灯りが点き、近い艇 2 隻がそちらへ向かう
  function rafts(dt) {
    const q = w(),
      B = K.B;
    for (const f of q.rf) {
      f.t += dt;
      f.x += dt * 1.4;
      f.z -= dt * 0.8;
      f.m.position.set(f.x, W.height(f.x, f.z) - 0.4, f.z);
      f.m.rotation.set(Math.sin(B.t * 1.1) * 0.1, f.t * 0.2, Math.sin(B.t * 0.9) * 0.1);
      if (!f.l && f.t > 3.6) {
        f.l = W.lamp(f.x, 7, f.z, 74, [3.4, 1.5, 0.4]);
        f.m.visible = true;
        Snd.play('ok', 0.6);
        const l = boats()
          .filter(e => dist(e, f) < 1250 && !(e.w.f && e.w.f.keep))
          .sort((a, b) => dist(a, f) - dist(b, f))
          .slice(0, 2);
        const l2 = l.length
          ? l
          : boats()
              .filter(e => dist(e, f) < 1250)
              .sort((a, b) => dist(a, f) - dist(b, f))
              .slice(0, 2);
        for (const e of l2) look(e, f.x, f.z, 13, f);
        if (l2.length) q.took();
      }
      if (f.l) {
        const k = ((f.t * 1.6) | 0) % 2 ? 1 : 0.25;
        Object.assign(f.l, { x: f.x, z: f.z, k });
        fx.dot(f.x, 6, f.z, [18 * k, 8 * k, 2 * k], 8, 0.05);
      }
      if (f.t > 60) f.gone = 1;
      if (f.gone) {
        W.lampOff(f.l);
        f.m.visible = false;
      }
    }
    if (q.rf.some(f => f.gone)) q.rf = q.rf.filter(f => !f.gone);
  }
  // 光の中にいるか。r は船の長さから決める余裕
  function lit(e, t, r) {
    const m = e.w,
      d = dist(e, t);
    if (d > m.L + r * 0.6) return 0;
    return Math.abs(wrap(Math.atan2(t.z - e.z, t.x - e.x) - m.a)) < HB + Math.min(0.5, r / d) ? 1 : 0;
  }
  // 光の帯。灯りの方を向くほど、まぶしく見える
  function beam(e) {
    const m = e.w,
      [x, y, z] = K.loc(e, 4, 11, 0),
      c = Math.cos(m.a),
      s = Math.sin(m.a),
      L = m.L,
      P = r => [x + c * r, mix(y, 2, r / LB), z + s * r];
    for (const [a, wd, k] of [
      [L, 40, 0.0032],
      [L * 0.8, 17, 0.006],
      [L * 0.4, 7, 0.012]
    ])
      W.line(...P(a), x, y, z, wd, k, k * 0.97, k * 0.84);
    const v = W.cam.position,
      g = Math.pow(Math.max(0, Math.cos(Math.atan2(v.z - z, v.x - x) - m.a)), 70);
    fx.dot(x + c * 3, y, z + s * 3, [7 + 40 * g, 6.6 + 38 * g, 5.4 + 32 * g], 8 + 24 * g, 0.05);
    const [lx, , lz] = P(m.on ? Math.max(30, Math.min(L, m.on) - 42) : L * 0.8);
    Object.assign(m.l, { x: lx, y: m.on ? 40 : 24, z: lz, k: m.on ? 3 : 1 });
  }
  function step(dt) {
    const B = K.B,
      P = K.P,
      q = w();
    if (!q) return;
    const kn = P.v / K.KN,
      run = !B.cine && !B.over,
      l = boats(),
      keep = q.keep(),
      prey = q.prey();
    // 速く走るほど、音が遠くまで届く
    q.R += ((kn > TH ? 260 + (kn - TH) * 62 : 0) - q.R) * Math.min(1, dt * 2.5);
    q.lit = q.ear = 0;
    let up = 0,
      by = null;
    if (q.q > 0) q.q -= dt;
    for (const e of l) {
      const m = e.w,
        d = dist(e),
        dark = Land.on && Land.hid(e, P.x, P.z, B.t, 'wk');
      let gx,
        gz,
        vm = 15,
        to;
      if (run && !q.h && q.q <= 0 && !dark && d < q.R && !(m.f && !m.f.keep)) {
        if (!m.st) q.ear = 1;
        look(e, P.x, P.z, 7);
      }
      if (m.st === 2) {
        to = Math.atan2(P.z - e.z, P.x - e.x);
      } else if (m.st === 1) {
        if (m.f) {
          m.x = m.f.x;
          m.z = m.f.z;
          if (m.f.gone) back(e);
        }
        gx = m.x;
        gz = m.z;
        const D = hyp(gx - e.x, gz - e.z);
        vm = D > 210 ? 25 : 8;
        to = Math.atan2(gz - e.z, gx - e.x) + (m.f ? 0 : Math.sin(B.t * 1.2 + m.p) * 0.55);
        if (D < 260) m.t -= dt;
        if (m.t < 0) {
          if (m.f && !m.f.keep) m.f.gone = 1;
          back(e);
        }
      } else {
        const p = m.pts[m.i];
        [gx, gz] = p;
        if (hyp(gx - e.x, gz - e.z) < 120) m.i = (m.i + 1) % m.pts.length;
        to = e.h + Math.sin(m.p + B.t * m.q) * 1.05;
      }
      if (m.st < 2) {
        // 付いてくる船の列には近づかず、光も向けない
        for (const f of keep) {
          const D = dist(e, f),
            a = Math.atan2(f.z - e.z, f.x - e.x),
            da = wrap(to - a);
          if (D < 500 && !(m.f && m.f.keep) && !m.hard) {
            gx = e.x - Math.cos(a) * 400;
            gz = e.z - Math.sin(a) * 400;
            vm = 20;
          }
          if (m.f !== f && !m.hard && D < LB + 120 && Math.abs(da) < 0.42) to = a + (da < 0 ? -0.42 : 0.42);
        }
        e.vm = vm;
        e.goal = { x: gx, z: gz, site: 1 };
      }
      m.a = wrap(m.a + clamp(wrap(to - m.a), -1.2 * dt, 1.2 * dt));
      m.L = LB;
      m.on = 0;
      if (Land.on)
        for (const k of [0.15, 0.3, 0.45, 0.6, 0.8, 1])
          if (Land.sd(e.x + Math.cos(m.a) * LB * k, e.z + Math.sin(m.a) * LB * k) > 5) {
            m.L = LB * k;
            break;
          }
      if (!dark && lit(e, P, P.L * 0.2)) {
        m.on = d;
        q.lit = 1;
        if (m.st < 2 && 1 > up) {
          up = 1;
          by = e;
        }
      } else if (!dark && d < 120 && m.st < 2 && up < 0.7) {
        up = 0.7;
        by = e;
      }
      for (const f of prey)
        if (lit(e, f, f.L * 0.3)) {
          m.on = dist(e, f);
          f.lt = B.t;
          if (run && (f.wv = (f.wv || 0) + dt / 5) >= 1) {
            f.wv = 0;
            back(e);
            spot(e);
          }
        }
      beam(e);
    }
    for (const f of prey) if (!(B.t - f.lt < 0.3)) f.wv = Math.max(0, (f.wv || 0) - dt * 0.06);
    rafts(dt);
    if (!run) return;
    ring(q.R);
    if (q.h) {
      const e = q.h;
      q.ht += dt;
      if ((q.rt -= dt) < 0) {
        q.rt = 6.5;
        shells();
      }
      q.hid = e.dead || (Land.on && e.wk) ? q.hid + dt : 0;
      if (e.dead || e.gone || q.hid > 4 || q.ht > 26) end(e.dead || e.gone);
      return;
    }
    // 岸に触れると、その音で近くの艇が集まる
    if (B.grd > (q.gr || 0) + 5) {
      q.gr = B.grd;
      q.ear = 1;
      for (const e of l
        .filter(e => e.w.st < 2 && dist(e) < 1700)
        .sort((a, b) => dist(a) - dist(b))
        .slice(0, 2))
        look(e, P.x, P.z, 10, null, 1);
    }
    if (q.ear && B.t > (q.et || 0)) {
      q.et = B.t + 9;
      UI.alert('音に気付かれた');
      if (!q.t1) {
        q.t1 = 1;
        UI.tip('点線の輪が、音の届く所。12 ノットまで落とすと消える');
      }
    }
    // 自分から撃つと、すぐに場所が知られる
    if ((B.shot > q.sh || P.ml < q.ml) && q.q <= 0) {
      const e = l.slice().sort((a, b) => dist(a) - dist(b))[0];
      if (e) return spot(e);
    }
    q.sh = B.shot;
    q.ml = P.ml;
    // 同じ所に長く止まっていると、艇が調べに来る
    if (hyp(P.x - (q.px ?? 1e9), P.z - q.pz) > 100) {
      q.px = P.x;
      q.pz = P.z;
      q.still = 0;
    }
    q.still += dt;
    if (q.still > 27) {
      q.still = 12;
      const e = near(2600);
      if (e) {
        look(e, P.x, P.z, 9, null, 1);
        if (!q.st1) {
          q.st1 = 1;
          UI.tip('同じ所に長く止まっていると、艇が調べに来る');
        }
      }
    }
    if (q.q > 0) return;
    // 照明弾の下にいる間は、離れた艇からも見える
    if (q.sky && up < 0.3 && q.sky()) {
      const e = near(1400);
      if (e) {
        up = 0.3;
        by = e;
        q.lit = 1;
      }
    }
    if (up && !(q.s > 0) && q.lit) UI.alert('光が当たっている');
    q.s = clamp(q.s + (up ? ((up * dt) / (q.tm * (K.P.air ? 1.6 : 1))) * Math.sqrt(DF().dm) : -dt * q.dn), 0, 1);
    if (q.s >= 1 && by) spot(by);
  }
  // 音の届く所を、海面に点線の輪で描く
  function ring(R) {
    if (R < 60) return;
    const P = K.P;
    for (let i = 0; i < 44; i += 2) {
      const a = (i / 44) * TAU,
        b = ((i + 1) / 44) * TAU,
        x0 = P.x + Math.cos(a) * R,
        z0 = P.z + Math.sin(a) * R,
        x1 = P.x + Math.cos(b) * R,
        z1 = P.z + Math.sin(b) * R;
      W.line(x0, 2 + W.height(x0, z0), z0, x1, 2 + W.height(x1, z1), z1, 1.7, 0.22, 0.16, 0.07, 0);
    }
  }
  const near = R =>
    boats()
      .filter(e => e.w.st < 2 && !(e.w.f && !e.w.f.keep) && dist(e) < R)
      .sort((a, b) => dist(a) - dist(b))[0] || null;
  // T 秒後の艇の場所の見積もり。自動操縦が使う
  const soon = (e, T) => {
    const g = e.goal || e,
      d = hyp(g.x - e.x, g.z - e.z) || 1,
      u = Math.min(1, (e.vm * T) / d);
    return [e.x + (g.x - e.x) * u, e.z + (g.z - e.z) * u];
  };
  // 自動操縦：向き 7 つと速さ 3 つを 20 秒先まで見積もり、光に近づかずに進める組を選ぶ。way(x, z) は、その場所の良さ（m）
  function plan(way) {
    const P = K.P,
      L = boats().filter(e => e.w.st < 2 && dist(e) < 1700),
      slow = (TH - 0.9) * K.KN,
      dm = Math.min(3000, ...L.map(e => dist(e))),
      fast = clamp((TH + (dm * 0.72 - 260) / 62) * K.KN, slow, 38),
      s0 = way(P.x, P.z);
    let b = null;
    for (const v of [0, slow, fast])
      for (let i = -3; i < 4; i++) {
        const h = Math.atan2(...(q => [q[1] - P.z, q[0] - P.x])(way(P.x, P.z, 1))) + i * 0.5;
        let x = P.x,
          z = P.z,
          u = P.v,
          w = P.h,
          c = 0;
        for (let T = 1; T <= 20; T++) {
          u += (v - u) * 0.35;
          w += clamp(wrap(h - w), -0.12, 0.12);
          x += Math.cos(w) * u;
          z += Math.sin(w) * u;
          if (Land.on && Land.sd(x, z) > -70) c += 1.5;
          if (T % 3 === 0)
            for (const e of L) {
              const [a, d] = soon(e, T),
                D = hyp(a - x, d - z);
              if (D < LB + 70) c += ((1.15 - D / (LB + 70)) * (e.w.f ? 0.7 : 1)) / (1 + T * 0.04);
            }
        }
        c -= ((way(x, z) - s0) / 340) * 1.5 + (i ? 0 : 0.04);
        if (!b || c < b[0]) b = [c, P.x + Math.cos(h) * 600, P.z + Math.sin(h) * 600, v];
        if (!v) break;
      }
    return [b[1], b[2], { thr: b[3] / (P.c.kn * K.KN) }];
  }
  // 近い艇 2 隻の印。色で、何をしているかが分かる。画面の外の矢は、いちばん近い 1 隻だけ
  const marks = () => [
    ...w()
      .rf.filter(f => f.l)
      .map(f => ({ x: f.x, z: f.z, y: 12, n: 'いかだ', c: '#7fd0ff', a: 0.8 })),
    ...boats()
      .filter(e => dist(e) < 1500)
      .sort((a, b) => dist(a) - dist(b))
      .slice(0, 2)
      .map((e, i) => {
        const m = e.w,
          k = m.st === 2 ? 3 : m.st === 1 ? (m.f && !m.f.keep ? 1 : 2) : 0;
        return {
          x: e.x,
          z: e.z,
          y: 26,
          n: ['見回りの艇', 'いかだへ', '探している', '追ってくる'][k],
          c: ['#ffd27a', '#7fd0ff', '#ff9d5c', '#ff6a5a'][k],
          a: k === 1 ? 0.7 : 1,
          ar: !i && dist(e) < 950 && k !== 1
        };
      })
  ];
  // レーダーに、光の向き・いかだ・音の輪を描く
  function rad(g) {
    const q = w(),
      P = K.P;
    if (!q) return;
    for (const e of boats()) {
      const m = e.w;
      g.fillStyle = m.st === 2 ? 'rgba(255,120,90,.55)' : 'rgba(255,238,170,.5)';
      g.beginPath();
      g.moveTo(e.x, e.z);
      g.arc(e.x, e.z, m.L, m.a - HB * 1.5, m.a + HB * 1.5);
      g.fill();
    }
    for (const f of q.rf)
      if (f.l) {
        g.fillStyle = '#ffb45c';
        g.beginPath();
        g.arc(f.x, f.z, 34, 0, 7);
        g.fill();
      }
    if (q.R > 60) {
      g.strokeStyle = '#ffc14d';
      g.lineWidth = 40;
      g.setLineDash([90, 70]);
      g.beginPath();
      g.arc(P.x, P.z, q.R, 0, 7);
      g.stroke();
      g.setLineDash([]);
    }
  }
  // 作戦の後の場面：艇と光を消す
  const clear = () => {
    const q = w();
    for (const e of q.l) {
      W.lampOff(e.w.l);
      e.gone = 1;
    }
    q.l = [];
    q.rf = [];
    q.h = null;
    q.R = 0;
  };
  const bar = () => {
    const q = w(),
      f = Math.max(0, ...q.prey().map(f => f.wv || 0));
    return [q.h ? 1 : Math.max(q.s, f), `　見つかった ${q.n}／${q.max}`];
  };
  return { open, add, look, back, spot, step, raft, ready, near, marks, rad, bar, plan, clear, busy: () => !!w().h, LB, TH };
};

// 作戦 3「慶良間の水路」：灯りを消して、島の間を北へ抜ける。光と音を避け、浅瀬に止まった 3 番船から艇を引き離す
Story.add(3, (K, Q, t) => {
  const { W, clamp, wrap } = K,
    WT = Watch(K, Q),
    hyp = Math.hypot,
    my = () => K.B.my;
  // 水路の真ん中を通る線。フェリーとシリウスは、自艦の進み具合に合わせて、この線の上を付いてくる
  const LN = [
    [640, 2700],
    [620, 1560],
    [640, 900],
    [540, 250],
    [500, -250],
    [760, -720],
    [1230, -1120],
    [1310, -1600],
    [1190, -2150],
    [1080, -2900]
  ];
  const SG = [];
  {
    let s = 0;
    for (let i = 1; i < LN.length; i++) {
      const [a, b] = LN[i - 1],
        [c, d] = LN[i],
        l = hyp(c - a, d - b);
      SG.push([a, b, (c - a) / l, (d - b) / l, l, s]);
      s += l;
    }
  }
  const S1 = 1240,
    S2 = 2700,
    S3 = 4700,
    FIRST = 280,
    GAP = 205;
  const raw = s => {
    const g = SG.find(g => s < g[5] + g[4]) || SG[SG.length - 1],
      u = s - g[5];
    return [g[0] + g[2] * u, g[1] + g[3] * u];
  };
  // 線の上の点と向き。曲がり角は丸める
  const at = s => {
    const [a, b] = raw(s - 70),
      [c, d] = raw(s + 70),
      [e, f] = raw(s);
    return [(a + c) / 4 + e / 2, (b + d) / 4 + f / 2, Math.atan2(d - b, c - a)];
  };
  const prog = (x, z) => {
    let b = 1e9,
      r = 0;
    for (const [a, c, dx, dz, l, s] of SG) {
      const u = clamp((x - a) * dx + (z - c) * dz, 0, l),
        d = hyp(a + dx * u - x, c + dz * u - z);
      if (d < b) {
        b = d;
        r = s + u;
      }
    }
    return r;
  };
  const left = () => Math.max(0, S3 - prog(K.P.x, K.P.z));
  // 付いてくる船の列。3 番船が止まっている間は、後ろの船も待つ
  function train(dt, now) {
    const g = my();
    g.s = Math.max(g.s, prog(K.P.x, K.P.z));
    g.side += ((g.stuck ? 1 : 0) - g.side) * Math.min(1, dt * 0.35);
    for (const f of [...g.f, K.A]) {
      const k = f === K.A ? 4 : f.no,
        m = f === K.A ? g.a : f.m;
      let to = g.s - FIRST - k * GAP;
      if (g.stuck && k > 1) to = g.stuck - (k - 2) * GAP;
      if (now) {
        m.u = to;
        m.v = 14;
      } else {
        m.v += (clamp((to - m.u) * 0.11, 0, 25) - m.v) * dt * 0.6;
        m.u += m.v * dt;
      }
      const [x, z, h] = at(m.u),
        o = k === 2 ? g.side * 85 : 0;
      f.x = x + Math.sin(h) * o;
      f.z = z - Math.cos(h) * o;
      f.h = now ? h : f.h + wrap(h - (k === 2 ? g.side * 0.16 : 0) - f.h) * Math.min(1, dt * 1.5);
      f.v = m.v;
      f.vx = Math.cos(f.h) * m.v;
      f.vz = Math.sin(f.h) * m.v;
      if (f !== K.A) f.s.place(f.x, f.z, f.h, f.v, k === 2 ? g.side * 0.035 : 0, dt);
    }
  }
  // 見回りの艇がそばにいない時を待って、機関長の話を流す
  const calmly = (n = 0) =>
    Q.at(n ? 2.5 : 0, () => {
      if (my().cap) return;
      if (WT.near(430) || WT.busy() || !UI.quiet()) return n < 30 && calmly(n + 1);
      my().cap = 1;
      t.run('cap');
    });
  const COL = ['#1f3a5c', '#2c5a4a', '#5c2f2a', '#3b3f58'];

  return {
    sky: 'night',
    land: ['kerama'],
    quiet: 1,
    cpMax: 2,
    rr: 1500,
    decN: 'いかだ',
    decOk: WT.ready,
    dec: WT.raft,
    rad(g) {
      g.strokeStyle = 'rgba(127,208,255,.75)';
      g.lineWidth = 46;
      g.setLineDash([110, 90]);
      g.beginPath();
      for (let s = my().s; s < S3 + 500; s += 120) {
        const [x, z] = at(s);
        s === my().s ? g.moveTo(x, z) : g.lineTo(x, z);
      }
      g.stroke();
      g.setLineDash([]);
      WT.rad(g);
    },
    gl: { 1: ['灯りを消して、水路を北へ', '12 ノットまでなら音が届かない'], 2: ['3 番船から艇を引き離す', 'いかだか、自艦の音で引き付ける'] },
    open(ph) {
      const P = K.P,
        B = K.B,
        [x, z, h] = at(ph > 1 ? S2 : S1);
      K.M.quiet = 1;
      W.U.uAmp.value = 0.38;
      W.U.uFog.value = 0.00009;
      Object.assign(P, { x, z, h, v: 15 });
      P.chn = [8, 6, 5][S.df ?? 1] || 6;
      K.I.thr = K.I.thrS = 11.8 / P.c.kn;
      B.my = { s: ph > 1 ? S2 : S1, f: [], a: { u: 0, v: 0 }, side: 0, stuck: 0, T: 0 };
      B.my.f = [0, 1, 2, 3].map(i => {
        const f = K.friend(merc('f:ferry', COL[i]), 0, 0, { n: `フェリー ${i + 1} 番船`, no: i, neu: 1, keep: 1, hp: 9999, max: 9999, m: { u: 0, v: 0 } });
        f.stp = () => {};
        return f;
      });
      WT.open({
        seen: n => t.run('seen.' + (n - 1)),
        lose: () => t.run('lose'),
        took: () => {
          if (!my().tk) {
            my().tk = 1;
            t.run('took');
          }
        },
        keep: () => [...my().f, K.A],
        prey: () => (my().stuck ? [my().f[2]] : [])
      });
      if (ph < 2)
        WT.add(130, 960, [
          [1060, 900],
          [230, 1030]
        ]);
      WT.add(740, 350, [
        [60, 130],
        [980, 420]
      ]);
      WT.add(-230, -420, [
        [930, -260],
        [-260, -420]
      ]);
      WT.add(400, -1010, [
        [1150, -640],
        [300, -1060]
      ]);
      WT.add(1500, -1500, [
        [1050, -1500],
        [1900, -1560]
      ]);
      train(0, 1);
    },
    // 島の影と、海面をなでる光を、高い所から見る
    CINE: {
      isle(u) {
        const p = VW() < VH();
        Q.eye(250 + u * 110, 96 - u * 26, 2790 - u * 260, 650 - u * 20, p ? 6 : -4, 1650 - u * 220);
      },
      // 浅瀬に止まった 3 番船と、後ろに付いているシリウス
      reef(u) {
        const f = my().f[2],
          p = VW() < VH(),
          a = f.h - 0.62 + u * 0.14,
          D = p ? 235 : 165,
          k = p ? -30 : -70;
        Q.eye(f.x + Math.cos(a) * D, 12 + u * 7, f.z + Math.sin(a) * D, f.x + Math.cos(f.h) * k, 13, f.z + Math.sin(f.h) * k);
      }
    },
    cineEnd(k) {
      if (k === 'isle') K.cine('in', 4);
    },
    tick(dt) {
      const B = K.B,
        P = K.P,
        g = B.my;
      train(dt);
      WT.step(dt);
      // 何も狙っていない時のカメラは、進む先を向く。3 番船が止まった時だけ、近づいて来る艇を向く
      const f = g.f[2],
        e = g.stuck && g.T > 27 && B.wt.l.filter(e => !e.dead && e.w.f === f).sort((a, b) => hyp(a.x - f.x, a.z - f.z) - hyp(b.x - f.x, b.z - f.z))[0],
        [x, z] = e ? [e.x, e.z] : at(prog(P.x, P.z) + 900);
      B.last = { x, z };
      if (g.stuck && Math.random() < dt * 5) {
        const p = K.loc(f, f.L * 0.44, 1, Math.random() * 16 - 8);
        W.fx.wash(p[0], p[2]);
      }
      // 東の空に、沖縄本島の戦いの光
      B.my.fk = Math.max(0, (B.my.fk || 0) - dt * 1.6);
      if (Math.random() < dt * 0.35) {
        B.my.fk = 0.5 + Math.random() * 0.5;
        Snd.at('boom', P.x + 2300, P.z + 300, 0.25);
      }
      W.skyFlash(1, 3000, 500, 90, [0.34, 0.15, 0.06], 0.35 + B.my.fk);
    },
    ap() {
      const P = K.P,
        g = my(),
        s = prog(P.x, P.z),
        slow = 11.9 / P.c.kn;
      if (WT.busy()) return [...at(s + 350).slice(0, 2), { thr: slow }];
      return WT.plan((x, z, go) => (go ? at(s + 330) : Math.min(prog(x, z), g.stuck ? g.stuck + 1000 : 1e9)));
    },
    marks: () => {
      const g = my(),
        s = prog(K.P.x, K.P.z),
        [x, z] = at(Math.min(S3, s + 620)),
        f = g.f[2];
      return [
        { x, z, y: 22, n: s + 620 >= S3 ? '水路の出口' : '進む道', c: '#7fd0ff', a: 0.75, ar: !WT.busy() },
        ...(g.stuck ? [{ x: f.x, z: f.z, y: 34, n: f.n, c: (f.wv || 0) > 0.35 ? '#ff8d7a' : '#ffc14d', v: 1 - (f.wv || 0), ar: 1 }] : []),
        ...WT.marks()
      ];
    },
    bar: WT.bar,
    PH: {
      1: {
        goal: () => `水路を北へ抜ける　出口まで ${Math.max(0.1, left() / 1852).toFixed(1)} マイル`,
        enter() {
          K.A.hold = 1;
          Snd.music('strait');
          K.cine('isle', 7.4);
          Q.seq([
            [1, () => t.run('go', null, 1)],
            [17, () => t.run('light')],
            [
              25,
              () => {
                t.run('raft');
                UI.tip('「いかだ」を押すと、艇を遠くの灯りへ引き付けられる');
              }
            ],
            [44, () => calmly()]
          ]);
        },
        step() {
          const B = K.B;
          if (!B.done && !B.cine && !WT.busy() && my().s >= S2) {
            B.done = 1;
            K.go(2);
          }
        }
      },
      2: {
        goal: () =>
          my().stuck ? `3 番船から艇を引き離す　離れるまで ${Math.max(1, Math.ceil(my().T))} 秒` : `水路の出口へ　あと ${Math.max(0.1, left() / 1852).toFixed(1)} マイル`,
        enter(re) {
          const g = my(),
            f = g.f[2];
          K.A.hold = 1;
          if (re) Snd.music('strait');
          g.stuck = f.m.u;
          g.T = 40;
          K.P.chn = Math.max(K.P.chn, 4);
          K.cine('reef', 5.4);
          t.run('ground', null, 1);
          Q.at(5.6, () => {
            const D = e => hyp(e.x - f.x, e.z - f.z),
              l = K.B.wt.l.filter(e => !e.dead && D(e) > 850).sort((a, b) => D(a) - D(b));
            l.slice(0, 2).forEach((e, i) =>
              Q.at(i * 9, () => {
                if (!e.dead && e.w.st < 2 && g.stuck) WT.look(e, f.x, f.z, 99, f);
              })
            );
          });
          Q.at(15, () => UI.tip('12 ノットより速く走ると、音で艇が寄ってくる'));
        },
        step(dt) {
          const B = K.B,
            g = my();
          if (g.stuck && !B.cine && (g.T -= dt) < 0) {
            g.stuck = 0;
            g.f[2].wv = 0;
            for (const e of B.wt.l) if (e.w.f === g.f[2]) WT.back(e);
            t.run('free', null, 1);
            Snd.play('ok');
            UI.mark('3 番船　離れた', 1);
            Q.at(9, () => calmly());
          }
          if (!B.done && !g.stuck && !WT.busy() && g.s >= S3) {
            B.done = B.fin = 1;
            Snd.music(null, 3);
            Q.at(1.5, () => K.go(3));
          }
        }
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B,
            g = my();
          B.tEnd ||= B.t;
          UI.fade(1);
          K.after(1.4, () => {
            if (K.B !== B) return;
            const [x, z, h] = at(5900);
            WT.clear();
            K.put(K.P, { x, z, h, v: 15 });
            K.I.thr = K.I.thrS = 11.8 / K.P.c.kn;
            g.s = 5900;
            train(0, 1);
            UI.fade(0);
            Q.calm(t.say('end'), null, { c: ['23 時 50 分', '慶良間の北'], o: g.f[0], a: h + 1.1, d: VW() < VH() ? 470 : 330, y: 24, thr: K.I.thr });
          });
        },
        step() {}
      }
    }
  };
});
