// 第 5 章：作戦 25「大船団の護衛」、26「大隅海峡の奪還」、27「志布志港の防空」、28「洋上基地ザラタン」、29「ザラタンの阻止」、30「無人艦エコー」
const old = (n = 'L-JP-cls-asagiri') => Ship.blank(n);

Op(25, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, clamp } = K, NM = ['キャラバン 1', 'キャラバン 2', 'キャラバン 3', 'オアシス', 'スパイダー', 'キャラバン 4'], BG = [], END = 3300;
  for (let i = 0; i < 34; i++) BG.push([-1500 + (i % 9) * 330 + (i * 37 % 60), -520 - (i / 9 | 0) * 300 - (i * 53 % 80), i * 1.7]);
  const g = () => { const a = K.F.filter(f => f.no != null && !f.dead); return a[Math.random() * a.length | 0] || null; };
  return {
    n: '大船団の護衛', at: [.36, .49], way: [[.18, .47], [.27, .48], [.36, .49]], kt: 12, lb: [0, 46], date: '12 月 20 日　07 時 10 分', no: '連護第 74 号', sky: 'dawn', cpMax: 1, need: ['L-JP-cls-asagiri'],
    brf: [
      { t: '反攻の前に、船団 40 隻を川内港へ通してもらいたい。食料と燃料のほか、6,000 人が乗っている。届かないと、九州の備蓄は冬の途中で尽きる。', at: [.28, .48], d: [['way'], ['ship', [[.20, .465], [.215, .48], [.23, .465], [.245, .48], [.20, .495], [.23, .495]]]] },
      { t: 'ほかの護衛艦は、反攻の準備で五島列島に集まっている。動かせるのはポラリスだけなので、護衛は 1 隻になる。', at: [.34, .49], d: [['ring', [.36, .49], .024]] },
      { t: '連邦の放送が、昨夜から「重大な発表がある」と予告している。中身は分からないが、船団は止めないでほしい。止まると狙われやすい。', at: [.36, .48], d: [['line', [[.52, .42], [.42, .47]], 1]] }],
    ob: [['任務', '船団 40 隻を通す'], ['失敗', '名前の出ている 6 隻のうち 3 隻が沈む、または自艦の沈没'], ['味方', '船団 40 隻']], gl: { 1: ['船団を守る', '船団は左側にいる。敵は右の沖から来る'] }, rows: () => [['守った船', `${40 - K.F.filter(f => f.no != null && f.dead).length} / 40 隻`]],
    open() { Object.assign(K.P, { x: 0, z: 80, h: 0, v: 20 }); K.I.thr = K.I.thrS = .55; W.U.uAmp.value = .4; NM.forEach((n, i) => { const d = i === 4 ? Foe.make('donau') : merc(i === 3 ? 'f:tanker' : 'f:boxer', ['#6b4a3c', '#4c5a66', '#5a5f4c', '#7d868b', '#87919a', '#59463f'][i], i === 3 ? .58 : .48), f = K.friend(d, -520 + (i % 3) * 480, -230 - (i / 3 | 0) * 210, { n, v: 16, vm: 16, hp: 620, max: 620, no: i, path: [[30000, -300]] }); }); K.B.bx = 0; },
    tick(dt) { const B = K.B, v = (B.stop ? 3 : 16) ; B.bv = (B.bv ?? 16) + (v - (B.bv ?? 16)) * dt * .3; B.bx += B.bv * dt; for (const [x, z, p] of BG) { const a = x + B.bx, y = W.height(a, z) * .25; W.prop('cargo', a, y, z, 1, Math.sin(B.t * .5 + p) * .008, 0, .82 + (p * 7 % 3) * .13, Math.sin(B.t * .4 + p) * .012); if (Math.random() < dt * 5) fx.wash(a + 66, z + (Math.random() < .5 ? -8 : 8)); if (Math.random() < dt * .7) fx.puff(a - 62, 34, z, W.C.dark, 6, 6, 4); } for (const f of K.F) if (f.no != null) f.vm = B.stop ? 3 : 16; },
    marks: () => K.F.filter(f => !f.dead && (f.no != null || f.nm)).map(f => ({ x: f.x, z: f.z, y: 42, n: K.B.all6 ? 'ポラリス 6' : f.n, c: K.B.all6 ? '#ffd9a0' : '#7fd0ff', v: f.hp / f.max })), hitF(f) { if (f.no != null) { UI.portHit(); K.chat('oh', 13, f.n, ['1 発もらった。消火してる。機関は大丈夫だから、このまま走るよ。', '甲板に当たった。速力は落ちてない。隊列に残るよ。']); } }, lostF(f) { if (f.no == null) return; const n = K.F.filter(q => q.no != null && q.dead).length; say(L, `${f.n}、沈没。近くの船に、乗員の救助を頼みます。`); if (n > 2) K.fail('護衛していた船が 3 隻沈んだ'); },
    PH: {
      1: {
        goal: () => K.B.stop ? '船団が止まっている。動き出すまで守る' : `船団を守る　残りの敵 ${K.left()}`,
        enter() {
          Q.solo(); Snd.music('morning'); K.cine('in', 6.4); const P = K.P; Q.seq([[1.2, [[NM[0], 'ポラリス、こちらキャラバン 1。船団 40 隻、速力 12、隊列に入った。今日もよろしく頼むよ。'], [O, 'キャラバン 1、ポラリス、了解。本艦は船団の右側に付きます。'], [L, `右の沖に敵影、全部で ${3 + Q.wn(6)}。艇が 3、残りは無人機です。`]]],
          [9, () => Q.wave([['haze', 700, 2200], ['haze', 1000, 2300], ['ida', 400, 2100]], { x: P.x, z: P.z, g })], [30, () => { Q.wing(6, P.x + 900, P.z + 2300, g()); say(L, `無人機 ${Q.wn(6)}、船団の先頭に向かっています。`); }], [44, () => K.vampire(6, 1.3, 3300, { at: g(), sp: .5, gap: .5, to: '目標は船団。' })],
          [60, () => { K.B.stop = 0; Snd.music(null, 1.5); lines([[X, '全ての艦船に伝える。こちらは連邦遠征軍の司令官だ。'], [X, '護衛艦ポラリスの艦長、ポラリス 6 は死亡している。開戦初日の 10 月 14 日、艦橋への命中弾によるものだ。'], [X, '証拠の写真を各船に送った。ポラリスの艦橋だ。艦長の椅子には、帽子と勲章が置いてあるだけだ。'], [X, 'この 2 か月、無線で返事をしていたのは別の人間だ。諸君は、それを知らされていない。']]); }],
          [82, () => { K.B.stop = 1; Snd.music('low', 2); lines([[NM[1], 'キャラバン 2 だ。いまの話は本当か。写真が、こっちの画面にも出てる。'], [NM[2], 'キャラバン 3、機関を止める。本当の事を聞くまで、これ以上は進めない。'], [NM[0], 'ポラリス 6、聞いてるか。あんたがいるなら、いつものようにマイクを鳴らしてくれ。'], ['ポラリス', 'カチ、カチ。'], [NM[0], '……いまのは、誰が鳴らしたんだ。']]); }], [88, () => Q.wave([['okoze', 300, 2300], ['haze', 900, 2200], ['haze', -300, 2200]], { x: P.x, z: P.z, g })],
          [106, () => { lines([[L, '副長、船団が止まりました。本当の事を話しましょう。'], [O, 'ポラリス 5 です。艦長が亡くなったのは本当です。隠していたのは私です。申し訳ありません。'], ['ライトハウス', 'ライトハウスです。うちの 19 名は、ポラリスに島から出してもらいました。船団を通すのを、手伝わせてください。']]); }],
          [116, () => { const B = K.B; Snd.music('six', 2.5); B.all6 = 1; lines([['ライトハウス', '提案があります。敵はポラリスの電波を探しています。全員で「ポラリス 6」を名乗って、見分けられなくしませんか。'], ['オアシス', 'オアシスだ。いい考えだと思う。こちら、ポラリス 6。'], ['スパイダー', 'スパイダーもそうするよ。こちら、ポラリス 6。'], ['救助した船員', 'キャラバン 7 の乗員だった者です。私も助けてもらいました。こちら、ポラリス 6。'], [NM[0], '分かった。こちら、ポラリス 6。船団は 12 ノットに戻す。', () => { K.B.stop = 0; Snd.play('horn'); }], [NM[2], 'キャラバン 3、機関を始動した。止めてすまなかった。'], ['ハウンド 1', '元連邦軍の駆逐隊長です。こちら、ポラリス 6。', () => Snd.play('horn')], ['ポセイドン', '護衛隊群司令部だ。その方法でいい。全艦、そうしてくれ。'], [L, '了解しました。各船の位置は、本艦で把握しています。', () => Snd.play('horn')], [X, '同じ符号の電波がいくつもある。本物はどれだ。']]); }],
          [150, () => { K.B.stop = 0; K.rest(.2, 40); const P = K.P, h = Q.mate(old(), { x: P.x - 900, z: P.z + 260, h: 0, v: 40, vm: 50, slot: [-120, 330], n: H, nm: 1, hp: 1500, max: 1500 }); K.B.hat = h; lines([[H, 'ポラリス、シリウスだ。右後ろから合流する。'], [O, 'シリウス 6、その艦はどうしたんですか。'], [H, '解体待ちだった古い護衛艦だよ。主砲は撃てるが、暖房が壊れてて寒い。']]); }],
          [158, () => { Q.wave([['hata', 900, 2500], ['okoze', 300, 2300], ['kajika', 1400, 2300]], { x: P.x, z: P.z, g }); for (const e of K.E) if (e.id === 'hata') { e.hp = e.max = 2600 * DF().hp; } K.B.stk = 1; say('CIC', '敵の本隊が出てきました。巡洋艦 1、随伴 2。'); }], [178, () => K.vampire(8, 1.5, 3300, { sp: 1, gap: .35, f: .4, to: '狙いは分散しています。' })], [200, () => Q.wing(6, P.x + 700, P.z + 2300, g())]]);
        },
        step() { const B = K.B; if (B.all6) for (const f of K.F) if (f.no != null && !f.dead && Math.random() < .02 && K.left()) { const e = K.E.find(e => !e.dead && 'sml'.includes(e.k)); if (e && Math.hypot(e.x - f.x, e.z - f.z) < 2000) { const D = Math.hypot(e.x - f.x, e.z - f.z); K.shell({ sx: f.x + 40, sy: 14, sz: f.z, ex: e.x + rnd(-40, 40), ey: 6, ez: e.z + rnd(-40, 40), v: 420, dmg: 9, spl: 4, own: 1, ally: 1, cal: 76, w: 1 }); fx.muzzle(f.x + 40, 14, f.z, (e.x - f.x) / D, (e.z - f.z) / D, .7); Snd.at('gun', f.x, f.z, .5); } } if (B.pt > 204 && !K.left() && !K.inbound().length && !B.done) { B.done = 1; Snd.music(null, 3); after(4, () => K.go(2)); } }
      },
      2: {
        goal: () => '', enter() {
          const B = K.B; B.tEnd = B.t; K.sh = []; K.ms = []; K.tp = []; K.rings = []; UI.fade(1); after(1.4, () => { if (K.B !== B) return; UI.fade(0); Snd.music('done', 2); K.put(K.P, { v: 16 }); Q.scene('two', [[NM[0], '助かったよ。ところで、本当は誰が操艦してるんだい。'], [O, '当直士官です。10 月 14 日の朝に私が任せて、それからずっとです。', () => UI.stage('crew')], [NM[0], '当直士官って、まだ若いんじゃないのか。'], [L, 'はい。この艦の士官では、いちばん若いです。', () => UI.stage('her')], [NM[0], 'そうか。当直士官、何度も助けてもらって、ありがとう。港に着いたら礼に行くよ。', () => UI.stage('crew')], [O, 'いま操艦中なので、私が代わりに答えます。ありがとうございます。本人も聞いています。'], [L, '周囲に敵影ありません。川内港への到着は、今夜 8 時ごろの予定です。', () => UI.stage('her')]], () => K.win(0), { solo: 1, a: -.4, t: 2 }); });
        }
      }
    }
  };
});

