// ヴァルデン連邦の艦：造船都市レーンの独自の系列。実在の国の艦は使わない
const Foe = (() => {
  const P = Ship.part, done = {}, G = '#5f655c', V = '#4f554c';
  // [種類, 前後 -.5〜.5, 左右 -.5〜.5, 寸法や性能, 置き方]。上から順に、その場所のいちばん高い所へ載せる
  const C = {
    haze: { k: 's', n: 'カルパ級ミサイル艇', L: 54, B: 10, F: 3.4, f: { bow: 3, stern: 0, fl: -.3, st: 0 }, col: G, p: [['x:house', -.05, 0, { l: 23, w: 7.6, h: 2.8, rk: 26 }], ['x:house', .0, 0, { l: 11, w: 6, h: 2.4, rk: 22, win: 1 }], ['x:mast', -.03, 0, { h: 10, sty: 2 }], ['x:free', .29, 0, { cal: 57, brl: 1, len: 1.3 }], ['x:ssm', -.36, 0, {}, { s: .85 }], ['x:cw', -.2, 0, {}, { s: .7, yaw: 180 }]] },
    ida: { k: 's', n: 'キルダ級魚雷艇', L: 44, B: 9, F: 3, f: { bow: 1, stern: 0, fl: .7, st: 1 }, col: V, p: [['x:pagoda', .06, 0, { fl: 3, w: 6, sty: 1 }], ['x:stack', -.12, 0, { h: 5, r: 1.2, n: 2 }], ['x:free', .28, 0, { cal: 76, brl: 1, len: 1 }], ['x:tube5', -.33, 0, {}, { s: .75 }], ['x:mast', -.02, 0, { h: 12, sty: 0 }]] },
    okoze: { k: 'm', n: 'コルダ級フリゲート', L: 122, B: 15.5, F: 5.4, f: { bow: 2, stern: 0, fl: -.55, st: 0 }, col: G, p: [['x:house', -.02, 0, { l: 58, w: 13, h: 5.4, rk: 12 }], ['x:pagoda', .13, 0, { fl: 4, w: 11, sty: 0 }], ['x:mast', .06, 0, { h: 20, sty: 2 }], ['x:stack', -.1, 0, { h: 7, r: 2.2, n: 1 }], ['x:hangar', -.23, 0, { l: 16, w: 12, h: 5 }], ['x:free', .36, 0, { cal: 127, brl: 1, len: 1.2 }], ['x:vls', .27, 0, { cells: 32 }], ['x:cw', -.22, 0, {}, { yaw: 180 }], ['x:cw', .19, 0, {}]] },
    kajika: { k: 'm', n: 'クラスナ級砲艦', L: 108, B: 20, F: 5, f: { bow: 4, stern: 1, fl: .2, st: 3 }, col: V, p: [['x:house', .02, 0, { l: 40, w: 14, h: 4, rk: 4, win: 1 }], ['x:pagoda', .1, 0, { fl: 7, w: 10, sty: 1 }], ['x:stack', -.1, 0, { h: 10, r: 1.9, n: 2 }], ['x:free', .31, 0, { cal: 203, brl: 2, len: 1 }], ['x:free', -.32, 0, { cal: 203, brl: 2, len: 1 }, { yaw: 180 }], ['x:tube5', -.02, .36, {}, { mir: 1, s: .8, yaw: 50 }], ['x:cw', .02, .34, {}, { mir: 1 }]] },
    hata: { k: 'l', n: 'クレリン級巡洋艦', L: 196, B: 24, F: 7, f: { bow: 0, stern: 0, fl: .3, st: 2 }, col: G, p: [['x:house', .0, 0, { l: 78, w: 19, h: 6.4, rk: 9 }], ['x:pagoda', .13, 0, { fl: 6, w: 15, sty: 0 }], ['x:pagoda', -.13, 0, { fl: 4, w: 13, sty: 0 }], ['x:mast', .06, 0, { h: 34, sty: 1 }], ['x:stack', -.03, 0, { h: 11, r: 2.6, n: 2 }], ['x:mast', -.14, 0, { h: 22, sty: 2 }], ['x:free', .38, 0, { cal: 203, brl: 3, len: 1.1 }], ['x:free', .28, 0, { cal: 203, brl: 3, len: 1.1 }], ['x:free', -.36, 0, { cal: 203, brl: 3, len: 1.1 }, { yaw: 180 }], ['x:vls', -.25, 0, { cells: 48 }], ['x:ssm', .02, .38, {}, { mir: 1, yaw: 60 }], ['x:cw', .2, .3, {}, { mir: 1, s: 1.2 }]] },
    kue: { k: 'l', n: 'クヴァル級重巡洋艦', L: 236, B: 31, F: 8, f: { bow: 4, stern: 1, fl: .4, st: 1 }, col: V, p: [['x:house', -.02, 0, { l: 84, w: 23, h: 7, rk: 5, win: 1 }], ['x:pagoda', .1, 0, { fl: 14, w: 16, sty: 1 }], ['x:stack', -.05, 0, { h: 16, r: 3.4, n: 2 }], ['x:mast', -.14, 0, { h: 30, sty: 0 }], ['x:free', .37, 0, { cal: 305, brl: 3, len: 1 }], ['x:free', .26, 0, { cal: 305, brl: 3, len: 1 }], ['x:free', -.35, 0, { cal: 305, brl: 4, len: 1 }, { yaw: 180 }], ['x:free', .02, .4, { cal: 127, brl: 2, len: 1 }, { mir: 1, an: 3, ad: 13 }], ['x:cw', -.2, .28, {}, { mir: 1, s: 1.3 }]] },
    ankou: { k: 'l', n: 'コヴラ級無人機母艦', L: 214, B: 42, F: 9, f: { bow: 1, stern: 0, fl: .9, st: 0 }, col: G, p: [['x:pad', -.06, 0, { l: 176, w: 38 }], ['x:pagoda', .1, .38, { fl: 5, w: 9, sty: 0 }], ['x:mast', .06, .38, { h: 24, sty: 1 }], ['x:stack', -.04, .4, { h: 9, r: 2, n: 1 }], ['x:nest', -.3, 0, {}, { s: 1.2 }], ['x:nest', -.18, 0, {}, { s: 1.2 }], ['x:free', .4, 0, { cal: 127, brl: 2, len: 1 }], ['x:cw', .3, .3, {}, { mir: 1, s: 1.2 }], ['x:cw', -.42, .3, {}, { mir: 1, s: 1.2, yaw: 180 }]] },
    // 敵司令駆逐艦 の艦。1 隻だけの駆逐艦で、色を濃くして見分ける
    hound: { k: 'm', n: 'ケルマ級駆逐艦', L: 156, B: 17.6, F: 6, f: { bow: 1, stern: 0, fl: .6, st: 1 }, col: '#3b4347', p: [
      ['x:house', .02, 0, { l: 64, w: 14.5, h: 5.6, rk: 14 }], ['x:pagoda', .16, 0, { fl: 5, w: 12.5, sty: 0 }], ['x:mast', .09, 0, { h: 26, sty: 1 }], ['x:stack', -.03, 0, { h: 9, r: 2.3, n: 2 }], ['x:mast', -.13, 0, { h: 15, sty: 2 }], ['x:hangar', -.24, 0, { l: 17, w: 13, h: 5.4 }],
      ['x:free', .37, 0, { cal: 130, brl: 2, len: 1.2 }], ['x:free', -.36, 0, { cal: 130, brl: 2, len: 1.2 }, { yaw: 180 }], ['x:vls', .285, 0, { cells: 32 }], ['x:ssm', .215, .4, {}, { mir: 1, yaw: 16 }], ['x:cw', -.1, .4, {}, { mir: 1 }], ['x:cw', -.29, 0, {}, { yaw: 180 }]] },
    donau: { k: 'm', n: '敷設艦', L: 138, B: 21, F: 7.4, f: { bow: 1, stern: 0, fl: .5, st: 0 }, col: '#87919a', p: [['x:house', .24, 0, { l: 34, w: 18, h: 8, rk: 4, win: 1 }], ['x:pagoda', .27, 0, { fl: 4, w: 15, sty: 0 }], ['x:mast', .22, 0, { h: 16, sty: 2 }], ['x:stack', .1, .22, { h: 9, r: 1.6, n: 1 }, { mir: 1 }], ['x:cbl', -.2, 0, {}], ['x:cblb', -.47, 0, {}], ['x:free', .43, 0, { cal: 40, brl: 1, len: 1 }]] }
  };
  // 焼き込んだ形（m/f-<鍵>.json）で出す時の兵装。砲の置き場所は形の側が持つ： sk 形、gn [砲の番号, 口径, 門数, 砲身長, 置き方]、x 船体に載せる部品 [種類, 前後 m, 左右 m, 寸法, 置き方]
  const FIT = {
    haze: { gn: [[0, 57, 1, 1.3]] }, ida: { gn: [[0, 76, 1, 1]] }, okoze: { gn: [[0, 127, 1, 1.2]] }, kajika: { gn: [[0, 203, 2, 1], [1, 203, 2, 1]] }, hata: { gn: [[0, 203, 3, 1.1], [1, 203, 3, 1.1], [2, 203, 3, 1.1]] },
    kue: { gn: [[0, 305, 3, 1], [1, 305, 3, 1], [2, 305, 4, 1], [3, 127, 2, 1, { mir: 1, an: 3, ad: 13 }]] }, ankou: { gn: [[0, 127, 2, 1]] }, hound: { gn: [[0, 130, 2, 1.2], [1, 130, 2, 1.2]] },
    levi: { gn: [] }, dorn: { sk: 'hata', gn: [[2, 203, 3, 1.1]], x: [['x:rail', 52.5, 0, {}, { s: 1.5 }]] }
  };
  // 作戦ごとに出る艦。始める前に、その形だけを読む
  const USE = { 1: 'haze okoze hound', 2: 'haze ida okoze', 3: 'haze', 4: 'hound okoze', 5: 'okoze', 6: 'hound okoze', 9: 'haze ida kajika okoze', 12: 'haze ida okoze', 13: 'haze ida okoze dorn', 15: 'haze ida', 16: 'haze ida', 17: 'hound', 18: 'haze ida okoze hata', 19: 'haze ida', 20: 'haze ida', 21: 'haze ida', 22: 'haze ida', 23: 'haze ida okoze hata', 24: 'haze ida okoze hata', 25: 'haze ida okoze kajika hata', 27: 'haze ida okoze kajika hata kue', 28: 'hound', 29: 'haze' };
  const skin = id => 'F-' + (FIT[id]?.sk || id), skins = l => [...new Set((l || []).filter(k => FIT[k]).map(skin))], need = id => skins((USE[id] || '').split(' '));
  for (const id in FIT) W.BD[skin(id)] = 'f-' + (FIT[id].sk || id);
  const SET = { s: ['haze', 'haze', 'ida'], m: ['okoze', 'kajika'], l: ['hata', 'kue', 'ankou'] };
  // 進むと、同じ級でも試製の兵器を載せてくる
  const REFIT = {
    hata: d => { const g = d.p.filter(p => p.t === 'x:free'); g[1].t = 'x:rail'; g[1].q = {}; g[1].s = 1.05; delete g[1].gk; }, kue: d => { const m = d.h.skin ? d.p[2] : d.p.find(p => p.t === 'x:mast'); Object.assign(m, { t: 'x:coil', q: {}, s: .9, yaw: 180 }); delete m.gk; },
    okoze: d => { const c = d.p.find(p => p.t === 'x:cw'); if (c) c.t = 'x:laser'; else d.p.push(P('x:laser', -30, 0, 0, { yaw: 180, dr: 1 })); }
  };
  // 敵の艦番号：英字と 2 桁の数。実在の艦の番号と重ならないように、現代の海軍が使わない字を艦級ごとに当てる
  const NO = { haze: 'V', hata: 'V', kue: 'V', hound: 'V', ida: 'X', okoze: 'X', kajika: 'Z', donau: 'Q', ankou: 'Q', levi: 'W' }, mark = (j, id) => { const d = JSON.parse(j); if (NO[id]) d.c.no = id === 'hound' ? 'V01' : NO[id] + (11 + Math.floor(Math.random() * 78)); return d; };
  function make(id, refit) {
    const fx = FIT[id], M = fx && W.MOD[skin(id)], key = id + (refit ? '+' : '') + (M ? '*' : ''); if (done[key]) return mark(done[key], id); const c = C[id], d = Ship.blank('f:own'); Object.assign(d.h, { sl: c.L / 150, sw: c.B / 18, sh: c.F / 5.6, f: c.f }); d.n = c.n; d.c = { pat: 0, col: c.col }; const H = Ship.hullDim(d);
    // 甲板や、すでに載せた物の上へ落とす
    const seat = p => { const s = Ship.make(d, { hm: false }), y = Ship.drop(s, p.x, p.z); s.dispose(); p.y = +(y ?? H.F).toFixed(1); };
    if (M) { d.h.skin = skin(id); for (const [k, cal, brl, len, o] of fx.gn) { const g = M.guns[k]; d.p.push(P('x:free', g.x, g.y, g.z || 0, { yaw: g.yaw, gk: k, q: { cal, brl, len }, ...(o || {}) })); } for (const [t, x, z, q, o] of fx.x || []) { const p = P(t, x, 0, z, { q, ...(o || {}) }); seat(p); d.p.push(p); } }
    else for (const [t, u, v, q, o] of c.p) { const p = P(t, +(u * H.L).toFixed(1), 0, +(v * H.B).toFixed(1), { q, ...(o || {}) }); seat(p); d.p.push(p); }
    if (refit && REFIT[id]) { REFIT[id](d); for (const p of d.p) if (p.dr) { delete p.dr; const i = d.p.indexOf(p); d.p.splice(i, 1); seat(p); d.p.splice(i, 0, p); } d.n = c.n.replace('級', '級改'); } d.c.nr = Ship.numAt(H.L, H.F); done[key] = JSON.stringify(d); return mark(done[key], id);
  }
  const pickClass = (k, i) => { const L = SET[k]; return L[i % L.length]; };

  return { C, SET, FIT, USE, make, pickClass, skin, skins, need };
})();
