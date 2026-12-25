// 光る装備の描く側：選んだ部分だけを別の絵に描き、仕上げの絵（js/holo.js の POST_FS）で暗くした艦の上に重ねる。
// 艦の陰にある部分も、薄い線で透けて見せる（どこにあるか分かるように）。押した所の部分も、ここで探す。
const EDGE_DEG = 14;
/** 光の色（琥珀。赤・青・緑のどの国の色の上でも見分けられる） */
export const LIT_RGB = [1, 0.8, 0.3];
/** 目印の輪の直径（px） */
const RING_PX = 34;
/** 仕上げの絵が掛けている、端ほど縮む歪み（js/holo.js の POST_FS と同じ式） */
export const lens = (u, v) => { const x = u - 0.5, y = v - 0.5, k = 1 + 0.035 * (x * x + y * y); return [0.5 + x * k, 0.5 + y * k]; };

export class Lit {
  /** viewer は js/holo.js の Viewer */
  constructor(viewer) {
    const T = viewer.T;
    this.v = viewer; this.T = T;
    this.scene = new T.Scene();
    this.scene.add(new T.HemisphereLight(0xffffff, 0x554422, 0.75));
    const d = new T.DirectionalLight(0xffffff, 0.75); d.position.set(70, 110, 95); this.scene.add(d);
    this.rt = new T.WebGLRenderTarget(4, 4, { samples: 4 });
    this.level = 0; // いまの明るさ（0〜1）
    this.want = 0;
    this.box = new T.Box3();
    this.boxes = []; // 光る部分ごとの箱
    this.marks = []; // 目印の輪：離れて小さく映る所に出す
    this.nodes = null;
    this.group = null;
    // 艦のほかの部分の奥行きだけを先に描く（陰に入った所を見分ける）
    this.depthMat = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  }
  /** いまの立体の、名前の付いた面（甲板に艦載機を出していれば、その面も） */
  meshes() { return [...(this.v.cur?.G.children ?? []), ...(this.v.deck?.G.visible ? this.v.deck.G.children : [])].filter((o) => o.isMesh && !o.isLineSegments2 && o.name && o.visible); }
  setSize(w, h, pr) { this.rt.setSize(Math.max(1, Math.round(w * pr)), Math.max(1, Math.round(h * pr))); this.w = w; this.h = h; this.pr = pr; for (const m of this.lineMats ?? []) m.resolution.set(w, h); }
  /** 光らせる部分を替える（null でやめる）。返り値は、見つかった部分があったか */
  set(nodes) {
    if (!nodes?.length) { this.want = 0; this.nodes = null; return false; }
    const T = this.T, want = new Set(nodes), all = this.meshes(), on = all.filter((o) => want.has(o.name));
    if (!on.length) { this.want = 0; this.nodes = null; return false; }
    this.drop();
    const g = this.group = new T.Group(), col = new T.Color(...LIT_RGB), hot = new T.Color(1, 0.95, 0.78);
    this.lineMats = [];
    for (const o of all) { const m = new T.Mesh(o.geometry, this.depthMat); m.renderOrder = 0; g.add(m); }
    const face = this.face = new T.MeshPhongMaterial({ color: col.clone().multiplyScalar(0.62), emissive: col.clone().multiplyScalar(0.16), shininess: 4, specular: 0x000000, flatShading: true, side: T.DoubleSide, transparent: true });
    const ghost = this.ghost = new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.06, depthTest: false, depthWrite: false, side: T.DoubleSide });
    const seg = [];
    this.box.makeEmpty();
    this.boxes = [];
    for (const o of on) {
      const a = new T.Mesh(o.geometry, ghost), b = new T.Mesh(o.geometry, face);
      a.renderOrder = 1; b.renderOrder = 2; g.add(a, b);
      if (o.userData.edges) for (const x of o.userData.edges) seg.push(x); // 艦載機は組み立てで出した稜線を使う
      else { const e = new T.EdgesGeometry(o.geometry, EDGE_DEG); for (const x of e.attributes.position.array) seg.push(x); e.dispose(); }
      o.geometry.boundingBox ?? o.geometry.computeBoundingBox();
      this.box.union(o.geometry.boundingBox);
      this.boxes.push(o.geometry.boundingBox);
    }
    const line = (opacity, linewidth, depthTest, order) => {
      const geo = new T.LineSegmentsGeometry(); geo.setPositions(seg);
      const m = new T.LineMaterial({ color: hot, linewidth, transparent: true, opacity, depthTest, depthWrite: false });
      m.resolution.set(this.w || 1, this.h || 1);
      const l = new T.LineSegments2(geo, m); l.renderOrder = order; g.add(l); this.lineMats.push(m);
    };
    // 艦載機は同じ形が何機も並ぶので、線を細く薄くして形を潰さず、陰の線は引かない（重くもなる）
    const many = on.every((o) => o.userData.items?.length > 2);
    if (seg.length) { if (!many) line(0.3, 1, false, 3); line(many ? 0.5 : 1, many ? 1 : 1.5, true, 4); }
    this.addRings(g);
    this.scene.add(g);
    this.nodes = nodes;
    this.want = 1;
    return true;
  }
  /** 目印の輪：近くの部分はまとめて 1 つ。大きさは画面の px で決める（sizeRings） */
  addRings(g) {
    const T = this.T, near = this.v.cur.L * 0.06;
    this.marks = [];
    for (const b of this.boxes) {
      const c = b.getCenter(new T.Vector3()), m = this.marks.find((x) => x.getCenter(new T.Vector3()).distanceTo(c) < near);
      if (m) m.union(b); else this.marks.push(b.clone());
    }
    const geo = new T.BufferGeometry(), n = this.marks.length;
    geo.setAttribute('position', new T.Float32BufferAttribute(this.marks.flatMap((m) => m.getCenter(new T.Vector3()).toArray()), 3));
    geo.setAttribute('aS', new T.Float32BufferAttribute(new Array(n).fill(0), 1));
    this.ringMat = new T.ShaderMaterial({
      uniforms: { uS: { value: RING_PX }, uC: { value: new T.Vector3(...LIT_RGB) } }, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'attribute float aS;varying float vA;uniform float uS;void main(){vA=aS;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=aS>0.?uS:0.;}',
      fragmentShader: 'varying float vA;uniform vec3 uC;uniform float uS;void main(){float r=length(gl_PointCoord-.5)*uS,k=uS*.5-r,w=uS*.07;float a=smoothstep(0.,1.5,k)*(1.-smoothstep(w,w+1.5,k))*vA;if(a<.01)discard;gl_FragColor=vec4(uC,a);}',
    });
    this.rings = new T.Points(geo, this.ringMat); this.rings.renderOrder = 5; this.rings.frustumCulled = false;
    g.add(this.rings);
  }
  /** 輪の濃さ：まとまりが画面で小さい（半分の幅が 12 px より小さい）ときだけ出す */
  sizeRings(camera) {
    const a = this.rings.geometry.attributes.aS, c = new this.T.Vector3(), s = new this.T.Vector3();
    const k = (this.h || 1) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.marks.forEach((m, i) => { const half = (m.getSize(s).length() / 2) * (k / Math.max(1, camera.position.distanceTo(m.getCenter(c)))); a.setX(i, Math.min(1, Math.max(0, (14 - half) / 4))); });
    a.needsUpdate = true;
    this.ringMat.uniforms.uS.value = RING_PX * (this.pr || 1);
  }
  /** 描く前に 1 度：明るさを進める。t は秒、still は動きを減らす設定 */
  step(dt, t, still) {
    this.level = still ? this.want : this.level + (this.want - this.level) * Math.min(1, dt * 7);
    if (this.level < 0.004 && !this.want) { this.level = 0; this.drop(); }
    const u = this.v.post.uniforms;
    u.uHi.value = this.level * (still ? 1 : 0.9 + 0.1 * Math.sin(t * 4.2)); // ゆっくり脈打つ
    u.uDim.value = this.level;
  }
  /** 光る部分の絵を描く（仕上げの前） */
  render(r, camera) {
    if (!this.group || !this.level) return;
    this.sizeRings(camera);
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, camera);
  }
  /**
   * 画面の点（canvas の左上からの px）にある部分の名。has(名) が真の部分（装備の表にある物）は、reach（px）まで外れて押しても拾う。
   * 返り値：部分の名か null（何も無い）。船体なら船体の節の名
   */
  pick(x, y, w, h, has, reach = 20) {
    const T = this.T, ray = new T.Raycaster(), all = this.meshes();
    const at = (px, py) => {
      const [u, v] = lens(px / w, 1 - py / h);
      ray.setFromCamera(new T.Vector2(u * 2 - 1, v * 2 - 1), this.v.camera);
      return ray.intersectObjects(all, false)[0]?.object.name ?? null;
    };
    const first = at(x, y);
    if (first && has(first)) return first;
    for (const r of [reach / 2, reach]) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, p = at(x + Math.cos(a) * r, y + Math.sin(a) * r); if (p && has(p)) return p; }
    return first;
  }
  /**
   * 光らせた部分へ寄る視点：{ target, position }。いまの向きをなるべく保ち、片舷だけの物はその舷から見る。
   * 光る部分の全部が、札に隠れない所（safe：画面の -1〜1 の座標で { x0, x1, y0, y1 }）に収まる一番近い距離にする
   */
  aim(position, target, fov, aspect, safe = { x0: -1, x1: 1, y0: -1, y1: 1 }) {
    const T = this.T, L = this.v.cur.L, c = this.box.getCenter(new T.Vector3()), s = this.box.getSize(new T.Vector3());
    const sp = new T.Spherical().setFromVector3(position.clone().sub(target));
    if (Math.abs(c.z) > 1.2 && s.z < Math.abs(c.z) * 2 && Math.sign(Math.sin(sp.phi) * Math.cos(sp.theta) || 1) !== Math.sign(c.z)) sp.theta = Math.PI - sp.theta; // 反対の舷へ（前後の向きは保つ）
    sp.phi = Math.min(1.25, Math.max(0.75, sp.phi)); // 斜め上から
    const d = new T.Vector3().setFromSphericalCoords(1, sp.phi, sp.theta), right = new T.Vector3(0, 1, 0).cross(d).normalize(), up = d.clone().cross(right);
    const ty = Math.tan((fov * Math.PI) / 360), tx = ty * aspect, pts = [];
    for (const b of this.boxes) for (let i = 0; i < 8; i++) { const p = new T.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(c); pts.push([p.dot(right), p.dot(up), p.dot(d)]); }
    const cx = (safe.x0 + safe.x1) / 2, cy = (safe.y0 + safe.y1) / 2, w = (safe.x1 - safe.x0) * 0.42, h = (safe.y1 - safe.y0) * 0.4;
    let sx = 0, sy = 0;
    /** 距離 r で、光る部分の真ん中が空いた所の真ん中に来るよう見る所をずらし、収まるかを返す */
    const fits = (r) => {
      sx = sy = 0;
      let hw = 0, hh = 0;
      for (let k = 0; k < 6; k++) {
        const xs = pts.map(([x, , z]) => (x - sx) / ((r - z) * tx)), ys = pts.map(([, y, z]) => (y - sy) / ((r - z) * ty));
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        hw = (x1 - x0) / 2; hh = (y1 - y0) / 2;
        sx += ((x0 + x1) / 2 - cx) * r * tx; sy += ((y0 + y1) / 2 - cy) * r * ty;
      }
      return hw <= w && hh <= h;
    };
    // 近くても、艦の 4 分の 1 は映す（どこにあるか分かるように）
    const depth = Math.max(...pts.map((p) => p[2])) + 2;
    let lo = Math.max(depth, (L * 0.24) / Math.max(1e-3, Math.min((w / 0.42) * tx, (h / 0.4) * ty))), hi = L * 5;
    if (!fits(lo)) for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
    else hi = lo;
    fits(hi);
    c.addScaledVector(right, sx).addScaledVector(up, sy);
    const at = c.clone().addScaledVector(d, hi);
    // 見る所が艦から離れすぎると js/holo.js の keepNear が戻してしまう。映る絵は同じまま、視線の上で艦の高さまで寄せる
    const H = this.v.cur.H ?? 10, y = Math.min(H * 1.2, Math.max(-H * 0.4, c.y)), t = Math.min(hi * 0.6, (y - c.y) / d.y);
    return { target: c.addScaledVector(d, t), position: at };
  }
  drop() {
    if (!this.group) return;
    this.scene.remove(this.group);
    for (const o of this.group.children) if (o.isLineSegments2 || o.isPoints) o.geometry.dispose(); // 面の形は艦の立体と共有
    for (const m of [...(this.lineMats ?? []), this.face, this.ghost, this.ringMat]) m?.dispose();
    this.group = null; this.lineMats = [];
  }
  /** 枠を閉じたら、すぐ消す */
  reset() { this.want = 0; this.level = 0; this.nodes = null; this.drop(); const u = this.v.post.uniforms; u.uHi.value = 0; u.uDim.value = 0; }
}
