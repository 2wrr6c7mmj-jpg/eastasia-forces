// 画面の起動：データを読み、# の変化で頁を描く。
// 長い頁（#/book）は国ごとに骨組みだけを描き、節の中身は見えてきた所から描く。# で飛ぶときは、その節を先に描いてから飛ぶ。
import { SITE_NAME, DATA_BASE, IMG_INDEX, PROFILE_INDEX, HOLO_INDEX, ARTICLE_DIR, ARTICLE_INDEX } from './config.js';
import { parseHash, hashOf, upOf, canonicalHash, routeCountry, onBookOf, bookHref, hrefOf, countryParams } from './route.js';
import { fillKeepingScroll, estimateFor } from './scroll.js';
import { createBackNav } from './back.js';
import { buildDb, DATA_FILES, nameOf, eqHome, addArticles, addAircraftArticles } from './db.js';
import { render, RESULTS } from './views.js';
import { bookBody, shipBody, locate } from './book.js';
import { aircraftBody, locateAircraft } from './aircraft.js';
import { missingHtml } from './media.js';
import { onTipClick, closeTips, placeTip } from './tips.js';
import { setupDisplay } from './display.js';
import { openProfile, closeProfileByHistory } from './profile.js';
import { barHtml, tocHtml, tocListHtml, currentIndex } from './bar.js';
import { buildTracks, TRACKS_URL } from './tracks.js';
import { trackHtml, sizeHref } from './fleet.js';
import { setupShare } from './share.js';
import { mountStage } from './stage.js';
import { setupHolo, observeHolos, resetHolo, justDragged, holoHooks } from './holo.js';

const main = document.getElementById('main');
setupDisplay();
setupShare();
const back = document.querySelector('.tback');
const bar = document.querySelector('.bar');
let db = null;
let observer = null;
/** 描いている長い頁の国 */
let bookCountry = null;
/** 描いている長い頁の種類：ship（艦級・装備）か aircraft（機種） */
let bookKind = 'ship';
/** その行き先が載る長い頁の種類（長い頁でなければ null） */
const bookKindOf = (route) => (route.page === 'book' ? 'ship' : route.page === 'aircraft' && db.byId.has(route.id) ? 'aircraft' : null);
/** 飛んだ直後の飛ぶ先（この要素の位置を保つ。読む人が動かしたら外す） */
let pin = null;
const unpin = () => { pin = null; };
for (const ev of ['wheel', 'touchstart', 'keydown', 'mousedown']) window.addEventListener(ev, unpin, { passive: true });

// 戻るボタン（このサイトの中で進んだ数を履歴の state に持つ。site/js/back.js）
const nav = createBackNav(window);

// ---- 見ていた所：別の頁へ移る前に履歴の state に書き、戻ったらそこから見せる ----
// 送りの位置は自分で戻す（長い頁は高さが後から変わるので、節の ID と、その頭からの送りで持つ）
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
/** 長い頁の節（艦級・装備。上から順） */
let secs = [];
const NOW_LINE = 130;
/** 矢印・目次・# で飛んだ先の節（頁の底では、節の頭が画面の上まで来ないことがある） */
let landed = -1;
for (const ev of ['wheel', 'touchmove', 'keydown']) window.addEventListener(ev, () => { landed = -1; }, { passive: true });
/** いま読んでいる節の番号。飛んだ直後は飛んだ先の節、自分で頁の底まで送ったら最後の節 */
function secIndex() {
  const i = currentIndex(secs.length, (k) => secs[k].getBoundingClientRect().top, NOW_LINE);
  const top = secs[landed]?.getBoundingClientRect().top;
  if (top >= 0 && top < window.innerHeight) return landed;
  if (secs.length && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) return secs.length - 1;
  return i;
}
/** 節の中の畳み（個艦の行の中の物を除く）。開いているかを並びの番号で覚える */
const foldsOf = (el) => [...el.querySelectorAll('details')].filter((x) => !x.closest('.bk-sbody') && !x.classList.contains('bk-ship'));
const openOf = (list) => list.map((x, i) => (x.open ? i : -1)).filter((i) => i >= 0);
/** いま描いている頁の #（履歴が動いても # が同じなら hashchange は来ないので、見分けに使う） */
let curHash = '';
/** 送りが止まるのを待つ時計 */
let restTimer = 0;

