// 何隻（何機）かの立体を、同じ縮尺で 1 つの場に並べて描く（編隊・大きさ比べ）。
// - 何を並べるかは show(items) で渡す：{ key, model（艦級か機種の ID）, country, tag, sub, at:[x, z] }。並べ方（at）は下の layoutFleet・layoutSize。
//   ここは「どの艦をどこに置くか」を知らないので、自分で組む編隊も同じ口で出せる
// - 形・線の太さは艦級の頁の立体と同じ部品（js/holo-glb.js・js/holo-geom.js）。同じ艦級は形を使い回し、材質だけを 1 隻ごとに持つ（国の色と、距離に合わせた線の太さのため）
// - 色は 1 隻ごとに国の色（js/holo-geom.js の NATION_COLOR）。海は、1 色だけならその色、混ざれば灰
// - 頁を離れたら dispose で描き場ごと捨てる
import { buildHolo, disposeHolo, holoTint, fillMat } from './holo-geom.js';
import { buildGlbHolo, lineLod } from './holo-glb.js';

/** 並べられる数の上限（重さの歯止め） */
export const MAX_ITEMS = 16; // 統幕の発表で立体のある艦は、今までの一番多い回で 15 隻
export const CROWD = 6; // 幅の狭い画面でこれより多く並べるときは、札を短い名（番号まで）にする
/** 海の色が混ざるときの灰 */
const NEUTRAL = [0.78, 0.84, 0.9];

/**
 * 編隊の並び（演出。発表に隊形は書かれていない）。dims：[{ L, B }]（先頭が先導の艦）→ [[x, z]]（m。x は進む向き、z は右舷の側）。
 * 先導の後ろに、左右の列へ交互に、少しずつずらして置く。どの 2 隻も重ならない
 */
export function layoutFleet(dims) {
  if (!dims.length) return [];
  const lanes = dims.length <= 6 ? [1, -1] : [1, -1, 0];
  const lead = dims[0];
  const off = Math.max(70, lead.B * 0.5 + 48);
  const tail = lanes.map((_, i) => -lead.L / 2 - 90 - i * 100);
  return dims.map((d, i) => {
    if (!i) return [0, 0];
    const k = (i - 1) % lanes.length;
    const x = tail[k] - d.L / 2;
    tail[k] = x - d.L / 2 - 110;
    return [x, lanes[k] * off];
  });
}
/** 大きさ比べで間に空ける幅（m）：名前の札が入るだけ。画面の縮尺は長さか奥行きで決まるので、両方から決める */
export const sizeGap = (dims) => Math.max(6, Math.max(0, ...dims.map((d) => d.L)) * 0.2, dims.reduce((n, d) => n + d.B, 0) * 0.13);
/** 大きさ比べの並び：艦尾をそろえ、手前へ順に並べる */
export function layoutSize(dims) {
  const gap = sizeGap(dims);
  let z = 0;
  return dims.map((d) => { z += d.B / 2; const at = [d.L / 2, z]; z += d.B / 2 + gap; return at; });
}
/** 物差しの線の間（m）：一番長い物に合わせる */
export const rulerStep = (max) => (max > 120 ? 100 : max > 45 ? 20 : 10);

