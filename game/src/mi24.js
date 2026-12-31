// 作戦 24「伊江島沖」：荷を降ろしている輸送船 8 隻の前で、戻ってきた敵の主力を止める → シリウスが輸送船をかばって沈む → 残りの敵を 1 隻で止める
// 日が沈んだ直後の空。夕方の空から、ここへ少しずつ近づける
W.SKY.glow ||= {
  ...W.SKY.dusk, sun: [-.86, -.05, .5], sunC: [.22, .085, .04], zen: [.01, .018, .05], hor: [.066, .062, .105], haz: [.33, .14, .085],
  deep: [.002, .006, .012], scat: [.01, .018, .024], exp: 1.75
};
// Q.still(秒)：大事な台詞の間、並んで待っている無線を捨て、ほかの無線を受け付けない。この間に出せるのは Q.tell(台詞) だけ
{
  let on = 0, R = null, F = null; const shut = () => { const B = Battle.B; return !on && B && B.hu > B.t; };
  Battle.KT.still = s => {
    const B = Battle.B; UI.cut(); B.hu = B.t + s; if (R) return; R = UI.radio; F = UI.first;
    UI.radio = (w, x, f, g) => { if (shut()) f?.(); else R(w, x, f, g); };
    UI.first = l => { if (shut()) for (const r of l) r[2]?.(); else F(l); };
  };
  Battle.KT.tell = l => { on = 1; UI.first(l); on = 0; };
}
Story.add(24, (K, Q, t) => {
  const { W, T, fx, clamp, rnd, wrap } = K, G = Big(K), hyp = Math.hypot;
  // 荷降ろしが終わる順番。「5 番も終わった。あと 4 隻」に合わせる。FLY 誘導弾が着くまでの秒
  const ORDER = [1, 3, 2, 5, 4, 6, 8, 7], KIND = ['xlst', 'xca', 'xlst', 'xcb', 'xlst', 'xcc', 'xlst', 'xca'], FLY = 8.6;
  const my = () => K.B.my, all = () => my().s, no = n => all()[n - 1], here = () => all().filter(f => !f.ok && !f.sunk), done = () => all().filter(f => f.ok).length;
  const lost = () => all().filter(f => f.sunk).length, now = (k, v) => Q.tell(t.say(k, v)), tank = () => K.E.filter(e => !e.dead && e.k === 'l');
  // 敵がねらう船：まだ荷を降ろしている船。7 番は沖の端にいて、いちばんねらわれやすい。3 割は自艦へ来る
  const prey = () => { const l = here(), q = no(7); return !l.length || Math.random() < .3 ? null : !q.sunk && !q.ok && Math.random() < .55 ? q : K.pick(l); };

  const ships = () => KIND.map((k, i) => Q.lite(k, 1330 + i * 232, 545 - i % 2 * 75, { n: `輸送船 ${i + 1} 番`, no: i + 1, load: 1, h: -1.5 + i * .06, hp: 430, tr: .1 }));
  // 荷降ろしが終わった船は、伊江島との間を通って西へ離れる
  function leave(n) {
    const f = no(n); if (f.sunk || f.ok) return; f.ok = f.neu = 1; f.vm = 15; f.path = [[f.x - 260, 330], [820, 420], [380, 1700], [-300, 3600]]; f.fires = [];
    Snd.at('horn', f.x, f.z, .9); UI.mark(`${f.n}　荷降ろし完了`, 1); if (n === 3) t.run('ship.0'); if (n === 5) now('ship.1');
  }
  function unload() { const n = ORDER[my().n++]; if (n) leave(n); }
  // 浜と輸送船の間を往復する舟艇。絵だけで、ねらわれない
  function ferry(f) { const q = f.back ? [f.bx, 800] : [f.bx - 40, 610]; if (hyp(q[0] - f.x, q[1] - f.z) < 60) f.back = !f.back; f.path = [q]; f.pi = 0; }

  // シリウスは輸送船の前を行き来して、近づく敵を撃つ
  function guard(dt) {
    const A = K.A, l = here(); if (A.out || my().hero) return; const x = l.length ? l.reduce((a, f) => a + f.x, 0) / l.length : 2000, gx = x + Math.sin(K.B.t * .06) * 520, gz = 215;
    A.hold = 1; A.h += clamp(wrap(Land.steer(A, Math.atan2(gz - A.z, gx - A.x)) - A.h), -.2 * dt, .2 * dt); A.v += (clamp(hyp(gx - A.x, gz - A.z) * .09, 6, 26) - A.v) * dt * .5;
    if ((A.gc = (A.gc ?? 2) - dt) > 0 || K.B.over || K.B.cine) return; A.gc = rnd(1.3, 2.4);
    const L = e => hyp(e.x - A.x, e.z - A.z), e = K.B.tg.filter(e => 'sml'.includes(e.k)).sort((p, q) => L(p) - L(q))[0]; if (!e || L(e) > 2500) return;
    const D = L(e), dx = (e.x - A.x) / D, dz = (e.z - A.z) / D, q = D / 440, s = 15 + D * .02, X = A.x + dx * 40, Z = A.z + dz * 40;
    K.shell({ sx: X, sy: 11, sz: Z, ex: e.x + e.vx * q + rnd(-s, s), ey: 5, ez: e.z + e.vz * q + rnd(-s, s), v: 460, dmg: 11, spl: 4, own: 1, ally: 1, cal: 127, w: 1.1 });
    fx.muzzle(X, 11, Z, dx, dz, .9); Snd.at('gun', A.x, A.z, .7);
  }

  // 4 発の誘導弾が輸送船へ向かい、シリウスがその前に入る。操作は止めない
  function fate() {
    const m = my(), A = K.A, L = f => hyp(f.x - A.x, f.z - A.z), g = here().sort((a, b) => L(a) - L(b))[0] || no(8), e = tank()[0];
    const a = e ? clamp(Math.atan2(e.z - g.z, e.x - g.x), -2.1, -.5) : -1.1;
    m.hero = { t: 0, a, x0: A.x, z0: A.z, x: g.x + Math.cos(a) * 185, z: g.z + Math.sin(a) * 185, hit: 0 }; Q.still(FLY + 6); now('fate'); UI.alert('対艦誘導弾'); Snd.play('alarm');
    // 前へ出ていくシリウスを、輸送船の側から見る
    Q.at(3.4, () => Q.cut(2.5, 1.15, (q, l) => { const d = m.hero, c = Math.cos(d.a), s = Math.sin(d.a); q.set(d.x - c * 118 - s * 70, 9, d.z - s * 118 + c * 70); l.set(A.x, 13, A.z); }));
  }
  function hero(dt) {
    // 特殊攻撃の途中は、誘導弾をゆっくり近づける。着弾の場面を見せるため（続けて使っても、待つのは合わせて 12 秒まで）
    const d = my().hero, A = K.A; if (!d || d.hit > 3) return; const slow = (K.B.SP || K.B.ST) && (d.wq = (d.wq || 0) + dt) < 12; d.t += dt * (slow ? .2 : 1); const c = Math.cos(d.a), s = Math.sin(d.a), u = K.sm(0, FLY - .6, d.t);
    // 射線に横腹を向けて止まる
    const go = Math.atan2(d.z - d.z0, d.x - d.x0), side = wrap(d.a + Math.PI / 2 - go) > 0 ? 1 : -1, h = u > .6 ? d.a + side * Math.PI / 2 : go;
    Object.assign(A, { hold: 1, v: 0, x: d.x0 + (d.x - d.x0) * u, z: d.z0 + (d.z - d.z0) * u });
    A.h += clamp(wrap(h - A.h), -.75 * dt, .75 * dt); A.s.place(A.x, A.z, A.h, 38 * (1 - Math.abs(u - .5)), 0, dt);
    for (let i = d.hit; i < 4; i++) {
      const q = (FLY + i * .28 - d.t) * 215, w = (i - 1.5) * 20, x = d.x + c * q - s * w, z = d.z + s * q + c * w, y = 7 + W.height(x, z); if (q > 2400) continue;
      if (q > 4) {
        W.prop('ssm', x, y, z, -c, 0, -s, 2.1); fx.dot(x + c * 5, y, z + s * 5, W.C.hot, 5, .05); if (Math.random() < dt * 30) fx.trail(x + c * 8, y, z + s * 8, 1, .8);
        if (Math.random() < dt * 26) fx.spray(x + c * 5, 1, z + s * 5, c * 14, rnd(3, 8), s * 14, 1.3); continue;
      }
      d.hit++; const p = K.loc(A, (i - 1.5) * 30, 8, 0); fx.boom(p[0], p[1], p[2], 2.3); Snd.at('blast', p[0], p[2], 1);
      W.shake = Math.max(W.shake, 1.2); A.s.mat.userData.u.uHit.value = .6; if (i === 3) burnt();
    }
    // 着弾の少し前から、シリウスの横顔を写す
    if (d.c2 || d.t < FLY - .9) return; d.c2 = 1; if (!K.B.SP) K.B.ins = null;
    Q.cut(3.1, 1.1, (q, l, u) => { const w = 120 - u * 14; q.set(d.x + c * 150 + s * w, 15 + u * 5, d.z + s * 150 - c * w); l.set(A.x, 20 + u * 12, A.z); });
  }
  function burnt() {
    const B = K.B, A = K.A, m = my(); A.out = 1; A.s.mat.userData.u.uChar.value = .4; fx.tower(A.x, A.z, 210, .8); fx.shards(A.x, 16, A.z, 16, 60, 160); if (B.ins) B.sl = .8;
    m.wt = 0; m.wl = W.lamp(A.x, 26, A.z, 230, [3.6, 1.5, .42]); Snd.music('low', 2.5);
    B.hu = Math.max(B.hu || 0, B.t + 17); Q.at(2.6, () => Q.tell(t.say('sink')));
    let n = 0; const on = () => (B.SP || B.ST) && n++ < 20 ? Q.at(.6, on) : K.go(3); Q.at(20, on);
  }
  // 燃えながら、ゆっくり傾いて沈んでいく
  function sinking(dt) {
    const m = my(), A = K.A; if (m.wt == null) return; const w = m.wt += dt, y = w < 20 ? 0 : -Math.pow((w - 20) / 58, 1.7) * 26, gone = y < -27;
    A.v = 0; A.s.down = y; A.s.pitchK = -Math.min(.3, Math.max(0, w - 14) * .0042); A.s.place(A.x, A.z, A.h, 0, Math.min(.62, w * .0075), 0); A.s.root.visible = !gone;
    m.wl.k = gone ? Math.max(0, m.wl.k - dt * .3) : .75 + .25 * Math.sin(w * 12) * Math.sin(w * 7.1); if (gone && w > 96) return;
    for (let i = 0; i < 2; i++) if (Math.random() < dt * 11) { const p = K.loc(A, rnd(-.38, .3) * A.L, 9, rnd(-4, 4)); fx.burn(p[0], Math.max(2, p[1] + y), p[2], gone ? .8 : rnd(1, 2)); }
    if (Math.random() < dt * 4) fx.puff(A.x + rnd(-14, 14), 20, A.z + rnd(-14, 14), W.C.dark, 14, 10, 9);
  }
  // ベガは戦列を離れて、シリウスのそばで乗員を拾う
  function save(a, dt) {
    const A = K.A, gx = A.x + 40, gz = A.z - 150, d = hyp(gx - a.x, gz - a.z), be = d > 70 ? Math.atan2(gz - a.z, gx - a.x) : A.h;
    a.h += clamp(wrap(Land.steer(a, be) - a.h), -.24 * dt, .24 * dt); a.v += (clamp(d * .09, 0, 34) - a.v) * dt * .6; a.vx = Math.cos(a.h) * a.v; a.vz = Math.sin(a.h) * a.v;
    a.x += a.vx * dt; a.z += a.vz * dt; a.s.place(a.x, a.z, a.h, a.v, 0, dt);
  }
  function rescue() {
    const v = Mob.S[0], A = K.A; if (v) { v.wd = 1; v.stp = save; }
    my().raft = Array.from({ length: 7 }, (_, i) => {
      const g = Q.put(new T.Group()), a = i * .9; g.add(Q.mesh('raft', '#d8641e', .024)); return { g, x: A.x + Math.cos(a) * (95 + i * 9), z: A.z - 30 + Math.sin(a) * (90 + i * 8) };
    });
  }
  function rafts() {
    const B = K.B; for (const r of my().raft || []) {
      const y = W.height(r.x, r.z); r.g.position.set(r.x, y - .4, r.z); r.g.rotation.set(Math.sin(B.t + r.x) * .1, r.x, Math.sin(B.t * .9 + r.z) * .1);
      if ((B.t * 1.3 + r.x | 0) % 2) fx.dot(r.x, y + 5, r.z, [12, 6, 2], 5, .05);
    }
  }

  const wave = (l, x = 0) => Q.wave(l.map(([id, dx, dz = 0, q]) => [id, 2150 + dx + x, -2150 + dz, q]), { g: prey });
  const line = () => `輸送船を守る　荷降ろし中 ${here().length}　離れた船 ${done()}　沈没 ${lost()}`;
  // 段階ごとの空：[始め, 終わり, 秒]。0 が夕方、1 が日が沈んだ後
  const SUN = { 1: [0, .45, 80], 2: [.45, .78, 75], 3: [.78, .97, 80], 4: [1, 1, 1] };

  return {
    sky: 'dusk', land: ['ie'], cpMax: 3, mob: { s: 'm', f: 4, e: 5, n: 9, t: 30 },
    gl: { 1: ['輸送船の前で敵を止める', '8 隻が、1 隻ずつ荷を降ろし終わる'], 2: ['巡洋艦 2 隻を止める', '輸送船をねらえる距離に入れない'], 3: ['残りの敵を止める', '輸送船が全部離れるまで'] },
    open(ph) {
      const P = K.P, m = K.B.my = { hero: null, wt: null, n: [0, 0, 4, 5][ph] || 0 }; W.U.uAmp.value = .5; m.s = ships(); Object.assign(P, { x: 1750, z: -330, h: -.5, v: 20 });
      for (let i = 0; i < 9; i++) Q.lite('xlcu', 1450 + i * 190, i % 2 ? 640 : 780, { neu: 1, n: '舟艇', hp: 9e9, v: 9, vm: 9, tr: .5, sz: 1.4, bx: 1450 + i * 190, back: i % 2, act: ferry });
      for (const n of ORDER.slice(0, m.n)) Object.assign(no(n), { ok: 1, neu: 1, x: 300 + n * 40, z: 1500 + n * 160, h: 1.7, v: 15, vm: 15, path: [[-300, 3600]] });
    },
    // 荷を降ろす輸送船の列を、船首の側の低い所から見る。島と夕日が後ろに来る
    CINE: { beach(u) { Q.eye(2590 - u * 170, 8 + u * 15, 262, 1720 - u * 170, 15, 640); } },
    cineEnd(k) { if (k === 'beach') K.cine('in', 5); },
    impact(s) { G.impact(s); for (const f of here()) { const d = hyp(f.x - s.x, f.z - s.z); if (d < 80) K.hitF(f, (1 - d / 80) * 80); } },
    tick(dt) {
      const B = K.B, q = SUN[B.ph]; if (q) W.skyMix('dusk', 'glow', q[0] + (q[1] - q[0]) * clamp(B.pt / q[2], 0, 1));
      guard(dt); hero(dt); sinking(dt); rafts(); for (const f of all()) if (f.ok && f.z > 3200) f.hide = f.dead = f.gone = 1;
    },
    ap: () => [2050 + Math.sin(K.B.t * .05) * 620, -470 + Math.cos(K.B.t * .07) * 260],
    marks() {
      if (K.B.ph > 3) return []; const { hero: d, wt } = my(), A = K.A;
      const o = Q.aimed(f => f.load && !f.ok).map(([f, k], i) => {
        const n = k > 1 ? `${f.no} 番　ねらわれている` : f.n; return { x: f.x, z: f.z, y: 36, n, t: f.n, c: k > 1 ? '#ff8d7a' : '#ffc14d', v: clamp(f.hp / f.max, 0, 1), ar: !i && k > 1 ? 1 : 0 };
      });
      if (d && d.hit < 4) { const q = (FLY - d.t) * 215; o.push({ x: d.x + Math.cos(d.a) * q, z: d.z + Math.sin(d.a) * q, y: 16, n: '誘導弾 4', t: '誘導弾 4', c: '#ff5140', br: 1 }); }
      if (wt != null && wt < 80) o.push({ x: A.x, z: A.z, y: 44, n: 'シリウス　総員離艦', t: 'シリウス', c: '#ffb45c', ar: wt < 16 ? 1 : 0 }); return o;
    },
    // 最初に沈むのは 7 番。無線の番号に合わせる
    hitF(f) { if (f.load && f.no !== 7 && !no(7).sunk && f.hp < 70) f.hp = 70; if (f.load && f.hp > 0) UI.portHit(); },
    lostF(f) {
      if (!f.load) return; f.sunk = 1; if (K.B.over) return; UI.mark(`${f.n}　沈没`, 1); const n = lost(); if (n >= 3) K.fail('輸送船を 3 隻沈められた'); else now('lost.' + (n - 1));
    },
    loss: () => ['沈んだ輸送船', lost(), 3],
    PH: {
      1: {
        goal: line,
        enter() {
          Snd.music('strait'); K.cine(UI.brisk ? 'in' : 'beach', UI.brisk ? 5 : 7); K.put(K.A, { x: 2100, z: 215, h: 0, v: 8 });
          Q.seq([
            [4, () => {
              const w = wave([['okoze', -350], ['okoze', 500, 120], ['haze', -700, 160], ['haze', 100, 260], ['ida', 850, 260], ['haze', 1000, 120], ['ida', -200, 330]]);
              t.run('go', { tb: K.tb(w[0].x, w[0].z), n: 5 }, 1);
            }],
            [20, unload], [38, unload], [40, () => Q.wing(3, 2900, -1900, prey() || no(7))], [52, () => wave([['haze', -500], ['ida', 0, 100], ['haze', 600]], 300)],
            [56, unload], [68, () => K.vampire(6, -.9, 3000, { at: no(7), sp: .5 })], [76, unload]
          ]);
        },
        step() { const B = K.B; if (B.done || B.cine || my().n < 4 || (Q.ships() > 2 && B.pt < 96)) return; B.done = 1; Q.at(4, () => K.go(2)); }
      },
      2: {
        goal: line,
        enter(re) {
          const B = K.B; B.co = Math.max(B.co || 0, 2); B.stk = 1; Snd.music('fight', 1.5); if (re) { K.cine('in', 4); K.put(K.A, { x: 2100, z: 215, h: 0, v: 8 }); }
          Q.seq([
            [2, () => { wave([['hata', -350, 0, { hp: 2300 }], ['hata', 550, -100, { hp: 2300 }]]); now('two'); }], [10, () => wave([['haze', -800], ['ida', 900, 60]])], [20, unload],
            [22, () => K.vampire(6, -1.2, 3000, { at: no(8), sp: .6 })], [30, () => wave([['haze', 0], ['haze', 1000]])]
          ]);
        },
        // 巡洋艦が残っているうちに、4 発が来る。特殊攻撃の途中では始めない
        step() { const B = K.B; if (!my().hero && ((B.pt > 26 && tank().length < 2) || B.pt > 38) && ((!B.SP && !B.ST && !B.ins) || B.pt > 80)) fate(); }
      },
      3: {
        goal: line,
        enter(re) {
          const B = K.B, m = my(), A = K.A; B.co = Math.max(B.co || 0, 2); B.stk = 1; Snd.music('last', 1.5);
          if (re) { K.cine('in', 4); K.put(A, { x: 2500, z: 330, h: .5, v: 0 }); A.out = 1; m.hero = { hit: 4 }; m.wt = 20; m.wl = W.lamp(2500, 26, 330, 230, [3.6, 1.5, .42]); }
          Q.seq([
            [.3, rescue], [3, () => { if (!tank().length) wave([['hata', 200, 0, { hp: 1900 }]]); wave([['okoze', -500, 100], ['haze', 700, 200], ['haze', -900, 250]]); }], [9, () => now('last')],
            [20, unload], [24, () => Q.wing(3, 3000, -1800, prey() || K.P)], [34, () => wave([['ida', -400], ['haze', 300, 90], ['ida', 900], ['haze', 1200, 140]])], [40, unload],
            [46, () => K.vampire(8, -1, 3000, { at: here()[0] || K.P, sp: .7 })], [52, () => wave([['haze', -700], ['ida', 200, 60], ['haze', 900]])], [62, unload]
          ]);
        },
        step() {
          const B = K.B; if (B.done || B.cine || here().length || B.pt < 50) return; B.done = B.fin = 1; Snd.music(null, 3); Q.at(5, () => K.go(4));
          K.ms = K.ms.filter(m => m.own); K.sh = K.sh.filter(s => s.own); K.rings = [];
          for (const e of K.E) if (e.k === 'a') { e.away = 99; e.ah = -.3; } else if (!e.dead) Object.assign(e, { tru: 1, act: null, g: [], goal: null, vm: 32, path: [[e.x + 4500, e.z - 1500]] });
        }
      },
      4: {
        goal: () => '',
        // シリウスが沈んだ海と、乗員を拾うベガを見ながら話す。最後の台詞で自分の艦を写す
        enter() {
          const B = K.B; B.tEnd ||= B.t; Q.still(9); UI.fade(1); K.after(1.4, () => {
            if (K.B !== B) return; UI.fade(0); for (const e of K.E) e.gone = 1;
            const A = K.A, m = my(), v = Mob.S[0], l = t.say('end', { n: done() }); m.wt = Math.max(m.wt, 99);
            // 近くの輸送船は、もう離れたことにする
            for (const f of all()) if (hyp(f.x - A.x, f.z - A.z) < 1300) f.hide = f.dead = f.gone = 1;
            if (v) K.put(v, { x: A.x + 40, z: A.z - 150, h: A.h, v: 0 }); K.put(K.P, { x: A.x - 420, z: A.z - 520, h: .4, v: 5 });
            l[3].push(() => B.cine && Object.assign(B.cine, { o: K.P, a0: 2.4, d: 330, y: 16, t: 0 }));
            Q.calm(l, null, { c: ['18 時 40 分', '伊江島の沖'], o: { x: A.x, z: A.z - 60 }, a: 1.9, d: 340, y: 15 });
          });
        },
        step() { }
      }
    }
  };
});