Op(26, (K, Q) => {
  const { L, H, O, X, W, say, lines, after, rnd, brg, clamp } = K, MT = [['スピカ 6', 'L-KR-cls-KDX-III-B2', [160, 420]], ['アンタレス 6', 'L-JP-cls-murasame', [-160, 620]], ['カノープス 6', 'L-US-cls-DDG51-III', [60, -420]]];
  return {
    n: '大隅海峡の奪還', at: [.405, .622], way: [[.24, .672], [.315, .64], [.405, .622]], kt: 24, lb: [0, 46], date: '12 月 23 日　06 時 50 分', no: '連護第 77 号', sky: 'dawn', cpMax: 2, need: ['L-JP-cls-asagiri', 'L-KR-cls-KDX-III-B2', 'L-US-cls-DDG51-III'], foeWay: [[.62, .59], [.54, .612], [.45, .621]], foeT: '主力 12', isl: [[600, -2350, 1500, 420], [900, 2500, 1500, 400]],
    brf: [
      { t: '反攻の最初の目標は大隅海峡だ。11 月に敵が大隅半島へ上陸してから、連邦が押さえている。', at: [.42, .61], d: [['ring', [.405, .622], .026]] },
      { t: '連合の護衛艦 5 隻で、上陸部隊 2 万人の前を進む。先頭は、海峡をよく知っているポラリスに頼みたい。当直士官、よろしく頼む。', at: [.35, .63], d: [['ship', [[.30, .645], [.31, .665], [.285, .655], [.29, .635]], -.3], ['way']] },
      { t: '敵の主力は 12 隻と見ている。ここを抜ければ、上陸部隊を種子島と屋久島へ送れる。', at: [.50, .60], d: [['foe']] }],
    ob: [['任務', '連合の艦隊と、大隅海峡を取り返す'], ['失敗', '自艦の沈没'], ['味方', '護衛艦シリウス、スピカ、アンタレス、カノープス、攻撃機 2 機']], gl: { 1: ['敵の前衛を破る', '味方の 4 隻も、近くの敵を撃つ'], 2: ['敵の主力を沈める', '「TOT」を押すと、味方の艦も一緒に攻撃する'] },
    open(ph) { W.islands(this.isl.map(([x, z, r, h]) => ({ x, z, r, h, e: 1.15 }))); Object.assign(K.P, { x: -1300, z: 0, h: 0, v: 34 }); W.U.uAmp.value = .45; K.B.stk = 1; for (const [n, id, slot] of MT) Q.mate(id, { n, nm: 1, slot, x: K.P.x + slot[0], z: K.P.z + slot[1], h: 0, v: 30, vm: 46, hp: 1300, max: 1300 }); }, marks: () => K.F.filter(f => f.nm && !f.dead).map(f => ({ x: f.x, z: f.z, y: 34, n: f.n.split(' ')[0], c: '#7fd0ff', v: f.hp / f.max })), rows: () => [['残った味方', `${K.F.filter(f => f.nm && !f.dead).length + 1} / 4 隻`]],
    lostF(f) { lines([[f.n, '機械室に浸水した。自力で動けるが、戦闘は続けられない。後ろへ下がる。'], [L, `${f.n}、隊列から離れます。沈む心配はないそうです。`]]); }, hitF(f) { K.chat('mh', 14, f.n, ['艦尾に被弾。火災は消せる。戦闘を続ける。', '左舷に 1 発。速力は落ちていない。続ける。']); },
    PH: {
      1: {
        goal: () => `前衛を破る　残り ${K.left()}`,
        enter() {
          Snd.music('strait'); K.cine('in', 6.4); const w = l => Q.share(Q.wave(l, { x: K.P.x, z: K.P.z })); Q.seq([[1.2, [['スピカ 6', 'ポラリス、スピカ。右舷前方、占位よし。'], ['アンタレス 6', 'アンタレス、スピカの後方に占位。準備よし。'], ['カノープス 6', 'カノープス、左舷側に占位。いつでも撃てる。'], [H, 'シリウスは少し遅れる。機関が 1 基止まって、いま直させてる。古い艦だから、大目に見てくれ。']]], [6, () => w([['okoze', 2500, -500], ['okoze', 2600, 400], ['haze', 2300, -100], ['haze', 2350, 700]])], [34, () => { w([['okoze', 2400, 100], ['ida', 2200, -700], ['ida', 2250, 800]]); say(L, '前衛の 2 列目、方位 090。フリゲート 1、魚雷艇 2。'); }], [48, () => K.vampire(8, .05, 3300, { sp: .6, gap: .3, f: .5, to: '目標、艦隊全体。' })], [66, () => Q.wing(6, K.P.x + 2300, K.P.z - 900, null)]]);
        },
        step() { const B = K.B; if (B.pt > 70 && !K.left() && !B.done || B.pt > 170 && K.left() < 2 && !B.done) { B.done = 1; after(4, () => K.go(2)); } }
      },
      2: {
        goal: () => `主力を沈める　残り ${K.left()}`,
        enter(re) {
          const B = K.B; if (re) B.stk = 1; Snd.music('last', 1.5); K.rest(.2, 20); lines([[L, '敵主力、方位 090。戦艦級 1、巡洋艦 2、砲艦 2。こちらと同じ 5 隻です。'], [H, '10 年前にあいつが 1 隻で止めたのも、ちょうどこの辺だ。'], [O, 'CIC、手前の砲艦から割り当ててください。大きい艦は、TOT で狙います。']]); Q.seq([[2, () => { const l = Q.wave([['kue', 2700, 0, { hp: 3400, boss2: 1 }], ['hata', 2500, -560], ['hata', 2550, 520], ['kajika', 2350, -260], ['kajika', 2400, 260]], { x: K.P.x, z: K.P.z }); l[0].n = 'ガルド級旗艦'; for (const e of l) e.goal = null; Q.share(l); for (const e of l) for (const i of e.g) i.edmg *= .62; }], [30, () => K.vampire(7, -.1, 3300, { sp: .5, gap: .35, f: .5, to: '戦艦級の後方から発射。' })], [46, () => { K.rest(.12, 30); }], [52, () => say(X, '各艦、陣形を保て。ポラリス 6 はもういない。相手は普通の護衛艦だ。落ち着いて撃て。')], [74, () => Q.wing(6, K.P.x + 2200, K.P.z + 1100, null)], [96, () => K.vampire(6, .3, 3300, { sp: .7, gap: .35, f: .6, to: '続けて来ます。' })]]);
        },
        kill(e) { if (e.boss2) lines([['CIC', '敵旗艦、船体が折れました。沈みます。'], [X, '旗艦がやられた。残った艦は戦闘をやめて、洋上基地まで下がれ。']]); }, step() { const B = K.B; if (B.pt > 8 && !K.left() && !B.done) { B.done = 1; Snd.music(null, 3); after(5, () => K.go(3)); } }
      },
      3: { goal: () => '', enter() { const n = K.F.filter(f => f.nm && !f.dead).length + 2; Q.calm([[L, '海峡の東口まで、敵影ありません。上陸部隊に、通れると伝えます。'], ['スピカ 6', 'スピカ、了解。このまま東口で警戒に入る。'], [L, '副長、父を葬ったのは、この近くですか。'], [O, '10 月 17 日に、もっと西で水葬しました。北緯 30 度 45 分、東経 129 度 18 分です。'], [L, 'そうでしたか。日誌のその日の位置が空欄だったので、気になっていました。'], [O, '書けなくて、すみませんでした。戦争が終わったら、艦で行きましょう。'], [L, 'はい。お願いします。']], 32, { c: ['08 時 20 分', '大隅海峡'], m: 'dawn' }); } }
    }
  };
});

