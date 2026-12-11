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
- 日付は分かる細かさまで（`YYYY`・`YYYY-MM`・`YYYY-MM-DD`）。推測で日を埋めない。
- 改番・番号の再使用・所属替えは `from`・`to` で期間を分ける。同じ艦番号が時期で別の艦を指すことがある（例：054A 型の 539 は旧 053H2G の 539 を再使用）。個艦の ID は艦番号が重なるなら名前などで分ける。
- 艦種は `data/vocab/ship-types.json` の共通の記号を使う。国ごとの呼び名は語彙の `local_names` に持つ。新しい艦種は語彙に足してから使う。
- 部隊は `parent` と `echelon` だけで表し、段数を固定しない。
- 出典は `data/sources.json` に名前・URL・取得日を書く。Wikipedia は CC BY-SA 4.0。ほかの出典は利用条件を書く。
- スキーマを変えたら、`examples/` と `test/` も合わせて直し、崩れたデータを弾く試験を足す。

## 文章

- README・スキーマの説明・試験の名前・誤りの文・PR は日本語。
- 運営は匿名。身元や連絡先（名前・メール・アカウント・所属）をコード・文書・コミットに入れない。

## git と GitHub

- 作業はブランチで行い、PR を出す。main に直接 push しない。
- force push・rebase・履歴の書き換えをしない。取り込みは merge コミット。
- マージは司令部が行う。作業する側はマージしない。
- 鍵を読まない・出さない。
- `gh` は REST（`gh api`）だけを使う。GraphQL は使えない。
- Actions のログ本文は読めない。結果は check-run の状態と注釈を REST で読む。`scripts/check.mjs` は Actions の中で誤りを `::error` 注釈として出すので、データの誤りは注釈で分かる。
