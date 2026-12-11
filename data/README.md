# data

公開するデータです。形と決まりはリポジトリの README.md にあります。

## 出典とライセンス

- このデータの多くは Wikipedia の記事を元に変更して作成しました（値を抜き出し、日本語に訳し、表の形に組み替え、複数の記事の値を並べています。記事の文章はそのまま載せていません）。
- Wikipedia を元にしたデータは [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) で公開します。
- 元にした記事は `sources.json` に記事名・URL・取得日を記録し、各値の `src` からたどれます。著作者は各記事の履歴で示されます。
- Wikipedia 以外の出典（報道など）の利用条件は `sources.json` の `license` か `note` に書いています。
- 装備の表（`equipment.json`）の数字の一部は Wikipedia 以外の資料（米議会の委員会・CSIS・FAS・米空軍大学 CASI・ジョンズ・ホプキンス大学 APL）から数値だけを引いています。CASI の資料は非商用の利用に限る条件があります（`sources.json` の `license`）。
