// 画面の起動：データを読み、# の変化で頁を描く。
import { SITE_NAME, DATA_BASE } from './config.js';
import { parseHash, hashOf } from './route.js';
import { buildDb, DATA_FILES } from './db.js';
import { render, RESULTS } from './views.js';

const main = document.getElementById('main');
let db = null;

/** ナビの今の頁の印 */
const NAV_OF = { class: 'classes', ship: 'ships', place: 'places', unit: 'units', source: 'sources' };

function draw() {
  const route = parseHash(location.hash);
  const { title, html } = render(db, route);
  main.innerHTML = html;
  document.title = title ? `${title}｜${SITE_NAME}` : SITE_NAME;
  const cur = NAV_OF[route.page] ?? route.page;
  for (const a of document.querySelectorAll('.nav a')) a.classList.toggle('on', a.dataset.p === cur);
  window.scrollTo(0, 0);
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
  history.replaceState(null, '', hashOf(list, null, params));
  const box = document.getElementById('results');
  if (box && RESULTS[list]) box.innerHTML = RESULTS[list](db, params);
}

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
    const entries = await Promise.all(Object.entries(DATA_FILES).map(async ([k, f]) => {
      const res = await fetch(DATA_BASE + f);
      if (!res.ok) throw new Error(`${f}: ${res.status}`);
      return [k, await res.json()];
    }));
    db = buildDb(Object.fromEntries(entries));
  } catch (e) {
    main.innerHTML = `<p class="err">データを読めませんでした（${String(e.message).replace(/[<>&]/g, '')}）</p>`;
    return;
  }
  window.addEventListener('hashchange', draw);
  draw();
}
boot();
