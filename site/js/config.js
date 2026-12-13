// サイトの設定。サイト名はここだけで変える。
export const SITE_NAME = '東アジア戦力データベース';
// データの置き場（公開の出力では site/ と同じ階層の data/）
export const DATA_BASE = 'data/';
// 取り込めた写真の一覧（公開の出力の img-files.json。写真の差し替えがすぐ出るよう img/ の外に置く）
export const IMG_INDEX = 'img-files.json';
// 艦級の側面図の一覧（公開の出力の profiles.json。艦級の ID → 図の道筋・大きさ・出典。図の差し替えがすぐ出るよう profiles/ の外に置く）
export const PROFILE_INDEX = 'profiles.json';
// 上の帯から link するほかのサイト：[名前, URL]
export const SISTER_SITES = [
  ['NOTAM Watch', 'https://notam-watch.pages.dev/'],
  ['東アジア情勢観測', 'https://observatory-watch.pages.dev/'],
];
