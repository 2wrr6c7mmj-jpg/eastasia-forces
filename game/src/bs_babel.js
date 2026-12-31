// 規格外の砲バベル：砲身 312 m の固定砲。見えている相手を撃ち、撃った後の装填の間だけ尾栓が開く。
// 山（Land）か小島（W.islands）が間にあれば撃たれない。決めた距離より内側の真下も撃てない
const BsBabel = (K, Q) => {
  const { W, T, fx, rnd, wrap, clamp, sm, after, loc } = K, S0 = 2, ELV = .62;
  // 砲身の軸：据えた所からの前後と高さ（m）
  const PX = -13 * S0, PY = 11 * S0;
  let art = null;
  const me = () => K.B?.bs?.babel || null;
  const tell = (e, k, ...a) => e.c.on?.[k]?.(...a);
  // 地面の高さ。実際の地形と、円い小島の高い方
  function ground(x, z) {
    let y = Land.on ? Land.y(x, z) : 0;
    for (const m of W.isl) { const o = m.userData; if (Math.hypot(x - o.x, z - o.z) < o.r) y = Math.max(y, Port.land(m, x, z)); }
    return y;
  }

  // 台の高さ。下の地面のいちばん高い所に合わせ、低い側は台の足で埋める
  function foot(x, z) {
    let y = Math.max(12, ground(x, z));
    for (let a = 0; a < 6.2; a += .524) y = Math.max(y, ground(x + Math.cos(a) * 56, z + Math.sin(a) * 56));
    return y;
  }

  // ───────── 出す・片付ける
  // x・z 据える所（高さは地面から決まる。y で決めてもよい）、h 砲の向き、arc そこから左右へ回れる角、turn 回る速さ
  // hp 耐久、cd 撃つ間隔（ふだん・残り 4 割から）、first 初めの 1 発まで、see 見つけてから撃つまで
  // min これより内側は撃てない、open 尾栓が開いている秒、arm 閉じている時に通る割合、dm 威力、r 円、fd 味方の船への傷
  // lead 船の動きをどこまで先読みしてねらうか（1 なら、まっすぐ進む船には必ず当たる。.5 なら、全速でまっすぐ進めば外れる）
  // cap 1 発撃つごとに減る耐久の上限（割合。特殊攻撃 1 回で終わらせないため。1 で無し）
  // veil 1 なら、自艦が陰にいる間はこちらからもねらえない、low 1 なら、尾栓に弾が入るのは真下にいる時だけ（遠くでは湯気だけ出る）
  // prey 自艦を撃てない時にねらう相手（{x,z} か船）を返す関数。無ければ撃たずに待つ、ring 0 なら真下の境の線を描かない
  function spawn(o = {}) {
    clear();
    const P = K.P, c = {
      hp: 4300, val: 8000, arc: .6, turn: .09, cd: [12.5, 10], first: 9, see: 1.6, min: 900, open: 6, arm: .3, cap: .4, lead: .5, dm: 2.3, r: 104, fd: 400, ring: 1, ...o,
    };
    const x = c.x ?? P.x + 2600, z = c.z ?? P.z, h = c.h ?? Math.atan2(P.z - z, P.x - x), hp = c.hp * DF().hp, y = c.y ?? foot(x, z);
    const g = new T.Group(), up = new T.Group(), tr = new T.Group();
    const base = Giant.mesh('babbase', '#767b70', S0), gun = Giant.mesh('babel', '#676d64', S0), leg = Giant.mesh('tress', '#6a7067', S0);
    up.position.set(PX, PY, 0);
    up.rotation.z = ELV;
    up.add(gun);
    tr.add(base, up);
    const tw = [46, 92].map((d, i) => {
      const m = i ? leg.clone() : leg;
      m.position.x = d * S0;
      tr.add(m);
      return { m, d: d * S0, top: S0 * (11 + Math.tan(ELV) * (d + 13) - 5.4 / Math.cos(ELV)) };
    });
    g.position.set(x, y, z);
    g.add(tr);
    W.scene.add(g);
    const mats = [base, gun, leg].map(m => m.material);
    const e = {
      k: 'f', x, z, y0: y, h, h0: h, a: 0, v: 0, vx: 0, vz: 0, alt: y - 8, gy: y + 26, hp, max: hp, L: 170, B: 130, top: 90, sc: 1, val: c.val, n: 'バベル',
      arm: c.arm, cd: c.first, cd0: c.first, vt: 0, lt: 0, vis: 0, st: 'hide', bk: 1, bkt: 1e9, boss2: 1, fires: [], i: { o: up, muzzle: 157 * S0, h: 0 },
      up, tr, gun, tw, c, stp: run,
      s: { root: g, tilt: g, mat: gun.material, items: [], place() { }, dispose() { W.scene.remove(g); mats.forEach(m => m.dispose()); } },
    };
    stand(e);
    floor(e);
    K.E.push(e);
    (K.B.bs ||= {}).babel = e;
    return e;
  }
  function clear() {
    const e = me();
    if (!e) return;
    Object.assign(e, { gone: 1, dead: 1, dn: 1, hid: 1 });
    e.s.root.visible = false;
    K.B.bs.babel = null;
  }
  // 砲身を支える 2 本の塔。足は、その下の地面に届くまで伸ばす
  function stand(e) {
    const c = Math.cos(e.h), s = Math.sin(e.h);
    e.tr.rotation.y = -e.h;
    for (const t of e.tw) {
      const y = Math.min(ground(e.x + c * t.d, e.z + s * t.d) - e.y0 - 2, t.top - 8);
      t.m.position.y = y;
      t.m.scale.y = .01 * (t.top - y) / 61.4;
    }
  }

  // 1 発ごとの耐久の下限。撃たない間も、15 秒で決め直す
  const floor = e => { e.keep = Math.max(0, e.hp - e.max * e.c.cap); e.ft = 15; };

  // ───────── 見えるか
  // 砲の高さから自艦の帆柱まで、まっすぐ結んだ線が山か小島で切れるか。砲が立っている小島は数えない
  function sees(e, P) {
    if (Land.on && Land.block(e.x, e.z, P.x, P.z, e.y0 + 40, 20, 0)) return 0;
    const dx = P.x - e.x, dz = P.z - e.z, l2 = dx * dx + dz * dz || 1;
    for (const m of W.isl) {
      const o = m.userData;
      if (Math.hypot(e.x - o.x, e.z - o.z) < o.r) continue;
      const u = clamp(((o.x - e.x) * dx + (o.z - e.z) * dz) / l2, 0, 1);
      if (u < .995 && Math.hypot(e.x + dx * u - o.x, e.z + dz * u - o.z) < o.r * .74) return 0;
    }
    return 1;
  }

  // ───────── 毎コマ
  function run(e, dt) {
    if (e.dead) return fall(e, dt);
    const B = K.B, P = K.P, c = e.c;
    e.h = e.h0 + e.a;
    stand(e);
    if (!e.half && e.hp < e.max * .5) { e.half = 1; tell(e, 'half', e); }
    e.rc = Math.max(0, (e.rc || 0) - dt * .4);
    e.gun.position.x = -11 * S0 * e.rc * e.rc;
    if (e.steam > 0) e.steam -= dt;
    if (e.open > 0 || e.steam > 0) for (let i = 0; i < 2; i++) if (Math.random() < dt * 26) {
      const p = loc(e, -40, 24, 0);
      fx.puff(p[0] + rnd(-9, 9), p[1], p[2] + rnd(-9, 9), W.C.white, 15, 6, rnd(10, 22));
    }
    if (B.over || B.cine) return;
    const D = Math.hypot(P.x - e.x, P.z - e.z);
    if ((e.lt -= dt) < 0) { e.lt = .2; e.vis = sees(e, P); e.bk = e.vis ? 0 : 1; }
    const st = D < c.min ? 'under' : e.vis ? 'see' : 'hide';
    if (st !== e.st) { e.st = st; tell(e, 'state', st, e); }
    e.hid = c.veil && st === 'hide' ? 1 : 0;
    if (st === 'see') { e.vt += dt; e.lx = P.x; e.lz = P.z; } else e.vt = 0;
    if (c.ring && c.min && D < c.min + 900) border(e);
    const q = st === 'see' ? null : c.prey?.(e), t = q && !q.dead ? q : null;
    const w = wrap(Math.atan2((t ? t.z : e.lz ?? P.z) - e.z, (t ? t.x : e.lx ?? P.x) - e.x) - e.h);
    e.a += clamp(w, -c.turn * dt, c.turn * dt);
    e.a = c.arc < Math.PI ? clamp(e.a, -c.arc, c.arc) : wrap(e.a);
    e.cd -= dt;
    if ((e.ft -= dt) < 0) floor(e);
    if (e.cd < 0 && Math.abs(w) < .1 && (t || e.vt > c.see)) fire(e, t || P);
  }
  // 真下の境。海の上だけ、自艦の近くだけに描く
  function border(e) {
    const P = K.P, R = e.c.min, N = Math.max(24, R / 22 | 0), k = e.st === 'under' ? .22 : .34;
    for (let i = 0; i < N; i += 2) {
      const a = i / N * TAU, b = (i + 1) / N * TAU;
      const x0 = e.x + Math.cos(a) * R, z0 = e.z + Math.sin(a) * R, x1 = e.x + Math.cos(b) * R, z1 = e.z + Math.sin(b) * R;
      if (Math.hypot(x0 - P.x, z0 - P.z) > 1500 || Land.on && Land.sd(x0, z0) > -8) continue;
      W.line(x0, W.height(x0, z0) + 1.5, z0, x1, W.height(x1, z1) + 1.5, z1, 1.6, .25 * k, .75 * k, .5 * k, 0);
    }
  }

  // ───────── 撃つ
  function fire(e, t) {
    const c = e.c, own = t === K.P, m = K.muzzle(e.i), D = Math.hypot(t.x - e.x, t.z - e.z), T0 = clamp(D / 560, 4.6, 7.4) * 1.12 * DF().rt, q = T0 * c.lead;
    const tx = t.x + (t.vx || 0) * q + rnd(-26, 26), tz = t.z + (t.vz || 0) * q + rnd(-26, 26);
    Object.assign(e, { rc: 1, vt: 0, cd: c.cd[e.hp < e.max * .4 ? 1 : 0] });
    e.cd0 = e.cd;
    floor(e);
    K.shell({
      sx: m[0], sy: m[1], sz: m[2], ex: tx, ey: 0, ez: tz, T: T0, H: D * .2, v: D / T0, dmg: 1, big: 1, dm: c.dm, ck: 2.6, cal: 2000, w: 7,
      cb: (x, z) => burst(e, x, z, own),
    });
    if (own || Math.hypot(tx - K.P.x, tz - K.P.z) < 2600) K.rings.push({ x: tx, z: tz, r: c.r, t: 0, T: T0 });
    fx.bigflash(m[0], m[1], m[2], Math.cos(e.h), Math.sin(e.h), 1.5);
    K.B.fl = 1;
    W.shake = Math.max(W.shake, 1.2);
    Snd.at('giant', e.x, e.z, 1.4);
    after(1.4, () => {
      if (e.dead || me() !== e) return;
      if (c.low && e.st !== 'under') { e.steam = c.open; return; }
      e.open = c.open;
      tell(e, 'open', e);
    });
    for (let i = 0; i < 10; i++) after(T0 + i * .02, () => {
      const a = rnd(6.28), r = rnd(60), x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r, y = ground(x, z);
      if (y > 0) fx.boom(x, y + 4, z, 1.6);
      else fx.column(x, z, 1.6);
    });
    tell(e, 'shot', t, T0, e);
  }
  // 着弾。共通の着水は自艦だけを見るので、味方の船の傷はここで付ける
  function burst(e, x, z, own) {
    const d = e.c.fd * DF().dm;
    for (const f of K.F) {
      if (f.dead) continue;
      if (K.inside(f, x, f.alt + 3, z, 8)) K.hitF(f, d);
      else if (Math.hypot(f.x - x, f.z - z) < f.L * .4 + 70) K.hitF(f, d * .3);
    }
    tell(e, 'fall', x, z, own);
  }

  // ───────── 壊れる：砲身が落ち、塔が倒れる
  function broken(e) {
    e.dn = 1;
    e.open = 0;
    K.B.sl = .6;
    // 砲身が止まる角度。先の地面でいちばん早く当たる所
    e.rest = -.75;
    const c = Math.cos(e.h), s = Math.sin(e.h);
    for (let d = 60; d < 300; d += 20) {
      const y = ground(e.x + c * (PX + d), e.z + s * (PX + d));
      e.rest = Math.max(e.rest, Math.atan2(y + 5 - e.y0 - PY, d));
    }
    e.rest = Math.min(e.rest, ELV - .1);
    for (let i = 0; i < 9; i++) after(i * .5, () => {
      if (me() !== e) return;
      const p = loc(e, rnd(-60, 120), rnd(0, 60), rnd(-40, 40));
      fx.boom(p[0], Math.max(e.y0 + 6, p[1]), p[2], 3.6);
      Snd.at('blast', e.x, e.z, 1.2);
    });
    tell(e, 'dead', e);
  }
  function fall(e, dt) {
    if (!e.dn) broken(e);
    if (e.gone) return;
    e.dt += dt;
    e.up.rotation.z = Math.max(e.rest, ELV - e.dt * e.dt * .055);
    e.tw.forEach((t, i) => { t.m.rotation.z = -Math.min(1.45, e.dt * e.dt * (.05 + i * .02)); });
    if (Math.random() < dt * 26) {
      const p = loc(e, rnd(-60, 160), rnd(0, 50), rnd(-40, 40));
      fx.burn(p[0], Math.max(p[1], ground(p[0], p[2]) + 4), p[2], 2.6);
    }
    if (e.fell || e.up.rotation.z > e.rest + .01) return;
    e.fell = 1;
    W.shake = 2;
    Snd.at('blast', e.x, e.z, 2);
    const c = Math.cos(e.h), s = Math.sin(e.h), q = Math.cos(e.rest);
    for (let i = 0; i < 12; i++) {
      const d = PX + (40 + i * 22) * q, x = e.x + c * d, z = e.z + s * d, y = ground(x, z);
      fx.boom(x, y + 8, z, 3);
      if (y <= 0) fx.column(x, z, 1.4);
      else for (let j = 0; j < 4; j++) fx.puff(x + rnd(-16, 16), y + 5, z + rnd(-16, 16), [.3, .26, .2], rnd(12, 20), rnd(5, 10), 4);
    }
    tell(e, 'fell', e);
  }

  // ───────── 演出：斜め前から、砲身を見上げる。山に隠れない向きを選ぶ
  function seen(e, a, D, y) {
    const x = e.x + Math.cos(e.h + a) * D, z = e.z + Math.sin(e.h + a) * D, t = e.y0 + 80;
    for (let u = 0; u < 1; u += .07) if (ground(x + (e.x - x) * u, z + (e.z - z) * u) > y + (t - y) * u - 6) return 0;
    return 1;
  }
  function film(u, C) {
    const e = me();
    if (!e) return;
    const w = sm(0, 1, u), D = 700 - 223 * w, y = 30 + 60 * w + Math.max(0, e.y0 - 28) * .35;
    C.a ??= [-.64, .64, -1.1, 1.1, -.25, .25].find(a => seen(e, a, 700, 30) && seen(e, a, 477, 90)) ?? -.64;
    const a = e.h + C.a * (1 - .1 * w), f = 60 + 60 * w;
    K.cq.set(e.x + Math.cos(a) * D, Math.max(y, ground(e.x + Math.cos(a) * D, e.z + Math.sin(a) * D) + 14), e.z + Math.sin(a) * D);
    K.cl.set(e.x + Math.cos(e.h) * f, e.y0 + 62 + 30 * w, e.z + Math.sin(e.h) * f);
  }

  // ───────── 作戦の表へ渡す物
  // 次の 1 発までの秒。0 は、もう撃てる（相手を探している）
  const left = () => { const e = me(); return e && !e.dead ? Math.max(0, e.cd) : 0; };
  const NM = { see: 'バベルから見えている', hide: '陰に入っている', under: '砲の真下に入っている' };
  return {
    spawn, clear, left, step() { }, broke() { },
    // 形を先に作る。作戦の open で呼んでおくと、出る時に引っかからない
    prep: () => ['babel', 'babbase', 'tress'].forEach(Giant.shape),
    get e() { return me(); },
    // see 見えている、hide 山か小島の陰、under 真下
    state: () => me()?.st || 'hide',
    // いまの間隔の全部の秒
    full: () => me()?.cd0 || 1,
    sees: (x, z) => { const e = me(); return e ? Math.hypot(x - e.x, z - e.z) >= e.c.min && !!sees(e, { x, z }) : false; },
    tag: t => t === me() && t.open > 0 && '後ろの扉が開いた',
    marks: () => {
      const e = me();
      return e && !e.dead && e !== K.B.lock ? [{ x: e.x, z: e.z, y: e.y0 + 122, n: e.n, br: 1 }] : [];
    },
    // 撃つまでの棒と、残りの秒、見えているか
    bar: () => {
      const e = me();
      if (!e || e.dead || K.B.cine) return null;
      const s = Math.ceil(left());
      return [1 - left() / e.cd0, `　${s ? `次の弾まで ${s} 秒` : '次の弾を撃てる'}　${NM[e.st]}`, e.st !== 'see'];
    },
    CINE: { babel: film },
    // 詳報の線画（作戦の表の plan.draw）
    draw: (...a) => {
      art ||= Hydra.lineArt(() => [[Giant.shape('babel'), -76, 11, 0, 0, 1], [Giant.shape('babbase'), -63, 0, 0, 0, 1]], 186, { y0: 0, v: [[1, .6, .3, .5]] });
      return art(...a);
    },
  };
};
