// 頁ごとの HTML。どれも (db, route) → { title, html } の純な関数（node の試験でも回せる）。
// 最初の画面と絞る画面は finder.js、長い頁は book.js。ここは検索・部隊・場所・読み方の頁。
import { esc, extLink, join } from './html.js';
import { SISTER_SITES } from './config.js';
import { hashOf, hrefOf } from './route.js';
import { firstValue, withSourceCountry } from './claims.js';
import { PLACE_KIND_JA } from './labels.js';
import { nameOf, unitDescendants, placeDescendants, unitPath, rowCountry } from './db.js';
import {
  link, sec, kv, claimsRow, head, rowNote, norm, count, searchBox, filterForm, fText, fRef,
  claimTexts, classText, shipText, eqText, matches, sortClasses, shipRows, classRows, eqRows,
} from './parts.js';
import { home, find, hullResults } from './finder.js';
import { book } from './book.js';

// 文字の検索（小さく残す）
function search(db, route) {
  const q = route.params.q ?? '';
  return { title: '検索', html: `${head('検索')}${filterForm('search', [searchBox(q, '055、南昌、HHQ-9、青島')])}<div id="results">${searchResults(db, route.params)}</div>` };
}
function searchResults(db, params) {
  const q = params.q ?? '';
  if (!norm(q).trim()) return '<p class="none">文字を入れてください</p>';
  const cls = db.classes.filter((c) => matches(classText(db, c), q));
  const ships = db.ships.filter((s) => matches(shipText(s), q));
  const eq = db.equipment.filter((e) => matches(eqText(e), q));
  const units = db.units.filter((u) => matches(norm([u.id, claimTexts(u.name_ja), claimTexts(u.name_local), claimTexts(u.name_en)].join(' ')), q));
  const places = db.places.filter((p) => matches(norm([p.id, claimTexts(p.name_ja), claimTexts(p.name_local)].join(' ')), q));
  const simple = (list) => `<div class="rows">${list.map((r) => `<a class="row" href="${hrefOf(r.id)}"><span class="c-name">${esc(nameOf(db, r.id))}</span></a>`).join('')}</div>`;
  return join([
    count(cls.length + ships.length + eq.length + units.length + places.length),
    sec(`艦級 ${cls.length}`, cls.length ? classRows(db, sortClasses(db, cls)) : ''),
    sec(`個艦 ${ships.length}`, ships.length ? shipRows(db, ships) : ''),
    sec(`装備 ${eq.length}`, eq.length ? eqRows(db, eq) : ''),
    sec(`部隊 ${units.length}`, units.length ? simple(units) : ''),
    sec(`場所 ${places.length}`, places.length ? simple(places) : ''),
  ]);
}

// 場所（出典の記号は場所の国の長い頁の巻末へ）
function place(db, route) {
  const pl = db.byId.get(route.id);
  if (!pl || !/-place-/.test(pl.id)) return notfound();
  return withSourceCountry(rowCountry(pl), () => placeHtml(db, pl));
}
function placeHtml(db, pl) {
  const ids = placeDescendants(db, pl.id);
  const ships = [...new Map([...ids].flatMap((id) => db.shipsByPort.get(id) ?? []).map((s) => [s.id, s])).values()];
  const units = [...new Map([...ids].flatMap((id) => db.unitsByPlace.get(id) ?? []).map((u) => [u.id, u])).values()];
  const built = db.classesByBuilder.get(pl.id) ?? [];
  const kids = db.placeChildren.get(pl.id) ?? [];
  const html = join([
    head(esc(nameOf(db, pl.id)), esc(PLACE_KIND_JA[firstValue(pl.kind)] ?? ''), '場所'),
    sec('概要', kv([
      claimsRow('種類', pl.kind, { fmt: (v) => esc(PLACE_KIND_JA[v] ?? v) }),
      claimsRow('名前', pl.name_ja, { fmt: fText }),
      claimsRow('現地名', pl.name_local, { fmt: fText }),
      claimsRow('含む区域', pl.part_of, { fmt: fRef(db) }),
      ['中の場所', kids.map((k) => link(db, k.id)).join('・')],
    ]) + rowNote(pl.note)),
    sec(`部隊 ${units.length}`, units.length ? `<div class="rows">${units.map((u) => `<a class="row" href="${hrefOf(u.id)}"><span class="c-name">${esc(nameOf(db, u.id))}</span><span class="c-sub">${esc(firstValue(u.echelon) ?? '')}</span></a>`).join('')}</div>` : ''),
    sec(`母港の個艦 ${ships.length}`, ships.length ? shipRows(db, ships) : ''),
    sec(`建造した艦級 ${built.length}`, built.length ? classRows(db, sortClasses(db, built)) : ''),
  ]);
  return { title: nameOf(db, pl.id), html };
}

