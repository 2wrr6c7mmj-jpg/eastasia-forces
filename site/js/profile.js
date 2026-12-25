// 艦級の側面図と立体（ホログラム）。艦級の節の写真の上に出し、押すと拡大の枠（dialog）で大きく見せる。
// 立体のデータがある艦級は立体（描くのは js/holo.js）、無い艦級は側面図。
// 図は公開の出力の profiles/<艦級>.<hash>.svg を <use> で読む（外形の線と面は currentColor なので、強調の色が当たる）。
// 図の左上の出典の文字は小さいので、同じ文を読める大きさで下に添え、元の図・写真の頁と利用条件の条文へ link する。
import { esc, extLink } from './html.js';

/** 拡大の枠の見出しの id */
export const PROFILE_TITLE_ID = 'prof-title';

/** 公開の出力に置いた側面図の道筋か（profiles/ の下の svg だけ。外部の URL は使わない） */
export const isLocalProfile = (p) => typeof p === 'string' && /^profiles\/[A-Za-z0-9][A-Za-z0-9._-]*\.[0-9a-f]{8}\.svg$/.test(p);

/** 図そのもの（<svg> の中に <use>）。大きさは viewBox で決まり、幅は CSS で決める */
export function profileSvg(p, label) {
  return `<svg class="prof-svg" viewBox="0 0 ${Number(p.w)} ${Number(p.h)}" role="img" aria-label="${esc(label)}"><use href="${esc(p.svg)}#p" width="${Number(p.w)}" height="${Number(p.h)}"/></svg>`;
}

/** 出典の行（図の左上と同じ文・元の頁・利用条件） */
export function profileCreditHtml(p) {
  const links = [p.page ? extLink(p.page, p.page_label ?? '元の頁') : '', p.license?.url ? extLink(p.license.url, p.license.name) : esc(p.license?.name ?? '')].filter(Boolean);
  return `<div class="prof-credit">${esc(p.credit)}</div><div class="prof-lic">${links.join('<span class="sep">｜</span>')}</div>`;
}

/**
 * 艦級の節の側面図（押すと拡大）。p は profiles.json の 1 行、name は艦級の名前（読み上げと拡大の題）。
 * 図が無い・道筋が崩れているときは何も出さない。
 */
export function profileHtml(cls, p, name) {
  if (!p || !isLocalProfile(p.svg) || !(p.w > 0) || !(p.h > 0) || !p.credit) return '';
  return `<figure class="prof" data-prof="${esc(cls)}">
<button type="button" class="prof-open" aria-haspopup="dialog" aria-label="側面図を拡大：${esc(name)}">${profileSvg(p, `${name}の側面図`)}<span class="prof-zoom" aria-hidden="true">拡大</span></button>
<figcaption><details class="figsrc"><summary>図の出典</summary>${profileCreditHtml(p)}</details></figcaption>
</figure>`;
}

/** 節の立体の絵の縦横比（高さ ÷ 幅）：[幅 720px 未満, 1100px 以上]。CSS の .holo-open の aspect-ratio（4 / 3・5 / 2）と同じ */
export const INLINE_RATIO = [3 / 4, 2 / 5];

/** 公開の出力に置いた立体のデータの道筋か（holo/ の下の json だけ） */
export const isLocalHolo = (p) => typeof p === 'string' && /^holo\/[A-Za-z0-9][A-Za-z0-9._-]*\.[0-9a-f]{8}\.json$/.test(p);

/** 公開の出力に置いた .glb の道筋か（holo/ の下の .glb だけ） */
export const isLocalGlb = (p) => typeof p === 'string' && /^holo\/[A-Za-z0-9][A-Za-z0-9._-]*\.[0-9a-f]{8}\.glb$/.test(p);

