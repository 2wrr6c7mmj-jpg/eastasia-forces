// 桁外れの艦に共通の仕掛け：巨弾の斉射と着弾予想、砲塔の旋回、壊れた所の火
const Big = K => {
  const { W, fx, clamp, rnd, wrap, inside, wound, shell, muzzle, loc, lose, after } = K, B = () => K.B;
  // 974 mm 弾の着水：水柱は灯台より高い
  function impact(s) { const D = s.dm || 1; fx.column(s.x, s.z, s.ck || 1); Snd.at('column', s.x, s.z, s.ck || 1); W.lamp(s.x, 26, s.z, 130, [2.6, 1.5, .7], .3); const d = Math.hypot(K.P.x - s.x, K.P.z - s.z); if (inside(K.P, s.x, K.P.alt + 3, s.z, 3)) { fx.boom(s.x, 9, s.z, 3.4); Snd.at('boom', s.x, s.z, 2.4); wound(150 * D * (K.P.air ? .5 : 1), s.x, 6, s.z, `${K.Y ? K.Y.n : '敵'}の主砲弾を受けて沈没した`); } else if (d < 60 + K.P.L * (K.P.air ? .12 : .24)) { const k = 1 - Math.max(0, d - K.P.L * (K.P.air ? .12 : .24)) / 60; // 空母は船体が大きく、同じ円でも何発も当たるので、1 発を軽くする
      wound(17 * k * D, s.x, 0, s.z, `${K.Y ? K.Y.n : '敵'}の主砲弾を受けて沈没した`); const u = d || 1; K.P.kx += (K.P.x - s.x) / u * 16 * k; K.P.kz += (K.P.z - s.z) / u * 16 * k; K.P.rv += rnd(-.2, .2) * k; } }
  // 六連装の斉射：着弾の予想円を先に出す
  const LD = .34;
  function salvo(q, tx, tz, o = {}) {
    if (!o.port) { const g = (o.T || clamp(Math.hypot(tx - q.x, tz - q.z) / 520, 4.3, 9)) * LD; tx += K.P.vx * g; tz += K.P.vz * g; const lb = (K.M.bf || 0) * (o.r || 78) * .3; tx += Math.sin(K.P.h) * lb; tz -= Math.cos(K.P.h) * lb; } const e = K.Y, i = q.i, D0 = Math.hypot(tx - q.x, tz - q.z), T0 = (o.T || clamp(D0 / 520, 4.3, 9)) * (o.port ? 1 : 1.42 * DF().rt), a = Math.atan2(tz - q.z, tx - q.x), c = Math.cos(a), s = Math.sin(a), [mx, my, mz] = muzzle(i); const N = o.n || 6, gap = o.gap || 7.6; for (let k = 0; k < N; k++) { const zz = (k - (N - 1) / 2) * gap, sx = mx - s * zz, sz = mz + c * zz, r = Math.sqrt((k + .5) / N) * (o.r || 78) * .72 * (N < 4 ? .8 : 1), b = k * 2.4 + rnd(6); shell({ sx, sy: my, sz, ex: tx + Math.cos(b) * r, ey: o.port ? 8 : 0, ez: tz + Math.sin(b) * r, T: T0 * rnd(.97, 1.03), H: D0 * .13, v: D0 / T0, dmg: 1, big: 1, dm: o.dm, ck: o.ck, port: o.port || 0, cal: 974, w: 6 }); }
    fx.bigflash(mx, my, mz, c, s, o.fk || 1.15); q.kick = 1; q.i.cdv = 1; if (o.open !== 0) q.open = 5; e.roll += (Math.sin(a - e.h)) * -.004; const D = Math.hypot(K.P.x - e.x, K.P.z - e.z); K.B.fl = 1; K.B.flD = D; W.skyFlash(0, mx - K.P.x, mz - K.P.z, 90 + D * .04, [1.25, .68, .3], 1); K.B.last = { x: e.x, z: e.z, t: K.B.t }; Snd.at('giant', e.x, e.z, 1); if (D < 1500) W.shake = Math.max(W.shake, .9); if (!o.port) K.rings.push({ x: tx, z: tz, r: (o.r || 78) * .72 + 12, t: 0, T: T0 }); return T0;
  }
  function volley(o) { const L = K.Y.tur.filter(q => q.hp > 0 && q.on); if (!L.length) return 0; const q = L[(K.B.vn = (K.B.vn || 0) + 1) % L.length], D = Math.hypot(K.P.x - q.x, K.P.z - q.z), T0 = clamp(D / 520, 4.3, 9), k = rnd(.55, 1); salvo(q, K.P.x + K.P.vx * T0 * k + rnd(-40, 40), K.P.z + K.P.vz * T0 * k + rnd(-40, 40), { T: T0, ...o }); return 1; }

  // 砲塔・機関室が壊れる
  function broke(q) {
    q.hp = 0; const e = K.Y; K.B.score += q.val; UI.pop(q.val); UI.mark(`${q.n} 破壊`, 1); K.B.sl = 1; W.lamp(q.x, q.y + 30, q.z, 900, [4.4, 2.5, 1.1], 1.5); fx.boom(q.x, q.y, q.z, 6); fx.boom(q.x, q.y + 26, q.z, 4); Snd.at('blast', q.x, q.z, 1); W.shake = Math.max(W.shake, 1.2); K.B.log.push({ t: K.B.t, x: q.x, z: q.z, n: q.n });
    const f = W.lamp(q.x, q.y + 18, q.z, q.tur ? 200 : 160, [1.5, .64, .17]); e.fires.push({ q, l: f, k: q.tur ? 4 : 3, t: rnd(9) }); if (q.tur) { lose(e, q.i, 2.4); for (let i = 0; i < 5; i++) after(.25 + i * .28, () => { const p = loc(e, q.i.x + rnd(-24, 24), q.i.y + rnd(0, 14), rnd(-20, 20)); fx.boom(...p, 3); }); } else { q.i.off = 1; q.i.mesh.material = e.s.mat; for (let i = 0; i < 24; i++) fx.puff(q.x + rnd(-16, 16), q.y + rnd(0, 20), q.z + rnd(-16, 16), W.C.white, 16, rnd(2, 5), rnd(20, 60)); } K.M.PH[K.B.ph].broke?.(q);
  }
  function fires(dt) { for (const f of K.Y.fires) { f.t += dt; const q = f.q, y = q.i.y + (q.tur ? 8 : 20), [x, , z] = loc(K.Y, q.i.x, y, q.i.z); Object.assign(f.l, { x, y: y + 20, z }); f.l.k = .8 + .2 * Math.sin(f.t * 11) * Math.sin(f.t * 7.1); if (Math.random() < dt * 14) fx.burn(x + rnd(-14, 14), y, z + rnd(-14, 14), f.k); } }
  function turrets(dt, rate = .16, lim = 2.5) { const e = K.Y; for (const q of e.pt) { const i = q.i;[q.x, q.y, q.z] = loc(e, i.x, i.y + i.top * .4, i.z); if (!q.tur || i.off) continue; const tx = q.ax ?? K.P.x, tz = q.az ?? K.P.z, df = wrap(Math.atan2(tz - q.z, tx - q.x) - e.h - i.yaw - i.a); i.a = clamp(wrap(i.a + clamp(df, -rate * dt, rate * dt)), -lim, lim); i.o.rotation.y = -(i.yaw + i.a); q.on = Math.abs(wrap(Math.atan2(tz - q.z, tx - q.x) - e.h - i.yaw - i.a)) < .16; if (q.kick) { q.kick = Math.max(0, q.kick - dt * .7); i.mesh.position.x = -5 * q.kick * q.kick / i.p.s; } } }
  // ───────── どの作戦からでも出せる部品（bs_*.js）に共通
  // 部位の耐久に掛ける難しさ。「ふつう」で前の作戦と同じ強さになるように割り戻す
  const hpk = () => DF().hp / DFS[1].hp;
  // 途中で数字を変える。s は艦の設定、o は spawn に渡す物と同じ形（変える所だけでよい）
  const tune = (s, o) => { for (const k in o) s[k] && o[k] && s[k].constructor === Object ? Object.assign(s[k], o[k]) : (s[k] = o[k]); };
  // 艦に付けた予約。段階が変わっても、作戦が場面を替えても続き、出し直すと消える
  const later = (e, t, f) => (e.tm ||= []).push({ t, f });
  function run(e, dt) {
    const l = e.tm || [];
    for (let i = 0; i < l.length; i++) {
      if ((l[i].t -= dt) > 0) continue;
      l.splice(i--, 1)[0].f();
      if (K.Y !== e) return;
    }
    const m = e.film;
    if (m && !m.z && (!K.B.cine || K.B.cine.k !== m.k || K.B.cine.t > m.T - 1.2)) { m.z = 1; m.end?.(); }
  }
  // 片付け：灯りと 2 つ目の船体を消す。本体は、このコマの終わりに battle.js が片付ける
  function drop(e) {
    if (!e) return;
    for (const l of [...e.fires.map(f => f.l), ...e.pt.map(q => q.l), ...(e.lamps || [])]) l && W.lampOff(l);
    e.s2?.dispose();
    Object.assign(e, { fires: [], pt: [], lamps: [], tm: [], s2: null, dead: 1, gone: 1, stp() { } });
    e.s.root.visible = false;
    if (K.Y === e) K.Y = null;
  }
  // 登場の場面を照らす照明弾。l は艦から見た [前, 右] の列。1 秒おきに上がり、すぐ燃え始める
  function stars(e, l) {
    l.forEach(([f, r], i) => later(e, .3 + i, () => {
      const a = K.A && !K.A.out ? K.A : K.P, p = loc(e, f, 0, r);
      K.star(a.x, 14, a.z, p[0], p[2]);
      Object.assign(K.st[K.st.length - 1], { t: -.35, t0: .35 });
    }));
  }
  // 途中の段階から出す時：壊れた後の姿にする（音も点も無し）
  function wreck(q) {
    const e = q.par;
    q.hp = 0; q.i.off = 1;
    if (q.tur) e.s.tilt.remove(q.i.o);
    e.fires.push({ q, l: W.lamp(q.x || 0, 40, q.z || 0, q.tur ? 200 : 160, [1.5, .64, .17]), k: q.tur ? 4 : 3, t: rnd(9) });
  }
  // 沈み始め：点と記録。弾は、当たりを調べている途中なので、次のコマで消す
  function down(e) {
    const b = K.B;
    Object.assign(e, { dying: 1, dt: 0 });
    b.ST = null; b.score += e.val; b.kills++;
    b.log.push({ t: b.t, x: e.x, z: e.z, n: e.n, k: 'b' });
    later(e, 0, () => { K.sh = []; K.rings = []; K.tp = []; K.ms = K.ms.filter(m => m.own); });
    Snd.music(null, 2);
  }
  // 沈む場面を T 秒映す。終わる 1.2 秒前か、飛ばされた時に end を 1 回呼ぶ。作戦の側が場面を出していれば、映さずに待つ
  function film(e, k, T, end) {
    if (K.B.over) return;
    if (K.B.cine) return later(e, T - 1.2, () => end?.());
    K.cine(k, T);
    e.film = { k, T, end };
  }
  // カメラの置き場所 l（f から見た [前, 高さ, 右]）が、陸や島に埋まらず、艦も隠れない側を選ぶ。1 が右、-1 が左
  function side(f, l, d = 1) {
    const bad = s => l.reduce((n, [a, y, b]) => {
      const [x, , z] = loc(f, a, 0, b * s);
      if (Land.on) n += (Land.sd(x, z) > -25 ? 3 : 0) + (Land.block(x, z, f.x, f.z, y, 30) ? 2 : 0);
      for (const m of W.isl) {
        const o = m.userData, dx = f.x - x, dz = f.z - z, u = clamp(((o.x - x) * dx + (o.z - z) * dz) / (dx * dx + dz * dz || 1), 0, .7);
        if (Math.hypot(x + dx * u - o.x, z + dz * u - o.z) < o.r + 25) n += u < .1 ? 3 : 1;
      }
      return n;
    }, 0);
    return bad(d) <= bad(-d) ? d : -d;
  }
  return { impact, salvo, volley, broke, fires, turrets, hpk, tune, later, run, drop, stars, wreck, down, film, side };
};