Op(27, (K, Q) => {
  const { L, H, O, X, W, fx, say, lines, after, rnd, brg, clamp } = K, PT = '志布志港務';
  function hit(x, y, z, d) { const B = K.B; B.gauge = Math.max(0, B.gauge - d * .8); fx.boom(x, y, z, d > 5 ? 4 : 1.5); Snd.at('boom', x, z, 1.5); Port.burn(x, y, z, d > 5 ? 1.6 : 1); UI.portHit(); K.chat('ph', 16, PT, ['倉庫に着弾した。消防艇を向かわせている。荷役は続けられる。', '桟橋で火災が起きた。消火しながら荷役を続ける。']); if (B.gauge <= 0) K.fail('志布志港が焼け落ちた'); }
  const boats = l => Q.wave(l.map(([id, x, z, gz]) => [id, x, z, { raid: 1, gz, act: null, vm: 30 }]), {});
  return {
    n: '志布志港の防空', night: 1, asw: 1, port: 1, at: [.30, .79], way: [[.30, .70], [.305, .745], [.30, .79]], kt: 18, lb: [14, 48], date: '12 月 26 日　23 時 10 分', no: '連護第 80 号', sky: 'night', gauge: '港', need: ['L-JP-cls-asagiri'], cpMax: 1,
    brf: [
      { t: '志布志港で、反攻に使う物資の荷下ろしを続けている。残りは 9 隻で、明日の朝には終わる予定だ。', at: [.29, .75], d: [['ring', [.235, .765], .024], ['txt', '志布志港', [.225, .815]]] },
      { t: '敵は今夜、無人機と艇と潜水艦で、同時に港を攻めてくると見ている。残っている兵力をほとんど出してくるだろう。', at: [.33, .77], d: [['line', [[.45, .70], [.34, .76]], 1], ['line', [[.46, .79], [.35, .79]], 1], ['line', [[.42, .87], [.33, .81]], 1]] },
      { t: '照明弾は港から上げるので、ポラリスが撃つ必要はない。夜が明けるまで、港を守ってもらいたい。', at: [.30, .77], d: [['way']] }],
    ob: [['任務', '夜が明けるまで、志布志港を守る'], ['失敗', '港の焼失、または自艦の沈没'], ['味方', '護衛艦シリウス、哨戒ヘリ、港の照明弾']], gl: { 1: ['志布志港を守る', '無人機は主砲、艇は誘導弾、潜水艦は「ヘリ」で攻撃する'] },
    open() { Port.open(.55); Object.assign(K.P, { x: -500, z: 40, h: 0, v: 22 }); W.U.uAmp.value = .35; }, site: hit, marks: () => [{ x: Port.QX, z: 0, y: 60, n: '港', c: '#7fd0ff' }, ...K.AS.lt.filter(m => m.a === K.P).map(m => ({ x: m.x, z: m.z, y: 3, n: '魚雷', c: '#a9f0cf' }))],
    bar: () => K.B.ph === 1 && !K.B.cine ? [clamp(K.B.pt / 190, 0, 1), `　夜明けまで ${Math.max(0, Math.ceil(190 - K.B.pt))} 秒`, 1] : null, tick(dt) { const B = K.B; if (B.ph !== 1 || B.over) return; B.stt = (B.stt ?? 8) - dt; if (B.stt < 0) { B.stt = 17; B.sn = (B.sn || 0) + 1; const e = K.E.filter(e => !e.dead && 'sml'.includes(e.k)).sort((a, b) => a.x - b.x)[0], a = e ? [e.x, e.z] : [500 + (B.sn % 3) * 300, (B.sn % 2 ? -1 : 1) * 500]; K.star(Port.QX, 30, 0, a[0], a[1], 0); } W.dim(clamp(.8 + B.pt / 900, .8, 1)); }, close() { W.dim(1); },
    PH: {
      1: {
        goal: () => '志布志港を守る',
        enter() {
          const st = { x: Port.QX + 40, z: 0, y: 14, site: 1, vx: 0, vz: 0 }; Snd.music('dark'); K.cine('in', 6.4); Q.seq([[1.2, [[PT, 'ポラリス、こちら志布志港務。荷役は残り 9 隻。市民にも手伝ってもらっている。作業中なので、照明は消せない。'], [O, '志布志港務、ポラリス、了解。照明はそのままで構いません。'], [L, '敵影、三方向。無人機、方位 060。水上、方位 090。潜水艦、方位 130。'], ['砲雷長', '各隊、ポラリス。本艦は空を取る。シリウスは艇、ケストレルは潜水艦を頼む。'], [H, 'シリウス、了解。艇はこっちで引き受ける。']]], [6, () => { boats([['haze', 2000, -300, -260], ['ida', 2150, 300, 220]]); K.AS.spawn(1500, 900, { t: 22, prey: 'P' }); Snd.music('strait', 2); }], [16, () => Q.wing(5, 2100, -1300, st)], [38, () => K.vampire(6, -.2, 3300, { at: st, sp: .5, gap: .5, to: '目標は港。' })],
          [52, () => { boats([['haze', 1900, 500, 300], ['haze', 2000, -500, -400]]); Q.wave([['okoze', 2300, 0]], {}); say('CIC', '水上、第 2 波。フリゲートが後ろにいます。'); }], [70, () => { K.AS.spawn(1300, -900, { t: 16, prey: 'P' }); Q.wing(5, 1900, 1500, st); }], [92, () => { lines([[PT, '志布志港務だ。この交信は放送でも流している。港の全員が聞いているよ。'], [H, '先に言ってくれよ。さっき機関長を怒鳴ったのも流れたのか。'], [PT, 'それは流していないよ。子供も聞いているからね。ヒュドラが来た晩に避難所で砲塔を数えていた子が、いま荷物の数を数えてくれているんだ。']]); }], [100, () => K.vampire(8, .1, 3300, { sp: .9, gap: .35, f: .4, to: '目標、港と本艦の両方。' })], [116, () => { Snd.music('last', 2); boats([['ida', 1900, -200, -120], ['ida', 1950, 200, 100], ['haze', 2100, 0, 0]]); Q.wave([['kajika', 2300, -500]], {}); say(X, '予備の艇も練習艇も出せ。夜明けまでに荷役を止めないと、反攻の物資がそろってしまう。'); }], [140, () => { Q.wing(6, 2000, -1100, st); K.AS.spawn(1200, 700, { t: 12, prey: 'P' }); }], [160, () => K.vampire(6, 0, 3300, { at: st, sp: .7, gap: .4, to: 'まだ来ます。' })]]);
        },
        step() { const B = K.B; if (B.pt > 190 && !B.done) { B.done = 1; K.E.forEach(e => { if (e.dead) return; e.tru = 1; e.raid = 0; e.act = null; e.goal = null; e.g = []; e.path = [[e.x + 5000, e.z]]; if (e.k === 'u') { e.st = 'flee'; e.t = 99; e.fh = 0; } if (e.k === 'a') e.away = 99, e.ah = 0; }); K.ms = K.ms.filter(m => m.own); K.tp = K.tp.filter(m => !m.foe); Snd.music(null, 3); lines([[L, '敵が離れていきます。三方向とも、引き揚げています。'], [PT, 'こちら志布志港務。いま、最後の船の荷下ろしが終わった。']]); after(8, () => K.go(2)); } }
      },
      2: { goal: () => '', enter() { Q.calm([[PT, '港の全員から、ありがとうと伝えてくれと言われている。おかげで荷物は全部そろった。'], [H, 'こちらこそ。みんな、早く寝てくれ。'], [PT, '数えてくれた子も、全部合っていたと喜んでいたよ。'], [L, 'よかったです。お疲れさまでしたと、伝えてください。'], [L, '副長、警戒機から報告です。南東 490 マイルに、海図にない島があるそうです。'], [O, '大きさは分かりますか。'], [L, '長さは 1.8 キロ。動いていて、針路はこちらです。'], [X, '第 8 段を始める。港が取れないなら、基地ごと志布志に乗り上げる。']], 33, { c: ['06 時 40 分', '志布志港'], m: 'low' }); } }
    }
  };
});

