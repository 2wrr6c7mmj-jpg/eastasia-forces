// 艦級の立体（ホログラム）を描く。艦級の節の写真の上（js/profile.js の holoHtml）と、押すと開く拡大の枠に出す。
// - 描く道具（three.js）は、最初の立体が見えてきたときに 1 度だけ読む（公開の出力の vendor/three.<hash>.js。外の CDN は使わない）
// - 艦級に .glb（glTF。js/holo-glb.js）があれば、見えてきた節の分だけ読んで、今の組み立てと同じ見た目で出す（glTF の読み込みも、そのときだけ vendor/gltf.<hash>.js から読む）。
//   読めなかったら（道具・.glb のどちらでも）、艦級ごとの JSON からの今の組み立てに戻る。出典の欄は .glb を使ったときだけ .glb の分に替える
// - データは艦級ごとの小さな JSON（holo/<艦級>.<hash>.json）で、見えてきた節の分だけ読む
// - WebGL の描き場は 1 つだけ作り、節の立体は描いた絵を節の canvas に写す（節がいくつあっても WebGL の数は増えない）。
//   見えなくなった節の canvas は空にしてメモリを返し、また見えたら描き直す
// - 節の立体は横になぞると回る（縦のなぞりは頁の送り。マウスは縦にも回る）。押すと画面いっぱいの枠で開き、指で回す・2 本指で拡大縮小と移動
// - 動きを減らす設定（prefers-reduced-motion）では、立ち上げの動き・自動の回転・ちらつきを出さない
// - 描けない端末（WebGL が無い・道具を読めない）では、側面図があれば側面図に替える。WebGL の有無は道具を読む前に確かめる。
//   替えて高さが変わった分は、長い頁の節を描いたときと同じ決まり（js/scroll.js の scrollDelta）で送り直し、見ている所を動かさない
// - WebGL の描き場が失われたら（webglcontextlost）描くのを止め、戻ったら（webglcontextrestored）描き場と描いた印を捨てて描き直す
import { buildHolo, disposeHolo, holoTint } from './holo-geom.js';
import { buildGlbHolo } from './holo-glb.js';
import { profileHtml, profileSvg, INLINE_RATIO, isLocalGlb, isLocalHolo } from './profile.js';
import { scrollDelta } from './scroll.js';
import { Lit } from './lit3d.js';
import { mountLit } from './lit-panel.js';
import { buildDeck, disposeDeck } from './deck3d.js';

/** 組んだ立体を覚えておく数（なぞるたびに組み直さない。多すぎるとメモリを使う） */
export const KEEP_BUILT = 4;
/** 斜め上から見る向き（艦の長さ 180 m のときの、見る所からの距離・横の角・上からの角） */
const ISO = { r: 241, az: Math.atan2(172, 158), el: 0.32 };
/** 縦長の画面で開いたときの向き：艦首を手前にして、縦に長く見せる（dir は見る所からの向き） */
const TALL_DIR = [150, 120, 58];
/** 横長の画面で開いたときの向き */
const WIDE_DIR = [158, 82, 172];
/** 節の立体の、上下の角の限り（マウスで上下に回すとき。海面の下へは行かない） */
const EL_MIN = 0.03, EL_MAX = 1.45;
/** 横になぞったときの回り方（1 px あたりの角度） */
export const DRAG_RAD_PER_PX = 0.012;
/** 矢印キー 1 回の回り方 */
export const KEY_RAD = Math.PI / 12;
/** なぞりと見なす動きの大きさ（px） */
export const DRAG_SLOP = 8;

const reduced = (win) => !!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const saveData = (win) => !!win.navigator?.connection?.saveData;

