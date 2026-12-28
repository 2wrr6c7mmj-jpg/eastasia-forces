// 第 2 章：作戦 7「給油」、8「猟犬」、10「逃げ足」、11「陸の獣」、12「敵影なし」
const merc = (h, col, s) => { const d = Ship.blank(h); Object.assign(d.h, { sl: s, sw: s, sh: s }); d.c = { pat: 0, col }; return d; };

Op(7, (K, Q) => {
  const { L, H, O, X, say, lines, after, brg } = K, OL = 'オアシス', TANK = 74;
  return {
    n: '給油', at: [.205, .47], way: [[.12, .40], [.16, .435], [.205, .47], [.23, .53]], kt: 12, lb: [54, -20], date: '10 月 24 日　11 時 30 分', no: '連護第 28 号', sky: 'polar', gauge: '給油艦', isl: [[-2600, -3000, 1500, 420]],
    brf: [
      { t: 'ポラリス、もう 10 日も補給していないな。燃料は、残り 2 割を切っているはずだ。', at: [.19, .45], d: [['way']] },
      { t: '給油艦オアシスと並び、走りながら燃料を受け取れ。ホースがつながっている間は、離れるな。', at: [.205, .47], d: [['ship', [[.205, .465], [.212, .478]], 1.1]] },
      { t: '東シナ海のまん中を、まっすぐ、ゆっくり走る 2 隻だ。敵が見逃すとは思えない。', at: [.23, .46], d: [['line', [[.34, .40], [.25, .455]], 1], ['line', [[.33, .52], [.25, .485]], 1]] }],
    ob: [['任務', '給油艦と並んで走り、燃料を満たす'], ['失敗', '給油艦の沈没、または自艦の沈没'], ['味方', '護衛艦シリウス、早期警戒機']],
    gl: { 1: ['給油艦の横の枠に入り、並んで走る', '枠の中にいる間だけ、燃料が入る'] },
    open() { K.W.islands(this.isl.map(([x, z, r, h]) => ({ x, z, r, h, e: 1.1 }))); Object.assign(K.P, { x: -330, z: 150, h: 0, v: 20 }); const f = K.friend(merc('f:tanker', '#7d868b', .62), 0, 0, { n: OL, v: 17, vm: 17, hp: 620, max: 620, path: [[9000, 300], [20000, 1500]] }); K.B.oil = f; K.B.fuel = .18; K.I.thr = K.I.thrS = .5; K.W.U.uAmp.value = .5; },
    marks: () => { const f = K.B.oil; return f.dead ? [] : [{ x: f.x, z: f.z, y: 40, n: OL, c: '#7fd0ff', v: f.hp / f.max }]; },
    bar: () => K.B.ph === 1 ? [K.B.fuel, `　燃料 ${Math.round(K.B.fuel * 100)} %`, 1] : null, rows: () => [['補給した燃料', `${Math.round((K.B.fuel - .18) * 1700)} t`]],
    ap() { const f = K.B.oil; if (K.B.ph !== 1 || K.B.fuel >= 1) return null; const c = Math.cos(f.h), s = Math.sin(f.h), w = f.B * f.sc * .5 + K.P.B * .5 + 60, l = (K.P.x - f.x) * c + (K.P.z - f.z) * s, x = f.x + c * 260 - s * w, z = f.z + s * 260 + c * w; return [x, z, { thr: K.W.clamp(.42 - l / 260, .15, 1) }]; },
    hitF(f) { const B = K.B; B.gauge = f.hp / f.max * 100; UI.portHit(); K.chat('oh', 11, OL, ['こちらオアシス。甲板に被弾、消火中。ホースはつないだままだ、続けろ。', '燃えてるのは塗料だけだ。中身に火がついたら、もっと大きな音がする。']); }, lostF() { K.fail('給油艦が沈んだ'); },
    PH: {
      1: {
        goal: () => K.B.ok ? '燃料を受け取っている。枠から出るな' : '給油艦の横の枠に入る',
        enter() {
          Snd.music('morning'); K.cine('in', 6.4); K.B.ex = 0; Q.seq([[1.2, [[OL, 'ポラリス、こちら給油艦オアシス。右舷側で待ってる。針路 090、速力 12、そのまま。'], [O, 'オアシス、ポラリス、了解。右舷に付ける。'], [H, 'シリウスは前を開けておく。……ぶつけるなよ、当直士官。']]], [9, () => UI.tip('速力を合わせて、海の上の枠に入る')],
          [26, () => { Q.wing(6, K.P.x + 2200, K.P.z - 1500, K.B.oil); lines([[L, 'バンディット、複数。方位 040。給油艦に向首。'], ['砲雷長', '緊急離脱は待て。並走のまま撃つ。舵は動かすな。主砲、撃ちー方始め。']]); }],
          [56, () => K.vampire(6, 1.1, 3300, { at: K.B.oil, sp: .4, gap: .5, f: 1, to: '目標は給油艦。' })],
          [86, () => { Q.wave([['ida', 1900, 900], ['haze', 2100, 500], ['ida', 1800, 1300]], { x: K.P.x, z: K.P.z, g: () => K.B.oil }); lines([['CIC', `艦橋、CIC。魚雷艇 2、ミサイル艇 1。${brg(K.P.x + 1900, K.P.z + 900)}。`], [H, 'こっちで引き受ける。お前は離れるな。']]); Snd.music('strait', 2); }],
          [122, () => K.vampire(6, -2.2, 3300, { sp: .9, gap: .4, f: .5, to: '後ろから来る。' })],
          [150, () => Q.wing(5, K.P.x - 1500, K.P.z - 2100, K.B.oil)]]);
        },
        step(dt) {
          const B = K.B, f = B.oil; if (B.cine) return; const ok = Q.ras(dt, f) && B.fuel < 1; if (ok && !B.o1) { B.o1 = 1; lines([['操舵員', '針路 090、よーそろー。間隔 45 メートル。'], [OL, 'もやい銃、いくぞ。……ホース、つながった。送油、始め。']]); Snd.play('horn'); }
          if (B.ok && !ok && B.fuel < 1 && B.o1) K.chat('off', 16, OL, ['離れすぎだ！　ホースが張ってる！', 'おい、流されてるぞ。戻ってこい。']); B.ok = ok; if (ok) B.fuel = Math.min(1, B.fuel + dt * .0098);
          const q = [.3, .5, .72][B.ex]; if (ok && B.fuel > q && K.inbound().length < 2) { B.ex++; if (B.ex === 1) lines([[OL, 'ところで、ポラリス 6 を電話に出してくれ。10 年ぶりに声が聞きたい。'], [O, '艦長は、喉を痛めています。'], [OL, '喉か。10 年前も同じことを言われたぞ。']]); if (B.ex === 2) lines([[OL, 'なあ、ひと言でいいんだ。'], [O, '艦長は、いま手が離せません。'], [OL, '電話にか？　艦橋にいるんだろう？']]); if (B.ex === 3) lines([[OL, 'おい、怒ってるのか？　あいつは、まだ俺のことを怒ってるのか？'], [O, '艦長は、歯を抜いたところです。'], [OL, '喉じゃなかったのか。'], [O, '……マイクを鳴らせ。早く。'], ['ポラリス', 'カチ、カチ。'], [OL, 'おお、それだ！　全然変わらんな！']]); }
          if (B.fuel >= 1 && !B.f1) { B.f1 = 1; lines([[OL, '満タンだ。ホース、外すぞ。……代金は、勝ってから持ってこい。'], [O, 'オアシス、ありがとう。離脱する。']]); UI.goal('残りの敵を片付ける', '給油は終わった。もう枠から出てよい'); }
          if (B.f1 && !K.left() && !K.inbound().length && !B.done && B.pt > 60) { B.done = 1; Snd.music(null, 3); after(4, () => K.go(2)); }
        }
      },
      2: { goal: () => '', enter() { K.put(K.P, { v: 17 }); Q.calm([[L, 'ポラリス 6、アルゴス 21。敵影なし。……再確認する。敵影なし。'], [OL, 'ポラリス。10 年前のあの晩、海峡を抜けた油槽船が 1 隻だけあったろう。あれが、俺だ。'], [O, '……伝えておきます。'], [OL, 'いや、いい。あいつは知ってる。怒ってるのは、たぶんそのことだ。'], [H, 'オアシス、あいつは怒っちゃいないよ。'], [OL, 'なんで分かる。'], [H, '……長い付き合いだからな。']], 30, { c: ['14 時 20 分', '東シナ海　中央'], o: K.B.oil, d: 330, y: 20, thr: .4 }); } }
    }
  };
});

