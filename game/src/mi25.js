// 作戦 25「那覇港の奪還」：開戦の日に逃げ出した港へ戻る。敵艦と砲台の後ろに街があるので、外れた弾が街に当たらない向きへ回って撃つ → 沖から戻ってくる艇を止める
// 街の後ろから日が昇る空。始まりは日の出の前、終わりは日の出
W.SKY.naha0 ||= { ...W.SKY.first, sun: [-.9, -.045, -.43] };
W.SKY.naha1 ||= { ...W.SKY.dawn, sun: [-.9, .1, -.43] };
Story.add(25, (K, Q, t) => {
  const { W, T, fx, clamp, rnd } = K, hyp = Math.hypot, [LX, LZ] = Port.LH;
  // QX 岸壁の線、WID 街の南北の半分の幅、FAR 敵を越えた弾が届く距離
  const QX = Port.QX, WID = 860, FAR = 1800;
  // 敵艦：[種類, x, 南北に動く範囲, 撃ち始める秒]。街を後ろにして、岸壁と平行にゆっくり動く
  const SHIP = [['okoze', -230, -430, 40, 0], ['okoze', -200, 150, 600, 4], ['kajika', -720, -280, 40, 26], ['hata', -700, 130, 520, 40]];
  const FORT = [-905, -1045, -1190], SHORE = [-1610, 1010];
  const my = () => K.B.my, now = (k, v) => Q.tell(t.say(k, v)), alive = l => l.filter(e => !e.dead && !e.gone).length;

  // 街の海側の縁。岸壁の両側では、丸い岸に沿って奥へ下がる
  const edge = z => Math.abs(z) < 640 ? QX - 60 : -3640 + Math.sqrt(2130 * 2130 - z * z);
  // (x0,z0) から (x1,z1) へ撃った弾が外れた時に、街に当たる所。先に街が無ければ null
  function past(x0, z0, x1, z1) {
    const d = hyp(x1 - x0, z1 - z0) || 1, dx = (x1 - x0) / d, dz = (z1 - z0) / d; if (dx > -.04) return null;
    const s = Math.max(0, (QX - 60 - x1) / dx), z = z1 + dz * s; return s < FAR && Math.abs(z) < WID ? [edge(z), z] : null;
  }
  // 街が後ろにある時に撃つと、何発かは敵の上を越えて街へ飛ぶ。砲の多い艦でも、飛ぶのは 1.6 秒に 1 発まで
  function stray(s) {
    const B = K.B, m = my(), h = past(s.sx, s.sz, s.ex, s.ez); s.see = 1; if (!h || B.over || B.done || B.t < m.sk || Math.random() > .55) return; m.sk = B.t + 1.6;
    const tz = h[1] + rnd(-40, 40), tx = edge(tz) - rnd(0, 130), D = hyp(tx - s.sx, tz - s.sz), y = Math.max(4, Port.land(W.isl[0], tx, tz)) + rnd(5, 15);
    Object.assign(s, { ex: tx, ey: y, ez: tz, T: s.t + D / s.v, H: D * .035, dmg: 0, port: 4.5, ally: 1 });
  }

  // 敵艦は、決まった範囲を行き来する。撃ち始めるまでは、砲も誘導弾も止めておく
  function fleet() {
    const l = SHIP.map(([id, x, a, b]) => [id, x, (a + b) / 2, { vm: 10, h: Math.PI / 2, path: [[x, b, 60], [x, a, 60]], side: 1 }]);
    return Q.wave(l).map((e, i) => Object.assign(e, { ga: e.g, ac0: e.act, g: [], act: null, wk: SHIP[i][4] }));
  }
  function patrol() {
    const B = K.B; my().e.forEach((e, i) => {
      const [, x, a, b] = SHIP[i]; if (e.dead) return; if (e.pi > 1) e.path = [[x, b, 60], [x, a, 60]];
      if (e.ac0 && !B.cine && B.pt > e.wk + 8) { e.g = e.ga; e.act = e.ac0; e.ac0 = null; }
    });
  }
  // 防波堤の砲台。下に、防波堤を広げたコンクリートの台を置く
  function build() {
    const base = W.weld(Parts.build(b => { b.fr(-36, 36, -31, 31, -9, -33, 33, -28, 28, 8.6, 24); b.box(-33, 33, 8.6, 11, 24, 28, 24); b.box(-33, 33, 8.6, 11, -28, -24, 24); }));
    return FORT.map((x, i) => {
      const m = Q.put(new T.Mesh(base, W.shipMat({ pat: 9, col: '#7f8784' }, 3))); m.scale.setScalar(.01); m.position.set(x, 0, LZ);
      return Q.fort(x, LZ, 8.6, { hp: 760, rng: 2500, rl: 9, no: i, cd: 14 + i * 3, h: .25, n: '砲台', val: 700 });
    });
  }
  // 防波堤は通り抜けられない
  function wall(a) {
    const w = 26 + a.B * .5; if (a.x < QX || a.x > LX + 30 || Math.abs(a.z - LZ) > w) return; a.z = LZ + (a.z < LZ ? -w : w); a.v *= .96;
  }
  // 上陸部隊の舟艇。敵が沖の艇だけになったら、港の北側へ向かう
  function craft() {
    return Array.from({ length: 8 }, (_, i) => Q.lite('xlcu', 420 + i % 4 * 95, 1500 + (i >> 2) * 130 + i % 4 * 30, { neu: 1, n: '上陸部隊', h: Math.PI + .2, sz: 1.5, L: 51, B: 13, tr: .3, act: beach }));
  }
  function beach(b) {
    const B = K.B; if (b.ok || B.ph < 2) return; const i = my().c.indexOf(b), q = [SHORE[0] - i * 12, SHORE[1] + (i - 3.5) * 58]; b.path = [q]; b.pi = 0;
    const d = hyp(q[0] - b.x, q[1] - b.z); b.vm = clamp(d / Math.max(8, 50 - B.pt), 14, 44); if (d < 45) { b.ok = 1; b.vm = b.v = 0; b.path = null; }
  }

  // ねらっている敵の先に街があるか。hit は街に当たる所
  function sight() {
    const m = my(), P = K.P, e = K.B.lock; m.hit = e && 'mslf'.includes(e.k) && K.B.ph < 3 && !K.B.done ? past(P.x, P.z, e.x, e.z) : null;
  }
  const main = (a, b) => my().hit ? `後方に市街地。側面へ回って射撃　${b}` : `${a}　${b}`;

  return {
    sky: 'naha0', port: 1, nr: 180, cpMax: 2, ally: 'L-JP-cls-akizuki', an: 'うすづき', gauge: '港', mob: { s: '', f: 4, e: 5, n: 8, t: 22 },
    gl: { 1: ['湾口の敵艦と砲台を制圧', '外れた弾が市街地に当たらない方向から射撃'], 2: ['沖合から戻った高速艇を阻止', '接近されると、岸壁が射撃を受ける'] },
    open(ph) {
      const P = K.P, m = K.B.my = { hit: null, w: [], nf: 0, sk: 0 }; Port.open(.1, 330); Port.lamp(1); W.U.uAmp.value = .5; W.U.uFog.value = .0001; W.skyMix('naha0', 'naha1', ph > 1 ? .7 : .35);
      Object.assign(P, { x: 1500, z: 90, h: Math.PI + .05, v: 18 });
      // 作戦 2 で沈みかけていた貨物船。同じ場所に、もっと深く沈んでいる
      const old = (c, x, z, o) => Q.wreck(merc('f:cargo', c), x, z, { n: '沈没した貨物船', fire: 0, ...o });
      old('#5a3b32', -500, -300, { h: 1.1, roll: .44, down: -9 }); old('#3c4a50', -430, 330, { h: -.7, roll: -.36, down: -8 });
      m.f = build(); m.e = fleet(); m.c = craft(); for (const [x, z] of [[1500, 1750], [1750, 1500]]) Q.lite('xlst', x, z, { neu: 1, n: '揚陸艦', h: Math.PI + .3 });
      if (ph > 1) for (const e of [...m.f, ...m.e]) Object.assign(e, { dead: 1, dt: 20, hp: 0, gone: e.k === 'f' ? 0 : 1 });
    },
    // 灯りの点いた灯台を、海の低い所から見る
    CINE: { light(u) { Q.eye(LX + 300 - u * 60, 9 + u * 10, LZ + 190 - u * 30, LX - 130, 36, LZ - 40); } },
    cineEnd(k) { if (k === 'light') K.cine('in', 5); },
    tick() {
      const B = K.B, u = B.ph > 2 ? 1 : B.ph > 1 ? .7 + clamp(B.pt / 70, 0, 1) * .25 : .35 + clamp(B.pt / 100, 0, 1) * .35; W.skyMix('naha0', 'naha1', u);
      patrol(); sight(); wall(K.P); wall(K.A); for (const e of K.E) if (!e.dead && 'sml'.includes(e.k)) wall(e);
      for (const s of K.sh) if (s.port && s.own) fx.dot(s.x, s.y, s.z, [12, 5, 1.5], 8, .05); else if (s.own && !s.ally && !s.see && s.ey < 30) stray(s);
    },
    // 自動操縦：北へ回って、岸壁と平行に撃つ。街が後ろにある間は撃たない
    ap() {
      const P = K.P, m = my(), D = e => hyp(e.x - P.x, e.z - P.z), e = [...m.e, ...m.f, ...m.w].filter(e => !e.dead && !e.gone).sort((a, b) => D(a) - D(b))[0];
      if (m.hit) K.I.fire = 0; if (K.B.ph > 1) return e && e.k === 's' ? [clamp(e.x, -500, 900), e.z * .6] : [0, 200];
      return e ? [e.x + 430, e.z + 860 + Math.sin(K.B.t * .1) * 90] : [-300, 700];
    },
    tag: () => my().hit ? '後方に市街地' : '',
    // レーダーに、街の範囲と、撃つ向きの線を描く
    radar(g, M) {
      const h = my().hit, P = K.P, e = K.B.lock, b = edge(WID), town = [[QX, -640], [QX, 640], [b, WID], [b - 200, WID], [QX - 350, 0], [b - 200, -WID], [b, -WID]]; if (K.B.ph > 2) return;
      const line = (p, q) => { g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); };
      g.fillStyle = 'rgba(255,176,98,.5)'; g.beginPath(); town.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...M(...q))); g.fill();
      if (!e || !'mslf'.includes(e.k)) return; const d = hyp(e.x - P.x, e.z - P.z) || 1, at = M(e.x, e.z), to = h || [e.x + (e.x - P.x) / d * 900, e.z + (e.z - P.z) / d * 900];
      g.strokeStyle = h ? '#f0805e' : '#7dffb0'; g.lineWidth = 3; line([140, 140], at); g.setLineDash([6, 5]); line(at, M(...to)); g.setLineDash([]);
    },
    // 街と岸壁に弾が当たった。k は被害
    site(x, y, z, k) {
      const B = K.B, m = my(); fx.boom(x, y, z, 1.5); fx.shards(x, y, z, 8, 40, 90); Snd.at('blast', x, z, .9); if (B.over || B.done) return;
      B.gauge = Math.max(0, B.gauge - k * DF().dm); UI.portHit(); if (m.nf++ % 3 === 0) Port.burn(x, y, z, 1); if (k > 2) UI.mark('市街地に着弾', 1);
      if (B.gauge <= 0) K.fail('市街地と港湾施設の被害が限度を超えた'); else if (!m.t1 && B.gauge < 50) { m.t1 = 1; now('town.1'); } else if (k > 2 && !m.t0) { m.t0 = 1; now('town.0'); }
    },
    PH: {
      1: {
        goal: () => main('湾口の敵を制圧', `敵艦 ${alive(my().e)}　砲台 ${alive(my().f)}`),
        enter() {
          Snd.music('strait'); K.M.soft = .9; K.B.stk = 1; K.cine(UI.brisk ? 'in' : 'light', UI.brisk ? 5 : 7.5);
          Q.seq([[1, () => t.run('go', null, 1)], [16, () => UI.tip('後方に市街地がある時は、側面へ回るか、誘導弾を使用する')], [27, () => t.run('wreck', null, 1)], [52, () => Q.wing(3, 1800, -2300, K.P)]]);
        },
        kill(e) { const n = alive(my().f); if (e.k === 'f' && n) t.run('fort', { n }); },
        step() { const B = K.B, n = alive(my().e) + alive(my().f); if (B.done || B.cine || B.ST || n > 2 || (n && B.pt < 105)) return; K.go(2); }
      },
      2: {
        goal: () => my().still ? '射撃中止　上陸部隊が港に進入' : main('高速艇の港への接近を阻止', `高速艇 ${alive(my().w)}${alive(my().f) ? `　砲台 ${alive(my().f)}` : ''}`),
        enter(re) {
          const B = K.B, m = my(); K.M.soft = .7; B.stk = 1; B.co = Math.max(B.co || 0, 1); Snd.music('fight', 1.5); if (re) { K.cine('in', 4); Object.assign(K.P, { x: -350, z: 420, h: .1, v: 18 }); }
          // 艇は港へまっすぐ向かい、岸壁を撃つ
          const go = l => m.w.push(...Q.wave(l.map(([id, x, z, gz]) => [id, x, z, { raid: 1, gz, side: gz > 0 ? 1 : -1, pc: 1, ...(id !== 'okoze' && { vm: 45 }) }])));
          Q.seq([
            [2, () => { go([['haze', 1750, -700, -300], ['ida', 1900, -300, 100], ['haze', 1800, 250, 300], ['haze', 1950, 700, 0], ['ida', 1850, -1050, -450]]); now('out', { n: 5 }); }],
            [13, () => go([['okoze', 1700, -350, -100], ['haze', 1650, 1000, 400]])], [33, () => K.vampire(6, .1, 3000, { sp: .6 })],
            [25, () => go([['haze', 1500, 1100, 420], ['haze', 1500, -1000, -200], ['ida', 1750, 100, 200], ['ida', 1700, -500, 0]])],
            [40, () => go([['haze', 1400, 700, 300], ['ida', 1500, 300, -100], ['haze', 1450, -600, -350]])]
          ]);
        },
        kill(e) { const n = alive(my().f); if (e.k === 'f' && n) t.run('fort', { n }); },
        step() {
          const B = K.B, m = my(); if (B.done || B.cine || B.pt < 50 || (alive(m.w) + alive(m.f) && B.pt < 110) || !m.c.every(b => b.ok || b.dead)) return;
          B.done = B.fin = m.still = 1; Q.still(9); now('land'); Snd.music(null, 4); B.ins = null;
          Q.cut(3.6, 1.1, (q, l, u) => { q.set(SHORE[0] + 330 - u * 60, 24 - u * 6, SHORE[1] + 200 - u * 30); l.set(SHORE[0] - 70, 10, SHORE[1] - 30); });
          K.ms = K.ms.filter(q => q.own); K.sh = K.sh.filter(s => s.own); K.rings = []; Q.at(8, () => K.go(3));
          for (const e of K.E) {
            if (e.k === 'a') { e.away = 99; e.ah = 0; } else if (!e.dead && e.k !== 'f') Object.assign(e, { tru: 1, act: null, g: [], raid: 0, goal: null, vm: 34, path: [[e.x + 5000, e.z]] });
          }
        }
      },
      3: {
        goal: () => '',
        // 作戦 2 の終わりと同じ所から灯台を見る → 船を連れて入ってくる自艦 → 灯りの戻った岸壁
        enter() {
          const B = K.B; B.tEnd ||= B.t; Q.still(9); UI.fade(1); K.after(1.4, () => {
            if (K.B !== B) return; UI.fade(0); Snd.music('morning', 2); for (const e of K.E) if (e.k !== 'f') e.gone = 1;
            const l = t.say('end'), P = K.P, sea = { x: -380, z: 60 };
            K.put(P, { x: sea.x, z: sea.z, h: Math.PI, v: 7 }); K.put(K.A, { x: sea.x + 60, z: sea.z - 250, h: Math.PI, v: 7 }); K.A.hold = 1;
            ['xlst', 'xca', 'xlst', 'xcb'].forEach((k, i) => Q.lite(k, sea.x + 270 + i * 235, sea.z + 90 - i % 2 * 120, { neu: 1, n: '輸送船', h: Math.PI, v: 7, vm: 7 }));
            l[1].push(() => B.cine && Object.assign(B.cine, { o: P, a0: 2.9, d: 300, y: 24, t: 0 }));
            l[2].push(() => { Port.set(.85); if (B.cine) Object.assign(B.cine, { o: { x: QX + 30, z: 30 }, a0: .35, d: 470, y: 34, t: 0 }); });
            Q.calm(l, null, { c: ['0820', '那覇港'], o: { x: LX, z: LZ }, a: .55, d: 300, y: 20 });
          });
        },
        step() { }
      }
    }
  };
});
