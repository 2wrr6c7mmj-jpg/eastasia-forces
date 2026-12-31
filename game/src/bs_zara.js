// 洋上基地：360 m の区画を 5 つずつ 2 列に並べ、間に幅 150 m の水路を通してある。水路の上に渡した橋げた 4 本が、全部の区画をつないでいる
// 作戦の表に ...Z.tab を広げ、open で Z.spawn({…}) を呼べば出る。tick を自分で書く時は、中で Z.step(dt) を呼ぶ
// 座標は基地の中で、l が前後（+ が艦首の側）、w が左右（+ が右）。左の列は、同じ形を半回転させて使う
// 前からある区画の形から、壁に隠れる側の柱と、遠くて見えない手すり・はしごを除いて軽くする。10 区画を並べるため
Giant.lean = (b, src) => {
  const g = Parts.build(src), P = g.attributes.position.array, K = g.attributes.kind.array;
  for (let i = 0; i < K.length; i += 3) {
    const v = [0, 1, 2].map((j) => [0, 1, 2].map((a) => P[(i + j) * 3 + a] / 100)), k = K[i];
    const y = (v[0][1] + v[1][1] + v[2][1]) / 3, z = (v[0][2] + v[1][2] + v[2][2]) / 3;
    if (y < 41 && (z < -38 || (z > 38 && (k === 7 || k === 10)))) continue;
    if (k === 7 && y < 44 && Math.abs(z) > 73) continue;
    b.tri(...v, k);
  }
  g.dispose();
  for (const x of [-132, -44, 44, 132]) {
    b.drum(x, -54, -14, 30, 12.5, 12.5, 1, 10);
    b.lat([[13.8, 2], [13.8, 4]], 10, x, 54, 18, false);
  }
  Giant.S.zwall(b);
};
Object.assign(Giant.S, {
  // 水路の側の壁と、橋げたを支える塔。区画の −z 側に付く
  zwall: (b) => {
    let n = 7;
    const R = () => (n = (n * 16807) % 2147483647) / 2147483647;
    b.box(-178, 178, -18, 41.4, -75.4, -69, 1);
    for (let i = 0; i < 29; i++) b.box(-168.6 + i * 12, -167.4 + i * 12, 4, 40, -76.8, -75.4, 2);
    for (const y of [11, 25]) {
      b.box(-178, 178, y, y + 0.7, -79, -75.4, 5);
      for (const h of [1.2, 2]) b.bar([-178, y + h, -78.8], [178, y + h, -78.8], 0.1, 7);
    }
    for (const y of [14.2, 28.4, 34.2])
      for (let i = 0; i < 84; i++) {
        const x = -170.6 + i * 4.06, k = R() < 0.34 ? 30 : 3;
        b.quad([x, y, -75.6], [x + 2, y, -75.6], [x + 2, y + 1.7, -75.6], [x, y + 1.7, -75.6], k);
      }
    for (let i = 0; i < 15; i++) {
      b.drum(-174 + i * 24, -77, -3, 7, 1.7, 1.7, 7, 8);
      b.box(-174.6 + i * 24, -173.4 + i * 24, 40, 41, -76.4, -75.4, 20);
    }
    for (const x of [-130, 40]) {
      b.box(x, x + 24, 0.6, 10.2, -76, -75.4, 16);
      b.box(x - 1, x + 25, 10.2, 11, -77, -75.4, 11);
      for (const u of [x - 1, x + 24]) b.box(u, u + 1, 0, 10.2, -77, -75.4, 11);
    }
    for (const x of [-166, 166]) {
      b.box(x - 8, x + 8, 42, 46, -75.4, -58, 24);
      b.at(x, 46, -67, {}, (b) => b.tower(62, 7, 5.4, 5, 1.1, [2, 2, 5]));
      b.box(x - 8, x + 8, 108, 111, -75.4, -58, 5);
      b.box(x - 0.9, x + 0.9, 111, 113.4, -67.9, -66.1, 20);
    }
  },
  zcA: (b) => Giant.lean(b, Giant.S.zarA),
  zcB: (b) => Giant.lean(b, Giant.S.zarB),
  zcC: (b) => Giant.lean(b, Giant.S.zarC),
  // 橋げたの片側。塔の上の付け根が原点で、−z へ 72 m 伸びる
  zspan: (b) => {
    b.at(0, 0, 0, { ry: Math.PI / 2 }, (b) => {
      b.girder(-2, 72, 0, 16, 13, 6, 1.2, 2);
      b.box(-2, 72, 16, 17.2, -13.6, 13.6, 5);
      for (const z of [-14.4, 14.4]) {
        b.box(0, 72, 3, 5.4, z - 0.3, z + 0.3, 11);
        for (let i = 0; i < 9; i++) b.box(2 + i * 8, 5 + i * 8, 3.1, 5.3, z * 1.03 - 0.3, z * 1.03 + 0.3, 7);
        for (let i = 0; i < 6; i++) b.box(6 + i * 12, 7.4 + i * 12, 17.2, 18.6, z - 0.6, z + 0.6, 30);
      }
      for (let i = 0; i < 5; i++) b.box(9 + i * 14, 10.6 + i * 14, -1.4, -0.4, -0.8, 0.8, 20);
      b.fr(12, 24, -5, 5, 17.2, 13, 23, -4.4, 4.4, 21.4, 1);
      b.box(12.6, 23.4, 18.6, 20.2, -5.1, 5.1, 30);
    });
  },
  // 橋げたの真ん中の錠。左右に割れる覆い（片側）と、中の赤い芯
  zcase: (b) => {
    b.at(0, 0, 10.4, {}, (b) => {
      b.prism([[-16, -9], [-16, 2], [16, 2], [16, -9], [10, -27], [-10, -27]], 9.6, 1);
      b.prism([[-16.8, -5], [-16.8, -1], [16.8, -1], [16.8, -5]], 9.9, 11);
      for (const x of [-11, -3.8, 3.8, 11]) b.box(x - 0.8, x + 0.8, -21, 1.6, 9.4, 10.8, 2);
      for (const x of [-15, -5, 5]) b.box(x, x + 5, -4.9, -1.1, 9.8, 10.1, 7);
      for (const x of [-10, 10]) b.drum(x, 5, 2, 15, 1.9, 1.5, 14, 10);
      b.box(-6, 6, -27.6, -26.9, -6, 6, 20);
    });
  },
  zcore: (b) => {
    b.at(0, -11, 0, {}, (b) => {
      b.disc(0, 0, -19, 19, 6.6, 20, 18);
      for (let i = -3; i <= 3; i++) b.disc(0, 0, i * 5.6 - 0.9, i * 5.6 + 0.9, 8.2, 5, 18);
      for (const x of [-9, 9]) b.box(x - 1, x + 1, -1, 12, -18, 18, 7);
    });
  },
  // 前後の区画を留める蝶番。左右の列の分を 1 つにまとめてある
  zlink: (b) => {
    for (const c of [-150, 150])
      for (const q of [-46, 0, 46]) {
        const z = c + q;
        for (const x of [-9.5, 9.5]) b.box(x - 4.5, x + 4.5, 31, 41, z - 8, z + 8, 2);
        b.disc(0, 36, z - 9, z + 9, 6.2, 5, 14);
        for (const v of [-10, 10]) b.disc(0, 36, z + v - 0.7, z + v + 0.7, 7.4, 11, 14);
        b.tube(-14, 14, 26, z, 2, 2, 14, 8);
      }
  },
  // 人が住む町：白い集合住宅、学校、給水塔、並木、街灯。区画の −z 側の甲板に載る
  ztown: (b) => {
    let n = 41;
    const R = () => (n = (n * 16807) % 2147483647) / 2147483647;
    const flat = (x, z, w, d, f, lit = 0.62) => {
      const h = f * 3.2 + 1.4, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
      b.box(x0, x1, 42.4, 42.4 + h, z0, z1, 4);
      b.box(x0 - 0.5, x1 + 0.5, 42.4 + h, 43.3 + h, z0 - 0.5, z1 + 0.5, 15);
      b.box(x - 3, x + 3, 43.3 + h, 46.4 + h, z - 2.4, z + 2.4, 4);
      for (let j = 0; j < f; j++) {
        b.box(x0 + 0.6, x1 - 0.6, 43.1 + j * 3.2, 43.4 + j * 3.2, z0 - 1.5, z0, 15);
        for (let i = 0; i + 1 < w / 4; i++)
          for (const s of [z0 - 0.12, z1 + 0.12]) {
            const u = x0 + 1.4 + i * 4, y = 43.9 + j * 3.2;
            b.quad([u, y, s], [u + 2.2, y, s], [u + 2.2, y + 1.7, s], [u, y + 1.7, s], R() < lit ? 30 : 3);
          }
      }
      for (const s of [x0 - 0.12, x1 + 0.12])
        for (let j = 0; j < f; j++) b.quad([s, 43.9 + j * 3.2, z - 1.2], [s, 43.9 + j * 3.2, z + 1.2], [s, 45.6 + j * 3.2, z + 1.2], [s, 45.6 + j * 3.2, z - 1.2], 30);
    };
    b.box(-150, 152, 42.1, 42.4, -66, 5, 24);
    for (let i = 0; i < 6; i++) {
      flat(-126 + i * 50, -55, 38, 11, 4 + ((i * 5) % 4));
      if (i !== 2) flat(-126 + i * 50, -31, 38, 11, 6 + ((i * 3) % 3));
    }
    // 学校：時計のある塔と、緑の運動場
    flat(66, -6, 92, 12, 3, 0.8);
    b.box(60, 72, 42.4, 66, -12, 0, 4);
    for (const s of [-12.2, 0.2]) b.disc(66, 60.5, s - 0.1, s + 0.1, 3.2, 30, 18);
    b.box(-118, -40, 42.4, 42.6, -17, 1, 29);
    b.box(-98, -72, 42.4, 42.7, -40, -24, 18);
    b.drum(136, -8, 42.4, 60, 1.6, 1.6, 4, 10);
    b.ball(136, 63, -8, 5.6, 4, 1, 0.8, 1, 14, 8);
    for (let i = 0; i < 20; i++) {
      const x = -144 + i * 15, z = i % 2 ? -43 : -20;
      b.drum(x, z, 42.4, 45, 0.3, 0.3, 14, 5);
      b.ball(x, 47, z, 2.5, 12, 1, 1.2, 1, 7, 4);
      b.bar([x + 7, 42.4, z], [x + 7, 48.4, z], 0.12, 7);
      b.box(x + 6.4, x + 7.6, 48.2, 49, z - 0.6, z + 0.6, 30);
    }
    for (let i = 0; i < 26; i++) {
      const x = -140 + ((i * 37) % 280), z = [-61.4, -37.4][i % 2] - 1.6, k = [13, 18, 11, 15, 28][i % 5];
      b.quad([x, 44.4 + (i % 4) * 3.2, z], [x + 1.6, 44.4 + (i % 4) * 3.2, z], [x + 1.6, 45.8 + (i % 4) * 3.2, z], [x, 45.8 + (i % 4) * 3.2, z], k);
    }
  },
});

