// 第 5 章：作戦 25「四十隻」、26「セリオの朝」、27「レダ沖」、28「鉄の島」、29「踏みつぶす物」、30「ポラリス 6」
const old = (n = 'L-JP-cls-asagiri') => Ship.blank(n);

Op(25, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, clamp } = K, NM = ['キャラバン 1', 'キャラバン 2', 'キャラバン 3', 'オアシス', 'スパイダー', 'キャラバン 4'], BG = [], END = 3300;
  for (let i = 0; i < 34; i++) BG.push([-1500 + (i % 9) * 330 + (i * 37 % 60), -520 - (i / 9 | 0) * 300 - (i * 53 % 80), i * 1.7]);
  const g = () => { const a = K.F.filter(f => f.no != null && !f.dead); return a[Math.random() * a.length | 0] || null; };
  return {
    n: '四十隻', at: [.36, .49], way: [[.18, .47], [.27, .48], [.36, .49]], kt: 12, lb: [0, 46], date: '12 月 20 日　07 時 10 分', no: '連護第 74 号', sky: 'dawn', cpMax: 1, need: ['L-JP-cls-asagiri'],
    brf: [
      { t: '反攻の前に、船団を志布志へ通す。40 隻。食料、燃料、それに 6,000 人。着かなければ、九州は冬を越せない。', at: [.28, .48], d: [['way'], ['ship', [[.20, .465], [.215, .48], [.23, .465], [.245, .48], [.20, .495], [.23, .495]]]] },
      { t: '艦隊は全部、反攻の支度をしている。護衛は、君たち 1 隻だ。', at: [.34, .49], d: [['ring', [.36, .49], .024]] },
      { t: '連邦の放送が、昨夜から「重大な発表」を予告している。何が来ても、足を止めるな。', at: [.36, .48], d: [['line', [[.52, .42], [.42, .47]], 1]] }],
    ob: [['任務', '船団 40 隻を通す'], ['失敗', '守っている 6 隻のうち 3 隻が沈む、または自艦の沈没'], ['味方', '船団 40 隻']], gl: { 1: ['船団を守る', '船は左側に並んでいる。敵は右の沖から来る'] }, rows: () => [['守った船', `${40 - K.F.filter(f => f.no != null && f.dead).length} / 40 隻`]],
    open() { Object.assign(K.P, { x: 0, z: 80, h: 0, v: 20 }); K.I.thr = K.I.thrS = .55; W.U.uAmp.value = .4; NM.forEach((n, i) => { const d = i === 4 ? Foe.make('donau') : merc(i === 3 ? 'f:tanker' : 'f:boxer', ['#6b4a3c', '#4c5a66', '#5a5f4c', '#7d868b', '#87919a', '#59463f'][i], i === 3 ? .58 : .48), f = K.friend(d, -520 + (i % 3) * 480, -230 - (i / 3 | 0) * 210, { n, v: 16, vm: 16, hp: 620, max: 620, no: i, path: [[30000, -300]] }); }); K.B.bx = 0; },
    tick(dt) { const B = K.B, v = (B.stop ? 3 : 16) ; B.bv = (B.bv ?? 16) + (v - (B.bv ?? 16)) * dt * .3; B.bx += B.bv * dt; for (const [x, z, p] of BG) { const a = x + B.bx, y = W.height(a, z) * .25; W.prop('cargo', a, y, z, 1, Math.sin(B.t * .5 + p) * .008, 0, .82 + (p * 7 % 3) * .13, Math.sin(B.t * .4 + p) * .012); if (Math.random() < dt * 5) fx.wash(a + 66, z + (Math.random() < .5 ? -8 : 8)); if (Math.random() < dt * .7) fx.puff(a - 62, 34, z, W.C.dark, 6, 6, 4); } for (const f of K.F) if (f.no != null) f.vm = B.stop ? 3 : 16; },
    marks: () => K.F.filter(f => !f.dead && (f.no != null || f.nm)).map(f => ({ x: f.x, z: f.z, y: 42, n: K.B.all6 ? 'ポラリス 6' : f.n, c: K.B.all6 ? '#ffd9a0' : '#7fd0ff', v: f.hp / f.max })), hitF(f) { if (f.no != null) { UI.portHit(); K.chat('oh', 13, f.n, ['被弾！　消火している。足は止まっていない！', '当たったが、走れる。先に行け！']); } }, lostF(f) { if (f.no == null) return; const n = K.F.filter(q => q.no != null && q.dead).length; say(L, `${f.n}、沈没。……数え直します。`); if (n > 2) K.fail('船団が崩れた'); },
    PH: {
      1: {
        goal: () => K.B.stop ? '船団が止まっている。守り続ける' : `船団を守る　残りの敵 ${K.left()}`,
        enter() {
          Q.solo(); Snd.music('morning'); K.cine('in', 6.4); const P = K.P; Q.seq([[1.2, [[NM[0], 'ポラリス、こちらキャラバン 1。船団 40 隻、速力 12、そろった。壁に書く場所が、もうないぞ。'], [O, '新しい壁を買ってください。'], [L, `敵影、右の沖に多数。……再確認する。多数、ではなく、${3 + Q.wn(6)}。`]]],
          [9, () => Q.wave([['haze', 700, 2200], ['haze', 1000, 2300], ['ida', 400, 2100]], { x: P.x, z: P.z, g })], [30, () => { Q.wing(6, P.x + 900, P.z + 2300, g()); say(L, `無人機 ${Q.wn(6)}。船団の先頭に向かう。`); }], [44, () => K.vampire(6, 1.3, 3300, { at: g(), sp: .5, gap: .5, to: '目標は船団。' })],
          [60, () => { K.B.stop = 0; Snd.music(null, 1.5); lines([[X, '全周波数へ。連邦遠征軍の司令官だ。……お前たちが、ノアと呼んでいる男だ。'], [X, 'ポラリス 6 は、死んでいる。10 月 14 日の朝、最初の 1 発でだ。'], [X, '写真を送った。艦橋の椅子を見ろ。……帽子と、勲章しか乗っていない。'], [X, 'お前たちは 2 か月、誰も座っていない椅子に、祈っていた。']]); }],
          [82, () => { K.B.stop = 1; Snd.music('low', 2); lines([[NM[1], '……おい、これ、本当か。'], [NM[2], '機関、止めろ。……止めろ！　誰か、返事しろよ！'], [NM[0], 'ポラリス。……なあ、ポラリス 6。頼むから、カチカチってやってくれ。'], ['ポラリス', 'カチ、カチ。'], [NM[0], '……誰だ。いま、鳴らしたのは。']]); }], [88, () => Q.wave([['okoze', 300, 2300], ['haze', 900, 2200], ['haze', -300, 2200]], { x: P.x, z: P.z, g })],
          [106, () => { lines([[O, '…………。'], [L, '副長。……私が、答えます。'], ['ライトハウス', '待て、アルゴス。先に、こっちだ。']]); }],
          [116, () => { const B = K.B; Snd.music('six', 2.5); B.all6 = 1; lines([['ライトハウス', '沖永良部島の 19 人だ。島で助けてもらった。……こちら、ポラリス 6。'], ['オアシス', '声を聞きたがって、悪かったな。こちら、ポラリス 6。燃料は、満タンだ。'], ['スパイダー', 'こちら、ポラリス 6。線は、つながってるよ。'], ['救助した船員', 'こ、こちら、ポラリス 6！　キャラバン 7 の、生き残りです！'], [NM[0], '……ああ、そうかよ。こちら、ポラリス 6。船団、増速。前へ。', () => { K.B.stop = 0; Snd.play('horn'); }], [NM[1], 'こちら、ポラリス 6！'], [NM[2], 'ポラリス 6！　機関、回せ！'], ['ハウンド 1', '……連邦の、元駆逐隊長だ。こちら、ポラリス 6。', () => Snd.play('horn')], ['ポセイドン', '護衛隊群司令部より、全艦へ。……こちらが、ポラリス 6 だ。'], [L, 'こちら、ポラリス 6。……再確認する。こちら、ポラリス 6。', () => Snd.play('horn')], [X, '……誰だ。どれだ。どれが、ポラリス 6 だ！']]); }],
          [150, () => { K.rest(.2, 40); const P = K.P, h = Q.mate(old(), { x: P.x - 900, z: P.z + 260, h: 0, v: 40, vm: 50, slot: [-120, 330], n: H, nm: 1, hp: 1500, max: 1500 }); K.B.hat = h; lines([[H, '全部違うぞ。……俺が、ポラリス 6 だ。'], [O, 'シリウス 6！　その艦は。'], [H, '廃船置き場で拾った。暖房が、効かん。']]); }],
          [158, () => { Q.wave([['hata', 900, 2500], ['okoze', 300, 2300], ['kajika', 1400, 2300]], { x: P.x, z: P.z, g }); for (const e of K.E) if (e.id === 'hata') { e.hp = e.max = 2600 * DF().hp; K.B.fl = e; } K.B.stk = 1; say('CIC', '敵の旗艦、出てきました。巡洋艦 1、随伴 2。'); }], [178, () => K.vampire(8, 1.5, 3300, { sp: 1, gap: .35, f: .4, to: '狙いが、ばらばらです。' })], [200, () => Q.wing(6, P.x + 700, P.z + 2300, g())]]);
        },
        step() { const B = K.B; if (B.all6) for (const f of K.F) if (f.no != null && !f.dead && Math.random() < .02 && K.left()) { const e = K.E.find(e => !e.dead && 'sml'.includes(e.k)); if (e && Math.hypot(e.x - f.x, e.z - f.z) < 2000) { const D = Math.hypot(e.x - f.x, e.z - f.z); K.shell({ sx: f.x + 40, sy: 14, sz: f.z, ex: e.x + rnd(-40, 40), ey: 6, ez: e.z + rnd(-40, 40), v: 420, dmg: 9, spl: 4, own: 1, ally: 1, cal: 76, w: 1 }); fx.muzzle(f.x + 40, 14, f.z, (e.x - f.x) / D, (e.z - f.z) / D, .7); Snd.at('gun', f.x, f.z, .5); } } if (B.pt > 204 && !K.left() && !K.inbound().length && !B.done) { B.done = 1; Snd.music(null, 3); after(4, () => K.go(2)); } }
      },
      2: {
        goal: () => '', enter() {
          const B = K.B; B.tEnd = B.t; K.sh = []; K.ms = []; K.tp = []; K.rings = []; UI.fade(1); after(1.4, () => { if (K.B !== B) return; UI.fade(0); Snd.music('done', 2); K.put(K.P, { v: 16 }); Q.scene('two', [[NM[0], 'で、本当は、誰が舵を取ってるんだ。'], [O, '当直士官です。10 月 14 日の朝から、ずっと。', () => UI.stage('crew')], [NM[0], '……若いのか。'], [L, '若いです。右に避けます。', () => UI.stage('her')], [NM[0], 'そうか。……おい、ポラリス 6。ありがとうな。', () => UI.stage('crew')], ['ポラリス', 'カチ、カチ。'], [L, '敵影なし。……再確認する。敵影なし。船団、40 隻。', () => UI.stage('her')]], () => K.win(0), { solo: 1, a: -.4, t: 2 }); });
        }
      }
    }
  };
});

