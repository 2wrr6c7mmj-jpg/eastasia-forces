// 第 3 章：作戦 14「砲撃潜水艦ケートス」、15「海底線の敷設」、16「夜間の遭遇戦」、17「スレイプニルの迎撃」、18「沖永良部島の撤収」
Op(14, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, tb, clamp, wrap, chat } = K, SC = 3;
  // 第 5 項：砲だけ海から出して撃ち、すぐ潜る艦
  function cetus(x, z) {
    const e = K.AS.spawn(x, z, { prey: 'P', n: 'ケートス', L: 90 * SC, B: 9 * SC, top: 28, hp: 2900 * DF().hp, max: 2900 * DF().hp, val: 6000, am: 1.7, dc: 0, rise: 17, big: '潜水艦にしては、音が大きすぎます。', nz: 1.3, boss2: 1, keep: 1160 * DF().hp }), r = e.s.root; r.children[0].visible = false; const b = Giant.mesh('cetus', '#363e3c', SC), gg = new T.Group(), gm = Giant.mesh('cetgun', '#363e3c', SC); gg.position.set(12 * SC, 5.8 * SC, 0); gg.add(gm); r.add(b, gg); e.s.mat.dispose(); e.s.mat = b.material; gm.material = b.material; e.gg = gg; e.i = { o: gg, muzzle: 14.2 * SC, h: 0 }; e.md = 'go'; e.mt = 6; e.brain = brain; K.B.ket = e; return e;
  }
  function shot(e, n = 2) { const P = K.P, q = 5; K.lob(e, e.i, P.x + P.vx * q * rnd(.4, .9) + rnd(-18, 18), P.z + P.vz * q * rnd(.4, .9) + rnd(-18, 18), { n, r: 84, dm: 1.05, ck: 1.5 }); W.shake = Math.max(W.shake, .7); K.B.fl = .8; Snd.at('giant', e.x, e.z, .8); const c = Math.cos(e.h), s = Math.sin(e.h); for (let i = 0; i < 12; i++) fx.spray(e.x + c * 70 + rnd(-20, 20), 2, e.z + s * 70 + rnd(-20, 20), c * rnd(4, 20), rnd(6, 20), s * rnd(4, 20), 2.6); }
  function brain(e, dt, g, d, be) {
    const B = K.B; e.mt -= dt; e.gg.rotation.z = .16; e.noisy = Math.max(e.noisy || 0, e.md === 'rise' ? 2 : 0);
    if (e.md === 'go') { const a = Math.atan2(e.z - K.P.z, e.x - K.P.x) + e.side * .5, tx = K.P.x + Math.cos(a) * 1350, tz = K.P.z + Math.sin(a) * 1350; if (e.mt < 0 && d > 700 && d < 2100 && !B.cine) { e.md = 'rise'; e.mt = 5.4; lines([['ソーナー', `注排水音！　方位 ${tb(e.x, e.z)}。浮上してきます！`]]); } return [Math.atan2(tz - e.z, tx - e.x), 24, 95]; }
    if (e.md === 'rise') { if (e.mt < 0) { e.md = 'up'; e.mt = 9; e.sf = 0; UI.alert('砲身が出た'); Snd.play('alarm'); if (!B.s1) { B.s1 = 1; lines([['見張り', `${brg(e.x, e.z)}、海面に砲身！　砲身だけが水面に出ています！`], [H, '助かった連中の言ってたとおりだ。あれが輸送船を沈めたんだな。']]); } } return [be, 9, 13]; }
    if (e.md === 'up') { e.det = 1.25; e.hold = 1; e.open = .3; if (!e.sf && e.mt < 6.2 && Math.abs(wrap(be - e.h)) < .5) { e.sf = 1; shot(e); if (B.s1 === 1) { B.s1 = 2; lines([['CIC', '弾着、90 センチ級。砲身を視認、類別サートサブ。目標、潜航しました。'], [O, '百年前に、大砲を積んだ潜水艦があった。砲身だけ水面に出して撃ち、すぐ潜る使い方だ。'], [O, '浮上の前に、さっきと同じ排水音がするはずだ。ソーナー、聞こえたらすぐ報告しろ。']]); UI.tip('砲身が水面に出ている間は、主砲でも攻撃できる。そこが弱点'); } } if (e.mt < 0) { e.md = 'go'; e.mt = rnd(13, 17); e.side *= -1; e.open = 0; } if (Math.random() < dt * 30) { const [x, , z] = K.loc(e, rnd(-10, 50), 0, 0); fx.wash(x, z); } return [be, 6, 13]; }
  }
  // 潜れなくなったあと：浮いたまま撃ち合う
  function surf(e, dt) {
    const B = K.B, P = K.P, r = e.s.root; if (e.dead) { e.dt += dt; e.dp += dt * (1.4 + e.dt * .5); e.v *= Math.exp(-dt * .5); r.rotation.set(0, -e.h, 0); r.rotateZ(-Math.min(.5, e.dt * .035)); r.position.set(e.x, -e.dp, e.z); for (let i = 0; i < 2; i++) if (Math.random() < dt * 16) { const p = K.loc(e, rnd(-60, 100), 0, rnd(-12, 12)); fx.puff(p[0], 3, p[2], W.C.white, rnd(8, 15), 4, rnd(4, 14)); } if (e.dt > 26) e.gone = 1; return; }
    const d = Math.hypot(P.x - e.x, P.z - e.z), be = Math.atan2(P.z - e.z, P.x - e.x), want = d > 1500 ? be : be + e.side * .75; if (!B.cine) { e.h += clamp(wrap(want - e.h), -.075 * dt, .075 * dt); e.v += (15 - e.v) * dt * .3; } e.dp += (3 - e.dp) * dt * .7; e.alt = -e.dp; e.vx = Math.cos(e.h) * e.v; e.vz = Math.sin(e.h) * e.v; e.x += e.vx * dt; e.z += e.vz * dt; r.visible = true; r.position.set(e.x, -e.dp + Math.sin(B.t * .7) * .6, e.z); r.rotation.set(0, -e.h, 0); r.rotateZ(.02 + Math.sin(B.t * .5) * .008); const w = clamp(wrap(be - e.h), -.42, .42); e.ga = (e.ga || 0) + clamp(w - (e.ga || 0), -.4 * dt, .4 * dt); e.gg.rotation.set(0, -e.ga, 0); e.gg.rotateZ(.13);
    for (const s of [-1, 1]) if (Math.random() < dt * 26) { const p = K.loc(e, rnd(60, 125), 0, s * rnd(5, 12)); fx.spray(p[0], 1.5, p[2], e.vx * .3 + rnd(-4, 4), rnd(2, 6), e.vz * .3 + rnd(-4, 4), 1.8); } if (Math.random() < dt * 9) { const p = K.loc(e, rnd(-60, 20), 0, 0); fx.burn(p[0], 9, p[2], 1.1); } if (B.over || B.cine) return;
    e.cd = (e.cd ?? 3) - dt; if (e.cd < 0 && Math.abs(wrap(be - e.h - e.ga)) < .12 && d < 2900) { e.cd = e.hp < e.max * .2 ? 5.6 : 7.4; shot(e, 3); after(.7, () => { if (!e.dead) e.open = 4; }); } e.td = (e.td ?? 9) - dt; if (e.td < 0 && d < 1500) { e.td = 17; K.fish(e, P, 3); }
  }
  return {
    n: '砲撃潜水艦ケートス', asw: 1, at: [.83, .50], way: [[.70, .43], [.765, .46], [.83, .50]], kt: 10, lb: [0, 46], date: '11 月 6 日　12 時 10 分', doc: ['第 5 段　船を沈めて、兵糧を断つ', '九州向けの海上輸送を 20 日間止める。', '手段：大口径砲を積んだ潜水艦 1 隻を、大陸棚の縁に置く。', '問題点：潜航中は射撃の観測ができない。撃つ時は、砲身が水面に出る深さまで上がる必要がある。'], no: '連護第 41 号', sky: 'polar', memo: ['水深 200 m', .885, .47], cpMax: 2, mr: 3000,
    brf: [
      { t: '大陸棚の縁で、輸送船が 2 隻続けて沈められた。2 隻とも、付近に敵の水上艦や航空機は見えなかったと報告していた。', at: [.82, .49], d: [['x', [[.80, .485], [.845, .515]]]] },
      { t: '救助した乗員は全員、海中から大口径の砲弾が飛んできたと話している。', at: [.83, .50], d: [['txt', '？', [.825, .475], 1, 34]] },
      { t: '敵の計画書の第 5 段に当たる艦と見ている。船が止まると、九州の燃料と食料は 20 日でなくなる。ソーナーで探して、沈めてもらいたい。', at: [.82, .49], d: [['way'], ['ring', [.83, .50], .026]] }],
    ob: [['任務', '海の中から撃ってくる艦を見つけて沈める'], ['失敗', '自艦の沈没'], ['味方', '護衛艦シリウス、哨戒ヘリ、管制員アルゴス 21']],
    gl: { 1: ['海の中から撃ってくる艦を探す', '浮上の前に排水音がする。砲身が出ている間は主砲でも攻撃できる'], 2: ['ケートスを沈める', 'もう潜航できない。主砲と誘導弾で攻撃する'] },
    plan: { cap: '元になったのは、305 mm 砲 1 門を積んだ全長 90 m の潜水艦。連邦は 3 倍の大きさで造っていた。', t: '砲撃潜水艦　1918 年', d: '全長 90 m', draw: (...a) => (Op.cetD ||= Hydra.lineArt(() => [[Giant.shape('cetus'), 0, 0, 0, 0, 1], [Giant.shape('cetgun'), 12, 5.8, 0, 0, 1]], 100, { y0: 0 }))(...a) },
    tag: t => t === K.B.ket && t.open > 0 && '弱点', open() { Object.assign(K.P, { x: 0, z: 0, h: 0, v: 14 }); K.W.U.uAmp.value = .42; }, marks: () => { const e = K.B.ket; return [...K.AS.lt.filter(m => m.a === K.P).map(m => ({ x: m.x, z: m.z, y: 3, n: '魚雷', c: '#a9f0cf' })), ...(e && !e.dead && e.k === 'u' && (e.md === 'rise' || e.md === 'up') && e !== K.B.lock ? [{ x: e.x, z: e.z, y: 26, n: e.md === 'up' ? '砲身' : '注排水音', br: 1 }] : [])]; },
    CINE: { ket(u) { const e = K.B.ket, a = e.h + 2.5 - u * .5; K.cq.set(e.x + Math.cos(a) * 250, 14 + u * 16, e.z + Math.sin(a) * 250); K.cl.set(e.x, 14, e.z); } },
    PH: {
      1: {
        goal: () => '海の中から撃ってくる艦を探す',
        enter() { const P = K.P; Snd.music('dark', 2); K.cine('in', 6.4); K.I.thr = K.I.thrS = .3; Q.seq([[1.3, [[L, '水上と空中に目標はありません。水中は、こちらの表示では分かりません。'], ['ソーナー', '水中はソーナーで捜索します。雑音を減らしたいので、速力を落としてもらえますか。'], [O, '両舷前進、最微速。']]], [7, () => cetus(P.x + 1700, P.z - 700)], [48, () => K.AS.spawn(P.x - 1500, P.z + 1300, { prey: 'P', t: 18 })]]); },
        step() { const e = K.B.ket; if (e && !e.dead && e.hp <= e.max * .4 + 2 && !K.B.done) { K.B.done = 1; after(1.6, () => K.go(2)); } }
      },
      2: {
        goal: () => 'ケートスを沈める',
        enter(re) {
          const B = K.B; if (re) { cetus(K.P.x + 1300, K.P.z - 300); B.ket.hp = B.ket.max * .4; } const e = B.ket; e.brain = null; e.keep = 0; e.k = 'l'; e.stp = surf; e.open = 0; e.nom = 1; e.top = 30; e.cd = 4; e.g = []; e.det = 0; K.cine('ket', 7); Snd.music(null, .5);
          Q.seq([[.4, [['ソーナー', '船体のきしむ音。潜航できなくなったようです。浮上してきます！']]], [.6, () => Snd.music('last', 1)], [2.4, () => UI.card('砲撃潜水艦・全長 270 m', 'ケートス')], [7.4, [[H, 'もう潜れないみたいだな。シリウスも撃つぞ。'], ['砲雷長', '対水上戦闘。目標、浮上した規格外艦。主砲、誘導弾、攻撃始め。']]], [22, [['参謀', '司令、ケートスが潜航不能になりました。九州行きの船団も、また動き始めています。'], [X, '船を止められないと、先に食料がなくなるのはこちらだ。近くのミサイル艇を援護に回してくれ。']]], [34, () => { Q.wave([['haze', 1700, -900], ['haze', 1500, -1200]], { x: K.P.x, z: K.P.z }); say('CIC', 'ミサイル艇 2、接近中。敵潜水艦の援護と見られます。'); }]]);
        },
        kill(e) { const B = K.B; if (!e.boss2 || B.done) return; B.done = 1; for (let i = 0; i < 8; i++) after(i * .45, () => { const p = K.loc(e, rnd(-90, 90), 0, rnd(-12, 12)); fx.boom(p[0], 10, p[2], 3); fx.column(p[0], p[2], 1); Snd.at('blast', p[0], p[2], .8); }); K.E.filter(q => q !== e && !q.dead).forEach(q => { q.path = [[q.x + 3000, q.z - 2000]]; q.g = []; q.act = null; q.tru = 1; }); Snd.music(null, 3); after(6, () => K.go(3)); }
      },
      3: { goal: () => '', enter() { Q.calm([['ソーナー', '圧壊音を聴知。ほかに潜水艦の音はありません。'], [L, '水上と空中にも、目標はありません。'], [H, 'アルゴス、個別系で少しいいか。お前の親父さんな、昼飯のあとは必ず船酔いしてたんだよ。'], [L, 'そうなんですか。家では一度も聞いたことがないです。'], [H, '艦長だから、乗員には言えなかったんだろ。俺にはよくこぼしてた。'], [L, 'ありがとうございます。今度、ほかの話も聞かせてください。']], 27, { c: ['13 時 30 分', '大陸棚の縁　水深 200 m'] }); } }
    }
  };
});

