// 電磁砲：敵の艦に載せる部品。赤い線で狙いを見せ、線が止まってから一瞬で届く。撃った後は艦内が停電し、動きも撃ち返しも止まる
// 作戦の表に ...R.tab を広げ、R.spawn({…}) で艦ごと出すか、R.mount(敵, {…}) で手持ちの敵に載せる。tick を自分で書く時は、中で R.step(dt) を呼ぶ
// 載せる専用の艦。2 番目の砲塔の場所に電磁砲を置き、前の砲塔は線の邪魔になるので載せない
Foe.C.dorn = {
  ...Foe.C.hata,
  n: 'クレリン級電磁砲搭載艦',
  p: Foe.C.hata.p.filter((p) => p[1] !== 0.38).map((p) => (p[1] === 0.28 ? ['x:rail', 0.28, 0, {}, { s: 1.5 }] : p)),
};
const BsRail = (K, Q) => {
  const { W, fx, rnd, clamp, wrap, loc } = K;
  // 秒で書いた値は「ふつう」の長さ。warn は線が出てから撃つまで、lock はそのうち線が動かない間、dark は停電の間
  // lock は、全長 170 m の艦が全速で線を横切れば抜けられる長さ。前の作戦の 0.55 では、どう動いても当たっていた
  const DEF = { gap: [8, 10.5], first: 7, warn: 3.3, lock: 2.2, dark: 5, dmg: 170, rng: 3000 };
  let L = [];
  const tell = (e, k, ...a) => e.rl.on[k]?.(...a);

  // 線が山に当たる所までの長さ
  function reach(x, y, z, a, D) {
    if (!Land.on) return D;
    const c = Math.cos(a), s = Math.sin(a);
    for (let d = 100; d < D; d += 40) {
      const u = x + c * d, v = z + s * d;
      if (Land.sd(u, v) > 0 && Land.y(u, v) > y + ((6 - y) * d) / D) return d;
    }
    return D;
  }
  function turn(e, i, g, dt) {
    const [x, , z] = loc(e, i.x, i.y, i.z), w = wrap(Math.atan2(g.z - z, g.x - x) - e.h - i.yaw - i.a);
    i.a = wrap(i.a + clamp(w, -0.8 * dt, 0.8 * dt));
    i.o.rotation.y = -(i.yaw + i.a);
  }
  function shoot(e, g, x, y, z) {
    const r = e.rl, c = Math.cos(r.a), s = Math.sin(r.a), F = reach(x, y, z, r.a, 3400);
    for (const [w, k] of [[5, 0.5], [1.6, 2.6]]) W.line(x, y, z, x + c * F, 5, z + s * F, w, 0.6 * k, 0.85 * k, k, 1);
    for (let d = 70; d < Math.min(F, 2400); d += 70) fx.puff(x + c * d, 6 - d * 0.0014 + rnd(-1, 1), z + s * d, W.C.white, 4, 1.3, 2);
    fx.muzzle(x, y, z, c, s, 3.4);
    W.lamp(x, y, z, 220, [2, 3.4, 5], 0.3);
    Snd.at('blast', x, z, 0.5);
    const px = g.x - x, pz = g.z - z, al = px * c + pz * s, hd = g.h - r.a;
    const off = Math.abs(pz * c - px * s), half = g.L * 0.45 * Math.abs(Math.sin(hd)) + g.B * 0.5, hit = al > 0 && al < F && off < half;
    if (hit) {
      // 艦首か艦尾の端をかすめた時は、半分の威力
      const dmg = r.dmg * (off > half * 0.7 ? 0.5 : 1), x1 = x + c * al, z1 = z + s * al;
      fx.boom(x1, 9, z1, 2.2);
      fx.spark(x1, 10, z1);
      if (g === K.P) K.wound(dmg, x1, 8, z1, '電磁砲の直撃で沈没した');
      else K.hitF(g, dmg);
    } else if (F < 3400) fx.boom(x + c * F, Land.y(x + c * F, z + s * F) + 3, z + s * F, 1.6);
    else if (al > 0) fx.column(x + c * (al + 160), z + s * (al + 160), 0.5);
    e.open = r.dark;
    r.dk = 1;
    tell(e, 'fire', !!hit, e);
    tell(e, 'dark', e);
  }
  // 毎コマ：ねらう → 線を出す → 線を止める → 撃つ
  function aim(e, dt) {
    const r = e.rl, i = r.gun, g = (r.aim && r.aim()) || K.P;
    if (i.off || g.dead) return;
    const T = DF().rt, [x, y, z] = K.muzzle(i), d = Math.hypot(g.x - x, g.z - z);
    if (!(r.s && r.t < r.lock * T)) turn(e, i, g, dt);
    r.c -= dt;
    if (!r.s) {
      if (r.c > 0 || d > r.rng || (Land.on && Land.block(x, z, g.x, g.z))) return;
      r.s = 1;
      r.t = r.warn * T;
      if (g === K.P) UI.alert('電磁砲　照準線から退避');
      Snd.play('alarm');
      tell(e, 'charge', e);
    }
    r.t -= dt;
    const still = r.t < r.lock * T;
    // 止まった後も、撃つ艦は動いている。海の上のねらった 1 点を通し続ける
    if (!still) r.q = [g.x, g.z];
    r.a = Math.atan2(r.q[1] - z, r.q[0] - x);
    // 動いている間は細く、止まってからは、撃つまでにだんだん明るくなる
    const k = still ? 1.3 - (0.7 * r.t) / (r.lock * T) : 0.35, F = reach(x, y, z, r.a, 3400);
    W.line(x, y, z, x + Math.cos(r.a) * F, 6, z + Math.sin(r.a) * F, 1.3, 0.9 * k, 0.2 * k, 0.12 * k);
    fx.dot(x, y, z, [0.5, 0.8, 1], 10 + (1 - r.t / (r.warn * T)) * 20, 0.05);
    if (r.t > 0) return;
    r.s = 0;
    r.c = rnd(...r.gap);
    shoot(e, g, x, y, z);
  }

  // 手持ちの敵に載せる。gun を渡さなければ、電磁砲の形をした砲か、先頭の砲を使う
  function mount(e, o = {}) {
    const g = e.s.items.filter((i) => i.w.k === 'gun' && !i.off), was = e.act;
    const gun = o.gun || g.find((i) => i.p.t === 'x:rail') || g[0];
    if (!gun) return e;
    e.rl = { ...DEF, on: {}, ...o, gun, B: K.B, s: 0, t: 0, a: 0 };
    e.rl.c = e.rl.first;
    e.g = (e.g || []).filter((i) => i !== gun);
    e.act = (e, dt, d) => {
      was?.(e, dt, d);
      aim(e, dt);
    };
    L.push(e);
    return e;
  }
  // 電磁砲を載せた艦を 1 隻出す
  function spawn({ x = 2500, z = 0, h, hp = 1300, cls = 'dorn', R = 1750, vm = 17, n, on, ...o } = {}) {
    const e = K.foe(cls, x, z, { nom: 1, R, vm, v: vm * 0.7, id: cls, ...(n ? { n } : {}), ...(h == null ? {} : { h }) });
    e.hp = e.max = hp * DF().hp;
    return mount(e, { ...o, on: on || {} });
  }
  function step(dt) {
    L = L.filter((e) => {
      const r = e.rl;
      if (r.B !== K.B) return false;
      if (e.dead) {
        if (!r.dd) tell(e, 'dead', e);
        r.dd = 1;
        if (K.E.includes(e)) return true;
        tell(e, 'gone', e);
        return false;
      }
      if (!r.hf && e.hp < e.max * 0.5) {
        r.hf = 1;
        tell(e, 'half', e);
      }
      if (!r.dk) return true;
      if (!(e.open > 0)) {
        r.dk = 0;
        tell(e, 'back', e);
      } else if (Math.random() < dt * 5) {
        const p = loc(e, rnd(-0.35, 0.35) * e.L, 12, rnd(-6, 6));
        fx.spark(p[0], p[1], p[2], W.C.blue);
      }
      return true;
    });
  }
  function clear() {
    for (const e of L)
      if (e.rl.B === K.B) {
        const i = K.E.indexOf(e);
        if (i >= 0) K.E.splice(i, 1);
        e.s.dispose();
      }
    L = [];
  }
  const CINE = {
    // 斜め前の低い所から、砲塔と船体を見上げる
    railIn(u) {
      const e = L[L.length - 1] || K.P, a = e.h + 0.62 - u * 0.4, D = e.L * (VW() < VH() ? 1.5 : 1.05) * (1.1 - u * 0.15);
      K.cq.set(e.x + Math.cos(a) * D, 8 + u * 12, e.z + Math.sin(a) * D);
      K.cl.set(e.x, 16, e.z);
    },
  };
  const marks = () => L.filter((e) => !e.dead && e.open > 0 && e !== K.B.lock).map((e) => ({ x: e.x, z: e.z, y: 58, n: '停電中', br: 1 }));
  const tag = (t) => t.rl && t.open > 0 && '停電中', broke = () => {};
  return {
    spawn, step, broke, marks, tag, CINE, clear, mount,
    // 作戦の表に ...R.tab で広げる
    tab: { broke, marks, tag, CINE, tick: step },
    // 途中で数字を変える。艦を渡さなければ、載せた艦の全部
    set: (p, e) => L.forEach((a) => (!e || a === e) && Object.assign(a.rl, p)),
    get list() {
      return L;
    },
    get e() {
      return L[0] || null;
    },
  };
};
