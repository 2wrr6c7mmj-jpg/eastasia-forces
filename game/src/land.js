// 実際の海岸線から作った陸地。形は m/ld-*.webp：赤＝高さの平方根、緑＝海岸線までの距離、青＝崖の多さ
const Land = (() => {
  const T = THREE, { U, clamp } = W, SM = 2400, C = {}; let J = null, on = null, tx = null, mat = null, map = {};
  Object.assign(U, { uLdT: { value: null }, uLdR: { value: new T.Vector4() }, uLdC: { value: new T.Vector4(1e4, 1, 1, 1) } });
  const need = n => C[n] ||= (async () => {
    J ||= await fetch(asset('m/land.json')).then(r => { if (!r.ok) throw Error('land'); return r.json(); }); const o = J[n]; if (!o) throw Error('陸地がない：' + n);
    const im = new Image(); im.src = asset(`m/ld-${n}.webp`); await im.decode(); const N = o.n, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const D = g.getImageData(0, 0, N, N).data, H = new Float32Array(N * N), S = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) { const q = (D[i * 4 + 1] - 128) / 127; S[i] = Math.sign(q) * q * q * SM; H[i] = (D[i * 4] / 255) ** 2 * o.h; }
    return { ...o, id: n, D, H, S, px: 2 * o.half / N };
  })().catch(e => { delete C[n]; throw e; });
  // 格子の値を、間をならして読む。枠の外は、いちばん近い縁の値
  const at = (A, x, z) => { const N = on.n, u = clamp((x - on.x + on.half) / on.px - .5, 0, N - 1.001), v = clamp((z - on.z + on.half) / on.px - .5, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + N] * (1 - a) + A[k + N + 1] * a) * b; };
  const sd = (x, z) => on ? at(on.S, x, z) : -1e4, y = (x, z) => on ? sd(x, z) > 0 ? at(on.H, x, z) : 0 : 0;
  const grad = (x, z) => { const e = on.px, a = sd(x + e, z) - sd(x - e, z), b = sd(x, z + e) - sd(x, z - e), l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
  const M = () => mat ||= new T.ShaderMaterial({ uniforms: U, vertexShader: 'attribute float cl;varying vec3 vP,vN;varying float vC;void main(){vN=normal;vC=cl;vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}', fragmentShader: W.GL_SKY + `uniform sampler2D uNz;uniform vec3 uAmb;uniform float uT;uniform vec4 uLdC;varying vec3 vP,vN;varying float vC;
void main(){vec3 v=cameraPosition-vP;float r=length(v);v/=r;float fr=smoothstep(500.,2600.,r);vec3 N=normalize(vN);float s=N.y;vec2 p=vP.xz+N.xz*vP.y*1.4,p1=vec2(p.x*.83-p.y*.55,p.x*.55+p.y*.83),p2=vec2(p.x*.31+p.y*.95,p.y*.31-p.x*.95);
vec4 a=texture2D(uNz,p*.0017),b=texture2D(uNz,p1*.0079)*.55+texture2D(uNz,p2*.0137)*.45,c=texture2D(uNz,p2*.033)*.5+texture2D(uNz,p1*.057)*.5,e=texture2D(uNz,vec2(vP.x+vP.z,vP.y*1.7)*.007),q=texture2D(uNz,vec2(vP.x-vP.z,vP.y*2.6)*.031);
vec2 bn=(b.xy-.5)*1.7+(c.xy-.5)*2.6*(1.-fr);vec3 n=normalize(N+vec3(a.x-.5,0.,a.y-.5)*.8+vec3(bn.x*.83+bn.y*.55,(b.z-.5)*.5,bn.y*.83-bn.x*.55));
float top=smoothstep(uLdC.x*.72,uLdC.x,vP.y+(b.b-.5)*90.+(a.b-.5)*120.);
vec3 fo=mix(vec3(.014,.031,.011),vec3(.058,.088,.029),clamp(.5+(b.b-.5)*1.9+(c.b-.5)*(1.-fr)*1.7+(a.b-.5)*.7,0.,1.))*uLdC.yzw;vec3 ro=mix(vec3(.085,.078,.07),vec3(.25,.232,.205),clamp(e.b*.8+(q.b-.5)*.7,0.,1.));vec3 sa=mix(vec3(.4,.36,.28),vec3(.55,.5,.4),c.b);
float k=smoothstep(.5,.74,s+(b.b-.5)*.34)*(1.-top);vec3 col=mix(ro,fo,k);float w=vP.y+(b.b-.5)*5.+(c.b-.5)*3.;vec3 lo=mix(sa,ro*.8,smoothstep(.12,.42,vC+(a.b-.5)*.6));col=mix(lo,col,smoothstep(2.4+vC*8.,4.6+vC*15.,w));
col*=mix(.55,1.,smoothstep(-.4,1.6,vP.y));if(uIR>.5){gl_FragColor=vec4(vec3(irFar(.47+.13*uIRs*max(dot(n,uSun),0.)*(1.2-k*.7)+.12*(b.b-.5)+.05*(1.-k),r)),1.);return;}float ao=clamp(.62+vP.y*.0022,.62,1.)*mix(1.,.6+.4*smoothstep(.2,.75,b.b),k*.8);
vec3 o=col*(uSunC*max(dot(n,uSun),0.)*.98+uAmb*ao*(.55+.45*s)+lampD(vP,n,.1));gl_FragColor=vec4(haze(o,v,r),1.);}` });
  function open(n, x = 0, z = 0) {
    const o = C[n].v; close(); on = { ...o, x, z }; const { n: N, px, H, S, D, half } = o, id = new Int32Array(N * N).fill(-1), P = [], K = [], I = [], X = i => (i + .5) * px - half, Q = 5, TL = Array.from({ length: Q * Q }, () => []), put = (i, j, ...t) => { I.push(...t); TL[(j * Q / N | 0) * Q + (i * Q / N | 0)].push(...t); };
    const land = k => S[k] > -px * 1.6, V = (i, j) => { const k = j * N + i; if (id[k] >= 0) return id[k]; let x = X(i), z = X(j), s = S[k], y = s > 0 ? Math.max(H[k], .8) : Math.max(-9, s * .16) - .4; if (Math.abs(s) < px * .62 && i && j && i < N - 1 && j < N - 1) { const a = S[k + 1] - S[k - 1], b = S[k + N] - S[k - N], l = Math.hypot(a, b) || 1; x -= a / l * s; z -= b / l * s; y = .7; } id[k] = P.length / 3; P.push(x, y, z); K.push(D[k * 4 + 2] / 255); return id[k]; };
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const k = j * N + i; if (!(land(k) || land(k + 1) || land(k + N) || land(k + N + 1))) continue; const a = V(i, j), b = V(i + 1, j), c = V(i, j + 1), d = V(i + 1, j + 1); Math.abs(P[a * 3 + 1] - P[d * 3 + 1]) < Math.abs(P[b * 3 + 1] - P[c * 3 + 1]) ? put(i, j, a, c, d, a, d, b) : put(i, j, a, c, b, b, c, d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('cl', new T.Float32BufferAttribute(K, 1)); g.setIndex(new T.BufferAttribute(new Uint32Array(I), 1)); g.computeVertexNormals();
    // 画面に入る所だけを描くように、25 枚に分ける（頂点は分け合う）
    const m = new T.Group(); for (const t of TL) {
      if (!t.length) continue; const q = new T.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(new T.BufferAttribute(new Uint32Array(t), 1));
      const b = new T.Box3(), v = new T.Vector3(); for (const i of t) b.expandByPoint(v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); q.boundingSphere = b.getBoundingSphere(new T.Sphere()); m.add(new T.Mesh(q, M()));
    }
    m.position.set(x, 0, z); W.scene.add(m); on.m = m; on.g = g;
    tx = new T.DataTexture(new Uint8Array(D.buffer.slice(0)), N, N, T.RGBAFormat); tx.magFilter = tx.minFilter = T.LinearFilter; tx.needsUpdate = true; U.uLdT.value = tx; U.uLdR.value.set(x, z, 1 / (2 * half), 1); U.uLdC.value.set(...(o.look || [1e4, 1, 1, 1])); return on;
  }
  function close() { if (!on) return; W.scene.remove(on.m); for (const q of on.m.children) q.geometry.dispose(); tx.dispose(); map = {}; U.uLdT.value = null; U.uLdR.value.w = 0; on = tx = null; }
  // 作戦が地形の高さを変える。f(x, z, 今の高さ) が新しい高さを返す。頂点と法線は 25 枚が分け合うので、元の 1 枚で計算し直す
  function mold(f) { const p = on.g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, f(p.getX(i) + on.x, p.getZ(i) + on.z, p.getY(i))); p.needsUpdate = true; on.g.computeVertexNormals(); for (const q of on.m.children) q.geometry.boundingSphere.radius += 60; }
  // 船を海へ戻す。艦首・艦尾・中央で見て、入り込んだ深さを返す
  function push(a) {
    if (!on) return 0; let hit = 0; const c = Math.cos(a.h), s = Math.sin(a.h), m = Math.min(a.B || 16, 60) * .5 + 6;
    for (const u of [.4, -.4, 0]) { const x = a.x + c * a.L * u, z = a.z + s * a.L * u, d = sd(x, z) + m; if (d > 0) { const [gx, gz] = grad(x, z), q = Math.min(d, 5); a.x -= gx * q; a.z -= gz * q; hit = Math.max(hit, d); } }
    return hit;
  }
  // 行きたい向き w の前に陸があれば、いちばん近い空いた向きを返す。左右の選び方は、しばらく変えない
  function steer(e, w) {
    if (!on) return w; const m = Math.min(e.B || 16, 60) * .5 + 34, D = e.L * .5 + Math.min(34, Math.max(8, e.v || 0)) * 8 + 50, f = a => { const c = Math.cos(a), s = Math.sin(a); for (const k of [.3, .62, 1]) if (sd(e.x + c * D * k, e.z + s * D * k) > -m) return 0; return 1; };
    if (f(w)) { if (e.ls && (e.lk = (e.lk || 0) + 1) > 40) e.ls = 0; return w; } e.lk = 0;
    const g = e.ls || (Math.sin(w - e.h) < 0 ? -1 : 1); for (let i = 1; i < 11; i++) for (const q of [g, -g]) { const a = w + q * i * .28; if (f(a)) { if (!e.ls) e.ls = q; return a; } }
    const [gx, gz] = grad(e.x, e.z); return Math.atan2(-gz, -gx);
  }
  // 2 点の間を平らな弾道で結んだ時、陸に遮られるか。k は弾道の膨らみで、0 ならまっすぐな見通し
  function block(x0, z0, x1, z1, h0 = 16, h1 = 9, k = .16) {
    if (!on) return false; const D = Math.hypot(x1 - x0, z1 - z0), n = Math.min(40, Math.ceil(D / 60)); for (let i = 1; i < n; i++) { const u = i / n, X = x0 + (x1 - x0) * u, Z = z0 + (z1 - z0) * u; if (sd(X, Z) > 0 && at(on.H, X, Z) > h0 + (h1 - h0) * u + D * k * u * (1 - u)) return true; } return false;
  }
  // 敵から自艦が見えるか。0.35 秒ごとに計り直す
  const hid = (e, x, z, t, k = 'bk') => { if (!on) return 0; if (!(t < e[k + 't'])) { e[k + 't'] = t + .35; e[k] = block(e.x, e.z, x, z, e.k === 'a' ? Math.max(16, e.alt || 0) : 16) ? 1 : 0; } return e[k]; }; // 飛行機は、飛んでいる高さから見通す
  // 陸の中や岸のすぐ近くなら、近い海へずらす
  function sea(x, z, m = 90) { if (!on) return [x, z]; for (let i = 0; i < 60 && sd(x, z) > -m; i++) { const [a, b] = grad(x, z), q = Math.max(24, sd(x, z) + m); x -= a * q; z -= b * q; } return [x, z]; }
  // 地図に重ねる陸の形
  // 海岸からの距離の格子を細かく補間して描く（格子のままだと、海岸線が階段に見える）
  function pic(m = 4) {
    if (!on) return null; if (map[m]) return map[m]; const { n: N, S, px } = on, M = N * m, r = N / M, c = document.createElement('canvas'); c.width = c.height = M; const g = c.getContext('2d'), I = g.createImageData(M, M), O = I.data, w = px * .42;
    for (let y = 0; y < M; y++) { const v = Math.min(N - 1.001, Math.max(0, (y + .5) * r - .5)), j = v | 0, b = v - j, a0 = j * N; for (let x = 0; x < M; x++) { const u = Math.min(N - 1.001, Math.max(0, (x + .5) * r - .5)), i = u | 0, a = u - i, k = a0 + i, s = (S[k] * (1 - a) + S[k + 1] * a) * (1 - b) + (S[k + N] * (1 - a) + S[k + N + 1] * a) * b, l = Math.max(0, 1 - Math.abs(s) / w), q = (y * M + x) * 4; O[q] = 169; O[q + 1] = 226; O[q + 2] = 214; O[q + 3] = Math.max(s > 0 ? 62 : 0, 235 * Math.min(1, l * 1.7)); } }
    g.putImageData(I, 0, 0); return map[m] = c;
  }
  return { push, steer, block, hid, sea, pic, mold, need: async n => { const o = await need(n); C[n].v = o; return o; }, open, close, sd, y, grad, get on() { return on; } };
})();