Op(8, (K, Q) => {
  const { L, H, O, X, V, W, say, lines, after, rnd, brg, clamp } = K, HN = ['ハウンド 1', 'ハウンド 2', 'ハウンド 3'];
  const hounds = l => Q.wave(l.map(([x, z, n]) => ['okoze', x, z, { n: HN[n], hp: [1500, 900, 900][n], ace: 1, rd: 900, vm: 31, hn: n, keep: n ? 0 : 700 }]), { x: K.P.x, z: K.P.z }).forEach(e => { e.g = e.g.slice(0, 2); for (const i of e.g) i.edmg = 8; });
  // ときどき電波妨害で、レーダーが白くなる
  const jam = () => K.B.ph !== 4 && !K.B.tr && Math.sin(K.B.t * .21) > .35;
  return {
    n: '猟犬', at: [.56, .50], way: [[.44, .46], [.50, .475], [.56, .50]], kt: 18, lb: [0, 46], date: '10 月 26 日　05 時 10 分', no: '連護第 31 号', sky: 'ash', memo: ['濃霧　視程 0.5 マイル', .60, .545], jam, cpMax: 3,
    brf: [
      { t: '連邦の駆逐隊が 3 隻、霧にまぎれて東シナ海に入った。避難船を狩っている。呼び名は「ハウンド」。', at: [.56, .49], d: [['line', [[.60, .40], [.585, .46]], 1], ['txt', 'ハウンド 3 隻', [.625, .39], 1]] },
      { t: '隊長のハウンド 1 は、10 年前、ポラリス 6 に艦を沈められた男だ。霧で、レーダーも当てにならない。', at: [.57, .48], d: [['ring', [.58, .47], .022]] },
      { t: '先に見つけた方が勝つ。', at: [.55, .49], d: [['way']] }],
    ob: [['任務', 'ハウンド隊 3 隻を退ける'], ['失敗', '自艦の沈没'], ['味方', '護衛艦シリウス、早期警戒機、攻撃機 2 機']],
    gl: { 1: ['ハウンド隊と戦う', '敵は囮も使う。誘導弾だけに頼らない'], 3: ['ハウンド 1 を退ける', '左右から挟みに来る'] },
    open(ph) { W.U.uFog.value = .00062; Object.assign(K.P, { x: 0, z: 0, h: -.2 }); W.U.uAmp.value = .5; }, close() { W.U.uFog.value = .0002; }, tick(dt) { if (K.B.rf) Q.stepRafts(dt); }, marks: () => K.B.ph === 2 ? [...Q.raftMarks(), ...K.E.filter(e => e.tru && !e.dead).map(e => ({ x: e.x, z: e.z, y: 30, n: e.n, c: '#ffd9a0' }))] : [],
    saved(r) { lines([['見張り', `${r.n} 名、収容。……みんな、若いです。`]]); K.B.svd = 1; },
    PH: {
      1: {
        goal: () => `ハウンド隊と戦う　残り ${K.left()}`,
        enter() {
          Snd.music('dark'); K.cine('in', 6.4); Q.seq([[1.4, [[L, 'ポラリス 6、アルゴス 21。霧で、上からは何も見えない。レーダーに 3 つ。……消えた。また出た。'], ['電子戦', '電波妨害です。強くなったり、弱くなったり。遊ばれています。'], [H, 'シリウス、右を取る。離れるなよ。']]],
          [7, () => { hounds([[1500, -700, 0], [1800, 200, 1], [1300, 900, 2]]); Snd.music('duel', 2); }], [10, [['見張り', '正面、艦影！　駆逐艦、3 隻！'], ['砲雷長', '敵味方識別、応答なし。シリウスは右、射線よし。主砲、攻撃始め。'], [V, 'ハウンド 1 より各艦。相手はポラリス 6 だ。左へ避けるはずだ、左に網を張れ。']]], [34, () => { K.B.stk = 1; say(L, '攻撃機ガネット 2 機、霧の上で待機中。位置を指示してくれれば、撃てる。'); }], [58, () => K.vampire(6, 2.7, 3000, { sp: .5, gap: .5, to: 'ハウンド隊だ。霧の中から撃ってきた。' })]]);
        },
        step() { const B = K.B, h = K.E.find(e => e.hn === 0); if (h && !h.tru && h.hp <= h.keep + 1 && !B.done) { h.tru = 1; h.g = []; h.act = null; h.path = [[h.x + 2600, h.z - 1500]]; say('ハウンド 1', 'ハウンド 1、いったん霧の奥へ下がる。2 番、3 番、左を押さえろ。'); } if (B.pt > 12 && !B.nl && Math.abs(K.I.rud) > .5 && K.I.rud > 0 && B.pt > 40) { B.nl = 1; say(V, '……右？'); } },
        kill(e) { const B = K.B; if (B.done) return; B.done = 1; B.sx = [e.x, e.z]; B.dn = e.n; say(e.n, '機械室、浸水！　総員、離艦する！'); after(5, () => K.go(2)); }
      },
      2: {
        goal: () => K.B.tr ? `撃ち方を待つ　あと ${Math.max(0, Math.ceil(38 - K.B.pt))} 秒` : '',
        enter(re) {
          const B = K.B; if (re) { hounds([[900, -400, 0], [1200, 500, 2]]); B.sx = [K.P.x + 800, K.P.z + 100]; B.dn = HN[1]; } B.tr = 1; K.sh = []; K.ms = K.ms.filter(m => m.own); K.tp = []; K.rings = []; Snd.music(null, 2); for (const e of K.E) { e.tru = 1; e.goal = null; e.act = null; const a = Math.random() * 6; e.path = [[B.sx[0] + Math.cos(a) * 260, B.sx[1] + Math.sin(a) * 260, 60]]; e.vm = 14; e.g = []; e.mc = 99; }
          Q.rafts([[B.sx[0] + 60, B.sx[1] + 40, 8], [B.sx[0] - 90, B.sx[1] - 60, 6], [B.sx[0] + 20, B.sx[1] - 130, 7]]); UI.goal('撃つのを待つ', 'いかだのそばで止まれば、こちらでも拾える'); Q.seq([[1, [['ハウンド 1', '連合の護衛艦へ。こちらハウンド 1。243.0 で呼んでいる。'], ['ハウンド 1', `${B.dn}の乗員が、海にいる。……20 分でいい。拾わせてくれ。`], [H, '罠だ。……と言いたいところだが、霧の中で手を振ってるのが見える。'], [O, '……撃ち方、待て。'], ['ポラリス', 'カチ、カチ。'], ['ハウンド 1', '恩に着る。']]], [24, () => lines([['ハウンド 1', '10 年前も、その艦に引き上げられた。冷たい水だった。……艦長が、自分で手を出してくれた。'], ['ハウンド 1', '覚えているか。右手だ。左の袖が、濡れていなかった。']])], [38, () => K.go(3)]]);
        },
        step() { const B = K.B; for (const e of K.E) if (e.tru && e.pi) { e.vm = 3; } if (K.I.fire && B.lock && !B.sc) { B.sc = 1; say(O, '待てと言った。撃つな。'); } }
      },
      3: {
        goal: () => 'ハウンド 1 を退ける',
        enter(re) {
          const B = K.B; if (re && !K.E.length) hounds([[1300, -500, 0], [1500, 600, 2]]); B.tr = 0; for (const e of K.E) { e.tru = 0; e.path = null; e.act = Q.atk; e.vm = 32; e.g = e.s.items.filter(i => i.w.k === 'gun').slice(0, 3); for (const i of e.g) { i.erl = 3.2; i.edmg = 7; i.cd = rnd(3, 6); } e.mc = 99; e.ac = 7; if (e.hn === 0) { e.hp = Math.max(e.hp, e.max * .8); e.keep = 60; B.h1 = e; } } Snd.music('duel', 1.5);
          lines([['ハウンド 1', '収容、終わった。……ここからは、敵だ。'], [H, '律儀な男だ。来るぞ！'], ['ハウンド 1', '1 つだけ聞く。ポラリス 6、さっきから、なぜ左へ切らない。']]); Q.seq([[30, () => { B.stk = 1; K.vampire(6, -2.4, 3000, { sp: .7, gap: .45, to: '後ろへ回られた。' }); }], [52, [['ハウンド 1', '10 年で癖が変わったのか。……それとも。']]]]);
        },
        step() { const B = K.B, e = B.h1; if (e && !e.dead && e.hp < e.max * .4 && !B.done) { B.done = 1; e.hp = Math.max(e.hp, 50); for (const q of K.E) { q.tru = 1; q.act = null; q.g = []; q.path = [[q.x + 3000, q.z - 1800]]; q.vm = 40; } K.SY.cloud(e, 4); Snd.music(null, 3); after(1, () => lines([['ハウンド 1', 'ハウンド隊、離脱する。煙を張れ。'], [H, '逃がすのか？'], [O, '……追えば、また霧の中です。今度は、こちらが待ち伏せされます。']])); after(9, () => K.go(4)); } }, kill(e) { if (e === K.B.h1 && !K.B.done) { K.B.done = 1; after(5, () => K.go(4)); } }
      },
      4: { goal: () => '', enter() { Q.calm([[L, 'ポラリス 6、アルゴス 21。ハウンド隊、霧の奥へ離れていく。敵影なし。……再確認する。敵影なし。'], ['ハウンド 1', 'ハウンド 1 より、司令部へ。交戦記録を送る。……12 回避けて、9 回が右だ。'], ['ノア', '計器の故障だろう。あの男は、必ず左へ避ける。10 年前の記録がある。'], ['ハウンド 1', '……計器なら、いいんですが。']], 25, { c: ['06 時 30 分', '霧、薄くなる'] }); } }
    }
  };
});

