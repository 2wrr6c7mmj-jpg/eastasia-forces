// 作戦 18「援軍の船団」：40 隻の船団の南側に付き、海と海の中と空から来る敵を防ぐ → 先頭が着いた後、3 つの方向からの誘導弾と、最後の 3 隻
// 絵だけの船。同じ形をまとめて描くので、何十隻いても軽い。耐久と当たり判定はある。この後の作戦でも使う
const LITE = (() => {
  // 船体の断面：[前後の位置, 幅, 高さ]。どれも全体に対する割合
  const CUT = [[-.5, .8, .94], [-.42, .97, .9], [.14, 1, .92], [.33, .74, 1], [.45, .28, 1.14], [.5, .03, 1.24]];
  const hull = (b, L, B, F) => b.skin(CUT.map(([u, w, f]) => {
    const x = u * L, q = w * B / 2, y = f * F, d = w < .1 ? L * .03 : 0; return [[x - d, -3, -q * .78], [x, y, -q], [x, y, q], [x - d, -3, q * .78]];
  }), 0);
  const both = f => { f(-1); f(1); }, side = (b, x0, x1, y0, y1, z, w, k) => both(s => b.box(x0, x1, y0, y1, Math.min(s * z, s * (z + w)), Math.max(s * z, s * (z + w)), k));
  // 塔の形のマスト
  const mast = (b, x, y, h) => {
    b.fr(x - 5, x + 4, -2.8, 2.8, y, x - 1.6, x + 1, -.9, .9, y + h, 1); b.box(x - 3, x + 2, y + h * .45, y + h * .5, -5, 5, 7); b.bar([x, y + h, 0], [x, y + h + 6, 0], .4, 7);
  };
  const gun = (b, x, y, k, n) => {
    b.fr(x - 6 * k, x + 6 * k, -4 * k, 4 * k, y, x - 4 * k, x + 4 * k, -3 * k, 3 * k, y + 4.6 * k, 0);
    for (const z of n > 1 ? [-1.8, 0, 1.8] : [0]) b.bar([x + 4 * k, y + 2.8 * k, z * k], [x + 17 * k, y + 4 * k, z * k], .55 * k, 7);
  };
  return {
    // 駆逐艦 156 m
    dd(b) {
      hull(b, 156, 19, 7); b.fr(-32, 41, -8.6, 8.6, 6.6, -30, 36, -7.8, 7.8, 12.4, 0); b.fr(4, 36, -7.8, 7.8, 12.4, 9, 30, -5.8, 5.8, 24, 0);
      b.box(30, 32.2, 19.2, 21, -5.2, 5.2, 3); side(b, 13, 19, 15, 20.5, 6.5, .5, 4); mast(b, 16, 24, 15);
      for (const x of [-7, -25]) { b.fr(x - 6, x + 6, -4.4, 4.4, 12.4, x - 4, x + 3, -3, 3, 21, 0); b.box(x - 3.6, x + 2.6, 20.8, 22, -2.6, 2.6, 7); }
      b.fr(-60, -36, -8, 8, 6.6, -59, -38, -7.4, 7.4, 14, 0); b.box(-60.4, -59.6, 7, 12.8, -5.4, 5.4, 26); b.box(-76, -61, 6.3, 6.7, -8, 8, 24);
      gun(b, 55, 7, .8, 1); b.box(37, 47, 7, 8, -5, 5, 5); b.drum(1, 0, 12.4, 17.6, 1.7, 1.5, 4, 8); side(b, -20, -12, 8, 11, 8.6, 1, 15);
    },
    // 巡洋艦 196 m
    cg(b) {
      hull(b, 196, 24, 8.4); b.fr(-48, 48, -10.4, 10.4, 8, -42, 41, -9, 9, 15, 0); b.fr(12, 42, -8.4, 8.4, 15, 17, 36, -6.4, 6.4, 24, 0);
      b.fr(15, 36, -6.4, 6.4, 24, 18, 33, -5, 5, 32, 0); b.box(36, 38, 20, 22, -5.6, 5.6, 3); b.box(32.8, 34, 27, 29, -4, 4, 3); mast(b, 24, 32, 20); mast(b, -34, 24, 12);
      for (const x of [-4, -18]) { b.fr(x - 6, x + 6, -5, 5, 15, x - 5, x + 3, -3.6, 3.6, 28, 0); b.box(x - 4.6, x + 2.6, 27.8, 29.4, -3.2, 3.2, 7); }
      b.fr(-44, -28, -7, 7, 15, -40, -30, -5, 5, 24, 0); gun(b, 76, 8.8, 1.2, 3); gun(b, 59, 11, 1.2, 3); gun(b, -66, 8, 1.1, 3); side(b, -10, 12, 10, 13, 10.4, 1.4, 5);
    },
    // 揚陸艦・輸送船 168 m
    lst(b) {
      hull(b, 168, 26, 10); b.fr(-20, 44, -12.4, 12.4, 9.4, -20, 40, -11.4, 11.4, 18, 0); b.fr(-14, 35, -10.6, 10.6, 18, -13, 31, -9.6, 9.6, 22, 1);
      b.fr(12, 30, -9.6, 9.6, 22, 13, 28, -9.2, 9.2, 26, 1); b.box(28.6, 29.8, 23, 24.8, -8.4, 8.4, 3); b.box(-81, -21, 9.2, 9.8, -12, 12, 24); mast(b, 15, 26, 11);
      b.fr(-9, 1, -3.4, 3.4, 22, -8, -1, -2.8, 2.8, 30, 1); b.box(-7.6, -1.6, 29.6, 31, -2.6, 2.6, 7);
      side(b, -6, 22, 11, 15.6, 11.8, .8, 7); side(b, -20.6, -19.8, 10, 16, .6, 8, 26); gun(b, 56, 10, .5, 1);
    },
    // 貨物船 148 m
    car(b) {
      hull(b, 148, 22, 8.6); b.box(-60, 56, 8, 8.8, -9.8, 9.8, 26); b.fr(-68, -52, -9.6, 9.6, 8, -67, -53, -9, 9, 24, 15);
      b.box(-52.8, -51.8, 20, 22, -8.6, 8.6, 3); b.fr(-66, -58, -2.6, 2.6, 24, -66, -59, -2.2, 2.2, 32, 0);
      for (let i = 0; i < 6; i++) for (const q of [0, 1]) {
        const x = -45 + i * 15.6, z = q ? 4.8 : -4.8; b.box(x, x + 13.6, 8.8, 14 + (i * 5 + q * 2) % 4 * 2.6, z - 4.5, z + 4.5, [27, 8, 28, 22, 14, 19][(i * 3 + q) % 6]);
      }
      for (const x of [-22, 24]) { b.bar([x, 8, 0], [x, 26, 0], .8, 15); b.bar([x, 25, 0], [x + 14, 17, 0], .4, 15); }
    }
  };
})();
{
  const K = Battle.K, { fx, rnd, clamp, wrap } = K, hyp = Math.hypot, FAR = 6500, NEAR = 900, FINE = 6, own = t => () => W.shape({ t, q: {} }).g;
  // f 遠くの粗い形、hi 近くの細かい形（無くてもよい）、col 色、L 全長、B 幅、top 高さ。x* は味方と民間、xe* は敵
  const KIND = {
    xdd: { f: LITE.dd, hi: () => W.MOD['L-US-cls-DDG51-III']?.geo, col: '#7f8a91', L: 156, B: 19, top: 26 },
    xlst: { f: LITE.lst, hi: own('f:lst'), col: '#76828a', L: 168, B: 26, top: 28 },
    xca: { f: LITE.car, hi: own('f:cargo'), col: '#6b3227', L: 148, B: 22, top: 26 },
    xcb: { f: LITE.car, hi: own('f:cargo'), col: '#1f3a5c', L: 148, B: 22, top: 26 },
    xcc: { f: LITE.car, hi: own('f:cargo'), col: '#2c5144', L: 148, B: 22, top: 26 },
    xlcu: { f: own('f:lcu'), col: '#6f7a6c', L: 34, B: 8.4, top: 9 },
    xef: { f: LITE.dd, col: '#565e59', L: 156, B: 19, top: 26 }, xec: { f: LITE.cg, col: '#565e59', L: 196, B: 24, top: 32 }
  };
  const stub = () => ({ root: { visible: true }, tilt: null, items: [], mat: { userData: { u: { uHit: { value: 0 }, uChar: { value: 0 } } } }, place() { }, dispose() { } });
  // 形を 1 回だけ作って、まとめて描けるようにする
  const made = {};
  function ready(k) {
    const q = KIND[k], c = { pat: 0, col: q.col }; if (!made[k]) { W.props({ [k]: q.f.length ? q.f : q.f() }, { [k]: c }); made[k] = 1; }
    const h = made[k] < 2 && q.hi && q.hi(); if (h) { W.props({ [k + 'n']: h }, { [k + 'n']: c }); made[k] = 2; }
  }
  // 1 コマ分の絵を描く。近ければ細かい形にする。x, z 位置、h 向き、y 高さ、up 船首の上がり、roll 傾き
  // 細かい形は 1 コマに FINE 隻まで。多い時は、細かくする距離を縮める
  let lim = 300, cnt = 0, at = -1;
  function paint(k, x, z, h, { y = 0, up = 0, roll = 0, sz = 1 } = {}) {
    ready(k); const far = hyp(x - W.cam.position.x, z - W.cam.position.z), t = K.B ? K.B.t : 0; if (far > FAR) return;
    if (at !== t) { at = t; lim = clamp(lim * (cnt > FINE ? .88 : cnt < FINE - 1 ? 1.03 : 1), 120, NEAR); cnt = 0; }
    const hi = made[k] > 1 && far * W.cam.fov / W.fov0 < lim; if (hi) cnt++;
    W.prop(hi ? k + 'n' : k, x, y + W.height(x, z) * .35, z, Math.cos(h), up, Math.sin(h), sz, roll);
  }
  function sail(f, dt) {
    if (f.gone) return; f.t += dt; const far = hyp(f.x - W.cam.position.x, f.z - W.cam.position.z);
    if (f.dead) {
      f.dt += dt; f.y -= dt * (.6 + f.dt * .42); f.rl += dt * .045 * f.sd; f.pt += dt * .028; f.v *= Math.exp(-dt * .5);
      if (f.dt < 9 && Math.random() < dt * 9) fx.burn(f.x + rnd(-40, 40), 8, f.z + rnd(-6, 6), 1.5);
      if (f.y < -36) { f.gone = 1; return; }
    } else {
      const q = f.path && f.path[f.pi];
      if (q) { if (hyp(q[0] - f.x, q[1] - f.z) < 150) f.pi++; f.h += clamp(wrap(Math.atan2(q[1] - f.z, q[0] - f.x) - f.h), -f.tr * dt, f.tr * dt); }
      f.v += (f.vm * (f.hp < f.max * .4 ? .85 : 1) - f.v) * dt * .4;
    }
    f.vx = Math.cos(f.h) * f.v; f.vz = Math.sin(f.h) * f.v; f.x += f.vx * dt; f.z += f.vz * dt;
    if (!f.hide) paint(f.pr, f.x, f.z, f.h, { y: f.y, up: f.pt + Math.sin(f.t * .5 + f.no) * .007, roll: f.rl + Math.sin(f.t * .42 + f.no * 2) * .014, sz: f.sz });
    // 船首と船尾の泡
    if (!f.hide && !f.dead && f.v > 4 && far < 2600) for (const u of [.46, .46, -.5]) if (Math.random() < dt * f.v * .13) {
      const p = K.loc(f, u * f.L, 0, rnd(-.4, .4) * f.B); fx.wash(p[0], p[2]);
    }
    for (const q of f.fires) if (Math.random() < dt * 6) { const p = K.loc(f, q[0], 14, 0); fx.burn(p[0], p[1], p[2], 1.1); }
    f.act?.(f, dt);
  }
  Battle.KT.paint = paint;
  // ねらわれている味方の船：[船, 2＝誘導弾が向かっている、1＝敵の艇が近いか、燃えている, 隻数]。ok は対象の船を選ぶ関数、R は艇の距離、m は印の数
  // 札が重ならないように、同じ向きに見える船は 1 つにまとめて隻数を数える
  Battle.KT.aimed = (ok, R = 1500, m = 3) => {
    const o = new Map(), l = [], c = W.cam.position, add = (f, k) => { if (f && !f.dead && ok(f)) o.set(f, Math.max(o.get(f) || 0, k)); };
    for (const q of K.ms) if (!q.own && !q.lost) add(q.at, 2);
    for (const e of K.E) if (!e.dead && e.goal && hyp(e.x - e.goal.x, e.z - e.goal.z) < R) add(e.goal, 1);
    for (const f of K.F) if (f.hp < f.max * .6) add(f, 1);
    for (const [f, k] of [...o].sort((a, b) => b[1] - a[1])) {
      const a = Math.atan2(f.z - c.z, f.x - c.x), q = l.find(q => Math.abs(wrap(q[3] - a)) < .3); if (q) q[2]++; else if (l.length < m) l.push([f, k, 1, a]);
    }
    return l;
  };
  // k は KIND の名前。返した物は味方の船（K.F）として扱われる
  let n = 0;
  Battle.KT.lite = (k, x, z, o = {}) => {
    ready(k); const { L, B, top } = KIND[k];
    const f = {
      k: 'F', pr: k, x, z, y: 0, h: 0, v: 0, vm: 0, vx: 0, vz: 0, tr: .06, L, B, top, alt: 0, sc: 1, sz: 1, rl: 0, pt: 0, sd: Math.random() < .5 ? 1 : -1,
      hp: 300, n: '', fires: [], pi: 0, t: rnd(9), no: n++, s: stub(), stp: sail, ...o
    };
    f.max = f.hp; K.F.push(f); return f;
  };
}
Story.add(18, (K, Q, t) => {
  const { W, fx, clamp, rnd } = K, G = Big(K), hyp = Math.hypot;
  // GX 佐世保の入口、MZ 入口の水路の中央、V 船団の速さ、GAP 前後の間隔
  const GX = 3300, MZ = -890, V = 20, GAP = 212, LANE = [-600, -840, -1080, -1320], ESC = [1, 2, 12, 23, 28, 37];
  const ISL = [[4720, -2360, 1500, 330], [4640, 420, 1250, 270], [7300, -900, 2100, 430]];
  const my = () => K.B.my, all = () => my().f, load = () => all().filter(f => f.load);
  const there = () => all().filter(f => f.ok).length, lost = () => load().filter(f => f.sunk).length, left = () => all().filter(f => !f.ok && !f.sunk);
  const now = (k, v) => UI.first(t.say(k, v)), mid = () => { const l = left(); return l.length ? l.reduce((a, f) => a + f.x, 0) / l.length : GX; };
  // 敵がねらう船：南の列の、まだ入っていない輸送船
  const prey = () => { const l = load().filter(f => !f.ok && !f.dead && f.x < GX - 250).sort((a, b) => b.z - a.z).slice(0, 9); return l.length ? K.pick(l) : K.P; };

  // 40 隻が 4 列で進む。外側に、各国の艦が 6 隻混ざる
  function convoy(dx) {
    return Array.from({ length: 40 }, (_, i) => {
      const c = i % 4, r = i / 4 | 0, esc = ESC.includes(i), y = (1.5 - c) * 46, k = esc ? 'xdd' : ['xlst', 'xca', 'xcb', 'xlst', 'xcc'][(i * 3 + r) % 5];
      const x = 900 + dx - r * GAP + (i * 37 % 56) - 28, path = [[GX - 700, MZ + y * 2.4], [GX - 60, MZ + y], [GX + 3000, MZ + y]].filter(p => p[0] > x + 200);
      const o = { n: esc ? '各国の艦' : '輸送船', load: esc ? 0 : 1, esc, hp: esc ? 900 : 330, v: V, vm: V, path, act: esc ? guard : null, gc: rnd(3) };
      return Q.lite(k, x, LANE[c] + (i * 53 % 50) - 25, o);
    });
  }
  // 各国の艦は、近い敵を撃つ
  function guard(f, dt) {
    if (f.ok || K.B.over || K.B.cine || (f.gc -= dt) > 0) return; f.gc = rnd(1.6, 3.2);
    const L = e => hyp(e.x - f.x, e.z - f.z), e = K.B.tg.filter(e => 'sml'.includes(e.k)).sort((a, b) => L(a) - L(b))[0]; if (!e || L(e) > 2500) return;
    const D = L(e), dx = (e.x - f.x) / D, dz = (e.z - f.z) / D, q = D / 440, s = 20 + D * .02, x = f.x + dx * 30, z = f.z + dz * 30;
    K.shell({ sx: x, sy: 12, sz: z, ex: e.x + e.vx * q + rnd(-s, s), ey: 5, ez: e.z + e.vz * q + rnd(-s, s), v: 440, dmg: 7, spl: 4, own: 1, ally: 1, cal: 100, w: 1.1 });
    fx.muzzle(x, 12, z, dx, dz, .9); Snd.at('gun', f.x, f.z, .5);
  }
  // 船団のあちこちへ向かう誘導弾。4 発に 1 発は自艦へ来る
  function rain(n, a, sp, gap = .4) {
    const B = K.B; UI.alert('対艦誘導弾'); Snd.play('alarm');
    for (let i = 0; i < n; i++) K.after(gap * i, () => {
      if (K.B !== B || B.over) return; const g = i % 4 === 3 ? K.P : prey(), b = a + sp * (i / Math.max(1, n - 1) - .5), D = 3100;
      K.missile({ x: g.x + Math.cos(b) * D, y: 9, z: g.z + Math.sin(b) * D, dx: -Math.cos(b), dy: 0, dz: -Math.sin(b), up: 0, v: rnd(205, 225), dmg: 52, sz: 1.7, at: g === K.P ? null : g, sk: 1 });
    });
  }
  const wave = (l, z = 1350) => Q.wave(l.map(([id, x, dz = 0, q]) => [id, mid() + x, z + dz, q]), { g: prey });
  return {
    sky: 'dawn', cpMax: 2, mob: { s: 'mhg', f: 4, e: 6, n: 14, t: 26 }, isl: ISL,
    gl: { 1: ['船団の南側を守る', '佐世保に入るまで、輸送船をねらう敵を止める'], 2: ['残りの船を守る', '輸送船を 3 隻沈められると失敗'] },
    open(ph) {
      const P = K.P; W.islands(ISL.map(([x, z, r, h]) => ({ x, z, r, h, e: 1 }))); K.M.asw = 0; W.U.uAmp.value = .5;
      K.B.my = { f: null, sp: 1 }; my().f = convoy(ph > 1 ? GX - 960 : 0);
      Object.assign(P, { x: ph > 1 ? GX - 1900 : 350, z: -60, h: 0, v: 24 });
    },
    close() { K.M && (K.M.asw = 0); },
    // 朝日を受けて進む船団を、列の間の低い所から見る
    CINE: { fleet(u) { const x = my().f[0].x; Q.eye(x + 330 - u * 250, 44 - u * 14, -455, x - 900, 6, -880 + u * 60); } },
    cineEnd(k) { if (k === 'fleet') K.cine('in', 5); },
    // 巡洋艦の大きな弾は、船団の船にも当たる
    impact(s) { G.impact(s); for (const f of all()) if (!f.dead && !f.ok) { const d = hyp(f.x - s.x, f.z - s.z); if (d < 80) K.hitF(f, (1 - d / 80) * 80); } },
    tick() {
      const B = K.B, m = my(); if (B.t > .1 && !m.set) { m.set = 1; station(); }
      for (const f of all()) {
        if (!f.dead) f.vm = V * m.sp; if (!f.ok && !f.dead && f.x > GX) f.ok = f.neu = 1;
        if (f.ok && f.x > GX + 1500) f.hide = f.dead = f.gone = 1;
      }
      // 潜水艦がいる間だけ、対潜のボタンを出す
      K.M.asw = K.E.some(e => e.k === 'u' && !e.dead) ? 1 : 0;
      if (!B.over && B.ph < 3 && !B.done && !left().length) { B.done = B.fin = 1; Q.at(2, () => K.go(3)); }
    },
    // 画面の外の矢は、いちばん危ない 1 隻にだけ付ける
    marks: () => K.B.ph > 2 ? [] : [
      { x: GX, z: MZ, y: 40, n: '佐世保', c: '#7fd0ff', a: .8 },
      ...Q.aimed(f => f.load && !f.ok).map(([f, k, n], i) => ({
        x: f.x, z: f.z, y: 36, n: (k > 1 ? 'ねらわれている' : '輸送船') + (n > 1 ? `　${n} 隻` : ''), t: '輸送船', c: k > 1 ? '#ff8d7a' : '#ffc14d', v: clamp(f.hp / f.max, 0, 1), ar: !i && k > 1 ? 1 : 0
      }))
    ],
    hitF(f) { if (f.load && f.hp > 0) UI.portHit(); },
    loss: () => ['沈んだ輸送船', lost(), 3],
    lostF(f) {
      f.sunk = 1; if (!f.load || K.B.over) return; UI.mark('輸送船　沈没', 1); const n = lost();
      if (n >= 3) K.fail('輸送船を 3 隻沈められた'); else now('lost.' + (n - 1));
    },
    PH: {
      1: {
        goal: () => `輸送船を守る　佐世保に入った船 ${there()}／40　沈没 ${lost()}`,
        enter() {
          Snd.music('morning'); K.cine(UI.brisk ? 'in' : 'fleet', UI.brisk ? 5 : 7.6);
          Q.seq([
            // 艇は 2 組に分かれて来る。片方を止めている間に、もう片方が船団へ近づく
            [5, () => t.run('go', null, 1)], [24, () => Snd.music('strait', 2)],
            [15, () => { wave([['haze', -1150], ['ida', -950, 160], ['haze', -800], ['haze', 850], ['ida', 1000, 160], ['haze', 1200]]); t.run('w1', { n: 6 }); }],
            [37, () => Q.wing(4, mid() - 900, 2000, prey())], [45, subs],
            [60, () => wave([['ida', -1000], ['haze', -800, 130], ['okoze', 900, 200, { hp: 760 }], ['haze', 1150]])], [78, () => rain(10, 1.9, .6)],
            [92, () => wave([['haze', -1000], ['ida', -800, 90], ['haze', 700], ['haze', 900, 150], ['ida', 1100]])]
          ]);
        },
        step() { const B = K.B; if (!B.done && there() > 3) K.go(2); }
      },
      2: {
        goal: () => `輸送船を守る　佐世保に入った船 ${there()}／40　沈没 ${lost()}`,
        enter(re) {
          const B = K.B; B.co = Math.max(B.co || 0, 2); Snd.music('fight', 2); if (re) K.cine('in', 4); now('half');
          Q.seq([
            [6, () => { rain(9, 2.6, .4); rain(9, 1.45, .4); rain(8, -2.5, .4); now('all', { n: 26 }); UI.tip('「AW AUTO」を押すと、全部の艦が手分けして落とす'); }],
            [24, () => { my().big = wave([['hata', 200, 600, { hp: 2300 }], ['okoze', -700, 300], ['okoze', 900, 300]]); now('big'); Snd.music('last', 2); }],
            [38, () => Q.wing(5, mid() + 300, 2200, prey())], [50, () => rain(10, 2.1, .8)],
            [62, () => wave([['haze', -900], ['ida', -700, 120], ['haze', 800], ['haze', 1000]])], [78, () => rain(12, 1.4, .9)]
          ]);
        },
        step() { const B = K.B, b = my().big; if (b && b.every(e => e.dead) && B.pt > 40 && !K.left()) my().sp = 2; }
      },
      3: {
        goal: () => '',
        // 最後の輸送船が入っていくところを見ながら、無線を聞く
        enter() {
          const B = K.B; B.tEnd ||= B.t; UI.fade(1); K.after(1.4, () => {
            if (K.B !== B) return; UI.fade(0); for (const e of K.E) e.gone = 1;
            for (let i = 0; i < 7; i++) Q.lite(['xca', 'xlst', 'xcb'][i % 3], GX - 160 - i * 200, MZ + (i % 2 ? 34 : -34), { neu: 1, v: 11, vm: 11, path: [[GX + 3000, MZ]] });
            K.put(K.P, { x: GX - 900, z: MZ + 520, h: -.1, v: 8 }); Q.calm(t.say('end'), null, { c: ['10 時 20 分', '佐世保の沖'], o: { x: GX - 380, z: MZ + 30 }, a: 2.35, d: 460, y: 30 });
          });
        },
        step() { }
      }
    }
  };
  // 味方の艦の持ち場：アルタイルは左、リゲルは右の後ろ、ベガは前
  function station() {
    const P = K.P, S = { h: [240, -330], g: [-420, 480], m: [760, 180] };
    const c = Math.cos(P.h), s = Math.sin(P.h);
    for (const a of Mob.S) { const [u, w] = a.slot = S[a.kk]; K.put(a, { x: P.x + c * u - s * w, z: P.z + s * u + c * w }); }
  }
  // 潜水艦 2 隻が、船団の前に回り込む
  function subs() {
    const x = Math.min(GX - 700, Math.max(...left().map(f => f.x)) + 950);
    const l = [[x, -330], [x - 350, -160]].map(([x, z], i) => K.AS.spawn(x, z, { h: Math.PI, t: 24 + i * 9, rng: 1300, salvo: 2, nz: 1.7 }));
    now('sub', { tb: K.tb(l[0].x, l[0].z) });
  }
});
