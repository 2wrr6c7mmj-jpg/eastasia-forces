// 機雷：自艦・味方・敵の艦・規格外艦のどれが触れても爆発する。敵の艦は、こちらが置いた機雷をよけない。
// 敵の機雷は、近づくまで印もレーダーの点も出ない。自分で置いた物は初めから見える。作戦の表の tick から step を呼ぶ
const BsMine = (K, Q) => {
  const { W, T, fx, rnd, clamp, after, loc } = K;
  // レーダーと照準に出す 1 個分の札の、絵の無い本体
  const stub = () => {
    const mat = { userData: { u: { uHit: { value: 0 }, uChar: { value: 0 } } } };
    return { root: new T.Group(), tilt: null, mat, items: [], place() { }, dispose() { } };
  };
  const box = () => ((K.B.bs ||= {}).mine ||= { l: [], near: [], ships: [], halt: [], t: 0, on: null });
  const all = () => K.B?.bs?.mine?.l || [];
  const tell = (m, k, ...a) => (m.on || box().on)?.[k]?.(...a);

  // ───────── 置く・片付ける
  // own 自分で置いた物、dmg 自艦への威力、fd 味方の船への威力、yd 部位のある規格外艦の、いちばん近い部位への威力
  // see 印が出る距離、rad 船体からこの間（m）まで近づくと爆発する、tru 1 なら砲で撃てない、drop 1 なら置いた時に水しぶき、on この 1 個だけの知らせ
  // kin 1 なら、敵の艦は触れない（敷いた側は、場所を知っている）
  function put(x, z, o = {}) {
    const b = box(), m = { dmg: 170, fd: 150, yd: 900, see: 250, rad: 5, own: 0, tru: 0, ...o, x, z, seen: 0, e: null };
    // 自分で置いた物は、自艦が離れるまで自艦には反応しない
    m.safe = m.own ? 1 : 0;
    if (m.own) show(m);
    if (m.drop) { fx.splash(x, z, 1.8); Snd.at('splash', x, z, 1); }
    b.l.push(m);
    b.t = 0;
    return m;
  }
  // まとめて置き直す。l は [x,z] の列、ほかは put と同じ。やり直しの時も、これで初めの形に戻る
  function spawn({ l = [], on = null, ...o } = {}) {
    clear();
    box().on = on;
    return l.map(([x, z]) => put(x, z, o));
  }
  function clear() {
    for (const m of all().slice()) cut(m);
    if (K.B?.bs) K.B.bs.mine = null;
  }
  function cut(m) {
    const b = box(), i = b.l.indexOf(m), j = b.near.indexOf(m);
    if (i >= 0) b.l.splice(i, 1);
    if (j >= 0) b.near.splice(j, 1);
    m.off = 1;
    if (m.e) Object.assign(m.e, { dead: 1, gone: 1 });
  }
  // 見つけた物を、レーダーと照準に出す。自分の物は撃つ相手にしない。長さを負にして、敵の舵がよける相手にもしない
  function show(m) {
    m.seen = 1;
    const L = m.own ? -1e4 : 9;
    m.e = {
      k: 'n', x: m.x, z: m.z, h: 0, v: 0, vx: 0, vz: 0, alt: -2, gy: 2, hp: 8, max: 8, L, B: 9, top: 7, sc: 1, val: 30, n: '機雷', fires: [],
      tru: m.own || m.tru ? 1 : 0, lt: 1, stp(e) { if (e.dead) e.gone = 1; }, s: stub(),
    };
    K.E.push(m.e);
  }

  // ───────── 毎コマ
  // 触れる相手。海面すれすれを飛ぶ機体（fly）と、潜っている艦は触れない
  function ships() {
    const l = K.E.filter(e => !e.dead && !e.gone && !e.hid && !e.dying && !e.fly && 'smlu'.includes(e.k));
    // 演出の間は、自艦と味方は傷つかない
    if (K.B.cine) return l;
    l.push(K.P);
    if (K.A && !K.A.out && K.A.s.root.visible) l.push(K.A);
    for (const f of K.F) if (!f.dead && !f.gone) l.push(f);
    return l.concat(Mob.live());
  }
  function step(dt) {
    const B = K.B, b = B.bs?.mine;
    if (!b) return;
    const P = K.P;
    // 近くに船がいる物だけを、毎コマ見る
    if ((b.t -= dt) < 0) {
      b.t = .25;
      b.ships = ships();
      b.near = b.l.filter(m => b.ships.some(a => Math.hypot(a.x - m.x, a.z - m.z) < a.L * (a.sc || 1) * .5 + 70));
    }
    let n = 0;
    for (const m of b.l) {
      const d = Math.hypot(m.x - P.x, m.z - P.z);
      if (m.safe && d > P.L * .5 + 45) m.safe = 0;
      if (!m.seen && d < m.see) { show(m); tell(m, 'found', m); }
      if (d < (m.own ? 2600 : 700) && n++ < 124) W.prop('mine', m.x, W.height(m.x, m.z) + .5, m.z, 1, 0, 0, 4.2);
    }
    for (const m of b.l.slice()) if (m.e && m.e.dead) { cut(m); tell(m, 'swept', m); }
    if (!B.over) {
      shy(b.ships, dt);
      for (const m of b.near.slice()) {
        const a = b.ships.find(a => !(a === P && m.safe) && !(m.kin && a.k !== 'F' && a !== P && K.E.includes(a)) && !(B.cine && !'smlu'.includes(a.k))
          && !a.dead && !a.gone && K.inside(a, m.x, 1, m.z, m.rad));
        if (a) blow(m, a);
      }
    }
    for (const e of b.halt) list(e, dt);
    b.halt = b.halt.filter(e => !e.dead && !e.gone);
  }
  // 味方の艦は、場所の分かっている機雷を横へよける。決まった跡をなぞる船（trk 1）は、よけない
  function shy(l, dt) {
    const b = box();
    for (const a of l) {
      if (a === K.P || a.trk || !(a === K.A || a.mob || K.F.includes(a)) || !(a.v > 1)) continue;
      const c = Math.cos(a.h), s = Math.sin(a.h), L = a.L * (a.sc || 1) * .5, w0 = a.B * (a.sc || 1) * .5 + 24;
      for (const m of b.l) {
        if (!m.seen) continue;
        const dx = m.x - a.x, dz = m.z - a.z, f = dx * c + dz * s, w = -dx * s + dz * c;
        if (f < -L || f > L + 170 || Math.abs(w) > w0) continue;
        const q = (w > 0 ? -1 : 1) * 10 * dt;
        a.x -= s * q;
        a.z += c * q;
      }
    }
  }

  // ───────── 爆発
  function blow(m, a) {
    cut(m);
    fx.boom(m.x, 4, m.z, 2.6);
    fx.column(m.x, m.z, .7);
    Snd.at('column', m.x, m.z, .8);
    const o = { own: m.own ? 1 : 0, ally: m.own ? 0 : 1 };
    if (a === K.P) K.wound(m.dmg, m.x, 0, m.z, '機雷に触れて沈没した', 'to');
    else if (a === K.A) smoke(a);
    else if (a.mob || K.F.includes(a)) K.hitF(a, m.fd * DF().dm, m.x, 2, m.z);
    else if (a.mine) a.mine(m);
    else if (a === K.Y) part(a, m, o);
    else if (a.k === 'u') K.AS.hit(a, a.boss2 ? a.max * .1 : a.max * 1.2, m.own ? K.P : null);
    else if (a.k === 's') K.hurt(a, 9e4, m.x, 3, m.z, { ...o, ap: 1 });
    else {
      // 大きい艦：大きく壊れて止まる。規格外艦は、傷だけを受けて足が鈍る
      K.hurt(a, a.max * (a.boss2 ? .15 : a.k === 'm' ? .62 : .48), m.x, 3, m.z, { ...o, ap: 1 });
      if (a.boss2) a.v *= .3;
      else if (!a.dead) stop(a);
    }
    tell(m, 'hit', a, m);
  }
  // 部位のある規格外艦：いちばん近い部位が傷む
  function part(e, m, o) {
    let q = null, bd = 1e9;
    for (const p of e.tl?.() || []) if (p.hp > 0 && p.x != null) { const d = Math.hypot(p.x - m.x, p.z - m.z); if (d < bd) { bd = d; q = p; } }
    e.v *= .4;
    if (q) K.hurt(e, m.yd, q.x, q.y, q.z, { ...o, pt: q, ap: 1 });
  }
  // 足が止まり、少し沈んで傾く。沈めるには、もう一度撃つ
  function stop(e) {
    Object.assign(e, { vm: 0, tr: (e.tr || 0) * .15, stuck: 1, dip: Math.random() < .5 ? 1 : -1 });
    e.fires.push([rnd(-.25, .25) * e.L, 8, 0, 1.2], [rnd(-.35, .1) * e.L, 8, 0, .8]);
    box().halt.push(e);
  }
  function list(e, dt) {
    const s = e.s, k = Math.min(1, dt * .5);
    s.down = e.down = (e.down || 0) + (-e.top * .09 - (e.down || 0)) * k;
    s.pitchK = (s.pitchK || 0) + (.022 * e.dip - (s.pitchK || 0)) * k;
  }
  // 僚艦は沈まない。足が落ちて、しばらく煙を引く
  function smoke(a) {
    a.v *= .35;
    for (let i = 0; i < 26; i++) after(i * .35, () => {
      if (K.A !== a || a.out) return;
      const p = loc(a, 20, 8, 0);
      fx.burn(p[0], p[1], p[2], .9);
    });
  }

  // ───────── 作戦の表へ渡す物
  const marks = () => {
    const P = K.P, o = [];
    for (const m of all()) {
      const d = Math.hypot(m.x - P.x, m.z - P.z);
      if (m.own ? d < 1300 : m.seen && d < m.see * 1.5 && m.e !== K.B.lock) {
        o.push({ x: m.x, z: m.z, y: 6, n: '機雷', d, ...(m.own ? { c: '#a9f0cf', a: clamp(1.25 - d / 1300, .3, .9) } : {}) });
      }
    }
    return o.sort((a, b) => a.d - b.d).slice(0, 12);
  };
  return {
    put, spawn, clear, cut, step, marks, broke() { }, tag() { }, CINE: {},
    // 残りの数。own を渡すと、自分の物か敵の物だけを数える
    left: own => all().filter(m => own == null || !!m.own === !!own).length,
    // 残っている自分の機雷の場所。次の作戦へ渡す時に使う
    list: () => all().filter(m => m.own).map(m => [Math.round(m.x), Math.round(m.z)]),
    get l() { return all(); },
  };
};
