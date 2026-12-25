// 頁ごとの HTML。どれも (db, route) → { title, html } の純な関数（node の試験でも回せる）。
// 最初の画面と絞る画面は finder.js、長い頁は book.js。ここは検索・部隊・場所・使い方の頁。
import { esc, extLink, join } from './html.js';
import { hashOf, hrefOf } from './route.js';
import { firstValue, currentValues, withSourceCountry } from './claims.js';
import { PLACE_KIND_JA, COUNTRIES } from './labels.js';
import { nameOf, unitDescendants, placeDescendants, unitPath, rowCountry } from './db.js';
import {
  link, sec, kv, claimsRow, head, rowNote, count, searchBox, filterForm, fText, fRef,
  sortClasses, shipRows, classRows,
} from './parts.js';
import { home, find, hullResults, eqResults, homeHits } from './finder.js';
import { searchAll, searchSections } from './search.js';
import { book, srcSummaryHtml } from './book.js';
import { aircraftView } from './aircraft.js';
import { shareButton } from './share.js';
import { fleetView, sizeView, SIZE_MAX } from './fleet.js';

// 文字の検索（小さく残す）
function search(db, route) {
  const q = route.params.q ?? '';
  return { title: '検索', html: `${head('検索')}${filterForm('search', [searchBox(q, '055、南昌、HHQ-9、青島')])}<div id="results">${searchResults(db, route.params)}</div>` };
}
function searchResults(db, params) {
  const r = searchAll(db, params.q);
  if (!r) return '<p class="none">文字を入れてください</p>';
  return count(r.total) + searchSections(db, r);
}

// 場所（出典の記号は場所の国の長い頁の巻末へ）
function place(db, route) {
  const pl = db.byId.get(route.id);
  if (!pl || !/-place-/.test(pl.id)) return notfound();
  return withSourceCountry(rowCountry(pl), () => placeHtml(db, pl));
}
function placeHtml(db, pl) {
  const ids = placeDescendants(db, pl.id);
  // 前の母港（役目つき・期間の終わった値）しか無い艦は出さない
  const ships = [...new Map([...ids].flatMap((id) => db.shipsByPort.get(id) ?? []).map((s) => [s.id, s])).values()].filter((s) => currentValues(s.homeport).some((v) => ids.has(v)));
  const units = [...new Map([...ids].flatMap((id) => db.unitsByPlace.get(id) ?? []).map((u) => [u.id, u])).values()];
  const built = db.classesByBuilder.get(pl.id) ?? [];
  const kids = db.placeChildren.get(pl.id) ?? [];
  const html = join([
    head(esc(nameOf(db, pl.id)), esc(PLACE_KIND_JA[firstValue(pl.kind)] ?? ''), '場所'),
    `<p class="share-row">${shareButton(nameOf(db, pl.id), pl.id)}</p>`,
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
    srcSummaryHtml(db, [pl], rowCountry(pl), 'この頁の出典'),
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
    `<p class="share-row">${shareButton(nameOf(db, u.id), u.id)}</p>`,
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
    srcSummaryHtml(db, [u], rowCountry(u), 'この頁の出典'),
  ]);
  return { title: nameOf(db, u.id), html };
}

