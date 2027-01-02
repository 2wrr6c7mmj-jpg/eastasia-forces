// 特殊攻撃の見せ場：カットの字幕（カメラの名・時刻・秒読み・追尾の枠）、戦果、水中の場面。1 枚目のコンソールは console.js と conui.js。
// 進み方とカメラは coop.js。ここは絵だけを描く。ふつうの映像の字は #spv の 1 枚に、センサーの映像の字は sensor.js の面に描く
const Film = (() => {
  const T = THREE, { clamp } = W, K = Battle.K, { mix, sm } = K, hyp = Math.hypot, TAU = Math.PI * 2, NM = 1852;
  const C = { ln: 'rgba(150,186,196,.36)', tx: '#e6e9e5', mu: '#8d9a9d', en: '#e08468', ye: '#dcb566' };
  const F = (z, b = 400) => `${b} ${z}px N,L,J,"Hiragino Sans","Noto Sans CJK JP",sans-serif`;
  let cv, g, w = 0, h = 0, s = 1, fl = 0, land = true;
  const tx = (t, x, y, c = C.tx, z = 11, al = 'left', b = 400) => { g.font = F(z * s, b); g.textAlign = al; g.fillStyle = c; g.fillText(t, x, y); }, wd = (t, z, b = 400) => { g.font = F(z * s, b); return g.measureText(t).width; };
  const ln = (x0, y0, x1, y1, c = C.ln, lw = 1) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const deg = a => ((a * 57.2958 + 90 + (K.M.nr || 0)) % 360 + 360) % 360, d3 = a => String(Math.round(deg(a)) % 360).padStart(3, '0');
  // 作戦の時刻（0412:38）。日時の無い作戦は、始まってからの分と秒
  const clk = t => { const q = /　(\d\d)(\d\d)$/.exec(K.M.date || ''), p = v => String(v).padStart(2, '0'), n = Math.floor(t), m = q ? (+q[1] * 60 + +q[2] + Math.floor(n / 60)) % 1440 : 0; return q ? `${p(m / 60 | 0)}${p(m % 60)}:${p(n % 60)}` : `${p(n / 60 | 0)}:${p(n % 60)}`; };
  let X0 = 18, X1 = 0;

  // ───────── 水中：短魚雷が、下から潜水艦へ寄っていく
  // 色でなく、音の跳ね返りの強さを描く（面が向いているほど、近いほど強い）。粒立ちと走査は sensor.js が掛ける
  let S3 = null; function sea3() {
    if (S3) return S3; const sc = new T.Scene(), c = new T.PerspectiveCamera(52, 1.7, .3, 900), U = { tN: { value: null }, uA: { value: 1 }, uK: { value: 1 } };
    const VS = 'attribute vec3 tg;varying vec3 vN,vW,vT;varying vec2 vUv;void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);vW=p.xyz;vN=mat3(modelMatrix)*normal;vT=mat3(modelMatrix)*tg;gl_Position=projectionMatrix*viewMatrix*p;}', FS = 'uniform sampler2D tN;uniform float uA,uK;varying vec3 vN,vW,vT;varying vec2 vUv;void main(){vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 V=cameraPosition-vW;float d=length(V);V/=d;vec3 M=N;float ao=1.;if(uA>.5&&vUv.x>1e-5){vec3 a=texture2D(tN,vUv).rgb;ao=a.z*a.z;vec2 q=a.xy*2.-1.;vec3 t=vT-N*dot(vT,N);t/=max(length(t),1e-4);M=normalize(N*sqrt(max(.05,1.-dot(q,q)))+t*q.x+cross(N,t)*q.y);}float r=max(dot(M,V),0.);gl_FragColor=vec4(vec3((.05+.62*r*r+.5*pow(r,14.))*uK*(.35+.65*ao)*exp(-d*.0075)),1.);}';
    const mt = u => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: u, vertexShader: VS, fragmentShader: FS }), sub = new T.Group(), body = new T.Mesh(new T.BufferGeometry(), mt(U)), screw = new T.Mesh(new T.BufferGeometry(), mt({ ...U, uA: { value: 0 } })); body.scale.setScalar(.01); screw.scale.setScalar(.01); sub.add(body, screw); sc.add(sub);
    // 短魚雷：胴、頭部の帯、尾部の舵と、二重反転の推進器
    const tor = () => { const o = new T.Group(), M = k => mt({ ...U, uA: { value: 0 }, uK: { value: k } }), lt = P => { const G = new T.LatheGeometry(P.map(([r, x]) => new T.Vector2(r, x)), 28); G.rotateZ(-Math.PI / 2); o.add(new T.Mesh(G, M(1.5))); }, bx = (a, b, d, x, y, z, rx) => { const m = new T.Mesh(new T.BoxGeometry(a, b, d), M(1.5)); m.position.set(x, y, z); m.rotation.x = rx; o.add(m); return m; }; lt([[.001, 1.3], [.07, 1.285], [.12, 1.25], [.15, 1.18], [.162, 1.05]]); lt([[.163, 1.05], [.163, .92]]); lt([[.162, .92], [.162, .2]]); lt([[.1645, .2], [.1645, .16]]); lt([[.162, .16], [.162, -.85], [.14, -1.02], [.1, -1.18], [.06, -1.28]]); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .785; bx(.2, .11, .012, -1.08, Math.cos(a) * .16, Math.sin(a) * .16, a); } const rg = new T.Mesh(new T.TorusGeometry(.19, .012, 8, 32), M(1.5)); rg.rotation.y = Math.PI / 2; rg.position.x = -1.14; o.add(rg); o.sc = [0, 1].map(j => { const p = new T.Group(); for (let i = 0; i < 6; i++) { const b = new T.Mesh(new T.BoxGeometry(.012, .11, .05), M(1.5)); b.position.set(0, .075, 0); b.rotation.y = j ? .6 : -.6; const q = new T.Group(); q.rotation.x = i / 6 * TAU; q.add(b); p.add(q); } p.position.x = -1.2 - j * .06; o.add(p); return p; }); sc.add(o); return o; }, tr = [tor(), tor()];
    // 泡と、漂う粒。どちらも丸い点
    const pts = (n, col) => { const G = new T.BufferGeometry(), A = new Float32Array(n * 3), B = new Float32Array(n * 2); G.setAttribute('position', new T.BufferAttribute(A, 3)); G.setAttribute('b', new T.BufferAttribute(B, 2)); const m = new T.Points(G, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uCol: { value: new T.Vector3(...col) }, uS: { value: 1 } }, vertexShader: 'attribute vec2 b;varying float a;uniform float uS;void main(){vec4 p=modelViewMatrix*vec4(position,1.);float d=-p.z;a=b.y*exp(-d*d*.0002);gl_PointSize=min(90.,b.x*uS/max(d,.2));gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 uCol;varying float a;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(uCol*a*(.35+.65*r)*(1.-r*r*r),1.);}' })); m.frustumCulled = false; sc.add(m); return { A, B, G, m, n, i: 0 }; }, bub = pts(620, [.5, .5, .5]), dust = pts(420, [.12, .12, .12]); for (let i = 0; i < dust.n; i++) { for (let j = 0; j < 3; j++) dust.A[i * 3 + j] = (Math.random() - .5) * 60; dust.B[i * 2] = .025 + Math.random() * .05; dust.B[i * 2 + 1] = .4 + Math.random() * .6; }
    return S3 = { s: sc, c, U, sub, body, screw, tr, bub, dust, v: [] };
  }
  let subG = null; const want = () => subG ||= W.hqGeo('c-sub', 'g').then(async q => { const p = await W.hqGeo('c-sub', 'trot'), o = sea3(), x = await W.hq('c-sub', {}); o.body.geometry = q.g; o.screw.geometry = p.g; o.screw.position.set(...(x.trot || [-36, 0, 0])); o.U.tN.value = q.n; want.ok = 1; }).catch(e => { console.warn(e); subG = null; });
  const V1 = new T.Vector3(), V2 = new T.Vector3(), V3 = new T.Vector3();
  // d：魚雷から目標までの残り（m）。0 で命中
  function deep(X, d, dt) {
    const o = sea3(), { s: sc, c } = o, t = X.t; c.aspect = VW() / VH(); c.fov = VW() < VH() ? 66 : 50; const r = Math.max(2.5, d * .5), yaw = -.12 * t; o.sub.position.set(0, 0, 0); o.sub.rotation.set(.1 + .05 * Math.sin(t), yaw, .05); o.screw.rotation.x = t * 9;
    const dir = V1.set(-.36, -.44, .82).normalize(), tg = V2.set(6, -1.2, 3.2), k = 1.65; o.tr.forEach((m, i) => { const q = r + i * 9, w9 = 5.4 * i; m.position.set(tg.x + dir.x * q + w9 * .9, tg.y + dir.y * q + Math.sin(t * 5 + i * 2) * .12 + w9 * .16, tg.z + dir.z * q + w9 * .4); m.scale.setScalar(k); m.quaternion.setFromUnitVectors(V3.set(1, 0, 0), dir.clone().negate()); m.sc[0].rotation.x = t * 40; m.sc[1].rotation.x = -t * 40; for (let j = 0; j < 9; j++) if (Math.random() < dt * 60) { const b = o.bub, n = b.i = (b.i + 1) % b.n, e = 2.1 + Math.random() * 3.2; o.v[n] = [(Math.random() - .5) * .8, .5 + Math.random() * .9, (Math.random() - .5) * .8, 1]; b.A[n * 3] = m.position.x + dir.x * e + (Math.random() - .5) * .3; b.A[n * 3 + 1] = m.position.y + dir.y * e + (Math.random() - .5) * .3; b.A[n * 3 + 2] = m.position.z + dir.z * e + (Math.random() - .5) * .3; b.B[n * 2] = .018 + Math.random() ** 3 * .13; b.B[n * 2 + 1] = 1; } });
    const b = o.bub; for (let n = 0; n < b.n; n++) { const v = o.v[n]; if (!v) continue; v[3] -= dt * .42; if (v[3] <= 0) { b.B[n * 2 + 1] = 0; continue; } b.A[n * 3] += v[0] * dt; b.A[n * 3 + 1] += v[1] * dt; b.A[n * 3 + 2] += v[2] * dt; b.B[n * 2 + 1] = v[3]; b.B[n * 2] += dt * .06; } b.G.attributes.position.needsUpdate = b.G.attributes.b.needsUpdate = true;
    // 視点：はじめは頭部の斜め前、すぐ後ろへ回って、上の潜水艦を見上げる
    const m = o.tr[0].position, e = sm(0, .95, t), a = mix(-.9, 2.72, e), D = mix(5.2, 9.2, e), sx = -dir.z, sz = dir.x, l = hyp(sx, sz); c.position.set(m.x - dir.x * Math.cos(a) * D + sx / l * Math.sin(a) * D * .7, m.y - dir.y * Math.cos(a) * D * .55 + mix(.3, -1.9, e), m.z - dir.z * Math.cos(a) * D + sz / l * Math.sin(a) * D * .7); V3.copy(m).lerp(tg, mix(.02, clamp(26 / (r + 26), .12, .7), e)); V3.y += mix(0, 1.4, e); c.lookAt(V3); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const px = VH() * Math.min(devicePixelRatio || 1, 2) * .9; o.bub.m.material.uniforms.uS.value = o.dust.m.material.uniforms.uS.value = px; const u = o.dust; for (let i = 0; i < u.n; i++) for (let j = 0; j < 3; j++) { const p0 = [c.position.x, c.position.y, c.position.z][j], q = u.A[i * 3 + j] - p0; if (q > 30) u.A[i * 3 + j] -= 60; else if (q < -30) u.A[i * 3 + j] += 60; } u.G.attributes.position.needsUpdate = true;
    return o;
  }

  // 戦果：命中や撃墜の数と、目標の状態。カットの間は左下、計器の間は照準の上に出す
  let res = null; const result = (o, t) => { if (t) res = { ...o, t, u: 0 }; else if (res) Object.assign(res, o); };
  function tally(X, dt) {
    if (X && X.o2) return; res.t -= dt; res.u += dt; if (res.t <= 0) { res = null; return; } const a = Math.min(1, res.u * 7, res.t * 3), n = String(res.a), z = 30, W1 = wd(n, z, 500), W2 = res.b != null ? wd('/' + res.b, 16) : 0, L = Math.max(W1 + W2, wd(res.l, 10)) + 15 * s, R = Math.max(wd(res.n, 11.5), wd(res.r, 17, 500) + (res.m ? wd(res.m, 11) + 11 * s : 0)), x = X ? X0 : (w - L - R) / 2, y = X ? h * (1 - .095) - 17 * s : h * (land ? .315 : .29);
    g.globalAlpha = a; const G = g.createLinearGradient(x - 14 * s, 0, x + L + R + 40 * s, 0); G.addColorStop(0, X ? 'rgba(4,8,10,.72)' : 'rgba(4,8,10,0)'); G.addColorStop(.12, 'rgba(4,8,10,.72)'); G.addColorStop(.7, 'rgba(4,8,10,.6)'); G.addColorStop(1, 'rgba(4,8,10,0)'); g.fillStyle = G; g.fillRect(x - 14 * s, y - 35 * s, L + R + 54 * s, 46 * s); ln(x, y - 35 * s, x + (L + R) * sm(0, .35, res.u), y - 35 * s, 'rgba(169,211,220,.7)', 1);
    tx(n, x, y - 8 * s, C.tx, z, 'left', 500); if (W2) tx('/' + res.b, x + W1 + 1.5 * s, y - 8 * s, C.mu, 16); tx(res.l, x + 1 * s, y + 6 * s, C.mu, 10); tx(res.n, x + L, y - 17 * s, C.mu, 11.5); tx(res.r, x + L, y + 4 * s, res.ok ? '#fff' : C.ye, 17, 'left', 500); if (res.m) tx(res.m, x + L + wd(res.r, 17, 500) + 11 * s, y + 4 * s, C.en, 11); g.globalAlpha = 1;
  }

  // ───────── センサーの映像に載る字と印。白だけで描き、黒で縁を取る（雑音と走査線は、映像と一緒に sensor.js が掛ける）
  const ot = (t, x, y, z, al = 'left', b = 600, a = 1) => { g.globalAlpha = a; g.font = F(z * s, b); g.textAlign = al; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 2 * s; g.strokeText(t, x, y); g.fillStyle = '#fff'; g.fillText(t, x, y); g.globalAlpha = 1; };
  const ol = (P, lw = 1.3, a = 1) => { g.globalAlpha = a; for (const [c, k] of [['rgba(0,0,0,.6)', lw + 1.7], ['#fff', lw]]) { g.strokeStyle = c; g.lineWidth = k * s; g.beginPath(); for (const q of P) q.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); } g.globalAlpha = 1; };
  const VP = new T.Vector3(); const pj = (x, y, z) => { VP.set(x, y, z).project(W.cam); return VP.z > 1 ? null : [(VP.x * .5 + .5) * w, (.5 - VP.y * .5) * h]; };
  // 追尾の枠：四隅の括弧。r は半分の幅
  const gate = (x, y, r, q = r * .7, k = .42, lw = 1.5) => { const L = []; for (const a of [-1, 1]) for (const b of [-1, 1]) L.push([[x + a * r, y + b * q * (1 - k)], [x + a * r, y + b * q], [x + a * r * (1 - k * .8), y + b * q]]); ol(L, lw); };
  function osd(X, q) {
    const c = X.cap || {}, cam = W.cam, e = cam.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10], az = deg(Math.atan2(fz, fx)), el = Math.asin(clamp(fy, -1, 1)) * 57.2958, fv = cam.fov, cx = w / 2, cy = h / 2, y0 = Y0 + 11 * s, y1 = h - Y1, big = land ? 13 : 13.5, sm1 = 10.5, tk = q.tk && q.tk();
    // 信号が切れた時は、受ける側の表示だけが残る
    if (q.lost) { if (q.lost(X.t)) { const a = '映像　断'; g.font = F(17 * s, 600); const W9 = g.measureText(a).width; g.fillStyle = '#000'; g.fillRect(cx - W9 / 2 - 16 * s, cy - 19 * s, W9 + 32 * s, 34 * s); ot(a, cx, cy + 4.5 * s, 17, 'center', 600); } return; }
    // 上の段：どのカメラか、画角、時刻。ふつうの映像（vis）には、画角も目盛りも出さない
    ot(q.n, X0, y0 + 2 * s, big); if (q.k !== 'vis') ot(`${q.k === 'snr' ? 'ACT' : q.bh ? 'BHOT' : 'WHOT'}　${q.k === 'snr' ? '' : `FOV ${fv.toFixed(1)}`}`, X0, y0 + 17 * s, sm1, 'left', 500); ot(clk(K.B.t), X1, y0 + 2 * s, big, 'right'); if (q.t2) ot(q.t2, X1, y0 + 17 * s, sm1, 'right', 500);
    // 方位の目盛り。1 度あたりの幅は、映像の画角に合わせる
    if (q.k === 'ir') {
      const hw = (land ? 92 : 62) * s, hf = Math.atan(Math.tan(fv / 114.6) * w / h) * 114.6, st = [1, 2, 5, 10, 20].find(v => v / hf * w > 15 * s) || 20, k = w / hf, L = [], y = y0 + 3 * s; for (let a = Math.ceil((az - hw / k) / st) * st; a <= az + hw / k; a += st) { const x = cx + (a - az) * k, B9 = Math.round(a / st) % 5 === 0; L.push([[x, y], [x, y + (B9 ? 6 : 3.5) * s]]); } ol(L, 1.1, .9); ol([[[cx - 3.5 * s, y + 13 * s], [cx, y + 8.5 * s], [cx + 3.5 * s, y + 13 * s]]], 1.2); ot(d3(Math.atan2(fz, fx)), cx, y - 3.5 * s, 12, 'center');
      // 俯仰の目盛り
      const H9 = (land ? 58 : 78) * s, x = X0 + 5 * s, V = []; for (let a = -90; a <= 90; a += 15) V.push([[x, cy - a / 90 * H9], [x + (a % 45 ? 4 : 7) * s, cy - a / 90 * H9]]); ol(V, 1.1, .85); const yy = cy - clamp(el, -90, 90) / 90 * H9; ol([[[x + 15 * s, yy - 3.5 * s], [x + 10 * s, yy], [x + 15 * s, yy + 3.5 * s]]], 1.2); ot(`${el < 0 ? '−' : '+'}${Math.abs(el).toFixed(0).padStart(2, '0')}`, x + 18 * s, yy + 3.8 * s, 10.5);
    }
    // 照準：x 十字（中を抜く）、c 画面の四隅だけ
    if (q.rt === 'x') { const a = 13 * s, b = (land ? 74 : 62) * s, b2 = 52 * s; ol([[[cx - b, cy], [cx - a, cy]], [[cx + a, cy], [cx + b, cy]], [[cx, cy - b2], [cx, cy - a]], [[cx, cy + a], [cx, cy + b2]], [[cx - b, cy - 5 * s], [cx - b, cy + 5 * s]], [[cx + b, cy - 5 * s], [cx + b, cy + 5 * s]]], 1.4); } else if (q.rt === 'c') { gate(cx, cy, w * .5 - X0 - (land ? 74 : 28) * s, h * .5 - (land ? 58 : 150) * s, .1, 1.2); ol([[[cx - 6 * s, cy], [cx + 6 * s, cy]], [[cx, cy - 6 * s], [cx, cy + 6 * s]]], 1.1, .8); }
    // 目標の枠：捕まえるまでは大きく、縮んで止まる
    if (tk) { const p = pj(tk.x, tk.y, tk.z); if (p) { const D = hyp(tk.x - cam.position.x, tk.y - cam.position.y, tk.z - cam.position.z), px = h / 2 / Math.tan(fv / 114.6) / Math.max(1, D), u = sm(0, .32, X.t - (q.t0 || 0)), r = Math.max(13 * s, tk.r * px) * mix(2.6, 1, u), x = clamp(p[0], X0, X1), y = clamp(p[1], y0 + 24 * s, y1 - 24 * s); if (r < w * .47) { gate(x, y, r, Math.max(11 * s, r * (tk.f || .55)), .42, u < 1 ? 1.1 : 1.6); if (tk.l) ot(tk.l, x + r + 5 * s, y - Math.max(11 * s, r * (tk.f || .55)) + 8 * s, 10.5); if (u >= 1 && tk.d) ot(`${(tk.d / NM).toFixed(2)} NM`, x + r + 5 * s, y - Math.max(11 * s, r * (tk.f || .55)) + 21 * s, 10.5, 'left', 400); } } }
    // 下の段：左に艦と兵装、右に秒読み。結果が出たら、左は命中の数に替わる
    if (res) { const r1 = String(res.a) + (res.b != null ? '/' + res.b : ''); ot(`${res.l}　${r1}`, X0, y1 - 17 * s, 21, 'left', 600); ot(`${res.n}　${res.r}${res.m ? '　' + res.m : ''}`, X0, y1, 12.5); } else { const n = c.a || ''; if (c.b) { ot(n, X0, y1 - 15 * s, 13); ot(c.b, X0, y1, 11, 'left', 500); } else if (n) ot(n, X0, y1, 13); }
    const r = c.r && c.r(); if (r) { const m = /^(\D+?)\s*([\d.]+)\s*(\D*)$/.exec(r); if (m) { ot(m[3], X1, y1, 11, 'right', 500); const a = m[3] ? wd(m[3], 11) + 4 * s : 0; ot(m[2], X1 - a, y1, 25, 'right', 600); ot(m[1], X1, y1 - 23 * s, 11, 'right', 500); } else ot(r, X1, y1, 13, 'right'); }
  }

  // 次のカットの字を、コンソールの主画面に開いた窓の中へ描く（conui.js）。画面に出る時と同じ並びを、縮めて写す
  function inset(c, x, y, a, b, X) { if (!X || !X.sn) return; const g0 = g; g = c; c.save(); c.translate(x, y); c.scale(a / w, b / h); osd(X, X.sn); c.restore(); g = g0; }

  // ───────── 毎フレーム：いまのカットの絵
  let cg = null, Y0 = 0, Y1 = 0;
  function frame(X, W1, H1, dt = 0) {
    cv ||= document.getElementById('spv'); w = W1; h = H1; land = w > h; s = land ? Math.min(w / 675, h / 390, 1.9) : Math.min(w / 390, h / 640, 1.9); const cs = getComputedStyle(document.documentElement), px = n => parseFloat(cs.getPropertyValue(n)) || 0; X0 = 18 * s + px('--sl'); X1 = w - 18 * s - px('--sr'); Y0 = 10 * s + px('--st'); Y1 = 14 * s + px('--sb');
    const q = X && (X.o2 ? X.sp ||= { k: Con.ready(w / h) ? 'con' : 'crt', hz: 24, X } : X.sn), go = q && !(X.t < X.dk), vis = go && q.k === 'vis'; W.film = vis ? Sensor.calm < 1 ? .5 : 1 : 0; if (go && X.o2) q.on = clamp((X.t - (X.dk || 0)) / .24, 0, 1);
    // コンソールの主画面へ飛び込み終わる所で、次のカットの字を重ね始める
    const nx = go && X.o2 && q.k === 'con' && X.t - (X.dk || 0) > Con.T - .05 && X.nx?.sn?.k === 'vis' ? X.nx : null;
    Sensor.set(go && !vis ? q : null, w, h, dt, c => { g = c; c.textBaseline = 'alphabetic'; c.lineJoin = 'miter'; c.setLineDash([]); if (q.k === 'con' && Con.any) return; /* コンソールの途中で素材が消えたら（GPU の中身が失われた時など）、読み直すまで、代わりの画面の中身を描く */ if (X.o2) X.o2.page(c, w, h, X.t - (X.dk || 0)); else { W.cam.updateMatrixWorld(); osd(X, q); } });
    if (res && X) { res.t -= dt; res.u += dt; if (res.t <= 0) res = null; }
    const on = vis || nx || !X && (fl > .01 || !!res); if (cv.hidden === on) cv.hidden = !on; if (!on) { fl = 0; return; }
    const r = Math.min(devicePixelRatio || 1, S.gq ? 2 : 1.5), a = Math.round(w * r), b = Math.round(h * r); if (cv.width !== a) cv.width = a; if (cv.height !== b) cv.height = b; g = cg ||= cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); g.textBaseline = 'alphabetic'; g.lineJoin = 'miter'; g.globalAlpha = 1; g.setLineDash([]);
    if (vis) { W.cam.updateMatrixWorld(); osd(X, q); } else if (nx) osd(nx, nx.sn); else if (res) tally(null, dt); if (fl > .01) { g.fillStyle = `rgba(255,250,238,${Math.min(.92, fl)})`; g.fillRect(0, 0, w, h); fl *= Math.exp(-Math.max(dt, .016) * 11); if (fl < .02) fl = 0; }
  }
  return { inset, deep, want, frame, clk, result, get busy() { return !!res; }, flash: v => { if (Sensor.on) Sensor.burn(v * 1.5); else fl = Math.max(fl, v); }, reset() { fl = W.film = 0; res = null; Sensor.set(null, 1, 1, 9); if (cv) cv.hidden = true; }, sea3 };
})();