Op(15, (K, Q) => {
  const { L, H, O, X, W, say, lines, after, rnd, brg, clamp } = K, DN = 'スパイダー', END = 2250;
  return {
    n: '海底線の敷設', asw: 1, at: [.295, .705], way: [[.325, .635], [.312, .67], [.295, .705]], kt: 8, lb: [0, 46], date: '11 月 8 日　07 時 00 分', no: '連護第 44 号', sky: 'dawn', gauge: '敷設艦', memo: ['海底線', .345, .725],
    brf: [
      { t: '九州と種子島の間に、海底電話線を敷く。通信衛星は全部壊され、中継塔の電波は敵に傍受されている。', at: [.29, .70], d: [['line', [[.335, .63], [.315, .69], [.245, .757]], 0, 0]] },
      { t: '敷設艦スパイダーは、線を出している間は針路も速力も変えられない。攻撃を避けられないので、護衛が要る。', at: [.30, .69], d: [['ship', [[.285, .715]], 2.2], ['way']] },
      { t: '敵は、無人機と潜水艦で同時に攻撃してくると見ている。開通したら、私からその回線で連絡する。', at: [.29, .71], d: [['ring', [.285, .715], .024]] }],
    ob: [['任務', '敷設艦スパイダーを、陸揚げ点まで守る'], ['失敗', 'スパイダーの沈没、または自艦の沈没'], ['味方', '護衛艦シリウス、哨戒ヘリ、敷設艦スパイダー']],
    gl: { 1: ['敷設艦スパイダーを守る', '潜水艦は「ヘリ」と「アスロック」、無人機は主砲、誘導弾は「迎撃弾」で防ぐ'] },
    open() { Object.assign(K.P, { x: -80, z: 260, h: 0, v: 18 }); K.I.thr = K.I.thrS = .5; W.U.uAmp.value = .4; const d = Foe.make('donau'), f = K.friend(d, 0, 0, { n: DN, v: 13.5, vm: 13.5, hp: 760, max: 760, path: [[9000, 0]] }); K.B.dn = f; },
    tick(dt) { const f = K.B.dn; if (!f || f.dead) return; const a = K.loc(f, -f.L * .5 - 8, 7, 0); let p = a; for (let i = 1; i <= 6; i++) { const u = i / 6, n = [a[0] - 26 * u * u, a[1] - 11 * u, a[2]]; W.line(...p, ...n, .34, .06, .06, .06, 1); p = n; } if (Math.random() < dt * 12) fx2(p); }, bar: () => K.B.ph === 1 && !K.B.cine ? [clamp(K.B.dn.x / END, 0, 1), `　陸揚げ点まで ${(Math.max(0, END - K.B.dn.x) / 1852).toFixed(1)} マイル`, 1] : null,
    marks: () => [...(K.B.dn && !K.B.dn.dead ? [{ x: K.B.dn.x, z: K.B.dn.z, y: 44, n: DN, c: '#7fd0ff', v: K.B.dn.hp / K.B.dn.max }] : []), ...K.AS.lt.filter(m => m.a === K.P).map(m => ({ x: m.x, z: m.z, y: 3, n: '魚雷', c: '#a9f0cf' }))],
    hitF(f) { const B = K.B; B.gauge = f.hp / f.max * 100; UI.portHit(); K.chat('dn', 11, DN, ['甲板に穴が開いたけど、線は切れてない。作業を続けるよ。', '後部に被弾した。積んである線は無事だから、このまま進むよ。']); }, lostF() { K.fail('敷設艦が沈んだ'); },
    ap() { const f = K.B.dn; return Q.subs() || K.left() ? null : [f.x + 200, f.z + 320]; },
    PH: {
      1: {
        goal: () => '敷設艦スパイダーを守る',
        enter() {
          const f = K.B.dn, sp = (x, z, o) => K.AS.spawn(f.x + x, f.z + z, o); Snd.music('morning', 2); K.cine('in', 6.4); Q.seq([[1.4, [[DN, '護衛艦ポラリス、こちら敷設艦スパイダー。もう線を 40 キロ出してる。舵も速力も変えられないから、護衛を頼むね。'], [O, '了解しました。線が切れた場合は、どうなりますか。'], [DN, '海の底から拾い上げて、つなぎ直しだよ。来週までかかるね。'], [H, 'そりゃ大変だ。シリウスは反対側に付くぞ。']]], [9, () => { sp(1500, -950, { t: 24 }); }], [22, () => sp(1900, 900, { t: 20 })],
          [34, () => { Q.wing(5, f.x + 1900, f.z - 1500, f); lines([[L, `無人機 ${Q.wn(5)}、方位 040。潜水艦と同時に攻撃してくるようです。`], [O, 'ソーナーとヘリは潜水艦の捜索を続けろ。主砲は無人機を撃て。']]); Snd.music('strait', 2); }], [58, () => K.vampire(6, -.7, 3300, { at: f, sp: .6, gap: .5, to: '目標は敷設艦です。' })], [78, () => { sp(1500, -300, { t: 14 }); Q.wave([['ida', 1900, 1000], ['haze', 2100, 700]], { x: f.x, z: f.z, g: () => f }); say(X, '敷設艦を先に狙え。電話線がつながると、九州と島の部隊が連携してくる。'); }], [102, () => { Q.wing(6, f.x + 1500, f.z + 1700, f); say(L, `無人機 ${Q.wn(6)}、方位 140。こちらも敷設艦に向かっています。`); }], [122, () => K.vampire(6, 2.4, 3300, { sp: .8, gap: .4, f: .5, to: '後方からの攻撃です。' })]]);
        },
        step() { const B = K.B, f = B.dn; if (f.x > END && !B.done) { B.done = 1; lines([[DN, '陸揚げ点に着いたよ。線もつながった。護衛してくれて助かったよ。']]); Snd.play('horn'); for (const e of K.E) if (!e.dead) { e.tru = 1; e.goal = null; e.act = null; e.brain = null; e.g = []; e.path = [[e.x + 4000, e.z - 900]]; if (e.k === 'u') e.st = 'flee', e.t = 99, e.fh = 0; } K.ms = K.ms.filter(m => m.own); K.tp = K.tp.filter(t => !t.foe); Snd.music(null, 3); after(5, () => K.go(2)); } }
      },
      2: {
        goal: () => '', enter() {
          const B = K.B; B.tEnd = B.t; K.sh = []; K.ms = []; K.tp = []; K.rings = []; UI.fade(1); after(1.3, () => { if (K.B !== B) return; UI.fade(0); Snd.music('done', 2); K.put(K.P, { v: 9 }); K.I.thr = K.I.thrS = .2; Q.scene('two', [['ポセイドン', 'ポラリス、聞こえるか。海底線の電話だから、連邦に傍受される心配はない。'], [O, 'はい、よく聞こえます。'], ['ポセイドン', '敵の計画は、いま 13 日遅れていると見ている。押収した計画書では、遅れの理由はどれも「ポラリス 6」だった。敵は、艦長がまだ生きていると思っている。'], [O, '分かりました。無線では、これまでどおり艦長がいることにして話します。'], ['ポセイドン', 'そうしてもらいたい。当直士官もそこにいるな。休みは取れているか。'], ['ポラリス', 'カチ、カチ。', () => UI.stage('crew')], [L, 'すみません。無線で声を出さないように言われているので、電話でも同じ返事をしたみたいです。', () => UI.stage('her')], ['ポセイドン', 'この回線なら声で答えて大丈夫だ。今後もこれで連絡する。', () => UI.stage('two')]], () => K.win(0), { solo: 1, a: .4, t: 2 }); });
        }
      }
    }
  };
  function fx2(p) { K.fx.wash(p[0], p[2]); }
});

