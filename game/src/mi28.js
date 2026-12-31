// 作戦 28「ハウンド 1」：弾の少ない相手が、煙幕の中から突っ込んできて、近くで魚雷を撃つ。撃った後の急な舵で速力が落ちた所をねらう
// 止めた後は、日が沈むまでに、いかだの乗員と、最後まで艦に残った隊長を助ける
Story.add(28, (K, Q, t) => {
  const { W, fx, clamp, rnd, loc, wrap } = K, D = BsDuel(K, Q), NEAR = 620, SLOW = 4.6, SUN = 120, LAMP = 120;
  const my = () => K.B.my, e = () => D.e, dist = (a) => Math.hypot(a.x - K.P.x, a.z - K.P.z);
  // 突っ込んでくるまでは、これより下には減らない：1 回目の前、2 回目の前、砲が 1 つになってから HOLD 秒の間
  const FLOOR = [0.66, 0.36, 0.13], HOLD = 15, LEFT = ['けが人', 'いかだ', 'いかだ', 'いかだ'];

  // ───────── ハウンド 1。残りが少なくなると、砲が 1 つになり、煙幕も使わずにゆっくり近づいてくる
  function hound(x, z, k = 1) {
    const q = D.spawn({
      x, z, h: Math.PI, k, hp: 8600, veil: 1, hide: 0, sink: null, dmg: 19, lob: { n: 3, r: 52, dm: 0.46, ck: 0.6 }, form: [
        { k: 1, R: 1150, vm: 35, gap: 5.6, burst: 16, n: 2, fish: 0.4 },
        { k: 0.64, R: 950, vm: 36, gap: 5, burst: 14, n: 1, fish: 0.7 },
        { k: 0.34, R: 560, vm: 23, gap: 4, burst: 10, n: 0, fish: 1, gun: 1 },
      ],
      on: {
        form: (i) => {
          if (i < 2 || K.B.ph > 1) return;
          t.run('last', null, 1);
          Snd.music('six', 1.2);
          Q.at(HOLD, () => { if (e()) e().keep = 1; });
        },
        dead: () => K.B.ph === 1 && K.after(0.3, stopped),
      },
    });
    q.keep = q.max * FLOOR[0];
    return q;
  }
  // 煙幕を張って、自艦の横へ回り込みながら近づく
  function charge(q) {
    const m = my();
    Object.assign(m, { c: 'in', t: 0, sd: Math.sin(Math.atan2(q.z - K.P.z, q.x - K.P.x) - K.P.h) > 0 ? 1 : -1 });
    D.smoke(14);
    Object.assign(q, { vm: 47, stay: 1, path: [[q.x, q.z]] });
    if (m.n < 1) t.run('smoke', null, 1);
    UI.alert('近づいてくる');
  }
  // 煙幕から出て魚雷を撃ち、急な舵で離れる。舵を切っている間は速力が落ちる
  function strike(q) {
    const m = my(), P = K.P;
    q.du.sm = 0.05;
    Object.assign(q, { path: null, stay: 0, vm: 36, tr: 0.42 });
    K.fish(q, P, 5);
    m.n++;
    q.keep = q.max * FLOOR[Math.min(2, m.n)];
    Object.assign(m, { c: 'out', t: 0 });
    K.after(1.1, () => { if (e() === q && !q.dead && !q.tru) { q.open = SLOW; UI.mark('敵の速力が落ちた　いま撃つ', 1); if (m.n === 1) t.run('slow'); } });
    if (m.n === 1) Q.at(5.5, () => t.run('close', null, 1));
  }
  function fight(q, dt) {
    const m = my(), P = K.P;
    m.t += dt;
    if (m.c === 'in') {
      // 自艦の少し前の、横の点をねらって来る
      const c = Math.cos(P.h), s = Math.sin(P.h);
      q.path[0] = [P.x + P.vx * 5 + c * 120 - s * 430 * m.sd, P.z + P.vz * 5 + s * 120 + c * 430 * m.sd, 60];
      q.pi = 0;
      if (dist(q) < NEAR || m.t > 15) strike(q);
      return;
    }
    if (m.c === 'out') {
      if (m.t > SLOW + 1.6) Object.assign(m, { c: '', w: rnd(11, 14) });
      return;
    }
    if (D.k <= 0.34) return;
    m.w -= dt;
    // これ以上減らない所まで来たら、待たずに突っ込む
    if (q.hp <= q.keep + 1) m.w = Math.min(m.w, 1);
    if (m.w <= 0 && !(q.open > 0)) charge(q);
  }
  // 機関が止まった
  function stopped() {
    const B = K.B, q = e();
    if (B.ph > 1 || !q) return;
    Object.assign(q, { path: null, open: 0, hid: 0 });
    B.ST = null;
    UI.cut();
    Snd.music(null, 3);
    K.cine('dueEnd', 8.4);
    t.run('sink', null, 1);
    K.after(8.6, () => { if (K.B === B) K.go(2); });
  }
  // 止まった艦は、傾いて燃えたまま浮いている
  function list(q, dt) {
    q.lst = Math.min(0.2, (q.lst || 0) + dt * 0.02);
    q.roll = q.lst;
    if (Math.random() < dt * 5) fx.puff(...loc(q, rnd(-0.2, 0.1) * q.L, 16, 0), W.C.dark, 15, 10, 9);
  }

  // ───────── 救助
  // 艦のまわりに 4 つ。いちばん近い物に、けが人が乗っている
  function rafts(q) {
    const P = K.P, a = Math.atan2(P.z - q.z, P.x - q.x), N = [38, 36, 34, 32];
    Q.rafts([[0.1, 300], [-0.85, 370], [0.95, 390], [2.0, 340]].map(([b, r], i) => [q.x + Math.cos(a + b) * r, q.z + Math.sin(a + b) * r, N[i], { nm: LEFT[i], l: glow(q.x, q.z) }]));
  }
  // 暗くなると、いかだの点滅する灯りだけが頼りになる
  const glow = (x, z) => W.lamp(x, 7, z, 60, [2.6, 0.7, 0.25]);
  const boss = () => (K.B.rf || []).find((r) => r.cap);
  // 次に行くいかだ：けが人のいる方が先、後は近い順。ここだけ、画面の外でも向きを出す
  const left = () => (K.B.rf || []).filter((r) => !r.ok), next = () => left().find((r) => r.nm === 'けが人') || left().sort((a, b) => dist(a) - dist(b))[0];
  // 隊長のいかだを浮かべる所：艦のまわりで、自艦が大きく曲がらずに行ける所。間に艦をはさむ所は選ばない
  function spot(q) {
    const P = K.P, l = [];
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8, x = q.x + Math.cos(a) * 210, z = q.z + Math.sin(a) * 210, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz);
      const u = clamp(((q.x - P.x) * dx + (q.z - P.z) * dz) / (d * d || 1), 0, 1), gap = Math.hypot(P.x + dx * u - q.x, P.z + dz * u - q.z);
      l.push([Math.abs(wrap(Math.atan2(dz, dx) - P.h)) + Math.max(0, 260 - d) / 60 + d / 900 + (gap < 120 ? 3 : 0), x, z]);
    }
    return l.sort((a, b) => a[0] - b[0])[0].slice(1);
  }
  // 隊長は、乗員が全部離れてから、最後に艦を降りる
  function captain() {
    const q = e(), P = K.P, o = K.B.rf, [x, z] = q ? spot(q) : [P.x + 420, P.z], a = q ? Math.atan2(z - q.z, x - q.x) : 0;
    Q.rafts([[x, z, 1, { nm: '隊長', cap: 1, l: glow(x, z) }]]);
    K.B.rf = [...o, ...K.B.rf];
    t.run('cap', null, 1);
    // 日が沈んだ後でも、隊長の所へ行く時間は残す
    my().lamp = Math.max(my().lamp, K.B.pt + 60);
    if (q) Q.cut(3.4, 1.1, (c, l, u) => { const b = a + 0.75; c.set(q.x + Math.cos(b) * (260 - u * 20), 10, q.z + Math.sin(b) * (260 - u * 20)); l.set(q.x, 16, q.z); });
    Q.at(3.6, () => D.sink());
  }

  // ───────── 遠くを行く船：先へ進む味方 3 隻と、逃げていく 9 隻
  function passers(late) {
    const dx = late ? 2600 : 0;
    my().al = [0, 1, 2].map((i) => Q.lite('xdd', -900 + dx - i * 420, -1750 - (i % 2) * 260, { n: '先へ進む味方', neu: 1, hp: 9e9, v: 24, vm: 24, path: [[12000, -1300]] }));
    // 逃げていく船は、3 隻ずつ 3 列
    my().fl = Array.from({ length: 9 }, (_, i) => {
      const x = 5000 + dx * 0.4 + (i % 3) * 330, z = 260 + ((i / 3) | 0) * 330 + (i % 3) * 60;
      return Q.lite(['xca', 'xcb', 'xlst', 'xcc'][i % 4], x, z, { n: '逃げている船', neu: 1, hp: 9e9, v: 10, vm: 10, path: [[15000, 900]] });
    });
  }
  // 1 言ずつ、間を空けて話す
  function slow(l, gap, end) {
    const B = K.B, next = (i) => {
      if (K.B !== B) return;
      if (i >= l.length) return end();
      K.talk([l[i]], () => K.after(gap[i] ?? 0.6, () => next(i + 1)));
    };
    next(0);
  }

  return {
    sky: 'dusk', cpMax: 2, lone: 1, need: ['L-US-cls-DDG51-III'],
    ...D.tab,
    gl: { 1: ['ハウンド 1 を止める', '煙幕から出てきて、魚雷を撃った後が弱い'], 2: ['海に落ちた乗員を助ける', '9 ノット以下で、いかだのそばに寄せる'] },
    open(ph) {
      const P = K.P;
      // lamp：いかだの灯りが消える時刻（段階 2 の始まりからの秒）。過ぎると、いかだを見失う
      K.B.my = { c: '', n: 0, t: 0, w: 9, cut: 0, lamp: SUN + LAMP };
      K.M.quiet = 0;
      W.U.uAmp.value = 0.5;
      Object.assign(P, { x: 0, z: 0, h: 0, v: 26 });
      if (ph < 2) hound(3000, 260);
      else {
        W.skyMix('dusk', 'glow', 0.25);
        Object.assign(P, { v: 14 });
        const q = hound(1000, 120, 0.02);
        q.keep = 1;
        q.hp = 1;
      }
      passers(ph > 1);
    },
    CINE: {
      ...D.CINE,
      // 話している相手を写す：ハウンド 1 → 逃げていく 9 隻 → 自艦
      face(u, C) {
        const q = e() || K.P, P = K.P, v = VW() < VH(), m = my(), f = m.fl[4];
        if (C.n !== m.cut) Object.assign(C, { n: m.cut, t0: C.t });
        const s = C.t - C.t0;
        if (m.cut === 1) return Q.eye(f.x - 620 + s * 8, 34, f.z - 330 + s * 6, f.x + 120, 8, f.z);
        if (m.cut === 2) { const a = P.h + 2.5 - s * 0.03, R = v ? 270 : 200; return Q.eye(P.x + Math.cos(a) * R, 22, P.z + Math.sin(a) * R, P.x - 35, 14, P.z); }
        const a = Math.PI - 0.62 + s * 0.022, R = v ? 300 : 235;
        Q.eye(q.x + Math.cos(a) * R, 9 + s * 0.3, q.z + Math.sin(a) * R, q.x + 20, 20, q.z);
      },
    },
    tick(dt) {
      D.step(dt);
      if (K.B.ph < 3) Q.stepRafts(dt);
      const B = K.B, q = e();
      if (B.ph === 1) W.skyMix('dusk', 'glow', clamp(B.t / 150, 0, 1) * 0.25);
      if (B.ph === 2) W.skyMix('dusk', 'glow', 0.25 + clamp(B.pt / SUN, 0, 1) * 0.75);
      if (q && q.tru && !q.dead) list(q, dt);
      // カメラは、次に行くいかだの方へ向く
      if (B.ph === 2 && next()) B.last = { x: next().x, z: next().z };
      if (q && B.ph === 1 && !B.over && !B.cine && !q.tru) fight(q, dt);
    },
    // 敵の横へ回る。いかだを助ける間は、道具の側の動きに任せる
    ap() {
      const q = e(), P = K.P;
      if (K.B.ph !== 1 || !q) return null;
      const d = dist(q), w = Math.atan2(q.z - P.z, q.x - P.x) + (d < 1000 ? 1.5 : 0);
      return [P.x + Math.cos(w) * 500, P.z + Math.sin(w) * 500, { thr: 1 }];
    },
    marks() {
      const m = my(), q = e(), B = K.B, l = [];
      if (B.ph > 2 || !m.fl) return l;
      if (B.ph === 1) {
        l.push({ x: m.fl[4].x, z: m.fl[4].z, y: 30, n: '逃げている 9 隻', c: '#c9d3d8', a: 0.55 }, { x: m.al[1].x, z: m.al[1].z, y: 34, n: '先へ進む味方', c: '#7fd0ff', a: 0.6 });
        if (q && q.hid) l.push({ x: q.x, z: q.z, y: 40, n: '煙幕', c: '#ff9d8a', br: 1 });
        return l;
      }
      const f = next();
      return left().map((r) => ({ x: r.x, z: r.z, y: 9, n: r.cap ? '隊長' : `${r.nm}　${r.n} 名`, v: r.p, c: r.nm === 'けが人' || r.cap ? '#ff9d7a' : '#ffd9a0', br: r === f && !(r.p > 0) ? 1 : 0 }));
    },
    tag: (q) => q === e() && q.open > 0 && '速力が落ちた',
    bar() {
      const B = K.B;
      if (B.ph === 1 && e() && !e().tru) return [D.k, `　船体 ${Math.ceil(D.k * 100)} %`];
      if (B.ph !== 2) return null;
      const s = SUN - B.pt, r = Math.max(0, my().lamp - B.pt);
      return s > 0 ? [s / SUN, `　日没まで ${Math.ceil(s)} 秒`, 1] : [Math.min(1, r / LAMP), `　見失うまで ${Math.ceil(r)} 秒`, 1];
    },
    saved(r) {
      const B = K.B;
      if (r.cap) return;
      if (r.nm === 'けが人' && B.rf.filter((r) => r.ok).length === 1) { B.score += 1500; UI.pop(1500); }
      if (!Q.raftsLeft() && !boss()) Q.at(0.8, captain);
    },
    PH: {
      1: {
        goal: () => {
          const m = my(), q = e();
          if (m.c === 'in') return '煙幕の中から近づいてくる　魚雷に備える';
          if (q && q.open > 0) return `敵の速力が落ちた　いま撃つ　あと ${Math.ceil(q.open)} 秒`;
          return 'ハウンド 1 を止める';
        },
        enter() {
          Q.solo();
          const go = () => { K.B.cine = null; K.cine('in', 4.6); Snd.music('duel', 0.8); };
          if (S.seen28 && UI.brisk) return go();
          Snd.music('low', 1);
          K.cine('face', 1e9, { hold: 1 });
          const l = t.say('go');
          l[2][2] = () => { my().cut = 1; };
          l[3][2] = () => { my().cut = 2; };
          Q.at(2.8, () => { K.B.cine.talk = 1; UI.card(null); K.talk(l, () => { S.seen28 = 1; save(); go(); }); });
        },
        step() {},
      },
      2: {
        goal: () => (boss() ? '最後に艦を降りた隊長を助ける' : `乗員を助ける　いかだのそばで止まる　残り ${Q.raftsLeft()}`),
        enter(re) {
          const B = K.B, q = e();
          Q.solo();
          K.M.quiet = 1;
          Snd.music('dawn', 3);
          for (const f of my().al) f.vm = 16;
          // 燃えている艦のそばから始まらないように、少し離して置く
          if (q) {
            const P = K.P, a = Math.atan2(P.z - q.z, P.x - q.x);
            K.put(P, { x: q.x + Math.cos(a) * 760, z: q.z + Math.sin(a) * 760, h: a + Math.PI - 0.12, v: 15 });
          }
          rafts(q || K.P);
          if (re) K.cine('in', 4);
          t.run('raft', { n: Q.raftsLeft() }, 1);
        },
        step() {
          const B = K.B, r = boss();
          if (B.pt > SUN && !my().dk && !B.done) {
            my().dk = 1;
            t.run('dark', null, 1);
          }
          if (!B.done && !(r && r.ok) && B.pt > my().lamp) return K.fail('暗くなり、いかだを見失った');
          if (B.done || !r || !r.ok) return;
          B.done = 1;
          B.tEnd ||= B.t;
          B.score += Math.round(Math.max(0, SUN - B.pt) * 20);
          Snd.music(null, 3);
          Q.at(2.8, () => K.go(3));
        },
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B;
          UI.fade(1);
          K.after(1.6, () => {
            if (K.B !== B) return;
            K.put(K.P, { v: 5 });
            K.I.thr = K.I.thrS = 0.12;
            W.skyMix('dusk', 'glow', 1);
            B.da = 2.7;
            K.P.s.root.visible = false;
            UI.stage('him');
            K.cine('deck', 1e9, { hold: 1, talk: 1, roll: (s) => Math.sin(s * 0.62) * 0.014 });
            UI.fade(0);
            UI.card('17 時 40 分', '大東島の西');
            Snd.music('low', 3);
            K.after(3.4, () => {
              if (K.B !== B) return;
              UI.card(null);
              const l = t.say('end');
              l[2][2] = () => Snd.music('dark', 2);
              slow(l, [1.6, 1.8, 0.8, 0.8, 1.6], () => { K.P.s.root.visible = true; UI.stage(0); K.win(0); });
            });
          });
        },
        step() {},
      },
    },
  };
});
