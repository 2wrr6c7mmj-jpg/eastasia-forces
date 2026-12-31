// 作戦 23「囮の艦隊」：4 隻で空母の艦隊のふりをして、敵の主力を東へ引っ張る。近すぎず遠すぎない距離を保ち、数えに来る偵察機と艇を落とす
Story.add(23, (K, Q, t) => {
  const { W, fx, clamp, rnd, wrap } = K, hyp = Math.hypot;
  // NEAR〜OUT 敵を入れておく距離の帯、GOAL 引き離す距離（km）、RATE 帯に入れている間に進む km／秒、SPD 敵の速さの変わり方
  const NEAR = 1500, OUT = 2350, GOAL = 300, RATE = 2, SPD = [36, 28, 35, 22, 38, 29, 20, 37, 26, 34];
  // 後ろに続く 21 隻の並び：[前後, 左右]。レーダーと絵で同じ物を使う
  const FORM = Array.from({ length: 21 }, (_, i) => [-300 - (i / 7 | 0) * 330 - (i * 47 % 90), (i % 7 - 3) * 270 + (i * 31 % 80) - 40]);
  const my = () => K.B.my, now = (k, v) => UI.first(t.say(k, v)), spies = () => K.E.filter(e => e.spy && !e.dead && !e.gone);
  const off = () => { const d = my().D; return d < NEAR ? (NEAR - d) / 400 : d > OUT ? (d - OUT) / 500 : 0; };

  // 敵の主力。先頭の 1 点が自艦を追い、ほかの艦は並びを保って続く
  function force(dt) {
    const m = my(), f = m.f, P = K.P; m.D = hyp(f.x - P.x, f.z - P.z); if (!dt) return;
    if (m.on && (m.vt -= dt) < 0) { m.vi++; m.vt = rnd(17, 24); } m.slow = Math.max(0, m.slow - dt);
    // 見失いかけると、敵は速力を落とす。近づきすぎた時も、撃つために少し落とす
    let v = m.on ? SPD[m.vi % SPD.length] : 9; if (m.slow) v *= .55; if (m.D > OUT) v *= .8; if (m.D < NEAR) v *= .88; if (K.B.ph > 2) v = 8;
    f.v += (v - f.v) * dt * .3; if (m.on) f.h += clamp(wrap(Math.atan2(P.z - f.z, P.x - f.x) - f.h), -.09 * dt, .09 * dt);
    f.x += Math.cos(f.h) * f.v * dt; f.z += Math.sin(f.h) * f.v * dt;
  }
  const spot = (u, w) => { const f = my().f, c = Math.cos(f.h), s = Math.sin(f.h); return [f.x + c * u - s * w, f.z + s * u + c * w]; };
  // 先頭の 3 隻だけは、ねらって沈められる。沈めると、しばらく敵の足が止まる
  function lead(i) {
    const at = [[0, 0], [-170, -260], [-190, 270]][i], [x, z] = spot(...at), id = i ? 'okoze' : 'hata', hp = (i ? 800 : 1700) * DF().hp;
    return K.foe(id, x, z, { id, nom: 1, at, hp, max: hp, h: my().f.h, stp: follow });
  }
  function follow(e, dt) {
    if (e.dead) return K.sinking(e, dt); const [x, z] = spot(...e.at), f = my().f;
    Object.assign(e, { x, z, h: f.h, v: f.v, vx: Math.cos(f.h) * f.v, vz: Math.sin(f.h) * f.v }); e.s.place(x, z, e.h, e.v, 0, dt);
    for (const q of e.fires) if (Math.random() < .2) { const p = K.loc(e, q[0], q[1], q[2]); fx.burn(p[0], p[1], p[2], 1); }
  }
  // 主力の大きな砲。着弾の円が先に出る
  function salvo() {
    const m = my(), P = K.P, [x, z] = spot(rnd(-500, 0), rnd(-700, 700)), T0 = clamp(m.D / 400, 3.8, 6) * 1.35 * DF().rt;
    // 円は、敵から離れる向きへ戻る側を空けて落とす。よける指示に従っているうちに、敵の方を向いてしまわないように
    const w = (wrap(P.h - Math.atan2(P.z - m.f.z, P.x - m.f.x)) > 0 ? 1 : -1) * rnd(12, 62), c = Math.cos(P.h), s = Math.sin(P.h);
    const tx = P.x + P.vx * T0 * .5 - s * w, tz = P.z + P.vz * T0 * .5 + c * w, D = hyp(tx - x, tz - z);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + rnd(1), r = 16 + i * 8, ex = tx + Math.cos(a) * r, ez = tz + Math.sin(a) * r;
      K.shell({ sx: x, sy: 16, sz: z, ex, ey: 0, ez, T: T0 * rnd(.97, 1.03), H: D * .12, v: D / T0, dmg: 1, big: 1, dm: .4, ck: .5, cal: 203, w: 3 });
    }
    K.rings.push({ x: tx, z: tz, r: 48, t: 0, T: T0 }); fx.muzzle(x, 16, z, (tx - x) / D, (tz - z) / D, 3); Snd.at('gun', x, z, 1.8);
    W.skyFlash(0, x - P.x, z - P.z, 120, [1.1, .6, .28], .8); K.B.fl = .7;
  }
  // 遠くの 21 隻の絵と、探照灯と、砲の光
  function draw(dt) {
    const m = my(), f = m.f, P = K.P, c = Math.cos(f.h), s = Math.sin(f.h); FORM.forEach(([u, w], i) => {
      const [x, z] = spot(u, w); Q.paint(i % 4 ? 'xef' : 'xec', x, z, f.h); fx.dot(x, 26, z, i % 3 ? [5, 1.2, .6] : [5, 5, 4.4], 7, .05);
      if (!m.on || K.B.ph > 2 || Math.random() > dt * .16) return; fx.muzzle(x + c * 60, 15, z + s * 60, c, s, 2);
      K.shell({ sx: x, sy: 14, sz: z, ex: P.x + rnd(-260, 260), ey: 0, ez: P.z + rnd(-260, 260), v: 420, dmg: 9, spl: 4, cal: 127, w: 1.4 });
    });
    for (const i of [0, 1, 2]) {
      const [x, z] = spot([0, -170, -190][i], [40, -260, 270][i]), a = Math.atan2(P.z - z, P.x - x) + Math.sin(K.B.t * (.5 + i * .13) + i * 2) * .4;
      const X = x + Math.cos(a) * 900, Z = z + Math.sin(a) * 900; Object.assign(m.lamps[i], { x: X, z: Z }); fx.dot(x, 24, z, [10, 10, 9], 11, .05);
      for (const [q, w, k] of [[1, 34, .005], [.5, 16, .012], [.2, 8, .03]]) W.line(x + (X - x) * q, 24 - 20 * q, z + (Z - z) * q, x, 24, z, w, k, k, k * .94);
    }
  }
  // 空母に見せるための、甲板の灯りの列。k は点いている割合
  function deck() {
    const c = my().c, k = my().lit, [x, y, z] = K.loc(c, 10, 30, 0); if (c.dead) return; Object.assign(my().cl, { x, y, z, k });
    for (let i = 0; i < Math.round(15 * k); i++) for (const w of [-9, 9]) {
      const [x, y, z] = K.loc(c, -92 + i * 13, 16, w); fx.dot(x, y + W.height(x, z) * .3, z, w < 0 ? [1.6, 9, 4] : [9, 8, 5.4], 5, .05);
    }
    if (k > .5) fx.dot(x, y + 14, z, (K.B.t * 1.4 | 0) % 2 ? [12, 1, .6] : [2, .2, .1], 8, .05);
  }
  // 囮の輸送船は、自艦の前を走る
  function guide() {
    const c = my().c, P = K.P, g = [P.x + 620, P.z - 210]; if (c.dead) return; c.path = [g]; c.pi = 0; c.vm = clamp(P.v + (hyp(g[0] - c.x, g[1] - c.z) - 200) * .05, 5, 48);
  }
  // 数えられる、見破られる。why は失敗した時の理由
  function lose(n, why) { const B = K.B; B.gauge = Math.max(0, B.gauge - n * DF().dm); my().why = why; UI.portHit(); if (B.gauge <= 0) K.fail(why); }
  function spy(dt) {
    const c = my().c; for (const e of spies()) {
      const air = e.k === 'a'; if (hyp(e.x - c.x, e.z - c.z) > (air ? 950 : 620) || (e.ct = (e.ct || 0) + dt) < 3.4) continue;
      e.spy = 0; UI.mark(air ? '偵察機に数えられた' : '艇に見られた', 1); Snd.play('ng'); if (air) { e.away = 99; e.ah = Math.PI; } lose(air ? 22 : 16, '囮だと見破られた');
    }
  }
  function scout(n) {
    const c = my().c, f = my().f, s = Math.random() < .5 ? 1 : -1; now('scout', { n });
    for (let i = 0; i < n; i++) K.uav(f.x + 300 + i * 90, f.z + s * (700 + i * 160), 90, c, { spy: 1, hp: 95, max: 95, cd: 1e9, v: 112, ga: 90, n: '偵察機', val: 160 });
  }
  function boats(l) {
    const f = my().f, w = Q.wave(l.map((id, i) => [id, f.x + 260, f.z + (i - (l.length - 1) / 2) * 330]), { g: () => my().c });
    for (const e of w) { e.spy = 1; e.rd = 420; } t.run('boat', { n: l.length });
  }
  function asm(n) {
    const f = my().f, P = K.P, a = Math.atan2(f.z - P.z, f.x - P.x), k = Math.ceil(n * .6); now('asm', { n });
    K.raid(k, a, my().D + 300, { at: my().c, just: 1, sp: .5, gap: .34 }); K.raid(n - k, a, my().D + 200, { just: 1, sp: .4, gap: .4, f: 0 });
  }

  return {
    sky: 'night', night: 1, cpMax: 2, mob: { s: 'm', f: 0, e: 0, n: 0, t: 9e9 }, gauge: '囮の効き目', gk: '囮の効き目',
    gl: { 1: ['敵の主力を東へ引き離す', 'レーダーの 2 本の輪の間に、敵を入れておく'], 2: ['そのまま東へ引っ張る', '沖縄から 300 km まで'] },
    open(ph) {
      const P = K.P; W.islands([]); W.U.uAmp.value = .8; Object.assign(P, { x: 0, z: 0, h: 0, v: 20 });
      const c = K.friend(merc('f:lst', '#59636a', 1.2), 560, -190, { n: '輸送船', v: 20, vm: 20, hp: 1100, max: 1100, tr: .2 });
      const f = ph > 1 ? { x: -1950, z: 200, h: 0, v: 30 } : { x: -1650, z: 200, h: -1.3, v: 9 };
      const m = K.B.my = { c, f, D: 1700, on: ph > 1 ? 1 : 0, vi: 0, vt: 20, slow: 0, km: ph > 1 ? GOAL / 2 : 0, lit: 1, st: 0, nt: -99, sal: 5, star: 8 };
      m.cl = W.lamp(c.x, 30, c.z, 170, [1.5, 2.1, 1.5]); m.lamps = [0, 1, 2].map(() => W.lamp(-2e3, 20, 0, 150, [1.3, 1.35, 1.25])); m.e = [0, 1, 2].map(lead); force(0);
    },
    // 甲板に灯りを並べた輸送船を、低い所から見る
    CINE: { decoy(u) { const c = my().c; Q.eye(c.x + 260 - u * 60, 13 + u * 9, c.z - 210 + u * 40, c.x - 60, 16, c.z + 30); } },
    cineEnd(k) { if (k === 'decoy') K.cine('in', 5); },
    tick(dt) { const m = my(); guide(); force(dt); draw(dt); deck(); if (m.dark) m.lit = Math.max(0, m.lit - dt * .42); },
    ap() { const P = K.P, m = my(); return [P.x + 1800, P.z + clamp(-P.z, -500, 500), { thr: clamp(m.f.v / 43.5 + (1960 - m.D) / 380, .1, 1) }]; },
    // レーダーに、敵を入れておく帯を描く
    radar(g, M, sc) {
      const m = my(), c = off() ? '255,141,122' : '125,255,176', ring = R => { g.beginPath(); g.arc(140, 140, R * sc, 0, 6.3); g.stroke(); }; if (K.B.ph > 2) return;
      g.fillStyle = `rgba(${c},.16)`; g.beginPath(); g.arc(140, 140, OUT * sc, 0, 6.3); g.arc(140, 140, NEAR * sc, 6.3, 0, true); g.fill();
      g.strokeStyle = `rgba(${c},.95)`; g.lineWidth = 3; ring(NEAR); ring(OUT);
      g.fillStyle = '#ffb0a6'; for (const q of FORM) { const [x, y] = M(...spot(...q)); g.fillRect(x - 3, y - 3, 6, 6); }
      const [x, y] = M(m.f.x, m.f.z); g.fillStyle = '#ff5140'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill();
    },
    marks() {
      const { c, f } = my(), o = []; if (K.B.ph > 2) return o;
      o.push({ x: c.x, z: c.z, y: 40, n: '囮の輸送船', c: c.hp < c.max * .5 ? '#ff8d7a' : '#7fd0ff', v: clamp(c.hp / c.max, 0, 1), a: .85 });
      // ねらっている敵と同じ向きにある時は、札が重なるので出さない
      const P = K.P, l = K.B.lock, dir = q => Math.atan2(q.z - P.z, q.x - P.x);
      if (!l || Math.abs(wrap(dir(f) - dir(l))) > .15) o.push({ x: f.x, z: f.z, y: 60, n: '敵の主力', t: '敵の主力', c: off() ? '#ff8d7a' : '#ffc14d', ar: 1 });
      // 棒は、数え終わるまでの残り
      spies().slice(0, 4).forEach((e, i) => {
        const air = e.k === 'a', n = air ? '偵察機' : '敵の艇'; o.push({ x: e.x, z: e.z, y: air ? e.alt + 8 : 20, n, t: n, c: '#ff8d7a', v: 1 - clamp((e.ct || 0) / 3.4, 0, 1), ar: air && !i ? 1 : 0 });
      });
      return o;
    },
    bar() { const m = my(); if (!m.on || K.B.ph > 2) return null; const d = m.D; return [clamp((d - 1000) / 1850, .02, 1), '', !off()]; },
    lostF(f) { if (f === my().c && !K.B.over) K.fail('輸送船が沈み、囮だと見破られた'); },
    PH: {
      1: {
        goal: () => aim(),
        enter() {
          Snd.music('low'); K.cine(UI.brisk ? 'in' : 'decoy', UI.brisk ? 5 : 7);
          Q.seq([
            [2, () => t.run('go', null, 1)], [13, () => { my().on = 1; now('bait'); Snd.music('strait', 2); }], [21, () => UI.tip('敵が近づいたら速力を上げ、離れたら落とす')],
            [30, () => scout(3)], [48, () => boats(['haze', 'ida', 'haze'])], [66, () => scout(3)], [82, () => boats(['haze', 'haze', 'ida'])], [98, () => scout(3)],
            [116, () => boats(['ida', 'haze', 'haze'])]
          ]);
        },
        step(dt) { run(dt); if (my().km >= GOAL / 2 && !K.B.over) K.go(2); }
      },
      2: {
        goal: () => aim(),
        enter(re) {
          const B = K.B; B.co = Math.max(B.co || 0, 2); my().on = 1; if (re) K.cine('in', 4); Snd.music('fight', 1.5); now('half');
          Q.seq([
            [6, () => asm(9)], [20, () => scout(4)], [34, () => boats(['haze', 'ida', 'haze', 'haze'])], [48, () => asm(13)], [60, () => scout(4)],
            [72, () => boats(['ida', 'haze', 'ida', 'haze'])], [86, () => asm(12)], [100, () => scout(4)], [116, () => asm(14)]
          ]);
        },
        step(dt) {
          const B = K.B, m = my(); run(dt); if (B.done || B.over || m.km < GOAL) return;
          B.done = B.fin = 1; m.on = 0; K.ms = K.ms.filter(q => q.own); K.rings = []; K.sh = K.sh.filter(s => s.own); Snd.music(null, 3); Q.at(3, () => K.go(3));
          for (const e of K.E) if (e.k === 'a') { e.away = 99; e.ah = Math.PI; }
        }
      },
      3: {
        goal: () => '',
        // 灯りを点けた輸送船のまわりを回る。「今日の飛行は終わり」で、甲板の灯りが端から消えていく
        enter() {
          const B = K.B; B.tEnd ||= B.t; UI.fade(1); K.after(1.4, () => {
            if (K.B !== B) return; UI.fade(0); for (const e of K.E) if (!e.at) e.gone = 1; const m = my(), c = m.c, l = t.say('end'); m.f.x -= 2600;
            l[1].push(() => { m.dark = 1; Snd.play('click'); });
            Q.calm(l, null, { c: ['翌 05 時 30 分', '沖縄の東 300 km'], o: c, a: 2.5, d: 330, y: 17 });
          });
        },
        step() { }
      }
    }
  };
  // 目標の行：帯から外れている時は、どちらへ直すかを書く
  function aim() {
    const m = my(), d = m.D; if (!m.on) return '空母の艦隊のふりをする';
    return `${d < NEAR ? '近すぎる。敵から離れる' : d > OUT ? '遠すぎる。速力を落とす' : '敵を東へ引き離す'}　沖縄から ${Math.min(GOAL, m.km | 0)}／${GOAL} km`;
  }
  // 毎コマの進み：帯に入れている間だけ、敵が東へ付いてくる
  function run(dt) {
    const B = K.B, m = my(), P = K.P, near = m.D < NEAR; if (B.cine || B.done || !m.on) return; const o = off(); spy(dt); if (B.over) return;
    if (!o) { m.km += RATE * dt; B.gauge = Math.min(100, B.gauge + dt * 1.6); m.st = 0; }
    else {
      if (near) m.km += RATE * .5 * dt; m.st += dt; if (m.st > 1.5) lose(dt * (2.4 + Math.min(2.5, o) * 1.6), near ? '囮だと見破られた' : '敵に見失われた'); if (B.over) return;
      if (m.st > 1 && B.t - m.nt > 19) { m.nt = B.t; now(near ? 'near' : 'far'); }
    }
    // 砲撃は、近いほど激しい
    if ((m.sal -= dt) < 0) { m.sal = (near ? 4.6 : B.ph > 1 ? 7 : 9) * rnd(.85, 1.2); salvo(); }
    if ((m.star -= dt) < 0) { m.star = 19; K.star(m.f.x, 24, m.f.z, P.x + rnd(-200, 200), P.z + rnd(-200, 200)); }
    // 先頭の艦が沈むと敵の足が止まり、しばらくして後ろの艦が前に出る
    m.e.forEach((e, i) => { if (!e.dead) return; if (!e.cnt) { e.cnt = 1; m.slow = 7; } if ((e.wt = (e.wt || 0) + dt) > 15) m.e[i] = lead(i); });
  }
});