const SEA_FS = `uniform vec4 uS[${MAX_ITEMS}];uniform vec4 uSel;uniform vec3 uTint;uniform float uX,uT,uW,uStep,uFar;uniform vec2 uC;varying vec2 p;
float ln(float v,float s,float w){float f=fwidth(v);float d=abs(fract(v/s-.5)-.5)*s;return (1.-smoothstep(w*f,(w+1.)*f,d))*clamp(1.2-f*5./s,0.,1.);}
float hs(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
float ns(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y);}
void main(){
  float far=1.-smoothstep(uFar*.3,uFar,distance(p,uC));
  vec2 g=vec2(p.x+uX,p.y);
  float a=max(max(ln(g.x,uStep,.4),ln(g.y,uStep,.4))*.30,max(ln(g.x,uStep*.2,.2),ln(g.y,uStep*.2,.2))*.085);
  float w=0.;
  if(uW>.01)for(int i=0;i<${MAX_ITEMS};i++){vec4 s=uS[i];if(s.z<1.)continue;
    float hb=s.w*.5,dx=s.x+s.z*.47-p.x,dz=abs(p.y-s.y);
    if(dx>0.&&dx<s.z*5.){float arm=hb*.55*smoothstep(0.,s.z*.25,dx)+dx*.17,wd=2.2+dx*.035;
      float k=exp(-pow((dz-arm)/wd,2.))*exp(-dx/(s.z*1.1));
      w+=k*(.42+.58*smoothstep(.35,.75,ns(vec2((p.x+uX)*.09-dz*.05,dz*.16))));}
    float d2=s.x-s.z*.48-p.x;
    if(d2>0.&&d2<s.z*4.){float b=hb*.5+d2*.022;float k=(1.-smoothstep(b*.55,b,dz))*exp(-d2/(s.z*.8));
      w+=k*(.16+.6*smoothstep(.45,.8,ns(vec2((p.x+uX)*.05,p.y*.42+float(i)*7.))));}
  }
  float r=0.;
  if(uSel.z>1.){vec2 q=(p-uSel.xy)/vec2(uSel.z*.6,uSel.w*.5+uSel.z*.12);float e=length(q);float f=fwidth(e);
    r=(1.-smoothstep(f*.6,f*1.8,abs(e-1.)))*step(.35,fract(atan(q.y,q.x)*3.8197+uT*.25));}
  float v=clamp(a*far*mix(1.7,1.,uW)+w*uW*.8+r*.9,0.,1.);
  gl_FragColor=vec4(mix(vec3(.052)*uTint,vec3(.95)*uTint,v),max(mix(.35,.86,uW)*far+.1,v));
}`;
// 色はもう 1 隻ごとに付いているので、仕上げは明るさ・色のずれ・走査線だけ
const POST_FS = `uniform sampler2D tS;uniform vec3 uTint;uniform float uT,uPR;varying vec2 u;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 M(vec3 c){return c*1.45+vec3(.35)*smoothstep(.72,1.1,max(c.r,max(c.g,c.b)));}
void main(){vec2 c=u-.5;float k=.0008;vec4 a=texture2D(tS,u+vec2(k,0.)),b=texture2D(tS,u),d=texture2D(tS,u-vec2(k,0.));
  vec3 o=mix(vec3(.024,.027,.034)+uTint*.012,M(vec3(a.r,b.g,d.b)),vec3(a.a,b.a,d.a));
  o+=M((a.rgb*a.a+d.rgb*d.a)*.5)*.2;
  o*=.95+.05*sin(gl_FragCoord.y/uPR*3.14159);o+=(h(gl_FragCoord.xy+fract(uT*7.)*100.)-.5)*.04;o*=1.-.45*dot(c,c);gl_FragColor=vec4(o,1.);}`;

const ease = (k) => k * k * (3 - 2 * k);
const lum = (c) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11;

