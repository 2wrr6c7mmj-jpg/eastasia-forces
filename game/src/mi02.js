// 作戦 2「那覇港の脱出」：フェリー 4 隻が 1 隻ずつ岸壁を離れ、沖の集合点へ向かう。空襲と、回り込んで来る艇から守る
// この海だけは、画面の上が南（nr）。港の岸壁が東、沖が西になる
Story.add(2, (K, Q, t) => {
  const { W, fx, clamp } = K, GX = 1450, COL = ['#1f3a5c', '#2c5a4a', '#5c2f2a', '#3b3f58'], BZ = [-330, -110, 110, 330];
  const my = () => K.B.my, all = () => my().f, there = () => all().filter(f => f.ok).length, lost = () => all().filter(f => f.halt).length, out = () => all().filter(f => f.go && !f.ok && !f.halt);
  const near = () => out().sort((a, b) => b.x - a.x)[0] || all().find(f => !f.halt && !f.ok) || K.P;   // いちばん沖に出ている船
  function ferry(i) {
    return K.friend(merc('f:ferry', COL[i]), Port.QX + 36, BZ[i], { n: `フェリー ${i + 1} 番船`, no: i, h: i < 2 ? Math.PI / 2 : -Math.PI / 2, v: 0, vm: 0, hp: 640, max: 640, tr: .17 });
  }
  function leave(i) { const f = all()[i]; f.go = 1; f.vm = 30; f.path = [[Port.QX + 230, BZ[i] * .5 + 20], [-520, 30], [500, 20], [GX + 700, -60]]; t.run('off.' + i, null, 1); Snd.play('horn'); }
  // 集合点に着いた船は、敵にねらわれず、ゆっくり回る
  function arrive(f) { f.ok = 1; f.neu = 1; f.vm = 9; f.hp = Math.max(f.hp, 400); f.path = null; Snd.play('ok'); UI.mark(`${f.n}　集合点に到着`, 1); if (there() === 2 && !my().hf) { my().hf = 1; Q.at(3, () => t.run('half')); } }
  // 動けなくなった船は、沈まずに止まる。1 隻目はうすづきが引き、2 隻目で失敗
  function stall(f) {
    f.hp = 1; f.halt = f.neu = 1; f.vm = 0; f.way = f.path.slice(f.pi || 0); f.path = null; f.pi = 0; fx.boom(f.x, 9, f.z, 2); Snd.at('boom', f.x, f.z, 2);
    if (lost() > 1) return K.fail('フェリー 2 隻が航行不能'); UI.alert(`${f.n}　航行不能`); t.run('lost'); for (const e of K.E) if (e.goal === f) e.goal = near(); const v = Mob.S[0]; if (v) { v.wd = 1; v.stp = tow(f); }
  }
  // うすづきがフェリーの前へ回り、向きをそろえてから、綱で引いて沖へ出る
  const tow = f => {
    let tied = 0; return (a, dt) => {
      const to = tied && f.way[f.pi] || [f.x + Math.cos(f.h) * 900, f.z + Math.sin(f.h) * 900], be = Math.atan2(to[1] - f.z, to[0] - f.x), l = (f.L + a.L) * .5 + 46, gx = f.x + Math.cos(be) * l, gz = f.z + Math.sin(be) * l, d = Math.hypot(gx - a.x, gz - a.z);
      const h = d > 70 ? Math.atan2(gz - a.z, gx - a.x) : be, w = K.wrap(h - a.h), v = tied ? f.v + (d > 24 ? 3 : 0) : d > 70 ? clamp(d * .09, 5, 26) * (Math.abs(w) > 1.2 ? .4 : 1) : 1.5;
      a.h += clamp(w, -.2 * dt, .2 * dt); a.v += (v - a.v) * dt * .6; a.vx = Math.cos(a.h) * a.v; a.vz = Math.sin(a.h) * a.v; a.x += a.vx * dt; a.z += a.vz * dt; a.s.place(a.x, a.z, a.h, a.v, 0, dt);
      if (!tied && d < 80 && Math.abs(w) < .35) { tied = 1; f.path = f.way; f.vm = 15; }
      if (tied) { const p = K.loc(f, f.L * .46, 9, 0), q = K.loc(a, -a.L * .47, 6, 0); W.line(...p, ...q, .3, .3, .28, .24, 1); }
    };
  };
  const air = (n, x, z, h = 150) => { const g = near(); return Q.wing(n, x, z, g, {}); };

  const line = () => `フェリーを集合点まで護衛　到着 ${there()}／4${lost() ? `　航行不能 ${lost()}` : ''}`;

  return {
    sky: 'noon', port: 1, nr: 180, cpMax: 2, mob: { s: 'm', f: 4, e: 6, n: 10, t: 16 },
    gl: { 1: ['フェリー 4 隻を護衛', '集合点は港口の西 1.5 マイル'], 2: ['残りのフェリーを護衛', '失敗条件　フェリー 2 隻の航行不能'] },
    open(ph) {
      const P = K.P, B = K.B; Port.open(0, 330); Port.lamp(1); W.U.uAmp.value = .6; W.U.uFog.value = .00014; B.my = { f: [] }; B.my.f = [0, 1, 2, 3].map(ferry); K.M.kn = 1;
      Object.assign(P, { x: -330, z: 560, h: .2, v: 14 });
      Q.wreck(merc('f:cargo', '#5a3b32'), -500, -300, { n: '擱座した貨物船', h: 1.1, roll: .3, down: -5 }); Q.wreck(merc('f:cargo', '#3c4a50'), -430, 330, { n: '擱座した貨物船', h: -.7, roll: -.24, down: -4 });
      if (ph > 1) for (const i of [0, 1]) { const f = my().f[i]; Object.assign(f, { x: GX + 60 + i * 260, z: -220 + i * 330, h: 2 + i, v: 8, go: 1 }); arrive(f); }
      Port.burn(Port.QX - 260, 14, -420, 1.6); Port.burn(Port.QX - 420, 20, 260, 1.4);
    },
    // 岸壁に並んだフェリーを、低い所から見る
    CINE: { quay(u) { const z = 560 - u * 210; Q.eye(Port.QX + 250 - u * 40, 11 + u * 9, z, Port.QX + 40, 15, z - 420); } },
    tick() { for (const f of all()) if (f.go && !f.ok && !f.halt && f.x > GX) arrive(f); },
    ap: () => { const f = near(); return [f.x + 330, f.z + 190]; },
    marks: () => [{ x: GX, z: 0, y: 30, n: '集合点', c: '#9fd4e6', a: .8 }, ...all().filter(f => !f.ok).map(f => f.halt ? { x: f.x, z: f.z, y: 34, n: `${f.n}　航行不能`, c: '#9fb2ba', a: .7 } : { x: f.x, z: f.z, y: 34, n: f.n, c: f.hp < f.max * .4 ? '#ff8d7a' : '#dcb566', v: clamp(f.hp / f.max, 0, 1), a: f.go ? 1 : .55 })],
    loss: () => ['航行不能のフェリー', lost(), 2],
    // 岸壁にいる間と、集合点に着いた後は、動けなくならない
    hitF(f) { if (f.no == null) return; if (f.halt) { f.hp = 1; return; } if (!f.go || f.ok) f.hp = Math.max(f.hp, f.max * .5); if (f.hp <= 0) return stall(f); K.chat('fh', 22, 'CIC', [t.say('hit')[0][1]]); },
    PH: {
      1: {
        goal: line,
        enter(re) {
          K.A.hold = 1; K.A.v = 0; K.put(K.A, { x: -260, z: -620, h: 0 }); Snd.music('strait'); K.cine(re ? 'in' : 'quay', re ? 6.4 : 7.4);
          const x = 900, z = 3100; Q.seq([
            [1, () => t.run('go', { tb: K.tb(x, z), n: Q.wn(4) })], [6, () => air(4, x, z)], [11, () => leave(0)], [27, () => t.run('wreck')],
            [32, () => { K.raid(4, 1.1, 3000, { at: near(), sp: .4 }); Q.wave([['haze', 1300, -2300], ['ida', 900, -2500]], { g: near }); }], [44, () => leave(1)], [53, () => { const n = Q.wn(4); air(4, -200, -3100); K.say(K.L, `無人機 ${n}、南からも接近。フェリーに向首。`); }], [65, () => K.vampire(6, .5, 3200, { sp: .6 })]
          ]);
        },
        step() { const B = K.B; if (B.pt > 82 && !B.cine && !B.ST) K.go(2); }
      },
      2: {
        goal: line,
        enter(re) {
          const B = K.B; B.co = Math.max(B.co || 0, 1); if (re) { Object.assign(K.P, { x: -200, z: 300 }); K.A.hold = 1; K.A.v = 0; K.put(K.A, { x: -260, z: -620, h: 0 }); } Snd.music('fight', 1.5);
          Q.seq([
            [re ? 6 : 2, () => leave(2)], [13, () => aw()], [36, () => leave(3)], [48, () => { my().gate = Q.wave([['haze', 700, 2500], ['haze', 1050, 2600], ['ida', 380, 2700], ['okoze', 900, 2950, { hp: 700 }]], { g: near }); t.run('gate'); }],
            [68, () => air(5, 2900, -1500)], [82, () => K.vampire(6, .2, 3300, { sp: .8, at: near() })], [96, () => Q.wave([['haze', 1500, -2500], ['haze', 1900, -2300], ['ida', 1200, -2700]], { g: near })], [114, () => K.raid(6, -.6, 3000, { at: near(), sp: .7 })]
          ]);
        },
        step() {
          const B = K.B; if (B.done || there() + lost() < 4) return;
          B.done = B.fin = 1; K.ms = K.ms.filter(m => m.own); for (const e of K.E) if (!e.dead && e.k !== 'a') Object.assign(e, { tru: 1, act: null, g: [], goal: null, vm: 34, path: [[e.x + 2500, e.z + 5000]] }); else if (e.k === 'a') { e.away = 99; e.ah = .6; } Snd.music(null, 3); Q.at(4, () => K.go(3));
        }
      },
      3: { goal: () => '', enter() { Q.calm(t.say('end'), null, { c: ['1210', '那覇港'], o: { x: Port.LH[0], z: Port.LH[1] }, a: .55, d: 300, y: 20 }); }, step() { } }
    }
  };
  // 2 方向から一度に来て、1 発ずつでは間に合わない。AW AUTO を使わせる
  function aw() { const a = .62, n = 14; K.raid(8, a, 3300, { sp: .8, gap: .26, just: 1, f: .5 }); K.raid(6, -.7, 3500, { sp: .6, gap: .3, just: 1, f: .6 }); UI.first(t.say('aw', { tb: K.tb(K.P.x + Math.cos(a) * 3000, K.P.z + Math.sin(a) * 3000), n })); UI.tip('「AW AUTO」を押すと、全艦の対空誘導弾で分担して迎撃する'); }
});
