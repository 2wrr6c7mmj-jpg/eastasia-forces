// 作戦 20「トカラの機雷原」：亡くなった艦長の海図の書き込みを頼りに、機雷の間の細い道を先頭で通る。後ろの 12 隻は、自艦の通った跡をそのままなぞる
// 書き込みが読まれるたびに、道が先へ延びる。潮で横へ流されるので、舵を当てて線の間を保つ。最後は、潮が止まって機雷が浮いてくる前に、全部の船を出す
Story.add(20, (K, Q, t) => {
  const { W, fx, clamp, rnd, wrap } = K, hyp = Math.hypot, M = BsMine(K, Q), my = () => K.B.my;
  // HW 道の幅の半分、OFF 後ろの 2 列の、真ん中からのずれ、GAP 前後の船の間、KNOT 列で進む時の最大の速力（ノット）、slack 最後の書き込みから、潮が止まるまでの秒
  const HW = 100, OFF = 30, GAP = 135, KNOT = 16.5, slack = () => 59 * DF().rt;

  // ───────── 海図の道。折れ点をなめらかにつないで、20 m ごとの点にする。初めの 2 つは、道に入る前の分
  const PT = [[2250, -100], [1700, 40], [1150, 260], [500, 760], [-100, 1080], [-700, 1050], [-1250, 1130], [-1700, 1470]];
  const WAY = (() => {
    const n = PT.length, p = i => PT[i] || (i < 0 ? [0, 1].map(k => 2 * PT[0][k] - PT[1][k]) : [0, 1].map(k => 2 * PT[n - 1][k] - PT[n - 2][k]));
    const mid = (i, u) => [0, 1].map(k => {
      const [a, b, c, d] = [-1, 0, 1, 2].map(j => p(i + j)[k]); return b + .5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
    });
    const o = [PT[0]];
    for (let i = 0; i < n - 1; i++) for (let u = 0; u < 1; u += .002) { const q = mid(i, u), e = o[o.length - 1]; if (hyp(q[0] - e[0], q[1] - e[1]) >= 20) o.push(q); }
    return o;
  })();
  const near = (x, z) => WAY.reduce((b, p, i) => { const d = hyp(p[0] - x, p[1] - z); return d < b[1] ? [i, d] : b; }, [0, 1e9]);
  // S0 道の始まり、LEN 出口。どちらも WAY の始まりからの m
  const S0 = near(...PT[2])[0] * 20, LEN = (WAY.length - 1) * 20;
  // 道の s m 目から、右へ w m の所
  const at = (s, w = 0) => {
    const i = clamp(Math.floor(s / 20), 0, WAY.length - 2), [a, b] = WAY[i], [c, d] = WAY[i + 1], u = s / 20 - i, h = Math.atan2(d - b, c - a);
    return { x: a + (c - a) * u - Math.sin(h) * w, z: b + (d - b) * u + Math.cos(h) * w, h };
  };
  // 自艦が道のどこにいるか：[s, 右へのずれ]。前に見た所の近くだけを探す
  function where(p, s) {
    const c = Math.round(s / 20), a = clamp(c - 12, 0, WAY.length - 1), b = clamp(c + 12, 0, WAY.length - 1); let k = a, bd = 1e9;
    for (let i = a; i <= b; i++) { const d = hyp(WAY[i][0] - p.x, WAY[i][1] - p.z); if (d < bd) { bd = d; k = i; } }
    const q = at(k * 20), dx = p.x - q.x, dz = p.z - q.z, u = Math.cos(q.h), v = Math.sin(q.h); return [k * 20 + dx * u + dz * v, -dx * v + dz * u];
  }

  // ───────── 機雷。道の両側に 3 列。いつも同じ所に置く
  const FIELD = (() => {
    let r = 20; const q = () => (r = r * 16807 % 2147483647) / 2147483647, o = [];
    for (const [w, d] of [[14, 58], [66, 92], [140, 130]]) for (const k of [-1, 1]) for (let s = S0 + 260; s < LEN + 20; s += d * (.75 + q() * .5)) {
      const p = at(s, k * (HW + w + q() * 26)); if (near(p.x, p.z)[1] > HW + 8) o.push([p.x, p.z]);
    }
    return o;
  })();
  // 流されて道に入った機雷：[道の始まりからの m, 右へのずれ]
  const STRAY = [[640, 36], [930, -20], [1330, 14], [1660, 36], [2200, -28], [2480, 20], [2760, -10]];
  // 島の北の渦と、そこに集まった機雷
  const EDDY = { x: -900, z: 1660, r: 720 }, POOL = Array.from({ length: 20 }, (_, i) => [110 + (i * 97 % 300), i * 2.4]);
  // 書き込み：[読み始める所, 道が見えるようになる所]。道の始まりからの m
  const NOTE = [[150, 1230], [860, 2020], [1640, 2660], [2250, 1e5]];

  // ───────── 潮。右（北西）へ押す流れ。渦は、真ん中へ引き込みながら回す
  const TIDE = [[100, 0], [300, 2.4], [900, 2.4], [1150, .6], [1900, .6], [2150, 1.9]];
  function speed(a) {
    let v = TIDE[0][1]; for (let i = 1; i < TIDE.length; i++) { const [s0, v0] = TIDE[i - 1], [s1, v1] = TIDE[i]; if (a > s0) v = v0 + (v1 - v0) * clamp((a - s0) / (s1 - s0), 0, 1); }
    return v;
  }
  function flow(x, z) {
    const m = my(), v = speed(m.s - S0) * m.ebb, dx = x - EDDY.x, dz = z - EDDY.z, r = hyp(dx, dz) || 1, k = clamp((EDDY.r - r) / 250, 0, 1) * m.ebb;
    return [-.61 * v + (dz / r * 5 - dx / r * 3) * k, -.79 * v + (-dx / r * 5 - dz / r * 3) * k];
  }

  // ───────── 後ろの 12 隻。2 列で、自艦の通った跡をなぞる
  // q：c 列（-1 左、1 右）、d 自艦からの間、s 跡の始まりからの m、w いまの横のずれ、at 道の始まりからの m
  const ships = () => my().f.filter(f => !f.dead), lost = () => 12 - ships().length, out = () => ships().filter(f => f.free).length;
  // 自艦の通った跡の s m 目から、右へ w m の所
  function trail(s, w) {
    const l = my().trk, f = s => {
      let i = clamp(((s - l[0][2]) / 12) | 0, 0, l.length - 2); while (i && l[i][2] > s) i--; while (i < l.length - 2 && l[i + 1][2] < s) i++;
      const a = l[i], b = l[i + 1], u = (s - a[2]) / (b[2] - a[2] || 1); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    };
    const [x, z] = f(s), a = f(s - 36), b = f(s + 36), h = Math.atan2(b[1] - a[1], b[0] - a[0]); return { x: x - Math.sin(h) * w, z: z + Math.cos(h) * w, h };
  }
  function follow(f, dt) {
    const m = my(), k = f.q; f.v += clamp((m.sx ? 25 : clamp(K.P.v + (m.S - k.d - k.s) * .22, 0, 27)) - f.v, -4 * dt, 4 * dt); k.s += f.v * dt;
    // 前の船が沈みかけている間は、横へよけて通る
    const o = m.f.find(({ q, dead, gone }) => q.c === k.c && dead && !gone && q.s > k.s && q.s - k.s < 190); k.w += ((o ? -4 : OFF) * k.c - k.w) * Math.min(1, dt * .8);
    const q = trail(k.s, k.w); Object.assign(f, { h: q.h, vm: f.v, x: q.x - Math.cos(q.h) * f.v * dt, z: q.z - Math.sin(q.h) * f.v * dt });
    // 自艦が出たら、もう待たずに急ぐ。出口からは、島の西を南へ離れる
    if (m.sx && k.s > m.sx - 20) Object.assign(f, { free: 1, vm: 25, path: [[-2060 + k.c * 34, 2050], [-2250 + k.c * 40, 3300], [-2300, 6e3]] });
  }
  function fleet() {
    const m = my(); m.f = []; for (let i = 0; i < 12; i++) {
      const c = i % 2 ? 1 : -1, f = Q.lite(i % 5 === 3 ? 'xcb' : 'xlst', 0, 0, { n: '上陸部隊の船', trk: 1, sz: .62, L: 104, B: 16, top: 17 }), go = f.stp, d = 215 + (i >> 1) * GAP;
      f.q = { c, d, w: c * OFF, s: m.S - d, at: m.s - d }; f.v = K.P.v; f.stp = (f, dt) => { if (!f.dead && !f.free) follow(f, dt); go(f, dt); }; follow(f, 0); m.f.push(f);
    }
  }
  // 灯り：マストと船尾は白、左は赤、右は緑
  function lights(f) {
    const q = (u, y, w, c, s) => { const p = K.loc(f, u * f.L, y, w); fx.dot(p[0], p[1], p[2], c, s, .05); }, k = f.B * .5, own = f === K.P;
    q(-.47, 10, 0, own ? [9, 8.4, 6.6] : [5, 4.6, 3.6], own ? 4.4 : 3.4); q(.12, Math.min(f.top + 7, 38), 0, [4, 3.8, 3], 2.8);
    q(.1, 14, -k, [5, .5, .3], 3); q(.1, 14, k, [.4, 4.6, 1.4], 3);
  }

  // ───────── 海の上に描く物：道の両側の線、潮の筋、渦、見つけた機雷の印
  function draw(dt) {
    const B = K.B, P = K.P, m = my(); if (B.over || B.ph > 2) return; const L = (a, b, w, c) => W.line(a.x, W.height(a.x, a.z) + 1.5, a.z, b.x, W.height(b.x, b.z) + 1.5, b.z, w, ...c, 0);
    if (!B.cine) for (const w of [-HW, HW]) {
      const k = clamp((m.w * Math.sign(w) - 35) / 40, 0, 1), c = [.05 + .85 * k, .3 + .1 * k, .19 - .12 * k];
      for (let s = Math.max(S0, Math.floor((m.s - 160) / 40) * 40); s < Math.min(m.to, m.s + 1500); s += 40) L(at(s, w), at(Math.min(s + 34, m.to), w), 1.7, c);
    }
    for (const q of m.fl) {
      let dx = q[0] - P.x, dz = q[1] - P.z; if (dx > 420) q[0] -= 840; else if (dx < -420) q[0] += 840; if (dz > 420) q[1] -= 840; else if (dz < -420) q[1] += 840;
      const [u, v] = flow(...q), k = hyp(u, v); if (k < .3) continue; q[0] += u * 4 * dt; q[1] += v * 4 * dt; const l = 9 * Math.min(k, 3) / k;
      L({ x: q[0] - u * l, z: q[1] - v * l }, { x: q[0], z: q[1] }, 1, [.035, .062, .078]);
    }
    if (hyp(P.x - EDDY.x, P.z - EDDY.z) < 1600) for (let a = 0; a < 3; a++) for (let i = 0; i < 14; i++) {
      const g = j => { const r = 50 + j * 32, h = a * 2.094 + j * .3 - B.t * .16; return { x: EDDY.x + Math.cos(h) * r, z: EDDY.z + Math.sin(h) * r }; };
      L(g(i + 1), g(i), 2.2, [.05 * m.ebb, .085 * m.ebb, .1 * m.ebb]);
    }
    const on = (B.t * 1.6 | 0) % 2; for (const q of M.l) if (q.e) {
      const d = hyp(q.x - P.x, q.z - P.z), y = W.height(q.x, q.z), k = q.e.tru ? .3 : 1; if (d < 620) W.line(q.x, y + 4, q.z, q.x, y + (q.e.tru ? 9 : 13), q.z, 1.3, .9 * k, .22 * k, .08 * k, 0);
      if (!q.e.tru && on && d < 900) fx.dot(q.x, y + 14, q.z, [9, 1.6, .7], 5, .05);
    }
  }
  // 探照灯。前の海を照らし、進む先に機雷があれば、そこへ向ける
  function beam(dt) {
    const m = my(), P = K.P, q = m.hot, k = Math.min(1, dt * 3), to = q ? Math.atan2(q.z - P.z, q.x - P.x) : P.h + Math.sin(K.B.t * .7) * .34;
    m.ba += wrap(to - m.ba) * k; m.bd += ((q ? hyp(q.x - P.x, q.z - P.z) : 280) - m.bd) * k;
    const x = P.x + Math.cos(m.ba) * m.bd, z = P.z + Math.sin(m.ba) * m.bd, [u, v, w] = K.loc(P, P.L * .12, 27, 0);
    m.lt ||= W.lamp(x, 22, z, 90, [1.5, 1.6, 1.5]); Object.assign(m.lt, { x, z });
    for (const [q, b, k] of [[1, 17, .004], [.55, 9, .009], [.2, 5, .022]]) W.line(u + (x - u) * q, v + (2 - v) * q, w + (z - w) * q, u, v, w, b, k, k, k * .94);
  }

  // ───────── 機雷の見え方と、ねらえる物。進む先をふさぐ機雷だけを、ねらえるようにする
  function mines(dt) {
    const B = K.B, P = K.P, m = my(), c = Math.cos(P.h), s = Math.sin(P.h), exit = m.sx > 0;
    // 渦に集まった機雷は、潮が止まるまで回っている
    m.turn += .05 * m.ebb * dt;
    m.pool.forEach((q, i) => {
      const [r, a] = POOL[i], h = a - m.turn; q.x = EDDY.x + Math.cos(h) * r; q.z = EDDY.z + Math.sin(h) * r; if (q.e) Object.assign(q.e, { x: q.x, z: q.z });
    });
    M.step(dt); if ((m.tk -= dt) > 0) return; m.tk = .2; m.hot = null; let bd = 520; for (const f of ships()) f.q.at = where(f, f.q.at)[0]; const tail = Math.min(m.s, ...ships().map(f => f.q.at));
    for (const q of M.l.slice()) {
      const dx = q.x - P.x, dz = q.z - P.z, f = dx * c + dz * s, w = -dx * s + dz * c, d = hyp(dx, dz); q.see = K.lit(q.x, q.z) > .5 ? 900 : q.big ? 340 : 260; if (!q.e) continue;
      q.e.tru = (q.big ? exit || f > 0 && d < 480 : f > 0 && f < 240 && Math.abs(w) < 46) ? 0 : 1; if (!q.e.tru && d < bd) { bd = d; m.hot = q; }
      // 全部の船が通り過ぎた後の機雷は、片付ける
      if (!q.big && d > 700 && where(q, tail)[0] < tail - 200) M.cut(q);
    }
    // 右前に見つけた機雷が、初めて道をふさいだ時
    if (m.hot && !m.said && !B.cine) { const q = m.hot, b = wrap(Math.atan2(q.z - P.z, q.x - P.x) - P.h); if (b > .03 && b < 1) { m.said = 1; UI.first(t.say('mine')); Snd.play('alarm'); } }
    if (m.hot && B.lock?.k !== 'n' && !K.I.drag && !B.cine && bd < 380 && m.hot !== m.lk) { m.lk = m.hot; B.lock = m.hot.e; }
  }
  // 潮が止まると、沈んでいた機雷が、まだ通っていない所に浮いてくる
  function rise(dt) {
    const m = my(), P = K.P; if ((m.up -= dt) > 0) return; m.up = 5;
    const l = ships().filter(f => !f.free && LEN - f.q.at > 260), f = m.sx ? l.length && K.pick(l) : null; if (m.sx && !f) return;
    const s = f ? f.q.at + rnd(230, 290) : m.s + rnd(290, 350); if (s > LEN - 20) return; const q = at(s, f ? f.q.c * OFF + rnd(-10, 10) : rnd(-45, 45));
    M.put(q.x, q.z, { kin: 1, fd: 900, see: 1500, drop: 1, big: 1 });
  }

  // 後ろの船が触れた時。続けて触れた時は、1 度だけ
  const on = { hit(a) { const m = my(), B = K.B; if (a === K.P && !m.ow && !B.over) { m.ow = 1; UI.first(t.say('own')); } if (!a.trk || B.over || B.t - (m.ht || -9) < 6) return; m.ht = B.t; Q.must(t.say('hit')); } };

  // ───────── 進み具合
  function run(dt) {
    const B = K.B, P = K.P, m = my(), [u, v] = flow(P.x, P.z); if (!B.cine) { P.x += u * dt; P.z += v * dt; }
    const e = m.trk[m.trk.length - 1], d = hyp(P.x - e[0], P.z - e[1]); m.S = e[2] + d; if (d > 12) m.trk.push([P.x, P.z, m.S]);
    [m.s, m.w] = where(P, m.s); m.side = -u * Math.sin(P.h) + v * Math.cos(P.h); m.to = Math.min(m.tg, m.to + 700 * dt);
    if (!m.sx && m.s > LEN - 15) m.sx = m.S;
    const a = m.s - S0; if (m.nt < 4 && a > NOTE[m.nt][0]) { Q.must(t.say('note.' + m.nt)); Snd.play('click'); m.tg = Math.min(LEN, S0 + NOTE[m.nt][1]); if (++m.nt > 3) m.tl = slack(); }
    if (!m.hf && a > 1800) { m.hf = 1; if (!lost()) Q.must(t.say('half')); }
    if (m.tl > 0) { m.tl = Math.max(0, m.tl - dt); m.ebb = clamp(m.tl / 25, 0, 1); if (!m.tl) { UI.alert('潮が止まった'); Snd.play('alarm'); if (!m.sx || ships().some(f => !f.free)) Q.must(t.say('slack')); } } else if (m.tl === 0) rise(dt);
    if (Math.abs(m.w) > 84 && !m.sx && m.s > S0 + 200 && B.t - (m.wt || -9) > 6) { m.wt = B.t; UI.alert('道から外れる'); Snd.play('alarm'); }
    // 目標を見失わないように、カメラは道の先へ向く
    const f = m.sx && ships().filter(f => !f.free).pop(); B.last = f ? { x: f.x, z: f.z } : at(Math.min(LEN + 200, m.s + 420));
  }

  // ───────── 出口の外で待つ艇。機雷のある所へは入らず、自艦が出ると向かってくる
  const site = { x: -2700, z: 1350, site: 1 };
  const shoot = (e, dt) => { const g = e.goal; e.goal = g && g.site ? null : g; Q.atk(e, dt); if (g && g.site) e.goal = my().sx ? null : g; };
  function boats(l, say, g) {
    const w = Q.wave(l, { x: site.x, z: site.z, g: g || (() => site) }); for (const e of w) Object.assign(e, { act: shoot, rd: g ? e.rd : 260 });
    if (say) Q.must(t.say('foe', { n: w.length }));
  }

  return {
    sky: 'night', night: 1, land: ['tokara'], cpMax: 2, lone: 1, rr: 1500, mr: 2400,
    gl: { 1: ['機雷の間の道を通る', '線の間を進む。照明弾で、先の機雷が見える'], 2: ['12 隻を連れて海峡を抜ける', '潮が止まる前に、後ろの船も全部出す'] },
    open(ph) {
      const P = K.P, s = S0 + (ph > 1 ? 1900 : 0), q = at(s); W.U.uAmp.value = .35; Object.assign(P, { x: q.x, z: q.z, h: q.h, v: 14 }); K.M.kn = KNOT / P.c.kn; K.I.thr = K.I.thrS = .7;
      // s・w 道の中の位置、S 進んだ m、sx 出口に着いた時の S、to・tg 見えている道の端、nt 読んだ書き込みの数、tl 潮が止まるまでの秒、ebb 潮の強さ
      const re = ph > 1, m = K.B.my = {
        s, w: 0, S: s, sx: 0, to: s, tg: S0 + (re ? NOTE[2][1] : 620), nt: re ? 3 : 0, hf: 0, said: re, tl: null, ebb: 1, turn: 0, tk: 0, up: 0, side: 0, ba: q.h, bd: 200, n: 12, trk: []
      };
      for (let a = s - 1140; a <= s; a += 20) { const q = at(a); m.trk.push([q.x, q.z, a]); }
      m.fl = Array.from({ length: 46 }, () => [P.x + rnd(-420, 420), P.z + rnd(-420, 420)]); fleet();
      M.spawn({ l: FIELD.filter(([x, z]) => near(x, z)[0] * 20 > s - 900), kin: 1, fd: 900, on }); m.pool = POOL.map(() => M.put(0, 0, { kin: 1, fd: 900 }));
      for (const [a, w] of STRAY) if (S0 + a > s + 200) { const p = at(S0 + a, w); M.put(p.x, p.z, { kin: 1, fd: 900, big: 1 }); }
    },
    close() { if (K.M) K.M.kn = 1; dark(K.B && K.B.my); },
    // 船尾灯のすぐ後ろから、列の横を下がって、後ろの 12 隻を見せる
    CINE: { line(u) { const k = u * u * (3 - 2 * u), q = trail(my().S - 90 - k * 640, 74 - k * 22), P = K.P; Q.eye(q.x, 15 + k * 40, q.z, P.x, 14 - k * 4, P.z); } },
    cineEnd(k) { if (k === 'line') K.cine('in', 4); },
    flareAt() { const l = K.B.lock, q = l && 'sml'.includes(l.k) ? l : at(Math.min(LEN, my().s + 620)); return [q.x, q.z]; },
    // 流されて線に近づくと、戻す向きの舵を勧める
    adv() {
      const m = my(), P = K.P; if (m.sx || K.B.ph > 2) return null;
      const w = m.w + (P.v * Math.sin(wrap(P.h - at(m.s).h)) + m.side) * 3.4; return Math.abs(w) > 60 ? { k: w > 0 ? -1 : 1, m: 0, t: 0 } : null;
    },
    tick(dt) {
      const m = my(), B = K.B; if (B.over) return; if (B.ph < 3) { run(dt); mines(dt); }
      draw(dt); if (B.ph < 3) beam(dt); else dark(m); for (const f of ships()) lights(f); lights(K.P); m.n = ships().length;
    },
    // 海図の写し：読んだ所までの道を、レーダーにも描く
    rad(g) {
      const m = my(); g.strokeStyle = 'rgba(127,224,176,.8)'; g.lineWidth = 13;
      for (const w of [-HW, HW]) { g.beginPath(); for (let s = S0; s <= m.to; s += 60) { const q = at(s, w); if (s > S0) g.lineTo(q.x, q.z); else g.moveTo(q.x, q.z); } g.stroke(); }
    },
    marks() {
      const m = my(), o = []; if (K.B.ph > 2) return o; const f = m.sx && ships().filter(f => !f.free).pop();
      if (f) o.push({ x: f.x, z: f.z, y: 26, n: `最後の船　あと ${Math.max(0, Math.round((LEN - f.q.at) / 10) * 10)} m`, t: '最後の船', c: '#7fd0ff', ar: 1 });
      else if (!m.sx) {
        const s = Math.min(m.to, S0 + Math.ceil((m.s - S0 + 90) / 400) * 400), q = at(s);
        o.push({ x: q.x, z: q.z, y: 8, n: `次の所　${Math.round((s - m.s) / 10) * 10} m`, t: '次の所', c: '#7fe0b0', ar: 1 });
      }
      return o;
    },
    bar() { const m = my(); return m.tl == null || K.B.ph > 2 ? null : [m.tl / slack(), m.tl > 0 ? `　潮が止まるまで ${Math.ceil(m.tl)} 秒` : '　潮が止まった', 0]; },
    loss: () => ['沈んだ船', lost(), 3],
    lostF(f) {
      if (!f.trk || K.B.over) return; const n = lost(); UI.mark('後ろの船　沈没', 1); if (n > 2) K.fail('後ろの船が 3 隻沈んだ');
    },
    ap() {
      const m = my(), P = K.P; if (m.sx) { const d = hyp(P.x + 2130, P.z - 1500); return d > 170 ? [-2130, 1500, { thr: .9 }] : [P.x, P.z, { thr: .3, h: P.h + .4 }]; }
      // 流される分だけ、潮の来る側へ向ける
      const q = at(m.s + 170), a = Math.atan2(q.z - P.z, q.x - P.x), [u, v] = flow(P.x, P.z);
      return [q.x, q.z, { thr: 1, h: a - Math.asin(clamp((-u * Math.sin(a) + v * Math.cos(a)) / Math.max(8, P.v), -.6, .6)) }];
    },
    PH: {
      1: {
        goal: () => `線の間を進む　船 ${my().n} 隻　${tide()}`,
        enter() { Q.solo(); Snd.music('dark'); K.cine(UI.brisk ? 'in' : 'line', UI.brisk ? 5 : 7.4); t.run('go', null, 1); },
        step() { const B = K.B; if (!B.done && my().s > S0 + 1960) { B.done = 1; K.go(2); } }
      },
      2: {
        goal: () => my().sx ? `後ろの船を守る　抜けた船 ${out()}／${my().n}` : `海峡を抜ける　船 ${my().n} 隻${my().tl == null ? '　' + tide() : ''}`,
        enter(re) {
          const B = K.B; B.co = Math.max(B.co || 0, 2); if (re) { Q.solo(); K.cine('in', 5); } Snd.music('strait', 2);
          Q.at(re ? 6 : 3, () => { boats([['haze', 0, 0], ['ida', -140, 160], ['haze', 60, -190], ['haze', -200, -60]], 1); Snd.music('fight', 2); });
        },
        step() {
          const B = K.B, m = my(); if (B.done) return;
          if (!m.w1 && m.s > S0 + 2650) { m.w1 = 1; boats([['haze', -300, -500], ['haze', -420, 260], ['haze', -560, -120]]); }
          // 自艦が出ると、2 隻が自艦へ、2 隻が後ろの船へ向かってくる
          if (m.sx && !m.w2) {
            m.w2 = 1; Snd.music('last', 1.5); { const n = ships().filter(f => !f.free).length; if (n > 1) Q.must(t.say('wait', { n })); } boats([['haze', -500, -700], ['ida', -650, -560], ['haze', -800, 500], ['ida', -900, 640]], 0, () => (m.w2 = -m.w2) > 0 ? K.pick(ships()) : K.P);
          }
          if (m.sx && ships().every(f => f.free)) { B.done = 1; B.tEnd ||= B.t; Snd.music(null, 3); Q.at(3.5, () => K.go(3)); }
        }
      },
      3: {
        goal: () => '',
        // 南へ向かう列を、先頭の自艦の前から見る。奥に島
        enter() {
          const P = K.P, m = my(), h = 2.1, c = Math.cos(h), s = Math.sin(h); M.clear(); K.put(P, { x: -2250, z: 2500, h, v: 9 });
          for (const f of K.E) if (!f.dead) Object.assign(f, { tru: 1, act: null, g: [], gone: f.k === 'n' ? 1 : 0 });
          ships().forEach((f, i) => {
            const d = 210 + (i >> 1) * GAP, w = i % 2 ? OFF : -OFF; Object.assign(f, { free: 1, h, v: 9, vm: 9, path: null, x: P.x - c * d - s * w, z: P.z - s * d + c * w });
          });
          UI.cut(); m.n = ships().length; Q.calm(t.say('end', { n: m.n }), null, { c: ['20 時 55 分', 'トカラ海峡の南'], a: 1.76, d: innerWidth < innerHeight ? 270 : 210, y: 38, thr: .45 });
        },
        step() { }
      }
    }
  };
  function dark(m) { if (m && m.lt) { W.lampOff(m.lt); m.lt = null; } }
  function tide() { const v = my().side, n = Math.round(Math.abs(v) / 1.2); return n ? `潮 ${v > 0 ? '右' : '左'}へ ${n} ノット` : '潮 なし'; }
});
