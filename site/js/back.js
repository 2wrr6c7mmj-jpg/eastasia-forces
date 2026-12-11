// 戻るボタンの動き。このサイトの中で進んだ数（深さ）を履歴の state（eafDepth）に持つ。
// - 深さが 1 以上なら、ブラウザの履歴を 1 つ戻る（history.back()）
// - 深さが 0（直接開いた頁、または 1 つ上へ移った頁）なら、1 つ上の頁へ location.replace で移り、深さは 0 のまま。
//   履歴に積まないので、もう一度押せばさらに上（最初の頁）へ行ける
import { parseHash, backAction } from './route.js';

/**
 * win は window と同じ形（history・location）。試験で差し替える。
 * countryOf は今の国（1 つ上の一覧に付ける）を返す関数
 */
export function createBackNav(win, countryOf = () => '') {
  const { history, location } = win;
  const depthNow = () => history.state?.eafDepth;
  const setDepth = (d) => history.replaceState({ ...(history.state ?? {}), eafDepth: d }, '');
  let lastDepth = 0;
  let pending = null; // location.replace の後に付ける深さ

  return {
    /** 起動のとき。直接開いた頁は深さ 0 */
    boot() {
      if (!Number.isInteger(depthNow())) setDepth(0);
      lastDepth = depthNow();
    },
    /** # が変わったとき（hashchange）。新しく積まれた頁は前の深さ + 1、上へ移った頁は前の深さのまま */
    onHashChange() {
      if (pending !== null) {
        setDepth(pending);
        pending = null;
      } else if (!Number.isInteger(depthNow())) {
        setDepth(lastDepth + 1);
      }
      lastDepth = depthNow();
    },
    /** 戻るボタンを押したとき。既定の動き（href へ進む）を止めたら true */
    onClick() {
      const act = backAction(depthNow(), parseHash(location.hash), countryOf());
      if (!act) return false;
      if (act.kind === 'history') {
        history.back();
        return true;
      }
      pending = depthNow() ?? 0;
      location.replace(act.href);
      return true;
    },
    depth: () => depthNow(),
  };
}
