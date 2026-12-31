// 作戦 30「最後の当直」：停戦の朝、命令を聞かない無人艦が、那覇へ誘導弾を撃ち続ける。
// 自艦の横を抜けていく弾を落としながら、弾を見ると左へよける癖を使って沈める。
// 途中であきさめが戻り、夜が明ける。作戦 1 と同じ言い方で当直を渡して終わる
Story.add(30, (K, Q, t) => {
  const { W, clamp } = K, MAX = 12, Y = BsEcho(K, Q);
  const my = () => K.B.my;
  // 那覇は西。見えない所なので、弾が抜けていく先の点だけを置く
  const port = () => ({ x: K.P.x - 6400, z: K.P.z - 500, n: '那覇' });

  function echo(k) {
    const P = K.P;
    Y.spawn({
      x: P.x + 2500, z: P.z + 440, h: Math.PI, k, hp: 19800, near: 900, port: port(), first: k < 1 ? 9 : 30,
      on: {
        port(n) { if (!my().go) { my().go = 1; Q.at(4, () => { t.run('go', { n }, 1); UI.tip('本艦の側方を通過する誘導弾も「対空誘導弾」で迎撃できる'); }); } else t.run('more', { n }); },
        wave(w) { if (!w.leak && (my().ok = (my().ok || 0) + 1) < 3) t.run('clear'); },
        leak, turn(n) { if (n === 1) t.run('left'); }, open() { if (!my().op) { my().op = 1; t.run('door'); } },
        dead() { K.go(3); },
      },
    });
  }
  // 届いた数。1 発目、4 発目、8 発目で知らせる
  function leak(n) {
    if (K.B.over) return;
    if (n >= MAX) return K.fail('誘導弾 12 発が那覇に着弾');
    const i = { 1: 0, 4: 1, 8: 2 }[n]; if (i != null) t.run('leak.' + i);
    UI.alert(`那覇着弾　${n}／${MAX}`);
  }
  // 無人艦の返事と、司令部の呼びかけ
  function calls() { Q.seq([[19, () => t.run('echo', null, 1)], [47, () => t.run('echo2', null, 1)]]); }

  // 途中から加わるあきさめ。後ろから追いついて、いつもの場所に付く
  function sirius(near) {
    const A = K.A, P = K.P; A.out = 0; A.s.root.visible = true;
    K.put(A, near ? { x: P.x - 180, z: P.z + 300, h: P.h, v: 24 } : { x: P.x - 1250, z: P.z + 620, h: -.4, v: 40 });
    K.B.co = Math.max(K.B.co || 0, 2);
  }

  // 沈んだ後：艦橋で当直を渡し、朝の海へ
  function morning() {
    const B = K.B; UI.fade(1);
    K.after(1.6, () => {
      if (K.B !== B) return;
      Y.clear(); K.sh = []; K.ms = []; K.rings = []; W.skyMix('first', 'dawn', 1); UI.fade(0); Snd.music('dawn', 3);
      // 2 隻で西へ。あきさめは左の後ろを、同じ速さで付いてくる
      K.put(K.P, { h: Math.PI, v: 17 }); K.I.thr = K.I.thrS = .4; K.A.out = 0; K.A.hold = 1; K.put(K.A, { x: K.P.x + 430, z: K.P.z + 250, h: Math.PI, v: K.P.v });
      const s = W.U.uSun.value; Q.scene('crew', t.say('end'), fin, { a: Math.atan2(s.z, s.x) - .1, solo: 1, t: 3 });
      UI.card('0720', '沖縄東方');
    });
  }
  function fin() {
    const B = K.B; UI.card(null); K.A.s.root.visible = true; K.cine('sail', 1e9, { hold: 1 });
    K.after(4, () => { if (K.B === B) UI.card('完', 'FLEET IN BEING'); });
    K.after(15, () => { if (K.B === B) { UI.card(null); K.win(0); } });
  }

  return {
    sky: 'first', deck: 'old', cpMax: 2, lone: 1, an: 'よぎり', ally: 'L-JP-cls-asagiri',
    gl: { 1: ['那覇へ向かう誘導弾を迎撃し、カスケードを撃沈', '至近弾を受けると回頭する。回頭を終えた所を狙う'], 2: ['カスケードを撃沈', '「よぎり」が合流。TOT を使用できる'] },
    open(ph) {
      K.B.my = { go: ph > 1 }; W.islands([]); W.U.uAmp.value = .6; Object.assign(K.P, { x: 0, z: 0, h: 0, v: 24 }); W.skyMix('first', 'dawn', ph > 1 ? .3 : 0);
    },
    CINE: {
      ...Y.CINE,
      // 朝の海を行く 2 隻。日の出を後ろに置いて、前から見る
      sail(u, C) { const P = K.P, a = -2.86 - C.t * .012, D = innerWidth < innerHeight ? 330 : 250; K.A.v = P.v; Q.eye(P.x + Math.cos(a) * D, 13 + C.t * .3, P.z + Math.sin(a) * D, P.x + 60, innerWidth < innerHeight ? 22 : -4, P.z + 55); },
    },
    // 空は、戦っている間に少しずつ明るくなる
    tick(dt) {
      Y.step(dt); const B = K.B; if (B.ph > 2) return;
      my().sun = Math.max(my().sun || 0, B.ph === 1 ? clamp(B.t / 150, 0, 1) * .3 : .3 + clamp(B.pt / 110, 0, 1) * .5); W.skyMix('first', 'dawn', my().sun);
    },
    marks: () => Y.marks(), tag: e => Y.tag(e),
    bar: () => K.B.ph < 3 ? [Y.leaks / MAX, `　着弾 ${Y.leaks}／${MAX}`] : null,
    PH: {
      1: {
        goal: () => Y.fly ? `那覇へ向かう誘導弾を迎撃　残り ${Y.fly}` : 'カスケードを撃沈　回頭を終えた所を狙う',
        enter() {
          Q.solo(); const go = () => { echo(1); Q.at(2.2, () => Y.volley(8)); K.cine('ecoIn', 6.2); UI.card('無人ミサイル艦・全長 252 m', 'カスケード'); Snd.music('echo2', 1); calls(); };
          if (S.seen30 && UI.brisk) return go();
          const s = W.U.uSun.value; Snd.music('low', 1);
          Q.scene('old', t.say('open'), () => { S.seen30 = 1; save(); go(); }, { a: Math.atan2(s.z, s.x) - .12, solo: 1, t: 3 });
        },
        step() { if (!K.B.done && Y.e && Y.k < .6) { K.B.done = 1; K.go(2); } },
      },
      2: {
        goal: () => Y.fly ? `那覇へ向かう誘導弾を迎撃　残り ${Y.fly}` : `カスケードを撃沈　残り ${Math.ceil(Y.k * 100)} %`,
        enter(re) {
          if (re) { Q.solo(); echo(.6); Snd.music('last', 1); } else { t.run('half'); Snd.music('last', 2); }
          Q.seq([[re ? .5 : 6, () => { sirius(re); t.run('sirius', null, 1); }], [34, () => t.run('dawn')]]);
        },
        step() { if (Y.k < .2 && !my().lo) { my().lo = 1; t.run('last'); } },
      },
      3: {
        goal: () => '',
        enter() {
          const B = K.B; B.tEnd ||= B.t; Snd.music(null, 2.5); K.cine('ecoEnd', 1e9, { hold: 1, talk: 1 });
          K.after(2.6, () => { if (K.B === B) t.talk('sink', () => { if (K.B === B) K.after(2, () => K.B === B && morning()); }); });
        },
        step() { },
      },
    },
  };
});