// 部隊（出典の記号は部隊の国の長い頁の巻末へ）
function unit(db, route) {
  const u = db.byId.get(route.id);
  if (!u || !/-unit-/.test(u.id)) return notfound();
  return withSourceCountry(rowCountry(u), () => unitHtml(db, u));
}
function unitHtml(db, u) {
  const ids = unitDescendants(db, u.id);
  const ships = [...new Map([...ids].flatMap((id) => db.shipsByUnit.get(id) ?? []).map((s) => [s.id, s])).values()];
  const kids = db.unitChildren.get(u.id) ?? [];
  const path = unitPath(db, u.id).map((x) => link(db, x.id)).join(' <span class="sep">›</span> ');
  const html = join([
    head(esc(nameOf(db, u.id)), path, esc(firstValue(u.echelon) ?? '部隊')),
    sec('概要', kv([
      claimsRow('名前', u.name_ja, { fmt: fText, qualOn: 'from' }),
      claimsRow('現地名', u.name_local, { fmt: fText, qualOn: 'from' }),
      claimsRow('英語名', u.name_en, { fmt: fText, qualOn: 'from' }),
      claimsRow('階層', u.echelon, { fmt: fText }),
      claimsRow('上の部隊', u.parent, { fmt: fRef(db), qualOn: 'from' }),
      claimsRow('駐屯地', u.garrison, { fmt: fRef(db), qualOn: 'from' }),
      claimsRow('任務', u.mission, { fmt: fText, list: true }),
      ['下の部隊', kids.map((k) => link(db, k.id)).join('・')],
    ]) + rowNote(u.note)),
    sec(`個艦 ${ships.length}`, ships.length ? shipRows(db, ships, { showPort: true }) : ''),
  ]);
  return { title: nameOf(db, u.id), html };
}