Op(16, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, tb, clamp } = K, E1 = 'ハウンド 1', HN = [E1, 'ハウンド 2', 'ハウンド 3'];
  const pack = l => { const r = Q.wave(l.map(([x, z, n]) => ['okoze', x, z, { n: HN[n], hp: [1500, 950, 950][n], ace: 1, rd: 950, vm: 30, hn: n, keep: n ? 0 : 560 }]), { x: K.P.x, z: K.P.z }); for (const e of r) { e.g = e.g.slice(0, 2); for (const i of e.g) { i.edmg = 8; i.erl = 3.4; } e.dk = 1; e.fl = 0; } return r; };
  // 灯を消した艦は、撃った時・照らした時・近い時だけ見える
  function dark(dt) { const P = K.P; for (const e of K.E) { if (!e.dk || e.dead) continue; const cd = e.g && e.g.length ? Math.max(...e.g.map(i => i.cd)) : 0; if (cd > (e.pcd || 0) + .5) { e.fl = 2.6; e.lx = e.x; e.lz = e.z; e.lt = K.B.t; K.B.last = { x: e.x, z: e.z, t: K.B.t }; } e.pcd = cd; e.fl -= dt; const d = Math.hypot(e.x - P.x, e.z - P.z); e.tru = !(e.fl > 0 || K.lit(e.x, e.z) > .2 || d < 480 || e.lamp); } }
  return {
    n: '夜間の遭遇戦', night: 1, at: [.60, .43], way: [[.70, .49], [.655, .455], [.60, .43]], kt: 14, lb: [0, 46], date: '11 月 11 日　23 時 20 分', no: '連護第 47 号', sky: 'night', memo: ['灯火管制', .655, .40], jam: () => K.B.ph === 1,
    brf: [
      { t: 'ハウンド隊がまた出てきた。沈んだ分に新しい艦が入って、3 隻に戻っている。隊長は前回と同じハウンド 1 だ。船団の航路で待ち伏せている。', at: [.60, .43], d: [['line', [[.54, .36], [.585, .41]], 1], ['txt', 'ハウンド 3 隻', [.53, .345], 1]] },
      { t: '敵は灯火を全部消して、レーダーも止めている。発砲すれば、砲炎で位置が分かる。', at: [.60, .42], d: [['ring', [.60, .42], .028]] },
      { t: '照明弾を使って探してもらいたい。ただし、照らしている間は敵からもこちらが見える。', at: [.61, .44], d: [['way']] }],
    ob: [['任務', 'ハウンド隊 3 隻を退ける'], ['失敗', '自艦の沈没'], ['味方', '護衛艦シリウス、管制員アルゴス 21']],
    gl: { 1: ['灯火を消したハウンド隊を探して撃つ', '「照明弾」で照らすか、敵が撃った時の砲炎で位置を確かめる'], 2: ['ハウンド 1 が灯火をつけて止まった', '攻撃する時は撃つ。待つ時は、救助が終わるまで撃たない'] },
    open() { Object.assign(K.P, { x: 0, z: 0, h: 2.6 - Math.PI }); W.U.uAmp.value = .45; }, tick(dt) { dark(dt); Q.stepRafts(dt); if (K.B.lp) for (const l of K.B.lp) { const e = l.e, p = K.loc(e, l.x, l.y, l.z); Object.assign(l.l, { x: p[0], y: p[1], z: p[2] }); } }, close() { K.B.lp && K.B.lp.forEach(l => W.lampOff(l.l)); },
    marks: () => K.B.ph === 1 ? K.E.filter(e => e.dk && !e.dead && e.tru && e.lt != null && K.B.t - e.lt < 9).map(e => ({ x: e.lx, z: e.lz, y: 24, n: '砲炎', a: clamp(1.3 - (K.B.t - e.lt) / 9, .4, 1), br: 1 })) : Q.raftMarks(),
    ap() { return null; },
    PH: {
      1: {
        goal: () => `ハウンド隊と戦う　残り ${K.left()}`,
        enter() {
          Snd.music('dark'); K.cine('in', 6.4); Q.seq([[1.2, [[L, 'ESM、レーダー波 3 を探知。いま 3 つとも消えました。電波を止めて待ち伏せています。'], [O, '本艦も灯火とレーダーを止める。甲板での喫煙も禁止する。'], [H, 'シリウス、了解。そっちが見えないから、ぶつからないように間を空けるぞ。']]], [5, () => pack([[1500, -500, 0], [1700, 500, 1], [1200, 1100, 2]])], [9, () => UI.tip('「照明弾」は、狙っている方向の上空で開いて、海面を照らす')], [14, () => Snd.music('duel', 2)], [40, () => K.vampire(5, 2.2, 3000, { sp: .5, gap: .5, to: '発射した艦は、まだ見えません。' })], [70, () => { say(E1, 'ハウンド 1 より各艦。ポラリスは右へ避けることが多い。前回の交戦で確認した。右寄りに撃て。'); K.B.aim = 1; }]]);
        },
        step() { const B = K.B, h = K.E.find(e => e.hn === 0); if (h && !h.out && h.hp <= h.keep + 1) { h.out = 1; h.dk = 0; h.tru = 1; h.g = []; h.act = null; h.path = [[h.x + 1900, h.z - 700, 200], [h.x + 2600, h.z]]; say(E1, 'ハウンド 1、砲塔に被弾。いったん後退する。'); } const n = K.E.filter(e => e.hn > 0 && !e.dead).length; if (B.pt > 12 && !n && !B.done) { B.done = 1; after(6, () => K.go(2)); } },
        kill(e) { if (e.hn > 0) { K.B.w = [e.x, e.z]; after(4, () => say(e.n, '総員、離艦。いかだの灯火はつけるな。まだ撃たれるおそれがある。')); } }
      },
      2: {
        goal: () => K.B.ans ? '' : '攻撃するか、待つかを選ぶ',
        enter(re) {
          const B = K.B; let h = K.E.find(e => e.hn === 0 && !e.dead); const w = B.w || [K.P.x + 900, K.P.z]; if (!h) h = pack([[900, -200, 0]])[0]; K.sh = []; K.ms = K.ms.filter(m => m.own); K.rings = []; B.h1 = h; Object.assign(h, { dk: 0, tru: 0, nof: 1, lamp: 1, act: null, g: [], goal: null, path: null, keep: 60, vm: 3 }); const a = Math.atan2(K.P.z - w[1], K.P.x - w[0]), d = 720; if (Math.hypot(w[0] - K.P.x, w[1] - K.P.z) < 500 || Math.hypot(w[0] - K.P.x, w[1] - K.P.z) > 1400) { w[0] = K.P.x + Math.cos(K.P.h + .5) * d; w[1] = K.P.z + Math.sin(K.P.h + .5) * d; } K.put(h, { x: w[0] + 70, z: w[1] + 50, h: a + 1.4, v: 2 }); h.max = Math.max(h.max, 1); B.h0 = h.hp; Q.rafts([[w[0] - 10, w[1] - 20, 9, { foe: 1 }], [w[0] - 60, w[1] + 40, 7, { foe: 1 }], [w[0] + 40, w[1] - 80, 6, { foe: 1 }]]);
          B.lp = [[-40, 26, 0], [-12, 30, 0], [18, 28, 0], [44, 18, 0]].map(([x, y, z]) => ({ e: h, x, y, z, l: W.lamp(0, 0, 0, 230, [2.3, 2.1, 1.6]) })); Snd.music(null, 1); h.brain = 0; h.R = 9e9; Q.seq([[.8, [['見張り', `${brg(h.x, h.z)}、灯火！　敵艦が灯火を全部つけました。停止します！`], [E1, 'ハウンド 1 より、連合の護衛艦へ。部下が海に出ています。救助が終わるまで、こちらからは撃ちません。'], [H, '撃てば沈められるけど、向こうは救助中だ。当直士官、どうするかはお前が決めてくれ。']]], [2, () => Snd.music('low', 2)], [34, () => end(1)]]);
          function end(m) { if (B.ans) return; B.ans = m; S.mc = m; save(); K.go(3); } B.end = end;
        },
        step(dt) { const B = K.B, h = B.h1; if (B.ans) return; h.v = 2; h.vm = 2; h.h += 0; if (h.hp < B.h0 - 40) { B.shotd2 = 1; for (const l of B.lp) W.lampOff(l.l); B.lp = null; h.tru = 1; h.nof = 0; h.path = [[h.x + 3000, h.z - 900]]; h.vm = 40; K.SY.cloud(h, 4); for (const r of B.rf) if (!r.ok) { r.ok = 1; r.m.visible = false; if (r.l) W.lampOff(r.l); } B.end(2); } }
      },
      3: {
        goal: () => '', enter() {
          const B = K.B, m = B.ans === 1; K.E.forEach(e => { e.act = null; e.g = []; if (e.hn === 0) e.tru = 1; }); Q.calm(m ? [[E1, '22 名、全員を引き上げました。ありがとうございました。'], [E1, '確認したいことがあります。ポラリス 6 は左へ避ける人でしたが、そちらは今日も右でした。'], [E1, 'あの人は、救助を待つ時に機関も止めていました。いま指揮しているのは、どなたですか。'], ['ポラリス', 'カチ、カチ。'], [E1, '答えられないなら、結構です。ハウンド 1、離脱します。'], [H, '艦長が代わったって、気付いてるな。'], [L, 'いまの質問に、答えなくてよかったんですか。'], [O, '答えると、艦長が亡くなったと認めることになります。司令には、海底線の電話で報告します。']] : [[E1, 'ハウンド 1、離脱します。交戦中なので、撃たれたことに抗議はしません。'], [E1, 'ただ、ポラリス 6 は、救助中の艦は撃ちませんでした。いま指揮しているのは、どなたですか。'], ['ポラリス', 'カチ、カチ。'], [H, '艦長が代わったって、気付いてるな。'], [L, 'いまの質問に、答えなくてよかったんですか。'], [O, '答えると、艦長が亡くなったと認めることになります。司令には、海底線の電話で報告します。']], m ? 34 : 25, { c: ['00 時 40 分', '交戦終了'], o: m && B.h1 && !B.h1.dead ? B.h1 : null, d: m ? 300 : 0, y: 16 });
        }
      }
    }
  };
});

