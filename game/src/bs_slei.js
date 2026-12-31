// 規格外機スレイプニル：海面すれすれを飛ぶ巨大輸送機（翼幅 304 m）。自艦の横を通り過ぎて、向きを変えて戻ってくる。
// 翼のエンジン 4 か所を止めると、滑って着水する。陸（Land）と小島（W.islands）はよけて飛ぶ
const BsSlei = (K, Q) => {
  const { W, T, fx, rnd, wrap, clamp, sm, after, loc } = K, S0 = 2;
  // エンジンの場所：横、前後、高さ
  const EN = [[-55, 9.8, 13, '左外'], [-25, 16.4, 15.4, '左内'], [25, 16.4, 15.4, '右内'], [55, 9.8, 13, '右外']];
  const PRS = [[19, 17.4, 15.4], [31, 15.4, 15.4], [43, 13, 15.4], [55, 9.8, 13]];
  // 翼の半分に、余裕を足した幅
  const WING = 152, GAP = WING + 45;
  let art = null;
  const me = () => K.B?.bs?.slei || null;
  const tell = (e, k, ...a) => e.c.on?.[k]?.(...a);
  const left = () => me()?.pt.filter(q => q.hp > 0).length ?? 0, NONE = [];

  // ───────── 出す・片付ける
  // hp エンジン 1 か所の耐久、v [全部止まった時の速さ, 1 か所ごとに足す速さ]、turn 曲がる速さ、off 横を通る時の間、back 通り過ぎてから戻り始めるまでの秒
  // msl 向かってくるたびの誘導弾 [初め, 最大]、mdm その威力、rng 撃ち始める距離、gun 機関砲の距離、gdm その威力
  // wind 風圧が届く距離（0 で無し）、wdm その威力、hid 1 なら作るだけで出さない（出す時は show）
  // far 通り過ぎた後、ここまで離れてから向きを変える（0 なら back の秒だけで決める）
  // near これより近い間だけねらえる（0 でいつも。通り過ぎて 3 秒で終わり）
  // fix この距離まで来たら、通る線を決める。その後は自艦が動いても変えない（0 で決めない）。決めた時に on.come
  // dead 初めから止まっているエンジンの番号の列（途中の段階からのやり直しに使う）
  function spawn(o = {}) {
    clear();
    const P = K.P, c = {
      hp: 1060, val: 6000, pv: 900, v: [62, 14], turn: .21, off: [330, 560], back: 8.5,
      msl: [3, 6], mdm: 42, rng: 2300, gun: 1500, gdm: 7, wind: 430, wdm: 30, near: 0, fix: 0, far: 0, ...o,
    };
    const g = new T.Group(), body = Giant.mesh('peli', '#7c8687', S0), pm = Giant.mesh('pprop', '#3b4042', S0), ps = [], hp = c.hp * DF().hp;
    g.add(body);
    for (const s of [-1, 1]) for (const [w, f, y] of PRS) {
      const p = ps.length ? pm.clone() : pm;
      p.position.set((f + 4.4) * S0, y * S0, s * w * S0);
      p.w = s * w;
      g.add(p);
      ps.push(p);
    }
    W.scene.add(g);
    const x = c.x ?? P.x + 2700, z = c.z ?? P.z - 700;
    const e = {
      k: 'l', x, z, h: c.h ?? Math.atan2(P.z - z, P.x - x), v: c.v[0] + c.v[1] * 4, vx: 0, vz: 0, alt: 6, hp: 9e9, max: 9e9,
      L: 122 * S0, B: 2 * WING, top: 40, sc: 1, val: c.val, n: 'スレイプニル', round: 1, fly: 1, fires: [], roll: 0, md: 'in', off: 520, dt: 0, t: 0, ps, c,
      hid: c.hid ? 1 : 0, stp() { },
      s: { root: g, tilt: g, mat: body.material, items: [], place() { }, dispose() { W.scene.remove(g); body.material.dispose(); pm.material.dispose(); } },
      prof,
    };
    e.pt = EN.map(([w, l, y, n], no) => ({
      k: 'p', par: e, n: n + 'のエンジン', no, hp, max: hp, L: 66, B: 40, r: 40, val: c.pv, vx: 0, vz: 0,
      i: { x: l * S0, y: (y - 2) * S0, z: w * S0, top: 8, yaw: 0 },
    }));
    for (const i of c.dead || []) e.pt[i].hp = 0;
    e.tl = () => !c.near || close(e) ? e.pt : NONE;
    g.visible = !e.hid;
    put(e);
    K.Y = e;
    K.E.push(e);
    (K.B.bs ||= {}).slei = e;
    return e;
  }
  // ねらえる近さか。向かってくる間と、通り過ぎた直後だけ
  const close = e => Math.hypot(K.P.x - e.x, K.P.z - e.z) < e.c.near && (e.md === 'in' || e.oc < 3);
  // 当たる形：胴、翼、尾翼。値はその場所の高さ、null は素通り
  function prof(l, w) {
    const a = Math.abs(w) / S0, u = l / S0;
    if (a < 9 && Math.abs(u) < 61) return 36;
    if (a < 75 && u < 20 - a * .24 && u > -20 + a * .1) return a > 60 ? 20 : 34;
    return u < -46 && a < 23 ? 60 : null;
  }
  // 先に作っておいた物を出す。場所を渡せば置き直す
  function show(o = {}) {
    const e = me();
    if (!e) return null;
    Object.assign(e, o, { hid: 0 });
    if (o.h == null && o.x != null) e.h = Math.atan2(K.P.z - e.z, K.P.x - e.x);
    e.s.root.visible = true;
    put(e);
    return e;
  }
  function clear() {
    const e = me();
    if (!e) return;
    if (K.Y === e) K.Y = null;
    Object.assign(e, { gone: 1, hid: 1 });
    e.s.root.visible = false;
    K.B.bs.slei = null;
  }
  function put(e) {
    const g = e.s.root;
    g.position.set(e.x, e.alt, e.z);
    g.rotation.set(0, -e.h, 0);
    g.rotateX(e.roll);
    for (const q of e.pt) [q.x, q.y, q.z] = loc(e, q.i.x, q.i.y + 4, q.i.z);
  }

  // ───────── 通る線
  // 自艦がこのまま進んだ時に、横 off を通る線。x・z はいちばん近づく点、h は向き
  function line(e, d) {
    const P = K.P, q = d / Math.max(60, e.v), x = P.x + P.vx * q, z = P.z + P.vz * q, w = Math.atan2(z - e.z, x - e.x), s = (e.sd || 1) * e.off;
    const l = e.ln = { x: x - Math.sin(w) * s, z: z + Math.cos(w) * s };
    l.h = Math.atan2(l.z - e.z, l.x - e.x);
    tell(e, 'come', K.side(l.x, l.z), q, e);
  }
  // 線を決めた後の見込み：sd 左か右、t すれ違うまでの秒、gap その時の間（m）。決める前と、すれ違った後は null
  function pass() {
    const e = me(), l = e?.ln, P = K.P;
    if (!l || e.dying || e.md !== 'in') return null;
    const c = Math.cos(l.h), s = Math.sin(l.h), f = (P.x - e.x) * c + (P.z - e.z) * s;
    return f < 0 ? null : { sd: K.side(e.x + c * f, e.z + s * f), t: f / Math.max(40, e.v), gap: Math.abs((P.z - l.z) * c - (P.x - l.x) * s), l };
  }

  // ───────── 陸をよける
  // 岸までの空き。陸の中なら負
  function room(x, z) {
    let d = Land.on ? -Land.sd(x, z) : 9e9;
    for (const m of W.isl) { const o = m.userData; d = Math.min(d, Math.hypot(x - o.x, (z - o.z) * (o.e || 1)) - o.r * .86); }
    return d;
  }
  // 向き w へ曲がりながら 14 秒進んだ時の、いちばん狭い空き
  function tight(e, w) {
    const st = .7, v = Math.max(e.v, 60), m = e.c.turn * st;
    let { x, z, h } = e, b = 9e9;
    for (let i = 0; i < 20 && b > 0; i++) {
      h += clamp(wrap(w - h), -m, m);
      x += Math.cos(h) * v * st;
      z += Math.sin(h) * v * st;
      b = Math.min(b, room(x, z));
    }
    return b;
  }
  // 行きたい向きの近くから、空いた向きを探す。左右の選び方は、抜けるまで変えない
  function steer(e, w) {
    if (!Land.on && !W.isl.length) return w;
    if (e.t < (e.avT || 0)) return w + e.av;
    e.avT = e.t + .15;
    e.av = 0;
    if (tight(e, w) > GAP) { e.ls = 0; return w; }
    const s = e.ls || (wrap(w - e.h) < 0 ? 1 : -1);
    let bm = -9e9;
    for (const a of [.3, .6, .9, 1.3, 1.8, 2.4, 3]) for (const q of [s, -s]) {
      const m = tight(e, w + a * q);
      if (m > GAP) { e.ls = q; e.av = a * q; return w + e.av; }
      if (m > bm) { bm = m; e.av = a * q; }
    }
    return w + e.av;
  }
  // よけ切れずに陸へ入った時は、地面より上を飛ぶ
  function lift(e) {
    if (!Land.on) return 0;
    let y = 0;
    for (const l of [0, 160, 330, 500]) for (const w of [-130, 0, 130]) { const p = loc(e, l, 0, w); y = Math.max(y, Land.y(p[0], p[2])); }
    return y ? y + 18 : 0;
  }

  // ───────── 毎コマ
  function step(dt) {
    const e = me();
    if (!e || e.gone || e.hid) return;
    e.t += dt;
    if (e.dying) return fall(e, dt);
    const P = K.P, B = K.B, c = e.c, n = left(), rx = P.x - e.x, rz = P.z - e.z, d = Math.hypot(rx, rz), be = Math.atan2(rz, rx);
    let want = e.h;
    if (e.md === 'in') {
      want = be + (e.sd || 1) * clamp(Math.atan2(e.off, Math.max(300, d)), 0, .5);
      if (c.fix && !e.ln && d < c.fix && !B.cine) line(e, d);
      const l = e.ln;
      if (l) want = (l.x - e.x) * Math.cos(l.h) + (l.z - e.z) * Math.sin(l.h) > 150 ? Math.atan2(l.z - e.z, l.x - e.x) : l.h;
      if (rx * Math.cos(e.h) + rz * Math.sin(e.h) < -250) {
        Object.assign(e, { md: 'out', ot: c.back, oc: 0, psn: (e.psn || 0) + 1 });
        tell(e, 'pass', e.psn, e);
      }
    } else if (e.md === 'out') {
      e.ot -= dt;
      e.oc += dt;
      if (c.far && !e.bk1 && d < c.far) e.ot = Math.max(e.ot, .1);
      else if (e.ot < 0) e.bk1 = 1;
      if (e.ot < 0) {
        want = be;
        if (Math.abs(wrap(want - e.h)) < .3) Object.assign(e, { md: 'in', sd: Math.random() < .5 ? 1 : -1, off: rnd(...c.off), fl: 0, hw: 0, ln: null, bk1: 0 });
      }
    } else {
      want = Math.atan2(e.to[1] - e.z, e.to[0] - e.x);
      if (d > 5200 || Math.hypot(e.to[0] - e.x, e.to[1] - e.z) < 300) { clear(); return tell(e, 'gone', e); }
    }
    const up = lift(e), w = clamp(wrap(steer(e, want) - e.h), -c.turn, c.turn);
    e.h += w * dt;
    e.v += ((c.v[0] + c.v[1] * n) * (B.cine ? .9 : 1) - e.v) * dt * .3;
    e.roll += (w * 1.9 - e.roll) * dt * 1.2;
    e.alt += (Math.max(6 + Math.abs(e.roll) * 60 + Math.sin(e.t * .6) * 1.2, up) - e.alt) * dt * (up ? 2 : 1);
    e.vx = Math.cos(e.h) * e.v;
    e.vz = Math.sin(e.h) * e.v;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    put(e);
    e.s.root.rotateZ(Math.sin(e.t * .9) * .006);
    for (const p of e.ps) if (e.pt[p.w < 0 ? p.w < -37 ? 0 : 1 : p.w > 37 ? 3 : 2].hp > 0) p.rotation.x += dt * 21;
    const bk = Land.on ? Land.hid(e, P.x, P.z, B.t) : 0;
    for (const q of e.pt) {
      Object.assign(q, { vx: e.vx, vz: e.vz, bk });
      if (q.hp > 0) continue;
      if (Math.random() < dt * 34) fx.burn(q.x - e.vx * .02, q.y, q.z - e.vz * .02, 1.7);
      if (Math.random() < dt * 22) fx.puff(q.x, q.y, q.z, W.C.dark, 11, 5, 4);
    }
    if (!up) wake(e);
    if (B.over || B.cine || e.md !== 'in') return;
    if (!e.fl && d < c.rng) { e.fl = 1; volley(e); }
    if (d < c.gun) guns(e, d, dt);
    if (!e.hw && d < c.wind) blast(e, rx / d, rz / d, clamp(1.3 - d / c.wind, .2, 1));
  }
  // 海面が、通った後から割れる
  function wake(e) {
    for (let i = 0; i < 4; i++) {
      const s = i % 2 ? 1 : -1, p = loc(e, rnd(-50, 30), 0, s * rnd(60, 150)), a = -Math.sin(e.h) * s, b = Math.cos(e.h) * s;
      fx.spray(p[0], 1.5, p[2], e.vx * .2 + a * rnd(4, 18), rnd(4, 15), e.vz * .2 + b * rnd(4, 18), 2.8);
      if (Math.random() < .5) fx.wash(p[0], p[2]);
    }
  }

  // ───────── 攻撃：向かってくるたびの誘導弾、近くの機関砲、すれ違いの風圧
  function volley(e) {
    const c = e.c, m = Math.min(c.msl[1], c.msl[0] + (e.psn || 0));
    if (m < 1) return;
    UI.alert('対艦誘導弾');
    Snd.play('alarm');
    tell(e, 'fire', m, e);
    for (let i = 0; i < m; i++) after(i * .35, () => {
      if (e.dying || me() !== e) return;
      const p = loc(e, -26 + i * 17, 0, 0), cs = Math.cos(e.h), sn = Math.sin(e.h);
      K.missile({ x: p[0], y: e.alt + 36, z: p[2], dx: cs * .7, dy: .7, dz: sn * .7, up: .9, v: 212, dmg: c.mdm, sz: 1.8, sk: 1, pop: i % 2 });
      fx.asm(p[0], e.alt + 36, p[2], cs, sn);
      Snd.at('asm', p[0], p[2], .9);
    });
  }
  function guns(e, d, dt) {
    if ((e.gc = (e.gc || 0) - dt) > 0) return;
    e.gc = .3;
    const P = K.P, p = loc(e, 68, 0, (e.t * 3 | 0) % 2 ? 9 : -9), q = d / 420, s = 12 + d * .016;
    K.shell({
      sx: p[0], sy: e.alt + 36, sz: p[2], ex: P.x + P.vx * q + rnd(-s, s), ey: 5, ez: P.z + P.vz * q + rnd(-s, s),
      v: 420, dmg: e.c.gdm, spl: 4, cal: 76, w: 1.1,
    });
    fx.muzzle(p[0], e.alt + 36, p[2], (P.x - e.x) / d, (P.z - e.z) / d, .8);
    Snd.at('gun', p[0], p[2], .6);
  }
  function blast(e, ux, uz, k) {
    const P = K.P;
    e.hw = 1;
    P.kx += ux * 26 * k;
    P.kz += uz * 26 * k;
    P.rv += (Math.random() < .5 ? -1 : 1) * .7 * k;
    W.shake = Math.max(W.shake, 1.7);
    K.wound(e.c.wdm * k, P.x, 6, P.z, 'スレイプニルの風圧で沈没した');
    Snd.at('blast', P.x, P.z, .7);
    Snd.at('jet', P.x, P.z, 1.6);
    tell(e, 'wind', e);
  }

  // ───────── 壊れる・落ちる
  function broke(q) {
    const e = q.par, B = K.B;
    if (e !== me()) return;
    B.score += q.val;
    UI.pop(q.val);
    UI.mark(`${q.n} 破壊`, 1);
    B.sl = 1;
    fx.boom(q.x, q.y, q.z, 5);
    fx.boom(q.x, q.y + 14, q.z, 3);
    Snd.at('blast', q.x, q.z, 1);
    B.log.push({ t: B.t, x: q.x, z: q.z, n: q.n });
    K.M.PH[B.ph].broke?.(q);
    const n = left();
    tell(e, 'broke', q, n);
    if (n === 2) tell(e, 'half', e);
    if (n || e.dying) return;
    Object.assign(e, { dying: 1, dt: 0 });
    B.ST = null;
    B.score += e.val;
    B.kills++;
    B.log.push({ t: B.t, x: e.x, z: e.z, n: e.n });
    // 弾の処理の途中で呼ばれるので、飛んでいる誘導弾は次のコマで消す
    after(0, () => { K.ms = K.ms.filter(m => m.own); });
    tell(e, 'dead', e);
  }
  // 滑って着水し、浮いたまま止まる。岸が近ければ早く止まる
  function fall(e, dt) {
    const g = e.s.root, dry = Land.on ? Land.y(e.x, e.z) : 0;
    e.dt += dt;
    e.v *= Math.exp(-dt * (room(e.x + Math.cos(e.h) * 150, e.z + Math.sin(e.h) * 150) < 40 ? 1.6 : .42));
    e.alt += (dry - 7 - e.alt) * dt * .55;
    e.roll += (.12 - e.roll) * dt * .5;
    e.vx = Math.cos(e.h) * e.v;
    e.vz = Math.sin(e.h) * e.v;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    g.position.set(e.x, Math.max(e.alt, dry - 7 - e.dt * .2), e.z);
    g.rotation.set(0, -e.h, 0);
    g.rotateX(e.roll);
    g.rotateZ(Math.min(.05, e.dt * .01));
    if (e.alt < dry + 1 && e.v > 14) for (let i = 0; i < 5; i++) {
      const s = Math.random() < .5 ? 1 : -1, p = loc(e, rnd(-60, 100), 0, s * rnd(20, 60)), a = -Math.sin(e.h) * s, b = Math.cos(e.h) * s;
      fx.spray(p[0], 2, p[2], e.vx * .4 + a * rnd(8, 30), rnd(8, 28), e.vz * .4 + b * rnd(8, 30), 3.4);
    }
    if (Math.random() < dt * 30) { const p = loc(e, rnd(-60, 40), 0, rnd(-90, 90)); fx.burn(p[0], dry + 26, p[2], 2.4); }
  }
  // 攻撃をやめて、x・z へ飛び去る。着くか、遠く離れたら消えて on.gone
  function leave(x, z) {
    const e = me();
    if (e && !e.dying) Object.assign(e, { md: 'bye', to: [x, z] });
  }

  return {
    spawn, clear, show, leave, step, broke, left, pass,
    // 形を先に作る。作戦の open で呼んでおくと、出る時に引っかからない
    prep: () => ['peli', 'pprop'].forEach(Giant.shape),
    get e() { return me(); },
    // 残りのエンジンを四角で並べた文字
    pips: () => (me()?.pt || []).map(q => q.hp > 0 ? '■' : '□').join(''),
    // 作戦の表に合わせて入れる値：特殊攻撃はエンジンだけをねらう、1 斉射の威力、間隔、弱点の倍率
    tab: { stp: 1, sal: 6, mcd: 6, weak: 1, sy: .4 },
    tag() { },
    marks: () => {
      const e = me();
      return e && !e.hid && !e.dying && !K.B.lock ? [{ x: e.x, z: e.z, y: e.alt + 54, n: e.n, br: 1 }] : [];
    },
    CINE: {
      slei(u) {
        const e = me();
        if (!e) return;
        const c = Math.cos(e.h), s = Math.sin(e.h);
        if (u < .6) {
          K.cq.set(e.x + c * (430 - 300 * u) - s * 160, 9 + u * 6, e.z + s * (430 - 300 * u) + c * 160);
          K.cl.set(e.x, 22, e.z);
        } else {
          K.cq.set(e.x + Math.cos(e.h + 2.7) * 360, 52, e.z + Math.sin(e.h + 2.7) * 360);
          K.cl.set(e.x + c * 200, 10, e.z + s * 200);
        }
      },
    },
    // 詳報の線画（作戦の表の plan.draw）
    draw: (...a) => {
      art ||= Hydra.lineArt(() => [[Giant.shape('peli'), 0, 0, 0, 90, 1]], 330, { y0: 9, v: [[1, .27, .32, .5], [2, .6, .34, .5]] });
      return art(...a);
    },
  };
};
