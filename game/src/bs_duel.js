// 1 対 1 の駆逐艦：構えを変えながら戦い、囮も使う。陸のある海では、島の陰に入って狙いを切り、出てきた所で撃つ
// 作戦の表に ...D.tab を広げ、open で D.spawn({…}) を呼べば出る。tick を自分で書く時は、中で D.step(dt) を呼ぶ
const BsDuel = (K, Q) => {
  const { W, fx, rnd, clamp, loc } = K;
  // 構え：残りの割合が k 以下になると次へ移る。R 間合い、vm 速さ、gap 砲の間隔、burst 誘導弾か魚雷の間隔、n 誘導弾の数（0 なら撃たない）
  // fish 近い時に魚雷を選ぶ割合、smoke 煙幕の秒、gun 残る砲の数（書かなければ減らない）
  const FORM = [
    { k: 1, R: 1350, vm: 37, gap: 6.4, burst: 24, n: 4, fish: 0.6 },
    { k: 0.62, R: 820, vm: 37, gap: 5.2, burst: 15, n: 5, fish: 0.6, smoke: 5 },
    { k: 0.3, R: 1050, vm: 24, gap: 5.2, burst: 15, n: 5, fish: 0.6 },
  ];
  let e = null, o = {}, on = {};
  const tell = (k, ...a) => on[k]?.(...a), live = () => e && e.du && e.du.B === K.B && K.E.includes(e);

  function clear() {
    if (live()) {
      K.E.splice(K.E.indexOf(e), 1);
      e.s.dispose();
    }
    e = null;
  }
  // flee：この割合まで減ると、煙幕を張って逃げる。0 なら最後まで戦う。exit：逃げて行く先 {x, z}。k：途中からやり直す時の、残りの割合
  // lee：隠れてよい所を選ぶ関数 (x, z) => 真偽、far：隠れる所までの長さ（200 m のます目の数）、veil：1 なら煙幕の間はねらえない
  function spawn({ x = 1700, z = -350, h, cls = 'hound', n = '敵司令駆逐艦', hp = 4600, k = 1, on: f, ...q } = {}) {
    clear();
    on = f || {};
    o = { form: FORM, flee: 0, exit: null, gun: 2, dmg: 8, rl: 3, lob: { n: 3, r: 46, dm: 0.34, ck: 0.5 }, tr: 0.27, val: 5000, sink: 2.4, ...q };
    o = { hide: 1, lee: null, far: 9, veil: 0, stay: [5, 9], show: [14, 20], ...o };
    e = K.foe(cls, x, z, { n, id: cls, nom: 1, ace: 1, boss2: 1, tr: o.tr, val: o.val, mc: 1e9, keep: 1, ...(h == null ? {} : { h }) });
    e.max = hp * DF().hp;
    e.hp = e.max * k;
    e.g = e.g.slice(0, o.gun);
    e.du = { B: K.B, i: -1, wt: 3, ac: 5, tc: 9, md: '', way: [], hd: rnd(...o.show), sm: 0, hf: k < 0.5 };
    e.du.brl = e.g.reduce((a, i) => a + Math.min(3, i.w.brl), 0);
    e.act = act;
    power();
    form(1);
    e.v = e.vm * 0.8;
    return e;
  }
  // dmg は、全部の砲を合わせた 1 斉射の威力。砲の数が違う艦でも、同じ強さになる
  function power() {
    for (const i of e.g) Object.assign(i, { edmg: o.dmg / e.du.brl, erl: o.rl });
  }
  // 残りに合わせて構えを選ぶ。first の時は知らせない
  function form(first) {
    const d = e.du, k = e.hp / e.max;
    let i = 0;
    while (i + 1 < o.form.length && k <= o.form[i + 1].k) i++;
    if (i === d.i) return;
    d.i = i;
    const F = o.form[i];
    e.R = F.R;
    e.vm = F.vm;
    if (F.gun != null) strip(F.gun, first);
    if (first) return;
    if (F.smoke) smoke(F.smoke);
    leave();
    tell('form', i, e);
  }
  // 砲を後ろから n 基まで減らす。やり直しの時は、初めから壊れた状態で出す
  function strip(n, first) {
    for (const i of e.s.items.filter((i) => i.w.k === 'gun' && !i.off).slice(n)) {
      e.fires.push([i.x, i.y, i.z, 1]);
      if (first) i.off = 1;
      else K.lose(e, i, 1.6);
      if (first) i.o.visible = false;
    }
  }
  function smoke(t = 5) {
    e.du.sm = t;
    if (o.veil) e.hid = 1;
    K.SY.cloud(e, 5);
    tell('smoke', e);
  }
  // 陸をよけて行ける海のうち、条件に合う近い所までの道。200 m のます目で、far 歩まで探す
  function route(ok, far = 99, n = 14) {
    const w = n * 2 + 1, from = new Int32Array(w * w).fill(-1), dep = new Uint8Array(w * w), q = [n * w + n];
    const X = (k) => e.x + ((k % w) - n) * 200, Z = (k) => e.z + (((k / w) | 0) - n) * 200;
    from[q[0]] = q[0];
    for (let h = 0; h < q.length; h++) {
      const k = q[h], i = k % w, j = (k / w) | 0;
      if (h && ok(X(k), Z(k))) {
        const r = [];
        for (let c = k; c !== q[0]; c = from[c]) r.unshift([X(c), Z(c)]);
        return r;
      }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const u = i + a, v = j + b, m = v * w + u;
        if (u < 0 || v < 0 || u >= w || v >= w || from[m] >= 0 || Land.sd(X(m), Z(m)) > -90) continue;
        from[m] = k;
        dep[m] = dep[k] + 1;
        if (dep[m] <= far) q.push(m);
      }
    }
    return null;
  }
  const near = (x, z) => Math.hypot(x - K.P.x, z - K.P.z), dark = (x, z) => Land.block(x, z, K.P.x, K.P.z);
  // 隠れる所と、出て行く所。自艦が動くと陰も動くので、数秒ごとに選び直す
  const cover = () => route((x, z) => near(x, z) > 650 && near(x, z) < 2600 && dark(x, z) && (!o.lee || o.lee(x, z)), o.far);
  const open = () => route((x, z) => near(x, z) < 1500 && !dark(x, z)) || route((x, z) => near(x, z) < 2300 && !dark(x, z)) || [];
  function leave() {
    const d = e.du;
    if (d.md !== 'hide') return;
    Object.assign(d, { md: 'out', st: 0, rp: 5, way: open() });
    tell('out', e);
  }
  // 島の陰：しばらく戦うと、山の向こうへ回って狙いを切る。陰から出ると、すぐに撃つ
  function hide(dt) {
    const d = e.du, F = o.form[d.i];
    if (!d.md) {
      if ((d.hd -= dt) > 0) return;
      const r = cover();
      d.hd = 4;
      if (!r) return;
      Object.assign(d, { md: 'hide', way: r, st: 0, un: 0, rp: 5, stay: rnd(...o.stay) });
      tell('hide', e);
    }
    const unseen = Land.hid(e, K.P.x, K.P.z, K.B.t);
    d.st += dt;
    if (unseen) d.un += dt;
    if ((d.rp -= dt) < 0 && d.md === (unseen ? 'out' : 'hide')) {
      d.rp = 5;
      d.way = (unseen ? open() : cover()) || [];
    }
    while (d.way.length > 1 && Math.hypot(d.way[0][0] - e.x, d.way[0][1] - e.z) < 180) d.way.shift();
    const q = d.way[0], r = q ? Math.hypot(q[0] - e.x, q[1] - e.z) : 0;
    e.goal = q ? { x: q[0], z: q[1], vx: 0, vz: 0, site: 1 } : null;
    e.rd = 60;
    e.vm = F.vm;
    if (d.md === 'hide') {
      if (unseen && d.way.length < 2 && r < 190) {
        e.vm = 7;
        d.stay -= dt;
      }
      // 隠れる所がなくなるか、隠れたままの時間が長くなったら出る
      if (d.stay < 0 || d.un > 13 || d.st > 50 || !q) leave();
    } else if (!q || (!unseen && (d.way.length < 2 || near(e.x, e.z) < 1300)) || d.st > 60) {
      Object.assign(d, { md: '', way: [], hd: rnd(...o.show), ac: Math.min(d.ac, 0.6), tc: Math.min(d.tc, 2) });
      e.goal = null;
    }
  }
  function act(e, dt, D) {
    const d = e.du, F = o.form[d.i], P = K.P, k = e.hp / e.max;
    if (o.flee && k <= o.flee) return flee();
    form();
    if (!d.hf && k < 0.5) {
      d.hf = 1;
      tell('half', e);
    }
    d.wt -= dt;
    if (d.wt < 0) {
      d.wt = rnd(4, 8);
      e.side = Math.random() < 0.5 ? -1 : 1;
    }
    if (o.hide && Land.on) hide(dt);
    const blind = e.hid || (Land.on && Land.hid(e, P.x, P.z, K.B.t));
    d.ac -= dt;
    d.tc -= dt;
    if (d.ac < 0 && D < 2400 && !blind) {
      d.ac = F.gap;
      const i = Q.big(e), T = clamp(D / 430, 3.2, 7) * 1.4, q = rnd(-46, 46);
      if (i) K.lob(e, i, P.x + P.vx * T * 0.55 - Math.sin(P.h) * q, P.z + P.vz * T * 0.55 + Math.cos(P.h) * q, o.lob);
    }
    if (d.tc < 0 && D < 2600) {
      const torp = D < 1200 && !blind && Math.random() < (F.fish || 0);
      // 誘導弾を持たない構えでは、近づくまで待つ
      d.tc = torp || F.n ? F.burst : 2;
      if (torp) {
        K.fish(e, P, 3);
        tell('fish', e);
      } else if (F.n) Q.salvo(e, F.n, P);
    }
  }
  // 逃げる道：山の向こうへ入れればそこを通り、無ければ自艦から離れる向きへ走る。行き先がある時は、陸をよけてそちらへ走る
  function away() {
    const P = K.P, g = o.exit, left = (x, z) => Math.hypot(g.x - x, g.z - z);
    const ok = g ? (x, z) => left(x, z) < left(e.x, e.z) - 1600 : (x, z) => near(x, z) > near(e.x, e.z) + 200 && dark(x, z);
    const r = (Land.on && route(ok)) || [], [x, z] = r[r.length - 1] || [e.x, e.z];
    const a0 = g ? Math.atan2(g.z - z, g.x - x) : Math.atan2(e.z - P.z, e.x - P.x);
    let b = a0, bs = -1e9;
    for (let i = -9; i <= 9; i++) {
      const a = a0 + i * 0.16;
      let s = -Math.abs(i) * 0.12;
      if (Land.on) for (let d = 200; d < 3000; d += 200) if (Land.sd(x + Math.cos(a) * d, z + Math.sin(a) * d) > -50) s -= 0.6 - d / 6000;
      if (s > bs) {
        bs = s;
        b = a;
      }
    }
    return [...r.map((q) => [...q, 200]), [x + Math.cos(b) * 6000, z + Math.sin(b) * 6000]];
  }
  // 弾を収めて、ねらえなくする
  function hush() {
    Object.assign(e, { act: null, g: [], goal: null, tru: 1 });
    e.du.off = 1;
    K.tp = K.tp.filter((t) => !t.foe);
  }
  function flee() {
    if (!live() || e.du.off) return;
    hush();
    Object.assign(e, { path: away(), stay: 0, vm: 44 });
    e.du.run = 1e-3;
    smoke(7);
    tell('flee', e);
  }
  function stop() {
    hush();
    e.vm = 0;
    K.sh = K.sh.filter((s) => s.own);
    K.rings = [];
    K.ms = K.ms.filter((m) => m.own);
    if (!e.du.hf) tell('half', e);
    e.du.hf = 1;
    tell('dead', e);
    if (o.sink != null) K.after(o.sink, sink);
  }
  // 止まった艦を沈める。sink: null で出した時は、作戦の側から呼ぶ
  function sink() {
    if (!live() || e.dead) return;
    e.keep = 0;
    K.hurt(e, 99, e.x, 8, e.z, { ally: 1 });
  }
  function step(dt) {
    if (!e) return;
    const d = e.du;
    if (d.B !== K.B) return (e = null);
    if (!K.E.includes(e)) {
      if (!d.end) tell('gone', e, !!d.run);
      d.end = 1;
      return;
    }
    if (d.sm > 0) {
      d.sm -= dt;
      if (d.sm <= 0 && o.veil) e.hid = 0;
      for (let i = 0; i < 3; i++)
        if (Math.random() < dt * 26) {
          const p = loc(e, rnd(-0.5, -0.1) * e.L, 5, rnd(-7, 7));
          fx.puff(p[0], p[1], p[2], i ? W.C.gray : W.C.white, rnd(9, 15), rnd(6, 10), rnd(1, 4));
        }
    }
    if (d.off && !d.run && !e.dead && Math.random() < dt * 16) {
      const p = loc(e, rnd(-0.35, 0.3) * e.L, 9, 0);
      fx.burn(p[0], p[1], p[2], 1.1);
    }
    if (d.run) {
      // 山の陰に入るか、十分に離れてから消す
      const D = near(e.x, e.z);
      d.run += dt;
      e.vm = 46 + clamp(d.run - 8, 0, 12);
      if (D > 3000 || (D > 1100 && d.run > 6 && Land.on && dark(e.x, e.z)) || (d.run > 45 && D > 1900)) e.gone = 1;
    } else if (!d.off && !K.B.over && e.hp <= 2) o.flee ? flee() : stop();
  }
  const view = (e, a, D, y, ly) => {
    K.cq.set(e.x + Math.cos(a) * D, y, e.z + Math.sin(a) * D);
    K.cl.set(e.x, ly, e.z);
  };
  const CINE = {
    dueIn(u) {
      if (e) view(e, e.h + 0.7 - u * 0.55, e.L * (VW() < VH() ? 1.7 : 1.2), 6 + u * 6, 13);
    },
    dueEnd(u, C) {
      if (e) view(e, (C.a0 ??= Math.atan2(K.P.z - e.z, K.P.x - e.x) + 0.7) + C.t * 0.03, e.L * (VW() < VH() ? 2.1 : 1.5), 16 + C.t * 0.3, 10);
    },
  };
  const marks = () => (live() && !e.dead && e.du.off && !e.du.run ? [{ x: e.x, z: e.z, y: 34, n: e.n, c: '#ffd9a0' }] : []);
  const tag = () => false, broke = () => {};
  return {
    spawn, step, broke, marks, tag, CINE, clear, flee, sink, FORM,
    // 作戦の表に ...D.tab で広げる
    tab: { broke, marks, tag, CINE, tick: step },
    // 途中で数字を変える。渡す物は spawn と同じ
    set(p) {
      Object.assign(o, p);
      if (live()) power();
    },
    smoke: (t) => live() && smoke(t),
    // 次の機会を待たずに、島の陰へ向かわせる
    shade: () => live() && !e.du.md && (e.du.hd = 0),
    get e() {
      return live() ? e : null;
    },
    get k() {
      return e ? clamp(e.hp / e.max, 0, 1) : 0;
    },
  };
};