/** 見ている所を、いまの履歴の state に書く（URL は変えない） */
function remember() {
  clearTimeout(restTimer);
  // 枠を開いている間の履歴の項目は、枠のためのもの。# がもう変わっていれば、描いてあるのは前の頁（解説の読み込みを待っている間など）
  if (!db || document.querySelector('dialog[open]') || location.hash !== curHash) return;
  const st = { ...(history.state ?? {}), eafY: window.scrollY };
  delete st.eafAt;
  if (main.dataset.view === 'book') {
    const el = secs[secIndex()];
    if (el) {
      st.eafAt = {
        id: el.id,
        off: Math.round(-el.getBoundingClientRect().top),
        folds: openOf(foldsOf(el)),
        ships: [...el.querySelectorAll('.bk-ship[open]')].map((x) => [x.id, openOf(shipFolds(x))]),
      };
    }
  }
  try { history.replaceState(st, ''); } catch { /* 短い間に書きすぎると断る端末がある。次に書く */ }
}
/** 個艦の行の畳み（足どりの畳みは後から入って番号がずれるので数えない） */
function shipFolds(ship) { return [...ship.querySelectorAll('.bk-sbody details')].filter((d) => !d.closest('.fl-track')); }
/** state に書いた所を 1 度だけ取り出す（書いたままにすると、後の描き直しで古い所へ飛ぶ） */
function takeRemembered() {
  const { eafY, eafAt, ...rest } = history.state ?? {};
  if (eafY === undefined && !eafAt) return null;
  history.replaceState(rest, '');
  return { y: eafY ?? 0, at: eafAt ?? null };
}
/** 長い頁の、見ていた所へ戻る。節が無ければ偽 */
function restoreInBook({ y, at }) {
  if (!at) {
    window.scrollTo(0, y); // 目次など、最初の節より上
    return true;
  }
  const el = document.getElementById(at.id);
  if (!el) return false;
  fill(el.querySelector('.bk-body[data-fill]'));
  foldsOf(el).forEach((f, i) => { f.open = !!at.folds?.includes(i); });
  const ships = new Map(at.ships ?? []);
  for (const s of el.querySelectorAll('.bk-ship')) {
    s.open = ships.has(s.id);
    if (!s.open) continue;
    fillShip(s);
    shipFolds(s).forEach((f, i) => { f.open = ships.get(s.id).includes(i); });
  }
  window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top + at.off);
  pin = el;
  return true;
}

// ---- 長い頁：見えてきた所から描く ----

/** 節の中身を描く。描く前に画面より上にあった節なら、伸びた分だけ送って見ている所を動かさない */
function fill(el) {
  if (!el || el.dataset.filled) return;
  // 立体を見張り始めるのは送った後（WebGL の無い端末では、その場で側面図に替えて、替えた分を自分で送る）
  fillKeepingScroll(el, bookKind === 'aircraft' ? aircraftBody(db, el.dataset.fill) : bookBody(db, el.dataset.fill, bookCountry), window, {
    ref: pin,
    prepare: () => {
      el.dataset.filled = '1';
      el.style.minHeight = '';
      observer?.unobserve(el);
    },
    after: observeHolos,
  });
}
/** 個艦の行の中身（開いたときに描く） */
function fillShip(details) {
  const box = details?.querySelector('.bk-sbody');
  if (!box || box.dataset.filled) return;
  box.innerHTML = shipBody(db, box.dataset.ship);
  box.dataset.filled = '1';
  const track = box.querySelector('[data-track]');
  if (track) fillTrack(track);
}

