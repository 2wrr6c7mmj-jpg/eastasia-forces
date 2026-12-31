// 空を飛ぶ空母：後ろのエンジン 4 基 → 翼の下の揚力ジェット 3 か所の順に壊すと、傾いて落ちる
// 作戦の表に ...J.tab を広げ、open で J.spawn({…}) を呼べば出る。tick を自分で書く時は、中で J.step(dt) を呼ぶ
const BsJiz = (K, Q) => {
  const { W, T, fx, rnd, clamp, wrap, loc, after } = K;
  // 段の名前：eng エンジンをねらう、lift 低く下りて揚力ジェットで浮く、fall 落ちる
  let e = null, o = {}, on = {}, S = [];
  const tell = (k, ...a) => on[k]?.(...a), live = () => e && e.of === K.B && K.E.includes(e);

  function clear() {
    if (live()) {
      K.E.splice(K.E.indexOf(e), 1);
      e.s.dispose();
      K.Y = null;
    }
    e = null;
    S = [];
  }
  // from: 'lift' なら、エンジンを全部壊した後から始める。auto: 0 なら、部位は open(i, 秒) で開けた時だけ開く。shut: 1 なら、エンジンも開くまで装甲で守る
  // only：ねらえるエンジンの番号の列（なければ全部）、gun1：高い所を回る間の砲の間隔（0 なら撃たない）、rows：爆弾の列の数、fan：砲の 1 回の円の数（3 まで）、lead: 1 なら開いた噴き出し口だけをねらえる
  function spawn({ x = 3600, z = -1500, h = 2.7, alt, n = 'メインセイル', eng = 720, lift = 1250, from = 'eng', hid = 0, on: f, ...q } = {}) {
    clear();
    on = f || {};
    o = { auto: 1, shut: 0, only: null, lead: 0, open: 6.5, turn: 8, low: 92, ring: 1050, val: 9000, ...q };
    o = { first: 14, away: 17, bombs: 7, rows: 1, drones: 4, gap: [15, 19], cap: [6, 4], gun: 6.4, gun1: 0, fan: 1, ...o };
    const g = new T.Group(), b = Giant.mesh('jiz', '#75818a', 1), hot = Giant.mesh('jizhot', '#75818a', 1);
    g.add(b, hot);
    hot.visible = false;
    W.scene.add(g);
    const low = from !== 'eng';
    e = {
      k: 'l', n, x, z, h, v: 74, vx: 0, vz: 0, alt: alt ?? (low ? 150 : 250), hp: 9e9, max: 9e9, L: 171, B: 341, top: 34, sc: 1, val: o.val,
      round: 1, hid, fires: [], roll: 0, dt: 0, st: low ? 'lift' : 'eng', t: 0, yr: 0, md: 'away', lp: o.first, uc: 6, oc: 4, gc: 3, hot,
    };
    const me = e;
    e.s = {
      root: g, tilt: g, mat: b.material, items: [], place() {},
      dispose() {
        W.scene.remove(g);
        b.material.dispose();
        hot.material.dispose();
        for (const q of me.pt) if (q.l) W.lampOff(q.l);
      },
    };
    e.of = K.B;
    // 全翼の形：中央ほど前後に長い。エンジンの所は厚い
    e.prof = (l, w) => {
      const a = Math.abs(w), f = 86 - a * 0.87, r = -58 - Math.max(0, a - 60) * 0.14;
      return a > 171 || l > f + 3 || l < r - 6 ? null : l < -18 && a < 44 ? 26 : 15;
    };
    const part = (n, x, y, z, hp, q) => ({
      par: e, n, hp: hp * DF().hp, max: hp * DF().hp, k: 'p', L: 46, B: 30, r: 26, val: 1000, vx: 0, vz: 0, i: { x, y, z, top: 6, yaw: 0 }, ...q,
    });
    e.eng = [-34, -13, 13, 34].map((z, i) => part(`${i + 1} 番エンジン`, -36, 15, z, eng, { eng: 1 }));
    e.lft = [[4, -62, '左翼'], [30, 0, '中央'], [4, 62, '右翼']].map(([x, z, n]) => part(n + 'の揚力ノズル', x, -5, z, lift, { lft: 1, r: 40, L: 90 }));
    e.pt = [...e.eng, ...e.lft];
    if (low) for (const q of e.eng) q.hp = 0;
    // lead: 1 なら、噴き出し口が開いている間は、そこだけをねらえる
    e.tl = () => {
      const l = cur().filter((q, i) => !o.only || !q.eng || o.only.includes(i)), up = o.lead ? l.filter((q) => q.lft && q.hp > 0 && q.open > 0) : [];
      return up.length ? up : l;
    };
    // 演出の間に描く分も、出した所に置いておく
    e.s.root.position.set(x, e.alt, z);
    e.s.root.rotation.set(0, -h, 0);
    for (const q of e.pt) [q.x, q.y, q.z] = loc(e, q.i.x, q.i.y, q.i.z);
    K.Y = e;
    K.E.push(e);
    return e;
  }
  const cur = () => (!e ? [] : e.st === 'lift' ? e.lft : e.st === 'eng' ? e.eng : []), left = () => cur().filter((q) => q.hp > 0);
  // 部位を開ける。i は、いまねらえる部位の番号か、部位そのもの
  function open(i, sec = o.open) {
    const q = typeof i === 'object' ? i : cur()[i];
    if (!q || !(q.hp > 0)) return false;
    if (!(q.open > 0)) tell('open', q);
    q.open = Math.max(q.open || 0, sec);
    return true;
  }
  function shut(i) {
    for (const q of i == null ? cur() : [typeof i === 'object' ? i : cur()[i]]) if (q) q.open = 0;
  }

  // ───────── 飛び方
  // 高い所を回り、ときどき真上を通る
  function high(dt, d, be) {
    e.lp -= dt;
    if (e.md !== 'run' && e.lp < 0 && !K.B.cine) {
      e.md = 'run';
      e.rn = 0;
    }
    let want = d < 1700 ? be + Math.PI * 0.72 : be + 1.25;
    if (e.md === 'run') {
      want = be;
      if (d < 260) {
        e.md = 'away';
        e.lp = o.away;
      }
    }
    const w = clamp(wrap(want - e.h), -0.15, 0.15);
    e.h += w * dt;
    e.v += (78 - e.v) * dt * 0.3;
    e.alt += ((e.md === 'run' ? 200 : 235) - e.alt) * dt * 0.3;
    e.roll += (w * 2.1 - e.roll) * dt;
  }
  // 海面の近くまで下りて、自艦の周りをゆっくり回る
  function low(dt) {
    const P = K.P;
    e.sa = (e.sa ?? Math.atan2(e.z - P.z, e.x - P.x)) + dt * 0.045;
    const x = P.x + Math.cos(e.sa) * o.ring, z = P.z + Math.sin(e.sa) * o.ring, q = Math.hypot(x - e.x, z - e.z);
    const w = clamp(wrap(Math.atan2(z - e.z, x - e.x) - e.h), -0.11, 0.11);
    e.h += w * dt * (q > 260 ? 1 : 0.2);
    e.v += (clamp(q * 0.06, 6, 60) - e.v) * dt * 0.5;
    e.alt += (o.low - e.alt) * dt * 0.22;
    e.roll += (w * 0.8 - e.roll) * dt;
    e.hot.visible = e.alt < 175;
    if (e.alt > 170) return;
    for (let i = 0; i < 5; i++) {
      const p = loc(e, rnd(-40, 60), 0, rnd(-100, 100)), a = rnd(TAU), c = Math.cos(a), s = Math.sin(a);
      fx.spray(p[0] + c * 30, 1.5, p[2] + s * 30, c * rnd(20, 46), rnd(4, 14), s * rnd(20, 46), 3);
      if (Math.random() < 0.5) fx.wash(p[0], p[2]);
    }
  }
  function fall(dt) {
    const g = e.s.root;
    e.dt += dt;
    e.v *= Math.exp(-dt * (e.wet ? 0.82 : 0.12));
    if (!e.wet) {
      e.vy = (e.vy || 0) - 3.4 * dt;
      e.alt += e.vy * dt;
      e.roll += (0.32 - e.roll) * dt * 0.2;
      e.pch = (e.pch || 0) + (-0.1 - (e.pch || 0)) * dt * 0.4;
    } else {
      // 中が空なので、沈まずに浮いて残る
      e.sk = (e.sk || 0) + dt;
      e.alt += (-6 - e.sk * 0.35 - e.alt) * dt * 0.8;
      e.roll += (0.06 - e.roll) * dt * 0.5;
      e.pch += (0.02 - e.pch) * dt;
    }
    e.x += Math.cos(e.h) * e.v * dt;
    e.z += Math.sin(e.h) * e.v * dt;
    if (!e.wet && e.alt < 14) splash();
    g.position.set(e.x, e.alt, e.z);
    g.rotation.set(0, -e.h, 0);
    g.rotateX(e.roll);
    g.rotateZ(e.pch || 0);
    for (let i = 0; i < 2; i++)
      if (Math.random() < dt * 30) {
        const p = loc(e, rnd(-50, 40), 6, rnd(-120, 120));
        fx.burn(p[0], Math.max(6, e.alt + 6), p[2], 2.8);
      }
    e.hot.visible = false;
  }
  function splash() {
    const q = e;
    e.wet = 1;
    W.shake = 2.6;
    Snd.at('blast', e.x, e.z, 2.4);
    Snd.at('giant', e.x, e.z, 1.6);
    for (let i = 0; i < 34; i++)
      after(i * 0.05, () => {
        if (e !== q) return;
        const p = loc(e, rnd(-50, 60), 0, rnd(-165, 165));
        fx.column(p[0], p[2], rnd(1, 2.2));
        fx.spray(p[0], 4, p[2], rnd(-20, 20), rnd(20, 50), rnd(-20, 20), 4);
      });
    tell('wet', e);
  }

  // ───────── 攻撃
  // 自艦の t 秒後の場所。いまの曲がり方が続くとして測るので、円が出てから舵を変えればよけられる
  function ahead(t) {
    const P = K.P, v = Math.hypot(P.vx, P.vz), w = e.yr || 0, a = Math.atan2(P.vz, P.vx);
    if (Math.abs(w) < 0.004) return [P.x + P.vx * t, P.z + P.vz * t];
    return [P.x + (v / w) * (Math.sin(a + w * t) - Math.sin(a)), P.z - (v / w) * (Math.cos(a + w * t) - Math.cos(a))];
  }
  function yaw(dt) {
    const h = K.P.h;
    if (e.ph != null && dt > 0) e.yr += (wrap(h - e.ph) / dt - e.yr) * Math.min(1, dt * 2);
    e.ph = h;
  }
  // 真上を通る時に、爆弾を 1 列に落とす。逃げ道は列の横
  function bombs() {
    const q = e, n = o.bombs, c = Math.cos(e.h), s = Math.sin(e.h), [x0, z0] = ahead(5);
    UI.alert('爆撃');
    Snd.play('alarm');
    tell('bomb', n);
    for (let i = 0; i < n; i++)
      after(i * 0.42, () => {
        if (e !== q || !live() || e.dying) return;
        const l = (i - (n - 1) / 2) * 105, t = 5.2 * DF().rt, m = loc(e, 20, -8, 0);
        for (let k = 0; k < o.rows; k++) {
          const w = (k - (o.rows - 1) / 2) * 118, x = x0 + c * l - s * w + rnd(-14, 14), z = z0 + s * l + c * w + rnd(-14, 14);
          K.shell({ sx: m[0] - s * w * 0.3, sy: e.alt - 8, sz: m[2] + c * w * 0.3, ex: x, ey: 0, ez: z, T: t, H: 6, v: 130, dmg: 1, big: 1, dm: 0.55, ck: 0.8, cal: 500, w: 4 });
          K.rings.push({ x, z, r: 50, t: 0, T: t });
        }
      });
  }
  function drones(n = o.drones) {
    const q = e;
    tell('wing', n);
    for (let i = 0; i < n; i++)
      after(i * 0.5, () => {
        if (e !== q || !live() || e.dying || K.B.over) return;
        const p = loc(e, 10 - i * 8, -10, (i % 2 ? 1 : -1) * (50 + i * 18));
        K.uav(p[0], p[2], e.alt - 12, K.P).h = e.h;
        Snd.at('msl', p[0], p[2], 0.6);
      });
  }
  // 砲。円は fan 個：このまま曲がった先、まっすぐ進んだ先、いまの場所の少し前
  function guns(d) {
    const P = K.P, t = 5.4 * DF().rt, L = [ahead(t * rnd(0.7, 1.05)), [P.x + P.vx * t * 0.9, P.z + P.vz * t * 0.9], [P.x + P.vx * 1.6, P.z + P.vz * 1.6]];
    L.slice(0, o.fan).forEach(([x0, z0], j) => {
      const x = x0 + rnd(-20, 20), z = z0 + rnd(-20, 20), T1 = t + j * 0.5, r = o.fan > 1 ? 56 : 66;
      for (let i = 0; i < (o.fan > 1 ? 2 : 3); i++) {
        const m = loc(e, 40, -4, (i - 1) * 30 + j * 14), q = { sx: m[0], sy: e.alt - 4, sz: m[2], ex: x + rnd(-28, 28), ey: 0, ez: z + rnd(-28, 28) };
        K.shell({ ...q, T: T1, H: 20, v: d / T1, dmg: 1, big: 1, dm: 0.5, ck: 0.7, cal: 400, w: 4 });
      }
      K.rings.push({ x, z, r, t: 0, T: T1 });
    });
    Snd.at('gun', e.x, e.z, 1.6);
  }

  // ───────── 味方の戦闘機が、上から部位を撃つ
  // i 部位の番号、n 機数、dmg 1 機の威力。機体は後ろの上から来て、撃った後は横へ抜ける
  function strike(i, { n = 2, dmg = 260 } = {}) {
    const q = typeof i === 'object' ? i : cur()[i ?? 0] || left()[0];
    if (!q) return false;
    for (let j = 0; j < n; j++) S.push({ q, dmg, t: -j * 0.7, s: j % 2 ? 1 : -1, a: e.h + rnd(-0.3, 0.3), hit: 0 });
    return true;
  }
  function jets(dt) {
    for (const j of S) {
      j.t += dt;
      if (j.t < 0) continue;
      const c = Math.cos(j.a), s = Math.sin(j.a), u = j.t / 3.4, q = j.q, d = 1100 * (1 - u), w = j.s * (30 + Math.max(0, u - 0.8) ** 2 * 900);
      const x = q.x - c * d - s * w, z = q.z - s * d + c * w, y = q.y + 60 + Math.max(0, 1 - u) * 420 + Math.max(0, u - 0.9) * 300;
      const dy = u < 0.8 ? -0.36 : 0.24;
      W.prop('pf', x, y, z, c, dy, s, 2.1, u > 0.8 ? j.s * 1.1 : j.s * 0.15);
      // 弾は、機体が 500 m ほど手前にいる時に離れる
      const f = clamp((u - 0.5) / 0.28, 0, 1);
      if (f > 0 && !j.hit) {
        const p = q.x - c * 550 * (1 - f), v = q.z - s * 550 * (1 - f), h = q.y + 260 * (1 - f);
        W.prop('msl', p, h, v, c, -0.42, s, 1.6);
        fx.trail(p, h, v, 1, 0.8);
      }
      if (f >= 1 && !j.hit) {
        j.hit = 1;
        fx.boom(q.x, q.y + 6, q.z, 2);
        Snd.at('boom', q.x, q.z, 1.4);
        if (live() && !e.dying && q.hp > 0) K.hurt(e, j.dmg, q.x, q.y, q.z, { pt: q, ally: 1, own: 1 });
      }
    }
    S = S.filter((j) => j.t < 5);
  }

  // ───────── 毎コマ
  function step(dt) {
    if (S.length) jets(dt);
    if (!e || e.of !== K.B || e.gone) return;
    e.t += dt;
    if (e.dying) return fall(dt);
    yaw(dt);
    const P = K.P, B = K.B, g = e.s.root, d = Math.hypot(P.x - e.x, P.z - e.z), be = Math.atan2(P.z - e.z, P.x - e.x);
    if (e.st === 'lift') low(dt);
    else high(dt, d, be);
    e.vx = Math.cos(e.h) * e.v;
    e.vz = Math.sin(e.h) * e.v;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    g.position.set(e.x, e.alt + Math.sin(e.t * 0.5) * 2, e.z);
    g.rotation.set(0, -e.h, 0);
    g.rotateX(e.roll);
    for (const q of e.pt) part(q, dt);
    if (B.over || B.cine || e.hid) return;
    if (e.st === 'eng' && e.md === 'run' && d < 900 && !e.rn) {
      e.rn = 1;
      bombs();
    }
    const i = e.st === 'eng' ? 0 : 1;
    e.uc -= dt;
    if (e.uc < 0 && o.drones && Q.planes() < o.cap[i]) {
      e.uc = o.gap[i];
      drones();
    }
    if (e.st !== 'lift') {
      if (o.gun1 && (e.gc -= dt) < 0 && d < 2300) {
        e.gc = o.gun1;
        guns(d);
      }
      return;
    }
    e.oc -= dt;
    if (o.auto && e.oc < 0 && left().length) {
      const l = left();
      e.on = ((e.on ?? -1) + 1) % l.length;
      open(l[e.on]);
      e.oc = o.turn;
    }
    e.gc -= dt;
    if (e.gc < 0 && d < 2300) {
      e.gc = o.gun;
      guns(d);
    }
  }
  function part(q, dt) {
    [q.x, q.y, q.z] = loc(e, q.i.x, q.i.y, q.i.z);
    q.vx = e.vx;
    q.vz = e.vz;
    const up = q.hp > 0 && q.open > 0;
    q.sh = (q.lft || o.shut) && !up;
    if (up && !q.l) q.l = W.lamp(q.x, q.y, q.z, 150, [2.2, 1, 0.35]);
    if (q.l) {
      if (up) Object.assign(q.l, { x: q.x, y: q.y - 14, z: q.z, k: Math.min(1, q.open) });
      else {
        W.lampOff(q.l);
        q.l = null;
      }
    }
    if (q.hp <= 0) {
      if (Math.random() < dt * 34) fx.burn(q.x - e.vx * 0.02, q.y, q.z - e.vz * 0.02, 2.2);
      if (Math.random() < dt * 20) fx.puff(q.x, q.y, q.z, W.C.dark, 14, 6, 5);
    } else if (q.eng && Math.random() < 0.6) fx.trail(q.x - Math.cos(e.h) * 24, q.y, q.z - Math.sin(e.h) * 24, up ? 1 : 0, 0.9);
    // 開いた噴き出し口は、下へ白く噴く
    if (up && q.lft)
      for (let i = 0; i < 2; i++) if (Math.random() < dt * 30) fx.puff(q.x + rnd(-14, 14), q.y - 8, q.z + rnd(-14, 14), W.C.white, 9, 2.4, -26);
  }
  function broke(q) {
    const B = K.B;
    B.score += q.val;
    UI.pop(q.val);
    UI.mark(`${q.n} 破壊`, 1);
    B.sl = 1;
    fx.boom(q.x, q.y, q.z, 5);
    fx.boom(q.x, q.y + 8, q.z, 4);
    Snd.at('blast', q.x, q.z, 1.2);
    B.log.push({ t: B.t, x: q.x, z: q.z, n: q.n });
    const n = left().length;
    tell('broke', q, n);
    if (n) return;
    if (e.st === 'eng') {
      e.st = 'lift';
      e.md = 'low';
      e.oc = 5;
      tell('half', e);
    } else drop();
  }
  function drop() {
    const B = K.B, q = e;
    e.st = 'fall';
    e.dying = 1;
    e.dt = 0;
    B.ST = null;
    B.score += e.val;
    B.kills++;
    B.log.push({ t: B.t, x: e.x, z: e.z, n: e.n });
    // 弾の処理の途中なので、次のコマで片付ける
    after(0, () => {
      K.ms = K.ms.filter((m) => m.own);
      K.sh = [];
      K.rings = [];
    });
    K.E.filter((a) => a.k === 'a' && !a.dead).forEach((a, i) => after(1 + i * 0.4, () => e === q && !a.dead && K.hurt(a, 999, a.x, a.alt, a.z, { ally: 1 })));
    tell('dead', e);
  }
  // 演出の前に、自艦の近くへ置き直す
  function place(p) {
    Object.assign(e, p);
    e.sa = null;
  }

  const CINE = {
    jizIn(u) {
      if (!e) return;
      const c = Math.cos(e.h), s = Math.sin(e.h);
      if (u < 0.55) {
        K.cq.set(K.P.x - c * 60 + s * 60, 14, K.P.z - s * 60 - c * 60);
        K.cl.set(e.x, e.alt, e.z);
      } else {
        const a = e.h + 2.5 - u * 0.6;
        K.cq.set(e.x + Math.cos(a) * 330, e.alt + 70, e.z + Math.sin(a) * 330);
        K.cl.set(e.x, e.alt, e.z);
      }
    },
    jizEnd(u, C) {
      if (!e) return;
      const a = e.h + 1.9 + C.t * 0.02;
      K.cq.set(e.x + Math.cos(a) * 520, 30 + C.t * 1.2, e.z + Math.sin(a) * 520);
      K.cl.set(e.x, Math.max(20, e.alt * 0.8), e.z);
    },
  };
  const marks = () => (live() && !e.dying && !e.hid && !K.B.lock ? [{ x: e.x, z: e.z, y: e.alt, n: e.n, br: 1 }] : []);
  const tag = (t) => t.par === e && t.open > 0 && (t.lft ? '揚力ノズル 開放' : 'エンジンの覆い 脱落');
  return {
    spawn, step, broke, marks, tag, CINE, clear, open, shut, strike, drones, place,
    // 作戦の表に ...J.tab で広げる
    tab: { broke, marks, tag, CINE, tick: step, stp: 1, sal: 6, mcd: 6, weak: 1.9 },
    // 途中で数字を変える。渡す物は spawn と同じ
    set: (p) => Object.assign(o, p),
    // 残りの部位を ■□ で並べた文字
    bar: () => cur().map((q) => (q.hp > 0 ? '■' : '□')).join(''),
    get e() {
      return live() ? e : null;
    },
    get st() {
      return e ? e.st : '';
    },
    get left() {
      return left().length;
    },
  };
};
