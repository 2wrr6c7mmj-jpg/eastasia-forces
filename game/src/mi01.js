// 作戦 1「開戦」：夜明け前の艦橋 → 総員戦闘配置 → 右舷後部に 1 発 → 前方の敵へ向かい、操作を 1 つずつ覚えて、あきさめと組んで沈める
// 敵は、いつも自艦の前方に出す（進む向きと見る向きをそろえる）。艦長の命令が、そのまま次にする操作の説明になる
Story.add(1, (K, Q, t) => {
  const { W, wrap } = K, my = () => K.B.my, up = e => !!e && !e.dead && !e.gone && !e.tru, MARK = [900, -2300], AK = 260; // MARK：初めに向かう所、AK：何もしない時に「あきさめ」がもつ秒
  // 自艦の前方 d、右へ w の所
  const fwd = (d, w) => { const P = K.P, c = Math.cos(P.h), s = Math.sin(P.h); return [P.x + c * d - s * w, P.z + s * d + c * w]; };
  // 使うボタンを光らせ、その操作が済むまで説明を出し続ける
  const teach = (k, s) => { const m = my(); m.tip = S.tut2 ? '' : s; m.tt = 0; UI.teach(S.tut2 ? '' : k); };
  const away = e => { K.SY.cloud(e, 5); Object.assign(e, { tru: 1, act: null, g: [], goal: null, vm: 33, stay: 0, path: [fwd(9000, 2600)] }); };
  // 敵の艦。段が進むまで誘導弾を撃たない
  const boat = (d, w, to) => { const [x, z] = fwd(d, w), hp = 100 * DF().hp; return K.foe('haze', x, z, { id: 'haze', nom: 1, h: K.P.h - Math.PI / 2, v: 30, vm: 33, hp, max: hp, R: 950, stay: 1, path: [[...fwd(d - 250, to), 220]], act(e, dt) { if (e.path && e.pi) e.path = null; if (my().st > 3) Q.atk(e, dt); } }); };
  const frig = (d, w, k = 1) => { const [x, z] = fwd(d, w), hp = 700 * DF().hp, e = K.foe('okoze', x, z, { id: 'okoze', nom: 1, h: K.P.h - Math.PI / 2, v: 18, vm: 21, hp: hp * k, max: hp, keep: hp * .4, R: 1350, act(e, dt) { if (my().st > 4) Q.atk(e, dt); } }); e.g = e.g.slice(0, 1); return e; };
  const ddg = (d, w) => { const [x, z] = fwd(d, w), hp = 760 * DF().hp, e = K.foe('hound', x, z, { id: 'hound', n: '連邦駆逐艦', nom: 1, tru: 1, h: K.P.h - Math.PI / 2, v: 20, vm: 24, hp, max: hp, keep: hp * .3, R: 1700, act(e, dt) { if (my().st < 5) return; Q.atk(e, dt); if (e.hp <= e.keep + 1) { away(e); t.run('away'); } } }); my().guns = e.g.slice(0, 1); e.g = []; return e; };
  const left = () => [...my().bt, my().fr, my().dd].filter(up).length;

  function fight() {
    const P = K.P, B = K.B; P.s.root.visible = true; UI.fade(0); B.cine = null; B.t = B.pt = 0; my().go = 1; K.put(P, { x: 0, z: 0, h: -Math.PI / 2, v: 15 }); P.hp = P.max * .8;
    K.SY.casualty(P.max * .05, 0, -P.L * .28, 'sh'); Snd.music('strait'); K.cine('in', 4.4); UI.goal('敵へ向かう', '「あきさめ」と敵の間に入る'); t.run('go'); helm();
  }
  // ───────── 段：1 舵と速力、2 主砲、3 対艦誘導弾、4 対空誘導弾、5 TOT
  function helm() { my().st = 1; my().t = 0; teach('stk', '左スティックを右に倒すと面舵、上に倒すと増速。艦首を敵へ向ける'); }
  function gun() { const m = my(); m.st = 2; m.t = 0; m.bt = [boat(1900, 700, -1000), boat(2150, 1050, -500)]; K.B.lock = m.bt[0]; K.cam.off = 0; t.run('gun'); teach('fG', '照準が敵に合ったら「主砲」を押し続ける'); }
  function ssm() { const m = my(); m.st = 3; m.t = 0; m.fr = frig(2300, 300); if (!m.bt.some(up)) { K.B.lock = m.fr; K.cam.off = 0; } t.run('ssm', { tb: K.tb(m.fr.x, m.fr.z) }); teach('fM', '「対艦誘導弾」を押すと、選択中の目標へ発射する'); }
  function sam() { const m = my(); m.st = 4; m.t = 0; m.n = 0; m.dd ||= ddg(3300, 500); K.P.mcd = 0; salvo(3); teach('fM', '敵の誘導弾が接近すると、「対艦誘導弾」が「対空誘導弾」に替わる。押すと迎撃する'); }
  function salvo(n) { const m = my(); m.n++; m.ts = m.t; Q.salvo(m.dd, n, K.P); if (m.n < 2) t.run('asm', { n, tb: K.tb(m.dd.x, m.dd.z), sam: K.SAM() }); else t.run('dd'); }

  return {
    sky: 'first', cpMax: 3, need: ['L-JP-cls-akizuki'], lone: 1, gauge: '「あきさめ」',
    gl: { 2: ['フリゲートを攻撃', '「あきさめ」を射撃している敵'], 3: ['「あきさめ」と協同して撃破', 'フリゲートと駆逐艦'] },
    open(ph) {
      const P = K.P, B = K.B; B.my = { go: ph > 1, st: 0, t: 0, bt: [], fr: null, dd: null, tip: '', tt: 0 }; K.M.quiet = 1; W.U.uAmp.value = .55; W.skyMix('first', 'dawn', ph > 1 ? .5 : .12);
      Object.assign(P, { x: 0, z: 0, h: -Math.PI / 2, v: ph > 1 ? 34 : 17 }); my().w = Q.wreck('L-JP-cls-akizuki', -640, -2900, { n: '護衛艦よづき', h: .7 });
    },
    tick(dt) {
      const B = K.B, m = my(); if (B.ph < 4) W.skyMix('first', 'dawn', B.ph === 1 ? .12 + Math.min(1, B.t / 110) * .38 * (m.go ? 1 : 0) : .5 + Math.min(1, B.pt / 90) * .35); if (!m.go || B.cine || B.over || B.ph > 3) return; m.t += dt;
      // 「あきさめ」は、敵を沈めるほど長くもつ。戦列に戻った後は減らない
      if (m.st > 1 && B.ph < 3 && left()) { B.gauge = Math.max(0, B.gauge - 100 / AK * dt * DF().dm); if (B.gauge <= 0) return K.fail('「あきさめ」が沈没'); }
      if (m.tip && (m.tt -= dt) <= 0) { m.tt = 7; UI.tip(m.tip); }
      if (m.st === 1 && !K.I.drag) K.cam.yaw += wrap(Math.atan2(MARK[1] - K.P.z, MARK[0] - K.P.x) - K.cam.yaw) * (1 - Math.exp(-dt * .9));
    },
    close() { UI.teach(''); },
    marks: () => my().go && my().st === 1 ? [{ x: MARK[0], z: MARK[1], y: 26, n: '敵艦', br: 1 }] : [],
    ap: () => my().go && my().st === 1 ? MARK : null,
    // 初めの 2 つの局面では、船体がもたなくなっても、1 回だけは浸水を止めて走り続ける
    sunk(P) { if (K.B.ph > 2 || my().sv) return false; my().sv = 1; P.hp = P.max * .25; t.run('save'); return true; },
    PH: {
      1: {
        goal: () => !my().go ? '' : my().st === 1 ? '右 20 度に転舵、最大戦速' : `ミサイル艇を撃沈　残り ${my().bt.filter(up).length}`,
        enter() {
          Object.assign(K.A, { hold: 1 }); K.put(K.A, { x: -760, z: 420, h: -Math.PI / 2, v: 7 }); if (S.seen1 && UI.brisk) return fight();
          const sun = W.U.uSun.value, l = t.say('open'), i = l.findIndex(q => q[0] === '艦内放送'); if (l[i]) l[i][2] = () => Snd.music('strait'); Snd.music(null, .4);
          Q.scene(l, () => { S.seen1 = 1; save(); Q.struck(t.say('dark'), fight); }, { a: Math.atan2(sun.z, sun.x) - .12, solo: 1, t: 1.2 });
        },
        step() {
          const m = my(), P = K.P; if (!m.go || K.B.cine) return;
          if (m.st === 1) { const a = Math.abs(wrap(Math.atan2(MARK[1] - P.z, MARK[0] - P.x) - P.h)); if (m.t > 3 && a < .18 && P.v > 33 || m.t > 22) gun(); }
          else if (m.st === 2 && (!m.bt.some(up) || m.t > 48)) { if (!m.bt.some(up)) t.run('gunok'); K.go(2); }
        }
      },
      2: {
        goal: () => my().st < 4 ? 'フリゲートを対艦誘導弾で攻撃' : `対艦誘導弾を迎撃${K.inbound().length ? `　残り ${K.inbound().length}` : ''}`,
        enter(re) { if (re) { Object.assign(K.A, { hold: 1 }); K.put(K.A, { x: -760, z: 700, h: -Math.PI / 2, v: 7 }); K.B.gauge = 70; Snd.music('fight', 1); } else Snd.music('fight', 2); Q.at(re ? .5 : 2.2, ssm); },
        step() {
          const m = my(), B = K.B; if (B.cine) return; if (m.st === 4 && m.t < 12) K.P.dm.vls = 0; // 教える段で、撃てなくならないように
          if (m.st === 3 && m.fr && (m.fr.hp < m.fr.max * .92 || !up(m.fr)) && m.t > 5 || m.st === 3 && m.t > 28) sam();
          else if (m.st === 4) { if (m.n === 1 && m.t > 15) { salvo(4); Q.at(7, () => t.run('stop')); } else if (m.n > 1 && m.t - m.ts > 6 && !K.inbound().length || m.t > 60) K.go(3); }
        }
      },
      3: {
        goal: () => `前方の敵を撃破　残り ${left()}`,
        enter(re) {
          const m = my(), B = K.B; B.co = Math.max(B.co || 0, 1); m.st = 5; m.t = 0; if (re) Snd.music('fight', 1); if (!up(m.fr)) m.fr = frig(2100, -350, .6); m.fr.keep = 0; m.dd ||= ddg(2700, 450); Object.assign(m.dd, { tru: 0, vm: 26, g: m.guns, ac: 9 });
          Object.assign(K.A, { hold: 0 }); { const [x, z] = fwd(-220, -620); K.put(K.A, { x, z, h: K.P.h, v: 26 }); } B.lock = m.fr; K.cam.off = 0;
          // 艦長が許可を言い始める時に、TOT を使えるようにする。先に押すと、撃った後に「目標は艦橋から指示しろ」と言う事になる
          const on = () => { if (!K.M.quiet) return; K.M.quiet = 0; Snd.play('ok'); teach('fS', '「TOT」を押すと、「あきさめ」と弾着を一致させて攻撃する'); Q.at(29, () => teach('', '')); };
          UI.first(t.say('sirius').map((l, i, a) => [...l, i === a.length - 1 ? on : null])); Q.at(14, on);
        },
        step() { const B = K.B, m = my(); if (B.done || B.pt < 6 || B.ST || left()) return; B.done = B.fin = 1; m.tip = ''; UI.teach(''); K.ms = K.ms.filter(q => q.own); S.tut2 = 1; save(); Snd.music(null, 3); Q.at(6, () => K.go(4)); }
      },
      4: {
        goal: () => '',
        enter() {
          const B = K.B; B.tEnd ||= B.t; UI.fade(1);
          K.after(1.1, () => {
            if (K.B !== B) return; W.skyMix('first', 'dawn', 1); UI.fade(0); Snd.music('morning', 2); K.put(K.P, { v: 9 }); K.sh = []; K.ms = []; K.rings = [];
            const sun = W.U.uSun.value; Q.scene(t.say('end'), () => K.win(0), { a: Math.atan2(sun.z, sun.x) - .1, solo: 1, t: 1.8 }); UI.card('0640', '沖縄東方');
          });
        },
        step() { }
      }
    }
  };
});
