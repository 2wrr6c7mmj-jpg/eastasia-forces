// 第 4 章：作戦 19「シリウス乗員の救助」、20「哨戒線の突破」、21「大東島の巨砲」、22「機雷原の突破」、23「ハウンド隊との再戦」、24「空中空母ジズ」
Op(19, (K, Q) => {
  const { L, H, O, X, W, say, lines, after, rnd, brg, tb } = K, FR = '243.0', RF = [[700, -260, 22], [1050, 480, 19], [1500, -700, 24], [1850, 60, 18], [1350, 1050, 21]], FAR = [[3100, -900, 25], [3350, -250, 20], [3000, 650, 13, { last: 1 }]], ALL = 162;
  return {
    n: 'シリウス乗員の救助', night: 1, at: [.585, .145], way: [[.50, .20], [.54, .17], [.585, .145]], kt: 24, lb: [0, -30], date: '11 月 17 日　22 時 50 分', no: '番号なし', sky: 'night', memo: ['162 名', .645, .165],
    brf: [
      { t: 'シリウスの乗員を捜しに戻ると聞いた。敵の哨戒区域の中なので、司令部から正式な命令は出せない。ただ、止めるつもりもない。', at: [.585, .15], d: [['x', [[.60, .145]]]] },
      { t: '乗員は 162 名。いかだに移れていれば、朝までは体力がもつと見ている。夜のうちに拾ってもらいたい。', at: [.59, .15], d: [['ring', [.60, .145], .03]] },
      { t: '周りに敵の哨戒艇が残っている。照明弾を使っていかだを探し、見つけたら艦を止めて収容してくれ。', at: [.57, .16], d: [['way']] }],
    ob: [['任務', 'シリウスの乗員 162 名を探して拾う'], ['失敗', '80 名を超える死者が出る、または自艦の沈没'], ['味方', 'なし']], gl: { 1: ['シリウスの乗員を探して拾う', '「照明弾」で照らして探す。そばで 9 ノット以下に落とすと拾える'] },
    open() { Object.assign(K.P, { x: -300, z: 0, h: 0 }); W.U.uAmp.value = .5; Q.rafts(RF.map(r => [...r])); K.B.far = 0; }, tick(dt) { Q.stepRafts(dt); for (const r of K.B.rf || []) if (!r.seen && (K.lit(r.x, r.z) > .25 || r.d < 420)) { r.seen = 1; if (!r.ok) K.chat('lit', 5, '見張り', ['いかだ、見えました！', 'いました！　あそこ、灯が点滅しています！', '人影が見えます。いかだです！']); } }, marks: () => Q.raftMarks(1), rows: () => [['シリウスの乗員', `${K.B.saved} / ${ALL} 名`]],
    saved(r) { const B = K.B; B.sn = (B.sn || 0) + 1; if (r.last) return lines([['見張り', 'このいかだに、シリウスの艦長が乗っています！'], [H, '助かった。俺は後でいいから、若いのを先に上げてくれ。']]); lines([['衛生員', [`${r.n} 名、収容。毛布が足りません。寝台も空けてください。`, `${r.n} 名、収容。シリウスの機関員です。`, `${r.n} 名、収容。シリウスの艦長は、最後まで艦に残っていたそうです。`][B.sn % 3]], ...(B.sn === 2 ? [[L, `ここまでで ${B.saved} 名です。次のいかだを探します。`]] : [])]); },
    ap() { return null; },
    PH: {
      1: {
        goal: () => `シリウスの乗員を拾う　${K.B.saved || 0} / ${ALL} 名`,
        enter() {
          Q.solo(); Snd.music('dark', 2); K.cine('in', 6.4); const far = () => { if (K.B.far) return; K.B.far = 1; const l = K.B.rf, s = K.B.saved, a = K.B.all; Q.rafts(FAR.map(r => [...r])); for (const r of K.B.rf) r.seen = 1; K.B.rf = l.concat(K.B.rf); K.B.saved = s; lines([[FR, 'この海域の連合の艦へ。北緯 27 度 40 分、東経 129 度 54 分。いかだが 3 つ、東へ流されています。'], [O, '発信者、所属と名前を知らせてください。'], S.mc === 1 ? [FR, '名前は言えません。この前、部下を拾う間、撃たずに待ってもらいました。そのお礼です。'] : [FR, '名前は言えません。昔、連合の艦長に海から助けてもらいました。そのお礼です。'], [L, 'この声、ハウンド 1 だと思います。'], [O, '日誌には「発信者不明」と書いてください。いかだの位置へ向かいます。']]); };
          Q.seq([[1.4, [[L, '哨戒艇が 2 隻、東側にいます。こちらには、まだ気付いていません。'], [O, '照明弾を上げれば気付かれるが、暗いままではいかだを見つけられない。照明弾、使用を許可する。見張りはいかだを探せ。']]], [11, () => UI.tip('「照明弾」で照らすと、いかだが見つかる')], [32, () => { Q.wave([['haze', 1900, -700], ['haze', 2000, 400]], { x: K.P.x, z: K.P.z }); say('CIC', '哨戒艇 2、灯を消して本艦に向首。気付かれたようです。'); }], [S.mc === 1 ? 44 : 78, far], [92, () => { Q.wave([['okoze', 2100, -200], ['ida', 1900, 900]], { x: K.P.x, z: K.P.z }); Snd.music('strait', 2); say('CIC', `フリゲート 1、魚雷艇 1、${brg(K.P.x + 2000, K.P.z)}。`); }], [128, () => K.vampire(5, .5, 3200, { sp: .5, gap: .5, to: '本艦に向かってきます。' })], [160, () => Q.wave([['haze', 1900, -900], ['ida', 1900, 200]], { x: K.P.x, z: K.P.z })]]);
        },
        step(dt) {
          const B = K.B; if (B.cine) return; B.cold = (B.cold || 0) + dt; if (B.cold > 26) { B.cold = 0; const l = B.rf.filter(r => !r.ok && r.n > 3 && r.p < .2); if (l.length) { const r = l[Math.random() * l.length | 0]; r.n -= 2; B.lost = (B.lost || 0) + 2; if (B.lost === 4) say('衛生員', 'もう 5 時間以上、流されています。動けなくなった人も出ています。急いでください。'); } } if (B.lost > 80) return K.fail('シリウスの乗員の半分が助からなかった');
          if (B.far && !Q.raftsLeft() && !B.done) { if (!B.lv) { B.lv = 1; lines([[O, 'いかだは、まだ残っていますか。'], [L, `8 つとも収容しました。見える範囲には、もうありません。`]]); } B.wt = (B.wt || 0) + dt; if (!K.left() || B.wt > 40) { B.done = 1; Snd.music(null, 3); after(4, () => K.go(2)); } }
        }
      },
      2: {
        goal: () => '', enter() {
          const B = K.B, n = B.saved; B.tEnd = B.t; K.sh = []; K.ms = []; K.tp = []; K.rings = []; UI.fade(1); after(1.4, () => { if (K.B !== B) return; UI.fade(0); Snd.music('done', 2); K.put(K.P, { v: 12 }); Q.scene('him', [
            [H, '世話になるな、副長。うちの乗員は、何人拾えた。'], [O, '名簿と照らし合わせています。アルゴス 21、数は出ましたか。'], [L, `${n === ALL ? '162 名、全員です。名簿とも合いました。' : `${n} 名です。名簿と比べると、${ALL - n} 名がまだ見つかっていません。`}`, () => UI.stage('her')], ...(n < ALL ? [[H, `${ALL - n} 人か。……あとで名簿を貸してくれ。家族への手紙は、俺が書く。`, () => UI.stage('him')], [L, `分かりました。部屋に届けます。`, () => UI.stage('her')]] : [[H, '全員か。……よかった。すまん、ちょっと座らせてくれ。', () => UI.stage('him')]]),
            [H, '連邦が放送で、「ポラリス 6 を沈めた」と言ってるぞ。', () => UI.stage('two')], [O, '司令部は、しばらく訂正しないそうです。沈んだと思われている方が、動きやすいので。'], [H, 'そうか。俺もしばらく、この艦に置いてくれ。帰る艦がないんでな。', () => UI.stage('him')]], () => K.win(0), { solo: 1, a: 2.6, t: 2 }); });
        }
      }
    }
  };
});

