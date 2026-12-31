// 性能表：戦闘で実際に使う式から、艦の性能を数字にする。設計室と艦艇の画面が、同じ表を出す。
// 火力・対空・近接防御・対潜は、まや型の値を 100 とした指数。装備の諸元（m/gear.json）とは別の、このゲームの中での強さ
const Perf = (() => {
  const { clamp } = W, NM = 1852, OM = 57.3 * 1.15 * 1.2; // OM：battle.js の旋回の式で、速力が十分にある時の倍率
  // [鍵, 名前, 単位, 小数, 良い向き（1 大きい方、-1 小さい方、0 どちらでもない）, 棒の右端]
  const DEF = [
    ['gun', '主砲火力', '', 0, 1, 330], ['rl', '射撃間隔', '秒', 2, -1, 5], ['sp', '主砲散布界', '%', 0, -1, 150], ['ssm', '対艦火力', '', 0, 1, 260], ['sm', '対艦誘導弾 斉射数', '発', 0, 1, 8], ['sr', '対艦誘導弾 交戦距離', 'NM', 2, 1, 2.4], ['sam', '対空火力', '', 0, 1, 330], ['sn', '同時交戦数', '目標', 0, 1, 12], ['ar', '対空誘導弾 交戦距離', 'NM', 2, 1, 1.8], ['cw', '近接防御', '', 0, 1, 400],
    ['asw', '対潜火力', '', 0, 1, 260], ['son', 'ソーナー探知', '', 0, 1, 220], ['ecm', '電波妨害', '%', 0, 1, 50], ['chn', 'チャフ', '発', 0, 1, 9], ['tow', '対魚雷防御', '', 0, 1, 160], ['ml', '誘導弾 弾数', '発', 0, 1, 260], ['kn', '最大速力', 'kt', 1, 1, 50], ['turn', '旋回率', '度/秒', 1, 1, 33], ['hp', '耐久', '', 0, 1, 4200], ['arm', '損傷軽減', '%', 0, 1, 70], ['heal', '応急修理', '回', 0, 1, 6], ['st', '被探知距離', '%', 0, -1, 130],
    ['D', '排水量', 't', 0, 0, 0], ['pw', '電力余裕', 'MW', 1, 1, 0], ['ct', '建造費', '億円', 0, -1, 0]
  ], IX = Object.fromEntries(DEF.map((d, i) => [d[0], i]));
  // 対潜：対潜誘導弾・短魚雷・艦載機の、1 分あたりの威力。何も積まない艦でも撃てる分を基準にする
  const ASW0 = 60 / 6.5 * 60 + 60 / 9 * 2 * 60 + 60 / 14 * 2 * 55, asw = (A, tn, tk, H) => ((60 / A.cd * 60 * A.k) + (60 / 9 * tn * 60 * tk) + (60 / 14 * H.hw * 55 * H.hk)) / ASW0 * 100, A0 = { rg: 3400, cd: 6.5, k: 1 }, H0 = { hw: 2, hk: 1 }, SM0 = 4 / 2.3;

  // 設計した艦。O は Yard.calc の答え
  function yard(R, O) {
    const I = Yard.ITEM, gx = Gear.sum(R.o), T = Arsenal.total(R), S = Yard.specOf(R, O), G = R.p.flatMap(p => { const e = I[p[0]]; return e && e.c === 'gun' ? (p[4] ? [e, e] : [e]) : []; }), sum = G.reduce((s, e) => s + e.p, 0), rate = e => gx.rl * (gx.cool && e.g.rl < .6 ? .8 : 1), main = G.slice().sort((a, b) => b.p - a.p)[0], d = Yard.dimOf(R.h), td = clamp(O.tender, 0, 1), o = {};
    o.gun = sum ? Math.pow(sum, .66) * G.reduce((s, e) => s + e.p / sum * (e.p > 1.5 ? 1.12 : 1) / rate(e), 0) * 100 : 0; o.rl = main ? main.g.rl * rate(main) : null; o.sp = main ? gx.sp * T.fcs * 100 : null;
    const has = O.ml > 0; o.ssm = has && !S.ssm.no ? 100 * (S.ssm.k || 1) : 0; o.sm = has && !S.ssm.no ? S.ssm.m : 0; o.sr = has && !S.ssm.no ? 3000 * (S.ssm.rg || 1) / NM : null; o.sam = has ? S.sam.sn / S.sam.cd / SM0 * 100 * (S.sam.no ? .6 : 1) : 0; o.sn = has ? S.sam.sn : 0; o.ar = has ? (S.sam.rg || 2700) / NM : null; o.cw = O.cw * 50 * (T.lowr ? 1.3 : 1);
    o.asw = asw(T.asr || A0, O.tp ? (O.tp >= 6 ? 3 : 2) : 0, T.tk, T.hl || H0); o.son = (1 + (gx.son || 0)) * 100; o.ecm = T.ecm * 100; o.chn = Math.max(1, 4 + O.chn); o.tow = T.tow * 100; o.ml = O.ml; o.kn = O.sp; o.turn = .19 * Math.pow(165 / Math.max(40, d.L), .7) * (1 - td * .12) * (1 + gx.turn) * OM; o.hp = O.hp; o.heal = 3 + gx.heal + O.hel; o.st = O.st ? 60 : 100;
    const sh = O.arm, cut = O.ar.on ? 1 - 1 / (1 + avg(R) / 130) : 0; o.arm = (1 - (1 - sh) * (1 - cut * .8)) * 100; o.D = O.M; o.pw = O.gen - O.use; o.ct = O.ct; return o;
  }
  // 弾薬庫と機関室を囲む装甲の、平均の厚さ（mm）
  const avg = R => { const A = YArm.of(R); if (!A) return 0; let s = 0, n = 0; for (let i = 4; i < 20; i++) { s += .6 * YArm.th(A.s[i]) + .4 * YArm.th(A.d[i]); n++; } return s / n; };
  // 実在の艦
  function ship(id) {
    if (id[0] === 'Y') { const r = Yard.slots()[+id.slice(2)]; if (!r || !r.q) return null; const s = W.IDX[id], q = r.q, S = Arms.SPEC[id], T = S.T || Arsenal.total(r), gx = Gear.sum(r.o), O = { ml: q.ml, tender: q.td, cw: q.cw, tp: q.tp, chn: q.chn, sp: q.kn, hp: q.hp, hel: q.hel, st: q.st, arm: q.arm, ar: { on: YArm.of(r) ? 1 : 0 }, M: q.d, gen: 0, use: 0, ct: 0, rad: q.rad, gn: q.gn, tube: q.tube }; const o = yard(r, O); delete o.pw; delete o.ct; return o; }
    const s = W.IDX[id], S = Arms.SPEC[id]; if (!s || !S || (window.Deck && Deck.CV[id])) return null; const n = Math.max(1, s.g || 1), o = {}; o.gun = 100 * (s.mm && s.mm < 100 ? .92 : 1) * (n > 1 ? .62 * n : 1) * (S.gun.pw || 1); o.rl = S.gun.rl; o.sp = 100; o.ssm = 100 * (S.ssm.k || 1); o.sm = S.ssm.m; o.sr = 3000 / NM; o.sam = (S.sam.sn || 4) / (S.sam.cd || 2.3) / SM0 * 100; o.sn = S.sam.sn || 4; o.ar = 2700 / NM; o.cw = Math.max(1, s.w) * 50 + (S.ram ? 50 : 0); o.asw = asw(A0, s.q ? 2 : 0, 1, H0); o.son = 100; o.ml = Arms.mag(id); o.kn = s.kn; o.turn = .19 * Math.pow(165 / Math.max(40, s.l), .7) * OM; o.hp = Math.max(Math.round(170 + 12.5 * Math.sqrt(Math.min(s.d, 40000))), S.hp || 0); o.heal = 3; o.st = S.st ? 60 : 100; o.D = s.d; return o;
  }
  const fmt = (k, v) => v == null ? '—' : (+v.toFixed(DEF[IX[k]][3])).toLocaleString('en-US', { minimumFractionDigits: DEF[IX[k]][3], maximumFractionDigits: DEF[IX[k]][3] });
  // 表示した桁で違いがある項目だけを、差のある物とする
  const same = (k, a, b) => fmt(k, a) === fmt(k, b), dif = (a, b) => DEF.map(d => d[0]).filter(k => (a[k] ?? null) !== null && (b[k] ?? null) !== null ? !same(k, a[k], b[k]) : (a[k] ?? null) !== (b[k] ?? null));
  // 棒の長さ。長いほど良い（射撃間隔のように小さい方が良い値は、逆にする）。右端を超えたら満杯
  const len = (k, v) => { const [, , , , w, m] = DEF[IX[k]]; return m && v != null ? clamp(w < 0 ? 1 - v / m : v / m, .015, 1) : null; };
  // 差は、表示した桁の値どうしで出す（3.5 → 3.4 で −0.0 と出さない）
  const r1 = (k, v) => +v.toFixed(DEF[IX[k]][3]);
  // 一覧の並べ替えに使う増減：[良くなる分（比べる数）, 出す字, 良い 1・悪い -1・同じ 0]
  const gain = (k, x, y) => { if (y == null) return null; const [, , u, , w] = DEF[IX[k]], q = u ? (u === '%' ? '' : ' ') + u : ''; if (x == null) return [r1(k, y) * (w || 1), fmt(k, y) + q, 0]; const d = same(k, x, y) ? 0 : r1(k, y) - r1(k, x); return [d * (w || 1), (d > 0 ? '+' : d < 0 ? '−' : '±') + fmt(k, Math.abs(d)) + q, Math.sign(d) * (w || 1)]; };
  // 表の行：いまの値 a と、変えた後の値 b（無ければいまの値だけ）
  function table(a, b, keys) {
    const { el } = Yard, T = el('table', { className: 'pt' }); for (const k of keys) { const [, n, u, , w] = DEF[IX[k]], x = a[k], y = b ? b[k] : x, d = b && x != null && y != null && !same(k, x, y) ? r1(k, y) - r1(k, x) : 0, up = d && w ? Math.sign(d) === w : null, q = len(k, y), p = len(k, x);
      T.append(el('tr', {}, el('th', { textContent: n }), b ? el('td', { textContent: fmt(k, x) }) : null, el('td', { className: 'u' }, fmt(k, y), u && y != null ? el('s', { textContent: u }) : null), b ? el('td', { className: d ? up == null ? 'n' : up ? 'g' : 'r' : 'o', textContent: d ? (d > 0 ? '+' : '−') + fmt(k, Math.abs(d)) : b && (x == null) !== (y == null) ? '' : '±0' }) : null, el('td', { className: 'b' }, q == null ? '' : el('i', { className: b && p != null && q < p ? 'd' : '', style: `--a:${Math.round((p ?? 0) * 100)}%;--b:${Math.round(q * 100)}%` })))); }
    return T;
  }
  return { DEF, IX, yard, ship, dif, gain, fmt, table, name: k => DEF[IX[k]][1] };
})();