// ---- 足どり（統幕の発表の通過） ----
let tracksP = null;
/** 通過のデータを読んで個艦に結びつける（1 度だけ。読めなければ次に開いたとき読み直す） */
function loadTracks() {
  tracksP ??= fetch(TRACKS_URL).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).then((j) => buildTracks(db, j));
  tracksP.catch(() => { tracksP = null; });
  return tracksP;
}
/** 個艦の行の足どりを入れる。通過の無い艦では場所ごと消す */
async function fillTrack(el) {
  try {
    const html = trackHtml(db, await loadTracks(), el.dataset.track);
    if (html) el.innerHTML = html;
    else el.remove();
  } catch {
    el.innerHTML = '<p class="fl-note">足どりのデータを読めません。行を閉じて、開き直してください。</p>';
    el.closest('.bk-sbody')?.removeAttribute('data-filled');
  }
}

// ---- 編隊・大きさ比べ ----
let stagePage = null;
/** 編隊・大きさ比べの頁なら動かす。同じ頁の中の行き来なら真（描き直さない）。ほかの頁へ移るなら片づける */
function onStage(route) {
  if (stagePage?.page === route.page) { stagePage.update(route); return true; }
  stagePage?.leave();
  stagePage = null;
  return false;
}
function openStage(route) {
  stagePage = mountStage({
    main, db, route, tracks: loadTracks,
    setIds: (ids) => { history.replaceState(history.state, '', sizeHref(ids)); curHash = location.hash; },
    onTitle: (t) => { document.title = `${t}｜${SITE_NAME}`; },
  });
}

/** 巻末の出典の部を開く（中身は開いたときに描く） */
function openSources() {
  const d = main.querySelector('#part-src > details.bk-srcfold');
  if (!d) return;
  d.open = true;
  fill(d.querySelector('.bk-body[data-fill]'));
}

function setupBook() {
  observer?.disconnect();
  resetHolo();
  secs = [...main.querySelectorAll('.bk-cls, .bk-eq')];
  const bodies = main.querySelectorAll('.bk-body[data-fill]');
  for (const el of bodies) el.style.minHeight = `${estimateFor(el.dataset, window.innerWidth)}px`;
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) fill(en.target);
    }, { rootMargin: '800px 0px' });
    for (const el of bodies) observer.observe(el);
  } else {
    for (const el of bodies) fill(el);
  }
}