// ───────── 規格外の基地ザラタン：360 m の区画を 5 つ、つないである
const Zara = (K, Q) => {
  const { W, T, fx, rnd, clamp, wrap, loc, inside } = K, PITCH = 368, VAR = ['zarC', 'zarA', 'zarB', 'zarA', 'zarC'], big = Big(K); let e = null;
  const mat = () => W.shipMat({ pat: 0, col: '#7b837b' }, 9);
  // 砲塔：4 番目までは飛行甲板の横、2 つは端
  const TP = [[-2, -20, 14], [-1, 100, 18], [0, -120, 16], [0, 120, 16], [1, 100, 18], [2, 0, 14]], RD = [[0, -104, 44], [0, 102, 46]];
  function make(o = {}) {
    const g = Q.put(new T.Group()), m0 = mat(), mods = VAR.map((v, i) => { const m = new T.Mesh(Giant.shape(v), m0); m.scale.setScalar(.01); m.castShadow = m.receiveShadow = true; const q = new T.Group(); q.position.x = (i - 2) * PITCH; q.add(m); g.add(q); return { g: q, i, x: (i - 2) * PITCH, off: null }; }), con = [0, 1, 2, 3].map(i => { const m = new T.Mesh(Giant.shape('zcon'), m0); m.scale.setScalar(.01); m.position.x = (i - 1.5) * PITCH; g.add(m); return m; });
    e = { k: 'l', x: 0, z: 0, h: Math.PI, v: 5, vm: 5, vx: 0, vz: 0, alt: 0, hp: 9e9, max: 9e9, L: PITCH * 5 - 8, B: 152, top: 60, sc: 1, val: 9000, n: 'ザラタン', fires: [], roll: 0, dt: 0, s: { root: g, tilt: g, mat: m0, items: [], place() { }, dispose() { W.scene.remove(g); } }, mods, con, ...o };
    e.prof = (l, w) => { if (Math.abs(w) > 77 || Math.abs(l) > PITCH * 2.5) return null; const k = Math.round(l / PITCH), u = l - k * PITCH; if (w > 26) return VAR[k + 2] === 'zarB' ? (Math.abs(u) < 40 ? 100 : 64) : 62; return 44; };
    const mk = (n, x, y, z, hp, q) => ({ par: e, n, hp: hp * DF().hp, max: hp * DF().hp, k: 'p', L: 40, B: 30, r: 26, val: 1200, vx: 0, vz: 0, ...q, i: { x, y, z, top: 10, yaw: 0, a: 0, ...q.i } });
    e.tur = TP.map(([k, u, z], j) => { const d = Ship.blank('f:own'); const o = new T.Group(), t = Q.mesh('tur', '#6a7268', .04); o.position.set(k * PITCH + u, 43, z); o.add(t); g.add(o); return mk(`第 ${j + 1} 砲塔`, k * PITCH + u, 43, z, 900, { tur: 1, i: { o, muzzle: 13.5 * 4, h: 1.9 * 4, mesh: t, p: { s: 1 } } }); }); e.rad = RD.map(([k, u, z], j) => mk(`${j ? '前部' : '後部'}レーダー`, k * PITCH + u, 60, z, 1100, { rad: 1, r: 30, L: 50 })); e.cn = [0, 1, 2, 3].map(j => mk(`第 ${j + 1} 連結部`, (j - 1.5) * PITCH, 30, 0, 1500 * (o.ck || 1), { cn: 1, r: 60, L: 60, sh: 1 })); e.pt = [...e.tur, ...e.rad, ...e.cn]; e.tl = () => []; for (const q of e.pt) [q.x, q.y, q.z] = loc(e, q.i.x, q.i.y, q.i.z); K.Y = e; K.E.push(e); return e;
  }
  function step(dt) {
    if (!e || e.gone || K.Y !== e) return; const B = K.B, P = K.P, g = e.s.root, t = B.t; if (!e.dying) { e.v += (e.vm - e.v) * dt * .1; e.vx = Math.cos(e.h) * e.v; e.vz = Math.sin(e.h) * e.v; e.x += e.vx * dt; e.z += e.vz * dt; } else e.v *= Math.exp(-dt * .3); g.position.set(e.x, 0, e.z); g.rotation.y = -e.h;
    for (const m of e.mods) { const q = m.g; if (!m.off) { q.position.set(m.x, Math.sin(t * .5 + m.i * .9) * .9, 0); q.rotation.z = Math.sin(t * .5 + m.i * .9 + 1) * .0045; } else { const o = m.off; o.t += dt; o.v *= Math.exp(-dt * .05); m.dx = (m.dx || 0) + o.vx * o.v * dt; m.dz = (m.dz || 0) + o.vz * o.v * dt; q.position.set(m.x + m.dx, -Math.min(o.sk, o.t * o.sk * .035), m.dz); q.rotation.set(o.rx * Math.min(1, o.t / 26), o.ry * Math.min(1, o.t / 40), o.rz * Math.min(1, o.t / 26), 'YXZ'); if (Math.random() < dt * 9) { const p = loc(e, m.x + m.dx + rnd(-150, 150), 0, m.dz + rnd(-60, 60)); fx.puff(p[0], 6, p[2], W.C.white, 22, 5, rnd(5, 16)); } } }
    for (const q of e.pt) { [q.x, q.y, q.z] = loc(e, q.i.x, q.i.y + q.i.top * .4, q.i.z); q.vx = e.vx; q.vz = e.vz; if (q.tur && q.hp > 0) { const tx = P.x, tz = P.z, df = wrap(Math.atan2(tz - q.z, tx - q.x) - e.h - q.i.a); q.i.a = wrap(q.i.a + clamp(df, -.3 * dt, .3 * dt)); q.i.o.rotation.y = -q.i.a; q.on = Math.abs(wrap(Math.atan2(tz - q.z, tx - q.x) - e.h - q.i.a)) < .12; } if (q.kick) { q.kick = Math.max(0, q.kick - dt * .7); q.i.mesh.position.x = -7 * q.kick * q.kick; } if (q.cn) { q.sh = !(q.open > 0); if (q.hp > 0 && q.open > 0) { for (const s of [-1, 1]) if (Math.random() < dt * 30) { const p = loc(e, q.i.x + rnd(-4, 4), 0, s * 74); fx.spray(p[0], rnd(20, 36), p[2], rnd(-6, 6), rnd(-2, 9), rnd(-6, 6), 2.4); fx.puff(p[0], 34, p[2], W.C.white, 9, 4, 8); } if (!q.l) q.l = W.lamp(0, 0, 0, 160, [1.7, .7, .2]); const s = Math.sign(-(P.x - e.x) * Math.sin(e.h) + (P.z - e.z) * Math.cos(e.h)) || 1, p = loc(e, q.i.x, 26, s * 84); Object.assign(q.l, { x: p[0], y: 26, z: p[2], k: Math.min(1, q.open) }); q.z = p[2]; q.x = p[0]; q.y = 30; } else if (q.l) { W.lampOff(q.l); q.l = null; } } if (q.hp <= 0 && !q.cn && Math.random() < dt * 12) fx.burn(q.x + rnd(-10, 10), q.y, q.z + rnd(-10, 10), 2.6); }
    if (Math.random() < dt * 20) { const p = loc(e, e.L * .5, 0, rnd(-60, 60)); fx.spray(p[0], 2, p[2], e.vx * 1.4 + rnd(-6, 6), rnd(3, 10), e.vz * 1.4 + rnd(-6, 6), 3); }
  }
  // 砲塔 1 つが撃つ
  function fire(n = 1) { const l = e.tur.filter(q => q.hp > 0 && q.on && Math.hypot(q.x - K.P.x, q.z - K.P.z) < 3200); if (!l.length) return 0; for (let i = 0; i < n; i++) { const q = l[(K.B.vn = (K.B.vn || 0) + 1) % l.length], D = Math.hypot(K.P.x - q.x, K.P.z - q.z), T0 = clamp(D / 520, 4.3, 8), k = rnd(.5, 1); K.after(i * .9, () => { if (q.hp > 0 && K.B && !K.B.over && !e.dying) big.salvo(q, K.P.x + K.P.vx * T0 * k + rnd(-40, 40), K.P.z + K.P.vz * T0 * k + rnd(-40, 40), { T: T0, n: 3, r: 66, dm: .62, ck: .9, gap: 7, open: 0, fk: .8 }); }); } return 1; }
  const wing = n => { const p = loc(e, e.L * .45, 50, -30); for (let i = 0; i < n; i++) K.after(i * .6, () => { if (!K.B || K.B.over || e.dying) return; const u = K.uav(p[0] + rnd(-14, 14), p[2] + rnd(-14, 14), 56, K.P); u.h = e.h; Snd.at('msl', p[0], p[2], .7); }); };
  function broke(q) { q.hp = 0; K.B.score += q.val; UI.pop(q.val); UI.mark(`${q.n} 破壊`, 1); K.B.sl = 1; W.lamp(q.x, q.y + 30, q.z, 430, [2.8, 1.5, .65], 1.2); fx.boom(q.x, q.y, q.z, 6); fx.boom(q.x, q.y + 18, q.z, 4); Snd.at('blast', q.x, q.z, 1.2); W.shake = Math.max(W.shake, 1); K.B.log.push({ t: K.B.t, x: q.x, z: q.z, n: q.n }); if (q.tur) { q.i.o.visible = false; } if (q.l) { W.lampOff(q.l); q.l = null; } K.M.PH[K.B.ph].broke?.(q); }
  function split(j) { const m = j < 2 ? e.mods.filter(m => m.i <= j && !m.off) : e.mods.filter(m => m.i > j && !m.off), s = j < 2 ? -1 : 1; for (const q of m) q.off = { t: 0, v: 3.4 + rnd(1), vx: s * .8, vz: rnd(-1, 1), sk: rnd(9, 20), rx: rnd(-.12, .12), ry: rnd(-.2, .2), rz: s * rnd(.03, .07) }; e.con[j].visible = false; }
  return { make, step, fire, wing, broke, split, PITCH, get e() { return e; } };
};

