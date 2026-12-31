// 作戦 17「甑海峡の一騎打ち」：島に沿って北へ抜けようとするハウンド 1 を、夜の海峡で止める
// 近づく → 撃ち合う → 煙幕と島の陰に隠れて北側から出てくる → 4 割まで減ると、機雷を捨てて南へ逃げる
Story.add(17, (K, Q, t) => {
  const { W, fx, clamp, rnd, loc } = K, D = BsDuel(K, Q), NORTH = -4300, TIDE = 5.8, OUT = 0.4, MID = 0.76;
  // 敵が通る道。島の東側をこすって、北の出口へ向かう
  const WAY = [[-1250, 160], [-680, -700], [-700, -2100], [-900, NORTH - 700]];
  const my = () => K.B.my, e = () => D.e, dist = () => Math.hypot(e().x - K.P.x, e().z - K.P.z);
  // 逃げ出すまでの残り。0 で南へ下がる
  const left = () => Math.max(0, Math.ceil(((D.k - OUT) / (1 - OUT)) * 100));

  function hound(x, z, h, k) {
    const q = D.spawn({
      x, z, h, k, hp: 11500, flee: OUT, veil: 1, hide: 0, far: 14, val: 4000, stay: [3, 5], show: [20, 26], exit: { x: 500, z: 8000 },
      form: [
        { k: 1, R: 1250, vm: 35, gap: 5.6, burst: 17, n: 5, fish: 0.5 },
        { k: MID, R: 900, vm: 37, gap: 5, burst: 14, n: 6, fish: 1 },
        { k: 0.5, R: 980, vm: 34, gap: 4.6, burst: 13, n: 6, fish: 1, smoke: 5 },
      ],
      dmg: 15, lob: { n: 4, r: 54, dm: 0.42, ck: 0.6 },
      on: {
        smoke: () => { if (!my().fled && K.B.t - (my().sm ?? -99) > 30) { my().sm = K.B.t; t.run('smoke'); } },
        fish: (e) => { if (K.B.t - (my().tp ?? -99) > 25) { my().tp = K.B.t; t.run('torp', { tb: K.tb(e.x, e.z) }); } },
        flee: (e) => flee(e),
      },
    });
    q.keep = q.max * (k < 1 ? OUT * 0.9 : MID - 0.02);
    return q;
  }
  // 見つかるまでは、撃たずに北へ走る
  function sneak() {
    const q = e();
    my().act = q.act;
    my().g = q.g;
    Object.assign(q, { act: null, g: [], path: WAY.map((p) => [...p, 220]), vm: 38, hid: 1 });
  }
  // 見つけた：1,900 m まで近づくか、照明弾で照らすと、ねらえるようになる
  function found(q) {
    return !Land.block(q.x, q.z, K.P.x, K.P.z) && dist() < (K.lit(q.x, q.z) > 0.2 ? 3200 : 1900);
  }
  // 撃ち合いながら、そのまま北へ走る
  function engage() {
    const q = e(), m = my();
    m.on = 1;
    Object.assign(q, { act: m.act, g: m.g, hid: 0 });
    Snd.music('duel', 0.6);
    t.run('h1', null, 1);
  }
  // 煙幕を張って島の東の端を回り、北の海岸に隠れる。しばらくすると、すぐ脇から出てきて魚雷を撃つ
  function slip() {
    const q = e();
    if (!q || my().fled) return;
    D.smoke(6);
    const north = q.z < -1600;
    Object.assign(q, { vm: 46, stay: 1, path: [...(q.z > -500 ? [[-640, -780, 240]] : []), ...(north ? [] : [[-880, -1720, 220]]), [north ? -1500 : -1750, -1840, 170]] });
    Object.assign(my(), { sl: 'go', st: 0 });
  }
  function shade(q, dt) {
    const m = my(), there = !q.path[q.pi];
    m.st += dt;
    if (m.sl === 'go') {
      // これ以上減らない所まで来たら、煙幕でもう一度ねらいを切る
      if (q.hp <= q.keep + 1 && !q.hid) D.smoke(5);
      if (q.z > -1330 && m.st < 60) return;
      Object.assign(m, { sl: 'in', st: 0 });
      t.run('shade', null, 1);
      UI.tip('島の北側へ回って、出てくる所をねらう');
      return;
    }
    // 陰にいる間は、近くにいても見えない
    q.hid = 1;
    if (!there && m.st < 26) m.w = 0;
    else if ((m.w += dt) > 3.5) come(q);
  }
  // 出てくる。ここからは、逃げ出すところまで減る
  function come(q) {
    my().sl = '';
    Object.assign(q, { path: null, stay: 0, keep: 1, hid: 0, vm: 37 });
    D.set({ hide: 1 });
    t.run('out', { tb: K.tb(q.x, q.z) }, 1);
    Snd.music('six', 0.8);
    Q.at(1.6, () => {
      if (!D.e || my().fled) return;
      K.fish(q, K.P, 3);
      my().tp = K.B.t;
      t.run('torp', { tb: K.tb(q.x, q.z) });
    });
  }
  // 機雷を捨てながら、南へ走る
  function flee(e) {
    const B = K.B;
    my().fled = B.fin = 1;
    B.ST = null;
    UI.cut();
    t.run('flee', null, 1);
    Snd.music(null, 3);
    for (let i = 0; i < 9; i++)
      K.after(0.8 + i * 0.55, () => {
        if (K.B !== B || !D.e) return;
        const p = loc(e, -e.L * 0.48, 2, i % 2 ? 5 : -5);
        fx.splash(p[0], p[2], 2.6);
        Snd.at('splash', p[0], p[2], 0.7);
      });
    Q.at(5, () => K.cine('run', 7));
    Q.at(12.4, () => K.go(3));
  }
  // 北へ流れる潮。海峡では船も流され、泡の筋が北へ動く
  function tide(dt) {
    const k = (x) => clamp((x + 1500) / 600, 0, 1), P = K.P, q = e();
    P.z -= TIDE * dt * k(P.x);
    if (q && !q.dead) q.z -= TIDE * dt * k(q.x);
    if (K.B.cine && K.B.cine.k === 'deck') return;
    for (let i = 0; i < 22; i++) {
      const x = Math.floor(P.x / 130 + (i % 11) - 5) * 130 + ((i * 53) % 90), u = (K.B.t * 0.055 + i * 0.137) % 1, z = P.z + 520 - u * 1040 + ((i * 211) % 300) - 150;
      if (Land.sd(x, z) > -60 || k(x) < 0.3) continue;
      const a = Math.sin(u * Math.PI) * 0.2, y = W.height(x, z) + 0.7;
      W.line(x, y, z, x + 3, y, z - 58, 1.5, 0.5 * a, 0.66 * a, 0.8 * a);
    }
  }
  // 1 言ずつ、間を空けて話す
  function slow(l, gap, end) {
    const B = K.B, next = (i) => {
      if (K.B !== B) return;
      if (i >= l.length) return end();
      K.talk([l[i]], () => K.after(gap[i], () => next(i + 1)));
    };
    next(0);
  }

  return {
    sky: 'night', night: 1, land: ['koshiki'], cpMax: 2, lone: 1,
    gl: { 1: ['ハウンド 1 を海峡で止める', '北の出口を抜けられると失敗'], 2: ['隠れた敵を探して撃つ', '4 割まで減らすと、逃げていく'] },
    open(ph) {
      const P = K.P;
      K.B.my = { on: ph > 1 };
      W.U.uAmp.value = 0.62;
      if (ph < 2) {
        Object.assign(P, { x: 150, z: 2250, h: -1.75, v: 34 });
        hound(-1750, 640, -0.9, 1);
        sneak();
      } else {
        Object.assign(P, { x: 200, z: 100, h: -2, v: 28 });
        hound(-600, -560, -1.6, MID);
      }
    },
    CINE: {
      ...D.CINE,
      // 灯りを消して島に沿って走る敵艦を、海の側から見る
      sneak(u) {
        const q = e(), v = VW() < VH(), R = v ? 330 : 250, a = -0.35 - u * 0.4;
        Q.eye(q.x + Math.cos(a) * R, 10 + u * 5, q.z + Math.sin(a) * R, q.x - 20, 24, q.z);
      },
      // 煙幕を後ろに引いて走る艦を、斜め前から見る。だんだん離れていく
      run(u, C) {
        const q = e() || K.P, sea = (k) => Land.sd(q.x + Math.cos(q.h + k) * 330, q.z + Math.sin(q.h + k) * 330);
        const k = (C.k0 ??= sea(0.9) < sea(-0.9) ? 1 : -1), a = q.h + k * (0.75 + C.t * 0.05), R = (VW() < VH() ? 250 : 200) + C.t * 16;
        Q.eye(q.x + Math.cos(a) * R, 9 + C.t * 0.8, q.z + Math.sin(a) * R, q.x - Math.cos(q.h) * 20, 15, q.z - Math.sin(q.h) * 20);
      },
    },
    tick(dt) {
      D.step(dt);
      tide(dt);
      const B = K.B, q = e(), m = my();
      if (!q || B.over || B.ph > 2 || m.fled) return;
      if (!m.on && !B.cine && found(q)) engage();
      if (q.z < NORTH) return K.fail('ハウンド 1 が海峡を北へ抜けた');
      if (q.z < NORTH + 1000 && !m.ex) {
        m.ex = 1;
        UI.first(t.say('exit'));
      }
      if (m.sl && !B.cine) return shade(q, dt);
      // 段階 2 で離れすぎると、相手はまた北へ向かう
      if (B.ph < 2) return;
      m.far = dist() > 2900 ? (m.far || 0) + dt : 0;
      if (m.far > 5 && !q.path) q.path = [[-700, -2100, 220], [-900, NORTH - 700, 220]];
      else if (q.path && dist() < 2100) q.path = null;
    },
    // 陸をよけて、敵の横へ回る。隠れている間は、北の出口の側で待つ
    ap() {
      const q = e(), P = K.P;
      if (!q) return null;
      const wait = my().sl === 'in', way = (a, b) => [0.15, 0.3, 0.5, 0.7, 0.85].every((u) => Land.sd(a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u) < -70);
      let g = wait ? { x: -450, z: -1850 } : my().on ? q : { x: q.x + 500, z: q.z - 900 };
      // 島が間にある時は、海峡の側を回る
      if (!way(P, g)) g = { x: -380, z: P.z > -800 ? -950 : -1700 };
      const d = Math.hypot(g.x - P.x, g.z - P.z);
      let w = Math.atan2(g.z - P.z, g.x - P.x);
      if (wait ? d < 300 : my().on && d < 950) w += 1.4;
      w = Land.steer(P, w);
      return [P.x + Math.cos(w) * 500, P.z + Math.sin(w) * 500, { thr: wait && d < 300 ? 0.35 : 1 }];
    },
    marks: () => {
      const q = e(), m = my(), B = K.B, l = D.marks();
      if (!q || B.ph > 2 || m.fled) return l;
      if (!m.on) l.push({ x: q.x, z: q.z, y: 36, n: 'ハウンド 1', c: '#ff9d8a', br: 1 });
      if (!m.on || (q.path && !m.sl)) l.push({ x: -900, z: NORTH, y: 30, n: '北の出口', c: '#ffc14d', a: 0.8 });
      // 島の陰にいる間は、居場所の代わりに、出てくるはずの海を示す
      if (m.sl === 'in') l.push({ x: -950, z: -1700, y: 30, n: '島の北側', c: '#ffc14d', br: 1 });
      else if (m.on && q.hid) l.push({ x: q.x, z: q.z, y: 40, n: '煙幕', c: '#c9d3d8', a: 0.7 });
      return l;
    },
    bar: () => (K.B.ph < 3 && e() && !my().fled ? [left() / 100, `　逃げるまで ${left()} %`] : null),
    PH: {
      1: {
        goal: () => `${my().on ? 'ハウンド 1 を止める' : 'ハウンド 1 に追いつく'}　出口まで ${Math.max(0, (e() ? e().z - NORTH : 0) / 1852).toFixed(1)} マイル`,
        enter() {
          Q.solo();
          Snd.music('dark');
          K.cine('sneak', 6.4);
          Q.at(1.2, () => t.run('go', { tb: K.tb(e().x, e().z) }, 1));
          Q.at(24, () => UI.tip('敵は灯りを消している。「照明弾」で照らすと、当てやすくなる'));
        },
        step() {
          const B = K.B;
          if (B.done || B.over || B.cine || B.SP || B.ST || !my().on || D.k > MID) return;
          B.done = 1;
          Q.at(0.8, () => K.go(2));
        },
      },
      2: {
        goal: () => (my().fled ? '敵は南へ逃げていく　追わなくてよい' : my().sl === 'in' ? '敵は島の陰　北側で待つ' : e()?.hid ? '敵は煙幕の中　出てくるまで待つ' : 'ハウンド 1 を撃つ'),
        enter(re) {
          const B = K.B, q = e();
          Q.solo();
          B.co = Math.max(B.co || 0, 2);
          if (re) { Snd.music('duel', 1); K.cine('in', 4.4); }
          q.keep = q.max * 0.6;
          t.run('close', null, 1);
          Q.at(re ? 5 : 1.2, slip);
        },
        step() {},
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B, P = K.P;
          B.tEnd ||= B.t;
          UI.cut();
          UI.fade(1);
          K.after(1.8, () => {
            if (K.B !== B) return;
            D.clear();
            K.sh = [];
            K.ms = [];
            K.tp = [];
            K.rings = [];
            K.put(P, { v: 8 });
            K.I.thr = K.I.thrS = 0.18;
            B.da = P.h;
            P.s.root.visible = false;
            UI.stage('emp');
            K.cine('deck', 1e9, { hold: 1, talk: 1, roll: (s) => Math.sin(s * 0.62) * 0.014 });
            UI.fade(0);
            UI.card('23 時 50 分', '甑海峡');
            K.after(3.4, () => {
              if (K.B !== B) return;
              UI.card(null);
              slow(t.say('end'), [2.4, 2.8, 2.2, 1.4, 1.2], () => { P.s.root.visible = true; UI.stage(0); K.win(0); });
            });
            K.after(6, () => K.B === B && Snd.music('dawn', 5));
          });
        },
        step() {},
      },
    },
  };
});
