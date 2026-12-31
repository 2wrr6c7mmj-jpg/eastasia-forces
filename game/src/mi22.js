// 作戦 22「徳之島の巨砲」：小島の陰から陰へ、撃った直後に渡って近づき、砲の真下で尾栓が開くのを待って撃つ
// 陰にいる間は、互いに見えない。弾が入るのは、真下にいる時に開いた尾栓だけ
Story.add(22, (K, Q, t) => {
  const { W, clamp } = K, B1 = BsBabel(K, Q), GX = -850, GZ = 1150, MIN = 1050;   // 砲を据えた所、真下の境
  // 小島：x・z・半径・高さ。砲から見て後ろ側が陰になる
  const IS = [[-4350, -150, 300, 150], [-3650, 700, 290, 140], [-2850, 350, 290, 150], [-2020, 980, 240, 130]];
  // 待つ所は、島から 290 m 離す。近すぎると、後ろを見る時にカメラが島の中へ入る
  const SH = IS.map(([x, z, r]) => { const d = Math.hypot(x - GX, z - GZ), c = (x - GX) / d, s = (z - GZ) / d, q = r + 290; return { x: x + c * q, z: z + s * q, c, s, d, r }; });
  const my = () => K.B.my, near = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
  // 自動操縦の道。3 番目の値が 1 の所は陰で、次に撃つのを待つ
  const WAY = [[SH[0].x, SH[0].z, 1], [-4740, 130], [SH[1].x, SH[1].z, 1], [-3790, 320], [SH[2].x, SH[2].z, 1], [-3080, 700],
    [SH[3].x, SH[3].z, 1], [-2240, 1290], [-1700, 1210], [-1560, 1480], [-1560, 1020]];
  const on = {
    state(s) {
      const m = my(); if (K.B.over) return;
      if (s === 'hide' && !m.s1 && !K.B.cine) { m.s1 = 1; Q.must([...t.say('shade'), ...t.say('out')]); }
      if (s === 'under' && !m.s2) { m.s2 = 1; if (K.B.ph === 1) K.go(2); }
      if (s !== 'under' && m.s2 && !m.fin && K.B.t - (m.gn ?? -99) > 40) { m.gn = K.B.t; UI.first(t.say('gone')); }
    },
    shot(g, T) { const m = my(); if (g !== K.P || K.B.t - (m.st ?? -99) < 26) return; m.st = K.B.t; UI.first(t.say('shot', { n: Math.round(T) })); },
    open() { Q.cue('open', t.say('open')); if (!my().o1) { my().o1 = 1; UI.tip('後ろの扉が開いている間に、主砲と誘導弾を撃つ'); } else UI.alert('後ろの扉が開いた'); },
    dead() {
      const B = K.B; B.tEnd ||= B.t; my().fin = 1; UI.cut(); for (const f of K.E) if (f !== B1.e && !f.dead) Object.assign(f, { tru: 1, act: null, g: [] });
      Snd.music(null, 2); K.after(0, () => { K.sh = K.sh.filter(s => s.own); K.rings = []; }); Q.at(1, () => K.cine('babel', 1e9, { hold: 1 }));
    },
    fell() { Q.at(1.6, () => K.go(3)); }
  };
  // 陰にいる間は、最後に見えた所のあたりへ撃ち続ける。真下にいる間は、沖のシリウスの方へ撃つ
  const prey = e => e.st === 'under' ? { x: -4600, z: 2300 } : { x: (e.lx ?? K.P.x) + K.rnd(-90, 90), z: (e.lz ?? K.P.z) + K.rnd(-90, 90) };
  const spawn = first => B1.spawn({ x: GX, z: GZ, h: Math.PI, min: MIN, arm: .1, veil: 1, low: 1, lead: .95, first, prey, on });
  // 島の裏から出てくる艇
  function boats(n, x, z) { const l = Q.wave(['haze', 'ida', 'haze', 'haze'].slice(0, n).map((id, i) => [id, i * 90, (i % 2 ? 1 : -1) * 110]), { x, z }); t.run('foe', { n: l.length }); return l; }
  // 陰の縁を、海の上の破線で示す。自艦の近くと、次の小島だけ
  function edges() {
    const P = K.P; for (const q of SH) {
      if (near(q, P) > 1500) continue; const a = Math.atan2(q.s, q.c), w = Math.asin(q.r * .74 / q.d);
      for (const k of [-1, 1]) {
        const c = Math.cos(a + w * k), s = Math.sin(a + w * k);
        for (let d = q.d + 40; d < q.d + 900; d += 80) {
          const x = GX + c * d, z = GZ + s * d, x1 = x + c * 44, z1 = z + s * 44; W.line(x, W.height(x, z) + 1.6, z, x1, W.height(x1, z1) + 1.6, z1, 2, .16, .42, .46, 0);
        }
      }
    }
  }
  // 次に向かう陰。通り過ぎた小島は数えない
  const next = () => { const P = K.P, D = Math.hypot(P.x - GX, P.z - GZ); return SH.find(q => near(q, P) > 190 && q.d + q.r + 290 < D - 60); };

  return {
    sky: 'cold', land: ['tokuno'], cpMax: 2, lone: 1, mr: 2600, tag: B1.tag, bar: () => K.B.ph < 3 ? B1.bar() : null, CINE: {
      ...B1.CINE,
      // 沖から、燃える山と砲の跡を見る
      last(u, C) {
        const P = K.P, tall = innerWidth < innerHeight, a = Math.atan2(P.z - GZ, P.x - GX) + .16 - C.t * .004, D = tall ? 300 : 230;
        Q.eye(P.x + Math.cos(a) * D, 26 + C.t * .5, P.z + Math.sin(a) * D, GX, tall ? 150 : 90, GZ);
      }
    },
    gl: { 1: ['小島の陰を伝って近づく', '撃った直後に、次の陰へ渡る'], 2: ['バベルを壊す', '後ろの扉が開いている 6 秒の間に撃つ'] },
    open(ph) {
      const P = K.P; W.U.uAmp.value = .42; K.B.my = {}; W.islands(IS.map(([x, z, r, h]) => ({ x, z, r, h, e: 1 }))); B1.prep(); spawn(ph > 1 ? 7 : 2.5);
      Object.assign(P, ph > 1 ? { x: SH[3].x, z: SH[3].z, h: .9, v: 12 } : { x: -4830, z: -1500, h: 1.5, v: 26 });
      // 昨日の上陸で沈められた舟艇
      for (const [x, z, h] of [[-1500, -300, .4], [-1660, -120, 2.1], [-1480, 90, -.6]]) Q.wreck(merc('f:lcu', '#6f7a6c'), x, z, { h, roll: .3, down: -1.2, fire: .45 });
    },
    cineEnd(k) { if (k === 'babel' && K.B.ph === 1) K.cine('in', 4.4); },
    tick() { if (K.B.ph < 2 && !K.B.cine) edges(); },
    marks() {
      if (K.B.ph > 2) return []; const q = K.B.ph === 1 && next(), o = B1.marks();
      if (q) o.push({ x: q.x, z: q.z, y: 14, n: '島の陰', c: '#7fd0ff', a: .9, ar: 1 }); else if (K.B.ph === 1) o.push({ x: -1700, z: 1210, y: 14, n: '砲の真下', c: '#7fd0ff', a: .9, ar: 1 });
      return o;
    },
    // 陰で次の弾を待ち、撃った直後に渡る。真下では、ゆっくり行き来する
    ap() {
      const P = K.P, m = my(); m.w ??= K.B.ph > 1 ? 6 : 0; const q = WAY[m.w], d = Math.hypot(q[0] - P.x, q[1] - P.z);
      if (q[2] && d < 150) { if (B1.left() > B1.full() - 2.2 && B1.full() > 9) m.w++; return [q[0], q[1], { thr: d < 70 ? 0 : .25 }]; }
      if (!q[2] && d < 140) m.w = m.w > 9 ? 9 : m.w + 1; return [q[0], q[1], { thr: m.w > 8 ? .35 : 1, dodge: 1 }];
    },
    PH: {
      1: {
        goal: () => '小島の陰を伝って近づく',
        enter() {
          Q.solo(); K.B.last = { x: GX, z: GZ }; Snd.music('strait'); K.cine(UI.brisk ? 'in' : 'babel', UI.brisk ? 5 : 7.2); if (!UI.brisk) UI.card('固定砲・砲身 312 m', 'バベル'); t.run('go');
        },
        step(dt) {
          const m = my(), P = K.P; if (K.B.cine) return;
          // 3 つ目の小島に近づくと、艇が出てくる
          if (!m.b1 && near(P, SH[2]) < 620) { m.b1 = 1; boats(3, -2300, -250); }
          // 同じ陰に長くいると、艇が回り込んでくる
          m.h = B1.state() === 'hide' ? (m.h || 0) + dt : 0; if (m.h > 44) { m.h = 0; Q.wave([['haze', P.x - 1500, P.z + 700], ['ida', P.x - 1400, P.z - 800], ['haze', P.x - 1700, P.z]]); }
          if (!m.b2 && near(P, SH[3]) < 420) { m.b2 = 1; Q.at(9, () => K.B.ph === 1 && Q.wave([['haze', -1500, 2700], ['ida', -1650, 2850]])); }
        }
      },
      2: {
        goal: () => `後ろの扉が開いたら撃つ　残り ${Math.max(0, Math.ceil((B1.e?.hp || 0) / (B1.e?.max || 1) * 100))} %`,
        enter(re) {
          const B = K.B; B.co = Math.max(B.co || 0, 2); Snd.music('last', 1.5); if (re) { Q.solo(); K.cine('in', 5); } else Q.must(t.say('close'));
          const more = l => () => my().fin || Q.wave(l);
          Q.seq([[re ? 26 : 12, () => my().fin || boats(3, -1500, 2650)], [re ? 52 : 38, more([['haze', -2500, -500], ['ida', -2400, -700], ['haze', -2650, -600]])],
            [80, more([['haze', -1600, 2800], ['ida', -1700, 2900]])]]);
        },
        step() { if (my().s2 && !my().c2) { my().c2 = 1; if (K.B.re) Q.must(t.say('close')); } }
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B, P = K.P; UI.cut(); for (const f of K.E) if (f !== B1.e && !f.dead) f.gone = 1; K.ms = []; K.tp = [];
          K.put(P, { x: -2150, z: 1450, h: 1.9, v: 6 }); K.I.thr = K.I.thrS = .15; Snd.music('done', 1.5); K.cine('last', 1e9, { hold: 1 });
          K.after(1.6, () => { if (K.B === B) K.talk(t.say('end'), () => K.after(1.6, () => { if (K.B === B) K.win(0); })); });
        },
        step() { }
      }
    }
  };
});