// ---- 読み込み ----
/** この端末で WebGL を使えるか（道具を読む前に確かめる） */
export function hasWebGL(doc = document) {
  try {
    const c = doc.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

let threeP = null;
/** 描く道具を読む（1 度だけ。読めなければ次に要るとき読み直す） */
export function loadThree(src, doc = document, win = window) {
  if (win.THREE?.LineSegments2) return Promise.resolve(win.THREE);
  threeP ??= new Promise((res, rej) => {
    if (!/^vendor\/three\.[0-9a-f]{8}\.js$/.test(src ?? '')) { threeP = null; rej(new Error('描く道具の道筋が不正')); return; }
    const s = doc.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => (win.THREE?.LineSegments2 ? res(win.THREE) : (threeP = null, rej(new Error('描く道具を読めない'))));
    s.onerror = () => { threeP = null; rej(new Error('描く道具を読めない')); };
    doc.head.appendChild(s);
  });
  return threeP;
}
let gltfP = null;
/** glTF の読み込み部品を読む（three の後に 1 度だけ。.glb のある艦級が見えたときだけ） */
export function loadGltf(src, doc = document, win = window) {
  if (win.THREE?.GLTFLoader) return Promise.resolve(win.THREE);
  gltfP ??= new Promise((res, rej) => {
    if (!/^vendor\/gltf\.[0-9a-f]{8}\.js$/.test(src ?? '')) { gltfP = null; rej(new Error('glTF の道具の道筋が不正')); return; }
    const s = doc.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => (win.THREE?.GLTFLoader ? res(win.THREE) : (gltfP = null, rej(new Error('glTF の道具を読めない'))));
    s.onerror = () => { gltfP = null; rej(new Error('glTF の道具を読めない')); };
    doc.head.appendChild(s);
  });
  return gltfP;
}
const glbP = new Map();
/** .glb を読んで形にする（{glb: scene}）。読めなければ失敗（次に見えたとき読み直す） */
function loadGlb(path, THREE) {
  if (!glbP.has(path)) {
    const p = fetch(path).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
      .then((buf) => new Promise((res, rej) => new THREE.GLTFLoader().parse(buf, '', (g) => res({ glb: g.scene }), rej)));
    p.catch(() => glbP.delete(path));
    glbP.set(path, p);
  }
  return glbP.get(path);
}
/** 艦級の立体の元を読む：.glb があれば .glb（{glb}）、無い・読めないときは今の艦級ごとの JSON */
export async function loadModel(h, viewerP) {
  if (h.glb && isLocalGlb(h.glb.path) && ctx.db.holoGltf) {
    try {
      const THREE = (await viewerP).T;
      await loadGltf(ctx.db.holoGltf, ctx.doc, ctx.win);
      return await loadGlb(h.glb.path, THREE);
    } catch { /* 今の組み立てに戻る */ }
  }
  if (!isLocalHolo(h.data)) throw new Error('立体を読めない'); // 航空機は .glb だけで、戻る先の組み立てが無い
  return loadData(h.data);
}
/** 出典の欄を、.glb を使ったとき（used）だけ .glb の分に替える（既定は今の欄。.glb の無い艦級には欄の入れ物が無い） */
export function setGlbCaption(root, used) {
  for (const e of root?.querySelectorAll?.('[data-glb-std]') ?? []) e.hidden = used;
  for (const e of root?.querySelectorAll?.('[data-glb]') ?? []) e.hidden = !used;
}
const dataP = new Map();
function loadData(path) {
  if (!dataP.has(path)) {
    const p = fetch(path).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
    p.catch(() => dataP.delete(path)); // 読めなかったら次に見えたとき読み直す
    dataP.set(path, p);
  }
  return dataP.get(path);
}

/** 画面の大きさを決める長さ（m）。小さな艇は 40 m として小さく見せ、航空機は 1 機で画面いっぱいに見せる（幅の広い機体は翼や回転翼の先が切れないだけ離れる） */
const viewLen = (b) => (b.aircraft ? Math.max(b.L * 1.02, Math.hypot(b.L, b.B) * 0.88) : Math.max(b.L, 40));

/** 航空機の線を、艦と同じ見え方にそろえる比。線の加減（lineLod）は全長 55 m ほどの艦で決めてあり、10〜20 m の機体では、いつも一番太く濃い線になって形が潰れる */
export const lineScale = (b) => (b.aircraft ? Math.min(1, b.L / 55) : 1);

/** 形の外側の点（どの向きから見ても輪郭に出る頂点）。機体が画面に収まる距離を、箱の角でなく実際の形で決めるのに使う */
export function outerPoints(b) {
  if (b.outer) return b.outer;
  const dirs = [];
  for (let e = -2; e <= 2; e++) for (let a = 0; a < 24; a++) { const el = (e * Math.PI) / 6, az = (a * Math.PI) / 12; dirs.push([Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)]); }
  const best = dirs.map(() => [-Infinity, null]);
  for (const o of b.G.children) {
    if (!o.isMesh) continue;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      for (let j = 0; j < dirs.length; j++) { const d = dirs[j], v = d[0] * x + d[1] * y + d[2] * z; if (v > best[j][0]) best[j] = [v, [x, y, z]]; }
    }
  }
  return (b.outer = best.map((q) => q[1]).filter(Boolean));
}

// ---- 描き場（1 つだけ） ----
const POST_FS = `uniform sampler2D tS,tH;uniform vec3 uTint;uniform float uT,uGl,uGY,uPR,uHi,uDim;uniform vec2 uRes;varying vec2 vUv;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec4 S(vec2 u){return texture2D(tS,u);}
vec3 M(vec3 c){return vec3(dot(c,vec3(.3,.59,.11)))*uTint*1.45;}
void main(){
  vec2 c=vUv-.5;vec2 uv=.5+c*(1.+.035*dot(c,c));
  float tear=step(abs(uv.y-uGY),.03)*uGl;uv.x+=tear*.03*sin(uT*90.);float tear2=step(abs(uv.y-fract(uGY+.37)),.012)*uGl;uv.x-=tear2*.02;
  uv.x+=(h(vec2(floor(uv.y*uRes.y/(2.*uPR)),floor(uT*30.)))-.5)*.0008*(1.+uGl*14.);
  float ca=(.0008+uGl*.0048);
  vec4 a=S(uv+vec2(ca,0.)),b=S(uv),d=S(uv-vec2(ca,0.));
  vec3 bg=vec3(.024,.027,.034)+uTint*.012;
  vec3 col=mix(bg,M(vec3(a.r,b.g,d.b)),vec3(a.a,b.a,d.a));
  col+=M((a.rgb*a.a+d.rgb*d.a)*.5)*.22;
  vec4 gh=S(uv+vec2(.007,0.));col+=M(gh.rgb)*gh.a*.06;
  if(uDim>0.){ // 光る装備（js/lit3d.js）：艦を暗くして、選んだ部分の絵とにじみを重ねる
    col*=1.-.58*uDim;
    vec4 k=texture2D(tH,uv);vec2 px=uPR/uRes;vec3 gl=vec3(0.);
    for(int i=0;i<8;i++){float a=float(i)*.785398;vec2 o=vec2(cos(a),sin(a))*px;gl+=texture2D(tH,uv+o*3.5).rgb+texture2D(tH,uv+o*8.).rgb*.6;}
    col=col*(1.-k.a*uDim)+k.rgb*uHi+gl*.045*uHi*(1.-k.a*.7);
  }
  col*=.94+.06*sin(gl_FragCoord.y/uPR*3.14159);
  col*=.93+.07*h(vec2(floor(uT*20.),3.1))-uGl*.12*h(vec2(floor(uT*60.),7.));
  col+=(h(gl_FragCoord.xy+fract(uT*7.)*100.)-.5)*(.05+uGl*.05);
  col*=1.-.42*dot(c,c);
  gl_FragColor=vec4(col,1.);}`;