Op(17, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, tb, clamp, wrap, sm } = K, S0 = 2, LIM = 215, EN = [[-55, 9.8, 13, '左外'], [-25, 16.4, 15.4, '左内'], [25, 16.4, 15.4, '右内'], [55, 9.8, 13, '右外']], PRS = [[19, 17.4, 15.4], [31, 15.4, 15.4], [43, 13, 15.4], [55, 9.8, 13]];
  function pel() {
    const g = Q.put(new T.Group()), b = Giant.mesh('peli', '#7c8687', S0), ps = []; g.add(b); for (const z of [-1, 1]) for (const [w, f, y] of PRS) { const p = Giant.mesh('pprop', '#3b4042', S0); p.position.set((f + 4.4) * S0, y * S0, z * w * S0); p.w = z * w; g.add(p); ps.push(p); }
    const e = { k: 'l', x: 4200, z: -900, h: Math.PI, v: 118, vx: 0, vz: 0, alt: 6, hp: 9e9, max: 9e9, L: 122 * S0, B: 150 * S0, top: 40, sc: 1, val: 6000, n: 'スレイプニル', round: 1, fires: [], roll: 0, md: 'in', off: 520, s: { root: g, tilt: g, mat: b.material, items: [], place() { }, dispose() { W.scene.remove(g); } }, ps, dt: 0 };
    e.prof = (l, w) => { const a = Math.abs(w) / S0, u = l / S0; if (a < 9 && Math.abs(u) < 61) return 36; if (a < 75 && u < 20 - a * .24 && u > -20 + a * .1) return a > 60 ? 20 : 34; if (u < -46 && a < 23) return 60; return null; };
    e.pt = EN.map(([z, x, y, n], i) => { const hp = 1060 * DF().hp; return { i: { x: x * S0, y: (y - 2) * S0, z: z * S0, top: 8, yaw: 0 }, par: e, n: n + 'のエンジン', no: i, hp, max: hp, k: 'p', L: 66, B: 40, r: 40, val: 900, vx: 0, vz: 0, wz: z }; }); e.tl = () => e.pt; K.Y = e; K.E.push(e); return e;
  }
  function step(dt) {
    const e = K.Y, B = K.B, P = K.P; if (!e || e.gone) return; const g = e.s.root, n = e.pt.filter(q => q.hp > 0).length; e.t = (e.t || 0) + dt; if (e.dying) { e.dt += dt; e.v *= Math.exp(-dt * .42); e.alt += (-7 - e.alt) * dt * .55; e.roll += (.12 - e.roll) * dt * .5; e.x += Math.cos(e.h) * e.v * dt; e.z += Math.sin(e.h) * e.v * dt; g.position.set(e.x, Math.max(e.alt, -7 - e.dt * .2), e.z); g.rotation.set(0, -e.h, 0); g.rotateX(e.roll); g.rotateZ(Math.min(.05, e.dt * .01)); if (e.alt < 1 && e.v > 14) for (let i = 0; i < 5; i++) { const s = Math.random() < .5 ? 1 : -1, p = K.loc(e, rnd(-60, 100), 0, s * rnd(20, 60)); fx.spray(p[0], 2, p[2], Math.cos(e.h) * e.v * .4 - Math.sin(e.h) * s * rnd(8, 30), rnd(8, 28), Math.sin(e.h) * e.v * .4 + Math.cos(e.h) * s * rnd(8, 30), 3.4); } if (Math.random() < dt * 30) { const p = K.loc(e, rnd(-60, 40), 0, rnd(-90, 90)); fx.burn(p[0], 26, p[2], 2.4); } return; }
    const rx = P.x - e.x, rz = P.z - e.z, d = Math.hypot(rx, rz), fwd = rx * Math.cos(e.h) + rz * Math.sin(e.h); let want; if (e.md === 'in') { const be = Math.atan2(rz, rx), s = e.sd || 1; want = be + s * clamp(Math.atan2(e.off, Math.max(300, d)), 0, .5); if (fwd < -250) { e.md = 'out'; e.ot = 8.5; e.psn = (e.psn || 0) + 1; } } else { want = e.h; e.ot -= dt; if (e.ot < 0) { want = Math.atan2(rz, rx); if (Math.abs(wrap(want - e.h)) < .3) { e.md = 'in'; e.sd = Math.random() < .5 ? 1 : -1; e.off = rnd(330, 560); e.fl = 0; e.hw = 0; } } }
    const vt = (62 + 14 * n) * (B.cine ? .9 : 1), w = clamp(wrap(want - e.h), -.21, .21); e.h += w * dt; e.v += (vt - e.v) * dt * .3; e.roll += (w * 1.9 - e.roll) * dt * 1.2; e.alt += (6 + Math.abs(e.roll) * 60 + Math.sin(e.t * .6) * 1.2 - e.alt) * dt; e.vx = Math.cos(e.h) * e.v; e.vz = Math.sin(e.h) * e.v; e.x += e.vx * dt; e.z += e.vz * dt; g.position.set(e.x, e.alt, e.z); g.rotation.set(0, -e.h, 0); g.rotateX(e.roll); g.rotateZ(Math.sin(e.t * .9) * .006); for (const p of e.ps) { const q = e.pt[p.w < 0 ? (p.w < -37 ? 0 : 1) : p.w > 37 ? 3 : 2]; if (q.hp > 0) p.rotation.x += dt * 21; }
    for (const q of e.pt) { [q.x, q.y, q.z] = K.loc(e, q.i.x, q.i.y + 4, q.i.z); q.vx = e.vx; q.vz = e.vz; if (q.hp <= 0) { if (Math.random() < dt * 34) fx.burn(q.x - e.vx * .02, q.y, q.z - e.vz * .02, 1.7); if (Math.random() < dt * 22) fx.puff(q.x, q.y, q.z, W.C.dark, 11, 5, 4); } }
    // 海面が、通ったあとから割れる
    for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, p = K.loc(e, rnd(-50, 30), 0, s * rnd(60, 150)), c = -Math.sin(e.h) * s, q = Math.cos(e.h) * s; fx.spray(p[0], 1.5, p[2], e.vx * .2 + c * rnd(4, 18), rnd(4, 15), e.vz * .2 + q * rnd(4, 18), 2.8); if (Math.random() < .5) fx.wash(p[0], p[2]); }
    if (B.over || B.cine) return; if (e.md === 'in') { if (!e.fl && d < 2300) { e.fl = 1; const m = 3 + Math.min(3, e.psn || 0), at = Math.atan2(rz, rx); UI.alert('対艦誘導弾'); Snd.play('alarm'); say('CIC', `規格外機、機体上面から誘導弾発射。${m} 発！`); for (let i = 0; i < m; i++) after(i * .35, () => { if (e.dying || K.Y !== e) return; const p = K.loc(e, -26 + i * 17, 0, 0); K.missile({ x: p[0], y: e.alt + 36, z: p[2], dx: Math.cos(e.h) * .7, dy: .7, dz: Math.sin(e.h) * .7, up: .9, v: 212, dmg: 42, sz: 1.8, sk: 1, pop: i % 2 }); fx.asm(p[0], e.alt + 36, p[2], Math.cos(e.h), Math.sin(e.h)); Snd.at('asm', p[0], p[2], .9); }); } e.gc = (e.gc || 0) - dt; if (d < 1500 && e.gc < 0) { e.gc = .3; const p = K.loc(e, 68, 0, 10 * (e.t * 3 | 0) % 2 ? 9 : -9), q = d / 420, s = 12 + d * .016; K.shell({ sx: p[0], sy: e.alt + 36, sz: p[2], ex: P.x + P.vx * q + rnd(-s, s), ey: 5, ez: P.z + P.vz * q + rnd(-s, s), v: 420, dmg: 7, spl: 4, cal: 76, w: 1.1 }); fx.muzzle(p[0], e.alt + 36, p[2], rx / d, rz / d, .8); Snd.at('gun', p[0], p[2], .6); } if (!e.hw && d < 430) { e.hw = 1; const c = clamp(1.3 - d / 430, .2, 1); P.kx += rx / d * 26 * c; P.kz += rz / d * 26 * c; P.rv += (Math.random() < .5 ? -1 : 1) * .7 * c; W.shake = Math.max(W.shake, 1.7); K.wound(30 * c, P.x, 6, P.z, 'スレイプニルの風圧で沈没した'); Snd.at('blast', P.x, P.z, .7); Snd.at('jet', P.x, P.z, 1.6); K.chat('wind', 20, '応急指揮所', ['風圧で窓が割れた！　艦橋、負傷者はいるか！', '横波で、固縛していない物が全部倒れた！　通路をふさいでいる！']); } }
  }
  return {
    n: 'スレイプニルの迎撃', sy: .4, at: [.665, .33], way: [[.60, .40], [.63, .36], [.665, .33]], kt: 25, lb: [0, 46], date: '11 月 14 日　06 時 40 分', doc: ['番号なし　緊急輸送の依頼', '兵 3,000 人を、1 時間で沖永良部島へ運ぶ。輸送船では時間がかかりすぎ、輸送機では一度に運べない。', '手段：海面のすぐ上を飛ぶ、大型の地面効果機 1 機を使う。', '問題点：高度を上げられず、旋回も遅い。前のエンジンが 4 か所とも止まると、着水する。'], no: '連護第 50 号', sky: 'dawn', stp: 1, sal: 6, mcd: 6, weak: 1, foeWay: [[.86, .28], [.76, .305], [.69, .325]], foeT: '高さ 6 m', kn: 1.05,
    brf: [
      { t: '翼幅 300 メートルの大型機が 1 機、海面すれすれの高度で西へ向かっている。', at: [.76, .30], d: [['foe']] },
      { t: '兵 3,000 人を乗せて、沖永良部島に降ろすつもりだ。高度が低いので、島のレーダーに映るのは到着の 4 分前になる。', at: [.66, .32], d: [['ring', [.64, .305], .024]] },
      { t: '空軍からは、高度 6 メートルでは低すぎて迎撃できないと回答があった。ポラリスで、島に着く前に止めてもらいたい。', at: [.66, .33], d: [['way']] }],
    ob: [['任務', 'スレイプニルのエンジン 4 か所を壊して、島に着く前に落とす'], ['失敗', '兵が島に着く、または自艦の沈没'], ['味方', '護衛艦シリウス、攻撃機 2 機']],
    gl: { 1: ['翼のエンジン 4 か所を壊す', '向かってくる間に撃つ。すぐ横を通られると、風圧で損傷する'] }, plan: { cap: '元の案は翼幅 約 150 m の輸送機。連邦は 2 倍の大きさで造っていた。', t: '大型地面効果機の案　2002 年', d: '翼幅 約 150 m', draw: (...a) => (Op.pelD ||= Hydra.lineArt(() => [[Giant.shape('peli'), 0, 0, 0, 90, 1]], 330, { y0: 9, v: [[1, .27, .32, .5], [2, .6, .34, .5]] }))(...a) },
    bar: () => K.B.ph === 1 && !K.B.cine ? [clamp(1 - (K.B.pt - 9) / LIM, 0, 1), `　島に着くまで ${Math.max(0, Math.ceil(LIM - K.B.pt + 9))} 秒`] : null, marks: () => K.Y && K.B.ph === 1 && !K.B.lock && !K.Y.dying ? [{ x: K.Y.x, z: K.Y.z, y: 60, n: 'スレイプニル', br: 1 }] : [],
    open() { Object.assign(K.P, { x: 0, z: 0, h: -.15, v: 34 }); W.U.uAmp.value = .4; pel(); K.Y.hid = 1; }, tick(dt) { step(dt); }, broke(q) { const e = K.Y; K.B.score += q.val; UI.pop(q.val); UI.mark(`${q.n} 破壊`, 1); K.B.sl = 1; fx.boom(q.x, q.y, q.z, 5); fx.boom(q.x, q.y + 14, q.z, 3); Snd.at('blast', q.x, q.z, 1); K.B.log.push({ t: K.B.t, x: q.x, z: q.z, n: q.n }); K.M.PH[K.B.ph].broke?.(q); },
    CINE: { pelin(u) { const e = K.Y, w = sm(0, 1, u); if (u < .6) { const c = Math.cos(e.h), s = Math.sin(e.h); K.cq.set(e.x + c * (430 - 300 * u) - s * 160, 9 + u * 6, e.z + s * (430 - 300 * u) + c * 160); K.cl.set(e.x, 22, e.z); } else { const a = e.h + 2.7; K.cq.set(e.x + Math.cos(a) * 360, 52, e.z + Math.sin(a) * 360); K.cl.set(e.x + Math.cos(e.h) * 200, 10, e.z + Math.sin(e.h) * 200); } } },
    PH: {
      1: {
        goal: () => K.Y ? `エンジンを壊す　${K.Y.pt.map(q => q.hp > 0 ? '■' : '□').join('')}` : '',
        enter() {
          Snd.music('morning'); K.cine('in', 6.4); Q.seq([[1.2, [[L, '目標、方位 090、距離 12 マイル。速力 230 ノット。'], [H, '高度はいくつだ。'], [L, '6 メートルです。低すぎるので再確認しましたが、間違いありません。'], [H, 'その高さなら主砲で狙えるな。']]], [6.5, () => { const e = K.Y; e.x = K.P.x + 2700; e.z = K.P.z - 700; e.hid = 0; K.cine('pelin', 6.6); Snd.music('fight', .8); }], [8.6, () => UI.card('地面効果機・翼幅 304 m', 'スレイプニル')], [13.4, [[O, '翼の前に、エンジンが 4 か所あります。全部止めれば、飛んでいられないはずです。'], ['砲雷長', '通過まで 20 秒。近づいてくる間に撃つ。主砲、攻撃始め。']]], [30, () => { K.B.stk = 1; say(L, 'ガネット 2 機、上空で待機。本艦の統制下に入れます。'); }], [52, () => Q.wave([['haze', 1700, -900], ['haze', 1900, 700]], { x: K.P.x, z: K.P.z })], [95, () => Q.wing(4, K.P.x + 1700, K.P.z + 900)], [140, () => Q.wave([['haze', 1700, 500], ['ida', 1800, -600]], { x: K.P.x, z: K.P.z })], [LIM - 40, () => say(L, '沖永良部島まで、あと 50 秒です。急いでください。')]]);
        },
        step() { const B = K.B; if (B.pt > LIM + 9 && !B.done && !K.Y.dying) K.fail('スレイプニルが沖永良部島に着いた'); },
        broke(q) { const e = K.Y, n = e.pt.filter(q => q.hp > 0).length; if (n === 3) lines([['CIC', `${q.n}、停止。速度、落ちています。`]]); if (n === 2) lines([['見張り', '機体が傾いています！　翼の先が海面に当たっています！'], [X, '車両と弾薬を捨てて、機体を軽くしろ。兵員だけでも島に降ろしたい。']]); if (n === 1) say(H, 'あと 1 か所だ！　次に向かってきた時に頼む！'); if (!n) { e.dying = 1; e.dt = 0; K.B.done = 1; K.B.ST = null; K.B.score += e.val; K.B.kills++; K.B.log.push({ t: K.B.t, x: e.x, z: e.z, n: e.n }); Snd.music(null, 2); K.ms = K.ms.filter(m => m.own); K.E.filter(q => q !== e && !q.dead).forEach(q => { q.tru = 1; q.act = null; q.g = []; q.path = [[q.x + 4000, q.z]]; }); after(2.6, () => K.go(2)); } }
      },
      2: { goal: () => '', enter() { K.cine('orb', 1e9, { hold: 1, o: K.Y, a0: K.Y.h + 2.2, d: 420, y: 20 }); K.B.tEnd = K.B.t; K.sh = []; after(1.5, () => lines([['見張り', '敵機、海面に落ちました！　機体は浮いています！'], [L, '翼の中が空洞なので、すぐには沈まないと思います。'], [H, '中に兵隊が乗ってるんだろ。射撃はもうやめよう。']])); after(13, () => Snd.music('done', 1)); after(13, () => lines([[L, '墜落した機体の上に、兵員が 3,000 人ほど出ています。武器は持っていないようです。'], [O, '司令部に連絡して、救助の船を出してもらってください。本艦だけでは乗せきれません。'], [L, '分かりました。船が来るまで、負傷者だけ先に収容しますか。'], [O, 'そうします。衛生員に準備させてください。']])); after(36, () => K.win(0)); } }
    }
  };
});

