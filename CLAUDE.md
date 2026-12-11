# eastasia-forces の決まり

東アジアの軍の戦力を、値ごとに出典と確度を付けて公開する静的サイトのデータ。形と試験の説明は README.md にある。

## 作り

- 静的なサイト。JSON を置くだけにする。D1・Worker・サーバーは使わない。
- 公開は後で Cloudflare Pages への直接アップロード（まだ作っていない）。
- 依存は少なく。いまの依存は `ajv` だけ（試験用）。足すときは理由を PR に書く。
- 試験は手元と GitHub Actions で同じコマンド：`npm ci && npm test`。push の前に手元で通す。

## データ

- 公開するデータは `data/`、形の見本は `examples/`。見本の架空の値（出典 `EX-1` など）を `data/` に入れない。
- 出典・語彙以外の行には `id`・`country`・`service` を必ず付ける。ID は `<国>-<種類>-<名>`（`CN-cls-052D`、`CN-ship-133`、`CN-unit-...`、`CN-place-...`、`CN-evt-...`）。ID は一度公開したら変えない。
- 値は claim の配列で持つ。どの claim にも `src` と `conf` を付け、分かれば `asof` も付ける。出典どうしで値が割れたら、片方に寄せず両方の claim を並べる。
- 両方正しい値（遼寧の建造所の「起工・進水」と「改装」など）は `role` で分ける。一覧の項目で同じ 1 項目の割れは `item` をそろえる。`role` も `item` も無いまま値の違う claim を並べると「割れ」と読まれる。
- 「約・以上・最大」は `qualifier`、幅は `{min, max}`。数を丸めたり幅の真ん中を取ったりしない。
- 日付は分かる細かさまで（`YYYY`・`YYYY-MM`・`YYYY-MM-DD`）。推測で日を埋めない。期間は `from` を含み `to` を含まない。
- 改番・番号の再使用・所属替えは `from`・`to` で期間を分ける。同じ艦番号が時期で別の艦を指すことがある（例：054A 型の 539 は旧 053H2G の 539 を再使用）。`hull_numbers` は古い順に並べる。日が分からなければ埋めず、試験の注意のまま残してよい。日付が幅でしか分からなければ `{min, max}`、「以前・以後・頃」は `qualifier`（max・min・approx）。
- 個艦の ID：
  - 艦番号がある艦は `<国>-ship-<艦番号>`（例：`CN-ship-133`）。
  - 番号を再使用している（またはしそうな）艦は、番号の後にローマ字の艦名を小文字で付ける（例：`CN-ship-539-anqing`・`CN-ship-539-wuhu`）。すでに公開した ID は変えないので、後から再使用が分かったら新しい艦の側にだけ付ける。
  - 番号の無い艦（004 型 1 番艦、054B 型 2 次の未命名艦など）は `<国>-ship-<艦級>-<建造順>`（例：`CN-ship-004-1`）。後で番号が付いても ID は変えず、`hull_numbers` に足す。
- 艦級の ID は `<国>-cls-<型式>`。出典で同じ型式番号が 2 つの艦級に使われていれば、番号の後に NATO 名を小文字で付けて分け（例：`CN-cls-927-dakai`・`CN-cls-927-dongjian`）、両方の `note` に重なりを書く。
- 派生の艦級（052DL・094A・956EM・054AG など）は別の艦級の行にして、`variant_of` で元の艦級を指す。`variant_of` は常に派生でない元の艦級を指す（1 段だけ。派生の派生を作らない）。
- 艦級の `status` は艦級としての状態（`planned`・`building`・`trials`・`active`・`reserve`・`retired`・`transferred`。1 隻でも就役していれば `active`）。全艦が移った艦級は `transferred` で、移管先は個艦の `transferred_to` に持つ。出典が書いていなければ置かない。
- 軍種や国をまたぐ移管（056 型の海警への移管など）は、行の `country`・`service` を元のまま、`status: transferred` と `transferred_to` で持つ。移管先で別の行は作らない。
- 艦名は `name_ja` に漢字だけ、読みは `name_ja_kana` に分ける。建造所は文字でなく場所（`kind: shipyard`）を参照する。
- 自分たちの推定は `kind: analysis` の出典（例：記号 `EST-OPS`「運営の推定」）を作って `src` に付ける。
- 艦種は `data/vocab/ship-types.json` の共通の記号を使う。国ごとの呼び名は語彙の `local_names` に持つ。新しい艦種は語彙に足してから使う。
- 部隊は `parent` と `echelon` だけで表し、段数を固定しない。
- 出典は `data/sources.json` に種類（`kind`）・名前・URL・取得日を書く。Wikipedia は CC BY-SA 4.0（README の決まりに従う）。ほかの出典は利用条件を書く。
- スキーマや確かめを変えたら、`examples/` と `test/` も合わせて直す。直すたびに、崩れたデータを弾く試験を足す。

## 文章

- README・スキーマの説明・試験の名前・誤りの文・PR は日本語。
- 運営は匿名。身元や連絡先（名前・メール・アカウント・所属）をコード・文書・コミットに入れない。

## git と GitHub

- 作業はブランチで行い、PR を出す。main に直接 push しない。
- force push・rebase・履歴の書き換えをしない。取り込みは merge コミット。
- マージはリポジトリの所有者が行う。PR を出す側はマージしない。
- 鍵を読まない・出さない。
- `gh` は REST（`gh api`）だけを使う。GraphQL は使えない。
- Actions のログ本文は読めない。結果は check-run の状態と注釈を REST で読む。`scripts/check.mjs` は Actions の中で誤りを `::error` 注釈として出すので、データの誤りは注釈で分かる。