Op(20, (K, Q) => {
  const { L, H, O, X, W, say, lines, after, rnd, clamp, wrap } = K, END = 4250, PT = [[1000, -420, 450, [[900, -900], [900, 520]]], [1500, 760, 500, [[1250, 760], [2050, 620]]], [2200, -500, 530, [[2150, -900], [2300, 100]]], [2950, 480, 545, [[2950, 800], [2900, -200]]], [3650, -640, 530, [[3300, -760], [4000, -500]]]];
  return {
    n: '哨戒線の突破', night: 1, at: [.705, .565], way: [[.62, .52], [.665, .545], [.705, .565]], kt: 9, lb: [0, 48], date: '11 月 23 日　01 時 30 分', no: '番号なし', sky: 'night', memo: ['灯火なし・電波なし', .765, .535, 1], quiet: 1, isl: [[1650, -1350, 700, 180], [3300, 1650, 800, 220]], kn: 1.35,
    brf: [
      { t: '敵の計画書では、昨日が最後の 40 日目だった。敵はまだ、ポラリスが沈んだと思っている。それを利用したいので、この作戦に番号は付けない。', at: [.62, .52], d: [['ring', [.62, .52], .02]] },
      { t: '敵の補給線を断つために、まずフィリピン海の哨戒線を抜けてもらいたい。哨戒艦は 5 隻だ。撃てばポラリスだと分かるので、戦闘は避けてくれ。', at: [.67, .55], d: [['line', [[.655, .49], [.65, .60]], 1, 0], ['line', [[.685, .50], [.68, .61]], 1, 0], ['way']] },
      { t: '速力を落とすほど、見つかりにくい。灯火と電波は全部止めて、艦内でも大きな音を立てないようにしてもらいたい。', at: [.68, .55], d: [['txt', '低速で通過', [.70, .52]]] }],
    ob: [['任務', '敵の哨戒線を、見つからずに抜ける'], ['失敗', '3 回見つかる、または自艦の沈没'], ['味方', 'シリウス 6、管制員アルゴス 21（同乗）']], gl: { 1: ['赤い輪を避けて、東へ抜ける', '輪は、速いほど広がる。撃つと大きく広がる'] },
    open() { W.islands(this.isl.map(([x, z, r, h]) => ({ x, z, r, h, e: 1.1 }))); Object.assign(K.P, { x: -300, z: 0, h: 0, v: 14 }); K.I.thr = K.I.thrS = .35; W.U.uAmp.value = .28; W.dim(.62); }, close() { W.dim(1); },
    bar: () => K.B.ph === 1 && !K.B.cine ? [clamp(K.B.sus || 0, 0, 1), `　発見 ${K.B.fnd || 0} / 3`] : null, marks: () => K.B.ph === 1 ? [{ x: END, z: 0, y: 30, n: '出口', br: 1, c: '#7fd0ff' }] : [], rows: () => [['見つかった回数', `${K.B.fnd || 0} 回`]],
    ap() { // 自動操縦：輪から遠い向きを選ぶ
      const P = K.P, l = K.E.filter(e => e.pt0 && !e.dead); let b = null; for (let k = -6; k <= 6; k++) { const a = k * .22, m = [260, 520, 800].reduce((s, D) => { const x = P.x + Math.cos(a) * D, z = P.z + Math.sin(a) * D, q = l.reduce((m, e) => Math.min(m, Math.hypot(e.x + e.vx * D / 18 - x, e.z + e.vz * D / 18 - z) - e.sr * .82), 1e9), i = W.isl.reduce((m, i) => Math.min(m, Math.hypot(x - i.userData.x, z - i.userData.z) - i.userData.r), 1e9); return s + Math.min(q, 160) + Math.min(0, i - 80) * 3 - Math.max(0, Math.abs(z) - 900) * .5; }, 0) + Math.cos(a) * 210; if (!b || m > b[0]) b = [m, a]; } return [P.x + Math.cos(b[1]) * 600, P.z + Math.sin(b[1]) * 600, { thr: .27 }]; },
    PH: {
      1: {
        goal: () => `出口まで ${(Math.max(0, END - K.P.x) / 1852).toFixed(1)} マイル`,
        enter() {
          Q.solo(); Snd.music('dark', 2); K.cine('in', 6.4); K.B.fnd = 0; for (const [x, z, r, p] of PT) { const [e] = Q.wave([[x % 2 ? 'okoze' : 'haze', x, z]], {}); Object.assign(e, { pt0: p, pi0: 0, sr: r, tru: 1, act: null, g: [], vm: 11, v: 11, mc: 1e9, R: 9e9, n: '哨戒艦', path: null, goal: null }); }
          Q.seq([[1.3, [[O, '全員に達する。灯火と電波を全部止めた。ここからは小声で話せ。物も落とすな。'], [H, 'この艦、うちのより揺れるな。'], [O, 'シリウス 6、声が大きいです。'], [H, 'すまん、気を付ける。']]], [12, () => UI.tip('輪の中に長くいると見つかる。減速すると輪が縮む')], [30, [['243.0', '連邦遠征軍より、全部隊へ。作戦は予定どおり、40 日で完了した。護衛艦ポラリスは、17 日に撃沈している。'], [H, 'まだ沈めたと思ってるな。これなら、わざわざ探しには来ないだろう。']]], [66, [[X, '哨戒線の各艦に、30 分ごとの報告を続けさせてくれ。'], ['参謀', '分かりました。ただ、作戦は終わったと聞いて、乗員の気が緩んでいます。'], [X, '放送ではそう言ったが、志布志はまだ取れていない。港がないと、冬が来る前に国民を上陸させられない。']]], [110, [[L, '哨戒艦の甲板に、人が出ています。見張りの話だと、歌っている声が聞こえるそうです。'], [O, '見られるかもしれません。離れて通ります。'], [L, '分かりました。距離を見ておきます。']]]]);
        },
        step(dt) {
          // 速いほど輪が広がって早く見つかり、見つかった後の隙も短い
          const B = K.B; if (B.cine) return; const l = K.E.filter(e => e.pt0 && !e.dead); for (const e of l) { const q = e.pt0[e.pi0]; if (Math.hypot(q[0] - e.x, q[1] - e.z) < 90) e.pi0 = (e.pi0 + 1) % 2; if (!(e.mad > 0)) e.goal = { x: q[0], z: q[1], vx: 0, vz: 0, site: 1 }, e.rd = 10; else { e.mad -= dt; if (e.mad <= 0) { e.tru = 1; e.act = null; e.g = []; e.vm = 11; } } }
          const vn = clamp(K.P.v / (30 * K.KN), 0, 1.2); let s = Q.sense(dt, l, { k: .4 + 1.5 * vn + 1.8 * vn ** 3 }); if (B.calm > 0) { B.calm -= dt * (1 + 2.5 * vn); s = B.sus = Math.min(B.sus, .15); } if (s > .55 && !B.w1) { B.w1 = 1; say('電子戦', '敵のレーダー波、強くなっています。速力を落としてください。'); } if (s < .2) B.w1 = 0; if (s >= 1) { B.sus = .1; B.calm = 18; B.fnd++; UI.alert(`見つかった　${B.fnd} / 3`); Snd.play('alarm'); const e = l.reduce((a, q) => Math.hypot(q.x - K.P.x, q.z - K.P.z) < Math.hypot(a.x - K.P.x, a.z - K.P.z) ? q : a); e.mad = 16; e.tru = 0; e.goal = null; e.rd = 800; e.act = Q.atk; e.vm = 26; e.g = e.s.items.filter(i => i.w.k === 'gun').slice(0, 2); say('敵の艦長', ['前方の艦、灯火を点けて艦名を知らせろ！', '識別不明の艦、東へ向かっている。射撃始め！', '艦影を照合した。ポラリスだ。沈んでいない、司令部に知らせろ！'][B.fnd - 1]); if (B.fnd >= 3) return K.fail('ポラリスが沈んでいないと、敵に知られた'); }
          if (K.P.x > END && !B.done) { B.done = 1; K.E.forEach(e => { e.tru = 1; e.act = null; e.g = []; }); Snd.music(null, 3); after(2, () => K.go(2)); }
        }
      },
      2: { goal: () => '', enter() { Q.calm([[L, '哨戒線を抜けました。哨戒艦は 5 隻とも後ろにいます。'], [O, 'ご苦労さま。普通に話して構いません。'], [H, '助かった。1 時間 40 分、ずっとくしゃみを我慢してたんだよ。'], [O, '電波は、まだ出さないでください。司令部への報告は、朝にまとめてします。'], [L, '分かりました。文面を作っておきます。']], 24, { c: ['03 時 10 分', '哨戒線の東'] }); } }
    }
  };
});

