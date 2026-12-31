// 設計室で積める、実在の装備。数字は台帳（m/gear.json。諸元と出典）の値で、戦闘での効き目は、ここの式で諸元から出す。
// 形は gearform.js、置き方と重さの計算は yard.js、画面は yardui.js
const Arsenal = (() => {
  const { clamp } = W, pw = Math.pow, lg = Math.log10, r2 = v => +v.toFixed(2), GA = Arms.SPEC, I = {};
  // 画面の区分と、一覧の小見出し
  const CAT = [['hull', '船体'], ['top', '上部構造'], ['gun', '砲熕武器'], ['sam', '対空誘導弾'], ['ssm', '対艦誘導弾'], ['asw', '水雷武器'], ['cw', '近接防御'], ['rad', 'レーダー'], ['ew', '電子戦'], ['eng', '機関'], ['in', '艦内装備'], ['pnt', '塗装']];
  // 一覧の上に出す種類の札と、その中の小見出し。一覧の小見出しは、この順に並ぶ。どの装備の小見出しも、どれか 1 つの札に入れる（pick.test.mjs が見る）
  const TABS = {
    hull: [['船型', ['寸法', '船型（日本）', '船型（外国）']], ['構造', ['船体構造']], ['装甲', ['装甲']]],
    top: [['艦橋', ['艦橋（汎用）', '艦橋（日本の艦）', '艦橋（外国の艦）']], ['煙突', ['煙突（汎用）', '煙突（日本の艦）', '煙突（外国の艦）']], ['マスト', ['マスト']], ['格納庫', ['格納庫・甲板（汎用）', '格納庫（日本の艦）', '格納庫（外国の艦）']], ['甲板室', ['甲板室（汎用）', '甲板室（外国の艦）']]],
    gun: [['〜57', ['40〜57 mm']], ['76〜100', ['76〜100 mm']], ['114〜130', ['114〜130 mm']], ['155〜', ['155〜203 mm', '280 mm 以上']], ['試作', ['設計', '試作']]],
    sam: [['艦隊防空', ['垂直発射（艦隊防空）']], ['個艦防空', ['垂直発射（個艦防空）']], ['旋回・箱型', ['旋回式・箱型']]],
    ssm: [['亜音速', ['亜音速（射程 200 km 以下）']], ['長射程', ['亜音速（射程 400 km 以上）']], ['超音速', ['超音速']], ['垂直発射', ['垂直発射装置']], ['近距離', ['近距離']]],
    asw: [['魚雷', ['短魚雷', '長魚雷']], ['誘導弾', ['対潜誘導弾']], ['ロケット', ['対潜ロケット']], ['ソーナー', ['ソーナー（船体）', 'ソーナー（曳航・可変深度）']], ['艦載機', ['艦載機']]],
    cw: [['CIWS', ['近接防御機関砲']], ['誘導弾', ['近接防空誘導弾']], ['機関銃', ['機関銃・機関砲']], ['レーザー', ['レーザー']]],
    rad: [['対空捜索', ['対空捜索（回転式）']], ['多機能', ['固定平面（4 面）']], ['対水上', ['対水上・低空']], ['射撃指揮', ['射撃指揮・照射']], ['通信', ['通信']]],
    ew: [['電子戦', ['電子戦装置']], ['デコイ', ['デコイ']], ['対魚雷', ['対魚雷']], ['作業艇', ['作業艇']]],
    eng: [['ガスタービン', ['ガスタービン']], ['ディーゼル', ['ディーゼル']], ['そのほか', ['主機関', 'そのほか', '発電']]],
    in: [['応急・船体', ['応急・船体']], ['射撃・弾薬', ['射撃・弾薬']]]
  };
  let cat = '', sub = ''; const sec = (c, s) => { cat = c; sub = s; }, move = (s, ...k) => { for (const i of k) I[i].sub = s; };
  const add = (id, n, un, ct, m, o) => { I[id] = { n, d: '', un, ct: Math.max(1, Math.round(ct)), m: r2(m), cat, sub, kit: id, t: 'x:k-' + id, ...o }; };

  // ═════════ 砲熕武器
  // 威力 p は口径・門数・砲身長・発射速度から。自由な砲塔（yform.js）と同じ物差しで、発射速度の違いだけを足した
  const SND = c => c < 60 ? ['gl2', 'gl'] : c < 90 ? ['gl', 'gl2'] : c < 120 ? ['gh', 'gh2'] : c < 128 ? ['gun', 'gun2', 'gun3'] : c < 240 ? ['gh', 'gh2'] : ['gh2', 'gun3'];
  // 短い名、解放、重さ（t）、口径、砲身長（口径）、門数、1 門の発射速度（毎分）
  function gun(id, n, un, m, cal, L, nb, rof, o = {}) {
    const k = cal / 127, l = L / 45, r0 = 25.2 / (1.05 * pw(k, k < 1 ? 1.5 : 1.62) * pw(l, .15)), f = pw(rof / r0, .4), p = pw(k, .95) * pw(nb, .36) * pw(l, .3) * f * (o.y || 1), rl = clamp(60 / rof * .42, .13, 9.5);
    add(id, n, un, 32 * pw(k, 1.6) * pw(nb, .55) * pw(l, .4) * pw(f, .9) * (o.old ? .62 : 1), m * (m > 120 ? 1.1 : 1.38), {
      c: 'gun', p: +p.toFixed(3), cal, q: { brl: nb }, ...(cal > 390 ? { big: 40000 } : cal > 300 ? { big: 20000 } : {}),
      g: { n, d: '', rl: r2(rl), k: r2(clamp(.62 + .62 * pw(k, .95), .42, 3)), s: SND(cal), cs: cal > 300 ? 1.5 : r2(clamp(.08 + k * k * .4, .07, 1.5)), sm: Math.round(clamp(3 + k * 9.6, 3, 34)), ab: o.ab ?? (rof < 40 ? 0 : cal < 50 ? .13 : r2(clamp(.18 * pw(rof / 120, .5) * pw(76 / cal, .3), .05, .2))), v: undefined }, ...o.x
    });
  }
  sec('gun', '40〜57 mm'); gun('bofors40-l70', '40 mm 機関砲', 0, 3.3, 40, 70, 1, 300); gun('mk110-57', '57 mm 砲 Mk 110', 0, 14, 57, 70, 1, 220); gun('ak725', '57 mm 連装砲 AK-725', 2, 14.5, 57, 75, 2, 200, { y: .82, old: 1 });
  sec('gun', '76〜100 mm'); gun('oto76-compact', '76 mm 速射砲', 0, 7.5, 76, 62, 1, 85); gun('oto76-sr', '76 mm 砲 SR', 0, 7.5, 76, 62, 1, 120); gun('kwia-76', '76 mm 砲 K-76L', 2, 8, 76, 62, 1, 100); gun('ak176m', '76 mm 砲 AK-176M', 2, 10.5, 76, 59, 1, 120); gun('hpj26-76', '76 mm 砲 H/PJ-26', 3, 11, 76, 59, 1, 120);
  gun('fr100-m68', '100 mm 砲 68 年型', 2, 22, 100, 55, 1, 78); gun('hpj87-100', '100 mm 砲 H/PJ-87', 4, 19, 100, 55, 1, 90); gun('ak100', '100 mm 砲 AK-100', 2, 35.7, 100, 59, 1, 60); gun('a190-100', '100 mm 砲 A-190', 4, 15, 100, 59, 1, 80); gun('type98-100', '10 cm 連装高角砲', 3, 34.5, 100, 65, 2, 18, { old: 1 });
  sec('gun', '114〜130 mm'); gun('mk8-45in', '4.5 インチ砲 Mk 8', 2, 27.2, 114, 55, 1, 25); gun('mk45-2', '5 インチ砲 Mk 45 Mod 2', 0, 21.7, 127, 54, 1, 20); gun('mk45-4', '5 インチ砲 Mk 45 Mod 4', 0, 24.7, 127, 62, 1, 20); gun('type73-5in', '73 式 5 インチ砲', 0, 67, 127, 54, 1, 34); gun('oto127-54', '127 mm 速射砲', 4, 37.5, 127, 54, 1, 40); gun('oto127-64', '127 mm 砲 127/64', 5, 33, 127, 64, 1, 32);
  gun('mk38-5in38', '5 インチ連装砲 Mk 38', 2, 43.4, 127, 38, 2, 20, { old: 1 }); gun('type89-127', '12.7 cm 連装高角砲', 2, 20.3, 127, 40, 2, 11, { old: 1 }); gun('a192-130', '130 mm 砲 A-192M', 7, 24, 130, 54, 1, 30); gun('hpj45-130', '130 mm 砲 H/PJ-45', 6, 45, 130, 70, 1, 36); gun('ak130', '130 mm 連装砲 AK-130', 9, 98, 130, 70, 2, 45);
  sec('gun', '155〜203 mm'); gun('ags-155', '155 mm 先進砲 AGS', 18, 94, 155, 62, 1, 12, { y: 1.35 }); gun('type3-155', '15.5 cm 三連装砲', 10, 180, 155, 60, 3, 6, { old: 1 }); gun('mk71-8in', '8 インチ砲 Mk 71', 9, 78.4, 203, 55, 1, 12); gun('type3-203', '20.3 cm 連装砲', 11, 175, 203, 50, 2, 4, { old: 1 });
  sec('gun', '280 mm 以上'); gun('skc34-380', '38 cm 連装砲', 18, 1052, 380, 52, 2, 3, { old: 1 }); gun('mk7-16in50', '16 インチ三連装砲', 20, 1735, 406, 50, 3, 2, { old: 1 }); gun('type94-46cm', '46 cm 三連装砲', 22, 2774, 460, 45, 3, 1.8, { old: 1 });
  // 弾がすぐ届くので、狙いをずらさずに当たる
  sec('gun', '試作'); add('emrg-32mj', '電磁砲 EMRG', 12, 280, 190, { c: 'gun', p: 2.2, cal: 127, q: { brl: 1 }, pw: 17, rail: 1, g: { n: '電磁砲 EMRG', d: '', rl: 1.9, k: 1.5, s: ['gh', 'gh2'], cs: 9, sm: 4 } });

  // ═════════ 対空誘導弾
  // 飛び方：熱い発射、加速器付き、小型、ガスで打ち上げてから点火、旋回発射機
  const F = { sm: { p: 'sm', bt: 0, s: 'vls' }, smb: { p: 'sm', b: 'smb', dp: 'smd', bt: .95, s: 'vls' }, es: { p: 'essm', bt: 0, s: 'essm', ac: 1.35 }, esc: { p: 'essm', bt: 0, s: 'essm', ac: 1.3, cold: .4 }, hq: { p: 'hq', bt: 0, s: 'vls', cold: .55 }, box: { p: 'essm', bt: 0, s: 'essm', box: 1 }, arm: { p: 'sm', bt: 0, s: 'vls', box: 1 }, rim: { p: 'rim', bt: 0, s: 'essm', box: 1, ac: 1.7 } };
  // 短い名、解放、費用、重さ、弾数、射程（km）、速力（マッハ）、飛び方。r 旋回発射機（射界がある）、mod 並べて増やせる（1 組のセル数）
  function sam(id, n, un, ct, m, num, km, mach, f, o = {}) {
    const S = { v: n, n, d: '', ...F[f], ...o.s, rg: Math.round(1200 + 650 * lg(km)), mv: Math.round(clamp(400 * pw(mach / 3.5, .45), 270, 470)), cdk: o.cdk || 1, snx: o.snx || 0 };
    add(id, n, un, ct, m * (o.r ? 1.3 : 1.55), { c: 'msl', km, sam: S, ...(o.r ? { r: 1, ml: num } : { cell: o.mod || num, ml: num - (o.mod || num) > 0 ? r2(num - (o.mod || num) * .62) : 0, ...(o.mod ? { mod: o.mod } : {}) }), ...o.x });
  }
  sec('sam', '垂直発射（艦隊防空）'); sam('mk41-sm2', 'Mk 41 SM-2', 0, 30, 19.2, 8, 170, 3.5, 'sm', { mod: 8 }); sam('mk41-essm', 'Mk 41 ESSM', 4, 44, 21.2, 32, 50, 4, 'es', { mod: 8 }); sam('mk48-rim7', 'Mk 48 シースパロー', 0, 24, 16, 16, 18, 2.5, 'es', { s: { ac: 1.05 } }); sam('mk41-type23', 'Mk 41 23 式', 8, 46, 22, 8, 100, 3, 'es', { mod: 8, s: { ac: 1.5, cold: .4 } }); sam('mk41-sm6', 'Mk 41 SM-6', 14, 62, 27, 8, 370, 3.5, 'smb', { mod: 8, s: { ac: 1.45 } }); sam('mk41-sm3', 'Mk 41 SM-3', 18, 84, 27, 8, 1200, 13.2, 'smb', { mod: 8, s: { ac: 1.3 }, cdk: 1.5, snx: 2 });
  sam('mk57-essm', 'Mk 57 ESSM', 15, 30, 19.7, 16, 50, 4, 'es', { mod: 4, x: { side: 1 } }); sam('kvls-ksaam', 'K-VLS 海弓', 6, 36, 16, 32, 20, 2, 'es', { mod: 8, s: { ac: 1.6 } }); sam('sylver-aster15', 'A43 アスター 15', 5, 30, 10, 8, 30, 3, 'es', { mod: 8, s: { ac: 1.55 } }); sam('sylver-aster30', 'A50 アスター 30', 9, 42, 12, 8, 120, 4.5, 'smb', { mod: 8, s: { ac: 1.3 } }); sam('camm-32', 'シーセプター 32 発', 8, 62, 9, 32, 25, 3, 'esc'); sam('barak8-8cell', 'バラク 8', 8, 34, 7, 8, 100, 2, 'es', { mod: 8 });
  sam('hhq16-vls', '海紅旗-16 32 セル', 6, 84, 100, 32, 40, 3, 'sm', { s: { ac: 1.1 } }); sam('hhq9-rotary', '海紅旗-9 36 発', 8, 122, 130, 36, 200, 4.2, 'hq'); sam('hhq9b-vls', '海紅旗-9B 32 セル', 11, 126, 150, 32, 260, 4.2, 'hq', { x: { mod: 32 } }); sam('kinzhal-rotary', 'キンジャール', 6, 22, 10, 8, 12, 2.3, 'esc', { mod: 8, s: { ac: 1.4 } }); sam('redut-4cell', 'リドゥート', 9, 22, 9, 4, 120, 3, 'hq', { mod: 4, s: { p: 'essm', ac: 1.35 } }); sam('s300f-rotary', 'S-300F フォールト', 10, 34, 28, 8, 90, 4.4, 'hq', { mod: 8 });
  move('垂直発射（個艦防空）', 'mk41-essm', 'mk48-rim7', 'mk57-essm', 'kvls-ksaam', 'sylver-aster15', 'camm-32', 'kinzhal-rotary');
  sec('sam', '旋回式・箱型'); sam('mk29-rim7', 'Mk 29 シースパロー', 0, 13, 6.5, 8, 18, 2.5, 'box', { r: 1 }); sam('mk13-sm1', 'Mk 13 SM-1', 0, 34, 60, 40, 46, 3.5, 'arm', { r: 1, cdk: .6, snx: 3, x: { ml: 25 } }); sam('mk26-sm2', 'Mk 26 SM-2', 4, 48, 95, 44, 74, 3.5, 'arm', { r: 1, cdk: .55, snx: 4, x: { ml: 32 } }); sam('shtil1-arm', 'シチーリ-1', 6, 34, 50, 24, 32, 3, 'arm', { r: 1, cdk: .6, snx: 3 }); sam('seadart-gws30', 'シーダート', 4, 34, 50, 22, 74, 2.5, 'arm', { r: 1, cdk: .7, snx: 3 });
  sam('hhq7-oct', '海紅旗-7', 2, 13, 7, 8, 15, 2.3, 'box', { r: 1, s: { p: 'rim' } }); sam('osa-ma', 'オサ-MA', 1, 15, 9.4, 20, 15, 2.4, 'box', { r: 1, cdk: .8, snx: 2 }); sam('tc2n-box', '海剣二型', 3, 17, 5, 8, 30, 2.4, 'box', { s: { ac: 1.2 }, x: { cell: 0, ml: 8 } }); sam('seawolf-6', 'シーウルフ', 3, 15, 3.5, 12, 6.5, 3, 'box', { r: 1, s: { p: 'rim', ac: 1.7 } }); sam('rim72c', 'シー・チャパラル', 0, 7, 4, 8, 8, 1.5, 'rim', { r: 1, snx: 2 });

  // ═════════ 対艦誘導弾
  // 短い名、解放、費用、重さ、発数、射程（km）、速力（マッハ）、弾頭（kg）、飛び方。大きい弾（弾頭 280 kg 以上か超音速）は、一度に 3 発まで
  function ssm(id, n, un, ct, m, num, km, mach, head, s, o = {}) {
    add(id, n, un, ct, m * 1.3, { c: 'ssm', km, tube: num, ...(o.w2 ? { w2: o.w2 } : {}), ...(o.cell ? { cell0: o.cell, mod: o.mod } : {}), s: { n, d: '', p: 'ssm', from: 'can', m: 4, v: Math.round(mach < 1.05 ? 312 * mach : Math.min(560, 268 + (mach - 1) * 170)), rg: r2(1 + .2 * lg(km / 140)), k: r2(pw(head / 221, .3)), ...s }, ...o.x });
  }
  sec('ssm', '亜音速（射程 200 km 以下）'); ssm('type90-ssm', '90 式対艦誘導弾', 0, 15, 5.9, 4, 170, .94, 260, { arc: .5 }); ssm('type17-ssm', '17 式対艦誘導弾', 4, 25, 6.1, 4, 400, .94, 260, { arc: .95 }); ssm('type12-er', '12 式能力向上型', 16, 46, 8, 4, 1000, .9, 300, { p: 'nsm', arc: .8, lo: 1 }); ssm('harpoon-mk141', 'ハープーン', 0, 15, 5.9, 4, 140, .85, 221, { pop: 1 }); ssm('nsm-quad', 'NSM', 5, 29, 4, 4, 200, .93, 120, { p: 'nsm', wv: 1, lo: 1 }); ssm('hf2-quad', '雄風二型', 0, 11, 5.9, 4, 160, .85, 180, { arc: .25 }); ssm('haeseong-quad', '海星', 3, 17, 6.3, 4, 180, .95, 250, { wv: 1 }); ssm('exocet-mm40b3', 'エグゾセ', 3, 19, 6.2, 4, 200, .93, 165, { lo: 1 }); ssm('rbs15-mk3', 'RBS 15', 3, 11, 4.5, 2, 200, .9, 200, { arc: .8, wv: 1 }); ssm('teseo-mk2a', 'テセオ', 2, 9, 4, 2, 180, .91, 210, { pop: 1 }); ssm('gabriel5-quad', 'ガブリエル V', 8, 27, 9, 4, 400, .85, 240, { wv: 1, lo: 1 });
  ssm('yj8-twin', '鷹撃-8', 0, 6, 3.2, 2, 42, .9, 165, {}); ssm('yj83-quad', '鷹撃-83', 4, 16, 6.4, 4, 180, .9, 190, { wv: 1 }); ssm('yj62-quad', '鷹撃-62', 5, 21, 11, 4, 400, .75, 210, { p: 'tl', arc: .95 }); ssm('kh35-quad', 'ウラン', 2, 14, 5.5, 4, 130, .82, 145, { lo: 1 }); ssm('p15m-box', 'テルミート', 0, 6, 5, 1, 80, .95, 513, { p: 'yj' }); ssm('p120-triple', 'マラヒート', 4, 24, 18, 3, 120, .95, 500, { p: 'yj' }); ssm('tomahawk-abl', 'トマホーク 装甲箱', 5, 27, 25, 4, 460, .74, 450, { p: 'tl', arc: .85 });
  move('亜音速（射程 400 km 以上）', 'type17-ssm', 'type12-er', 'gabriel5-quad', 'yj62-quad', 'tomahawk-abl');
  sec('ssm', '超音速'); ssm('hf3-quad', '雄風三型', 3, 28, 12, 4, 150, 2.5, 225, { p: 'ram4', rj: 1 }); ssm('p270-quad', 'モスキート', 9, 40, 34, 4, 120, 2.2, 300, { p: 'ram4', rj: 1, fw: 1 }, { w2: 1.35 }); ssm('yj12a-quad', '鷹撃-12A', 13, 48, 22, 4, 500, 3, 250, { p: 'ram4', rj: 1 }, { w2: 1.35 }); ssm('p1000-twin', 'ヴルカーン', 15, 46, 28, 2, 700, 2.5, 500, { p: 'vul', rj: 1, fw: 1, ld: 1 }, { w2: 1.8 });
  sec('ssm', '垂直発射装置'); const V = (n, m = n) => ({ cell: n, mod: m }); ssm('mk41-tomahawk', 'Mk 41 トマホーク', 6, 38, 27.8, 8, 1600, .74, 310, { p: 'tl', from: 'vls', arc: .85 }, V(8)); ssm('3s14-kalibr', '3S14 カリブル', 10, 66, 48, 8, 220, .8, 200, { p: 'yj', from: 'vls', tb: 560 }, V(8)); ssm('yj18a-vls', '鷹撃-18A 32 セル', 12, 170, 135, 16, 540, .8, 300, { p: 'yj', from: 'vls', tb: 540, arc: .4 }, V(32)); ssm('3s14-oniks', '3S14 オーニクス', 13, 92, 55, 8, 600, 2, 300, { p: 'ram4', from: 'vls', rj: 1 }, { ...V(8), w2: 1.35 }); ssm('brahmos-8cell', 'ブラモス', 13, 104, 55, 8, 450, 3, 200, { p: 'ram4', from: 'vls', rj: 1 }, { ...V(8), w2: 1.3 });
  ssm('p700-cell', 'グラニート', 17, 26, 13, 1, 550, 1.6, 750, { p: 'vul', from: 'vls', rj: 1, v: 460 }, { ...V(1), w2: 1.7 }); ssm('3s14-zircon', '3S14 ツィルコン', 24, 210, 55, 8, 1000, 9, 300, { p: 'ram4', from: 'vls', rj: 1, v: 640, nd: 1 }, { ...V(8), w2: 1.6 }); ssm('yj21-vls', '鷹撃-21', 22, 240, 220, 4, 1500, 9, 500, { p: 'esm', from: 'vls', bal: 1, v: 640 }, { cell: 48, mod: 0, w2: 2.2 });

  // ═════════ 近接防御
  // 機関砲の落とす速さ：ファランクスを 1 とし、発射速度・口径と、射撃指揮の新しさ（a）から
  const cwp = (rof, cal, a) => r2(pw(rof / 4500, .3) * pw(cal / 20, .55) * a), cw = (id, n, un, ct, m, o) => add(id, n, un, ct, m, { c: 'cw', r: 1, ...o });
  sec('cw', '近接防御機関砲'); cw('phalanx-b1b', 'ファランクス', 0, 13, 6.2, { gun: 1 }); cw('goalkeeper', 'ゴールキーパー', 5, 20, 9.9, { gun: cwp(4200, 30, 1.08) }); cw('ciws2-kr', 'CIWS-II', 12, 28, 10, { gun: cwp(4200, 30, 1.22) }); cw('type730', '730 型', 5, 18, 9.5, { gun: cwp(5800, 30, .92) }); cw('type1130', '1130 型', 8, 27, 12, { gun: cwp(11000, 30, 1) }); cw('ak630m', 'AK-630M', 0, 9, 3.8, { gun: cwp(5000, 30, .68) }); cw('ak306', 'AK-306', 0, 4, 1.1, { gun: cwp(1000, 30, .56) }); cw('ak230', 'AK-230', 0, 4, 2, { gun: cwp(2000, 30, .52) }); cw('millennium-35', '35 mm 機関砲', 9, 30, 3.3, { gun: cwp(1000, 35, 1.68), ax: 'mg', pw2: 2.4 }); cw('dardo-40', 'ダルド', 3, 15, 7.3, { gun: cwp(600, 40, 1.24) }); cw('bofors40-quad', '40 mm 四連装機関砲', 0, 5, 11, { gun: cwp(560, 40, .5), ax: 'mg', pw2: 2.2 });
  sec('cw', '近接防空誘導弾'); cw('searam', 'SeaRAM', 0, 21, 7, { ram: 1 }); cw('ram-mk49', 'RAM 21 連装', 6, 30, 7.3, { ram: 1.7 }); cw('hhq10-24', '海紅旗-10', 7, 31, 7, { ram: 1.85 }); cw('seaoryx-24', '海剣羚', 8, 30, 7, { ram: 1.8 }); cw('mistral-mount', 'ミストラル', 0, 6, .4, { ram: .42 }); cw('kashtan', 'カシュタン', 10, 36, 15.5, { gun: cwp(9000, 30, .92), ram: .8 }); cw('pantsir-m', 'パーンツィリ-M', 16, 46, 16, { gun: cwp(10000, 30, .98), ram: 1.2 });
  sec('cw', '機関銃・機関砲'); cw('mk38-25', '25 mm 機関砲 Mk 38', 0, 5, 1.04, { ax: 'mg', pw2: 1 }); cw('mk46-30', '30 mm 機関砲 Mk 46', 1, 9, 2.5, { ax: 'mg', pw2: 1.9 }); cw('hpj17-30', '30 mm 機関砲 H/PJ-17', 0, 6, 1.5, { ax: 'mg', pw2: 1.5 }); cw('jm61-20', '20 mm 機関砲 JM61', 0, 4, .5, { ax: 'mg', pw2: .9 }); cw('rws127-jp', '12.7 mm 遠隔操作機銃', 0, 3, .3, { ax: 'mg', pw2: .6 }); cw('m2-127', '12.7 mm 機関銃 M2', 0, 1, .1, { ax: 'mg', pw2: .42 });
  sec('cw', 'レーザー'); cw('laws-30kw', 'LaWS 30 kW', 10, 58, 10, { las: .5, pw: 4 }); cw('helios-60kw', 'HELIOS 60 kW', 16, 120, 18, { las: .85, pw: 7 }); cw('odin', 'ODIN', 12, 26, 4, { ecm: .05, pw: 1.5, r: 0 });

  // ═════════ 水雷武器。tp 短魚雷の本数、tk 短魚雷の威力、asr 対潜誘導弾（rg 届く距離、cd 撃つ間隔、k 威力）
  const tt = (id, n, un, ct, m, k, o) => add(id, n, un, ct, m * 1.5, { c: 'cw', tp: 3, tk: k, side: 1, ...o }), asr = (id, n, un, ct, m, num, rg, cd, k, o) => add(id, n, un, ct, m * 1.4, { c: 'msl', asr: { rg, cd, k }, ...(o && o.r ? { r: 1, ml: num } : { cell: o?.mod || num, mod: o?.mod }), ...o?.x });
  sec('asw', '短魚雷'); tt('mk32-mk46', '短魚雷 Mk 46', 0, 6, 1.7, 1); tt('mk32-mk54', '短魚雷 Mk 54', 4, 9, 1.8, 1.08); tt('hos303-type97', '97 式短魚雷', 2, 10, 2.2, 1.18); tt('hos303-type12', '12 式短魚雷', 8, 15, 2.2, 1.34); tt('k745-triple', '青鮫', 3, 8, 1.9, 1.1); tt('yu7-triple', '魚-7', 1, 6, 1.7, 1); tt('b515-mu90', 'MU90', 6, 12, 1.9, 1.24); tt('paket-nk', 'パケット-NK', 9, 18, 4, 1.2, { tp: 4, tow: 1 });
  sec('asw', '対潜誘導弾'); asr('mk112-asroc', 'アスロック Mk 112', 0, 14, 22, 8, 3400, 6, 1.05, { r: 1 }); asr('mk41-vla', 'Mk 41 VLA', 1, 24, 18.6, 8, 3600, 5.6, 1.1, { mod: 8 }); asr('mk41-07vla', 'Mk 41 07 式', 7, 34, 25.3, 8, 4100, 4.7, 1.4, { mod: 8 }); asr('kvls-redshark', 'K-VLS 紅鮫', 6, 28, 21, 8, 3700, 5.4, 1.2, { mod: 8 }); asr('akj16-yu8', '魚-8', 6, 27, 25, 8, 3800, 5.4, 1.15, { mod: 8 }); asr('rastrub-quad', 'ラストルブ', 7, 32, 32, 4, 4400, 6.2, 1.5, { x: { cell: 0, ml: 4 } }); asr('3s14-otvet', '3S14 オトヴェト', 11, 46, 41, 8, 4100, 5, 1.3, { mod: 8 });
  // 積んでいない艦の対潜誘導弾（どの艦も撃てる分）は、rg 3400、cd 6.5、k 1
  // 円形に落とす対潜ロケット：向かって来る魚雷も壊す。rn 1 回の発数、rk 1 発の威力
  sec('asw', '対潜ロケット'); add('type87-rl', '87 型 6 連装', 0, 5, 2, { c: 'cw', ax: 'rbu', r: 1, rn: 6, rk: 1 }); add('rbu1000', 'RBU-1000', 2, 9, 4.1, { c: 'cw', ax: 'rbu', r: 1, rn: 6, rk: 1.7 }); add('rbu6000', 'RBU-6000', 2, 15, 6, { c: 'cw', ax: 'rbu', r: 1, rn: 12, rk: 1 }); add('rbu12000', 'RBU-12000', 10, 34, 18, { c: 'cw', ax: 'rbu', r: 1, rn: 10, rk: 1.8 });
  sec('asw', '長魚雷'); add('type93-lance', '61 cm 4 連装発射管', 6, 30, 42, { c: 'cw', ax: 'ht', r: 1, hn: 4, hk: 1.45 });

  // ═════════ レーダー。rad 一度に撃てる対空弾と、次を撃つまでの早さ、lowr 近接防御が早く撃ち始める、ill 一度に誘導できる数、fcs 主砲の散らばり
  const rd = (id, n, un, ct, m, rad, pwr, o) => add(id, n, un, ct, m * 1.4, { c: 'ele', rad, pw: pwr, ...o }), fx4 = (id, n, un, ct, m, rad, pwr) => add(id, n, un, ct, m + 24, { c: 'b', cat: 'rad', kd: 'x', rad, pw: pwr, four: 1 });
  sec('rad', '対空捜索（回転式）'); rd('type517', '517 型', 0, 13, 3, .4, .3); rd('sps49', 'SPS-49', 0, 22, 7.75, .52, .4); rd('ops24', 'OPS-24', 0, 27, 5, .6, .4); rd('sps52c', 'SPS-52C', 0, 25, 4, .58, .5); rd('fregat-ma', 'フレガート-MA', 3, 30, 6, .66, .5); rd('sea-giraffe-amb', 'シー・ジラフ AMB', 4, 28, 1.2, .6, .2, { lowr: 1 }); rd('type382', '382 型', 4, 34, 5, .7, .5); rd('smart-s-mk2', 'SMART-S Mk 2', 5, 38, 2.5, .76, .4); rd('sps550k', 'SPS-550K', 7, 40, 3.5, .8, .5); rd('sps48e', 'SPS-48E', 4, 44, 2.0, .84, .6); rd('mr800', 'MR-800 ヴォスホート', 9, 52, 43.5, .92, 1); rd('smart-l', 'SMART-L', 10, 56, 7.8, .98, .8); rd('sampson', 'サンプソン', 14, 190, 7, 2.6, 1.6, { c: 'b', kd: 'x' });
  // 1 組で 4 面。塔の上に組んで載せる
  sec('rad', '固定平面（4 面）'); fx4('opy2', 'OPY-2', 6, 100, 12, 2.1, 1.4); fx4('apar', 'APAR', 8, 135, 14, 2.4, 1.4); fx4('fcs3', 'FCS-3', 5, 130, 20, 2.5, 1.8); fx4('spy3', 'SPY-3', 14, 190, 10, 2.8, 2); fx4('type346a', '346A 型', 8, 215, 38, 2.9, 2.8); fx4('spy1d', 'SPY-1D', 9, 250, 23.6, 3.3, 3.2); fx4('type346b', '346B 型', 14, 285, 50, 3.4, 3.4); fx4('spy6-v1', 'SPY-6(V)1', 18, 400, 34, 3.9, 4.4); fx4('spy7-v1', 'SPY-7(V)1', 20, 430, 34, 4.1, 4.2);
  sec('rad', '対水上・低空'); rd('ops28', 'OPS-28', 0, 9, .6, .08, .1, { lowr: 1 }); rd('type364', '364 型', 3, 16, 2.5, .16, .2, { lowr: 1 }); rd('spq9b', 'SPQ-9B', 4, 25, .9, .12, .3, { lowr: 1, fcs: .5 }); rd('type366', '366 型', 6, 26, 3.5, .1, .3, { ssx: 1 });
  sec('rad', '射撃指揮・照射'); rd('fcs2', 'FCS-2', 0, 16, 2.4, 0, .3, { fcs: 1, ill: 1 }); rd('type344', '344 型', 2, 17, 1.8, 0, .3, { fcs: 1.1 }); rd('ceros200', 'CEROS 200', 5, 22, .75, 0, .2, { fcs: 1.3 }); rd('mr184', 'MR-184', 7, 24, 6, 0, .4, { fcs: 1.5 }); rd('spg62', 'SPG-62', 2, 22, 2, 0, .3, { ill: 1.4 }); rd('spg51d', 'SPG-51', 0, 18, 6, 0, .4, { ill: 1.1 }); rd('stir-24', 'STIR 2.4', 3, 24, 2.2, 0, .3, { ill: 1.2, fcs: .7 }); rd('mr90', 'MR-90', 3, 15, 4, 0, .3, { ill: .8 });

  // ═════════ 電子戦。ecm 誘導弾が目標を失う割合（1 基あたり）、chn 囮の数、tow 魚雷をそらす
  const ew = (id, n, un, ct, m, ecm, pwr) => add(id, n, un, ct, m * .5, { c: 'ele', ecm, pw: pwr, side: 1, ewp: 1 });
  sec('ew', '電子戦装置'); ew('nolq2', 'NOLQ-2', 2, 13, 6, .06, .4); ew('nolq3', 'NOLQ-3', 1, 12, 5, .055, .4); ew('slq32v3', 'SLQ-32(V)3', 3, 15, 6, .07, .5); ew('slq200k', 'SLQ-200K', 3, 13, 5, .06, .4); ew('nrj6a', 'NRJ-6A', 3, 13, 5, .06, .4); ew('tk25', 'TK-25', 2, 11, 4, .05, .4); ew('slq32v7', 'SLQ-32(V)7', 17, 52, 20, .14, 1.6);
  const dc = (id, n, un, ct, m, o) => add(id, n, un, ct, m, { c: 'cw', side: 1, ...o });
  sec('ew', 'デコイ'); dc('mk36-srboc', 'Mk 36 SRBOC', 0, 4, .9, { chn: 1 }); dc('type726', '726 型', 1, 7, 1.8, { chn: 1.5 }); dc('mass', 'MASS', 3, 9, .9, { chn: 1.5, ecm: .015 }); dc('pk2-zif121', 'PK-2', 1, 6, 4.4, { chn: 1.25 }); dc('mk59-dlf3b', 'Mk 59', 5, 9, .8, { chn: .5, ecm: .035 }); dc('mk53-nulka', 'ヌルカ', 7, 18, 1.1, { chn: .75, ecm: .055 });
  sec('ew', '対魚雷'); dc('slq25', 'SLQ-25 ニクシー', 0, 14, 2.5, { side: 0, tow: 1, aft: 1 }); dc('tcm-jp', '対魚雷防御装置', 8, 26, 3, { tow: 1.6 });

  // ═════════ 機関：1 基の出力（MW）、費用、減速機と軸を含む重さ（t）、煙突の要り方、発電の上乗せ（MW）、選べる基数
  const ENG = {}, en = (id, n, un, mw, ct, m, o = {}) => { ENG[id] = { n, un, mw, ct, m, ex: 1, gen: 0, max: 4, cat: 'eng', sub, kit: id, ...o }; };
  sec('eng', 'ガスタービン'); en('lm500', 'LM500', 0, 4.57, 5, 14); en('dt59', 'DT59', 2, 16.7, 11, 52); en('spey-sm1c', 'スペイ SM1C', 0, 19.5, 13, 56); en('olympus-tm3b', 'オリンパス TM3B', 0, 21, 13, 64); en('lm2500', 'LM2500', 0, 25.1, 18, 60); en('qc280', 'QC-280', 5, 28, 20, 72); en('lm2500plus-g4', 'LM2500+G4', 8, 35.3, 27, 66); en('mt30', 'MT30', 9, 36, 28, 78);
  sec('eng', 'ディーゼル'); en('mtu-20v4000', 'MTU 20V4000', 0, 4.3, 4, 20, { ex: .5 }); en('kolomna-16d49', '16D49', 0, 4.35, 3.4, 34, { ex: .5 }); en('pielstick-16pa6', '16PA6 STC', 0, 5.15, 4.4, 58, { ex: .5 });
  sec('eng', 'そのほか'); en('steam-956', '蒸気タービン', 3, 74, 46, 900, { ex: .9, max: 1 }); en('iep-ddg1000', '統合電気推進', 11, 78, 150, 500, { ex: .85, gen: 34, max: 1 }); en('a4w-reactor', '原子炉 A4W', 24, 190, 620, 4800, { ex: 0, gen: 60, max: 1 });

  // ═════════ 艦内装備：Gear.OPT へ足す。[名前, 説明, 解放, 費用, 重さ（t）, 電力, 効き目, 組, 実数で持つ印]
  // 組が同じ物は、1 つだけ選べる
  const OPT = {}, opt = (id, n, un, ct, m, pwr, fx, grp) => { OPT[id] = [n, '', un, ct, m, pwr, fx, grp, { cat: 'in', sub, kit: id, abs: 1 }]; };
  sec('in', 'ソーナー（船体）'); const sn = (id, n, un, ct, m, son, png) => opt(id, n, un, ct, m, .2, { son, png }, 'sn'); sn('sqs56', 'SQS-56', 0, 6, 5, .1, .05); sn('mgk335', 'MGK-335', 1, 9, 30, .15, .1); sn('spherion-b', 'スフェリオン B', 3, 13, 12, .25, .2); sn('sqs53c', 'SQS-53C', 4, 24, 40, .4, .4); sn('oqs102', 'OQS-102', 4, 24, 40, .4, .35); sn('oqq24', 'OQQ-24', 9, 36, 45, .55, .45);
  sec('in', 'ソーナー（曳航・可変深度）'); const sv = (id, n, un, ct, m, son, png) => opt(id, n, un, ct, m, .3, { son, png, vds: 1 }, 'sv'); sv('atas-v3', 'ATAS(V)3', 5, 24, 16, .35, .15); sv('oqq25', 'OQQ-25', 8, 30, 20, .45, .3); sv('polinom', 'ポリノム', 9, 40, 800, .6, .4);
  // 艦載機：hv 速さ、hw 短魚雷の数、hr 吊り下げソーナーの届く範囲、hk 威力
  sec('in', '艦載機'); const hl = (id, n, un, ct, m, hv, hw, hr, hk) => opt(id, n, un, ct, m, 0, { hel1: { id, n, hv, hw, hr, hk } }, 'hl'); hl('sh60j', 'SH-60J', 0, 12, 14, 1.02, 2, 1000, 1); hl('sh60k', 'SH-60K', 4, 20, 15, .95, 2, 1150, 1.1); hl('sh60l', 'SH-60L', 12, 28, 15, .95, 2, 1300, 1.2); hl('mh60r', 'MH-60R', 5, 24, 15, 1, 2, 1220, 1.12); hl('aw159', 'AW159', 4, 18, 9, 1.08, 2, 980, 1.05); hl('ka27', 'Ka-27', 1, 13, 16, 1, 1, 1050, 1.15); hl('z9c', '直-9C', 0, 8, 6, 1.13, 1, 850, .95); hl('z20f', '直-20F', 9, 20, 14, 1.1, 2, 1150, 1.08); hl('mq8c', 'MQ-8C', 6, 9, 4, .92, 0, 900, 0);

  // ═════════ 台帳に無い装備：前の版の鍵のまま使う。[区分, 小見出し, 名前]
  const KEEP = { g155m: ['gun', '試作', '155 mm りゅう弾砲塔'], g280: ['gun', '試作', '28 cm 連装砲'], g510: ['gun', '試作', '51 cm 連装砲'], hell: ['ssm', '近距離', '対水上誘導弾 24 発'], mlrs: ['ssm', '近距離', '122 mm 多連装ロケット'], dron: ['ssm', '近距離', '自爆型無人機 6 機'], usv: ['ssm', '近距離', '自爆型無人艇 2 隻'], hpm: ['cw', 'レーザー', '高出力マイクロ波'], sat: ['rad', '通信', '衛星通信装置'], boat: ['ew', '作業艇', '複合型作業艇'], gen: ['eng', '発電', '発電機 5 MW'] };
  // 前の版の鍵 → 同じ装備。前の版の設計と設計コードは、この対応で読む
  const OLD = { vls8: 'mk41-sm2', vls16: 'mk41-sm2*2', vls32: 'mk41-sm2*4', vls64: 'mk41-sm2*8', es8: 'mk41-essm', sm6: 'mk41-sm6*2', tlv: 'mk41-tomahawk*2', brh: 'brahmos-8cell', g40: 'bofors40-l70', g57: 'mk110-57', g76: 'oto76-sr', g100: 'ak100', g127: 'mk45-4', g127o: 'oto127-54', g130: 'hpj45-130', g130t: 'ak130', g155: 'ags-155', g203: 'mk71-8in', rail: 'emrg-32mj', mk29: 'mk29-rim7', mk13: 'mk13-sm1', mk26: 'mk26-sm2', t90: 'type90-ssm', harp: 'harpoon-mk141', hf2: 'hf2-quad', hf3: 'hf3-quad', nsm: 'nsm-quad', yj83: 'yj83-quad', yj62: 'yj62-quad', kh35: 'kh35-quad', abl: 'tomahawk-abl', p270: 'p270-quad', phal: 'phalanx-b1b', goal: 'goalkeeper', sram: 'searam', ram: 'ram-mk49', hh10: 'hhq10-24', t730: 'type730', t1130: 'type1130', a630: 'ak630m', kash: 'kashtan', mil: 'millennium-35', m38: 'mk38-25', m46: 'mk46-30', las2: 'laws-30kw', tt: 'mk32-mk46', rbu: 'rbu6000', dec: 'mk36-srboc', s49: 'sps49', s48: 'sps48e', t382: 'type382', s517: 'type517', spq9: 'spq9b', dir: 'type344' };

  // ═════════ 上部構造の既製品。実在の艦から切り出した物（yard.js の BLK）に足す。寸法は決まっていて、選んで置くだけ
  const TOP = [['甲板室（汎用）', [['@house/10/8/2.8/8/6/0', '甲板室 10 × 8 m'], ['@house/16/10/2.8/10/6/1', '甲板室 16 × 10 m'], ['@house/24/12/2.8/12/8/1', '甲板室 24 × 12 m'], ['@house/36/13/2.8/12/8/1', '甲板室 36 × 13 m'], ['@house/48/16/3/14/8/1', '甲板室 48 × 16 m']]], ['艦橋（汎用）', [['@brg/3/7/0/1', '艦橋 3 層'], ['@brg/5/10/0/1', '艦橋 5 層'], ['@brg/6/13/0/2', '艦橋 6 層 固定平面レーダー', 5], ['@brg/12/12/1/1', '塔型艦橋 12 層', 8], ['@brg/16/15/1/1', '塔型艦橋 16 層', 16]]], ['マスト', [['@mast/14/2', '塔型マスト 14 m'], ['@mast/20/2', '塔型マスト 20 m'], ['@mast/22/0', '格子マスト 22 m'], ['@mast/30/0', '格子マスト 30 m']]], ['煙突（汎用）', [['@stack/6/1.4/1', '煙突 小'], ['@stack/9/2.2/1', '煙突 中'], ['@stack/11/2.8/1', '煙突 大'], ['@stack/9/1.8/2', '煙突 2 本組']]], ['格納庫・甲板（汎用）', [['@hangar/16/11/6', '格納庫 1 機'], ['@hangar/20/17/6.5', '格納庫 2 機'], ['@pad/24/16', '飛行甲板 24 × 16 m'], ['@pad/10/6', '張り出し甲板 10 × 6 m']]]];

  // ═════════ 実艦の兵装。新しい設計の自動配置は、これをなぞる。[鍵, 前後（m、船体の中央から）, 左右（null は舷側の両舷）, 向き（0 前 1 右 2 後 3 左）, 1 なら甲板の上だけ]、b は上部構造（無ければ実艦の物）、o は艦内に積む物
  const N = null, SET = {
    'JP-cls-mogami': { p: [['mk45-4', 46], ['mk41-07vla*2', 36], ['searam', -25.7, 0, 2], ['type17-ssm', -3.9, 0, 1], ['type17-ssm', -1.2, 0, 3], ['hos303-type12', -14, N], ['rws127-jp', 29.2, N], ['nolq3', 8, N]], o: ['oqq24', 'sh60k'] },
    'JP-cls-murasame': { p: [['oto76-compact', 50.5], ['mk41-vla*2', 42.2], ['mk48-rim7', -11.4], ['phalanx-b1b', 36.1], ['type90-ssm', -4.3, 0, 1], ['type90-ssm', -2, 0, 3], ['phalanx-b1b', -42.3, 4, 2], ['mk32-mk46', 3.5, N], ['mk36-srboc', 12, N], ['nolq3', 14, N], ['slq25', -70]], o: ['sqs53c', 'sh60j'] },
    'JP-cls-hayabusa': { p: [['oto76-sr', 10], ['type90-ssm', -21.4, 0, 1], ['mk36-srboc', -.5, N], ['m2-127', -2.1, N]] },
    'JP-cls-asagiri': { p: [['oto76-compact', 42.5], ['mk112-asroc', 32.8], ['mk29-rim7', -61, 0, 2], ['harpoon-mk141', -7, N, 1], ['phalanx-b1b', 18.5, N], ['mk32-mk46', -8.9, N], ['mk36-srboc', 13.4, N], ['slq25', -66]], o: ['sqs56', 'sh60j'] },
    'TW-cls-tuochiang': { p: [['oto76-sr', 15.2], ['phalanx-b1b', -15.8, 0, 2], ['mk36-srboc', -6, N], ['m2-127', 2, N]] },
    'JP-cls-hatakaze': { p: [['type73-5in', 33], ['mk13-sm1', 46.2], ['type73-5in', -49.7, 0, 2], ['mk112-asroc', 21.6], ['harpoon-mk141', -23.8, N, 1], ['phalanx-b1b', -37.9, N, 2], ['mk32-mk46', -25.4, N], ['mk36-srboc', 8, N], ['nolq3', 6, N]], o: ['sqs56'] },
    'JP-cls-akizuki': { p: [['mk45-4', 48.5], ['mk41-essm*2', 39.8], ['mk41-07vla*2', 36.6], ['phalanx-b1b', 32.1], ['type90-ssm', -14.1, N, 1], ['phalanx-b1b', -40.4, 0, 2], ['hos303-type97', -8, N], ['mk36-srboc', 18.2, N], ['nolq3', 22, N], ['tcm-jp', -66, N]], o: ['oqs102', 'sh60k'] },
    'KR-cls-KDX-II': { p: [['mk45-4', 44], ['mk41-sm2*4', 33], ['kvls-redshark*2', 26], ['ram-mk49', 20.2], ['goalkeeper', -42.4, 0, 2], ['haeseong-quad', -21.7, N, 1], ['k745-triple', -2.7, N], ['mk36-srboc', -49, N], ['slq200k', 14, N]], o: ['sqs56', 'aw159'] },
    'US-cls-DDG51-III': { p: [['mk45-4', 48], ['mk41-sm2*4', 39.1], ['mk41-sm6*8', -40.5], ['phalanx-b1b', -28.1, 0, 2], ['mk32-mk54', -4.1, N], ['mk53-nulka', 3, N], ['slq32v7', 10, N], ['mk38-25', -12, N], ['mk41-tomahawk*2', -52]], o: ['sqs53c', 'mh60r'] },
    'CN-cls-052D': { p: [['hpj45-130', 49.8], ['hhq9b-vls', 38.6], ['type1130', 28.6], ['yj18a-vls', -34.7], ['hhq10-24', -42.4, 0, 2], ['yu7-triple', -20, N], ['type726', -48, N], ['nrj6a', 12, N]], o: ['mgk335', 'z20f'] },
    'US-cls-LCS2': { p: [['mk110-57', 37.4], ['searam', -16.1, 0, 2], ['nsm-quad', 25, 0, 1], ['nsm-quad', 22.8, 0, 3], ['mk46-30', 6.5, N], ['mass', 0, N], ['hell', -8]], o: ['mh60r'] },
    'JP-cls-kongo': { p: [['oto127-54', 51.9], ['mk41-sm2*4', 41.9], ['mk41-sm2*8', -48.9], ['phalanx-b1b', 32.1], ['harpoon-mk141', -9.1, N, 1], ['phalanx-b1b', -40.9, 0, 2], ['mk32-mk46', -37.9, N], ['mk36-srboc', 26, N], ['nolq2', 16, N]], o: ['oqs102', 'sh60j'] },
    'JP-cls-maya': { p: [['mk45-4', 58.4], ['mk41-sm2*8', 45.6], ['mk41-sm3*4', -40.2], ['phalanx-b1b', 35.2], ['type17-ssm', -11, N, 1], ['phalanx-b1b', -47.6, 0, 2], ['hos303-type12', -18, N], ['mk36-srboc', -25, N], ['nolq2', 20, N], ['slq25', -78]], o: ['oqs102', 'sh60k'] },
    'KR-cls-KDX-III-B2': { p: [['mk45-4', 55.2], ['mk41-sm6*4', 45.6], ['kvls-ksaam*4', -44.4], ['phalanx-b1b', 37.2], ['haeseong-quad', -4.9, N, 1], ['phalanx-b1b', -33.7, 0, 2], ['k745-triple', -12, N], ['mk36-srboc', 13.8, N], ['slq200k', 10, N]], o: ['sqs53c', 'aw159'] },
    'RU-cls-1164': { p: [['ak130', 63.4], ['s300f-rotary*8', -40.8], ['p1000-twin', 47.5, N, 0, 1], ['p1000-twin', 34.5, N, 0, 1], ['p1000-twin', 21.5, N, 0, 1], ['p1000-twin', 8.5, N, 0, 1], ['ak630m', 6.6, N], ['ak630m', -70, N, 2], ['osa-ma', -64, 0, 2], ['rbu6000', 51.5], ['pk2-zif121', -12, N], ['tk25', 30, N]], o: ['mgk335', 'ka27'] },
    'CN-cls-055': { p: [['hpj45-130', 59.4], ['hhq9b-vls', 51.6], ['hhq9b-vls', 41.6], ['yj18a-vls', -34.3], ['type1130', 33.2], ['hhq10-24', -59, 0, 2], ['yu7-triple', -25, N], ['type726', -47, N], ['nrj6a', 18, N]], o: ['mgk335', 'z20f'] },
    'JP-cls-asev': { p: [['mk45-4', 67.3], ['mk41-sm3*8', 53.2], ['mk41-sm6*8', -52.4], ['phalanx-b1b', 38], ['type12-er', -15.5, 0, 1], ['type12-er', -11, 0, 3], ['phalanx-b1b', -61.5, 0, 2], ['hos303-type12', -30, N], ['mk53-nulka', 20, N], ['nolq2', 26, N]], o: ['oqq24', 'sh60l'] },
    'US-cls-DDG1000': { p: [['ags-155', 26.4], ['ags-155', 52.3], ['mk57-essm*4', 34, N], ['mk57-essm*4', -57, N], ['mk46-30', -42, N, 2], ['mk53-nulka', -20, N]], o: ['sqs53c', 'mh60r'] },
    'f:montana': { b: [['@house/86/22/3/12/8/1', 0], ['@house/62/16/3/10/8/1', -2], ['@brg/12/14/1/1', 22], ['@stack/10/3/1', 2], ['@stack/10/3/1', -14], ['@mast/22/0', -6]], p: [['mk7-16in50', 76], ['mk7-16in50', 54, 0, 0], ['mk7-16in50', -58, 0, 2], ['mk7-16in50', -80, 0, 2], ['mk38-5in38', 34, N], ['mk38-5in38', 20, N], ['mk38-5in38', 6, N], ['mk38-5in38', -8, N], ['mk38-5in38', -22, N], ['bofors40-quad', -34, N], ['bofors40-quad', 96, N], ['type90-ssm', -28, 0, 1], ['mk41-sm2*4', 100]], o: [] }
  };

  // ═════════ 積んだ装備の効き目の合計。戦闘（gear.js・asw.js）と性能表（perf.js）が、同じ数を使う
  function total(R) {
    const T = { ecm: 0, tow: 0, fcs: 1, ill: 0, lowr: 0, ssx: 0, asr: null, tk: 1, tp: 0, chn: 0, son: 1, png: 1, vds: 0, hl: null, hel: 0 }; let keep = 1, tw = 0, best = 0; const I = Yard.ITEM;
    for (const [k, , , , m] of R.p) { const e = I[k], n = m ? 2 : 1; if (!e) continue; if (e.ecm) keep *= Math.pow(1 - e.ecm, n); if (e.tow) T.tow = Math.max(T.tow, e.tow); if (e.fcs) T.fcs *= Math.pow(1 - .13 * e.fcs, n > 1 ? 1.5 : 1); if (e.ill) T.ill += e.ill * n; if (e.lowr) T.lowr = 1; if (e.ssx) T.ssx = 1; if (e.tp) { T.tp += e.tp * n; tw += (e.tk || 1) * e.tp * n; } if (e.chn) T.chn += e.chn * n; if (e.hel) T.hel += e.hel * n; if (e.asr) { const q = e.asr.k * e.asr.rg / e.asr.cd; if (q > best) { best = q; T.asr = e.asr; } } }
    if (T.tp) T.tk = r2(tw / T.tp); for (const k of R.o || []) { const f = Gear.OPT[k]?.[6]; if (!f) continue; T.son += f.son || 0; T.png += f.png || 0; if (f.vds) T.vds = 1; if (f.hel1) T.hl = f.hel1; if (f.ecm) keep *= 1 - f.ecm; if (f.tow) T.tow = Math.max(T.tow, 1); }
    T.ecm = r2(Math.min(.5, 1 - keep)); T.fcs = r2(Math.max(.5, T.fcs)); T.ill = Math.min(4, Math.round(T.ill)); T.chn = Math.round(T.chn); if (!T.hel) T.hl = null; return T;
  }

  // 並べて増やせる装備：「鍵*組の数」。mk41-sm2*4 なら 32 セル
  const MUL = [1, 2, 4, 8], IM = {}, multi = k => { if (IM[k] !== undefined) return IM[k]; const [id, s] = k.split('*'), b = I[id], N = +s; if (!b || !b.mod || !MUL.includes(N) || N < 2 || b.mod * N > 64) return IM[k] = undefined; const x = v => v ? r2(v * N) : v; return IM[k] = { ...b, k, N, ct: Math.round(b.ct * N * (1 - .03 * Math.log2(N))), m: x(b.m), cell: x(b.cell), cell0: x(b.cell0), ml: x(b.ml), tube: b.tube ? Math.min(b.tube * N, 32) : undefined, t: 'x:kv', q: { id, n: N } }; };
  const muls = id => { const b = I[id]; return b && b.mod ? MUL.filter(n => b.mod * n <= 64) : [1]; }, baseOf = k => { const a = String(k).split('*')[0]; return OLD[a] ? OLD[a].split('*')[0] : a; };
  // 一覧：区分ごとに、小見出しと鍵。並びは TABS の順
  const list = c => { const L = (TABS[c] || []).flatMap(t => t[1]).map(h => [h, []]), put = (h, k) => { const q = L.find(a => a[0] === h); q ? q[1].push(k) : L.push([h, [k]]); }; for (const k in I) if (I[k].cat === c) put(I[k].sub, k); for (const k in KEEP) if (KEEP[k][0] === c) put(KEEP[k][1], k); return L.filter(q => q[1].length); };

  // ═════════ 諸元と出典（m/gear.json）。設計室を開く時に読む
  let DB = null, SRC = null, wait = null; const load = () => wait ||= fetch(asset('m/gear.json')).then(r => { if (!r.ok) throw Error('gear.json を読めません'); return r.json(); }).then(j => { DB = j.gear; SRC = j.src; }).catch(e => { wait = null; throw e; });
  const db = k => DB && DB[baseOf(k)] || null, num = (v, u) => typeof v === 'number' && !/^年/.test(u || '') ? v.toLocaleString('en-US') : v;
  // 一覧の 2 行目：区分ごとに、主な諸元だけ
  const LINE = { gun: ['発射速度', '最大射程', '砲塔重量'], sam: ['装填数', '射程', '速力'], ssm: ['装填数', '射程', '速力'], asw: ['装填数', '射程', '最大深度', '弾体重量'], cw: ['発射速度', '即応弾', '有効射程', '射程', '出力'], rad: ['周波数帯', '探知距離', '追尾距離', '空中線直径', '用途'], ew: ['形式', '発射筒', '対象'], eng: ['出力', '出力（計）', '形式'], in: ['周波数', '探知距離', '探知距離（探信）', '最大速度', '最大離陸重量', '形式'] };
  const SHORT = { 最大射程: '射程', 射程: '射程', 有効射程: '射程', 最大深度: '深度', 探知距離: '探知', 追尾距離: '追尾', '探知距離（探信）': '探信', 空中線直径: '直径', 砲塔重量: '重量' }, line = (k, c, skip) => { const g = db(k); if (!g) return ''; const o = [], tg = n => SHORT[n] ? SHORT[n] + ' ' : ''; for (const n of LINE[c] || []) { const s = !skip?.includes(n) && g.s.find(q => q[0] === n); if (s && o.length < (skip ? 2 : 3) && String(s[1]).length < 15) o.push(s[2] === 'マッハ' ? `マッハ ${num(s[1])}` : `${tg(n)}${num(s[1], s[2])}${s[2] ? ' ' + s[2].replace(/（.*/, '') : ''}`); } return o.join('　') || (skip ? '' : '諸元非公表'); };
  const NAT = { JP: '日本', US: '米国', GB: '英国', FR: 'フランス', DE: 'ドイツ', IT: 'イタリア', NL: 'オランダ', SE: 'スウェーデン', NO: 'ノルウェー', CH: 'スイス', AU: '豪州', IL: 'イスラエル', IN: 'インド', KR: '韓国', CN: '中国', TW: '台湾', RU: 'ロシア' };
  return { CAT, TABS, I, ENG, OPT, KEEP, OLD, TOP, SET, MUL, total, multi, muls, baseOf, list, load, db, src: k => SRC && SRC[k], line, num, NAT, full: k => { const g = db(k); return g ? g.n : null; } };
})();
Object.assign(Gear.OPT, Arsenal.OPT);