export class Viewer {
  constructor(THREE) {
    this.T = THREE;
    const r = new THREE.WebGLRenderer({ antialias: false, alpha: false, preserveDrawingBuffer: true });
    r.localClippingEnabled = true;
    this.renderer = r;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { samples: 4 }); // 細い線と小さい部品がつぶれないよう、1 画素を 4 点で描く（WebGL2 のとき）
    this.post = new THREE.ShaderMaterial({
      uniforms: { tS: { value: this.rt.texture }, tH: { value: null }, uHi: { value: 0 }, uDim: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uT: { value: 3 }, uGl: { value: 0 }, uGY: { value: 0.5 }, uRes: { value: new THREE.Vector2(1, 1) }, uPR: { value: 1 } },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: POST_FS, depthTest: false, depthWrite: false,
    });
    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));
    const scene = new THREE.Scene();
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.5, 6000);
    scene.add(new THREE.HemisphereLight(0xdfe8f0, 0x05070a, 0.42));
    const d = new THREE.DirectionalLight(0xffffff, 1.35); d.position.set(70, 110, 95); scene.add(d);
    const d2 = new THREE.DirectionalLight(0x8fa3b5, 0.45); d2.position.set(-90, 40, -70); scene.add(d2);
    // 海面の下から見るときだけ点ける明かり（船底を見せる）
    this.under = new THREE.DirectionalLight(0xffffff, 0); this.under.position.set(40, -110, 60); scene.add(this.under);
    // 海面：暗い面で水線より下を沈める
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), new THREE.MeshBasicMaterial({ color: 0x0a0e13, transparent: true, opacity: 0.86, depthWrite: false }));
    sea.rotation.x = -Math.PI / 2; sea.renderOrder = 10; scene.add(sea);
    // 立ち上げで艦尾から描き出す切り口（ふだんは切らない）
    this.clip = { line: new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1e5), fill: new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1e5) };
    this.built = new Map();
    this.cur = null;
    this.grid = null;
    this.size = '';
    this.target = new THREE.Vector3();
    this.lit = null; // 光る装備（拡大の枠で最初に使うときに作る）
    this.deck = null; // 甲板の艦載機（拡大の枠の間だけ。節の図には載せない）
  }
  /** 光る装備の描く側 */
  litOf() {
    if (!this.lit) { this.lit = new Lit(this); this.post.uniforms.tH.value = this.lit.rt.texture; if (this.css) this.lit.setSize(...this.css); }
    return this.lit;
  }

  /** 甲板の艦載機を置く（js/deck3d.js）。file が無ければ片づける */
  setDeck(file) {
    if (this.deck) { this.scene.remove(this.deck.G); disposeDeck(this.deck); this.deck = null; }
    if (!file || !this.cur?.glb) return null;
    this.deck = buildDeck(this.T, file, this.cur.G.userData.cx, this.clip);
    for (const m of this.deck.mats) m.resolution.set(this.css?.[0] ?? 1, this.css?.[1] ?? 1);
    this.scene.add(this.deck.G);
    return this.deck;
  }
  /** いま場にある線の材質（艦と、甲板の艦載機） */
  lineMats() { return [...(this.cur?.mats ?? []), ...(this.deck?.mats ?? [])]; }

  /** 艦級の立体を場に置く（組んだものは KEEP_BUILT まで覚える） */
  use(cls, data, country) {
    // 覚えの鍵は艦級と元の種類（.glb か JSON か）。.glb を読めず JSON の形を覚えた後に .glb が読めても、形と出典の欄が食い違わないよう組み直す
    const key = `${cls}|${data.glb ? 'glb' : 'json'}`;
    let b = this.built.get(key);
    if (b) this.built.delete(key);
    else b = data.glb ? buildGlbHolo(this.T, data, this.clip) : buildHolo(this.T, data, this.clip);
    b.aircraft = /-ac-/.test(cls);
    this.built.set(key, b);
    for (const [k, old] of this.built) {
      if (this.built.size <= KEEP_BUILT) break;
      if (old === b) continue;
      if (old === this.cur) { this.scene.remove(old.G); this.cur = null; }
      disposeHolo(old);
      this.built.delete(k);
    }
    if (this.cur !== b) {
      this.setDeck(null);
      if (this.cur) this.scene.remove(this.cur.G);
      this.scene.add(b.G);
      this.cur = b;
      this.makeGrid(b.L);
    }
    this.post.uniforms.uTint.value.set(...holoTint(country));
    this.target.set(0, b.aircraft ? b.H * 0.42 : Math.max(2, b.H * 0.3), 0);
    return b;
  }

  /** 足元の格子と方位の輪（艦の長さに合わせる） */
  makeGrid(L) {
    const THREE = this.T;
    if (this.grid) { this.scene.remove(this.grid); this.grid.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
    const step = L > 120 ? 10 : L > 50 ? 5 : 2, R = step * 36, gp = [], gc = [];
    const push = (a, b, w) => { gp.push(...a, ...b); const ca = w * Math.max(0, 1 - Math.hypot(a[0], a[2]) / R), cb = w * Math.max(0, 1 - Math.hypot(b[0], b[2]) / R); gc.push(ca, ca, ca, cb, cb, cb); };
    for (let v = -R; v <= R; v += step) {
      const w = Math.round(v / step) % 5 === 0 ? 0.2 : 0.07;
      for (let u = -R; u < R; u += step) { push([v, 0.05, u], [v, 0.05, u + step], w); push([u, 0.05, v], [u + step, 0.05, v], w); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
    const grid = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); grid.renderOrder = 11;
    const r = L * 0.72, rp = [];
    for (let i = 0; i < 240; i++) { const a = (i / 240) * Math.PI * 2, b = ((i + 1) / 240) * Math.PI * 2; rp.push(Math.cos(a) * r, 0.06, Math.sin(a) * r, Math.cos(b) * r, 0.06, Math.sin(b) * r); }
    for (let d = 0; d < 360; d += 10) { const a = (d * Math.PI) / 180, l = (d % 90 === 0 ? 0.05 : 0.022) * L; rp.push(Math.cos(a) * r, 0.06, Math.sin(a) * r, Math.cos(a) * (r + l), 0.06, Math.sin(a) * (r + l)); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
    const ring = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xd5dde4, transparent: true, opacity: 0.28, depthWrite: false })); ring.renderOrder = 11;
    this.grid = new THREE.Group(); this.grid.add(grid, ring); this.scene.add(this.grid);
  }

  /** 描く大きさ（CSS の px と画素の比） */
  setSize(w, h, pr) {
    this.cssH = h;
    this.css = [w, h, pr];
    const key = `${w}x${h}@${pr}`;
    if (this.size !== key) {
      this.size = key;
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(w, h, false);
      this.rt.setSize(Math.max(1, Math.round(w * pr)), Math.max(1, Math.round(h * pr)));
      this.post.uniforms.uRes.value.set(w * pr, h * pr);
      this.post.uniforms.uPR.value = pr;
      this.lit?.setSize(w, h, pr);
      this.camera.aspect = w / h;
      this.camera.fov = w < h ? 40 : 30;
      this.camera.updateProjectionMatrix();
    }
    for (const m of this.lineMats()) m.resolution.set(w, h);
  }

  /** 艦の全長が画面に収まる、斜め上からの位置（az は縦の軸まわりの角度） */
  isoPosition(az, out = new this.T.Vector3(), el = ISO.el) {
    const b = this.cur;
    if (b.aircraft) { // 機体の形がちょうど収まる距離。横へ回しても、始めの向きより近づかない
      const dir = (t) => { const a = ISO.az - t; return [Math.cos(el) * Math.cos(a), Math.sin(el), Math.cos(el) * Math.sin(a)]; };
      const at = this.target, r = Math.max(...(az ? [0, az] : [0]).map((t) => this.fitDistance(dir(t), at, 0.88, 0.8)));
      return out.set(...dir(az)).multiplyScalar(r).add(at);
    }
    const k = viewLen(b) / 180;
    const cam = this.camera;
    // 横長の画面では、上下に収まる距離（上から見るほど艦が縦に長く映るので離れる）
    const tall = (Math.sin(el) * 195 + 35) / (2 * ISO.r * Math.tan((cam.fov * Math.PI) / 360));
    const f = Math.max(tall, Math.tan(((cam.aspect < 1.2 ? 20 : 24) * Math.PI) / 180) / (Math.tan((cam.fov * Math.PI) / 360) * cam.aspect));
    const r = ISO.r * k * f, a = ISO.az - az;
    return out.set(r * Math.cos(el) * Math.cos(a), r * Math.sin(el), r * Math.cos(el) * Math.sin(a)).add(this.target);
  }

  /** dir の向きから見て、艦の全体が画面に収まる一番近い位置（上下は操作の帯の分を空ける） */
  fitPosition(dir, out = new this.T.Vector3(), at = this.target) {
    return out.set(...dir).normalize().multiplyScalar(this.fitDistance(dir, at, 0.9, 0.74)).add(at);
  }

  /** dir の向きから at を見て、全体が画面の横 mx・縦 my の割合に収まる一番近い距離 */
  fitDistance(dir, at, mx, my) {
    const THREE = this.T, b = this.cur, cam = this.camera;
    const d = new THREE.Vector3(...dir).normalize();
    const c = new THREE.PerspectiveCamera(cam.fov, cam.aspect, cam.near, cam.far);
    const p = new THREE.Vector3();
    // 艦は箱の角で見る（高い所（マスト）は艦の中ほどにあるので、端の角は甲板の高さ）。航空機は形の外側の点で見る
    const pts = b.aircraft ? outerPoints(b) : [-b.L / 2, b.L / 2].flatMap((x) => [0, b.H * 0.4].flatMap((y) => [-b.B / 2, b.B / 2].map((z) => [x, y, z])));
    const fits = (r) => {
      c.position.copy(d).multiplyScalar(r).add(at);
      c.lookAt(at);
      c.updateMatrixWorld();
      for (const q of pts) {
        p.set(...q).applyMatrix4(c.matrixWorldInverse);
        if (p.z > -1) return false;
        p.applyMatrix4(c.projectionMatrix);
        if (Math.abs(p.x) > mx || Math.abs(p.y) > my) return false;
      }
      return true;
    };
    let lo = b.L * 0.1, hi = Math.max(b.L, b.B) * 8;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
    return hi;
  }

  /** 線の濃さと太さを、画面での艦の大きさに合わせる（js/holo-glb.js の lineLod。.glb の立体だけ） */
  tuneLines() {
    const cam = this.camera, h = this.cssH || 1;
    const ppm = h / (2 * Math.tan((cam.fov * Math.PI) / 360) * Math.max(1, cam.position.distanceTo(this.target)));
    const scale = this.cur ? lineScale(this.cur) : 1;
    for (const m of this.lineMats()) {
      const k = m.userData.lod?.(ppm * scale);
      const op = m.userData.op * (k ? k.op : 1) * (m.userData.flick ?? 1);
      m.opacity = op;
      if (k) m.linewidth = k.w;
      if (m.userData.line) m.userData.line.visible = op > 0.01;
    }
  }

  /** 1 枚描く。t は時刻（秒、走査線とちらつきの種）、gl はちらつきの強さ */
  render(t = 3, gl = 0) {
    const r = this.renderer;
    this.post.uniforms.uT.value = t;
    this.post.uniforms.uGl.value = gl;
    this.tuneLines();
    // 近い側の端を艦の手前まで寄せる（遠くから見たとき、重なった面が縞に見えないよう奥行きの細かさを保つ）
    const cam = this.camera, near = Math.max(0.5, (cam.position.length() - (this.cur?.L ?? 0) * 0.75) * 0.8);
    if (Math.abs(cam.near - near) > near * 0.05) { cam.near = near; cam.updateProjectionMatrix(); }
    r.setClearColor(0, 0);
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.camera);
    this.lit?.render(r, this.camera);
    r.setRenderTarget(null); r.render(this.postScene, this.postCam);
  }
}