Op(10, (K, Q) => {
  const { L, H, O, X, W, say, lines, after, rnd, brg, clamp } = K, END = 7800, NT = ['補給船 甲', '補給船 乙', '補給船 丙'];
  // 逃げる補給船：機雷を落としながら走る。半分まで壊れると止まる
  function run(e, dt) { if (e.stop) { e.vm = 1; return; } e.md = (e.md ?? rnd(5, 9)) - dt; if (e.md < 0 && K.P.x < e.x) { e.md = rnd(8, 12); const p = K.loc(e, -e.L * .5 - 12, 0, rnd(-9, 9)); Q.mine(p[0], p[2], { dmg: 150 }); if (!K.B.mn1) { K.B.mn1 = 1; say('見張り', '補給船の後ろから、何か落ちました。……機雷です！　真後ろにつくな！'); } } if (e.hp < e.max * .45) { e.stop = 1; e.tru = 1; e.g = []; K.B.stopd = (K.B.stopd || 0) + 1; K.B.score += 900; UI.mark('停船', 1); lines([[e.n, '撃つな！　機関を止めた！　乗員は武器を持っていない！'], ...(K.B.stopd === 1 ? [[O, '停船を確認。シリウス、立入検査隊を出せますか。'], [H, '任せろ。残りを頼む。']] : [])]); } }
  return {
    n: '逃げ足', at: [.62, .60], way: [[.50, .56], [.56, .575], [.62, .60]], kt: 30, lb: [0, 48], foeWay: [[.55, .585], [.66, .61], [.80, .66]], foeT: '補給船 3', date: '10 月 29 日　16 時 40 分', doc: ['表紙', '東アジア侵攻計画書。四十日で終わらせる。', '第 1 日、ポラリス 6 を沈める。「済」に線が引かれ、「未了」と書き直してある。', '余白の走り書き：「糧食は 40 日分しかない。41 日目のことは、書かないこと」。'], no: '連護第 35 号', sky: 'dusk', memo: ['敵の制空圏まで 11 マイル', .74, .59],
    brf: [
      { t: 'ヒュドラに弾薬を運んでいた補給船が 3 隻、外洋へ逃げ帰ろうとしている。', at: [.62, .60], d: [['foe']] },
      { t: '船には、敵の書類が積んである。規格外艦が何のための物か、それで分かる。沈めずに、止めろ。', at: [.62, .60], d: [['ring', [.60, .595], .024]] },
      { t: '敵の戦闘機が届く海まで、あと 11 マイル。そこを越えられたら、追うな。', at: [.72, .61], d: [['line', [[.80, .56], [.80, .72]], 1, 0]] }],
    ob: [['任務', '補給船 3 隻を止める。1 隻は必ず止める'], ['失敗', '3 隻とも逃げられる、または自艦の沈没'], ['味方', '護衛艦シリウス、早期警戒機、攻撃機 2 機']],
    gl: { 1: ['補給船に追い付いて、止める', '半分まで壊すと停船する。真後ろは機雷に注意'] },
    open() { Object.assign(K.P, { x: 0, z: 0, h: 0, v: 40 }); K.I.thr = K.I.thrS = 1; }, chn: 8, kn: 1.12,
    bar: () => { const l = K.E.filter(e => e.k === 'l' && e.tp && !e.stop && !e.dead), x = l.reduce((m, e) => Math.max(m, e.x), 0); return K.B.ph === 1 && l.length ? [1 - clamp(x / END, 0, 1), `　敵の制空圏まで ${(Math.max(0, END - x) / 1000).toFixed(1)} マイル`] : null; },
    marks: () => K.E.filter(e => e.tp && !e.dead && e !== K.B.lock).map(e => ({ x: e.x, z: e.z, y: 36, n: e.stop ? '停船' : e.n, c: e.stop ? '#a9f0cf' : '#ffc14d', br: e.stop ? 0 : 1 })), rows: () => [['止めた補給船', `${K.B.stopd || 0} / 3`]],
    ap() { const e = K.E.find(e => e.tp && !e.stop && !e.dead); if (!e) return null; return [e.x + 90, e.z + 260]; },
    PH: {
      1: {
        goal: () => `補給船を止める　${K.B.stopd || 0} / 3`,
        enter() {
          Snd.music('strait'); K.cine('in', 6.4); const mk = (x, z, n, v) => { const a = K.agent(merc('f:boxer', ['#5b4a3a', '#4c5a52', '#5c5f66'][n], .5), 'l'); Object.assign(a, { x, z, h: 0, n: NT[n], tp: 1, pd: 0, hp: 1300 * DF().hp, max: 1300 * DF().hp, sc: 1, vm: v, v, R: 9e9, tr: .08, val: 700, side: 1, mc: 99, pc: 9, g: [], nom: 1, act: run, path: [[x + 3000, z * .6], [END + 900, z * .4 + 100]] }); a.s.place(x, z, 0, v, 0, 0); K.E.push(a); }; mk(1850, -260, 0, 30.5); mk(2250, 190, 1, 32); mk(2750, -40, 2, 33.5);
          Q.wave([['haze', 1500, 420, { vm: 38 }], ['haze', 1300, -620, { vm: 38 }]]); Q.seq([[1.2, [[L, 'ポラリス 6、アルゴス 21。補給船 3 隻、針路 090、速力 23。ミサイル艇が残って、足止めに来る。'], [O, '最大戦速。1 隻も逃がすな。……ただし、沈めるな。'], [H, '機関は、今朝直ったばかりだぞ。……足だけ撃て、か。難しい注文だ。']]], [14, [[O, '前方の補給船。こちら連合護衛艦ポラリス。ただちに停船せよ。'], ['補給船 甲', '……本船は、止まらない。'], ['砲雷長', '停船に応じず。警告射撃の後、機関を狙う。主砲、攻撃始め。']]],
          [36, () => { Q.wave([['okoze', 1500, -500], ['ida', 1700, 300]], { x: K.P.x, z: K.P.z }); lines([[L, '前方からフリゲート 1、魚雷艇 1。迎えが出てきた。'], [L, '攻撃機ガネット 2 機、貴艦の統制下に入れる。']]); K.B.stk = 1; }], [58, () => K.vampire(6, .1, 3200, { sp: .5, gap: .5, to: '正面からだ。' })], [84, () => Q.wing(5, K.P.x + 2000, K.P.z - 1100)]]);
        },
        step() { const B = K.B, l = K.E.filter(e => e.tp && !e.dead); for (const e of l) if (!e.stop && e.x > END) { e.gone = 1; B.esc = (B.esc || 0) + 1; UI.alert('敵の制空圏へ逃げられた'); say(L, `${e.n}、敵の制空圏に入った。……追撃中止線だ。`); } const r = l.filter(e => !e.stop && !e.gone).length; if (!r && !B.done && B.pt > 10) { B.done = 1; if (!B.stopd) return K.fail('補給船は、全部逃げた'); Snd.music(null, 3); after(5, () => K.go(2)); } },
        kill(e) { if (e.tp) { K.B.sunkT = 1; lines([[H, '……沈めちまったか。書類も、沈んだな。'], [O, '乗員を拾え。残りは、必ず止めろ。']]); } }
      },
      2: {
        goal: () => '', enter() {
          const B = K.B; K.put(K.P, { v: 8 }); Q.calm([[H, 'ポラリス、シリウス。立入検査隊から報告。……副長、これはお前が読め。'], [O, '表紙。「東アジア侵攻計画書。四十日で終わらせる」。']], 12, { c: ['17 時 30 分', '日没'], thr: .1 }); K.B.nw = 1; after(13, () => UI.fade(1)); after(14.4, () => { if (K.B !== B) return; UI.fade(0); Q.scene('emp', [
            [O, '「第 1 段、目をつぶす。第 2 段、海峡に蓋をする。第 3 段、港を焼く。」……ここまでは、見たな。'], [O, '「第 4 段、飛行場を浮かべる。第 5 段、船を沈めて兵糧を断つ。第 6 段、島から都市を撃つ。」'], [O, '「第 7 段、空を取る。第 8 段、そのまま住む。」'], [O, '……近くに、基地が 1 つもない国だ。だから、基地も飛行場も、造って持ってきた。'], ['操舵員', '段ごとに、遅れた日数と、理由を書く欄があります。'], [O, '理由の欄が、全部同じだ。「ポラリス 6」。'], [O, '…………。'], [O, '……お前のことだぞ、当直士官。4 日、遅らせた。']], () => K.win(0), { solo: 1, a: -2.8 }); });
        }
      }
    }
  };
});

