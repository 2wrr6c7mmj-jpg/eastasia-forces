// 規格外車両ベヘモット：山の上を履帯で走る巨大な砲車（全長 92 m）。渡した折れ線の道の上だけを走る。
// 自艦との間に山がある間は、どちらからも撃てない。山の切れ目に出て撃ち、撃った直後に後ろの蓋が開き、閉じると近い陰へ戻る
const BsRatte = (K, Q) => {
  const { W, T, fx, rnd, wrap, clamp, after } = K;
  // 元の案の寸法で形を作り、置く時に引き伸ばす
  const S0 = 2.6;
  // 見通しの高さ（m）。自艦は、艦を見下ろすカメラに合わせる。画面で見えている間は撃てるようにするため
  // EYE 撃ち合えるかを決める所（砲塔の中ほど）、LOW これより上が見えれば全部出ている、TOP 砲塔の先
  const SHIP = 45, EYE = 22, LOW = 14, TOP = 33;
  // 道の見え方を調べる点の間と、車体の下で地面を測る点（前後と左右。m）
  const STEP = 30, LS = [-40, -20, 0, 20, 40], WS = [-13, 0, 13];
  // 使える道の例。oshima（大島海峡）の南の島の尾根をまたいで進む。海峡のどこから見ても、全部隠れる所のすぐそばに、全部見える所がある
  const WAY = {
    oshima: [[-1080, 1750], [-810, 1640], [-650, 1570], [-390, 1540], [-180, 1650], [-140, 1900], [10, 2140], [190, 2140],
      [440, 2010], [770, 2190], [1030, 2290], [1310, 2090], [1710, 2200], [1990, 2300], [2180, 2200], [2580, 2110]],
  };
  let geo = null, art = null;
  const me = () => K.B?.bs?.ratte || null;
  const tell = (e, k, ...a) => e.c.on?.[k]?.(...a);

  // ───────── 形
  function hull(b) {
    for (const s of [-1, 1]) for (const z of [3.1, 5.6]) b.at(0, 0, s * z, {}, b => {
      b.box(-15.4, 15.6, .9, 3.2, -.95, .95, 7);
      for (let i = 0; i < 12; i++) b.disc(-14.6 + i * 2.66, 1.15, -1.12, 1.12, 1.02, 5, 14);
      b.disc(-16.6, 2.1, -1.1, 1.1, 1.15, 5, 14);
      b.disc(16.9, 2.2, -1.1, 1.1, 1.1, 5, 14);
      for (let i = 0; i < 52; i++) {
        b.box(-16.6 + i * .65, -16.1 + i * .65, -.06, .2, -1.12, 1.12, 7);
        b.box(-16.6 + i * .65, -16.1 + i * .65, 3.25, 3.5, -1.12, 1.12, 7);
      }
      for (const x of [-17.4, 17.7]) for (let i = 0; i < 4; i++) b.box(x - .16, x + .16, .5 + i * .72, 1 + i * .72, -1.12, 1.12, 7);
    });
    for (const s of [-1, 1]) {
      b.prism([[-17.4, 3.5], [17.6, 3.5], [18.2, 3.1], [18.2, 3.9], [17.4, 4.1], [-17.4, 4.1]], .5, 5, 0);
      b.at(0, 0, s * 4.4, {}, b => {
        b.box(-17.6, 18, 3.6, 4, -2.7, 2.7, 5);
        b.box(-16.8, 16.4, 2, 3.6, s * 2.45 - .08, s * 2.45 + .08, 5);
        for (let i = 0; i < 9; i++) b.box(-15.4 + i * 3.6, -12.3 + i * 3.6, 1.5, 3.5, s * 2.62 - .07, s * 2.62 + .07, 24);
      });
    }
    b.fr(-15.8, 17.4, -6.2, 6.2, 4, -14.8, 12.8, -5.4, 5.4, 7, 1);
    b.fr(12, 17, -2.6, 2.6, 4.4, 12, 15.4, -2, 2, 6.4, 5);
    b.box(15.9, 16.6, 5, 5.35, -1.5, 1.5, 16);
    b.fr(-15, -6.4, -5, 5, 7, -14.4, -7, -4.5, 4.5, 8, 1);
    for (let i = 0; i < 10; i++) b.box(-14.2 + i * .74, -13.8 + i * .74, 8, 8.16, -4, 4, 7);
    for (const z of [-4.4, -1.5, 1.5, 4.4]) {
      b.tube(-18, -15, 5.2, z, .55, .55, 7, 12);
      b.tube(-18.3, -17.9, 5.2, z, .7, .7, 5, 12);
    }
    for (let i = 0; i < 40; i++) for (const s of [-1, 1]) b.box(-14.6 + i * .78, -14.45 + i * .78, 5.4, 5.55, s * 5.9 - .1, s * 5.9 + .1, 7);
    for (const [x, z] of [[14.6, 4.2], [14.6, -4.2], [-5, 5.3], [-5, -5.3], [-13.4, 5.2], [-13.4, -5.2]]) {
      b.drum(x, z, 6.6, 7.8, .95, .7, 5, 14);
      b.drum(x, z, 7.8, 8.3, .3, .3, 7, 8);
      for (const q of [-.22, .22]) b.tube(x, x + 2.8, 7.2, z + q, .1, .07, 7, 6);
    }
    for (let i = 0; i < 12; i++) b.box(-3 + i * .2, -2.9 + i * .2, 4.1, 7.2, 5.9, 6.6, 7);
    b.bar([-9, 8, 3.6], [-9.6, 13.4, 3.6], .06, 7);
    b.bar([-9, 8, -3.6], [-9.6, 12.4, -3.6], .06, 7);
    for (const [x, z] of [[4, 5.6], [8.4, 5.6], [4, -5.6], [8.4, -5.6]]) b.box(x, x + 2.6, 5.8, 6.8, z - .5, z + .5, 24);
  }
  function turret(b) {
    b.lat([[5.4, -.6], [5.3, .2]], 5, 0, 0, 28);
    b.skin([[0, 0], [1.6, .12], [3.4, .3], [4.5, .95]].map(([y, t]) => [
      [6.6 - t * 3.4, y, -2.9 + t], [6.6 - t * 3.4, y, 2.9 - t], [3.4 - t, y, 4.9 - t], [-5.6 + t, y, 5 - t],
      [-7 + t, y, 3.2 - t], [-7 + t, y, -3.2 + t], [-5.6 + t, y, -5 + t], [3.4 - t, y, -4.9 + t]]), 1);
    b.box(-5.8, 2.6, 4.44, 4.56, -3.6, 3.6, 5);
    for (const z of [-1.8, 1.8]) {
      b.tube(5, 21, 2.3, z, .56, .34, 7, 16);
      b.tube(5, 8, 2.3, z, 1.05, .8, 5, 14);
      b.tube(12, 13, 2.3, z, .56, .56, 5, 14);
      b.tube(20.4, 21.2, 2.3, z, .46, .46, 5, 14);
      b.ball(5.4, 2.3, z, 1.2, 5, 1, 1, 1, 12, 8);
    }
    b.box(-1, 0, 4.5, 5.6, -6.2, 6.2, 5);
    for (const z of [-6, 6]) b.box(-1.3, .4, 4.4, 5.8, z - .5, z + .5, 5);
    b.drum(-3.4, 2, 4.5, 5.6, 1, .85, 5, 14);
    b.drum(-3.4, -2, 4.5, 5, .8, .8, 7, 12);
    for (const z of [-3, 3]) b.box(-7.6, -6.4, .8, 2.8, z - 1.2, z + 1.2, 24);
  }
  // 形は 1 度だけ作る。作戦の open で呼んでおくと、出る時に引っかからない
  const prep = () => geo ||= [hull, turret].map(f => W.weld(Parts.build(f)));
  // 作戦説明の線画も、同じ形を使う
  BsRatte.geo = prep;

  // ───────── 地面と道
  // 実際の地形と、円い小島の高い方
  function ground(x, z) {
    let y = Land.on ? Land.y(x, z) : 0;
    for (const m of W.isl) { const o = m.userData; if (Math.hypot(x - o.x, z - o.z) < o.r) y = Math.max(y, Port.land(m, x, z)); }
    return y;
  }
  // 折れ線を、始まりからの長さで引けるようにする
  function road(p) {
    const s = [0];
    for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    return { p, s, L: s[s.length - 1], loop: Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 40 };
  }
  function at(r, u) {
    u = r.loop ? (u % r.L + r.L) % r.L : clamp(u, 0, r.L);
    let i = 1;
    while (i < r.s.length - 1 && r.s[i] < u) i++;
    const k = (u - r.s[i - 1]) / (r.s[i] - r.s[i - 1] || 1), [a, b] = [r.p[i - 1], r.p[i]];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
  // 車体の下の 15 点に合う平らな面：中央の高さ、前後の傾き、左右の傾き。履帯の高さは 9 m あるので、浮くよりは 3 m まで埋める
  function seat(x, z, h) {
    const c = Math.cos(h), s = Math.sin(h), Y = [];
    let m = 0, a = 0, b = 0;
    for (const l of LS) for (const w of WS) {
      const y = ground(x + c * l - s * w, z + s * l + c * w);
      Y.push(y);
      m += y / 15;
      a += y * l / 12000;
      b += y * w / 1690;
    }
    let up = 0;
    LS.forEach((l, i) => WS.forEach((w, j) => { up = Math.max(up, Y[i * 3 + j] - m - a * l - b * w); }));
    return [m + Math.max(0, up - 3) - .8, Math.atan(a), Math.atan(b)];
  }

  // ───────── 出す・片付ける
  // path 道（[x,z] の列。始まりと終わりが同じ所なら輪になる）、u 始める所（道の始まりからの m。無ければ、自艦に近い切れ目のそばの陰）
  // dir 初めの向き（1 か -1）、hp 耐久、v 速さ、dash 陰にいる間と陰へ戻る間の速さの倍率、cd 撃つ間隔（ふだん・残り半分から）、see 見えてから撃つまで、rng 撃つ距離
  // rest 陰に入ってから次に出るまでの秒の幅、vol 1 度出た時に撃つ回数、cap 1 度出た間に減る耐久の上限（割合。特殊攻撃 1 回で終わらせないため。1 で無し）
  // n 弾の数、r 円、dm 威力、open 撃った後に蓋が開いている秒
  // chase 1 なら、道の上で自艦に近い方の陰と切れ目を選ぶ（離れていかないようにする）
  // run 1 なら、出た所からまず陰へ走る（登場の場面用。初めて隠れるまで、耐久は cap より多くは減らない）
  function spawn(o = {}) {
    clear();
    const c = {
      hp: 3300, val: 4000, v: 20, dash: 1.5, cd: [8, 6.2], see: 1, rng: 3600, rest: [4, 7], vol: 1, cap: .4, n: 2, r: 74, dm: .95, open: 3.8, dir: 1, ...o,
    };
    const [gh, gt] = prep(), hp = c.hp * DF().hp, g = new T.Group(), tg = new T.Group(), mat = W.shipMat({ pat: 0, col: '#5b5a48' }, 7);
    const bd = new T.Mesh(gh, mat), tm = new T.Mesh(gt, mat), r = road(c.path || WAY[Land.on?.id]), spy = watch(r);
    c.u ??= start(spy);
    for (const m of [bd, tm]) { m.scale.setScalar(.01 * S0); m.castShadow = true; }
    tg.position.set(3 * S0, 7 * S0, 0);
    tg.add(tm);
    g.add(bd, tg);
    W.scene.add(g);
    const [x, z] = at(r, c.u), q = at(r, c.u + 30 * c.dir), p = at(r, c.u - 30 * c.dir), h = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const e = {
      k: 'f', x, z, h, v: 0, vx: 0, vz: 0, alt: 0, gy: 0, yy: 0, pit: 0, rl2: 0, hp, max: hp, L: 92, B: 40, top: 34, sc: 1, val: c.val, n: 'ベヘモット', boss2: 1,
      hid: 0, bk: 0, bkt: 1e9, lt: 0, vt: 0, nt: 0, u: c.u, dir: c.dir, face: c.dir, cd: 3, a: 0, i: { o: tg, muzzle: 21 * S0, h: 2.3 * S0 }, tg,
      road: r, spy, si: 0, md: 'show', to: null, sn: 0, wt: 0, fires: [], c, stp: run,
      s: { root: g, tilt: g, mat, items: [], place() { }, dispose() { W.scene.remove(g); mat.dispose(); } },
    };
    [e.yy, e.pit, e.rl2] = seat(x, z, h);
    e.hid = see(e) ? 0 : 1;
    if (e.hid) e.md = 'hide';
    floor(e);
    if (c.run) Object.assign(e, { md: 'hide', sn: c.vol, ft: 1e9 });
    pose(e);
    K.E.push(e);
    (K.B.bs ||= {}).ratte = e;
    return e;
  }
  // 道の点ごとの、いまの見え方
  function watch(r) {
    const l = [];
    for (let u = 0; u <= r.L; u += STEP) { const [x, z] = at(r, u); l.push({ x, z, y: ground(x, z), v: 0 }); }
    for (const q of l) q.v = look(q);
    return l;
  }
  // 切れ目まで 150 m の陰のうち、自艦にいちばん近い所
  function start(l) {
    let b = 0, bd = 1e9;
    l.forEach((q, i) => {
      const d = Math.hypot(q.x - K.P.x, q.z - K.P.z);
      if (q.v < 0 && d < bd && [-5, -4, 4, 5].some(k => l[i + k]?.v > 0)) { bd = d; b = i; }
    });
    return b * STEP;
  }
  function clear() {
    const e = me();
    if (!e) return;
    Object.assign(e, { gone: 1, dead: 1, dn: 1, hid: 1 });
    e.s.root.visible = false;
    K.B.bs.ratte = null;
  }
  function pose(e) {
    const g = e.s.root;
    g.position.set(e.x, e.yy, e.z);
    g.rotation.set(0, -e.h, 0);
    g.rotateZ(e.pit);
    g.rotateX(-e.rl2);
    e.alt = e.yy;
    e.gy = e.yy + 19;
  }
  // 高さ y の地面から h の所が、自艦から見えるか
  const bare = (x, y, z, h) => Land.on && Land.block(x, z, K.P.x, K.P.z, y + h, SHIP, 0) ? 0 : 1;
  const see = e => bare(e.x, e.yy, e.z, EYE);
  // 道の点の見え方：2 全部見える、1 撃ち合える、0 砲塔の先だけ見える、-1 全部隠れる
  const look = ({ x, y, z }) => bare(x, y, z, LOW) ? 2 : bare(x, y, z, EYE) ? 1 : bare(x, y, z, TOP) ? 0 : -1;

  // ───────── 毎コマ
  function run(e, dt) {
    if (e.dead) return wreck(e, dt);
    const B = K.B, P = K.P, c = e.c;
    drive(e, dt);
    if (!e.half && e.hp < e.max * .5) { e.half = 1; tell(e, 'half', e); }
    // 見えるか。境目でちらつかないように、少し続いてから切り替える
    if ((e.lt -= dt) < 0) { e.lt = .15; e.ok = see(e); }
    e.vt = e.ok ? e.vt + dt : 0;
    e.nt = e.ok ? 0 : e.nt + dt;
    if (e.hid ? e.vt > .3 : e.nt > .5) {
      e.hid = e.hid ? 0 : 1;
      if (!e.hid) { e.sn = 0; e.cd = clamp(e.cd, c.see, c.see + 1.4); floor(e); }
      tell(e, e.hid ? 'hide' : 'see', e);
    }
    if (B.over || B.cine) return;
    const d = Math.hypot(P.x - e.x, P.z - e.z), w = wrap(Math.atan2(P.z - e.z, P.x - e.x) - e.h - e.a);
    e.a = wrap(e.a + clamp(w, -.5 * dt, .5 * dt));
    e.tg.rotation.y = -e.a;
    e.cd -= dt;
    if ((e.ft -= dt) < 0) floor(e);
    // 陰へ戻る途中では撃たない。戻れないまま長く見えている時は撃つ
    if (e.cd < 0 && !e.hid && e.vt > c.see && d < c.rng && Math.abs(w) < .12 && (e.md === 'show' || e.to == null || e.vt > 16)) fire(e);
  }
  // 1 度出た間の耐久の下限。長く見えている時も、15 秒で決め直す
  const floor = e => { e.keep = Math.max(0, e.hp - e.max * e.c.cap); e.ft = 15; };
  // 次に行く所を決める。陰で待ち、切れ目へ出て撃ち、近い陰へ戻る。道が全部見えるか全部隠れる時は、端から端まで行き来する
  function plan(e, dt) {
    const c = e.c, l = e.spy, n = l.length;
    for (let i = 0; i < 6; i++) { const q = l[e.si = (e.si + 1) % n]; q.v = look(q); }
    if (!l.some(q => q.v > 0) || !l.some(q => q.v < 0)) { e.to = null; return; }
    const got = e.to == null || Math.abs(e.to - e.u) < 12;
    if (e.md === 'show') {
      if (e.sn >= c.vol && !(e.open > 0) && e.cd < e.cd0 - 1) { e.md = 'hide'; e.wt = rnd(...c.rest); e.to = cover(e); }
      else if (got && e.hid) e.to = exit(e);
      else if (got && spot(e, Math.round(e.u / STEP) + e.dir * 2)?.v > 0) e.to = e.u + e.dir * STEP;
    } else if (e.hid) {
      e.wt -= dt;
      if (e.wt < 0 && e.cd < 1.5) { e.md = 'show'; e.sn = 0; e.to = exit(e); }
    } else if (got) e.to = cover(e);
  }
  // 道の点 k（輪の道では回り込む）
  const spot = (e, k) => { const l = e.spy, n = l.length; return e.road.loop ? l[(k % n + n) % n] : l[k]; };
  // いまの所から s の向きへ、ok の点が 2 つ続く所までの距離。無ければ 0
  function reach(e, s, ok) {
    const k0 = Math.round(e.u / STEP);
    for (let i = 1; i < e.spy.length; i++) {
      const a = spot(e, k0 + s * i), b = spot(e, k0 + s * (i + 1));
      if (!a) return 0;
      if (ok(a) && (!b || ok(b))) return (i + (b ? 1 : 0)) * STEP;
    }
    return 0;
  }
  // 道の上で、自艦に近い方の向き（1 前、-1 後ろ、0 もう近い）
  function side(e) {
    if (!e.c.chase) return 0;
    let b = 0, bd = 1e9;
    e.spy.forEach((q, i) => { const d = Math.hypot(q.x - K.P.x, q.z - K.P.z); if (d < bd) { bd = d; b = i; } });
    const k = b * STEP - e.u;
    return Math.abs(k) < 260 ? 0 : Math.sign(k) * e.dir;
  }
  // 近い陰。前へ抜けられるなら、少し遠くても前を選ぶ
  function cover(e) {
    const ok = q => q.v < 0, f = reach(e, e.dir, ok), b = reach(e, -e.dir, ok), go = f && (!b || f < b + 160 + side(e) * 500) ? f : -b;
    return e.u + e.dir * go;
  }
  // 陰から出る所。近ければ、前と違う側へ出る事が多い。全部見える所が遠い時は、撃ち合える所で済ませる
  function exit(e) {
    const w = side(e), find = ok => {
      const f = reach(e, e.dir, ok), b = reach(e, -e.dir, ok);
      if (w && f && b && Math.max(f, b) < 900) return w > 0 ? f : -b;
      return f && b && Math.max(f, b) < 600 ? Math.random() < .7 ? f : -b : f && (!b || f < b) ? f : -b;
    };
    const go = find(q => q.v > 1);
    return e.u + e.dir * (go && Math.abs(go) < 450 ? go : find(q => q.v > 0));
  }
  // 道の上を進む。蓋が開いている間は止まる。陰と切れ目を行き来する時は、車体の向きを変えずに前後へ動く
  function drive(e, dt) {
    const c = e.c, r = e.road, B = K.B;
    if (!B.cine && !B.over) plan(e, dt);
    if (e.to != null && Math.abs(e.to - e.u) > 3) e.dir = Math.sign(e.to - e.u);
    else if (e.to == null) e.face = e.dir;
    const [x, z] = at(r, e.u), p = at(r, e.u - 34 * e.face), q = at(r, e.u + 34 * e.face), w = wrap(Math.atan2(q[1] - p[1], q[0] - p[0]) - e.h);
    const top = c.v * (B.cine ? c.run ? 1 : .6 : e.hid || e.md === 'hide' ? c.dash : 1), far = e.to == null || B.cine ? top : Math.min(top, Math.abs(e.to - e.u) * .9);
    const go = e.open > 0 ? 0 : far * clamp(1.5 - Math.abs(w) * 1.6, 0, 1) * e.dir;
    e.h += clamp(w, -.42 * dt, .42 * dt);
    e.v += (go - e.v) * (1 - Math.exp(-dt * 1.6));
    e.u += e.v * dt;
    if (!r.loop && (e.u > r.L || e.u < 0)) { e.u = clamp(e.u, 0, r.L); e.v = 0; e.dir = e.u > 0 ? -1 : 1; e.to = null; }
    const ox = e.x, oz = e.z, k = 1 - Math.exp(-dt * 6), [y, a, b] = seat(x, z, e.h);
    e.x = x;
    e.z = z;
    e.vx = dt > 0 ? (x - ox) / dt : 0;
    e.vz = dt > 0 ? (z - oz) / dt : 0;
    e.yy += (y - e.yy) * k;
    e.pit += (a - e.pit) * k;
    e.rl2 += (b - e.rl2) * k;
    pose(e);
    const cs = Math.cos(e.h), sn = Math.sin(e.h);
    // 排気は高く上げる。山の陰にいても、煙で居場所が分かる
    if (Math.random() < dt * 12) fx.puff(e.x - cs * 44 + rnd(-6, 6), e.yy + 12, e.z - sn * 44 + rnd(-6, 6), W.C.dark, rnd(6, 10), 6, rnd(9, 17));
    if (Math.abs(e.v) > 3 && Math.random() < dt * 26) {
      const s = Math.random() < .5 ? -11 : 11, l = rnd(-46, 10);
      fx.puff(e.x + cs * l - sn * s, e.yy + 1, e.z + sn * l + cs * s, [.3, .26, .2], rnd(4, 8), rnd(2, 4), rnd(1, 4));
    }
    if (e.open > 0) for (let i = 0; i < 2; i++) if (Math.random() < dt * 24) {
      fx.puff(e.x - cs * 34 + rnd(-8, 8), e.yy + 20, e.z - sn * 34 + rnd(-8, 8), W.C.white, 9, 5, rnd(8, 16));
    }
  }
  function fire(e) {
    const P = K.P, c = e.c;
    e.cd = e.cd0 = c.cd[e.hp < e.max * .5 ? 1 : 0];
    e.sn++;
    if (e.sn > 1 && e.ft < 1e6) floor(e);
    K.lob(e, e.i, P.x + rnd(-20, 20), P.z + rnd(-20, 20), { n: c.n, r: c.r, dm: c.dm, ck: .95 });
    tell(e, 'shot', e);
    after(.9, () => {
      if (e.dead || me() !== e) return;
      e.open = c.open;
      tell(e, 'open', e);
    });
  }

  // ───────── 壊れる：砲塔が傾き、その場で燃え続ける
  function wreck(e, dt) {
    if (e.gone) return;
    if (!e.dn) {
      Object.assign(e, { dn: 1, open: 0, hid: 0, dt: 0 });
      for (let i = 0; i < 6; i++) after(i * .5, () => {
        if (me() !== e) return;
        fx.boom(e.x + rnd(-30, 30), e.gy, e.z + rnd(-20, 20), 3);
        Snd.at('blast', e.x, e.z, .9);
      });
      tell(e, 'dead', e);
    }
    e.dt += dt;
    e.tg.rotation.z = -Math.min(.3, e.dt * .2);
    if (Math.random() < dt * 16) fx.burn(e.x + rnd(-24, 24), e.gy, e.z + rnd(-16, 16), 1.7);
  }

  // ───────── 演出：谷の側から見上げる。間の地面に隠れない所を選ぶ
  function seen(e, a, D, y) {
    const x = e.x + Math.cos(a) * D, z = e.z + Math.sin(a) * D, t = e.yy + 14, y0 = Math.max(y, ground(x, z) + 10);
    for (let u = .07; u < 1; u += .07) if (ground(x + (e.x - x) * u, z + (e.z - z) * u) > y0 + (t - y0) * u - 3) return 0;
    return 1;
  }
  function film(u, C) {
    const e = me();
    if (!e) return;
    if (!C.D) {
      const l = [165, 210].flatMap(D => [.35, -.35, .8, -.8, 1.3, -1.3, 0].map(a => [D, a]));
      C.to = Math.atan2(K.P.z - e.z, K.P.x - e.x);
      [C.D, C.a] = l.find(([D, a]) => seen(e, C.to + a, D, e.yy + 9)) || [210, .35];
    }
    const a = C.to + C.a * (1.2 - u * .7), x = e.x + Math.cos(a) * C.D, z = e.z + Math.sin(a) * C.D;
    K.cq.set(x, Math.max(e.yy + 9 + u * 12, ground(x, z) + 10), z);
    K.cl.set(e.x, e.yy + 16, e.z);
  }

  return {
    spawn, clear, prep, way: WAY, step() { }, broke() { },
    get e() { return me(); },
    // 山の陰にいて、撃てない間は真
    hid: () => !!me()?.hid,
    tag: t => t === me() && t.open > 0 && '蓋が開いた',
    marks: () => {
      const e = me();
      if (!e || e.dead || e === K.B.lock) return [];
      return [{ x: e.x, z: e.z, y: e.gy + 30, br: 1, ...(e.hid ? { n: '山の陰', a: .6 } : { n: e.n }) }];
    },
    CINE: { ratte: film },
    // 詳報の線画（作戦の表の plan.draw）
    draw: (...a) => {
      art ||= Hydra.lineArt(() => [[prep()[0], 0, 0, 0, 0, 1], [prep()[1], 3, 7, 0, 0, 1]], 48, { y0: 0, v: [[1, .74, .36, .5]] });
      return art(...a);
    },
  };
};
