// 作戦を選ぶ・艦を選ぶ・戦闘詳報・無線・計器
// 前の版のタブや、端末に残った前の版が同じ場所へ書くと、進み具合が消える。版 4 からは別の場所に保存し、初めての時だけ前の場所を読む
const KEY = 'ashen.g4', S = { id: 'JP-cls-maya', bs: {}, ok: [], tut: 0, vm: .8, vs: .9, vv: 0, df: 1, land: 0, gq: 1 };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || localStorage.getItem('ashen.g') || '{}')); } catch { }
// 4 で話と作戦が入れ替わったので、進み具合は最初から。前の版（3）で得た建造費・図面・空母は old に残し、そのまま使えるようにする
if (S.v !== 4) Object.assign(S, { v: 4, old: S.v === 3 && Array.isArray(S.ok) && S.ok.length ? { ok: S.ok, bs: S.bs || {} } : null, ok: [], bs: {}, sb: {}, seen1: 0, hb: [0, 0] });
// 無線は文字と雑音だけ
if (S.vfix !== 3) Object.assign(S, { vfix: 3, vv: 0 });
{ const d = { bs: {}, sb: {}, ok: [], hb: [0, 0] }; for (const k in d) if (!S[k] || typeof S[k] !== 'object' || Array.isArray(d[k]) !== Array.isArray(S[k])) S[k] = d[k]; if (![0, 1, 2].includes(S.gq)) S.gq = 1; if (![0, 1, 2].includes(S.df)) S.df = 1; for (const k of ['vm', 'vs']) if (!(S[k] >= 0 && S[k] <= 1)) S[k] = .8; }
let raw = ''; function save() { try { localStorage.setItem(KEY, raw = JSON.stringify(S)); } catch { } }
// 別のタブで進めた分を取り込む。取り込まないと、次に保存した時に、このタブの古い中身で上書きしてしまう
function pull() { try { const t = localStorage.getItem(KEY); if (!t || t === raw) return; const n = JSON.parse(t); if (n.v !== S.v || !Array.isArray(n.ok)) return; raw = t; Object.assign(S, n, UI.mode === 'hud' ? { id: S.id, df: S.df } : {}); Yard.reg(); UI.fresh(); } catch (e) { console.warn(e); } }
const UI = (() => {
  const $ = id => document.getElementById(id), { clamp } = W, I = Battle.I, ov = $('ov'), g = ov.getContext('2d'), mp = $('map').getContext('2d'); let dmK = '', mode = 'title', pause = 0, demo = null, mkT = 0, alT = 0, hurtV = 0, slow = 0, frames = 0, RQ = [], rT = 0, mkS = 0, pv = 0, popT = 0, pf = 0, tipT = -2, mid = 0;
  const el = (t, o = {}, ...c) => { const e = document.createElement(t); for (const k in o) k === 'on' ? Object.entries(o.on).forEach(([a, f]) => e.addEventListener(a, f)) : k in e && k !== 'style' ? k === 'textContent' ? Wrap.put(e, o[k]) : e[k] = o[k] : e.setAttribute(k, o[k]); e.append(...c.flat().filter(x => x != null).map(Wrap.f)); return e; };
  const SHIPS = [['JP-cls-maya', '主砲、対空・対艦誘導弾、短魚雷を備えるイージス艦。どの任務にも対応する。'], ['JP-cls-murasame', '汎用護衛艦。76 mm 砲の発射速度が高く、旋回が速い。誘導弾の搭載数は少ない。'], ['JP-cls-asagiri', '1980 年代に建造された汎用護衛艦。76 mm 砲の発射速度は高いが、抗堪性は低い。'], ['JP-cls-akizuki', '対空誘導弾の発射間隔が短い。僚艦と船団の防空に向く。'], ['JP-cls-mogami', '反射断面積が小さく、敵弾が逸れやすい。誘導弾の搭載数は少ない。'], ['JP-cls-kongo', '54 口径 127 mm 砲の発射速度が高く、水上目標に強い。船体が大きく、旋回は遅い。'], ['JP-cls-hatakaze', '前部と後部に 127 mm 砲を 1 門ずつ持つ。敵に舷側を向けると 2 門で射撃できる。'], ['JP-cls-hayabusa', '全長 50 m のミサイル艇。速力と旋回に優れるが、抗堪性は低い。'], ['JP-cls-asev', '建造中のイージス・システム搭載艦。誘導弾の搭載数が多く、抗堪性も高い。旋回は遅い。'],
    ['US-cls-DDG51-III', '対艦型トマホークが目標の側方へ回り込む。弾着まで時間がかかるため、遠方から射撃する。'], ['US-cls-CG47', '対空誘導弾を一度に 8 発射撃できる。主砲は前部と後部に 1 門ずつ。'], ['US-cls-DDG1000', '32 隻の計画が 3 隻に減らされた駆逐艦。155 mm 砲 2 門は威力が大きく、発射速度は低い。'], ['US-cls-LCS2', '三胴の沿海域戦闘艦。速力が高く、57 mm 砲の発射速度も高い。抗堪性は低い。'], ['KR-cls-KDX-III-B2', '抗堪性が高く、対艦誘導弾を一度に多数射撃できる。旋回は遅い。'], ['KR-cls-KDX-II', '船体、兵装ともに中程度の駆逐艦。対艦誘導弾は蛇行しながら接近し、上方から突入する。'],
    ['CN-cls-055', '130 mm 砲の威力が大きく、誘導弾の搭載数も多い。抗堪性は高く、旋回は遅い。'], ['CN-cls-052D', '055 型より小さく、旋回が速い。誘導弾の搭載数は 055 型より少ない。'], ['CN-cls-956E', '連装 130 mm 砲 2 基の発射速度が高い。超音速の対艦誘導弾は、一度に 2 発まで射撃できる。'], ['RU-cls-1164', '舷側の発射筒 16 本から、大型の超音速対艦誘導弾を射撃する。抗堪性は高く、旋回は遅い。'], ['TW-cls-tuochiang', '全長 60 m の双胴コルベット。速力と旋回に優れ、超音速の対艦誘導弾を持つ。抗堪性は低い。']], sname = id => W.IDX[id].n.replace('フライト', ' フライト ');
  const show = m => { mode = m; W.zoom(1); if (m !== 'hud') pause = 0; for (const k of ['csg', 'yard']) if ($(k)) $(k).hidden = k !== 'yard' || m !== 'yard'; if (m !== 'chart') Brief.close(); // 地図は、作戦を選ぶ画面を離れたら止める
    Cast.stage($('stg'), 0); for (const k of ['title', 'hud', 'chart', 'dock']) $(k).hidden = k !== m; $('rep').hidden = true; ov.hidden = m !== 'hud' && m !== 'dock'; $('bars').className = ''; g.clearRect(0, 0, ov.width, ov.height); };
  const alert = t => { Wrap.put($('al'), t); alT = 2.2; }, mark = (t, big) => { const sp = Battle.B?.SP; if (!big && (mkT > .5 || sp) || sp && /^(撃墜|欺瞞|命中|迎撃)/.test(t)) return; Wrap.put($('mk'), t); $('mk').classList.toggle('lg', t.length > 2); mkT = big ? 2.4 : .7; mkS = big ? 1 : 0; }, pop = v => { pv = (popT > 0 ? pv : 0) + v; popT = 1.6; setTimeout(() => { if (mkS) { $('mk').querySelector('small')?.remove(); $('mk').append(el('small', { className: 'num', textContent: '+' + pv.toLocaleString() })); } }, 0); }, tip = t => { $('spx').hidden = true; $('hud').classList.remove('hnt'); Wrap.put($('tip'), t); tipT = 7; };
  const an = (t, q) => t.replace(/\{A\}/g, () => { const n = Battle.B && Battle.B.M.an || 'あきさめ'; return q ? `「${n}」` : n; }), radio = (w, t, f, g) => { const B = Battle.B; if (B && B.sh) return; if (RQ.length < 14) RQ.push([an(w), an(t, 1), f, , , , g]); else f?.(); }; let TK = null, who = '', bub = null, bvn = null; const END = [];   // END：talk の終わりの印。後から無線が並んでも、ここで次へ進む
  // 1 度に出す文は 2 行まで。長い台詞は文の切れ目で分け、順に出す。幅は文節ごとに測り、演出の間と戦闘中の両方で 2 行に収める（途中で切り替わっても行が増えない）
  function seg(t, w) {
    const land = VW() > VH(), fc = !Cast.on && Cast.face(w), tg = land && VW() < 660, lo = VH() < 700, side = Math.max(0, $('tl').offsetLeft - 14) + Math.max(0, VW() - $('map').offsetLeft - $('map').offsetWidth - 12);
    const BW = Battle.B && !Battle.B.cine && $('rad').clientWidth || (land ? VW() - side - (tg ? 178 : 200) - Pad.geo.mw - 12 : VW()), W1 = land ? BW - (tg ? fc ? 16 : 22 : fc ? 25 : 30) - (fc ? tg ? 45 : 58 : 0) : BW - side - 28 - (fc ? lo ? 54 : 60 : 0), f1 = land ? tg ? 13.5 : 14.5 : lo ? 14 : 15, W0 = Math.min(440, land ? VW() * .76 : VW() - 32) - (fc ? 63 : 0) - 3, ok = q => Wrap.rows(q, W1 - 3, f1) < 3 && Wrap.rows(q, W0, 15) < 3; if (ok(t)) return [t];
    const cut = (t, re) => t.split(re).filter(Boolean), U = []; for (const a of cut(t, /(?<=[。！？][」』]?)(?![。！？」』])/)) if (ok(a)) U.push(a); else for (const b of cut(a, /(?<=、|……)/)) if (ok(b)) U.push(b); else U.push(...Wrap.parts(b));
    const o = [], J = l => l.join('').replace(/^　+/, ''); let l = []; for (const u of U) { if (l.length && !ok(J([...l, u]))) { o.push(l); l = []; } l.push(u); } o.push(l);
    // 最後に一言だけ残る時は、前の区切りから移してそろえる
    { const b = o[o.length - 1], a = o[o.length - 2]; while (a && a.length > 1) { const x = J([a[a.length - 1], ...b]); if (x.length > J(a.slice(0, -1)).length || !ok(x)) break; b.unshift(a.pop()); } } return o.map(J);
  }
  // 無線：人が替わったときだけ描き直す。名のある人だけ絵が出る
  // n[6]（late が作る印）：ひとまとまりの台詞。流れ始める前に期限が過ぎたら、まとめて捨てる
  let rC = 0;
  // 無線の略語の注釈。設定が「初出のみ」なら、語ごとに 2 回まで出す。返す値は、読むために延ばす秒
  const gloss = t => { const m = S.bn ?? 1, v = S.bv = S.bv || {}, r = m ? Brev.find(t).filter(q => m > 1 || !(v[q[0]] >= 2)).slice(0, 2) : []; bvn.replaceChildren(...r.map(q => el('span', {}, el('i', { textContent: q[1] }), q[2]))); bvn.hidden = !r.length; if (m === 1) for (const q of r) v[q[0]] = (v[q[0]] | 0) + 1; return r.length * .8; };
  function radioStep(dt) {
    rC += dt; rT -= dt; if (rT > 0) return; if (gq && Battle.B && !Battle.B.cine) { if (who) { $('rad').replaceChildren(); who = ''; } return; } if (Battle.B && Battle.B.SP && RQ.length && !RQ[0][5]) { if (who) { $('rad').replaceChildren(); who = ''; } return; } const n = RQ.shift(); if (!n || n === END) { if (who) { $('rad').replaceChildren(); who = ''; } if (TK) { const f = TK; TK = null; f(); } return; } if (n[6]) { const g = n[6]; if (!g.on && rC > g.t) { n[2]?.(); return radioStep(0); } g.on = 1; } const c = Cast.who(n[0]); if (n[2]) n[2](); if (who !== n[0]) { who = n[0]; $('rad').className = c.x ? 'x' : ''; const fc = Cast.on ? null : Cast.face(who); bub = el('p'); $('rad').replaceChildren(el('div', { className: 'rb' + (fc ? '' : ' nf') }, fc, el('div', {}, el('b', {}, c.nm || who, c.r ? el('small', { textContent: (c.n ? c.n + '　' : '') + c.r }) : null), bub, bvn = el('small', { className: 'bv', hidden: true })))); } const sg = n[3] ? [n[1]] : seg(n[1], n[0]); { const v = 0, T1 = q => n[5] ? .85 + q.length * .06 : .95 + q.length * .079; rT = n[3] || T1(sg[0]) + (v && sg.length < 2 ? (/！[」』]?$/.test(n[1]) ? .14 : .34) : sg.length < 2 ? .3 : 0); if (sg.length > 1) { RQ.unshift(...sg.slice(1).map((q, i) => [n[0], q, null, T1(q) + (i === sg.length - 2 ? .3 : 0), n[1], n[5]])); n[1] = sg[0]; } } Wrap.put(bub, n[1]); rT += gloss(n[1]); if (n[3]) return; const mc = (n[1].match(/カチ/g) || []).length; if (mc && n[1].length < 9) { for (let i = 0; i < mc; i++) setTimeout(() => Snd.play('mic'), 120 + i * 430); rT = 1.1 + mc * .5; return; } Snd.play(c.x ? 'radiox' : 'radio');
  }
  let sw = 0; const talk = (l, f) => { if (Battle.B && Battle.B.sh) return; RQ = sw ? [] : [...l.map(([w, t, ...q]) => [an(w), an(t), ...q]), END]; sw = 0; rT = 0; TK = f; }, hush = () => {}, next = () => { if (TK || RQ.length) { rT = 0; hush(); } }, skipTalk = () => { hush(); if (Battle.outro) { RQ = []; TK = null; sw = 0; rT = 0; $('rad').replaceChildren(); who = ''; card(null); fade(0); Cast.stage($('stg'), 0); return Battle.finish(); } if (!TK) { sw = 1; return; } RQ = []; rT = 0; };
  let cdT = 0; const card = (a, b) => { const q = Battle.B; if (a && q && !q.cine && !q.over) a = null; cdT = 0; $('card').hidden = !a; // 演出を飛ばした後に遅れて来た札は出さない
    if (a) { Wrap.put($('card').firstElementChild, a); Wrap.put($('card').lastElementChild, b); } };
  let gq = null, gT = 0; const goal = (a, b) => { gq = [a, b]; gT = 0; $('gol').hidden = true; };
  let toT; function toast(t, keep) { const e = $('toast'); Wrap.put(e, t); e.hidden = !t; clearTimeout(toT); if (!keep) toT = setTimeout(() => e.hidden = true, 2100); }
  const fade = v => { $('fd').style.opacity = v; }, white = () => { const e = $('wh'); e.style.transition = 'none'; e.style.opacity = matchMedia('(prefers-reduced-motion:reduce)').matches ? .2 : .72; requestAnimationFrame(() => requestAnimationFrame(() => { e.style.transition = 'opacity 1.5s'; e.style.opacity = 0; })); };
  const num = v => String(v).split('　').map(w => el('span', { className: 'nb' }, w.split(/(\d[\d,.]*)/).filter(Boolean).map(t => /^\d/.test(t) ? t : el('small', { textContent: t })))), row = (a, v, c = '') => v == null ? null : el('div', {}, el('dt', { textContent: a }), el('dd', { className: c }, /\bn\b/.test(c) && typeof v !== 'object' ? num(v) : v)), rows = (c, ...l) => el('dl', { className: 'rw ' + c }, ...l.filter(Boolean));
  const tap = f => () => { Snd.init(); Snd.play('click'); f(); }, B = (t, f, c = '') => el('button', { className: 'plate ' + c, on: { click: tap(f) } }, el('span', { textContent: t })), P = (t, c = '') => el('p', { textContent: t, className: c }), H = t => el('h2', { textContent: t }), acts = (...b) => el('div', { className: 'acts' }, ...b);
  let bk = null, kb = 0; addEventListener('keydown', () => { kb = 1; }, true); addEventListener('pointerdown', () => { kb = 0; }, true); function dlg(...c) { if ($('dlg').hidden) bk = document.activeElement; $('dbox').replaceChildren(...c.filter(Boolean)); $('dlg').hidden = false; tame(); $('dbox').scrollTop = 0; (kb && $('dbox').querySelector('.pri,.acts button') || $('dbox')).focus({ preventScroll: true }); } const shut = () => { if ($('dlg').hidden) return; $('dlg').hidden = true; tame(); if (kb && bk && bk.isConnected && bk !== document.body) bk.focus({ preventScroll: true }); bk = null; };
  function relay() { View.apply(); W.resize(); if (Cast.on) Cast.stage($('stg'), Cast.on); if (mode === 'chart') Brief.size(); turnB(); } const turn = () => { S.land = S.land ? 0 : 1; save(); View.set(S.land); relay(); };

  // ───────── 見出しの帯：戻る、題、副題
  const HD = (f, t, s, ...r) => el('header', { className: 'hd' }, el('button', { className: 'bk', 'aria-label': '戻る', on: { click: tap(f) } }), el('b', { textContent: t }), s ? el('span', { textContent: s }) : null, ...r);

  // ───────── 作戦を選ぶ：左に命令、右に海図（brief.js の desk）。6 つの作戦を 1 期として並べる
  const CHS = ['沖縄・奄美', '大隅海峡', '九州南方', '奄美奪還', '沖縄・大東'], chOf = id => Math.floor((id - 1) / 6), top = () => S.all ? 99 : S.ok.reduce((m, i) => Math.max(m, i), 0) + 1; let cch = 0;
  const ALL = () => Object.values(Battle.MS).sort((a, b) => a.id - b.id), INCH = () => ALL().filter(m => chOf(m.id) === cch), LIST = () => INCH().filter(m => m.id <= top());
  const seg3 = (l, i, f, n) => el('div', { className: 'sg', role: 'group', 'aria-label': n }, l.map((t, j) => el('button', { 'aria-pressed': i === j, on: { click: e => { [...e.currentTarget.parentNode.children].forEach((b, q) => b.setAttribute('aria-pressed', q === j)); f(j); } } }, t)));
  // 作戦命令の番号と、発令した所
  const order = m => /^作戦命令/.test(m.no || '') ? '第 4 水上戦群 ' + m.no : m.no || '';
  function heads() {
    const kb = $('tms').contains(document.activeElement), last = ALL()[ALL().length - 1].id, mx = Math.min(CHS.length - 1, chOf(Math.min(top(), last)));
    const jump = d => { cch = clamp(cch + d, 0, mx); const q = LIST(); chart((q.find(m => !S.ok.includes(m.id)) || q[0]).id); };
    const ar = (d, t) => el('button', { className: 'ar' + (d > 0 ? ' n' : ''), 'aria-label': t, disabled: d < 0 ? cch < 1 : cch >= mx, on: { click: tap(() => jump(d)) } });
    const war = mid && Sea.war(Battle.MS[mid]), hd = HD(title, '作戦', `第 ${cch + 1} 期　${CHS[cch]}`, war ? el('em', { textContent: war }) : null);
    $('chp').replaceChildren(...hd.childNodes);
    $('tms').replaceChildren(ar(-1, '前の期'), ...INCH().map(m => { const un = m.id > top(); return el('button', { className: S.ok.includes(m.id) ? 'ok' : un ? '' : 'ye', disabled: un, 'aria-pressed': m.id === mid, 'aria-label': `作戦 ${m.id}　${un ? 'まだ選べない' : m.n}`, on: { click: tap(() => pick(m.id)) } }, String(m.id).padStart(2, '0')); }), ar(1, '次の期'));
    if (kb) $('tms').querySelector('[aria-pressed=true]')?.focus();
  }
  function pick(id, first) {
    mid = id; const m = Battle.MS[id], bs = S.bs[id], new1 = !S.sb?.[id]; heads();
    if (first) Brief.desk({ host: $('chart'), sel: id, list: () => LIST().map(m => ({ id: m.id, n: m.n, done: S.ok.includes(m.id) })), pick: i => { Snd.init(); Snd.play('click'); pick(i); } }); else Brief.aim(id);
    const go = B('出撃', () => { if (go.dataset.k) return; go.dataset.k = 1; go.classList.add('ack'); Snd.play('ok'); held(async () => { await new Promise(r => setTimeout(r, 260)); await embark(1); }, () => chart(id)); }, 'red'), bf = B('作戦説明', () => brief(id), new1 ? 'pri' : '');
    $('ord').replaceChildren(el('p', { className: 'no' }, order(m), el('span', { textContent: m.date || '' })), el('h2', { className: 'in', textContent: m.n }),
      el('div', { className: 'sc' }, rows('', m.sit ? row('情況', m.sit) : null, ...(m.ob || []).map(([a, b]) => row(a, b)), bs ? row('前回評定', `${bs[1]}　${bs[0].toLocaleString()}`) : null), m.sea?.news ? news('ほかの海域', m.sea.news) : null),
      el('div', { className: 'st2' }, el('small', { textContent: '使用艦' }), el('button', { className: 'lk', 'aria-label': '使用艦を変える　' + sname(S.id), on: { click: tap(() => dock('chart')) } }, sname(S.id).replace(/（.*/, '')), el('small', { textContent: '難度' }), seg3(DFS.map(d => d.n), S.df, i => { Snd.play('click'); S.df = i; save(); }, '難度'), null),
      el('div', { className: 'act' }, ...(new1 ? [bf, go] : [go, bf])));
  }
  // ───────── 作戦説明：敵情 → 任務 → 留意事項 の順に話す（brief.js）
  const brf = v => { $('ord').inert = $('chp').inert = $('tms').inert = !!v; }; // 作戦説明の間は、裏の命令に焦点を移さない
  function brief(id) {
    const m = Battle.MS[id]; if (!(m.brf || []).length) return sortie(1); brf(1); const seen = () => { (S.sb ||= {})[id] = 1; save(); Brief.close(); brf(null); };
    Brief.open(id, { host: $('chart'), go: () => { Snd.play('ok'); seen(); mid = id; UI.brisk = 0; sortie(1); }, end: () => { seen(); chart(id); } });
  }
  function chart(id) { UI.brisk = 0; hush(); toast(''); brf(null); Brief.close(); Battle.stop(); endDemo(); shut(); fade(0); Snd.music('title'); show('chart'); if (id) mid = id; if (!mid || !Battle.MS[mid] || mid > top()) mid = (ALL().find(m => !S.ok.includes(m.id)) || ALL()[0]).id; cch = chOf(mid); pick(mid, 1); }

  // ───────── 艦艇を選ぶ：左に一覧、右の上に実物、下に要目
  const dk = { a: .7, e: 0, g: 0, i: 0, from: 'title' }, NAT = { JP: '日本', US: '米国', KR: '韓国', CN: '中国', RU: 'ロシア', TW: '台湾' };
  async function dock(from, id = S.id) { dk.from = from || dk.from; if (mode !== 'dock') await held(async () => { Battle.stop(); endDemo(); show('none'); toast('読み込み中', 1); await W.setSky('ash'); W.step(9); cvs(); dk.i = Math.max(0, SHIPS.findIndex(s => s[0] === id)); show('dock'); }); cvs(); if (Deck.won() && !S.cvn) { S.cvn = 1; save(); if (id === S.id) dk.i = SHIPS.findIndex(s => Deck.CV[s[0]]); } if (!SHIPS[dk.i]) dk.i = 0; list(); await moor(dk.i, 1); }
  const back = () => dk.from === 'chart' ? chart(mid) : title();
  // 全 30 作戦を終えると、20 隻の後ろに空母 5 隻が並ぶ
  const cvs = () => { const n = SHIPS.findIndex(s => Deck.CV[s[0]]), on = Deck.won(); if (on && n < 0) SHIPS.splice(20, 0, ...Deck.ORD.map(id => [id, Deck.CV[id].des])); else if (!on && n >= 0) SHIPS.splice(n, Deck.ORD.length); };
  Yard.ships = SHIPS;
  function list() {
    cvs(); const G = []; let last = '';
    SHIPS.forEach(([id], i) => {
      const own = id[0] === 'Y', k = own ? '設計艦' : Deck.CV[id] ? '航空母艦' : NAT[id.slice(0, 2)], s = W.IDX[id]; if (k !== last) G.push(el('h3', { textContent: last = k }));
      G.push(el('button', { 'data-i': i, className: id === S.id ? 'me' : '', on: { click: tap(() => moor(i)) } }, el('b', { textContent: sname(id).replace(/（.*| フライト .*| Batch.*/, '') }), el('small', { textContent: `${Math.round(s.d).toLocaleString()} t　${s.kn} kt` })));
    });
    if (Deck.OPEN && !Deck.won()) G.push(el('div', { className: 'cvl2' }, el('b', { textContent: '航空母艦 5 隻' }), el('small', { textContent: '全 30 作戦の終了後に使用可' })));
    G.push(el('button', { className: 'add', on: { click: tap(() => Yard.openScreen()) } }, el('b', { textContent: '艦艇設計' }), el('small', { textContent: '新しく設計する' })));
    $('dk').replaceChildren(HD(back, '艦艇'), el('div', { className: 'dl' }, G), el('div', { className: 'di' }));
  }
  // 性能の表。使用中の艦と違う艦では、使用中の艦との増減を出す
  const perfOf = id => { const a = Perf.ship(S.id), b = Perf.ship(id), K = ['gun', 'rl', 'ssm', 'sam', 'cw', 'ml', 'kn', 'turn', 'hp']; if (!b) return null; return el('div', {}, el('p', { className: 'cmp1', textContent: id === S.id || !a ? '性能（まや型の値を 100 とする）' : `性能（${sname(S.id).replace(/（.*| フライト .*| Batch.*/, '')}との比較）` }), Perf.table(id === S.id || !a ? b : a, id === S.id || !a ? null : b, K)); };
  async function moor(i, now) {
    dk.i = i; const [id, t] = SHIPS[i], s = W.IDX[id], AM = Arms.SPEC[id], cq = Deck.CV[id], L = $('dk').querySelector('.dl'), bt = [...L.querySelectorAll('[data-i]')];
    bt.forEach(b => b.classList.toggle('on', +b.dataset.i === i)); L.querySelector('.on')?.scrollIntoView({ block: 'center', inline: 'center', behavior: now ? 'auto' : 'smooth' });
    $('dk').querySelector('.di').replaceChildren(el('div', { className: 'hd2' }, el('h2', { className: 'in', textContent: sname(id) }), el('div', { className: 'act' }, id === S.id ? dk.from === 'chart' ? B('作戦へ戻る', back, 'pri') : '' : B('この艦を使用', () => { S.id = id; save(); if (dk.from === 'chart') return chart(mid || undefined); list(); moor(i, 1); }, 'pri'))), el('p', { className: 'ds', textContent: t }),
      el('div', { className: 'sc' + (cq ? ' cq' : '') }, rows('', row('全長', `${s.l.toFixed(1)} m`), row('排水量', `満載 ${Math.round(s.d).toLocaleString()} t`), ...(cq ? [row('最大速力', `${s.kn} kt`), row('搭載機', `${cq.cap} 機`)] : [row('主砲', AM.gun.n), row('対艦', AM.ssm.n), row('対空', AM.sam.n), row('水雷', s.q || s.tq ? '324 mm 短魚雷' : 'なし')])),
        cq ? rows('', row('対艦', AM.air.n), row('防空', AM.jet.n), row('対潜', AM.hel.n)) : perfOf(id)));
    toast(W.MOD[id] ? '' : '読み込み中', 1); try { await W.need([id]); } catch (e) { console.warn(e); if (mode === 'dock' && dk.i === i) toast('読み込めませんでした。もう一度押してください'); return; } if (mode !== 'dock' || dk.i !== i) return; toast(''); if (demo) demo.dispose(); demo = Ship.make(Ship.blank(id), { wake: false, shadow: true }); demo.t = 0; demo.x = 0;
  }
  // 実物に、全長の寸法線と装備の引き出し線を重ねる
  let tags = null; function gauge() {
    const w = VW(), h = VH(), r = Math.min(devicePixelRatio || 1, 2), L = demo.L, cam = W.cam; if (ov.width !== Math.round(w * r)) ov.width = Math.round(w * r); if (ov.height !== Math.round(h * r)) ov.height = Math.round(h * r); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); cam.updateMatrixWorld(); const v = new THREE.Vector3(), P = (x, y, z) => { v.set(x, y, 250 + z).project(cam); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h]; };
    if (!tags || tags.d !== demo) {
      tags = { d: demo, l: [] }; const id = SHIPS[dk.i][0], cq = Deck.CV[id], AM = Arms.SPEC[id];
      if (cq) { const [a, z, b] = cq.cats[0]; tags.l.push([cq.vert || cq.ramp ? '発艦位置' : 'カタパルト', (a + b) / 2 - cq.cx, cq.y, z], ['艦橋', cq.isl[0] - cq.cx, cq.y + 26, cq.isl[1]], ['近接防御', cq.cw[0][0], cq.y + 2, cq.cw[0][1]]); }
      else try { const f = Battle.spots(demo), q = demo.items.find(i => i.w ? i.w.k === 'gun' : i.pit != null); if (q) tags.l.push([AM.gun.n.replace(/　.*/, ''), q.x, q.y + 3, q.z]); if (f.v?.[0] && W.IDX[id].v > 0) tags.l.push(['垂直発射装置', f.v[0].x, f.v[0].y, 0]); if (f.c?.[0]) tags.l.push(['近接防御', f.c[0].x, f.c[0].y, f.c[0].z || 0]); if (f.s) tags.l.push([AM.ssm.n.replace(/ [＋+].*/, ''), f.s.x, f.s.y, 0]); } catch (e) { console.warn(e); }
      tags.t = performance.now();
    }
    const k = clamp((performance.now() - tags.t) / 600, 0, 1), LN = 'rgba(214,228,230,.62)', C = []; for (const x of [-.5, .5]) for (const y of [0, demo.top]) for (const z of [-.5, .5]) C.push(P(x * L, y, z * demo.B)); const x0 = Math.min(...C.map(c => c[0])), x1 = Math.max(...C.map(c => c[0])), y0 = Math.min(...C.map(c => c[1])); g.lineCap = 'butt'; g.lineJoin = 'miter'; g.shadowBlur = 0; g.strokeStyle = LN; g.lineWidth = .8;
    // 全長：手前の舷側の海面に置く
    const sd = Math.sin(dk.a) > 0 ? 1 : -1, zz = sd * (demo.B / 2 + L * .07), a = P(-L / 2, 0, zz), b = P(L / 2, 0, zz), a1 = P(-L / 2, 0, sd * demo.B * .3), b1 = P(L / 2, 0, sd * demo.B * .3), al = clamp((Math.hypot(b[0] - a[0], b[1] - a[1]) - 90) / 60, 0, 1) * k;
    if (al > 0) { g.globalAlpha = al; g.beginPath(); for (const [p, q] of [[a, a1], [b, b1], [a, b]]) { g.moveTo(...p); g.lineTo(...q); } g.stroke(); Pad.txt(g, `${W.IDX[SHIPS[dk.i][0]].l.toFixed(1)} m`, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 13, '#dfe8e7', Pad.F(11)); }
    // 装備：左から並べて、重なる分は右へ送る
    const Q = tags.l.map(([t, x, y, z]) => [t, ...P(x, y, z)]).sort((p, q) => p[1] - q[1]); g.font = Pad.F(11); const ws = Q.map(q => g.measureText(q[0]).width), xs = [], li = w > h ? 232 * w / 675 : 12, lo = w - 14; Q.forEach((q, i) => { xs[i] = Math.max(q[1] - ws[i] / 2, i ? xs[i - 1] + ws[i - 1] + 16 : Math.max(li, x0 - 20)); }); const over = Q.length ? xs[Q.length - 1] + ws[Q.length - 1] - Math.min(lo, x1 + 60) : 0; if (over > 0) for (let i = Q.length - 1, lim = 1e9; i >= 0; i--) { xs[i] = Math.min(xs[i], Math.min(lo, x1 + 60) - ws[i], lim - ws[i] - 16); lim = xs[i]; }
    const ty = Math.max(y0 - 10, w > h ? 52 : 66); Q.forEach((q, i) => { const m = clamp(q[1], xs[i], xs[i] + ws[i]); g.globalAlpha = k; g.strokeStyle = LN; g.lineWidth = .8; g.beginPath(); g.moveTo(xs[i], ty + 4.5); g.lineTo(xs[i] + ws[i], ty + 4.5); g.moveTo(m, ty + 4.5); g.lineTo(q[1], q[2]); g.stroke(); g.fillStyle = '#d6e4e6'; g.beginPath(); g.arc(q[1], q[2], 1.8, 0, 7); g.fill(); Pad.txt(g, q[0], xs[i], ty, '#dfe8e7', Pad.F(11), 'left', 2); }); g.globalAlpha = 1;
  }
  { const d = $('dock'); let q = null; d.addEventListener('pointerdown', e => { q = View.pt(e); dk.g = 1; }); addEventListener('pointermove', e => { if (!q) return; const p = View.pt(e); dk.a -= (p[0] - q[0]) * .006; dk.e = clamp(dk.e + (p[1] - q[1]) * .004, -.06, .7); q = p; }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { q = null; dk.g = 0; }); }
  // 切り替えの間は、前の画面のボタンが効かないようにする。通信が止まって 8 秒たったら「やめる」を出す
  let hN = 0; const tame = () => { const d = !$('dlg').hidden; $('app').classList.toggle('dl', d); for (const c of $('app').children) if (c.id !== 'toast' && c.id !== 'quit') c.inert = hN > 0 || d && c.id !== 'dlg'; };
  async function held(f, back) { const q = $('quit'); let d = 0; hN++; tame(); const end = () => { if (d) return; d = 1; clearTimeout(t); q.hidden = true; hN--; tame(); }, t = back ? setTimeout(() => { q.onclick = () => { end(); toast(''); Snd.play('click'); back(); }; q.hidden = false; }, 8000) : 0; try { return await f(); } finally { end(); } }
  const sortie = ph => held(() => embark(ph), () => chart(mid));
  let eN = 0; async function embark(ph) { if (Deck.CV[S.id] && !Deck.won()) S.id = 'JP-cls-maya'; const n = ++eN, gone = () => n !== eN || mode !== 'none'; hush(); sw = 0; gq = null; $('gol').hidden = true; RQ = []; rT = 0; TK = null; who = ''; $('rad').replaceChildren(); $('tip').textContent = ''; shut(); fade(1); toast('出港準備中', 1); await new Promise(r => setTimeout(r, 40)); endDemo(); show('none'); card(null); Sea.reset(); try { await W.need(Ship.types(Ship.blank(S.id))); if (gone()) return; if (!await Battle.start(mid, Ship.blank(S.id), ph)) return; } catch (e) { if (gone()) return; console.error(e); Battle.stop(); chart(mid); toast('読み込めませんでした。もう一度試してください'); return; } toast(''); show('hud'); if (Battle.B.cine?.talk) UI.stage(Battle.M.deck || 'crew'); fade(0); pause = 0; frames = 0; if (ph === 1) card(Battle.MS[mid].code, Battle.MS[mid].n); }
  const endDemo = () => { if (demo) { demo.dispose(); demo = null; Port.close(); } };
  const turnB = () => { $('bTurn').hidden = innerWidth > innerHeight; $('bTurn').textContent = S.land ? '縦画面' : '横画面'; };
  const menus = () => {
    const m = ALL().find(m => !S.ok.includes(m.id)), d = m || ALL()[ALL().length - 1]; if (!Object.hasOwn(W.IDX, S.id) || Deck.CV[S.id] && !Deck.won()) S.id = 'JP-cls-maya';
    const put = (id, t) => { $(id).lastChild.textContent = t; }; put('bCamp', m ? m.n : '全作戦終了'); put('bShip', Deck.won() && !S.cvn ? '航空母艦を使用できる' : sname(S.id)); put('bYard', `建造費 ${Yard.money().toLocaleString()} 億円`);
    const f = document.querySelectorAll('#title .ft span'); f[0].textContent = '護衛艦「いしづち」'; f[1].textContent = `${(d.date || '').split('　')[0]}　${(Sea.war(d) || '').split('　')[0]}`;
  };
  // 表題の後ろ：荒れた海を行く艦を、低い所から望遠で撮る。全作戦を終えた後は夜明けの海
  let tN = 0; async function title() {
    const n = ++tN; hush(); toast(''); brf(null); Brief.close(); Battle.stop(); endDemo(); shut(); show('title'); fade(0); turnB(); menus(); Snd.music('title');
    if (S.old && !S.o4) { S.o4 = 1; save(); dlg(H('作戦の全面改訂'), P('30 の作戦を、新しい内容で全部作り直した。作戦は 1 から始まる。'), P(`前の版で造った艦、建造費${Deck.OPEN && S.old.ok.length > 29 ? '、航空母艦' : ''}、使用できる装備は残っている。`), acts(B('閉じる', shut, 'pri'))); }
    await W.setSky(ALL().every(m => S.ok.includes(m.id)) ? 'dawn' : 'storm'); await W.need(['JP-cls-maya']); if (mode !== 'title' || n !== tN) return; W.islands([]); demo = Ship.make(Ship.blank('JP-cls-maya'), { wake: true, shadow: true }); demo.t = 0; demo.x = 0;
  }
  const seaShot = dt => { const L = demo.L, pr = VW() < VH(), a = -.55 + Math.sin(demo.t * .04) * .05, D = L * (pr ? 1.9 : 1.15), fx = demo.x + .06 * L, k = VH() / 390, c = W.cam; demo.x += 8.5 * dt; demo.place(demo.x, 250, 0, 14, 0, dt, {}); c.up.set(0, 1, 0); c.position.set(fx + Math.cos(a) * D, 17 + D * .015 + Math.sin(demo.t * .5) * .5, 250 + Math.sin(a) * D); c.lookAt(fx, 17, 250); W.zoom(1.7); c.setViewOffset(VW(), VH(), pr ? 0 : -VW() * .185, pr ? VH() * .06 : -35 * k, VW(), VH()); };

  // ───────── 戦闘詳報：左に評定と表、右に切り替えの欄（交戦経過・航跡図・その後の状況）
  const news = (h, l) => el('div', { className: 'nw' }, el('small', { textContent: h }), l.map(t => P(t)));
  const dur = T => `${T / 60 | 0} 分 ${String(Math.floor(T % 60)).padStart(2, '0')} 秒`;
  // 作戦の中の時刻（0530 の形）。日時の無い任務では、始まってからの分と秒
  const clock = (m, t) => { const q = /　(\d\d)(\d\d)$/.exec(m.date || ''), p = v => String(v).padStart(2, '0'); if (!q) return `${t / 60 | 0}:${p(Math.floor(t % 60))}`; const n = (+q[1] * 60 + +q[2] + Math.floor(t / 60)) % 1440; return p(n / 60 | 0) + p(n % 60); };
  function sheet(o) {
    const r = $('rep'), T = o.tabs.filter(t => t && t[1]), pg = el('div', { className: 'pg' }), tb = el('div', { className: 'tb', role: 'group', 'aria-label': '表示する欄' }, T.map(([n], i) => el('button', { 'aria-pressed': !i, textContent: n, on: { click: tap(() => open(i)) } })));
    const open = i => { [...tb.children].forEach((b, k) => b.setAttribute('aria-pressed', k === i)); pg.replaceChildren(...T[i][1]()); pg.scrollTop = 0; };
    $('hud').hidden = true; ov.hidden = true; r.hidden = false; r.className = ''; r.scrollTop = 0;
    r.replaceChildren(HD(o.back, '戦闘詳報', o.ttl), el('div', { className: 'gd1' },
      el('div', { className: 'gr' }, o.rk ? el('strong', { textContent: o.rk, 'aria-label': '評定　' + o.rk }) : null, el('span', {}, el('small', { textContent: o.note || '評定' }), o.sc == null ? null : el('u', { textContent: o.sc.toLocaleString() }), o.rec ? el('em', { textContent: '自己最高' }) : null)),
      el('table', {}, o.rows.filter(Boolean).map(([a, v, hot]) => el('tr', {}, el('th', { textContent: a }), el('td', { className: hot ? 'hot' : '', textContent: v }))))), el('div', { className: 'lg' }, tb, pg), el('div', { className: 'act' }, o.acts)); open(0);
  }
  // 交戦経過：撃沈・撃墜は、続けて起きた同じ物を 1 行にまとめる
  const kin = n => n.replace(/^(第 \d+ の?|\d+ 番|[前中後]部|[右左][内外]の|(中央|[右左]翼)の)(?=砲塔|冷却塔|排水口|エンジン|揚力ノズル|結合部)/, '');
  function course(b) {
    const V = (b.ev || []).map(([t, s]) => [t, s]), K = [];
    for (const e of [...b.log].sort((p, q) => p.t - q.t)) { const n = kin(e.n), q = K[K.length - 1], k = { a: ['撃墜', '機'], f: ['撃墜', '機'], s: ['撃沈', '隻'], m: ['撃沈', '隻'], l: ['撃沈', '隻'], u: ['撃沈', '隻'], b: ['無力化', '隻'], n: ['処分', '個'] }[e.k] || ['破壊', '']; if (q && q.n === n && e.t - q.t1 < 26) { q.c++; q.t1 = e.t; } else K.push({ n, c: 1, t: e.t, t1: e.t, k }); }
    for (const q of K) V.push([q.t, `${q.n}${q.c > 1 && q.k[1] ? ` ${q.c} ${q.k[1]}` : ''}を${q.k[0]}`]);
    return V.sort((p, q) => p[0] - q[0]).slice(0, 40).map(([t, s]) => el('li', {}, el('time', { textContent: clock(b.M, t) }), el('span', { textContent: s })));
  }
  function result(b, p) {
    hush(); if (window.CSG && CSG.nm) CSG.rest(); const T = b.tEnd || b.t, r = $('rep'), ttl = `${order(b.M)}　${b.M.n}`;
    if (!b.win) {
      Snd.play('ng'); const cp = b.cp; S.ls = S.li === b.id ? (S.ls || 0) + 1 : 1; S.li = b.id; save(); $('hud').hidden = true; ov.hidden = true; r.hidden = false; r.scrollTop = 0; r.className = 'lost';
      r.replaceChildren(el('div', {}, el('p', { className: 'k' }, el('b', { textContent: '作戦失敗' }), el('span', { textContent: b.M.n })), el('h2', { className: 'in', textContent: b.wy + '。' }), rows('', row('交戦時間', dur(T)), b.kills ? row('撃沈・撃墜', `${b.kills}`) : null),
        acts(B(cp > 1 ? 'この局面から再開' : '再出撃', () => { UI.brisk = 1; sortie(cp); }, 'pri'), cp > 1 ? B('最初から', () => sortie(1)) : null, S.df > 0 && S.ls >= 2 ? B(`難度を「${DFS[S.df - 1].n}」に下げる`, () => { S.df--; save(); UI.brisk = 1; sortie(cp); }) : null, B('作戦一覧', () => chart(b.id))))); return;
    }
    const hr = b.shot ? b.hit / b.shot : 0, dmg = b.took / p.max, g0 = b.M.gauge ? b.gauge : 100, ls = b.M.loss && b.M.loss(), lq = ls ? ls[1] / ls[2] : 0, sc = Math.round(Math.max(0, b.score - lq * 4000) + g0 * 40 + Math.max(0, 1 - dmg) * 3000 + Math.max(0, 600 - T) * 8) * DF().sc | 0;
    const rk = b.re ? '' : g0 > 88 && dmg < .5 && lq < .12 ? 'S' : g0 > 70 && dmg < 1 && lq < .6 ? 'A' : g0 > 45 && dmg < 2 ? 'B' : 'C', rec = !b.re && sc > (S.bs[b.id]?.[0] || 0), y0 = Yard.got(), m0 = Yard.money(), c0 = Deck.won(); if (rec) S.bs[b.id] = [sc, rk]; if (!S.ok.includes(b.id)) S.ok.push(b.id); save(); const y1 = Yard.got().filter(n => !y0.includes(n)), m1 = Yard.money();
    const pl = b.M.plan, nx = Battle.MS[b.id + 1], sunk = {}; for (const e of b.log) { const n = kin(e.n); sunk[n] = (sunk[n] || 0) + 1; } const mr = b.M.rows ? b.M.rows() : [], kl = Object.entries(sunk).map(([n, c], i) => [i ? '' : '戦果', `${n}　${c}`]);
    const war = (b.M.sea?.after || []).map(t => typeof t === 'function' ? t(b) : t).filter(Boolean), got = [m1 > m0 ? `建造費　${m1 - m0} 億円を追加配当（計 ${m1.toLocaleString()} 億円）` : '', y1.length ? `使用できる装備　${y1.join('、')}` : '', !c0 && Deck.won() ? '航空母艦 5 隻を使用できる' : ''].filter(Boolean);
    sheet({
      back: () => chart(b.id), ttl, rk, rec, sc: b.re ? null : sc, note: b.re ? '途中から再開したため、評定なし' : '評定',
      rows: [['交戦時間', dur(T)], ...kl, ...mr.map(q => [q[0], q[1]]), b.M.gauge ? b.M.gk ? [b.M.gk, Math.round(b.gauge) + ' %'] : [b.M.gauge + 'の損傷', 100 - Math.round(b.gauge) + ' %'] : null, ls ? [ls[0], `${ls[1]} 隻`, ls[1]] : null, ['船体の損傷', `延べ ${Math.round(dmg * 100)} %`, dmg >= 1],
        b.saved && !mr.some(q => /救助|乗員/.test(q[0])) ? ['救助者', `${b.saved} 名`] : null, b.shotd ? ['撃墜した誘導弾', `${b.shotd} 発`] : null, b.dcy ? ['欺瞞した誘導弾', `${b.dcy} 発`] : null, b.coN ? ['協同攻撃', `${b.coN} 回`] : null, b.lau && p.air ? ['発艦機数', `${b.lau} 機`] : null, b.acl ? ['未帰還機', `${b.acl} 機`, 1] : null, b.shot ? [p.air ? '機関砲の命中率' : '主砲の命中率', Math.round(Math.min(1, hr) * 100) + ' %'] : null],
      tabs: [['交戦経過', () => [el('ol', {}, course(b))]],
        war.length || got.length || b.M.doc ? ['その後の状況', () => [b.M.doc ? el('div', { className: 'doc' }, el('small', { textContent: b.M.dt || '押収文書' }), el('b', { textContent: b.M.doc[0] }), ...b.M.doc.slice(1).map(t => P(t))) : null, war.length ? news('戦況', war) : null, got.length ? news('艦艇設計', got) : null].filter(Boolean)] : null,
        ['航跡図', () => { const tk = el('canvas', { width: 1000, height: 560 }), bp = pl && el('canvas', { width: 960, height: 612 }); setTimeout(() => { track(tk, b); if (pl) plan(bp, pl); }, 0); return [el('figure', {}, tk, el('figcaption', { textContent: '白が本艦、赤が敵、× は撃沈・撃墜の位置。1 目盛 500 m' })), bp ? el('figure', {}, bp, el('figcaption', { textContent: pl.cap })) : null].filter(Boolean); }]],
      acts: [nx ? B('次の作戦', () => chart(b.id + 1), 'pri') : null, B('再出撃', () => sortie(1)), B('作戦一覧', () => chart(b.id))].filter(Boolean)
    }); setTimeout(() => Snd.play('ok'), 420);
  }
  const ground = (q, w, h, s, ox = 0, oy = 0) => { q.fillStyle = '#0d1417'; q.fillRect(0, 0, w, h); q.lineWidth = 1; q.strokeStyle = 'rgba(170,186,190,.13)'; q.beginPath(); for (let x = ox % s; x <= w; x += s) { q.moveTo(x, 0); q.lineTo(x, h); } for (let y = oy % s; y <= h; y += s) { q.moveTo(0, y); q.lineTo(w, y); } q.stroke(); };
  function plan(c, pl) { const q = c.getContext('2d'), t0 = performance.now(); let done = 0; (function draw() { if (!c.isConnected || done) return; requestAnimationFrame(draw); const u = clamp((performance.now() - t0) / 2600, .02, 1); ground(q, 960, 612, 80, 0, 40); q.strokeStyle = '#dbe6e6'; const k = pl.draw(q, 960, 560, u); if (u >= 1) { q.fillStyle = q.strokeStyle = '#a9b9bb'; q.lineWidth = 1.2; const x0 = k.X(k.lo), x1 = k.X(k.hi), y = 578; q.beginPath(); for (const [a, b] of [[x0, 1], [x1, -1]]) { q.moveTo(a, y - 9); q.lineTo(a, y + 9); q.moveTo(a, y); q.lineTo(a + b * 12, y - 4); q.moveTo(a, y); q.lineTo(a + b * 12, y + 4); } q.moveTo(x0, y); q.lineTo(480 - pl.d.length * 11 - 26, y); q.moveTo(480 + pl.d.length * 11 + 26, y); q.lineTo(x1, y); q.stroke(); q.font = Pad.F(27); q.textAlign = 'center'; q.fillStyle = '#e6e9e5'; q.fillText(pl.d, 480, y + 10); q.textAlign = 'left'; q.fillText(pl.t, 26, 48); done = 1; } })(); }
  function track(c, b) {
    const pt = b.M.port, q = c.getContext('2d'), CW = c.width, CH = c.height; let a = pt ? [Port.QX - 200, -500, Port.QX, 500] : [1e9, 1e9, -1e9, -1e9]; for (const f of b.trk) for (let i = 0; i < f.length; i += 2) { a[0] = Math.min(a[0], f[i]); a[1] = Math.min(a[1], f[i + 1]); a[2] = Math.max(a[2], f[i]); a[3] = Math.max(a[3], f[i + 1]); } if (a[0] > a[2]) a = [0, 0, 1, 1];
    const k = Math.min(880 / Math.max(700, a[2] - a[0]), 470 / Math.max(420, a[3] - a[1])), u0 = b.M.nr ? -1 : 1, X = x => CW / 2 + u0 * (x - (a[0] + a[2]) / 2) * k, Y = z => CH / 2 + u0 * (z - (a[1] + a[3]) / 2) * k; ground(q, CW, CH, 500 * k, X(0), Y(0));
    const land = P => { q.save(); q.beginPath(); P.forEach(p => q.lineTo(...p)); q.closePath(); q.fillStyle = 'rgba(150,160,150,.16)'; q.fill(); q.strokeStyle = 'rgba(200,210,205,.6)'; q.lineWidth = 1.5; q.stroke(); q.restore(); };
    if (pt) land([[X(Port.QX), Y(-900)], [X(Port.QX), Y(900)], [X(Port.QX) - 900 * u0, Y(900)], [X(Port.QX) - 900 * u0, Y(-900)]]);
    else if (Land.on) { const o = Land.on; q.save(); q.imageSmoothingEnabled = true; q.globalAlpha = .55; q.drawImage(Land.pic(), X(o.x - o.half), Y(o.z - o.half), X(o.x + o.half) - X(o.x - o.half), Y(o.z + o.half) - Y(o.z - o.half)); q.restore(); }
    else for (const [x, z, r] of b.M.isl || []) land(Array.from({ length: 40 }, (_, i) => { const t = i / 40 * 6.283, R = r * .78 * (1 + .05 * Math.sin(t * 3 + r) + .03 * Math.sin(t * 7)); return [X(x + Math.cos(t) * R), Y(z + Math.sin(t) * R * .9)]; }));
    q.fillStyle = 'rgba(224,132,104,.75)'; b.trk.forEach((f, i) => { if (i % 4 === 0) for (let j = 2; j < f.length; j += 2) q.fillRect(X(f[j]) - 1.6, Y(f[j + 1]) - 1.6, 3.2, 3.2); });
    const own = b.trk.map(f => [X(f[0]), Y(f[1])]).filter((_, i, L) => i % 3 === 0 || i === L.length - 1), step = Math.max(2, own.length / 50 | 0); let i = 1; q.lineJoin = q.lineCap = 'round';
    (function draw() {
      if (!c.isConnected && i > 1) return; const e = Math.min(own.length, i + step); if (e > i) { q.beginPath(); own.slice(i - 1, e).forEach(p => q.lineTo(...p)); q.strokeStyle = '#dfe9e8'; q.lineWidth = 2.6; q.stroke(); i = e; } if (i < own.length) return void requestAnimationFrame(draw);
      q.lineCap = 'butt'; q.lineWidth = 2.2; q.strokeStyle = '#e08468'; for (const o of b.log) { const x = X(o.x), y = Y(o.z); q.beginPath(); q.moveTo(x - 8, y - 8); q.lineTo(x + 8, y + 8); q.moveTo(x + 8, y - 8); q.lineTo(x - 8, y + 8); q.stroke(); }
      if (own.length < 2) return; { const [x, y] = own[own.length - 1], [u, v] = own[Math.max(0, own.length - 4)], t = Math.atan2(y - v, x - u); q.save(); q.translate(x, y); q.rotate(t); q.fillStyle = '#fff'; q.beginPath(); q.moveTo(17, 0); q.lineTo(-9, 8); q.lineTo(-4, 0); q.lineTo(-9, -8); q.fill(); q.restore(); }
      q.strokeStyle = '#dfe9e8'; q.lineWidth = 2; q.beginPath(); q.arc(own[0][0], own[0][1], 7, 0, 7); q.stroke(); q.font = Pad.F(23); q.fillStyle = '#dfe9e8'; const [x, y] = own[0], rt = x > CW - 150, x9 = rt ? x - 130 : x - 12, hit = d => own.filter(p => p[0] > x9 && p[0] < x9 + 142 && p[1] > y + d - 26 && p[1] < y + d + 8).length + (y + d < 34 || y + d > CH - 10 ? 99 : 0), up = hit(-18) <= hit(36) ? -18 : 36; q.textAlign = rt ? 'right' : 'left'; q.fillText('開始位置', rt ? x + 10 : Math.max(14, x - 8), y + up);
    })();
  }

  // ───────── 資料・操作・設定
  const lst = L => el('div', { className: 'lst' }, L.map(([t, f, s]) => el('button', { on: { click: tap(f) } }, el('span', { textContent: t }), s ? el('small', { textContent: s }) : null)));
  const srt = L => el('table', { className: 'srt' }, ...L.map(q => el('tr', {}, el('th', { textContent: q[0] }), el('td', { textContent: q[1] }))));
  function lib() { dlg(H('資料'), lst([['操作', () => help(lib)], ['人物', people], ['敵の大型兵器', foes], ['ブレビティ・コード', brev], ['用語と出典', docs], ['使用したデータと使用条件', info]]), acts(B('戻る', shut))); }
  function people() {
    const t = top(), G = [['護衛艦「いしづち」', [['艦長', 0], ['当直士官', 0], ['機関長', 1]]], ['友軍', [['あきさめ 艦長', 0], ['モナーク 21', 0], ['群司令', 1], ['うすづき 艦長', 1], ['レッドオーク', 18], ['ランタン', 18]]], ['連邦', [['ファルク大佐', 1], ['ヴィンター大将', 28], ['カスケード', 29]]], ['航空部隊', [['バロン 11', 2], ['パイク 11', 4], ['ポーター 7', 4], ['ウィロー 71', 10]]]];
    dlg(H('人物'), el('div', { className: 'ppl' }, ...G.flatMap(([h, l]) => { const q = l.filter(e => t > e[1]); return q.length ? [el('h4', { textContent: h }), ...q.map(([n]) => { const c = { ...Cast.WHO[n], ...(n === '艦長' ? {} : Cast.who(n, t - 1)) }, f = Cast.face(n); return el('div', { className: (c.x ? 'x' : '') + (f ? '' : ' nf') }, f || '', el('div', {}, el('b', { textContent: n }), el('small', { textContent: c.r }), c.t ? P(typeof c.t === 'function' ? c.t(t - 1) : c.t) : '')); })] : []; })), P('作戦の進行に応じて追加される。', 'cap'), acts(B('戻る', lib)));
  }
  function help(f) {
    pause = 1; const end = typeof f === 'function' ? f : () => { shut(); pause = 0; }; if (window.CSG && CSG.nm && CSG.ctl === 'jet') return CSG.help(end);
    const t = matchMedia('(pointer:fine)').matches, air = !!Battle.P?.air, k = (a, b) => t ? `${b}　${a}` : a;
    dlg(H('操作'), srt([
      [t ? 'W・S／A・D' : '左スティック', t ? 'W・S で速力、A・D で舵' : '上下で速力、左右で舵'], [t ? '海面をドラッグ' : '海面をなぞる', '視点と照準'],
      [k(air ? '機関砲' : '主砲', 'スペース'), '押している間、射撃を続ける。'],
      [k(air ? '攻撃隊' : '対艦誘導弾', 'E'), air ? '上空で待機中の攻撃機 2 機が、選択中の目標を攻撃する。目標が敵機なら戦闘機が、潜水艦なら哨戒ヘリコプターが向かう。' : '選択中の目標へ射撃する。'],
      [k('対空誘導弾', 'E'), `敵の誘導弾が接近すると、${air ? '攻撃隊' : '対艦誘導弾'}のボタンがこれに変わる。押すと迎撃する。至近に入った分は、近接防御が自動で迎撃する。`],
      [k('目標', 'F'), '攻撃する目標を切り替える。'], [k('チャフ', 'C'), '敵の誘導弾をそらす。早めに使い、同時に回頭する。'], air ? [k('操縦', '2'), '戦闘機に乗り、自分で飛ぶ。下の「空母」で戻る。'] : [k('短魚雷', 'Q'), '選択中の目標へ射撃する。'],
      [k('TOT', 'R'), '友軍の艦と攻撃機の誘導弾を、同じ時刻に目標へ弾着させる。押した後は自動で進む。'], [k('AW AUTO', 'R'), '全艦が、接近する誘導弾と敵機を自動で迎撃する。'], [k('HATS', 'R'), '哨戒ヘリコプター 2 機が、位置の判明した潜水艦を両側から短魚雷で攻撃する。'],
      [k('照明弾・ヘリ', 'R'), '夜戦と対潜戦で使う。この時、上の 3 つは別のボタンに出る。' + (t ? '（V）' : '')], [t ? 'G　探信' : '探信', '潜水艦の位置を確かめる。'], [k('応急修理', 'H'), '左上の工具の印。船体を回復し、火災・浸水・故障を止める。']]),
      P('目標の進行方向に円が出る。照準の十字を円に重ね、十字が橙に変わった時に射撃する。'), P('赤い円は、大口径弾の弾着予測。円の外へ出る。「取舵」は左、「面舵」は右への回頭。円の中にいる間は、舵の効きがよくなる。'), P('対潜戦では、速力を 12 kt 以下に落とすと聴音の条件がよくなる。ヘリで方位を、探信で位置を確かめてから、対潜誘導弾で攻撃する。'), acts(B('戻る', end)));
  }
  const GQ = [['省電力', '30 fps 粗い'], ['標準', '30 fps'], ['高画質', '60 fps 発熱大']], gfx = () => el('div', { className: 'gq' }, el('span', { textContent: '画質' }), seg3(GQ.map(([a, b]) => [a, el('small', { textContent: b })]), S.gq, i => { S.gq = i; save(); slow = 0; W.quality(i); }, '画質'));
  // 音量のつまみ。画面を回していても引けるように、触った所の値も自分で入れる
  const vol = (n, k) => { const set = v => { S[k] = v; i.style.setProperty('--v', v * 100 + '%'); save(); Snd.vol(); }, go = e => { const r = View.box(i), v = Math.round(clamp((View.pt(e)[0] - r.left - 4) / (r.width - 8), 0, 1) * 20) / 20; if (v !== S[k]) { i.value = v; set(v); } }, i = el('input', { type: 'range', min: 0, max: 1, step: .05, value: S[k], style: `--v:${S[k] * 100}%`, on: { input: () => set(+i.value), pointerdown: e => { try { i.setPointerCapture(e.pointerId); } catch { } go(e); }, pointermove: e => { if (i.hasPointerCapture(e.pointerId)) go(e); } } }); return el('label', { className: 'vol' }, el('span', { textContent: n }), i); };
  const spv = () => el('label', { className: 'ck' }, el('input', { type: 'checkbox', checked: S.spm !== 0, on: { change: e => { S.spm = e.target.checked ? 1 : 0; save(); } } }), el('span', { textContent: '協同攻撃（TOT・AW AUTO・HATS）の映像を出す' }));
  const bvo = () => el('div', { className: 'gq' }, el('span', { textContent: '略語の注釈' }), seg3(['なし', '初出のみ', '常時'], S.bn ?? 1, i => { S.bn = i; save(); }, '無線の略語の注釈'));
  function sound() { const c = el('input', { type: 'checkbox', checked: !!S.all, on: { change: e => { S.all = e.target.checked ? 1 : 0; save(); UI.fresh(); } } }); dlg(H('設定'), vol('音楽', 'vm'), vol('効果音', 'vs'), gfx(), bvo(), spv(), el('label', { className: 'ck' }, c, el('span', { textContent: Deck.OPEN ? '全作戦と航空母艦を、最初から使用可能にする' : '全作戦を、最初から使用可能にする' })), lst([['端末への保存・データの引き継ぎ', () => App.win()]]), acts(B('閉じる', shut))); }
  function menu() {
    if (hN) return; if (window.Trial && Trial.on) return document.hidden ? undefined : Trial.close(); if (window.CSG && CSG.on) return CSG.menu(); if (mode !== 'hud' || !$('dlg').hidden || Battle.B?.over) return; pause = 1; drop(); if (window.CSG && CSG.nm) CSG.rest(); Snd.hush(1); const cp = Battle.B.cp;
    dlg(H('中断'), vol('音楽', 'vm'), vol('効果音', 'vs'), gfx(), bvo(), spv(), ...(window.CSG && CSG.nm ? CSG.opts() : []), acts(B('再開', () => { shut(); pause = 0; Snd.hush(0); }, 'pri'), B('操作', () => { Snd.hush(0); help(); }), innerWidth < innerHeight ? B(S.land ? '縦画面にする' : '横画面にする', () => { turn(); shut(); pause = 0; Snd.hush(0); }) : null, B(cp > 1 ? 'この局面の最初から' : '最初から', () => { Snd.hush(0); UI.brisk = 1; sortie(cp); }), B('作戦一覧', () => { Snd.hush(0); chart(mid); })));
  }
  const A = (h, t) => el('a', { href: h, target: '_blank', rel: 'noopener', textContent: t });
  // 敵の大型兵器の原型。[戦う作戦, 名, 原型]
  const SRCS = [[5, 'カルデラ', '1870 年代にロシア帝国が建造した円形装甲艦ノヴゴロド（直径 30.8 m）。作中では約 6 倍の大きさ。'], [10, 'モンスーン', '1918 年に英国が建造した、305 mm 砲を積む潜水艦 M1（全長 90 m）。作中では 3 倍の大きさ。'], [12, 'カテドラル', '1916〜17 年に米海軍の設計部門がまとめた「最大戦艦」の検討案（全長 297 m、406 mm 六連装 4 基）。作中では 2.4 倍の大きさ。上部の形は想像で、同じ時代の米戦艦の籠マストなどを参考にした。'], [14, 'クレバス', '1942〜43 年に英国で検討された、氷に木くずを混ぜて造る空母「ハバクック計画」（全長 610 m）。作中では 1.5 倍の大きさ。'], [16, 'クレイドル', '2000 年代初めに米国で検討され、中止になった大型輸送機ペリカン（翼幅 約 150 m）。水面のすぐ上を飛ぶ計画だった。作中では 2 倍の大きさ。'], [21, 'スレッジ', '1942 年にドイツで出された 1,000 t の陸上巡洋艦の案（全長 35 m、280 mm 連装。1943 年に中止）。作中では 2.6 倍の大きさ。'], [22, 'スティープル', '1980 年代にイラクで建造中だった「スーパーガン」（口径 1 m、砲身 156 m の計画。未完成）。作中では 2 倍の大きさ。'], [26, 'メインセイル', '1969 年に米国で検討された、原子力で飛ぶ空中空母 CL-1201（翼幅 341 m）。大きさはほぼ計画のまま。'], [29, 'ラグーン', '1990 年代から 2001 年に米国で検討された「移動洋上基地」（連結して最長 約 1.8 km）。'], [30, 'カスケード', '1996 年に米国で構想され、翌年に中止になった「多弾艦」（約 500 発の垂直発射筒を、50 人以下で動かす）。作中では乗員のいない無人艦。']];
  function foes() { const t = top(), L = SRCS.filter(q => t > q[0]); dlg(H('敵の大型兵器'), P('どれも、実在した物か、計画されて中止になった物を原型にしている。大きさを変えた後の姿と、作中での使われ方は架空。'), L.length ? srt(L.map(q => [q[1], '原型は、' + q[2]])) : P('交戦した後に、ここへ追加される。', 'cap'), acts(B('戻る', lib))); }
  // 無線の略語の一覧（brev.js の表）
  function brev() { dlg(H('ブレビティ・コード'), P('艦艇と航空機の交信に用いる、意味を定めた略語。艦内の号令は日本語で行う。'), bvo(), ...Brev.list(Deck.OPEN).flatMap(([h, l]) => [el('h3', { className: 'dh', textContent: h }), el('table', { className: 'srt bvt' }, ...l.map(q => el('tr', {}, el('th', {}, q[1], el('small', { textContent: q[2] })), el('td', { textContent: q[3] }))))]), P('出典は「用語と出典」に掲載。', 'cap'), acts(B('戻る', lib))); }
  // 用語と戦い方の出典：原文で確かめた物だけを、資料ごとに並べる
  const DOCS = [
    ['題名', 'Wikipedia「Fleet in being」', 'https://en.wikipedia.org/wiki/Fleet_in_being', [['Fleet in being', '現存艦隊。交戦しなくても、存在することで敵に備えの兵力を割かせる艦隊。1690 年に英海軍のトリントン卿が用いた']]],
    ['ブレビティ・コード', '米軍の多軍種共通教範 ATP 1-02.1（2025 年 4 月版、一般公開）', 'https://www.marines.mil/Portals/1/Publications/MCRP%203-30B.1%20(SECURED).pdf', [['語の一覧', '「ブレビティ・コード」に掲載。対潜戦の語は、下の資料による'], ['トラック', '追尾中の目標。後の数字は、データリンクで共有する番号']]],
    ['ソーナーの用語', '防衛省規格 NDS Y 0012B 水中音響用語－機器（防衛装備庁）', 'https://www.mod.go.jp/atla/nds/Y/Y0012B.pdf', [['探信・聴音', '音波を発して捜索する・目標の音を受けて捜索する'], ['探知・失探', '目標を捉える・捉えた目標を失う'], ['位置局限', '目標の存在する範囲を絞り込む'], ['類別', '探知した物が目標かどうかを判別する']]],
    ['対潜戦の略語', '米海軍の用語集 ASW Lexicon（1990 年、一般公開）', 'https://apps.dtic.mil/sti/pdfs/ADA221065.pdf', [['データム', '潜水艦を最後に探知した位置'], ['ホット・コールド', '探知あり・探知なし']]],
    ['潜水艦の類別', '米海軍ヘリコプター協会の会報 Rotor Review 153 号（2021 年夏）', 'https://issuu.com/rotorrev/docs/rr_153_summer.2021/78', [['ポッサブ', '潜水艦の可能性あり'], ['プロブサブ', '潜水艦の公算大']]],
    ['着艦の交信', '米海軍の飛行教程 P-1211 Carrier Qualification', 'https://navyflightmanuals.tpub.com/P-1211/Component-Description-18.htm', [['ボール', '光学着艦装置の灯火。降下角のずれを示す'], ['ラジャー・ボール', '着艦信号士官が、視認の報告を了解する時の応答']], 1],
    ['艦内の号令', '防衛省が編集に協力する広報誌 MAMOR 2026 年 1 月号「自衛隊の号令」', 'https://mamor-web.jp/_ct/17829358', [['射撃', '目標よし、打ち方始め'], ['操舵', '面かじ、取りかじ']]],
    ['ドクトリン', '米軍の統合教範 JP 3-32 Joint Maritime Operations', 'https://www.govinfo.gov/content/pkg/GOVPUB-D5-PURL-gpo124896/pdf/GOVPUB-D5-PURL-gpo124896.pdf', [['対水上戦', '目標を早期に割り当て、敵に先んじて攻撃する。航空機と協同する（第 4 章 1〜5 頁）'], ['対空戦', '早期警戒機、戦闘機、艦の誘導弾、電子戦、近接防御を重ねる（6 頁）'], ['対潜戦', '捜索、位置局限、追尾、攻撃の順に進める。友軍相撃を防ぐ手順を定める（10〜14 頁）'], ['指揮', '対空、対水上、対潜の指揮官を分ける（3〜14 頁）'], ['船団護衛', '船舶を集め、護衛を付ける。防護する海域は狭くなるが、攻撃が集中する（28〜30 頁）']]],
    ['TOT', 'Wikipedia「Time on target」', 'https://en.wikipedia.org/wiki/Time_on_target', [['TOT', '複数の砲の弾着時刻を一致させる射撃。作中では、艦艇と航空機の対艦誘導弾で行う']]],
    ['AW AUTO', '米海軍の広報資料 MK 15 Phalanx Close-In Weapon System', 'https://www.navy.mil/Resources/Fact-Files/Display-FactFiles/Article/2167831/mk-15-phalanx-close-in-weapon-system-ciws/', [['自動交戦', '目標の捜索から射撃までを、近接防御火器が自動で行う機能。作中では、全艦の対空誘導弾に広げた']]],
    ['HATS', '防衛省規格 NDS Y 0041 水中武器用語（防衛装備庁）', 'https://www.mod.go.jp/atla/nds/Y/Y0041.pdf', [['HATS', '読みは「はっつ」。ホバリング中のヘリコプターから魚雷を投下し、設定した方位へ航走させる方式']]],
    ['緊急周波数', '米連邦航空局の広報 Air Traffic Procedures Bulletin（2023 年 2 月）', 'https://www.faa.gov/Air_traffic/publications/media/atpb_feb_2023.pdf', [['243.0 MHz', '主に軍用機が用いる緊急用の周波数']]]];
  function docs() { dlg(H('用語と出典'), P('交信、号令、戦術は公開資料による。作戦の経過と部隊の配置は架空。'), ...DOCS.filter(q => Deck.OPEN || !q[4]).flatMap(([h, d, u, r]) => [el('h3', { className: 'dh', textContent: h }), el('p', { className: 'dp' }, A(u, d)), srt(r)]), el('h3', { className: 'dh', textContent: '公式の資料で確認していない語' }), P('「CIC 指示の目標」「攻撃始め」「ターゲット・キル」「AW AUTO」「CIWS、オート」は、公開された訓練の映像と解説による。一部の文言は、作中向けに短くした。'), acts(B('戻る', lib))); }
  function info() {
    dlg(H('使用したデータと使用条件'), P('艦艇と航空機の形は、東アジア戦力データベースの公開データを軽くした物。形の一部は Shipbucket の図（CC BY-NC 4.0）を元にしているため、このゲームも非営利に限って使える。'), P('人物、連邦、釜山条約、敵の艦、戦争の経過はすべて架空で、実在の国や部隊の行動とは関係がない。友軍の艦名と符号も、このゲームのために付けた物。'),
      P('海岸線と水深は、Natural Earth（パブリックドメイン）を元に描いた。小さい島は大きめに描いてある。戦闘海面の島も、同じ海岸線を縮めて作った。慶良間の小さい島は、この海岸線に無いので手で足した。山の形は架空。航海には使えない。'),
      P('砲・誘導弾・爆発・水柱の音は、録音を重ねて加工した。波・警報・無線の雑音などは、計算で作った。Freesound の CC0（自由に使える）音源：qubodup（米国防総省の映像からの砲撃・ロケット・近接防御）、craigsmith（1930〜60 年代の映画用録音）、morganpurkis、unfa、Selector、derplayer、xkeril、dslrguide、j1987、Richard27、Bird_man、bruno.auzet、PostProdDog、sirplus。'),
      P('音楽はこのゲームのための書き下ろし。楽器の音は MuseScore の音源 MS Basic（MIT ライセンス。FluidR3：Frank Wen、FluidR3Mono：Michael Cowgill、調整：S. Christian Collins、Temple Blocks：Ethan Winer、Drumline Cymbals：Michael Schorsch）。音楽・物語・絵・プログラムは AI（Claude）が作った。'),
      P('人の姿は、MakeHuman の素体（CC0）に、姿勢・服・髪を付けて写した物。文字は Barlow、Barlow Condensed、Noto Sans JP（いずれも SIL Open Font License）。立体の描画は three.js（MIT ライセンス）、改行の位置を決める表は BudouX（Apache License 2.0）。'),
      el('p', { className: 'ln' }, A('https://eastasia-forces.pages.dev/', '東アジア戦力データベース'), A('models.html', '艦艇と航空機の形の出典'), A('https://freesound.org/', 'Freesound'), A('https://creativecommons.org/licenses/by-nc/4.0/deed.ja', 'CC BY-NC 4.0'), A('lic.txt', '音源・書体・部品のライセンス')), acts(B('戻る', lib)));
  }

  // ───────── 計器
  const v3 = new THREE.Vector3(), prj = (x, y, z) => { v3.set(x, y, z).project(W.cam); return [(v3.x + 1) / 2 * VW(), (1 - v3.y) / 2 * VH(), v3.z < 1]; }, GR = '#cfe9da', RED = '#f0805e', RD2 = '#ffb39a', AM = '#dcb566', BL = '#9fd4e6';
  let tyV = 152, tyS = 0, KP = []; const topY = () => { const t = $('tl'), q = $('map'); KP = [[0, t.offsetLeft + Math.max(...[...t.children].map(e => e.offsetWidth)) + 3, 0, t.offsetTop + t.offsetHeight + 3], [q.offsetLeft - 3, VW(), 0, q.offsetTop + q.offsetHeight + 3]]; { const y = $('yL'); if (y && !y.hidden && y.offsetWidth) KP.push([y.offsetLeft - 2, y.offsetLeft + y.offsetWidth + 2, y.offsetTop - 2, y.offsetTop + y.offsetHeight + 2]); } if (VW() > VH()) return; const y = Math.max(q.offsetTop + (VH() < 700 ? 126 : 140), t.offsetTop + t.offsetHeight + 24); if (y !== tyV || tyS !== VH()) { tyV = y; tyS = VH(); $('hud').style.setProperty('--ty', y + 'px'); } };
  // 1 か所の誤りで、絵と操作まで止めない。誤りは種類ごとに 1 度だけ記録に出し、数を UI.bad に残す（公開前の試験が見る）
  const bad = new Map(), safe = (f, ...a) => { try { return f(...a); } catch (e) { const k = String(e && e.message); bad.set(k, (bad.get(k) || 0) + 1); if (bad.get(k) === 1) console.error(e); dirty = 1; } }; let dirty = 0;
  function hud(dt) { Sea.step(); if (dirty) { dirty = 0; ov.width = 0; mp.canvas.width = 280; } // 途中で止まった描き方の設定（切り抜きなど）を残さない
    const b = Battle.B, p = Battle.P; if (!b) return; const w = VW(), h = VH(), r = Math.min(devicePixelRatio || 1, S.gq ? 2 : 1.5), C = b.cine; if (ov.width !== Math.round(w * r)) ov.width = Math.round(w * r); if (ov.height !== Math.round(h * r)) ov.height = Math.round(h * r); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); Pad.wipe(KP); const X = !C && !b.over && b.ins; $('hud').classList.toggle('cine', !!(C || b.win)); $('hud').classList.toggle('ins', !!X); $('hud').classList.toggle('dsp', !!(X && X.o2)); $('hud').classList.toggle('spl', !!b.SP && !X); Film.frame(X, w, h, pause ? 0 : dt); $('fS').hidden = !(b.night || b.M.asw) && !!b.M.quiet; $('fC').hidden = !(b.night || b.M.asw) || !!b.M.quiet; $('hud').classList.toggle('day', !b.night); $('bars').className = C || b.win ? 'on' : X ? 'on q' : $('bars').className === 'on q' || $('bars').className === 'q' ? 'q' : ''; $('skip').hidden = !C; $('sk2').hidden = !(Battle.outro && (C || b.over)) && (!(C && C.talk) || b.over); if (!$('card').hidden && !pause && !C && (cdT += dt) > 6.5) card(null); if (Cast.on) Cast.step(pause ? 0 : dt, C ? C.r || 0 : 0); if (C && C.k === 'in' && C.t > C.T * .5) card(null); if (C && !C.talk && !C.hold && who) { } if (C && C.k === 'dawn' && C.t > 4.4) card(null);
    if (!pause) { radioStep(dt); mkT -= dt; if (mkT < 0) { $('mk').textContent = ''; mkS = 0; } tipT -= dt; if (tipT < 0 && tipT > -1) { $('tip').textContent = ''; tipT = -2; } popT -= dt; alT -= dt; pf = Math.max(0, pf - dt); } hurtV = Math.max(0, hurtV - dt * 1.6); if (C || b.over) { $('al').style.visibility = 'hidden'; $('gol').hidden = true; gT = 0; $('obj').style.visibility = ''; return; } if (gq && (gT || !who)) { if (!gT) { $('obj').style.visibility = 'hidden'; $('gol').replaceChildren(el('small', { textContent: '任務' }), el('b', { textContent: gq[0] }), el('p', { textContent: gq[1] || '' })); $('gol').hidden = false; } if (!pause) gT += dt; $('gol').style.opacity = Math.min(1, gT * 4, Math.max(0, 3.8 - gT) * 2); if (gT > 3.8) { gq = null; $('gol').hidden = true; $('obj').style.visibility = ''; } }
    if (X) { $('al').style.visibility = 'hidden'; return; } if (window.CSG && (CSG.on || CSG.nm) && CSG.hud(dt, g, mp)) return; safe(dial, b, p, w, h); if ((frames & 3) === 0) { safe(pane, b, p); safe(hand, b, p); }
  }
  // 照準・方位・敵の印。線は、暗い縁を先に引いて、明るい海の上でも見えるようにする
  // 近くにもう数字が出ていれば false。まとまって飛ぶ弾の距離の字が重ならないようにする
  const TL = [], lone = (x, y) => { for (let i = 0; i < TL.length; i += 2) if (Math.abs(TL[i] - x) < 25 && Math.abs(TL[i + 1] - y) < 13) return false; TL.push(x, y); return true; };
  const ln = (f, c, lw = 1, a = 1) => { g.globalAlpha = a; g.strokeStyle = 'rgba(4,12,12,.5)'; g.lineWidth = lw + 1.8; g.beginPath(); f(); g.stroke(); g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); f(); g.stroke(); g.globalAlpha = 1; };
  const dia = (x, y, s) => { g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); };
  // 速力の区分（1 段 3 ノット）。針路は北が 0
  const SPD = ['停止', '停止', '微速', '半速', '原速', '強速', '第一戦速', '第二戦速', '第三戦速', '第四戦速', '第五戦速'], order1 = p => { const v = clamp(I.thr, 0, 1) * p.c.kn; return I.thr > .97 ? '最大戦速' : v < 3 ? '停止' : SPD[Math.min(10, Math.round(v / 3))]; };
  const deg = a => ((a * 57.2958 + 90 + (Battle.B.M.nr || 0)) % 360 + 360) % 360, d3 = v => String(Math.round(v) % 360).padStart(3, '0');
  // 自艦の船首を基準にした向き
  const side = (p, X, Z) => { let a = Math.atan2(Z - p.z, X - p.x) - p.h; a = Math.atan2(Math.sin(a), Math.cos(a)); return Math.abs(a) < .4 ? '艦首方向' : Math.abs(a) > 2.74 ? '艦尾方向' : a < 0 ? '左舷' : '右舷'; };
  function dial(b, p, w, h) {
    const cx = w / 2, cy = h / 2, land = w > h, lk = b.lock, yaw = Battle.cam.yaw, { txt, num, tag, tape, F } = Pad, TX = Battle.TX, TY = Battle.TY, TZ = Battle.TZ; g.lineCap = 'butt'; g.lineJoin = 'miter'; g.shadowBlur = 0; g.textAlign = 'center';
    // 照準
    ln(() => { for (const s of [-1, 1]) { g.moveTo(cx + s * 9, cy); g.lineTo(cx + s * 19, cy); g.moveTo(cx, cy + s * 9); g.lineTo(cx, cy + s * 18); } }, b.pr ? RED : '#fff', b.pr ? 1.5 : 1); g.fillStyle = b.pr ? RED : '#fff'; g.beginPath(); g.arc(cx, cy, 1.1, 0, 7); g.fill();
    // 方位、速力、距離
    const mt = $('map').offsetTop, X9 = lk ? TX(lk) : 0, Z9 = lk ? TZ(lk) : 0; tape(g, cx, land ? mt + 17 : tyV, land ? Math.min(118, w * .17, cx - $('bHeal').offsetLeft - 52) : Math.min(118, cx - 24), deg(yaw), land ? 3.1 : 2.8);
    const ox = land ? clamp(w * .145, 88, 150) : Math.min(140, w * .37); let lx1 = -99, ly1 = 0; if (lk) { const q = prj(X9, TY(lk), Z9); if (q[2]) [lx1, ly1] = q; } const dy = x => Math.abs(lx1 - x) < 62 && Math.abs(ly1 - cy) < 44 ? ly1 - cy + 50 : 0, bx = cx - ox, rx = cx + ox;
    num(g, bx, cy + dy(bx), Math.abs(p.v / 1.45).toFixed(1), 'kt', '#fff', order1(p)); if (lk) num(g, rx, cy + dy(rx), (Math.hypot(X9 - p.x, Z9 - p.z) / 1852).toFixed(2), 'NM', '#fff', '方位 ' + d3(deg(Math.atan2(Z9 - p.z, X9 - p.x))));
    if (b.M.asw) { const q = Battle.AS.quiet(); txt(g, '聴音 ' + (q > .6 ? '良' : q > .3 ? '並' : '不良'), bx, cy + dy(bx) + 34, q > .6 ? GR : q > .3 ? AM : RD2, F(10.5)); }
    // 敵。名前と残りは、選択中の 1 つだけに出す
    const arrow = (X, Z, col, R) => { const a = Math.atan2(Z - p.z, X - p.x) - yaw; g.save(); g.translate(cx + Math.sin(a) * R, cy - Math.cos(a) * R); g.rotate(a); ln(() => { g.moveTo(-6, 3); g.lineTo(0, -4); g.lineTo(6, 3); }, col, 1.5); g.restore(); };
    for (const t of b.tg) {
      const X = TX(t), Z = TZ(t), [x, y, ok] = prj(X, TY(t), Z), d = Math.hypot(X - p.x, Z - p.z), on = ok && x > 10 && x < w - 10 && y > 40 && y < h - 30, L = t === lk;
      if (on) {
        const s = L ? clamp((t.L || 60) * (t.sc || 1) * 130 / d, 11, 40) : t.k === 'p' ? 5 : 7; if (!L && Math.abs(y - cy) < 28 && (Math.abs(x - bx) < 44 || lk && Math.abs(x - rx) < 44)) continue; ln(() => dia(x, y, s), RED, L ? 1.4 : 1, t.bk ? .45 : 1);
        if (L) {
          const wk = b.M.tag && b.M.tag(t), X0 = clamp(x, 52, w - 52), v = clamp(t.hp / t.max, 0, 1), Y0 = y - s - 7; g.fillStyle = 'rgba(4,12,12,.5)'; g.fillRect(x - 24, Y0 - 1, 48, 4); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x - 23, Y0, 46, 2); g.fillStyle = RED; g.fillRect(x - 23, Y0, 46 * v, 2); tag(g, wk || t.n || '', X0, Y0 - 6, wk ? AM : '#fff', F(11.5, 500), 0);
          if (b.dk) txt(g, '照明なし', x, y + s + 14, AM, F(10.5)); else if (t.bk) txt(g, '陸影', x, y + s + 14, AM, F(10.5));
        }
      }
      if (L && b.lead) { const [lx, ly, lo] = prj(...b.lead); if (lo) { ln(() => { g.arc(lx, ly, 6, 0, 7); }, b.pr ? RED : '#fff', 1.1); g.fillStyle = b.pr ? RED : '#fff'; g.beginPath(); g.arc(lx, ly, 1.2, 0, 7); g.fill(); if (on && Math.hypot(lx - x, ly - y) > 14 + s0(t, d)) { g.strokeStyle = b.pr ? RED : '#fff'; g.lineWidth = .8; g.globalAlpha = .5; g.beginPath(); g.moveTo(x, y); g.lineTo(lx, ly); g.stroke(); g.globalAlpha = 1; } } } if (L && !on) arrow(X, Z, RED, 78);
    }
    if (!lk && b.tg.length) { let q = null, bd = 1e9; for (const t of b.tg) { const d = Math.hypot(TX(t) - p.x, TZ(t) - p.z); if (d < bd) { bd = d; q = t; } } const [x, , ok] = prj(TX(q), TY(q), TZ(q)); if (!(ok && x > 10 && x < w - 10)) arrow(TX(q), TZ(q), RED, 78); }
    // 作戦ごとの目印（砲炎の方角、守る物、合流点など）
    for (const k of b.M.marks ? b.M.marks() : []) {
      const [x, y, ok] = prj(k.x, k.y ?? 30, k.z), c = k.c || AM, a = k.a ?? 1; g.globalAlpha = a;
      if (ok && x > 24 && x < w - 24 && (k.br || y > cy - 150) && !(land && x < 230 && y < 150)) { if (k.br) { ln(() => { g.moveTo(x - 20, y - 9); g.lineTo(x - 20, y - 15); g.lineTo(x + 20, y - 15); g.lineTo(x + 20, y - 9); }, c, 1.2, a); tag(g, k.n, x, y - 21, c, F(11)); } else { tag(g, k.n, x, y - 21, c, F(11)); ln(() => { g.moveTo(x - 4, y - 17); g.lineTo(x, y - 12); g.lineTo(x + 4, y - 17); }, c, 1.2, a); if (k.v != null) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x - 15, y - 9, 30, 2); g.fillStyle = c; g.fillRect(x - 15, y - 9, 30 * clamp(k.v, 0, 1), 2); } } }
      else if (k.br || k.ar) { arrow(k.x, k.z, c, 78); if (k.t) { const q0 = Math.atan2(k.z - p.z, k.x - p.x) - yaw, q = Math.cos(q0); tag(g, k.t, clamp(cx + Math.sin(q0) * 78, 58, w - 58), cy - q * 78 + (q < -.2 ? 26 : -12), c, F(11)); } } g.globalAlpha = 1;
    }
    if (Battle.A && Battle.A.x < 8e5) { const [x, y, ok] = prj(Battle.A.x, 22, Battle.A.z); if (ok && x > 0 && x < w && y > cy - 40) { tag(g, b.M.an || 'あきさめ', x, y - 26, BL, F(11)); ln(() => { g.moveTo(x - 4, y - 22); g.lineTo(x, y - 17); g.lineTo(x + 4, y - 22); }, BL, 1.2); } }
    // 弾着までの秒と、出る向き
    let inR = 0; for (const q of Battle.rings) if (q.in) { inR = 1; const [x, y, ok] = prj(q.x, 4, q.z), tx = ok && x > 30 && x < w - 30 && y > cy + 40 && y < h - 190 ? [x, y] : [cx, cy + (land ? 86 : 150)]; txt(g, (q.T - q.t).toFixed(1), tx[0], tx[1], RD2, F(17, 500)); } if (inR && !b.wasR) { alert('弾着予測の円の中。回避せよ'); Snd.play('alarm'); } b.wasR = inR; $('al').style.visibility = alT > 0 && (alT * 5 | 0) % 2 ? 'visible' : 'hidden'; $('tip').style.visibility = alT > 0 ? 'hidden' : '';
    if (b.adv) { const k = b.adv.k, y = cy + 40, q = (b.t * 3 | 0) % 2 ? 1 : .72; g.globalAlpha = q; txt(g, ['取舵', '前進', '面舵'][k + 1], cx + k * 66, y + 5, AM, F(15, 500)); if (k) for (const i of [0, 1]) { const u = cx + k * (94 + i * 8); ln(() => { g.moveTo(u, y - 6); g.lineTo(u + k * 6, y); g.lineTo(u, y + 6); }, AM, 1.5, q); } else for (const i of [0, 1]) { const u = y - 14 - i * 8; ln(() => { g.moveTo(cx - 6, u); g.lineTo(cx, u - 6); g.lineTo(cx + 6, u); }, AM, 1.5, q); } g.globalAlpha = 1; }
    // 飛んでくる誘導弾と魚雷：印、向き、弾着までの時間
    let np = 0, nt = 1e9, nm = null; TL.length = 0; const thr = (X, Z, q) => { const a = Math.atan2(Z - p.z, X - p.x) - yaw - Math.PI / 2; g.globalAlpha = q; g.strokeStyle = RED; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 96, a - .08, a + .08); g.stroke(); g.globalAlpha = 1; };
    for (const m of Battle.ms) {
      const [x, y, ok] = prj(m.x, m.y, m.z); if (m.own) { if (m.st && ok) ln(() => { g.moveTo(x - 3, y - 7); g.lineTo(x, y - 3); g.lineTo(x + 3, y - 7); }, GR, 1.1, .85); continue; } const d = Math.hypot(m.x - p.x, m.z - p.z); if (m.sk && !m.at) { np++; const q = d / (m.vv || m.v); if (q < nt) { nt = q; nm = m; } }
      if (ok) { ln(() => { g.moveTo(x, y - 5); g.lineTo(x + 5, y + 4); g.lineTo(x - 5, y + 4); g.closePath(); }, RED, 1.2); if (m.eng) ln(() => g.arc(x, y, 10, 0, 7), RED, .9, .8); if (m.sk && lone(x, y)) tag(g, (d / 1852).toFixed(1), x, y - 11, RD2, F(10.5), -1); } if (!m.lost) thr(m.x, m.z, clamp(1.3 - d / 1500, .25, 1));
    }
    if (np && !Coop.open) txt(g, `${side(p, nm.x, nm.z)}　対艦誘導弾 ${np}　弾着まで ${Math.min(99, Math.max(0, nt)).toFixed(0)} 秒`, w < 350 ? cx - 24 : cx, land ? cy - 66 : cy + (b.adv ? 78 : 62), RD2, F(12, 500));
    let nq = 0; for (const t of Battle.tp) if (t.foe && !t.dec) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d > 1700) continue; thr(t.x, t.z, clamp(1.4 - d / 1300, .3, 1)); const [x, y, ok] = prj(t.x, 3, t.z); if (ok) { ln(() => dia(x, y, 5), RED, 1.4); if (nq++ < 3) tag(g, `魚雷 ${(d / 1852).toFixed(1)}`, x, y - 11, RD2, F(10.5), -1); } }
    for (const e of Battle.E) if (e.k === 'u' && !e.dead && e.det > .34 && e.det < 1) { const [x, , ok] = prj(e.ex, 0, e.ez); if (ok && x > 20 && x < w - 20) { g.setLineDash([3, 4]); ln(() => { g.moveTo(x, cy - 30); g.lineTo(x, cy + 34); }, AM, 1, .8); g.setLineDash([]); tag(g, '推進器音', x, cy - 36, AM, F(10.5)); } }
    Coop.hud(g, { cx, cy, w, land, prj, np }); g.lineJoin = 'miter'; g.lineCap = 'butt'; g.globalAlpha = 1; ppi(b, p, lk);
  }
  const s0 = (t, d) => clamp((t.L || 60) * (t.sc || 1) * 130 / d, 11, 40);
  // レーダー：上が、いま見ている向き
  function ppi(b, p, lk) {
    const C = 140, R = 126, sc = R / (b.M.rr || 2600), yaw = Battle.cam.yaw, ca = Math.cos(-yaw - Math.PI / 2), sa = Math.sin(-yaw - Math.PI / 2), raw = (x, z) => { const a = (x - p.x) * sc, c = (z - p.z) * sc; return [C + a * ca - c * sa, C + a * sa + c * ca]; }, M = (x, z) => { let [X, Y] = raw(x, z); X -= C; Y -= C; const l = Math.hypot(X, Y); if (l > R) { X *= R / l; Y *= R / l; } return [C + X, C + Y]; }, D = (x, y, s) => { mp.beginPath(); mp.moveTo(x, y - s); mp.lineTo(x + s, y); mp.lineTo(x, y + s); mp.lineTo(x - s, y); mp.closePath(); mp.fill(); }, tri = (x, y, s) => { mp.beginPath(); mp.moveTo(x, y - s); mp.lineTo(x + s, y + s * .8); mp.lineTo(x - s, y + s * .8); mp.closePath(); mp.fill(); };
    mp.clearRect(0, 0, 280, 280); mp.globalAlpha = 1; mp.fillStyle = 'rgba(6,14,14,.42)'; mp.beginPath(); mp.arc(C, C, 134, 0, 7); mp.fill(); mp.strokeStyle = 'rgba(207,233,218,.7)'; mp.lineWidth = 2; mp.stroke(); mp.save(); mp.clip();
    if (b.M.jam && b.M.jam() || p.dm && p.dm.rdr > 0) { mp.fillStyle = GR; for (let i = 0; i < 150; i++) { mp.globalAlpha = Math.random() * .4; const a = Math.random() * 6.3, q = 30 + Math.random() * 104; mp.fillRect(C + Math.cos(a) * q, C + Math.sin(a) * q, 3 + Math.random() * 7, 2); } }
    const fv = Math.atan(Math.tan(W.cam.fov / 114.6) * W.cam.aspect); mp.globalAlpha = 1; mp.fillStyle = 'rgba(207,233,218,.12)'; mp.beginPath(); mp.moveTo(C, C); mp.arc(C, C, 134, -Math.PI / 2 - fv, -Math.PI / 2 + fv); mp.closePath(); mp.fill(); mp.strokeStyle = 'rgba(207,233,218,.3)'; mp.lineWidth = 1.4; mp.beginPath(); for (const q of [45, 90]) { mp.moveTo(C + q, C); mp.arc(C, C, q, 0, 7); } mp.moveTo(C, 6); mp.lineTo(C, 274); mp.moveTo(6, C); mp.lineTo(274, C); mp.stroke();
    if (Land.on) { const o = Land.on, k = sc * o.px, [X, Y] = raw(o.x - o.half, o.z - o.half); mp.save(); mp.transform(ca * k, sa * k, -sa * k, ca * k, X, Y); mp.drawImage(Land.pic(), 0, 0); mp.restore(); } if (b.M.rad) { const [X, Y] = raw(0, 0); mp.save(); mp.transform(ca * sc, sa * sc, -sa * sc, ca * sc, X, Y); b.M.rad(mp); mp.restore(); }
    mp.fillStyle = 'rgba(207,233,218,.2)'; for (const i of W.isl) { const o = i.userData, [X, Y] = raw(o.x, o.z); mp.beginPath(); mp.arc(X, Y, (b.M.port ? 2230 : o.r * .78) * sc, 0, 7); mp.fill(); } mp.strokeStyle = RED; mp.lineWidth = 2; for (const q of Battle.rings) { const [x, y] = M(q.x, q.z); mp.beginPath(); mp.arc(x, y, Math.max(5, q.r * sc), 0, 7); mp.stroke(); } for (const f of Array.isArray(b.rf) ? b.rf : []) if (!f.ok) { const [x, y] = M(f.x, f.z); mp.fillStyle = AM; mp.beginPath(); mp.arc(x, y, 4, 0, 7); mp.fill(); }
    for (const e of Battle.E) if (!e.dead && !e.hid && !(e.boss && e.dying) && !(e.k === 'n' && e.tru && !e.lt)) {
      mp.fillStyle = e === lk ? RED : '#e9a48e';
      if (e.k === 'u') { if (e.det >= 1) D(...M(e.ex, e.ez), 8); else if (e.det > .34) { const a = Math.atan2(e.ez - p.z, e.ex - p.x) - yaw - Math.PI / 2; mp.globalAlpha = e.det * .8; mp.strokeStyle = AM; mp.lineWidth = 2; mp.beginPath(); mp.moveTo(C + Math.cos(a) * 16, C + Math.sin(a) * 16); mp.lineTo(C + Math.cos(a) * 128, C + Math.sin(a) * 128); mp.stroke(); mp.globalAlpha = 1; } }
      else if (e.k === 'n') { const [x, y] = M(e.x, e.z); mp.fillRect(x - 2, y - 2, 4, 4); }
      else if (e.map || e.boss && !e.round) { mp.save(); mp.translate(...raw(e.x, e.z)); mp.rotate(e.h - yaw - Math.PI / 2); if (e.map) { mp.scale(sc, sc); e.map(mp, RED); } else { mp.fillStyle = RED; mp.fillRect(-e.L / 2 * sc, -4, e.L * sc, 8); } mp.restore(); }
      else { const [x, y] = M(e.x, e.z); if (e.k === 'a') tri(x, y, 6); else D(x, y, e.round ? 13 : e.k === 'l' ? 10 : e.k === 'm' ? 8.5 : 6.5); }
    }
    mp.strokeStyle = BL; mp.lineWidth = 2.6; const ci = (x, z, r) => { const [X, Y] = M(x, z); mp.beginPath(); mp.arc(X, Y, r, 0, 7); mp.stroke(); }; for (const f of Battle.F.concat(Mob.S)) if (!f.dead) ci(f.x, f.z, 5); for (const q of Mob.A) if (!q.dead) { mp.fillStyle = q.o === 'f' ? BL : '#e9a48e'; tri(...M(q.x, q.z), 4.5); } mp.restore();
    for (const m of Battle.ms) { const [x, y] = M(m.x, m.z); mp.fillStyle = m.own ? GR : '#fff'; const q = m.own ? 2 : 3; mp.fillRect(x - q, y - q, q * 2, q * 2); } for (const c of Battle.SY.air) { const [x, y] = M(c.x, c.z); mp.fillStyle = 'rgba(255,255,255,.7)'; mp.fillRect(x - 4, y - 1, 8, 2); } for (const t of Battle.tp) { const [x, y] = M(t.x, t.z); mp.fillStyle = t.foe ? RED : GR; mp.beginPath(); mp.arc(x, y, 3, 0, 7); mp.fill(); }
    for (const m of Battle.ms) if (!m.own && m.sk && !m.lost && Math.hypot(m.x - p.x, m.z - p.z) > 2450) { const a = Math.atan2(m.z - p.z, m.x - p.x) - yaw - Math.PI / 2; mp.strokeStyle = RED; mp.lineWidth = 5; mp.beginPath(); mp.arc(C, C, 129, a - .05, a + .05); mp.stroke(); }
    if (Battle.AS.H) { const [x, y] = M(Battle.AS.H.x, Battle.AS.H.z); mp.strokeStyle = BL; mp.lineWidth = 2.2; mp.beginPath(); mp.moveTo(x - 6, y - 6); mp.lineTo(x + 6, y + 6); mp.moveTo(x + 6, y - 6); mp.lineTo(x - 6, y + 6); mp.stroke(); } mp.fillStyle = BL; for (const j of Battle.jets) { const [x, y] = M(j.x, j.z); mp.save(); mp.translate(x, y); mp.rotate(j.h - yaw); tri(0, 0, 8); mp.restore(); } if (Battle.A && Battle.A.x < 5e5) { mp.strokeStyle = BL; mp.lineWidth = 2.6; ci(Battle.A.x, Battle.A.z, 6); }
    if (b.M.radar) b.M.radar(mp, M, sc); mp.save(); mp.translate(C, C); mp.rotate(p.h - yaw); mp.fillStyle = '#fff'; mp.beginPath(); mp.moveTo(0, -13); mp.lineTo(8, 10); mp.lineTo(-8, 10); mp.fill(); mp.restore();
  }
  // 左上の表示
  function pane(b, p) {
    const T = b.t, q0 = Battle.SY.list(), fl = q0.filter(t => /^(火災|浸水)/.test(t)).map(t => t.replace(/^浸水.*/, '浸水')), hp = p.hp / p.max; Pad.bar('hbO', '船体', hp, hp < .35); if ($('sts').textContent !== fl.join('　')) $('sts').textContent = fl.join('　'); $('hbP').hidden = !b.M.gauge; if (b.M.gauge) Pad.bar('hbP', b.M.gauge, b.gauge / 100, b.gauge < 40 || pf > 0 && (pf * 6 | 0) % 2); Pad.tools(p.heals, !p.heals || p.hp >= p.max && !q0.length);
    { const D = q0.filter(t => !/^(火災|浸水)/.test(t)), L0 = [...D, ...Gear.list()], mx = VH() < 480 ? 3 : 6, L = L0.length > mx ? [...L0.slice(0, mx - 1), `ほか ${L0.length - mx + 1}`] : L0, q = L.join('|'); if (q !== dmK) { dmK = q; $('dmg').replaceChildren(...L.map((t, i) => el('div', { textContent: t, className: i < D.length ? '' : 'rdy' }))); } }
    const br = b.M.bar && b.M.bar(), o = $('obj'), hb = o.lastElementChild; const fin = b.tEnd || b.fin; Pad.goal(fin ? '' : b.M.PH[b.ph].goal(), br && !fin ? br[1] : '', clock(b.M, T)); hb.hidden = !br || !!fin; if (br) { hb.firstElementChild.style.width = clamp(br[0], 0, 1) * 100 + '%'; o.classList.toggle('ok', !!br[2]); } topY();
  }
  // 右手のボタン。chN は、砲撃や機雷敷設など、作戦がチャフの代わりに入れる物の名
  function hand(b, p) {
    const T = b.t, lk = b.lock, uw = b.M.asw, ib = b.inb && b.inb.length, ul = lk && lk.k === 'u' && !ib, far = !ib && !b.mok, vn = p.dm.vls > 0, bl = q => (T * q | 0) % 2 === 0, cd = (c, m) => m ? 1 - c / m : 1, co = Coop.tag(); Coop.hint();
    const aw = p.air && p.air.tag(lk); Pad.set('fG', { l: aw ? '機関砲' : '主砲', i: aw ? 'gat' : 'gun', n: p.dm.gun > 0 ? '故障' : '', k: b.gn ? b.gr / b.gn : 0, on: I.fire, no: p.dm.gun > 0 });
    if (aw && !ib) Pad.set('fM', { ...aw, on: I.msl, hot: 0 }); else Pad.set('fM', { l: ib ? '対空誘導弾' : ul ? '対潜誘導弾' : '対艦誘導弾', i: ib ? 'sam' : ul ? 'asr' : 'ssm', n: vn ? '故障' : far && !ul && b.tg.length ? '射程外' : p.ml | 0, k: cd(p.mcd, p.mcm), on: I.msl, no: !p.ml || vn, hot: !!ib && p.mcd <= 0 && bl(4) });
    Pad.set('fN', { l: '目標', i: 'tgt', al: '目標を切り替える', k: 1 }); Pad.set('fD', { l: b.M.decN || 'チャフ', i: b.M.decI || 'dec', n: p.chn, k: cd(p.dcd, p.dcm), no: !p.chn, hot: !!Battle.SY.ready() && bl(4) });
    $('fT').hidden = !!aw || !p.bq && !uw && !(p.aux || []).some(a => (a.k === 'ht' || a.k === 'sk') && !a.i.off); Pad.set('fT', { l: '短魚雷', i: 'tor', k: cd(p.tcd, p.tcm), on: I.torp }); $('fP').hidden = !uw; if (uw) Pad.set('fP', { l: '探信', i: 'png', k: cd(p.pcd, p.pcm) });
    if (uw) Pad.set('fS', { l: 'ヘリ', n: '', i: 'hel', al: '哨戒ヘリコプター', k: cd(p.scd, p.scm), on: 0, no: 0, sp: 0, hot: p.scd <= 0 && !b.tg.some(t => t.k === 'u') && (T * 1.6 | 0) % 3 === 0 }); else if (b.night) Pad.set('fS', { l: '照明弾', n: '', i: 'ill', al: '照明弾', k: cd(p.scd, p.scm), on: 0, no: 0, sp: 0, hot: !!b.dk && p.scd <= 0 && bl(2.4) }); else if (!b.M.quiet) Pad.set('fS', co); if ((uw || b.night) && !b.M.quiet) Pad.set('fC', co);
    $('fJ').hidden = !aw; if (aw) { const n = CSG.pool.f + (CSG.lead() && !CSG.lead().dead ? 1 : 0); Pad.set('fJ', { l: '操縦', i: 'jet', al: '戦闘機を操縦する', k: 1, no: !n }); }
    // 内側の 3 つは 魚雷（空母では操縦）・目標・チャフ、外側は 協同攻撃・ヘリ・探信
    const V = k => $(k).hidden ? null : k; Pad.layout({ big: aw ? 'fM' : 'fG', mid: aw ? 'fG' : 'fM', ring: [aw ? 'fJ' : V('fT'), 'fN', 'fD', V('fC'), V('fS'), V('fP')].filter(Boolean) });
  }

  // ───────── 指・マウス・キー
  const cv = $('gl'); let aim = null; const AX = () => Math.tan(W.cam.fov / 114.6) * 2 / VH() * 1.1, aimMove = (dx, dy) => { const c = Battle.cam; c.yaw += dx * AX(); c.pit = clamp(c.pit - dy * AX() * .6, -.5, .4); c.idle = 0; };
  addEventListener('pointerdown', () => { Snd.init(); if (mode === 'title') Snd.music('title'); if (mode === 'hud') Coop.skip(); }, true);
  cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch { } if (mode === 'hud' && !aim) aim = [e.pointerId, ...View.pt(e)]; }); cv.addEventListener('pointermove', e => { if (aim && aim[0] === e.pointerId) { const [X, Y] = View.pt(e), dx = X - aim[1], dy = Y - aim[2]; if (dx || dy) { I.drag = 1; aimMove(dx, dy); } aim[1] = X; aim[2] = Y; } }); const end = e => { if (aim && aim[0] === e.pointerId) { aim = null; I.drag = 0; } }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); $('skip').addEventListener('click', () => Battle.skip());
  const hold = (id, k) => { const b = $(id); let q = null, sa = 0; b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { } const M = Battle.B && Battle.B.M; sa = k === 'co' || k === 'sp' && M && !M.asw && !Battle.B.night; if (sa) return Coop.press(); I[k] = 1; q = View.pt(e); }); b.addEventListener('pointermove', e => { if (q && k === 'fire') { const [X, Y] = View.pt(e), dx = X - q[0], dy = Y - q[1]; if (Math.abs(dx) + Math.abs(dy) > 1) { I.drag = 1; aimMove(dx, dy); } q = [X, Y]; } }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { if (sa) { sa = 0; if (t === 'pointerup') Coop.release(); else Coop.press(1); return; } if (!['sp', 'dec', 'ping', 'co'].includes(k)) I[k] = 0; if (k === 'fire') I.drag = 0; q = null; }); }; hold('fG', 'fire'); hold('fM', 'msl'); hold('fT', 'torp'); hold('fS', 'sp'); hold('fD', 'dec'); hold('fP', 'ping'); hold('fC', 'co');
  const stk = $('stk'); let sp = null, sv = [0, 0]; const sm = e => { const r = View.box(stk), [X, Y] = View.pt(e); let x = (X - r.left - r.width / 2) / 48, y = (Y - r.top - r.height / 2) / 48; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } sv = [x, y]; stk.firstChild.style.transform = `translate(${x * 42}px,${y * 42}px)`; }; stk.addEventListener('pointerdown', e => { sp = e.pointerId; try { stk.setPointerCapture(sp); } catch { } sm(e); }); stk.addEventListener('pointermove', e => { if (sp === e.pointerId) sm(e); }); for (const t of ['pointerup', 'pointercancel']) stk.addEventListener(t, () => { sp = null; sv = [0, 0]; stk.firstChild.style.transform = ''; });
  // iPhone は「軽く押してすぐ長押し」すると、選択を禁じていても虫めがねを出す。触った時の既定の動きを止め、押した分の click は自分で送る
  { const T = new Map(); let last = [0, 0, 0]; const surf = '#gl,#stk,canvas', skip = 'input,textarea,select,label,a', rolls = n => { for (; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n); if (/auto|scroll/.test(o.overflowY) && n.scrollHeight > n.clientHeight + 1 || /auto|scroll/.test(o.overflowX) && n.scrollWidth > n.clientWidth + 1) return 1; } return 0; }; // 指で送れる所（結果・出典など）では止めない
    document.addEventListener('touchstart', e => { const g = e.target; if (!g.closest || g.closest(skip) || rolls(g)) return; for (const t of e.changedTouches) { const twice = e.timeStamp - last[0] < 600 && Math.hypot(t.clientX - last[1], t.clientY - last[2]) < 60; if (!e.cancelable || !(mode === 'hud' && $('dlg').hidden && $('rep').hidden || g.matches(surf) || twice)) continue; e.preventDefault(); T.set(t.identifier, [g, t.clientX, t.clientY]); } }, { passive: false, capture: true });
    const up = e => { for (const t of e.changedTouches) { last = [e.timeStamp, t.clientX, t.clientY]; const q = T.get(t.identifier); if (!q) continue; T.delete(t.identifier); if (e.type !== 'touchend' || Math.hypot(t.clientX - q[1], t.clientY - q[2]) > 12 || !q[0].isConnected || q[0].closest('button:disabled')) continue; q[0].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: t.clientX, clientY: t.clientY })); } };
    document.addEventListener('touchend', up); document.addEventListener('touchcancel', up); for (const k of ['selectstart', 'dragstart']) document.addEventListener(k, e => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); }); }
  addEventListener('keydown', e => { if ($('dlg').hidden || e.isComposing || e.keyCode === 229) return; const q = [...$('dbox').querySelectorAll('.acts button')]; if (e.key === 'Escape') { e.stopImmediatePropagation(); if (e.repeat) return; const b = q.find(b => /^(戻る|閉じる|再開|始める)$/.test(b.textContent)); b ? b.click() : mode !== 'hud' && shut(); } else if (e.key === 'Enter' && e.target.matches('input[type=text]')) $('dbox').querySelector('.pri')?.click(); }, true);
  const K = {}; addEventListener('keydown', e => { if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (mode !== 'hud' || !$('dlg').hidden || !$('rep').hidden) return; Snd.init(); if ([' ', 'Tab', 'ArrowUp', 'ArrowDown'].includes(k)) e.preventDefault(); if (e.repeat) return; K[k] = 1; if (k === ' ') { I.fire = 1; Battle.skip(); Coop.skip(); } if (k === 'e') I.msl = 1; if (k === 'q') I.torp = 1; if (k === 'r') { const b = Battle.B; if (b && !b.M.asw && !b.night) Coop.press(); else I.sp = 1; } if (k === 'v') Coop.press(); if (Coop.open && /^[1-6]$/.test(k)) Coop.run(Object.keys(Coop.KIND).filter(Coop.has)[k - 1]); if (k === 'c') I.dec = 1; if (k === 'g') I.ping = 1; if (k === 'f' || k === 'Tab') Battle.next(); if (k === 'h') Battle.heal(); if (k === 'Escape') menu(); }); addEventListener('keyup', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; K[k] = 0; if (k === 'r' || k === 'v') Coop.release(); if (k === ' ') I.fire = 0; if (k === 'e') I.msl = 0; if (k === 'q') I.torp = 0; }); document.addEventListener('contextmenu', e => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); });
  const on = (id, f) => $(id).addEventListener('click', () => { Snd.init(); f(); }); on('bCamp', () => chart()); on('bShip', () => dock('title')); on('bTurn', turn); on('bSnd', sound); on('bInfo', lib); $('sk2').addEventListener('click', skipTalk); on('bPause', menu); on('fN', () => Battle.next()); on('bHeal', () => Battle.heal());
  // ブラウザの「戻る」（端からなぞる操作も）で、戦闘や設計が消えないようにする。戦闘中は中断の窓を出し、ほかの画面では表題へ戻る
  if (window.top === window) { const put = () => { try { history.pushState({ g: 1 }, ''); } catch { } }; let set = 0; addEventListener('pointerup', () => { if (!set) { set = 1; put(); } }); addEventListener('popstate', () => { if (!set) return; if (hN) return put(); if (!$('dlg').hidden) { put(); if (mode !== 'hud') shut(); return; } if (mode === 'hud' && Battle.B && !Battle.B.over) { put(); return menu(); } if (mode === 'hud' && Battle.outro) { put(); return skipTalk(); } if (mode !== 'title') { put(); if (window.CSG) { if (CSG.on) CSG.quit(); CSG.leave(); } if (Yard.on) Yard.leave(); return title(); } set = 0; history.back(); }); }
  addEventListener('resize', relay); document.addEventListener('visibilitychange', () => { if (document.hidden) { Snd.hush(1); if (mode === 'hud') menu(); } else { pull(); if (!pause) Snd.hush(0); } }); addEventListener('storage', e => { if (e.key === KEY) pull(); }); addEventListener('pageshow', e => { if (e.persisted) pull(); }); const drop = () => { for (const k in K) K[k] = 0; I.fire = I.msl = I.torp = 0; I.drag = 0; aim = sp = null; sv = [0, 0]; stk.firstChild.style.transform = ''; }; addEventListener('blur', drop);

  let gone = 0; W.onLost = v => { clearTimeout(gone); if (v) { if (mode === 'hud' && !pause) menu(); gone = setTimeout(() => { gone = -1; dlg(H('画面を描けなくなった'), P('端末が、このページの描画を止めている。開き直すと直る。終えた作戦と造った艦は残る。'), acts(B('開き直す', () => location.reload(), 'pri'))); }, 6000); } else if (gone === -1) { gone = 0; shut(); if (mode === 'hud' && pause) { pause = 0; menu(); } } };

  // ───────── 毎フレーム
  const sf = new THREE.Vector3(); function tick(dt) {
    const stop = pause && mode === 'hud', slowK = mode === 'hud' && Battle.B ? Battle.tk : 1; W.hold = stop; W.step(stop ? 0 : dt * slowK); let sz = 130, f;
    if (mode === 'hud') { if (!pause) { const kx = (K.d || K.ArrowRight ? 1 : 0) - (K.a || K.ArrowLeft ? 1 : 0), ky = (K.w || K.ArrowUp ? 1 : 0) - (K.s || K.ArrowDown ? 1 : 0); I.rud = clamp(kx || sv[0] * 1.15, -1, 1); const y = ky || (Math.abs(sv[1]) > .35 ? -sv[1] : 0); I.thr += y * dt * .8; safe(Battle.step, dt); } safe(hud, dt); if (Battle.P) { sz = Math.max(90, Battle.P.L * .58); f = Battle.P.s.root.position; const X = Battle.B && !Battle.B.cine && Battle.B.ins; if (X && X.o) { sf.set(X.o.x, 0, X.o.z); f = sf; sz = Math.max(90, (X.o.L || 130) * .58); } } }
    else if (mode === 'yard') { const q = Yard.step3(dt); if (!q) return void frames++; [f, sz] = q; }
    else if (demo) {
      demo.t += dt; const pr = VW() < VH();
      if (mode === 'dock') { dk.a += dt * .05 * (dk.g ? 0 : 1); const L = demo.L, D = L * (pr ? 1.36 : 1.16) + 26, a = dk.a, e = .1 + dk.e; demo.place(0, 250, 0, 0, Math.sin(demo.t * .5) * .012, dt, {}); W.zoom(1); W.cam.position.set(Math.cos(a) * D * Math.cos(e), 7 + D * Math.sin(e), 250 + Math.sin(a) * D * Math.cos(e)); W.cam.lookAt(0, demo.top * .3, 250); W.cam.setViewOffset(VW(), VH(), pr ? 0 : -VW() * .16, VH() * (pr ? .27 : .19), VW(), VH()); }
      else seaShot(dt);
      f = demo.root.position; sz = 100; if (mode === 'dock') gauge();
    }
    const X = mode === 'hud' && Battle.B && !Battle.B.cine && !Battle.B.over ? Battle.B.ins : null; if (X && (X.sc || X.dark)) W.view(X.sc && X.sc(X), 0); else W.render(f, mode === 'hud' && !Battle.B?.cine ? Math.min(.45, hurtV * .6) : 0, sz); frames++;
  }
  let t0 = 0, acc = 0, nf = 0, run = 1; function loop(t) { if (!run) return; requestAnimationFrame(loop);
    // 端末が 120 コマで回っていても、決めたコマ数までしか描かない。止まっている画面は、ほとんど描かない
    const cap = pause && mode === 'hud' ? 4 : S.gq === 2 ? 60 : 30; if (t - t0 < 1000 / cap - 5) return; const dt = Math.min(.05, (t - t0) / 1000 || .016); t0 = t; acc += dt; nf++; if (acc > 2.5) { if (cap > 9 && acc / nf > (cap === 60 ? .03 : .043) && slow < 4 && !document.hidden) { slow++; W.lower(); } acc = nf = 0; } if (mode !== 'none' && mode !== 'chart') tick(dt); }
  async function boot() { View.set(S.land || 0); try { W.init(cv, { pano: window.__pano }); W.quality(S.gq ?? 1); } catch (e) { console.error(e); $('lt').textContent = 'この端末では 3D を描けません'; return; } const bar = $('ld').firstElementChild; bar.style.width = '15%'; W.props(Battle.PROPS); try { await W.loadIndex(); bar.style.width = '40%'; await title(); bar.style.width = '100%'; } catch (e) { console.error(e); $('lt').textContent = '読み込めませんでした。開き直してください'; return; } $('ld').hidden = $('lt').hidden = true; $('go').hidden = false; requestAnimationFrame(loop); UI.ready = 1; }
  queueMicrotask(() => { UI.yd = { show, endDemo, dlg, shut, B, P, H, acts, vol, toast, save, fade, sound }; });
  // 後ろのファイル（空母など）が全部そろってから始める
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => boot(), { once: true }); else setTimeout(boot, 0);
  return { held, fresh() { if (mode === 'title') menus(); if (mode === 'chart') pick(mid); }, shipReady: () => mode === 'dock' && !!demo, mark, pop, alert, radio, an, late: s => ({ t: rC + s, on: 0 }), talk, next, tip, quiet: () => !RQ.length && rT < .5, people, chart, dock, stage: v => { if (v) Cast.load(['crew', 'him', 'emp']); Cast.stage($('stg'), v); }, card, toast, fade, white, phase() { RQ = []; }, cut() { RQ = []; rT = 0; }, first(l) { const q = RQ.filter(r => !r[5]); if (q[0] && q[0][3]) { const r = q[0]; while (q.length && q[0][3]) q.shift(); q.unshift([r[0], r[4], null]); } RQ = []; for (const r of l) UI.radio(r[0], r[1], r[2]); RQ = [...RQ.map(r => { r[5] = 1; return r; }), ...q]; rT = Math.min(rT, .3); }, sil: id => SHIPS.findIndex(q => q[0] === id), goal, brief, portHit() { pf = 1.6; }, hurt: v => { hurtV = Math.max(hurtV, v); }, hud, result, sortie: (p, m) => { if (m) mid = m; return sortie(p); }, stages: () => chart(), get mid() { return mid; }, title, shut, relay, tick, stopLoop() { run = 0; }, setPause(v) { pause = v; }, get mode() { return mode; }, topY, bad, get tyV() { return tyV; }, get alarm() { return alT > 0 ? $('al').textContent : ''; } };
})();
