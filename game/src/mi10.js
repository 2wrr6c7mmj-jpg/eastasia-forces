// 作戦 10「日向灘の潜水艦」：南へ下る補給船 5 隻に付き、速力を落として潜水艦を探す → 海の中から大砲を出して撃つケートスを沈める
// 船団は西（陸の側）、自艦は東（沖の側）。1 番船は無線で話すので、ねらわれず、沈まない
// その時にしか言えない台詞（t.say で取り出した配列）。ほかの無線に押し出されたら、次に同じ事が起きた時に、もう一度言う。1 度始まったら、もう言わない。後の作戦でも使う
Battle.KT.cue = (k, l) => { const d = Battle.B.cu ||= {}; if (!d[k]) UI.first(l.map(([w, s], i) => [w, s, i ? null : () => { d[k] = 1; }])); };
Story.add(10, (K, Q, t) => {
  const { W, clamp, rnd } = K, C = BsCetus(K, Q), S0 = Math.PI / 2, V = 17.4, TH = .43;   // 南の向き、12 ノット、12 ノットになる出力
  const my = () => K.B.my, all = () => my().f, live = () => all().filter(f => !f.dead), lost = () => 5 - live().length;
  const subs = () => K.E.filter(e => e.k === 'u' && !e.dead && e !== C.e);
  const POS = [[-330, 430], [-570, 250], [-330, 60], [-570, -120], [-330, -310]], COL = ['#2f4a5c', '#5b3a30', '#4a5440', '#3a3f45', '#5c4a33'];
  // 1・3・5 番は貨物船、2・4 番はタンカー
  const ship = ([x, dz], i) => K.friend(i % 2 ? merc('f:tanker', COL[i], .5) : merc('f:cargo', COL[i]), x, dz, {
    n: `補給船 ${i + 1} 番船`, no: i, h: S0, v: V, vm: V, hp: 230, max: 230, path: [[x, 1e5]]
  });
  // ケートスがねらう船。3 回に 1 回は自艦
  const prey = () => { const l = live().filter(f => f.no); return l.length && Math.random() < .68 ? K.pick(l) : K.P; };
  // 哨戒ヘリを、もうソーナーを下ろしている所から始める
  function dip(x, z) {
    const B = K.B, c = B.cine; B.cine = null; K.P.scd = 0; K.AS.helo(); B.cine = c; K.P.scd = 0; UI.cut();
    Object.assign(K.AS.H, { x, z, gx: x, gz: z, y: 24, h: S0 + .5, v: 0, s: 'dip', t: 0, n: 0 });
  }
  // 潜水艦を 1 隻出す。a は自艦から見た向き（真南が 1.57、東が 0）、d は距離
  const sub = (a, d, o) => { const P = K.P; return K.AS.spawn(P.x + Math.cos(a) * d, P.z + Math.sin(a) * d, { h: a + Math.PI, rng: 1250, ...o }); };
  // 1 隻目だけは、ソーナーが聞き取った所で説明を入れる。言い終わるまで HATS を止めておく
  function lesson() {
    const e = my().u = sub(.95, 1650, { t: 40, nz: 2.1, c1: 1 }); my().say = 1;
    const go = () => {
      my().say = 0;
      t.talk('sub', () => { K.M.quiet = 0; Object.assign(e, { det: 1.25, hold: 15, ex: e.x, ez: e.z }); Snd.play('ok'); }, { tb: K.tb(e.x, e.z) });
    };
    my().hear = () => { if (my().say && (e.det > .3 || e.dead)) go(); }; Q.at(11, () => my().say && go());
  }
  const on = {
    // 浮く前の知らせは、ほかの無線を待たせて、すぐに流す
    rise(e) { const v = { tb: K.tb(e.x, e.z) }; if (my().k1) UI.first(t.say('rise', v)); else t.run('cetus', v, 1); },
    up() { if (my().k1) return; my().k1 = 1; K.cine('gun', 5.8); UI.card('砲撃潜水艦・全長 270 m', 'ケートス'); Snd.music('fight', 1); },
    dive() { Q.cue('dive', t.say('dive')); },
    half() { UI.cut(); t.run('surf', null, 1); Q.at(2.4, () => { C.surface(); K.cine('cetus', 6); Snd.music('last', 1.5); }); },
    // 沈んだ後に、残った弾や魚雷で船がやられないようにする
    dead() { K.B.tEnd ||= K.B.t; Snd.music(null, 3); Q.at(0, () => { K.tp = K.tp.filter(m => !m.foe); K.sh = K.sh.filter(q => q.own); K.rings = []; }); Q.at(6, () => K.go(3)); }
  };

  return {
    sky: 'noon', asw: 1, cpMax: 2, nosup: 1, tag: C.tag, marks: () => [
      ...C.marks(), ...live().map(f => ({ x: f.x, z: f.z, y: 30, n: `${f.no + 1} 番船`, c: f.hp < f.max * .6 ? '#ff8d7a' : '#ffc14d', v: clamp(f.hp / f.max, 0, 1), a: .85 }))
    ],
    gl: { 1: ['潜水艦 3 隻を沈める', '速力を 12 ノットまで落とすと、よく聞こえる'], 2: ['ケートスを沈める', '砲身が海から出ている間は、主砲も当たる'] },
    open() {
      const P = K.P; W.U.uAmp.value = .42; K.B.my = { f: POS.map(ship), n: 5 }; C.prep();
      Object.assign(P, { x: 0, z: 0, h: S0, v: V, ml: Math.round(P.ml0 * .48) }); K.I.thr = K.I.thrS = TH;
    },
    close() { K.M && (K.M.quiet = 0); },
    CINE: {
      ...C.CINE,
      // ソーナーを海へ下ろすヘリを、南の低い所から見る。後ろから船団が来る
      dip(u) { const H = K.AS.H, a = 1.95 - u * .3, D = 92 - u * 20; Q.eye(H.x + Math.cos(a) * D, 6 + u * 4, H.z + Math.sin(a) * D, H.x, 17, H.z); },
      // 海から出た砲身を、すぐ横から見る
      gun(u) {
        const e = C.e; if (!e) return; const a = e.h + .85 - u * .35, D = 150 - u * 26;
        Q.eye(e.x + Math.cos(a) * D, 9 + u * 5, e.z + Math.sin(a) * D, e.x + Math.cos(e.h) * 34, 12, e.z + Math.sin(e.h) * 34);
      }
    },
    cineEnd(k) { if (k === 'dip') K.cine('in', 4.6); },
    tick() {
      my().n = live().length; my().hear?.();
      // ケートスは、初めて浮くまで、どこにいるか分からない
      const e = C.e; if (e && !my().k1) e.det = e.hold = 0;
    },
    // 1 番船は、煙を出しても進み続ける
    hitF(f) { const m = my(); if (f.no === 0) f.hp = Math.max(f.hp, f.max * .45); if (f.no != null && f.hp > 0 && !m.hs) { m.hs = 1; t.run('hit'); } },
    loss: () => ['沈んだ補給船', lost(), 3],
    lostF() { if (K.B.over) return; if (lost() >= 3) K.fail('補給船を 3 隻沈められた'); else Q.must(t.say('lost')); },
    ap() { const f = all()[0]; return K.E.some(e => !e.dead && 'ul'.includes(e.k)) ? null : [f.x + 330, f.z + 500, { thr: .55 }]; },
    PH: {
      1: {
        goal: () => `潜水艦を沈める　残り ${3 - (my().k || 0)}　補給船 ${live().length}／5`,
        enter() {
          K.M.quiet = 1; Snd.music('strait'); dip(-300, 980); K.cine(UI.brisk ? 'in' : 'dip', UI.brisk ? 5 : 7.4); t.run('go', null, 1);
          Q.seq([[15, lesson], [42, () => sub(2.35, 1650, { t: 9, nz: 1.5 })], [54, () => sub(.35, 1600, { t: 6, nz: 1.5 })], [60, () => { my().all = 1; }]]);
        },
        kill(e) { if (e.k === 'u') my().k = (my().k || 0) + 1; },
        // 長引いた時は、残りの潜水艦が沖へ離れる
        step() {
          const B = K.B; if (B.done || !my().all || B.SP || (subs().length && B.pt < 170)) return; B.done = 1;
          for (const e of subs()) Object.assign(e, { st: 'flee', t: 99, fh: 0 }); Snd.music(null, 3); Q.at(4, () => K.go(2));
        }
      },
      2: {
        goal: () => `ケートスを沈める${C.e ? `　残り ${Math.max(0, Math.ceil(C.e.hp / C.e.max * 100))} %` : ''}　補給船 ${live().length}／5`,
        enter(re) {
          const B = K.B, P = K.P; K.M.quiet = 0; B.co = Math.max(B.co || 0, 2); Snd.music('low', 2); if (re) { dip(-300, 980); K.cine('in', 5); }
          Q.at(re ? 5 : 2, () => C.spawn({ x: P.x + 900, z: P.z + 1300, first: 1.5, dive: [12, 15], prey, on }));
        },
        // 長引くほど、ケートスのねらいが正確になる。何もしなければ、補給船が沈む
        step() { const e = C.e, u = K.B.pt - 100; if (e && u > 0) { e.c.er = Math.max(12, 45 - u * .4); e.c.fd = 110 + u * .8; } }
      },
      3: {
        goal: () => '',
        // 1 番船の横に並んで、そのまま南へ
        enter() {
          const f = all()[0], P = K.P; K.put(P, { x: f.x + 150, z: f.z - 60, h: S0, v: V }); K.put(K.A, { x: f.x + 420, z: f.z - 420, h: S0, v: V });
          UI.cut(); Q.calm(t.say('end'), null, { c: ['10 時 40 分', '日向灘'], o: { get x() { return (f.x + P.x) / 2; }, get z() { return (f.z + P.z) / 2; } }, a: 1.2, d: 350, y: 17, thr: TH });
        },
        step() { }
      }
    }
  };
});
