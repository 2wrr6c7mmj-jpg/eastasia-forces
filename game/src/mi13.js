// 作戦 13「補給船団を追う」：西の港へ逃げる輸送船 6 隻に後ろから追いつき、機関だけを壊して止める。沈めると油が流れる
// 画面の左が西。船団は西へ走り、港の線（x が PORT）を越えると逃げ切る
Story.add(13, (K, Q, t) => {
  const { W, T, fx, clamp, rnd, loc } = K, PORT = -8600, STOP = 0.45, V = 30.5, HP = 1500, R = BsRail(K, Q);
  // 3 列に 2 隻ずつ。番号の小さい方が後ろにいて、先に追いつく
  const ROW = [[-2350, 170], [-2430, -210], [-2820, 250], [-2900, -150], [-3290, 150], [-3380, -240]];
  const my = () => K.B.my, run = () => my().l.filter((e) => e.go && !e.dead);
  const n = (k) => my().l.filter((e) => e.st === k).length, stopped = () => n('stop'), away = () => n('away'), sunk = () => n('sunk');
  // いちばん先を行く船が、港に着くまでの秒
  const eta = () => Math.min(...run().map((e) => (e.x - PORT) / V), 999);

  const goal = () => `輸送船の機関を止める　止めた ${stopped()}　逃げた ${away()}／4${sunk() ? `　沈めた ${sunk()}／3` : ''}`;

  // ───────── 輸送船。撃ってこない。残りが STOP を切ると、機関が止まる
  function ship(i, x, z) {
    const e = K.agent(merc(i % 3 ? 'f:cargo' : 'f:lst', ['#59615c', '#5f5a50', '#50585c'][i % 3]), 'm'), hp = HP * DF().hp;
    Object.assign(e, { n: `輸送船 ${i + 1}`, no: i, id: 'cargo', x, z, h: Math.PI, v: V, vm: V, tr: 0.05, val: 0, R: 900, side: 1, mc: 1e9, g: [], nof: 1 });
    Object.assign(e, { hp, max: hp, go: 1, st: 'run', keep: hp * STOP * 0.98 });
    e.path = [[PORT - 3000, z * 0.7 - 300]];
    K.E.push(e);
    return e;
  }
  // 白い旗と、点滅する灯り。止まった船だと、遠くからも分かる
  function flag(e) {
    const m = new T.Mesh(my().geo, my().mat), y = e.top + 5;
    m.position.set(-e.L * 0.2, y, 0);
    e.s.tilt.add(m);
    e.fl = m;
    e.lp = W.lamp(e.x, y, e.z, 90, [2.4, 2.3, 2]);
  }
  function halt(e, quick) {
    Object.assign(e, { st: 'stop', go: 0, tru: 1, vm: 0, keep: Math.max(1, e.hp), path: [[e.x - 9e4, e.z]] });
    flag(e);
    if (quick) return;
    K.B.score += 700;
    UI.pop(700);
    UI.mark(`${e.n}　停船`, 1);
    Snd.play('ok');
    t.run('stop.' + Math.min(2, stopped() - 1), null, stopped() < 2 ? 1 : 0);
  }
  function step(e, dt) {
    if (e.dead) return;
    if (e.st === 'run') {
      if (e.x < PORT) {
        Object.assign(e, { st: 'away', go: 0, tru: 1, keep: e.max });
        UI.alert(`港に着いた輸送船　${away()}／4`);
        if (away() > 3) return K.fail('輸送船 4 隻に逃げられた');
        t.run('away.' + (away() - 1), null, 1);
      } else if (e.hp <= e.max * STOP) {
        // 機関が止まる。知らせが出てから 2 秒近くは、飛んでいた弾が当たっても沈まない。その後も撃ち続けると沈む
        Object.assign(e, { st: 'slow', keep: e.max * 0.24, sl: 2.8, vm: 9 });
        fx.boom(...loc(e, -e.L * 0.3, 12, 0), 2.4);
        Snd.at('blast', e.x, e.z, 0.7);
        UI.mark('機関停止　撃ち方やめ', 1);
      }
    } else if (e.st === 'slow') {
      e.sl -= dt;
      if (e.sl < 1) e.keep = 0;
      if (e.sl < 0) halt(e);
    }
    if (e.st === 'run' || Math.random() > dt * 12) return;
    // 止まった船は、機関室から煙を上げる
    if (e.st !== 'away') fx.puff(...loc(e, -e.L * 0.32, 12, rnd(-4, 4)), W.C.dark, 9, 7, 7);
  }
  // 沈めた時：油が燃えて広がる
  function spill(e) {
    Object.assign(e, { st: 'sunk', go: 0 });
    my().oil.push([e.x, e.z, 0]);
    K.B.score = Math.max(0, K.B.score - 1500);
    UI.mark('輸送船が沈没　油が流れた', 1);
    if (sunk() > 2) K.fail('輸送船を 3 隻沈め、油が流れた');
    else if (sunk() < 2) t.run('spill');
  }
  function oil(dt) {
    for (const o of my().oil) {
      o[2] = Math.min(150, o[2] + dt * 5);
      if (Math.random() > dt * 16) continue;
      const a = rnd(TAU), r = Math.sqrt(Math.random()) * o[2], x = o[0] + Math.cos(a) * r, z = o[1] + Math.sin(a) * r;
      fx.burn(x, 2, z, 1.2);
      fx.puff(x, 8, z, W.C.dark, 16, 9, 9);
    }
  }

  // ───────── 護衛
  // 電磁砲の艦は、初めは船団と一緒に走る。段階 2 で横へ回り、線を出し始める。それまでは沈まない
  function dorn(x, z) {
    const e = (my().dorn = R.spawn({
      x, z, h: Math.PI, hp: 3400, vm: 40, R: 1350, first: 1e9, n: '電磁砲艦ドルン', on: {
        dark: () => { if (!my().dk) { my().dk = 1; UI.tip('撃った後の「停電中」は、弾がよく効く'); } },
        dead: () => t.run('dorn'),
      },
    }));
    e.gs = e.g;
    Object.assign(e, { g: [], path: [[PORT, z + 140]], keep: e.max * 0.75 });
  }
  function arm(wait) {
    const e = my().dorn;
    Object.assign(e, { path: null, keep: 0, g: e.gs.slice(0, 1) });
    e.rl.c = wait;
  }
  function guards(l, x, z) {
    return Q.wave(l, { x, z }).map((e) => Object.assign(e, { gd: 1 }));
  }
  function retreat() {
    for (const e of K.E) if (!e.dead && e.no == null && e.k !== 'a') Object.assign(e, { tru: 1, act: null, g: [], goal: null, vm: 34, path: [[e.x - 5000, e.z + (e.z > K.P.z ? 3000 : -3000)]] });
    for (const e of K.E) if (!e.dead && e.k === 'a') Object.assign(e, { away: 99, ah: Math.PI });
    K.ms = K.ms.filter((m) => m.own);
  }

  return {
    sky: 'dawn', cpMax: 2,
    gl: { 1: ['輸送船の機関を撃って止める', '4 隻逃がすか、3 隻沈めると失敗'], 2: ['残りの輸送船を止める', '赤い線が見えたら、舵を切る'] },
    open(ph) {
      const P = K.P, B = K.B, late = ph > 1;
      K.M.quiet = 0;
      W.islands([{ x: PORT - 2300, z: -500, r: 1900, h: 420, e: 1.15 }, { x: PORT - 900, z: 3300, r: 760, h: 190, e: 1.1 }]);
      W.U.uAmp.value = 0.6;
      B.my = { l: [], oil: [], geo: new T.PlaneGeometry(13, 8), mat: new T.MeshBasicMaterial({ color: '#f4f6f4', side: T.DoubleSide }) };
      const dx = late ? -1900 : 0;
      Object.assign(P, { x: dx, z: 0, h: Math.PI, v: 38 });
      my().l = ROW.map(([x, z], i) => ship(i, x + dx - (late ? 100 : 0), z));
      if (late) for (const i of [0, 1]) { const e = my().l[i]; Object.assign(e, { x: dx - 500 - i * 260, z: i ? -520 : 430, v: 0, hp: e.max * 0.4 }); halt(e, 1); }
    },
    close() {
      const m = my();
      if (!m) return;
      for (const e of m.l) if (e.lp) W.lampOff(e.lp);
      m.geo.dispose();
      m.mat.dispose();
    },
    CINE: {
      // 船団の後ろの低い所から、逃げる 6 隻と、その先の島を見る
      chase(u) { const x = my().l[0].x; Q.eye(x + 330 - u * 90, 30 + u * 34, 330 - u * 90, x - 900, 16, -30); },
      // 止まった船のそばに寄せる自艦を、船の上から見る
      help(u, C) {
        const e = my().hp, P = K.P, v = VW() < VH(), a = -0.95 + C.t * 0.012, D = v ? 250 : 200, x = (e.x * 0.62 + P.x * 0.38), z = (e.z * 0.62 + P.z * 0.38);
        Q.eye(x + Math.cos(a) * D, 24 + C.t * 0.35, z + Math.sin(a) * D, x, 12, z);
      },
    },
    tick(dt) {
      R.step(dt);
      oil(dt);
      for (const e of my().l) {
        if (!K.B.over) step(e, dt);
        if (!e.fl) continue;
        e.fl.rotation.y = Math.sin(K.B.t * 2.1 + e.no) * 0.5 + 0.6;
        Object.assign(e.lp, { x: e.x, z: e.z, k: (K.B.t * 1.4 + e.no * 0.3) % 1 < 0.5 ? 1 : 0.1 });
      }
      my().n = stopped();
    },
    // いちばん近い輸送船の、斜め後ろに付ける
    ap() {
      const e = run().sort((a, b) => Math.abs(a.x - K.P.x) - Math.abs(b.x - K.P.x))[0];
      return e ? [e.x + 520, e.z + (e.z > 0 ? 260 : -260), { thr: 1 }] : null;
    },
    marks: () => [
      ...R.marks(),
      ...my().l.filter((e) => !e.dead && e !== K.B.lock && e.st !== 'away').map((e) => (e.st === 'stop' ? { x: e.x, z: e.z, y: 40, n: '停船', c: '#e8eeec', a: 0.6 }
        : { x: e.x, z: e.z, y: 40, n: e.n, c: '#ffb45c', v: clamp((e.hp / e.max - STOP) / (1 - STOP), 0, 1), a: 0.9 })),
    ],
    tag: (e) => R.tag(e) || (e.st === 'slow' && '機関停止'),
    bar: () => (K.B.ph < 3 && run().length ? [clamp(eta() / 200, 0, 1), `　港まで ${Math.max(0, Math.round(eta()))} 秒`] : null),
    PH: {
      1: {
        goal,
        enter() {
          Snd.music('strait');
          K.cine('chase', 6.6);
          Q.at(1.2, () => t.run('go', { tb: K.tb(-2900, 0) }, 1));
          dorn(-2650, 760);
          Q.at(3, () => { guards([['haze', -1750, 420], ['haze', -1800, -460], ['okoze', -2000, -60, { hp: 700 }]], 0, 0); });
          Q.at(16, () => S.seen13 || UI.tip('輸送船の横の棒がなくなると、機関が止まる。止まったら撃つのをやめる'));
          Q.at(44, () => K.vampire(4, 2.6, 3000, { sp: 0.5, gap: 0.6 }));
        },
        kill(e) { if (e.no != null) spill(e); },
        step() {
          const B = K.B;
          if (B.done || B.over || B.cine || B.SP || B.ST || !(stopped() + sunk() > 1 || B.pt > 74)) return;
          B.done = 1;
          S.seen13 = 1;
          save();
          K.go(2);
        },
      },
      2: {
        goal,
        enter(re) {
          const P = K.P, B = K.B;
          B.co = Math.max(B.co || 0, 2);
          Snd.music('fight', 1.4);
          if (re) {
            K.cine('in', 4);
            dorn(P.x - 500, P.z + 1500);
          }
          t.run('rail', null, 1);
          arm(re ? 10 : 7);
          Q.seq([
            [re ? 7 : 12, () => guards([['haze', -1500, -1300], ['ida', -1700, -1200]], P.x, P.z)],
            [re ? 16 : 24, () => { B.stk = 1; t.run('jet', null, 1); UI.tip('「TOT」に、攻撃機 2 機が加わる'); }],
            [36, () => Q.wing(4, P.x - 2300, P.z - 500)],
            [48, () => K.vampire(5, 3.5, 3100, { sp: 0.6, gap: 0.5 })],
            [58, () => guards([['haze', -1700, 900], ['okoze', -2100, 700, { hp: 600 }]], P.x, P.z)],
          ]);
        },
        kill(e) { if (e.no != null) spill(e); },
        step() {
          const B = K.B;
          if (B.done || B.over || run().length || my().l.some((e) => e.st === 'slow')) return;
          B.done = 1;
          B.tEnd ||= B.t;
          retreat();
          Snd.music(null, 3);
          Q.at(5, () => K.go(3));
        },
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B, P = K.P;
          K.M.quiet = 1;
          UI.fade(1);
          K.after(1.4, () => {
            if (K.B !== B) return;
            const e = (my().hp = my().l.filter((e) => e.st === 'stop').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0] || P);
            for (const q of K.E) if (q !== e && q.st !== 'stop') q.gone = 1;
            K.sh = [];
            K.ms = [];
            K.rings = [];
            e.v = 0;
            K.put(P, { x: e.x + 40, z: e.z - 190, h: Math.PI + 0.12, v: 2 });
            K.I.thr = K.I.thrS = 0;
            K.put(K.A, { x: e.x + 700, z: e.z + 520, h: Math.PI, v: 8 });
            K.A.hold = 1;
            // 2 隻の間を行き来する内火艇
            for (let i = 0; i < 2; i++) K.friend(merc('f:lcu', '#6d7780', 0.42), e.x + 30 - i * 50, e.z - 60 - i * 55, { n: '', neu: 1, h: i ? 1.57 : -1.57, v: 2.4, vm: 2.4, hp: 999, max: 999 });
            UI.fade(0);
            Snd.music('done', 2);
            K.cine('help', 1e9, { hold: 1, talk: 1 });
            UI.card('07 時 05 分', '奄美の東');
            K.after(3.4, () => { if (K.B === B) { UI.card(null); t.talk('end', () => K.win(0), { n: stopped() }); } });
          });
        },
        step() {},
      },
    },
    cineEnd(k) { if (k === 'chase') K.cine('in', 4.6); },
  };
});
