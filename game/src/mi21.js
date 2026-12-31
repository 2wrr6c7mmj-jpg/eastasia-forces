// 作戦 21「大島海峡」：山に挟まれた細い海峡の奥へ進み、入り江に隠れた補給船 5 隻を沈める
// 南の山の上を走る砲車ベヘモットが、山の切れ目に出るたびに撃ってくる。両方を終えたら終わり
Story.add(21, (K, Q, t) => {
  const { W, T, clamp } = K, R = BsRatte(K, Q), SIGHT = 1450;   // 山でレーダーが届かないので、見張りに見える距離まで近づいて初めてねらえる
  // 砲車の道：海峡のすぐ南の尾根の、表と裏を行き来する。南の岸に寄って進む自艦から 700〜1,250 m に、見える所と隠れる所が並ぶ
  const PATH = [[255, 1148], [94, 1255], [122, 1643], [224, 2018], [500, 2079], [623, 2253], [1069, 2265], [1247, 1933],
    [1511, 1931], [1655, 2144], [1918, 2222], [2244, 1924], [2454, 1963], [2528, 2288], [2444, 2491], [2468, 2781]];
  const U0 = 3490;   // 登場する所（道の始まりからの m）。東の口のすぐ左の山の上
  // 補給船のいる入り江。東の口から奥への順
  const BAY = [[2489, 1672], [1202, 1639], [524, 1158], [-360, 474], [760, -640]];
  // 自動操縦の道。南の岸に寄って奥へ
  const WAY = [[3000, 1650], [2350, 1290], [1850, 1190], [1300, 1330], [930, 1080], [640, 780], [420, 560], [430, 220], [500, -120], [470, 260]];
  let sg = null, vg = null;
  const my = () => K.B.my, now = (k, v) => UI.first(t.say(k, v)), left = () => my().s.filter(s => !s.dead).length, near = s => Math.hypot(s.x - K.P.x, s.z - K.P.z);

  // ───────── 補給船と、山の上の小さい物
  function supply([x, z], i) {
    const a = K.agent(merc('f:cargo', '#59615c'), 'm'), [gx, gz] = Land.grad(x, z), hp = 560 * DF().hp;
    Object.assign(a, { x, z, h: Math.atan2(gz, gx) + (i % 2 ? 1 : -1) * Math.PI / 2, n: '連邦の補給船', hp, max: hp, val: 700, hid: 1, sup: 1 },
      { vm: 0, v: 0, R: 1, tr: 0, side: 1, g: [], mc: 99, pc: 99, nom: 1, path: [], stay: 1, pd: 0 });
    a.s.place(x, z, a.h, 0, 0, 0); K.E.push(a); return a;
  }
  // 形は 1 回だけ作る。f(b, 置く関数) の置く関数は、地面の高さに合わせて置く
  const build = (x0, z0, f) => W.weld(Parts.build(b => f(b, (x, z, a, g) => b.at(x, Land.y(x0 + x, z0 + z) - Land.y(x0, z0) - .4, z, { ry: a }, g))));
  function lay(g, x, z, col) {
    const m = new T.Mesh(g, W.shipMat({ pat: 0, col }, 3)); m.scale.setScalar(.01); m.position.set(x, Land.y(x, z), z); m.castShadow = true; Q.put(m);
  }
  // 砲車の大きさが分かるように、道のわきに電柱とトラックを並べる
  const SX = 2130, SZ = 2010;
  const pole = b => { b.drum(0, 0, 0, 9, .22, .16, 24, 6); b.box(-.12, .12, 7.6, 7.9, -1.6, 1.6, 24); b.box(-.12, .12, 8.4, 8.6, -1.1, 1.1, 24); };
  const truck = b => {
    b.box(-3.6, 1.6, 1, 3.6, -1.25, 1.25, 1); b.box(1.8, 3.8, .9, 3, -1.2, 1.2, 1); b.box(2.9, 3.86, 1.9, 2.8, -1.05, 1.05, 3);
    for (const u of [-2.6, -1.2, 2.7]) for (const s of [-1, 1]) b.disc(u, .55, s * 1.2 - .15, s * 1.2 + .15, .55, 7, 10);
  };
  const house = (b, i) => {
    const L = 4 + i % 3; b.box(-L, L, 0, 3.6, -3.2, 3.2, 15);
    b.fr(-L - .7, L + .7, -3.9, 3.9, 3.6, -L, L, -.2, .2, 6, i % 4 ? 26 : 24); b.box(L, L + .06, .6, 2.4, -1.4, 1.2, 7);
  };
  function props() {
    sg ||= build(SX, SZ, (b, put) => {
      for (let i = 0; i < 9; i++) put(-20 + (i - 4) * 25, -22 - (i - 4) * 22.8, .74, pole);
      for (const [x, z, a] of [[-76, 22, .7], [-66, 12, .8], [-10, -52, .5]]) put(x, z, a, truck);
    });
    // 山の上の集落。戦いの場所から離れた、西の斜面
    vg ||= build(-260, 930, (b, put) => { for (let i = 0; i < 15; i++) put(-120 + (i * 53 % 240), -50 + (i * 37 % 105), i * .9, b => house(b, i)); });
    lay(sg, SX, SZ, '#5a6152'); lay(vg, -260, 930, '#8a8678');
  }

  // ───────── 砲車
  const on = {
    hide() { if (K.B.t > 22) Q.cue('shade', t.say('shade')); }, open() { Q.cue('lid', t.say('lid')); }, half() { now('half'); }, dead() { my().rd = 1; UI.cut(); UI.mark('ベヘモット　破壊', 1); }
  };
  const tank = o => R.spawn({ path: PATH, hp: 3300, cap: .2, n: 3, dm: 1.05, cd: [6.6, 5.4], see: .7, rest: [3, 5.5], chase: 1, on, ...o });
  // シリウスは、海峡の東の口で待つ
  const wait = () => { K.A.hold = 1; K.A.v = 0; K.put(K.A, { x: 3820, z: 2330, h: -2.5 }); };
  const boats = (l, say) => { const w = Q.wave(l); if (say) Q.must(t.say('foe', { n: w.length })); };

  return {
    sky: 'polar', land: ['oshima'], cpMax: 2, lone: 1, mr: 1600, tag: R.tag, broke: R.broke,
    gl: { 1: ['入り江の補給船 5 隻を沈める', '南の岸に沿って、海峡の奥へ進む'], 2: ['補給船を沈め、ベヘモットを壊す', '砲車は、撃った後に後ろの蓋が開く'] },
    open(ph) {
      const P = K.P, m = K.B.my = { s: [] }; W.U.uAmp.value = .3; K.M.kn = .85; K.M.quiet = ph > 1 ? 0 : 1; R.prep(); props(); m.s = BAY.map(supply);
      Object.assign(P, ph > 1 ? { x: 900, z: 1060, h: -2.35, v: 14 } : { x: 3230, z: 1860, h: -2.42, v: 18 }); K.I.thr = K.I.thrS = .5;
      if (ph > 1) for (const s of m.s.slice(0, 3)) Object.assign(s, { dead: 1, gone: 1 });
      if (ph > 1) { tank({ u: 1500 }); R.e.hp = R.e.max * .62; }
    },
    close() { if (K.M) { K.M.kn = 1; K.M.quiet = 0; } },
    CINE: {
      ...R.CINE,
      // 両側の山の間へ入っていく自艦を、後ろの高い所から見る
      gate(u) {
        const P = K.P, D = 330 - u * 90, a = P.h + Math.PI + .5 - u * .3;
        Q.eye(P.x + Math.cos(a) * D, 46 - u * 14, P.z + Math.sin(a) * D, P.x + Math.cos(P.h) * 300, 42, P.z + Math.sin(P.h) * 300);
      },
      // 道のわきの低い所から、走ってくる砲車を見上げる
      run(u, C) {
        const e = R.e; if (!e) return; C.p ||= [e.x - 122, e.z - 14];
        const [x, z] = C.p; Q.eye(x, Land.y(x, z) + 5 + u * 3, z, e.x, e.yy + 17, e.z);
      }
    },
    cineEnd(k) { if (k === 'gate') K.cine('in', 4); if (k === 'run') K.M.quiet = 0; },
    tick() {
      const B = K.B, P = K.P, m = my(); if (B.over || B.cine || B.ph > 2) return;
      for (const s of m.s) if (s.hid && !s.dead && near(s) < SIGHT && !Land.block(P.x, P.z, s.x, s.z, 45, 16, 0)) { s.hid = 0; if (!m.fd) { m.fd = 1; t.run('find'); } UI.mark('補給船を見つけた', 1); Snd.play('click'); }
    },
    ap() {
      const P = K.P, m = my(); m.w ??= K.B.ph > 1 ? 5 : 0;
      if (!left()) return Math.hypot(P.x - 900, P.z - 1040) > 160 ? [900, 1040, { thr: .8 }] : [1000, 1130, { thr: .3 }];
      const q = WAY[m.w]; if (Math.hypot(q[0] - P.x, q[1] - P.z) < 150) m.w = m.w === 9 ? 6 : m.w + 1;
      return [q[0], q[1], { thr: m.s.some(s => !s.dead && !s.hid) ? .4 : .75 }];
    },
    marks() {
      const s = my().s.find(s => !s.dead && s.hid), o = R.marks(); if (s && K.B.ph < 3) o.push({ x: s.x, z: s.z, y: 26, n: '入り江', c: '#7fd0ff', a: .9, ar: 1 }); return o;
    },
    PH: {
      1: {
        goal: () => `補給船を沈める　残り ${left()}　${hull()}`,
        enter() {
          wait(); Snd.music('strait'); K.cine(UI.brisk ? 'in' : 'gate', UI.brisk ? 5 : 6.4); t.run('go');
          const rat = () => {
            tank({ u: U0, dir: -1, run: 1 }); K.cine('run', 6.8); UI.cut(); t.run('rat', null, 1); UI.card('陸上の砲車・全長 92 m', 'ベヘモット'); Snd.music('fight', 1);
          };
          Q.seq([[UI.brisk ? 6 : 12.5, rat], [33, () => boats([['haze', 1500, 700], ['ida', 1350, 500], ['haze', 1250, 800]])], [70, () => boats([['ida', 700, 200], ['haze', 850, 50]])]]);
        },
        kill, step() { if (!K.B.done && (left() < 3 || K.P.x < 760)) { K.B.done = 1; K.go(2); } }
      },
      2: {
        goal: () => left() ? `補給船を沈める　残り ${left()}　${hull()}` : `砲車を壊す　残り ${pct()} %`,
        enter(re) {
          const B = K.B; B.co = Math.max(B.co || 0, 2); Snd.music('last', 1.5); if (re) { wait(); K.cine('in', 5); }
          Q.seq([[re ? 7 : 2, () => boats([['haze', 200, -1100], ['ida', 400, -1250], ['haze', 50, -1300], ['ida', 300, -1500]], 1)],
            [38, () => left() > 1 && boats([['haze', -200, -1100], ['ida', -350, -1000], ['haze', -100, -1250]])]]);
        },
        kill, step() { const B = K.B; if (B.done || left() || !my().rd) return; B.done = B.fin = 1; B.tEnd ||= B.t; K.ms = K.ms.filter(m => m.own); K.sh = K.sh.filter(s => s.own); K.rings = []; Snd.music(null, 3); Q.at(4.5, () => K.go(3)); }
      },
      3: {
        goal: () => '',
        // 山の上の集落の下に、艦を寄せる
        enter() {
          const P = K.P; for (const f of K.E) if (!f.dead) Object.assign(f, { tru: 1, act: null, g: [] }); K.put(P, { x: 40, z: 560, h: 2.5, v: 4 }); K.A.out = 0;
          UI.cut(); Q.calm(t.say('end'), null, { c: ['08 時 30 分', '大島海峡'], a: -1.12, d: innerWidth < innerHeight ? 300 : 240, y: 24, thr: .1 });
        },
        step() { }
      }
    }
  };
  function pct() { return Math.max(0, Math.ceil(R.e.hp / R.e.max * 100)); }
  function hull() { const e = R.e; return !e ? '' : e.dead ? '砲車は止まった' : `砲車 ${pct()} %`; }
  function kill(e) { if (!e.sup) return; const n = left(); if (n) t.run('ship', { n }); }
});
