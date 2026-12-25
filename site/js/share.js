// 共有：各項（艦級・個艦・装備・機種・部隊・場所・編隊・大きさ比べ）の印を押すと、送り先を選ぶ枠を開く。
// どの送り先も link を開くだけ（ほかのサイトの部品やスクリプトは読まない）。端末の共有の画面があれば「ほかのアプリ」も出す。
import { esc } from './html.js';
import { SITE_NAME } from './config.js';

const ICON = '<svg aria-hidden="true"><use href="#i-share"/></svg>'; // 形は index.html に 1 つだけ置く
/** 見出し・行の共有の印。href はその項の #（長押しや新しいタブでは、ふつうの link として働く） */
export const shareMark = (href, name, id) => `<a class="anchor share" href="${esc(href)}" data-share="${esc(name)}" data-id="${esc(id)}" aria-label="${esc(name)}を共有">${ICON}</a>`;
/** いま開いている頁を共有するボタン（部隊・場所・編隊・大きさ比べ） */
export const shareButton = (name = '', id = '') => `<button type="button" class="share-b" data-share="${esc(name)}"${id ? ` data-id="${esc(id)}"` : ''}>${ICON}<span>共有</span></button>`;

/**
 * 共有する文と URL。ID のある項は、題と絵のカードが出る共有の頁（s/<ID>。開くとその項へ移る）、
 * 無い頁（編隊・大きさ比べ）はいまの #
 */
export function shareOf(name, hash, base, id = '') {
  return { text: name && name !== SITE_NAME ? `${name}｜${SITE_NAME}` : SITE_NAME, url: id ? new URL(`/s/${encodeURIComponent(id)}`, base).href : `${String(base).split('#')[0]}${hash}` };
}
/** 送り先：[名, URL] */
export function shareTargets({ text, url }) {
  const t = encodeURIComponent(text), u = encodeURIComponent(url), both = encodeURIComponent(`${text}\n${url}`);
  return [
    ['X', `https://x.com/intent/post?text=${t}&url=${u}`],
    ['LINE', `https://social-plugins.line.me/lineit/share?url=${u}&text=${t}`],
    ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${u}`],
    ['Bluesky', `https://bsky.app/intent/compose?text=${both}`],
    ['Threads', `https://www.threads.net/intent/post?text=${both}`],
    ['メール', `mailto:?subject=${t}&body=${both}`],
  ];
}
/** 枠の中身 */
export const shareHtml = (s, more) => `<div class="share-h"><h2 id="share-t">共有</h2><button type="button" class="prof-x share-x">閉じる ×</button></div>
<p class="share-n">${esc(s.text.replace(`｜${SITE_NAME}`, ''))}</p>
<div class="share-l">${shareTargets(s).map(([n, h]) => `<a href="${esc(h)}" target="_blank" rel="noopener noreferrer">${esc(n)}</a>`).join('')}</div>
<div class="share-l share-l2"><button type="button" data-copy>リンクをコピー</button>${more ? '<button type="button" data-more>ほかのアプリ</button>' : ''}</div>
<label class="share-u"><span>リンク</span><input type="text" readonly value="${esc(s.url)}"></label>`;

/** 印とボタンを動かす */
export function setupShare(doc = document, win = window) {
  let dlg = null, cur = null;
  const nav = win.navigator;
  const open = (s) => {
    cur = s;
    if (!dlg) {
      dlg = doc.body.appendChild(doc.createElement('dialog'));
      dlg.className = 'share-dlg';
      dlg.setAttribute('aria-labelledby', 'share-t');
      dlg.addEventListener('click', async (ev) => {
        const b = ev.target.closest('button, a');
        if (ev.target === dlg || b?.classList.contains('share-x')) dlg.close();
        else if (b?.dataset.copy !== undefined) {
          const input = dlg.querySelector('.share-u input');
          let ok = true;
          try { await nav.clipboard.writeText(cur.url); } catch { input.focus(); input.select(); ok = false; }
          b.textContent = ok ? 'コピーしました' : '下のリンクを長押しでコピー';
        } else if (b?.dataset.more !== undefined) {
          try { await nav.share({ title: cur.text, text: cur.text, url: cur.url }); dlg.close(); } catch { /* やめた */ }
        } else if (b?.href) dlg.close();
      });
    }
    dlg.innerHTML = shareHtml(s, typeof nav.share === 'function');
    dlg.showModal();
    dlg.querySelector('.share-x').focus();
  };
  // 個艦の行の中の印は、行の開け閉めより先に受ける
  doc.addEventListener('click', (ev) => {
    const b = ev.target.closest?.('[data-share]');
    if (!b || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
    ev.preventDefault();
    ev.stopPropagation();
    open(shareOf(b.dataset.share || doc.title.split('｜')[0], b.getAttribute('href') ?? b.dataset.hash ?? win.location.hash, win.location.href, b.dataset.id));
  }, true);
  for (const k of ['popstate', 'hashchange']) win.addEventListener(k, () => { if (dlg?.open) dlg.close(); });
}
