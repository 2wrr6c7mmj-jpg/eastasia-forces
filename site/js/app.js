// 画面の起動：データを読み、# の変化で頁を描く。
import { SITE_NAME, DATA_BASE, IMG_INDEX } from './config.js';
import { parseHash, hashOf, upOf, COUNTRY_LISTS } from './route.js';
import { createBackNav } from './back.js';
import { buildDb, DATA_FILES } from './db.js';
import { render, RESULTS, navCountry } from './views.js';
import { missingHtml } from './media.js';

const main = document.getElementById('main');
const back = document.querySelector('.tback');
let db = null;

// 今の国（一覧で選んだ国、または艦級・個艦・部隊の頁の国）。ナビと戻るの行き先に付ける
let country = '';

// 戻るボタン（このサイトの中で進んだ数を履歴の state に持つ。site/js/back.js）
const nav = createBackNav(window, () => country);

/** ナビの今の頁の印 */
const NAV_OF = { class: 'classes', ship: 'ships', place: 'places', unit: 'units', source: 'sources' };

function draw() {
  const route = parseHash(location.hash);
  const { title, html } = render(db, route);
  main.innerHTML = html;
  document.title = title ? `${title}｜${SITE_NAME}` : SITE_NAME;
  country = navCountry(db, route, country);
  const cur = NAV_OF[route.page] ?? route.page;
  for (const a of document.querySelectorAll('.nav a')) {
    a.classList.toggle('on', a.dataset.p === cur);
    if (COUNTRY_LISTS.includes(a.dataset.p)) a.setAttribute('href', hashOf(a.dataset.p, null, { country }));
  }
  if (back) {
    const up = upOf(route, country);
    back.hidden = !up; // 最初の頁では出さない
    if (up) back.setAttribute('href', up);
  }
  window.scrollTo(0, 0);
}

/**
 * 絞り込みを # に書き、結果だけを描き直す（入力の場所を保つ）。
 * 国を変えたときは、艦級・所属・母港の選択肢も国で変わるので、頁ごと描き直す（ほかの国の艦級などの選択は外す）
 */
function onFilter(form, changed) {
  const params = {};
  for (const el of form.querySelectorAll('[data-f]')) if (el.value.trim() !== '') params[el.name] = el.value.trim();
  if (form.dataset.go) {
    location.hash = hashOf(form.dataset.go, null, params);
    return;
  }
  const list = form.dataset.list;
  if (changed?.name === 'country') {
    for (const k of ['class', 'unit', 'port']) delete params[k];
    history.replaceState(history.state, '', hashOf(list, null, params));
    draw();
    return;
  }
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

back?.addEventListener('click', (ev) => {
  if (nav.onClick()) ev.preventDefault();
});

let timer = 0;
main.addEventListener('input', (ev) => {
  const form = ev.target.closest('form.filters');
  if (!form || form.dataset.go) return;
  clearTimeout(timer);
  const changed = ev.target;
  timer = setTimeout(() => onFilter(form, changed), changed.tagName === 'SELECT' ? 0 : 150);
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
    const entries = await Promise.all(Object.entries(DATA_FILES).map(async ([k, f]) => {
      const res = await fetch(DATA_BASE + f);
      if (!res.ok) throw new Error(`${f}: ${res.status}`);
      return [k, await res.json()];
    }));
    // 取り込めた写真の一覧。読めなくても頁は描く（写真は「読み込めません」になる）
    const imgFiles = await fetch(IMG_INDEX).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    db = buildDb({ ...Object.fromEntries(entries), imgFiles });
  } catch (e) {
    main.innerHTML = `<p class="err">データを読めませんでした（${String(e.message).replace(/[<>&]/g, '')}）</p>`;
    return;
  }
  nav.boot();
  window.addEventListener('hashchange', () => {
    nav.onHashChange();
    draw();
  });
  draw();
}
boot();
