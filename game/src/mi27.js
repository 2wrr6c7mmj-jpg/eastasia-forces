// 作戦 27「沖縄沖海戦」：各国の 30 隻のうち、左側の 8 隻を率いる。自艦がねらって撃つ敵を、7 隻が一緒に撃つ。前衛 → 電磁砲の艦 → 本隊と旗艦
Story.add(27, (K, Q, t) => {
  const { W, T, fx, clamp, rnd, wrap } = K, R = BsRail(K, Q), hyp = Math.hypot;
  // 左側の 7 隻：[形, 呼び名, 前, 右]。隊列の向きから見た場所
  const LEFT = [
    ['L-JP-cls-akizuki', 'うすづき 艦長', 150, -235], ['L-JP-cls-mogami', 'しまんと 艦長', 210, 245], ['L-KR-cls-KDX-II', 'ランタン', 440, -440], ['L-US-cls-DDG51-III', '友軍艦', 480, 460],
    ['L-KR-cls-KDX-III-B2', '友軍艦', 10, -650], ['L-JP-cls-murasame', '友軍艦', 60, 670], ['L-US-cls-DDG51-III', '友軍艦', -250, 330]
  ];
  // 敵の主力 24 隻のうち、自分たちが戦うのは 12 隻。残りの 12 隻は遠くの絵で、SINK の秒に 5 隻が沈む
  const ALL = 24, SINK = [34, 66, 98, 126, 152];
  const my = () => K.B.my, now = (k, v) => Q.tell(t.say(k, v)), alive = l => l.filter(e => !e.dead && !e.gone && !e.out).length;
  const left = () => ALL - my().k - my().e2.filter(q => q.dead).length, big = () => K.E.filter(e => !e.dead && !e.gone && !e.tru && 'ml'.includes(e.k));

  // ───────── 左側の 8 隻
  function squad() {
    const P = K.P; return LEFT.map(([id, n, u, w], i) => {
      const a = Q.mate(id, { n, nm: 1, no: i, slot: [u, w], x: P.x + u, z: P.z + w, h: 0, v: 14, hp: 9e9, max: 9e9, om: 0 }); a.stp = sail; K.fitOut(a); return a;
    });
  }
  // 自艦が撃つと 3 秒ほど、同じ敵を 7 隻が撃つ。ねらう敵を替えれば、7 隻も替える
  function command(dt) {
    const B = K.B, P = K.P, m = my(), e = B.lock; if (B.shot > m.shot || P.ml < m.ml) m.ft = 3; m.shot = B.shot; m.ml = P.ml; m.ft -= dt;
    if (e && !e.dead && 'sml'.includes(e.k)) m.tg = e; else if (m.tg && (m.tg.dead || m.tg.gone || m.tg.tru)) m.tg = null;
    const g = m.tg || big()[0]; if (g) m.fh += clamp(wrap(Math.atan2(g.z - P.z, g.x - P.x) - m.fh), -.05 * dt, .05 * dt);
  }
  function sail(a, dt) {
    const B = K.B, P = K.P, m = my(), c = Math.cos(m.fh), s = Math.sin(m.fh), [u, w] = a.slot, tx = P.x + c * u - s * w, tz = P.z + s * u + c * w, d = hyp(tx - a.x, tz - a.z);
    let be = d > 90 ? Math.atan2(tz - a.z, tx - a.x) : m.fh, v = clamp(P.v + (d - 80) * .12 * Math.cos(wrap(be - a.h)), 5, 54);
    for (const o of [P, ...m.s]) if (o !== a) {
      const q = hyp(o.x - a.x, o.z - a.z); if (q > (o.L + a.L) * .62 + 30) continue; be = Math.atan2(a.z - o.z, a.x - o.x); if (o === P) v = Math.min(v, 14);
    }
    a.om += (clamp(wrap(be - a.h), -.17, .17) - a.om) * dt * .9; a.h += a.om * dt; a.v += (v - a.v) * dt * .4;
    a.vx = Math.cos(a.h) * a.v; a.vz = Math.sin(a.h) * a.v; a.x += a.vx * dt; a.z += a.vz * dt; a.s.place(a.x, a.z, a.h, a.v, -a.om * .35, dt);
    if (B.over || B.cine) return; guns(a, dt); if ((a.uc -= dt) > 0) return; a.uc = rnd(3.2, 4.6);
    const q = K.ms.find(q => !q.own && !q.lost && (q.eng || 0) < 1 && q.t > .8 && hyp(q.x - a.x, q.z - a.z) < 1700); if (q) K.vls(a, q);
  }
  function guns(a, dt) {
    const m = my(), e = m.tg; if (!e) return; const D = hyp(e.x - a.x, e.z - a.z), q = D / 480, px = e.x + e.vx * q, pz = e.z + e.vz * q;
    for (const i of a.s.items) {
      if (i.w.k !== 'gun' || i.off) continue; i.cd -= dt; const [wx, , wz] = K.loc(a, i.x, i.y, i.z), f = wrap(Math.atan2(pz - wz, px - wx) - a.h - i.yaw - i.a);
      i.a = wrap(i.a + clamp(f, -1.2 * dt, 1.2 * dt)); i.o.rotation.y = -(i.yaw + i.a); if (m.ft < 0 || i.cd > 0 || Math.abs(f) > .2 || D > 3300) continue;
      i.cd = rnd(1.7, 2.5); const [x, y, z] = K.muzzle(i), s = 10 + D * .011;
      K.shell({ sx: x, sy: y, sz: z, ex: px + rnd(-s, s), ey: 5, ez: pz + rnd(-s, s), v: 480, dmg: 12, spl: 4, own: 1, ally: 1, cal: 127, w: 1.3 });
      fx.muzzle(x, y, z, (px - x) / D, (pz - z) / D, 1.1); Snd.at('gun', a.x, a.z, .7);
    }
  }

  // ───────── 真ん中と右側の 22 隻と、遠くの敵 12 隻。絵だけ
  function far(ph) {
    const a = Array.from({ length: 22 }, (_, i) => ({ k: 'xdd', x: (i * 137 % 420) - 300, z: 1290 + i * 205, h: (i % 5 - 2) * .1, v: 5, r: i }));
    const e = Array.from({ length: 12 }, (_, i) => ({ k: i % 3 ? 'xef' : 'xec', x: 2620 + (i * 211 % 560), z: 1150 + i * 395, h: Math.PI / 2 + (i % 3 - 1) * .16, v: 5, r: i * 1.7 }));
    for (const i of [7, 2, 10].slice(0, [0, 0, 1, 3][ph])) e[i].dead = e[i].gone = 1; return [a, e];
  }
  // 沈む順番。数は SINK に合わせる
  const ORDER = [7, 2, 10, 4, 8];
  function sinkFar() {
    const m = my(), q = m.e2[ORDER.find(i => !m.e2[i].dead)]; if (!q) return;
    q.dead = 1; q.dt = 0; fx.tower(q.x, q.z, 230, .8); fx.boom(q.x, 12, q.z, 3); Snd.at('blast', q.x, q.z, 1);
  }
  function show(q, dt) {
    if (q.dead) { q.dt += dt; if (q.dt > 26) q.gone = 1; } else { q.x += Math.cos(q.h) * q.v * dt; q.z += Math.sin(q.h) * q.v * dt; }
    const T0 = K.B.t, o = q.dead ? { y: -q.dt * q.dt * .05, up: q.dt * .012, roll: q.dt * .02 } : { up: Math.sin(T0 * .5 + q.r) * .007, roll: Math.sin(T0 * .4 + q.r) * .014 };
    Q.paint(q.k, q.x, q.z, q.h, o); if (q.hot > 0) q.hot -= dt;
    if (Math.random() < dt * (q.dead ? 9 : q.hot > 0 ? 5 : 0)) fx.burn(q.x + rnd(-36, 36), 11, q.z + rnd(-8, 8), q.dead ? 1.6 : 1.2);
  }
  function fight(dt) {
    const B = K.B, m = my(), t0 = B.t + m.t0; for (const q of m.a2) show(q, dt); for (const q of m.e2) if (!q.gone) show(q, dt);
    if (B.ph < 4 && SINK.some(s => t0 >= s && t0 - dt < s)) sinkFar();
    // 撃ち合い：近い相手どうしで砲弾が飛ぶ
    if ((m.fc -= dt) > 0 || B.ph > 3) return; m.fc = rnd(.1, .3); const u = Math.random() < .6, live = l => l.filter(q => !q.dead), a = K.pick(live(u ? m.a2 : m.e2)); if (!a) return;
    const g = live(u ? m.e2 : m.a2).sort((p, q) => Math.abs(p.z - a.z) - Math.abs(q.z - a.z))[Math.random() * 2 | 0]; if (!g) return;
    const hit = Math.random() < .22, s = hit ? 12 : 80; shot(a, g.x + rnd(-s, s), g.z + rnd(-s, s), { own: u ? 1 : 0, cb: (x, z) => { if (hit) { fx.boom(x, 11, z, 1.5); g.hot = 7; } } });
  }
  // 艦の中央から、大きな砲弾を 1 発
  function shot(a, x, z, o) {
    const D = hyp(x - a.x, z - a.z) || 1, dx = (x - a.x) / D, dz = (z - a.z) / D, X = a.x + dx * 40, Z = a.z + dz * 40;
    fx.muzzle(X, 14, Z, dx, dz, 1.6); K.shell({ sx: X, sy: 14, sz: Z, ex: x, ey: 4, ez: z, v: 430, dmg: 0, spl: 3, ally: 1, cal: 203, w: 2, ...o });
  }

  // ───────── 敵
  // g を渡すと、その船を攻める。mate は、左側の 7 隻のうちの 1 隻
  const spread = (l, x, g) => { const P = K.P; return Q.wave(l.map(([id, dx, dz, q]) => [id, P.x + x + dx, clamp(P.z, -500, 500) + dz, q]), { g }); }, mate = () => K.pick(my().s);
  // 敵は、左側の 7 隻のまわりにも弾を落とす
  function harass(dt) {
    const m = my(), B = K.B; if (B.cine || B.over || (m.hc -= dt) > 0) return; m.hc = rnd(.5, 1.1); const l = big(), e = l.length && K.pick(l), a = K.pick(m.s);
    if (e && hyp(a.x - e.x, a.z - e.z) < 3200) shot(e, a.x + rnd(-70, 70), a.z + rnd(-70, 70), {});
  }
  function rail() {
    // 3 回に 1 回は、自艦の代わりに味方をねらう
    const P = K.P, m = my(), on = { fire: () => { m.ra = Math.random() < .33 ? K.pick(m.s) : null; } };
    const e = m.rl = R.spawn({ x: P.x + 2450, z: clamp(P.z, -500, 500) + 260, h: Math.PI, hp: 5000, first: 8, aim: () => m.ra || K.P, on }); now('rail');
    Q.cut(3.2, 1.1, (q, l, u) => { const a = e.h + .62 - u * .3; q.set(e.x + Math.cos(a) * 250, 10 + u * 8, e.z + Math.sin(a) * 250); l.set(e.x, 17, e.z); });
  }
  // 旗艦の砲は、ほかの巡洋艦より間を空けて撃つ
  const slow = (e, dt) => Q.atk(e, dt * .6);
  // 右側を押している 2 隻。レッドオークのまわりにいる
  function right() {
    const P = K.P, m = my(), a = m.al, z = clamp(P.z + 1750, 1500, 2500);
    K.put(a, { x: P.x + 260, z: z + 320, h: 0, v: 8 }); a.path = [[a.x + 9000, a.z]]; a.pi = 0; now('help'); UI.tip('「目標」を押すと、攻撃目標が切り替わる');
    m.r = Q.wave([['okoze', P.x + 1350, z], ['hata', P.x + 1650, z + 420, { hp: 1500 }]], { g: () => a }); for (const e of m.r) e.rt = 1;
  }
  // 1 隻沈めると、残りはレッドオークが沈め、旗艦も撃ち始める
  function relieve() {
    const m = my(), B = K.B; if (m.th) return; m.th = 1; now('thanks');
    for (const e of m.r) if (!e.dead) Q.at(5, () => { if (K.B === B && !e.dead) { fx.tower(e.x, e.z, 200, .7); K.hurt(e, 9e4, e.x, 8, e.z, { own: 1, ally: 1 }); } });
  }
  function support(dt) {
    const m = my(), e = m.fl; if (!m.th || !e || e.tru || (m.sc -= dt) > 0) return; m.sc = rnd(1.4, 2.2); shot(m.al, e.x + rnd(-30, 30), e.z + rnd(-30, 30), { dmg: 34, spl: 6, own: 1 });
  }
  // 旗艦は、耐久が 3 割になると傾いて止まる
  function lame(e, dt) {
    e.ll = Math.min(1, (e.ll || 0) + dt * .09); e.v += (1.5 - e.v) * dt * .3; e.x += Math.cos(e.h) * e.v * dt; e.z += Math.sin(e.h) * e.v * dt; e.vx = e.vz = 0;
    e.s.place(e.x, e.z, e.h, e.v, .34 * e.ll, dt);
    for (let i = 0; i < 2; i++) if (Math.random() < dt * 9) { const p = K.loc(e, rnd(-.35, .3) * e.L, 14, rnd(-6, 6)); fx.burn(p[0], p[1], p[2], rnd(1.2, 2.2)); }
    if (Math.random() < dt * 4) fx.puff(e.x + rnd(-20, 20), 26, e.z + rnd(-20, 20), W.C.dark, 16, 12, 9);
  }
  function stop(e) {
    const B = K.B, m = my(); if (B.done) return; B.done = B.fin = 1; m.k++; m.n = ALL - left(); Object.assign(e, { tru: 1, out: 1, act: null, g: [], stp: lame }); B.score += 3000; UI.pop(3000);
    fx.tower(e.x, e.z, 260, .9); fx.shards(e.x, 20, e.z, 16, 70, 190); Snd.at('blast', e.x, e.z, 1.2); Q.still(9); now('flag'); B.ins = null;
    Q.cut(3.6, 1.1, (q, l, u) => { const a = e.h + 1.1 - u * .3; q.set(e.x + Math.cos(a) * 330, 26 + u * 10, e.z + Math.sin(a) * 330); l.set(e.x, 22, e.z); });
    K.ms = K.ms.filter(q => q.own); K.sh = K.sh.filter(s => s.own); K.rings = []; Snd.music(null, 4); Q.at(9, () => K.go(4));
    for (const e of K.E) if (e.k === 'a') { e.away = 99; e.ah = 0; } else if (!e.dead && !e.out) Object.assign(e, { tru: 1, act: null, g: [], goal: null, vm: 30, path: [[e.x + 6000, e.z]] });
  }
  // 攻撃機 8 機：TOT のたびに、2 機の後ろに 6 機が続く
  function jets() {
    const B = K.B, m = my(); if (!B.ST || B.ST === m.st) return; m.st = B.ST; const j = Battle.jets.find(j => j.S === m.st && !j.i); if (!j) return;
    for (let i = 0; i < 6; i++) {
      const u = i % 2 ? 1 : -1, r = i >> 1; Battle.jets.push({ ...j, sd: j.sd + u * (70 + r * 62), y: 84 + i * 9, be: j.be + u * .05, rel: j.rel + .3 + r * .3, i: i + 2, n: 2 });
    }
  }

  // 海に落ちた人のいかだと、拾いに行く小舟。最後の場面だけ
  const RAFT = [[58, 34], [112, 58], [22, 74], [128, 10], [74, 104], [-30, 62], [150, 78], [96, -18]];
  function float() {
    const m = my(), T0 = K.B.t; for (const { g, x, z, i } of m.raft || []) {
      const y = W.height(x, z); g.position.set(x, y - .4, z); g.rotation.set(Math.sin(T0 + i) * .1, i, Math.sin(T0 * .9 + i * 2) * .1);
      if ((T0 * 1.3 + i | 0) % 2) fx.dot(x, y + 4, z, [12, 6, 2], 4, .05);
      if (i < 3) Q.paint('xlcu', x + 26 - T0 % 40 * .5, z - 16, 2.7 + i * .5, { sz: .5, up: Math.sin(T0 * 1.3 + i) * .03 });
    }
  }

  const guard = () => alive(my().g) + alive(my().r), sub = () => `敵主力　残り ${left()}／${ALL}`;
  return {
    soft: .74, sky: 'noon', cpMax: 3, ally: 'L-JP-cls-akizuki', an: 'うすづき', team: 7, mob: { s: '', f: 6, e: 6, n: 14, t: 20 }, need: ['L-JP-cls-murasame', ...LEFT.map(q => q[0])],
    gl: { 1: ['敵前衛を撃破', '射撃した目標に、左翼の 7 隻が火力を集中する'], 2: ['電磁砲搭載艦を阻止', '赤色の照準線が止まったら、横切って射線から外れる'], 3: ['敵の本隊を撃破', '護衛を撃沈すると、旗艦を攻撃できる'] },
    open(ph) {
      const P = K.P; W.islands([]); W.U.uAmp.value = .55; W.U.uFog.value = .000095; Object.assign(P, { x: 0, z: 0, h: 0, v: 18 });
      const [a2, e2] = far(ph), m = K.B.my = { a2, e2, k: [0, 0, 3, 5][ph], fh: 0, ft: 0, shot: 0, ml: P.ml, tg: null, fc: 0, hc: 3, sc: 0, t0: [0, 0, 44, 84][ph], g: [], r: [], w: [] }, z = 1700;
      m.s = squad(); m.al = Q.mate('L-US-cls-DDG51-III', { n: 'レッドオーク', x: 60, z, h: 0, v: 8, vm: 12, pw: 2, hp: 9e9, max: 9e9, path: [[9000, z]] });
    },
    // 左の端の高い所から、横に並んだ 30 隻を見通す
    CINE: { line(u) { Q.eye(-350 + u * 70, 135 - u * 45, -1150 + u * 200, 180, 0, 290 + u * 200); } },
    cineEnd(k) { if (k === 'line') K.cine('in', 5); },
    tick(dt) { command(dt); R.step(dt); fight(dt); harass(dt); support(dt); jets(); float(); },
    // 自動操縦：右側から助けを求められたら、そちらの敵をねらう
    ap() { const m = my(), e = K.B.ph === 3 && !m.th && m.r.find(e => !e.dead); if (e) K.B.lock = e; return null; },
    tag(e) { const m = my(); return R.tag(e) || (e === m.tg && m.ft > 0 ? `${e === m.fl ? '敵旗艦　' : ''}8 隻で攻撃中` : ''); },
    marks() {
      // ねらっている敵と同じ向きにある時は、札が重なるので旗艦の印を出さない
      const m = my(), o = R.marks(), e = m.fl, P = K.P, l = K.B.lock, dir = q => Math.atan2(q.z - P.z, q.x - P.x); if (K.B.ph !== 3) return o;
      if (e && !e.out && e !== l && !(l && Math.abs(wrap(dir(e) - dir(l))) < .15))
        o.push({ x: e.x, z: e.z, y: 62, n: '敵旗艦', t: '敵旗艦', c: e.tru ? '#dcb566' : '#ff8d7a', v: clamp(e.hp / e.max, 0, 1), br: e.tru ? 0 : 1 });
      const q = m.r.find(e => !e.dead); if (q && !m.th && q !== K.B.lock) o.push({ x: q.x, z: q.z, y: 40, n: '右翼の敵', t: '右翼の敵', c: '#ff8d7a', br: 1 }); return o;
    },
    // レーダーに、遠くの艦と、7 隻がねらっている線を描く
    radar(g, M) {
      const m = my(), dot = (l, c) => { g.fillStyle = c; for (const q of l) if (!q.dead) { const [x, y] = M(q.x, q.z); g.fillRect(x - 3, y - 3, 6, 6); } };
      dot(m.a2, '#9fd4e6'); dot(m.e2, '#e9a48e'); if (!m.tg || m.ft < 0 || K.B.ph > 3) return; const q = M(m.tg.x, m.tg.z);
      g.strokeStyle = 'rgba(127,208,255,.75)'; g.lineWidth = 1.6; for (const a of m.s) { g.beginPath(); g.moveTo(...M(a.x, a.z)); g.lineTo(...q); g.stroke(); }
    },
    PH: {
      1: {
        goal: () => `敵前衛を 1 隻ずつ撃破　前衛 ${alive(my().w)}　${sub()}`,
        enter() {
          Q.solo(); Snd.music('strait'); K.cine(UI.brisk ? 'in' : 'line', UI.brisk ? 5 : 8);
          Q.seq([
            [1, () => {
              const w = my().w = spread([['okoze', 0, -620], ['kajika', 180, 60], ['okoze', 40, 680], ['haze', -330, -300], ['ida', -330, 330], ['haze', -250, 950]], 2250);
              t.run('go', { tb: K.tb(w[1].x, w[1].z), n: 6 }, 1);
            }],
            [26, () => K.vampire(8, .1, 3000, { sp: .6 })], [31, () => my().w.push(...spread([['haze', 0, -900], ['ida', 100, 800], ['haze', 150, 300], ['ida', 200, -400]], 1900, mate))]
          ]);
        },
        kill(e) { count(e); if (!my().vn && alive(my().w.filter(e => e.k === 'm')) < 2) { my().vn = 1; t.run('van'); } },
        step() { const B = K.B; if (B.done || B.cine || B.pt < 42 || (alive(my().w) > 1 && B.pt < 85)) return; B.done = 1; Q.at(3, () => K.go(2)); }
      },
      2: {
        goal: () => my().rl && my().rl.dead ? `残存する前衛を撃破　残り ${alive(my().w)}` : `電磁砲搭載艦を阻止　${sub()}`,
        enter(re) {
          const B = K.B; Q.solo(); B.co = Math.max(B.co || 0, 2); Snd.music('fight', 1.5); if (re) K.cine('in', 4);
          const add = (l, g) => my().w.push(...spread(l, 2000, g));
          Q.seq([
            [re ? 4 : 1, rail], [5, () => add([['okoze', 350, -700], ['haze', -150, 500], ['ida', -100, -250]])], [20, () => K.vampire(10, -.2, 3100, { sp: .7 })],
            [30, () => add([['haze', 0, 700], ['haze', 60, -600], ['ida', 100, 200]], mate)], [46, () => K.vampire(10, .3, 3100, { sp: .7 })], [56, () => add([['ida', 0, -700], ['haze', 60, 600]])]
          ]);
        },
        kill: e => count(e),
        step() { const B = K.B, m = my(); if (B.done || B.cine || B.ST || !m.rl || !m.rl.dead || B.pt < 34 || (alive(m.w) > 1 && B.pt < 75)) return; B.done = 1; Q.at(3, () => K.go(3)); }
      },
      3: {
        goal() {
          const m = my(), e = m.fl; if (e && e.out) return '射撃中止　旗艦は戦闘不能'; if (e && !e.tru) return `敵旗艦を攻撃　${sub()}`;
          return `旗艦の護衛を撃破　護衛 ${alive(m.g)}${m.r.length ? `　右翼の敵 ${alive(m.r)}` : ''}　残り ${left()}／${ALL}`;
        },
        enter(re) {
          const B = K.B, m = my(); Q.solo(); B.co = Math.max(B.co || 0, 2); Snd.music('last', 1.5); if (re) K.cine('in', 4);
          Q.seq([
            [re ? 3 : 1, () => {
              m.g = spread([['hata', 0, -420], ['okoze', -160, 420]], 2300);
              m.fl = spread([['kue', 0, 0, { n: '敵旗艦', hp: 8000, tru: 1, val: 3000, act: slow }]], 2750)[0]; m.fl.keep = m.fl.max * .3; now('main');
            }],
            [9, () => { B.stk = 1; now('jet'); m.w.push(...spread([['haze', 0, -900], ['ida', 0, 100]], 1950, mate)); }], [17, right], [30, () => K.vampire(12, .15, 3200, { sp: .8 })],
            [36, () => { m.g.push(...spread([['okoze', 0, -800], ['kajika', 100, 520]], 2100, mate)); }], [58, () => K.raid(8, -.3, 3100, { sp: .7 })]
          ]);
        },
        kill(e) { count(e); if (e.rt) relieve(); },
        step() {
          const B = K.B, m = my(), e = m.fl; if (!e || B.done || B.cine) return;
          if (e.tru && B.pt > 38 && (guard() < 1 || (m.th && alive(m.g) < 2) || B.pt > 85)) { e.tru = 0; UI.mark('敵旗艦を攻撃可能', 1); Snd.play('ok'); if (!B.ST) B.lock = e; }
          if (!e.tru && e.hp <= e.max * .3 + 1 && !B.ST) stop(e);
        }
      },
      4: {
        goal: () => '',
        // 傾いた旗艦 → 海に落ちた人を拾う自艦 → 上から見た左側の 8 隻
        enter() {
          const B = K.B; B.tEnd ||= B.t; Q.still(9); UI.fade(1); K.after(1.4, () => {
            if (K.B !== B) return; UI.fade(0); Snd.music('done', 2); const m = my(), P = K.P, e = m.fl, l = t.say('end'), see = o => () => B.cine && Object.assign(B.cine, { t: 0, ...o });
            // 沈めた数。台本の結果の文から {n} で使える
            m.n = Math.max(m.n || 0, ALL - left());
            for (const q of K.E) if (q !== e) q.gone = 1; for (const q of m.e2) if (q.dead) q.gone = 1; K.put(P, { x: 0, z: 0, h: .3, v: 2 }); K.put(e, { x: 900, z: -260, h: 2.2, v: 0 });
            m.s.forEach((a, i) => { K.put(a, { x: 260 + i % 4 * 255 - (i > 3 ? 120 : 0), z: 90 + (i > 3 ? 280 : 0) + i % 4 * 70, h: .3, v: 3 }); a.stp = a => a.s.place(a.x, a.z, a.h, 3, 0, .016); });
            m.raft = RAFT.map(([x, z], i) => { const g = Q.put(new T.Group()); g.add(Q.mesh('raft', '#d8641e', .017)); return { g, x, z, i }; });
            l[1].push(see({ o: P, a0: .7, d: 262, y: 21 })); l[2].push(see({ o: { x: 420, z: 180 }, a0: 2.5, d: 900, y: 190 }));
            Q.calm(l, null, { c: ['1530', '沖縄東方'], o: e, a: 2.6, d: 430, y: 24 });
          });
        },
        step() { }
      }
    }
  };
  function count(e) { if ('ml'.includes(e.k)) my().k++; }
});
