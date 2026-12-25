// サイトの設定。サイト名はここだけで変える。
export const SITE_NAME = '東アジア戦力データベース';
// 公開の場所（共有のカードの絵と URL に使う。共有の頁は scripts/share-pages.mjs が作る）
export const SITE_URL = 'https://eastasia-forces.pages.dev';
// データの置き場（公開の出力では site/ と同じ階層の data/）
export const DATA_BASE = 'data/';
// 取り込めた写真の一覧（公開の出力の img-files.json。写真の差し替えがすぐ出るよう img/ の外に置く）
export const IMG_INDEX = 'img-files.json';
// 艦級の側面図の一覧（公開の出力の profiles.json。艦級の ID → 図の道筋・大きさ・出典。図の差し替えがすぐ出るよう profiles/ の外に置く）
export const PROFILE_INDEX = 'profiles.json';
// 艦級の立体の一覧（公開の出力の holo.json。艦級の ID → データの道筋・出典と、描く道具の道筋。holo/ の外に置く）
export const HOLO_INDEX = 'holo.json';
// 艦級の解説：国ごとのファイルの置き場（data/articles/<国>.json）と、解説が使う出典の一覧（公開の出力の articles.json。国 → 出典の記号）
export const ARTICLE_DIR = 'articles/';
export const ARTICLE_INDEX = 'articles.json';
// 上の帯から link するほかのサイト：[名前, URL]
export const SISTER_SITES = [
  ['NOTAM Watch', 'https://notam-watch.pages.dev/'],
  ['東アジア情勢観測', 'https://observatory-watch.pages.dev/'],
  ['北朝鮮の発射記録', 'https://dprk-bm-log.pages.dev/'],
];