// 基地の寸法。PT 区画の間隔、HW 水路の半幅、RC 列の中心、GY 橋げたの下の高さ、KIND 列ごとの区画の種類
Giant.BASE = { PT: 368, HW: 75, RC: 150, GY: 90, KIND: [['zcC', 'zcA', 'zcB', 'zcA', 'zcC'], ['zcA', 'zcB', 'zcC', 'zcA', 'zcC']] };
// 作戦説明で見せる線の立体。区画・塔・橋げた・町だけの簡単な形にして、水路が見えるようにする
// 形の頂点は ±327 m までしか持てないので、10 分の 1 で作り、使う側で 10 倍にする
Giant.S.zholo = (b) => {
  const { PT, HW, GY, KIND } = Giant.BASE, put = (...a) => b.box(...a.map((v) => v / 10), 1);
  for (const r of [0, 1])
    KIND[r].forEach((k, i) => {
      const s = r ? 1 : -1, x = (i - 2) * PT;
      // u 前後、v 水路の側から外への距離
      const box = (u0, u1, y0, y1, v0, v1) => put(x + u0, x + u1, y0, y1, ...[s * (HW + v0), s * (HW + v1)].sort((a, b) => a - b));
      box(-178, 178, 0, 42, 0, 150);
      for (const u of [-166, 166]) box(u - 8, u + 8, 42, 110, 0, 17);
      if (k === 'zcB') box(-36, 36, 42, 98, 104, 136);
      else if (k === 'zcA') for (const u of [-110, 0, 110]) box(u - 42, u + 42, 42, 60, 104, 142);
      else for (const u of [-120, -40, 40, 120]) box(u - 26, u + 26, 42, 58, 106, 140);
      if ([[1, 3], [2]][r].includes(i)) for (const u of [-120, -72, -24, 24, 72, 120]) box(u - 17, u + 17, 42, 66, 16, 40);
    });
  for (let j = 0; j < 4; j++) {
    const x = (j - 1.5) * PT;
    put(x - 13, x + 13, GY, GY + 16, -HW, HW);
    put(x - 17, x + 17, GY - 28, GY + 10, -22, 22);
  }
};

