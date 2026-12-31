// 作戦 1「開戦の朝」：当直の引き継ぎ → 突然の被弾 → 片方の機関で北へ逃げる → あきさめと一緒に、前をふさぐ敵を沈める
Story.add(1, (K, Q, t) => {
  const { W, clamp } = K, HALF = .6, GOAL = 2700, FIX = 60;   // 片方の機関で出せる速さ、合流する所までの距離、機関が直るまでの秒
  const my = () => K.B.my;
  // 後ろから追ってくる 2 隻。自艦の速さに合わせて、同じ間合いを保つ
  // 隊長の艦（後の作戦の敵隊長艦）は沈まない。3 割まで傷つくと、南へ下がる
  function chase(z) {
    return my().tail = [['hound', -420, 1500], ['okoze', 380, 1750]].map(([id, x, d], i) => {
      const hp = 700 * DF().hp, e = K.foe(id, K.P.x + x, z + d, { id, nom: 1, h: K.P.h, hp, max: hp, ...(i ? { n: '連邦フリゲート' } : { n: '連邦駆逐艦（隊長艦）', keep: hp * .3, ace: 1 }) });
      e.g = e.g.slice(0, 2); e.R = 1350 + i * 200;
      e.act = e => { const D = Math.hypot(K.P.x - e.x, K.P.z - e.z); e.vm = clamp(K.P.v + (D - e.R) * .02, 9, 31); if (e.keep && e.hp <= e.keep + 1) away(e); };
      return e;
    });
  }
  const away = e => { K.SY.cloud(e, 5); Object.assign(e, { tru: 1, act: null, g: [], goal: null, vm: 32, path: [[e.x * .4, e.z + 6000]] }); };
  const front = () => my().front.filter(e => !e.dead && !e.gone).length, left = () => Math.max(0, GOAL + K.P.z);
  // 艦橋の場面から、いきなり真っ暗になる。声だけが残る
  function hit() {
    UI.cut(); UI.stage(0); UI.white(); UI.fade(1); K.cine('deck', 1e9, { hold: 1, talk: 1 }); W.shake = 2.4; Snd.play('blast', 1.6); Snd.play('hit', 1.6); K.after(.5, () => Snd.play('boom', 1.2)); K.after(1.7, () => Snd.play('alarm'));
    K.after(2.3, () => t.talk('dark', () => { UI.fade(0); fight(); }));
  }
  function fight() {
    const P = K.P, B = K.B; P.s.root.visible = true; B.cine = null; B.t = B.pt = 0; my().go = 1; K.M.kn = HALF; K.put(P, { x: 0, z: 0, h: -Math.PI / 2, v: 15 }); P.hp = P.max * .72;
    K.SY.casualty(P.max * .06, 0, -P.L * .1, 'sh'); Snd.music('strait'); K.cine('in', 6.4); UI.goal('北へ避退', '追尾する敵を射撃しながら「あきさめ」と合流'); const [a] = chase(0);
    Q.seq([
      [1.2, () => t.run('go', { tb: K.tb(a.x, a.z) })], [9, () => S.tut1 || UI.tip('左スティックを上に倒すと増速、左右に倒すと転舵')], [20, () => S.tut1 || UI.tip('照準が敵に合ったら「主砲」を押し続ける')],
      [25, () => { if (!B.cine) K.cine('wreck', 7.6); t.run('wreck'); }], [36, () => t.run('stop')], [46, () => volley(3, 1)], [54, () => { S.tut1 = 1; save(); }],
      [FIX, () => { K.M.kn = 1; t.run('fix'); Snd.play('ok'); }], [66, () => volley(4)], [72, () => t.run('north', { n: (left() / 1852).toFixed(1) })]
    ]);
  }
  // 後ろの艦からの誘導弾。2 隻とも沈めていれば、水平線の向こうから飛んでくる
  function volley(n, talk) {
    const e = my().tail.find(e => !e.dead && !e.tru); if (e) Q.salvo(e, n, K.P); else K.raid(n, Math.PI / 2, 2900, { just: 1 });
    if (talk) { t.run('asm', { n, sam: K.SAM() }); UI.tip('敵の誘導弾が接近すると、「対艦誘導弾」が「対空誘導弾」に切り替わる。押すと迎撃する'); }
  }
  // 残った敵は南へ引く
  function retreat() { for (const e of K.E) if (!e.dead && !e.tru && e.k !== 'a') away(e); K.ms = K.ms.filter(m => m.own); }

  return {
    sky: 'first', deck: 'old', cpMax: 2, need: ['L-JP-cls-akizuki', 'L-JP-cls-asagiri', 'L-JP-cls-murasame'], lone: 1,
    gl: { 2: ['前方の敵を撃破', 'フリゲート 1、高速艇 2'] },
    open(ph) {
      // やさしいでは、僚艦だけで敵を沈めきれないようにする（何もしなくても勝てたため）
      const P = K.P, B = K.B; B.my = { go: ph > 1 }; K.M.adm = S.df ? 1 : .45; K.M.kn = 1; K.M.quiet = ph > 1 ? 0 : 1; W.U.uAmp.value = .62; W.skyMix('first', 'dawn', ph > 1 ? .5 : 0);
      Object.assign(P, { x: 0, z: ph > 1 ? -GOAL : 0, h: -Math.PI / 2, v: 17 });
      my().w = Q.wreck('L-JP-cls-akizuki', -330, -1080, { n: '護衛艦よづき', h: .7 }); Q.wreck('L-JP-cls-asagiri', 1300, -2300, { n: '護衛艦たにぎり', h: 2.3, roll: -.34, down: -4.5 }); Q.wreck('L-JP-cls-murasame', -2100, -3500, { n: '護衛艦ひさめ', h: -.4, roll: .12, down: -1.5 });
    },
    // 燃えている味方の艦の手前から、そのわきを走る自艦を見る
    CINE: { wreck(u, C) { const w = my().w, P = K.P, a = Math.atan2(P.z - w.z, P.x - w.x) + 2.75 - u * .3, D = w.L * (innerWidth < innerHeight ? 1.75 : 1.25); Q.eye(w.x + Math.cos(a) * D, 13 + u * 5, w.z + Math.sin(a) * D, w.x + (P.x - w.x) * .12, 15, w.z + (P.z - w.z) * .12); } },
    tick() { const B = K.B; if (B.ph < 3) W.skyMix('first', 'dawn', B.ph === 1 ? clamp(B.t / 85, 0, 1) * .5 * (my().go ? 1 : 0) : .5 + clamp(B.pt / 90, 0, 1) * .4); },
    close() { K.M && (K.M.kn = 1); },
    ap: () => K.B.ph === 1 ? [K.P.x, K.P.z - 1800] : null,
    // 逃げている間に船体がもたなくなっても、1 回だけは浸水を止めて走り続ける
    sunk(P) { if (K.B.ph !== 1 || my().sv) return false; my().sv = 1; P.hp = P.max * .22; UI.cut(); t.run('save'); return true; },
    PH: {
      1: {
        goal: () => !my().go ? '' : `北へ避退　${K.M.kn < 1 ? `右機械の復旧まで ${Math.max(1, Math.ceil(FIX - K.B.t))} 秒` : `「あきさめ」まで ${Math.max(.1, left() / 1852).toFixed(1)} マイル`}`,
        enter() {
          K.A.hold = 1; K.A.v = 0; K.put(K.A, { x: -3300, z: -300 }); if (S.seen1 && UI.brisk) return fight();
          const sun = W.U.uSun.value; Snd.music(null, .4);
          Q.scene('old', t.say('open'), () => { S.seen1 = 1; save(); hit(); }, { a: Math.atan2(sun.z, sun.x) - .12, solo: 1, t: 3.2 });
        },
        // 合流する所に着くか、迷って時間がかかりすぎたら、次へ
        step() { const B = K.B; if (B.done || !my().go || K.M.kn < 1 || B.cine || B.ST) return; if (left() < 1 || B.t > 120) { B.done = 1; K.go(2); } }
      },
      2: {
        goal: () => `前方の敵を撃破　残り ${front()}`,
        enter(re) {
          const P = K.P, B = K.B; K.M.quiet = 1; K.M.kn = 1; B.co = Math.max(B.co || 0, 2); if (re) { chase(P.z); Snd.music('fight', 1); } else Snd.music('fight', 2);
          K.A.hold = 0; K.put(K.A, { x: P.x - 700, z: P.z + 120, h: P.h, v: 24 });
          my().front = Q.wave([['okoze', 220, -2150, { hp: 760 }], ['haze', -520, -2000], ['haze', 760, -1900]], { x: P.x, z: P.z }); B.lock = my().front[0]; K.cam.off = 0;
          // TOT は、あきさめの説明が終わってから使えるようにする
          Q.at(re ? 1 : .6, () => t.talk('sirius', () => { K.M.quiet = 0; Snd.play('ok'); UI.tip('「TOT」を押すと、「あきさめ」と弾着を一致させて攻撃する'); }));
          Q.seq([[40, () => K.vampire(5, -1.2, 3200, { sp: .5, gap: .6 })], [70, () => K.vampire(5, -2, 3200, { sp: .7, gap: .5 })]]);
        },
        step() {
          const B = K.B; if (B.done || B.pt < 9 || B.ST || K.M.quiet || (front() && (B.pt < 130 || front() > 2))) return;
          B.done = B.fin = 1; retreat(); Snd.music(null, 3); Q.at(5, () => K.go(3));
        }
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B; B.tEnd ||= B.t; UI.fade(1);
          K.after(1.5, () => {
            if (K.B !== B) return; W.skyMix('first', 'dawn', 1); UI.fade(0); Snd.music('morning', 2); K.put(K.P, { v: 9 }); K.sh = []; K.ms = []; K.rings = [];
            const sun = W.U.uSun.value; Q.scene('emp', t.say('end'), () => K.win(0), { a: Math.atan2(sun.z, sun.x) - .1, solo: 1, t: 3 }); UI.card('0612', '沖縄東方');
          });
        },
        step() { }
      }
    }
  };
});
