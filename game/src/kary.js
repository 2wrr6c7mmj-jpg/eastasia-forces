// カリュブディス：1870 年代にロシア帝国が造った円形装甲艦ノヴゴロド（直径 30.8 m、中央の露砲塔に砲 2 門、推進軸 6 本）を元に、6.2 倍へ引き伸ばして周りに砲塔を足した架空の艦
const Kary = (() => {
  const { D, G, HULLS } = Parts, { bits, house, funnel, boat, cage } = Hydra.H, S = 6.2, q = 2.4 / S, R = 15.4, at = (b, x, y, z, ry, f) => b.at(x, y, z, { s: q, ry }, f);
  const deck = r => 1 + .62 * (1 - (r / R) ** 2);
  HULLS['f:kary'] = { n: '円形装甲艦（引き伸ばし）', d2: '', l: 30.8, b: 30.8, k: 3.8, fb: 1.1, d: 2500, kn: 6, tier: 9, bk: 0, g: b => {
    b.lat([[9, -3.8], [13.6, -3.4], [15.2, -2.2], [15.4, -1], [15.4, .75], [15.1, 1]], [0, 0, 0, 0, 1], 0, 0, 72); b.lat([[15.1, 1], [12, deck(12)], [8, deck(8)], [4, deck(4)], [.1, deck(0)]], 0, 0, 0, 72);
    // 装甲板の継ぎ目・舷窓・縁の手すり・放射の継ぎ目
    for (let i = 0; i < 36; i++) { const a = i / 36 * TAU, c = Math.cos(a), s = Math.sin(a); b.bar([c * 15.44, -.6, s * 15.44], [c * 15.44, .72, s * 15.44], .035, 2); if (i % 2) b.bar([c * 5.2, deck(5.2) + .01, s * 5.2], [c * 14.9, deck(14.9) + .01, s * 14.9], .02, 2); for (const d of [.05, .125]) { const e = a + d; b.box(Math.cos(e) * 15.42 - .045, Math.cos(e) * 15.42 + .045, .42, .52, Math.sin(e) * 15.42 - .045, Math.sin(e) * 15.42 + .045, 3); } }
    for (const y of [.2, .34]) b.torus('y', [0, 1 + y, 0], 15, .011, 1, 72, 4); for (let i = 0; i < 72; i++) { const a = i / 72 * TAU; b.bar([Math.cos(a) * 15, 1, Math.sin(a) * 15], [Math.cos(a) * 15, 1.34, Math.sin(a) * 15], .01, 1); } b.torus('y', [0, .1, 0], 15.42, .07, 2, 72, 6);
    // 中央の台と、その周りの甲板室
    b.drum(0, 0, 1.3, 3.4, 4.4, 4.3, 1, 48); b.lat([[4.36, 2.5], [4.34, 2.75]], 3, 0, 0, 48, false); b.drum(0, 0, 3.4, 3.55, 4.6, 4.6, 1, 48); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; b.bar([Math.cos(a) * 4.5, 3.55, Math.sin(a) * 4.5], [Math.cos(a) * 4.5, 3.85, Math.sin(a) * 4.5], .012, 1); }
    // 煙突 2 本は左右に並ぶ（元の艦のとおり）。後ろに籠マスト、前に司令塔
    for (const z of [-1, 1]) at(b, -5.9, 1.4, z * 2.6, 0, b => funnel(b, 0, 0, 17, 3.1, 2.5)); at(b, -7.6, 1.35, 0, 0, b => cage(b, 0, 0, 24, 3.6, 1.9, 2)); at(b, 6.1, 1.4, 0, 0, b => { house(b, -3.4, 3.6, 0, 3.4, 5.4); house(b, -2.6, 2.6, 3.4, 6.2, 3.6); b.lat([[1.9, 6], [1.9, 9.4], [2.2, 9.5]], 1, 1, 0, 18); b.lat([[1.95, 8.2], [1.98, 8.9]], 3, 1, 0, 18, false); });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, r = 8; at(b, Math.cos(a) * r, deck(r) - .05, Math.sin(a) * r, -a, b => { house(b, -2.6, 2.6, 0, 2.7, 3.4, 1, { rail: i % 2 }); bits(b, 40 + i, 12, -2, 2, 2.7, -2.8, 2.8, .8); }); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .26; at(b, Math.cos(a) * 12.9, deck(12.9) + .05, Math.sin(a) * 12.9, -a + Math.PI / 2, b => boat(b, 0, 0, 0, 5)); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .1; at(b, Math.cos(a) * 11, deck(11) - .02, Math.sin(a) * 11, -a, b => bits(b, 60 + i, 26, -5, 6, 0, -6, 6)); at(b, Math.cos(a) * 14, deck(14), Math.sin(a) * 14, 0, b => { b.drum(0, 0, 0, 1.1, .6, .5, 2, 10); b.drum(1.6, 0, 0, 1.1, .6, .5, 2, 10); }); }
    // 船底の推進器 6 軸
    for (let i = 0; i < 6; i++) { const z = (i - 2.5) * 2.3, x = -Math.sqrt(Math.max(1, 13.4 ** 2 - z * z)); b.tube(x - .6, x + 3, -3.2, z, .1, .1, 17, 8); for (let k = 0; k < 4; k++) b.at(x - .6, -3.2, z, { rx: k / 4 * TAU }, b => b.quad([-.06, 0, -.1], [.06, 0, .1], [.1, .8, .22], [-.1, .8, -.2], 17)); }
  } };
  // 中央の巨砲 2 門（囲いから砲身だけが出る）
  G.pair = b => { b.drum(0, 0, 0, .5, 4.1, 4, 2, 40); for (const z of [-1.05, 1.05]) { b.fr(-2.6, 1.2, z - .7, z + .7, .5, -2.2, .8, z - .6, z + .6, 1.5, 2); b.tube(-2.4, 1.4, 1.5, z, .62, .56, 2, 20); b.tube(1.4, 5.4, 1.65, z, .5, .4, 2, 20); b.tube(5.4, 9.2, 1.72, z, .4, .32, 2, 20); b.tube(9.1, 9.6, 1.74, z, .4, .42, 2, 20); b.tube(9.6, 9.62, 1.74, z, .24, .24, 16, 16); } b.fr(-3.4, -2.2, -2, 2, .5, -3.2, -2.4, -1.8, 1.8, 2.2, 1); b.box(-2.3, -2.2, 1.7, 1.95, -1.5, 1.5, 3); };
  G.twin = b => { b.drum(0, 0, 0, .14, 1.75, 1.75, 2, 32); b.prism([[-1.7, .14], [1, .14], [1.5, .42], [.95, .96], [-1.35, .96], [-1.7, .75]], 1.5, 1, .2); for (const z of [-.55, .55]) { b.box(.9, 1.5, .32, .72, z - .22, z + .22, 7); b.tube(1.2, 1.9, .52, z, .2, .19, 1, 14); b.tube(1.9, 3.3, .52, z, .155, .13, 2, 14); b.tube(3.3, 5, .52, z, .13, .09, 2, 14); b.tube(4.96, 5.14, .52, z, .11, .115, 2, 14); b.tube(5.14, 5.15, .52, z, .065, .065, 16, 12); } b.at(-.9, .7, 0, { ry: Math.PI / 2 }, b => b.tube(-1.75, 1.75, 0, 0, .09, .09, 2, 10)); at(b, 0, .96, 0, 0, b => bits(b, 78, 14, -2.6, 1.6, 0, -3, 3, .8)); };
  D['x:pair'] = { t: 'x:pair', n: '中央砲', cat: '規格外', k: 'gun', tier: 9, cal: 190, brl: 2, m: 2e3, bk: 0, mz: 9.6, hz: 1.74 }; D['x:twin'] = { t: 'x:twin', n: '砲塔', cat: '規格外', k: 'gun', tier: 9, cal: 98, brl: 2, m: 900, bk: 0, mz: 5.1, hz: .52 };
  function design() { const d = Ship.blank('f:kary'), P = Ship.part; Object.assign(d.h, { sl: S, sw: S, sh: S }); d.c = { pat: 0, col: '#4e5553' }; d.n = 'カリュブディス'; d.p = Array.from({ length: 6 }, (_, i) => { const a = (i + .5) / 6 * TAU, r = 11.1; return { ...P('x:twin', Math.cos(a) * r * S, (deck(r) - .03) * S, Math.sin(a) * r * S, { s: S, yaw: ((a * 57.2958 + 180) % 360) - 180 }), tg: `第 ${i + 1} 砲塔` }; }); d.p.push({ ...P('x:pair', 0, 3.4 * S, 0, { s: S }), tg: '中央砲' }); return d; }
  const drawing = Hydra.lineArt(() => [[W.shape({ t: 'f:kary', q: {} }).g, 0, 0, 0, 0, 1], ...design().p.map(p => [W.shape(p).g, p.x / S, p.y / S, p.z / S, -p.yaw, 1])], 74, { v: [[1, .56, .34, .26], [2, .53, .3, .73]], y0: .7 });
  return { design, drawing, S, R: R * S };
})();