Op(28, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, clamp, sm } = K, Z = Zara(K, Q);
  return {
    n: '洋上基地ザラタン', at: [.52, .79], way: [[.38, .78], [.45, .785], [.52, .79]], kt: 26, lb: [0, 46], date: '12 月 29 日　10 時 30 分', no: '連護第 83 号', sky: 'cold', stp: 1, sal: 6, mcd: 6, cpMax: 2, need: ['L-JP-cls-asagiri', 'L-KR-cls-KDX-III-B2', 'L-US-cls-DDG51-III'], foeWay: [[.72, .80], [.63, .795], [.56, .79]], foeT: '全長 1.8 km', weak: 1.8, bf: 0,
    brf: [
      { t: '警戒機が見つけたのは、連邦の洋上基地だ。360 メートルの区画を 5 つつないで、全長 1.8 キロある。飛行場と兵舎のほか、病院や学校もある。', at: [.60, .79], d: [['foe']] },
      { t: '志布志港へ向かっていて、あと 1 日と少しで着く。計画書の第 8 段のとおり、港に乗り上げるつもりだ。', at: [.42, .78], d: [['line', [[.55, .79], [.25, .77]], 1]] },
      { t: '今日は、レーダー 2 基と砲塔 6 基を壊してもらいたい。砲が残っていると、近づいて止めることができない。', at: [.52, .79], d: [['way'], ['ring', [.54, .79], .026]] }],
    ob: [['任務', 'ザラタンの護衛を破り、レーダーと砲塔を壊す'], ['失敗', '自艦の沈没'], ['味方', '護衛艦シリウス、スピカ、カノープス、攻撃機 2 機']], gl: { 1: ['護衛の艦を沈める', '奥に見えるザラタンは、護衛を沈めてから狙う'], 2: ['レーダー 2 基と砲塔 6 基を壊す', 'レーダーを 2 基とも壊すと、敵の砲撃が減る'] },
    plan: { cap: '元の「移動洋上基地」は、区画をつないで最長 約 1.8 km にする案。費用に見合わないとされ、造られなかった。', t: '移動洋上基地の検討　2001 年', d: '1 区画 360 m', draw: (...a) => (Op.zarD ||= Hydra.lineArt(() => [[Giant.shape('zarB'), 0, 0, 0, 0, 1]], 420, { y0: 12, v: [[1, .78, .32, .5]] }))(...a) },
    open(ph) { Object.assign(K.P, { x: -400, z: 200, h: 0, v: 34 }); W.U.uAmp.value = .5; K.B.stk = 1; const e = Z.make({ x: ph > 1 ? 2300 : 3900, z: -300, vm: 7, v: 7 }); for (const [n, id, slot] of [['スピカ 6', 'L-KR-cls-KDX-III-B2', [100, 460]], ['カノープス 6', 'L-US-cls-DDG51-III', [60, -420]]]) Q.mate(id, { n, nm: 1, slot, x: K.P.x + slot[0], z: K.P.z + slot[1], h: 0, v: 30, vm: 46, hp: 1500, max: 1500 }); }, close() { const e = Z.e; if (e) for (const q of e.cn) if (q.l) W.lampOff(q.l); },
    tick(dt) { Z.step(dt); }, broke: q => Z.broke(q), marks: () => [...K.F.filter(f => f.nm && !f.dead).map(f => ({ x: f.x, z: f.z, y: 34, n: f.n.split(' ')[0], c: '#7fd0ff' })), ...(K.B.ph === 1 && !K.B.cine ? [{ x: Z.e.x, z: Z.e.z, y: 130, n: 'ザラタン', br: 1 }] : [])], lostF(f) { say(f.n, '被弾多数。戦闘を続けられない。隊列を離れる。'); },
    CINE: { zar(u) { const e = Z.e, w = sm(0, 1, u); if (u < .6) { const p = K.loc(e, 1150 - w * 500, 0, -330), q = K.loc(e, 700 - w * 900, 0, 0); K.cq.set(p[0], 16 + w * 12, p[2]); K.cl.set(q[0], 52, q[2]); } else { const p = K.loc(e, -1000 + w * 300, 0, 620), q = K.loc(e, 100, 0, 0); K.cq.set(p[0], 330 - w * 60, p[2]); K.cl.set(q[0], 20, q[2]); } } },
    PH: {
      1: {
        goal: () => `護衛の艦を沈める　残り ${K.left()}`,
        enter() {
          Snd.music('low'); K.cine('in', 6.4); Q.seq([[1.2, [[L, 'ザラタンを視認。方位 090。甲板に、建物と滑走路が見えます。'], [H, 'あれ全部で 1 つの基地か。町みたいだな。'], ['ハウンド 1', 'もとは町です。私たちの町の 5 分の 1 を切り離して、基地にしました。']]], [6.4, () => { Z.e.x = K.P.x + 2600; K.cine('zar', 8.5); Snd.music('fight', 1); }], [8.4, () => UI.card('移動洋上基地・全長 1,832 m', 'ザラタン')], [15.5, () => { const l = Q.share(Q.wave([['hata', 1700, -500], ['okoze', 1500, 300], ['okoze', 1700, 900], ['kajika', 1700, -1000]], { x: K.P.x, z: K.P.z })); for (const e of l) for (const i of e.g) i.edmg *= .5; lines([['スピカ 6', '護衛が 4 隻、前に出てきた。こっちで 2 隻引き受ける。'], ['砲雷長', '対水上戦闘、CIC 指示の目標。敵の随伴艦から先に片付ける。']]); }], [40, () => { Z.wing(5); say('見張り', '基地の滑走路から、無人機、発進！'); }], [58, () => K.vampire(7, 0, 3300, { sp: .6, gap: .4, f: .5, to: '基地の向こう側から発射。' })], [80, () => Z.wing(4)]]);
        },
        step() { const B = K.B; if (!B.cine) { Z.e.vm = Math.hypot(Z.e.x - K.P.x, Z.e.z - K.P.z) > 2000 ? 14 : 4; } if (B.pt > 22 && !K.E.some(e => !e.dead && e !== Z.e && 'sml'.includes(e.k)) && !B.done) { B.done = 1; after(4, () => K.go(2)); } }
      },
      2: {
        goal: () => `レーダーと砲塔を壊す　${[...Z.e.rad, ...Z.e.tur].map(q => q.hp > 0 ? '■' : '□').join('')}`,
        enter(re) { const e = Z.e, B = K.B; K.rest(.25, 40); e.tl = () => [...e.rad, ...e.tur]; e.vm = 8; Snd.music('last', 1.5); lines([['砲雷長', '目標、甲板のレーダーと砲塔。数、8。主砲、誘導弾、攻撃始め。'], [X, '砲塔は全部使え。この基地は、撃たれても沈まない。針路は変えるな。'], [O, 'レーダーを先に狙ってください。2 基とも壊せば、砲の狙いが甘くなります。']]); Q.seq([[34, () => K.vampire(6, .1, 3300, { sp: .7, gap: .4, f: .4, to: '基地の甲板から発射。' })], [60, () => K.rest(.1, 30)], [70, () => Q.wave([['haze', 1500, 700], ['haze', 1600, -700]], { x: K.P.x, z: K.P.z })]]); },
        step(dt) { const B = K.B; if (B.cine || B.done) return; B.ft = (B.ft ?? 5) - dt; if (B.ft < 0) B.ft = Z.fire(Z.e.rad.every(q => q.hp <= 0) ? 1 : 2) ? 7.6 : 1.2; B.wt = (B.wt ?? 16) - dt; if (B.wt < 0) { B.wt = 26; if (Q.planes() < 3) Z.wing(4); } },
        broke(q) { const e = Z.e, r = e.rad.filter(q => q.hp > 0).length, n = r + e.tur.filter(q => q.hp > 0).length; if (q.rad && !r) lines([['電子戦', '敵のレーダー波、2 基とも止まりました。'], [L, '敵の弾着が散り始めています。目視で撃っているようです。']]); if (n === 3) say('カノープス 6', '残り 3 つだ。こっちは誘導弾が残り少ない。'); if (!n && !K.B.done) { K.B.done = 1; Snd.music(null, 3); after(4, () => K.go(3)); } }
      },
      3: { goal: () => '', enter() { Z.e.tl = () => []; K.E.filter(q => q !== Z.e && !q.dead).forEach(q => { q.tru = 1; q.act = null; q.g = []; }); Q.calm([[L, 'ザラタンの砲は全部止まりました。ただ、速力も針路も変わっていません。'], [X, '砲はもういい。機関は無事だ。このまま志布志まで進め。'], ['スピカ 6', 'スピカ、残弾なし。補給に下がらせてもらう。'], ['カノープス 6', 'カノープスも同じだ。戻れるのは、早くて明日の夕方になる。'], [L, 'ザラタンが志布志に着くのも、明日の夕方の予定です。'], [H, 'なら、うちとポラリスだけで止めるしかないな。'], [O, 'ハウンド 1 に基地の構造を聞いて、方法を考えます。']], 33, { c: ['12 時 10 分', '志布志港まで 170 マイル'], o: Z.e, d: 1150, y: 90, m: 'low' }); } }
    }
  };
});

