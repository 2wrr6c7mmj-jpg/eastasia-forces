// 特殊攻撃：敵艦と陸の目標に TOT、飛んでくる弾に AW AUTO、潜水艦に HATS。1 回押すと、ねらっている相手に合う物が始まる
const Coop = (() => {
  const { fx, clamp } = W, K = Battle.K, { rnd, wrap, after, loc, sm, mix, tb } = K, hyp = Math.hypot, $ = i => document.getElementById(i), MAX = 3, RE = 12;
  let open = 0, box = null, sig = '', hold = null, HS = [], rib = 0, last = 'tot', hk = '', ht = 0;
  const top = () => MAX + (K.P?.gx?.cmax || 0), TX = t => Battle.TX(t), TY = t => Battle.TY(t), TZ = t => Battle.TZ(t), gone = t => t.k === 'p' ? t.hp <= 0 : t.dead || t.gone, dist = (a, t) => hyp(TX(t) - a.x, TZ(t) - a.z);
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

  // ───────── 加わる味方と、ねらう相手
  const ships = () => { const A = K.A; return [...(A && !A.out && !A.tow && !A.hold && A.s.root.visible ? [A] : []), ...K.F.filter(f => f.nm && !f.dead && !f.lv && f.s && f.s.d), ...Mob.live().filter(a => a.s)].slice(0, K.M.team || 6).map(a => (a.fit || K.fitOut(a), a)); };
  const nm = a => a === K.A ? K.M.an || 'あきさめ' : a === K.P && !(window.CSG && CSG.on) ? 'いしづち' : a.tag || (a === K.P ? 'いしづち' : a.n.split(' ')[0]), cn = t => window.CSG && CSG.on ? t.replace('パイク', 'マレット').replace('ウィロー', 'アスペン') : t, cs = a => a === K.A ? (K.M.an || 'あきさめ') + ' 艦長' : a.tag || a.n, cls = a => a.s.d.h.id.replace('L-', '');
  const surf = () => K.E.filter(e => !e.dead && !e.gone && !e.hid && !e.tru && !e.dying && e !== K.Y && 'sml'.includes(e.k)), subs = () => K.E.filter(e => e.k === 'u' && !e.dead && e.det >= 1);
  // 水上の目標：ねらっている敵か規格外艦の弱点。無ければ、いちばん近い敵
  function mark() { const l = K.B.lock; if (l && !gone(l) && (l.k === 'p' || 'smlf'.includes(l.k))) return l; const g = Battle.strikeAt(); if (g && !gone(g) && !g.tru) return g; const p = K.B.tg.find(t => t.k === 'p'); if (p && !surf().length) return p; return surf().sort((a, b) => dist(K.P, a) - dist(K.P, b))[0] || p || null; }
  const inb = () => K.ms.filter(m => !m.own && !m.dead && !m.lost && hyp(m.x - K.P.x, m.z - K.P.z) < 3600), air = () => K.E.filter(e => e.k === 'a' && !e.dead && !e.hid && e !== K.Y && hyp(e.x - K.P.x, e.z - K.P.z) < 2600).concat(Mob.A.filter(p => p.o === 'e' && !p.dead && hyp(p.x - K.P.x, p.z - K.P.z) < 1700).slice(0, 5));
  const sub = () => { const l = K.B.lock; return l && l.k === 'u' && !l.dead ? l : subs().sort((a, b) => hyp(a.ex - K.P.x, a.ez - K.P.z) - hyp(b.ex - K.P.x, b.ez - K.P.z))[0]; };
  const KIND = {
    tot: { n: 'TOT', l: 'TOT', d: '味方と同時に当てる', un: 1, why: () => { const m = mark(); return !m ? '撃てる敵がいない' : dist(K.P, m) > 4200 ? '敵が遠すぎる' : ships().length || K.B.stk ? '' : K.P.air ? K.P.air.idle() ? '' : '攻撃機を準備中' : K.P.ml < 1 ? '誘導弾がない' : ''; } },
    aaw: { n: 'AW AUTO', l: 'AW\nAUTO', d: '全艦が自動で迎撃', un: 2, why: () => inb().length + air().length < 1 ? '飛んでくる弾がない' : K.M.aml && K.P.ml < 1 && !ships().length ? '誘導弾がない' : '' },
    hat: { n: 'HATS', l: 'HATS', d: 'ヘリで潜水艦を攻撃', un: 10, why: () => !subs().length ? '潜水艦の位置が不明' : '' }
  };
  const has = k => S.all || K.B.id >= KIND[k].un || [...S.ok, ...S.old?.ok || []].some(i => i >= KIND[k].un), kinds = () => Object.keys(KIND).filter(has), ready = () => { const B = K.B; return !!(B && !B.over && !B.cine && !B.M.quiet && B.co != null); };
  // いまの相手に合う 1 つ：弾が迫っていれば AW AUTO、潜水艦をねらっていれば HATS、ほかは TOT
  function best() { const l = K.B.lock, a = inb(), d = Math.min(9e9, ...a.map(m => hyp(m.x - K.P.x, m.z - K.P.z))), m = mark(), ok = k => k && has(k) && !KIND[k].why(); return [a.length > 3 || a.length > 1 && d < 1100 ? 'aaw' : 0, l && l.k === 'u' ? 'hat' : 0, l && l.k === 'a' && !a.length ? 'aaw' : 0, m ? 'tot' : 0, 'hat', 'aaw'].find(ok) || null; }
  // 押す前の 1 行：誰が何をするか
  function who(k) { if (k === 'hat') return 'ヘリ 2 機が、両側から魚雷を落とす'; const L = ships().map(nm), n = L.length, j = K.P.air ? K.P.air.idle() ? '攻撃隊' : '' : K.B.stk ? cn('パイク') : ''; if (k === 'aaw') return n ? '全部の艦で、飛んでくる弾を撃ち落とす' : '飛んでくる弾を、自動で撃ち落とす'; const w = n > 2 || n > 1 && j ? `${L[0]}など ${n} 隻` : L.join('、'); return w && j ? `${w}、${j}と同時に当てる` : w || j ? `${w || j}と同時に当てる` : '誘導弾を全部同時に当てる'; }

  // ───────── 映像。設定で切れる。どこを押しても自分の艦に戻る
  const film = () => S.spm !== 0, narrow = () => VW() < VH(), cut = (T, m, f, o) => ({ t: 0, T, m, f, ...o }), chain = L => { L = L.filter(Boolean); L.forEach((x, i) => { x.nx = L[i + 1] || null; }); return L[0] || null; };
  const play = x => { if (x && K.B && !K.B.cine && !K.B.over && !(window.CSG && CSG.ctl === 'jet')) K.B.ins = x; };
  // カメラが島や岸壁の中に入らない向き
  const clear = (x, z) => W.isl.every(m => { const o = m.userData; return hyp(x - o.x, (z - o.z) * (o.e || 1)) > o.r * .85 + 25; }) && !(K.M.port && x < Port.QX + 60) && !(Land.on && Land.sd(x, z) > -30), way = (x, z, D, L) => L.find(b => [.72, 1].every(u => clear(x + Math.cos(b) * D * u, z + Math.sin(b) * D * u)));
  // 撃つ艦：撃つ舷の斜め前から、低く見上げる。攻撃機が加わる時は、奥から手前へ越えていく
  function shipCut(a, g, T, o = {}) {
    const L = a.L * (a.sc || 1), sd = g ? Math.sin(Math.atan2(TZ(g) - a.z, TX(g) - a.x) - a.h) > 0 ? 1 : -1 : o.sd || 1, D = Math.max(70, L * 1.06), b0 = way(a.x, a.z, D, [a.h + sd * .3, a.h - sd * .3, a.h + sd * 2.7]); if (b0 == null) return null; const w = b0 - a.h, be = g ? Math.atan2(TZ(g) - a.z, TX(g) - a.x) : 0;
    return cut(T, 1.4, (q, l, u) => { const b = a.h + w - sd * u * .04, d = D * (1.05 - u * .08); q.set(a.x + Math.cos(b) * d, 5 + u * 1.5, a.z + Math.sin(b) * d); l.set(a.x, L * (o.up || .145), a.z); if (!narrow()) { const x = l.x - q.x, z = l.z - q.z; l.x += z * .2; l.z -= x * .2; } if (o.jet) for (const [f, s, y] of [[0, -16, 0], [-34, 20, 7]]) { const p = 470 - u * 430 - f, c = Math.cos(be), n = Math.sin(be); W.prop('ps', a.x - c * p - n * s, 92 + y, a.z - n * p + c * s, c, 0, n, 2.1, Math.sin(u * 3) * .1); } }, { o: a, a, cd: 1 });
  }
  // 当たる所：敵の横腹が見える斜め前から。弾は手前から飛び込む
  function hitCut(g, T) {
    const x0 = TX(g), z0 = TZ(g), p = g.k === 'p', fort = g.k === 'f', L = p ? 90 : (g.L || 80) * (g.sc || 1), a0 = Math.atan2(K.P.z - z0, K.P.x - x0), D = clamp(L * 1.85, 190, 400) * (narrow() ? 1 : 1.15), side = [g.h + 1.08, g.h - 1.08].sort((a, b) => Math.abs(wrap(a - a0)) - Math.abs(wrap(b - a0))), b0 = way(x0, z0, D, p || fort ? [a0 + .35, a0 - .35, a0] : [...side, a0 + .3, a0 - .3]); if (b0 == null) return null;
    let y0 = p ? Math.max(30, TY(g) + 24) : fort ? 60 : 16, i = 0; const Y = K.Y; if (Y && !Y.hid) while (i++ < 9 && Y.s && Y.s.root && K.inside(Y, x0 + Math.cos(b0) * D, y0, z0 + Math.sin(b0) * D, 24)) y0 += 34; if (i > 9) return null;
    return cut(T, narrow() ? 1.15 : 1.5, (q, l, u) => { const b = b0 + u * .12, d = D * (.96 + u * .1), k = sm(.34, .7, u), gy = p || fort ? TY(g) : 0, x = TX(g), z = TZ(g); q.set(x + Math.cos(b) * d, y0 + k * 18, z + Math.sin(b) * d); l.set(x, gy + mix(L * .09, narrow() ? 52 : 34, k), z); }, { o: { x: x0, z: z0 }, g });
  }
  function skip() { const B = K.B; if (!B || !B.ins) return false; if (B.ins.t < .25) return true; B.ins = null; return true; }

  // ───────── 加わる味方の札と、結果の帯
  const sil = c => { const i = c.id ? UI.sil(c.id) : -1; if (i >= 0) { const e = el('i', 'sil'); e.style.setProperty('--p', `${i / 19 * 100}%`); return e; } const e = el('i', 'ic'); e.append(Pad.icon(c.ic || 'ssm', 1.1)); return e; };
  function cards(L, a) { const e = $('spc'); if (!L) { e.hidden = true; return; } e.replaceChildren(...L.slice(0, 4).map(c => { const d = el('div', (c.a && c.a === a ? 'on' : '') + (c.v ? '' : ' s')), p = el('p'); const s = el('small'); s.append(c.t + (c.v ? ' ' : '')); if (c.v) s.append(el('b', 'num', c.v)); p.append(el('b', '', c.n)); if (c.v) p.append(s); d.append(sil(c), p); return d; }), ...(L.length > 4 ? [el('em', '', `ほか ${L.length - 4}`)] : [])); e.hidden = false; }
  function strip(Q, h, n, name, res, more, T = 2.6) { const e = $('spr'), k = [h, n, name, res, more].join('|'); rib = Math.max(rib, T); if (e.dataset.k === k && !e.hidden) return; e.dataset.k = k; const a = el('div', 'a'), b = el('div', 'b'), v = el('b', 'num', h); if (n != null) v.append(el('i', '', '/'), String(n)); a.append(el('small', '', Q.k === 'aaw' ? '撃墜' : '命中'), v); b.append(Wrap.put(el('small'), name, Wrap.parts(name).flatMap(q => q.split(/(?<=級)(?=.)/))), Wrap.put(el('b'), res)); if (more) b.append(Wrap.put(el('p'), more)); e.replaceChildren(a, b); e.hidden = false; $('hud').classList.add('res'); }

  // ───────── TOT：撃つ時刻をずらし、全部の弾を同じ瞬間に当てる
  const RUN = {
    tot(Q) {
      const B = K.B, P = K.P, g = Q.g = mark(), sh = ships(), jet = B.stk && !P.air, D = dist(P, g), far = Math.max(D, ...sh.map(a => dist(a, g))), nP = P.air ? 0 : Math.min(sh.length ? 4 : 8, P.ml | 0), T = clamp(Math.max(far / 400 + 2.9, nP ? D / 420 + 2.5 + nP * .25 : 0, jet ? 7.6 + Math.max(0, D - 1250) / 400 : 0, P.air ? 8.5 : 0), 5.8, 12), tot = B.t + T;
      const near = g.k === 's' ? surf().filter(e => e !== g && e.k === 's' && hyp(e.x - g.x, e.z - g.z) < 1300).slice(0, 2) : [], R = B.ST = { tg: g, gs: [g, ...near], t0: B.t, tot, T, lost: 0, hit: 0, n: 0, sy: 0 };
      const fire = (a, t, n, dmg) => { for (let i = 0; i < n; i++) after(t + i * .24, () => { if (K.B !== B || B.over || a.dead || a === P && P.ml < 1) return; const q = R.gs[i % R.gs.length], tg = gone(q) ? R.gs.find(e => !gone(e)) : q; if (!tg) return; if (a === P) P.ml--; R.n++; K.asm(a, tg, { tot: tot + rnd(-.18, .18), dmg, vmx: 480 }); if (B.ins && B.ins.a === a) { const f = a.fit.s, p = loc(a, f.x, f.y + 1.8, 0); fx.deck(...p, a.h, 60); } }); };
      const two = !B.film1 && sh.length > 1, F = sh.slice(0, two ? 2 : 1), t1 = F.length ? two ? [1.25, 1.1] : [1.5] : nP ? [1.5] : [], show = F.length ? F : nP ? [P] : [], num = a => a === K.A ? 4 : a.mob ? 2 : 3; let t = .5, back = .5 + t1.reduce((a, b) => a + b, 0);
      if (!Q.film) back = 1; const X = show.map((a, i) => shipCut(a, g, t1[i], { jet: jet && !i })); show.forEach((a, i) => { const t0 = a === P ? .75 : Math.max(t + .2, T - dist(a, g) / 172); fire(a, t0, a === P ? nP : num(a), a === K.A || a === P ? 230 : 130); t += t1[i]; });
      for (const a of sh) if (!F.includes(a)) fire(a, Math.max(.6 + rnd(0, .5), T - dist(a, g) / 172), num(a), 130); if (F.length && nP) fire(P, back + .1, nP, 230); if (jet) { K.jets(g, R); R.n += 4; } if (P.air) R.air = P.air.joint(g, tot);
      Q.L = [...sh.map(a => ({ a, id: cls(a), n: nm(a), t: '誘導弾', v: num(a) })), ...(jet ? [{ ic: 'wng', n: cn('パイク'), t: '攻撃機', v: 2 }] : []), ...(R.air ? [{ ic: 'wng', n: '攻撃隊', t: '誘導弾', v: R.air }] : []), ...(nP && !F.length ? [{ a: P, id: cls(P), n: nm(P), t: '誘導弾', v: nP }] : [])];
      const f = chain(X); if (Q.film && f) after(.5, () => { if (B.SP === Q) { B.film1 = 1; play(f); } });
      // 呼び方：何々級 → 敵巡洋艦、連邦の何々・敵の何々 → 敵何々、名前だけの物（敵隊長艦、砲台など）→ そのまま
      const gn = g.n || '敵艦', what = g.k === 'p' ? g.n || '弱点' : /級/.test(gn) ? '敵' + gn.split('級').pop().replace(/^改/, '') : /^(連邦|敵)の/.test(gn) ? '敵' + gn.replace(/^(連邦|敵)の/, '') : gn;
      return F.length ? [['砲術士', `各艦、「いしづち」。目標、${what}。TOT、${Math.round(T)} 秒後。`], [cs(F[0]), `${nm(F[0])}、了解。ブルドッグ、${num(F[0])}。`]] : [['砲術士', `目標、${what}。TOT、${Math.round(T)} 秒後。攻撃始め。`], ['CIC', 'SSM、発射。全弾、正常飛行。']];
    },
    // AW AUTO：決めた時間、全部の艦が来る弾と敵機を自動で撃ち続ける
    aaw(Q) {
      const B = K.B, L = Q.arm = [K.P, ...ships()].filter(a => a.fit && a.fit.v && a.fit.v.length); Q.T = 9; Q.q = .55; Q.i = 0; Q.idle = 0; Q.all = new Set(); B.aw = Q.T; Q.L = L.map(a => ({ a, id: cls(a), n: nm(a) })); const a = L[0], b = L[1];
      const f = chain([a && shipCut(a, null, b && !B.film2 ? 1.25 : 1.5, { up: .24, sd: Math.random() < .5 ? 1 : -1 }), b && !B.film2 && shipCut(b, null, 1.15, { up: .24 })]); if (Q.film && f) after(.45, () => { if (B.SP === Q) { B.film2 = 1; play(f); } });
      return b ? [['砲術士', `全艦、${nm(K.P)}。AW AUTO。向かってくる弾は、自動で撃て。`], [cs(b), `${nm(b)}、AW AUTO。バーズ・アウェイ。`]] : [['砲術士', 'AW AUTO。向かってくる弾は、自動で撃て。'], ['CIC', 'AW AUTO、作動。']];
    },
    // HATS：ヘリが空中で止まって魚雷を落とし、決めた方位へ走らせる
    hat(Q) {
      const B = K.B, P = K.P, u = Q.u = sub(), be = Math.atan2(u.ez - P.z, u.ex - P.x); Q.n = 4; Q.fall = []; Q.ln = []; Q.T = 7; HS = [1, -1].map((s, i) => { const a = way(u.ex, u.ez, 290, [be + Math.PI + s * 1.15, be + Math.PI + s * .5, be + s * 1.1]) ?? be + Math.PI + s * 1.15, c = Math.cos(a), n = Math.sin(a); return { x: u.ex + c * 450, z: u.ez + n * 450, sx: u.ex + c * 450, sz: u.ez + n * 450, gx: u.ex + c * 290, gz: u.ez + n * 290, h: a + Math.PI, y: 46, r: rnd(6), g: 0, t: 0, i, B }; });
      [1.5, 1.62, 1.98, 2.1].forEach((t, i) => after(t, () => { const h = HS[i % 2]; if (B.SP !== Q || !h) return; Q.fall.push({ x: h.x + Math.cos(h.h) * 2, z: h.z + Math.sin(h.h) * 2, y: h.y - 3, v: 6, h, t: 0 }); Snd.at('clunk', h.x, h.z, .7); })); Q.L = [1, 2].map(i => ({ ic: 'hel', n: cn(`ウィロー 7${i}`), t: '魚雷', v: 2 }));
      const H = HS[0]; if (Q.film) after(.6, () => { if (B.SP === Q) play(cut(2.3, 1.15, (q, l, k) => { const a = H.h + 2.3 - k * .22, D = 44 - k * 4; q.set(H.x + Math.cos(a) * D, 5.5, H.z + Math.sin(a) * D); l.set(H.x + Math.cos(H.h) * 5, mix(H.y + 2.5, 9, sm(.42, .85, k)), H.z + Math.sin(H.h) * 5); }, { o: H, cd: 1 })); });
      return [['砲術士', `ウィロー、「いしづち」。潜水艦、方位 ${tb(u.ex, u.ez)}。HATS、始め。`], ['ウィロー 71', 'ウィロー 71、ホバリングよし。魚雷、投下。']];
    }
  };
  // 攻撃機が撃った時
  const away = () => { if (K.B.SP) UI.first([['パイク 11', 'パイク 11、ブルーザー、4。離脱する。']]); };
  // TOT の弾が当たった所の絵。最初の 1 発で輪と破片、沈めた時に火柱と、折れる船体
  function land(m, e) {
    const B = K.B, R = B.ST, big = e === K.Y || 'pf'.includes(e.k); if (R) R.hit++; fx.boom(m.x, m.y + 3, m.z, big ? 2.1 : 1.7); Snd.at('blast', m.x, m.z, .5); if (big) fx.column(m.x, m.z, .3); if (!R || !e.L) return;
    if (!R.b1) { R.b1 = 1; if (!big) fx.ring(e.x, e.z, clamp(e.L * 1.1, 70, 170)); fx.shards(m.x, Math.max(10, m.y + 6), m.z, big ? 14 : 18, 60, 165); }
    if (e.dead && !big && !e.b2) { e.b2 = 1; const k = clamp(e.L * (e.sc || 1) / 135, .42, 1.35), x = e.x, z = e.z; for (let i = 0; i < 4; i++) after(.03 + i * .07, () => fx.tower(x + rnd(-6, 6) * k, z + rnd(-6, 6) * k, 250 * k * (1.1 - i * .04), .24 * Math.max(.6, k))); fx.shards(x, 14, z, 12, 70, 170); snap(e); }
  }
  // 船体が 2 つに折れて、両端を上げて沈む
  function snap(e) {
    if (e.s2 || e === K.Y || !'ml'.includes(e.k) || !e.s.items.length) return; const x0 = rnd(-.05, .1) * e.L, b = e.s2 = Ship.make(e.s.d, { hm: false }), U = s => s.mat.userData.u; b.root.scale.setScalar(e.sc || 1); b.items.forEach((q, i) => { if (q.x < x0 || e.s.items[i]?.off) b.tilt.remove(q.o); }); for (const q of e.s.items) if (q.o.parent === e.s.tilt && q.x >= x0) e.s.tilt.remove(q.o);
    U(e.s).uCt.value.set(x0, 1); U(b).uCt.value.set(x0, -1); U(b).uChar.value = U(e.s).uChar.value; e.snap = { x0, t: 0 };
  }
  function sink(e, dt) {
    const q = e.snap; e.dt += dt; q.t += dt; const u = sm(0, 1, q.t), v = Math.max(0, q.t - .9), a = .25 * u + v * .05; e.down = -2 * u - Math.pow(v, 1.6) * .5; for (const [s, k] of [[e.s, -1], [e.s2, 1]]) { s.down = e.down; s.pitchK = k * Math.min(1.1, a * (k > 0 ? 1.15 : .9)); s.place(e.x, e.z, e.h, 0, (e.roll || 0) + k * .06 * u, dt); }
    if (e.dt < 9 && Math.random() < dt * 15) { const p = loc(e, q.x0 + rnd(-16, 16), 5, rnd(-5, 5)); fx.burn(p[0], Math.max(3, p[1] + e.down), p[2], 1.2); } if (e.dt < 11 && Math.random() < dt * 24) { const p = loc(e, q.x0 + rnd(-24, 24), 0, rnd(-10, 10)); fx.puff(p[0], 1, p[2], W.C.white, rnd(4, 8), 1.8, rnd(2, 6)); } if (e.dt > 13) e.gone = 1;
  }

  // ───────── 進み方
  const STEP = {
    tot(Q) {
      const B = K.B, R = B.ST; if (!R) return end(Q); const g = R.tg, q = R.tot - B.t, x = Q.x, name = g.n || '敵艦', cnt = () => Math.max(R.hit, R.n + (R.air ? CSG.J?.n || 0 : 0)); Q.f = 1 - clamp(q / R.T, 0, 1); if (q < 4.2 && !x.a) { x.a = 1; UI.first([['CIC', '弾着、スタンバイ。']]); } for (const n of [3, 2, 1]) if (q < n && !x[n]) { x[n] = 1; if (!B.ins) Snd.play('tick'); }
      if (q < 1.05 && !x.b) { x.b = 1; const f = Q.film && !g.hid && hitCut(g, 3.9); if (f) play(f); else if (!gone(g)) { R.sl = 1; B.sl = 1.1; if (B.lock?.k !== 'u') B.lock = g; K.cam.hot = 2.6; K.cam.off = null; } } if (q < .3 && !x.s) { x.s = 1; if (B.ins) B.sl = Math.max(B.sl, .75); }
      if (q < -.3) { const d = R.gs.filter(e => e.k !== 'p' && e.dead).length, hp = Math.max(1, Math.ceil(g.hp / g.max * 100)); strip(Q, R.hit, cnt() || null, name, d > 1 ? `${d} 隻　撃沈` : gone(g) && !R.hit ? '先に沈んだ' : gone(g) ? g.k === 'p' || g.k === 'f' ? '破壊' : '撃沈' : R.hit ? `残り ${hp}%` : '命中なし', R.sy ? '合わせ撃ち　威力 1.5 倍' : gone(g) || R.hit ? '' : R.lost ? '近接防御に落とされた' : '目標を外れた', q > -.6 ? 2.6 : 0); }
      if (q < -1.5 && !x.r) { x.r = 1; const w = gone(g); UI.first([['CIC', w && !R.hit ? '目標は先に沈みました。残りの弾は海に落ちました。' : w ? `スプラッシュ。命中 ${R.hit}。${g.k === 'p' || g.k === 'f' ? '目標、沈黙。' : '目標、沈みます。'}` : R.hit ? `スプラッシュ。命中 ${R.hit}。目標、まだ${g.k === 'p' || g.k === 'f' ? '動いています' : '走っています'}。` : '命中なし。全弾、近接防御に落とされました。']]); } if (q < -2.1) end(Q);
    },
    aaw(Q, dt) {
      const B = K.B, P = K.P; B.aw = Math.max(0, Q.T - Q.t); Q.f = Q.t / Q.T; const M = inb().filter(m => m.t > .12), A = air(); for (const m of M) Q.all.add(m); for (const a of A) Q.all.add(a); const lim = B.ins ? 3 : 2, to = a => hyp(a.x - P.x, a.z - P.z);
      if ((Q.q -= dt) < 0 && Q.t < Q.T) { Q.q = .15; const m = M.concat(A).filter(m => (m.eng || 0) < lim).sort((a, b) => (a.eng || 0) - (b.eng || 0) || (a.k === 'a') - (b.k === 'a') || to(a) - to(b))[0], N = Q.arm.filter(a => !a.dead && !a.wd), c = B.ins && B.ins.a, a = c && Q.i % 3 ? c : N[Q.i % Math.max(1, N.length)]; Q.i++; if (m && a && (a !== K.P || !K.M.aml || (K.P.ml > 0 && K.P.ml--))) K.vls(a, m); }
      Q.idle = M.length || A.some(a => !a.mob) ? 0 : Q.idle + dt; const S0 = [...Q.all], sh = S0.filter(m => m.k !== 'a'), dn = sh.filter(m => m.dn).length, hit = sh.filter(m => m.dead && !m.dn).length, ac = S0.filter(m => m.k === 'a' && m.dead).length; Q.dn = dn + ac;
      if (Q.t > Q.T || Q.t > 2.8 && Q.idle > .9) { const left = M.length, n = dn + hit; if (n) strip(Q, dn, n, 'AW AUTO', hit ? `${hit} 発に抜けられた` : left ? `残り ${left} 発` : '全弾を撃墜', [ac && `敵機 ${ac} 機も撃墜`, hit && left && `残り ${left} 発`].filter(Boolean).join('　'), 3); else strip(Q, ac, null, 'AW AUTO', ac ? '敵機を撃墜' : '目標なし', '', 3); UI.first([['CIC', `${Q.dn ? `スプラッシュ、${Q.dn}。` : ''}${left ? `残り ${left} 発、迎撃を続けます。` : '新しい目標なし。AW AUTO、解除。'}`]]); end(Q); }
    },
    hat(Q, dt) {
      const B = K.B, u = Q.u, x = Q.x, L = K.AS.lt.filter(m => m.hs === Q); for (let n = Q.fall.length - 1; n >= 0; n--) { const f = Q.fall[n]; f.t += dt; f.v += (16 - f.v) * dt; f.y -= f.v * dt; W.prop('msl', f.x, f.y, f.z, Math.cos(f.h.h) * .3, -1, Math.sin(f.h.h) * .3, .62); if (f.t > .5) W.prop('chute', f.x, f.y + 1.5, f.z, 1, 0, 0, .8 * Math.min(1, (f.t - .5) * 5), 0); if (f.y < .5) { Q.fall.splice(n, 1); const q = hyp(u.ex - f.x, u.ez - f.z) / 80, h = Math.atan2(u.ez + (u.vz || 0) * q - f.z, u.ex + (u.vx || 0) * q - f.x); fx.splash(f.x, f.z, 2.2); Snd.at('splash', f.x, f.z, 1); if (!x.w) { x.w = 1; Snd.at('torp', f.x, f.z); } K.AS.light(f.x, f.z, u, K.P, { hs: Q, h }); Q.ln.push([f.x, f.z, h]); Q.at ??= B.t + q; } }
      // 魚雷を走らせる方位を、海面に破線で引く
      if (!B.ins) for (const [a, b, h] of Q.ln) { const c = Math.cos(h), s = Math.sin(h); for (let d = 10; d < 280; d += 26) { const x0 = a + c * d, z0 = b + s * d, x1 = x0 + c * 13, z1 = z0 + s * 13; W.line(x0, W.height(x0, z0) + 1.2, z0, x1, W.height(x1, z1) + 1.2, z1, .8, .16, .34, .27, 0); } }
      Q.f = Q.at ? 1 - clamp((Q.at - B.t) / 4, 0, 1) : 0; const near = Math.min(9e9, ...L.map(m => hyp(m.x - u.x, m.z - u.z))); if (near < 62 && !x.b) { x.b = 1; if (Q.film) { const P = K.P, a0 = Math.atan2(P.z - u.z, P.x - u.x), b0 = way(u.x, u.z, 150, [a0 + .3, a0 - .3, a0 + 1.2, a0 - 1.2]); if (b0 != null) play(cut(2.9, 1, (q, l, k) => { const a = b0 + k * .12, D = 150 * (narrow() ? 1 : .9); q.set(u.x + Math.cos(a) * D, 13 + k * 5, u.z + Math.sin(a) * D); l.set(u.x, mix(7, narrow() ? 30 : 20, sm(.1, .4, k)), u.z); }, { o: { x: u.x, z: u.z } })); } }
      if (Q.hit && !x.s) { x.s = 1; if (B.ins) B.sl = Math.max(B.sl, .5); } const all = Q.hit + Q.miss >= Q.n; if (Q.hit) strip(Q, Q.hit, Q.n, u.n || '潜水艦', u.dead ? '撃沈' : `残り ${Math.max(1, Math.ceil(u.hp / u.max * 100))}%`, '', all ? 1.6 : 2.6);
      if ((all || Q.t > 13) && (Q.z = (Q.z || 0) + dt) > .7) { if (!Q.hit) strip(Q, 0, Q.n, u.n || '潜水艦', '命中なし', ''); UI.first([['ソーナー', Q.hit ? `命中音、${Q.hit} つ。${u.dead ? '' : '推進器音、まだあります。'}` : '命中音なし。魚雷は目標を見失いました。']]); end(Q); }
    }
  };
  function end(Q) { const B = K.B; if (B && B.SP === Q) { B.SP = null; B.aw = 0; } }
  function run(k) {
    if (!ready() || !KIND[k]) return false; const B = K.B, q = KIND[k]; if (B.SP || B.ST || !has(k) || q.why() || B.co < 1) { Snd.play('ng'); return false; }
    B.co--; B.coN = (B.coN || 0) + 1; close(); Snd.play('ok'); UI.mark('', 1); const Q = B.SP = { k, t: 0, f: 0, x: {}, L: [], hit: 0, miss: 0, n: 0, film: film() }; rib = 0; $('spr').hidden = true; $('hud').classList.remove('res'); UI.first(RUN[k](Q)); return true;
  }

  // ───────── 押す：すぐ離せば今の 1 つを始める。押し続けると、3 つから選ぶ札を出す
  function press(off) { hold = !off && ready() ? { t: performance.now(), k: 0, b: best() && last } : null; }
  function release() { const h = hold; hold = null; if (h && !h.k) tap(h.b); }
  function tap(b) { if (!ready()) return; if (open) return close(); const B = K.B, k = b && has(b) && !KIND[b].why() ? b : best(), no = t => { Snd.play('ng'); UI.tip(t); }; if (B.SP || B.ST) return Snd.play('ng'); if (B.co < 1) return no(`特殊攻撃は、あと ${Math.ceil((1 - (B.coT || 0)) * RE)} 秒でたまる`); if (!k) return no(K.M.asw ? '「HATS」は、潜水艦の位置が分かると使える' : { 誘導弾がない: '「TOT」は、誘導弾が無いと使えない', 撃てる敵がいない: '「TOT」は、敵の艦がいる時に使える', 攻撃機を準備中: '「TOT」は、攻撃機の準備が終わると使える' }[KIND.tot.why()] || '「TOT」は、敵が近づくと使える'); run(k); }
  function show() { if (!ready()) return; $('hud').classList.add('pick'); open = 1; sig = ''; K.B.coO = 0; draw(); box.hidden = false; Snd.play('click'); }
  function close() { if (open) $('hud').classList.remove('pick'); open = 0; hold = null; if (box) box.hidden = true; const e = $('spx'); if (e) { e.hidden = true; $('hud').classList.remove('hnt'); } }
  function draw() { box ||= $('cop'); const B = K.B, b = best(), L = kinds().map(k => [k, KIND[k].why() || (B.SP || B.ST ? '攻撃中' : B.co < 1 ? 'まだたまっていない' : ''), k === b]), q = JSON.stringify(L); if (q === sig) return; sig = q; box.replaceChildren(...L.map(([k, w, on]) => { const e = el('button', (w ? 'no' : '') + (on ? ' hot' : '')), d = el('small'); e.disabled = !!w; Wrap.put(d, w || KIND[k].d); e.append(el('b', '', KIND[k].n), d); e.addEventListener('pointerdown', v => { v.preventDefault(); run(k); }); return e; })); }
  // ボタンに出す中身と、その横の 1 行
  function tag() { const B = K.B, Q = B.SP, b = ready() ? best() : null; if (b) last = b; else if (!Q && K.M.asw && has('hat') && !surf().length) last = 'hat'; const k = Q ? Q.k : last, n = B.co || 0, ok = !Q && !B.ST && n > 0 && b; return { l: KIND[k].l, n, i: { tot: 'co', aaw: 'awa', hat: 'hat' }[k] || 'co', sp: 1, al: `特殊攻撃 ${KIND[k].n}`, k: Q ? Q.f : n >= top() ? 1 : B.coT || 0, on: !!(ok || Q || open), no: !ok && !Q, hot: !!(ok && ht > 0 && (B.t * 3 | 0) % 2 === 0) }; }
  function hint() { const B = K.B, e = $('spx'), dt = Math.max(0, B.t - (hint.t ?? B.t)); hint.t = B.t; const b = ready() && !B.SP && !B.ST && B.co > 0 && !open && B.t > 5 ? best() : null, k = b ? b + who(b) : '', wait = rib > 0 || !!$('tip').firstChild || !!$('mk').querySelector('small'); if (b !== hk) { hk = b; if (b) ht = 5; } if (!wait) ht = Math.max(0, ht - dt); const on = !!b && ht > 0 && !wait; if (on && e.dataset.k !== k) { e.dataset.k = k; Wrap.put(e, `${KIND[b].n} を押すと、${who(b)}`); hint.h = 0; } if (e.hidden === on) { e.hidden = !on; $('hud').classList.toggle('hnt', on); hint.h = 0; } if (on && !hint.h) { hint.h = e.offsetHeight; $('hud').style.setProperty('--xh', hint.h + 'px'); } }
  // 弾着の前後に自分で撃つと、威力が上がる。g 主砲、m 誘導弾：いま撃つと弾着に合うか
  function now(k) { const B = K.B, R = B && B.ST, P = K.P; if (!R || P.air || gone(R.tg)) return false; const q = R.tot - B.t, D = dist(P, R.tg); if (q < -.5) return false; return k === 'g' ? D < 3000 && Math.abs(q - D / (B.refV || 800)) < .85 : P.ml > 0 && P.mcd <= 0 && Math.abs(q - D / Arms.of(P).ssm.v - 1.5) < .7; }
  // 計器の絵：縮む輪、秒読み、撃つ合図
  function hud(g, { cx, cy, w, land, prj, np }) {
    const B = K.B, Q = B.SP, { txt } = Pad, GR = '#cfe9da', JP = 'L,J,"Hiragino Sans","Noto Sans CJK JP",sans-serif', MO = 'L,J,"Hiragino Sans","Noto Sans CJK JP",sans-serif'; if (!Q || B.ins) return; const lx = w < 350 ? cx - 32 : cx, busy = B.adv || np || B.inb && B.inb.length, y = cy + (land ? B.adv ? 63 : 52 : B.adv ? 112 : busy ? 98 : 76);
    const ring = (t, X, Z, q, T, col) => { const [x, v, ok] = prj(X, t, Z), on = ok && x > 24 && x < w - 24 && v > 70, px = on ? x : cx, py = on ? v : cy, r = 34 + 118 * clamp(q / T, 0, 1), arc = (r, a, b, lw, k) => { for (const [c, m] of [['rgba(0,10,8,.5)', lw + 2.6], [col, lw]]) { g.globalAlpha = k; g.strokeStyle = c; g.lineWidth = m; g.beginPath(); g.arc(px, py, r, a, b); g.stroke(); } g.globalAlpha = 1; }; arc(r, 0, 6.3, 3, 1); arc(r + 26, 2.4, 7.0, 1.8, .55); arc(r + 48, 2.5, 6.9, 1.4, .3); g.fillStyle = col; for (const a of [-1.571, 0, 3.142]) { g.beginPath(); g.moveTo(px + Math.cos(a) * (r + 5), py + Math.sin(a) * (r + 5)); g.lineTo(px + Math.cos(a - .07) * (r + 18), py + Math.sin(a - .07) * (r + 18)); g.lineTo(px + Math.cos(a + .07) * (r + 18), py + Math.sin(a + .07) * (r + 18)); g.fill(); } };
    const count = (s, n) => { txt(g, s, cx + 11, y + 7, GR, '500 16px ' + JP, 'right', 4); txt(g, String(n), cx + 18, y + 19, '#dcb566', `${land ? 44 : 56}px ${MO}`, 'left', 5); }, line = (s, v, c = '#fff', z = 15) => txt(g, s, z === 16 ? cx : lx, v, c, `700 ${z}px ` + JP, 'center', 4);
    if (Q.k === 'tot') { const R = B.ST, q = R ? R.tot - B.t : 0; if (q <= .05) return; if (q > 3.6) line(`弾着まで ${Math.ceil(q)} 秒`, y + 4, GR); else { const t = R.tg; ring(TY(t), TX(t), TZ(t), q, 3.6, GR); count('弾着まで', Math.ceil(q)); } if (now('g') || now('m')) { const s = 'いま撃つと、一緒に当たる', v = y + (land ? 40 : 52); g.font = '500 16px ' + JP; const l = g.measureText(s).width / 2 + 12; g.fillStyle = 'rgba(1,8,6,.78)'; g.fillRect(cx - l, v - 17, l * 2, 25); line(s, v, '#fff', 16); } }
    else if (Q.k === 'aaw') { line(`AW AUTO　残り ${Math.max(0, Math.ceil(Q.T - Q.t))} 秒`, y + 4, GR, 14); if (Q.dn) line(`撃墜 ${Q.dn}`, y + 25, '#dcb566', 17); }
    else if (Q.at) { const q = Q.at - B.t; if (q > 0) { ring(2, Q.u.ex, Q.u.ez, q, 4, GR); count('命中まで', Math.ceil(q)); } } else line('ヘリ、投下点へ', y + 4, GR);
  }

  // ───────── 毎フレーム
  function helos(dt) {
    for (let n = HS.length - 1; n >= 0; n--) { const h = HS[n]; if (h.B !== K.B) { HS.splice(n, 1); continue; } h.t += dt; h.r += dt * 23; if (h.t < 6.4) { const u = 1 - Math.pow(1 - clamp(h.t / 1.5, 0, 1), 2.2); h.x = mix(h.sx, h.gx, u); h.z = mix(h.sz, h.gz, u); h.y += (17 - h.y) * dt * 2.4; h.g += ((h.t < 1.4 ? .16 : .02) - h.g) * dt * 3; h.x += Math.sin(h.t * 1.7 + h.i) * .5; h.y += Math.sin(h.t * 2.1 + h.i) * .02; } else { h.v = (h.v || 0) + dt * 22; h.h += dt * (h.i ? .5 : -.5); h.g += (-.16 - h.g) * dt * 2; h.x += Math.cos(h.h) * h.v * dt; h.z += Math.sin(h.h) * h.v * dt; h.y += dt * 9; if (h.t > 15) { HS.splice(n, 1); continue; } }
      const c = Math.cos(h.h), s = Math.sin(h.h), S1 = 1.35; W.prop('ph', h.x, h.y, h.z, c, h.g, s, S1, 0); W.prop('pr', h.x + c * 4.24 * S1, h.y + 1.25 * S1, h.z + s * 4.24 * S1, Math.cos(h.r), 0, Math.sin(h.r), S1); if (h.y < 30) for (let i = 0; i < 3; i++) if (Math.random() < dt * 34) { const a = rnd(6.28), r = rnd(6, 15); fx.spray(h.x + Math.cos(a) * r, .8, h.z + Math.sin(a) * r, Math.cos(a) * 15, rnd(1, 4), Math.sin(a) * 15, 1.3); } if ((h.sn = (h.sn || 0) - dt) < 0) { h.sn = 2.5; Snd.at('heli', h.x, h.z, .8); } }
  }
  function step(dt) {
    const B = K.B; if (!B) return close(); if (B.coT == null) { B.co ??= B.id === 1 && B.ph < 2 ? 1 : 2; B.coT = 0; B.spt = B.t; } const g = Math.max(0, B.t - (B.spt ?? B.t)); B.spt = B.t;
    if (!B.over && !B.cine && B.co < top()) { B.coT += dt / RE * (1 + .3 * (K.P.gx?.com || 0)) + ((B.kills || 0) - (B.coK || 0)) * .22; if (B.coT >= 1) { B.co++; B.coT = 0; } } B.coK = B.kills || 0; if (B.co >= top()) B.coT = 0; if (B.stk && !B.coS) { B.coS = 1; B.co = Math.min(top(), B.co + 1); }
    if (!B.coN0 && B.t > 16 && !B.cine && !B.over && !B.M.quiet) { B.coN0 = 1; const q = Object.values(KIND).find(k => k.un === B.id && B.id > 1); if (q && !S.ok.includes(B.id)) UI.tip(`特殊攻撃に「${q.n}」が増えた。${q.d}`); }
    const Q = B.SP; if (Q) { Q.t += g; if (B.over || B.cine) { B.ins = null; end(Q); } else if (g > 0) STEP[Q.k](Q, g); } if (B.ST && (B.t - B.ST.tot > 2.1 || B.over)) B.ST = null; if (B.over || B.cine) B.ins = null; helos(g);
    const X = B.ins, c = X && X.cd && B.SP ? X : null; if (c !== step.c) { step.c = c; cards(c ? Q.L : null, c && c.a); }
    if (rib > 0 && (rib -= dt) <= 0 || B.cine && rib) { rib = 0; $('spr').hidden = true; $('hud').classList.remove('res'); }
    if (hold && !hold.k && performance.now() - hold.t > 420) { hold.k = 1; show(); } if (open) { if (!ready()) close(); else { B.coO += dt; if (B.coO < 1.2) B.sl = Math.max(B.sl, .1); if (B.coO > 6) close(); else draw(); } } if (K.I.co) { K.I.co = 0; tap(); }
  }
  function reset() { HS = []; rib = 0; hk = ''; ht = 0; hint.t = null; last = 'tot'; step.c = null; if ($('spr')) { $('spr').hidden = $('spc').hidden = $('spx').hidden = true; $('hud').classList.remove('res', 'ins', 'sync'); } close(); }
  const s0 = Battle.step, x0 = Battle.stop, a0 = Battle.start; Battle.start = (...a) => { reset(); return a0(...a); }; Battle.step = dt => { s0(dt); step(dt); }; Battle.stop = () => { reset(); x0(); };
  return { tap, run, best, close, show, press, release, skip, land, away, sink, tag, hint, now, hud, KIND, has, ready, strip, get open() { return open; }, get MAX() { return top(); }, get helos() { return HS; } };
})();