/** 本の中の ID へ飛ぶ（節を先に描き、個艦なら行を開く） */
function jump(id) {
  const loc = bookKind === 'aircraft' ? locateAircraft(db, id, bookCountry) : locate(db, id, bookCountry);
  if (!loc) {
    window.scrollTo(0, 0);
    return;
  }
  // 巻末の出典は畳んであるので、出典の部・出典の行へ飛ぶときは先に開く（開かないと行に大きさが無く、飛べない）
  if (loc.sec === 'part-src' || loc.row === 'part-src') openSources();
  if (loc.sec) fill(main.querySelector(`.bk-body[data-fill="${CSS.escape(loc.sec)}"]`));
  const el = document.getElementById(loc.row);
  if (!el) return;
  // 畳んだ節（個艦など）の中の行へ飛ぶときは、先に節を開く
  for (let d = el.parentElement?.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
  if (el.tagName === 'DETAILS') {
    el.open = true;
    fillShip(el);
  }
  el.scrollIntoView({ block: 'start' });
  pin = el;
  landed = secs.indexOf(el.closest('.bk-cls, .bk-eq'));
  el.classList.add('hit');
  setTimeout(() => el.classList.remove('hit'), 1600);
}

// ---- 艦級の解説：長い頁の国の分だけを読む ----
const articleLoads = new Map();
/** 航空機の解説を足し終えたか */
let acArticles = false;
/** 国の解説のファイルを読む（1 度だけ。読めなければ解説なしで進む） */
function fetchArticles(country) {
  if (!articleLoads.has(country)) {
    articleLoads.set(country, fetch(`${DATA_BASE}${ARTICLE_DIR}${country}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
  }
  return articleLoads.get(country);
}

function draw() {
  // 前の形の URL は、今の形に書き直す（履歴は増やさない）
  const canon = canonicalHash(location.hash);
  if (canon) history.replaceState(history.state, '', canon);
  let route = parseHash(location.hash);
  // 国の付いていない装備の URL は、その装備を載せる国の頁へ
  if (route.page === 'book' && /-eq-/.test(route.id ?? '')) {
    const home = eqHome(db, route.id, routeCountry(route));
    if (home !== routeCountry(route)) {
      history.replaceState(history.state, '', bookHref(route.id, home));
      route = parseHash(location.hash);
    }
  }
  // 長い頁は、その国の解説を読んでから描く。読み終えたとき、# がまだその国の長い頁のときだけ描く
  // （読み込みの間に別の頁へ移っていたら、その頁はもう描いてあるので、描き直してスクロールを先頭へ戻さない）
  if (route.page === 'book' && !db.articlesLoaded.has(routeCountry(route))) {
    const country = routeCountry(route);
    fetchArticles(country).then((a) => {
      if (!db.articlesLoaded.has(country)) addArticles(db, country, a);
      if (onBookOf(location.hash, country)) draw();
    });
    return;
  }
  // 機種の頁は、航空機の解説を読んでから描く（読めなければ解説なしで描く）
  if (route.page === 'aircraft' && route.id && !acArticles) {
    const at = location.hash;
    fetchArticles('aircraft').then((a) => {
      if (!acArticles) { acArticles = true; addAircraftArticles(db, a); }
      if (location.hash === at) draw();
    });
    return;
  }
  curHash = location.hash;
  landed = -1;
  closeTips(document);
  // 同じ国の長い頁の中の行き来は描き直さず、飛ぶだけ
  if (main.dataset.view === 'book' && bookKind === bookKindOf(route) && bookCountry === routeCountry(route)) {
    document.title = route.id ? `${nameOf(db, route.id)}｜${SITE_NAME}` : SITE_NAME;
    const seen = takeRemembered();
    if (!seen || !restoreInBook(seen)) {
      if (route.id) jump(route.id);
      else window.scrollTo(0, 0);
    }
    setBack(route);
    return;
  }
  if (onStage(route)) { takeRemembered(); setBack(route); return; }
  const r = render(db, route);
  main.innerHTML = r.html;
  main.dataset.view = r.book ? 'book' : route.page;
  bookCountry = r.book ? r.country : null;
  bookKind = r.kind ?? 'ship';
  document.title = r.title ? `${r.title}｜${SITE_NAME}` : SITE_NAME;
  const seen = takeRemembered();
  window.scrollTo(0, r.book ? 0 : seen?.y ?? 0);
  if (r.book) {
    setupBook();
    if (!(seen && restoreInBook(seen)) && r.jump) jump(r.jump);
  } else {
    observer?.disconnect();
    secs = [];
  }
  if (route.page === 'fleet' || route.page === 'size') openStage(route);
  setBack(route);
  // 検索の頁は、開いたらすぐ打てるようにする
  if (route.page === 'search' && !route.params.q) main.querySelector('input[type="search"]')?.focus();
}
function setBack(route) {
  if (!back) return;
  const up = upOf(route);
  back.hidden = !up; // 最初の頁では出さない
  if (up) back.setAttribute('href', up);
  drawBar(route, up);
}

// ---- 画面の下の帯と目次 ----
function drawBar(route, up) {
  if (!bar) return;
  bar.hidden = !up;
  document.body.classList.toggle('has-bar', !!up);
  if (!up) return;
  const book = main.dataset.view === 'book';
  bar.classList.toggle('bar-book', book);
  bar.innerHTML = barHtml({ book, up });
  shown = undefined;
  if (book) markNow();
}
/** 帯に出している節の番号 */
let shown;
/** いま読んでいる節の名を帯に出す */
function markNow() {
  const i = secIndex();
  if (i === shown) return;
  shown = i;
  const el = bar?.querySelector('.bar-now');
  if (!el) return;
  el.textContent = i < 0 ? '目次' : nameOf(db, secs[i].id);
  for (const b of bar.querySelectorAll('[data-step]')) b.disabled = !secs[Math.max(i, -1) + Number(b.dataset.step)];
}
let ticking = false;
window.addEventListener('scroll', () => {
  clearTimeout(restTimer);
  restTimer = setTimeout(remember, 400); // 止まったら、見ている所を書いておく（読み直し・進むでも戻れる）
  if (ticking || !secs.length) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    if (secs.length && !bar.hidden) markNow();
  });
}, { passive: true });

/** 前・次の節へ。履歴には積まない（「戻る」を何度も押さなくてよいように、いまの項目の URL を書き換える） */
function stepTo(d) {
  const el = secs[secIndex() + d];
  if (!el) return;
  const { eafY, eafAt, ...rest } = history.state ?? {};
  history.replaceState(rest, '', hrefOf(el.id, bookCountry));
  curHash = location.hash;
  document.title = `${nameOf(db, el.id)}｜${SITE_NAME}`;
  jump(el.id);
  markNow();
}

let toc = null;
/** 目次の枠を開く。開くときに履歴を 1 つ積み、「戻る」では枠だけを閉じる */
function openToc() {
  if (toc?.dlg.open) return;
  remember();
  const dlg = toc?.dlg ?? document.body.appendChild(document.createElement('dialog'));
  if (!toc) {
    dlg.className = 'toc-dlg';
    dlg.setAttribute('aria-labelledby', 'toc-title');
    dlg.addEventListener('click', (ev) => {
      if (ev.target === dlg || ev.target.closest('.toc-x')) {
        dlg.close();
        return;
      }
      const a = ev.target.closest('a[data-toc]');
      if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
      ev.preventDefault();
      // 積んである履歴の項目を、そのまま飛ぶ先の項目にする
      toc.byHistory = true;
      dlg.close();
      history.replaceState({ eafDepth: (nav.depth() ?? 0) + 1 }, '', a.getAttribute('href'));
      nav.boot();
      draw();
    });
    dlg.addEventListener('input', (ev) => {
      dlg.querySelector('.toc-l').innerHTML = tocListHtml(db, bookCountry, ev.target.value, secs[secIndex()]?.id ?? null, bookKind);
      dlg.querySelector('.toc-l').scrollTop = 0;
    });
    dlg.addEventListener('close', () => {
      if (!toc.byHistory) history.back();
      dlg.innerHTML = '';
    });
  }
  toc = { dlg, byHistory: false };
  const { eafY, eafAt, ...st } = history.state ?? {};
  history.pushState({ ...st, eafToc: 1 }, '');
  dlg.innerHTML = tocHtml(db, bookCountry, secs[secIndex()]?.id ?? null, bookKind);
  dlg.showModal();
  // 枠が開いたら、いま読んでいる節の行を真ん中に見せる（文字の欄には移さない：スマホでキーボードが出て一覧が隠れる）
  dlg.querySelector('.toc-x').focus();
  dlg.querySelector('.toc-l [aria-current]')?.scrollIntoView({ block: 'center' });
}
/** 履歴が動いたとき、開いている目次を閉じる */
function closeTocByHistory() {
  if (!toc?.dlg.open) return false;
  toc.byHistory = true;
  toc.dlg.close();
  return true;
}
bar?.addEventListener('click', (ev) => {
  if (ev.target.closest('.bar-back')) {
    if (nav.onClick()) ev.preventDefault();
    return;
  }
  if (ev.target.closest('.bar-toc')) openToc();
  const st = ev.target.closest('[data-step]');
  if (st) stepTo(Number(st.dataset.step));
});
// 頁の中の link で移る前と、このサイトを離れる前に、見ている所を書いておく
document.addEventListener('click', (ev) => {
  const a = ev.target.closest?.('a[href^="#"]');
  if (a && !a.closest('dialog') && !a.matches('.bar-back, .tback') && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) remember();
}, true);
window.addEventListener('pagehide', remember);

// 関連サイト（狭い画面では 1 つのボタンにまとめる）
const sites = document.querySelector('.tsites');
if (sites) {
  const list = document.getElementById('tsites');
  const open = (yes) => {
    list.classList.toggle('open', yes);
    sites.setAttribute('aria-expanded', String(yes));
  };
  sites.addEventListener('click', () => open(!list.classList.contains('open')));
  document.addEventListener('pointerdown', (ev) => { if (!list.contains(ev.target) && !sites.contains(ev.target)) open(false); }, true);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') open(false); });
}

/** 最初の画面の検索：打つたびに候補だけを描き直す（# に文字を残し、候補から戻っても消えないようにする） */
function onLive(form) {
  const q = form.querySelector('input[name="q"]').value.trim();
  const country = routeCountry(parseHash(location.hash));
  history.replaceState(history.state, '', hashOf('home', null, { ...countryParams(country), q }));
  curHash = location.hash;
  const box = document.getElementById(form.dataset.live);
  if (box) box.innerHTML = RESULTS[form.dataset.live](db, { q });
}

/** 絞り込みを # に書き、結果だけを描き直す（入力の場所を保つ） */
function onFilter(form) {
  const params = {};
  for (const el of form.querySelectorAll('[data-f]')) if (el.value.trim() !== '') params[el.name] = el.value.trim();
  if (form.dataset.go) {
    remember();
    location.hash = hashOf(form.dataset.go, null, params);
    return;
  }
  const list = form.dataset.list;
  history.replaceState(history.state, '', hashOf(list, null, params));
  curHash = location.hash;
  const box = document.getElementById('results');
  if (box && RESULTS[list]) box.innerHTML = RESULTS[list](db, params);
}

// 画像が読めなかったら、画像の代わりに「読み込めません」を出す（credit と元の頁は残る）
main.addEventListener('error', (ev) => {
  const img = ev.target;
  if (img?.tagName !== 'IMG') return;
  const a = img.closest('a.ph');
  if (a) a.outerHTML = missingHtml();
}, true);

// 個艦の行を開いたら中身を描く（toggle は伝わらないので捕まえる側で聞く）
main.addEventListener('toggle', (ev) => {
  if (ev.target?.classList?.contains('bk-ship') && ev.target.open) fillShip(ev.target);
  // 巻末の出典：開いたら中身を描く
  if (ev.target?.classList?.contains('bk-srcfold') && ev.target.open) fill(ev.target.querySelector('.bk-body[data-fill]'));
}, true);

// 艦級の要点の下の札：その節を開いて送る
main.addEventListener('click', (ev) => {
  const b = ev.target.closest?.('.facts-go [data-go]');
  const el = b?.closest('.bk-body')?.querySelector(`[data-k="${CSS.escape(b.dataset.go)}"]`);
  if (!el) return;
  if (el.tagName === 'DETAILS') el.open = true;
  el.scrollIntoView({ block: 'start' });
  pin = el;
});

/** 枠の中の link で移る（枠を閉じて履歴を戻した後）。見ていた所を書いてから。いまの # と同じ行き先なら # の変化が来ないので、そこへ送るだけ */
function leaveTo(href) {
  if (href === location.hash) { const { id } = parseHash(href); if (id) jump(id); return; }
  remember();
  location.hash = href;
}
/** 立体の拡大の枠を開く */
const openHolo = (fig, opts) => openProfile(document, fig, db, (id) => nameOf(db, id), window, { ...holoHooks, leave: leaveTo }, opts);
// 艦級の側面図・立体：押すと拡大の枠で開く（立体を横になぞった直後の click は開かない）
main.addEventListener('click', (ev) => {
  const fig = ev.target.closest?.('.prof-open')?.closest('.prof');
  // 開く前に見ている所を書く（閉じると、この項目へ戻って読み直すため）
  if (fig && db) {
    remember();
    openProfile(document, fig, db, (id) => nameOf(db, id), window);
  }
  const hfig = ev.target.closest?.('.holo-open')?.closest('.holo');
  if (hfig && db && !justDragged(hfig)) {
    remember();
    openHolo(hfig);
  }
  // 武装・搭載機器の行の「立体で見る」：その装備を光らせて開く
  const go = ev.target.closest?.('.lit-go'), gfig = go?.closest('.bk-body')?.querySelector('figure.holo');
  if (gfig && db) {
    remember();
    openHolo(gfig, { opener: go, want: { list: go.dataset.litList, name: go.dataset.litName } });
  }
});
// 枠を開いたまま戻ったら（開くときに積んだ履歴が戻る）枠を閉じ、頁はそのまま
window.addEventListener('popstate', () => {
  const closed = [closeProfileByHistory(document), closeTocByHistory()].some(Boolean);
  // # の同じ項目どうしの行き来（目次でいまの節を選んだ後の「戻る」など）は hashchange が来ないので、ここで見ていた所へ戻す
  if (closed || !db || location.hash !== curHash) return;
  nav.boot();
  const seen = takeRemembered();
  if (!seen) return;
  if (main.dataset.view === 'book') restoreInBook(seen);
  else window.scrollTo(0, seen.y);
  markNow();
});

// 艦種の記号の訳
document.addEventListener('click', (ev) => {
  if (onTipClick(document, ev.target)) {
    ev.preventDefault();
    const tip = ev.target.closest('.tcode')?.querySelector('.tip');
    if (tip) placeTip(tip, document.documentElement.clientWidth);
  }
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') closeTips(document);
});

back?.addEventListener('click', (ev) => {
  if (nav.onClick()) ev.preventDefault();
});

let timer = 0;
main.addEventListener('input', (ev) => {
  const form = ev.target.closest('form.filters');
  if (!form || (form.dataset.go && !form.dataset.live)) return;
  clearTimeout(timer);
  timer = setTimeout(() => (form.dataset.live ? form.isConnected && onLive(form) : onFilter(form)), ev.target.tagName === 'SELECT' ? 0 : 150);
});
main.addEventListener('submit', (ev) => {
  const form = ev.target.closest('form.filters');
  if (!form) return;
  ev.preventDefault();
  clearTimeout(timer);
  onFilter(form);
  document.activeElement?.blur?.();
});

async function boot() {
  for (const el of document.querySelectorAll('[data-site-name]')) el.textContent = SITE_NAME;
  document.title = SITE_NAME;
  try {
    // 長い頁から開いたなら、その国の解説もほかのデータと並べて読み始める
    const first = parseHash(location.hash);
    if (first.page === 'book') fetchArticles(routeCountry(first));
    const entries = await Promise.all(Object.entries(DATA_FILES).map(async ([k, f]) => {
      const res = await fetch(DATA_BASE + f);
      if (!res.ok) throw new Error(`${f}: ${res.status}`);
      return [k, await res.json()];
    }));
    // 取り込めた写真の一覧。読めなくても頁は描く（写真は「読み込めません」になる）
    const [imgFiles, profiles, holo, articleIndex] = await Promise.all([IMG_INDEX, PROFILE_INDEX, HOLO_INDEX, ARTICLE_INDEX].map((f) => fetch(f).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))));
    db = buildDb({ ...Object.fromEntries(entries), imgFiles, profiles, holo, articleIndex });
  } catch (e) {
    main.innerHTML = `<p class="err">データを読めませんでした（${String(e.message).replace(/[<>&]/g, '')}）</p>`;
    return;
  }
  setupHolo({ db, nameOf: (id) => nameOf(db, id), root: main, pin: () => pin });
  nav.boot();
  window.addEventListener('hashchange', () => {
    closeProfileByHistory(document); // 頁が変わるなら、開いている側面図の枠は閉じる
    closeTocByHistory();
    nav.onHashChange();
    draw();
  });
  draw();
  // 目次・立体を開いたまま読み直した：枠は無いので、枠のために積んだ履歴の項目を戻す
  if (history.state?.eafToc || history.state?.eafProf) history.back();
}
boot();
