// 作戦 15「早期警戒機の墜落」：弱い救命無線を頼りに、嵐の夜の海でいかだを探す → 風上に艦を止め、敵の艇を防ぎながら 5 人を引き上げる
// 雨の降る、夜の嵐の空
W.SKY.gale ||= {
  ...W.SKY.night, sunC: [.06, .078, .115], zen: [.0052, .0078, .013], hor: [.017, .023, .032], haz: [.036, .042, .052], scat: [.006, .015, .019],
  fog: .00022, amp: 1.75, foam: 1.35, cov: .95, dark: .85, exp: 2.7, sat: .82, tint: [.96, 1, 1.05], rain: 1
};
// この後の作戦でも使う部品。cut：操作を止めずに、写す所だけを短く替える。画面を押すと自分の艦に戻る
Battle.KT.cut = (T, m, f) => { const B = Battle.B; if (S.spm !== 0 && !B.ins && !B.SP && !B.cine && !B.over) B.ins = { t: 0, T, m, f }; };
Story.add(15, (K, Q, t) => {
  const { W, T, fx, clamp, rnd } = K, hyp = Math.hypot;
  // HOIST 風上で 5 人を引き上げる秒、WIND 風が流れていく向き、FAR いかだまでの初めの距離
  const HOIST = 44, WIND = .43, FAR = 3600, DIR = ['東', '南東', '南', '南西', '西', '北西', '北', '北東'];
  const my = () => K.B.my, far = a => hyp(a.x - my().r.x, a.z - my().r.z), way = (a, b) => Math.atan2(b.z - a.z, b.x - a.x);
  // 声と救助の知らせは、ほかの無線に割り込んで流す
  const now = (k, v) => UI.first(t.say(k, v));
  const boats = () => K.E.filter(e => e.hunt && !e.dead && !e.gone);
  // 敵の艇がいかだに着くまでの秒
  const eta = () => Math.min(999, ...boats().filter(e => e.goal).map(e => Math.max(0, far(e) - 180) / e.vm));

  function raft(x, z) {
    const g = Q.put(new T.Group()); g.add(Q.mesh('raft', '#d8641e', .024));
    return { x, z, g, site: 1, l: W.lamp(x, 7, z, 70, [2.8, .9, .3]) };
  }
  // いかだは風に流され、乗員が明かりを振る
  function drift(dt) {
    const m = my(), r = m.r, B = K.B, f = m.on ? 0 : 1.2; r.x += Math.cos(WIND) * f * dt; r.z += Math.sin(WIND) * f * dt;
    if (K.inside(K.P, r.x, 1, r.z, 7)) { r.x += Math.cos(WIND) * 9 * dt; r.z += Math.sin(WIND) * 9 * dt; }
    const y = W.height(r.x, r.z); r.g.position.set(r.x, y - .4, r.z); r.g.rotation.set(Math.sin(B.t * 1.1) * .16, r.x, Math.sin(B.t * .9 + 2) * .16);
    const d = far(K.P); Object.assign(r.l, { x: r.x, z: r.z, y: y + 7, k: m.got ? 0 : .4 + .6 * Math.abs(Math.sin(B.t * 3.1)) });
    if (d < 1300 && !m.got) fx.dot(r.x + Math.sin(B.t * 5.6) * 3, y + 6 + Math.abs(Math.cos(B.t * 5.6)) * 1.6, r.z, [13, 11, 7], 6 + d * .006, .06);
  }
  // 落ちた早期警戒機。尾翼と円い覆いが海の上に出て、まわりの油が燃えている
  function plane(x, z) {
    const g = Q.put(new T.Group()), m = Giant.mesh('awacs', '#8b959b', 3); g.add(m);
    return { x, z, g, y: 0, l: W.lamp(x, 420, z, 210, [3.4, 1.4, .4]), down: 0 };
  }
  function fallen() { const w = my().w; w.down = 1; w.g.rotation.set(.42, 1.05, -.92); Object.assign(w.l, { x: w.x, z: w.z, y: 20 }); }
  function burn(dt) {
    const w = my().w; if (!w.down) return; w.g.position.set(w.x, 5 + W.height(w.x, w.z) * .7, w.z); w.l.k = .7 + .3 * Math.sin(K.B.t * 11) * Math.sin(K.B.t * 7.3);
    if (hyp(w.x - K.P.x, w.z - K.P.z) > 3200) return;
    if (Math.random() < dt * 22) { const a = rnd(6.28), q = rnd(8, 44); fx.burn(w.x + Math.cos(a) * q, 2, w.z + Math.sin(a) * q, rnd(.8, 1.7)); }
  }
  // 救命無線の電波。数秒に 1 回だけ届き、遠いほど方位がずれる
  function beacon(dt) {
    const m = my(), s = m.sig, d = far(K.P); s.t += dt; if ((m.bt -= dt) > 0) return;
    m.bt = clamp(d / 470, 2.6, 6); s.t = 0; s.a = way(K.P, m.r) + rnd(-1, 1) * clamp(d / FAR, .12, 1) * .46; Snd.play('echo', 1.15 - clamp(d / 3300, 0, .8));
  }
  // 乗員の声。近づくと変わり、離れると知らせる
  function voice(dt) {
    const m = my(), d = far(K.P); m.best = Math.min(m.best, d);
    for (const [i, D] of [[1, 2150], [2, 1450], [3, 800]]) if (m.vo < i && d < D) { m.vo = i; m.best = d; now('voice.' + i); return; }
    if (d > m.best + 330 && K.B.t - m.cold > 24) { m.cold = K.B.t; m.best = d; now('cold'); }
  }
  // 自艦の照明弾が開くと、乗員が見えた方角を答える。敵の艇も 1 隻、その光へ寄ってくる
  function answer(dt) {
    const m = my(); m.sh = Math.max(0, m.sh - dt);
    for (const s of K.st) if (s.own && s.l && !s.ans) {
      s.ans = 1; const e = boats().filter(e => e.goal && hyp(e.x - s.x, e.z - s.z) < 2300).sort((a, b) => far(b) - far(a))[0];
      if (e && boats().length > 1) { e.goal = null; e.vm = Math.max(e.vm, 33); }
      if (hyp(s.x - m.r.x, s.z - m.r.z) < 2500) Q.at(1.2, () => { m.sh = 11; now('flare', { sd: DIR[(Math.round(way(m.r, s) / .7854) + 8) % 8] }); });
    }
  }
  // いかだを探す敵の艇。c（ふつうはいかだ）から D 離れた所に出て、T 秒でいかだに着く。own が 1 の艇は自艦へ向かう
  function hunters(l, a, D, T, own = 0, c = my().r) {
    const r = my().r, n = (l.length - 1) / 2;
    const at = (id, i) => { const b = a + (i - n) * .34, q = D + i * 120; return [id, c.x + Math.cos(b) * q, c.z + Math.sin(b) * q, { hp: id === 'ida' ? 230 : 180 }]; };
    const w = Q.wave(l.map(at), { g: () => own ? null : r });
    for (const e of w) {
      e.hunt = 1; e.rd = 60; e.act = shoot; e.h = way(e, own ? K.P : r); for (const i of e.g) i.edmg *= 2.4;
      if (!own) { e.vm = (far(e) - 180) / T; e.v = e.vm; }
    }
    return w;
  }
  // 撃つ相手は、いつも自艦
  const shoot = (e, dt) => { const g = e.goal; e.goal = null; Q.atk(e, dt); e.goal = g; };
  // 探照灯。いかだに近い艇は、そのまわりを照らす
  function beams(dt) {
    for (const e of K.E) if (e.hunt) {
      if (e.dead || e.gone) { if (e.lt) { W.lampOff(e.lt); e.lt = null; } continue; }
      // 自艦へ向かう艇は自艦を、いかだに近い艇はいかだのまわりを照らす
      e.bt = (e.bt ?? rnd(6)) + dt; const d = far(e), D = clamp(d, 240, 430), g = !e.goal ? K.P : d < 700 ? my().r : null;
      const a = g ? way(e, g) + Math.sin(e.bt * 1.6) * .2 : e.h + Math.sin(e.bt * .8) * .7;
      const x = e.x + Math.cos(a) * D, z = e.z + Math.sin(a) * D, [lx, ly, lz] = K.loc(e, 3, 12, 0);
      e.lt ||= W.lamp(x, 24, z, 105, [1.5, 1.6, 1.5]); Object.assign(e.lt, { x, z });
      for (const [q, w, k] of [[1, 20, .007], [.55, 10, .016], [.2, 5, .04]]) W.line(lx + (x - lx) * q, ly + (2 - ly) * q, lz + (z - lz) * q, lx, ly, lz, w, k, k, k * .94);
      fx.dot(lx, ly, lz, [9, 9, 8], 7, .05);
    }
  }
  // 敵の艇がいかだに取り付くと、5 秒で捕まる
  function grab(dt) {
    const m = my(), n = boats().filter(e => far(e) < 210).length; m.cap = clamp(m.cap + (n ? dt / 5 : -dt / 5), 0, 1);
    if (m.cap >= 1) { K.fail('搭乗員が敵に捕らえられた'); return; }
    if (!m.race && eta() < 26) { m.race = 1; now('race'); }
  }
  // 引き上げ。艦が風上にいると、波が低くて早い
  function hoist(dt) {
    const m = my(), P = K.P, r = m.r, R = P.L * .5 + 75;
    m.lee = (P.x - r.x) * Math.cos(WIND) + (P.z - r.z) * Math.sin(WIND) < 0; m.near = far(P) < R; m.on = m.near && P.v < 13;
    for (let i = 0; i < 30; i++) {
      const a = i / 30 * 6.283, b = a + .13, k = Math.cos(a - WIND) < 0 ? [.25, .95, .55] : [.9, .62, .2], q = m.on ? .42 : .3;
      const x0 = r.x + Math.cos(a) * R, z0 = r.z + Math.sin(a) * R, x1 = r.x + Math.cos(b) * R, z1 = r.z + Math.sin(b) * R;
      W.line(x0, W.height(x0, z0) + 1.6, z0, x1, W.height(x1, z1) + 1.6, z1, 1.7, k[0] * q, k[1] * q, k[2] * q);
    }
    if (!m.on) return; m.up = Math.min(1, m.up + dt / (m.lee ? HOIST : HOIST * 1.7));
    if (Math.random() < dt * 14) { const u = Math.random(); fx.wash(P.x + (r.x - P.x) * u, P.z + (r.z - P.z) * u); }
    const n = [.2, .6, 1].filter(q => m.up >= q).length; if (n <= m.n) return;
    if (n < 2) aside();
    m.n = n; now('up.' + (n - 1)); UI.mark(`${[1, 3, 5][n - 1]} 名　収容`, 1); Snd.play('ok'); K.B.score += 400;
  }

  // 1 人目が上がる時、いかだの風下から、艦の横腹を見上げる
  function aside() {
    const r = my().r, C = Math.cos(WIND), Z = Math.sin(WIND), s = Math.sin(way(r, K.P) - WIND) > 0 ? 1 : -1;
    Q.cut(3, 1.1, (q, l, u) => {
      const D = 64 - u * 8, x = r.x + C * D * .8 + Z * s * D * .6, z = r.z + Z * D * .8 - C * s * D * .6; q.set(x, 8 + W.height(x, z), z);
      l.set(r.x + (K.P.x - r.x) * .35, 9, r.z + (K.P.z - r.z) * .35);
    });
  }

  return {
    sky: 'gale', night: 1, cpMax: 2, lone: 1,
    gl: { 1: ['救命いかだを捜索', '照明弾を上げると、搭乗員が方角を知らせてくる'], 2: ['救命いかだの近くで停止', '緑の線の側が風上。波が低く、収容が早く終わる'] },
    open(ph) {
      const P = K.P, a = rnd(-.5, .5), b = a + (a > 0 ? -.34 : .34), x = Math.cos(a) * FAR, z = Math.sin(a) * FAR;
      K.B.my = { r: raft(x, z), w: plane(Math.cos(b) * 1500, Math.sin(b) * 1500), sig: { a, t: 99 }, bt: .5, sh: 0, vo: 0, best: 9e9, cold: -99, up: 0, n: 0, cap: 0, more: 0, go: 0 };
      W.islands([]); Object.assign(P, { x: 0, z: 0, h: 0, v: 24 }); if (ph > 1) { Object.assign(P, { x: x - 900, z: z - 60 }); fallen(); }
    },
    CINE: {
      // 燃える早期警戒機が、雲の中から海へ落ちる。5 人の落下傘が残る
      fall(u, C) {
        const w = my().w, q = Math.min(1, u / .7), x = w.x - 270 * (1 - q), y = 7 + 225 * Math.pow(1 - q, 1.2), z = w.z - 110 * (1 - q), g = w.g;
        if (!w.down) {
          g.position.set(x, y, z); g.rotation.set(.5 + q * 1.9, .3, -.22 - q * .7); Object.assign(w.l, { x, y: y + 12, z });
          for (let i = 0; i < 2; i++) fx.burn(x - rnd(20), y + rnd(8), z - rnd(8), rnd(.7, 1.4));
          fx.dot(x + 2, y + 3, z + 9, [16, 7, 2], 20, .06);
          if (q >= 1) { fallen(); fx.column(w.x, w.z, 1); fx.boom(w.x, 10, w.z, 2.6); Snd.play('blast', 1); Snd.play('column', 1); W.bolt(); }
        }
        for (let i = 0; i < 5; i++) {
          const y = 190 + (i * 37 % 60) - C.t * 9; W.prop('chute', w.x - 290 + i * 52 + C.t * 6, y, w.z - 150 + (i * 53 % 80), 1, Math.sin(C.t * 1.3 + i) * .1, 0, 2.5);
        }
        const k = K.sm(.6, .95, u), h = 9 + W.height(w.x + 150, w.z + 120);
        Q.eye(w.x + 150, h, w.z + 120, K.mix(x, w.x - 90, k), K.mix(y, 46, k), K.mix(z, w.z - 50, k));
      }
    },
    cineEnd(k) { if (k === 'fall') { fallen(); K.cine('in', 5.4); } else if (k === 'in' && K.B.ph === 1) search(); },
    tick(dt) { drift(dt); burn(dt); beams(dt); },
    ap() {
      const m = my(), P = K.P, r = m.r; if (K.B.ph === 1) { const a = m.sh > 0 ? way(P, r) : m.sig.a; return [P.x + Math.cos(a) * 1500, P.z + Math.sin(a) * 1500]; }
      const x = r.x - Math.cos(WIND) * 62, z = r.z - Math.sin(WIND) * 62, d = hyp(x - P.x, z - P.z); return [x, z, { thr: d < 85 ? 0 : d < 400 ? .3 : 1 }];
    },
    marks() {
      const m = my(), P = K.P, s = m.sig, r = m.r, o = []; if (!m.go) return o;
      if (K.B.ph > 1) return K.B.ph > 2 ? o : [{ x: r.x, z: r.z, y: 15, n: 'いかだ', t: 'いかだ', c: m.cap > 0 ? '#ff8d7a' : '#ffd27d', v: m.up, br: far(P) > 260 ? 1 : 0 }];
      const at = (a, y, n, c, k) => o.push({ x: P.x + Math.cos(a) * 1500, z: P.z + Math.sin(a) * 1500, y, n, t: n, c, a: k, br: 1 });
      if (s.t < 3) at(s.a, 60, '救命無線', '#8fe8ff', 1 - s.t / 3 * .75);
      if (m.sh > 0) at(way(P, r), 34, '搭乗員の方角', '#ffd27d', Math.min(1, m.sh));
      return o;
    },
    bar() {
      const m = my(); if (!m.go) return null; if (m.cap > 0) return [m.cap, '', 0]; if (K.B.ph > 1) return [m.up, m.on ? m.lee ? '　風上' : '　風下' : '', m.on && m.lee];
      const k = clamp(1 - far(K.P) / 3250, .03, 1); return [k, `　信号強度 ${Math.round(k * 100)}`, k > .6];
    },
    PH: {
      1: {
        goal: () => !my().go ? '' : eta() < 999 ? `救命いかだを捜索　敵の到着まで ${Math.ceil(eta())} 秒` : '救命いかだを捜索',
        enter() { Q.solo(); Snd.music('dark'); if (UI.brisk) { fallen(); K.cine('in', 5); } else K.cine('fall', 7.8); },
        step(dt) {
          const B = K.B, m = my(); if (B.done || !m.go || B.cine) return; beacon(dt); voice(dt); answer(dt); grab(dt); if (B.over) return;
          // 燃えている機体の陰に、2 隻が隠れている
          if (!m.amb && (hyp(K.P.x - m.w.x, K.P.z - m.w.z) < 900 || B.pt > 46)) {
            m.amb = 1; const a = way(K.P, m.w); hunters(['haze', 'haze'], a, 620, 0, 1, m.w); W.bolt(); t.run('foe', { n: boats().length });
          }
          // 沈めても、しばらくすると次の艇が来る
          if (boats().length < 2 && m.more < 3 && (m.mt = (m.mt || 0) + dt) > 8) {
            m.mt = 0; m.more++; hunters(['haze', 'haze'], way(m.r, K.P) + 1.7 * (m.more % 2 ? 1 : -1), 2900, 62); t.run('foe', { n: boats().length });
          }
          const d = far(K.P); if (d < 430 || (d < 1150 && K.lit(m.r.x, m.r.z) > .2)) { B.done = 1; W.bolt(); K.go(2); }
        }
      },
      2: {
        goal() {
          const m = my(); if (m.cap > 0) return `敵哨戒艇を排除　搭乗員が捕らえられるまで ${Math.max(1, Math.ceil((1 - m.cap) * 5))} 秒`;
          return `${m.on ? '停止したまま収容' : '救命いかだの近くで停止'}　${[0, 1, 3, 5][m.n]}／5 名`;
        },
        enter(re) {
          const B = K.B, m = my(), P = K.P; m.go = 1; B.co = Math.max(B.co || 0, 2); if (re) { Q.solo(); K.cine('in', 4); }
          Snd.music('fight', 1.5); now('see', { brg: K.brg(m.r.x, m.r.z) });
          // 敵は 1 組ずつ、別の向きから来る。自艦へ来る組と、いかだへ行く組がある
          const a = way(m.r, P), s = re ? 3 : 0, come = (...q) => () => hunters(...q);
          Q.seq([
            [5 + s, () => UI.tip('緑の線の側へ回り、9 ノット以下に減速')],
            [8 + s, () => { hunters(['haze', 'haze', 'haze'], a + 2.2, 2400, 40, 1); t.run('out'); }],
            [22 + s, come(['ida', 'haze'], a - 1.7, 2400, 36)], [31 + s, () => K.vampire(7, a + 2.9, 3100, { just: 1, sp: .5, gap: .5 })],
            [38 + s, come(['ida', 'ida'], a + 1.4, 2300, 30, 1)], [46 + s, () => W.bolt()], [48 + s, come(['haze', 'haze', 'ida'], a + 3, 2400, 34)],
            [60 + s, () => K.vampire(9, a - 1, 3100, { just: 1, sp: .7, gap: .45 })], [70 + s, come(['haze', 'ida', 'haze'], a + 2, 2400, 32)],
            [90 + s, come(['haze', 'haze', 'haze'], a - 2, 2400, 32)]
          ]);
        },
        step(dt) {
          const B = K.B, m = my(); if (B.done || B.cine) return; hoist(dt); grab(dt); if (B.over || m.up < 1) return;
          B.done = B.fin = 1; m.cap = 0; K.ms = K.ms.filter(m => m.own); Snd.music(null, 3); Q.at(5.5, () => K.go(3));
          for (const e of boats()) Object.assign(e, { tru: 1, act: null, g: [], goal: null, vm: 36, path: [[e.x + (e.x - m.r.x) * 3, e.z + (e.z - m.r.z) * 3 + 900]] });
        }
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B; B.tEnd ||= B.t; UI.fade(1);
          K.after(1.4, () => {
            if (K.B !== B) return; UI.fade(0); Snd.music('done', 2); K.sh = []; K.ms = []; K.tp = []; K.rings = []; for (const e of K.E) e.gone = 1;
            my().r.g.visible = false; my().got = 1; K.put(K.P, { v: 9 });
            // 救助された管制員が話し始めたら、絵を替える
            const l = t.say('end'); l[1].push(() => UI.stage('her'));
            Q.scene('crew', l, () => K.win(0), { a: K.P.h, solo: 1, t: 2.8 }); UI.card('2120', '種子島東方');
          });
        },
        step() { }
      }
    }
  };
  // 演出が終わって、捜索が始まる
  function search() {
    const m = my(), P = K.P, a = m.sig.a + rnd(-.3, .3); m.go = 1; m.best = far(P);
    t.run('go', { tb: K.tb(P.x + Math.cos(a) * 1e3, P.z + Math.sin(a) * 1e3) }); hunters(['haze', 'ida', 'haze'], Math.PI / 2 + rnd(-.25, .25), 3350, 112 * DF().rt);
    Q.seq([[13, () => now('voice.0')], [22, () => t.run('foe', { n: boats().length })], [29, () => UI.tip('「照明弾」を上げると、搭乗員が方角を知らせてくる')]]);
  }
});