// ---- 画面との繋ぎ ----
let ctx = null; // { db, nameOf, doc, win, viewer, failed, io, queue, busy, dialog }

/** 立体を使う準備（起動のとき 1 度）。db は索引、nameOf は艦級の名前 */
export function setupHolo({ db, nameOf, doc = document, win = window, root, pin = () => null }) {
  ctx = { db, nameOf, doc, win, pin, viewer: null, failed: false, lost: false, io: null, queue: [], running: false, dialog: null, drag: null };
  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('pointermove', onPointerMove);
  root.addEventListener('pointerup', onPointerUp);
  root.addEventListener('pointercancel', onPointerUp);
  root.addEventListener('keydown', onKey);
  if ('IntersectionObserver' in win) {
    ctx.io = new win.IntersectionObserver((entries) => {
      for (const en of entries) {
        const fig = en.target;
        fig.holoVisible = en.isIntersecting;
        if (en.isIntersecting) enqueue(fig);
        else freeCanvas(fig);
      }
    }, { rootMargin: '600px 0px' });
  }
  // 画面の幅が変わったら（端末を横にしたなど）、描いた節の立体を新しい大きさで描き直す
  let t = 0, w0 = win.innerWidth;
  win.addEventListener?.('resize', () => {
    if (win.innerWidth === w0) return; // スマホの帯の出入り（高さだけ）では描き直さない
    w0 = win.innerWidth;
    win.clearTimeout(t);
    t = win.setTimeout(() => { for (const fig of doc.querySelectorAll('figure.holo[data-drawn]')) redraw(fig); }, 200);
  });
}

