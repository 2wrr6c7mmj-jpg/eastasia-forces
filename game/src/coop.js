// 協同攻撃：回数で使い、種類を選ぶ。僚艦・航空機・潜水艦・陸上の部隊と、同じ目標を攻める
const Coop = (() => {
  const T = THREE, { fx, clamp } = W, K = Battle.K, { rnd, wrap, say, lines, after, loc } = K, $ = i => document.getElementById(i), MAX = 3, RE = 17; let jets = [], open = 0, box = null, sig = '';
  const top = () => MAX + (K.P?.gx?.cmax || 0), TX = t => Battle.TX(t), TY = t => Battle.TY(t), TZ = t => Battle.TZ(t), gone = t => t.k === 'p' ? t.hp <= 0 : t.dead || t.gone, dist = (a, t) => Math.hypot(TX(t) - a.x, TZ(t) - a.z);
  // いま一緒に撃てる艦：シリウス、名のある護衛艦、周りの隊
  const ships = () => { const A = K.A; return [...(A && !A.out && !A.tow && !A.hold && A.s.root.visible ? [A] : []), ...K.F.filter(f => f.nm && !f.dead && !f.lv && f.s), ...Mob.live().filter(a => a.s)].slice(0, 6); };
  const surf = () => K.E.filter(e => !e.dead && !e.gone && !e.hid && !e.tru && !e.dying && e !== K.Y && 'sml'.includes(e.k)), subs = () => K.E.filter(e => e.k === 'u' && !e.dead && e.det >= 1);
  // 目標：ねらっている水上の敵か規格外艦の弱点。無ければ、いちばん近い水上の敵
  function mark() { const l = K.B.lock; if (l && !gone(l) && (l.k === 'p' || 'sml'.includes(l.k))) return l; const g = Battle.strikeAt(); if (g && !gone(g) && !g.tru) return g; const p = K.B.tg.find(t => t.k === 'p'); if (p && !surf().length) return p; return surf().sort((a, b) => dist(K.P, a) - dist(K.P, b))[0] || p || null; }
  const inb = () => K.ms.filter(m => !m.own && !m.dead && Math.hypot(m.x - K.P.x, m.z - K.P.z) < 3600), air = () => K.E.filter(e => e.k === 'a' && !e.dead && !e.hid && Math.hypot(e.x - K.P.x, e.z - K.P.z) < 2600);
  const KIND = {
    gun: { n: '統制射撃', d: '味方の艦の砲で撃つ', un: 1, c: 1, why: () => !ships().length ? '味方の艦がいない' : !mark() ? '目標がない' : dist(K.P, mark()) > 3400 ? '遠すぎる' : '' },
    sim: { n: '同時弾着', d: '対艦誘導弾を同時に当てる', un: 1, c: 1, why: () => K.B.ST ? '攻撃中' : !mark() ? '目標がない' : K.P.ml < 1 && !ships().length && !K.B.stk ? '弾がない' : '' },
    aa: { n: '共同防空', d: '来ている弾を全艦で落とす', un: 2, c: 1, why: () => inb().length + air().length < 1 ? '撃ち落とす目標がない' : '' },
    tor: { n: '挟撃雷撃', d: 'ヘリが両側から雷撃', un: 3, c: 1, why: () => !subs().length && !(mark() && TY(mark()) < 30) ? '目標がない' : '' },
    bom: { n: '航空爆撃', d: '4 機が上から爆弾を落とす', un: 4, c: 1, why: () => !K.B.stk ? '攻撃機がいない' : !mark() ? '目標がない' : TY(mark()) > 80 ? '空の目標には使えない' : '' },
    all: { n: '一斉攻撃', d: '見えている敵を全部攻撃する', un: 8, c: 2, why: () => K.B.id > 19 && K.B.id < 24 ? 'いまは全部隊に呼びかけられない' : surf().length < 1 && !mark() ? '目標がない' : '' }
  };
  const has = k => S.all || K.B.id >= KIND[k].un || S.ok.some(i => i >= KIND[k].un), ready = () => { const B = K.B; return !!(B && !B.over && !B.cine && !B.M.quiet && B.co != null); };
  // すすめ：来ている弾が多ければ防空、潜水艦なら雷撃、大きい相手なら同時弾着か爆撃
  function best() { const ok = k => has(k) && !KIND[k].why() && K.B.co >= KIND[k].c, m = mark(), big = m && (m.k === 'p' || m.k === 'l'), L = [inb().length >= 3 ? 'aa' : 0, K.B.lock?.k === 'u' ? 'tor' : 0, surf().length >= 4 ? 'all' : 0, big ? 'bom' : 0, big ? 'sim' : 0, m && m.k === 's' ? 'gun' : 0, 'sim', 'gun', 'bom', 'tor', 'aa'].filter(Boolean); return L.find(ok) || null; }

  // ───────── 実行
  const RUN = {
    sim() { K.strike(mark()); },
    gun(g) {
      const L = ships(), nm = g.k === 'p' ? g.n : g.n || '敵艦'; lines([['砲雷長', `各艦、ポラリス。統制射撃、目標、${nm}。撃ち方始め。`], L[0] === K.A ? ['シリウス 6', 'シリウス、了解。撃ち方始める。'] : [L[0].n, `${L[0].n}、了解。撃ち方始める。`]]);
      L.forEach((a, i) => { for (let n = 0; n < 9; n++) after(.9 + n * .72 + i * .13, () => { if (a.dead || gone(g) || K.B.over) return; const D = dist(a, g), v = 430, q = D / v, sp = 7 + D * .006 * (1 - n / 14), [mx, my, mz] = loc(a, a.L * .32, 9, 0); for (let k = 0; k < 2; k++) K.shell({ sx: mx, sy: my, sz: mz, ex: TX(g) + (g.vx || K.Y && g.k === 'p' && K.Y.vx || 0) * q + rnd(-sp, sp), ey: Math.max(3, TY(g)), ez: TZ(g) + (g.vz || K.Y && g.k === 'p' && K.Y.vz || 0) * q + rnd(-sp, sp), v: v * rnd(.98, 1.02), dmg: 26, spl: 9, own: 1, ally: 1, cal: 127, w: 1.3 }); const d = D || 1; fx.muzzle(mx, my, mz, (TX(g) - mx) / d, (TZ(g) - mz) / d, 1); Snd.at('gun', a.x, a.z, .9); }); }); after(8.4, () => { if (!K.B.over && gone(g)) say('CIC', '目標、沈黙。各艦、撃ち方やめ。'); });
    },
    aa() {
      const L = [K.P, ...ships()].filter(a => a.fit?.v?.length), Q = [...inb().sort((a, b) => Math.hypot(a.x - K.P.x, a.z - K.P.z) - Math.hypot(b.x - K.P.x, b.z - K.P.z)), ...air()].slice(0, 14); lines([['CIC', `各艦、対空目標 ${Q.length}。割り当てを送る。受け持ちの目標を撃て。`], ...(L[1] ? [[L[1] === K.A ? 'シリウス 6' : L[1].n, '割り当て、了解。バーズ・アウェイ。']] : [])]);
      Q.forEach((m, i) => { for (let r = 0; r < 2; r++) after(.25 + i * .16 + r * 1.1, () => { if (m.dead || K.B.over) return; const a = L[(i + r) % L.length]; if (a === K.P || a.fit) K.vls(a, m); }); }); if (K.P.dcd != null) K.P.dcd = Math.min(K.P.dcd, 1);
    },
    tor(g) {
      const u = subs()[0], sub = (K.B.lock?.k === 'u' || !g || TY(g) > 30) && u, t = sub ? { x: u.ex ?? u.x, z: u.ez ?? u.z } : { x: TX(g), z: TZ(g) }, be = Math.atan2(t.z - K.P.z, t.x - K.P.x); lines([['砲雷長', `ケストレル、ポラリス。${sub ? '潜水艦' : g.n || '敵艦'}を両側から攻撃する。投下点を送る。`], ['ケストレル 71', 'ケストレル 71、了解。投下点に入る。魚雷、投下。']]);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) after(2.6 + i * .5 + (s > 0 ? .25 : 0), () => { if (K.B.over || (sub ? u.dead : gone(g))) return; const a = be + s * (1.25 + i * .16), D = sub ? 260 : 620, cx = sub ? u.ex ?? u.x : TX(g), cz = sub ? u.ez ?? u.z : TZ(g), x = cx - Math.cos(a) * D, z = cz - Math.sin(a) * D; fx.splash(x, z, 2); Snd.at('splash', x, z, 1); if (sub) return K.AS.light(x, z, u, K.P); const q = D / 74, vx = g.vx || K.Y?.vx || 0, vz = g.vz || K.Y?.vz || 0; K.tp.push({ x, z, h: Math.atan2(cz + vz * q - z, cx + vx * q - x), v: 74, dmg: 135, t: 0, f: 0, tg: g.k !== 'p' ? g : null }); });
    },
    bom(g) {
      const base = Math.atan2(TZ(g) - K.P.z, TX(g) - K.P.x); lines([['アルゴス 21', 'ガネット、ポラリスの目標に入ってください。進入を許可します。'], ['ガネット 1', 'ガネット 1、了解。4 機、1 列で入る。']]);
      for (let i = 0; i < 4; i++) { const o = new T.Group(), mt = W.shipMat({ pat: 0, col: '#59636b' }, 3), me = new T.Mesh(W.shape({ t: 'x:jet', q: {}, s: 1 }).g, mt); me.scale.setScalar(.0135); o.add(me); W.scene.add(o); jets.push({ o, mt, g, be: base + .16 + i * .02, at: 6.2 + i * .85, t: 0, i, n: 0, v: 250, y: 105 + i * 7, x: 0, z: 0, bk: 0, lx: TX(g), lz: TZ(g) }); }
    },
    all() {
      let L = surf(); const m = mark(); if (!L.length && m) L = [m]; const B = K.B, n = Math.max(10, Math.min(16, L.length * 3)), tot = B.t + 11.5, P = K.P; lines([['砲雷長', '全部隊、ポラリス。見えている目標の位置を送る。撃てる部隊は、同じ時刻に合わせて撃ってくれ。'], ['アルゴス 21', '各部隊から、発射の報告が来ています。弾着の時刻はそろっています。']]);
      for (let i = 0; i < n; i++) after(1.4 + i * .16, () => { if (B !== K.B || B.over) return; const tg = L[i % L.length]; if (gone(tg)) return; const a = P.h + Math.PI + (i % 2 ? .5 : -.5) + rnd(-.25, .25), D = 1500 + rnd(0, 250), x = P.x + Math.cos(a) * D, z = P.z + Math.sin(a) * D, be = Math.atan2(TZ(tg) - z, TX(tg) - x); if (i % 2) { fx.splash(x, z, 2.4); Snd.at('splash', x, z, 1); } K.missile({ x, y: i % 2 ? 4 : 40, z, dx: Math.cos(be) * .5, dy: i % 2 ? .86 : .1, dz: Math.sin(be) * .5, up: i % 2 ? 1 : .1, v: 265, dmg: 150, sz: 1.7, tg, own: 1, sk: 1, pop: i % 3 === 0, tot: tot + rnd(-.3, .3), st: 1, ally: 1 }); Snd.at('asm', x, z, .8); });
      after(tot - B.t - .9, () => { if (B === K.B) hot(L.find(e => !gone(e)) || L[0], 1.5); });
    }
  };
  // 当たる瞬間を見せる：少し遅くして、目標へ寄る
  function hot(g, t) { const B = K.B; if (!B || B.over || B.cine || gone(g)) return; B.sl = Math.max(B.sl || 0, t); if (B.lock?.k !== 'u') B.lock = g; K.cam.hot = Math.max(K.cam.hot || 0, 2.4); K.cam.off = null; }
  function run(k) {
    if (!ready()) return false; const B = K.B, q = KIND[k]; if (!has(k) || q.why() || B.co < q.c) { Snd.play('ng'); return false; } B.co -= q.c; B.coN = (B.coN || 0) + 1; close(); Snd.play('ok'); RUN[k](mark()); return true;
  }

  // ───────── 選ぶ欄
  const kinds = () => Object.keys(KIND).filter(has);
  function show() { if (!ready()) return; if (!kinds().some(k => !KIND[k].why())) { Snd.play('ng'); UI.tip('いまは協同攻撃できる目標がない'); return; } $('hud').classList.add('pick'); open = 1; sig = ''; K.B.coO = 0; draw(); box.hidden = false; }
  function close() { if (open) $('hud').classList.remove('pick'); open = 0; if (box) box.hidden = true; }
  function tap() { if (!ready()) return; if (!open) return show(); const k = best(); if (k) run(k); else close(); }
  function draw() {
    box ||= $('cop'); if (!box) return; const B = K.B, b = best(), L = kinds().map(k => { const w = KIND[k].why(); return [k, w || (B.co < KIND[k].c ? `あと ${KIND[k].c - B.co} 回分たまると使える` : ''), k === b]; }), q = JSON.stringify([L, B.co]); if (q === sig) return; sig = q; box.replaceChildren(...L.map(([k, w, on], i) => { const e = document.createElement('button'); e.className = (w ? 'no' : '') + (on ? ' hot' : ''); e.disabled = !!w; const n = document.createElement('b'), d = document.createElement('small'); n.textContent = KIND[k].n + (KIND[k].c > 1 ? ' 2 回分' : ''); Wrap.put(d, w || KIND[k].d); e.append(n, d); e.addEventListener('pointerdown', v => { v.preventDefault(); run(k); }); return e; }));
  }
  // ───────── 毎フレーム
  function step(dt) {
    const B = K.B; if (!B) { jets = []; return close(); } if (B.co == null) { B.co = B.id === 1 && B.ph < 2 ? 1 : 2; B.coT = 0; } if (!B.over && !B.cine && B.co < top()) { B.coT += dt / RE * (1 + .3 * (K.P.gx?.com || 0)) + ((B.kills || 0) - (B.coK || 0)) * .22; if (B.coT >= 1) { B.co++; B.coT = 0; } } B.coK = B.kills || 0; if (B.co >= top()) B.coT = 0; if (B.stk && !B.coS) { B.coS = 1; B.co = Math.min(top(), B.co + 1); } if (!B.coN0 && B.t > 16 && !B.cine && !B.over && !B.M.quiet) { B.coN0 = 1; const n = Object.values(KIND).filter(k => k.un === B.id && B.id > 1).map(k => `「${k.n}」`).join('と'); if (n && !S.ok.includes(B.id)) UI.tip(`協同攻撃に${n}が増えた`); }
    if (open) { if (!ready()) close(); else { B.coO += dt; if (B.coO < .9) B.sl = Math.max(B.sl, .1); if (B.coO > 5) close(); else draw(); } } if (K.I.co) { K.I.co = 0; tap(); }
    for (let n = jets.length - 1; n >= 0; n--) {
      const j = jets[n]; j.t += dt; if (!gone(j.g)) { j.lx = TX(j.g); j.lz = TZ(j.g); } const c = Math.cos(j.be), s = Math.sin(j.be), l = j.t - j.at; if (l < .4) { j.x = j.lx + c * j.v * l; j.z = j.lz + s * j.v * l; j.h = j.be; j.yy = j.y + (l < -2 ? Math.min(60, (-2 - l) * 26) : 0); } else { j.bk += ((j.i % 2 ? 1.2 : -1.2) - j.bk) * dt * 2; j.h += Math.sin(j.bk) * .5 * dt; j.yy += dt * 34; j.x += Math.cos(j.h) * j.v * dt; j.z += Math.sin(j.h) * j.v * dt; }
      while (j.n < 3 && l > -1.32 + j.n * .15) { const n = j.n++; if (gone(j.g) || B.over) continue; const vx = j.g.vx || K.Y?.vx || 0, vz = j.g.vz || K.Y?.vz || 0, o = (n - 1) * 24; K.shell({ sx: j.x, sy: j.yy - 4, sz: j.z, ex: j.lx + vx * 1.3 + c * o + rnd(-7, 7), ey: 3, ez: j.lz + vz * 1.3 + s * o + rnd(-7, 7), v: 240, T: 1.3, H: 0, dmg: 105, spl: 26, own: 1, ally: 1, cal: 500, w: 2.6 }); if (!n && !j.i) { say('ガネット 1', 'ガネット 1、投下。離脱する。'); hot(j.g, 1.3); } }
      const o = j.o; o.position.set(j.x, j.yy, j.z); o.rotation.set(0, 0, 0); o.rotateY(-j.h); o.rotateX(j.bk); for (const q of [-1.2, 1.2]) fx.dot(j.x - Math.cos(j.h) * 11 - Math.sin(j.h) * q, j.yy, j.z - Math.sin(j.h) * 11 + Math.cos(j.h) * q, W.C.fire, 3, .04); const d = Math.hypot(j.x - K.P.x, j.z - K.P.z); if (!j.s && d < 640) { j.s = 1; Snd.at('jet', K.P.x, K.P.z, 1.1); } if (d < 170 && !j.k) { j.k = 1; W.shake = Math.max(W.shake, .8); } if (l > 11) { W.scene.remove(o); j.mt.dispose(); jets.splice(n, 1); }
    }
  }
  function reset() { for (const j of jets) { W.scene.remove(j.o); j.mt.dispose(); } jets = []; close(); }
  const s0 = Battle.step, x0 = Battle.stop, a0 = Battle.start; Battle.start = (...a) => { reset(); return a0(...a); }; Battle.step = dt => { s0(dt); step(dt); }; Battle.stop = () => { reset(); x0(); };
  return { tap, run, best, close, show, KIND, has, ready, get open() { return open; }, get jets() { return jets; }, get MAX() { return top(); } };
})();