Op(18, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, clamp } = K, KR = 'ライトハウス', NM = ['キャラバン 1', 'キャラバン 2', 'キャラバン 3'], T1 = 105, OUT = -2500;
  const ship = (i, x, z, h) => { const f = K.friend(merc(i === 1 ? 'f:tanker' : 'f:boxer', ['#6b4a3c', '#4c5a66', '#5a5f4c'][i], i === 1 ? .5 : .46), x, z, { n: NM[i], v: 0, vm: 0, hp: 720, max: 720, no: i }); f.h = h; return f; };
  return {
    n: '沖永良部島の撤収', at: [.50, .20], way: [[.62, .26], [.56, .225], [.50, .20]], kt: 20, lb: [0, -30], date: '11 月 17 日　16 時 10 分', no: '連護第 53 号', sky: 'dusk', memo: ['640 名', .575, .19], cpMax: 2, isl: [[1050, -1500, 1250, 330]], foeWay: [[.86, .17], [.76, .18], [.66, .19]], foeT: '敵主力 7',
    brf: [
      { t: '沖永良部島から撤収する。連邦の主力 7 隻が向かっていて、いまの戦力では守りきれない。島より南に、味方の港はもう残っていない。', at: [.68, .19], d: [['foe'], ['ring', [.60, .185], .022]] },
      { t: '島には、隊員と住民を合わせて 640 名が残っている。補給船 3 隻に全員を乗せて、西へ逃がしてもらいたい。', at: [.56, .20], d: [['line', [[.585, .20], [.52, .21], [.44, .23]], 0]] },
      { t: '船団は 12 ノット、敵主力は 28 ノットで、いずれ追いつかれる。日没まで船団を守れば、暗くなってから敵を引き離せると見ている。', at: [.55, .20], d: [['way']] }],
    ob: [['任務', '補給船 3 隻に島の全員を乗せて、西へ逃がす'], ['失敗', '補給船が 2 隻沈む、または自艦の沈没'], ['味方', '護衛艦シリウス、攻撃機 2 機、補給船キャラバン 3 隻']],
    gl: { 1: ['乗船が終わるまで、補給船を守る', '補給船は岸のそばに停泊していて、動けない'], 2: ['補給船と一緒に西へ走る', '追ってくる敵の艇を、補給船に近づけない'] }, open(ph) { W.islands(this.isl.map(([x, z, r, h]) => ({ x, z, r, h, e: 1.1 }))); Object.assign(K.P, { x: 300, z: 150, h: 0, v: 18 }); K.I.thr = K.I.thrS = .5; W.U.uAmp.value = .5; const x0 = ph > 1 ? -200 : 700; K.B.sp = [0, 1, 2].map(i => ship(i, x0 + i * 260, ph > 1 ? -60 + i * 90 : -360 + (i % 2) * 60, Math.PI)); }, close() { W.dim(1); },
    marks: () => K.F.filter(f => !f.dead && f.no != null).map(f => ({ x: f.x, z: f.z, y: 40, n: f.n, c: '#7fd0ff', v: f.hp / f.max })).concat(K.B.hat && !K.B.hat.dead && K.B.hat.x < K.P.x + 2600 ? [{ x: K.B.hat.x, z: K.B.hat.z, y: 34, n: 'シリウス', c: '#7fd0ff' }] : []),
    bar: () => K.B.ph === 1 && !K.B.cine ? [clamp(K.B.pt / T1, 0, 1), `　乗船 ${Math.min(640, Math.round(clamp(K.B.pt / T1, 0, 1) * 64) * 10)} / 640 名`, 1] : null, rows: () => [['逃がした補給船', `${K.F.filter(f => f.no != null && !f.dead).length} / 3 隻`]],
    hitF(f) { if (f.no == null) return; K.chat('oh', 10, f.n, ['被弾した！　機関は動くよ。乗ってる人たちが、消火を手伝ってくれてる！', '船尾に当たった！　まだ沈みはしないけど、早く敵を止めてくれ！']); UI.portHit(); }, lostF(f) { if (f.no == null) return; const n = K.F.filter(f => f.no != null && f.dead).length; say(L, `${f.n}、沈没しました。海に出た人の位置を、近くの船に知らせます。`); if (n > 1) K.fail('補給船が 2 隻沈んだ'); },
    PH: {
      1: {
        goal: () => '乗船が終わるまで、補給船を守る',
        enter() {
          const s = K.B.sp, g = () => { const a = s.filter(f => !f.dead); return a[Math.random() * a.length | 0]; }; Snd.music('strait'); K.cine('in', 6.4); Q.seq([[1.2, [[KR, 'ポラリス、こちらライトハウス。いま、発電機とレーダーを止めました。住民を先に乗せて、うちの 19 名は最後に乗ります。'], [L, '敵主力 7 隻、方位 070、距離 25 マイル。その前に、小型艇が来ます。'], [H, 'シリウスは沖側に出る。抜けてきた艇は、そっちで止めてくれ。']]],
          [8, () => Q.wave([['haze', 2600, -300], ['haze', 2700, 200], ['ida', 2500, 600]], { x: 0, z: 0, g })], [30, () => { Q.wing(5, 2700, 900, g()); say(L, `無人機 ${Q.wn(5)}、方位 110。補給船に向かっています。`); }], [50, () => K.vampire(6, .1, 3300, { at: g(), sp: .4, gap: .5, to: '目標は、停泊中の補給船です。' })], [66, () => { Q.wave([['okoze', 2600, 100], ['ida', 2500, -200], ['haze', 2700, 700]], { x: 0, z: 0, g }); K.B.stk = 1; say(L, 'フリゲート 1、艇 2、接近中。ガネット 2 機を統制下に入れます。'); }], [90, () => { Q.wing(4, 2600, -500, g()); say(KR, '住民は全員乗りました。残りはうちの 19 名です。いま桟橋を渡っています。'); }]]);
        },
        step() { const B = K.B; if (B.pt > T1 && !B.mv) { B.mv = 1; lines([[KR, 'ライトハウス、19 名全員乗船しました。島に残っている人はいません。出港してください。'], [NM[0], 'キャラバン 1、出港するよ。2 番と 3 番は後に続いてくれ。']]); Snd.play('horn'); for (const f of B.sp) { f.vm = 19; f.path = [[-9000, 200 + f.no * 60]]; f.h = Math.PI; } after(7, () => K.go(2)); } }
      },
      2: {
        goal: () => '補給船と一緒に西へ走る',
        enter(re) {
          const B = K.B, P = K.P; for (const f of B.sp) { f.vm = 20; f.path ||= [[-9000, 200 + f.no * 60]]; f.h = re ? Math.PI : f.h; } if (re) { K.put(P, { x: -350, z: 260, h: Math.PI }); K.put(K.A, { x: 0, z: 420, h: Math.PI }); B.stk = 1; } K.cam.yaw = P.h; Snd.music('low', 2); const g = () => { const a = B.sp.filter(f => !f.dead); return a[Math.random() * a.length | 0]; };
          Q.seq([[1, [[L, '敵主力、28 ノットに増速。方位 080。あと 40 分で船団に追いつかれます。'], [O, '日没は 50 分後です。10 分足りません。'], [H, 'じゃあ、誰かが敵を別の方へ連れて行くしかないな。']]], [6, () => Q.wave([['haze', 1700, -400], ['haze', 1800, 300], ['ida', 1600, 700]], { x: P.x, z: P.z, g })],
          [15, [[H, 'ポラリス、個別系だ。俺が全周波数で「ポラリス 6」を名乗って、北東へ走る。'], [H, '敵が一番沈めたいのはポラリス 6 だろ。船団を放って、こっちに来ると思う。'], [O, '相手は 7 隻です。シリウス 1 隻では危険すぎます。'], [H, '日没まで引き付けて、暗くなったら離れるよ。船団は頼むぞ。']]],
          [27, () => { Snd.music('last', 2.5); const A = K.A; A.hold = 1; A.s.root.visible = false; const h = B.hat = K.friend(Ship.blank('L-JP-cls-murasame'), A.x, A.z, { n: H, v: 20, vm: 44, hp: 9e9, max: 9e9, h: A.h, path: [[A.x + 1200, A.z - 300], [A.x + 9000, A.z - 1400]] }); h.neu = 1; A.x = 9e4; lines([[H, '全周波数へ。こちらポラリス 6。護衛艦ポラリスは船団を離れて、北東へ向かう。'], [X, 'ポラリスが船団から離れた。全艦、北東へ向かう艦を追え。船団は後回しでいい。'], [O, 'シリウス 6、日没まで待たずに、危なくなったら離脱してください。'], [H, '分かった。あいつには 20 年前に助けてもらって、まだ何も返してないんだ。少し手伝わせてくれ。']]); }],
          [44, () => { Q.wave([['haze', 1800, 100], ['okoze', 2100, -300]], { x: P.x, z: P.z, g }); }], [58, [[L, '敵主力、方位 040 へ転針。7 隻とも、船団から離れていきます。'], [NM[0], 'シリウスが付いてきてないよ。どうしたんだい。'], [O, '敵を引き付けています。船団はこのまま西へ進んでください。']]], [66, () => K.vampire(5, .2, 3200, { sp: .5, gap: .5, f: .6, to: '後ろに残っている艇からです。' })]]);
        },
        step(dt) { const B = K.B; W.dim(clamp(1 - B.pt / 190, .4, 1)); const h = B.hat; if (h) { h.hp = h.max; if (h.x > K.P.x + 2600 && Math.random() < dt * 1.1) { const a = Math.atan2(h.z - K.P.z, h.x - K.P.x); W.skyFlash(0, Math.cos(a) * 3000, Math.sin(a) * 3000, 130, [1.2, .7, .35], 1); Snd.at('giant', K.P.x + Math.cos(a) * 2400, K.P.z + Math.sin(a) * 2400, .3); } h.vm = 60; } const l = B.sp.filter(f => !f.dead); if (B.pt > 84 && !B.done && (l.every(f => f.x < OUT) || !K.left() && !K.inbound().length || B.pt > 135)) { B.done = 1; K.E.forEach(e => { e.tru = 1; e.act = null; e.g = []; e.goal = null; e.path = [[e.x + 5000, e.z]]; }); Snd.music(null, 4); after(4, () => K.go(3)); } }
      },
      3: {
        goal: () => '', enter() {
          const B = K.B; B.tEnd = B.t; K.sh = []; K.ms = []; K.tp = []; K.rings = []; UI.fade(1); after(1.4, () => { if (K.B !== B) return; W.dim(.24); UI.fade(0); const A = K.A; K.put(K.P, { v: 10 }); Q.scene('two', [[L, 'シリウス、速力が落ちています。何発か被弾したようです。'], [L, '敵は 7 隻ともシリウスを追っています。船団に向かう艦はありません。'], [H, '機械室に水が入って、もう速力が出ない。敵を振り切るのは無理だな。', flash], [L, '船団は十分に離れました。シリウス 6 も退艦してください。', () => UI.stage('her')], [H, '乗員を先に降ろして、俺もあとから降りるよ。船団が港に着いたら、艦長の席にも報告しといてくれ。', () => { UI.stage('emp'); flash(); }], [H, '当直士官、船団を頼むぞ。聞こえたら鳴らしてくれ。'], ['ポラリス', 'カチ、カチ。'], [H, 'よし。通信室にも水が来たから、いったん切るぞ。'], [L, 'シリウス、レーダーから消えました。呼び出しにも応答がありません。', () => UI.stage('her')], [X, 'ポラリスが沈んだ。本国に連絡してくれ。暗くなったので、船団の追撃は中止する。'], [O, 'シリウスの沈没位置を記録しておいてください。船団の護衛を続けます。']], () => K.win(0), { solo: 1, a: 0, t: 2.4 }); });
          function flash() { for (let i = 0; i < 5; i++) after(i * .7 + rnd(.4), () => { if (K.B === B) { W.skyFlash(0, 3000, rnd(-300, 300), 150, [1.5, .8, .35], 1); Snd.at('giant', K.P.x + 2300, K.P.z, .35); } }); }
        }
      }
    }
  };
});