Op(26, (K, Q) => {
  const { L, H, O, X, W, say, lines, after, rnd, brg, clamp } = K, MT = [['スピカ 6', 'L-KR-cls-KDX-III-B2', [160, 420]], ['アンタレス 6', 'L-JP-cls-murasame', [-160, 620]], ['カノープス 6', 'L-US-cls-DDG51-III', [60, -420]]];
  return {
    n: '大隅の朝', at: [.405, .622], way: [[.24, .672], [.315, .64], [.405, .622]], kt: 24, lb: [0, 46], date: '12 月 23 日　06 時 50 分', no: '連護第 77 号', sky: 'dawn', cpMax: 2, need: ['L-JP-cls-asagiri', 'L-KR-cls-KDX-III-B2', 'L-US-cls-DDG51-III'], foeWay: [[.62, .59], [.54, .612], [.45, .621]], foeT: '主力 12', isl: [[600, -2350, 1500, 420], [900, 2500, 1500, 400]],
    brf: [
      { t: '開戦から 2 か月と 9 日。この海峡に、戻ってきた。', at: [.42, .61], d: [['ring', [.405, .622], .026]] },
      { t: '今度は、1 隻ではない。連合の護衛艦が 5 隻。上陸部隊が、後ろに 2 万人。……君が先頭だ、当直士官。', at: [.35, .63], d: [['ship', [[.30, .645], [.31, .665], [.285, .655], [.29, .635]], -.3], ['way']] },
      { t: '敵の主力は 12 隻。ここを抜けば、取られた島に手が届く。', at: [.50, .60], d: [['foe']] }],
    ob: [['任務', '連合の艦隊と、大隅海峡を取り返す'], ['失敗', '自艦の沈没'], ['味方', '護衛艦シリウス、スピカ、アンタレス、カノープス、攻撃機 2 機']], gl: { 1: ['敵の前衛を破る', '味方 4 隻が、同じ敵を撃つ'], 2: ['敵の主力を沈める', '「協同攻撃」は、艦隊の全員が撃つ'] },
    open(ph) { W.islands(this.isl.map(([x, z, r, h]) => ({ x, z, r, h, e: 1.15 }))); Object.assign(K.P, { x: -1300, z: 0, h: 0, v: 34 }); W.U.uAmp.value = .45; K.B.stk = 1; for (const [n, id, slot] of MT) Q.mate(id, { n, nm: 1, slot, x: K.P.x + slot[0], z: K.P.z + slot[1], h: 0, v: 30, vm: 46, hp: 1300, max: 1300 }); }, marks: () => K.F.filter(f => f.nm && !f.dead).map(f => ({ x: f.x, z: f.z, y: 34, n: f.n.split(' ')[0], c: '#7fd0ff', v: f.hp / f.max })), rows: () => [['残った味方', `${K.F.filter(f => f.nm && !f.dead).length + 1} / 4 隻`]],
    lostF(f) { lines([[f.n, '機械室に浸水。……あとは、任せた。'], [L, `${f.n}、離脱します。沈んではいません。`]]); }, hitF(f) { K.chat('mh', 14, f.n, ['被弾。まだ戦える。', '左舷に 1 発。足は落ちていない。続ける。']); },
    PH: {
      1: {
        goal: () => `前衛を破る　残り ${K.left()}`,
        enter() {
          Snd.music('strait'); K.cine('in', 6.4); const w = l => Q.share(Q.wave(l, { x: K.P.x, z: K.P.z })); Q.seq([[1.2, [['スピカ 6', 'スピカ、占位よし。席は、空けておいた。'], ['アンタレス 6', 'アンタレス、占位よし。噂の、右に避ける艦か。'], ['カノープス 6', 'カノープス、いつでもいい。'], [H, 'シリウス、少し遅れる。エンジンが、ひとつ勝手に休んでる。']]], [6, () => w([['okoze', 2500, -500], ['okoze', 2600, 400], ['haze', 2300, -100], ['haze', 2350, 700]])], [34, () => { w([['okoze', 2400, 100], ['ida', 2200, -700], ['ida', 2250, 800]]); say(L, '前衛の 2 列目、方位 090。フリゲート 1、魚雷艇 2。'); }], [48, () => K.vampire(8, .05, 3300, { sp: .6, gap: .3, f: .5, to: '艦隊の全員を、狙っています。' })], [66, () => Q.wing(6, K.P.x + 2300, K.P.z - 900, null)]]);
        },
        step() { const B = K.B; if (B.pt > 70 && !K.left() && !B.done || B.pt > 170 && K.left() < 2 && !B.done) { B.done = 1; after(4, () => K.go(2)); } }
      },
      2: {
        goal: () => `主力を沈める　残り ${K.left()}`,
        enter(re) {
          const B = K.B; if (re) B.stk = 1; Snd.music('last', 1.5); K.rest(.2, 20); lines([[L, '敵主力、方位 090。戦艦級 1、巡洋艦 2、砲艦 2。……再確認する。5 隻。'], [H, '10 年前と同じ場所で、同じ朝だ。'], [L, '違います。今度は、5 隻います。……こちらも。']]); Q.seq([[2, () => { const l = Q.wave([['kue', 2700, 0, { hp: 3400, boss2: 1 }], ['hata', 2500, -560], ['hata', 2550, 520], ['kajika', 2350, -260], ['kajika', 2400, 260]], { x: K.P.x, z: K.P.z }); l[0].n = 'ガルド級旗艦'; for (const e of l) e.goal = null; Q.share(l); for (const e of l) for (const i of e.g) i.edmg *= .62; }], [30, () => K.vampire(7, -.1, 3300, { sp: .5, gap: .35, f: .5, to: '戦艦の後ろから、上がりました。' })], [46, () => { K.rest(.12, 30); }], [52, () => say(X, '陣形を崩すな！　相手は、死人の名前を使っているだけだ！')], [74, () => Q.wing(6, K.P.x + 2200, K.P.z + 1100, null)], [96, () => K.vampire(6, .3, 3300, { sp: .7, gap: .35, f: .6, to: '続けて来ます。' })]]);
        },
        kill(e) { if (e.boss2) lines([['CIC', '敵の旗艦、船体が折れました。'], [X, '退け。残った艦は、全部退け。鉄の島まで下がれ。']]); }, step() { const B = K.B; if (B.pt > 8 && !K.left() && !B.done) { B.done = 1; Snd.music(null, 3); after(5, () => K.go(3)); } }
      },
      3: { goal: () => '', enter() { const n = K.F.filter(f => f.nm && !f.dead).length + 2; Q.calm([[L, '敵影なし。……再確認する。敵影なし。大隅海峡、確保。'], ['スピカ 6', '……静かだな。10 年前の朝も、こうだったのか。'], [H, '10 年前は、もっと煙草の匂いがした。'], [L, '父は、この海峡に、いますか。'], [O, '……いいえ。もう少し、静かな所に。北緯 30 度 45 分です。'], [L, '……東経、129 度 18 分。知っています。日誌に、そこだけ空白がありました。']], 32, { c: ['08 時 20 分', '大隅海峡'], m: 'dawn' }); } }
    }
  };
});

