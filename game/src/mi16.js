// 作戦 16「巨大輸送機クレイドル」：屋久島の南で待ち、何度も戻ってくる巨大機の横から、エンジン 4 つを止める
// ねらえるのは、すれ違う前後の数秒だけ。2,300 m まで来ると通る線が決まるので、来る前に艦の向きを決めて間合いを取る
Story.add(16, (K, Q, t) => {
  const { W, clamp } = K, S = BsSlei(K, Q), LIM = 230, TS = [4250, -1900];   // 種子島に着くまでの秒、種子島の南の端
  const my = () => K.B.my, clock = () => { const s = Math.max(0, Math.ceil(my().left)); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };
  const boats = (l, a, d) => { const P = K.P, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; return Q.wave(l.map((id, i) => [id, (i % 2 ? 1 : -1) * 150, i * 90]), { x, z }); };
  const on = {
    // 通る線が決まった。左右と、すれ違うまでの秒
    come(sd) { UI.first(t.say('pass', { sd })); if (!my().tip) { my().tip = 1; UI.tip('橙色の線の内側では風圧で損傷する。線の外側から射撃する'); } },
    pass(n) { if (n === 1) Q.must(t.say('turn')); },
    wind() { if (K.B.t - (my().wd ?? -99) < 45) return; my().wd = K.B.t; UI.first(t.say('wind')); },
    // 続けて止まった時は、最後の数だけを言う
    broke(q, n) {
      my().en = n; if (n) Q.at(1.2, () => my().en === n && Q.must(t.say('eng', { n }))); if (n === 2 && K.B.ph === 1) Q.at(2.5, () => my().en < 4 && !K.B.tEnd && K.go(2));
    },
    dead() { K.B.tEnd ||= K.B.t; Snd.music(null, 2.5); K.after(0, () => { K.sh = K.sh.filter(s => s.own); K.rings = []; }); const B = K.B; K.after(2.4, () => K.B === B && !B.over && K.go(3)); }
  };
  const OPT = { near: 1150, fix: 2300, far: 1700, off: [500, 590], hp: 1000, gun: 1300, on };
  // 通る線を海の上に描く。太い破線が機体の真下、両側の線の中は風圧が届く。すれ違う前に消える
  function track(e, q) {
    const P = K.P, c = Math.cos(q.l.h), s = Math.sin(q.l.h), f = (P.x - e.x) * c + (P.z - e.z) * s, u = 1 - (K.B.t * 1.6) % 1, g = clamp((q.t - 1.5) / 4, 0, 1); if (!g) return;
    for (const [w, th, k0] of [[0, 4.5, .85], [-420, 2.6, .5], [420, 2.6, .5]]) for (let d = Math.max(60, f - 1300); d < f + 700; d += 90) {
      const k = k0 * g, D = d - (w ? 0 : u * 90), x0 = e.x + c * D - s * w, z0 = e.z + s * D + c * w, x1 = x0 + c * 48, z1 = z0 + s * 48;
      W.line(x0, W.height(x0, z0) + 2, z0, x1, W.height(x1, z1) + 2, z1, th, k, k * .5, k * .14, 0);
    }
  }
  // 南東の沖から来る
  const come = d => { const P = K.P; S.show({ x: P.x + d * .66, z: P.z + d * .75 }); };

  return {
    sky: 'dawn', land: ['yaku'], cpMax: 2, mob: { s: 'm', f: 4, e: 4, n: 8, t: 32 }, ...S.tab, broke: S.broke,
    gl: { 1: ['エンジンを停止させる', '射撃できるのは、側方を通過する数秒間'], 2: ['残りのエンジンを停止させる', 'TOT に攻撃機が参加'] },
    open(ph) {
      const P = K.P; W.U.uAmp.value = .42; K.B.my = { left: ph > 1 ? 145 : LIM, run: 0 }; S.prep();
      Object.assign(P, { x: -250, z: 1000, h: .3, v: 20 }); K.I.thr = K.I.thrS = .5; S.spawn({ ...OPT, hid: 1, dead: ph > 1 ? [0, 3] : [] });
    },
    CINE: {
      ...S.CINE,
      // 朝日を受けた屋久島の山を後ろに、待っている自艦
      isle(u) {
        const P = K.P, tall = innerWidth < innerHeight, a = 1.25 - u * .22, D = P.L * (tall ? 1.9 : 1.25);
        Q.eye(P.x + Math.cos(a) * D, 9 + u * 5, P.z + Math.sin(a) * D, P.x - 30, tall ? 46 : 30, P.z - 60);
      },
      // 自艦の横から、水平線の白いしぶきを見る
      far(u) {
        const P = K.P, e = S.e, a = Math.atan2(e.z - P.z, e.x - P.x);
        Q.eye(P.x - Math.cos(a - .5) * 74, 21 - u * 2, P.z - Math.sin(a - .5) * 74, P.x + Math.cos(a) * 900, 30, P.z + Math.sin(a) * 900);
      }
    },
    cineEnd(k) { if (k === 'isle') K.cine('in', 4.4); if (k === 'far') { K.cine('slei', 6.2); UI.card('地面効果翼機・翼幅 300 m', 'クレイドル'); my().run = 1; } },
    tick(dt) {
      S.step(dt); const B = K.B, m = my(), e = S.e, q = S.pass();
      if (q && !B.cine) track(e, q);
      if (B.over || B.cine || !m.run || !e || e.dying) return;
      const o = m.left; m.left -= dt; for (const s of [120, 60]) if (o >= s && m.left < s) Q.must(t.say('time', { n: s / 60 }));
      if (m.left <= 0) { S.leave(...TS); K.fail('輸送機が種子島に到着'); }
    },
    // 通る線から 470〜600 m を保つ。来ていない間は、島の南で待つ
    ap() {
      const P = K.P, q = S.pass(); if (!q) return [-200, 1150, { thr: .6 }];
      const c = Math.cos(q.l.h), s = Math.sin(q.l.h), g = (P.z - q.l.z) * c - (P.x - q.l.x) * s < 0 ? -1 : 1, k = q.gap < 470 ? 1 : q.gap > 600 ? -1 : 0;
      return k ? [P.x - s * g * k * 900, P.z + c * g * k * 900] : [P.x + c * 900, P.z + s * 900, { thr: .6 }];
    },
    bar: () => K.B.ph < 3 && my().run ? [my().left / LIM, `　種子島まで ${clock()}`, my().left > 65] : null,
    marks() {
      const e = S.e, o = [{ x: TS[0], z: TS[1], y: 60, n: '種子島', c: '#9fd4e6', a: .7 }]; if (!e || e.hid || e.dying || K.B.lock?.par === e) return o;
      const q = S.pass(); return [...o, { x: e.x, z: e.z, y: e.alt + 54, n: q ? `${q.sd}を通過　${Math.ceil(q.t)} 秒` : e.n, br: 1, c: q && q.gap < 430 ? '#ff8d7a' : '#dcb566' }];
    },
    PH: {
      1: {
        goal: () => 'エンジンを停止させる　' + S.pips(),
        enter() {
          Snd.music('strait'); K.cine(UI.brisk ? 'in' : 'isle', UI.brisk ? 5 : 7.6); t.run('go');
          Q.seq([[13.5, () => { come(4700); K.cine('far', 3.4); UI.cut(); t.run('see', { tb: K.tb(S.e.x, S.e.z) }, 1); Snd.music('six', 1); }]]);
        },
        step() { const n = S.e?.psn || 0; if (n && !my().b1) { my().b1 = 1; Q.at(4, () => boats(['haze', 'haze'], .9, 1900)); } }
      },
      2: {
        goal: () => 'エンジンを停止させる　' + S.pips(),
        enter(re) {
          const B = K.B; B.co = Math.max(B.co || 0, 2); B.stk = 1; Snd.music('last', 1.5);
          if (re) { K.cine('in', 5); Q.at(5.2, () => { come(3600); my().run = 1; }); }
          Q.at(re ? 9 : 5, () => t.run('join'));
          Q.seq([[re ? 20 : 9, () => boats(['haze', 'ida', 'haze'], .5, 2000)], [62, () => boats(['ida', 'haze'], 2.4, 1900)]]);
        },
        step() { }
      },
      3: {
        goal: () => '',
        // 海に降りた機体のまわりを回る。あきさめが横へ着けに行く
        enter() {
          const e = S.e, P = K.P, c = Math.cos(e.h), s = Math.sin(e.h), p = innerWidth < innerHeight;
          for (const f of K.E) if (f !== e && !f.dead) {
            if (f.k === 'a') Object.assign(f, { away: 99, ah: 1 }); else Object.assign(f, { tru: 1, act: null, g: [], goal: null, path: [[f.x + 3000, f.z + 4000]] });
          }
          K.A.hold = 1; K.put(K.A, { x: e.x + c * 60 - s * 330, z: e.z + s * 60 + c * 330, h: e.h, v: 9 }); K.put(P, { x: e.x - c * 260 + s * 560, z: e.z - s * 260 - c * 560, h: e.h, v: 10 });
          UI.cut(); Q.calm(t.say('end'), null, { c: ['0740', '屋久島の南方'], o: e, a: e.h + .75, d: p ? 520 : 400, y: 26 });
        },
        step() { }
      }
    }
  };
});
