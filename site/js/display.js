// 表示の設定：背景の色と強調の色を選ぶ小さな枠。選んだ色は js/display-theme.js が当てて、このブラウザに保存する。
// 色の丸は CSP（style-src 'self'）の下でも塗れるように、要素の style へ直に書く。

import { esc } from './html.js';

// 値ごとの出典の記号と時点（既定は隠す。節の末尾の「この節の出典」と巻末の出典にまとめてある）
export const SRC_KEY = 'eastasia-forces-show-src-v1';
/** 保存した見せ方を html の data-src に当てる（'show' のときだけ値ごとに記号を出す） */
export function applySrcPref(win = window) {
  let v = null;
  try { v = win.localStorage.getItem(SRC_KEY); } catch { v = null; }
  if (v === 'show') win.document.documentElement.dataset.src = 'show';
  else delete win.document.documentElement.dataset.src;
  return v === 'show';
}
const srcField = () => `<fieldset class="dset-src"><legend>値ごとの出典の記号</legend><div><button type="button" data-src="hide" aria-pressed="false"><span>隠す</span></button><button type="button" data-src="show" aria-pressed="false"><span>出す</span></button></div></fieldset>`;

/** 選べる色の一覧（丸の並び）を 1 つ描く */
function swatches(list, field, label) {
  return `<fieldset class="dset-${field}"><legend>${esc(label)}</legend><div>${list
    .map((o) => `<button type="button" data-field="${field}" data-id="${esc(o.id)}" aria-pressed="false"><i aria-hidden="true" data-color="${esc(o.color)}"></i><span>${esc(o.label)}</span></button>`)
    .join('')}</div></fieldset>`;
}

/** 上の帯の入口（.tdisp）に枠を付ける。色の script が読めていなければ入口を隠す */
export function setupDisplay(win = window) {
  const doc = win.document;
  const button = doc.querySelector('.tdisp');
  const theme = win.EastasiaForcesDisplayTheme;
  applySrcPref(win);
  if (!button) return null;
  if (!theme) {
    button.hidden = true;
    return null;
  }
  const panel = doc.createElement('div');
  panel.id = 'dset';
  panel.className = 'dset';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', '表示の設定');
  panel.hidden = true;
  panel.innerHTML = `<div class="dset-h"><h2>表示の設定</h2><button type="button" class="dset-x">閉じる ×</button></div>${swatches(theme.BACKGROUNDS, 'bg', '背景の色')}${swatches(theme.ACCENTS, 'accent', '強調の色')}${srcField()}<p class="dset-note" role="status" hidden>このブラウザでは設定を保存できません。ページを閉じると元に戻ります。</p>`;
  for (const i of panel.querySelectorAll('i[data-color]')) i.style.background = i.dataset.color;
  doc.body.appendChild(panel);

  const mark = () => {
    const now = theme.current();
    for (const b of panel.querySelectorAll('button[data-field]')) b.setAttribute('aria-pressed', String(now[b.dataset.field] === b.dataset.id));
    const shown = doc.documentElement.dataset.src === 'show';
    for (const b of panel.querySelectorAll('button[data-src]')) b.setAttribute('aria-pressed', String((b.dataset.src === 'show') === shown));
  };
  const open = (yes) => {
    panel.hidden = !yes;
    button.setAttribute('aria-expanded', String(yes));
    if (yes) mark();
  };
  button.addEventListener('click', () => open(panel.hidden));
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('dset-x')) {
      open(false);
      button.focus();
      return;
    }
    if (b.dataset.src) {
      let stored = true;
      try { win.localStorage.setItem(SRC_KEY, b.dataset.src); } catch { stored = false; }
      if (b.dataset.src === 'show') doc.documentElement.dataset.src = 'show';
      else delete doc.documentElement.dataset.src;
      panel.querySelector('.dset-note').hidden = stored;
      mark();
      return;
    }
    const stored = theme.save({ [b.dataset.field]: b.dataset.id });
    panel.querySelector('.dset-note').hidden = stored;
    mark();
  });
  doc.addEventListener('pointerdown', (e) => {
    if (!panel.hidden && !panel.contains(e.target) && !button.contains(e.target)) open(false);
  }, true);
  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) {
      open(false);
      button.focus();
    }
  });
  return panel;
}