Op(27, (K, Q) => {
  const { L, H, O, X, W, fx, say, lines, after, rnd, brg, clamp } = K, PT = '志布志港務';
  function hit(x, y, z, d) { const B = K.B; B.gauge = Math.max(0, B.gauge - d * .8); fx.boom(x, y, z, d > 5 ? 4 : 1.5); Snd.at('boom', x, z, 1.5); Port.burn(x, y, z, d > 5 ? 1.6 : 1); UI.portHit(); K.chat('ph', 16, PT, ['倉庫に着弾。消防艇が向かっている。まだ、持ちこたえている。', '桟橋に火が出た。……大丈夫だ、続けてくれ。']); if (B.gauge <= 0) K.fail('志布志港が焼け落ちた'); }
  const boats = l => Q.wave(l.map(([id, x, z, gz]) => [id, x, z, { raid: 1, gz, act: null, vm: 30 }]), {});
  return {
    n: '志布志沖', night: 1, asw: 1, port: 1, at: [.30, .79], way: [[.30, .70], [.305, .745], [.30, .79]], kt: 18, lb: [14, 48], date: '12 月 26 日　23 時 10 分', no: '連護第 80 号', sky: 'night', gauge: '港', need: ['L-JP-cls-asagiri'], cpMax: 1,
    brf: [
      { t: '志布志港に、反攻の荷を下ろしている。あと一晩で終わる。', at: [.29, .75], d: [['ring', [.235, .765], .024], ['txt', '志布志港', [.225, .815]]] },
      { t: '敵は、空と、海と、海の下から、同じ時刻に来る。残っている物を、全部出してくる気だ。', at: [.33, .77], d: [['line', [[.45, .70], [.34, .76]], 1], ['line', [[.46, .79], [.35, .79]], 1], ['line', [[.42, .87], [.33, .81]], 1]] },
      { t: '照明弾は、港が上げる。君は、撃つことだけ考えろ。', at: [.30, .77], d: [['way']] }],
    ob: [['任務', '夜が明けるまで、志布志港を守る'], ['失敗', '港の焼失、または自艦の沈没'], ['味方', '護衛艦シリウス、哨戒ヘリ、港の照明弾']], gl: { 1: ['志布志港を守る', '空は主砲、海は誘導弾、海の下は「ヘリ」'] },
    open() { Port.open(.55); Object.assign(K.P, { x: -500, z: 40, h: 0, v: 22 }); W.U.uAmp.value = .35; }, site: hit, marks: () => [{ x: Port.QX, z: 0, y: 60, n: '港', c: '#7fd0ff' }, ...K.AS.lt.filter(m => m.a === K.P).map(m => ({ x: m.x, z: m.z, y: 3, n: '魚雷', c: '#a9f0cf' }))],
    bar: () => K.B.ph === 1 && !K.B.cine ? [clamp(K.B.pt / 190, 0, 1), `　夜明けまで ${Math.max(0, Math.ceil(190 - K.B.pt))} 秒`, 1] : null, tick(dt) { const B = K.B; if (B.ph !== 1 || B.over) return; B.stt = (B.stt ?? 8) - dt; if (B.stt < 0) { B.stt = 17; B.sn = (B.sn || 0) + 1; const e = K.E.filter(e => !e.dead && 'sml'.includes(e.k)).sort((a, b) => a.x - b.x)[0], a = e ? [e.x, e.z] : [500 + (B.sn % 3) * 300, (B.sn % 2 ? -1 : 1) * 500]; K.star(Port.QX, 30, 0, a[0], a[1], 0); } W.dim(clamp(.8 + B.pt / 900, .8, 1)); }, close() { W.dim(1); },
    PH: {
      1: {
        goal: () => '志布志港を守る',
        enter() {
          const st = { x: Port.QX + 40, z: 0, y: 14, site: 1, vx: 0, vz: 0 }; Snd.music('dark'); K.cine('in', 6.4); Q.seq([[1.2, [[PT, 'ポラリス、こちら志布志港務。船団の荷役、残り 9 隻。市民も手伝っている。灯は、落とせない。'], [O, '了解。落とさなくていい。'], [L, '敵影、三方向。空、方位 060。海、方位 090。海の下、方位 130。'], ['砲雷長', '各隊、ポラリス。本艦は空を取る。シリウスは艇、ケストレルは潜水艦を頼む。'], [H, 'シリウス、了解。艇は、もらった。']]], [6, () => { boats([['haze', 2000, -300, -260], ['ida', 2150, 300, 220]]); K.AS.spawn(1500, 900, { t: 22, prey: 'P' }); Snd.music('strait', 2); }], [16, () => Q.wing(5, 2100, -1300, st)], [38, () => K.vampire(6, -.2, 3300, { at: st, sp: .5, gap: .5, to: '目標は、港。' })],
          [52, () => { boats([['haze', 1900, 500, 300], ['haze', 2000, -500, -400]]); Q.wave([['okoze', 2300, 0]], {}); say('CIC', '水上、第 2 波。フリゲートが後ろにいます。'); }], [70, () => { K.AS.spawn(1300, -900, { t: 16, prey: 'P' }); Q.wing(5, 1900, 1500, st); }], [92, () => { lines([[PT, '志布志港務だ。放送局が、君たちの交信を流している。港の全員が、聞いている。'], [PT, '荷物を数えているのは、前に砲塔を数えていた子だ。今夜も、間違えない。'], [H, 'おい、行儀よくしゃべれよ、みんな。']]); }], [100, () => K.vampire(8, .1, 3300, { sp: .9, gap: .35, f: .4, to: '港と艦の、両方です。' })], [116, () => { Snd.music('last', 2); boats([['ida', 1900, -200, -120], ['ida', 1950, 200, 100], ['haze', 2100, 0, 0]]); Q.wave([['kajika', 2300, -500]], {}); say(X, '予備も、練習艇も、全部出せ。夜明けまでに、港を黙らせろ。'); }], [140, () => { Q.wing(6, 2000, -1100, st); K.AS.spawn(1200, 700, { t: 12, prey: 'P' }); }], [160, () => K.vampire(6, 0, 3300, { at: st, sp: .7, gap: .4, to: 'まだ来ます。' })]]);
        },
        step() { const B = K.B; if (B.pt > 190 && !B.done) { B.done = 1; K.E.forEach(e => { if (e.dead) return; e.tru = 1; e.raid = 0; e.act = null; e.goal = null; e.g = []; e.path = [[e.x + 5000, e.z]]; if (e.k === 'u') { e.st = 'flee'; e.t = 99; e.fh = 0; } if (e.k === 'a') e.away = 99, e.ah = 0; }); K.ms = K.ms.filter(m => m.own); K.tp = K.tp.filter(m => !m.foe); Snd.music(null, 3); lines([[L, '敵、離れていきます。三方向とも。'], [PT, '志布志港務。最後の船が、荷を下ろし終えた。終わったぞ！']]); after(8, () => K.go(2)); } }
      },
      2: { goal: () => '', enter() { Q.calm([[PT, '港の全員から、伝言だ。長すぎるので、短くする。ありがとう。'], [H, '長いまま、紙でくれ。壁に貼る。'], [PT, '荷物を数えていた子からは、別に 1 行。「数、合ってました」。'], [L, '……はい。再確認、しました。'], [L, '敵影なし。……再確認する。敵影……。'], [L, '……待ってください。警戒機から報告です。南東へ 490 マイル。島が、あります。'], [O, '島？　海図には。'], [L, 'ありません。……長さ、1.8 キロ。動いています。こちらに。'], [X, '第 8 段。港が落ちないなら、港ごと押しつぶして、その上に住む。']], 33, { c: ['06 時 40 分', '志布志港'], m: 'low' }); } }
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
    e.tur = TP.map(([k, u, z], j) => { const d = Ship.blank('f:own'); const o = new T.Group(), t = Q.mesh('tur', '#6a7268', .04); o.position.set(k * PITCH + u, 43, z); o.add(t); g.add(o); return mk(`第 ${j + 1} 砲塔`, k * PITCH + u, 43, z, 900, { tur: 1, i: { o, muzzle: 13.5 * 4, h: 1.9 * 4, mesh: t, p: { s: 1 } } }); }); e.rad = RD.map(([k, u, z], j) => mk(`${j ? '前部' : '後部'}レーダー`, k * PITCH + u, 60, z, 1100, { rad: 1, r: 30, L: 50 })); e.cn = [0, 1, 2, 3].map(j => mk(`第 ${j + 1} 連結部`, (j - 1.5) * PITCH, 30, 0, 1500, { cn: 1, r: 60, L: 60, sh: 1 })); e.pt = [...e.tur, ...e.rad, ...e.cn]; e.tl = () => []; for (const q of e.pt) [q.x, q.y, q.z] = loc(e, q.i.x, q.i.y, q.i.z); K.Y = e; K.E.push(e); return e;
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
    n: '鉄の島', at: [.52, .79], way: [[.38, .78], [.45, .785], [.52, .79]], kt: 26, lb: [0, 46], date: '12 月 29 日　10 時 30 分', no: '連護第 83 号', sky: 'cold', stp: 1, sal: 6, mcd: 6, cpMax: 2, need: ['L-JP-cls-asagiri', 'L-KR-cls-KDX-III-B2', 'L-US-cls-DDG51-III'], foeWay: [[.72, .80], [.63, .795], [.56, .79]], foeT: '全長 1.8 km', weak: 1.8, bf: 0,
    brf: [
      { t: '全長 1.8 キロ。360 メートルの区画を 5 つ、つないである。飛行場と、兵舎と、病院と、学校まである。', at: [.60, .79], d: [['foe']] },
      { t: '志布志港まで、あと 1 日と少し。本気で、港の上に乗り上げる気だ。', at: [.42, .78], d: [['line', [[.55, .79], [.25, .77]], 1]] },
      { t: 'まず、目と砲を奪え。レーダー 2 基、砲塔 6 基だ。', at: [.52, .79], d: [['way'], ['ring', [.54, .79], .026]] }],
    ob: [['任務', 'ザラタンの護衛を破り、レーダーと砲塔を壊す'], ['失敗', '自艦の沈没'], ['味方', '護衛艦シリウス、スピカ、カノープス、攻撃機 2 機']], gl: { 1: ['護衛の艦を沈める', '後ろに見えているのが、ザラタン'], 2: ['レーダー 2 基と砲塔 6 基を壊す', '近づくと、甲板の陰になって撃たれにくい'] },
    plan: { cap: '元になった「移動洋上基地」の検討では、つなげて最長 約 1.8 km。費用に見合わないとされ、造られなかった。', t: '移動洋上基地の検討　2001 年', d: '1 区画 360 m', draw: (...a) => (Op.zarD ||= Hydra.lineArt(() => [[Giant.shape('zarB'), 0, 0, 0, 0, 1]], 420, { y0: 12, v: [[1, .78, .32, .5]] }))(...a) },
    open(ph) { Object.assign(K.P, { x: -400, z: 200, h: 0, v: 34 }); W.U.uAmp.value = .5; K.B.stk = 1; const e = Z.make({ x: ph > 1 ? 2300 : 3900, z: -300, vm: 7, v: 7 }); for (const [n, id, slot] of [['スピカ 6', 'L-KR-cls-KDX-III-B2', [100, 460]], ['カノープス 6', 'L-US-cls-DDG51-III', [60, -420]]]) Q.mate(id, { n, nm: 1, slot, x: K.P.x + slot[0], z: K.P.z + slot[1], h: 0, v: 30, vm: 46, hp: 1500, max: 1500 }); }, close() { const e = Z.e; if (e) for (const q of e.cn) if (q.l) W.lampOff(q.l); },
    tick(dt) { Z.step(dt); }, broke: q => Z.broke(q), marks: () => [...K.F.filter(f => f.nm && !f.dead).map(f => ({ x: f.x, z: f.z, y: 34, n: f.n.split(' ')[0], c: '#7fd0ff' })), ...(K.B.ph === 1 && !K.B.cine ? [{ x: Z.e.x, z: Z.e.z, y: 130, n: 'ザラタン', br: 1 }] : [])], lostF(f) { say(f.n, '被弾、多数。……すまん、先に抜ける。'); },
    CINE: { zar(u) { const e = Z.e, w = sm(0, 1, u); if (u < .6) { const p = K.loc(e, 1150 - w * 500, 0, -330), q = K.loc(e, 700 - w * 900, 0, 0); K.cq.set(p[0], 16 + w * 12, p[2]); K.cl.set(q[0], 52, q[2]); } else { const p = K.loc(e, -1000 + w * 300, 0, 620), q = K.loc(e, 100, 0, 0); K.cq.set(p[0], 330 - w * 60, p[2]); K.cl.set(q[0], 20, q[2]); } } },
    PH: {
      1: {
        goal: () => `護衛の艦を沈める　残り ${K.left()}`,
        enter() {
          Snd.music('low'); K.cine('in', 6.4); Q.seq([[1.2, [[L, '方位 090。……数え方が、分かりません。船ですか、島ですか、町ですか。'], [H, '全部だ。'], ['ハウンド 1', '……あれは、艦じゃない。俺たちの町の、5 分の 1 だ。切り離して、持ってきた。']]], [6.4, () => { Z.e.x = K.P.x + 2600; K.cine('zar', 8.5); Snd.music('fight', 1); }], [8.4, () => UI.card('移動洋上基地・全長 1,832 m', 'ザラタン')], [15.5, () => { const l = Q.share(Q.wave([['hata', 1700, -500], ['okoze', 1500, 300], ['okoze', 1700, 900], ['kajika', 1700, -1000]], { x: K.P.x, z: K.P.z })); for (const e of l) for (const i of e.g) i.edmg *= .5; lines([['スピカ 6', '護衛が前に出てきた。4 隻。こっちで 2 隻もらう。'], ['砲雷長', '対水上戦闘、CIC 指示の目標。敵の随伴艦から先に片付ける。']]); }], [40, () => { Z.wing(5); say('見張り', '島の滑走路から、無人機、発進！'); }], [58, () => K.vampire(7, 0, 3300, { sp: .6, gap: .4, f: .5, to: '島の裏側から、上がりました。' })], [80, () => Z.wing(4)]]);
        },
        step() { const B = K.B; if (!B.cine) { Z.e.vm = Math.hypot(Z.e.x - K.P.x, Z.e.z - K.P.z) > 2000 ? 14 : 4; } if (B.pt > 22 && !K.E.some(e => !e.dead && e !== Z.e && 'sml'.includes(e.k)) && !B.done) { B.done = 1; after(4, () => K.go(2)); } }
      },
      2: {
        goal: () => `レーダーと砲塔を壊す　${[...Z.e.rad, ...Z.e.tur].map(q => q.hp > 0 ? '■' : '□').join('')}`,
        enter(re) { const e = Z.e, B = K.B; K.rest(.25, 40); e.tl = () => [...e.rad, ...e.tur]; e.vm = 8; Snd.music('last', 1.5); lines([['砲雷長', '目標、甲板のレーダーと砲塔。数、8。主砲、誘導弾、攻撃始め。'], [X, '撃て。いくらでも撃て。それは、艦ではない。沈まない。'], [O, 'レーダーからだ。目をつぶせば、砲は当たらん。']]); Q.seq([[34, () => K.vampire(6, .1, 3300, { sp: .7, gap: .4, f: .4, to: '甲板から、直接撃ってきました。' })], [60, () => K.rest(.1, 30)], [70, () => Q.wave([['haze', 1500, 700], ['haze', 1600, -700]], { x: K.P.x, z: K.P.z })]]); },
        step(dt) { const B = K.B; if (B.cine || B.done) return; B.ft = (B.ft ?? 5) - dt; if (B.ft < 0) B.ft = Z.fire(Z.e.rad.every(q => q.hp <= 0) ? 1 : 2) ? 7.6 : 1.2; B.wt = (B.wt ?? 16) - dt; if (B.wt < 0) { B.wt = 26; if (Q.planes() < 3) Z.wing(4); } },
        broke(q) { const e = Z.e, r = e.rad.filter(q => q.hp > 0).length, n = r + e.tur.filter(q => q.hp > 0).length; if (q.rad && !r) lines([['電子戦', 'レーダー波、消えました。'], [L, '敵の弾、散らばり始めています。目が、見えていません。']]); if (n === 3) say('カノープス 6', 'あと 3 つ。弾が、先に尽きそうだ。'); if (!n && !K.B.done) { K.B.done = 1; Snd.music(null, 3); after(4, () => K.go(3)); } }
      },
      3: { goal: () => '', enter() { Z.e.tl = () => []; K.E.filter(q => q !== Z.e && !q.dead).forEach(q => { q.tru = 1; q.act = null; q.g = []; }); Q.calm([[L, 'ザラタンの砲、沈黙。ですが、速力、変わりません。針路、志布志港。'], [X, '言ったはずだ。艦ではない、と。……砲がなくても、重さがある。'], ['スピカ 6', 'スピカ、残弾なし。補給に下がる。……悪いな。'], ['カノープス 6', 'カノープスもだ。明日の夕方には戻る。'], [L, '到着予定、明日の夕方です。志布志港に。'], [H, '……計算が合わんな。いつものことだが。']], 33, { c: ['12 時 10 分', '志布志港まで 170 マイル'], o: Z.e, d: 1150, y: 90, m: 'low' }); } }
    }
  };
});

Op(29, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, clamp, sm } = K, Z = Zara(K, Q), D0 = 3050, PX = -3300;
  const togo = () => Math.max(0, Z.e.x - 920 - PX), up = () => Z.e.cn.filter(q => q.hp > 0);
  return {
    n: '踏みつぶす物', at: [.375, .83], way: [[.285, .775], [.325, .80], [.375, .83]], kt: 20, lb: [4, 48], date: '12 月 30 日　15 時 50 分', doc: ['第 8 段　そのまま住む', '兵と、その家族と、合わせて 2 万人を一度に運ぶ。桟橋も、病院も、学校も、先に造っておく。', '答え：港ごと、上に乗る。', '備考：……帰りの船は、計画にない。（手書き）'], no: '連護第 84 号', sky: 'dusk', stp: 1, sal: 6, mcd: 6, weak: 2, cpMax: 1, need: ['L-JP-cls-asagiri'], tag: t => t.open > 0 && t.cn && '連結部が開いた', foeWay: [[.55, .835], [.47, .832], [.40, .83]], foeT: '港まで 3 マイル',
    brf: [
      { t: 'ザラタンは、港の沖まで来ている。砲は、もう撃てない。だが、300 万トンが、止まらずに来る。', at: [.36, .80], d: [['foe']] },
      { t: '中に、2 万人いる。沈めるな。区画と区画のつなぎ目が 4 か所、うねりに乗ると順番に開く。そこを切って、ばらばらにして止めろ。', at: [.35, .80], d: [['ship', [[.375, .80], [.40, .80], [.425, .80], [.45, .80]], 0, 1], ['x', [[.3875, .80], [.4125, .80], [.4375, .80]]]] },
      { t: '市民は、高台に逃げた。……3 万人が、見ている。', at: [.29, .78], d: [['ring', [.235, .765], .024], ['way']] }],
    ob: [['任務', '連結部 4 か所を壊して、ザラタンをばらばらにする'], ['失敗', 'ザラタンが志布志港に着く、または自艦の沈没'], ['味方', '護衛艦シリウス、攻撃機 2 機']], gl: { 1: ['連結部 4 か所を壊す', '湯気が出て、開いている間だけ効く。順番に開く'] }, bar: () => K.B.ph === 1 && !K.B.cine ? [clamp(togo() / D0, 0, 1), `　港まで ${(togo() / 1852).toFixed(1)} マイル`] : null,
    marks: () => K.B.ph === 1 && !K.B.cine ? [...up().filter(q => q.open > 0 && q !== K.B.lock).map(q => ({ x: q.x, z: q.z, y: 60, n: '開いた', br: 1 })), { x: PX, z: 0, y: 60, n: '志布志港', c: '#7fd0ff' }] : [], open() { Object.assign(K.P, { x: -900, z: -620, h: .1, v: 30 }); W.U.uAmp.value = .7; K.B.stk = 1; const e = Z.make({ x: PX + 920 + D0, z: 0, vm: 9.6, v: 9.6 }); for (const q of [...e.tur, ...e.rad]) { q.hp = 0; if (q.tur) q.i.o.visible = false; } e.tl = () => up(); }, close() { const e = Z.e; if (e) for (const q of e.cn) if (q.l) W.lampOff(q.l); W.dim(1); }, tick(dt) { Z.step(dt); }, broke: q => Z.broke(q),
    ap() { const e = Z.e, l = up(), q = l.find(q => q.open > 0) || l[0]; if (!q) return null; const c = K.loc(e, q.i.x, 0, -620); return [c[0], c[2]]; },
    CINE: { zc(u) { const e = Z.e, p = K.loc(e, 700 - u * 260, 0, -420), q = K.loc(e, 200, 0, 0); K.cq.set(p[0], 20 + u * 22, p[2]); K.cl.set(q[0], 40, q[2]); }, brk(u, C) { const e = Z.e, a = e.h + 2 + C.t * .012, D = 1250; K.cq.set(e.x + Math.cos(a) * D, 110 + C.t * 2.4, e.z + Math.sin(a) * D); K.cl.set(e.x, 30, e.z); } },
    PH: {
      1: {
        goal: () => `連結部を壊す　${Z.e.cn.map(q => q.hp > 0 ? '■' : '□').join('')}`,
        enter() {
          Snd.music('low'); K.cine('zc', 6.4); Q.seq([[1.2, [[L, 'ザラタン、速力 6 ノット。志布志港まで……21 分。'], [H, '弾が当たっても、へこむだけだ。押して止まるか？'], [O, 'つなぎ目だ。うねりが来るたびに、口が開いている。']]], [7, () => { Snd.music('last', 1); say(L, '前から 1 番、2 番、3 番、4 番。順番に開きます。数えますから、合わせてください。'); }], [16, () => Q.wave([['haze', 1500, -900], ['haze', 1600, -300]], { x: K.P.x, z: K.P.z })], [44, () => { Z.wing(5); }], [66, () => { K.vampire(6, .3, 3300, { sp: .6, gap: .4, f: 0, to: '甲板に、まだ発射機が残っています。' }); }], [92, () => { say(X, '止まるものか。……止まれないように、造ったのだ。'); Q.wave([['okoze', 1700, -700], ['ida', 1500, -300]], { x: K.P.x, z: K.P.z }); }], [130, () => Z.wing(5)], [170, () => K.vampire(6, -.3, 3300, { sp: .6, gap: .4, f: 0, to: 'まだ、残っています。' })]]);
        },
        step(dt) { const B = K.B, e = Z.e; if (B.cine || B.done) return; B.ot = (B.ot ?? 1.5) - dt; if (B.ST && !B.oq) { const g = B.ST.tg; if (g && g.cn) { B.oq = 1; after(Math.max(.1, B.ST.tot - B.t - 1.2), () => { g.open = 4; }); } } if (!B.ST) B.oq = 0; if (B.ot < 0) { const l = up(); if (l.length) { l[B.on = ((B.on ?? -1) + 1) % l.length].open = 6.2; B.ot = 7; } } if (togo() <= 0) K.fail('ザラタンが志布志港に乗り上げた'); if (togo() < 1100 && !B.w1) { B.w1 = 1; say('志布志港務', '見える。……窓いっぱいに、見える。頼む、急いでくれ！'); } },
        broke(q) { const e = Z.e, j = e.cn.indexOf(q), n = up().length; Z.split(j); e.vm = [0, 5.4, 7, 8.4][n] ?? 9; if (n === 3) lines([['見張り', '割れた！　端の区画が、離れていきます！'], [L, '残り 3 つ。']]); if (n === 2) say(X, '……ちぎれたなら、軽くなっただけだ。進め。'); if (n === 1) lines([[H, 'あと 1 つだ、当直士官！'], [L, '最後の連結部、次に開きます。……5、4、3。']]); if (!n) { K.B.done = 1; for (const m of e.mods) if (!m.off) m.off = { t: 0, v: 3, vx: 0, vz: m.i % 2 ? .8 : -.8, sk: 14, rx: .07, ry: .1, rz: .03 }; e.dying = 1; e.vm = 0; K.B.ST = null; K.B.score += e.val; K.B.kills++; K.sh = []; K.rings = []; K.ms = K.ms.filter(m => m.own); K.E.filter(q => q !== e && !q.dead).forEach(q => { q.tru = 1; q.act = null; q.g = []; }); Snd.music(null, 2); after(3, () => K.go(2)); } }
      },
      2: { goal: () => '', enter() { K.B.tEnd = K.B.t; K.cine('brk', 1e9, { hold: 1 }); after(1, () => lines([['見張り', '止まった……。止まりました！　5 つに割れて、止まりました！'], ['志布志港務', '港の手前、400 メートルだ。波が、ここまで来た。窓が、全部鳴っている。']])); after(12, () => { Snd.music('done', 1); lines([[H, '沈まないな。'], ['ハウンド 1', '沈まないように、造ったからな。'], [L, 'ザラタンから、小型艇 1。沖へ離れていきます。……敵の司令官です。']]); }); after(26, () => { Snd.music(null, 2); lines([[X, '……認めよう。8 段、全部、失敗した。'], [X, 'だが、私の計画書には、もう 1 行ある。手で書いた行だ。'], [X, '「あの男がこちらにいれば、四十日で終わっていた」。'], ['エコー', 'カチ、カチ。'], [L, '……いまの音、父です。'], [O, '……そんなはずは、ない。']]); }); after(50, () => K.win(0)); } }
    }
  };
});

