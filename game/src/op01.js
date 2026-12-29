// 第 1 作戦「灰色の朝」：補給船団を、合流点に着くまで守る
Battle.add(1, K => {
  const { W, fx, clamp, rnd, L, H, O, X, V, talk, cq, cl, say, lines, after, chat, brg, tb, side, SAM, foe, fish, friend, missile, raid, inbound, loc, go, cine, win, fail, left } = K, END = 3050, NM = ['キャラバン 1', 'キャラバン 2', 'キャラバン 3'], EN = '敵の指揮艇';
  const merc = (h, col, s) => { const d = Ship.blank(h); Object.assign(d.h, { sl: s, sw: s, sh: s }); d.c = { pat: 0, col }; return d; }, afloat = () => K.F.filter(f => !f.dead);
  // 船団をねらう艇：近づいて誘導弾か魚雷を放つ。フリゲートは対艦誘導弾をまとめて撃つ
  function hunt(e, dt) {
    let g = e.goal; if (!g || g.dead) { const a = afloat(); e.goal = a.length ? a.reduce((p, q) => Math.hypot(p.x - e.x, p.z - e.z) < Math.hypot(q.x - e.x, q.z - e.z) ? p : q) : null; return; }
    e.ac = (e.ac ?? rnd(2, 5)) - dt; const d = Math.hypot(g.x - e.x, g.z - e.z); if (e.ac > 0) return;
    if (e.id === 'ida') { if (d < 820) { e.ac = rnd(13, 17); fish(e, g, 2); chat('fish', 11, 'ソーナー', [`魚雷音、${brg(e.x, e.z)}。2 本、船団に向かう！`, `${brg(e.x, e.z)}、魚雷 2 本。針路、船団！`]); } }
    else if (e.k === 'm') { if (d < 2500) { e.ac = rnd(15, 18); for (let i = 0; i < 4; i++) after(i * .45, () => { if (e.dead) return; const p = loc(e, -8 + i * 3, 9, e.side * 4), h = e.h + e.side * 1.2; missile({ x: p[0], y: p[1], z: p[2], dx: Math.cos(h) * .8, dy: .6, dz: Math.sin(h) * .8, up: 1.1, v: rnd(200, 215), dmg: 40, sz: 1.7, at: i % 2 ? null : g, sk: 1, pop: i % 2 }); fx.asm(p[0], p[1], p[2], Math.cos(h), Math.sin(h)); Snd.at('asm', p[0], p[2], .8); }); chat('salvo', 13, 'CIC', [`敵フリゲート、対艦誘導弾発射。${brg(e.x, e.z)}、4 発。`, `新たな目標。${brg(e.x, e.z)}、4 発、まっすぐ突っ込んでくる！`]); UI.alert('対艦誘導弾'); Snd.play('alarm'); } }
    else if (d < 1450) { e.ac = rnd(10, 13); missile({ x: e.x, y: 10, z: e.z, dx: Math.cos(e.h), dy: .6, dz: Math.sin(e.h), up: .7, v: 190, dmg: 38, sz: 1.4, at: g, sk: 1 }); fx.asm(e.x, 7, e.z, Math.cos(e.h), Math.sin(e.h)); Snd.at('asm', e.x, e.z, .6); }
  }
  const put = (l, k = 1.45) => { for (const [id, x, z] of l) { const e = foe(id, K.F[0].x + x * k, z * k), a = afloat(); e.id = id; e.act = hunt; e.rd = { okoze: 1000, ida: 500 }[id] || 600; e.vm = { haze: 36, ida: 38, okoze: 20 }[id] * rnd(.94, 1.06); e.v = e.vm * .8; e.nom = 1; e.goal = a[Math.random() * a.length | 0]; if (id === 'okoze') { e.noL = 1; e.side = -1; e.hp = e.max = 1150; } else e.hp = e.max = 96; } };
  const far = () => clamp((END - K.F.reduce((m, f) => f.dead ? m : Math.max(m, f.x), -1e4)) / 1000, 0, 9), next = (n, t, f) => { const B = K.B; B['w' + n] = 1; after(t, () => { if (B !== K.B || B.over) return; B.wv = n; B.pt = 0; f(); }); };
  // 243 の声：敵のフリゲートが動けていて、協同攻撃の最中でないときに一度だけ
  function voice() { const B = K.B; if (B.vl || B.over || B.ph > 1 || B.ST || !K.E.some(e => e.id === 'okoze' && !e.dead)) return; B.vl = B.vl2 = 1; lines([['CIC', '敵フリゲート、また右回頭。……さっきから、左へは一度も曲がっていません。'], [O, '舵の不調か。なら、左から入りましょう。'], [L, '上からも見えた。左に切りかけて、やめている。'], [H, 'シリウス、了解。左舷側を取る。']]); }
  // 最初の 1 発：艦橋に当たり、画面が落ちる。声だけが残る
  function hit() { const B = K.B; UI.cut(); UI.stage(0); UI.white(); UI.fade(1); Snd.play('blast', 1.6); Snd.play('hit', 1.6); W.shake = 2.4; after(1.6, () => Snd.play('alarm')); after(2.2, () => talk([['応急指揮所', '艦橋に被弾！　艦橋に被弾！'], [O, '……艦長。'], [O, '艦長！'], [O, '当直士官、生きてるか。……舵を取れ。お前しかいない。']], () => { UI.fade(0); fight(1); })); }
  function fight(first) {
    const B = K.B; B.gone6 = 1; K.P.dm.f.length || K.SY.casualty(K.P.max * .06, K.P.x + Math.cos(K.P.h) * K.P.L * .1, K.P.z, 'sh'); cine('in', 6.4); UI.goal('船団 3 隻を、合流点まで守る', '船団が全滅すると失敗'); K.P.s.root.visible = true; Snd.music('morning'); B.wv = 0;
    after(1.2, () => lines([[L, 'ポラリス、被害を知らせ。ポラリス 6、応答せよ！'], [O, 'アルゴス 21、ポラリス 5。艦橋に被弾。……艦長は、指揮を執っている。'], [NM[0], '護衛艦、こちらキャラバン 1。本船団、12 ノットが限度です。これ以上は出ません。']])); after(3, () => { B.wv = 1; B.pt = 0; put([['haze', 900, -980], ['haze', 1090, -1120], ['haze', 760, -1230]]); const e = K.E[K.E.length - 1]; lines([['CIC', `艦橋、CIC。敵ミサイル艇 3、${brg(e.x, e.z)}。船団に向首、敵速 38。`], ['砲雷長', `${side(e.x, e.z)}砲戦、CIC 指示の目標。主砲、攻撃始め。`]]); }); if (!S.tut1) { S.tut1 = 1; save(); after(8, () => UI.tip('左の輪：上に倒すと増速、左右で舵')); after(16, () => UI.tip('右の海をなぞると、照準が動く')); after(24, () => UI.tip('十字を丸に重ねて「主砲」を押し続ける')); } else after(8, () => UI.tip('十字を丸に重ねて「主砲」を押し続ける'));
  }
  // 空いた椅子の前で、これからの決まりを聞く
  function last() { UI.fade(0); K.KT.scene('emp', [[O, '艦長の椅子には、誰も座らない。'], [O, '無線の上では、艦長は生きている。だからお前は、しゃべるな。'], [O, '呼ばれたら、マイクのスイッチを 2 回鳴らせ。あの人は、20 年それで通した。'], ['ポラリス', 'カチ、カチ。'], [O, '……それでいい。']], () => win(0), { solo: 1, a: K.B.da }); UI.card('07 時 30 分', 'ポラリス　艦橋'); }
  const PH = {
    1: {
      goal: () => { const n = left(), m = inbound().length; return K.B.wv === 2 ? `対艦誘導弾を迎撃　残り ${m}` : `船団を守る　敵 ${n}`; },
      enter() {
        const B = K.B, a = Math.atan2(W.U.uSun.value.z, W.U.uSun.value.x) + .1; B.ch = {}; if (S.seen1 && UI.brisk) { fight(); return; } B.da = a; K.P.s.root.visible = false; UI.stage('old'); Snd.music(null, .4); cine('deck', 1e9, { hold: 1, talk: 1, roll: t => Math.sin(t * .62) * .02 + Math.sin(t * .37) * .011 }); after(3.4, () => { UI.card(null); talk([
          [NM[0], '護衛艦ポラリス、こちらキャラバン 1。船団 3 隻、針路 090、速力 12。いまのところ順調です。'], [O, 'キャラバン 1、ポラリス、了解。……艦長、合流点まで、あと 40 分です。'], ['ポラリス 6', '当直士官は、どこへ行った。'], [O, '左の張り出しです。見張りと一緒に、コーヒーを飲んでいます。'],
          ['ポラリス 6', 'あいつの操艦は、面白いな。'], [O, '右に切りすぎます。'], ['ポラリス 6', '俺は、左に切りすぎる。ちょうどいい。'], [L, 'ポラリス 6、こちらアルゴス 21。全方位、敵影なし。'], ['ポラリス 6', 'カチ、カチ。'], [L, '……返事くらい、声でしてください。'], ['見張り', '左 50 度、水面に……飛んでくる物！　近い！'], [O, '艦長、伏せて']],
          () => { S.seen1 = 1; save(); hit(); }); });
      },
      step() {
        const B = K.B, n = left(), m = inbound().length; if (!B.wv) return;
        if (B.wv === 1 && (!n || B.pt > 58) && !B.w2) next(2, n ? 0 : 4, () => { raid(5, 1.35, 3300, { sp: .5, gap: .7, just: 1 }); { const q = Math.cos(1.35) * 3300 + K.P.x, w = Math.sin(1.35) * 3300 + K.P.z; lines([[L, `ヴァンパイア、ヴァンパイア、ヴァンパイア。方位 ${tb(q, w)}、数 5。海面すれすれだ。……那覇も、佐世保も、新田原も、全部いま撃たれている！`], ['砲雷長', `${side(q, w)}対空戦闘、CIC 指示の目標。${SAM()}、攻撃始め。`]]); } after(1, () => UI.tip('弾が飛んでくる間、「誘導弾」は迎撃弾になる')); after(10.5, () => { raid(6, 1.0, 3300, { sp: 1.1, gap: .45, f: .4, just: 1 }); lines([['CIC', '新たな目標、数 6。方位、散っている。'], ['砲雷長', '新目標、CIC 指示の目標。対空誘導弾、攻撃始め。CIWS、AAW オート。']]); }); B.rt = B.t + 13; });
        if (B.wv === 2 && !m && B.t > B.rt && !B.w3) next(3, 3.5, () => { put([['haze', 1050, 1180], ['ida', 1230, 1060], ['ida', 620, 1020], ['haze', 760, 1240]], 1.3); { const e = K.E[K.E.length - 1]; lines([['CIC', '対空目標、全部撃墜。空に、新たな目標なし。'], [L, `ポラリス、アルゴス 21。水上目標 4、方位 ${tb(e.x, e.z)}。船の影が、増え続けている。……識別表にない艦ばかりだ。`], ['CIC', '目標 4、うち 2 隻は魚雷艇と識別。'], [O, 'CIC、艦橋。魚雷艇を優先。射程に入る前に止めます。']]); } });
        if (B.wv === 3 && (!n || B.pt > 70) && !B.w4) next(4, n ? 0 : 4, () => {
          K.rest(.2, 24); put([['okoze', 1560, -200], ['haze', 1380, -480], ['haze', 1420, 330]]); Snd.music('low', 2); { const e = K.E.find(e => e.id === 'okoze' && !e.dead); lines([[L, `水上目標、方位 ${tb(e.x, e.z)}。フリゲート 1、ミサイル艇 2。合流点の手前に占位。`], [X, '全部の国に告ぐ。こちらは、連邦遠征軍。いまから、この海は連邦の物だ。機関を止めろ。'], [O, '連邦遠征軍、こちら連合護衛艦ポラリス。船団は公海を航行中だ。……断る。'], [NM[1], 'キャラバン 2、聞いてた。本船も変えない。'], [X, '……その操艦。ポラリス 6 か。最初の 1 発で、沈めたはずだ。'], [O, 'しゃべるな。……マイクを、2 回鳴らせ。'], ['ポラリス', 'カチ、カチ。'], [X, '生きていたか。……各艦、深追いするな。あの男は、あとだ。']]); }
          after(15, () => { if (B.over) return; B.stk = 1; lines([[L, 'ポラリス、アルゴス 21。攻撃機ガネット 2 機、新田原から上がった。滑走路は、もうない。貴艦の統制下に入れる。'], [O, '敵の近接防御が固い。同時弾着で行きましょう。']]); UI.tip('「協同攻撃」で、全員の弾を同時に着ける'); }); after(24, voice); after(34, voice);
        });
        if (B.wv === 4 && (!n || B.pt > 75) && !B.w5) next(5, n ? 0 : 4, () => { K.rest(.2, 24); B.scd = Math.min(B.scd || 0, 12); put([['okoze', -1250, -620], ['ida', -980, 640], ['ida', -1080, 780], ['haze', 1300, 560]]); { const e = K.E.find(e => e.id === 'okoze' && !e.dead); lines([[H, `ポラリス、シリウス。後方に敵！　方位 ${tb(e.x, e.z)}、フリゲート 1、魚雷艇 2！`], [NM[2], '護衛艦、キャラバン 3！　本船の真後ろです、目で見えてます！'], [L, '前のは陽動だ。ガネット、再攻撃可能。目標を指示してくれ。']]); } after(15, voice); after(26, voice); after(7, () => { raid(6, Math.PI + .5, 3300, { sp: .9, gap: .4, pop: .3, just: 1 }); say('CIC', 'ヴァンパイア、数 6！　後方から、まっすぐ突っ込んでくる！'); }); });
        if (B.wv === 5 && !n && !m && !B.done) { B.done = 1; Snd.music(null, 3); lines([[L, 'ポラリス、アルゴス 21。この海域、敵影なし。……再確認する。'], [L, '敵影なし。ここだけは、クリア。'], ['砲雷長', '撃ちー方やめ。対水上、対空、警戒を続ける。']]); if (!B.vl) { B.vl = 1; lines([[EN, 'だめだ、相手が悪い。全艇、反転。……ポラリス 6 と撃ち合うなと、教わったろう。'], [O, '敵の生き残り、反転しました。追わずに、船団を通します。'], [L, 'ポラリス、船団の前方はクリア。……宮古島と石垣島の守備隊が、応答しない。']]); } after(B.vl2 ? 6.8 : 9.5, () => go(2)); }
        if (K.F.every(f => f.dead)) fail('船団は全滅した');
        // 雑多な無線
        if (B.wv === 1 && B.pt > 9) chat('eb1', 999, EN, ['指揮艇より各艇。計画どおり、護衛艦の艦橋に命中。次の目標は油槽船。']); if (B.wv === 3 && B.pt > 16) chat('eb3', 999, EN, ['おかしい、まだ曲がってくるぞ。あの艦、艦橋がないはずだ。', '各艇、油槽船に集中。発射後は反転、離脱せよ。']); if (K.P.hp < K.P.max * .4) chat('low', 40, '応急指揮所', ['第 2 甲板、浸水拡大。予備の応急班を回せ。']); if (B.wv > 2 && B.pt > 30 && n) chat('idle', 34, NM[1], ['護衛艦、キャラバン 2。船団速力 12 ノット、隊列よし。', '護衛艦、キャラバン 2。甲板で写真を撮ってた新入りは、中に入れました。']);
      },
      kill(e) { const B = K.B; if (B.kills === 1) return say('CIC', '目標、撃沈。次の目標、追尾中。'); if (e.k === 'm') return say('CIC', '敵フリゲート、行き足なし。……沈みます。'); chat('kill', 7, B.lastK === 1 ? EN : 'CIC', B.lastK === 1 ? ['3 番艇、応答せよ。3 番艇！', '被弾、舵故障！　2 番艇、離脱する！'] : ['目標、撃沈。', '目標、炎上。行き足なし。']); B.lastK = 1 - (B.lastK || 0); }
    },
    2: { goal: () => '', enter() { K.B.tEnd ||= K.B.t; K.sh = K.sh.filter(s => s.own); K.ms = []; K.tp = []; const f = afloat(), l = f[0]; K.put(K.P, { x: l.x - 150, z: l.z - 250, h: 0, v: 12 }); K.put(K.A, { x: l.x - 480, z: l.z - 210, h: 0, v: 12 }); K.I.thr = K.I.thrS = .35; K.B.hero = l; cine('pass', 36, { hold: 1 }); Snd.music('done', .8); UI.card('07 時 10 分', '合流点'); after(1.5, () => Snd.play('horn')); after(3.8, () => UI.card(null)); after(4.4, () => lines([[l.n, `護衛艦ポラリス、こちら${l.n}。合流点の灯標を視認。ポラリス 6 に、よろしくお伝えください。`], [H, 'ポラリス 6、シリウス。派手にやられたな。……おい、いつものカチカチはどうした。'], [O, 'シリウス 6、ポラリス 5。個別系に替えてください。'], [H, '……いつだ。'], [O, '最初の 1 発です。'], [H, '…………そうか。'], [O, 'さっきから、どの周波数でも、同じことを言っています。「ポラリス 6 が、まだ戦ってる」と。……それだけで、みんな踏みとどまっている。'], [H, '……分かった。お前の艦には、無口な艦長がいる。前からそうだったな。']])); after(33, () => UI.fade(1)); after(34.4, last); } }
  };
  return {
    n: '灰色の朝', deck: 'old', code: '第 1 作戦', brf: [
      { t: 'いつもの護衛だ。補給船 3 隻が、東シナ海を東へ向かっている。積荷は食料、医薬品、燃料。', at: [.37, .335], d: [['foe']] },
      { t: 'ポラリス、シリウス、ベガの 3 隻で付いていけ。……10 年間、何も起きなかった海だ。', at: [.27, .40], d: [['ship', [[.236, .404], [.255, .411], [.272, .418]], .12], ['txt', '補給船団 3 隻', [.235, .455]]] },
      { t: '合流点「甲」で、次の隊に引き渡す。昼には終わる。', at: [.31, .40], d: [['way'], ['ring', [.392, .43], .022], ['txt', '合流点 甲', [.398, .475]]] },
      { t: 'ポラリス 6、たまには声で返事をしろ。……以上だ。よい航海を。', at: [.33, .44], d: [] }],
    ob: [['任務', '補給船団 3 隻を、合流点「甲」まで守る'], ['失敗', '船団の全滅、または自艦の沈没'], ['味方', '護衛艦シリウス、ベガ、早期警戒機、攻撃機 2 機']], sky: 'ash', goal: '補給船団を合流点まで守る', gauge: '船団', cpMax: 1, kn: .74, mr: 1800, sal: 2, mcd: 3.4, aaw: 1, sat: 1, isl: [[1900, 3250, 1500, 420], [-3600, -3300, 2100, 520]],
    at: [.27, .415], way: [[.105, .365], [.17, .392], [.27, .415], [.385, .428]], kt: 12, lb: [-6, -56], lk: .8, memo: ['合流点 甲', .398, .455], foeWay: [[.47, .285], [.40, .335], [.31, .39]], foeT: '艇 3', date: '10 月 14 日　05 時 40 分', no: '連護第 14 号',
   
    open() { W.islands(this.isl.map(([x, z, r, h]) => ({ x, z, r, h, e: 1.1 }))); Object.assign(K.P, { x: 380, z: -40, h: 0 }); const D = [merc('f:tanker', '#6b3f35', .56), merc('f:boxer', '#2f4a63', .55), merc('f:tanker', '#3f5a4a', .47)]; D.forEach((d, i) => friend(d, [330, -40, -400][i], [330, 420, 350][i], { n: NM[i], v: 12.5, vm: 12.5, hp: 420, max: 420, path: [[END + 3000, 330 + i * 20]] })); },
    PH, CINE: { pass(u) { const f = K.B.hero, w = u; if (u < .55) { const q = VW() < VH() ? 1.45 : 1; cq.set(f.x + (250 - w * 70) * q, 9 + w * 6, f.z - (170 - w * 40) * q); cl.set(f.x - 60, 26, f.z - 30); } else { const q = (u - .55) / .45; cq.set(f.x - 480, 24 + q * 12, f.z - 360 + q * 30); cl.set(f.x + 60, 22, f.z - 110); } } },
    marks: () => [...afloat().map(f => ({ x: f.x, z: f.z, y: 34, n: f.n, c: '#7fd0ff', v: f.hp / f.max }))], bar: () => K.B.ph === 1 ? [1 - far() / 2.7, `　合流点まで ${(far() / 1.852).toFixed(1)} マイル`, 1] : null,
    rows: () => [['着いた船', `${afloat().length} / 3`], ['落とした誘導弾', `${K.B.shotd} 発`]],
    hitF(f) { const B = K.B; B.gauge = K.F.reduce((s, f) => s + Math.max(0, f.hp) / f.max, 0) / 3 * 100; UI.portHit(); chat('fh', 9, f.n, ['被弾、右舷中央。主機は使えます。隊列に残る。', '甲板火災。消火中。', '2 番船倉に浸水。ポンプ全部回せ！', '舵は利く。12 ノット、まだ出ます。']); }, lostF(f) { this.hitF(f); say(L, `${f.n}、沈没。乗員、退船を確認。シリウスへ、いかだの位置を送る。`); },
    miss(e, d, s) { const B = K.B; if (e.k === 's' && !B.em) { B.em = 1; say(EN, '護衛艦が発砲！　各艇、散開！'); return; } const r = Math.hypot(s.x - K.P.x, s.z - K.P.z) - Math.hypot(e.x - K.P.x, e.z - K.P.z); chat('miss', 17, '砲術', r > 0 ? ['弾着、遠。下げ 100。', '遠弾。下げて、撃ち続けろ。'] : ['弾着、近。上げ 100。', '近弾。上げて、撃ち続けろ。']); },
    impact() { }, broke() { }, site() { }
  };
});
