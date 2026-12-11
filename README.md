# eastasia-forces

東アジアの軍の戦力を、日本語で、値ごとに出典と確度を付けて公開する静的サイトのデータです。最初は中国海軍を扱い、艦の種類・場所・部隊・時期から探せるようにします。陸軍・空軍とほかの国は後で足します。

いまは段階 1（枠組み）です。データの形（スキーマ）と、形と参照の整合を確かめる試験だけがあり、`data/` はまだ空です。

## 置き場

| 場所 | 中身 |
| --- | --- |
| `data/` | 公開するデータ。種類ごとに 1 ファイルの JSON 配列 |
| `data/vocab/ship-types.json` | 艦種の共通語彙（CV・DDG・SSN など。国をまたいで共通） |
| `examples/` | 形を示す見本。公開しない。架空の値を含む |
| `schema/` | JSON Schema（draft 2020-12） |
| `scripts/check.mjs` | 形と参照の整合を確かめるスクリプト |
| `test/` | 試験（`node:test`） |

データの種類とファイル：

| 種類 | ファイル | ID の形 |
| --- | --- | --- |
| 出典 | `sources.json` | 記号（例：`WE-052D`） |
| 艦級 | `classes.json` | `CN-cls-052D` |
| 個艦 | `ships.json` | `CN-ship-133` |
| 部隊 | `units.json` | `CN-unit-esf-dd3` |
| 場所（港・基地・造船所） | `places.json` | `CN-place-...` |
| 活動 | `events.json` | `CN-evt-...` |

## データの形

出典・語彙以外のどの行にも `id`・`country`（ISO 3166-1 の 2 文字）・`service`（`navy`・`army`・`air`・`coast_guard` など）があります。ID の頭は国の記号で、`country` と一致させます。

### claim

`id`・`country`・`service` 以外の値は、どれも「claim」の配列で持ちます。claim は値 1 つと、その出典・確度・時点です。

```json
"launched": [
  { "v": "2019-08-28", "src": ["WE-052D"], "conf": "low", "asof": "2026-12-10" },
  { "v": "2019-05-10", "src": ["WZ-052D"], "conf": "low", "asof": "2026-12-10", "note": "進水が出典で割れる" }
]
```

| 鍵 | 要否 | 意味 |
| --- | --- | --- |
| `v` | 必須 | 値。日付は `YYYY`・`YYYY-MM`・`YYYY-MM-DD` のどれでもよい |
| `src` | 必須 | 出典の記号（1 つ以上）。`sources.json` にあること |
| `conf` | 必須 | 確度。`high`・`medium`・`low` |
| `asof` | 任意 | その情報の時点。未来の日付は不可 |
| `from`・`to` | 任意 | その値が当てはまった期間（下の「期間」） |
| `item` | 任意 | 一覧の項目で、同じ 1 項目を指す claim に付ける共通の名 |
| `role` | 任意 | 同じ項目の中で、両方正しい値を分ける役目（例：建造所の「起工・進水」と「改装」、全長の「甲板」と「全長」、隻数の「就役」と「建造中」） |
| `qualifier` | 任意 | `approx`＝約、`min`＝以上、`max`＝最大・以下 |
| `note` | 任意 | 補足 |

### claim が 2 つ以上あるとき

claim は「1 つの値のまとまり」に分けて読みます（`scripts/check.mjs` の `claimGroups`）。

- `role` か期間（`from`・`to`）が違う claim は別のまとまりで、両方正しい値です
- 一覧の項目では、`item` が同じ claim が 1 つのまとまりです。`item` が無い claim は、それだけで 1 項目です
- 同じまとまりの中で `v` が違えば、出典どうしで値が割れています。片方に寄せず両方を並べます

項目の種類：

- 一覧の項目（1 claim が 1 項目）：艦級の `armament`・`sensors.*`・`aircraft`・`aviation_facilities`・`boats`・`capacity`・`builders`・`specs.range`、部隊の `mission`。`item` はここでだけ使えます
- 履歴の項目（`from`・`to` で期間ごとの値）：艦番号・艦名・状態・所属・母港・上の部隊・駐屯地
- ほかは 1 つの値の項目（諸元・起工日・進水日・就役日・個艦の建造所など）

例：遼寧の建造所は `role` で「起工・進水」（ニコラエフ）と「改装」（大連）に分けるので、割れではありません。包頭の建造所（江南／大連）は `role` が無いので割れです。002 型の搭載機の「殲-15 ×24」と「殲-15 ×36」は `item: "殲-15"` が同じなので割れで、「直-18J ×4」は別の項目です。

### 数の値

数の値は、数そのものか、幅のある値 `{ "min": 60000, "max": 70000 }` です。「約」「以上」「最大」は `qualifier` で表します。航続は `{ "nmi": 3850, "at_kn": { "min": 29, "max": 32 } }` の形で、速力ごとに 1 項目です。出力は `{ "value": 94000, "unit": "hp" }` のように出典の単位のまま持ちます。

