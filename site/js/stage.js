// 「編隊」（#/fleet）と「大きさ比べ」（#/size）の頁を動かす：データを読み、js/fleet3d.js に並べさせ、札と一覧を描き直す。
import { FleetStage } from './fleet3d.js';
import { hasWebGL, loadThree, loadModel } from './holo.js';
import { canLineUp } from './tracks.js';
import {
  fleetHref, sizeHref, fleetOf, fleetTitle, fleetSub, fleetNear, fleetListHtml, membersHtml, shipCardHtml,
  sizeIds, sizeStart, sizeItems, sizePickHtml, sizeChosenHtml, ratioText, SIZE_MAX,
} from './fleet.js';

/**
 * 頁を動かし始める。main は頁の要素（js/fleet.js の骨組みを描いた後）、db は索引、route は今の行き先、
 * tracks() は通過のデータの約束、setIds(ids) は大きさ比べの URL を書き換える（履歴は増やさない）、onTitle(題) は窓の題。
 * Stage は描く部品（試験で差し替える）。
 * 返り値：update(route)（同じ頁の中の行き来）・leave()（頁を離れる）
 */
export function mountStage({ main, db, route, tracks, setIds, onTitle, doc = document, win = window, Stage = FleetStage }) {
  const $ = (s) => main.querySelector(s);
  const box = $('.fl-stage'), load = $('.fl-load'), msg = load.querySelector('p'), bar = load.querySelector('i');
  const [ttl, sub] = [$('.fl-head h1'), $('.fl-head p')];
  const page = route.page, off = [];
  const on = (t, k, f) => { t.addEventListener(k, f); off.push(() => t.removeEventListener(k, f)); };
  let st = null, gone = false, cur = null, items = [], ids = [], mode = page === 'size' ? 'size' : 'fleet', data = null, turn = 0;
  let sel = null; // 編隊で選んでいる艦。読み込みの間に押されても覚えておき、並べるときに合わせる
  let bad = []; // 立体を読めなかった物
  const reduce = !!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const html = (sel, h) => { const e = $(sel); if (e) e.innerHTML = h; };
  const say = (t, k = null) => { load.hidden = !t; msg.textContent = t; bar.style.width = k === null ? '0' : `${Math.round(k * 100)}%`; };

  // ---- 描き場（1 度だけ用意する。描けない端末では一覧だけを出す） ----
  let stageP = null;
  const stage = () => (stageP ??= (async () => {
    if (!hasWebGL(doc)) throw new Error('この端末では立体を表示できません');
    const THREE = await loadThree(db.holoThree, doc, win);
    if (gone) return null;
    st = new Stage({ THREE, doc, win, box, tags: $('.fl-tags'), head: $('.fl-head'), reduce, onPick: pick, load: (id) => loadModel(db.holo.get(id), Promise.resolve({ T: THREE })).finally(tickLoad) });
    return st;
  })().catch((e) => { stageP = null; throw e; }));
  let need = 0, got = 0;
  const tickLoad = () => { got++; if (need) say(got < need ? '立体を読み込み中' : '立体を組み立て中', got / need); };

  async function put(list, opt) {
    const my = ++turn;
    items = list;
    bad = [];
    if (!list.length) { say(''); return; }
    let s;
    try { s = await stage(); } catch (e) { if (my === turn) say(/表示できません/.test(e.message) ? e.message : '立体を読めません。通信を確かめて、開き直してください'); return; }
    if (!s || my !== turn) return;
    need = new Set(list.map((x) => x.model).filter((id) => !s.built.has(id))).size;
    got = 0;
    if (need) say('立体を読み込み中', 0);
    const failed = await s.show(list, opt);
    if (failed === null || gone || my !== turn) return;
    need = 0;
    bad = failed;
    const all = failed.length === list.length, names = list.filter((x) => failed.includes(x.key)).map((x) => x.tag);
    say(names.length ? `${all ? '' : `${names.join('、')} の`}立体を読めません。通信を確かめて、開き直してください` : '');
    if (names.length) (page === 'size' ? sizeText : fleetText)();
    still();
  }
  const shown = () => items.filter((x) => !bad.includes(x.key));

  /** 共有する URL を、いま出している物に合わせる（番号の無い #/fleet は、後で別の編隊になる） */
  const shareAs = (h) => { const b = $('.share-b'); if (b) b.dataset.hash = h; };

  // ---- 編隊 ----
  const head = (t, s) => { ttl.textContent = t; sub.textContent = s; onTitle?.(t); };
  let without = [];
  function fleetText() {
    const big = mode === 'size';
    head(big ? '艦尾をそろえた大きさ比べ' : fleetTitle(cur), big ? ratioText(shown()) : fleetSub(db, cur, items));
    const skip = without.length ? `立体の無い ${without.join('、')} は並べていません。` : '';
    $('[data-note]').textContent = `${big ? 'どの艦も同じ縮尺です。船底を床にそろえています。' : '並びと間隔は演出です。統幕の発表に隊形は書かれていません。'}${fleetNear(db, cur)}${skip}`;
    for (const b of main.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  }
  function showFleet(r) {
    const list = data.list.filter((p) => canLineUp(db, p));
    const want = data.byId.get(r.params.p), next = want && canLineUp(db, want) ? want : list[0];
    if (!next) { head('編隊', ''); say('並べられる発表がありません'); return; }
    // 並べられない番号の URL では、断ってから一番新しい編隊を出す
    const miss = $('.fl-miss');
    miss.hidden = !r.params.p || next === want;
    miss.textContent = miss.hidden ? '' : `${want ? `${fleetTitle(want)}（${fleetSub(db, want, []).split('。')[0]}）は、立体のある艦が 2 隻に届かず並べられません。` : 'この番号の通過は見つかりません。'}一番新しい編隊を出しています。`;
    const first = !cur;
    cur = next;
    shareAs(fleetHref(cur));
    const f = fleetOf(db, cur);
    without = f.without;
    if (first || mode === 'size') mode = 'fleet';
    closeCard();
    bad = [];
    html('.fl-mem', membersHtml(f.items));
    html('.fl-list', fleetListHtml(db, data, cur.id));
    items = f.items;
    fleetText();
    put(f.items, { mode: () => mode, sel: () => sel, intro: first });
  }
  const closeCard = () => { sel = null; const c = $('.fl-ship'); if (!c) return; c.hidden = true; c.innerHTML = ''; $('.fl-all').hidden = false; };
  /** 鍵盤と読み上げのために、消えた札の代わりの所へ焦点を移す（画面は送らない） */
  const focus = (...sels) => { for (const s of sels) { const e = $(s); e?.focus({ preventScroll: true }); if (e && doc.activeElement === e) return; } };
  /** 「動きを止める」：編隊が動いている間だけ出す */
  let halt = false;
  function still() {
    const b = $('[data-still]');
    if (!b) return;
    b.hidden = !st || !st.order.length || reduce || mode !== 'fleet';
    b.textContent = halt ? '動かす' : '動きを止める';
    st?.setStill(halt);
  }
  function pick(key) {
    if (page === 'size') { st?.select(st.sel === key ? null : key); return; }
    const it = items.find((x) => x.key === key), same = sel === key, was = sel;
    if (!it || same) { closeCard(); st?.select(null); if (was) focus(`.fl-mem [data-pick="${was}"]`); return; }
    const c = $('.fl-ship');
    c.innerHTML = shipCardHtml(db, data, it, cur.id);
    c.hidden = false;
    $('.fl-all').hidden = true;
    sel = key;
    st?.select(key);
    focus('.fl-x');
    toStage();
  }
  /** 立体が画面に入る所まで送る（一覧の下の方で選んだとき） */
  const toStage = () => { if (box.getBoundingClientRect().top < 0) win.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); };

  // ---- 大きさ比べ ----
  function showSize(next) {
    const first = !ids.length;
    ids = next;
    const list = sizeItems(db, ids);
    shareAs(sizeHref(ids));
    html('.fl-cho', sizeChosenHtml(db, list));
    hits();
    items = list;
    bad = [];
    sizeText();
    $('[data-note]').textContent = 'どれも同じ縮尺です。艦尾（航空機は後ろの端）と床をそろえているので、艦は水面下まで見えます。';
    put(list, { mode: 'size', intro: first });
  }
  let pick2 = null; // 選んでいる国と種類
  const sizeText = () => head('大きさ比べ', ratioText(shown()));
  const hits = () => {
    pick2 ??= { country: db.byId.get(ids[ids.length - 1])?.country ?? 'CN', kind: null };
    html('.fl-hits', sizePickHtml(db, ids, pick2, $('.fl-q input')?.value ?? ''));
  };

  on(main, 'click', (e) => {
    const b = e.target.closest?.('button');
    if (!b || !main.contains(b)) return;
    if (b.dataset.pick !== undefined) pick(b.dataset.pick || null);
    else if (b.dataset.still !== undefined) { halt = !halt; still(); }
    else if (b.dataset.mode && cur) { mode = b.dataset.mode; closeCard(); fleetText(); if (st?.order.length) st.setMode(mode); still(); toStage(); }
    else if (b.dataset.add && ids.length < SIZE_MAX) { const id = b.dataset.add; change([...ids, id]); focus(`.fl-hits [data-rm="${id}"]`); }
    else if (b.dataset.rm && ids.length > 1) { const id = b.dataset.rm, row = b.classList?.contains('trow'); change(ids.filter((x) => x !== id)); focus(...(row ? [`.fl-hits [data-add="${id}"]`] : ['.fl-rm', '.fl-ch2 a'])); }
    else if (b.dataset.cty) { pick2 = { country: b.dataset.cty, kind: null }; clearQ(); hits(); focus(`[data-cty="${b.dataset.cty}"]`); }
    else if (b.dataset.kind !== undefined) { pick2 = { ...pick2, kind: b.dataset.kind || null }; hits(); focus('.fl-hits .cond', '.fl-hits [aria-current]'); }
    else if (b.dataset.up !== undefined) win.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  });
  on(main, 'input', (e) => { if (e.target.closest?.('.fl-q')) hits(); });
  const clearQ = () => { const q = $('.fl-q input'); if (q) q.value = ''; };
  const change = (next) => { setIds(next); showSize(next); };

  async function update(r) {
    if (page === 'size') { const x = sizeIds(db, r.params); showSize(x.length ? x : sizeStart(db)); return; }
    if (!data) {
      say('統幕の発表を読み込み中');
      try { data = await tracks(); } catch { if (!gone) { head('編隊', ''); say('統幕の発表のデータを読めません。通信を確かめて、開き直してください'); } return; }
      if (gone) return;
    }
    showFleet(r);
    toStage();
  }
  update(route);
  return {
    page,
    update,
    leave() { gone = true; turn++; for (const f of off) f(); st?.dispose(); st = null; },
  };
}