Op(11, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, clamp, wrap } = K, IS = [2300, 150, 1450, 300];
  const rat = b => { // 元の案の寸法（全長 35 m、幅 14 m、高さ 11 m）で作り、置くときに引き伸ばす
    for (const s of [-1, 1]) for (const z of [3.1, 5.6]) b.at(0, 0, s * z, {}, b => { b.box(-15.4, 15.6, .9, 3.2, -.95, .95, 7); for (let i = 0; i < 12; i++) b.disc(-14.6 + i * 2.66, 1.15, -1.12, 1.12, 1.02, 5, 14); b.disc(-16.6, 2.1, -1.1, 1.1, 1.15, 5, 14); b.disc(16.9, 2.2, -1.1, 1.1, 1.1, 5, 14); for (let i = 0; i < 52; i++) { b.box(-16.6 + i * .65, -16.1 + i * .65, -.06, .2, -1.12, 1.12, 7); b.box(-16.6 + i * .65, -16.1 + i * .65, 3.25, 3.5, -1.12, 1.12, 7); } for (const [x, a] of [[-17.4, 1], [17.7, -1]]) for (let i = 0; i < 4; i++) b.box(x - .16, x + .16, .5 + i * .72, 1 + i * .72, -1.12, 1.12, 7); });
    for (const s of [-1, 1]) { b.prism([[-17.4, 3.5], [17.6, 3.5], [18.2, 3.1], [18.2, 3.9], [17.4, 4.1], [-17.4, 4.1]], .5, 5, 0) ; b.at(0, 0, s * 4.4, {}, b => { b.box(-17.6, 18, 3.6, 4, -2.7, 2.7, 5); b.box(-16.8, 16.4, 2, 3.6, s * 2.45 - .08, s * 2.45 + .08, 5); for (let i = 0; i < 9; i++) b.box(-15.4 + i * 3.6, -12.3 + i * 3.6, 1.5, 3.5, s * 2.62 - .07, s * 2.62 + .07, 24); }); }
    b.fr(-15.8, 17.4, -6.2, 6.2, 4, -14.8, 12.8, -5.4, 5.4, 7, 1); b.fr(12, 17, -2.6, 2.6, 4.4, 12, 15.4, -2, 2, 6.4, 5); b.box(15.9, 16.6, 5, 5.35, -1.5, 1.5, 16); b.fr(-15, -6.4, -5, 5, 7, -14.4, -7, -4.5, 4.5, 8, 1);
    for (let i = 0; i < 10; i++) b.box(-14.2 + i * .74, -13.8 + i * .74, 8, 8.16, -4, 4, 7); for (const z of [-4.4, -1.5, 1.5, 4.4]) { b.tube(-18, -15, 5.2, z, .55, .55, 7, 12); b.tube(-18.3, -17.9, 5.2, z, .7, .7, 5, 12); } for (let i = 0; i < 40; i++) for (const s of [-1, 1]) b.box(-14.6 + i * .78, -14.45 + i * .78, 5.4, 5.55, s * 5.9 - .1, s * 5.9 + .1, 7);
    for (const [x, z] of [[14.6, 4.2], [14.6, -4.2], [-5, 5.3], [-5, -5.3], [-13.4, 5.2], [-13.4, -5.2]]) { b.drum(x, z, 6.6, 7.8, .95, .7, 5, 14); b.drum(x, z, 7.8, 8.3, .3, .3, 7, 8); for (const q of [-.22, .22]) b.tube(x, x + 2.8, 7.2, z + q, .1, .07, 7, 6); } for (let i = 0; i < 12; i++) b.box(-3 + i * .2, -2.9 + i * .2, 4.1, 7.2, 5.9, 6.6, 7); b.bar([-9, 8, 3.6], [-9.6, 13.4, 3.6], .06, 7); b.bar([-9, 8, -3.6], [-9.6, 12.4, -3.6], .06, 7); for (const [x, z] of [[4, 5.6], [8.4, 5.6], [4, -5.6], [8.4, -5.6]]) b.box(x, x + 2.6, 5.8, 6.8, z - .5, z + .5, 24);
  }, tur = b => { b.lat([[5.4, -.6], [5.3, .2]], 5, 0, 0, 28); b.skin([[0, 0], [1.6, .12], [3.4, .3], [4.5, .95]].map(([y, t]) => [[6.6 - t * 3.4, y, -2.9 + t], [6.6 - t * 3.4, y, 2.9 - t], [3.4 - t, y, 4.9 - t], [-5.6 + t, y, 5 - t], [-7 + t, y, 3.2 - t], [-7 + t, y, -3.2 + t], [-5.6 + t, y, -5 + t], [3.4 - t, y, -4.9 + t]]), 1); b.box(-5.8, 2.6, 4.44, 4.56, -3.6, 3.6, 5); for (const z of [-1.8, 1.8]) { b.tube(5, 21, 2.3, z, .56, .34, 7, 16); b.tube(5, 8, 2.3, z, 1.05, .8, 5, 14); b.tube(12, 13, 2.3, z, .56, .56, 5, 14); b.tube(20.4, 21.2, 2.3, z, .46, .46, 5, 14); b.ball(5.4, 2.3, z, 1.2, 5, 1, 1, 1, 12, 8); } b.box(-1, 0, 4.5, 5.6, -6.2, 6.2, 5); for (const z of [-6, 6]) b.box(-1.3, .4, 4.4, 5.8, z - .5, z + .5, 5); b.drum(-3.4, 2, 4.5, 5.6, 1, .85, 5, 14); b.drum(-3.4, -2, 4.5, 5, .8, .8, 7, 12); for (const z of [-3, 3]) b.box(-7.6, -6.4, .8, 2.8, z - 1.2, z + 1.2, 24); };
  function ratte() {
    const g = Q.put(new T.Group()), S0 = 2.6, bd = new T.Mesh(W.weld(Parts.build(rat)), W.shipMat({ pat: 0, col: '#5b5a48' }, 7)), tm = new T.Mesh(W.weld(Parts.build(tur)), bd.material), tg = new T.Group(); for (const m of [bd, tm]) { m.scale.setScalar(.01 * S0); m.castShadow = true; } tg.position.set(3 * S0, 7 * S0, 0); tg.add(tm); g.add(bd, tg);
    const e = { k: 'f', x: 0, z: 0, h: 0, v: 0, vx: 0, vz: 0, alt: 10, gy: 24, hp: 3300 * DF().hp, max: 3300 * DF().hp, L: 92, B: 40, top: 34, sc: 1, val: 4000, n: 'ベヘモット', boss2: 1, u: -.9, dir: 1, cd: 5, i: { o: tg, muzzle: 21 * S0, h: 2.3 * S0 }, a: 0, fires: [], s: { root: g, tilt: g, mat: bd.material, items: [], place() { }, dispose() { W.scene.remove(g); } } };
    const pos = u => { const a = Math.PI + u, [x, z, y] = Q.shoreAt(0, a), m = W.isl[0].userData, dx = m.x - x, dz = m.z - z, d = Math.hypot(dx, dz), x2 = x + dx / d * 60, z2 = z + dz / d * 60; return [x2, z2, Math.max(y, Port.land(W.isl[0], x2, z2))]; };
    e.stp = (e, dt) => { const [x, z, y] = pos(e.u), q = pos(e.u + .02 * e.dir), k = 1 - Math.exp(-dt * 1.4); if (!e.in) { e.x = x; e.z = z; e.yy = y; e.in = 1; } if (e.dead) { e.dt = (e.dt || 0) + dt; tg.rotation.z = -Math.min(.3, e.dt * .2); if (Math.random() < dt * 16) fx.burn(e.x + rnd(-24, 24), e.gy, e.z + rnd(-16, 16), 1.7); return; } if (!(e.open > 0) && !K.B.cine) e.u += e.dir * dt * .014; if (e.u > .75) e.dir = -1; if (e.u < -.85) e.dir = 1; const ox = e.x, oz = e.z; e.x += (x - e.x) * k; e.z += (z - e.z) * k; e.yy += (y - e.yy) * k; e.vx = (e.x - ox) / Math.max(dt, .001); e.vz = (e.z - oz) / Math.max(dt, .001); e.h += wrap(Math.atan2(q[1] - z, q[0] - x) - e.h) * k; g.position.set(e.x, e.yy - 3.5, e.z); g.rotation.y = -e.h; e.alt = e.yy; e.gy = e.yy + 15; if (Math.random() < dt * 12) fx.puff(e.x - Math.cos(e.h) * 44 + rnd(-6, 6), e.yy + 4, e.z - Math.sin(e.h) * 44 + rnd(-6, 6), W.C.dark, rnd(6, 10), 4, rnd(4, 9));
      if (K.B.over || K.B.cine) return; const P = K.P, d = Math.hypot(P.x - e.x, P.z - e.z), w = wrap(Math.atan2(P.z - e.z, P.x - e.x) - e.h - e.a); e.a += clamp(w, -.5 * dt, .5 * dt); tg.rotation.y = -e.a; e.cd -= dt; if (e.cd < 0 && Math.abs(w) < .12) { e.cd = e.hp < e.max * .5 ? 6.2 : 8; K.lob(e, e.i, P.x + rnd(-20, 20), P.z + rnd(-20, 20), { n: 2, r: 74, dm: .95, ck: .95 }); after(.9, () => { if (!e.dead) { e.open = 3.8; if (!K.B.op) { K.B.op = 1; say('見張り', '撃ったあと、後ろの蓋が開きました！　……熱気が出ています！'); } } }); } if (e.open > 0) { for (let i = 0; i < 2; i++) if (Math.random() < dt * 24) fx.puff(e.x - Math.cos(e.h) * 34 + rnd(-8, 8), e.yy + 20, e.z - Math.sin(e.h) * 34 + rnd(-8, 8), W.C.white, 9, 5, rnd(8, 16)); } };
    K.E.push(e); return e;
  }
  return {
    n: '陸の獣', at: [.725, .79], way: [[.60, .73], [.665, .755], [.725, .79]], kt: 20, lb: [-10, 44], date: '10 月 31 日　06 時 50 分', no: '連護第 36 号', sky: 'dawn', cpMax: 2, isl: [IS], tag: t => t.open > 0 && '蓋が開いた', mr: 3000,
    brf: [
      { t: '徳之島が取られた。島の砲台が、沖永良部島への航路をふさいでいる。', at: [.75, .79], d: [['ring', [.768, .805], .024]] },
      { t: '沖から艦砲で、砲台を 5 つ、全部つぶせ。残っていた住民は、昨夜、漁船が連れ出した。', at: [.74, .79], d: [['way'], ['x', [[.756, .797], [.759, .812], [.768, .82]]]] },
      { t: 'それと、敵が陸揚げした大きな物が動いている。車だという報告だが、寸法がおかしい。', at: [.76, .80], d: [['txt', '？', [.785, .79], 1, 34]] }],
    ob: [['任務', '徳之島の砲台をつぶす'], ['失敗', '自艦の沈没'], ['味方', '護衛艦シリウス、早期警戒機、攻撃機 2 機']],
    gl: { 1: ['沿岸砲台 5 つをつぶす', '赤い円が出たら、外へ出る。島に近づきすぎない'], 2: ['ベヘモットを壊す', '撃った直後、後ろの蓋が開いている間に撃つ'] },
    plan: { cap: '元の案は、全長 35 m、重さ 1,000 t の「陸上巡洋艦」。1943 年に取りやめになった。2.6 倍に引き伸ばしてある。', t: '陸上巡洋艦案　1942 年', d: '全長 35 m', draw: (...a) => (Op.ratD ||= Hydra.lineArt(() => [[W.weld(Parts.build(rat)), 0, 0, 0, 0, 1], [W.weld(Parts.build(tur)), 3, 7, 0, 0, 1]], 48, { y0: 0, v: [[1, .74, .36, .5]] }))(...a) },
    open(ph) { W.islands([{ x: IS[0], z: IS[1], r: IS[2], h: IS[3], e: 1.1 }]); Object.assign(K.P, { x: -350, z: 700, h: -.35 }); W.U.uAmp.value = .5; if (ph === 1) for (const a of [-1.0, -.5, -.05, .42, .9]) { const [x, z, y] = Q.shoreAt(0, Math.PI + a); Q.fort(x, z, y, { h: Math.PI + a }); } },
    CINE: { rat(u) { const e = K.B.rat, a = Math.PI + .5 - u * .5; K.cq.set(e.x + Math.cos(a) * 165, e.yy + 9 + u * 12, e.z + Math.sin(a) * 165); K.cl.set(e.x, e.yy + 16, e.z); } },
    marks: () => K.B.ph === 2 && K.B.rat && !K.B.rat.dead && K.B.rat !== K.B.lock ? [{ x: K.B.rat.x, z: K.B.rat.z, y: K.B.rat.gy + 30, n: 'ベヘモット', br: 1 }] : [],
    ap() { return null; },
    PH: {
      1: {
        goal: () => `砲台をつぶす　残り ${K.E.filter(e => e.k === 'f' && !e.dead).length}`,
        enter() {
          Snd.music('strait'); K.cine('in', 6.4); Q.seq([[1.4, [[L, 'ポラリス 6、アルゴス 21。徳之島、方位 090。砲台 5 つ、こちらから見えている。弾着を観測する。'], ['砲雷長', '対地射撃。目標、沿岸砲台。住民の退避、確認済み。主砲、撃ちー方始め。'], [H, '艦で陸を撃つのは、あいつの得意技だったな。']]], [12, () => UI.tip('島の砲台も、敵艦と同じように狙える')], [30, () => { Q.wave([['haze', 700, -1500], ['haze', 900, -1300]], { x: K.P.x, z: K.P.z }); say('CIC', `島影からミサイル艇 2、${brg(K.P.x + 700, K.P.z - 1500)}。`); }], [55, () => K.vampire(5, -.4, 3200, { sp: .3, gap: .6, to: '島の裏から上がってきた。' })]]);
        },
        kill(e) { const B = K.B, n = K.E.filter(e => e.k === 'f' && !e.dead).length; if (e.k !== 'f') return; if (n === 4) say(L, '命中を確認。砲台 1、沈黙。次の目標、右へ 200。'); if (n === 2) say(L, '残り 2。……待て。島の道を、何かが動いている。大きい。'); if (!n && !B.done) { B.done = 1; after(4, () => K.go(2)); } }
      },
      2: {
        goal: () => 'ベヘモットを壊す',
        enter() {
          const B = K.B; B.rat = ratte(); B.rat.stp(B.rat, .016); K.cine('rat', 7.5); Snd.music(null, .5); Q.seq([[.5, () => Snd.music('last', 1)], [1, [[L, '車両……だと思う。全長、90 メートル。'], [H, '戦車か？　戦艦の砲塔が載ってるぞ、あれ。']]], [3, () => UI.card('陸上巡洋艦・全長 92 m', 'ベヘモット')], [8.5, [[O, '1942 年の案だ。重さ 1,000 トンの戦車。橋も道も壊れるので、造られなかった。'], [H, '造るなよ。']]], [26, () => { B.stk = 0; Q.wing(4, K.P.x + 1500, K.P.z - 1700); }], [50, () => K.vampire(6, -.2, 3200, { sp: .5, gap: .5, to: '島の裏からだ。' })]]);
        },
        kill(e) { const B = K.B; if (!e.boss2 || B.done) return; B.done = 1; for (let i = 0; i < 6; i++) after(i * .5, () => { fx.boom(e.x + rnd(-30, 30), e.gy, e.z + rnd(-20, 20), 3); Snd.at('blast', e.x, e.z, .9); }); K.E.filter(q => q.k === 'a' && !q.dead).forEach((q, i) => after(1 + i * .4, () => K.hurt(q, 999, q.x, q.alt, q.z, { ally: 1 }))); Snd.music(null, 3); after(1.5, () => say(L, '目標、沈黙。……車両も、数に入れるのか？')); after(7, () => K.go(3)); }
      },
      3: {
        goal: () => '', enter() {
          const B = K.B; Q.calm([['ポセイドン', 'ポラリス、こちらポセイドン。見事だ。いま、そちらへヘリコプターで向かっている。'], [O, '……ポセイドン、ポラリス 5。どういうご用件で。'], ['ポセイドン', '勲章だ。本人の胸に、私が付ける。']], 14, { c: ['09 時 15 分', '徳之島沖'] }); after(15, () => UI.fade(1)); after(16.4, () => { if (K.B !== B) return; UI.fade(0); Q.scene('emp', [
            ['ポセイドン', 'ポラリス 6 は、どこだ。'], [O, '…………。'], ['ポセイドン', '副長。'], [O, '10 月 14 日、05 時 52 分。艦橋に被弾。即死でした。'], ['ポセイドン', '……今日は、31 日だ。'], [O, '報告しなかったのは、私の判断です。'], ['ポセイドン', '海峡も、志布志も、あの円い艦も。では、誰がやった。'], [O, '当直士官です。舵の前に、立っています。', () => UI.stage('crew')], ['ポセイドン', '…………。', () => UI.stage('emp')], ['ポセイドン', 'では、この艦の指揮は、いまから私が執る。'], [O, '……では、無線で、そうおっしゃってください。'], ['大隅の海岸', 'ポラリス 6、ポラリス 6。こちら、大隅の海岸の守備隊。……そこに、いるか。', () => UI.stage('crew')], ['ポラリス', 'カチ、カチ。'], ['大隅の海岸', 'いるそうだ！　……よし。じゃあ、うちも、ここにいる。'], ['ポセイドン', '…………。', () => UI.stage('emp')], ['ポセイドン', '……朝から、部隊が 1 つも逃げない。理由が、これか。'], ['ポセイドン', '勲章は、椅子に置いていく。続けろ。命令書には、書かない。']], () => K.win(0), { solo: 1, a: 2.6 }); });
        }
      }
    }
  };
});