// 使い方（画面の読み方と利用条件）
function guide() {
  const html = join([
    head('使い方'),
    sec('国を選ぶ', `<p>最初の画面の上に ${COUNTRIES.length} か国（${esc(COUNTRIES.map((c) => c.name).join('・'))}）が並び、横の数はその国の隻数です。押した国の分が、探し方と長い頁に出ます。</p>`),
    sec('探す', `<ul class="plain">
<li>艦種記号：記号 → 艦級。記号は戦闘艦艇と補助艦艇に分けて並びます</li>
<li>艦級：艦種ごとの艦級。押すとその艦級の節へ移ります</li>
<li>装備：種類 → 装備 → 載せている艦級。ほかの国で載せている艦級も並びます。書き方の違う同じ装備は 1 つにまとめ、艦級ごとに出典の書き方を添えます。装備の行を押すと、別名・性能・載せている艦級の節へ移ります。「性能あり」は、射程・重さ・帯域などの値がある装備です。値の無い装備は、名前と役目だけです</li>
<li>艦番号：番号を打つか、桁の札を 1 桁ずつ押す</li>
<li>基地：基地 → 母港の個艦（中国は戦区 → 基地）</li>
<li>部隊：海軍から下の部隊へたどる（中国は、先に海軍・海警・海上民兵・公船のどれかを選ぶ）</li>
<li>航空機：種類ごとの機種。押すとその機種の節へ移ります。国ごとに 1 本の頁で、作りと操作は艦級の頁と同じです。艦級の搭載機の名前からも飛べます</li>
</ul>
<p>選んだ条件は上に並び、押すとその条件を外します。艦級か個艦を押すと、長い頁のその場所へ移ります。最初の画面の一番上か右上の虫眼鏡で、艦名・艦番号・装備の名前を文字で探せます。最初の画面では、打つたびに候補が出ます。</p>`),
    sec('戻る', `<p>「戻る」は、スマホでは画面の下の帯の左、PC では左上にあります。1 つ前の画面の、見ていた所へ戻ります。艦級の見出しの上の道筋（国・艦種）を押すと、その一覧へ移ります。ブラウザの戻るも同じ動きです。</p>`),
    sec('長い頁', `<p>国ごとに 1 本の頁で、艦種の順に艦級の節が並び、各節の終わりに個艦の行があります。巻末は装備編と出典です。最初の画面の「はじめから通して読む」から開きます。</p>
<ul class="plain">
<li>画面の下の帯に、いま読んでいる艦級の名前が出ます。押すと目次が開き、艦級・装備・艦名・艦番号で絞って飛べます。横の矢印は前と次の艦級です</li>
<li>艦級の節の頭に、排水量・全長・速力などの要点と、解説・諸元・武装・個艦へ飛ぶ札があります。要点は代表の値で、出典で割れる値には「割れ」が付きます。全部の値は諸元と武装にあります</li>
<li>概要・諸元・武装・個艦などの節は、初めは畳んであります。見出しの行を押すと開きます。装備と航空機も同じ形です</li>
<li>個艦の行を押すと開き、艦級・艦番号・艦名と読み・所属・母港・兵装と装備・状態が出ます。兵装と装備は艦級の節と同じ値です</li>
<li><button type="button" class="tcode" aria-expanded="false">DDG<span class="tip" role="tooltip">ミサイル駆逐艦</span></button> 艦種の記号は押すと日本語の訳が出ます</li>
<li>見出しと個艦の行の右の印は「共有」です。X・LINE・Facebook などへその項のリンクを送るか、リンクをコピーできます。艦級・個艦・航空機のリンクには立体の絵のカードが出ます。部隊・基地・編隊・大きさ比べの頁にもあります</li>
<li><span class="anchor">#</span> その部・行への link です</li>
</ul>`),
    sec('解説', `<ul class="plain">
<li>艦級と装備の写真の下に「解説」を出しています（無い項目には出ません）。初めは概要だけで、「続きを読む」を押すと、名前の由来・開発の経緯・設計・武装・配備・運用などの節が開きます</li>
<li>解説は、Wikipedia の記事や防衛省・統合幕僚監部の発表などを元に運営が書いた文章です。記事の文をそのまま写してはいません。${extLink('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0')} で公開します</li>
<li>解説の数字（排水量・隻数・日付など）は、このデータベースの値に合わせています。資料どうしで値が割れる所は、片方に寄せず「割れる」と書いています</li>
<li>節の小見出しの横の印は、その節の要の事実の確度です。解説が使った出典は、艦級の節の終わりの「この節の出典」に、表の値の出典と一緒に並びます</li>
</ul>`),
    sec('値の印', `<dl class="kv legend">
<dt>確度</dt><dd><span class="cf cf-high">高</span> 公式・メーカー・輸出元の数字 <span class="cf cf-medium">中</span> 信頼できる二次資料（Wikipedia を含む） <span class="cf cf-low">低</span> 推定・出どころの分からない数字・「主張」「要出典」と書かれた数字・Wikipedia の中で割れる数字</dd>
<dt>出典</dt><dd><a class="src" href="${hashOf('book', 'part-src')}">WE-055</a> のような記号。指すと記事名、押すと巻末の出典（記事名・URL・取得日・利用条件）。値ごとの記号と時点は初めは隠してあり、上の帯の表示の設定で出せます。節・頁の終わりの「この節の出典」「この頁の出典」と、巻末の「出典」は押すと開きます</dd>
<dt>時点</dt><dd><span class="asof">2026-12-10</span> その値の時点</dd>
<dt>注・補足</dt><dd><span class="note-mark">注</span> は値ごと、<span class="note-mark">補足</span> は艦級・個艦ごとの書き添え。押すと開きます</dd>
<dt>割れ</dt><dd><span class="split-badge">割れ</span> 出典どうしで値が違うとき。両方の値を並べます</dd>
<dt>役目</dt><dd><span class="chip">初期の艦</span> 同じ項目で両方正しい値（全長と甲板長、改装の前と後など）</dd>
<dt>札</dt><dd><span class="chip chip-ns">陸上型</span><span class="chip chip-ns">輸出型</span><span class="chip chip-ns">空中発射型</span> 艦載型の数字の公表が無く、その型の数字を載せた値</dd>
<dt>期間</dt><dd>「A から B まで」。A の日を含み、B の日を含みません</dd>
<dt>前提</dt><dd>射程・探知距離の目標（種類・RCS）。書かれていない値は「前提なし」</dd>
</dl>`),
    sec('写真', `<ul class="plain">
<li>写真の下の「写真の出典」の行に、作者と利用条件の名前を出しています。押すと開き、作者の表示（credit）、利用条件の名前（条文への link）、元の頁への link が出ます。CC の 3.0 以前の写真は題（ファイル名）も出します</li>
<li>写真は写真ごとの利用条件で使えます。縮小のほかは加工せず、切り抜きません</li>
<li>写真を押すと Wikimedia Commons の写真の頁が開きます</li>
<li>「写真の出典」の行の右の印は、写っている物の確度です。開くと「写っている物」の根拠・目で確かめたかが出ます</li>
</ul>`),
    sec('立体と側面図', `<ul class="plain">
<li>艦級の写真の上に、艦級の立体を出しています。横になぞる（PC はドラッグか左右の矢印キー）と回り、縦になぞると頁が送られます。PC ではドラッグで上下にも回ります。「全画面」か絵を押すと画面いっぱいに開きます。1 本指で回し、2 本指で拡大・縮小と移動ができます（PC はドラッグで回す、ホイールで拡大、右ドラッグで移動。矢印キーと ＋・− でも動きます）。水面の下へ回ると船底が見えます。「元に戻す」で始めの向きに戻り、「閉じる」かブラウザの「戻る」で頁に戻ります</li>
<li>画面いっぱいに開いた立体では、主砲・ミサイル発射機・レーダーなどを押すと、その装備が光り、名前と性能が出ます。下に並ぶ装備の名前を押すと、その場所が光って視点が寄ります。艦級の「武装」「搭載機器」の行の「立体で見る」からも開けます。もう一度押すか × で元に戻ります</li>
<li>空母・強襲揚陸艦やヘリコプター甲板のある艦の立体は、画面いっぱいに開くと甲板に艦載機が並びます。機体か機種の名前を押すと、その機種が光り、搭載の数と諸元が出ます。「艦載機」を押すと甲板が空になります。並び方と数は演出で、J-15T のように立体の無い型は、もとの型の形で代えています。データに機種の書かれていない艦では、選んだ機種と理由を札に書いています</li>
<li>立体は側面図と全長・全幅・喫水から起こした推定で、幅・断面・上部構造の奥行きは概略です。色は国で分けています（中国・ロシア・北朝鮮は赤、日本・米国・韓国は青、台湾は緑）。大きさは「大きさ比べ」で、ほかの艦や航空機と並べて見られます。動きを減らす設定の端末では、立ち上げの動きと自動の回転を出しません</li>
<li>立体のデータの無い艦級と、立体を描けない端末では、艦を真横から見た外形の図（側面図）を出します。押すと大きく開き、狭い画面では図を横に送って見られます</li>
<li>図は Shipbucket の線図、写真、米海軍情報局（ONI）の識別ガイドのシルエットから外形を描いたものです。立体の下の「出典」、図の下の「図の出典」を押すと、元の図・写真の作者と利用条件、元の頁への link が出ます</li>
<li>立体と図は元の図・写真の利用条件で使えます。Shipbucket の図から描いた図とその立体は CC BY-NC 4.0（非営利に限る）、CC BY-SA の写真から描いた図は同じ CC BY-SA です</li>
</ul>`),
    sec('足どりと編隊', `<ul class="plain">
<li>中国とロシアの個艦の行を開くと、「足どり」に、統合幕僚監部の発表にある海峡などの通過が新しい順に出ます。通過の無い艦には出ません。日付を押すと発表の PDF が開きます。「12/18〜19」は、その期間に通過したことを示します（日をまたいだ通過も含みます）</li>
<li>通過は、発表の艦番号・艦級の名・日付の 3 つがデータベースの艦と合い、1 隻に決まるときだけ、その艦に結びつけています。一緒に通過した艦のうち決まらない艦と、番号の書かれていない艦は、発表の艦級の名で出します。海峡の名が発表の本文に無い通過は載せません。発表の無い間の動きは分かりません</li>
<li>「並べる」か最初の画面の「編隊」で、同じ発表で一緒に通過した艦を立体で並べて見られます。艦を押すと近づき、その艦の足どりが出ます。並びと間隔は演出です（発表に隊形は書かれていません）</li>
<li>「大きさ比べ」は、艦級と航空機を同じ縮尺で ${SIZE_MAX} つまで並べます。並べる物は、国 → 種類 → 名前の順に押して足します。もう一度押すと外れます。艦級と機種の節の「大きさ比べ」の札か、最初の画面から開きます</li>
<li>通過のデータは ${extLink('https://observatory-watch.pages.dev/', '東アジア情勢観測')} と同じものです。足どりか編隊を開いたときに読むので、新しい発表はそのつど加わります</li>
</ul>`),
    sec('利用条件', `<p>データの多くは Wikipedia の記事を元に変更して作成しました（値を抜き出し、日本語に訳し、表の形に組み替え、複数の記事の値を並べています）。Wikipedia を元にしたデータは ${extLink('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0')} で公開します。元の記事は各値の出典の記号からたどれ、著作者は各記事の履歴で示されます。</p>
<p>Wikipedia 以外の出典の利用条件は、巻末の出典に書いています。運営の推定・まとめは、出典の種類を「推定・まとめ」にしています。</p>`),
  ]);
  return { title: '使い方', html };
}

export function notfound() {
  return { title: '見つかりません', html: `${head('見つかりません')}<p><a href="${hashOf('home')}">最初の頁へ</a></p>`, notfound: true };
}

/** 頁の名 → 描く関数 */
export const VIEWS = {
  home, find, book, search, place, unit, guide,
  fleet: fleetView, size: sizeView,
  aircraft: (db, route) => aircraftView(db, route) ?? notfound(),
  notfound: () => notfound(),
};
/** 絞り込みの結果だけを描く関数 */
export const RESULTS = { search: searchResults, find: (db, p) => (p.by === 'hull' ? hullResults(db, p) : p.by === 'eq' ? eqResults(db, p) : ''), 'home-hits': homeHits };

/** route → { title, html } */
export function render(db, route) {
  const v = VIEWS[route.page] ?? VIEWS.notfound;
  return v(db, route);
}