Op(21, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, clamp, wrap, sm } = K, S0 = 2, GX = 5200, ELV = .62;
  const IS = [[GX + 700, 250, 1500, 420], [1150, 520, 330, 150], [1500, -640, 360, 170], [2500, 160, 380, 190], [3150, -1050, 340, 160], [3300, 1180, 360, 150], [500, -1300, 420, 160]];
  function babel() {
    const [x, z, y0] = Q.shoreAt(0, Math.PI + .12), y = Math.max(28, y0), g = Q.put(new T.Group()), up = new T.Group(), tr = new T.Group(), base = Giant.mesh('babbase', '#767b70', S0), gun = Giant.mesh('babel', '#676d64', S0); g.position.set(x, y, z); tr.add(base); up.position.set(-13 * S0, 11 * S0, 0); up.rotation.z = ELV; up.add(gun); tr.add(up); for (const d of [46, 92]) { const h = (11 + Math.tan(ELV) * (d + 13) - 5.4 / Math.cos(ELV)) / 61.4, t = Giant.mesh('tress', '#6a7067', S0); t.scale.y *= h; t.position.set(d * S0, 0, 0); tr.add(t); } g.add(tr);
    const e = { k: 'l', x, z, h: Math.PI, v: 0, vx: 0, vz: 0, alt: y - 8, gy: y + 26, hp: 4300 * DF().hp, max: 4300 * DF().hp, L: 170, B: 130, top: 90, sc: 1, val: 8000, n: 'バベル', arm: .3, cd: 9, a: 0, fires: [], boss2: 1, i: { o: up, muzzle: 157 * S0, h: 0 }, s: { root: g, tilt: g, mat: gun.material, items: [], place() { }, dispose() { W.scene.remove(g); } } };
    e.stp = (e, dt) => {
      const B = K.B, P = K.P; if (e.dead) { e.dt += dt; up.rotation.z = Math.max(-.02, ELV - e.dt * e.dt * .055); tr.children.slice(2).forEach((t, i) => { t.rotation.z = -Math.min(1.45, e.dt * e.dt * (.05 + i * .02)); }); if (Math.random() < dt * 26) { const p = K.loc(e, rnd(-60, 160), rnd(0, 50), rnd(-40, 40)); fx.burn(p[0], Math.max(p[1], y), p[2], 2.6); } if (up.rotation.z <= -.01 && !e.fell) { e.fell = 1; W.shake = 2; Snd.at('blast', e.x, e.z, 2); for (let i = 0; i < 12; i++) { const p = K.loc(e, 40 + i * 24, 0, 0); fx.boom(p[0], 14, p[2], 3); if (p[0] < x - 60) fx.column(p[0], p[2], 1.4); } } return; }
      tr.rotation.y = -(Math.PI + e.a); e.h = Math.PI + e.a; e.rc = Math.max(0, (e.rc || 0) - dt * .4); gun.position.x = -11 * S0 * e.rc * e.rc; if (e.open > 0) { for (let i = 0; i < 2; i++) if (Math.random() < dt * 26) { const p = K.loc(e, -40, 24, 0); fx.puff(p[0] + rnd(-9, 9), p[1], p[2] + rnd(-9, 9), W.C.white, 15, 6, rnd(10, 22)); } } if (B.over || B.cine) return;
      const D = Math.hypot(P.x - e.x, P.z - e.z), vis = sees(P); B.vis = vis; if (vis) { e.lx = P.x; e.lz = P.z; e.vt = (e.vt || 0) + dt; } else e.vt = 0; const w = wrap(Math.atan2((e.lz ?? 0) - e.z, (e.lx ?? 0) - e.x) - e.h); e.a += clamp(w, -.09 * dt, .09 * dt); e.a = clamp(e.a, -.6, .6); e.cd -= dt; if (e.cd < 0 && e.vt > 1.6 && Math.abs(w) < .1) { e.cd = e.hp < e.max * .4 ? 10 : 12.5; fire(e, D); }
    };
    K.E.push(e); K.B.bab = e; return e;
  }
  // 島が間にあれば、撃たれない
  const sees = P => { const e = K.B.bab; if (!e) return 0; for (let i = 1; i < W.isl.length; i++) { const o = W.isl[i].userData, dx = P.x - e.x, dz = P.z - e.z, l2 = dx * dx + dz * dz, u = clamp(((o.x - e.x) * dx + (o.z - e.z) * dz) / l2, 0, 1), d = Math.hypot(e.x + dx * u - o.x, e.z + dz * u - o.z); if (u < .995 && d < o.r * .74) return 0; } return 1; };
  function fire(e, D) { const P = K.P, m = K.muzzle(e.i), T0 = clamp(D / 560, 4.6, 7.4) * 1.12 * DF().rt, q = T0 * .5, tx = P.x + P.vx * q + rnd(-26, 26), tz = P.z + P.vz * q + rnd(-26, 26); K.shell({ sx: m[0], sy: m[1], sz: m[2], ex: tx, ey: 0, ez: tz, T: T0, H: D * .2, v: D / T0, dmg: 1, big: 1, dm: 2.3, ck: 2.6, cal: 2000, w: 7 }); K.rings.push({ x: tx, z: tz, r: 104, t: 0, T: T0 }); fx.bigflash(m[0], m[1], m[2], Math.cos(e.h), Math.sin(e.h), 1.5); K.B.fl = 1; W.shake = Math.max(W.shake, 1.2); Snd.at('giant', e.x, e.z, 1.4); e.rc = 1; e.vt = 0; after(1.4, () => { if (!e.dead) { e.open = 6; if (!K.B.op) { K.B.op = 1; lines([['CIC', '敵の砲、尾栓が開きました！　次の弾を込めています！'], ['砲雷長', '装填中は撃ってこない。目標、敵砲の尾栓。主砲、誘導弾、攻撃始め！']]); } } }); for (let i = 0; i < 10; i++) after(T0 + i * .02, () => { const a = rnd(6.28), r = rnd(60); fx.column(tx + Math.cos(a) * r, tz + Math.sin(a) * r, 1.6); }); }
  return {
    n: '大東島の巨砲', at: [.80, .36], way: [[.70, .42], [.75, .385], [.80, .36]], kt: 26, lb: [0, 46], date: '12 月 2 日　07 時 40 分', doc: ['第 6 段　島から都市を撃つ', '占領した島から、九州全域の都市と港を砲撃する。', '手段：砲身 312 m の固定砲 1 門を大東島に据える。射程は 1,000 km。', '問題点：発射の後、装填が終わるまで尾栓を閉じられない。その間に撃たれると、弾薬に引火する。'], no: '連護第 61 号', sky: 'cold', memo: ['射程 1,000 km', .845, .30, 1], isl: IS, mr: 2700, bf: 0, tag: t => t === K.B.bab && t.open > 0 && '尾栓が開いた', cpMax: 1,
    brf: [
      { t: '占領された大東島に、長さ 300 メートルの砲が据えられた。射程は 1,000 キロで、九州の全域に届く。', at: [.84, .34], d: [['ring', [.863, .337], .022], ['txt', '砲', [.90, .345], 1, 30]] },
      { t: '福岡に、これまでに 4 発落ちた。1 発の重さは 1 トンある。次の 4 発は、明日の朝と見ている。', at: [.80, .38], d: [['line', [[.86, .345], [.66, .44]], 1]] },
      { t: '敵が造った人工の島を合わせて、周りに島が 6 つある。島の陰にいれば撃たれないので、陰を伝って近づいてもらいたい。', at: [.78, .37], d: [['way'], ['x', [[.80, .34], [.815, .36], [.825, .345]]]] }],
    ob: [['任務', '島の巨大砲バベルを壊す'], ['失敗', '自艦の沈没'], ['味方', 'シリウス 6、管制員アルゴス 21（同乗）']], gl: { 1: ['島の陰を伝って、バベルに近づく', '敵から見えている間は撃たれる。敵が撃った直後に開く尾栓を狙う'] },
    plan: { cap: '元の計画は砲身 156 m、口径 1 m の固定式で、完成しなかった。バベルはその 2 倍の長さで、向きも変えられる。', t: 'スーパーガンの計画　1988 年', d: '砲身 156 m', draw: (...a) => (Op.babD ||= Hydra.lineArt(() => [[Giant.shape('babel'), -76, 11, 0, 0, 1], [Giant.shape('babbase'), -63, 0, 0, 0, 1]], 186, { y0: 0, v: [[1, .6, .3, .5]] }))(...a) },
    open() { W.islands(IS.map(([x, z, r, h], i) => ({ x, z, r, h, e: 1 }))); Object.assign(K.P, { x: -150, z: 60, h: 0, v: 36 }); W.U.uAmp.value = .45; babel(); }, bar: () => K.B.ph === 1 && !K.B.cine ? [K.B.vis ? 1 : .02, K.B.vis ? '　バベルから見えている' : '　島の陰に入っている'] : null, marks: () => K.B.bab && !K.B.bab.dead && K.B.bab !== K.B.lock ? [{ x: K.B.bab.x, z: K.B.bab.z, y: 150, n: 'バベル', br: 1 }] : [],
    ap() { const P = K.P, e = K.B.bab; if (P.x > e.x - 2350) return [e.x - 2000, P.z + (P.z > 200 ? -300 : 300)]; if (P.x < 1700) return [1800, 60]; return [e.x - 2000, 420]; },
    CINE: { bab(u) { const e = K.B.bab, w = sm(0, 1, u); K.cq.set(e.x - 560 + w * 160, 30 + w * 60, e.z + 420 - w * 160); K.cl.set(e.x - 60 - w * 60, 90 + w * 30, e.z); } },
    PH: {
      1: {
        goal: () => 'バベルを壊す',
        enter() {
          Q.solo(); Snd.music('low'); K.cine('in', 6.4); Q.seq([[1.2, [[L, '島の上に構造物があります。長さは約 310 メートルで、斜めに立っています。'], [H, '砲身だな。昔、あの半分くらいの長さの砲を造りかけて、途中でやめた計画があったんだよ。']]], [6.4, () => { K.cine('bab', 6); Snd.music('last', 1); }], [7.4, () => UI.card('固定砲・砲身 312 m', 'バベル')], [13, [[O, '島の陰を伝って近づく。最大戦速。見張りは、発砲炎が見えたらすぐ報告しろ。']]], [16, () => { K.B.bab.cd = 3; }], [40, () => Q.wave([['haze', 2300, -300], ['haze', 2400, 500]], { x: K.P.x, z: K.P.z })], [64, [[X, '大東島、状況を知らせ。何と交戦している。'], ['敵の砲員', '護衛艦 1 隻です。艦影を照合しました。ポラリスです。'], [X, 'ポラリスは 17 日に沈めたはずだ。写真を撮って送れ。'], [H, 'ばれたな。沈んだのがシリウスだってことも、すぐ分かるだろう。'], [O, 'もう隠す必要はありません。このまま近づきます。']]], [84, () => { Q.wing(5, K.P.x + 1900, K.P.z - 1200); }], [120, () => Q.wave([['okoze', 1800, 700], ['ida', 1700, 300]], { x: K.P.x, z: K.P.z })]]);
        },
        kill(e) { const B = K.B; if (!e.boss2 || B.done) return; B.done = 1; e.dt = 0; B.b0 = 1; for (let i = 0; i < 9; i++) after(i * .5, () => { const p = K.loc(e, rnd(-60, 120), rnd(0, 60), rnd(-40, 40)); fx.boom(p[0], Math.max(20, p[1]), p[2], 3.6); Snd.at('blast', e.x, e.z, 1.2); }); K.E.filter(q => q !== e && !q.dead).forEach(q => { q.tru = 1; q.act = null; q.g = []; q.path = [[q.x + 3000, q.z]]; }); Snd.music(null, 3); after(1, () => K.cine('bab', 9)); after(9.4, () => K.go(2)); }
      },
      2: { goal: () => '', enter() { Q.calm([[L, '砲身が海に落ちました。周辺に敵影ありません。'], [X, 'ポラリス 6、連邦遠征軍の司令官だ。聞こえていたら、返事をしてくれ。'], ['ポラリス', 'カチ、カチ。'], [X, '10 年前と同じ返事だな。……ただ、前より少し遅い気がする。'], [H, '副長、いまのはまずいぞ。マイクの音まで比べられてる。'], [O, '次からは、あの司令官に呼ばれても返事をしないでおきます。']], 27, { c: ['08 時 30 分', '大東諸島'] }); } }
    }
  };
});

