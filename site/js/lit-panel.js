// 光る装備の、拡大の枠の中の繋ぎ：札の並び・選んだ装備の札・立体を押したときの選び方（HTML は js/lit.js、描くのは js/lit3d.js）。
import { deckSourceHtml, findItem, litBarHtml, litCardHtml, litItems, plainItem } from './lit.js';

/** 押したと見なす動きの大きさ（px）と長さ（ms）。これを超えたら回す操作 */
const TAP_SLOP = 8, TAP_MS = 600;
/** 押した所のまわりをどこまで探すか（px）：指は太いので広く、マウスは狭く */
const REACH = { mouse: 5 }, REACH_TOUCH = 20;
/** 立ち上げの動き（艦尾から描き出す）が済むまでは光らせない（秒） */
const HOLD = 2.2;
const HINT = '装備の名前か、立体の装備を押すと光ります', HINT_PART = '立体を押すと、その部分の名前が出ます';

/**
 * 札を出し、押せるようにする。file は部分の表（holo/<艦級>.parts.<hash>.json の中身）、
 * air は甲板の艦載機（js/deck3d.js）。goTo({ target, position }) はカメラを動かす、stop() は自動の回転を止める、base() は寄る前の見る所。
 * want（{ list, name } か { key }）があれば、開いてすぐその装備を光らせる。
 * 返り値：{ step(dt, t), want(), close() }。部分の表が無ければ null
 */
/** 頼まれた物を光らせられないときの断り */
const failText = (want) => (want.list === 'aircraft' ? '艦載機を読み込めませんでした' : '装備の場所を読み込めませんでした');

export function mountLit({ dlg, v, db, cls, file, air = null, canvas, win, reduce, goTo, stop, base, want }) {
  const box = dlg.querySelector('.lit');
  if (!box) return null;
  const lit = file ? litItems(db, cls, file, air) : null;
  if (!lit?.part.size) {
    box.hidden = !want;
    if (want) box.innerHTML = `<p class="lit-hint lit-warn">${failText(want)}</p>`;
    return null;
  }
  const li = v.litOf();
  li.reset();
  box.hidden = false;
  box.innerHTML = `<p class="lit-hint">${lit.items.length ? HINT : HINT_PART}</p><div class="lit-card" aria-live="polite" hidden></div>${lit.items.length ? `<div class="lit-bar" role="group" aria-label="押すと光る装備">${litBarHtml(lit)}</div>` : ''}`;
  const hint = box.querySelector('.lit-hint'), card = box.querySelector('.lit-card'), bar = box.querySelector('.lit-bar');
  let cur = null;
  const chipOf = (item) => bar?.querySelector(`[data-lit-i="${lit.items.indexOf(item)}"]`) ?? null;
  /** 札と上の帯に隠れない所（画面の -1〜1 の座標）。札が横にあるとき（横向きのスマホ）は、その左 */
  const clear = () => {
    const s = canvas.getBoundingClientRect(), k = card.getBoundingClientRect?.(), head = dlg.querySelector('.prof-x')?.getBoundingClientRect?.();
    if (!k?.width || !s.width) return undefined;
    const beside = k.left - s.left > s.width * 0.45;
    const low = beside ? (bar?.getBoundingClientRect().top ?? s.bottom) : k.top, x1 = beside ? k.left : s.right, top = beside || !head ? s.top : head.bottom;
    return { x0: -1, x1: ((x1 - s.left) / s.width) * 2 - 1, y0: 1 - ((low - s.top) / s.height) * 2, y1: 1 - ((top - s.top) / s.height) * 2 };
  };
  /** 光らせる物を替える（null でやめる）。fly なら、そこへ寄る */
  const select = (item, { fly = false } = {}) => {
    if (item?.deck) showDeck(true); // 甲板を空にしていても、艦載機を選べば出す
    if (item && !li.set(item.nodes)) item = null;
    if (!item) li.set(null);
    cur = item;
    for (const b of bar?.querySelectorAll('.lit-chip') ?? []) b.setAttribute('aria-pressed', String(!!item && b === chipOf(item)));
    card.hidden = !item;
    hint.hidden = !!item;
    card.innerHTML = item ? litCardHtml(db, cls, lit, item) : '';
    card.scrollTop = 0;
    if (!item) return;
    const chip = chipOf(item);
    if (chip) bar.scrollLeft = chip.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2;
    if (fly) { stop(); const { position, target } = base(); goTo(li.aim(position, target, v.camera.fov, v.camera.aspect, clear())); }
  };
  // まとまりの名「艦載機」のボタン：甲板に並べる・空にする
  const deckBtn = box.querySelector('.lit-deck');
  const note = dlg.querySelector('.deck-note'), src = dlg.querySelector('.deck-src');
  const showDeck = (on) => { if (v.deck) v.deck.G.visible = on; deckBtn?.setAttribute('aria-pressed', String(on)); if (note) note.hidden = !on || !deckBtn; };
  if (src) { src.innerHTML = deckSourceHtml(db, lit.items); src.hidden = !src.innerHTML; }
  if (deckBtn) {
    showDeck(!want?.bare);
    deckBtn.onclick = () => { const on = !v.deck?.G.visible; if (!on && cur?.deck) select(null); showDeck(on); if (cur) li.set(cur.nodes); };
  }
  box.onclick = (ev) => {
    if (ev.target.closest('.lit-x')) {
      const chip = cur && chipOf(cur);
      select(null);
      (chip ?? dlg.querySelector('.prof-x'))?.focus?.({ preventScroll: true });
      return;
    }
    const i = ev.target.closest('.lit-chip')?.dataset.litI;
    if (i === undefined) return;
    const item = lit.items[Number(i)];
    select(item === cur ? null : item, { fly: true });
  };
  // 立体を押す：動かさずに離したときだけ（回す・2 本指の操作と分ける）
  let tap = null;
  canvas.onpointerdown = (ev) => { tap = tap || ev.isPrimary === false || ev.button > 0 ? null : { id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: win.performance.now() }; };
  canvas.onpointercancel = () => { tap = null; };
  canvas.onpointerup = (ev) => {
    const p = tap;
    tap = null;
    if (!p || p.id !== ev.pointerId || Math.hypot(ev.clientX - p.x, ev.clientY - p.y) > TAP_SLOP || win.performance.now() - p.t > TAP_MS) return;
    const r = canvas.getBoundingClientRect();
    const node = li.pick(ev.clientX - r.left, ev.clientY - r.top, r.width, r.height, (n) => lit.of.has(n), REACH[ev.pointerType] ?? REACH_TOUCH);
    const item = node ? lit.of.get(node) ?? plainItem(lit, node) : null;
    select(item && item.key === cur?.key ? null : item);
  };
  const first = want?.key || want?.list ? (want.key ? lit.items.find((x) => x.key === want.key) ?? plainItem(lit, want.key) : findItem(lit, want.list, want.name)) : null;
  if (first) select(first, { fly: true });
  else if (want?.list) { hint.textContent = failText(want); hint.classList?.add('lit-warn'); }
  return {
    step(dt, t) { li.step(t < HOLD && !reduce ? 0 : dt, t, reduce); },
    /** いま光らせている物と、甲板を空にしているか（描き場が戻ったとき、同じ所へ戻す） */
    want: () => { const bare = v.deck?.G.visible === false; return cur || bare ? { ...(cur ? { key: cur.key } : {}), ...(bare ? { bare } : {}) } : null; },
    close() { li.reset(); box.onclick = canvas.onpointerdown = canvas.onpointerup = canvas.onpointercancel = null; },
  };
}
