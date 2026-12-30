// 海で試す：設計室の艦を海に出して、速力・旋回・斉射・被弾を確かめる。動きと被害は、戦闘の計算をそのまま使う
window.Trial = (() => {
  const { clamp } = W, K = Battle.K, { wrap, I } = K, { el } = Yard, $ = i => document.getElementById(i), DEG = 57.2958, hyp = Math.hypot;
  let on = 0, no = 0, box = null, back = null, pic = null, rd = 0, th = 0, act = '', T = {}, side = -1, where = 'mag', om = 0, h0 = 0, tm = 0, vA = .74, vE = .12, vZ = 1.12, oY = 0, A0 = 0, out = {};
  const click = f => () => { Snd.init(); Snd.play('click'); f(); }, IN = () => K.P.s.d.yd.q.in, kn = () => K.P.v / K.KN, top = () => K.P.c.kn, sec = s => s >= 60 ? `${s / 60 | 0} 分 ${Math.round(s % 60)} 秒` : `${s < 10 ? s.toFixed(1) : Math.round(s)} 秒`;
  // battle.js に渡す形。敵も僚艦も出さない
  const none = () => { }, ghost = () => ({ x: 9e5, z: 9e5, h: 0, v: 0, vx: 0, vz: 0, L: 1, B: 1, out: 1, hold: 1, s: { root: { visible: false }, items: [], place: none, dispose: none } });
  const M = () => ({ id: 'sea', n: '海上公試', code: '', no: '', sky: 'noon', quiet: 1, cpMax: 1, ally: 1, isl: [], bf: 0, CINE: {}, broke: none, site: none, impact: none, lostF: none, hitF: none, sunk(P) { P.hp = P.max * .05; return true; }, marks: () => [], bar: () => null, close: none, open() { K.A.s.dispose(); K.A = ghost(); W.islands([{ x: 4200, z: 3600, r: 900, h: 300, e: 1.2 }, { x: 7600, z: -4600, r: 1200, h: 420, e: 1.1 }, { x: -5200, z: -3000, r: 700, h: 220 }]); Object.assign(K.P, { x: 0, z: 0, h: Math.atan2(W.SKY.noon.sun[2], W.SKY.noon.sun[0]) + .62 - .74, v: 0 }); }, PH: { 1: { enter: none, goal: () => '', kill: none } } });

  async function open(slot, done) {
    const Y = UI.yd, n = ++no; back = done; let ok = 0; await UI.held(async () => {
      Y.fade(1); Y.toast('海へ出る', 1); await new Promise(r => setTimeout(r, 40)); Y.show('none'); Battle.MS.sea = M(); try { if (!await Battle.start('sea', Ship.blank(Yard.id(slot)), 1)) return; } catch (x) { console.error(x); return; } ok = 1;
      const B = K.B; B.cine = null; B.co = null; B.sea = 1; UI.cut(); $('rad').replaceChildren(); $('tip').textContent = ''; Y.show('hud'); $('app').classList.add('tri'); UI.card(null); on = 1; rd = th = om = tm = 0; act = ''; T = {}; side = -1; h0 = K.P.h; A0 = K.P.h; vA = .74; vE = .12; vZ = 1.12; I.thr = I.thrS = 0; draw(); Y.toast(''); Y.fade(0); Snd.music('low');
    }, () => close()); if (!ok && !on && n === no) { close(); Y.toast('海に出せなかった。もう一度試してください'); }
  }
  function close() { on = 0; no++; $('app').classList.remove('tri'); Battle.stop(); delete Battle.MS.sea; W.cam.clearViewOffset(); UI.yd.show('none'); UI.yd.fade(0); if (box) box.hidden = true; I.fire = 0; const f = back; back = null; f?.(); }

  // ───────── 操作
  const guns = () => K.P.s.items.filter(i => !i.off && i.w && i.w.k === 'gun');
  function full() { th = th ? 0 : 1; act = 'full'; T = { t: 0, v: kn(), done: 0 }; draw(); }
  function turn(s) { rd = rd === s ? 0 : s; if (rd && !th) th = 1; act = 'turn'; T = { t: 0, r: 0, m: 0, n: 0 }; draw(); }
  function salvo() { const P = K.P, G = guns(), can = s => G.filter(i => !i.arc || Yard.sees(i.arc, s * Math.PI / 2)); side = -side; let L = can(side); if (!L.length) L = can(-side), side = -side; let s = side; if (!L.length) { L = G.filter(i => !i.arc || Yard.sees(i.arc, 0)); s = 0; } act = 'salvo'; T = { t: 0, s, L, all: G.length, n: L.reduce((q, i) => q + (i.w.brl || 1), 0), st: 0, rl: Math.max(0, ...L.map(i => i.w.rl)) }; for (const i of G) i.cd = Math.min(i.cd, 0); draw(); }
  const SPOT = [['bow', '艦首'], ['mag', '弾薬庫'], ['eng', '機関室'], ['gen', '発電機室'], ['cic', '戦闘指揮所'], ['fuel', '燃料'], ['stern', '艦尾']];
  function spot(k) { if (k === 'bow') return .45; if (k === 'stern') return -.45; const L = IN().r.filter(q => q[0] === k); if (!L.length) return null; const q = L[(T.i = (T.i || 0) + 1) % L.length]; return (q[1] + q[2]) / 2000; }
  function hit() {
    const P = K.P, i = T.i || 0, l0 = act === 'hit' ? T.i = i : 0, l = spot(where); act = 'hit'; if (l == null) { T = { i: l0, no: 1 }; return draw(); } const n = T.i, sg = Math.sin(vA) >= 0 ? 1 : -1, w = Yard.halfOf(P.s.d.yd.h, l * P.L), [x, y, z] = K.loc(P, l * P.L, 5, sg * w), v0 = P.hp, s0 = K.SY.speed(), r = IN().r.find(q => q[0] === where);
    K.fx.boom(x, y, z, 2.2); K.fx.shards(x, y + 3, z, 12, 50, 130); Snd.at('boom', x, z, 2); Snd.at('blast', x, z, .7); const B = K.B; B.took = 0; P.dm.acc = 0; const no = K.SY.casualty; K.SY.casualty = none; try { K.wound(90, x, y, z, '', 'ms'); } finally { K.SY.casualty = no; } const msg = K.SY.demo(l, r ? r[3] : 0); T = { i: n, d: (v0 - P.hp) / P.max * 100, msg, s0, t: 0, ar: YArm.of(P.s.d.yd) ? 1 : 0 }; if (P.hp < P.max * .12) P.hp = P.max * .12; draw();
  }
  function mend() { K.SY.mend(); const D = K.P.dm; for (const k of ['gun', 'vls', 'rud', 'rdr', 'eng', 'fl', 'ls']) D[k] = 0; D.fu = undefined; K.P.hp = K.P.max; act = ''; T = {}; draw(); }

  // ───────── 札とボタン
  const row = (n, k) => { const b = el('b'); out[k] = b; return el('div', {}, el('span', { textContent: n }), b); };
  function draw() {
    if (!box) { box = el('div', { id: 'tri', className: 'scr' }); $('app').insertBefore(box, $('fd')); }
    if (!pic) { pic = el('div', { className: 'tv' }); orbit(pic); box.append(pic, el('div', { className: 'th' }), el('div', { className: 'tn' }), el('div', { className: 'tp' })); }
    box.hidden = false; const [, hd, nm, pn] = box.children, B = (t, f, o) => el('button', { className: 'yt' + (o ? ' on' : ''), textContent: t, 'aria-pressed': !!o, on: { click: click(f) } });
    hd.replaceChildren(el('button', { className: 'yt', textContent: '設計に戻る', on: { click: click(close) } }), el('b', { textContent: K.P.s.d.n })); nm.replaceChildren(row('速力', 'v'), row('一周にかかる時間', 'c'), row('傾き', 'r'), row('船体', 'h')); const D = K.SY.list(); out.t = el('h3'); out.p = el('p'); say();
    pn.replaceChildren(out.t, out.p, act === 'hit' ? el('div', { className: 'ts' }, SPOT.filter(([k]) => k === 'bow' || k === 'stern' || IN().r.some(q => q[0] === k)).map(([k, n]) => B(n, () => { where = k; T.i = 0; hit(); }, where === k))) : '', el('div', { className: 'ta' }, B(th ? '停止' : '全速', full, act === 'full'), B('取舵', () => turn(-1), rd < 0), B('面舵', () => turn(1), rd > 0), B('斉射', salvo, act === 'salvo'), B('被弾', hit, act === 'hit')), D.length || K.P.hp < K.P.max ? el('div', { className: 'ta b' }, B('全部直す', mend)) : ''); $('app').style.setProperty('--tp', pn.offsetHeight + 'px'); gauge();
  }
  const lean = () => { const P = K.P; return Math.abs((P.roll + (P.s.rollK || 0)) * DEG + (P.s.d.yd.q.li || 0)); };
  // いまの試しの結果を、1 行の見出しと 1〜2 行の文で
  function say() {
    let t = '', p = ''; const P = K.P; if (!act) { t = '海で試す'; p = '下のボタンで動かす。絵は、指で引くと回る。'; }
    else if (act === 'full') { t = th ? '全速' : '停止'; p = th ? T.done ? `${top().toFixed(1)} ノットまで ${sec(T.done)}。` : '速力を上げている。' : '行き足が落ちるまで、しばらく進む。'; }
    else if (act === 'turn') { t = rd ? rd < 0 ? '取舵いっぱい' : '面舵いっぱい' : '舵中央'; p = rd ? om > .01 && T.t > 4 ? `一周 ${sec(6.2832 / om)}。艦は、外側へ ${lean().toFixed(1)} 度 傾く。` : '舵が効くまで、少し間がある。' : 'まっすぐ進む。'; }
    else if (act === 'salvo') { t = !T.L.length ? '撃てる砲がない' : `${T.s ? T.s > 0 ? '右舷' : '左舷' : '艦首方向'}へ斉射　${T.n} 発`; p = !T.L.length ? '' : `${T.all} 基のうち ${T.L.length} 基が向く。次に撃てるまで ${sec(T.rl)}。${T.st === 2 && T.mx > 2 ? `反動で ${T.mx.toFixed(0)} 度 傾く。` : ''}`; }
    else if (act === 'hit') { t = T.no ? 'その部屋がない' : `${SPOT.find(s => s[0] === where)[1]}に被弾　船体 −${T.d.toFixed(0)}%`; const L = K.SY.list(), s = K.SY.speed(); p = T.no ? '' : `${T.msg || ''}${L.length ? L.map(q => q.replace('　', ' ')).join('、') + '。' : ''}${s < T.s0 - .02 ? `速力は ${(top() * s).toFixed(1)} ノットまで。` : ''}`; }
    if (out.t.dataset.k !== t) { out.t.dataset.k = t; Wrap.put(out.t, t); } if (out.p.dataset.k !== p) { out.p.dataset.k = p; Wrap.put(out.p, p); }
  }
  function gauge() { const P = K.P, set = (k, v, u) => { const s = v + u; if (out[k].dataset.k !== s) { out[k].dataset.k = s; out[k].replaceChildren(v, el('small', { textContent: u })); } }, c = om > .01 ? Math.round(6.2832 / om) : 0; set('v', kn().toFixed(1), 'ノット'); set('c', !c || c > 600 ? '—' : String(c < 60 ? c : c / 60 | 0), !c || c > 600 ? '' : c < 60 ? '秒' : `分 ${c % 60} 秒`); set('r', lean().toFixed(1), '度'); set('h', String(Math.round(P.hp / P.max * 100)), '%'); }
  function orbit(e) { const Q = new Map(); let d = 0, z0 = 1; e.addEventListener('pointerdown', v => { try { e.setPointerCapture(v.pointerId); } catch { } Q.set(v.pointerId, View.pt(v)); if (Q.size === 2) { const [a, b] = [...Q.values()]; d = hyp(a[0] - b[0], a[1] - b[1]); z0 = vZ; } }); e.addEventListener('pointermove', v => { const o = Q.get(v.pointerId); if (!o) return; const n = View.pt(v); Q.set(v.pointerId, n); if (Q.size === 2) { const [a, b] = [...Q.values()]; vZ = clamp(z0 * hyp(a[0] - b[0], a[1] - b[1]) / Math.max(20, d), .5, 3.4); } else { vA -= (n[0] - o[0]) * .0075; vE = clamp(vE + (n[1] - o[1]) * .0045, .02, 1.2); } }); for (const t of ['pointerup', 'pointercancel']) e.addEventListener(t, v => Q.delete(v.pointerId)); e.addEventListener('wheel', v => { v.preventDefault(); vZ = clamp(vZ * Math.exp(-v.deltaY * .0015), .5, 3.4); }, { passive: false }); }

  // ───────── 毎フレーム：舵と速力を渡し、砲を向け、最後にカメラを置く
  const s0 = Battle.step; Battle.step = dt => {
    if (!on || !K.P) return s0(dt); const P = K.P; I.thr = th; I.rud = rd; I.msl = I.torp = I.sp = 0; T.t = (T.t || 0) + dt; if (act === 'salvo' && T.L.length) { K.cam.yaw = P.h + T.s * Math.PI / 2; const w = T.L.filter(i => Math.abs(wrap(T.s * Math.PI / 2 - i.yaw - i.a)) > .13); if (!T.st && T.t > .5 && (!w.length || T.t > 7)) { T.st = 1; T.f = 0; } if (T.st === 1) { I.fire = 1; T.f += dt; if (T.f > .35 || T.L.every(i => i.cd > .05)) { T.st = 2; I.fire = 0; T.l0 = lean(); T.mx = 0; T.t2 = T.t; } } else I.fire = 0; } else I.fire = 0;
    s0(dt); if (!on || !K.P) return; if (act === 'salvo' && T.st === 2) { I.fire = 0; if (T.t - T.t2 < 3) T.mx = Math.max(T.mx, lean()); } const w = Math.abs(wrap(P.h - h0)) / Math.max(.001, dt); h0 = P.h; om += (w - om) * Math.min(1, dt * 1.6); if (act === 'full' && th && !T.done && kn() > top() * .95) T.done = T.t;
    const pr = VW() < VH(), D = (P.L * (pr ? 1.36 : 1.06 * clamp(844 / VW(), 1, 1.3)) + 34) / vZ, b = A0 + vA, v = W.cam; v.up.set(0, 1, 0); W.zoom(1); v.position.set(P.x + Math.cos(b) * D * Math.cos(vE), 7 + D * Math.sin(vE), P.z + Math.sin(b) * D * Math.cos(vE)); v.lookAt(P.x, P.s.top * .3, P.z); const tp = box ? box.lastChild.offsetHeight : 170, oy = pr ? VH() / 2 - (VH() - tp) * .62 : 0; oY += (oy - oY) * Math.min(1, dt * 5); v.setViewOffset(VW(), VH(), pr ? 0 : 100, oY, VW(), VH()); if ((tm += dt) > .15) { tm = 0; gauge(); say(); }
  };
  return { open, close, full, turn, salvo, hit, mend, set where(v) { where = v; }, get on() { return on; }, get act() { return act; }, get T() { return T; }, get om() { return om; } };
})();