Op(22, (K, Q) => {
  const { L, H, O, X, W, say, lines, after, rnd, clamp, wrap } = K, WP = [[-200, 0], [520, 0], [900, -380], [1380, -640], [1700, -1060], [2280, -1120], [2700, -760], [3260, -800], [3620, -1240], [4300, -1300]], WD = 92;
  // 道の外に機雷を置く。道に近いほど密に
  const dist = (x, z) => { let m = 1e9; for (let i = 1; i < WP.length; i++) { const [a, b] = [WP[i - 1], WP[i]], dx = b[0] - a[0], dz = b[1] - a[1], u = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); m = Math.min(m, Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u)); } return m; };
  const LN = [[1, [L, '灯標を過ぎました。「取舵、針路 045」です。'], [O, '取舵、針路 045。ゆっくり回せ。']], [2, [L, '「面舵、針路 060。潮で右へ流されるので、早めに直す」とあります。'], [O, '面舵、針路 060。潮に気を付けろ。']], [3, [L, '次は「取舵、針路 035」です。'], [O, '取舵、針路 035。見張り、両側の機雷に注意しろ。']], [4, [L, '「面舵、針路 085。水深が浅くなるが、底には当たらない」。下線が引いてあります。'], [O, '面舵、針路 085。測深、続けろ。']], [5, [L, '「面舵、針路 130。左側に機雷が多い」。'], [O, '面舵、針路 130。']], [6, [L, '「取舵、針路 085。残り 1 マイル。疲れが出る頃なので、見張りを交代させる」。'], [O, '取舵、針路 085。見張り、交代しろ。']], [7, [L, '「取舵、針路 040。速力を上げない」。'], [O, '取舵、針路 040。速力はこのまま。']], [8, [L, '「面舵、針路 085。出口の灯標が見える」。……見えました。あの灯標です。']]];
  return {
    n: '機雷原の突破', night: 1, at: [.79, .64], way: [[.715, .575], [.75, .605], [.79, .64]], kt: 8, lb: [-20, 46], date: '12 月 6 日　02 時 00 分', no: '連護第 63 号', sky: 'night', memo: ['機雷 約 400', .775, .595, 1], kn: 1.25,
    brf: [
      { t: '敵の補給は、全部レーン泊地を通っている。浮きドックを 40 基つないだ港だ。正面は守りが固いので、裏側にある 10 年前の機雷原を通ってもらいたい。', at: [.78, .63], d: [['ring', [.79, .635], .03], ['txt', '通航不能', [.79, .59], 1]] },
      { t: '海図では「通航不能」になっているが、10 年前にポラリスが 1 隻だけ通っている。通り方は、艦長の手帳にしか残っていないそうだ。', at: [.77, .62], d: [['way']] },
      { t: '字が読みにくくて、副長でも読めない所があると聞いた。読むのはアルゴス 21 に任せてくれ。抜けた後は、泊地の弾薬船を攻撃してもらいたい。', at: [.77, .62], d: [] }],
    ob: [['任務', '艦長の手帳どおりに、機雷原を抜ける'], ['失敗', '自艦の沈没'], ['味方', '管制員アルゴス 21（手帳を読む）']], gl: { 1: ['手帳の針路どおりに、緑の線の間を進む', '機雷は、近づくまで見えない'], }, 
    open() { Object.assign(K.P, { x: -200, z: 0, h: 0, v: 12 }); K.I.thr = K.I.thrS = .4; W.U.uAmp.value = .3; W.dim(.75); let n = 0; for (let x = 420; x < 4350; x += 92) for (let z = -2050; z < 700; z += 92) { const a = x + rnd(-34, 34), b = z + rnd(-34, 34), d = dist(a, b); if (d > WD + 26 && d < 520 && Math.random() < (d < 230 ? .92 : .5)) { const e = Q.mine(a, b, { dmg: 190, tru: 1 }), st = e.stp; e.stp = (e, dt) => { if (Math.hypot(e.x - K.P.x, e.z - K.P.z) < 700) st(e, dt); }; n++; } } K.B.wi = 0; }, close() { W.dim(1); },
    tick(dt) { const B = K.B, P = K.P; if (B.ph !== 1) return; const i = B.wi || 0, seg = WP.slice(Math.max(0, i - 1), Math.min(WP.length, i + 3)); Q.lane(seg, WD, [.25, .75, .5], .42); for (const e of K.E) if (e.k === 'n' && !e.dead) { const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < 260 && !e.lt) e.lt = 1; } if (!B.cine) { P.kx += Math.sin(B.t * .21) * .5 * dt; P.kz += (1.1 + Math.sin(B.t * .13) * .9) * dt * .9; } },
    marks: () => K.B.ph === 1 ? [...K.E.filter(e => e.k === 'n' && !e.dead && Math.hypot(e.x - K.P.x, e.z - K.P.z) < 250).map(e => ({ x: e.x, z: e.z, y: 6, n: '機雷' })), ...(WP[(K.B.wi || 0) + 1] ? [{ x: WP[K.B.wi + 1][0], z: WP[K.B.wi + 1][1], y: 26, n: '次', br: 1, c: '#a9f0cf' }] : [])] : [], quiet: 1, bar: () => K.B.ph === 1 && !K.B.cine ? [clamp((K.P.x + 200) / 4500, 0, 1), `　手帳 ${12 + (K.B.wi || 0)} ページ`, 1] : null,
    ap() { const P = K.P; let b = 0, bd = 1e9; const L0 = []; for (let i = 1; i < WP.length; i++) { const [a, c] = [WP[i - 1], WP[i]], n = Math.max(1, Math.hypot(c[0] - a[0], c[1] - a[1]) / 40 | 0); for (let j = 0; j < n; j++) L0.push([a[0] + (c[0] - a[0]) * j / n, a[1] + (c[1] - a[1]) * j / n]); } L0.push(WP[WP.length - 1]); L0.forEach((p, i) => { const d = Math.hypot(p[0] - P.x, p[1] - P.z); if (d < bd) { bd = d; b = i; } }); const q = L0[Math.min(L0.length - 1, b + 4)]; return [q[0], q[1], { thr: .42 }]; },
    PH: {
      1: {
        goal: () => '手帳のとおりに進む',
        enter() { Q.solo(); Snd.music('dark', 2); K.cine('in', 6.4); Q.seq([[1.4, [[H, 'その字、読めるのか。俺は 20 年付き合って、ほとんど読めなかったぞ。'], [L, '父の手紙もこの字だったので、読めます。12 ページの最初は「灯標を過ぎたら左」です。'], [O, '両舷前進、最微速。アルゴス 21、続きをお願いします。']]], [11, () => UI.tip('緑の線の間を進む。潮で流されるので、早めに舵を切る')]]); },
        step(dt) {
          const B = K.B, P = K.P; if (B.cine) return; const n = WP[B.wi + 1]; if (n && (Math.hypot(P.x - n[0], P.z - n[1]) < 210 || P.x > n[0] + 60)) { B.wi++; const q = LN.find(l => l[0] === B.wi); if (q) lines(q.slice(1)); if (B.wi === 5) after(9, () => { if (K.B === B && !B.over) lines([[H, '当直士官は、右へ切る癖があるんだろ。大丈夫か。'], [O, '手帳のとおりに進んでいます。針路も合っています。']]); }); }
          const off = dist(P.x, P.z); if (off > WD + 10 && !B.of) { B.of = 1; UI.alert('道を外れた'); K.chat('off', 9, '見張り', ['正面、機雷！　近い！', '右に機雷、左にも機雷！　道を外れてます！']); } if (off < WD * .7) B.of = 0; if (P.x > 4180 && !B.done) { B.done = 1; Snd.music(null, 3); after(2, () => K.go(2)); }
        }
      },
      2: {
        goal: () => '', enter() {
          const B = K.B; B.tEnd = B.t; UI.fade(1); after(1.4, () => { if (K.B !== B) return; UI.fade(0); Snd.music('done', 2); K.put(K.P, { v: 9 }); Q.scene('two', [[H, '本当に抜けたな。'], [O, '弾薬船への攻撃は 04 時からです。それまで休んでください。'], [L, '副長。最後のページは、機雷原の話ではありませんでした。10 月 13 日の日付です。', () => UI.stage('her')], [O, '開戦の前の日ですね。読んでもらえますか。', () => UI.stage('emp')], [L, '「当直士官は、回避の時に右へ切る。注意しても変わらない」。', () => UI.stage('her')], [L, '「直すなと、副長に伝える。左へ避ける私の癖は連邦に知られているので、違う方がよい」。', () => UI.stage('crew')], [L, '「私に何かあったら、操艦は当直士官に任せる。ポラリス 6 の符号も、引き継いでよい」。', () => UI.stage('her')], [H, 'あいつ、自分の避け方が読まれてるのを知ってたのか。俺には言わなかったぞ。', () => UI.stage('two')], [O, '避け方の話は、次の朝に艦長から聞きました。符号の話は、聞く前に被弾したので知りませんでした。', () => UI.stage('crew')]], () => K.win(0), { solo: 1, a: .3, t: 2 }); });
        }
      }
    }
  };
});

