// 戦闘指揮所のコンソール。協同攻撃の見せ場の 1 枚目（coop.js の brief）で、席に着いた人の目で見せる。
// 灯りが点く → 画面が立ち上がる → 照合・海図・目標・諸元（画面の中身は conui.js）→ 発射 → 主画面に開いた次のカットの映像へ飛び込む。
// 絵は、前もって描いた静止画を、光の組ごとに足し合わせて作る：amb 常夜灯、btn 照光ボタン、scr 主画面の光、sub ほかの画面の光、alm 赤い警報灯、fire 発射ボタン。
// それを、同じ寸法の面へ、描いた時と同じ位置から映し込む。だから、灯りも画面の中身も目の位置も、その場で動かせる。形も刻印も架空の物で、実在の装置の写しではない。
// 素材は m/con-l.bin（横長の画面）と m/con-p.bin（縦長の画面）。画面の向きに合う方だけを読み、端末を回したら、使わなくなった方を捨てる。
// 中身：ファイルの数、それぞれの大きさ（4 バイトで、下の桁から）、続けて JSON（目の位置・画角・明るさの倍率・面）と WebP。明るさは平方根で詰めてある
const Con = (() => {
  // 時刻（秒）。KEY 灯り、SCR 画面の点く時（主・左・右・下・時計）、CHK 照合、MAP 海図、NET 僚艦の接続、AIM 枠が締まり始める、SET 枠が止まる、OK 用意よし、GO 発射、WIN 窓が開く、DIVE 飛び込み始める、T 終わり
  const KEY = .04, SCR = [.2, .28, .32, .24, .12], CHK = .56, MAP = .62, NET = [.86, .95, 1.04, 1.12], AIM = 1.04, SET = 1.34, OK = 1.62, GO = 1.86, WIN = 1.94, DIVE = 2, T = 2.5;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, u) => a + (b - a) * u, sm = (a, b, v) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, out = u => 1 - Math.pow(1 - clamp(u, 0, 1), 3);

  // ───────── 素材。向きごとに 1 つ。im は開いた絵、up は GPU へ上げ終わった印、miss は読めなかった回数
  const B = {}, miss = {}, side = a => a < 1 ? 'p' : 'l', ready = a => !!B[side(a)]?.up;
  // 裏で読み、絵を開いて、1 回に 1 枚ずつ GPU へ上げる（戦闘の絵が引っかからないように）。読めなければ、20 秒置いて、1 つの戦闘で 3 回まで読む
  function want(a = VW() / VH()) {
    const k = side(a), h = B[k]; if (h) { if (h.up) drop(k === 'p' ? 'l' : 'p'); else if (h.ok) lift(h); return; } const q = B[k] = { im: [] };
    fetch(asset(`m/con-${k}.bin`)).then(r => { if (!r.ok) throw Error(`con-${k}：${r.status}`); return r.arrayBuffer(); }).then(b => {
      const d = new DataView(b), n = d.getUint32(0, true), L = []; let p = 4 + n * 4; for (let i = 0; i < n; i++) { const l = d.getUint32(4 + i * 4, true); L.push(new Uint8Array(b, p, l)); p += l; } if (p !== b.byteLength) throw Error(`con-${k}：長さが合わない`);
      q.js = JSON.parse(new TextDecoder().decode(L[0])); return Promise.all(q.js.im.map((_, i) => createImageBitmap(new Blob([L[i + 1]], { type: 'image/webp' })).then(m => { q.im[i] = m; })));
    }).then(() => { q.ok = 1; }).catch(e => { console.warn(e); miss[k] = (miss[k] || 0) + 1; if (miss[k] < 3) setTimeout(() => { if (B[k] === q) delete B[k]; }, 2e4); });
  }
  const drop = k => { const q = B[k]; if (!q || !q.up) return; delete B[k]; for (const n of ['amb', 'btn', 'g', 'geo']) q[n].dispose(); };
  // 次の戦闘では、3 回読めずにやめた方をまた読む（読み直しの途中の物は、そのまま待つ）
  const fresh = () => { for (const k in miss) { if (miss[k] > 2) delete B[k]; delete miss[k]; } };

  // ───────── 目の位置。E 描いた時の目、M 主画面の面（中心・右・上・手前・幅・高さ）
  const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), len = a => Math.hypot(...a), uni = a => a.map(v => v / len(a)), lerp = (a, b, u) => a.map((v, i) => mix(v, b[i], u));
  function face(js) { const q = js.q.find(v => v[0] === 1).slice(1).map(v => v / 1e4), p = [0, 1, 2, 3].map(i => q.slice(i * 3, i * 3 + 3)), x = sub(p[1], p[0]), y = sub(p[3], p[0]), X = uni(x), Y = uni(y); return { c: add(add(p[0], x, .5), y, .5), x: X, y: Y, n: [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]], w: len(x), h: len(y) }; }
  // 窓：画面と同じ縦横の比で、主画面の中に開く。返すのは、主画面に対する割合（左・下・右・上）
  function win(M, r) { const h = Math.min(M.h * .9, M.w * .94 / r), w = h * r; return [.5 - w / M.w / 2, .5 - h / M.h / 2, .5 + w / M.w / 2, .5 + h / M.h / 2]; }
  // 縦の画角：縦長の画面では主画面の幅が、横長の画面では操作盤までの高さが収まる。とても横に長い画面と、とても縦に長い画面では、絵の端が足りなくならないように狭める（主画面の左右の縁が、少し切れる）
  const fovOf = r => r < 1 ? 2 * Math.atan(.2936 / Math.max(r, .46)) : 2 * Math.atan(Math.min(.43, .79 / r));
  // t 秒の目の位置・見る点・上の向き。初めは手元を見ていて、目を上げながら前へ寄り、最後は窓の四隅が画面の四隅に重なる所まで飛び込む。「視差効果を減らす」の時（calm が 1 より小さい）は飛び込まず、draw が窓の映像へ溶かして替える
  function pose(js, t, r, calm = 1) {
    const M = js.M ||= face(js), fv = fovOf(r), v = win(M, r), a = out(t / .62), b = sm(.3, GO, t), D0 = len(sub(M.c, js.eye)), d = uni(js.dir), rt = uni([-d[2], 0, d[0]]), up = [0, 1, 0], ta = clamp((r - .4) / .12, 0, 1); // ta：とても縦に長い画面では、絵の上下に余りが無いので、目の上げ下げを小さくする
    let p = add(js.eye, d, .17 * b), at = add(add(js.eye, d, D0), up, (mix(r < 1 ? -.075 : -.06, r < 1 ? .01 : .035, a) + .03 * b) * ta); p = add(add(p, rt, Math.sin(t * 1.5 + .4) * .0042 * calm + (1 - a) * (r < 1 ? -.008 : -.03)), up, Math.sin(t * 2.1) * .003 * calm + (1 - a) * .012); let U = add(up, rt, (Math.sin(t * 1.2 + 1) * .007 + (1 - a) * (r < 1 ? .016 : .03)) * calm);
    if (t > GO) { const h = t - GO, k = Math.exp(-h * 15) * calm; p = add(p, up, -Math.sin(h * 62) * .006 * k); at = add(at, up, Math.sin(h * 50) * .012 * k); U = add(U, rt, Math.sin(h * 44) * .02 * k); }
    if (t > DIVE && calm === 1) { const u = clamp((t - DIVE) / (T - DIVE), 0, 1), e = u * u * (1.9 - .9 * u), De = (v[3] - v[1]) * M.h / 2 / Math.tan(fv / 2), D = D0 * .84 * Math.pow(De / (D0 * .84), e), s = sm(0, .62, u); at = lerp(at, M.c, s); const q = uni(lerp(uni(sub(p, at)), M.n, s)); p = add(at, q, mix(len(sub(p, at)), D, sm(0, .2, u))); U = lerp(U, M.y, s); }
    return { p, at, up: uni(U), fov: fv * 57.29578 * (1 + .03 * (1 - a)) };
  }

  // ───────── 音。灯り → 画面 → 照合 → 僚艦 → 枠が締まる → 用意よし → 叩く → 飛び込む
  const say = (...a) => () => Snd.play(...a), bip = (...a) => () => Snd.blip(...a), CUE = [[0, () => Snd.sweep?.(46, 92, .9, .16, 'triangle')], ...[0, .05, .1, .15, .21].map((d, i) => [KEY + d, say('tick', .3 + i * .05)]), [SCR[0], () => { Snd.play('ok', .5); Snd.sweep?.(2400, 5200, .16, .012); }], ...SCR.slice(1, 4).map(v => [v, say('tick', .45)]),
    ...[.3, .335, .37, .395, .43, .455, .49, .52].map((v, i) => [v, bip(1700 + i % 3 * 260, .018, .018)]), [CHK, bip(1240, .05, .04)], [CHK + .07, bip(1860, .08, .045)], ...NET.map((v, i) => [v, bip(980 + i * 90, .03, .03)]), ...[AIM, AIM + .1, AIM + .18, AIM + .24].map(v => [v, bip(1500, .03, .04)]), [SET, () => { Snd.blip(2050, .22, .05); Snd.play('ok', .7); }], [OK, bip(760, .07, .05)], [OK + .09, bip(1140, .16, .05)],
    [GO, () => { Snd.play('clunk', 1.3); Snd.play('ok', 1.2); Snd.sweep?.(120, 34, .42, .5); Snd.blip(520, .3, .04, 'square'); }], [DIVE, () => Snd.hiss?.(T - DIVE + .06, .22, 400, 7000)]].sort((a, b) => a[0] - b[0]);
  let cue = 0, t9 = 0; const ring = t => { if (t < t9) cue = 0; t9 = t; while (cue < CUE.length && t >= CUE[cue][0]) CUE[cue++][1](); };

  // ───────── 絵。G は、初めて描く時に作る
  let G = null; const val = v => ({ value: v });
  const VQ = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', HASH = 'float H(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}';
  function rig() {
    if (G) return G; const Q3 = THREE, V2 = Q3.Vector2, V3 = Q3.Vector3, V4 = Q3.Vector4, quad = (u, f, o) => new Q3.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: VQ, fragmentShader: `varying vec2 v;${HASH}\n${f}`, ...o });
    const u = { tA: val(null), tD: val(null), tG: val(null), tM: val(null), tS: val(null), tL: val(null), uB: val(new Q3.Matrix4()), kA: val(1), kD: val(1), kG: val(new V4()), cA: val(new V3()), cS: val(new V3()), cB: val(new V3()), cE: val(new V3()), cF: val(new V3()), cD: val(1), red: val(0), wv: val(0), on: val(new V4()), on5: val(0), wn: val(new V4()), wo: val(0), lc: val(1), asp: val(1), br: val(new V2(1, 1)) };
    // 面：a は描いた絵の中の位置（描いた時の目から映し込む）。kd 1〜5 は画面、6 は画面のまわりの黒いガラス。画面の面には、ほかの光の映り込みだけを残して、動く絵を足す
    const desk = new Q3.ShaderMaterial({ uniforms: u, side: Q3.DoubleSide, vertexShader: 'uniform mat4 uB;attribute vec4 st;attribute float kd;varying vec4 a,s;varying float k;void main(){vec4 p=vec4(position,1.);a=uB*p;s=st;k=kd;gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: `uniform sampler2D tA,tD,tG,tM,tS,tL;uniform vec3 cA,cS,cB,cE,cF;uniform vec4 kG,on,wn;uniform float kA,kD,cD,red,wv,on5,wo,lc,asp;uniform vec2 br;varying vec4 a,s;varying float k;
vec3 tube(vec3 c,vec2 q,float o,float b){float e=smoothstep(0.,1.,o),p=mix(.008,1.,e*e),y=abs(q.y-.5)*2.;c=c*c*(.55+.45*c)*b;c=mix(vec3(.55,.9,1.)*2.2,c,smoothstep(.55,1.,o));return c*smoothstep(p+.004,p-.004,y)*step(.001,o);}
void main(){vec2 b=a.xy/a.w*.5+.5;b.y=1.-b.y;vec3 A=texture2D(tA,b).rgb,D=texture2D(tD,b).rgb;vec4 g=texture2D(tG,b);A*=A*kA;D*=D*kD;g*=g*kG;
float r=length((b-vec2(.52,.74))*vec2(asp,1.)),w=wv-r*.34,lt=smoothstep(0.,.05,w)*(1.+1.1*exp(-max(w,0.)*11.));D=mix(D,dot(D,vec3(.3,.55,.15))*vec3(1.7,.10,.035),red*.8);vec3 c=A*cA+D*cD*lt+g.b*cE+g.a*cF;int i=int(k+.5);
if(i==0)c+=g.r*cS+g.g*cB;else if(i==1){vec3 m=texture2D(tM,s.xy).rgb;vec2 q=(s.zw-wn.xy)/(wn.zw-wn.xy);float h=step(0.,wo-abs(q.y-.5)*2.)*step(abs(q.x-.5),.5)*step(.001,wo);if(h>0.){vec3 l=texture2D(tL,q).rgb;l=pow(l,vec3(1.35));m=mix(m,max(l,m*step(.5,max(m.r,max(m.g,m.b)))),h);}c+=tube(m,s.zw,on.x,br.x);}
else if(i<6)c+=tube(texture2D(tS,s.xy).rgb,s.zw,i==2?on.y:i==3?on.z:i==4?on.w:on5,br.y);
if(i>0&&i<6){float z=i==1?768.:530.;c*=1.-lc*.16*(.5+.5*cos(6.2832*s.w*z));}
gl_FragColor=vec4(c,1.);}` });
    const pk = quad({ t: val(null), m: val(new V4()) }, 'uniform sampler2D t;uniform vec4 m;void main(){gl_FragColor=texture2D(t,v).r*m;}', { blending: Q3.CustomBlending, blendSrc: Q3.OneFactor, blendDst: Q3.OneFactor, blendSrcAlpha: Q3.OneFactor, blendDstAlpha: Q3.OneFactor, blendEquation: Q3.AddEquation, transparent: true });
    const bl = quad({ t: val(null), d: val(new V2()), cut: val(0) }, 'uniform sampler2D t;uniform vec2 d;uniform float cut;vec3 f(vec2 o,float w){vec3 c=min(texture2D(t,v+d*o).rgb,vec3(5.));return max(c-cut,0.)*w;}void main(){gl_FragColor=vec4(f(vec2(0.),.2)+f(vec2(1.4),.18)+f(vec2(-1.4),.18)+f(vec2(3.3),.11)+f(vec2(-3.3),.11)+f(vec2(5.6),.07)+f(vec2(-5.6),.07)+f(vec2(8.4),.04)+f(vec2(-8.4),.04),1.);}');
    // 仕上げ：にじみ、露出、粒、周りの暗さ。飛び込む間は、中心へ向かって流す。最後は、窓の映像そのもの（次のカットの絵）に替わる
    const fin = quad({ t: val(null), b: val(null), b2: val(null), l: val(null), ex: val(2), rb: val(0), ca: val(0), di: val(0), tm: val(0), soft: val(0), fade: val(1), fl: val(0), rs: val(new V2()) }, `uniform sampler2D t,b,b2,l;uniform float ex,rb,ca,di,tm,soft,fade,fl;uniform vec2 rs;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 q=v-.5;vec3 c=vec3(0.);if(rb>.001){float n=H(gl_FragCoord.xy+tm);for(int i=0;i<9;i++){float s=(float(i)+n)/9.;c+=texture2D(t,.5+q*(1.-rb*s)).rgb;}c/=9.;}else c=texture2D(t,v).rgb;if(ca>.001){c.r=mix(c.r,texture2D(t,.5+q*(1.-ca)).r,.7);c.b=mix(c.b,texture2D(t,.5+q*(1.+ca)).b,.7);}
vec3 B=texture2D(b,v).rgb,C=texture2D(b2,v).rgb;c=mix(c,C*1.05,soft);c+=B*.16+C*.30;c*=ex;c+=vec3(.8,.95,1.)*fl;c=pow(aces(c*.8),vec3(1./2.2));float n=H(floor(v*rs)+floor(tm*24.)*vec2(7.,13.));c+=(n-.5)*.045;c*=1.-dot(q,q)*.62*(1.-di);c=max(c,0.)*fade;if(di>0.)c=mix(c,texture2D(l,v).rgb,di);gl_FragColor=vec4(c,1.);}`);
    const S0 = new Q3.Scene(), C0 = new Q3.OrthographicCamera(-1, 1, 1, -1, 0, 1), m0 = new Q3.Mesh(new Q3.PlaneGeometry(2, 2)); m0.frustumCulled = false; S0.add(m0); const go = (m, t) => { m0.material = m; W.R.setRenderTarget(t); W.R.render(S0, C0); };
    const S1 = new Q3.Scene(), C1 = new Q3.PerspectiveCamera(50, 1, .012, 12), m1 = new Q3.Mesh(new Q3.BufferGeometry(), desk); m1.frustumCulled = false; S1.add(m1);
    const page = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = new Q3.CanvasTexture(c); x.generateMipmaps = true; x.minFilter = Q3.LinearMipmapLinearFilter; x.anisotropy = 4; return { c, g: c.getContext('2d', { alpha: false }), x }; };
    G = { u, desk, pk, bl, fin, go, S1, C1, m1, A: page(ConUI.MW, ConUI.MH), P: page(ConUI.SW, ConUI.SH), cam: new Q3.PerspectiveCamera(), key: '', ut: -9 }; u.tM.value = G.A.x; u.tS.value = G.P.x;
    W.R.domElement.addEventListener('webglcontextrestored', () => { for (const k in B) delete B[k]; }); return G; // GPU の中身が失われて戻ると、上げた絵も消えている（ほかのアプリから戻った時など）。元の絵は閉じてあるので、捨てて、次の want で読み直す
  }
  // 絵を 1 枚、GPU へ上げる。明るさだけの 4 枚は、1 枚の 4 つの色に詰める。終わったら、面を組む
  function lift(q) {
    const R = W.R, o = rig(), js = q.js, i = q.n = (q.n ?? -1) + 1, Q3 = THREE, m = q.im[i];
    if (m) {
      const t = new Q3.Texture(m); t.flipY = false; t.needsUpdate = true; const k = js.im[i], j = ['scr', 'sub', 'alm', 'fire'].indexOf(k); if (j < 0) { t.generateMipmaps = true; t.minFilter = Q3.LinearMipmapLinearFilter; R.initTexture(t); q[k] = t; } else {
        t.generateMipmaps = false; t.minFilter = Q3.LinearFilter; const cc = R.getClearColor(new Q3.Color()), ca = R.getClearAlpha(), ac = R.autoClear; if (!q.g) { q.g = new Q3.WebGLRenderTarget(m.width, m.height, { depthBuffer: false, generateMipmaps: true, minFilter: Q3.LinearMipmapLinearFilter }); R.setClearColor(0, 0); R.setRenderTarget(q.g); R.clear(); R.setClearColor(cc, ca); }
        R.autoClear = false; o.pk.uniforms.t.value = t; o.pk.uniforms.m.value.set(+(j === 0), +(j === 1), +(j === 2), +(j === 3)); o.go(o.pk, q.g); R.autoClear = ac; R.setRenderTarget(null); t.dispose();
      } m.close?.(); q.im[i] = 0; return;
    }
    const P = [], K = [], U = [], I = [], uv = [[0, 0], [1, 0], [1, 1], [0, 1]]; js.q.forEach((a, n) => { const r = ConUI.AT[a[0]]; for (let c = 0; c < 4; c++) { P.push(a[1 + c * 3] / 1e4, a[2 + c * 3] / 1e4, a[3 + c * 3] / 1e4); K.push(a[0]); const [x, y] = uv[c]; U.push(...(r ? [(r[0] + x * r[2]) / ConUI.SW, 1 - (r[1] + (1 - y) * r[3]) / ConUI.SH] : [x, y]), x, y); } I.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3); });
    const g = q.geo = new Q3.BufferGeometry(); g.setAttribute('position', new Q3.Float32BufferAttribute(P, 3)); g.setAttribute('kd', new Q3.Float32BufferAttribute(K, 1)); g.setAttribute('st', new Q3.Float32BufferAttribute(U, 4)); g.setIndex(I); const c = o.cam; c.fov = js.fov; c.aspect = js.asp; c.near = .01; c.far = 20; c.updateProjectionMatrix(); c.position.set(...js.eye); c.up.set(0, 1, 0); c.lookAt(...add(js.eye, js.dir)); c.updateMatrixWorld(); q.B = c.projectionMatrix.clone().multiply(c.matrixWorldInverse); js.M = face(js); q.up = 1;
  }
  // 灯り：時刻ごとの、光の組の強さと色。calm は「視差効果を減らす」の時に、明滅を弱める
  function light(t, u, calm) {
    const go = t - GO, r = sm(0, .07, go), on = i => clamp((t - SCR[i]) / .2, 0, 1), fl = i => { const d = t - SCR[i]; return d < 0 ? 0 : 1 + 1.1 * Math.exp(-d * 13) * calm; }, a = mix(.32, 1, sm(.02, .5, t)) * mix(1, .5, r), rd = sm(OK, OK + .12, t), pu = 1 + .22 * Math.sin((t - OK) * 11) * rd * calm;
    u.cA.value.set(a, a, a); u.cD.value = mix(.95, .62, r); u.red.value = r; u.wv.value = t - KEY; u.on.value.set(on(0), on(1), on(2), on(3)); u.on5.value = on(4); const s = fl(0) * sm(0, .05, t - SCR[0]), q = (fl(1) * .36 + fl(2) * .36 + fl(3) * .28);
    u.cS.value.set(mix(.22, .60, r) * s, mix(.42, .12, r) * s, mix(.50, .09, r) * s); u.cB.value.set(mix(.17, .36, r) * q, mix(.33, .10, r) * q, mix(.38, .08, r) * q); const e = r * (1 - .16 * calm * (.5 + .5 * Math.cos(go * 9))); u.cE.value.set(1.5 * e, .07 * e, .025 * e); const f = (.16 * sm(KEY + .1, KEY + .3, t) + .75 * rd) * pu + 2.6 * r * Math.exp(-Math.max(0, go) * 3.2); u.cF.value.set(f * 1.5, f * .07, f * .03);
  }
  // s：いまのカット（X）と時刻。描けなければ false
  function draw(s, w, h, calm) {
    const r = w / h, fit = B[side(r)], q = fit && fit.up ? fit : Object.values(B).find(v => v.up); if (!q) { want(r); return false; } if (!fit || !fit.up) want(r); const R = W.R, o = rig(), u = o.u, t = Math.min(s.t, T - .001), v = win(q.js.M, r), X = s.X; ring(s.t);
    const k = [w, h, W.aa].join('x'); if (k !== o.key) { o.key = k; rest(); const mk = (a, b, e) => new THREE.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), { type: W.HF, depthBuffer: false, generateMipmaps: false, ...e }); o.rt = mk(w, h, { depthBuffer: true, samples: W.aa }); o.b1 = mk(w >> 2, h >> 2); o.b2 = mk(w >> 2, h >> 2); o.c1 = mk(w >> 4, h >> 4); o.c2 = mk(w >> 4, h >> 4); o.tv = mk(w * .75 | 0, h * .75 | 0, { type: THREE.UnsignedByteType, depthBuffer: false }); u.tL.value = o.tv.texture; }
    // 画面の中身は 1 秒に 30 回描く
    if (s.t < o.ut || s.t - o.ut >= 1 / 30 - .004) { o.ut = s.t; X.o2.main(o.A.g, t, v, live(X, s.t), X); X.o2.rest(o.P.g, t); o.A.x.needsUpdate = o.P.x.needsUpdate = true; }
    if (o.q !== q) { o.q = q; o.m1.geometry = q.geo; u.tA.value = q.amb; u.tD.value = q.btn; u.tG.value = q.g.texture; u.uB.value.copy(q.B); u.kA.value = q.js.k.amb; u.kD.value = q.js.k.btn; u.kG.value.set(q.js.k.scr, q.js.k.sub, q.js.k.alm, q.js.k.fire); }
    light(t, u, calm); u.asp.value = r; u.wn.value.set(...v); u.wo.value = live(X, s.t) ? out((t - WIN) / .1) : 0; const d = sm(DIVE, T, t); u.lc.value = 1 - sm(.1, .6, d); u.br.value.set(1.15 + .5 * sm(0, .05, t - GO) * Math.exp(-Math.max(0, t - GO) * 7) * calm, 1.05);
    const e = pose(q.js, t, r, calm), c = o.C1; c.fov = e.fov; c.aspect = r; c.updateProjectionMatrix(); c.position.set(...e.p); c.up.set(...e.up); c.lookAt(...e.at); c.updateMatrixWorld(); const sh = R.shadowMap.needsUpdate; R.setRenderTarget(o.rt); R.clear(); R.render(o.S1, c); R.shadowMap.needsUpdate = sh;
    const bu = o.bl.uniforms, blur = (a, p, n, cut) => { bu.cut.value = cut; bu.t.value = a; bu.d.value.set(1 / p.width, 0); o.go(o.bl, p); bu.cut.value = 0; bu.t.value = p.texture; bu.d.value.set(0, 1 / n.height); o.go(o.bl, n); }; blur(o.rt.texture, o.b1, o.b2, .18); blur(o.b2.texture, o.c1, o.c2, 0);
    const f = o.fin.uniforms; f.t.value = o.rt.texture; f.b.value = o.b2.texture; f.b2.value = o.c2.texture; f.l.value = o.tv.texture; f.ex.value = 2.3; f.rb.value = .34 * sm(.05, .55, d) * (1 - sm(.8, 1, d)) * calm; f.ca.value = (.02 * Math.exp(-Math.abs(t - GO) * 14) * (t > GO) + .012 * sm(0, .5, d) * (1 - sm(.8, 1, d))) * calm; f.di.value = live(X, s.t) ? calm < 1 ? sm(DIVE, DIVE + .3, t) : sm(T - .085, T - .015, t) : 0; f.tm.value = s.t; f.soft.value = .55 * (1 - sm(.1, .5, t)) * calm; f.fade.value = sm(0, .12, t) * (live(X, s.t) ? 1 : 1 - sm(T - .12, T - .01, t)); f.fl.value = .06 * Math.exp(-Math.max(0, t - GO) * 30) * (t > GO) * calm; /* 発射の瞬間の光。強くすると、室内が白く飛んで、赤へ替わる所が見えない（主画面の光り方は ConUI.fired） */ f.rs.value.set(w * .7 | 0, h * .7 | 0); o.go(o.fin, null); return true;
  }
  // 画面の大きさの描画先を捨てる。1 枚目が終わったら呼び、スマホの GPU の空きを戦闘に残す（次に描く時に、three.js が作り直す）
  const rest = () => { if (G) for (const n of ['rt', 'b1', 'b2', 'c1', 'c2', 'tv']) G[n]?.dispose(); };
  // 窓に映す、次のカットの映像があるか。あれば、その間だけ、ui.js が先に o.tv へ描く（W.live）
  const live = (X, t) => !!(X && X.nx && X.nx.sn && X.nx.sn.k === 'vis') && t > WIN - .05;
  const feed = X => X && X.con && X.sp && X.sp.k === 'con' && G && G.tv && live(X, X.t - (X.dk || 0)) ? G.tv : null;
  return { want, fresh, ready, draw, feed, rest, get any() { return Object.values(B).some(v => v.up); }, ring, pose, win, fovOf, face, T, GO, WIN, DIVE, KEY, SCR, CHK, MAP, NET, AIM, SET, OK, get q() { return G && G.q; } };
})();