諸元の項目：`displacement_light_t`（軽荷）・`displacement_standard_t`（基準）・`displacement_normal_t`（常備）・`displacement_full_t`（満載）・`displacement_surfaced_t`（水上）・`displacement_submerged_t`（水中）・`length_m`・`beam_m`・`draft_m`・`propulsion`・`power`・`speed_kn`・`speed_surfaced_kn`・`speed_submerged_kn`・`range`・`test_depth_m`（潜航深度）・`crew`（艦）・`crew_air`（航空）・`crew_staff`（司令部）・`troops`（兵員・陸戦隊）。

### 期間

`from` はその時を含み、`to` は含みません。`to` は「当てはまらなくなった時」で、次の値の `from` と同じ日を書けます。年だけ・年月だけの日付は、その期間のはじめ（`2021` → 2021-01-01）として比べます。`from` と `to` が同じなら、その時に入れ替わったものとして通します。

### 名前

艦名は `name_local`（自国の表記）・`name_latin`（ローマ字）・`name_ja`（日本語の漢字表記）・`name_ja_kana`（読み）に分けます。読みを自分たちで当てたときは、出典を `analysis` の出典にします。

### 参照

- 個艦 → 艦級（`class`）・部隊（`unit`）・場所（`homeport`・`builder`）
- 艦級 → 元の艦級（`variant_of`。052DL → 052D、094A → 094 など）・場所（`builders`）
- 部隊 → 上の部隊（`parent`）・場所（`garrison`）
- 建造所は場所（`kind: shipyard`）を指します

部隊は「上の部隊（`parent`）」と「階層名（`echelon`）」だけで表し、段数を固定しません。活動は 1 行が 1 つの出来事で、出典と確度を行に付けます。

### 移管

軍種や国をまたいで移った艦（056 型の海警への移管、053H3 型のモザンビークへの移管など）は、行の `country`・`service` を元のまま（海軍）にします。移ったことは `status` の `transferred`（`from` に移管の日）で持ち、移管先は `transferred_to` の claim（`{ "country": "CN", "service": "coast_guard", "hull_number": "6108", "name": "平山" }`）で持ちます。`status` に `transferred` があれば `transferred_to` も要ります。

### 出典

`sources.json` の行は `kind` を持ちます。`web`（公開の web 頁。`url` が必須）・`print`（紙・PDF などの刊行物）・`analysis`（自分たちの推定。例：「2部推定」。`url` は任意）のどれかです。

## 試験

Node.js 22 以上で、手元と GitHub Actions は同じコマンドです。

```sh
npm ci
npm test
```

`npm test` は `scripts/check.mjs`（`data/` と `examples/` の形と参照の整合）と `test/` の試験を回します。確かめること：

- 形がスキーマに合う（文字列・艦番号の前後の空白も弾く）
- ID・出典の記号が重ならない。ID の国と `country` が合う
- 出典の記号・参照の先（艦級・部隊・場所・艦）・艦種の記号がある。参照の種類が合う
- 日付が暦としてありうる（出典の取得日も）。`asof` と取得日が未来でない。`from` が `to` より後でない
- 個艦の起工 ≦ 進水 ≦ 就役 ≦ 退役（どの組み合わせでも逆なとき、または同じ出典の中で逆なとき）
- 幅のある値の `min` ≦ `max`
- `item` を一覧の項目だけで使っている
- 部隊の上下関係・艦級の派生の関係が輪にならない
- `status` の `transferred` と `transferred_to` がそろう
- 同じ国で同じ艦番号を別の艦が同じ時期に使っていない
- `data/` に見本の出典（`EX-`）・見本の URL（example.com など）・`example` を含む ID が無い

艦番号の重なりの確かめ方：

- 番号の `from`・`to` があれば、それを使います
- 無ければ、艦の進水・就役・状態の `from` を始まりに使います。終わりには、退役の日か、状態の `retired`・`transferred` の `from` を使います
- 退役や移管の印が無い艦は、いまも使っているとみなします
- 退役・移管したのに日が分からないなど、端が分からないまま重なりうるときは、誤りにせず注意にします。推測で日付を埋めなくて構いません

どこからも使われていない出典と、造船所でない場所を指す建造所も注意にします。

## データの出典とライセンス

データの多くは Wikipedia を元にします。Wikipedia の文章は [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.ja) で公開されています。Wikipedia を元にしたデータは、次の決まりで CC BY-SA 4.0 として公開します。

- **出典の表示**：元にした記事は `sources.json` に記事名・URL・取得日を記録し、各値の `src` からたどれるようにします。画面では値ごとに記事名と記事への link を出します。著作者は記事の履歴（記事の URL から開ける）で示します
- **ライセンスへの link**：データを出す画面と、データのファイルを配る場所に、CC BY-SA 4.0 の本文（https://creativecommons.org/licenses/by-sa/4.0/ ）への link を置きます
- **変更したことの表示**：記事の文章をそのままは載せません。値を抜き出し、日本語に訳し、表の形に組み替え、複数の記事の値を並べています。このことを、画面とデータの置き場に「Wikipedia の記事を元に変更して作成」と明記します
- **同じライセンス**：Wikipedia を元にしたデータは CC BY-SA 4.0 で公開します
- Wikipedia 以外の出典を使うときは、その出典の利用条件を `sources.json` の `license` か `note` に書きます。自分たちの推定（`kind: analysis`）は、推定であることが分かるように出します

コード（スキーマ・スクリプト・試験）のライセンスはまだ決めていません。
