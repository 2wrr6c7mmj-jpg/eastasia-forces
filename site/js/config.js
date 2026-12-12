// サイトの設定。サイト名はここだけで変える。
export const SITE_NAME = '東アジア戦力データベース';
// 関連サイト（同じ運営の地図のサイト）。上の帯（site/index.html。試験で揃いを確かめる）・最初の画面の下・「このサイトについて」に出す
export const SISTER_SITES = [
  { name: '東アジア情勢観測', url: 'https://observatory-watch.pages.dev/', desc: '艦艇の動き・演習・衛星画像・報道の地図' },
  { name: 'NOTAM Watch', url: 'https://notam-watch.pages.dev/', desc: '航空 NOTAM・航行警告の地図' },
];
// データの置き場（公開の出力では site/ と同じ階層の data/）
export const DATA_BASE = 'data/';
// 取り込めた写真の一覧（公開の出力の img-files.json。写真の差し替えがすぐ出るよう img/ の外に置く）
export const IMG_INDEX = 'img-files.json';
