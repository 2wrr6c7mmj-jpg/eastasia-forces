// HTML の文字列を組む小さな道具。画面はすべて文字列で組み、最後に 1 度だけ DOM に入れる。

/** 文字を HTML に入れられる形にする */
export function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** 外への link（新しいタブ・参照元を渡さない） */
export function extLink(url, text) {
  return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(text ?? url)}</a>`;
}

/** 偽の値を除いて連結する */
export const join = (parts, sep = '') => parts.filter((p) => p !== '' && p != null && p !== false).join(sep);
