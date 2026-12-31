// 作戦 29「洋上基地ラグーン」：2 万人の住む基地が、岸の町へ向かっている。後ろの口から真ん中の水路に入り、つなぎ目 4 か所を壊して止める
// 基地は西北西へ進む。岸までの距離は、ゲームの中の RUN m を、台本の 22 km に直して見せる
Story.add(29, (K, Q, t) => {
  const { W, T, clamp, rnd, wrap } = K, Z = BsZara(K, Q), HEAD = -2.6, RUN = 1780, KM = 22, HL = 920;
  const my = () => K.B.my, km = () => (Z.togo / RUN) * KM, kmT = () => (km() < 10 ? km().toFixed(1) : String(Math.round(km())));
  // 起きた事の知らせは、ほかの無線に割り込んで流す
  const now = (k, v) => UI.first(t.say(k, v));
  // 同じ知らせは、s 秒空ける
  const once = (k, s, f) => { const m = my(); if (K.B.t - (m[k] ?? -999) > s) { m[k] = K.B.t; f(); } };

  function base(x, z, cut) {
    Z.spawn({
      x, z, h: HEAD, vm: 8, goal: cut ? RUN * 0.55 : RUN, cut, reach: 300, ck: 1.35, on: {
        enter: () => { if (!my().in) { my().in = 1; Q.must(t.say('enter')); } },
        exit: () => { if (!K.B.over && Z.left) once('bk', 25, () => now('back')); },
        open: (q, near) => { if (near && !my().op) { my().op = 1; Q.must(t.say('open')); } },
        broke: (q, n) => snap(n),
        town: (n) => (n > 2 ? K.fail('居住区画に 3 回命中') : now('town.' + (n - 1))),
        wall: () => once('wl', 22, () => t.run('wall')),
        arrive: () => K.fail('基地が海岸に到達'),
        half: () => K.after(4.5, () => K.go(2)),
        dead: () => { K.B.fin = 1; K.after(2.2, () => K.go(3)); },
        still: () => { my().still = 1; },
      },
    });
  }
  // つなぎ目が外れると、桁の破片が落ちてくる
  function snap(n) {
    if (!n) return;
    now('fall');
    K.after(3.4, () => { if (!K.B.over && n !== 2) t.run('joint', { n }, 1); });
  }
  const ship = (l, w, o) => { const [x, z] = Z.at(l, w); K.put(K.P, { x, z, ...o }); };

  // ───────── 岸の町。基地の進む先に、灯りの並ぶ海岸がある
  function coast() {
    const c = Math.cos(HEAD), s = Math.sin(HEAD), D = HL + RUN + 260, L = [[0, 1500, 300], [-2100, 1300, 230], [2250, 1400, 380]];
    W.islands(L.map(([w, r, h]) => ({ x: c * (D + r * 0.86) - s * w, z: s * (D + r * 0.86) + c * w, r, h, e: 1.1 })));
    const p = [], add = (m, x, z) => { const y = Port.land(m, x, z); if (y > 3 && y < 90) p.push(x, y + rnd(3, 11), z); };
    W.isl.forEach((m) => {
      const o = m.userData;
      for (let i = 0; i < 240; i++) {
        const a = HEAD + Math.PI + rnd(-1.15, 1.15), r = o.r * rnd(0.42, 0.9);
        add(m, o.x + Math.cos(a) * r, o.z + Math.sin(a) * r);
      }
    });
    // 始まりの絵の手前に写る、岸の町のまん中
    for (let i = 0; i < 260; i++) {
      const d = D + rnd(40, 540), w = rnd(-1, 1) * rnd(60, 300);
      add(W.isl[0], c * d - s * w, s * d + c * w);
    }
    const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(p, 3)), q = new T.PointsMaterial({ transparent: true, depthWrite: false });
    Object.assign(q, { size: 2.3 * W.R.getPixelRatio(), sizeAttenuation: false, blending: T.AdditiveBlending });
    q.color.setRGB(1.5, 1.02, 0.5);
    my().lights = Q.put(new T.Points(g, q));
    my().shore = [c * (D + 40), s * (D + 40)];
  }

  // ───────── うすづきは、自艦の後ろを付いて水路を通る
  function vega(dt) {
    const A = K.A, P = K.P, e = Z.e;
    if (!e || A.hold || A.out) return;
    const [l, w] = Z.local(P.x, P.z);
    if (l < -HL - 260 || l > HL + 300 || Math.abs(w) > 90 || e.dying) return;
    const [x, z] = Z.at(l - 330, 0), d = Math.hypot(x - A.x, z - A.z), k = Math.min(1, (52 * dt) / (d || 1));
    A.x += (x - A.x) * k;
    A.z += (z - A.z) * k;
    A.h += clamp(wrap((d > 60 ? Math.atan2(z - A.z, x - A.x) : e.h) - A.h), -0.5 * dt, 0.5 * dt);
  }

  // ───────── 段階 2：前の口から艇が入ってきて、水路の中を向かってくる
  function boats(n) {
    if (!Z.e || Z.e.dying) return;
    const l = [];
    for (let i = 0; i < n; i++) l.push(['haze', ...Z.at(HL + 160 + i * 150, i % 2 ? 26 : -26), { hp: 150 }]);
    for (const e of Q.wave(l)) Object.assign(e, { sw: rnd(6), ch: 1, h: HEAD + Math.PI, tr: 0.8, stay: 1, path: [[e.x, e.z]] });
    UI.alert('前方から高速艇');
    once('bt', 60, () => t.run('boats', { n }));
  }
  function steer(e) {
    const [l] = Z.local(e.x, e.z), [pl] = Z.local(K.P.x, K.P.z), near = l - pl < 330;
    // 自艦の手前まで来たら、向きを変えて前へ戻る
    if (near) e.bk = 1;
    else if (l - pl > 900) e.bk = 0;
    e.path[0] = [...Z.at(l + (e.bk ? 260 : -260), Math.sin(K.B.t * 0.9 + e.sw) * 34), 20];
    e.pi = 0;
    e.vm = e.bk ? 38 : 30;
  }

  return {
    sky: 'night', an: 'うすづき', cpMax: 2, mob: { s: '', f: 4, e: 4, n: 8, t: 16 },
    // sy：つなぎ目への特殊攻撃の威力。1 か所に 2 回は要るようにする
    ...Z.tab, sy: 0.32,
    gl: { 1: ['後方の水路口から進入', '結合部 4 か所を破壊すると、基地が停止する'], 2: ['残りの結合部を破壊', '基地が海岸に到達するまでに、残り 2 か所'] },
    open(ph) {
      const late = ph > 1, m = (K.B.my = {}), go = late ? RUN * 0.45 : 0;
      // 水路の口に近づくまでは、特殊攻撃と自動の補助兵装を止めておく。外から撃つと、町に当たる
      K.M.quiet = late ? 0 : 1;
      W.U.uAmp.value = 0.55;
      W.U.uFog.value = 0.00008;
      coast();
      base(Math.cos(HEAD) * go, Math.sin(HEAD) * go, late ? 2 : 0);
      if (late) {
        m.in = m.op = 1;
        ship(-70, 0, { h: HEAD, v: 13 });
      } else ship(-HL - 950, 260, { h: HEAD - 0.2, v: 34 });
    },
    close() {
      const q = my() && my().lights;
      if (q) q.geometry.dispose();
    },
    CINE: {
      ...Z.CINE,
      // 町の裏の丘から。灯りの向こうの海に、基地の灯りが近づいてくる
      shore(u, C) {
        const [x, z] = my().shore, c = Math.cos(HEAD), s = Math.sin(HEAD), d = 560 - C.t * 14, X = x + c * d, Z0 = z + s * d;
        C.y ??= Port.land(W.isl[0], X, Z0) + 46;
        Q.eye(X, C.y, Z0, Z.e.x + c * 400, 0, Z.e.z + s * 400);
      },
      // 水路の中の自艦を、後ろから追う
      aisle(u) {
        const P = K.P, [l] = Z.local(P.x, P.z), p = Z.at(l - 260 + u * 90, -46 + u * 30), g = Z.at(l + 120, 0);
        Q.eye(p[0], 30 - u * 8, p[1], g[0], 24, g[1]);
      },
      // 灯りの付いた住む区画のそばを、自艦がゆっくり通る
      homes(u, C) {
        const e = Z.e, q = e.sec.find((q) => q.town && q.r) || e.sec[6], v = VW() < VH(), D = v ? 420 : 330, a = 0.85 - C.t * 0.012;
        const l = q.x + q.dx, w = q.z + q.dz, k = q.r ? -1 : 1, p = Z.at(l + Math.cos(a) * D, w + Math.sin(a) * D * k), g = Z.at(l, w + 30 * k);
        Q.eye(p[0], 96 + C.t * 0.8, p[1], g[0], 46, g[1]);
      },
    },
    tick(dt) {
      Z.step(dt);
      vega(dt);
      if (K.M.quiet && Z.e && K.B.ph === 1 && Z.local(K.P.x, K.P.z)[0] > -HL - 330) K.M.quiet = 0;
      for (const e of K.E) if (e.ch && !e.dead && Z.e) steer(e);
    },
    marks: () => {
      const l = Z.marks(), [x, z] = my().shore || [0, 0];
      if (K.B.ph < 3 && Z.e) l.push({ x, z, y: 70, n: '沿岸の市街地', c: '#dcb566', a: 0.75 });
      return l;
    },
    bar: () => (K.B.ph < 3 && Z.e ? [Z.togo / RUN, `　海岸まで ${kmT()} km`, km() > 7 ? 1 : 0] : null),
    PH: {
      1: {
        goal: () => (Z.inside ? `結合部を破壊　残り ${Z.left} ${Z.bar()}` : '後方の水路口から進入'),
        enter() {
          Snd.music('low', 1);
          K.cine('shore', 6.2);
          Q.at(1, () => t.run('go', { n: kmT() }, 1));
          Q.at(20.5, () => Q.must(t.say('noah')));
        },
        step() {},
      },
      2: {
        goal: () => (Z.inside ? `結合部を破壊　残り ${Z.left} ${Z.bar()}` : '後方の水路口から再進入'),
        enter(re) {
          const B = K.B;
          B.co = Math.max(B.co || 0, 2);
          Snd.music('last', 1.6);
          if (re) K.cine('aisle', 4.6);
          Q.must(t.say('half', { n: kmT() }));
          Q.seq([[re ? 5 : 3, () => boats(2)], [38, () => boats(2)], [74, () => boats(3)]]);
        },
        step() {},
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B, l = t.say('end');
          B.tEnd ||= B.t;
          UI.cut();
          Snd.music(null, 3);
          for (const e of K.E) if (e.ch || e.k === 'a') e.gone = 1;
          K.cine('zarEnd', 1e9, { hold: 1, talk: 1 });
          const calm = () => {
            if (K.B !== B) return;
            if (!my().still) return K.after(0.5, calm);
            Snd.music('done', 3);
            K.talk(l.slice(0, 2), () => {
              UI.fade(1);
              K.after(1.3, () => {
                if (K.B !== B) return;
                K.A.hold = 1;
                K.A.v = 0;
                K.put(K.P, { v: 4 });
                K.I.thr = K.I.thrS = 0.08;
                K.cine('homes', 1e9, { hold: 1, talk: 1 });
                UI.fade(0);
                K.after(1.6, () => K.talk(l.slice(2), () => K.after(1.6, () => K.B === B && K.win(0))));
              });
            });
          };
          calm();
        },
        step() {},
      },
    },
    cineEnd(k) {
      if (k === 'shore') K.cine('zarIn', 8);
      else if (k === 'zarIn') { K.cine('in', 4.6); Snd.music('strait', 1); }
    },
  };
});
