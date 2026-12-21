# data

公開するデータです。形と決まりはリポジトリの README.md にあります。

## 出典とライセンス

- このデータの多くは Wikipedia の記事を元に変更して作成しました（値を抜き出し、日本語に訳し、表の形に組み替え、複数の記事の値を並べています。記事の文章はそのまま載せていません）。
- Wikipedia を元にしたデータは [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) で公開します。
- 元にした記事は `sources.json` に記事名・URL・取得日を記録し、各値の `src` からたどれます。著作者は各記事の履歴で示されます。
- 艦級の解説（`articles/<国>.json`）は、Wikipedia の記事や公的な発表を元に運営が書いた文章です（記事の文をそのまま載せていません）。元にした記事は節ごとの `src` からたどれ、同じ CC BY-SA 4.0 で公開します。
- Wikipedia 以外の出典（報道など）の利用条件は `sources.json` の `license` か `note` に書いています。
- 装備の表（`equipment.json`）の数字の一部は Wikipedia 以外の資料（米議会の委員会・CSIS・FAS・米空軍大学 CASI・ジョンズ・ホプキンス大学 APL）から数値だけを引いています。CASI の資料は非商用の利用に限る条件があります（`sources.json` の `license`）。
- 参考写真（`media.json`）は画像を含まず、Wikimedia Commons などの画像を URL で参照します。画像は写真ごとの利用条件（`license`：パブリックドメイン・CC0・CC BY・CC BY-SA・公共データ利用規約 PDL1.0 など）で使えます。写真を出すときは、そばに `credit` と利用条件の名前（条文への link）を必ず出し、透かしは消しません（`modification`）。統合幕僚監部の写真の表示は「出典：防衛省統合幕僚監部ウェブサイト（元の PDF の URL）、PDL1.0（規約の URL）」の形です。