Op(29, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, clamp, sm } = K, Z = Zara(K, Q), D0 = 3050, PX = -3300;
  const togo = () => Math.max(0, Z.e.x - 920 - PX), up = () => Z.e.cn.filter(q => q.hp > 0);
  return {
    n: 'ザラタンの阻止', sy: .42, at: [.375, .83], way: [[.285, .775], [.325, .80], [.375, .83]], kt: 20, lb: [4, 48], date: '12 月 30 日　15 時 50 分', doc: ['第 8 段　そのまま住む', '兵員とその家族、合わせて 2 万人を一度に運ぶ。桟橋、病院、学校は、先に基地の上に造っておく。', '手段：洋上基地ごと志布志港に乗り上げ、そのまま陸とつなぐ。', '問題点：一度乗り上げると動かせない。帰りの輸送は計画に入っていない。（手書き）'], no: '連護第 84 号', sky: 'dusk', stp: 1, sal: 6, mcd: 6, weak: 2, cpMax: 1, need: ['L-JP-cls-asagiri'], tag: t => t.open > 0 && t.cn && '連結部が開いた', foeWay: [[.55, .835], [.47, .832], [.40, .83]], foeT: '港まで 3 マイル',
    brf: [
      { t: 'ザラタンは港の沖まで来ている。砲はもう撃てないが、重さが 300 万トンあるので、普通に撃っても止まらない。', at: [.36, .80], d: [['foe']] },
      { t: '中に 2 万人いるので、沈めてはならない。区画のつなぎ目が 4 か所あり、うねりで順番に開く。そこを撃って切り離し、止めてもらいたい。', at: [.35, .80], d: [['ship', [[.375, .80], [.40, .80], [.425, .80], [.45, .80]], 0, 1], ['x', [[.3875, .80], [.4125, .80], [.4375, .80]]]] },
      { t: '志布志の市民 3 万人は、高台に避難している。家も港も残っているので、着く前に止めてほしい。', at: [.29, .78], d: [['ring', [.235, .765], .024], ['way']] }],
    ob: [['任務', '連結部 4 か所を壊して、ザラタンを港に着く前に止める'], ['失敗', 'ザラタンが志布志港に着く、または自艦の沈没'], ['味方', '護衛艦シリウス、攻撃機 2 機']], gl: { 1: ['連結部 4 か所を壊す', '順番に開く。湯気が出て開いている間だけ、弾が効く'] }, bar: () => K.B.ph === 1 && !K.B.cine ? [clamp(togo() / D0, 0, 1), `　港まで ${(togo() / 1852).toFixed(1)} マイル`] : null,
    marks: () => K.B.ph === 1 && !K.B.cine ? [...up().filter(q => q.open > 0 && q !== K.B.lock).map(q => ({ x: q.x, z: q.z, y: 60, n: '開いた', br: 1 })), { x: PX, z: 0, y: 60, n: '志布志港', c: '#7fd0ff' }] : [], open() { Object.assign(K.P, { x: -900, z: -620, h: .1, v: 30 }); W.U.uAmp.value = .7; K.B.stk = 1; const e = Z.make({ x: PX + 920 + D0, z: 0, vm: 9.6, v: 9.6, ck: 1.3 }); for (const q of [...e.tur, ...e.rad]) { q.hp = 0; if (q.tur) q.i.o.visible = false; } e.tl = () => up(); }, close() { const e = Z.e; if (e) for (const q of e.cn) if (q.l) W.lampOff(q.l); W.dim(1); }, tick(dt) { Z.step(dt); }, broke: q => Z.broke(q),
    ap() { const e = Z.e, l = up(), q = l.find(q => q.open > 0) || l[0]; if (!q) return null; const c = K.loc(e, q.i.x, 0, -620); return [c[0], c[2]]; },
    CINE: { zc(u) { const e = Z.e, p = K.loc(e, 700 - u * 260, 0, -420), q = K.loc(e, 200, 0, 0); K.cq.set(p[0], 20 + u * 22, p[2]); K.cl.set(q[0], 40, q[2]); }, brk(u, C) { const e = Z.e, a = e.h + 2 + C.t * .012, D = 1250; K.cq.set(e.x + Math.cos(a) * D, 110 + C.t * 2.4, e.z + Math.sin(a) * D); K.cl.set(e.x, 30, e.z); } },
    PH: {
      1: {
        goal: () => `連結部を壊す　${Z.e.cn.map(q => q.hp > 0 ? '■' : '□').join('')}`,
        enter() {
          Snd.music('low'); K.cine('zc', 6.4); Q.seq([[1.2, [[L, 'ザラタン、速力 6 ノット。このままだと、16 分で志布志港に着きます。'], [H, '横腹に当てても、へこむだけだ。どこを撃てばいい。'], [O, '区画のつなぎ目です。うねりで開いた時に撃ってください。']]], [7, () => { Snd.music('last', 1); say(L, 'つなぎ目は 4 か所あって、順番に開きます。湯気が出たら、そこを撃ってください。'); }], [16, () => Q.wave([['haze', 1500, -900], ['haze', 1600, -300]], { x: K.P.x, z: K.P.z })], [44, () => { Z.wing(5); }], [66, () => { K.vampire(6, .3, 3300, { sp: .6, gap: .4, f: 0, to: '甲板に残った発射機から発射。' }); }], [92, () => { say(X, '機関は全力のままでいい。護衛は前へ出て、連結部を守れ。'); Q.wave([['okoze', 1700, -700], ['ida', 1500, -300]], { x: K.P.x, z: K.P.z }); }], [130, () => Z.wing(5)], [170, () => K.vampire(6, -.3, 3300, { sp: .6, gap: .4, f: 0, to: 'また甲板の発射機からです。' })]]);
        },
        step(dt) { const B = K.B, e = Z.e; if (B.cine || B.done) return; B.vent = (B.vent ?? 1.5) - dt; if (B.ST && !B.oq) { const g = B.ST.tg; if (g && g.cn) { B.oq = 1; after(Math.max(.1, B.ST.tot - B.t - 1.2), () => { g.open = 4; }); } } if (!B.ST) B.oq = 0; if (B.vent < 0) { const l = up(); if (l.length) { l[B.on = ((B.on ?? -1) + 1) % l.length].open = 6.2; B.vent = 7; } } if (togo() <= 0) K.fail('ザラタンが志布志港に乗り上げた'); if (togo() < 1100 && !B.w1) { B.w1 = 1; say('志布志港務', '志布志港務だ。管制室の窓から、もう目の前に見える。急いでくれ！'); } },
        broke(q) { const e = Z.e, j = e.cn.indexOf(q), n = up().length; Z.split(j); e.vm = [0, 5.4, 7, 8.4][n] ?? 9; if (n === 3) lines([['見張り', '連結部が切れました！　切れた区画が離れていきます！'], [L, '残り 3 か所です。']]); if (n === 2) say(X, '離れた区画は置いていけ。残りの機関で、まだ港まで行ける。'); if (n === 1) lines([[H, 'あと 1 か所だ。当直士官、頼むぞ。'], [L, '最後の連結部、まもなく開きます。用意してください。']]); if (!n) { K.B.done = 1; for (const m of e.mods) if (!m.off) m.off = { t: 0, v: 3, vx: 0, vz: m.i % 2 ? .8 : -.8, sk: 14, rx: .07, ry: .1, rz: .03 }; e.dying = 1; e.vm = 0; K.B.ST = null; K.B.score += e.val; K.B.kills++; K.sh = []; K.rings = []; K.ms = K.ms.filter(m => m.own); K.E.filter(q => q !== e && !q.dead).forEach(q => { q.tru = 1; q.act = null; q.g = []; }); Snd.music(null, 2); after(3, () => K.go(2)); } }
      },
      2: { goal: () => '', enter() { K.B.tEnd = K.B.t; K.cine('brk', 1e9, { hold: 1 }); after(1, () => lines([['見張り', '止まりました！　5 つに分かれて、全部止まっています！'], ['志布志港務', '志布志港務、確認した。港の手前で止まっている。波は来たが、岸壁は無事だ。']])); after(12, () => { Snd.music('done', 1); lines([[H, '中の 2 万人は大丈夫なのか。'], ['ハウンド 1', '大丈夫です。区画ごとに浮くように造ってあります。'], [L, 'ザラタンから小型艇 1、沖へ離れていきます。敵の司令官が乗っているようです。'], [O, '追わなくていいです。先に、中の人の救助を手配してください。']]); }); after(26, () => { Snd.music(null, 2); lines([[X, '計画は 8 段とも失敗した。使える艦は、無人艦が 1 隻だけだ。'], [X, 'ポラリス 6 の 10 年分の航跡と交信を覚えさせてある。それを出せ。'], ['エコー', 'カチ、カチ。'], [L, '副長、いまの音は本艦ではありません。でも、鳴らし方が父と同じです。'], [O, '艦長のはずがありません。発信源の方位を取ってください。']]); }); after(50, () => K.win(0)); } }
    }
  };
});

