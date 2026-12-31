// 難しさ・自艦の被害・電子戦（囮、電波妨害）。battle.js から呼ぶ
const DFS = [
  { n: '低', dm: .55, hp: .85, rt: 1.22, ft: .55, heal: 3, sc: .7, dc: .95, co: 36, t: '敵弾の威力が低く、弾着予測から弾着までの時間が長い' },
  { n: '標準', dm: 1, hp: 1.18, rt: 1, ft: 1, heal: 2, sc: 1, dc: .84, co: 42, t: '' },
  { n: '高', dm: 1.4, hp: 1.38, rt: .88, ft: 1.4, heal: 1, sc: 1.4, dc: .72, co: 50, t: '敵弾の威力が高く、応急修理は 1 回。評定点は 1.4 倍' }];
const DF = () => DFS[S.df ?? 1] || DFS[1];
const Sys = K => {
  const { W, fx, clamp, rnd, wrap, mix, loc, say, chat, after, inbound, tb, brg } = K, ND = ['前部', '中部', '後部'];
  // ───────── 被害：場所ごとに火災・浸水・故障が出て、応急班が直していく
  const fresh = () => ({ acc: 0, t0: -9, f: [], fl: 0, sd: 1, ls: 0, gun: 0, vls: 0, rud: 0, rdr: 0, eng: 0, n: 0 });
  const gw = t => K.P && K.P.air ? t.replace('主砲', '機関砲') : t; // 空母には主砲が無い
  const NG = {
    gun: ['主砲、使用不能。旋回装置の故障。', '主砲、給弾停止。復旧にかかります。', '主砲、使用不能。給弾装置の故障。'], vls: ['VLS、電源喪失。発射不能。', 'VLS、管制盤に異常。再起動します。', 'VLS、発射不能。電源を確認中。'],
    rud: ['舵、故障！　舵、利きません！', '舵故障。応急操舵、配置につけ。'], rdr: ['対空レーダー、使用不能。予備に切り替えます。', 'マストに被弾。レーダー、映像が出ません。'], eng: ['2 番主機、停止。速力、低下します。', '機械室に煙。1 番軸、停止します。', '右舷機、停止。左舷だけで走ります。']
  }, OK = { gun: '主砲、復旧。射撃用意よし。', vls: 'VLS、復旧。発射用意よし。', rud: '応急操舵、配置よし。舵、復旧。', rdr: '対空レーダー、復旧。映像、良好。', eng: '主機、再起動。全力発揮可能。' }, WH = { gun: '射撃員', vls: '射管員', rud: '操舵員', rdr: '電測員', eng: '操縦室' }, TM = { gun: 9, vls: 12, rud: 7, rdr: 13, eng: 15 };
  const deck = (l, w) => { try { const q = Ship.drop(K.P.s, l, w); return typeof q === 'number' ? q : 9; } catch { return 9; } };
  function fire(l, hd) { const P = K.P, D = P.dm; if (D.f.length >= 4) return; const x = l * P.L, z = rnd(-.2, .2) * P.B; D.f.push({ x, z, y: clamp(deck(x, z), 4, 24), t: rnd(20, 27) * DF().ft, k: .8 }); const dk = 1 + (Math.random() * 3 | 0); chat('fire', 9, '応急指揮所', [[`火災、火災。${ND[hd]}第 ${dk} 甲板。防火部署、発動。`, `${ND[hd]}第 ${dk} 甲板で火災。応急班、現場へ。`, `${ND[hd]}第 ${dk} 甲板、B 火災。初期消火、実施中。`][D.n % 3]]); }
  function flood(l, w, v) { const P = K.P, D = P.dm, a = D.fl, I = IN(); if (I) v *= clamp(YIn.gapAt(I, l) / 130, .5, 2); D.fl = Math.min(1, D.fl + v * DF().ft); D.sd = a > .15 ? D.sd : w > 0 ? 1 : -1; chat('flood', 9, '応急指揮所', [`${w > 0 ? '右' : '左'}舷${ND[l > .16 ? 0 : l < -.16 ? 2 : 1]}に浸水。防水部署、発動。${a > .15 ? '傾斜、増大！' : '隔壁閉鎖よし。'}`]); }
  // 設計した艦：当たった所にある部屋で、壊れる物が決まる
  const IN = () => { const y = K.P && K.P.s && K.P.s.d.yd; return y && y.q && y.q.in || null; };
  const RM = { eng: ['機関室に被弾。主機、停止。', '機関室に煙。機関室員、退避。'], gen: ['発電機室に被弾。VLS、電源喪失。', '発電機室、停止。予備電源に切り替える。'], mag: ['弾薬庫の隣接区画で火災。弾薬庫、注水始め。', '弾薬庫、温度上昇。注水始め。'], fuel: ['燃料タンクに引火。防火部署、発動。'], cic: ['CIC に被弾。予備の管制装置に切り替える。', 'CIC、表示装置が停止。復旧にかかる。'], dc: ['応急指揮所に被弾。指揮を後部に移す。'], crew: ['居住区で火災。応急班、現場へ。'] };
  function room(I, l, hd, dmg, kd, sure, up) {
    const P = K.P, D = P.dm, q = YIn.at(I, l, sure ? up : kd !== 'to' && Math.random() < .5), pk = L => L[Math.random() * L.length | 0], w = q && RM[q[0]], sh = q ? (q[2] - q[1]) / Math.max(1, YIn.sum(I, q[0])) : 0, set = (k, t = 1) => { if (D[k] > 0) return 0; D[k] = TM[k] * DF().ft * t; D['T' + k] = D[k]; return 1; };
    const Y = P.s.d.yd, A = Y && YArm.of(Y), keep = q && A ? q[0] === 'cic' || q[3] && q[0] === 'dc' ? YArm.cut(YArm.th(A.b)) : YArm.cut(YArm.th(A.s[YArm.seg(l)])) : 1; if (q && (sure ? keep < .45 : Math.random() > keep + .25)) { chat('armr', sure ? 0 : 9, '応急指揮所', ['装甲で阻止。区画内、異状なし。']); return '装甲で阻止。'; }
    if (!q) { if (Math.random() < .35) fire(l, hd); else chat('void', 9, '応急指揮所', ['空所に被弾。損害、軽微。']); return; } if (!sure && Math.random() < .34) return fire(l, hd);
    if (q[0] === 'eng') { if (!set('eng')) return fire(l, hd); D.es = sh; say('応急指揮所', sh > .95 ? pk(w) : `機関室に被弾。出力、${Math.round((1 - sh) * 100)}% に低下。`); }
    else if (q[0] === 'gen') { if (!set('vls', sh > .95 ? 1.3 : .7)) return fire(l, hd); if (sh > .95) set('rdr', .8); say('応急指揮所', sh > .95 ? '発電機室に被弾。艦内、電源喪失。' : w[0]); }
    else if (q[0] === 'mag') { if ((sure ? keep > .7 : Math.random() < .2 * keep) && P.hp > P.max * .25) { P.hp -= P.max * .08; const [x, y, z] = loc(P, l * P.L, 6, 0); fx.boom(x, y, z, 1.6); Snd.at('boom', x, z, 1.6); W.shake = Math.max(W.shake, 1.4); fire(l, hd); fire(l + .04, hd); say('応急指揮所', '弾薬庫で誘爆。隣接区画への延焼を防げ。'); return '弾薬庫で誘爆。'; } if (!sure && l > 0 && A && Math.random() > YArm.cut(YArm.th(A.t)) || !set(l > 0 ? 'gun' : 'vls')) return fire(l, hd); say('応急指揮所', pk(w)); }
    else if (q[0] === 'fuel') { fire(l, hd); const f = D.f.at(-1); if (f) f.t *= 1.7; D.fu = (D.fu ?? I.fuel) * .75; say('応急指揮所', pk(w)); }
    else if (q[0] === 'cic') { if (!set('rdr')) return fire(l, hd); say('CIC', pk(w)); Snd.play('radiox'); }
    else if (q[0] === 'dc') { D.dcx = 16; say('応急指揮所', pk(w)); } else { fire(l, hd); D.dcx = Math.max(D.dcx || 0, 6); }
  }
  // 設計室の「被弾」：当たった部屋で起きる事を、必ず起こす。部屋の無い所は浸水する
  function demo(l, up) { const I = IN(), hd = l > .16 ? 0 : l < -.16 ? 2 : 1; if (!I) return ''; if (!YIn.at(I, l, up)) { flood(l, 1, .34); return ''; } return room(I, l, hd, 90, 'ms', 1, up) || ''; }
  const DN = { gun: '主砲', vls: 'VLS', rud: '舵', rdr: 'レーダー', eng: '機関' };
  function casualty(dmg, x, z, kd) {
    const P = K.P, B = K.B, D = P.dm; if (!D || P.hp <= 0) return; D.acc += dmg; const c = Math.cos(P.h), s = Math.sin(P.h), dx = x - P.x, dz = z - P.z, l = clamp((dx * c + dz * s) / P.L, -.44, .44), w = -dx * s + dz * c;
    if (kd === 'to' && dmg > 30) { flood(l, w, .5); D.acc = 0; D.t0 = B.t; return; } if (D.acc < P.max * .055 || B.t - D.t0 < 5) return; D.acc = 0; D.t0 = B.t; D.n++; const hd = l > .16 ? 0 : l < -.16 ? 2 : 1, r = Math.random(), I = IN(); if (I) { if (dmg > 90 && Math.random() < .5) flood(l, w, .28); if (l < -.42 && r < .5 && !(D.rud > 0)) { D.rud = D.Trud = TM.rud * DF().ft; say(WH.rud, NG.rud[Math.random() * 2 | 0]); return; } return room(I, l, hd, dmg, kd); }
    const k = hd === 0 ? (r < .36 ? 'gun' : r < .56 ? 'vls' : 0) : hd === 1 ? (r < .3 ? 'rdr' : r < .5 ? 'eng' : 0) : (r < .36 ? 'rud' : r < .56 ? 'eng' : 0);
    if (dmg > 90 && Math.random() < .5) flood(l, w, .28); if (!k || D[k] > 0) return fire(l, hd); D[k] = TM[k] * DF().ft; D['T' + k] = D[k]; K.rec(DN[k] + '故障'); say(WH[k], gw(NG[k][Math.random() * NG[k].length | 0])); if (k === 'rdr') Snd.play('radiox');
  }
  function mend() { const D = K.P.dm; for (const f of D.f) f.l && W.lampOff(f.l); D.f = []; D.fl *= .15; for (const k in TM) D[k] = Math.min(D[k], .1); D.dcx = 0; }
  function hull(dt) {
    const P = K.P, B = K.B, D = P.dm; if (!D) return; const q = 1 - P.hp / P.max; P.s.mat.userData.u.uChar.value += (clamp((q - .15) * .5, 0, .38) - P.s.mat.userData.u.uChar.value) * dt; if (B.cine) return; const I = IN(), rk = I ? YIn.fix(I) * (D.dcx > 0 ? .5 : 1) : 1; if (D.dcx > 0) D.dcx -= dt; if (I && I.own) { const a = D.fu ?? I.fuel; D.fu = Math.max(0, a - dt * Math.pow(clamp(P.v / Math.max(6, P.c.kn * 1.45 * (K.M.kn || 1)), 0, 1), 3)); if (a > 60 && D.fu <= 60) chat('fu1', 0, '操縦室', ['燃料、残り 1 分。減速を具申します。']); if (a > 0 && D.fu <= 0) say('操縦室', '燃料、欠乏。片軸運転に切り替えます。'); }
    for (const k in TM) if (D[k] > 0) { D[k] -= dt * rk; if (D[k] <= 0) { D[k] = 0; if (!B.over) { K.rec(DN[k] + '復旧'); chat('ok' + k, 0, WH[k], [gw(OK[k])]); } } }
    for (let n = D.f.length - 1; n >= 0; n--) { const f = D.f[n]; f.t -= dt * rk; const [x, y, z] = loc(P, f.x, f.y, f.z), k = clamp(f.t / 6, .25, 1); if (Math.random() < dt * 17) { fx.burn(x + rnd(-3, 3), y, z + rnd(-3, 3), .34 * k); } if (Math.random() < dt * 9) fx.puff(x, y + 5, z, W.C.dark, rnd(5, 9) * k, rnd(3.5, 6), rnd(7, 12)); if (!f.l) f.l = W.lamp(x, y + 7, z, 95, [1.5, .62, .16]); Object.assign(f.l, { x, y: y + 7, z, k: k * (.75 + .25 * Math.sin(B.t * 13 + n) * Math.sin(B.t * 7.7)) * (B.night ? 1 : .5) }); if (!B.over && P.hp > P.max * .07) P.hp -= .75 * dt * DF().dm; if (f.t <= 0) { W.lampOff(f.l); D.f.splice(n, 1); if (!D.f.length && !B.over) K.rec('鎮火'); if (!D.f.length && !B.over) chat('out', 0, '応急指揮所', ['鎮火。残り火を確認中。', '火災、鎮火。負傷者を士官室へ搬送。', '火災、鎮圧。残り火を確認中。']); } }
    if (D.fl > 0) { const a = D.fl; D.fl = Math.max(0, D.fl - dt * .013 * rk); if (a > .1 && D.fl <= .1 && !B.over) K.rec('排水終了。傾斜復元'); if (a > .1 && D.fl <= .1 && !B.over) chat('dry', 0, '応急指揮所', ['排水終わり。傾斜、復元。', '浸水、止まった。排水終わり。']); } D.ls += (D.sd * D.fl * .13 - D.ls) * Math.min(1, dt * .45);
  }
  const speed = () => { const D = K.P.dm; return D ? (1 - .32 * D.fl) * (D.eng > 0 ? D.es ? Math.max(.34, Math.pow(1 - .97 * D.es, .33)) : .62 : 1) * (D.fu === 0 ? .6 : 1) : 1; };
  // 計器の下に出す短い一覧
  function list() { const D = K.P && K.P.dm, o = []; if (!D) return o; for (const [k, n] of [['gun', gw('主砲')], ['vls', 'VLS'], ['rud', '舵'], ['rdr', 'レーダー'], ['eng', '機関']]) if (D[k] > 0) o.push(`${n}　復旧まで ${Math.ceil(D[k])} 秒`); if (D.f.length) o.push(`火災 ${D.f.length}`); if (D.fu < 60) o.push(D.fu > 0 ? `燃料 残り ${Math.ceil(D.fu)} 秒` : '燃料切れ'); if (D.fl > .1) o.push(`浸水　${D.sd > 0 ? '右' : '左'}へ ${Math.max(1, Math.round(Math.abs(D.ls) * 57.3))} 度`); return o; }

  // ───────── 囮：ロケットで上げた銀紙の雲へ、誘導弾を引き付ける
  let cl = [], air = []; const reset = () => { cl = []; air = []; };
  function cloud(a, n, o = {}) { for (let i = 0; i < n; i++) after(i * .13, () => { if (!a || a.gone) return; const h = a.h + (i % 2 ? 1 : -1) * (.75 + .55 * (i >> 1)) + rnd(-.08, .08), D = rnd(125, 175) + (o.d || 0); air.push({ sx: a.x, sz: a.z, x: a.x + Math.cos(h) * D, z: a.z + Math.sin(h) * D, t: 0, own: a === K.P || a === K.A }); fx.muzzle(a.x + Math.cos(h) * 6, 12, a.z + Math.sin(h) * 6, Math.cos(h), Math.sin(h), .5); Snd.at('msl', a.x, a.z, .5); }); }
  // 弾を外れた先へ飛ばす
  function lure(m, x, z) { m.lost = 1; m.at = { x, z, y: 26, vx: 0, vz: 0 }; m.eng = 9; m.pop = 0; }
  function decoy() {
    const P = K.P, B = K.B; if (B.over || B.cine || P.dcd > 0 || !(P.chn > 0)) return; if (K.M.dec) return K.M.dec(); const fishy = K.tp.filter(t => t.foe && !t.dec && Math.hypot(t.x - P.x, t.z - P.z) < 1700), inb = inbound().filter(m => !m.lost && !(m.at && m.at !== P) && Math.hypot(m.x - P.x, m.z - P.z) < 2300); P.chn--; P.dcd = P.dcm = 10; Snd.play('click');
    if (fishy.length && !inb.length) { const h = P.h + Math.PI + rnd(-.5, .5), x = P.x + Math.cos(h) * 210, z = P.z + Math.sin(h) * 210; fx.splash(x, z, 1.6); let n = 0; fishy.forEach(t => { const d = Math.hypot(t.x - P.x, t.z - P.z); if (d > 170 && Math.random() < DF().dc) { t.dec = 1; t.tg = { k: 'p', x, z, vx: 0, vz: 0, y: 0 }; n++; } }); say('ソーナー', n ? `デコイ、作動。魚雷 ${n} 本、デコイに向かう！` : 'デコイ、間に合いません！　魚雷、至近！'); if (n) UI.mark('魚雷を欺瞞', 1); return; }
    cloud(P, 4); if (Math.random() < .5 || !inb.length) chat('chaff', 8, '電子戦員', [[[K.GO(), 'EA 攻撃始め。チャフ、発射始め。'], ['電子戦員', 'チャフ、展張。左右両舷。']], 'チャフ、発射。展張よし。']); after(.75, () => { let n = 0; if (K.B !== B || !K.P) return; for (const m of inb) { if (m.dead) continue; const d = Math.hypot(m.x - P.x, m.z - P.z), p = d < 420 ? .12 : d < 1900 ? DF().dc : .35; if (Math.random() < p) { const c = air.length ? air[Math.random() * air.length | 0] : { x: P.x + 150, z: P.z + 150 }; lure(m, c.x, c.z); n++; } } if (n) { B.dcy = (B.dcy || 0) + n; B.score += 30 * n; UI.mark(`欺瞞 ${n}`, 1); chat('lure', 5, 'CIC', [`欺瞞成功。${n} 発、チャフに向かう。迎撃は、残りに集中。`, `目標 ${n}、針路が逸れた。チャフを追っている。`]); } });
  }
  const ready = () => { const P = K.P; if (!P || P.dcd > 0 || !(P.chn > 0)) return 0; if (K.M.decOk) return K.M.decOk(); for (const m of K.ms) if (!m.own && !m.lost && !(m.at && m.at !== P)) { const d = Math.hypot(m.x - P.x, m.z - P.z); if (d > 430 && d < 1800) return 1; } for (const t of K.tp) if (t.foe && !t.dec) { const d = Math.hypot(t.x - P.x, t.z - P.z); if (d > 180 && d < 1100) return 1; } return 0; };
  function step(dt) {
    const P = K.P, B = K.B; hull(dt); if (B.over && B.own) return; P.dcd = Math.max(0, (P.dcd || 0) - dt);
    for (let n = air.length - 1; n >= 0; n--) { const c = air[n], T = .8; c.t += dt; if (c.t < T) { const u = c.t / T, x = mix(c.sx, c.x, u), z = mix(c.sz, c.z, u), y = 12 + 60 * u - 28 * u * u; fx.trail(x, y, z, 1, .5); continue; } if (!c.b) { c.b = 1; fx.burst(c.x, 44, c.z, .35); for (let i = 0; i < 7; i++) fx.puff(c.x + rnd(-14, 14), 42 + rnd(-8, 8), c.z + rnd(-14, 14), W.C.white, 13, 9, rnd(-3, -1)); } c.x += 4 * dt; c.z += 2.4 * dt; if (Math.random() < dt * 26) fx.dot(c.x + rnd(-26, 26), 44 - c.t * 2 + rnd(-10, 10), c.z + rnd(-26, 26), [3, 3, 2.7], 1.6, .06); if (Math.random() < dt * 2.4) fx.puff(c.x + rnd(-20, 20), 40 - c.t * 2, c.z + rnd(-20, 20), W.C.white, 12, 5, -2); if (c.t > 13) air.splice(n, 1); }
    if (B.over || B.cine) return;
    // 逆探と電波妨害
    for (const m of K.ms) { if (m.own || !m.sk || m.lost || (m.at && m.at !== P)) continue; const d = Math.hypot(m.x - P.x, m.z - P.z); if (!m.es && d < 3100) { m.es = 1; chat('esm', 34, '電子戦員', [`ES 探知、${brg(m.x, m.z)}。対艦誘導弾のシーカー波！`, `ES 探知、${tb(m.x, m.z)} 度。照準されている！`, [['電子戦員', `ES 探知、方位 ${tb(m.x, m.z)}。シーカー波。`], [K.GO(), 'EA 攻撃始め。']]]); } if (!m.ec && d < 1450) { m.ec = 1; if (!(P.dm && P.dm.rdr > 0) && Math.random() < .13) { const a = Math.atan2(m.dz, m.dx) + (Math.random() < .5 ? .3 : -.3); lure(m, m.x + Math.cos(a) * 2100, m.z + Math.sin(a) * 2100); chat('ecm', 12, '電子戦員', ['EA、有効。1 発、目標を失った。', '誘導弾 1、それた。電波妨害、続行。']); } } }
    // 敵艦も囮を上げる
    for (const e of K.E) { if (e.dead || (e.k !== 'm' && e.k !== 'l') || e === K.Y) continue; e.cht = (e.cht ?? rnd(0, 3)) - dt; if (e.cht > 0) continue; const L = K.ms.filter(m => m.own && !m.st && !m.nd && m.tg === e && !m.lost && Math.hypot(m.x - e.x, m.z - e.z) < 820); if (L.length < 2) continue; e.cht = rnd(15, 21); cloud(e, 4); let n = 0; for (const m of L) if (Math.random() < (e.ace ? .6 : .4)) { m.lost = 1; m.tg = { k: 'p', x: e.x + rnd(-150, 150), z: e.z + rnd(-150, 150), y: 30, hp: 1, vx: 0, vz: 0, r: 1, lure: 1 }; n++; } if (n) chat('fch', 16, 'CIC', [`敵艦、チャフ展張。${n} 発、逸れた。`, `敵、デコイを使用。${n} 発、外れます。`]); }
  }
  // 避けた向きの癖を数える（最後の敵が使う）
  function habit(dt) { const B = K.B, I = K.I; if (window.CSG && CSG.nm && CSG.ctl === 'jet') return; if (!B.adv || Math.abs(I.rud) < .45) return; const h = S.hb ||= [0, 0]; h[I.rud > 0 ? 1 : 0] += dt; }
  return { fresh, demo, casualty, mend, speed, list, decoy, ready, step, habit, reset, cloud, lure, get air() { return air; } };
};