Op(23, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, clamp, wrap } = K, E1 = 'ハウンド 1';
  // 1 対 1：横へ回り、弾を見て曲がり、囮も使う
  function duel(e, dt, d) {
    const B = K.B, P = K.P; if (e.tru) return; const k = e.hp / e.max; e.wt = (e.wt ?? 3) - dt; if (e.wt < 0) { e.wt = rnd(4, 8); e.side = Math.random() < .5 ? -1 : 1; } e.R = k > .62 ? 1350 : k > .3 ? 820 : 1050; e.vm = k > .3 ? 37 : 24; e.ac = (e.ac ?? 5) - dt; e.tc = (e.tc ?? 9) - dt;
    const i = e.s.items.find(i => i.w.k === 'gun'); if (e.ac < 0 && d < 2400) { e.ac = k > .62 ? 6.4 : 5.2; const T0 = clamp(d / 430, 3.2, 7) * 1.4, hb = S.hb && S.hb[0] + S.hb[1] > 6 ? S.hb[1] / (S.hb[0] + S.hb[1]) : .6, s = Math.random() < hb ? 1 : -1, q = 26 + rnd(26); K.lob(e, i, P.x + P.vx * T0 * .55 - Math.sin(P.h) * s * q, P.z + P.vz * T0 * .55 + Math.cos(P.h) * s * q, { n: 3, r: 46, dm: .34, ck: .5 }); }
    if (e.tc < 0) { e.tc = k > .62 ? 24 : 15; if (d < 1200 && Math.random() < .6) K.fish(e, P, 3); else Q.salvo(e, k > .62 ? 4 : 5, P); }
  }
  return {
    n: 'ハウンド隊との再戦', at: [.68, .46], way: [[.76, .54], [.725, .50], [.68, .46]], kt: 22, lb: [0, 46], date: '12 月 11 日　16 時 00 分', no: '連護第 66 号', sky: 'dusk', cpMax: 1, need: [],
    brf: [
      { t: 'レーン泊地からの帰り道に、ハウンド 1 の艦が 1 隻だけで待っている。僚艦は見つかっていない。', at: [.68, .46], d: [['ship', [[.675, .455]], 2.4, 1]] },
      { t: '3 日前から、緊急周波数の 243.0 で「ポラリス 6 と 1 対 1 で話がしたい」と呼びかけている。目的は分かっていない。', at: [.69, .47], d: [['txt', '？', [.655, .43], 1, 34]] },
      { t: '避けて通る航路もある。会うかどうかは、そちらで決めてもらいたい。', at: [.70, .48], d: [['way']] }],
    ob: [['任務', 'ハウンド 1 と 1 対 1 で戦う'], ['失敗', '自艦の沈没'], ['味方', 'なし']], gl: { 1: ['ハウンド 1 と戦う', '避ける向きが片寄ると、そちらをねらって撃ってくる'], 2: ['いかだのそばで止まる', 'ハウンド 1 と部下が乗っている'] }, bf: 0,
    open() { Object.assign(K.P, { x: 0, z: 0, h: Math.PI + .3, v: 28 }); W.U.uAmp.value = .55; }, tick(dt) { Q.stepRafts(dt); if (K.B.ph === 2) W.dim(clamp(1 - K.B.pt / 200, .6, 1)); }, close() { W.dim(1); }, marks: () => K.B.ph === 2 ? Q.raftMarks() : [], saved() { K.B.got = 1; },
    PH: {
      1: {
        goal: () => 'ハウンド 1 と戦う',
        enter() {
          Q.solo(); Snd.music(null, .5); K.cine('in', 6.4); Q.seq([[1, [[E1, 'こちらハウンド 1。乗員は降ろしました。残っているのは、志願した 12 人だけです。ポラリス 6、聞こえますか。'], ['ポラリス', 'カチ、カチ。'], [E1, 'それだけでは、本人か分かりません。操艦を見て確かめます。こちらから撃ちます。'], [O, 'ハウンド 1、了解しました。総員、戦闘配置。']]], [6, () => { const [e] = Q.wave([['okoze', -1700, -350, { n: E1, hp: 4600, ace: 1, boss2: 1 }]], { x: K.P.x, z: K.P.z }); Object.assign(e, { act: duel, goal: null, rd: 0, vm: 36, tr: .27, val: 5000, mc: 1e9, keep: 1 }); e.g = e.g.slice(0, 2); for (const i of e.g) { i.edmg = 8; i.erl = 3; } K.B.h1 = e; Snd.music('duel', 1); }], [26, () => { const n = S.hb || [0, 0], t = n[0] + n[1]; say(E1, t > 6 && n[1] > n[0] * 1.3 ? '避けるのは、ほとんど右だ。ポラリス 6 なら左へ切る。' : t > 6 && n[0] > n[1] * 1.3 ? '今日は左へ避けている。前の 2 回とは違うな。' : '左右を同じくらい使っている。片方に絞って狙うのは無理だな。'); }], [44, () => { K.B.stk = 0; }]]);
        },
        step() {
          const B = K.B, e = B.h1; if (!e || B.done) return; const k = e.hp / e.max; if (k < .62 && !B.p2) { B.p2 = 1; K.SY.cloud(e, 5); lines([[E1, '離れていては当たらない。距離を詰める。煙幕を張れ。'], ['ソーナー', '敵艦、増速！　突っ込んできます！'], [H, '近づくと魚雷も来るぞ。気を付けろ。']]); } if (k < .3 && !B.p3) { B.p3 = 1; lines([['CIC', '敵艦、火災。速力が落ちています。'], [E1, '消火は後でいい。射撃を続ける。']]); }
          if (e.hp <= 2) { B.done = 1; e.act = null; e.g = []; e.tru = 1; e.vm = 0; K.sh = []; K.rings = []; K.ms = K.ms.filter(m => m.own); K.tp = []; Snd.music(null, 3); e.keep = 0; after(2.4, () => { K.hurt(e, 99, e.x, 8, e.z, { ally: 1 }); }); after(3, () => lines([[E1, 'こちらハウンド 1。機械室が浸水しました。志願した 12 人は離艦させました。'], [L, 'あなたは、離艦しないんですか。'], [E1, '私は残ります。艦が沈むのは、私の指揮のせいですから。'], [O, 'うちの艦長は、「最後は必ず降りろ」と言っていました。いかだに移ってください。拾いに行きます。']])); after(12, () => K.go(2)); }
        }
      },
      2: {
        goal: () => 'いかだのそばで止まる',
        enter() { const B = K.B, e = B.h1, x = e ? e.x : K.P.x + 500, z = e ? e.z : K.P.z; B.saved = 0; Snd.music('low', 3); const a = Math.atan2(z - K.P.z, x - K.P.x), d = Math.min(620, Math.max(300, Math.hypot(x - K.P.x, z - K.P.z))); Q.rafts([[K.P.x + Math.cos(a) * d + 40, K.P.z + Math.sin(a) * d, 12], [K.P.x + Math.cos(a + .35) * d, K.P.z + Math.sin(a + .35) * d, 1, { one: 1 }]]); say('見張り', 'いかだが 2 つ見えます。1 つは、1 人だけです。'); },
        step(dt) { const B = K.B; if (!Q.raftsLeft() && !B.done) { B.done = 1; Snd.music(null, 3); after(3, () => K.go(3)); } if (B.pt > 80 && !B.done) { B.done = 1; after(1, () => K.go(3)); } }
      },
      3: {
        goal: () => '', enter() {
          const B = K.B; B.tEnd = B.t; UI.fade(1); W.dim(.55); after(1.4, () => { if (K.B !== B) return; UI.fade(0); Snd.music('done', 2); K.put(K.P, { v: 8 }); Q.scene('crew', [[E1, '引き上げていただいて、ありがとうございます。10 年前も、この艦の艦長に海から引き上げてもらいました。'], [E1, '若いですね。舵を取っていたのは、君ですか。'], [O, 'はい。開戦の日から、この当直士官が取っています。'], [E1, '艦長にお礼を言いたいんですが、会わせてもらえますか。'], [O, '艦長は、亡くなりました。席は空けてあります。', () => UI.stage('emp')], [E1, '……いつのことですか。'], [O, '10 月 14 日の朝です。最初の 1 発が、艦橋に当たりました。'], [E1, 'では、この戦争で一度も、あの人とは戦っていなかったんですね。'], [E1, '助けてくれた人を撃っているのかもしれないと、ずっと考えていました。違うと分かって、ほっとしました。', () => UI.stage('him')], [L, '部下の方は、医務室で手当てを受けています。あとで案内します。', () => UI.stage('her')], [E1, '助かります。聞きたいことがあれば、答えます。']], () => K.win(0), { solo: 1, a: 2.4, t: 2 }); });
        }
      }
    }
  };
});

