// 第 4 章：作戦 19「浮いている数」、20「消灯」、21「島の砲」、22「十年前の海図」、23「猟犬の最後」、24「空の巨人」
Op(19, (K, Q) => {
  const { L, H, O, X, W, say, lines, after, rnd, brg, tb } = K, FR = '243.0', RF = [[700, -260, 22], [1050, 480, 19], [1500, -700, 24], [1850, 60, 18], [1350, 1050, 21]], FAR = [[3100, -900, 25], [3350, -250, 20], [3000, 650, 13, { last: 1 }]], ALL = 162;
  return {
    n: '浮いている数', night: 1, at: [.585, .145], way: [[.50, .20], [.54, .17], [.585, .145]], kt: 24, lb: [0, -30], date: '11 月 17 日　22 時 50 分', no: '番号なし', sky: 'night', memo: ['162 名', .645, .165],
    brf: [
      { t: 'シリウスが沈んだ海へ、戻るそうだな。命令は、出していない。……この通信も、していない。', at: [.585, .15], d: [['x', [[.60, .145]]]] },
      { t: '乗員は 162 名。いかだに乗れていれば、朝までもつ。……海が荒れなければ。', at: [.59, .15], d: [['ring', [.60, .145], .03]] },
      { t: '敵の哨戒艇が、まだ周りにいる。照明弾で探せ。見つけたら、艦を止めろ。', at: [.57, .16], d: [['way']] }],
    ob: [['任務', 'シリウスの乗員 162 名を探して拾う'], ['失敗', '半分より多くが助からない、または自艦の沈没'], ['味方', 'なし']], gl: { 1: ['シリウスの乗員を探して拾う', '「照明弾」で海を照らす。そばで 9 ノット以下に落とす'] },
    open() { Object.assign(K.P, { x: -300, z: 0, h: 0 }); W.U.uAmp.value = .5; Q.rafts(RF.map(r => [...r])); K.B.far = 0; }, tick(dt) { Q.stepRafts(dt); for (const r of K.B.rf || []) if (!r.seen && (K.lit(r.x, r.z) > .25 || r.d < 420)) { r.seen = 1; if (!r.ok) K.chat('lit', 5, '見張り', ['いかだ、見えました！', 'いた！　あそこ、灯が点滅してます！', '人影、あり。いかだです！']); } }, marks: () => Q.raftMarks(1), rows: () => [['シリウスの乗員', `${K.B.saved} / ${ALL} 名`]],
    saved(r) { const B = K.B; B.sn = (B.sn || 0) + 1; if (r.last) return lines([['見張り', '最後のいかだに、1 人だけ立ってる人がいます。……腕を組んでます。'], [H, '遅い！　風邪をひいたぞ！']]); lines([['衛生員', [`${r.n} 名、収容。毛布、足りません。寝台を空けて。`, `${r.n} 名、収容。……シリウスの機関員です。`, `${r.n} 名、収容。みんな、艦長が最後まで残っていたと言っています。`][B.sn % 3]], ...(B.sn === 2 ? [[L, `${B.saved} 名。……再確認。${B.saved} 名。続けてください。`]] : [])]); },
    ap() { return null; },
    PH: {
      1: {
        goal: () => `シリウスの乗員を拾う　${K.B.saved || 0} / ${ALL} 名`,
        enter() {
          Q.solo(); Snd.music('dark', 2); K.cine('in', 6.4); const far = () => { if (K.B.far) return; K.B.far = 1; const l = K.B.rf, s = K.B.saved, a = K.B.all; Q.rafts(FAR.map(r => [...r])); for (const r of K.B.rf) r.seen = 1; K.B.rf = l.concat(K.B.rf); K.B.saved = s; lines([[FR, '243.0 で、独り言を言う。北緯 27 度 40 分、東経 129 度 54 分。いかだが 3 つ、東へ流れている。'], [O, '発信者、名乗れ。'], S.mc === 1 ? [FR, '独り言だと言った。……お前たちには、待ってもらったからな。'] : [FR, '独り言だと言った。……あの人には、右手の借りがある。'], [L, 'この声、知っています。……記録、しますか。'], [O, '「独り言」と書いておけ。']]); };
          Q.seq([[1.4, [[L, '敵影なし。……いいえ。訂正します。哨戒艇が 2、東側。まだ、こちらに気付いていません。'], [O, '照明弾を使えば、気付かれる。'], ['ポラリス', 'カチ、カチ。'], [O, 'そうだな。撃て。']]], [11, () => UI.tip('「照明弾」で照らすと、いかだが見つかる')], [32, () => { Q.wave([['haze', 1900, -700], ['haze', 2000, 400]], { x: K.P.x, z: K.P.z }); say('CIC', '哨戒艇 2、灯を消して近づく。気付かれました。'); }], [S.mc === 1 ? 44 : 78, far], [92, () => { Q.wave([['okoze', 2100, -200], ['ida', 1900, 900]], { x: K.P.x, z: K.P.z }); Snd.music('strait', 2); say('CIC', `フリゲート 1、魚雷艇 1、${brg(K.P.x + 2000, K.P.z)}。`); }], [128, () => K.vampire(5, .5, 3200, { sp: .5, gap: .5, to: '止まっている所を、狙われました。' })], [160, () => Q.wave([['haze', 1900, -900], ['ida', 1900, 200]], { x: K.P.x, z: K.P.z })]]);
        },
        step(dt) {
          const B = K.B; if (B.cine) return; B.cold = (B.cold || 0) + dt; if (B.cold > 26) { B.cold = 0; const l = B.rf.filter(r => !r.ok && r.n > 3 && r.p < .2); if (l.length) { const r = l[Math.random() * l.length | 0]; r.n -= 2; B.lost = (B.lost || 0) + 2; if (B.lost === 4) say('衛生員', 'もう 5 時間、海の中です。動けなくなった人が出ています。急いでください。'); } } if (B.lost > 80) return K.fail('間に合わなかった');
          if (B.far && !Q.raftsLeft() && !B.done) { if (!B.lv) { B.lv = 1; lines([[O, '全員拾ったか。'], [L, `いかだ 8、残りなし。……再確認しました。残りなし。`]]); } B.wt = (B.wt || 0) + dt; if (!K.left() || B.wt > 40) { B.done = 1; Snd.music(null, 3); after(4, () => K.go(2)); } }
        }
      },
      2: {
        goal: () => '', enter() {
          const B = K.B, n = B.saved; B.tEnd = B.t; K.sh = []; K.ms = []; K.tp = []; K.rings = []; UI.fade(1); after(1.4, () => { if (K.B !== B) return; UI.fade(0); Snd.music('done', 2); K.put(K.P, { v: 12 }); Q.scene('him', [
            [H, '……俺の艦は、どうなった。'], [O, '沈みました。'], [H, '何人だ。'], [L, `${n} 名。……再確認しました。${n === ALL ? '162 名。全員です。' : `${n} 名です。`}`, () => UI.stage('her')], ...(n < ALL ? [[H, `……${ALL - n} 人、足りないな。`, () => UI.stage('him')], [L, `名前を、全員ぶん読みます。……私が、記録します。`, () => UI.stage('her')]] : [[H, '……そうか。……そうか。', () => UI.stage('him')]]),
            [H, '連邦は、「ポラリス 6 を沈めた」と放送してるぞ。', () => UI.stage('two')], [O, 'つまり、こちらは死んだことになっている。'], [H, '都合がいいな。……幽霊なら、灯はいらん。', () => UI.stage('him')]], () => K.win(0), { solo: 1, a: 2.6, t: 2 }); });
        }
      }
    }
  };
});