Op(30, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, tb, clamp, wrap, sm } = K, EC = 'エコー', AN = 'ポラリス';
  function echo(x, z) { const d = Giant.echo(), a = K.agent(d, 'l'); Object.assign(a, { n: EC, x, z, h: Math.PI, v: 30, vm: 34, hp: 12500 * DF().hp, max: 12500 * DF().hp, sc: 1, tr: .2, val: 12000, side: 1, mc: 1e9, pc: 9, g: [], pd: 0, boss2: 1, arm: .34, R: 1200, top: 26 }); a.s.place(x, z, a.h, 30, 0, 0); a.gun = a.s.items.filter(i => i.w.k === 'gun' && i.w.cal > 100); a.stp = step; K.E.push(a); K.B.ec = a; return a; }
  // あの男の動きの写し：弾を見てから、必ず左へ切る。切り終わった一瞬だけ、横腹の扉が開く
  function step(e, dt) {
    const B = K.B, P = K.P; if (e.dead) { e.dt += dt; e.down -= dt * (.35 + e.dt * .06); e.s.down = e.down; e.s.pitchK = (e.s.pitchK || 0) - dt * .0045 * Math.min(1, e.dt * .3); e.roll += dt * .014; e.v *= Math.exp(-dt * .3); e.x += Math.cos(e.h) * e.v * dt; e.z += Math.sin(e.h) * e.v * dt; e.s.place(e.x, e.z, e.h, e.v, e.roll, dt); for (let i = 0; i < 2; i++) if (Math.random() < dt * 16) { const p = K.loc(e, rnd(-110, 90), 9, rnd(-10, 10)); fx.burn(p[0], Math.max(4, p[1] + e.down), p[2], 1.8); } if (e.dt > 60) e.gone = 1; return; } const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz), be = Math.atan2(dz, dx), fr = B.cine && B.cine.frz, k = e.hp / e.max; e.t0 = (e.t0 || 0) + dt; let want = d > 1500 ? be : d < 650 ? be + 2.2 : be - 1.35, tr = .13; e.dg = (e.dg ?? 7) - dt;
    if (!fr && !B.over && e.dg < 0 && !(e.lt > 0) && K.sh.some(s => s.own && !s.ally && Math.hypot(s.ex - e.x, s.ez - e.z) < 260)) { e.lt = 5.2; e.dg = k < .35 ? 8.5 : 11; if (B.ph > 1 || B.ls > 1) K.chat('left', 15, L, ['左へ切りました。……父と、同じです。', '左。次に、横腹を見せます。', '……左。12 ページのとおりです。']); B.ls = (B.ls || 0) + 1; } if (e.lt > 0) { e.lt -= dt; want = e.h - 1.2; tr = .34; if (e.lt < 2.2 && !(e.open > 0)) e.open = 4.6; }
    if (!fr) { const w = wrap(want - e.h); e.h += clamp(w, -tr * dt, tr * dt); e.v += ((B.ph === 3 && k < .2 ? 18 : e.vm) - e.v) * dt * .4; e.roll += (clamp(w, -1, 1) * -.07 - e.roll) * dt * 2; } e.vx = Math.cos(e.h) * e.v; e.vz = Math.sin(e.h) * e.v; e.x += e.vx * dt; e.z += e.vz * dt; e.s.place(e.x, e.z, e.h, e.v, e.roll, dt); for (const f of e.fires) if (Math.random() < .24) { const p = K.loc(e, f[0], f[1], f[2]); fx.burn(p[0], p[1], p[2], 1.1); } if (e.open > 0) for (let i = 0; i < 2; i++) if (Math.random() < dt * 26) { const p = K.loc(e, rnd(-50, 60), 5, 15); fx.puff(p[0], p[1], p[2], W.C.white, 6, 4, rnd(3, 8)); }
    for (const i of e.gun) { if (i.off) continue; const [wx, , wz] = K.loc(e, i.x, i.y, i.z), w = wrap(Math.atan2(P.z - wz, P.x - wx) - e.h - i.yaw - i.a); i.a = wrap(i.a + clamp(w, -.7 * dt, .7 * dt)); i.o.rotation.y = -(i.yaw + i.a); i.on = Math.abs(w) < .2; }
    if (B.over || B.cine) return; e.gc = (e.gc ?? 5) - dt; if (e.gc < 0 && d < 2600) { const l = e.gun.filter(i => i.on && !i.off); if (l.length) { e.gc = k < .35 ? 4.6 : 6; const T0 = clamp(d / 430, 3.2, 7) * 1.4, hb = S.hb || [0, 0], n = hb[0] + hb[1], R = B.ph === 1 ? 0 : n > 6 ? hb[1] / n : .7, s = Math.random() < R ? 1 : -1, q = 24 + rnd(30); if (B.ph > 1) B.gs = (B.gs || 0) + (s > 0 ? 1 : 0); K.lob(e, l[(e.gn = (e.gn || 0) + 1) % l.length], P.x + P.vx * T0 * .5 - Math.sin(P.h) * s * q, P.z + P.vz * T0 * .5 + Math.cos(P.h) * s * q, { n: 3, r: 52, dm: .36, ck: .6 }); } }
    e.dc2 = (e.dc2 ?? 8) - dt; if (e.dc2 < 0 && d < 2100) { e.dc2 = 2.9; for (const i of e.gun) { if (!i.on || i.off) continue; const [mx, my, mz] = K.muzzle(i), q = d / 470, s = 13 + d * .012; for (let k = 0; k < 2; k++) K.shell({ sx: mx, sy: my, sz: mz, ex: P.x + P.vx * q + rnd(-s, s) + rnd(-s, s), ey: 5, ez: P.z + P.vz * q + rnd(-s, s) + rnd(-s, s), v: 470, dmg: 9, spl: 5, cal: 155, w: 1.5 }); fx.muzzle(mx, my, mz, dx / d, dz / d, 1.2); Snd.at('gun', e.x, e.z, 1); } }
    e.sc2 = (e.sc2 ?? 14) - dt; if (e.sc2 < 0) { e.sc2 = k < .35 ? 17 : 21; const n = B.ph === 1 ? 6 : B.ph === 2 ? 8 : 9; UI.alert('対艦誘導弾'); Snd.play('alarm'); K.chat('ev', 12, 'CIC', ['エコー、甲板から多数発射！', '発射炎、多数！　全弾、こちらへ！']); for (let i = 0; i < n; i++) after(i * .22, () => { if (e.dead || !K.B || K.B.over) return; const p = K.loc(e, -60 + (i * 23 % 130), 9, i % 2 ? 6 : -6); K.missile({ x: p[0], y: p[1], z: p[2], dx: rnd(-.2, .2), dy: 1, dz: rnd(-.2, .2), up: 1.1, v: rnd(198, 216), dmg: 40, sz: 1.7, sk: 1, pop: i % 3 === 0 }); fx.vls(p[0], p[1], p[2], 1); Snd.at('vls', p[0], p[2], 1); }); }
    if (B.ph > 1) { e.tc = (e.tc ?? 8) - dt; if (e.tc < 0 && d < 1400) { e.tc = B.ph === 3 ? 17 : 26; K.fish(e, P, 3); } }
  }
  return {
    n: 'ポラリス 6', night: 1, at: [.325, .575], way: [[.24, .69], [.27, .63], [.325, .575]], kt: 22, lb: [0, 46], date: '12 月 31 日　23 時 30 分', doc: ['最後の行　（手書き）', 'あの男がこちらにいれば、四十日で終わっていた。', '備考：10 年分の交信と航跡から、声も、舵の癖も、写せた。', '……会って、話してみたかった。'], no: '連護第 85 号', sky: 'night', cpMax: 3, need: ['L-JP-cls-asagiri'], tag: t => t === K.B.ec && t.open > 0 && '横腹が開いた', mr: 2900, bf: 0,
    brf: [
      { t: '大隅海峡の外に、1 隻いる。乗っている人間は、ゼロだ。', at: [.33, .58], d: [['ship', [[.34, .56]], 2.6, 1]] },
      { t: '敵がいちばん恐れた艦長を、敵が、機械に覚えさせた艦だ。声も、舵の癖も、あの男と同じだという。', at: [.33, .57], d: [['ring', [.34, .56], .024]] },
      { t: '停戦は、午前 0 時に発効する。あれだけが、止まる気がない。……敵は、ポラリス 6 だ。諸君も、ポラリス 6 だ。行ってこい。', at: [.29, .62], d: [['way']] }],
    ob: [['任務', 'エコーを沈める'], ['失敗', '自艦の沈没'], ['味方', '護衛艦シリウス、管制員アルゴス 21、副長、全員']], gl: { 1: ['エコーを沈める', '弾を撃つと、必ず左へ避ける。避けた直後、横腹が開く'], 2: ['エコーを沈める', '敵が、あなたの避ける向きを覚え始めた'], 3: ['エコーを沈める', '最後だ'] },
    plan: { cap: '元の構想は、500 発の垂直発射筒を、50 人以下で動かす艦。1997 年に取りやめになった。乗員は、0 人にしてある。', t: '多弾艦の構想　1996 年', d: '発射筒 約 500', draw: (...a) => (Op.echD ||= Hydra.lineArt(() => [[W.shape({ t: 'f:echo', q: {} }).g, 0, 0, 0, 0, 1]], 270, { y0: 6 }))(...a) },
    open(ph) { Object.assign(K.P, { x: 0, z: 0, h: 0, v: 28 }); W.U.uAmp.value = .5; if (ph > 1) { const e = echo(1300, -400); e.hp = e.max * (ph === 2 ? .68 : .34); } }, tick() { const B = K.B; if (B.ph < 4) W.dim(1); }, close() { W.dim(1); }, rows: () => { const h = S.hb || [0, 0], n = Math.max(1, h[0] + h[1]); return [['右へ避けた割合', `${Math.round(h[1] / n * 100)} %`]]; },
    CINE: { ec(u) { const e = K.B.ec, a = e.h + .7 - u * .5; K.cq.set(e.x + Math.cos(a) * 270, 9 + u * 9, e.z + Math.sin(a) * 270); K.cl.set(e.x, 17, e.z); }, sink(u, C) { const e = K.B.ec || K.P, a = 2.2 + C.t * .02; K.cq.set(e.x + Math.cos(a) * 330, 22, e.z + Math.sin(a) * 330); K.cl.set(e.x, 12, e.z); } },
    PH: {
      1: {
        goal: () => 'エコーを沈める',
        enter() {
          Snd.music(null, .5); K.cine('in', 6.4); const A = K.A; Q.seq([[1.2, [[L, '方位 070、1 隻。……応答、ありません。'], [EC, 'こちら、ポラリス 6。'], [H, '……やめろ。'], [EC, '敵影なし。……再確認しない。'], [L, '父は、そんな言い方、しません。']]], [7.5, () => { echo(K.P.x + 1500, K.P.z - 500); K.cine('ec', 6); Snd.music('echo2', 1); }], [9, () => UI.card('無人の多弾艦・全長 252 m', EC)], [14, [[O, '総員、戦闘配置。相手は、艦長の写しだ。遠慮はいらない。艦長も、しない。'], ['砲雷長', '対水上戦闘、CIC 指示の目標。主砲、撃ちー方始め！']]], [30, () => { K.B.stk = 1; say(L, '左へ。また左です。父の手帳、12 ページと、同じ。'); }], [44, [[O, '避けた直後だ。横腹の扉が開く。そこを撃て。']]]]);
        },
        step() { const e = K.B.ec; if (e && !K.B.done && e.hp < e.max * .68) { K.B.done = 1; K.go(2); } }
      },
      2: {
        goal: () => 'エコーを沈める',
        enter(re) {
          const h = S.hb || [0, 0], n = h[0] + h[1], r = n ? Math.round(h[1] / n * 100) : 70; if (re) { K.B.stk = 1; Snd.music('echo2', 1); } lines([[X, '……避ける向きを、覚えさせろ。2 か月分の記録を、いま、全部入れろ。'], ['参謀', '右へ避けた割合、集計。……照準、更新しました。'], [EC, '右。'], [H, 'あいつ、お前を狙い始めたぞ。'], r > 65 ? [L, '右を読まれています。……当直士官。たまには、左も。'] : r < 35 ? [L, '左を読まれています。右へ、戻してください。'] : [L, '右も、左も、同じだけ。……読み切れていないみたいです。']]); Q.seq([[30, [[EC, 'シリウス。遅れるな。'], [H, '……その声で、俺を呼ぶな！']]], [52, () => { lines([[EC, 'アルゴス。敵影は。'], [L, '……目の前に、1 隻です。'], [L, '再確認、しました。……あなたは、違う。']]); }]]);
        },
        step() { const e = K.B.ec; if (e && !K.B.done && e.hp < e.max * .34) { K.B.done = 1; K.go(3); } }
      },
      3: {
        goal: () => 'エコーを沈める',
        enter(re) { if (re) { K.B.stk = 1; Snd.music('echo2', 1); } K.rest(.15, 12); lines([['CIC', 'エコー、火災。速力、落ちません。'], [X, '癖も、声も、判断も、写したはずだ。……なぜ、押される。'], ['ハウンド 1', '司令。あの人は、一度も同じ戦い方をしなかった。……同じだったのは、避ける向きだけだ。'], [O, '最後の晩、艦長は手帳に書きました。「直すな」と。……それは、記録にない。']]); Q.seq([[26, [[EC, 'ポラリス 6 より、ポラリス 6。……お前は、誰だ。'], [AN, 'カチ、カチ。']]]]); },
        kill(e) { const B = K.B; if (!e.boss2 || B.done) return; B.done = 1; K.sh = []; K.rings = []; K.ms = K.ms.filter(m => m.own); K.tp = []; Snd.music(null, 2); for (let i = 0; i < 9; i++) after(i * .55, () => { const p = K.loc(e, rnd(-110, 110), 8, rnd(-12, 12)); fx.boom(p[0], p[1], p[2], 3.4); Snd.at('blast', p[0], p[2], .9); }); after(1.2, () => K.go(4)); }
      },
      4: {
        goal: () => '', enter() {
          const B = K.B; B.tEnd = B.t; K.cine('sink', 1e9, { hold: 1 }); after(2.5, () => say(EC, 'こちら、ポラリス……。')); after(6.5, () => say(EC, '……カチ。')); after(10, () => lines([[X, '……終わったのか。これで、終わったのか。'], ['ハウンド 1', '終わりました、司令。……迎えに行きます。']]));
          after(20, () => UI.fade(1)); after(21.6, () => { if (K.B !== B) return; K.E.forEach(e => { e.gone = 1; }); UI.fade(0); W.dim(.8); K.put(K.P, { v: 9 }); K.I.thr = K.I.thrS = .2; Q.scene('emp', [[L, '00 時 00 分。……年が、明けました。'], [H, 'シリウス、海峡の入口にいる。……おい、静かだな。'], [O, '敵影の確認を。', () => UI.stage('two')], [L, '……それは、もう、私の仕事じゃないと思います。', () => UI.stage('her')], [O, '…………。', () => UI.stage('emp')], [O, '当直士官。……マイクを、押したままに。', () => { UI.stage('crew'); Snd.play('mic'); }], ['当直士官', '…………こちら、ポラリス 6。'], ['当直士官', '敵影なし。', () => Snd.music('dawn', 3)], ['当直士官', '……再確認する。', () => UI.stage('emp')], ['当直士官', '敵影なし。'], [H, '……了解だ、ポラリス 6。'], [L, '了解。', () => UI.stage('her')], [O, '了解。', () => UI.stage('him')], ['ポセイドン', '了解した。……帰ってこい。', () => UI.stage('crew')]], () => { K.cine('orb', 1e9, { hold: 1, a0: 2.4, d: 260, y: 12 }); UI.fade(1); after(1.3, () => { W.setSky('dawn').then(() => { if (K.B !== B) return; W.dim(1); B.night = 0; UI.fade(0); after(2.4, () => UI.card('FLEET IN BEING', '完')); after(15, () => { UI.card(null); K.win(0); }); }); }); }, { solo: 1, a: 1.2, t: 2.6 }); });
        }
      }
    }
  };
});
