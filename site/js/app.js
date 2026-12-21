// 画面の起動：データを読み、# の変化で頁を描く。
// 長い頁（#/book）は国ごとに骨組みだけを描き、節の中身は見えてきた所から描く。# で飛ぶときは、その節を先に描いてから飛ぶ。
import { SITE_NAME, DATA_BASE, IMG_INDEX, PROFILE_INDEX, HOLO_INDEX, ARTICLE_DIR, ARTICLE_INDEX } from './config.js';
import { parseHash, hashOf, upOf, canonicalHash, routeCountry, onBookOf } from './route.js';
import { fillKeepingScroll, estimateFor } from './scroll.js';
import { createBackNav } from './back.js';
import { buildDb, DATA_FILES, nameOf, addArticles } from './db.js';
import { render, RESULTS } from './views.js';
import { bookBody, shipBody, locate } from './book.js';
import { missingHtml } from './media.js';
import { onTipClick, closeTips, placeTip } from './tips.js';
import { setupDisplay } from './display.js';
import { openProfile, closeProfileByHistory } from './profile.js';
import { setupHolo, observeHolos, resetHolo, justDragged, holoHooks } from './holo.js';

const main = document.getElementById('main');
setupDisplay();
const back = document.querySelector('.tback');
let db = null;
let observer = null;
/** 描いている長い頁の国 */
let bookCountry = null;
/** 飛んだ直後の飛ぶ先（この要素の位置を保つ。読む人が動かしたら外す） */
let pin = null;
const unpin = () => { pin = null; };
for (const ev of ['wheel', 'touchstart', 'keydown', 'mousedown']) window.addEventListener(ev, unpin, { passive: true });

// 戻るボタン（このサイトの中で進んだ数を履歴の state に持つ。site/js/back.js）
const nav = createBackNav(window);

// ---- 長い頁：見えてきた所から描く ----

/** 節の中身を描く。描く前に画面より上にあった節なら、伸びた分だけ送って見ている所を動かさない */
function fill(el) {
  if (!el || el.dataset.filled) return;
  // 立体を見張り始めるのは送った後（WebGL の無い端末では、その場で側面図に替えて、替えた分を自分で送る）
  fillKeepingScroll(el, bookBody(db, el.dataset.fill, bookCountry), window, {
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
  const loc = locate(db, id, bookCountry);
  if (!loc) {
    window.scrollTo(0, 0);
    return;
  }
  // 巻末の出典は畳んであるので、出典の部・出典の行へ飛ぶときは先に開く（開かないと行に大きさが無く、飛べない）
  if (loc.sec === 'part-src' || loc.row === 'part-src') openSources();
  if (loc.sec) fill(main.querySelector(`.bk-body[data-fill="${CSS.escape(loc.sec)}"]`));
  const el = document.getElementById(loc.row);
  if (!el) return;
  if (el.tagName === 'DETAILS') {
    el.open = true;
    fillShip(el);
  }
  el.scrollIntoView({ block: 'start' });
  pin = el;
  el.classList.add('hit');
  setTimeout(() => el.classList.remove('hit'), 1600);
}

// ---- 艦級の解説：長い頁の国の分だけを読む ----
const articleLoads = new Map();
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
  const route = parseHash(location.hash);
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
  closeTips(document);
  // 同じ国の長い頁の中の行き来は描き直さず、飛ぶだけ
  if (route.page === 'book' && main.dataset.view === 'book' && bookCountry === routeCountry(route)) {
    document.title = route.id ? `${nameOf(db, route.id)}｜${SITE_NAME}` : SITE_NAME;
    if (route.id) jump(route.id);
    else window.scrollTo(0, 0);
    setBack(route);
    return;
  }
  const r = render(db, route);
  main.innerHTML = r.html;
  main.dataset.view = r.book ? 'book' : route.page;
  bookCountry = r.book ? r.country : null;
  document.title = r.title ? `${r.title}｜${SITE_NAME}` : SITE_NAME;
  setBack(route);
  window.scrollTo(0, 0);
  if (r.book) {
    setupBook();
    if (r.jump) jump(r.jump);
  } else {
    observer?.disconnect();
  }
}
function setBack(route) {
  if (!back) return;
  const up = upOf(route);
  back.hidden = !up; // 最初の頁では出さない
  if (up) back.setAttribute('href', up);
}

/** 絞り込みを # に書き、結果だけを描き直す（入力の場所を保つ） */
function onFilter(form) {
  const params = {};
  for (const el of form.querySelectorAll('[data-f]')) if (el.value.trim() !== '') params[el.name] = el.value.trim();
  if (form.dataset.go) {
    location.hash = hashOf(form.dataset.go, null, params);
    return;
  }
  const list = form.dataset.list;
  history.replaceState(history.state, '', hashOf(list, null, params));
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

// 艦級の側面図・立体：押すと拡大の枠で開く（立体を横になぞった直後の click は開かない）
main.addEventListener('click', (ev) => {
  const fig = ev.target.closest?.('.prof-open')?.closest('.prof');
  if (fig && db) openProfile(document, fig, db, (id) => nameOf(db, id), window);
  const hfig = ev.target.closest?.('.holo-open')?.closest('.holo');
  if (hfig && db && !justDragged(hfig)) openProfile(document, hfig, db, (id) => nameOf(db, id), window, holoHooks);
});
// 枠を開いたまま戻ったら（開くときに積んだ履歴が戻る）枠を閉じ、頁はそのまま
window.addEventListener('popstate', () => {
  closeProfileByHistory(document);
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
  if (!form || form.dataset.go) return;
  clearTimeout(timer);
  timer = setTimeout(() => onFilter(form), ev.target.tagName === 'SELECT' ? 0 : 150);
});
main.addEventListener('submit', (ev) => {
  const form = ev.target.closest('form.filters');
  if (!form) return;
  ev.preventDefault();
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
    nav.onHashChange();
    draw();
  });
  draw();
}
boot();
