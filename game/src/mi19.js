// 作戦 19「種子島への上陸」：舟艇 20 隻が浜へ向かう。上陸部隊が無線で知らせる砲台を、艦の砲で順に壊す → 残りの砲台を発砲の光で見つけ、北から来る艇も止める
Story.add(19, (K, Q, t) => {
  const { W, T, fx, clamp, rnd } = K, G = Big(K), hyp = Math.hypot, LIM = 9, TOWER = [168, -1012];
  // 砲台：[x, z, 上陸部隊が伝える場所, 耐久]。初めの 3 つは無線で呼ばれ、あとの 3 つは撃つまで場所が分からない
  const FORT = [[-430, -1080, '右の丘', 1150], [-1120, 470, '左の林', 1150], [95, -905, '灯台の下', 1150], [-1180, -300, '砲台', 1150], [-1400, 60, '丘の上の砲台', 1400], [110, -1480, '砲台', 1150]];
  const my = () => K.B.my, all = () => my().b, up = () => all().filter(b => !b.sunk && !b.ok).sort((a, b) => a.x - b.x), there = () => all().filter(b => b.ok).length;
  const lost = () => all().filter(b => b.sunk).length, forts = () => my().f.filter(e => !e.dead).length, now = (k, v) => UI.first(t.say(k, v));
  // 敵がねらう舟艇：前の 9 隻から
  const prey = () => { const l = up().slice(0, 9); return l.length ? K.pick(l) : K.P; };

  // 舟艇は 4 列に 5 隻ずつ。k は、浜まで進んだ割合
  function boats(k) {
    return Array.from({ length: 20 }, (_, i) => {
      const c = i % 4, r = i / 4 | 0, z1 = -470 + c * 185 + r * 35, x0 = 1500 + r * 140 + c % 2 * 45, z0 = -150 + c * 165; let x1 = 300; while (Land.sd(x1, z1) < -14) x1 -= 6;
      const h = Math.atan2(z1 - z0, x1 - x0), x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k;
      return Q.lite('xlcu', x, z, { n: '舟艇', h, v: 12, vm: 12, hp: 122, sz: 1.5, L: 51, B: 13, path: [[x1 - 500, z1 + Math.tan(h) * -500]], act: land });
    });
  }
  // 浜に着いた舟艇は止まり、兵が内陸へ撃ちながら進む
  function land(b, dt) {
    const m = my(); if (b.sunk) return;
    if (!b.ok && Land.sd(b.x, b.z) > -15) {
      b.ok = b.neu = 1; b.vm = b.v = 0; b.path = null; b.fires = []; Snd.play('ok'); if (!m.bc) { m.bc = 1; now('beach'); }
    }
    if (!b.ok || K.B.over || K.B.ph > 2 || Math.random() > dt * .3) return;
    const a = Math.PI + rnd(-.5, .5), D = rnd(150, 340); shot(b.x - 14, 5, b.z, b.x + Math.cos(a) * D, b.z + Math.sin(a) * D, 420, 20);
  }
  // 絵のための 1 発。陸に落ちると土煙が上がる
  function shot(x, y, z, tx, tz, v, cal) { K.shell({ sx: x, sy: y, sz: z, ex: tx, ey: Math.max(2, Land.y(tx, tz)), ez: tz, v, dmg: 0, spl: 4, own: 1, ally: 1, cal, w: 1 }); }

  // 砲台は、着弾の円を出して舟艇を撃つ。呼ばれていない砲台は、おもに自艦を撃つ
  function fire(e) {
    const m = my(), P = K.P, [x, y, z] = K.muzzle(e.i), own = !up().length || Math.random() < (e.hot ? .2 : .7), b = own ? P : prey();
    e.hid = 0; W.lamp(x, y + 8, z, 300, [5, 3, 1.3], .6); if (!e.seen) { e.seen = 1; Snd.at('giant', x, z, .5); }
    if (own) return K.lob(e, e.i, P.x + rnd(-30, 30), P.z + rnd(-30, 30), { n: 3, r: 42, dm: .4, ck: .45 });
    const T0 = clamp(hyp(b.x - x, b.z - z) / 300, 3.4, 6) * DF().rt, tx = b.x + b.vx * T0 + rnd(-42, 42), tz = b.z + b.vz * T0 + rnd(-42, 42), D = hyp(tx - x, tz - z);
    for (const k of [0, .25]) {
      K.shell({ sx: x, sy: y, sz: z, ex: tx + rnd(-26, 26), ey: 0, ez: tz + rnd(-26, 26), T: T0 + k, H: D * .12, v: D / T0, dmg: 1, big: 1, dm: .3, ck: .45, cal: 203, w: 3 });
    }
    fx.muzzle(x, y, z, (tx - x) / D, (tz - z) / D, 2.6); Snd.at('gun', x, z, 1.8); K.rings.push({ x: tx, z: tz, r: 44, t: 0, T: T0 });
  }
  function build(ph) {
    return FORT.map(([x, z, , hp], i) => {
      const e = Q.fort(x, z, Land.y(x, z), { hp, rng: 4200, rl: 8, no: i, hid: 1, cd: 4 + i * 1.6, act2: fire, n: '砲台', val: 700 });
      if (ph > 1 && i < 3) Object.assign(e, { dead: 1, dt: 9, hp: 0 }); return e;
    });
  }
  // hot の砲台は、短い間隔で舟艇を撃つ
  function wake(i, rl = 5) { const e = my().f[i]; if (e.dead || e.hot) return; e.on = e.hot = 1; e.rl = rl; e.cd = Math.min(e.cd, .6); }
  // 次の砲台を無線で知らせる。もう壊れていれば飛ばす
  function call() {
    const m = my(); do m.c++; while (m.c < 3 && m.f[m.c].dead); if (m.c > 2) return;
    m.f[m.c].hid = 0; m.ct = m.late = 0; wake(m.c); now('call.' + m.c);
  }

  // 赤い土がむき出しになった所。地面の形に沿わせる
  function soil(x, z, R) {
    const g = new T.PlaneGeometry(R * 2, R * 2, 18, 18); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i), Z = p.getZ(i), k = hyp(X, Z) / R + Math.sin(Math.atan2(Z, X) * 5 + 1) * .1; p.setY(i, Land.y(x + X, z + Z) + 1.6 - Math.max(0, k - .72) * 40);
    }
    g.computeVertexNormals();
    const vertexShader = 'varying vec3 vP,vN;void main(){vN=normal;vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}';
    const fragmentShader = `${W.GL_SKY}uniform sampler2D uNz;uniform vec3 uAmb;varying vec3 vP,vN;
void main(){vec3 v=cameraPosition-vP;float r=length(v);v/=r;float a=texture2D(uNz,vP.xz*.009).b*.7+texture2D(uNz,vP.xz*.05).b*.5-.1;if(uIR>.5){gl_FragColor=vec4(vec3(irFar(.48+.12*uIRs*max(dot(normalize(vN),uSun),0.)+.1*(a-.5),r)),1.);return;}
vec3 c=mix(vec3(.13,.03,.012),vec3(.33,.092,.038),clamp(a,0.,1.));gl_FragColor=vec4(haze(c*(uSunC*max(dot(normalize(vN),uSun),0.)*.95+uAmb),v,r),1.);}`;
    Q.put(new T.Mesh(g, new T.ShaderMaterial({ uniforms: W.U, vertexShader, fragmentShader }))).position.set(x, 0, z);
  }
  function tower() {
    const f = b => {
      b.lat([[5.4, 0], [5.2, 2], [3.7, 3], [3.1, 26], [4.6, 27], [4.6, 28.2]], [24, 24, 15, 15, 24], 0, 0, 24); b.drum(0, 0, 28.2, 32, 2.3, 2.3, 3, 12);
      b.lat([[3, 32], [2.4, 33.4], [.3, 34.6]], 24, 0, 0, 16); b.fr(-13, -5, -5, 5, 0, -13, -5, -5, 5, 6, 15); b.fr(-13.6, -4.4, -5.6, 5.6, 6, -10, -8, -5.6, 5.6, 8.4, 10);
    };
    const m = Q.put(new T.Mesh(W.weld(Parts.build(f)), W.shipMat({ pat: 9, col: '#dcdcd4' }, 3))); m.scale.setScalar(.0125); m.position.set(TOWER[0], Land.y(...TOWER) - 1, TOWER[1]);
  }
  // 木。左の林に固めて、あとはまばらに散らす
  function trees() {
    const o = [], tree = b => {
      b.lat([[.5, 0], [.35, 5]], 7, 0, 0, 5); b.lat([[.4, 3], [3.4, 4.6], [3.9, 7.4], [2.4, 10], [.3, 11]], 1, 0, 0, 7); b.lat([[.4, 5.6], [2.5, 7], [2, 10], [.2, 12]], 1, 2.3, 1.1, 6);
    };
    W.props({ xtree: tree }, { xtree: { pat: 0, col: '#3a5a30' } });
    for (let i = 0; i < 500 && o.length < 124; i++) {
      const [x, z] = o.length < 70 ? [FORT[1][0] + rnd(-150, 150), FORT[1][1] + rnd(-130, 130)] : [rnd(-1500, 200), rnd(-1500, 700)];
      if (Land.y(x, z) > 9 && FORT.every(f => hyp(f[0] - x, f[1] - z) > 34)) o.push([x, Land.y(x, z) - 1, z, rnd(1, 1.7), rnd(6)]);
    }
    return o;
  }
  // 護衛の艦は、島の奥を撃つ
  function shore(f, dt) {
    if ((f.gc = (f.gc ?? rnd(4)) - dt) > 0 || K.B.over || K.B.ph > 2) return; f.gc = rnd(2.4, 4.6);
    shot(f.x - 20, 14, f.z, rnd(-1700, -700), rnd(-900, 500), 460, 127); fx.muzzle(f.x - 20, 14, f.z, -1, 0, 1.1); Snd.at('gun', f.x, f.z, .6);
  }

  return {
    sky: 'dawn', land: ['tanega'], cpMax: 2, mob: { s: 'm', f: 4, e: 5, n: 8, t: 34 },
    gl: { 1: ['指示された砲台を制圧', '目標の位置は、上陸部隊が無線で指示する'], 2: ['舟艇を海岸まで掩護', '残りの砲台は、発砲炎で位置が分かる'] },
    open(ph) {
      const P = K.P, m = K.B.my = { c: -1, ct: 0, late: 0, lh: 0, bc: 0, n: 20 };
      W.U.uAmp.value = .42; m.tr = trees(); m.f = build(ph); m.b = boats(ph > 1 ? .36 : 0); soil(FORT[0][0], FORT[0][1], 120); tower();
      if (ph > 1) for (const b of [m.b[1], m.b[6]]) b.sunk = b.dead = b.gone = 1;
      // 沖に残る揚陸艦と、護衛の艦。どちらもねらわれない
      for (const [x, z] of [[2450, -350], [2600, 250], [2350, 900]]) Q.lite('xlst', x, z, { neu: 1, h: Math.PI + .1, n: '揚陸艦' });
      for (const [x, z] of [[1150, 1250], [1500, -1050]]) Q.lite('xdd', x, z, { neu: 1, h: -1.4, v: 5, vm: 5, n: '護衛の艦艇', act: shore });
      Object.assign(P, { x: 820, z: 520, h: -2.5, v: 14 });
    },
    // 浜へ向かう 20 隻を、後ろの少し高い所から見る。丘で砲が光り、水柱が立つ
    CINE: {
      boats(u, C) {
        const b = all()[13]; Q.eye(b.x + 330 - u * 130, 34 - u * 12, b.z + 130 - u * 40, b.x - 900, 16, b.z - 190);
        const n = C.t / 1.1 | 0; if (n === C.n) return; C.n = n; const [x, z] = FORT[n % 3], y = Land.y(x, z) + 14, q = all()[(n * 7 + 5) % 20];
        fx.muzzle(x, y, z, 1, .2, 2.6); W.lamp(x, y + 8, z, 320, [5, 3, 1.3], .6); Snd.at('gun', x, z, 1.4); if (n) { fx.column(q.x - 60, q.z + 45, .5); Snd.at('column', q.x, q.z, .6); }
      }
    },
    cineEnd(k) { if (k === 'boats') K.cine('in', 5); },
    impact(s) { G.impact(s); for (const b of all()) if (!b.dead && !b.ok) { const d = hyp(b.x - s.x, b.z - s.z); if (d < 43) K.hitF(b, (1 - d / 43) * 125); } },
    tick(dt) {
      const B = K.B, m = my(), n = forts(), [x, z] = FORT[1]; m.n = 20 - lost(); for (const [x, y, z, s, r] of m.tr) W.prop('xtree', x, y, z, Math.cos(r), 0, Math.sin(r), s);
      // 撃ってくる砲台が減るほど、舟艇は速く進む
      for (const b of all()) if (!b.ok && !b.sunk) b.vm = n > 4 ? 12 : n > 2 ? 14 : n ? 16 : 30;
      if (!m.f[1].dead && Math.random() < dt * 5) fx.puff(x + rnd(-20, 20), Land.y(x, z) + 14, z + rnd(-20, 20), W.C.gray, 9, 7, 9);
      if (B.over || B.cine || B.t < m.lh) return;
      // 灯台に当てると、点が減る
      const s = K.sh.find(s => s.own && !s.ally && s.y < 60 && hyp(s.x - TOWER[0], s.z - TOWER[1]) < 12); if (!s) return;
      m.lh = B.t + 2; UI.mark('灯台に命中', 1); B.score = Math.max(0, B.score - 200); fx.boom(s.x, s.y, s.z, .7);
    },
    ap: () => [430, 180 + Math.sin(K.B.t * .045) * 620],
    tag: e => e.k === 'f' && e.no < 3 ? `砲台　${FORT[e.no][2]}` : null,
    marks() {
      const m = my(), o = [], ph = K.B.ph; if (ph > 2) return o;
      const at = (e, n, c, q) => o.push({ x: e.x, z: e.z, y: e.k === 'f' ? e.gy + 26 : 14, n, t: n, c, ...q });
      for (const e of m.f) if (!e.dead && e.hot && !e.hid) at(e, ph > 1 ? FORT[e.no][2] : `射撃目標　${FORT[e.no][2]}`, '#dcb566', { t: FORT[e.no][2], br: 1 });
      const l = up()[0]; if (l) at(l, '先頭の舟艇', '#9fd4e6', { a: .85 });
      for (const [b] of Q.aimed(b => b.pr === 'xlcu' && !b.ok, 900)) at(b, '敵の攻撃目標', '#ff8d7a', { v: clamp(b.hp / b.max, 0, 1) }); return o;
    },
    loss: () => ['沈没した舟艇', lost(), LIM],
    lostF(b) {
      if (b.pr !== 'xlcu') return; b.sunk = 1; if (K.B.over) return; const n = lost();
      if (n >= LIM) K.fail('舟艇 9 隻が沈没'); else if (n === 1) now('boat.0'); else if (n === 5) now('boat.1');
    },
    PH: {
      1: {
        goal: () => `指示された砲台を制圧　残り ${forts()}　舟艇の沈没 ${lost()}／${LIM}`,
        enter() {
          Snd.music('strait'); K.cine(UI.brisk ? 'in' : 'boats', UI.brisk ? 5 : 7.4);
          Q.seq([[4, () => t.run('go', null, 1)], [10, () => { for (const i of [0, 1, 2]) { my().f[i].on = 1; my().f[i].cd = 1 + i * 2.4; } }], [15, call]]);
        },
        kill(e) { if (e.k !== 'f' || e.no > 2 || e.no !== my().c) return; now('ok.' + e.no); if (e.no < 2) Q.at(4.5, call); },
        step(dt) {
          const B = K.B, m = my(); if (B.cine) return; for (const e of m.f) if (!e.on) e.cd = Math.max(e.cd, 1);
          const e = m.f[m.c]; if (e && !e.dead && (m.ct += dt) > 21 && !m.late) { m.late = 1; now('late'); }
          if (!B.done && (m.f.slice(0, 3).every(e => e.dead) || up()[0]?.x < 250)) { B.done = 1; Q.at(4, () => K.go(2)); }
        }
      },
      2: {
        goal: () => `舟艇を海岸まで掩護　達着 ${there()}／20　舟艇の沈没 ${lost()}／${LIM}`,
        enter(re) {
          const B = K.B, m = my(); B.co = Math.max(B.co || 0, 1); Snd.music('fight', 1.5); if (re) K.cine('in', 4);
          Q.seq([
            [3, () => { wake(3, 6); for (const i of [0, 1, 2]) wake(i); }], [10, () => north([['haze', 900], ['haze', 1150, -90], ['ida', 700, -160], ['haze', 1400]])],
            [30, () => K.vampire(6, -1.1, 3100, { at: prey(), sp: .6 })], [40, () => north([['ida', 850], ['haze', 1100, -100], ['ida', 1300], ['haze', 1500, -140], ['haze', 1700]])],
            [62, () => Q.wing(3, 2000, -1900, prey())], [72, () => north([['haze', 900], ['ida', 1150], ['haze', 1400], ['ida', 1650]])], [92, () => K.vampire(7, -.6, 3100, { at: prey(), sp: .6 })]
          ]);
        },
        step() {
          const B = K.B, m = my(), l = up()[0]; for (const e of m.f) if (!e.on) e.cd = Math.max(e.cd, 1);
          // 舟艇が近づくと、残りの砲台が撃ち始める。最後は丘の上の、いちばん強い砲台
          if (l && l.x < 560) wake(5, 6); if (l && l.x < 60) wake(4, 4.8);
          if (B.done || B.cine || l) return; B.done = B.fin = 1; K.ms = K.ms.filter(m => m.own); Snd.music(null, 3); Q.at(4, () => K.go(3)); for (const e of m.f) e.cd = 99;
          for (const e of K.E) if (!e.dead && 'sml'.includes(e.k)) Object.assign(e, { tru: 1, act: null, g: [], goal: null, vm: 34, path: [[e.x + 3000, e.z - 3000]] });
        }
      },
      3: {
        goal: () => '',
        // 浜に並んだ舟艇を沖から見る。灯台の話になったら灯台を写し、最後に汽笛を鳴らす
        enter() {
          const B = K.B; B.tEnd ||= B.t; UI.fade(1); K.after(1.4, () => {
            if (K.B !== B) return; UI.fade(0); for (const e of K.E) if (e.k !== 'f') e.gone = 1; K.put(K.P, { x: 900, z: 900, h: -2.2, v: 5 });
            const l = t.say('end', { n: there() }); l[2].push(() => B.cine && Object.assign(B.cine, { o: { x: TOWER[0], z: TOWER[1] }, a0: .2, d: 170, y: 30, t: 0 }));
            l[3].push(() => K.after(1.6, () => Snd.play('horn')));
            Q.calm(l, null, { c: ['0830', '種子島東側の海岸'], o: { x: -780, z: -200 }, a: -.3, d: 430, y: 20 });
          });
        },
        step() { }
      }
    }
  };
  // 北から来る艇。6 割は舟艇を、残りは自艦をねらう
  function north(l) { Q.wave(l.map(([id, x, dz = 0]) => [id, x, -2350 + dz]), { g: () => Math.random() < .6 ? prey() : null }); now('foe', { n: l.length }); }
});