// ═════════ 一覧の並べ替え：項目と、その値の取り方。画面は yardui.js
const Pick = (() => {
  const A = Arsenal;
  // [名, 大きい順の言い方, 小さい順の言い方, はじめの向き（1 大きい順）, 値の無い物の見出し（書かなければ「公表値なし」）]
  const KEY = {
    cal: ['口径', '大きい順', '小さい順', 1], rof: ['発射速度', '速い順', '遅い順', 1], rng: ['射程', '長い順', '短い順', 1], num: ['装填数', '多い順', '少ない順', 1], spd: ['速力', '速い順', '遅い順', 1], war: ['弾頭', '重い順', '軽い順', 1], dep: ['最大深度', '深い順', '浅い順', 1], det: ['探知距離', '長い順', '短い順', 1], trk: ['同時追尾数', '多い順', '少ない順', 1], vel: ['最大速度', '速い順', '遅い順', 1], mag: ['即応弾', '多い順', '少ない順', 1], pow: ['出力', '大きい順', '小さい順', 1],
    len: ['全長', '長い順', '短い順', 1], dis: ['排水量', '大きい順', '小さい順', 1], kn: ['速力', '速い順', '遅い順', 1], ex: ['排気能力', '大きい順', '小さい順', 1, '排気口なし'], mass: ['重量', '重い順', '軽い順', -1], cost: ['建造費', '高い順', '安い順', -1], year: ['年代', '新しい順', '古い順', 1]
  };
  // 区分ごとの項目と、その区分で伸びる性能（perf.js の印）。「区分/札」があれば、その札の間はそちら
  const SET = { hull: ['len', 'dis', 'kn', 'cost'], top: ['ex', 'cost'], gun: ['cal', 'rof', 'rng', 'mass', 'cost', 'year'], sam: ['rng', 'num', 'spd', 'mass', 'cost', 'year'], ssm: ['rng', 'num', 'spd', 'war', 'mass', 'cost', 'year'], asw: ['rng', 'dep', 'det', 'vel', 'mass', 'cost', 'year'], cw: ['rng', 'rof', 'mag', 'mass', 'cost', 'year'], rad: ['det', 'trk', 'mass', 'cost', 'year'], ew: ['mass', 'cost', 'year'], eng: ['pow', 'mass', 'cost', 'year'], in: ['mass', 'cost'] };
  const GAIN = { gun: ['gun'], sam: ['sam', 'ml'], ssm: ['ssm', 'ml'], asw: ['asw', 'son'], cw: ['cw'], rad: ['sam', 'sn', 'sp'], ew: ['ecm', 'chn', 'tow'], eng: ['kn', 'pw'], top: ['sam'], 'ssm/近距離': [], 'asw/魚雷': ['asw'], 'asw/誘導弾': ['asw'], 'asw/ロケット': [], 'asw/ソーナー': ['son'], 'asw/艦載機': ['asw'], 'cw/機関銃': [], 'rad/対空捜索': ['sam', 'sn'], 'rad/多機能': ['sam', 'sn'], 'rad/対水上': ['cw', 'sp'], 'rad/射撃指揮': ['sn', 'sp'], 'rad/通信': [], 'ew/電子戦': ['ecm'], 'ew/デコイ': ['chn', 'ecm'], 'ew/対魚雷': ['tow'], 'ew/作業艇': [], 'top/煙突': [], 'top/マスト': [], 'top/格納庫': [], 'top/甲板室': [] };
  // 台帳（gear.json）での諸元の名。初めに見つかった物を使う
  const SPEC = { rof: ['発射速度'], num: ['装填数'], spd: ['速力', '速力（高空）'], war: ['弾頭'], dep: ['最大深度'], det: ['探知距離', '探知距離（収束帯）', '探知距離（探信）', '探知距離（能動）', '探知距離（9A 型）'], trk: ['同時追尾数'], vel: ['最大速度'], mag: ['即応弾', '即応弾（誘導弾）'], pow: ['出力', '出力（計）'] }, RNG = { gun: ['最大射程', '最大射程（誘導弾）'], sam: ['射程'], ssm: ['射程'], asw: ['射程', '射程（最高速）', '射程（36〜38 ノット）'], cw: ['有効射程', '有効射程（誘導弾）', '有効射程（砲）'] };
  const OWN = { cal: ['cal', 'mm'], len: ['L', 'm'], dis: ['D', 't'], kn: ['kn', 'kt'], ex: ['ex', '%'], mass: ['m', 't', '砲塔重量', '最大離陸重量'], cost: ['ct', '億円'] };
  // 「16〜20」「3,900〜4,200」のような幅は、大きい方で比べる。数の無い値は null
  const most = v => { const q = typeof v === 'number' ? [v] : (String(v ?? '').replace(/,/g, '').match(/\d+(\.\d+)?/g) || []).map(Number); return q.length ? Math.max(...q) : null; }, fmt = v => (+v.toFixed(2)).toLocaleString('en-US');
  // 1 門あたりの発射速度は、門数を掛けて比べる
  const barrels = n => /四連装/.test(n) ? 4 : /三連装/.test(n) ? 3 : /連装/.test(n) ? 2 : 1;
  function spec(k, names) { const g = A.db(k); if (!g) return null; for (const n of names) { const s = g.s.find(q => q[0] === n), v = s ? most(s[1]) : null; if (v == null) continue; const one = /1 門/.test(s[2]), u = s[2].replace(/（1 門）/, ''), b = one ? barrels(g.n) : 1, note = n.match(/（.+）$/); return [v * b, (u === 'マッハ' ? `マッハ ${A.num(s[1])}` : `${A.num(s[1], u)}${u ? ' ' + u : ''}`) + (b > 1 ? ` × ${b} 門` : '') + (note ? note[0] : ''), n]; } return null; }
  // 行 r の項目 k の値：[比べる数, 出す字, 重ねて出さない諸元の名…]。無ければ null。r は { cat, key 台帳の鍵, cal, ct, m, ex, L, D, kn }
  function val(r, k) { const q = OWN[k]; if (q) { const v = r[q[0]]; return v == null ? null : [v, `${fmt(v)} ${q[1]}`, ...q.slice(2)]; } if (k === 'year') { const y = A.db(r.key)?.y; return y ? [y, `${y} 年`] : null; } return r.key ? spec(r.key, k === 'rng' ? RNG[r.cat] || [] : SPEC[k]) : null; }
  // いま出している行で、比べる意味のある項目（違う値が 2 つ以上ある）と、その区分で伸びる性能
  const keys = (c, tab, L) => [...(SET[c] || []).filter(k => new Set(L.map(r => val(r, k)?.[0]).filter(v => v != null)).size > 1).map(k => { const [n, up, dn, d, no = '公表値なし'] = KEY[k]; return { id: k, n, up, dn, d, no }; }), ...(GAIN[c + '/' + tab] || GAIN[c] || []).map(k => ({ id: 'P:' + k, p: k, n: Perf.name(k), up: '良い順', dn: '悪い順', d: 1 }))];
  // 並べる：[値のある行, 無い行]。同じ値は元の並びのまま
  const sort = (L, f, dir) => { const a = L.map((r, i) => [r, f(r), i]); return [a.filter(q => q[1]).sort((p, q) => (q[1][0] - p[1][0]) * dir || p[2] - q[2]).map(q => q[0]), a.filter(q => !q[1]).map(q => q[0])]; };
  const tabs = c => (A.TABS[c] || []).map(t => t[0]), tabOf = (c, h) => A.TABS[c]?.find(t => t[1].includes(h))?.[0] || '';
  return { KEY, SET, GAIN, most, spec, val, keys, sort, tabs, tabOf };
})();