Op(24, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, tb, clamp, wrap, sm } = K, HP = [[13, -44], [34, -40]];
  function jiz() {
    const g = Q.put(new T.Group()), b = Giant.mesh('jiz', '#75818a', 1), hot = Giant.mesh('jizhot', '#75818a', 1); g.add(b, hot); hot.visible = false;
    const e = { k: 'l', x: 3600, z: -1500, h: 2.7, v: 74, vx: 0, vz: 0, alt: 250, hp: 9e9, max: 9e9, L: 171, B: 341, top: 34, sc: 1, val: 9000, n: 'ジズ', round: 1, fires: [], roll: 0, dt: 0, s: { root: g, tilt: g, mat: b.material, items: [], place() { }, dispose() { W.scene.remove(g); } } };
    e.prof = (l, w) => { const a = Math.abs(w); if (a > 171) return null; const f = 86 - a * .87, r = -58 - Math.max(0, a - 60) * .14; return l < f + 3 && l > r - 6 ? (l < -18 && a < 44 ? 26 : 15) : null; };
    const mk = (n, x, y, z, hp, o) => ({ i: { x, y, z, top: 6, yaw: 0 }, par: e, n, hp: hp * DF().hp, max: hp * DF().hp, k: 'p', L: 46, B: 30, r: 26, val: 1000, vx: 0, vz: 0, ...o }); e.eng = [-34, -13, 13, 34].map((z, i) => mk(`${['左外', '左内', '右内', '右外'][i]}のエンジン`, -36, 15, z, 720, { eng: 1 })); e.lft = [[4, -62, '左翼'], [30, 0, '中央'], [4, 62, '右翼']].map(([x, z, n]) => mk(`${n}の揚力ジェット`, x, -5, z, 1250, { lft: 1, r: 40, L: 90, sh: 1 })); e.pt = [...e.eng, ...e.lft]; e.tl = () => K.B.ph === 2 ? e.lft : e.eng; e.hot = hot; K.Y = e; K.E.push(e); return e;
  }
  function step(dt) {
    const e = K.Y, B = K.B, P = K.P; if (!e || e.gone) return; const g = e.s.root; e.t = (e.t || 0) + dt; const rx = P.x - e.x, rz = P.z - e.z, d = Math.hypot(rx, rz), be = Math.atan2(rz, rx);
    if (e.dying) { e.dt += dt; e.v *= Math.exp(-dt * .12); e.vy = (e.vy || 0) + (e.wet ? 0 : -3.4) * dt; if (!e.wet) { e.alt += e.vy * dt; e.roll += (.32 - e.roll) * dt * .2; e.ptc = (e.ptc || 0) + (-.1 - (e.ptc || 0)) * dt * .4; } else { e.sk = (e.sk || 0) + dt; e.v *= Math.exp(-dt * .7); e.alt += (-6 - e.sk * .35 - e.alt) * dt * .8; e.roll += (.06 - e.roll) * dt * .5; e.ptc += (.02 - e.ptc) * dt; } e.x += Math.cos(e.h) * e.v * dt; e.z += Math.sin(e.h) * e.v * dt; if (!e.wet && e.alt < 14) { e.wet = 1; W.shake = 2.6; Snd.at('blast', e.x, e.z, 2.4); Snd.at('giant', e.x, e.z, 1.6); for (let i = 0; i < 34; i++) after(i * .05, () => { const p = K.loc(e, rnd(-50, 60), 0, rnd(-165, 165)); fx.column(p[0], p[2], rnd(1, 2.2)); fx.spray(p[0], 4, p[2], rnd(-20, 20), rnd(20, 50), rnd(-20, 20), 4); }); }
      g.position.set(e.x, e.alt, e.z); g.rotation.set(0, -e.h, 0); g.rotateX(e.roll); g.rotateZ(e.ptc || 0); for (let i = 0; i < 2; i++) if (Math.random() < dt * 30) { const p = K.loc(e, rnd(-50, 40), 6, rnd(-120, 120)); fx.burn(p[0], Math.max(6, e.alt + 6), p[2], 2.8); } e.hot.visible = false; return; }
    // 高い所を回り、ときどき真上を通る。第 2 段では、海面近くまで下りて止まる
    if (B.ph === 2) { const tx = P.x + Math.cos(e.sa = (e.sa ?? Math.atan2(-rz, -rx)) + dt * .045) * 1050, tz = P.z + Math.sin(e.sa) * 1050, q = Math.hypot(tx - e.x, tz - e.z), w = clamp(wrap(Math.atan2(tz - e.z, tx - e.x) - e.h), -.11, .11); e.h += w * dt * (q > 260 ? 1 : .2); e.v += (clamp(q * .06, 6, 60) - e.v) * dt * .5; e.alt += (92 - e.alt) * dt * .22; e.roll += (w * .8 - e.roll) * dt; e.hot.visible = e.alt < 175; }
    else { e.lp = (e.lp || 0) - dt; if (e.md !== 'run' && e.lp < 0 && !B.cine) { e.md = 'run'; e.rn = 0; } let want; if (e.md === 'run') { want = be; if (d < 260) { e.md = 'away'; e.lp = 17; } } else want = d < 1700 ? be + Math.PI * .72 : be + 1.25; const w = clamp(wrap(want - e.h), -.15, .15); e.h += w * dt; e.v += (78 - e.v) * dt * .3; e.alt += ((e.md === 'run' ? 200 : 235) - e.alt) * dt * .3; e.roll += (w * 2.1 - e.roll) * dt; }
    e.vx = Math.cos(e.h) * e.v; e.vz = Math.sin(e.h) * e.v; e.x += e.vx * dt; e.z += e.vz * dt; g.position.set(e.x, e.alt + Math.sin(e.t * .5) * 2, e.z); g.rotation.set(0, -e.h, 0); g.rotateX(e.roll);
    for (const q of e.pt) { [q.x, q.y, q.z] = K.loc(e, q.i.x, q.i.y, q.i.z); q.vx = e.vx; q.vz = e.vz; if (q.hp <= 0) { if (Math.random() < dt * 34) fx.burn(q.x - e.vx * .02, q.y, q.z - e.vz * .02, 2.2); if (Math.random() < dt * 20) fx.puff(q.x, q.y, q.z, W.C.dark, 14, 6, 5); } else if (q.eng) { if (Math.random() < .6) fx.trail(q.x - Math.cos(e.h) * 24, q.y, q.z - Math.sin(e.h) * 24, 0, .9); } }
    if (B.ph === 2 && e.alt < 170) for (let i = 0; i < 5; i++) { const p = K.loc(e, rnd(-40, 60), 0, rnd(-100, 100)), a = rnd(6.28); fx.spray(p[0] + Math.cos(a) * 30, 1.5, p[2] + Math.sin(a) * 30, Math.cos(a) * rnd(20, 46), rnd(4, 14), Math.sin(a) * rnd(20, 46), 3); if (Math.random() < .5) fx.wash(p[0], p[2]); }
    for (const q of e.lft) q.sh = !(q.open > 0); if (B.over || B.cine) return;
    // 真上を通るとき、爆弾を 1 列に落とす
    if (e.md === 'run' && B.ph === 1 && d < 900 && !e.rn) { e.rn = 1; UI.alert('爆撃'); Snd.play('alarm'); K.chat('bomb', 20, '見張り', ['真上！　爆弾倉が開いています！', '来ます！　爆弾、1 列に落ちてくる！']); const n = 7, dx = Math.cos(e.h), dz = Math.sin(e.h), x0 = P.x + P.vx * 5, z0 = P.z + P.vz * 5; for (let i = 0; i < n; i++) after(i * .42, () => { if (e.dying || !K.B) return; const o = (i - (n - 1) / 2) * 105, tx = x0 + dx * o + rnd(-14, 14), tz = z0 + dz * o + rnd(-14, 14), T0 = 5.2 * DF().rt, m = K.loc(e, 20, -8, 0); K.shell({ sx: m[0], sy: e.alt - 8, sz: m[2], ex: tx, ey: 0, ez: tz, T: T0, H: 6, v: 130, dmg: 1, big: 1, dm: .55, ck: .8, cal: 500, w: 4 }); K.rings.push({ x: tx, z: tz, r: 50, t: 0, T: T0 }); }); }
    e.uc = (e.uc ?? 6) - dt; if (e.uc < 0 && Q.planes() < (B.ph === 1 ? 6 : 4)) { e.uc = B.ph === 1 ? 15 : 19; for (let i = 0; i < 4; i++) after(i * .5, () => { if (e.dying || !K.B || K.B.over) return; const p = K.loc(e, 10 - i * 8, -10, (i % 2 ? 1 : -1) * (50 + i * 18)), u = K.uav(p[0], p[2], e.alt - 12, P); u.h = e.h; Snd.at('msl', p[0], p[2], .6); }); }
    if (B.ph === 2) { e.oc = (e.oc ?? 4) - dt; if (e.oc < 0) { const l = e.lft.filter(q => q.hp > 0); if (l.length) { const q = l[B.on = ((B.on || 0) + 1) % l.length]; q.open = 6.5; e.oc = 8; } } e.gc = (e.gc || 3) - dt; if (e.gc < 0 && d < 2300) { e.gc = 6.4; const T0 = 5.4 * DF().rt, tx = P.x + P.vx * T0 * .5 + rnd(-20, 20), tz = P.z + P.vz * T0 * .5 + rnd(-20, 20); for (let i = 0; i < 3; i++) { const m = K.loc(e, 40, -4, (i - 1) * 30); K.shell({ sx: m[0], sy: e.alt - 4, sz: m[2], ex: tx + rnd(-30, 30), ey: 0, ez: tz + rnd(-30, 30), T: T0, H: 20, v: d / T0, dmg: 1, big: 1, dm: .5, ck: .7, cal: 400, w: 4 }); } K.rings.push({ x: tx, z: tz, r: 66, t: 0, T: T0 }); Snd.at('gun', e.x, e.z, 1.6); } }
  }
  return {
    n: '空中空母ジズ', at: [.61, .385], way: [[.52, .36], [.565, .37], [.61, .385]], kt: 24, lb: [0, 46], date: '12 月 15 日　11 時 00 分', doc: ['第 7 段　空を取る', '占領した島の飛行場は、直すまで使えない。その間も、沖縄の上空に無人機を常時飛ばす。', '手段：無人機を積んだ原子力の空中空母 1 機を、沖縄の上空に置く。', '問題点：この大きさの機体が着陸できる滑走路がない。整備と乗員の交代は、飛行中に行う。'], no: '連護第 70 号', sky: 'polar', stp: 1, sal: 6, mcd: 6, weak: 1.9, cpMax: 2, foeWay: [[.90, .33], [.76, .35], [.64, .38]], foeT: '高度 250 m', tag: t => t.open > 0 && t.lft && '噴き出し口が開いた',
    brf: [
      { t: '沖縄の上空で、翼幅 340 メートルの航空機が見つかった。無人機の発進も確認している。', at: [.80, .34], d: [['foe']] },
      { t: '計画書の第 7 段にある空中空母、ジズだ。原子力で飛んでいて、もう 41 日、一度も着陸していない。', at: [.72, .36], d: [['ring', [.64, .38], .024]] },
      { t: 'ジズがいる間は、反攻の船団を出せない。燃料切れも期待できないので、ここで落としてもらいたい。', at: [.60, .38], d: [['way']] }],
    ob: [['任務', '空中空母ジズを落とす'], ['失敗', '自艦の沈没'], ['味方', '攻撃機 2 機、シリウス 6 とハウンド 1（同乗）']], gl: { 1: ['後ろのエンジン 4 基を壊す', '敵は真上を通る時に、爆弾を 1 列に落とす。列の横へ避ける'], 2: ['翼の下の揚力ジェットを壊す', '噴き出し口が開いている間だけ、弾が効く'] },
    plan: { cap: '元の案は翼幅 341 m、全長 171 m で、離陸用のジェットが 182 基。ジズは同じ大きさで造られている。', t: '原子力空中空母の案　1969 年', d: '翼幅 341 m', draw: (...a) => (Op.jizD ||= Hydra.lineArt(() => [[Giant.shape('jiz'), 0, 0, 0, 90, 1]], 430, { y0: 4, v: [[1, .2, .3, .5], [2, .57, .3, .5]] }))(...a) },
    open() { Object.assign(K.P, { x: 0, z: 0, h: -.2, v: 32 }); W.U.uAmp.value = .42; const e = jiz(); e.hid = 1; }, tick(dt) { step(dt); }, broke(q) { const e = K.Y; K.B.score += q.val; UI.pop(q.val); UI.mark(`${q.n} 破壊`, 1); K.B.sl = 1; fx.boom(q.x, q.y, q.z, 5); fx.boom(q.x, q.y + 8, q.z, 4); Snd.at('blast', q.x, q.z, 1.2); K.B.log.push({ t: K.B.t, x: q.x, z: q.z, n: q.n }); K.M.PH[K.B.ph].broke?.(q); }, marks: () => K.Y && !K.Y.dying && !K.Y.hid && !K.B.lock ? [{ x: K.Y.x, z: K.Y.z, y: K.Y.alt, n: 'ジズ', br: 1 }] : [],
    CINE: { jz(u) { const e = K.Y, c = Math.cos(e.h), s = Math.sin(e.h); if (u < .55) { K.cq.set(K.P.x - c * 60 + s * 60, 14, K.P.z - s * 60 - c * 60); K.cl.set(e.x, e.alt, e.z); } else { const a = e.h + 2.5 - u * .6; K.cq.set(e.x + Math.cos(a) * 330, e.alt + 70, e.z + Math.sin(a) * 330); K.cl.set(e.x, e.alt, e.z); } }, jfall(u, C) { const e = K.Y, a = e.h + 1.9 + C.t * .02; K.cq.set(e.x + Math.cos(a) * 520, 30 + C.t * 1.2, e.z + Math.sin(a) * 520); K.cl.set(e.x, Math.max(20, e.alt * .8), e.z); } },
    PH: {
      1: {
        goal: () => `エンジンを壊す　${K.Y.eng.map(q => q.hp > 0 ? '■' : '□').join('')}`,
        enter() {
          Q.solo(); Snd.music('wing'); K.cine('in', 6.4); Q.seq([[1.2, [[L, '方位 080、上空に目標 1。翼幅は約 340 メートル、司令部の情報と同じです。'], [H, '見えた。ハウンド 1、あれを知ってるか。'], ['ハウンド 1', 'ジズです。飛んでいる所は、私も初めて見ます。後ろのエンジン 4 基を止めれば、高度を保てません。'], [H, '助かる。居候どうし、よろしく頼むよ。']]], [6.2, () => { const e = K.Y; e.x = K.P.x + 900; e.z = K.P.z - 420; e.h = Math.atan2(K.P.z - e.z, K.P.x - e.x) + .25; e.alt = 215; e.hid = 0; e.md = 'away'; e.lp = 14; K.cine('jz', 7); Snd.music('fight', .7); }], [8.6, () => UI.card('空中空母・翼幅 341 m', 'ジズ')], [13.6, [[O, '対空戦闘。目標、敵空中空母の後部エンジン。'], ['砲雷長', 'CIC 指示の目標。主砲、誘導弾、攻撃始め！']]], [34, () => { K.B.stk = 1; say(L, 'ガネット 2 機、到着しました。TOT に加われます。'); }], [70, [[X, 'ジズ、その艦を沖縄に近づけるな。爆撃を続けろ。'], [H, 'こっちの弾も当たってるぞ。この調子で頼む。']]]]);
        },
        broke() { const e = K.Y, n = e.eng.filter(q => q.hp > 0).length; if (n === 2) say('CIC', 'エンジン、残り 2 基。高度、落ちています。'); if (!n && !K.B.done) { K.B.done = 1; after(3, () => K.go(2)); } }
      },
      2: {
        goal: () => `揚力ジェットを壊す　${K.Y.lft.map(q => q.hp > 0 ? '■' : '□').join('')}`,
        enter(re) { const e = K.Y; e.hid = 0; for (const q of e.eng) q.hp = 0; if (re) { Q.solo(); K.B.stk = 1; e.x = K.P.x + 1000; e.z = K.P.z - 300; e.alt = 150; } e.md = 'low'; Snd.music('last', 1.5); lines([['見張り', 'エンジンは全部止まりましたが、落ちてきません！　翼の下から噴いて、浮いています！'], ['ハウンド 1', '離陸用のジェットです。182 基あります。長くは回せませんが、エンジンがなくても浮いていられます。'], [O, '噴き出し口が、順番に開いている。開いた所を撃て。']]); Q.seq([[30, () => K.vampire(5, 1.4, 3200, { sp: .6, gap: .5, to: '水上の艦艇からです。' })]]); },
        broke() { const e = K.Y, n = e.lft.filter(q => q.hp > 0).length; if (n === 2) say(L, '揚力ジェット、1 か所停止しました。機体が傾いています。'); if (n === 1) say(X, 'ジズ、高度を上げろ。上がれないなら、無人機を先に全部出せ。'); if (!n && !K.B.done) { K.B.done = 1; e.dying = 1; e.dt = 0; K.B.ST = null; K.B.score += e.val; K.B.kills++; K.B.log.push({ t: K.B.t, x: e.x, z: e.z, n: e.n }); K.ms = K.ms.filter(m => m.own); K.sh = []; K.rings = []; K.E.filter(q => q.k === 'a' && !q.dead).forEach((q, i) => after(1 + i * .4, () => K.hurt(q, 999, q.x, q.alt, q.z, { ally: 1 }))); Snd.music(null, 2); after(1, () => K.go(3)); } }
      },
      3: { goal: () => '', enter() { K.B.tEnd = K.B.t; K.cine('jfall', 1e9, { hold: 1 }); after(1, () => say('見張り', '落ちます！　大きな波が来ます、つかまってください！')); after(15, () => Snd.music('done', 1)); after(15, () => lines([[L, 'ジズの着水を確認しました。沈まずに浮いています。'], ['ハウンド 1', '中が空洞なので、しばらくは浮いています。私たちの町も同じ造りで、毎年 4 センチずつ沈んでいます。'], [O, '町の話は、あとで聞かせてください。先に、救助の船を呼びます。']])); after(24, () => lines([[X, 'マイクの音を 10 年前の録音と比べた。間隔が 0.3 秒長い。'], ['参謀', '別人が鳴らしている、ということですか。'], [X, 'そう見ている。10 月 14 日からの、艦橋の写真を全部出してくれ。']])); after(40, () => K.win(0)); } }
    }
  };
});