/** 頁が描き直されたら、前の頁の節の立体を見張るのをやめる */
export function resetHolo() {
  if (!ctx) return;
  ctx.io?.disconnect();
  ctx.queue.length = 0;
}

/** 描いた節の中の立体を見張り始める（見えてきたら描く） */
export function observeHolos(el) {
  if (!ctx || !ctx.db.holo?.size) return;
  for (const fig of el.querySelectorAll('figure.holo')) {
    if (fig.dataset.hobs) continue;
    fig.dataset.hobs = '1';
    if (ctx.failed) { fallback(fig); continue; }
    if (ctx.io) ctx.io.observe(fig);
    else enqueue(fig);
  }
}

/** 見えなくなった節の canvas を空にする（描いた絵のメモリを返す） */
function freeCanvas(fig) {
  const cv = fig.querySelector('canvas.holo-cv');
  if (cv && fig.dataset.drawn) { cv.width = 0; cv.height = 0; delete fig.dataset.drawn; }
}

function enqueue(fig) {
  if (fig.dataset.drawn || ctx.queue.includes(fig)) return;
  if (saveData(ctx.win) && !ctx.viewer && !ctx.win.THREE?.LineSegments2) { setMsg(fig, 'データ節約の設定のため、押すと立体を読み込みます'); return; }
  ctx.queue.push(fig);
  pump();
}

/** 描く道具と描き場を用意する（失敗したら以後は側面図に替える） */
async function viewer() {
  if (ctx.viewer) return ctx.viewer;
  try {
    if (!hasWebGL(ctx.doc)) throw new Error('WebGL を使えない');
    const THREE = await loadThree(ctx.db.holoThree, ctx.doc, ctx.win);
    if (!ctx.viewer) {
      const v = new Viewer(THREE);
      const cv = v.renderer.domElement;
      cv.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); onContextLost(v); });
      cv.addEventListener('webglcontextrestored', () => onContextRestored(v));
      ctx.viewer = v;
    }
    return ctx.viewer;
  } catch (e) {
    ctx.failed = true;
    for (const fig of ctx.doc.querySelectorAll('figure.holo')) fallback(fig);
    ctx.queue.length = 0;
    throw e;
  }
}

/** 節の立体を 1 つずつ描く（頁の送りを止めないよう、1 つごとに間を空ける） */
async function pump() {
  if (ctx.running) return;
  ctx.running = true;
  try {
    while (ctx.queue.length && !ctx.dialog && !ctx.lost) {
      const fig = ctx.queue.shift();
      if (!fig.isConnected || fig.dataset.drawn || fig.holoVisible === false) continue;
      try {
        await drawInline(fig);
      } catch {
        if (ctx.failed) break;
        setMsg(fig, '立体を読み込めません');
      }
      await new Promise((r) => setTimeout(r, 16));
    }
  } finally {
    ctx.running = false;
  }
}

function setMsg(fig, text) {
  const m = fig.querySelector('.holo-msg');
  if (m) { m.textContent = text; m.hidden = !text; }
}

/** 節の立体を描く（描き場で描いて、節の canvas に写す） */
async function drawInline(fig) {
  const cls = fig.dataset.holo;
  const h = ctx.db.holo.get(cls);
  const cv = fig.querySelector('canvas.holo-cv');
  if (!h || !cv) return;
  const vp = viewer();
  const [v, data] = await Promise.all([vp, loadModel(h, vp)]);
  if (ctx.dialog || ctx.lost || v !== ctx.viewer || !fig.isConnected) { ctx.queue.push(fig); return; }
  paint(fig, v, cls, data);
}

function paint(fig, v, cls, data) {
  const cv = fig.querySelector('canvas.holo-cv');
  const w = Math.max(1, Math.round(cv.clientWidth || cv.parentElement?.clientWidth || 360));
  const hh = Math.max(1, Math.round(cv.clientHeight || w * INLINE_RATIO[0]));
  const pr = Math.min(ctx.win.devicePixelRatio || 1, 2);
  v.use(cls, data, ctx.db.byId?.get(cls)?.country ?? cls.slice(0, 2));
  v.setSize(w, hh, pr);
  v.camera.position.copy(v.isoPosition(Number(fig.dataset.az) || 0, undefined, fig.dataset.el ? Number(fig.dataset.el) : undefined));
  v.camera.lookAt(v.target);
  v.render(3, 0);
  if (cv.width !== Math.round(w * pr)) cv.width = Math.round(w * pr);
  if (cv.height !== Math.round(hh * pr)) cv.height = Math.round(hh * pr);
  cv.getContext('2d').drawImage(v.renderer.domElement, 0, 0, cv.width, cv.height);
  fig.holoData = data;
  setGlbCaption(fig, !!data.glb);
  fig.dataset.drawn = '1';
  setMsg(fig, '');
}

/** 回した節の立体を描き直す（次のコマで 1 度だけ） */
function redraw(fig) {
  if (fig.holoPending) return;
  fig.holoPending = true;
  ctx.win.requestAnimationFrame(() => {
    fig.holoPending = false;
    if (ctx.viewer && !ctx.lost && fig.holoData && !ctx.dialog && fig.isConnected) paint(fig, ctx.viewer, fig.dataset.holo, fig.holoData);
  });
}

