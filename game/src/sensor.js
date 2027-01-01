// センサーの映像と、戦闘指揮所の表示装置の絵を作る。協同攻撃の見せ場（film.js・coop.js）の間だけ、world.js の仕上げに代わって働く。
// ir ：赤外線の映像。粗い解像度で熱さを描き（材質の側は world.js の uIR）、自動の露出、固定の雑音、走査線、信号の乱れを掛ける
// snr：水中の音響の画像。明るさだけを使い、奥から手前へ走査して更新する
// con：戦闘指揮所のコンソールを、席に着いた人の目で見る（console.js）。モニターに crt の絵を映す
// crt：計器の画面。film.js の図を、残光・にじみ・走査線・ガラスの湾曲のある管面に映す
// 字と印は、film.js が 1 枚の canvas（page）に描く。映像と同じ信号に載せるので、乱れも走査線も一緒に掛かる
const Sensor = (() => {
  const T = THREE, { U, clamp } = W, val = v => ({ value: v }), HZ = 24;
  // 「視差効果を減らす」の設定の端末では、乱れと明滅を弱める
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? .3 : 1;
  const fsq = (u, fs) => new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 v;float H(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}\n${fs}` });
  const Q = { s: new T.Scene(), c: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), m: new T.Mesh(new T.PlaneGeometry(2, 2)) }; Q.m.frustumCulled = false; Q.s.add(Q.m);
  const go = (m, t) => { Q.m.material = m; W.R.setRenderTarget(t); W.R.render(Q.s, Q.c); };
  const mk = (w, h, o) => new T.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: W.HF, depthBuffer: false, generateMipmaps: false, ...o }); // 半精度の描画先が使えない端末では 8 ビット（world.js と同じ）。1 を超える熱さは白く飽和する

  // ───────── 材料
  // 露出：画面の 64 点の平均とばらつき。明るい物が入るとすぐ絞り、ゆっくり戻す
  const mAE = fsq({ t: val(null), p: val(null), k: val(1) }, `uniform sampler2D t,p;uniform float k;void main(){float a=0.,b=0.;for(int i=0;i<64;i++){float h=min(texture2D(t,(vec2(float(i-i/8*8),float(i/8))+.5)*.125).r,1.8);a+=h;b+=h*h;}a/=64.;b=sqrt(max(b/64.-a*a,0.));vec2 o=texture2D(p,vec2(.5)).rg;gl_FragColor=vec4(mix(o,vec2(a,b),clamp(vec2(a,b).x>o.x?k*9.:k,0.,1.)),0.,1.);}`);
  // ぼかし。cut より明るい分だけを残す（0 なら全部）
  const mB = fsq({ t: val(null), d: val(new T.Vector2()), cut: val(0) }, `uniform sampler2D t;uniform vec2 d;uniform float cut;vec3 f(vec2 o,float w){vec3 c=min(texture2D(t,v+d*o).rgb,vec3(6.));return max(c-cut,0.)*w;}void main(){gl_FragColor=vec4(f(vec2(0.),.2)+f(vec2(1.4),.18)+f(vec2(-1.4),.18)+f(vec2(3.3),.11)+f(vec2(-3.3),.11)+f(vec2(5.6),.07)+f(vec2(-5.6),.07)+f(vec2(8.4),.04)+f(vec2(-8.4),.04),1.);}`);
  // 信号の乱れ：横へずれる帯と、行ごとの細かい揺れ
  const SYNC = 'float sync(float y,float row,float fr,float z){float k=floor(y*(5.+11.*H(vec2(fr,3.))));return (H(vec2(k,fr))-.5)*step(1.-min(1.,z*1.15),H(vec2(k+7.,fr)))*z*.4+(H(vec2(row,fr+9.))-.5)*z*.045;}';
  const uIr = { t: val(null), b: val(null), h: val(null), e: val(null), uNz: U.uNz, rs: val(new T.Vector2()), tm: val(0), z: val(0), bh: val(0), snr: val(0), asp: val(1), hot: val(0), low: val(1), fix: val(0) };
  const mI = fsq(uIr, `uniform sampler2D t,b,h,e,uNz;uniform vec2 rs;uniform float tm,z,bh,snr,asp,hot,low,fix;${SYNC}
float P(vec2 p){vec3 c=texture2D(t,p).rgb;return min(c.r,2.2);}
void main(){float row=floor(v.y*rs.y),fr=floor(tm*${HZ}.),y=(row+.5)/rs.y;float sx=sync(v.y,row,fr,z)+(H(vec2(row,fr))-.5)*.0011*low;vec2 c=vec2(v.x+sx,fract(y+z*z*.22*sin(fr*1.7))),d=1./rs;
float s=P(c),a=(P(c+vec2(d.x*1.6,0.))+P(c-vec2(d.x*1.6,0.))+P(c+vec2(0.,d.y*1.6))+P(c-vec2(0.,d.y*1.6)))*.25;vec2 E=texture2D(e,vec2(.5)).rg;float cx=floor(c.x*rs.x),x;
if(snr>.5){float g=H(vec2(cx,row)+floor(tm*9.)*vec2(13.,29.)),w=fract(tm*.55),q=1.-v.y,ed=abs(s-a)*1.6;x=(sqrt(max(s,0.))*.95+ed+texture2D(b,c).r*.4)*(.3+1.15*g*g)+.075*g*(.4+.6*v.y);x*=.62+.6*exp(-fract(w-q+1.)*2.6);x+=.2*smoothstep(.01,0.,abs(q-w));}
else{s=min(s,1.7);s+=(s-min(a,1.7))*.75+texture2D(b,c).r*.55+hot;float G=clamp(.2/max(E.y,.05),.62,2.7);x=.43+(s-E.x)*G;x+=(H(vec2(cx,1.))-.5)*.034+(H(vec2(row,fr))-.5)*.03*low+(texture2D(uNz,c*vec2(asp,1.)*.31).b-.5)*.07;x+=(H(vec2(cx,row)+fr*vec2(17.,31.))-.5)*.17*(.5+.5*low)*(1.-.6*clamp(x-.7,0.,1.));x=clamp(x,0.,1.);x=mix(x,x*x*(3.-2.*x),.4);x=mix(x,1.-x,bh);if(H(vec2(cx,row)*1.7+3.)>.99985)x=step(.5,H(vec2(row,cx)));}
float sn=H(vec2(floor(v.x*rs.x*.7),row)+fr*vec2(37.,11.));x=mix(x,sn*sn*.95,smoothstep(.5,1.,z));x*=1.+.05*sin((v.y+tm*.21)*6.2832);
vec2 q=vec2(1.1/rs.x,0.),hp=vec2(v.x+sx*(1.-fix),v.y);vec4 o=texture2D(h,hp)*.6+(texture2D(h,hp+q*.45)+texture2D(h,hp-q*.45))*.2;x=x*.8*(1.-o.a)+1.06*dot(o.rgb,vec3(.3,.5,.2))*(1.-.7*smoothstep(.55,1.,z)*(1.-fix));
x*=1.-(.2-.1*o.a)*(.5+.5*cos(6.2832*v.y*rs.y));vec2 k=v-.5;x*=1.-dot(k,k)*.75*(1.-o.a*.7);x=.022+.95*max(x,0.);vec3 col=snr>.5?vec3(.42,1.,.62)*x+vec3(0.,.012,.01):vec3(.945,1.,.972)*x;gl_FragColor=vec4(col,1.);}`);
  // 残光：前の絵を少しずつ暗くしながら、新しい絵と明るい方を取る
  const mP = fsq({ h: val(null), p: val(null), k: val(0) }, 'uniform sampler2D h,p;uniform float k;void main(){vec3 a=texture2D(h,v).rgb,b=texture2D(p,v).rgb;b=max(b*vec3(k*.86,k,k*.93)-.004,0.);gl_FragColor=vec4(max(a,b),1.);}');
  const uCr = { p: val(null), b: val(null), uNz: U.uNz, rs: val(new T.Vector2()), px: val(new T.Vector2()), tm: val(0), z: val(0), on: val(1), asp: val(1), low: val(1) };
  const mC = fsq(uCr, `uniform sampler2D p,b,uNz;uniform vec2 rs,px;uniform float tm,z,on,asp,low;${SYNC}
void main(){vec2 q=v*2.-1.;q+=q*q.yx*q.yx*vec2(.012,.02);float o=smoothstep(0.,1.,on),op=mix(.006,1.,o*o);q.y/=op;vec2 e=1.-abs(q),u=q*.5+.5;vec2 r=max(vec2(0.),.035-e*vec2(asp,1.)*.5)/.035;float in1=smoothstep(1.,.86,length(r))*step(0.,min(e.x,e.y));
float fr=floor(tm*${HZ}.),row=floor(u.y*rs.y);u.x+=sync(u.y,row,fr,z)+(H(vec2(row,fr))-.5)*.0005*low;
vec3 c=vec3(texture2D(p,u+vec2(px.x*.55,0.)).r,texture2D(p,u).g,texture2D(p,u-vec2(px.x*.55,0.)).b),g=texture2D(b,u).rgb;float l=max(c.r,max(c.g,c.b));
c=c*.9+g*.62;c*=1.-(.3-.16*l)*(.5+.5*cos(6.2832*u.y*rs.y));float m=mod(gl_FragCoord.x,3.);c*=mix(vec3(1.),m<1.?vec3(1.3,.86,.86):m<2.?vec3(.86,1.3,.86):vec3(.86,.86,1.3),.34);
float n=H(vec2(floor(u.x*rs.x*1.6),row)+fr*vec2(19.,7.));c*=1.+(n-.5)*.16;c+=(n-.5)*.016;c*=1.+.03*sin((u.y+tm*.33)*6.2832)+.012*sin(tm*83.)*low;c=mix(c,vec3(.45,.6,.58)*n*n,smoothstep(.45,1.,z)*.8);
c+=vec3(.011,.02,.024)*(1.+.35*texture2D(uNz,v*.6).b);c+=vec3(.5,.62,.66)*(.018*smoothstep(.34,0.,abs(v.y-.92-(v.x-.5)*.06))*smoothstep(.62,.1,abs(v.x-.42)));
vec2 k=v-.5;c*=1.-dot(k,k)*.62;c+=(1.-o)*vec3(.6,.95,.9)*exp(-abs(q.y)*2.5)*1.4*step(on,.98);gl_FragColor=vec4(c*in1,1.);}`);

  // ───────── 器：大きさが変わった時だけ作り直す
  let dead = false, chk = ''; // 描画先を作れない端末では、元の仕上げのまま写す
  let ir = null, ae = null, b1 = null, b2 = null, ph = null, c1 = null, c2 = null, key = '', ck = '', ai = 0, first = 1, phN = 0; const v2 = new T.Vector2();
  // 走査線の数。描く絵の画素の整数倍にそろえて、縞（モアレ）が出ないようにする
  const rows = (w, h) => Math.round(h / Math.max(2, Math.round(Math.min(w, h) / 262)));
  function vessels(w, h) { const n = rows(w, h), m = Math.round(n * w / h * .94), k = m + 'x' + n; if (k === key) return; key = k; for (const q of [ir, b1, b2]) q && q.dispose(); ir = mk(m, n, { depthBuffer: true, samples: 4 }); b1 = mk(m >> 1, n >> 1); b2 = mk(m >> 1, n >> 1); ae ||= [mk(1, 1), mk(1, 1)]; }
  // 字と印を描く 1 枚。短い辺を PX 画素にして、業務用の表示装置なみに粗くする
  const page = document.createElement('canvas'), pg = page.getContext('2d'), PX = 700; let tx = null, pw = 0, pl = 0, fresh = 1;
  function sheet(w, h) { const q = PX / Math.min(w, h), a = Math.round(w * q), b = Math.round(h * q); if (page.width !== a || page.height !== b) { page.width = a; page.height = b; tx && tx.dispose(); tx = null; } pg.setTransform(q, 0, 0, q, 0, 0); return pg; }
  const texture = () => { if (!tx) { tx = new T.CanvasTexture(page); tx.generateMipmaps = false; tx.minFilter = T.LinearFilter; tx.premultiplyAlpha = true; fresh = 1; } if (fresh) { tx.needsUpdate = true; fresh = 0; } return tx; };

  // ───────── いまの映像
  let spec = null, last = null, t0 = 0, jolt = 0, hot = 0, pt = 0;
  // s：{ k 種類, bh 黒が熱い, hz 字の更新の回数, z 乱れ 0〜1（数か関数）, hold 前の絵のまま, on 点き始めてからの割合 }。null で終わり
  function set(s, w, h, dt, draw) {
    const cut = s !== last; if (!s) { last = spec = null; jolt = Math.max(0, jolt - dt * 4); return; } if (cut) { last = s; pt = 1e9; if (!s.hold) first = 1; } spec = s; t0 += dt; pt += dt; jolt = Math.max(0, jolt - dt * 5); hot = Math.max(0, hot - dt * 6); s.t = cut ? 0 : s.t + dt;
    if (pt >= 1 / (s.hz || 15) - .002) { pt = 0; const g = sheet(w, h); g.globalAlpha = 1; g.clearRect(0, 0, w, h); draw(g); fresh = 1; }
  }
  function draw(sc, cam) {
    const R = W.R, s = spec; R.getDrawingBufferSize(v2); const w = v2.x, h = v2.y, z = clamp((typeof s.z === 'function' ? s.z(s.t) : s.z || 0) + jolt, 0, 1), zz = z * calm; if (s.k === 'con') return desk(w, h, s, zz); if (s.k === 'crt') return tube(w, h, s, zz); vessels(w, h);
    const sn = s.k === 'snr'; if (sc && !s.hold) {
      const us = U.uScale.value; R.shadowMap.needsUpdate = false; U.uIR.value = sn ? 0 : 1; U.uScale.value = us * ir.height / h; const rain = W.rain && W.rain.visible ? W.rain : null; if (rain) rain.visible = false;
      try { R.setRenderTarget(ir); R.clear(); if (chk !== key) { chk = key; const gl = R.getContext(); dead = gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE; } R.render(sc, cam); } finally { U.uIR.value = 0; U.uScale.value = us; if (rain) rain.visible = true; }
      const A = ae[ai], N = ae[ai ^= 1]; mAE.uniforms.t.value = ir.texture; mAE.uniforms.p.value = A.texture; mAE.uniforms.k.value = first ? 1 : .045; go(mAE, N); first = 0; draw.e = N;
    }
    if (!draw.e) return; const d = mB.uniforms.d.value; mB.uniforms.cut.value = sn ? 0 : .82; mB.uniforms.t.value = ir.texture; d.set(1 / b1.width, 0); go(mB, b1); mB.uniforms.cut.value = 0; mB.uniforms.t.value = b1.texture; d.set(0, 1 / b1.height); go(mB, b2);
    uIr.t.value = ir.texture; uIr.b.value = b2.texture; uIr.h.value = texture(); uIr.e.value = draw.e.texture; uIr.rs.value.set(ir.width, ir.height); uIr.tm.value = t0 % 97; uIr.z.value = zz; uIr.bh.value = s.bh ? 1 : 0; uIr.snr.value = sn ? 1 : 0; uIr.asp.value = w / h; uIr.hot.value = hot; uIr.low.value = calm; uIr.fix.value = s.lost ? 1 : 0; go(mI, null);
  }
  // コンソールの場面：管面の絵をモニターの絵にして、部屋ごと描く。明るい所のにじみ、粒、周りの暗さを足す
  const mF = fsq({ t: val(null), b: val(null), tm: val(0), fade: val(1), low: val(1) }, 'uniform sampler2D t,b;uniform float tm,fade,low;void main(){vec3 c=texture2D(t,v).rgb,g=texture2D(b,v).rgb;c=c+g*.5;float n=H(floor(v*vec2(1300.,900.))+floor(tm*24.)*vec2(7.,13.));c+=(n-.5)*.03*(.4+.6*low);vec2 k=v-.5;c*=1.-dot(k,k)*1.05;c=max(c,0.)*fade;gl_FragColor=vec4(c,1.);}');
  let mon = null, cs = null, d1 = null, d2 = null, dk = '';
  function desk(w, h, s, z) {
    const a = page.width, b = page.height, q = Math.min(1, 1000 / Math.min(w, h)), cw = Math.round(w * q), ch = Math.round(h * q), k = [a, b, cw, ch].join(); if (k !== dk) { dk = k; for (const o of [mon, cs, d1, d2]) o && o.dispose(); const B = { type: T.UnsignedByteType }; mon = mk(a, b, B); cs = mk(cw, ch, { ...B, depthBuffer: true, samples: 4 }); d1 = mk(cw >> 2, ch >> 2, B); d2 = mk(cw >> 2, ch >> 2, B); }
    tube(w, h, s, z, mon); const R = W.R, c = Con.frame(mon.texture, w / h, s.t, calm); R.setRenderTarget(cs); R.clear(); R.render(c.sc, c.cam);
    const d = mB.uniforms.d.value; mB.uniforms.cut.value = .5; mB.uniforms.t.value = cs.texture; d.set(1.5 / d1.width, 0); go(mB, d1); mB.uniforms.cut.value = 0; mB.uniforms.t.value = d1.texture; d.set(0, 1.5 / d1.height); go(mB, d2);
    mF.uniforms.t.value = cs.texture; mF.uniforms.b.value = d2.texture; mF.uniforms.tm.value = t0 % 97; mF.uniforms.fade.value = clamp(s.t / .22, 0, 1); mF.uniforms.low.value = calm; go(mF, null);
  }
  function tube(w, h, s, z, to = null) {
    const a = page.width, b = page.height, k = a + 'x' + b; if (k !== ck) { ck = k; for (const q of [...ph || [], c1, c2]) q && q.dispose(); ph = [mk(a, b, { type: T.UnsignedByteType }), mk(a, b, { type: T.UnsignedByteType })]; c1 = mk(a >> 1, b >> 1); c2 = mk(a >> 1, b >> 1); }
    const A = ph[phN], N = ph[phN ^= 1]; mP.uniforms.h.value = texture(); mP.uniforms.p.value = A.texture; mP.uniforms.k.value = s.t < .05 ? 0 : .8; go(mP, N);
    const d = mB.uniforms.d.value; mB.uniforms.cut.value = 0; mB.uniforms.t.value = N.texture; d.set(1.2 / c1.width, 0); go(mB, c1); mB.uniforms.t.value = c1.texture; d.set(0, 1.2 / c1.height); go(mB, c2);
    uCr.p.value = N.texture; uCr.b.value = c2.texture; uCr.rs.value.set(rows(w, h) * w / h, rows(w, h)); uCr.px.value.set(1 / a, 1 / b); uCr.tm.value = t0 % 97; uCr.z.value = z; uCr.on.value = s.on ?? 1; uCr.asp.value = w / h; uCr.low.value = calm; go(mC, to);
  }
  W.lens = { get on() { return !!spec && !dead; }, draw };
  return { set, get on() { return spec; }, get calm() { return calm; }, get dead() { return dead; }, jolt: v => { jolt = Math.max(jolt, v); }, burn: v => { hot = Math.max(hot, v); } };
})();