// サイトについて
function about() {
  const html = join([
    head('このサイトについて'),
    sec('読み方', `<dl class="kv legend">
<dt>確度</dt><dd><span class="cf cf-high">高</span> 公式・メーカー・輸出元の数字 <span class="cf cf-medium">中</span> 信頼できる二次資料（Wikipedia を含む） <span class="cf cf-low">低</span> 推定・出どころの分からない数字・「主張」「要出典」と書かれた数字・Wikipedia の中で割れる数字</dd>
<dt>出典</dt><dd><a class="src" href="${hashOf('book', 'part-src')}">WE-055</a> のような記号。指すと記事名、押すと巻末の出典（記事名・URL・取得日・利用条件）</dd>
<dt>記号</dt><dd><button type="button" class="tcode" aria-expanded="false">DDG<span class="tip" role="tooltip">ミサイル駆逐艦</span></button> 艦種の記号は押すと日本語の訳。もう一度押すか外を押すと消える</dd>
<dt>#</dt><dd><span class="anchor">#</span> その節・行への link。押すと URL がその場所になる</dd>
<dt>時点</dt><dd><span class="asof">2026-12-10</span> その情報の時点</dd>
<dt>割れ</dt><dd><span class="split-badge">割れ</span> 出典どうしで値が違う。片方に寄せず両方を並べる</dd>
<dt>役目</dt><dd><span class="chip">甲板</span> 同じ項目で両方正しい値（全長と甲板長、改装前と改装後など）</dd>
<dt>札</dt><dd><span class="chip chip-ns">陸上型</span><span class="chip chip-ns">輸出型</span><span class="chip chip-ns">空中発射型</span> 艦載型の数字の公表が無く、その型の数字を載せたもの</dd>
<dt>選択</dt><dd><span class="chip chip-choice">積み方</span> 並んだ積み方のいずれか 1 つ</dd>
<dt>約・以上・以下</dt><dd>出典の書き方のまま。数を丸めず、幅の真ん中も取らない</dd>
<dt>幅</dt><dd>12,000〜13,000 t のように両端を出す</dd>
<dt>期間</dt><dd>「A から B まで」。A を含み B を含まない</dd>
<dt>日付</dt><dd>分かる細かさまで（年・年月・年月日）。頃・以前・以後は出典の書き方</dd>
<dt>前提</dt><dd>射程・探知距離の目標（種類・RCS）。書かれていなければ「前提なし」</dd>
<dt>注</dt><dd>押すと補足が開く</dd>
</dl>`),
    sec('利用条件', `<p>データの多くは Wikipedia の記事を元に変更して作成しました（値を抜き出し、日本語に訳し、表の形に組み替え、複数の記事の値を並べています）。Wikipedia を元にしたデータは ${extLink('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0')} で公開します。元の記事は各値の出典の記号からたどれます。著作者は各記事の履歴で示されます。</p>
<p>Wikipedia 以外の出典の利用条件は、巻末の出典に書いています。運営の推定・まとめは出典の種類を「推定・まとめ」にしています。</p>
<p>データの JSON：<a href="data/classes.json">classes</a>・<a href="data/ships.json">ships</a>・<a href="data/equipment.json">equipment</a>・<a href="data/units.json">units</a>・<a href="data/places.json">places</a>・<a href="data/sources.json">sources</a>・<a href="data/media.json">media</a></p>`),
    sec('写真', `<p>写真は参考です。Wikimedia Commons の写真を縮小して、このサイトから出しています。データの利用条件でなく、写真ごとの利用条件で使えます。</p>
<ul class="plain">
<li>写真の下に作者の表示（credit）、利用条件（条文への link）、元の頁への link を出します</li>
<li>CC の 3.0 以前の写真は題（ファイル名）も出します</li>
<li>縮小のほかは加工せず、切り抜きません。透かしは消しません</li>
<li>写真を押すと Commons の写真の頁が開きます。読み込めない写真は、画像の代わりにその旨を出します（作者の表示と元の頁への link は残します）</li>
<li>「写っている物」を開くと、確度・根拠・目視の有無が見られます</li>
</ul>`),
    sec('外部への通信', `<p>写真は公開のときに取り込んで、このサイトから出します。閲覧のときに Wikimedia などの外部には接続しません。外部のスクリプト・フォント・計測も使いません。外部への接続は、利用条件・元の頁・出典・関連サイトの link を押したときだけです。</p>`),
    sec('関連サイト', `<ul class="plain">${SISTER_SITES.map((x) => `<li>${extLink(x.url, x.name)}：${esc(x.desc)}</li>`).join('')}</ul>`),
  ]);
  return { title: 'このサイトについて', html };
}

export function notfound() {
  return { title: '見つかりません', html: `${head('見つかりません')}<p><a href="${hashOf('home')}">最初の頁へ</a></p>`, notfound: true };
}

/** 頁の名 → 描く関数 */
export const VIEWS = {
  home, find, book, search, place, unit, about,
  notfound: () => notfound(),
};
/** 絞り込みの結果だけを描く関数 */
export const RESULTS = { search: searchResults, find: (db, p) => (p.by === 'hull' ? hullResults(db, p) : '') };

/** route → { title, html } */
export function render(db, route) {
  const v = VIEWS[route.page] ?? VIEWS.notfound;
  return v(db, route);
}