export class FleetStage {
  /**
   * box：描く所の要素、tags：名前の札を置く要素、head：上に重ねた題（その分を空けて収める）、load(ID)：立体の元を読む（js/holo.js の loadModel と同じ返り）、
   * onPick(key)：艦か札が押された、reduce：動きを減らす設定
   */
  constructor({ THREE, doc, win, box, tags, head = null, load, onPick, reduce = false }) {
    Object.assign(this, { T: THREE, doc, win, box, tags, head, load, onPick, reduce });
    const T = THREE;
    const r = new T.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
    r.localClippingEnabled = true;
    this.renderer = r;
    r.domElement.className = 'fl-gl';
    r.domElement.setAttribute('aria-hidden', 'true'); // 名前の札と一覧が同じ中身を伝える
    box.prepend(r.domElement);
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(34, 1, 1, 12000);
    this.scene.add(new T.HemisphereLight(0xdfe8f0, 0x05070a, 0.42));
    for (const [c, p, ...at] of [[0xffffff, 1.35, 70, 110, 95], [0x8fa3b5, 0.45, -90, 40, -70]]) { const l = new T.DirectionalLight(c, p); l.position.set(...at); this.scene.add(l); }
    this.clip = { line: new T.Plane(new T.Vector3(-1, 0, 0), 1e5), fill: new T.Plane(new T.Vector3(-1, 0, 0), 1e5) };
    this.sea = new T.Mesh(new T.PlaneGeometry(12000, 12000), new T.ShaderMaterial({
      transparent: true, depthWrite: false, extensions: { derivatives: true },
      uniforms: { uS: { value: Array.from({ length: MAX_ITEMS }, () => new T.Vector4()) }, uSel: { value: new T.Vector4() }, uTint: { value: new T.Vector3(1, 1, 1) }, uX: { value: 0 }, uT: { value: 0 }, uW: { value: 1 }, uStep: { value: 100 }, uFar: { value: 1700 }, uC: { value: new T.Vector2() } },
      vertexShader: 'varying vec2 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: SEA_FS,
    }));
    this.sea.rotation.x = -Math.PI / 2; this.sea.renderOrder = 10; this.sea.frustumCulled = false;
    this.scene.add(this.sea);
    this.rt = new T.WebGLRenderTarget(4, 4, { samples: 4 });
    this.post = new T.ShaderMaterial({
      uniforms: { tS: { value: this.rt.texture }, uTint: { value: new T.Vector3(1, 1, 1) }, uT: { value: 0 }, uPR: { value: 1 } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: POST_FS,
    });
    this.postScene = new T.Scene();
    this.postCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postScene.add(new T.Mesh(new T.PlaneGeometry(2, 2), this.post));

    this.built = new Map(); // 艦級・機種の ID → 組んだ形（約束）
    this.items = new Map(); // key → 場に置いた 1 隻
    this.order = [];
    this.mode = 'fleet';
    this.sel = null;
    this.view = { at: new T.Vector3(), az: 0.5, el: 0.4, r: 900 };
    this.tween = null;
    this.touched = false;
    this.pr = Math.min(win.devicePixelRatio || 1, 2);
    this.t = { last: 0, clock: 0, sweep: 1, n: 0, n0: 0, slow: 0 };
    this.P = new T.Vector3();
    this.seen = true;
    this.lost = false;
    this.marks = [];
    this.off = [];
    this.listen();
    this.size();
    this.raf = win.requestAnimationFrame((n) => this.tick(n));
  }

  on(target, type, fn, opt) { target.addEventListener(type, fn, opt); this.off.push(() => target.removeEventListener(type, fn, opt)); }

  // ---- 並べる ----

  /** 形を組む（艦級・機種ごとに 1 度）。床に置くための一番下（bottom）も測る */
  model(id) {
    if (!this.built.has(id)) {
      const p = (async () => {
        const data = await this.load(id);
        await new Promise((ok) => this.win.setTimeout(ok, 16)); // 進みの字を描かせてから組む
        if (this.dead) throw new Error('閉じた');
        const b = data.glb ? buildGlbHolo(this.T, data, this.clip) : buildHolo(this.T, data, this.clip);
        const bb = new this.T.Box3();
        for (const o of b.G.children) if (o.isMesh && !o.isLineSegments2 && o.visible) { o.geometry.computeBoundingBox(); bb.union(o.geometry.boundingBox); }
        b.bottom = bb.min.y;
        b.lineGap = Math.max(0.3, Math.min(0.6, b.L * 0.0035));
        return b;
      })();
      p.catch(() => this.built.delete(id));
      this.built.set(id, p);
    }
    return this.built.get(id);
  }

  /** 1 隻分：形は使い回し、材質は国の色を付けて自分の物を持つ */
  instance(b, country) {
    const T = this.T, G = new T.Group(), lines = [], fills = new Map();
    const tint = new T.Vector3(...holoTint(country));
    // 線の加減は全長 55 m ほどの艦で決めてあるので、航空機などの小さい物は細くする（js/holo.js の lineScale と同じ）
    const thin = Math.min(1, b.L / 55);
    for (const o of b.G.children) {
      if (o.isLineSegments2) {
        const s = o.material, l = lum(s.color);
        const m = new T.LineMaterial({ color: 0xffffff, linewidth: s.linewidth, transparent: true, opacity: 0, clippingPlanes: [this.clip.line] });
        m.color = new T.Color(l * tint.x, l * tint.y, l * tint.z);
        m.userData = { op: s.userData.op, gap: s.userData.op === 0.42 ? b.lineGap : 0, thin };
        const n = new T.LineSegments2(o.geometry, m);
        n.renderOrder = 2;
        lines.push({ m, n });
        G.add(n);
      } else if (o.isMesh) {
        let m = fills.get(o.material);
        if (!m) { m = o.material.isMeshPhongMaterial ? this.tinted(o.material, tint) : o.material.clone(); fills.set(o.material, m); }
        const n = new T.Mesh(o.geometry, m);
        n.position.copy(o.position);
        n.visible = o.visible;
        G.add(n);
      }
    }
    return { G, lines, fills: [...fills.values()] };
  }
  /** 面の材質に国の色を付ける（明るさはそのまま） */
  tinted(src, tint) {
    const m = fillMat(this.T, this.clip.fill), base = m.onBeforeCompile;
    m.userData.H = src.userData.H;
    m.color.copy(src.color);
    m.onBeforeCompile = (sh, r) => {
      base(sh, r);
      sh.uniforms.uSide = { value: tint };
      sh.fragmentShader = `uniform vec3 uSide;\n${sh.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor.rgb=uSide*dot(gl_FragColor.rgb,vec3(.3,.59,.11));\n#include <dithering_fragment>')}`;
    };
    return m;
  }

  /**
   * items を並べる。mode：'fleet'（海の上を進む）か 'size'（艦尾をそろえて床に置く）。
   * 読めなかった物は飛ばして返り値（key の並び）で知らせる。次の show が先に来たら、古い方は何もしない。
   * mode と sel は関数でもよい（読み込みの間に変わった分を、並べるときに反映する）
   */
  async show(items, { mode = this.mode, sel = null, intro = false } = {}) {
    const turn = (this.turn = (this.turn ?? 0) + 1);
    const list = items.slice(0, MAX_ITEMS), failed = [];
    const got = await Promise.all(list.map((it) => this.model(it.model).catch(() => { failed.push(it.key); return null; })));
    if (this.dead || turn !== this.turn) return null;
    const first = !this.order.length;
    this.mode = typeof mode === 'function' ? mode() : mode;
    const keep = new Set();
    this.order = [];
    list.forEach((it, i) => {
      const b = got[i];
      if (!b) return;
      let s = this.items.get(it.key);
      if (s && (s.model !== it.model || s.country !== it.country)) { this.drop(s); s = null; }
      if (!s) {
        s = { key: it.key, model: it.model, country: it.country, L: b.L, B: b.B, H: b.H, bottom: b.bottom, ...this.instance(b, it.country), pos: new this.T.Vector2(), from: new this.T.Vector2(), to: new this.T.Vector2(), k: 1, fresh: true, ph: this.items.size * 1.7 + 0.4 };
        s.pivot = new this.T.Group();
        s.pivot.add(s.G);
        this.scene.add(s.pivot);
        this.makeTag(s);
        this.items.set(it.key, s);
      }
      s.name.textContent = it.tag;
      s.tagText = it.tag;
      s.brief = it.brief ?? it.tag;
      s.subText = it.sub ?? '';
      keep.add(it.key);
      this.order.push(s);
    });
    for (const [k, s] of this.items) if (!keep.has(k)) { this.drop(s); this.items.delete(k); }
    // 使わなくなった形は、いくつかを残して捨てる
    const used = new Set(this.order.map((s) => s.model));
    for (const [id, p] of this.built) if (this.built.size > 8 && !used.has(id)) { this.built.delete(id); p.then(disposeHolo, () => {}); }
    const sides = new Set(this.order.map((s) => holoTint(s.country).join()));
    const tint = sides.size === 1 ? holoTint(this.order[0].country) : NEUTRAL;
    this.sea.material.uniforms.uTint.value.set(...tint);
    this.post.uniforms.uTint.value.set(...tint);
    this.size();
    this.arrange({ sel: typeof sel === 'function' ? sel() : sel, sec: first ? 0 : 1.5 });
    if (first && intro && !this.reduce && !this.sel) this.intro();
    return failed;
  }
  /** 編隊 ↔ 大きさ比べ */
  setMode(mode) { this.mode = mode; this.arrange({}); }
  /** 編隊の動き（海・揺れ・視点の漂い）を止める・動かす */
  setStill(on) { this.still = on; this.dirty = true; }
  select(key) { this.sel = key && this.items.has(key) ? key : null; this.touched = false; this.press(); this.go(this.aim(), 1.3); }

  places() { return this.mode === 'fleet' ? layoutFleet(this.order) : layoutSize(this.order); }
  arrange({ sel = null, sec = 1.5 }) {
    const at = this.places();
    this.order.forEach((s, i) => {
      s.to.set(...at[i]);
      if (s.fresh) { s.pos.copy(s.to); if (this.mode === 'fleet' && sec) s.pos.x -= 260; s.fresh = false; }
      s.from.copy(s.pos);
      s.k = this.reduce || !sec ? 1 : 0;
      if (s.k) s.pos.copy(s.to);
      s.small.textContent = this.mode === 'size' ? s.subText : '';
      s.tw = 0;
    });
    this.ruler();
    this.sel = sel && this.items.has(sel) ? sel : null;
    this.press();
    this.touched = false;
    if (this.order.length) this.go(this.aim(), sec);
  }
  ruler() {
    const max = Math.max(1, ...this.order.map((s) => s.L));
    const step = this.mode === 'size' ? rulerStep(max) : 100;
    this.sea.material.uniforms.uStep.value = step;
    this.sea.material.uniforms.uFar.value = Math.max(this.mode === 'size' ? max * 4 : 1700, 200);
    for (const [, d] of this.marks) d.remove();
    this.marks = [];
    if (this.mode !== 'size') return;
    for (let m = 0; m <= max + step * 0.2; m += step) { const d = this.doc.createElement('div'); d.className = 'fl-mark'; d.textContent = m ? `${m} m` : '0'; this.tags.append(d); this.marks.push([m, d]); }
  }
  drop(s) {
    this.scene.remove(s.pivot);
    for (const { m } of s.lines) m.dispose();
    for (const m of s.fills) m.dispose();
    s.tag.remove();
  }
  makeTag(s) {
    const t = this.doc.createElement('button');
    t.type = 'button';
    t.className = 'fl-tag';
    const box = this.doc.createElement('span'), small = this.doc.createElement('small');
    s.name = this.doc.createTextNode('');
    box.append(s.name, small);
    t.append(box);
    t.addEventListener('click', (e) => { if (!e.detail || this.moved < 8) this.onPick?.(s.key); }); // detail が 0：鍵盤で押した
    this.tags.append(t);
    Object.assign(s, { tag: t, face: box, small, tw: 0, th: 0 });
  }
  press() { for (const s of this.order) s.tag.setAttribute('aria-pressed', String(s.key === this.sel)); }

  // ---- 視点 ----

  eye(v, out) { return out.set(Math.cos(v.el) * Math.cos(v.az), Math.sin(v.el), Math.cos(v.el) * Math.sin(v.az)).multiplyScalar(v.r).add(v.at); }
  /** 点の全部が枠（画面の割合）に収まる視点 */
  fit(pts, az, el, box) {
    const T = this.T, c = this.cam.clone(), q = new T.Vector3(), ex = new T.Vector3(), ey = new T.Vector3();
    const v = { az, el, r: 900, at: new T.Vector3() };
    for (const p of pts) v.at.add(p);
    v.at.multiplyScalar(1 / pts.length);
    c.near = 0.1;
    c.updateProjectionMatrix();
    for (let n = 0; n < 50; n++) {
      this.eye(v, c.position);
      c.lookAt(v.at);
      c.updateMatrixWorld();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, behind = false;
      for (const p of pts) {
        q.copy(p).applyMatrix4(c.matrixWorldInverse);
        if (q.z > -v.r * 0.02) behind = true;
        q.applyMatrix4(c.projectionMatrix);
        x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
      }
      if (behind) { v.r *= 1.5; continue; }
      const k = Math.max((x1 - x0) / (box.x1 - box.x0), (y1 - y0) / (box.y1 - box.y0)), th = Math.tan((c.fov * Math.PI) / 360) * v.r;
      ex.setFromMatrixColumn(c.matrixWorld, 0);
      ey.setFromMatrixColumn(c.matrixWorld, 1);
      v.at.addScaledVector(ex, ((x0 + x1 - box.x0 - box.x1) / 2) * th * c.aspect).addScaledVector(ey, ((y0 + y1 - box.y0 - box.y1) / 2) * th);
      v.r *= 1 + (k - 1) * 0.7;
    }
    return v;
  }
  corners(s, x, z) {
    const h = this.mode === 'size' ? s.H - s.bottom : s.H;
    return [-0.5, 0.5].flatMap((a) => [-0.5, 0.5].flatMap((b) => [0, 0.55].map((k) => new this.T.Vector3(x + a * s.L, k * h, z + b * s.B))));
  }
  aim() {
    const at = this.places(), tall = this.W / this.H < 1.1;
    // 上は題と札の分、大きさ比べの下は物差しの字の分を空ける
    const size = this.mode === 'size', head = (this.head?.offsetHeight ?? 60) + (size && !this.sel ? 24 : 66);
    const f = { x0: -0.86, x1: 0.86, y0: size && !this.sel ? -0.8 : -0.88, y1: Math.max(0.1, 1 - (2 * head) / this.H) };
    if (this.sel) { const i = this.order.findIndex((s) => s.key === this.sel); return this.fit(this.corners(this.order[i], ...at[i]), tall ? 0.72 : 1, tall ? 0.36 : 0.24, f); }
    const pts = this.order.flatMap((s, i) => this.corners(s, ...at[i]));
    if (this.mode === 'fleet') return this.fit(pts, tall ? 0.36 : 0.68, tall ? 0.5 : 0.3, { ...f, x0: -0.8, x1: 0.78 });
    return this.fit([...pts, new this.T.Vector3(0, 0, Math.max(...pts.map((p) => p.z)) + sizeGap(this.order))], Math.PI / 2, tall ? 0.85 : 0.62, f);
  }
  go(v, sec) {
    if (this.reduce || !sec) { Object.assign(this.view, v, { at: v.at.clone() }); this.tween = null; this.dirty = true; return; }
    let d = v.az - this.view.az;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.tween = { a: { ...this.view, at: this.view.at.clone() }, b: v, d, t: 0, sec };
  }
  /** 始まり：先頭の艦の低い所から引きながら、艦尾から描き出す */
  intro() {
    const v = { ...this.view, at: this.view.at.clone() }, s = this.order[0];
    if (this.mode === 'fleet') { Object.assign(this.view, { az: v.az - 0.55, el: 0.12, r: v.r * 0.55 }); this.view.at.set(s.pos.x + s.L * 0.13, 10, s.pos.y); this.go(v, 3.2); }
    this.t.sweep = 0;
    this.span = [Math.min(...this.order.map((o) => o.to.x - o.L / 2)) - 10, Math.max(...this.order.map((o) => o.to.x + o.L / 2)) + 10];
    this.clip.line.constant = this.clip.fill.constant = this.span[0];
  }

  // ---- 指・マウス・鍵盤 ----

  listen() {
    const { box, win } = this, pts = new Map();
    let pinch = 0, onTag = false;
    this.moved = 0;
    this.on(box, 'pointerdown', (e) => {
      if (e.button) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) this.moved = 0;
      pinch = 0;
      onTag = !!e.target.closest?.('button');
    });
    this.on(win, 'pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      if (e.pointerType === 'mouse' && !e.buttons) { pts.delete(e.pointerId); return; }
      const dx = e.clientX - p[0], dy = e.clientY - p[1], v = this.view;
      this.moved += Math.hypot(dx, dy);
      p[0] = e.clientX; p[1] = e.clientY;
      if (this.moved < 8) return;
      this.touched = true; this.tween = null;
      if (pts.size === 1) { v.az += dx * 0.007; v.el += dy * 0.006; } else {
        const [a, b] = [...pts.values()], d = Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
        if (pinch) v.r *= pinch / d;
        pinch = d;
        // 2 本指で海の上をずらす（指 1 本ずつの動きが来るので半分ずつ）
        const k = (v.r * Math.tan((this.cam.fov * Math.PI) / 360)) / this.H, s = Math.sin(v.az), c = Math.cos(v.az);
        v.at.x -= (dx * s + dy * c) * k; v.at.z += (dx * c - dy * s) * k;
      }
      this.limit();
    });
    const up = (e) => {
      if (!pts.delete(e.pointerId)) return;
      pinch = 0;
      if (e.type === 'pointerup' && this.moved < 8 && !onTag && !pts.size) this.tap(e.clientX, e.clientY);
    };
    this.on(win, 'pointerup', up);
    this.on(win, 'pointercancel', up);
    this.on(box, 'wheel', (e) => { e.preventDefault(); this.touched = true; this.tween = null; this.view.r *= Math.exp(Math.max(-120, Math.min(120, e.deltaY)) * 0.0015); this.limit(); }, { passive: false });
    this.on(box, 'keydown', (e) => {
      const k = { ArrowLeft: [-0.15, 0, 1], ArrowRight: [0.15, 0, 1], ArrowUp: [0, 0.1, 1], ArrowDown: [0, -0.1, 1], '+': [0, 0, 0.85], '=': [0, 0, 0.85], '-': [0, 0, 1 / 0.85] }[e.key];
      if (!k || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      this.touched = true; this.tween = null;
      this.view.az += k[0]; this.view.el += k[1]; this.view.r *= k[2];
      this.limit();
    });
    const cv = this.renderer.domElement;
    this.on(cv, 'webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    this.on(cv, 'webglcontextrestored', () => { this.lost = false; this.dirty = true; });
    if (win.ResizeObserver) { this.ro = new win.ResizeObserver(() => { const w = this.W, h = this.H; this.size(); if ((w !== this.W || h !== this.H) && this.order.length && !this.touched) this.go(this.aim(), this.tween ? 1 : 0); }); this.ro.observe(box); }
    // 画面の外に送られている間は描かない
    if (win.IntersectionObserver) { this.io = new win.IntersectionObserver((es) => { this.seen = es[es.length - 1].isIntersecting; }); this.io.observe(box); }
  }
  limit() {
    const v = this.view, far = Math.max(400, ...this.order.map((s) => Math.abs(s.to.x) + s.L));
    v.el = Math.min(1.45, Math.max(0.05, v.el));
    v.r = Math.min(far * 5, Math.max(this.nearest(), v.r));
    v.at.x = Math.max(-far * 1.2, Math.min(far * 1.2, v.at.x));
    v.at.z = Math.max(-far, Math.min(far, v.at.z));
    this.dirty = true;
  }
  /** 一番寄れる距離：小さい物（航空機など）を比べるときは近くまで寄れる */
  nearest() { return Math.max(4, Math.min(60, Math.min(...this.order.map((s) => s.L), 200) * 0.4)); }
  tap(x, y) {
    const T = this.T, b = this.box.getBoundingClientRect(), ray = new T.Raycaster(), hit = new T.Vector3();
    let best = null, near = Infinity;
    ray.setFromCamera(new T.Vector2(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2), this.cam);
    for (const s of this.order) {
      const h = this.mode === 'size' ? s.H - s.bottom : s.H;
      const q = new T.Box3(new T.Vector3(s.pos.x - s.L / 2, 0, s.pos.y - s.B / 2), new T.Vector3(s.pos.x + s.L / 2, h * 0.7, s.pos.y + s.B / 2));
      if (ray.ray.intersectBox(q, hit)) { const d = hit.distanceTo(this.cam.position); if (d < near) { near = d; best = s.key; } }
    }
    if (best) this.onPick?.(best);
  }

  // ---- 描く ----

  size() {
    const { box, renderer: r, rt, pr } = this;
    this.W = box.clientWidth || 1;
    this.H = box.clientHeight || 1;
    r.setPixelRatio(pr);
    r.setSize(this.W, this.H, false);
    rt.setSize(Math.max(1, Math.round(this.W * pr)), Math.max(1, Math.round(this.H * pr)));
    this.post.uniforms.uPR.value = pr;
    this.cam.aspect = this.W / this.H;
    this.cam.fov = this.W < this.H ? 40 : 32;
    this.cam.updateProjectionMatrix();
    for (const s of this.items.values()) for (const { m } of s.lines) m.resolution.set(this.W, this.H);
    this.dirty = true;
  }
  /** 並べ替え・寄り・描き出しが済んで、動く物が残っていないか */
  settled() { return !this.tween && this.t.sweep === 1 && this.order.every((s) => s.k === 1) && Math.abs(this.sea.material.uniforms.uW.value - (this.mode === 'fleet' ? 1 : 0)) < 0.003; }
  tick(now) {
    if (this.dead) return;
    this.raf = this.win.requestAnimationFrame((n) => this.tick(n));
    const t = this.t;
    if (this.lost || !this.order.length || this.doc.hidden || !this.seen) { t.last = t.n0 = now; t.n = 0; return; }
    // 動きを減らす設定と、止めて落ち着いた後は、変わったときだけ描く
    if (!this.dirty && (this.reduce || (this.still && this.settled()))) { t.last = t.n0 = now; t.n = 0; return; }
    this.dirty = false;
    const dt = Math.min(0.05, Math.max(0, (now - t.last) / 1000));
    t.last = now;
    if (!this.reduce && !this.still) t.clock += dt;
    this.step(dt);
    this.draw();
    this.labels();
    this.pace(now);
  }
  /** 重い端末では、描く細かさを段々に下げる（毎秒 28 コマを 3 秒続けて切ったら 1 段） */
  pace(now) {
    const t = this.t;
    t.n++;
    if (now - t.n0 <= 1000) return;
    const fps = (t.n * 1000) / (now - t.n0);
    t.n = 0; t.n0 = now;
    t.slow = !this.reduce && fps < 28 ? t.slow + 1 : 0;
    if (t.slow < 3) return;
    t.slow = 0;
    if (this.pr > 1) { this.pr = Math.max(1, this.pr - 0.5); this.size(); } else this.lite = true; // 最後は面の上の細い線をやめる
  }
  step(dt) {
    const { view: v, t } = this, U = this.sea.material.uniforms, fleet = this.mode === 'fleet';
    if (this.tween) {
      const w = this.tween, { a, b } = w;
      w.t = Math.min(1, w.t + dt / w.sec);
      const k = ease(w.t);
      v.at.lerpVectors(a.at, b.at, k);
      v.az = a.az + w.d * k; v.el = a.el + (b.el - a.el) * k; v.r = a.r + (b.r - a.r) * k;
      if (w.t === 1) this.tween = null;
    } else if (!this.touched && !this.reduce && !this.still && fleet) v.az += dt * 0.035 * Math.cos(t.clock * 0.16);
    const q = this.reduce ? 1 : Math.min(1, dt * 3);
    U.uW.value += ((fleet ? 1 : 0) - U.uW.value) * q;
    // 進む：海の線と航跡を後ろへ流す。止めるときは線を物差しの 0 に合わせる
    if (fleet) U.uX.value = (U.uX.value + (this.reduce || this.still ? 0 : dt * 12)) % 10000;
    else { const m = Math.round(U.uX.value / U.uStep.value) * U.uStep.value; U.uX.value += (m - U.uX.value) * q; }
    U.uSel.value.z = 0;
    const f = this.reduce ? 0 : U.uW.value;
    this.order.forEach((s, i) => {
      s.k = Math.min(1, s.k + dt / 1.5);
      s.pos.lerpVectors(s.from, s.to, ease(s.k));
      const lift = -s.bottom * (1 - U.uW.value); // 大きさ比べでは底を床にそろえる（水面下も見える）
      s.pivot.position.set(s.pos.x, lift + Math.sin(t.clock * 0.8 + s.ph) * 0.35 * f, s.pos.y);
      s.pivot.rotation.set(Math.sin(t.clock * 0.55 + s.ph) * 0.008 * f, 0, Math.sin(t.clock * 0.7 + s.ph * 2) * 0.0035 * f);
      U.uS.value[i].set(s.pos.x, s.pos.y, s.L, Math.min(s.B, s.L * 0.13));
      if (s.key === this.sel) U.uSel.value.set(s.pos.x, s.pos.y, s.L, s.B);
    });
    for (let i = this.order.length; i < MAX_ITEMS; i++) U.uS.value[i].z = 0;
    if (t.sweep < 1) {
      t.sweep = Math.min(1, t.sweep + dt / 2.4);
      this.clip.line.constant = this.clip.fill.constant = t.sweep === 1 ? 1e5 : this.span[0] + (this.span[1] - this.span[0]) * ease(t.sweep);
    }
    U.uC.value.set(v.at.x, v.at.z);
    U.uT.value = this.post.uniforms.uT.value = t.clock;
  }
  draw() {
    const { cam, view: v, renderer: r, H } = this;
    this.eye(v, cam.position);
    cam.lookAt(v.at);
    cam.near = Math.max(0.3, Math.min(v.r * 0.12, cam.position.y * 0.5));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const th = 2 * Math.tan((cam.fov * Math.PI) / 360);
    for (const s of this.order) {
      const x = Math.min(s.pos.x + s.L / 2, Math.max(s.pos.x - s.L / 2, cam.position.x));
      const ppm = H / (th * Math.max(1, this.P.set(x, 0, s.pos.y).distanceTo(cam.position)));
      for (const { m, n } of s.lines) {
        const l = lineLod(ppm * m.userData.thin, m.userData.gap);
        m.opacity = this.lite && m.userData.gap ? 0 : m.userData.op * l.op;
        m.linewidth = l.w;
        n.visible = m.opacity > 0.01;
      }
    }
    r.setClearColor(0, 0);
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, cam);
    r.setRenderTarget(null); r.render(this.postScene, this.postCam);
  }
  project(x, y, z) { const p = this.P.set(x, y, z).project(this.cam); return [((p.x + 1) / 2) * this.W, ((1 - p.y) / 2) * this.H, p.z < 1]; }
  /** 名前の札：編隊では艦の上に柱を立てて、大きさ比べでは艦の手前（艦尾の側）に置く */
  labels() {
    const { W, order } = this, size = this.mode === 'size' && !this.sel, done = [], crowd = order.length > CROWD && W < 640;
    const aside = size && (crowd || this.H < 420); // 混み合う・背の低い画面では、札を艦の手前でなく艦尾の外に置く
    const roof = this.head ? this.head.offsetHeight - 16 : 0; // 題の文字の下の端。札はここより上に出さない
    for (const s of order) {
      const name = crowd && s.key !== this.sel ? s.brief : s.tagText;
      const look = `${name}|${size}|${aside}`; // 見た目が変わったら幅を測り直す
      if (s.look !== look) { s.look = look; s.name.textContent = name; s.tag.classList.toggle('side', size); s.tag.classList.toggle('tight', aside); s.tw = 0; }
    }
    for (const s of order) if (!s.tw) { s.tw = s.face.offsetWidth; s.th = s.face.offsetHeight; }
    const top = (s) => (this.mode === 'size' ? s.H - s.bottom : s.H) * 0.8;
    const rows = order.map((s) => {
      if (size) { const [x, y, ok] = this.project(s.pos.x - s.L / 2, 0, s.pos.y + (aside ? 0 : s.B / 2)); return { s, x: Math.max(6, Math.min(aside ? x - s.tw - 6 : x, W - s.tw - 6)), y: aside ? y - s.th / 2 - 3 : y, ok, side: true }; }
      const [x, y, ok] = this.project(s.pos.x, top(s), s.pos.y);
      return { s, x, y, ok, side: false };
    }).sort((a, b) => b.y - a.y);
    for (const { s, x, y, ok, side } of rows) {
      const st = s.tag.style, w = s.tw, h = s.th;
      if (side) {
        st.visibility = ok && y + 3 > roof ? '' : 'hidden';
        st.transform = `translate(${x.toFixed(1)}px,${(y + 3).toFixed(1)}px)`;
        st.setProperty('--stem', '0px'); st.setProperty('--dx', '0px');
        continue;
      }
      let stem = 26;
      const dx = Math.min(0, W - 8 - (x + w));
      // 先に置いた札に重なる間は、その上へ柱を延ばす
      for (let hit = true, k = 0; hit && k <= done.length; k++) {
        hit = false;
        for (const [a, b, c, d] of done) if (x + dx < c && x + dx + w > a && y - stem - h < d && y - stem > b) { stem = y - b + 6; hit = true; }
      }
      // 題に重なる札は柱を縮め、それでも入らなければ出さない（名前は下の一覧にある）
      let fits = true;
      if (y - stem - h < roof) {
        stem = y - h - roof;
        fits = stem >= 0 && !done.some(([a, b, c, d]) => x + dx < c && x + dx + w > a && roof < d && roof + h > b);
      }
      const seen = ok && fits && x > -20 && x < W + 20;
      if (seen) done.push([x + dx, y - stem - h, x + dx + w, y - stem]);
      st.visibility = seen ? '' : 'hidden';
      st.transform = `translate(${x.toFixed(1)}px,${(y - stem - h).toFixed(1)}px)`;
      st.setProperty('--stem', `${stem.toFixed(0)}px`); st.setProperty('--dx', `${dx.toFixed(0)}px`);
    }
    if (!this.marks.length) return;
    const last = order[order.length - 1], z = last.to.y + last.B / 2 + sizeGap(order) * 0.9;
    for (const [m, d] of this.marks) {
      d.hidden = !size;
      if (size) { const [x, y] = this.project(m, 0, z); d.style.transform = `translate(${Math.min(W - 46, x + 3).toFixed(1)}px,${y.toFixed(1)}px)`; }
    }
  }

  dispose() {
    if (this.dead) return;
    this.dead = true;
    this.win.cancelAnimationFrame(this.raf);
    for (const f of this.off) f();
    this.ro?.disconnect();
    this.io?.disconnect();
    for (const s of this.items.values()) this.drop(s);
    for (const [, d] of this.marks) d.remove();
    for (const p of this.built.values()) p.then(disposeHolo, () => {});
    this.sea.geometry.dispose(); this.sea.material.dispose(); this.post.dispose(); this.rt.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
    this.renderer.domElement.remove();
  }
}