Op(12, (K, Q) => {
  const { L, H, O, X, W, T, fx, say, lines, after, rnd, brg, clamp, wrap, chat } = K, TT = 96;
  // 守る早期警戒機。F に入れて、敵の弾と無人機の的にする
  function awacs(x, z) {
    const g = Q.put(new T.Group()), b = Giant.mesh('awacs', '#8b959b', 1.9); g.add(b); const ps = []; for (const s of [-1, 1]) { const p = Giant.mesh('prop', '#2b2f31', 1.9); p.position.set(3.7 * 1.9, .9 * 1.9, s * 4.8 * 1.9); g.add(p); ps.push(p); }
    const f = { k: 'F', x, z, y: 120, h: 0, v: 62, vx: 62, vz: 0, hp: 460, max: 460, L: 44, B: 46, top: 16, alt: 112, sc: 1, n: L, fires: [], air: 1, s: { root: g, tilt: g, mat: b.material, items: [], place() { }, dispose() { W.scene.remove(g); } } };
    f.stp = (f, dt) => { const B = K.B, P = K.P; f.t = (f.t || 0) + dt; if (f.wet) { f.sk = (f.sk || 0) + dt; f.v *= Math.exp(-dt * 1.4); f.x += Math.cos(f.h) * f.v * dt; f.z += Math.sin(f.h) * f.v * dt; g.position.set(f.x, W.height(f.x, f.z) + 1.5 - Math.max(0, f.sk - 26) * .5, f.z); g.rotation.set(0, -f.h, 0); g.rotateZ(-.05 - Math.max(0, f.sk - 20) * .01); g.rotateX(.09); if (f.sk > 60) g.visible = false; if (f.sk < 16 && Math.random() < dt * 6) fx.burn(f.x, 5, f.z, .8); return; }
      const d = Math.hypot(P.x - f.x, P.z - f.z), a = Math.atan2(f.z - P.z, f.x - P.x) + .55, tx = P.x + Math.cos(a) * 430, tz = P.z + Math.sin(a) * 430, w = f.land ? 0 : wrap(Math.atan2(tz - f.z, tx - f.x) - f.h); f.h += clamp(w, -.26 * dt, .26 * dt); f.rl = (f.rl || 0) + (clamp(w * 1.4, -.42, .42) - (f.rl || 0)) * dt * 1.4; const dmg = 1 - f.hp / f.max; f.ty = f.land ? 0 : 118 - 46 * dmg - 34 * clamp(B.pt / TT, 0, 1) + Math.sin(f.t * .7) * 4; f.y += clamp(f.ty - f.y, -(f.land ? 17 : 9), 9) * dt; f.alt = f.y - 8; f.v += ((f.land ? 44 : 60) - f.v) * dt * .4; f.vx = Math.cos(f.h) * f.v; f.vz = Math.sin(f.h) * f.v; f.x += f.vx * dt; f.z += f.vz * dt; g.position.set(f.x, f.y, f.z); g.rotation.set(0, -f.h, 0); g.rotateX(f.rl + Math.sin(f.t * 2.1) * .03 * (1 + dmg)); if (!f.land) { ps[0].rotation.x += dt * 26; if (dmg < .55) ps[1].rotation.x += dt * 26; } b.rotation.z = f.land ? .06 : .02;
      const e = K.loc(f, -2, 0, 9); if (Math.random() < dt * (14 + 30 * dmg)) fx.puff(e[0], f.y + 1.6, e[2], W.C.dark, 5 + 4 * dmg, 3, 3); if (dmg > .4 && Math.random() < dt * 20) fx.burn(e[0], f.y + 1.4, e[2], .5); if (f.land && f.y < 3) { f.wet = 1; f.hp = f.max; for (let i = 0; i < 7; i++) after(i * .12, () => { fx.column(f.x + rnd(-14, 14), f.z + rnd(-14, 14), .7); fx.spray(f.x, 2, f.z, f.vx * .3, rnd(10, 22), f.vz * .3, 3); }); Snd.at('column', f.x, f.z, 1.4); W.shake = Math.max(W.shake, .5); K.go(2); } };
    K.F.push(f); return f;
  }
  return {
    n: '敵影なし', at: [.40, .30], way: [[.30, .26], [.35, .275], [.40, .30]], kt: 26, lb: [0, 46], date: '11 月 1 日　17 時 00 分', no: '連護第 37 号', sky: 'dusk', gauge: '早期警戒機', memo: ['日没 17 時 30 分', .47, .275],
    brf: [
      { t: '緊急だ。アルゴス 21 が撃たれた。左のエンジンを失って、海の上をこちらへ戻っている。', at: [.44, .29], d: [['line', [[.56, .33], [.48, .315], [.42, .30]]], ['txt', 'アルゴス 21', [.53, .295]]] },
      { t: '追手は無人機だ。真下に入って、空へ近づくものを全部落とせ。早期警戒機は、もう 3 機しか残っていない。', at: [.42, .30], d: [['way'], ['line', [[.60, .29], [.50, .29]], 1]] },
      { t: '乗員は 5 名。……連邦は、管制員の耳を、生きたまま欲しがっている。渡すな。', at: [.41, .30], d: [['ring', [.41, .30], .026]] }],
    ob: [['任務', 'アルゴス 21 の乗員 5 名を連れて帰る'], ['失敗', '機が撃墜される、乗員を奪われる、または自艦の沈没'], ['味方', '護衛艦シリウス']],
    gl: { 1: ['アルゴス 21 を守る', '近づく無人機と誘導弾を落とす'], 2: ['乗員 5 名を拾う', '敵の快速艇より先に、いかだのそばで止まる'] }, cpMax: 2,
    open(ph) { Object.assign(K.P, { x: 0, z: 0, h: .15, v: 34 }); W.U.uAmp.value = .55; const f = K.B.av = awacs(ph === 1 ? 900 : 520, ph === 1 ? -500 : -60); f.h = Math.PI - .3; if (ph === 2) { f.y = 1; f.wet = 1; f.v = 6; f.sk = 4; } }, close() { W.dim(1); },
    tick(dt) { Q.stepRafts(dt); const B = K.B; if (B.ph === 2 && !B.cine) W.dim(clamp(1 - B.pt / 420, .55, 1)); },
    marks: () => { const f = K.B.av; return K.B.ph === 1 && f ? [{ x: f.x, z: f.z, y: f.y + 6, n: L, c: '#7fd0ff', v: f.hp / f.max, ar: 1 }] : Q.raftMarks(); }, bar: () => K.B.ph === 1 && !K.B.cine ? [K.B.av.hp / K.B.av.max, '　アルゴス 21', 1] : null, rows: () => [['救助した乗員', `${K.B.saved || 0} / 5 名`]],
    hitF(f) { const B = K.B; if (B.ph !== 1) { f.hp = f.max; return; } B.gauge = f.hp / f.max * 100; UI.portHit(); K.chat('av', 9, L, ['被弾した。……まだ飛んでいる。数は、残り。いや、数えている暇がない。', '右のエンジンも、煙が出てきた。高度、下がる。', 'アルゴス 21、操縦系に損傷。まっすぐ飛べない。']); }, lostF() { K.fail('アルゴス 21 が撃墜された'); },
    saved(r) { const B = K.B; if (r.her) lines([['見張り', '最後の 1 名、収容！　管制員です。ヘッドセットを、まだ付けてます。'], ['衛生員', '低体温。意識あり。何か、数えています。']]); else lines([['衛生員', `${r.n} 名、収容。${r.n === 1 ? '機長です。' : '2 人とも歩けます。'}`]]); },
    PH: {
      1: {
        goal: () => `アルゴス 21 を守る　${Math.max(0, Math.ceil(TT - K.B.pt))} 秒`,
        enter(re) {
          Snd.music('strait'); K.cine('in', 6.4); const f = K.B.av, w = (n, a, D) => Q.wing(n, f.x + Math.cos(a) * D, f.z + Math.sin(a) * D, f);
          Q.seq([[1.2, [[L, 'メーデー、メーデー、メーデー。アルゴス 21。左エンジン停止、火災。乗員 5 名。'], [H, 'アルゴス、シリウス。見えた、煙を引いてる。高度を保て、真下に入る。'], [L, `……敵影、${Q.wn(5)}。再確認する。${Q.wn(5)}。後ろだ。`], ['砲雷長', '対空戦闘、CIC 指示の目標。アルゴスを射線に入れるな。攻撃始め。']]], [5, () => w(5, .1, 1900)], [9, () => UI.tip('主砲は「迎撃弾」と別に使える。無人機は主砲、誘導弾は迎撃弾')],
          [26, () => { w(5, -1.2, 2000); say('CIC', `無人機 ${Q.wn(5)}、左から。アルゴス 21 に向かう！`); }], [40, () => K.vampire(4, .6, 3200, { sp: .5, gap: .6, to: 'これは、そちらの艦に向かっている。' })], [54, () => { w(7, 1.7, 2100); lines([[X, '管制員は生かして連れてこい。あの耳は、10 年分の交信を覚えている。'], ['CIC', `無人機 ${Q.wn(7)}、右から！`]]); Snd.music('last', 2); }], [76, () => w(5, -.4, 1900)], [84, [[L, '右エンジンも、止まる。……着水する。向きは、そちらに合わせる。'], [O, '了解。前方を開けておく。']]]]);
        },
        step() { const B = K.B, f = B.av; if (B.pt > TT && !f.land) { f.land = 1; f.hp = f.max; for (const e of K.E) if (e.k === 'a' && !e.dead) e.goal = K.P; K.ms = K.ms.filter(m => m.own || m.at !== f); say(L, '着水する。3、2、1。'); } }
      },
      2: {
        goal: () => `乗員を拾う　${K.B.saved || 0} / 5 名`,
        enter(re) {
          const B = K.B, f = B.av; f.dead = 0; B.saved = 0; B.all = 0; if (re) Snd.music('last'); const c = Math.cos(f.h), s = Math.sin(f.h), at = (l, w) => [f.x + c * l - s * w, f.z + s * l + c * w]; Q.rafts([[...at(60, 70), 2], [...at(-50, -190), 2], [...at(240, -330), 1, { her: 1 }]]); K.rest(.25, 16); Q.seq([[1.6, [['見張り', '着水！　機体、浮いています。いかだ 3 つ、開きました！'], [H, 'シリウスが外を固める。拾え！']]],
            [9, () => { const g = () => B.rf.filter(r => !r.ok).slice(-1)[0] || null; Q.wave([['ida', 1900, -700, { bd: 1 }], ['haze', 2000, -300], ['ida', 2100, 100, { bd: 1 }]], { x: f.x, z: f.z }); for (const e of K.E) if (e.bd) { e.path = null; e.hunt = 1; } lines([['CIC', `快速艇、複数。${brg(f.x + 1900, f.z - 400)}。いかだに向かっている。`], [O, '捕虜にする気だ。近づけるな。']]); }], [22, [['見張り', '発光信号！　いちばん遠いいかだから。……二度ずつ、点滅しています。']]], [44, () => K.vampire(5, -.8, 3200, { sp: .4, gap: .5, to: '……いかだから見えた。あとは、CIC で追え。' })], [58, () => { Q.wave([['ida', 2000, -900, { bd: 1 }], ['okoze', 2300, -500]], { x: K.P.x, z: K.P.z }); for (const e of K.E) if (e.bd) e.hunt = 1; say('CIC', '敵、さらに 2 隻。フリゲートを含む。'); }]]);
        },
        step(dt) {
          const B = K.B; for (const e of K.E) if (e.hunt && !e.dead) { const l = B.rf.filter(r => !r.ok); if (!l.length) { e.hunt = 0; e.goal = null; continue; } const r = l.reduce((a, q) => Math.hypot(q.x - e.x, q.z - e.z) < Math.hypot(a.x - e.x, a.z - e.z) ? q : a); e.goal = { x: r.x, z: r.z, vx: 0, vz: 0, site: 1 }; e.rd = 30; e.ac = 9; if (Math.hypot(r.x - e.x, r.z - e.z) < 60) { e.cap = (e.cap || 0) + dt; e.v *= Math.exp(-dt * 2); K.chat('cap', 9, '見張り', ['敵の艇が、いかだに横付けした！', '敵がいかだに取り付いた！　急げ！']); if (e.cap > 9) return K.fail('乗員が連れ去られた'); } }
          if (!Q.raftsLeft() && !B.done) { if (!B.al) { B.al = 1; Snd.music('low', 3); lines([[O, '5 名、全員収容。離脱する。'], [H, '残りは引き受けた。行け。']]); } B.wt = (B.wt || 0) + dt; if (!K.left() && B.wt > 5 || B.wt > 34) { B.done = 1; Snd.music(null, 3); after(4, () => K.go(3)); } }
        }
      },
      3: {
        goal: () => '', enter() {
          const B = K.B; K.sh = []; K.ms = []; K.tp = []; K.rings = []; B.tEnd = B.t; UI.fade(1); W.dim(.42); after(1.6, () => { if (K.B !== B) return; UI.fade(0); Snd.music('done', 3); K.put(K.P, { v: 9 }); Q.scene('emp', [
            [O, 'ここは立入禁止です。医務室で、寝ていてください。'], ['管制員', '……空いていますね。', () => UI.stage('her')], [O, '艦長は、いま仮眠を。'], ['管制員', '10 月 16 日の夕方、マイクは 1 回しか鳴りませんでした。'], ['管制員', '父は、必ず 2 回鳴らします。1 回は、鳴らしていないのと同じだと。'], [O, '……父。', () => UI.stage('two')],
            ['管制員', '最後に話したのは、去年です。無線では毎週、話していました。「了解」と、カチ、カチだけですけど。'], [O, '……申し訳、ありません。'], ['管制員', '知っていました。ただ、再確認はしていません。……したくなかったので。'], ['管制員', 'いま、しました。', () => UI.stage('her')], ['管制員', '続けてください。みんな、まだ父がいると思って、戦っています。……目がいるでしょう。空から見えるものなら、ここからでも数えられます。'],
            [O, '当直士官。返事を。', () => UI.stage('two')], ['ポラリス', 'カチ、カチ。'], ['管制員', '……目の前に、いるんですけど。'], ['管制員', '敵影なし。……再確認します。敵影なし。', () => UI.stage('her')]], () => K.win(0), { solo: 1, a: 2.9, t: 2.2 }); });
        }
      }
    }
  };
});