const BsZara = (K, Q) => {
  const { W, T, fx, rnd, clamp, wrap, mix, sm, loc, after } = K, big = Big(K), { PT, HW, RC, GY, KIND } = Giant.BASE, HL = PT * 2.5;
  // 甲板の砲塔 [列, 区画, 前後, 左右] と、レーダー
  const TUR = [[0, 0, -20, 14], [1, 0, 60, 18], [0, 2, 124, 16], [1, 3, -90, 18], [0, 4, 100, 18], [1, 4, -40, 14]];
  const RAD = [[0, 2, -104, 44], [1, 1, 102, 46]];
  let e = null, o = {}, on = {};
  const tell = (k, ...a) => on[k]?.(...a), live = () => e && e.of === K.B && K.E.includes(e);
  const up = () => (e ? e.cn.filter((q) => q.hp > 0) : []);

  // ───────── 座標
  // 海の上の点を、基地の中の [前後, 左右] に直す。at はその逆
  const local = (x, z) => {
    const c = Math.cos(e.h), s = Math.sin(e.h), a = x - e.x, b = z - e.z;
    return [a * c + b * s, b * c - a * s];
  };
  const at = (l, w) => [e.x + Math.cos(e.h) * l - Math.sin(e.h) * w, e.z + Math.sin(e.h) * l + Math.cos(e.h) * w];
  // 基地の中の点を、区画 s の中の位置に直す。2 つ目は、水路の側が負
  const into = (s, l, w) => {
    const c = Math.cos(s.ry), n = Math.sin(s.ry), a = l - s.x - s.dx, b = w - s.z - s.dz, k = s.r ? 1 : -1;
    return [(a * c + b * n) * k, (b * c - a * n) * k];
  };
  // その場所の、甲板と建物の高さ。海なら 0。mast は、橋げたの塔も数える
  function roof(l, w, mast) {
    for (const s of e.sec) {
      const [u, v] = into(s, l, w);
      if (Math.abs(u) > 181 || Math.abs(v) > 77) continue;
      if (mast && v < -57 && Math.abs(u) > 156) return 113;
      if (v < 6) return s.town && u > -152 && u < 154 ? 66 : 44;
      return v < 25 ? 44 : s.k === 'zcB' ? (Math.abs(u) < 40 ? 100 : 64) : 62;
    }
    return 0;
  }

  // ───────── 出す
  function clear() {
    if (live()) {
      K.E.splice(K.E.indexOf(e), 1);
      e.s.dispose();
      K.Y = null;
    }
    e = null;
  }
  // vm 進む速さ、goal 着くと負けになる所までの距離、ck つなぎ目の強さ、cut 壊れた状態で出すつなぎ目の数（後ろから）
  // out 1 なら、水路の外からもつなぎ目をねらえる。reach 後ろの口から、つなぎ目をねらえる所までの距離
  // town 人が住む区画 [列, 区画]、mark 町の印、aim ねらえる部位の種類、tur・rad 0 なら壊れた状態、auto 0 なら自分からは撃たない
  function spawn({ x = 2600, z = 0, h = 0, n = 'ザラタン', vm = 8, goal = 0, ck = 1, cut = 0, hid = 0, on: f, ...q } = {}) {
    clear();
    on = f || {};
    o = { town: [[0, 1], [1, 2], [0, 3]], mark: 1, aim: ['cn'], tur: 1, rad: 1, auto: 1, val: 9000, drop: 1, ...q };
    o = { gap: 7.6, two: 2, wgap: 26, fly: 4, cap: 3, inner: 10.5, open: [6.2, 3.4], rest: 1.6, reach: 260, ...o };
    const g = new T.Group(), mat = W.shipMat({ pat: 0, col: '#7b837b' }, 9), mt = W.shipMat({ pat: 0, col: '#6a7268' }, 4);
    const mesh = (k, m = mat) => {
      const q = new T.Mesh(typeof k === 'string' ? Giant.shape(k) : k, m);
      q.scale.setScalar(0.01);
      q.castShadow = q.receiveShadow = true;
      return q;
    };
    W.scene.add(g);
    const me = (e = {
      k: 'l', n, x, z, h, v: vm, vm, v0: vm, vx: 0, vz: 0, alt: 0, hp: 9e9, max: 9e9, L: PT * 5 - 8, B: RC * 2 + 160, top: 60, sc: 1, val: o.val,
      round: 1, hid, fires: [], roll: 0, dt: 0, t: 0, of: K.B, togo: goal, inn: 0, cy: 0, hits: 0, hc: 0, bumps: 0, bc: 0,
      ft: 5, wt: 16, vt: 2, tn: 0, near: 0, prof, eye, map,
    });
    e.sec = [];
    for (const r of [0, 1])
      for (let i = 0; i < 5; i++) {
        const p = new T.Group(), k = KIND[r][i], town = o.town.some((t) => t[0] === r && t[1] === i);
        p.add(mesh(k));
        if (town) p.add(mesh('ztown'));
        g.add(p);
        const s = { r, i, k, town, g: p, x: (i - 2) * PT, z: r ? RC : -RC, dx: 0, dz: 0, ry: 0, sk: 0, rx: 0, off: 0, va: 0, w: 0 };
        if (town) s.l = W.lamp(0, 60, 0, 130, [1.5, 1.2, 0.75]);
        e.sec.push(s);
      }
    const part = (n, x, y, z, hp, q) => ({
      par: e, n, hp: hp * DF().hp, max: hp * DF().hp, k: 'p', L: 40, B: 30, r: 26, val: 1200, vx: 0, vz: 0, l0: x, w0: z, ...q,
      i: { x, y, z, top: 10, yaw: 0, a: 0, ...q.i },
    });
    // 左の列は半回転しているので、前後も左右も逆になる
    const spot = ([r, i, u, v]) => [(i - 2) * PT + (r ? u : -u), (r ? 1 : -1) * (RC + v)];
    e.tur = TUR.map((t, j) => {
      const [l, w] = spot(t), p = new T.Group(), m = mesh(Q.shape('tur'), mt);
      m.scale.setScalar(0.04);
      p.add(m);
      g.add(p);
      p.visible = !!o.tur;
      return part(`第 ${j + 1} 砲塔`, l, 43, w, o.tur ? 900 : 0, { tur: 1, i: { o: p, muzzle: 54, h: 7.6, mesh: m, p: { s: 1 } }, s: e.sec[t[0] * 5 + t[1]] });
    });
    e.rad = RAD.map((t, j) => {
      const [l, w] = spot(t);
      return part(`${j ? '右' : '左'}のレーダー`, l, 60, w, o.rad ? 1100 : 0, { rad: 1, r: 30, L: 50, s: e.sec[t[0] * 5 + t[1]] });
    });
    e.cn = [0, 1, 2, 3].map((j) => {
      const l = (j - 1.5) * PT, dead = j < cut, p = new T.Group();
      const link = mesh('zlink'), core = mesh('zcore'), cs = [mesh('zcase'), mesh('zcase')], sp = [mesh('zspan'), mesh('zspan')];
      p.position.set(l, GY, 0);
      link.position.y = -GY;
      cs[1].rotation.y = Math.PI;
      sp[1].rotation.y = Math.PI;
      sp[0].position.z = HW;
      sp[1].position.z = -HW;
      p.add(link, core, ...cs, ...sp);
      g.add(p);
      const q = part(`第 ${j + 1} のつなぎ目`, l, GY - 11, 0, dead ? 0 : 3000 * ck, { cn: 1, j, r: 36, L: 46, nof: 1, sh: 1, i: { top: 0 }, g: p, link, core, cs, sp, sl: 0, th: 0, tv: 0 });
      if (dead) {
        link.visible = core.visible = cs[0].visible = cs[1].visible = false;
        q.fall = 9;
        q.th = 1.3;
      }
      return q;
    });
    e.pt = [...e.tur, ...e.rad, ...e.cn];
    // つなぎ目は、水路の中か、後ろの口の正面に来るまでねらえない。TOT だけで外から壊せないようにする
    e.tl = () => (e.dying ? [] : e.pt.filter((q) => o.aim.includes(q.cn ? 'cn' : q.tur ? 'tur' : 'rad') && (!q.cn || e.near || o.out)));
    e.s = {
      root: g, tilt: g, mat, items: [], place() {},
      dispose() {
        W.scene.remove(g);
        mat.dispose();
        mt.dispose();
        for (const q of [...me.cn, ...me.sec]) if (q.l) W.lampOff(q.l);
      },
    };
    e.vm = speed();
    e.v = e.vm;
    for (let j = 0; j < cut; j++) detach();
    K.Y = e;
    K.E.push(e);
    pose(0);
    return e;
  }

  // ───────── 当たり
  // 弾が当たる高さ。橋げたの下は、くぐれる
  function prof(l, w, y = 0) {
    if (Math.abs(w) < HW + 3) {
      const q = e.cn.find((q) => q.hp > 0 && Math.abs(l - q.i.x) < 17);
      if (q) return y > (Math.abs(w) < 23 ? GY - 28 : GY - 2) && y < GY + 20 ? GY + 20 : Math.abs(w) < HW ? null : roof(l, w) || null;
    }
    return roof(l, w) || null;
  }
  // 点が区画に入り込んだ時の、押し出す向きと深さ。つながっている隣との境目は、出口にしない
  function dig(l, w, m) {
    for (const s of e.sec) {
      const [u, v] = into(s, l, w), a = PT / 2 + m, b = HW + m;
      if (Math.abs(u) > a || Math.abs(v) > b) continue;
      const k = s.r ? 1 : -1, joined = (d) => {
        const j = s.i + (d * k > 0 ? 0 : -1);
        return j >= 0 && j < 4 && e.cn[j].hp > 0;
      };
      let best = [0, v > 0 ? 1 : -1, b - Math.abs(v)];
      for (const d of [-1, 1]) if (!joined(d) && a - d * u < best[2]) best = [d, 0, a - d * u];
      const c = Math.cos(s.ry), n = Math.sin(s.ry), x = best[0] * k, z = best[1] * k;
      return [x * c - z * n, x * n + z * c, best[2]];
    }
    return null;
  }
  // 船を壁から押し戻し、当たった側を支えに向きも戻す。入り込んだ深さを返す
  function bump(a) {
    const [pl, pw] = local(a.x, a.z), L = a.L * (a.sc || 1);
    if (Math.abs(pl) > HL + L || Math.abs(pw) > RC + HW + L) return 0;
    let hit = 0;
    for (const u of [0.46, 0.23, 0, -0.23, -0.46]) {
      const c = Math.cos(a.h), s = Math.sin(a.h), [l, w] = local(a.x + c * L * u, a.z + s * L * u), q = dig(l, w, a.B * 0.5 * (a.sc || 1) * (1 - Math.abs(u) * 0.8));
      if (!q) continue;
      const C = Math.cos(e.h), S = Math.sin(e.h), x = q[0] * C - q[1] * S, z = q[0] * S + q[1] * C, k = Math.min(q[2], 8) * 0.5;
      a.x += x * k;
      a.z += z * k;
      a.h += clamp((z * c - x * s) * u * q[2] * 0.03, -0.02, 0.02);
      hit = Math.max(hit, q[2]);
    }
    return hit;
  }
  function walls(dt) {
    const P = K.P, d = bump(P);
    if (d > 0) {
      P.v *= Math.exp(-dt * 0.9);
      // 壁から離れる向きの、横の動きを残す
      if (d > 0.35 && e.t > e.bc && Math.abs(P.v) > 3 && !K.B.over && !K.B.cine) {
        e.bc = e.t + 1.8;
        W.shake = Math.max(W.shake, 0.9);
        Snd.play('hit', 0.6);
        UI.alert('壁に接触');
        const [l, w] = local(P.x, P.z), q = at(l + 0.3 * P.L * Math.sign(P.v), Math.abs(w) < HW ? Math.sign(w) * HW : w);
        for (let i = 0; i < 4; i++) fx.spark(q[0], 5 + i * 3, q[1]);
        tell('wall', ++e.bumps);
        K.wound(P.max * 0.008, q[0], 5, q[1], `${e.n}の壁に押しつぶされた`);
      }
    }
    for (const a of [K.A, ...K.F, ...Mob.S]) if (a && !a.dead && a.s.root.visible) bump(a);
    for (const a of K.E) if (a !== e && !a.dead && 'sml'.includes(a.k)) bump(a);
  }
  // 自分の撃った弾が、人の住む町に入る所を先に見つける
  function towns(dt) {
    e.hc -= dt;
    const L = e.sec.filter((s) => s.town);
    if (!L.length || !K.sh.length) return;
    K.sh = K.sh.filter((s) => {
      if (!s.own || s.ally || s.big || s.y > 170) return true;
      const [l0, w0] = local(s.x, s.z);
      if (!L.some((q) => Math.abs(l0 - q.x - q.dx) < 260 && Math.abs(w0 - q.z - q.dz) < 160)) return true;
      const n = Math.max(1, Math.ceil((s.v * dt) / 9));
      for (let i = 0; i <= n; i++) {
        const u = (s.t + (dt * i) / n) / s.T, x = mix(s.sx, s.ex, u), z = mix(s.sz, s.ez, u), y = mix(s.sy, s.ey, u) + 4 * s.H * u * (1 - u);
        if (y < 40 || y > 68) continue;
        const [l, w] = local(x, z), q = L.find((q) => {
          const [a, b] = into(q, l, w);
          return a > -153 && a < 155 && b > -68 && b < 7;
        });
        if (!q) continue;
        fx.boom(x, y, z, 0.9);
        Snd.at('hit', x, z);
        if (e.hc <= 0) {
          // 1 回の斉射は、何発当たっても 1 回と数える
          e.hc = 1.2;
          UI.mark('住む区画に命中', 1);
          tell('town', ++e.hits, q);
        }
        return false;
      }
      return true;
    });
  }
  // 誘導弾：味方の弾は基地の上を越えてつなぎ目に当たる。海面を来る敵の弾は、基地に当たって止まる
  function missiles(dt) {
    for (const m of K.ms) {
      if (m.dead) continue;
      const [l, w] = local(m.x, m.z);
      if (Math.abs(l) > HL + 220 || Math.abs(w) > RC + HW + 220) continue;
      if (m.own) {
        if (m.bal || (Math.abs(w) < HW - 12 && Math.abs(l) < HL)) continue;
        const h = Math.max(roof(l, w), roof(l + (l < 0 ? 70 : -70), w), roof(l, w - Math.sign(w) * 70));
        if (h && m.y < h + 14) {
          m.y += Math.min(h + 14 - m.y, 190 * dt);
          m.dy = Math.max(m.dy, 0.12);
        }
      } else if (m.sk && !m.lost && m.y < 40 && Math.abs(w) > HW + 4 && roof(l, w)) {
        m.dead = 1;
        fx.boom(m.x, m.y, m.z, 1.5);
        Snd.at('boom', m.x, m.z, 1);
      }
    }
    K.ms = K.ms.filter((m) => !m.dead);
  }

  // ───────── つなぎ目
  // 前にある物のうち近い 2 つを、代わる代わる開く。水路の外からは、開いていても装甲に当たる
  function vents(dt) {
    const B = K.B, l = up(), [pl] = local(K.P.x, K.P.z);
    // TOT は、弾着に合わせて開く
    if (!B.ST) e.oq = 0;
    else if (!e.oq && B.ST.tg.par === e && B.ST.tg.cn) {
      const g = B.ST.tg, q = e;
      e.oq = 1;
      after(Math.max(0.1, B.ST.tot - B.t - 1.2), () => e === q && open(g, 4, 1));
    }
    if (!l.length || (e.vt -= dt) > 0) return;
    const far = (q) => (q.i.x > pl - 60 ? q.i.x - pl : 2000 + pl - q.i.x), s = l.sort((a, b) => far(a) - far(b));
    const i = s.length > 1 ? e.tn++ % 2 : 0;
    open(s[i], o.open[i]);
    e.vt = o.open[i] + o.rest;
  }
  function open(q, sec, any) {
    q = typeof q === 'object' ? q : e && e.cn[q];
    if (!q || !(q.hp > 0)) return false;
    if (!(q.open > 0)) tell('open', q, !!e.near);
    q.open = Math.max(q.open || 0, sec ?? o.open[0]);
    q.any = any ? e.t + (sec || 4) : q.any || 0;
    return true;
  }
  function joint(q, dt) {
    const h = q.g, P = K.P, c = e.sec[5 + q.j], f = e.sec[q.j + 1];
    if (q.hp > 0) {
      const w = q.open > 0;
      // 水路の外では、覆いの陰になる
      q.sh = !(w && (e.near || q.any > e.t));
      q.sl += ((w ? 1 : 0) - q.sl) * Math.min(1, dt * 3.6);
      q.cs[0].position.z = q.sl * 12;
      q.cs[1].position.z = -q.sl * 12;
      h.position.y = GY + Math.sin(e.t * 0.5 + q.j * 0.9 + 0.45) * 0.8;
      if (w) {
        for (const s of [-1, 1])
          if (Math.random() < dt * 26) {
            const p = loc(e, q.i.x + rnd(-12, 12), 0, s * (10 + q.sl * 14));
            fx.puff(p[0], GY - rnd(4, 24), p[2], W.C.white, 8, 3.4, rnd(-14, -4));
            fx.spray(p[0], GY - 20, p[2], rnd(-6, 6), rnd(-9, 2), rnd(-6, 6), 2.2);
          }
        q.l ||= W.lamp(0, 0, 0, 170, [2.4, 0.6, 0.18]);
        const p = loc(e, q.i.x - 16, GY - 26, 0);
        Object.assign(q.l, { x: p[0], y: p[1], z: p[2], k: Math.min(1, q.open) });
      }
    } else if (q.fall != null) {
      // 真ん中が折れて、塔の付け根から垂れ下がる
      q.fall += dt;
      q.tv += (1.05 * Math.cos(q.th) - q.tv * 0.25) * dt;
      q.th = Math.min(1.34, q.th + q.tv * dt);
      if (q.th >= 1.34) q.tv *= -0.28;
      if (q.fall < 14 && Math.random() < dt * 14) {
        const s = Math.random() < 0.5 ? 1 : -1, d = rnd(30, 72), p = loc(e, q.i.x + rnd(-9, 9), 0, s * (HW - Math.cos(q.th) * d));
        fx.burn(p[0], GY - Math.sin(q.th) * d, p[2], 1.4);
      }
      q.sp[0].rotation.x = -q.th;
      q.sp[1].rotation.x = q.th;
      q.sp[0].position.set(c.dx, 0, c.dz + HW);
      q.sp[1].position.set(f.dx, 0, f.dz - HW);
    }
    if (q.l && !(q.hp > 0 && q.open > 0)) {
      W.lampOff(q.l);
      q.l = null;
    }
  }
  // 残りの本数で、進む速さが落ちる
  const speed = () => e.v0 * [0, 0.56, 0.73, 0.88, 1][up().length];
  // 前の端とつながっていない区画は、押す力がなくなって遅れる。前後とも切れた区画は、左右にも離れる
  function detach() {
    for (const s of e.sec) {
      if (!s.off && e.cn.slice(s.i).some((q) => q.hp <= 0)) {
        s.off = 1;
        s.va = e.v;
      }
      const a = s.i === 0 || e.cn[s.i - 1].hp <= 0, b = s.i === 4 || e.cn[s.i].hp <= 0;
      if (a && b && !s.w) {
        s.w = (s.r ? 1 : -1) * (34 + ((s.i * 17 + s.r * 11) % 26));
        s.wy = (s.r ? 1 : -1) * (0.03 + ((s.i * 7 + s.r * 5) % 9) * 0.011) * (s.i % 2 ? 1 : -1);
        s.wx = 0.012 + ((s.i * 5 + s.r * 3) % 7) * 0.004;
        s.wk = 2.5 + ((s.i * 11 + s.r * 7) % 9) * 0.6;
      }
    }
  }
  function broke(q) {
    const B = K.B;
    q.hp = 0;
    B.score += q.val;
    UI.pop(q.val);
    UI.mark(`${q.n} 破壊`, 1);
    B.sl = 1;
    W.lamp(q.x, q.y + 30, q.z, 430, [2.8, 1.5, 0.65], 1.2);
    fx.boom(q.x, q.y, q.z, 6);
    fx.boom(q.x, q.y + 18, q.z, 4);
    Snd.at('blast', q.x, q.z, 1.2);
    W.shake = Math.max(W.shake, 1);
    B.log.push({ t: B.t, x: q.x, z: q.z, n: q.n });
    if (q.tur) q.i.o.visible = false;
    if (q.cn) snap(q);
    tell('broke', q, q.cn ? up().length : e.pt.filter((p) => !p.cn && p.hp > 0).length);
    if (!q.cn) return;
    const n = up().length;
    if (n === 2) tell('half', e);
    if (!n) stop();
  }
  function snap(q) {
    const [x, z] = at(q.i.x, 0), me = e;
    q.link.visible = q.core.visible = q.cs[0].visible = q.cs[1].visible = false;
    q.fall = 0;
    q.tv = 0.1;
    fx.shards(x, GY, z, 18, 40, 130);
    for (let i = 0; i < 8; i++)
      after(0.1 + i * 0.16, () => {
        if (e !== me) return;
        const p = at(q.i.x + rnd(-14, 14), (i % 2 ? 1 : -1) * rnd(8, 190));
        fx.boom(p[0], rnd(34, GY), p[1], rnd(1.4, 2.6));
      });
    e.vm = speed();
    detach();
    if (!o.drop || !up().length) return;
    // 折れた桁の破片が、水路に落ちてくる
    const t = 3.6 * DF().rt, d = at(q.i.x + rnd(-20, 20), rnd(-14, 14));
    after(0, () => {
      if (e !== me || K.B.over) return;
      K.shell({ sx: x, sy: GY, sz: z, ex: d[0], ey: 0, ez: d[1], T: t, H: 5, v: 60, dmg: 1, big: 1, dm: 0.34, ck: 0.7, cal: 400, w: 4 });
      K.rings.push({ x: d[0], z: d[1], r: 44, t: 0, T: t });
    });
  }
  function stop() {
    const B = K.B;
    e.dying = 1;
    e.dt = 0;
    e.vm = 0;
    B.ST = null;
    B.score += e.val;
    B.kills++;
    after(0, () => {
      K.sh = [];
      K.rings = [];
      K.ms = K.ms.filter((m) => m.own);
    });
    tell('dead', e);
  }

  // ───────── 攻撃
  // 砲塔 n 基が撃つ。水路の中へは、近くの 1 基だけが、少ない弾で撃ち下ろす
  function fire(n = 1) {
    if (!live() || e.dying) return 0;
    const P = K.P, me = e, inn = e.inn, l = e.tur.filter((q) => q.hp > 0 && q.on && Math.hypot(q.x - P.x, q.z - P.z) < (inn ? 640 : 3200));
    if (!l.length) return 0;
    for (let i = 0; i < (inn ? 1 : n); i++) {
      const q = l[(e.vn = (e.vn || 0) + 1) % l.length], T0 = clamp(Math.hypot(P.x - q.x, P.z - q.z) / 520, 4.3, 8), k = rnd(0.5, 1), s = inn ? 16 : 40;
      const f = inn ? { n: 2, r: 46, dm: 0.4, ck: 0.5, fk: 0.45 } : { n: 3, r: 66, dm: 0.62, ck: 0.9, fk: 0.8 };
      after(i * 0.9, () => {
        if (e !== me || !live() || e.dying || K.B.over || !(q.hp > 0)) return;
        big.salvo(q, P.x + P.vx * T0 * k + rnd(-s, s), P.z + P.vz * T0 * k + rnd(-s, s), { T: T0, gap: 7, open: 0, ...f });
      });
    }
    return 1;
  }
  // 滑走路から無人機を出す
  function wing(n = 4) {
    if (!live() || e.dying) return;
    const me = e, r = (e.wr = -(e.wr || -1));
    tell('wing', n);
    for (let i = 0; i < n; i++)
      after(i * 0.6, () => {
        if (e !== me || !live() || e.dying || K.B.over) return;
        const p = at(HL * 0.72 + rnd(-14, 14), r * (RC - 34 + rnd(-9, 9)));
        K.uav(p[0], p[1], 56, K.P, { ga: 86 }).h = e.h;
        Snd.at('msl', p[0], p[1], 0.7);
      });
  }
  function attack(dt) {
    e.ft -= dt;
    if (e.ft < 0) e.ft = fire(e.rad.some((q) => q.hp > 0) ? o.two : 1) ? (e.inn ? o.inner : o.gap) : 1.2;
    e.wt -= dt;
    if (e.wt < 0 && o.fly) {
      e.wt = o.wgap;
      if (Q.planes() < o.cap) wing(o.fly);
    }
  }

  // ───────── 毎コマ
  function pose(dt) {
    const g = e.s.root;
    g.position.set(e.x, 0, e.z);
    g.rotation.y = -e.h;
    for (const s of e.sec) {
      if (s.off) {
        s.va *= Math.exp(-dt * 0.07);
        s.dx += (s.va - e.v) * dt;
      }
      if (s.w) {
        s.dz += (s.w - s.dz) * dt * 0.05;
        // 先に離れてから回す。角が水路に出ないように
        const u = clamp((Math.abs(s.dz) - 8) / 26, 0, 1);
        s.ry += (s.wy * u - s.ry) * dt * 0.12;
        s.rx += (s.wx * u - s.rx) * dt * 0.1;
        s.sk += (s.wk * u - s.sk) * dt * 0.1;
        if (Math.random() < dt * 7) {
          const p = at(s.x + s.dx + rnd(-150, 150), s.z + s.dz + (Math.random() < 0.5 ? -80 : 80));
          fx.puff(p[0], 5, p[1], W.C.white, 18, 5, rnd(5, 14));
        }
      }
      const b = Math.sin(e.t * 0.5 + s.i * 0.9) * 0.9;
      s.g.position.set(s.x + s.dx, b - s.sk, s.z + s.dz);
      s.g.rotation.set(s.rx * (s.r ? -1 : 1), (s.r ? 0 : Math.PI) - s.ry, Math.sin(e.t * 0.5 + s.i * 0.9 + 1) * 0.0045 * (s.r ? 1 : -1), 'YXZ');
      if (s.l) {
        const p = at(s.x + s.dx, s.z + s.dz + (s.r ? -34 : 34));
        Object.assign(s.l, { x: p[0], z: p[1] });
      }
    }
    // 部位は、載っている区画と一緒に動く。橋げたは、つながっている間は後ろの区画に付く
    for (const q of e.pt) {
      const s = q.s || (q.hp > 0 ? e.sec[q.j] : null), v = s && s.off ? s.va : e.v;
      q.i.x = q.l0 + (s ? s.dx : 0);
      q.i.z = q.w0 + (q.s ? s.dz : 0);
      [q.x, q.y, q.z] = loc(e, q.i.x, q.i.y + q.i.top * 0.4, q.i.z);
      q.vx = Math.cos(e.h) * v;
      q.vz = Math.sin(e.h) * v;
      if (q.tur) q.i.o.position.set(q.i.x, 43 - s.sk, q.i.z);
      if (!q.cn) continue;
      q.g.position.x = q.i.x;
      joint(q, dt);
    }
  }
  function guns(dt) {
    const P = K.P;
    for (const q of e.tur) {
      if (!(q.hp > 0)) continue;
      const w = wrap(Math.atan2(P.z - q.z, P.x - q.x) - e.h - q.i.a);
      q.i.a = wrap(q.i.a + clamp(w, -0.3 * dt, 0.3 * dt));
      q.i.o.rotation.y = -q.i.a;
      q.on = Math.abs(w) < 0.12;
      if (q.kick) {
        q.kick = Math.max(0, q.kick - dt * 0.7);
        q.i.mesh.position.x = -7 * q.kick * q.kick;
      }
    }
    for (const q of [...e.tur, ...e.rad]) if (q.hp <= 0 && q.max > 0 && Math.random() < dt * 10) fx.burn(q.x + rnd(-10, 10), q.y, q.z + rnd(-10, 10), 2.4);
  }
  // 自艦が水路のどこにいるか
  function where() {
    const P = K.P, [l, w] = local(P.x, P.z), inn = Math.abs(w) < HW && Math.abs(l) < HL + P.L * 0.2;
    // 後ろの口の正面からも、つなぎ目が見える
    e.near = inn || (Math.abs(w) < HW + 20 && l < 0 && l > -HL - o.reach) || (e.sec.some((s) => s.off) && Math.abs(w) < HW + 60);
    if (e.dying) e.inn = inn ? 1 : 0;
    else if (inn !== !!e.inn && Math.abs(l) < HL - 20) {
      e.inn = inn ? 1 : 0;
      if (inn) e.ft = Math.max(e.ft, 5);
      tell(inn ? 'enter' : 'exit', e);
    } else if (!inn && e.inn) {
      e.inn = 0;
      tell('exit', e);
    }
    e.pl = l;
    e.pw = w;
  }
  function step(dt) {
    if (!e || e.of !== K.B || e.gone) return;
    const B = K.B;
    e.t += dt;
    e.v += (e.vm - e.v) * dt * (e.dying ? 0.22 : 0.1);
    e.vx = Math.cos(e.h) * e.v;
    e.vz = Math.sin(e.h) * e.v;
    e.x += e.vx * dt;
    e.z += e.vz * dt;
    pose(dt);
    guns(dt);
    where();
    walls(dt);
    missiles(dt);
    foam(dt);
    if (e.dying) {
      e.dt += dt;
      if (e.dt > 14 && !e.stl) {
        e.stl = 1;
        tell('still', e);
      }
      return;
    }
    towns(dt);
    if (B.over || B.cine || e.hid) return;
    if (e.togo > 0 && (e.togo -= e.v * dt) <= 0) tell('arrive', e);
    vents(dt);
    if (o.auto) attack(dt);
  }
  // 艦首の波と、水路の壁ぎわの泡
  function foam(dt) {
    if (Math.random() < dt * 20) {
      const p = at(HL, (Math.random() < 0.5 ? -1 : 1) * rnd(HW + 8, HW + 140));
      fx.spray(p[0], 2, p[1], e.vx * 1.4 + rnd(-6, 6), rnd(3, 10), e.vz * 1.4 + rnd(-6, 6), 3);
    }
    if (e.pl == null || Math.abs(e.pl) > HL + 500 || e.v < 1) return;
    for (let i = 0; i < 2; i++)
      if (Math.random() < dt * 24) {
        const p = at(clamp(e.pl + rnd(-260, 420), -HL, HL), (Math.random() < 0.5 ? -1 : 1) * (HW - 2));
        fx.wash(p[0], p[1]);
      }
  }

  // ───────── 見え方
  // カメラが壁や建物に入らないように直す。寄って撃つ時は水路の中に収め、離れて見る時は壁の上まで上げる
  function eye(q, l, dt) {
    const P = K.P, z = sm(0, 1, K.cam.z), [pl, pw] = local(P.x, P.z);
    if (Math.abs(pl) > HL + 700 || Math.abs(pw) > RC + HW + 700) {
      e.cy = 0;
      return;
    }
    let [cl, cw] = local(q.x, q.z);
    const x0 = q.x, z0 = q.z, c = Math.cos(K.cam.yaw), s = Math.sin(K.cam.yaw);
    if (z > 0 && Math.abs(pw) < HW && Math.abs(cw) > HW - 9 && Math.abs(cl) < HL + 20) cw = mix(cw, clamp(cw, 9 - HW, HW - 9), z);
    let r = 0;
    for (let i = 0; i < 13; i++) {
      const u = i * 0.072, h = roof(mix(cl, pl, u), mix(cw, pw, u), 1);
      if (h) r = Math.max(r, (h + 6 - 24 * u) / (1 - u) - q.y);
    }
    // 橋げたの錠が、カメラの前や自艦との間をふさぐ時は、下げてくぐる
    let low = 0;
    if (Math.abs(cw) < HW)
      for (const k of e.cn) {
        if (!(k.hp > 0)) continue;
        const u = (k.i.x - cl) / (pl - cl || 1), d = Math.abs(k.i.x - cl);
        const top = Math.min(52 + Math.max(0, d - 60) * 0.8, u > 0 && u < 0.9 ? (58 - 22 * u) / (1 - u) : 999);
        low = Math.max(low, q.y - top);
      }
    const want = low > 0 ? -low : clamp(r, 0, 105);
    e.cy += (want - e.cy) * (1 - Math.exp(-dt * (want ? 6 : 2.4)));
    let y = q.y + e.cy;
    const h0 = roof(cl, cw, 1);
    if (h0) y = Math.max(y, h0 + 5);
    [q.x, q.z] = at(cl, cw);
    q.y = y;
    // 位置をずらした分だけ、ねらう点へ向き直す
    const g = K.B.lock, D = g ? Math.max(260, Math.hypot(Battle.TX(g) - P.x, Battle.TZ(g) - P.z)) : 1200, ax = P.x + c * D, az = P.z + s * D, d = Math.hypot(ax - q.x, az - q.z) || 1;
    const m = clamp(Math.hypot(q.x - x0, q.z - z0) / 6, 0, 1);
    l.x = mix(l.x, q.x + ((ax - q.x) * 400) / d, m);
    l.z = mix(l.z, q.z + ((az - q.z) * 400) / d, m);
  }
  // レーダー：区画を 1 つずつ描く。町は薄い黄、開いたつなぎ目は白
  function map(g, red) {
    for (const s of e.sec) {
      g.save();
      g.translate(s.x + s.dx, s.z + s.dz);
      g.rotate(s.ry);
      g.fillStyle = s.town ? '#ffd9a0' : red;
      g.globalAlpha = e.dying ? 0.5 : 0.8;
      g.fillRect(-176, -HW, 352, HW * 2);
      g.restore();
    }
    for (const q of up()) {
      g.globalAlpha = q.open > 0 ? 1 : 0.55;
      g.fillStyle = q.open > 0 ? '#fff' : red;
      g.fillRect(q.i.x - 24, -HW, 48, HW * 2);
    }
    g.globalAlpha = 1;
  }
  function marks() {
    if (!live() || e.hid || e.dying || K.B.cine) return [];
    const r = up().filter((q) => q.open > 0 && q !== K.B.lock && !q.sh).map((q) => ({ x: q.x, z: q.z, y: GY - 10, n: '開いた', br: 1 }));
    if (o.mark)
      for (const s of e.sec)
        if (s.town) {
          const [x, z] = at(s.x + s.dx, s.z + s.dz + (s.r ? -34 : 34));
          if (Math.hypot(x - K.P.x, z - K.P.z) < 1500) r.push({ x, z, y: 72, n: '住む区画', c: '#ffd9a0' });
        }
    if (!e.inn && o.gate !== 0 && up().length) {
      const [x, z] = at(rear(), 0);
      r.push({ x, z, y: 12, n: '水路の入口', c: '#7fd0ff', br: 1 });
    }
    return r;
  }
  // いちばん後ろの区画の端。つなぎ目が外れた区画は、遅れて後ろへ離れていく
  const rear = () => Math.min(...e.sec.map((s) => s.x + s.dx)) - PT / 2;
  // 自動の操艦：後ろの口の前へ回り、水路に入ったら、開くつなぎ目の手前で速さを合わせる
  // 水路の中では h（向き）も渡す。弾の円をよけて壁へ舵を切らないように
  function ap() {
    if (!live() || e.dying) return null;
    const P = K.P, R = rear(), [l, w] = local(P.x, P.z), to = (a, b, thr, inn) => {
      const p = at(a, b);
      return [...p, inn ? { thr, in: 1, h: Math.atan2(p[1] - P.z, p[0] - P.x) } : { thr }];
    };
    if (l > R - 120 && Math.abs(w) < HW) {
      const q = up().filter((q) => q.i.x > l - 40).sort((a, b) => a.i.x - b.i.x)[0], d = q ? q.i.x - l : 0;
      const v = e.v + clamp((d - 330) * 0.06, -9, 16);
      return to(l + 300, 0, clamp(v / (P.c.kn * K.KN), 0, 1), 1);
    }
    if (l < R - 60 && Math.abs(w) < 60 + (R - l) * 0.12) return to(l + 340, 0, 1, 1);
    // 基地の横や前にいる時は、外側を回って後ろへ出る
    if (l > R - 160 && Math.abs(w) < RC + HW + 160) return to(l - 400, (w < 0 ? -1 : 1) * (RC + HW + 260), 1);
    return to(R - 420, clamp(w, -40, 40), 1);
  }

  const CINE = {
    // 後ろの口から水路の奥を見て、上から 2 列の全体を見る
    zarIn(u) {
      if (!e) return;
      if (u < 0.55) {
        const w = u / 0.55, p = at(-HL - 330 + w * 200, -34 + w * 20), q = at(200, 0);
        K.cq.set(p[0], 16 + w * 10, p[1]);
        K.cl.set(q[0], 62, q[1]);
      } else {
        const w = (u - 0.55) / 0.45, D = VW() < VH() ? 1.45 : 1, p = at((-HL - 420 + w * 120) * D, (640 - w * 90) * D), q = at(-160, 0);
        K.cq.set(p[0], (430 - w * 50) * D, p[1]);
        K.cl.set(q[0], 0, q[1]);
      }
    },
    // ばらばらになった区画を、上から回りながら見る
    zarEnd(u, C) {
      if (!e) return;
      // 手前の区画ほど大きく写るので、見る点を手前へずらして全体を収める
      const v = VW() < VH(), l = e.sec.map((s) => s.x + s.dx), l0 = Math.min(...l), l1 = Math.max(...l), L = l1 - l0 + PT;
      const a = e.h + 2.5 + C.t * 0.016, D = L * (v ? 1.02 : 0.7), [x, z] = at((l0 + l1) / 2 - L * (v ? 0.15 : 0.11), 0);
      K.cq.set(x + Math.cos(a) * D, L * 0.32 + C.t * 3, z + Math.sin(a) * D);
      K.cl.set(x, 0, z);
    },
  };
  const tag = (t) => t.par === e && t.cn && (t.open > 0 ? (t.sh ? '水路の中からねらう' : '覆いが外れた') : false);
  return {
    spawn, step, broke, marks, tag, CINE, clear, open, fire, wing, ap, at, local,
    // 作戦の表に ...Z.tab で広げる
    tab: { broke, marks, tag, CINE, ap, tick: step, stp: 1, sal: 6, mcd: 6, weak: 2, sy: 0.42 },
    // 途中で数字を変える。渡す物は spawn と同じ
    set(p) {
      Object.assign(o, p);
      if (!e || p.vm == null) return;
      e.v0 = p.vm;
      e.vm = speed();
    },
    // 残りのつなぎ目を ■□ で並べた文字
    bar: () => (e ? e.cn.map((q) => (q.hp > 0 ? '■' : '□')).join('') : ''),
    get e() {
      return live() ? e : null;
    },
    get left() {
      return up().length;
    },
    // 町に当てた回数
    get hits() {
      return e ? e.hits : 0;
    },
    get togo() {
      return e ? Math.max(0, e.togo) : 0;
    },
    get inside() {
      return !!(e && e.inn);
    },
  };
};