// ---- 節の立体：横になぞると回る（縦のなぞりは頁の送り。CSS の touch-action: pan-y）----
function onPointerDown(ev) {
  const btn = ev.target.closest?.('.holo-open');
  if (!btn || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
  const fig = btn.closest('figure.holo');
  ctx.drag = { fig, id: ev.pointerId, x: ev.clientX, y: ev.clientY, az: Number(fig.dataset.az) || 0, el: Number(fig.dataset.el) || ISO.el, moved: false };
}
function onPointerMove(ev) {
  const d = ctx.drag;
  if (!d || ev.pointerId !== d.id) return;
  // マウスのボタンを頁の外で離すと pointerup が来ないので、ボタンが離れていたらなぞりを捨てる
  if (ev.pointerType === 'mouse' && ev.buttons === 0) {
    if (d.moved) d.fig.holoDragEnd = Date.now();
    ctx.drag = null;
    return;
  }
  const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
  if (!d.moved) {
    // 指の縦のなぞりは頁の送り。マウスは縦にも回す
    if (ev.pointerType === 'mouse' ? Math.hypot(dx, dy) < DRAG_SLOP : Math.abs(dx) < DRAG_SLOP || Math.abs(dx) < Math.abs(dy)) return;
    d.moved = true;
    ev.target.setPointerCapture?.(ev.pointerId);
  }
  d.fig.dataset.az = String(d.az + dx * DRAG_RAD_PER_PX);
  if (ev.pointerType === 'mouse') d.fig.dataset.el = String(Math.min(EL_MAX, Math.max(EL_MIN, d.el + dy * DRAG_RAD_PER_PX * 0.6)));
  redraw(d.fig);
}
function onPointerUp(ev) {
  const d = ctx.drag;
  if (!d || ev.pointerId !== d.id) return;
  if (d.moved) d.fig.holoDragEnd = Date.now();
  ctx.drag = null;
}
function onKey(ev) {
  if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
  const fig = ev.target.closest?.('.holo-open')?.closest('figure.holo');
  if (!fig) return;
  ev.preventDefault();
  fig.dataset.az = String((Number(fig.dataset.az) || 0) + (ev.key === 'ArrowLeft' ? -KEY_RAD : KEY_RAD));
  redraw(fig);
}

/** なぞった直後の「押した」は拡大にしない（なぞり終わりに click が来るため） */
export function justDragged(fig, now = Date.now()) {
  return !!fig.holoDragEnd && now - fig.holoDragEnd < 400;
}

/** 描けない端末：側面図があれば側面図に替え、無ければ断りを出す */
function fallback(fig) {
  const cls = fig.dataset.holo;
  const p = ctx.db.profiles?.get(cls);
  const html = p ? profileHtml(cls, p, ctx.nameOf(cls)) : '';
  for (const b of fig.closest?.('.bk-body')?.querySelectorAll('.lit-go') ?? []) b.remove(); // 開く立体が無い
  if (html) replaceKeepingScroll(fig, html, ctx.doc, ctx.win, ctx.pin());
  else setMsg(fig, 'この端末では立体を表示できません');
}

/**
 * el を html に替え、高さが変わった分を送り直して見ている所を動かさない（長い頁の節を描いたときと同じ決まり）。
 * 飛んだ直後の飛ぶ先（ref）があればその位置を保ち、無ければ画面より上の要素の分だけ送る。替えた要素を返す
 */
export function replaceKeepingScroll(el, html, doc, win, ref = null) {
  const r = ref && ref.isConnected && !el.contains(ref) ? ref : null;
  const refTopBefore = r?.getBoundingClientRect().top;
  const top = el.getBoundingClientRect().top;
  const heightBefore = el.offsetHeight;
  const t = doc.createElement('template');
  t.innerHTML = html.trim();
  const next = t.content.firstElementChild;
  el.replaceWith(next);
  const d = scrollDelta({ refTopBefore, refTopAfter: r?.getBoundingClientRect().top, top, heightBefore, heightAfter: next.offsetHeight });
  if (d) win.scrollBy(0, d);
  return next;
}

// ---- 描き場が失われたとき ----

/** 描き場が失われた：描くのを止め、描いた印を捨てる（節の絵は残る。戻ったら描き直す） */
export function onContextLost(v) {
  if (!ctx || ctx.viewer !== v) return;
  ctx.lost = true;
  for (const fig of ctx.doc.querySelectorAll('figure.holo[data-drawn]')) delete fig.dataset.drawn;
  if (ctx.dialog) ctx.win.cancelAnimationFrame?.(ctx.dialog.raf);
}

/** 描き場が戻った：前の描き場と組んだ立体を捨て、見えている節と開いている枠を新しい描き場で描き直す */
export function onContextRestored(v) {
  if (!ctx || ctx.viewer !== v) return;
  ctx.viewer = null;
  ctx.lost = false;
  v.renderer.domElement.remove?.();
  try { v.renderer.dispose(); } catch { /* 捨てるだけ */ }
  const st = ctx.dialog;
  if (st) {
    st.stop = true;
    st.ro?.disconnect();
    st.controls?.dispose();
    ctx.dialog = null;
    mountHoloDialog(st.dlg, st.cls, st.lit?.want());
  }
  for (const fig of ctx.doc.querySelectorAll('figure.holo')) {
    delete fig.dataset.drawn;
    if (fig.holoVisible !== false) enqueue(fig);
  }
}

// ---- 拡大の枠 ----

/** 枠の中に立体を出す（js/profile.js の openProfile が呼ぶ）。want は、開いてすぐ光らせる装備（js/lit-panel.js） */
export async function mountHoloDialog(dlg, cls, want = null) {
  if (!ctx) return;
  const stage = dlg.querySelector('.holo-stage');
  const h = ctx.db.holo.get(cls);
  const st = { dlg, cls, stop: false, raf: 0, ro: null, controls: null, lit: null };
  ctx.dialog = st;
  const rotBtn = dlg.querySelector('.holo-rot');
  const reduce = reduced(ctx.win);
  let autoRot = !reduce;
  let intro = !reduce;
  const setRot = (v) => { autoRot = v; rotBtn?.setAttribute('aria-pressed', String(v)); };
  setRot(autoRot);
  // 枠を組み直す（描き場が戻った）ときに前の受け手を残さないよう、受け手は 1 つだけ（onclick を置き換える）
  if (rotBtn) rotBtn.onclick = () => setRot(!autoRot);
  let v, data, file, air;
  try {
    const vp = viewer();
    // 部分の名前と装備の対応も同時に読む（読めなくても立体は出す）
    const parts = isLocalHolo(h.glb?.parts) ? loadData(h.glb.parts).catch(() => null) : null;
    const deck = isLocalHolo(h.glb?.deck) ? loadData(h.glb.deck).catch(() => null) : null;
    [v, data, file, air] = await Promise.all([vp, loadModel(h, vp), parts, deck]);
  } catch {
    if (st.stop) return;
    const p = ctx.db.profiles?.get(cls);
    stage.innerHTML = `<p class="holo-msg">この端末では立体を表示できません</p>${p ? `<div class="prof-big">${profileSvg(p, `${ctx.nameOf(cls)}の側面図`)}</div>` : ''}`;
    for (const e of [rotBtn, dlg.querySelector('.holo-reset')]) e?.remove();
    return;
  }
  if (st.stop || ctx.dialog !== st) return;
  const THREE = v.T;
  const b = v.use(cls, data, ctx.db.byId?.get(cls)?.country ?? cls.slice(0, 2));
  setGlbCaption(dlg, !!data.glb);
  if (!data.glb || !file) air = null; // .glb を読めず、戻った形の甲板には置けない。部分の表を読めなければ札（並びは演出の断り）を出せないので、甲板も空にする
  v.setDeck(air);
  stage.textContent = '';
  const canvas = v.renderer.domElement;
  canvas.className = 'holo-gl';
  stage.appendChild(canvas);
  let pr = Math.min(ctx.win.devicePixelRatio || 1, 2);
  const size = () => {
    const w = Math.max(1, stage.clientWidth), hh = Math.max(1, stage.clientHeight);
    v.setSize(w, hh, pr);
  };
  /** 重い端末では、描く細かさを段々に下げる（立ち上げの後、毎秒 28 コマを 3 秒続けて切ったら 0.5 ずつ、1 まで） */
  const pace = { t0: 0, n: 0, slow: 0 };
  const keepPace = (t, dt) => {
    if (reduce || pr <= 1 || t < 3.5 || dt > 5) { pace.t0 = t; pace.n = 0; return; } // 裏に回っていた間は数えない
    pace.n++;
    if (t - pace.t0 < 1) return;
    pace.slow = pace.n / (t - pace.t0) < 28 ? pace.slow + 1 : 0;
    pace.t0 = t; pace.n = 0;
    if (pace.slow >= 3) { pace.slow = 0; pr = Math.max(1, pr - 0.5); size(); }
  };
  size();
  const isTall = () => stage.clientWidth < stage.clientHeight * 0.8;
  let tall = isTall();
  // 縦長の画面では艦首を手前に大きく見せて始め、自動では回さない（横を向くとはみ出すため。ボタンで回すと、収まる所まで離れる）
  if (tall) setRot(false);
  const controls = new THREE.OrbitControls(v.camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.14; controls.rotateSpeed = 0.9;
  controls.enablePan = true; controls.screenSpacePanning = true; controls.panSpeed = 1;
  controls.minPolarAngle = 0.02; controls.maxPolarAngle = Math.PI - 0.25; // 真上から、海面の下の船底まで
  controls.minDistance = Math.max(4, b.L * 0.04); controls.maxDistance = b.aircraft ? Math.max(b.L, b.B) * 5 : b.L * 5;
  controls.target = v.target; // 動かした所を、線の太さの計算（tuneLines）と共有する
  const homeT = v.target.clone();
  let home = v.fitPosition(tall ? TALL_DIR : WIDE_DIR, undefined, homeT);
  // 立ち上げ：上から降りてきて、艦尾から描き出す（動きを減らす設定では、すぐ始めの向きから）
  const from = homeT.clone().add(new THREE.Vector3(30, 430, 60).multiplyScalar(viewLen(b) / 180));
  v.camera.position.copy(reduce ? home : from);
  const T0 = ctx.win.performance.now();
  const now = () => (ctx.win.performance.now() - T0) / 1000;
  /** カメラの動き（立ち上げ・元に戻す・光らせた装備へ寄る）。触ったらやめる。行き先（to）が無ければ始めの向き */
  let move = { from, fromT: homeT, t0: 0, dur: 2.8 };
  controls.addEventListener('start', () => { intro = false; setRot(false); });
  st.controls = controls;
  const goHome = () => {
    if (reduce) { v.camera.position.copy(home); v.target.copy(homeT); return; }
    move = { from: v.camera.position.clone(), fromT: v.target.clone(), t0: now(), dur: 0.7 };
    intro = true;
  };
  const reset = dlg.querySelector('.holo-reset');
  if (reset) reset.onclick = () => { setRot(false); goHome(); };
  /** 光らせた装備へ寄る（立ち上げの途中なら、そのままそこへ降りる） */
  const goTo = ({ target, position }) => {
    if (reduce) { v.camera.position.copy(position); v.target.copy(target); return; }
    const fresh = now() < 0.3;
    move = { from: fresh ? from : v.camera.position.clone(), fromT: fresh ? homeT : v.target.clone(), to: position, toT: target, t0: fresh ? 0 : now(), dur: fresh ? 2.8 : 0.9 };
    intro = true;
  };
  // 大きさが変わったら始めの向きを計算し直す。端末を縦横に持ち替えたときは、はみ出さないようその向きへ動かす
  const onResize = () => {
    size();
    const was = tall;
    tall = isTall();
    home = v.fitPosition(tall ? TALL_DIR : WIDE_DIR, undefined, homeT);
    if (was !== tall) { if (tall) setRot(false); goHome(); }
  };
  const up = new THREE.Vector3(0, 1, 0);
  setupFullscreen(dlg);
  // 矢印キーで回し、＋・− で寄る・離れる（PC）
  dlg.onkeydown = (ev) => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return; // ブラウザの戻る・文字の拡大縮小
    const o = v.camera.position.clone().sub(v.target), s = new THREE.Spherical().setFromVector3(o);
    if (ev.key === 'ArrowLeft') s.theta -= KEY_RAD / 2;
    else if (ev.key === 'ArrowRight') s.theta += KEY_RAD / 2;
    else if (ev.key === 'ArrowUp') s.phi = Math.max(controls.minPolarAngle, s.phi - KEY_RAD / 2);
    else if (ev.key === 'ArrowDown') s.phi = Math.min(controls.maxPolarAngle, s.phi + KEY_RAD / 2);
    else if (ev.key === '+' || ev.key === '=' || ev.key === ';') s.radius = Math.max(controls.minDistance, s.radius * 0.85);
    else if (ev.key === '-') s.radius = Math.min(controls.maxDistance, s.radius / 0.85);
    else return;
    ev.preventDefault();
    intro = false;
    setRot(false);
    v.camera.position.setFromSpherical(s).add(v.target);
  };
  if ('ResizeObserver' in ctx.win) { st.ro = new ctx.win.ResizeObserver(onResize); st.ro.observe(stage); }
  let glAt = 2, glEnd = 0, last = 0;
  // 光る装備：.glb の立体だけ（部分の名前がある）。始めから光らせる物があれば、立ち上げの行き先をそこにする
  st.lit = mountLit({
    dlg, v, db: ctx.db, cls, file: data.glb ? file : null, air, canvas, win: ctx.win, reduce, goTo, want,
    stop: () => setRot(false),
    base: () => (now() < 0.3 && !reduce ? { position: home, target: homeT } : { position: v.camera.position, target: v.target }),
  });
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const clamp = (x) => Math.max(0, Math.min(1, x));
  /** 見る所が艦から離れすぎないよう、艦のまわりの箱に収める（カメラも同じだけ戻す） */
  const keepNear = () => {
    const c = v.target.clone();
    c.set(Math.max(-b.L * 0.6, Math.min(b.L * 0.6, c.x)), Math.max(-b.H * 0.6, Math.min(b.H * 1.3, c.y)), Math.max(-b.L * 0.3, Math.min(b.L * 0.3, c.z)));
    const d = c.clone().sub(v.target);
    if (d.lengthSq() > 0) { v.target.add(d); v.camera.position.add(d); }
  };
  const frame = () => {
    if (st.stop || ctx.lost) return;
    const t = reduce ? 99 : now();
    const half = (b.L / 2) * 1.06;
    v.clip.line.constant = t > 1.8 ? 1e5 : -half + 2 * half * ease(clamp((t - 0.5) / 1.3));
    v.clip.fill.constant = t > 2.2 ? 1e5 : -half + 2 * half * ease(clamp((t - 0.9) / 1.3));
    let gl = 0;
    if (!reduce) {
      // ちらつき：ときどき短く。形を見る邪魔にならない間隔と強さにする
      if (t > glAt) { glEnd = t + 0.08 + Math.random() * 0.16; glAt = t + 3 + Math.random() * 5; v.post.uniforms.uGY.value = 0.2 + Math.random() * 0.6; }
      gl = t < glEnd ? 0.8 : 0;
      for (const m of v.lineMats()) m.userData.flick = gl ? 0.55 + Math.random() * 0.45 : 0.9 + Math.random() * 0.1;
    }
    if (intro) {
      const u = ease(clamp((t - move.t0) / move.dur));
      const toT = move.toT ?? homeT, to = move.to ?? home;
      v.target.lerpVectors(move.fromT, toT, u);
      if (move.to) { // 見る所のまわりを回って寄る（まっすぐ動くと、艦の中を通る）
        const a = new THREE.Spherical().setFromVector3(move.from.clone().sub(move.fromT)), z = new THREE.Spherical().setFromVector3(to.clone().sub(toT));
        const turn = Math.atan2(Math.sin(z.theta - a.theta), Math.cos(z.theta - a.theta));
        v.camera.position.setFromSphericalCoords(a.radius + (z.radius - a.radius) * u, a.phi + (z.phi - a.phi) * u, a.theta + turn * u).add(v.target);
      } else v.camera.position.lerpVectors(move.from, to, u);
      if (u >= 1) intro = false;
    } else if (autoRot) {
      const o = v.camera.position.sub(v.target).applyAxisAngle(up, 0.0025);
      // 縦長の画面では、横を向いても収まる所まで少しずつ離れる
      if (tall && o.length() < v.isoPosition(0).distanceTo(v.target)) o.multiplyScalar(1.02);
      o.add(v.target);
    }
    controls.update();
    keepNear();
    v.under.intensity = v.camera.position.y < 0 ? 2.2 : 0;
    st.lit?.step(Math.min(0.1, t - last), t);
    keepPace(t, t - last);
    last = t;
    v.render(t, gl);
    st.raf = ctx.win.requestAnimationFrame(frame);
  };
  frame();
}

/** 「全画面」のボタン：ブラウザの帯も隠す。使えない端末（iPhone など）ではボタンを出さない（枠はもう画面いっぱい） */
function setupFullscreen(dlg) {
  const { doc } = ctx;
  const btn = dlg.querySelector('.holo-fs'), box = dlg.querySelector('.holo-full');
  if (!btn || !box?.requestFullscreen || !doc.fullscreenEnabled) return;
  btn.hidden = false;
  btn.onclick = () => { (doc.fullscreenElement ? doc.exitFullscreen() : box.requestFullscreen()).catch(() => { btn.hidden = true; }); };
  box.onfullscreenchange = () => btn.setAttribute('aria-pressed', String(!!doc.fullscreenElement));
}

/** 枠を閉じたら立体を片づける（節の立体の描き直しを続ける） */
export function unmountHoloDialog() {
  const st = ctx?.dialog;
  if (!st) return;
  st.stop = true;
  st.dlg.onkeydown = null;
  ctx.win.cancelAnimationFrame?.(st.raf);
  st.ro?.disconnect();
  st.controls?.dispose();
  st.lit?.close();
  const v = ctx.viewer;
  if (v) {
    v.clip.line.constant = 1e5;
    v.clip.fill.constant = 1e5;
    v.setDeck(null);
    for (const m of v.cur?.mats ?? []) m.userData.flick = 1;
    v.under.intensity = 0;
    v.renderer.domElement.remove();
    v.size = '';
  }
  ctx.dialog = null;
  // データ節約で待たせていた節も、道具が読めたので描く
  for (const fig of ctx.doc.querySelectorAll('figure.holo')) if (fig.holoVisible && !fig.dataset.drawn) enqueue(fig);
  pump();
}

/** 拡大の枠の繋ぎ（js/profile.js の openProfile に渡す） */
export const holoHooks = { mount: mountHoloDialog, unmount: unmountHoloDialog };

/** 試験用：中の状態を見る */
export const _state = () => ctx;
