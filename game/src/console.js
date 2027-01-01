// 戦闘指揮所のコンソールを、席に着いた人の目で見る場面。協同攻撃の見せ場の 1 枚目（coop.js の brief）で使う。
// モニターには film.js の計算の画面（sensor.js の管面の絵）を映し、手前の操作盤で、球を回す → キーを押す → 発射ボタンの覆いを開ける → 押す、までを手が動く。
// 形も表示も架空の物。実在の装置の写しではない。
const Con = (() => {
  const T = THREE, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k, TH = .31; // 操作盤の傾き
  let S = null, key = '', snd = 0; // snd：鳴らし終えた音の番号。形を作り直しても鳴り直さない
  const lam = (c, o) => new T.MeshLambertMaterial({ color: c, ...o }), bas = (c, o) => new T.MeshBasicMaterial({ color: c, ...o });
  const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
  const cap = (r, l, m) => new T.Mesh(new T.CapsuleGeometry(r, l, 3, 10), m);
  // a から b へ伸びる指の節
  const seg = (g, m, r, a, b) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), o = cap(r, A.distanceTo(B), m); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); g.add(o); return o; };
  const tex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.anisotropy = 4; return t; };
  const FONT = '"L","B612 Mono",ui-monospace,monospace';

  // 操作盤の印刷：区画の線、ねじ、刻印。1 m を 1000 画素で描く（幅 1.4 m、奥行き 0.4 m）
  function panel(L) {
    return tex(1400, 400, (g, w, h) => {
      g.fillStyle = '#20262a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},${Math.random() * .035})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1); }
      const X = u => (u + .7) * 1000, Y = v => v * 1000, fr = (u, v, a, b, t) => { g.strokeStyle = 'rgba(150,168,172,.5)'; g.lineWidth = 1.5; g.strokeRect(X(u), Y(v), a * 1000, b * 1000); if (t) { g.fillStyle = '#20262a'; const m = g.measureText(t).width; g.fillRect(X(u) + 8, Y(v) - 7, m + 10, 14); g.fillStyle = 'rgba(205,216,214,.86)'; g.fillText(t, X(u) + 13, Y(v) + 4); } };
      g.font = `600 11px ${FONT}`; g.textBaseline = 'alphabetic';
      for (const [u, v] of [[-.69, .01], [.69, .01], [-.69, .39], [.69, .39], [0, .01], [0, .39]]) { g.fillStyle = '#0b0d0e'; g.beginPath(); g.arc(X(u), Y(v), 4, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.stroke(); }
      fr(L.fk - .012, .018, L.fn * .024, .034, 'MODE'); fr(L.kx - .062, .082, .124, .124, 'TRK / ID'); fr(L.tx - .055, .145, .11, .112, 'BALL TAB'); fr(L.hx - .016, .1, .032, .034, 'HOOK');
      // 発射の区画：黄と黒の斜めの縞で囲む
      const a = L.fx - .052, b = L.fv - .05, ww = .104, hh = .112; g.save(); g.beginPath(); g.rect(X(a), Y(b), ww * 1000, hh * 1000); g.rect(X(a) + 9, Y(b) + 9, ww * 1000 - 18, hh * 1000 - 18); g.clip('evenodd'); g.fillStyle = '#b89a1e'; g.fillRect(X(a), Y(b), ww * 1000, hh * 1000); g.strokeStyle = '#16181a'; g.lineWidth = 7; for (let i = -140; i < 260; i += 18) { g.beginPath(); g.moveTo(X(a) + i, Y(b)); g.lineTo(X(a) + i + 112, Y(b) + 112); g.stroke(); } g.restore();
      g.fillStyle = 'rgba(225,232,228,.9)'; g.font = `700 12px ${FONT}`; g.fillText('SALVO  FIRE', X(a) + 6, Y(b) - 6); g.font = `600 10px ${FONT}`; g.fillText('発射', X(a) + 6, Y(b) + hh * 1000 + 14);
      fr(L.ax - .03, L.fv - .05, .06, .112, 'ARM'); g.fillStyle = 'rgba(205,216,214,.7)'; g.font = `600 9px ${FONT}`; g.fillText('SAFE', X(L.ax) - 24, Y(L.fv) + 30); g.fillText('ARMED', X(L.ax) + 2, Y(L.fv) - 24);
      fr(L.ax + .05, L.fv - .05, .2, .112, 'ILLUM / AUDIO'); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, h - 26, w, 26);
    });
  }
  // 脇の表示装置：航跡の表と、兵装の状態。動かない絵を 1 回だけ描く
  function side(kind) {
    return tex(256, 320, (g, w, h) => {
      g.fillStyle = '#030807'; g.fillRect(0, 0, w, h); g.font = `500 11px ${FONT}`; const c1 = 'rgba(120,214,190,.9)', c2 = 'rgba(120,214,190,.45)', c3 = 'rgba(226,176,92,.9)';
      g.fillStyle = c2; g.fillText(kind ? 'WPN STATUS' : 'TRACK SUMMARY', 10, 18); g.fillRect(10, 24, w - 20, 1);
      for (let i = 0; i < 15; i++) { const y = 42 + i * 18; if (kind) { g.fillStyle = i % 5 === 3 ? c3 : c1; g.fillText(['VLS FWD', 'VLS AFT', 'SSM 1', 'SSM 2', 'GUN', 'CIWS 1', 'CIWS 2', 'TT PORT', 'TT STBD', 'DECOY', 'ILLUM 1', 'ILLUM 2', 'SONAR', 'DATA LINK', 'IFF'][i], 10, y); g.fillStyle = i % 5 === 3 ? c3 : c2; g.fillText(i % 5 === 3 ? 'STBY' : 'RDY', 150, y); g.fillRect(200, y - 9, 40 * (1 - (i * 37 % 7) / 14), 8); } else { g.fillStyle = i < 3 ? c3 : c1; g.fillText(String(4100 + i * 7 + (i * i) % 5), 10, y); g.fillStyle = c2; g.fillText(['SURF', 'AIR', 'SUB'][i * 5 % 3], 64, y); g.fillText(String((i * 47 + 13) % 360).padStart(3, '0'), 118, y); g.fillText(((i * 13 % 40) + 4.5).toFixed(1), 166, y); g.fillText(i < 3 ? 'HOS' : 'UNK', 214, y); } }
    });
  }

  // a＝画面の横÷縦。縦画面では、モニターを縦長にし、操作盤の物を中央へ寄せる
  function build(a) {
    const nar = a < 1, Hm = nar ? .46 : clamp2(.62 / a, .26, .34), Wm = Hm * a, ux = nar ? Math.min(1, Wm / .3) : 1, y0 = -Hm / 2 - .055;
    const L = { tx: -.105 * ux - (nar ? 0 : .04), hx: -.03 * ux, fx: .1 * ux + (nar ? 0 : .05), fv: .205, ax: .1 * ux + (nar ? .085 : .16), kx: nar ? -.23 : -.36, fk: nar ? -.11 : -.23, fn: nar ? 9 : 19 };
    const sc = new T.Scene(), cam = new T.PerspectiveCamera(nar ? 66 : 58, a, .02, 8); sc.background = new T.Color(0x010203);
    sc.add(new T.AmbientLight(0x263a52, .6)); const over = new T.DirectionalLight(0x2a49a0, .42); over.position.set(.3, 1.4, .5); sc.add(over);
    const glow = new T.PointLight(0x9fe0d2, .95, 1.5, 2); glow.position.set(0, -.02, .2); sc.add(glow); const red = new T.PointLight(0xff3a22, 0, .6, 2); sc.add(red);
    const M = { body: lam(0x1a1f22), trim: lam(0x2d3438), dark: lam(0x0c0e10), key: lam(0x30373b), glove: lam(0x6f7565), cuff: lam(0x5c6154), slv: lam(0x18233a), ball: lam(0x3c4346, { emissive: 0x06100e }), redb: new T.MeshLambertMaterial({ color: 0x8e1c14, emissive: 0x250302 }), guard: new T.MeshLambertMaterial({ color: 0xb02a1c, transparent: true, opacity: .42, emissive: 0x200402, side: T.DoubleSide }) };
    // 正面：モニターと枠、脇の表示装置、上の表示灯
    const face = new T.Group(); face.rotation.x = -.14; sc.add(face); const scr = new T.Mesh(new T.PlaneGeometry(Wm, Hm), bas(0xffffff)); face.add(scr);
    const bz = .028; face.add(box(Wm + bz * 2, bz, .05, M.trim, 0, Hm / 2 + bz / 2, .012), box(Wm + bz * 2, bz, .05, M.trim, 0, -Hm / 2 - bz / 2, .012), box(bz, Hm, .05, M.trim, -Wm / 2 - bz / 2, 0, .012), box(bz, Hm, .05, M.trim, Wm / 2 + bz / 2, 0, .012), box(3, 2, .02, M.body, 0, 0, -.03));
    const sw = nar ? .13 : .2, sh = sw * 1.25, sd = []; for (const s of [-1, 1]) { const g = new T.Group(); g.position.set(s * (Wm / 2 + bz + .03 + sw / 2), nar ? .05 : 0, .03); g.rotation.y = -s * .32; const m = new T.Mesh(new T.PlaneGeometry(sw, sh), bas(0x9aa8a4, { map: side(s > 0) })); g.add(m, box(sw + .03, sh + .03, .03, M.trim, 0, 0, -.017)); face.add(g); sd.push(m); }
    const lampN = nar ? 7 : 16, lamp = new T.InstancedMesh(new T.BoxGeometry(.012, .007, .004), bas(0xffffff), lampN), o3 = new T.Object3D(), col = new T.Color(); for (let i = 0; i < lampN; i++) { o3.position.set((i - (lampN - 1) / 2) * .03, Hm / 2 + bz + .03, .012); o3.updateMatrix(); lamp.setMatrixAt(i, o3.matrix); lamp.setColorAt(i, col.set([0x1c6a4c, 0x1c6a4c, 0x6a4c16, 0x16201e][i * 7 % 4])); } face.add(lamp);
    // 操作盤：奥（モニターの下）から手前へ下がる板。x＝右、z＝手前、y＝板から上
    const desk = new T.Group(); desk.position.set(0, y0, .03); desk.rotation.x = TH; sc.add(desk);
    const top = new T.Mesh(new T.PlaneGeometry(1.4, .4), lam(0xffffff, { map: panel(L) })); top.rotation.x = -Math.PI / 2; top.position.set(0, 0, .2); desk.add(top, box(1.4, .05, .03, M.trim, 0, -.02, .415), box(3, .3, .5, M.dark, 0, -.16, .2));
    // キー：本体と、上面の灯り
    const K = []; for (let i = 0; i < L.fn; i++) K.push([L.fk + i * .024, .035, [0x3a9a74, 0xb8882c, 0, 0x8a979a][i * 5 % 4]]); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) K.push([L.kx - .042 + c * .028, .106 + r * .026, [0, 0x8a979a, 0x3a9a74, 0, 0xb8882c][(r * 4 + c * 3) % 5]]); K.push([L.hx, .117, 0x8a979a]); const hook = K.length - 1;
    const kb = new T.InstancedMesh(new T.BoxGeometry(.018, .008, .018), M.key, K.length), kl = new T.InstancedMesh(new T.BoxGeometry(.0125, .0012, .0125), bas(0xffffff), K.length); K.forEach((k, i) => { o3.position.set(k[0], .004, k[1]); o3.rotation.set(0, 0, 0); o3.updateMatrix(); kb.setMatrixAt(i, o3.matrix); o3.position.y = .0086; o3.updateMatrix(); kl.setMatrixAt(i, o3.matrix); kl.setColorAt(i, col.set(k[2] || 0x0d1011)); }); desk.add(kb, kl);
    // 球
    const ball = new T.Mesh(new T.SphereGeometry(.027, 24, 16), M.ball); ball.position.set(L.tx, .009, .2); const ring = new T.Mesh(new T.TorusGeometry(.031, .004, 8, 28), M.trim); ring.rotation.x = Math.PI / 2; ring.position.set(L.tx, .003, .2); desk.add(ball, ring);
    // 発射ボタンと覆い、鍵、つまみ
    const btn = new T.Mesh(new T.CylinderGeometry(.0155, .0165, .012, 24), M.redb); btn.position.set(L.fx, .008, L.fv); const base = new T.Mesh(new T.CylinderGeometry(.021, .022, .006, 24), M.trim); base.position.set(L.fx, .003, L.fv);
    const gd = new T.Group(); gd.position.set(L.fx, .004, L.fv - .03); const lid = box(.054, .02, .058, M.guard, 0, .011, .03); gd.add(lid, box(.06, .006, .008, M.trim, 0, .003, 0)); desk.add(btn, base, gd);
    const keyS = new T.Mesh(new T.CylinderGeometry(.011, .012, .01, 18), M.trim); keyS.position.set(L.ax, .005, L.fv); const slot = box(.003, .004, .016, M.dark, L.ax, .011, L.fv); slot.rotation.y = .8; const arm = box(.012, .0016, .006, bas(0xb8882c), L.ax, .0012, L.fv - .03); desk.add(keyS, slot, arm);
    for (let i = 0; i < (nar ? 0 : 4); i++) { const k = new T.Mesh(new T.CylinderGeometry(.009, .011, .014, 14), M.trim); k.position.set(L.ax + .08 + i * .04, .007, L.fv); desk.add(k); }
    // 手：白い防火手袋と、紺の作業服の袖。人さし指の先を原点にし、手首へ向かって +z
    const hand = new T.Group(), G = M.glove, X = [.021, .041, .059]; desk.add(hand);
    seg(hand, G, .0072, [0, .0072, .004], [0, .0105, .03]); seg(hand, G, .0078, [0, .0105, .03], [0, .016, .058]); seg(hand, G, .0086, [0, .016, .058], [.002, .024, .1]);
    X.forEach((x, i) => { const r = .0082 - i * .0006, k = 1 - i * .08; seg(hand, G, r, [x, .024, .104], [x, .004, .074 + i * .004]); seg(hand, G, r * .95, [x, .004, .074 + i * .004], [x, -.004 * k, .098 + i * .003]); });
    seg(hand, G, .0086, [-.012, .012, .132], [-.017, .005, .102]); seg(hand, G, .0078, [-.017, .005, .102], [-.011, .002, .078]);
    const palm = cap(.04, .05, G); palm.rotation.x = Math.PI / 2 - .06; palm.scale.set(.98, 1, .34); palm.position.set(.03, .022, .148); hand.add(palm); for (const x of [0, ...X]) { const k = new T.Mesh(new T.SphereGeometry(.0088, 10, 8), G); k.position.set(x, .026, .104); hand.add(k); }
    const arm2 = new T.Group(); arm2.position.set(.03, .024, .19); arm2.rotation.set(-.16, -.2, 0); hand.add(arm2);
    const cy = (r1, r2, l, m, z) => { const o = new T.Mesh(new T.CylinderGeometry(r1, r2, l, 18), m); o.rotation.x = Math.PI / 2; o.position.z = z + l / 2; o.scale.y = 1; o.scale.z = .78; arm2.add(o); return o; };
    cy(.03, .034, .05, G, -.004); cy(.037, .036, .022, M.cuff, .044); cy(.048, .04, .5, M.slv, .062);
    return { a, nar, Hm, Wm, L, sc, cam, scr, sd, lamp, glow, red, btn, lid: gd, ball, hand, desk, face, kl, hook, M, col, p: new T.Vector3(), q: new T.Vector3() };
  }
  const clamp2 = (v, a, b) => Math.max(a, Math.min(b, v));
  // 時刻：球を回す → 0.95 キー → 覆いを開ける → 2.55 発射ボタン。T（coop.js の T1）はこの後すぐ
  const HOOK = .95, LID = [1.72, 2.02], PUSH = 2.55;
  function frame(map, a, t, calm = 1) {
    const k = (a < 1 ? 'p' : 'l') + Math.round(a * 8); if (k !== key) { if (S) S.sc.traverse(o => { o.geometry && o.geometry.dispose(); const m = o.material; if (m) { m.map && m.map.image instanceof HTMLCanvasElement && m.map.dispose(); m.dispose(); } }); S = build(a); key = k; } const s = S, L = s.L; s.scr.material.map = map; s.cam.aspect = a; s.cam.updateProjectionMatrix();
    const lidK = sm(LID[0], LID[1], t), press = sm(PUSH, PUSH + .07, t) * (1 - .35 * sm(PUSH + .2, PUSH + .45, t)), lit = t > PUSH + .05 ? 1 : 0, hk = sm(HOOK - .06, HOOK, t) * (1 - sm(HOOK + .05, HOOK + .16, t));
    s.lid.rotation.x = -lidK * 2.05; s.btn.position.y = .008 - press * .0045; s.M.redb.emissive.setRGB(lit ? .95 : .145, lit ? .1 : .012, lit ? .05 : .008); s.red.intensity = lit ? 1.25 + .2 * Math.sin(t * 40) * calm : .0; s.ball.rotation.set(t * 2.2 * (1 - sm(.7, .9, t)), 0, Math.sin(t * 3.1) * .8 * (1 - sm(.7, .9, t)));
    s.kl.setColorAt(s.hook, s.col.set(t > HOOK ? 0xe9f3ee : 0x8a979a)); s.kl.instanceColor.needsUpdate = true; s.glow.intensity = .9 + .06 * Math.sin(t * 23) * calm; for (const m of s.sd) m.material.color.setScalar(.58 + .03 * Math.sin(t * 31 + m.id) * calm);
    // 人さし指の先（操作盤の上の座標）
    const P = [[0, L.tx + .004, .031, .196], [.62, L.tx - .004, .031, .204], [HOOK - .07, L.hx, .03, .12], [HOOK, L.hx, .0098, .118], [HOOK + .16, L.hx, .03, .124], [LID[0] - .06, L.fx, .04, L.fv + .038], [LID[0], L.fx, .03, L.fv + .034], [LID[1], L.fx, .082, L.fv + .012], [PUSH - .16, L.fx, .04, L.fv + .004], [PUSH, L.fx, .0165, L.fv + .003], [PUSH + .07, L.fx, .012, L.fv + .003], [9, L.fx, .0135, L.fv + .003]];
    let i = 0; while (i < P.length - 2 && t > P[i + 1][0]) i++; const A = P[i], B = P[i + 1], e = sm(A[0], B[0], t), w = t < .62 ? 1 : 0; s.hand.position.set(mix(A[1], B[1], e) + w * Math.sin(t * 5.2) * .004, mix(A[2], B[2], e) + Math.sin(e * Math.PI) * .012 * (i > 0 && i !== 3 && i !== 9 && i !== 10 ? 1 : 0), mix(A[3], B[3], e) + w * Math.cos(t * 4.1) * .004);
    s.p.set(.2, .5 + lidK * .12 * (1 - sm(LID[1], PUSH - .1, t)), 1).normalize(); s.hand.quaternion.setFromUnitVectors(s.q.set(0, 0, 1), s.p);
    // 目：はじめはモニターと手元の両方、覆いを開ける所から手元へ下がり、押す時に少し寄る
    const d0 = s.nar ? .7 : .61, dn = sm(1.3, 2.1, t), inn = sm(PUSH - .3, PUSH + .2, t), sw = calm * .004, c = Math.cos(TH), sn = Math.sin(TH), fy = s.desk.position.y - L.fv * sn, fz = s.desk.position.z + L.fv * c;
    s.cam.position.set(mix(0, L.fx * .6, dn) + Math.sin(t * 1.3) * sw, mix(.12, .17, dn) + Math.sin(t * 1.9 + 1) * sw + (t > PUSH && t < PUSH + .12 ? -.003 : 0), d0 - dn * .15 - inn * .05);
    s.cam.up.set(Math.sin(t * .9) * .012 * calm, 1, 0); s.cam.lookAt(mix(0, L.fx * .8, dn), mix(s.nar ? -.1 : -.16, fy + .03, dn), mix(0, fz - .06, dn));
    s.red.position.set(L.fx, fy + .04, fz + .01);
    // 音：キー、覆い、発射ボタン
    const n = t < HOOK ? 0 : t < LID[0] + .12 ? 1 : t < PUSH + .03 ? 2 : 3; if (n > snd && typeof Snd !== 'undefined') { Snd.play('ok', n === 3 ? .9 : .45); if (n === 3) { Snd.blip(620, .3, .05, 'square'); } } snd = n > snd || t < .1 ? n : snd;
    return s;
  }
  return { frame, get T() { return PUSH + .45; }, get PUSH() { return PUSH; } };
})();