Op(20, (K, Q) => {
  const { L, H, O, X, W, say, lines, after, rnd, clamp, wrap } = K, END = 4250, PT = [[1000, -420, 560, [[900, -900], [900, 520]]], [1500, 760, 620, [[1250, 760], [2050, 620]]], [2200, -500, 660, [[2150, -900], [2300, 100]]], [2950, 480, 680, [[2950, 800], [2900, -200]]], [3650, -640, 660, [[3300, -760], [4000, -500]]]];
  return {
    n: '消灯', night: 1, at: [.705, .565], way: [[.62, .52], [.665, .545], [.705, .565]], kt: 9, lb: [0, 48], date: '11 月 23 日　01 時 30 分', no: '番号なし', sky: 'night', memo: ['灯火なし・電波なし', .765, .535, 1], quiet: 1, isl: [[1650, -1350, 700, 180], [3300, 1650, 800, 220]], kn: 1.35,
    brf: [
      { t: '敵の計画書では、昨日で戦争は終わっている。……この作戦に、番号はない。君たちは、もう沈んでいる。', at: [.62, .52], d: [['ring', [.62, .52], .02]] },
      { t: '敵の補給線を断つ。まず、フィリピン海に並ぶ哨戒艦 5 隻の間を、誰にも見つからずに抜けろ。撃てば、生きていると知られる。', at: [.67, .55], d: [['line', [[.655, .49], [.65, .60]], 1, 0], ['line', [[.685, .50], [.68, .61]], 1, 0], ['way']] },
      { t: '遅いほど、見つかりにくい。……音楽も、くしゃみも禁止だ。', at: [.68, .55], d: [['txt', '静かに', [.70, .52]]] }],
    ob: [['任務', '敵の哨戒線を、見つからずに抜ける'], ['失敗', '3 回見つかる、または自艦の沈没'], ['味方', '居候　シリウスの乗員']], gl: { 1: ['赤い輪を避けて、東へ抜ける', '輪は、速いほど広がる。撃つと大きく広がる'] },
    open() { W.islands(this.isl.map(([x, z, r, h]) => ({ x, z, r, h, e: 1.1 }))); Object.assign(K.P, { x: -300, z: 0, h: 0, v: 14 }); K.I.thr = K.I.thrS = .35; W.U.uAmp.value = .28; W.dim(.62); }, close() { W.dim(1); },
    bar: () => K.B.ph === 1 && !K.B.cine ? [clamp(K.B.sus || 0, 0, 1), `　発見 ${K.B.fnd || 0} / 3`] : null, marks: () => K.B.ph === 1 ? [{ x: END, z: 0, y: 30, n: '出口', br: 1, c: '#7fd0ff' }] : [], rows: () => [['見つかった回数', `${K.B.fnd || 0} 回`]],
    ap() { // 自動操縦：輪から遠い向きを選ぶ
      const P = K.P, l = K.E.filter(e => e.pt0 && !e.dead); let b = null; for (let k = -6; k <= 6; k++) { const a = k * .22, m = [260, 520, 800].reduce((s, D) => { const x = P.x + Math.cos(a) * D, z = P.z + Math.sin(a) * D, q = l.reduce((m, e) => Math.min(m, Math.hypot(e.x + e.vx * D / 18 - x, e.z + e.vz * D / 18 - z) - e.sr * .82), 1e9), i = W.isl.reduce((m, i) => Math.min(m, Math.hypot(x - i.userData.x, z - i.userData.z) - i.userData.r), 1e9); return s + Math.min(q, 160) + Math.min(0, i - 80) * 3 - Math.max(0, Math.abs(z) - 900) * .5; }, 0) + Math.cos(a) * 210; if (!b || m > b[0]) b = [m, a]; } return [P.x + Math.cos(b[1]) * 600, P.z + Math.sin(b[1]) * 600, { thr: .27 }]; },
    PH: {
      1: {
        goal: () => `出口まで ${(Math.max(0, END - K.P.x) / 1000).toFixed(1)} マイル`,
        enter() {
          Q.solo(); Snd.music('dark', 2); K.cine('in', 6.4); K.B.fnd = 0; for (const [x, z, r, p] of PT) { const [e] = Q.wave([[x % 2 ? 'okoze' : 'haze', x, z]], {}); Object.assign(e, { pt0: p, pi0: 0, sr: r, tru: 1, act: null, g: [], vm: 11, v: 11, mc: 1e9, R: 9e9, n: '哨戒艦', path: null, goal: null }); }
          Q.seq([[1.3, [[O, '全員に達する。灯も電波も切った。ここから先、しゃべるな。物を落とすな。'], [H, '……この艦、俺の艦より揺れるな。'], [O, 'シリウス 6。'], [H, '分かった、黙る。……飯は、うまいな。']]], [12, () => UI.tip('輪の中に長くいると見つかる。減速すると輪が縮む')], [30, [['243.0', '連邦の放送だ。「四十日で終わった。ポラリス 6 も沈んだ」。今夜は、みんな酒を飲んでいる。'], [H, '俺たちの葬式か。混ざりたいな。']]], [66, [[X, '各艦、報告を絶やすな。……静かすぎる。'], ['参謀', '司令。祝いの席です。少しは、休んでください。'], [X, '四十日は、昨日で過ぎた。……志布志は、まだ落ちていない。どこが、終わりだ。']]], [110, [[L, '……聞こえますか。敵艦の中で、歌っています。'], [H, '音痴だな。'], [L, '……はい。']]]]);
        },
        step(dt) {
          const B = K.B; if (B.cine) return; const l = K.E.filter(e => e.pt0 && !e.dead); for (const e of l) { const q = e.pt0[e.pi0]; if (Math.hypot(q[0] - e.x, q[1] - e.z) < 90) e.pi0 = (e.pi0 + 1) % 2; if (!(e.mad > 0)) e.goal = { x: q[0], z: q[1], vx: 0, vz: 0, site: 1 }, e.rd = 10; else { e.mad -= dt; if (e.mad <= 0) { e.tru = 1; e.act = null; e.g = []; e.vm = 11; } } }
          let s = Q.sense(dt, l); if (B.gr > 0) { B.gr -= dt; s = B.sus = Math.min(B.sus, .15); } if (s > .55 && !B.w1) { B.w1 = 1; say('電子戦', '敵のレーダー、本艦を何度もなぞっています。速力を落としてください。'); } if (s < .2) B.w1 = 0; if (s >= 1) { B.sus = .1; B.gr = 20; B.fnd++; UI.alert(`見つかった　${B.fnd} / 3`); Snd.play('alarm'); const e = l.reduce((a, q) => Math.hypot(q.x - K.P.x, q.z - K.P.z) < Math.hypot(a.x - K.P.x, a.z - K.P.z) ? q : a); e.mad = 16; e.tru = 0; e.goal = null; e.rd = 800; e.act = Q.atk; e.vm = 26; e.g = e.s.items.filter(i => i.w.k === 'gun').slice(0, 2); say('敵の艦長', ['そこの艦、灯を点けろ！　……どこの艦だ！', '不明艦、東へ向かう。撃て！', '間違いない、あの艦影は……ポラリスだ！'][B.fnd - 1]); if (B.fnd >= 3) return K.fail('生きていると知られた'); }
          if (K.P.x > END && !B.done) { B.done = 1; K.E.forEach(e => { e.tru = 1; e.act = null; e.g = []; }); Snd.music(null, 3); after(2, () => K.go(2)); }
        }
      },
      2: { goal: () => '', enter() { Q.calm([[L, '哨戒線、通過。敵影は、全部うしろです。'], [O, 'よし。しゃべっていいぞ。'], [H, '……ぶぇっくしょい！'], [O, 'シリウス 6。'], [H, '1 時間 40 分、我慢した。褒めろ。'], [L, '敵影なし。……再確認する。敵影なし。くしゃみ、1。']], 24, { c: ['03 時 10 分', '哨戒線の東'] }); } }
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
  function fire(e, D) { const P = K.P, m = K.muzzle(e.i), T0 = clamp(D / 560, 4.6, 7.4) * 1.12 * DF().rt, q = T0 * .5, tx = P.x + P.vx * q + rnd(-26, 26), tz = P.z + P.vz * q + rnd(-26, 26); K.shell({ sx: m[0], sy: m[1], sz: m[2], ex: tx, ey: 0, ez: tz, T: T0, H: D * .2, v: D / T0, dmg: 1, big: 1, dm: 2.3, ck: 2.6, cal: 2000, w: 7 }); K.rings.push({ x: tx, z: tz, r: 104, t: 0, T: T0 }); fx.bigflash(m[0], m[1], m[2], Math.cos(e.h), Math.sin(e.h), 1.5); K.B.fl = 1; W.shake = Math.max(W.shake, 1.2); Snd.at('giant', e.x, e.z, 1.4); e.rc = 1; e.vt = 0; after(1.4, () => { if (!e.dead) { e.open = 6; if (!K.B.op) { K.B.op = 1; lines([['CIC', '敵の砲、尾栓が開きました！　次の弾を込めています！'], ['砲雷長', '込めている間は撃てない。いまだ、撃て！']]); } } }); for (let i = 0; i < 10; i++) after(T0 + i * .02, () => { const a = rnd(6.28), r = rnd(60); fx.column(tx + Math.cos(a) * r, tz + Math.sin(a) * r, 1.6); }); }
  return {
    n: '島の砲', at: [.80, .36], way: [[.70, .42], [.75, .385], [.80, .36]], kt: 26, lb: [0, 46], date: '12 月 2 日　07 時 40 分', doc: ['第 6 段　島から都市を撃つ', '船も飛行機も使わずに、1,000 キロ先の町を撃つ。', '答え：島を 1 つ、砲の台座にする。', '備考：1 発撃つたびに、島が 2 センチ動く。'], no: '連護第 61 号', sky: 'cold', memo: ['射程 1,000 km', .845, .30, 1], isl: IS, mr: 2700, bf: 0, tag: t => t === K.B.bab && t.open > 0 && '尾栓が開いた', cpMax: 1,
    brf: [
      { t: '取られた大東島に、長さ 300 メートルの砲がある。射程は 1,000 キロ。九州の全部が届く。', at: [.84, .34], d: [['ring', [.863, .337], .022], ['txt', '砲', [.90, .345], 1, 30]] },
      { t: '福岡に、もう 4 発落ちた。1 発が 1 トンだ。次の 4 発は、明日の朝と見ている。', at: [.80, .38], d: [['line', [[.86, .345], [.66, .44]], 1]] },
      { t: '敵が周りに足した人工の島と合わせて、島は 5 つ。間に島が入れば、弾は当たらない。陰から陰へ走って、近づけ。', at: [.78, .37], d: [['way'], ['x', [[.80, .34], [.815, .36], [.825, .345]]]] }],
    ob: [['任務', '島の巨大砲バベルを壊す'], ['失敗', '自艦の沈没'], ['味方', '居候シリウス 6、管制員アルゴス 21']], gl: { 1: ['島の陰を伝って、バベルに近づく', '見えていると撃たれる。撃った直後、尾栓が開く'] },
    plan: { cap: '元の計画は砲身 156 m、口径 1 m。固定式で、完成しなかった。2 倍に引き伸ばし、向きを変えられるようにしてある。', t: 'スーパーガンの計画　1988 年', d: '砲身 156 m', draw: (...a) => (Op.babD ||= Hydra.lineArt(() => [[Giant.shape('babel'), -76, 11, 0, 0, 1], [Giant.shape('babbase'), -63, 0, 0, 0, 1]], 186, { y0: 0, v: [[1, .6, .3, .5]] }))(...a) },
    open() { W.islands(IS.map(([x, z, r, h], i) => ({ x, z, r, h, e: 1 }))); Object.assign(K.P, { x: -150, z: 60, h: 0, v: 36 }); W.U.uAmp.value = .45; babel(); }, bar: () => K.B.ph === 1 && !K.B.cine ? [K.B.vis ? 1 : .02, K.B.vis ? '　バベルから見えている' : '　島の陰に入っている'] : null, marks: () => K.B.bab && !K.B.bab.dead && K.B.bab !== K.B.lock ? [{ x: K.B.bab.x, z: K.B.bab.z, y: 150, n: 'バベル', br: 1 }] : [],
    ap() { const P = K.P, e = K.B.bab; if (P.x > e.x - 2350) return [e.x - 2000, P.z + (P.z > 200 ? -300 : 300)]; if (P.x < 1700) return [1800, 60]; return [e.x - 2000, 420]; },
    CINE: { bab(u) { const e = K.B.bab, w = sm(0, 1, u); K.cq.set(e.x - 560 + w * 160, 30 + w * 60, e.z + 420 - w * 160); K.cl.set(e.x - 60 - w * 60, 90 + w * 30, e.z); } },
    PH: {
      1: {
        goal: () => 'バベルを壊す',
        enter() {
          Q.solo(); Snd.music('low'); K.cine('in', 6.4); Q.seq([[1.2, [[L, '島の上に、構造物。長さ 310 メートル。煙突が、横に倒れているみたいです。'], [H, '大砲だ。昔、月まで弾を飛ばすと言って、本当に造りかけた男がいた。']]], [6.4, () => { K.cine('bab', 6); Snd.music('last', 1); }], [7.4, () => UI.card('固定砲・砲身 312 m', 'バベル')], [13, [[O, '島の陰を伝って近づく。最大戦速。見張り、砲口の火を見逃すな。']]], [16, () => { K.B.bab.cd = 3; }], [40, () => Q.wave([['haze', 2300, -300], ['haze', 2400, 500]], { x: K.P.x, z: K.P.z })], [64, [[X, '待て。……砲を避けているのは、どの艦だ。'], ['敵の砲員', 'ポラリスです！　艦影は、ポラリス！'], [X, '……沈めたはずだ。'], [H, 'おう。沈んだのは、俺の艦だ。']]], [84, () => { Q.wing(5, K.P.x + 1900, K.P.z - 1200); }], [120, () => Q.wave([['okoze', 1800, 700], ['ida', 1700, 300]], { x: K.P.x, z: K.P.z })]]);
        },
        kill(e) { const B = K.B; if (!e.boss2 || B.done) return; B.done = 1; e.dt = 0; B.b0 = 1; for (let i = 0; i < 9; i++) after(i * .5, () => { const p = K.loc(e, rnd(-60, 120), rnd(0, 60), rnd(-40, 40)); fx.boom(p[0], Math.max(20, p[1]), p[2], 3.6); Snd.at('blast', e.x, e.z, 1.2); }); K.E.filter(q => q !== e && !q.dead).forEach(q => { q.tru = 1; q.act = null; q.g = []; q.path = [[q.x + 3000, q.z]]; }); Snd.music(null, 3); after(1, () => K.cine('bab', 9)); after(9.4, () => K.go(2)); }
      },
      2: { goal: () => '', enter() { Q.calm([[L, '砲身、海に落ちました。敵影なし。……再確認する。敵影なし。'], [X, '……ポラリス 6。聞こえているな。'], ['ポラリス', 'カチ、カチ。'], [X, 'その音だ。10 年、忘れたことがない。'], [X, '……なぜ、少しだけ、遅い。'], [H, 'おい。いまのは、まずいんじゃないか。'], [O, '…………。']], 27, { c: ['08 時 30 分', '大東諸島'] }); } }
    }
  };
});

Op(22, (K, Q) => {
  const { L, H, O, X, W, say, lines, after, rnd, clamp, wrap } = K, WP = [[-200, 0], [520, 0], [900, -380], [1380, -640], [1700, -1060], [2280, -1120], [2700, -760], [3260, -800], [3620, -1240], [4300, -1300]], WD = 92;
  // 道の外に機雷を置く。道に近いほど密に
  const dist = (x, z) => { let m = 1e9; for (let i = 1; i < WP.length; i++) { const [a, b] = [WP[i - 1], WP[i]], dx = b[0] - a[0], dz = b[1] - a[1], u = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); m = Math.min(m, Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u)); } return m; };
  const LN = [[1, [L, '手帳、12 ページ。「灯標を過ぎたら、左」。……字が、本当に汚いです。'], [O, '取舵。ゆっくりだ。']], [2, [L, '「もう一度、左」。']], [3, [L, '「また左。舵を戻すな」。3 回続けて、左です。'], [O, 'あの人は、いつも左だった。']], [4, [L, '「ここだけ、右。船底が鳴る」。下線が引いてあります。'], [O, '面舵。測深、続けろ。']], [5, [L, '「次は、右にしたくなるが、左」。']], [6, [L, '「残り 1 マイル。急ぐな。みんな、ここで急ぐ」。'], [O, '……急ぐな。']], [7, [L, '「左、左。抜けたら、煙草を 1 本」。'], [O, '艦長は、煙草をやめて 8 年になる。']], [8, [L, '見えました。灯標です。抜けます。']]];
  return {
    n: '十年前の海図', night: 1, at: [.79, .64], way: [[.715, .575], [.75, .605], [.79, .64]], kt: 8, lb: [-20, 46], date: '12 月 6 日　02 時 00 分', no: '連護第 63 号', sky: 'night', memo: ['機雷 約 400', .775, .595, 1], kn: 1.25,
    brf: [
      { t: '敵の補給は、全部レーン泊地を通る。浮きドックを 40 基つないだ、浮かぶ港だ。裏口に、10 年前の機雷原がある。', at: [.78, .63], d: [['ring', [.79, .635], .03], ['txt', '通航不能', [.79, .59], 1]] },
      { t: '海図には「通航不能」とある。1 隻だけ、通った艦がある。……道筋は、艦長の手帳にしか残っていない。', at: [.77, .62], d: [['way']] },
      { t: '字が汚くて、副長でも半分しか読めないそうだ。読むのは、アルゴス 21 に任せろ。抜けたら、泊地の弾薬船を好きなだけ撃て。', at: [.77, .62], d: [] }],
    ob: [['任務', '艦長の手帳どおりに、機雷原を抜ける'], ['失敗', '自艦の沈没'], ['味方', '管制員アルゴス 21（読む係）']], gl: { 1: ['手帳の声どおりに、緑の線の間を進む', '機雷は、近づくまで見えない'], }, 
    open() { Object.assign(K.P, { x: -200, z: 0, h: 0, v: 12 }); K.I.thr = K.I.thrS = .4; W.U.uAmp.value = .3; W.dim(.75); let n = 0; for (let x = 420; x < 4350; x += 92) for (let z = -2050; z < 700; z += 92) { const a = x + rnd(-34, 34), b = z + rnd(-34, 34), d = dist(a, b); if (d > WD + 26 && d < 520 && Math.random() < (d < 230 ? .92 : .5)) { const e = Q.mine(a, b, { dmg: 190, tru: 1 }), st = e.stp; e.stp = (e, dt) => { if (Math.hypot(e.x - K.P.x, e.z - K.P.z) < 700) st(e, dt); }; n++; } } K.B.wi = 0; }, close() { W.dim(1); },
    tick(dt) { const B = K.B, P = K.P; if (B.ph !== 1) return; const i = B.wi || 0, seg = WP.slice(Math.max(0, i - 1), Math.min(WP.length, i + 3)); Q.lane(seg, WD, [.25, .75, .5], .42); for (const e of K.E) if (e.k === 'n' && !e.dead) { const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < 260 && !e.lt) e.lt = 1; } if (!B.cine) { P.kx += Math.sin(B.t * .21) * .5 * dt; P.kz += (1.1 + Math.sin(B.t * .13) * .9) * dt * .9; } },
    marks: () => K.B.ph === 1 ? [...K.E.filter(e => e.k === 'n' && !e.dead && Math.hypot(e.x - K.P.x, e.z - K.P.z) < 250).map(e => ({ x: e.x, z: e.z, y: 6, n: '機雷' })), ...(WP[(K.B.wi || 0) + 1] ? [{ x: WP[K.B.wi + 1][0], z: WP[K.B.wi + 1][1], y: 26, n: '次', br: 1, c: '#a9f0cf' }] : [])] : [], quiet: 1, bar: () => K.B.ph === 1 && !K.B.cine ? [clamp((K.P.x + 200) / 4500, 0, 1), `　手帳 ${12 + (K.B.wi || 0)} ページ`, 1] : null,
    ap() { const P = K.P; let b = 0, bd = 1e9; const L0 = []; for (let i = 1; i < WP.length; i++) { const [a, c] = [WP[i - 1], WP[i]], n = Math.max(1, Math.hypot(c[0] - a[0], c[1] - a[1]) / 40 | 0); for (let j = 0; j < n; j++) L0.push([a[0] + (c[0] - a[0]) * j / n, a[1] + (c[1] - a[1]) * j / n]); } L0.push(WP[WP.length - 1]); L0.forEach((p, i) => { const d = Math.hypot(p[0] - P.x, p[1] - P.z); if (d < bd) { bd = d; b = i; } }); const q = L0[Math.min(L0.length - 1, b + 4)]; return [q[0], q[1], { thr: .42 }]; },
    PH: {
      1: {
        goal: () => '手帳のとおりに進む',
        enter() { Q.solo(); Snd.music('dark', 2); K.cine('in', 6.4); Q.seq([[1.4, [[H, '読めるのか、それ。俺は 20 年、読めたことがない。'], [L, '……父の手紙は、いつもこの字でした。'], [O, '両舷前進、最微速。……読んでくれ。']]], [11, () => UI.tip('緑の線の間を進む。潮で流されるので、早めに舵を切る')]]); },
        step(dt) {
          const B = K.B, P = K.P; if (B.cine) return; const n = WP[B.wi + 1]; if (n && (Math.hypot(P.x - n[0], P.z - n[1]) < 210 || P.x > n[0] + 60)) { B.wi++; const q = LN.find(l => l[0] === B.wi); if (q) lines(q.slice(1)); if (B.wi === 5) after(9, () => { if (K.B === B && !B.over) lines([[H, 'どうした、当直士官。右に切りたそうな顔をしてるぞ。'], [O, '……切るな。'], ['ポラリス', 'カチ、カチ。']]); }); }
          const off = dist(P.x, P.z); if (off > WD + 10 && !B.of) { B.of = 1; UI.alert('道を外れた'); K.chat('off', 9, '見張り', ['正面、機雷！　近い！', '右に機雷、左にも機雷！　道を外れてます！']); } if (off < WD * .7) B.of = 0; if (P.x > 4180 && !B.done) { B.done = 1; Snd.music(null, 3); after(2, () => K.go(2)); }
        }
      },
      2: {
        goal: () => '', enter() {
          const B = K.B; B.tEnd = B.t; UI.fade(1); after(1.4, () => { if (K.B !== B) return; UI.fade(0); Snd.music('done', 2); K.put(K.P, { v: 9 }); Q.scene('two', [[H, '本当に抜けたな。……煙草、1 本くれ。'], [L, '続きが、あります。最後のページです。日付は……10 月 13 日。', () => UI.stage('her')], [O, '……前の日だ。', () => UI.stage('emp')], [L, '「当直の若いのは、右へ避ける。何度言っても、右だ」。', () => UI.stage('her')], [L, '「……直すな。あれは、あれでいい」。'], [L, '「北極星は、長い間に代わる。その時いちばん北にいる星を、そう呼ぶだけだ」。'], [O, '…………。', () => UI.stage('crew')], [L, '「俺の避け方は、もう全部、敵に知られている」。', () => UI.stage('her')], [H, '……あの野郎。知ってて、あの艦橋に立ってたのか。', () => UI.stage('two')], ['ポラリス', 'カチ、カチ。', () => UI.stage('crew')]], () => K.win(0), { solo: 1, a: .3, t: 2 }); });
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
    n: '猟犬の最後', at: [.68, .46], way: [[.76, .54], [.725, .50], [.68, .46]], kt: 22, lb: [0, 46], date: '12 月 11 日　16 時 00 分', no: '連護第 66 号', sky: 'dusk', cpMax: 1, need: [],
    brf: [
      { t: 'レーン泊地の帰り道に、1 隻だけ待っている艦がいる。ハウンド 1 だ。僚艦はいない。', at: [.68, .46], d: [['ship', [[.675, .455]], 2.4, 1]] },
      { t: '「ポラリス 6 と、1 対 1 で話がしたい」。……243.0 で、3 日前から同じ言葉を流している。', at: [.69, .47], d: [['txt', '？', [.655, .43], 1, 34]] },
      { t: '避けて通る道はある。行くかどうかは、君たちに任せる。', at: [.70, .48], d: [['way']] }],
    ob: [['任務', 'ハウンド 1 との決着'], ['失敗', '自艦の沈没'], ['味方', 'なし']], gl: { 1: ['ハウンド 1 と戦う', '敵は、あなたの避ける向きを読んで撃つ'], 2: ['いかだのそばで止まる', '……拾うかどうかは、任せる'] }, bf: 0,
    open() { Object.assign(K.P, { x: 0, z: 0, h: Math.PI + .3, v: 28 }); W.U.uAmp.value = .55; }, tick(dt) { Q.stepRafts(dt); if (K.B.ph === 2) W.dim(clamp(1 - K.B.pt / 200, .6, 1)); }, close() { W.dim(1); }, marks: () => K.B.ph === 2 ? Q.raftMarks() : [], saved() { K.B.got = 1; },
    PH: {
      1: {
        goal: () => 'ハウンド 1 と戦う',
        enter() {
          Q.solo(); Snd.music(null, .5); K.cine('in', 6.4); Q.seq([[1, [[E1, '来たか。部下は、全員降ろした。艦には、俺と、志願した 12 人だけだ。'], [H, 'まじめなやつだな。俺なら、酒でも積む。'], [E1, 'ポラリス。いや、名前のない艦へ。……答えなくていい。避け方を見せろ。']]], [6, () => { const [e] = Q.wave([['okoze', -1700, -350, { n: E1, hp: 4600, ace: 1, boss2: 1 }]], { x: K.P.x, z: K.P.z }); Object.assign(e, { act: duel, goal: null, rd: 0, vm: 36, tr: .27, val: 5000, mc: 1e9, keep: 1 }); e.g = e.g.slice(0, 2); for (const i of e.g) { i.edmg = 8; i.erl = 3; } K.B.h1 = e; Snd.music('duel', 1); }], [26, () => { const n = S.hb || [0, 0], t = n[0] + n[1]; say(E1, t > 6 && n[1] > n[0] * 1.3 ? '右、右、また右。……やはり、右だ。' : t > 6 && n[0] > n[1] * 1.3 ? '左か。……敵に合わせて、変えてきたな。' : '右も左も使う。……癖を、自分で消したか。'); }], [44, () => { K.B.stk = 0; }]]);
        },
        step() {
          const B = K.B, e = B.h1; if (!e || B.done) return; const k = e.hp / e.max; if (k < .62 && !B.p2) { B.p2 = 1; K.SY.cloud(e, 5); lines([[E1, 'いい腕だ。では、近くで話そう。'], ['ソーナー', '敵艦、増速！　突っ込んできます！'], [H, 'あいつ、楽しそうだな。']]); } if (k < .3 && !B.p3) { B.p3 = 1; lines([['CIC', '敵艦、火災。速力が落ちています。'], [E1, 'まだだ。……10 年前は、ここで諦めた。']]); }
          if (e.hp <= 2) { B.done = 1; e.act = null; e.g = []; e.tru = 1; e.vm = 0; K.sh = []; K.rings = []; K.ms = K.ms.filter(m => m.own); K.tp = []; Snd.music(null, 3); e.keep = 0; after(2.4, () => { K.hurt(e, 99, e.x, 8, e.z, { ally: 1 }); }); after(3, () => lines([[E1, '……機械室、全滅。志願した 12 人、全員離艦させた。'], [L, '艦長は。'], [E1, '艦長は、残るものだ。……あの人に、そう教わった。'], [O, 'あの人は、「残るな」と言っていました。10 年間、毎朝。']])); after(12, () => K.go(2)); }
        }
      },
      2: {
        goal: () => 'いかだのそばで止まる',
        enter() { const B = K.B, e = B.h1, x = e ? e.x : K.P.x + 500, z = e ? e.z : K.P.z; B.saved = 0; Snd.music('low', 3); const a = Math.atan2(z - K.P.z, x - K.P.x), d = Math.min(620, Math.max(300, Math.hypot(x - K.P.x, z - K.P.z))); Q.rafts([[K.P.x + Math.cos(a) * d + 40, K.P.z + Math.sin(a) * d, 12], [K.P.x + Math.cos(a + .35) * d, K.P.z + Math.sin(a + .35) * d, 1, { one: 1 }]]); say('見張り', 'いかだ、2 つ。……1 つは、1 人だけです。'); },
        step(dt) { const B = K.B; if (!Q.raftsLeft() && !B.done) { B.done = 1; Snd.music(null, 3); after(3, () => K.go(3)); } if (B.pt > 80 && !B.done) { B.done = 1; after(1, () => K.go(3)); } }
      },
      3: {
        goal: () => '', enter() {
          const B = K.B; B.tEnd = B.t; UI.fade(1); W.dim(.55); after(1.4, () => { if (K.B !== B) return; UI.fade(0); Snd.music('done', 2); K.put(K.P, { v: 8 }); Q.scene('crew', [[E1, '……今度も、右手だった。左の袖が、濡れていない。'], [E1, '若いな。……お前が、舵を。'], ['ポラリス', 'カチ、カチ。'], [E1, '艦長に、会わせてくれ。'], [O, '……そこに、います。', () => UI.stage('emp')], [E1, '…………。'], [E1, 'いつからだ。'], [O, '最初の朝から。'], [E1, '……では、この戦争で一度も、あの人とは戦っていなかったのか。'], [E1, '……そうか。……よかった。', () => UI.stage('him')], [L, '敵影なし。……再確認する。敵影、なし。', () => UI.stage('her')]], () => K.win(0), { solo: 1, a: 2.4, t: 2 }); });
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
    n: '空の巨人', at: [.61, .385], way: [[.52, .36], [.565, .37], [.61, .385]], kt: 24, lb: [0, 46], date: '12 月 15 日　11 時 00 分', doc: ['第 7 段　空を取る', '敵の飛行場は、奪うまで使えない。', '答え：飛行場ごと、飛ばしておく。', '備考：着陸できる場所が、まだない。'], no: '連護第 70 号', sky: 'polar', stp: 1, sal: 6, mcd: 6, weak: 1.9, cpMax: 2, foeWay: [[.90, .33], [.76, .35], [.64, .38]], foeT: '高度 250 m', tag: t => t.open > 0 && t.lft && '噴き出し口が開いた',
    brf: [
      { t: '沖縄の上空に、影が見つかった。雲ではない。翼幅 340 メートル。', at: [.80, .34], d: [['foe']] },
      { t: '計画書の第 7 段。無人機を腹に積んだまま、41 日降りてこない。', at: [.72, .36], d: [['ring', [.64, .38], .024]] },
      { t: 'こいつがいる限り、反攻の船は出せない。燃料切れは待っていられない。落とせ。', at: [.60, .38], d: [['way']] }],
    ob: [['任務', '空の空母ジズを落とす'], ['失敗', '自艦の沈没'], ['味方', '攻撃機 2 機、居候 2 名']], gl: { 1: ['後ろのエンジン 4 基を壊す', '真上を通る時、爆弾が 1 列に落ちる。列から横へ出る'], 2: ['翼の下の、揚力ジェットを壊す', '噴き出し口が開いた所だけ効く'] },
    plan: { cap: '元の案は翼幅 341 m、全長 171 m、離陸用のジェット 182 基。そのままの大きさで造られていた。', t: '原子力空中空母の案　1969 年', d: '翼幅 341 m', draw: (...a) => (Op.jizD ||= Hydra.lineArt(() => [[Giant.shape('jiz'), 0, 0, 0, 90, 1]], 430, { y0: 4, v: [[1, .2, .3, .5], [2, .57, .3, .5]] }))(...a) },
    open() { Object.assign(K.P, { x: 0, z: 0, h: -.2, v: 32 }); W.U.uAmp.value = .42; const e = jiz(); e.hid = 1; }, tick(dt) { step(dt); }, broke(q) { const e = K.Y; K.B.score += q.val; UI.pop(q.val); UI.mark(`${q.n} 破壊`, 1); K.B.sl = 1; fx.boom(q.x, q.y, q.z, 5); fx.boom(q.x, q.y + 8, q.z, 4); Snd.at('blast', q.x, q.z, 1.2); K.B.log.push({ t: K.B.t, x: q.x, z: q.z, n: q.n }); K.M.PH[K.B.ph].broke?.(q); }, marks: () => K.Y && !K.Y.dying && !K.Y.hid && !K.B.lock ? [{ x: K.Y.x, z: K.Y.z, y: K.Y.alt, n: 'ジズ', br: 1 }] : [],
    CINE: { jz(u) { const e = K.Y, c = Math.cos(e.h), s = Math.sin(e.h); if (u < .55) { K.cq.set(K.P.x - c * 60 + s * 60, 14, K.P.z - s * 60 - c * 60); K.cl.set(e.x, e.alt, e.z); } else { const a = e.h + 2.5 - u * .6; K.cq.set(e.x + Math.cos(a) * 330, e.alt + 70, e.z + Math.sin(a) * 330); K.cl.set(e.x, e.alt, e.z); } }, jfall(u, C) { const e = K.Y, a = e.h + 1.9 + C.t * .02; K.cq.set(e.x + Math.cos(a) * 520, 30 + C.t * 1.2, e.z + Math.sin(a) * 520); K.cl.set(e.x, Math.max(20, e.alt * .8), e.z); } },
    PH: {
      1: {
        goal: () => `エンジンを壊す　${K.Y.eng.map(q => q.hp > 0 ? '■' : '□').join('')}`,
        enter() {
          Q.solo(); Snd.music('wing'); K.cine('in', 6.4); Q.seq([[1.2, [[L, '方位 080、上空。影が、大きすぎます。雲だと思って、3 回、数え直しました。'], [H, '空に、島が浮いてるぞ。'], ['ハウンド 1', '……ジズだ。飛んでいるのを見るのは、俺も初めてだ。'], [H, 'おい、猟犬。居候は俺が先だぞ。シリウスは、犬の星だからな。']]], [6.2, () => { const e = K.Y; e.x = K.P.x + 900; e.z = K.P.z - 420; e.h = Math.atan2(K.P.z - e.z, K.P.x - e.x) + .25; e.alt = 215; e.hid = 0; e.md = 'away'; e.lp = 14; K.cine('jz', 7); Snd.music('fight', .7); }], [8.6, () => UI.card('空中空母・翼幅 341 m', 'ジズ')], [13.6, [[O, '対空戦闘。目標、後ろのエンジン。主砲と誘導弾で行け。'], ['砲雷長', '目標が大きすぎて、外す方が難しい。撃ちー方始め！']]], [34, () => { K.B.stk = 1; say(L, 'ガネット 2 機、到着。……並ぶと、虫みたいです。'); }], [70, [[X, '生きていたのは、認めよう。だが、空には手が届くまい。'], [H, '届いてるぞ。下手くそでも当たる大きさだ。']]]]);
        },
        broke() { const e = K.Y, n = e.eng.filter(q => q.hp > 0).length; if (n === 2) say('CIC', 'エンジン、残り 2 基。高度、落ちています。'); if (!n && !K.B.done) { K.B.done = 1; after(3, () => K.go(2)); } }
      },
      2: {
        goal: () => `揚力ジェットを壊す　${K.Y.lft.map(q => q.hp > 0 ? '■' : '□').join('')}`,
        enter(re) { const e = K.Y; e.hid = 0; for (const q of e.eng) q.hp = 0; if (re) { Q.solo(); K.B.stk = 1; e.x = K.P.x + 1000; e.z = K.P.z - 300; e.alt = 150; } e.md = 'low'; Snd.music('last', 1.5); lines([['見張り', '落ちてこない！　……下へ噴いて、浮いてます！'], ['ハウンド 1', '離陸用のジェットだ。182 基ある。長くは回せないが、エンジンがなくても浮ける。'], [O, '噴き出し口が、順番に開いている。開いた所を撃て。']]); Q.seq([[30, () => K.vampire(5, 1.4, 3200, { sp: .6, gap: .5, to: '下の海からも、来ました。' })]]); },
        broke() { const e = K.Y, n = e.lft.filter(q => q.hp > 0).length; if (n === 2) say(L, '1 か所、止まりました。傾いています。'); if (n === 1) say(X, '高度を取れ。……取れない？　なぜだ！'); if (!n && !K.B.done) { K.B.done = 1; e.dying = 1; e.dt = 0; K.B.ST = null; K.B.score += e.val; K.B.kills++; K.B.log.push({ t: K.B.t, x: e.x, z: e.z, n: e.n }); K.ms = K.ms.filter(m => m.own); K.sh = []; K.rings = []; K.E.filter(q => q.k === 'a' && !q.dead).forEach((q, i) => after(1 + i * .4, () => K.hurt(q, 999, q.x, q.alt, q.z, { ally: 1 }))); Snd.music(null, 2); after(1, () => K.go(3)); } }
      },
      3: { goal: () => '', enter() { K.B.tEnd = K.B.t; K.cine('jfall', 1e9, { hold: 1 }); after(1, () => say('見張り', '落ちます！　……海が、持ち上がる！')); after(15, () => Snd.music('done', 1)); after(15, () => lines([[L, '着水を確認。……浮いています。また、浮いています。'], [H, '連邦の物は、なんで全部浮くんだ。'], ['ハウンド 1', '沈むのが、いちばん怖いからだ。……俺たちの町は、海に浮いている。毎年 4 センチずつ、沈んでいる。'], [L, '敵影なし。……再確認する。敵影なし。']])); after(24, () => lines([[X, '……音の間隔だ。0.3 秒。本人より、0.3 秒だけ遅い。'], ['参謀', '司令……？'], [X, '艦橋の写真を、全部出せ。10 月 14 日の朝からだ。']])); after(40, () => K.win(0)); } }
    }
  };
});
