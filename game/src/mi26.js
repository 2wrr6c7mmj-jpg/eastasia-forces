// 作戦 26「空中空母メインセイル」：空を飛ぶ空母を、上の戦闘機と下の自艦で交互に撃つ
// 戦闘機が上から当てるとエンジンの覆いが外れ、下から撃てるようになる。4 つ止めると低く下りて、腹の噴き出し口をねらえる
Story.add(26, (K, Q, t) => {
  const { W, clamp, rnd } = K, J = BsJiz(K, Q), LEAD = 6, WIN = 8.5;
  // 戦闘機がねらう順。番号は 0 から（2 は 3 番エンジン）。最後は 2 つ同時
  const ORD = [[2], [1], [3, 0]];
  const now = (k, v) => UI.first(t.say(k, v)); // ほかの無線より先に出す
  const my = () => K.B.my, jz = () => J.e, alive = (i) => jz() && jz().eng[i].hp > 0;
  const name = (l) => l.map((i) => i + 1).sort().join('・') + ' 番エンジン';

  function spawn(low) {
    const P = K.P;
    J.spawn({
      x: low ? P.x + 900 : P.x + 3600, z: low ? P.z - 500 : P.z - 1500, alt: low ? 140 : 260, hid: low ? 0 : 1, from: low ? 'lift' : 'eng',
      auto: low ? 1 : 0, shut: 1, only: [], lead: 1, eng: 1950, lift: 1750, turn: 8.5, open: 8.2,
      first: 11, away: 13, bombs: 8, rows: 2, drones: 4, gap: [15, 23], cap: [7, 3], gun: 5.2, gun1: 6.5, fan: 3, on: {
        bomb: () => { if (K.B.t - (my().bm ?? -99) > 24) { my().bm = K.B.t; t.run('bomb', null, 1); } },
        wing: (n) => { if (K.B.t - (my().wg ?? -99) > 50) { my().wg = K.B.t; now('wing', { n }); } },
        broke: (q, n) => { if (n) t.run(q.eng ? 'eng' : 'vent', { n }, 1); if (q.eng) hit(); },
        half: () => K.after(1.6, () => K.go(2)),
        dead: () => { K.B.fin = 1; K.after(0.4, () => K.go(3)); },
        wet: () => { my().wet = 1; },
      },
    });
  }

  // ───────── 上の戦闘機と合わせる番
  // 合図 → 戦闘機の弾が当たる（LEAD 秒後）→ 覆いが外れて WIN 秒 → 少し置いて、次のエンジン
  function round() {
    const m = my(), l = (ORD.find((a) => a.some(alive)) || []).filter(alive);
    if (!l.length || !jz()) return;
    Object.assign(m, { l, ph: 'wait', c: LEAD });
    J.set({ only: l });
    if (!m.sy) {
      m.sy = 1;
      t.talk('sync', () => { K.M.quiet = 0; UI.tip('エンジンの覆いが外れた所に「TOT」を使用'); });
    }
    // 2 回目と 3 回目は、次にねらうエンジンを知らせる
    const key = l.join();
    if (m.l0 && key !== m.l0 && m.nx < 2) now('next.' + m.nx++);
    m.l0 = key;
    Snd.play('ping', 0.6);
    // 弾が当たるのは、呼んでから 2.7 秒後
    Q.at(LEAD - 2.6, () => { if (my().l === l) l.forEach((i) => J.strike(i, { n: 2, dmg: 90 })); });
  }
  function turn(dt) {
    const m = my();
    if (!m.ph || !jz() || jz().st !== 'eng') return;
    m.c -= dt;
    if (m.ph === 'wait' && m.c <= 0) {
      Object.assign(m, { ph: 'fire', c: WIN + (m.l.length - 1) * 2 });
      m.l.forEach((i) => J.open(i, m.c));
      UI.mark('覆い脱落　射撃の好機', 1);
    } else if (m.ph === 'fire' && m.c <= 0) Object.assign(m, { ph: 'rest', c: 3 });
    else if (m.ph === 'rest' && m.c <= 0) round();
  }
  // 腹の噴き出し口は、TOT の弾着に合わせて開く
  function vent() {
    const B = K.B, m = my();
    if (!B.ST) m.oq = 0;
    else if (!m.oq && B.ST.tg.lft) {
      const g = B.ST.tg;
      m.oq = 1;
      K.after(Math.max(0.1, B.ST.tot - B.t - 0.8), () => J.open(g, 2.6));
    }
  }
  // ねらったエンジンが全部止まったら、すぐ次へ
  function hit() {
    const m = my();
    if (m.ph === 'fire' && !m.l.some(alive)) Object.assign(m, { ph: 'rest', c: 3.4 });
  }

  // 沖縄に残っている敵の部隊が、東の岸から誘導弾を撃ってくる
  function shore(n) {
    if (!jz() || jz().dying) return;
    const a = 0.15 + rnd(-0.3, 0.3), P = K.P;
    K.raid(n, a, 3000, { sp: 0.6, gap: 0.45, f: 0.2 });
    if (!my().sh) {
      my().sh = 1;
      now('shore', { tb: K.tb(P.x + Math.cos(a) * 3000, P.z + Math.sin(a) * 3000), n });
    }
  }

  // ───────── 真上を通る時：影が落ち、音と揺れが来る
  function over() {
    const q = jz(), m = my(), P = K.P;
    const d = q && !q.dying && !q.hid && q.st === 'eng' ? Math.hypot(q.x - P.x, q.z - P.z) : 9e9, k = clamp((430 - d) / 300, 0, 1);
    if (d < 1000 && !m.near) {
      m.near = 1;
      Snd.at('giant', q.x, q.z, 1.6);
      Snd.at('jet', q.x, q.z, 1.8);
    } else if (d > 1500) m.near = 0;
    if (k > 0) W.shake = Math.max(W.shake, k * 0.7);
    if (Math.abs(k - (m.sh || 0)) < 0.004) return;
    m.sh = k;
    W.dim(1 - k * 0.66);
  }

  return {
    sky: 'noon', cpMax: 2, an: 'うすづき', mob: { s: '', f: 6, e: 3, n: 9, t: 34 },
    // sy：部位への特殊攻撃の威力。TOT 1 回だけでは、エンジンも噴き出し口も止まらない
    ...J.tab, sy: 0.36,
    gl: { 1: ['エンジン 4 基を停止させる', '戦闘機が覆いを破壊した後、下方から射撃'], 2: ['機体下面の揚力ノズル 3 か所を破壊', '開いた所を射撃'] },
    open(ph) {
      const P = K.P;
      K.B.my = { ph: '', nx: 0 };
      // 特殊攻撃は、撃つ時の説明が済んでから使える
      K.M.quiet = ph > 1 ? 0 : 1;
      W.islands([{ x: 5200, z: 1500, r: 2500, h: 330, e: 1.4 }, { x: 2600, z: -3600, r: 620, h: 150, e: 1 }, { x: -2900, z: 3400, r: 500, h: 110, e: 1 }]);
      W.U.uAmp.value = 0.55;
      Object.assign(P, { x: 0, z: 0, h: -2.3, v: 32 });
      spawn(ph > 1);
    },
    close() { W.dim(1); },
    CINE: {
      ...J.CINE,
      // 落ちた後の空：自艦の上を、戦闘機の編隊が通る
      sky(u, C) {
        const P = K.P, v = VW() < VH(), a = P.h + 0.5, R = v ? 230 : 170;
        Q.eye(P.x + Math.cos(a) * R, 7, P.z + Math.sin(a) * R, P.x, 26 + C.t * 1.6, P.z);
        for (let i = 0; i < 6; i++) {
          const s = C.t * 150 - 950 - Math.abs(i - 2.5) * 60, w = (i - 2.5) * 52, c = Math.cos(P.h), n = Math.sin(P.h);
          W.prop('pf', P.x + c * s - n * w, 150 + (i % 2) * 6, P.z + n * s + c * w, c, 0, n, 2.4, 0);
        }
        if (C.t > 4 && !C.s) { C.s = 1; Snd.play('jet', 1.4); }
      },
    },
    tick(dt) {
      J.step(dt);
      if (!K.B.over && !K.B.cine) turn(dt);
      if (K.B.ph === 2) vent();
      over();
    },
    bar: () => {
      const q = jz();
      if (!q || q.dying || K.B.ph > 2) return null;
      const l = q.st === 'eng' ? q.eng : q.lft;
      return [l.reduce((a, p) => a + Math.max(0, p.hp) / p.max, 0) / l.length, `　${J.bar()}`];
    },
    PH: {
      1: {
        goal: () => {
          const m = my(), s = Math.max(1, Math.ceil(m.c || 0));
          if (m.ph === 'wait') return `${name(m.l)}　戦闘機の攻撃まで ${s} 秒`;
          if (m.ph === 'fire') return `${name(m.l.filter(alive))}を射撃　残り ${s} 秒`;
          return `エンジンを停止させる　残り ${!jz() ? 4 : jz().st === 'eng' ? J.left : 0}`;
        },
        enter() {
          Snd.music('wing');
          K.cine('in', 8);
          Q.at(1, () => t.run('go', null, 1));
          Q.at(15.4, () => {
            const P = K.P;
            J.place({ x: P.x + 950, z: P.z - 420, alt: 235, hid: 0, md: 'away', lp: 10 });
            jz().h = Math.atan2(P.z - jz().z, P.x - jz().x) + 0.25;
            K.cine('jizIn', 7.6);
            UI.card('空中空母・翼幅 341 m', 'メインセイル');
            Snd.music('six', 1);
            t.run('see', null, 1);
          });
          Q.at(25.5, round);
          Q.seq([[46, () => shore(5)], [72, () => shore(7)], [100, () => shore(8)], [130, () => shore(8)]]);
        },
        step() {},
      },
      2: {
        goal: () => `揚力ノズルを破壊　残り ${jz() ? J.left : 3}`,
        enter(re) {
          const B = K.B;
          B.co = Math.max(B.co || 0, 1);
          my().ph = '';
          Snd.music('fight', 1.4);
          if (re) K.cine('in', 4.6);
          J.set({ auto: 1 });
          Q.must(t.say('low'));
          Q.seq([[14, () => shore(6)], [38, () => shore(7)], [66, () => shore(7)], [96, () => shore(7)]]);
        },
        step() {},
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B, l = t.say('end');
          B.tEnd ||= B.t;
          UI.cut();
          Snd.music(null, 2.5);
          K.cine('jizEnd', 1e9, { hold: 1, talk: 1 });
          K.lines([l[0]]);
          K.after(15, () => {
            if (K.B !== B) return;
            UI.fade(1);
            K.after(1.2, () => {
              if (K.B !== B) return;
              K.sh = [];
              K.ms = [];
              K.rings = [];
              for (const e of K.E) if (e !== jz()) e.gone = 1;
              K.put(K.P, { v: 12 });
              K.I.thr = K.I.thrS = 0.25;
              UI.fade(0);
              Snd.music('done', 1.5);
              K.cine('sky', 1e9, { hold: 1, talk: 1 });
              UI.card('1305', '沖縄西方');
              K.after(3.2, () => { if (K.B === B) { UI.card(null); K.talk(l.slice(1), () => K.after(1.4, () => K.B === B && K.win(0))); } });
            });
          });
        },
        step() {},
      },
    },
  };
});