Op(30, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, tb, clamp, wrap, sm } = K, EC = 'エコー', AN = 'ポラリス';
  function echo(x, z) { const d = Giant.echo(), a = K.agent(d, 'l'); Object.assign(a, { n: EC, x, z, h: Math.PI, v: 30, vm: 34, hp: 16000 * DF().hp, max: 16000 * DF().hp, sc: 1, tr: .2, val: 12000, side: 1, mc: 1e9, pc: 9, g: [], pd: 0, boss2: 1, arm: .34, R: 1200, top: 26 }); a.s.place(x, z, a.h, 30, 0, 0); a.gun = a.s.items.filter(i => i.w.k === 'gun' && i.w.cal > 100); a.stp = step; K.E.push(a); K.B.ec = a; return a; }
  // あの男の動きの写し：弾を見てから、必ず左へ切る。切り終わった一瞬だけ、横腹の扉が開く
  function step(e, dt) {
    const B = K.B, P = K.P; if (e.dead) { e.dt += dt; e.down -= dt * (.35 + e.dt * .06); e.s.down = e.down; e.s.pitchK = (e.s.pitchK || 0) - dt * .0045 * Math.min(1, e.dt * .3); e.roll += dt * .014; e.v *= Math.exp(-dt * .3); e.x += Math.cos(e.h) * e.v * dt; e.z += Math.sin(e.h) * e.v * dt; e.s.place(e.x, e.z, e.h, e.v, e.roll, dt); for (let i = 0; i < 2; i++) if (Math.random() < dt * 16) { const p = K.loc(e, rnd(-110, 90), 9, rnd(-10, 10)); fx.burn(p[0], Math.max(4, p[1] + e.down), p[2], 1.8); } if (e.dt > 60) e.gone = 1; return; } const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz), be = Math.atan2(dz, dx), fr = B.cine && B.cine.frz, k = e.hp / e.max; e.t0 = (e.t0 || 0) + dt; let want = d > 1500 ? be : d < 650 ? be + 2.2 : be - 1.35, tr = .13; e.dg = (e.dg ?? 7) - dt;
    if (!fr && !B.over && e.dg < 0 && !(e.lt > 0) && K.sh.some(s => s.own && !s.ally && Math.hypot(s.ex - e.x, s.ez - e.z) < 260)) { e.lt = 5.2; e.dg = k < .35 ? 8.5 : 11; if (B.ph > 1 || B.ls > 1) K.chat('left', 15, L, ['エコー、左へ切りました。まもなく横腹の扉が開きます。', '左に回頭しています。扉が開いたら撃ってください。', 'また左へ切りました。横腹の扉が開くのを待ってください。']); B.ls = (B.ls || 0) + 1; } if (e.lt > 0) { e.lt -= dt; want = e.h - 1.2; tr = .34; if (e.lt < 2.2 && !(e.open > 0)) e.open = 4.6; }
    if (!fr) { const w = wrap(want - e.h); e.h += clamp(w, -tr * dt, tr * dt); e.v += ((B.ph === 3 && k < .2 ? 18 : e.vm) - e.v) * dt * .4; e.roll += (clamp(w, -1, 1) * -.07 - e.roll) * dt * 2; } e.vx = Math.cos(e.h) * e.v; e.vz = Math.sin(e.h) * e.v; e.x += e.vx * dt; e.z += e.vz * dt; e.s.place(e.x, e.z, e.h, e.v, e.roll, dt); for (const f of e.fires) if (Math.random() < .24) { const p = K.loc(e, f[0], f[1], f[2]); fx.burn(p[0], p[1], p[2], 1.1); } if (e.open > 0) for (let i = 0; i < 2; i++) if (Math.random() < dt * 26) { const p = K.loc(e, rnd(-50, 60), 5, 15); fx.puff(p[0], p[1], p[2], W.C.white, 6, 4, rnd(3, 8)); }
    for (const i of e.gun) { if (i.off) continue; const [wx, , wz] = K.loc(e, i.x, i.y, i.z), w = wrap(Math.atan2(P.z - wz, P.x - wx) - e.h - i.yaw - i.a); i.a = wrap(i.a + clamp(w, -.7 * dt, .7 * dt)); i.o.rotation.y = -(i.yaw + i.a); i.on = Math.abs(w) < .2; }
    if (B.over || B.cine) return; e.gc = (e.gc ?? 5) - dt; if (e.gc < 0 && d < 2600) { const l = e.gun.filter(i => i.on && !i.off); if (l.length) { e.gc = k < .35 ? 4.6 : 6; const T0 = clamp(d / 430, 3.2, 7) * 1.4, hb = S.hb || [0, 0], n = hb[0] + hb[1], R = B.ph === 1 ? 0 : n > 6 ? hb[1] / n : .7, s = Math.random() < R ? 1 : -1, q = 24 + rnd(30); if (B.ph > 1) B.gs = (B.gs || 0) + (s > 0 ? 1 : 0); K.lob(e, l[(e.gn = (e.gn || 0) + 1) % l.length], P.x + P.vx * T0 * .5 - Math.sin(P.h) * s * q, P.z + P.vz * T0 * .5 + Math.cos(P.h) * s * q, { n: 3, r: 52, dm: .36, ck: .6 }); } }
    e.dc2 = (e.dc2 ?? 8) - dt; if (e.dc2 < 0 && d < 2100) { e.dc2 = 2.9; for (const i of e.gun) { if (!i.on || i.off) continue; const [mx, my, mz] = K.muzzle(i), q = d / 470, s = 13 + d * .012; for (let k = 0; k < 2; k++) K.shell({ sx: mx, sy: my, sz: mz, ex: P.x + P.vx * q + rnd(-s, s) + rnd(-s, s), ey: 5, ez: P.z + P.vz * q + rnd(-s, s) + rnd(-s, s), v: 470, dmg: 9, spl: 5, cal: 155, w: 1.5 }); fx.muzzle(mx, my, mz, dx / d, dz / d, 1.2); Snd.at('gun', e.x, e.z, 1); } }
    e.sc2 = (e.sc2 ?? 14) - dt; if (e.sc2 < 0) { e.sc2 = k < .35 ? 17 : 21; const n = B.ph === 1 ? 6 : B.ph === 2 ? 8 : 9; UI.alert('対艦誘導弾'); Snd.play('alarm'); K.chat('ev', 12, 'CIC', ['エコー、甲板から多数発射！', '発射炎、多数！　全弾、本艦に向かう！']); for (let i = 0; i < n; i++) after(i * .22, () => { if (e.dead || !K.B || K.B.over) return; const p = K.loc(e, -60 + (i * 23 % 130), 9, i % 2 ? 6 : -6); K.missile({ x: p[0], y: p[1], z: p[2], dx: rnd(-.2, .2), dy: 1, dz: rnd(-.2, .2), up: 1.1, v: rnd(198, 216), dmg: 40, sz: 1.7, sk: 1, pop: i % 3 === 0 }); fx.vls(p[0], p[1], p[2], 1); Snd.at('vls', p[0], p[2], 1); }); }
    if (B.ph > 1) { e.tc = (e.tc ?? 8) - dt; if (e.tc < 0 && d < 1400) { e.tc = B.ph === 3 ? 17 : 26; K.fish(e, P, 3); } }
  }
  return {
    n: '無人艦エコー', night: 1, at: [.325, .575], way: [[.24, .69], [.27, .63], [.325, .575]], kt: 22, lb: [0, 46], date: '12 月 31 日　23 時 30 分', doc: ['最後の頁　計画外の無人艦　（手書き）', 'ポラリス 6 と同じ操艦をする艦を 1 隻造る。人は乗せない。', '手段：10 年分の交信と航跡から、声と舵の癖を写す。', '問題点：避ける時の癖もそのまま写っている。癖を知っている相手には、動きを読まれるおそれがある。'], no: '連護第 85 号', sky: 'night', cpMax: 3, need: ['L-JP-cls-asagiri'], tag: t => t === K.B.ec && t.open > 0 && '横腹が開いた', mr: 2900, bf: 0,
    brf: [
      { t: '大隅海峡の外に、連邦の無人艦が 1 隻いる。符号は「エコー」。人は乗っていない。', at: [.33, .58], d: [['ship', [[.34, .56]], 2.6, 1]] },
      { t: '亡くなったポラリス 6 の操艦と声を、連邦が 10 年分の記録から機械に覚えさせた艦だ。撃たれると必ず左へ避ける癖も同じだと聞いている。', at: [.33, .57], d: [['ring', [.34, .56], .024]] },
      { t: '停戦は午前 0 時に発効するが、エコーは連邦政府の停止命令を受け付けていない。付近の船が襲われる前に、沈めてもらいたい。', at: [.29, .62], d: [['way']] }],
    ob: [['任務', 'エコーを沈める'], ['失敗', '自艦の沈没'], ['味方', '護衛艦シリウス、攻撃機 2 機']], gl: { 1: ['エコーを沈める', '撃つと必ず左へ避ける。直後に開く横腹の扉を狙う'], 2: ['エコーを沈める', '敵は、よく避ける向きを狙ってくる。左右を混ぜて避ける'], 3: ['エコーを沈める', '敵の撃つ間隔が短くなる。左右を混ぜて避ける'] },
    plan: { cap: '元の構想は、約 500 発の垂直発射筒を 50 人以下で動かす艦。1997 年に取りやめになった。これを無人の艦に変えてある。', t: '多弾艦の構想　1996 年', d: '発射筒 約 500', draw: (...a) => (Op.echD ||= Hydra.lineArt(() => [[W.shape({ t: 'f:echo', q: {} }).g, 0, 0, 0, 0, 1]], 270, { y0: 6 }))(...a) },
    open(ph) { Object.assign(K.P, { x: 0, z: 0, h: 0, v: 28 }); W.U.uAmp.value = .5; if (ph > 1) { const e = echo(1300, -400); e.hp = e.max * (ph === 2 ? .68 : .34); } }, tick() { const B = K.B; if (B.ph < 4) W.dim(1); }, close() { W.dim(1); }, rows: () => { const h = S.hb || [0, 0], n = Math.max(1, h[0] + h[1]); return [['右へ避けた割合', `${Math.round(h[1] / n * 100)} %`]]; },
    CINE: { ec(u) { const e = K.B.ec, a = e.h + .7 - u * .5; K.cq.set(e.x + Math.cos(a) * 270, 9 + u * 9, e.z + Math.sin(a) * 270); K.cl.set(e.x, 17, e.z); }, sink(u, C) { const e = K.B.ec || K.P, a = 2.2 + C.t * .02; K.cq.set(e.x + Math.cos(a) * 330, 22, e.z + Math.sin(a) * 330); K.cl.set(e.x, 12, e.z); } },
    PH: {
      1: {
        goal: () => 'エコーを沈める',
        enter() {
          Snd.music(null, .5); K.cine('in', 6.4); const A = K.A; Q.seq([[1.2, [[L, '方位 070、大型艦 1。呼び出しに応答しません。'], [EC, 'こちらポラリス 6。会合点には、予定どおり 09 時に着く。'], [H, 'あいつの声だな。録音か。'], [L, 'はい。父の昔の交信です。話の中身が、今の状況と合っていません。']]], [7.5, () => { echo(K.P.x + 1500, K.P.z - 500); K.cine('ec', 6); Snd.music('echo2', 1); }], [9, () => UI.card('無人の多弾艦・全長 252 m', EC)], [14, [[O, '総員、戦闘配置。相手は無人艦です。艦長の声が聞こえても、気にせず撃ってください。'], ['砲雷長', '対水上戦闘、CIC 指示の目標。主砲、撃ちー方始め！']]], [30, () => { K.B.stk = 1; say(L, 'エコー、左へ避けました。父の手帳にある避け方と同じです。'); }], [44, [[O, '避けた直後に、横腹の扉が開きます。そこを狙ってください。']]]]);
        },
        step() { const e = K.B.ec; if (e) e.keep = e.max * .6; if (e && !K.B.done && e.hp < e.max * .68) { K.B.done = 1; K.go(2); } }
      },
      2: {
        goal: () => 'エコーを沈める',
        enter(re) {
          const h = S.hb || [0, 0], n = h[0] + h[1], r = n ? Math.round(h[1] / n * 100) : 70; if (re) { K.B.stk = 1; Snd.music('echo2', 1); } lines([[X, 'ポラリスの 2 か月分の航跡を、無人艦に送れ。避ける向きの癖が分かるはずだ。'], ['参謀', '送りました。照準に反映されます。'], [EC, '当直、右をよく見ておいてくれ。'], [H, '当直士官、狙いが変わったぞ。気を付けろ。'], r > 65 ? [L, '右へ避けた先に撃ってきます。左にも避けてください。'] : r < 35 ? [L, '左へ避けた先に撃ってきます。右にも避けてください。'] : [L, '左右どちらにも撃ってきます。癖は読まれていません。今のまま、混ぜて避けてください。']]); Q.seq([[30, [[EC, 'シリウス、燃料は足りてるか。'], [H, '……昔、俺がもらった無線だ。聞いてるとつらいな。早く終わらせよう。']]], [52, () => { lines([[EC, 'アルゴス、そちらから何か見えるか。'], [L, '……すみません、返事をしそうになりました。'], [O, 'CIC に代わってもらいますか。'], [L, '大丈夫です。続けます。']]); }]]);
        },
        step() { const e = K.B.ec; if (e) e.keep = e.max * .28; if (e && !K.B.done && e.hp < e.max * .34) { K.B.done = 1; K.go(3); } }
      },
      3: {
        goal: () => 'エコーを沈める',
        enter(re) { if (K.B.ec) K.B.ec.keep = 0; if (re) { K.B.stk = 1; Snd.music('echo2', 1); } K.rest(.15, 12); lines([['CIC', 'エコー、火災。速力は落ちていません。'], [X, '10 年分の記録を写したのに、なぜ押されている。'], ['ハウンド 1', '司令、ハウンド 1 です。あの人は毎回、戦い方を変えていました。同じだったのは、避ける向きだけです。'], [O, '当直士官、艦長は最後の晩の手帳に、右へ避ける癖は直さなくていいと書いていました。自分の判断で操艦してください。']]); Q.seq([[26, [[EC, '当直士官、異状はないか。'], [AN, 'カチ、カチ。']]]]); },
        kill(e) { const B = K.B; if (!e.boss2 || B.done) return; B.done = 1; K.sh = []; K.rings = []; K.ms = K.ms.filter(m => m.own); K.tp = []; Snd.music(null, 2); for (let i = 0; i < 9; i++) after(i * .55, () => { const p = K.loc(e, rnd(-110, 110), 8, rnd(-12, 12)); fx.boom(p[0], p[1], p[2], 3.4); Snd.at('blast', p[0], p[2], .9); }); after(1.2, () => K.go(4)); }
      },
      4: {
        goal: () => '', enter() {
          const B = K.B; B.tEnd = B.t; K.cine('sink', 1e9, { hold: 1 }); after(2.5, () => say(EC, 'こちらポラリス 6。入港は 08 時の予定だ。')); after(6.5, () => say('CIC', 'エコーの送信、止まりました。船体、沈みます。')); after(10, () => lines([[X, '無人艦が沈んだ。もう動かせる艦はない。'], ['ハウンド 1', '司令、もうすぐ停戦です。迎えに行くので、位置を教えてください。'], [X, '分かった。いま送る。']]));
          after(20, () => UI.fade(1)); after(21.6, () => { if (K.B !== B) return; K.E.forEach(e => { e.gone = 1; }); UI.fade(0); W.dim(.8); K.put(K.P, { v: 9 }); K.I.thr = K.I.thrS = .2; Q.scene('emp', [[L, '00 時 00 分です。停戦が発効しました。周りに、動いている敵艦はいません。'], [H, 'シリウス、海峡の入口にいる。こっちも異状なしだ。明けましておめでとう。'], [O, 'おめでとうございます。当直士官、司令部に定時報告をお願いします。', () => UI.stage('two')], [L, '報告の内容は、この紙にまとめてあります。', () => UI.stage('her')], [O, '呼び出し符号は、艦長のをそのまま使ってください。', () => UI.stage('emp')], [O, 'マイクのスイッチは、話し終わるまで押したままにしてください。', () => { UI.stage('crew'); Snd.play('mic'); }], ['当直士官', '護衛隊群司令部、こちらポラリス 6。定時報告です。'], ['当直士官', '大隅海峡の外側、周囲に敵影ありません。', () => Snd.music('dawn', 3)], ['当直士官', '本艦は航行に支障なし。志布志への入港は、07 時 10 分の予定です。以上。', () => UI.stage('emp')], ['ポセイドン', '護衛隊群司令部、了解した。気を付けて帰ってきてくれ。'], [L, '志布志への針路は 320 です。', () => UI.stage('her')], [O, '両舷前進原速、針路 320。志布志へ戻ります。', () => UI.stage('him')], [H, 'シリウス、了解。後ろに付いていくよ。', () => UI.stage('crew')]], () => { K.cine('orb', 1e9, { hold: 1, a0: 2.4, d: 260, y: 12 }); UI.fade(1); after(1.3, () => { W.setSky('dawn').then(() => { if (K.B !== B) return; W.dim(1); B.night = 0; UI.fade(0); after(2.4, () => UI.card('FLEET IN BEING', '完')); after(15, () => { UI.card(null); K.win(0); }); }); }); }, { solo: 1, a: 1.2, t: 2.6 }); });
        }
      }
    }
  };
});