/** .glb を使うときの出典の行と注記（艦級全体の「最後に形を決めた材料」・部分ごとの確度・推定の部分。h.glb は holo.json の行の glb） */
export function holoGlbHtml(h) {
  const g = h.glb;
  if (!g || !isLocalGlb(g.path) || typeof g.text !== 'string') return '';
  const links = (Array.isArray(g.links) ? g.links : []).filter((l) => Array.isArray(l) && /^https:\/\/[^\s"<>]+$/.test(l[1] ?? '')).map(([label, url]) => extLink(url, label));
  return `<div class="holo-glb-src">${esc(g.text)}${links.length ? `<span class="sep">｜</span>${links.join('<span class="sep">｜</span>')}` : ''}</div><div class="holo-note">${esc(g.note ?? '')}</div>`;
}

/**
 * 出典の欄。.glb の無い艦級は今までの欄そのまま。.glb のある艦級は、今の欄（.glb を使えなかったときの組み立て用）と
 * .glb の欄（始めは隠す）を並べ、js/holo.js が使った方だけ見せる
 */
export function holoCaptionHtml(h) {
  if (h.data === undefined) return holoGlbHtml(h); // 航空機：.glb だけを持つ（戻る先の組み立てが無い）
  const std = `${profileCreditHtml(h)}${holoPlanHtml(h)}${holoPartsHtml(h)}${holoNoteHtml(h)}`;
  const glb = h.glb ? holoGlbHtml(h) : '';
  return glb ? `<div class="holo-cap" data-glb-std>${std}</div><div class="holo-cap" data-glb hidden>${glb}</div>` : std;
}

/** 平面の出典の行（衛星画像・写真で測った平面と幅の出典と確度・写真の枚数。plan の無い艦級は出さない） */
export function holoPlanHtml(h) {
  const p = h.plan;
  if (!p || typeof p.text !== 'string') return '';
  const links = (Array.isArray(p.links) ? p.links : []).filter((l) => Array.isArray(l) && /^https:\/\/[^\s"<>]+$/.test(l[1] ?? '')).map(([label, url]) => extLink(url, label));
  return `<div class="holo-plan">${esc(p.text)}${links.length ? `<span class="sep">｜</span>${links.join('<span class="sep">｜</span>')}` : ''}</div>`;
}

/** 立体に置いた装備の形の出典の行（置いた種類の数・測った元・確度。h.parts は holo.json の行の parts） */
export function holoPartsHtml(h) {
  const p = h.parts;
  if (!p || typeof p.text !== 'string') return '';
  const links = (Array.isArray(p.links) ? p.links : []).filter((l) => Array.isArray(l) && /^https:\/\/[^\s"<>]+$/.test(l[1] ?? '')).map(([label, url]) => extLink(url, label));
  return `<div class="holo-plan">${esc(p.text)}${links.length ? `<span class="sep">｜</span>${links.join('<span class="sep">｜</span>')}` : ''}</div>`;
}

/** 立体の注記：推定であること・データに無く推定した値・非営利の条件 */
export function holoNoteHtml(h) {
  const est = (h.est ?? []).filter((e) => typeof e === 'string');
  const what = h.plan?.text
    ? h.plan.levels
      ? h.plan.photos === 0
        ? '立体は側面図と全長・全幅・喫水から起こし、衛星画像で測った平面に、写真から読んだ上部構造の形を合わせて組んだ推定です。形を読んだ写真のほかに、重ねて確かめる写真はまだありません。船体の断面と水面下は型の既定の形で、衛星画像で読めない幅・舷の傾き・細部とともに推定で、概略です'
        : '立体は側面図と全長・全幅・喫水から起こし、衛星画像で測った平面に、真横の写真から読んだ上部構造の高さと前後を合わせて組み、ほかの写真と重ねて確かめた推定です。船体の断面と水面下は型の既定の形で、衛星画像で読めない幅・舷の傾き・細部とともに推定で、概略です'
      : h.plan.shape_photos > 0
      ? h.plan.photos === 0
        ? '立体は側面図と全長・全幅・喫水から起こし、衛星画像で測った平面と幅に、写真から読んだ一部の側面の形を足して組んだ推定です。形を読んだ写真のほかに、重ねて確かめる写真はまだありません。舷や上部構造の側面の傾き・断面・細部は推定で、概略です'
        : '立体は側面図と全長・全幅・喫水から起こし、衛星画像で測った平面と幅に、写真から読んだ一部の側面の形を足して組み、写真と重ねて確かめた推定です。舷や上部構造の側面の傾き・断面・細部は推定で、概略です'
      : '立体は側面図と全長・全幅・喫水から起こし、衛星画像で測った平面と幅で組んで写真と重ねて確かめた推定です。舷や上部構造の側面の傾き・断面・細部は推定で、概略です'
    : '立体は側面図と全長・全幅・喫水から起こした推定で、幅・断面・上部構造の奥行きは概略です';
  return `<div class="holo-note">${what}${est.length ? `（${esc(est.join('・'))}はデータに無く、推定）` : ''}。${h.nc ? 'Shipbucket の図に手を加えたもので、非営利でのみ使えます。' : ''}</div>`;
}

/**
 * 艦級の節の立体（横になぞると回り、押すと拡大）。h は holo.json の classes の 1 行。
 * 中身（canvas）は見えてきたときに js/holo.js が描く。データが無い・道筋が崩れているときは何も出さない。
 */
export function holoHtml(cls, h, name) {
  if (!h || !(isLocalHolo(h.data) || (h.data === undefined && isLocalGlb(h.glb?.path))) || !h.credit) return '';
  return `<figure class="holo" data-holo="${esc(cls)}">
<button type="button" class="holo-open" aria-haspopup="dialog" aria-label="立体を拡大：${esc(name)}（左右の矢印キーで回る）"><canvas class="holo-cv" aria-hidden="true"></canvas><span class="holo-msg">立体を読み込み中</span><span class="prof-zoom" aria-hidden="true">⛶ 全画面</span></button>
<figcaption><details class="figsrc figsrc-s"><summary aria-label="形の出典と作り方">出典</summary>${holoCaptionHtml(h)}</details></figcaption>
</figure>`;
}

/**
 * 立体の拡大の枠の中身（画面いっぱい。描く所は js/holo.js が埋める）。
 * 名前・閉じる・操作は立体の上に重ねる。操作は親指の届く下に置く
 */
export function holoDialogHtml(h, name) {
  return `<div class="holo-full">
<div class="holo-stage"><p class="holo-msg">立体を読み込み中</p></div>
<div class="holo-top"><div><h2 id="${PROFILE_TITLE_ID}">${esc(name)}</h2><p class="deck-note" hidden>艦載機の並びと数は演出</p></div><button type="button" class="prof-x">閉じる ×</button></div>
<div class="holo-foot"><div class="lit" hidden></div><div class="holo-bar"><button type="button" class="holo-rot" aria-pressed="false">自動で回す</button><button type="button" class="holo-reset">元に戻す</button><button type="button" class="holo-fs" aria-pressed="false" hidden>全画面</button><details class="figsrc"><summary aria-label="形の出典と作り方">出典</summary><div class="holo-src"><div class="holo-note deck-src" hidden></div>${holoCaptionHtml(h)}</div></details></div></div>
</div>`;
}

/** 拡大の枠の中身 */
export function profileDialogHtml(p, name) {
  return `<div class="prof-dh"><h2 id="${PROFILE_TITLE_ID}">${esc(name)}　側面図</h2><button type="button" class="prof-x">閉じる ×</button></div>
<p class="prof-hint">図は横に送って見られます</p>
<div class="prof-big">${profileSvg(p, `${name}の側面図`)}</div>
<div class="prof-dc"><details class="figsrc"><summary>図の出典</summary>${profileCreditHtml(p)}</details></div>`;
}

/** 枠ごとの状態：開いたボタン（閉じたらそこへ戻る）・積んだ履歴・閉じ方 */
const state = new WeakMap();

/**
 * 拡大の枠を開く。fig は押された .prof か .holo、db は索引（図の一覧）、nameOf は艦級の名前、win は window（history）。
 * 立体（.holo）は、枠を開いたら hooks.mount(枠, 艦級)、閉じたら hooks.unmount(枠) を呼ぶ（描くのは js/holo.js）。
 * 開くときに履歴を 1 つ積む（URL は変えない）。スマホの「戻る」でその履歴が戻ると枠を閉じ、頁は変わらない。
 * 「閉じる」・Esc・枠の外（背景）で閉じたときは、積んだ履歴を戻して消す。
 * 閉じたら押したボタン（opener。既定は図のボタン）へ戻る（頁が描き直されてボタンが無ければ、どこにも移さない）。
 * want は、開いてすぐ光らせる装備（{ list, name }。js/lit-panel.js）。
 * 枠の中の頁の link は、枠を閉じて積んだ履歴を戻してから移る（hooks.leave(#)。戻ったときに同じ頁が 2 つ続かないように）
 */
export function openProfile(doc, fig, db, nameOf, win, hooks = {}, { opener = null, want = null } = {}) {
  const holo = fig.dataset.holo;
  const cls = holo ?? fig.dataset.prof;
  const p = holo ? db.holo?.get(cls) : db.profiles.get(cls);
  if (!p) return null;
  let dlg = doc.querySelector('dialog.prof-dlg');
  if (!dlg) {
    dlg = doc.createElement('dialog');
    dlg.className = 'prof-dlg';
    dlg.setAttribute('aria-labelledby', PROFILE_TITLE_ID);
    doc.body.appendChild(dlg);
    dlg.addEventListener('click', (e) => {
      // 枠の外（::backdrop）を押すと、押した所は dialog そのものになる
      if (e.target === dlg || e.target.closest('.prof-x')) { dlg.close(); return; }
      const a = e.target.closest('a[href^="#"]');
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      const st = state.get(dlg);
      if (st) st.leave = a.getAttribute('href');
      dlg.close();
    });
    dlg.addEventListener('close', () => {
      const st = state.get(dlg) ?? {};
      state.delete(dlg);
      if (st.holo) st.hooks?.unmount?.(dlg);
      dlg.classList?.remove('holo-dlg');
      dlg.innerHTML = '';
      // 自分で閉じたときだけ、積んだ履歴を戻す（戻る・# の変化で閉じたときは、履歴はもう動いている）
      const go = st.leave && !st.byHistory ? () => (st.hooks?.leave ? st.hooks.leave(st.leave) : (st.win.location.hash = st.leave)) : null;
      if (go && st.pushed) st.win.addEventListener('popstate', go, { once: true });
      if (st.pushed && !st.byHistory) st.win?.history?.back();
      else go?.();
      if (go) return;
      const b = st.opener;
      if (b && b.isConnected !== false && doc.contains?.(b) !== false) b.focus?.();
    });
  }
  if (dlg.open) return dlg;
  const st = { opener: opener ?? fig.querySelector(holo ? '.holo-open' : '.prof-open'), win, pushed: false, byHistory: false, holo: !!holo, hooks };
  if (win?.history?.pushState) {
    const { eafY, eafAt, ...rest } = win.history.state ?? {}; // 見ていた所は、元の項目にだけ持つ
    win.history.pushState({ ...rest, eafProf: cls }, '');
    st.pushed = true;
  }
  state.set(dlg, st);
  dlg.dataset.prof = cls;
  dlg.innerHTML = holo ? holoDialogHtml(p, nameOf(cls)) : profileDialogHtml(p, nameOf(cls));
  dlg.classList?.toggle('holo-dlg', !!holo);
  dlg.showModal();
  if (holo) {
    hooks.mount?.(dlg, cls, want);
  } else {
    // 狭い画面では図を画面より広く出すので、横に送れる箱の真ん中から見せる
    const big = dlg.querySelector('.prof-big');
    big.scrollLeft = (big.scrollWidth - big.clientWidth) / 2;
  }
  dlg.querySelector('.prof-x').focus();
  return dlg;
}

/**
 * 履歴が動いたとき（戻る＝popstate、# の変化＝hashchange）に開いている枠を閉じる。
 * 履歴は戻さない（もう動いている）。閉じたら true
 */
export function closeProfileByHistory(doc) {
  const dlg = doc.querySelector('dialog.prof-dlg');
  if (!dlg?.open) return false;
  const st = state.get(dlg);
  if (st) st.byHistory = true;
  dlg.close();
  return true;
}
