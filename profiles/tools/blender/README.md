# Blender で艦級の立体を作る（試作の道具）

艦級の立体を Blender で作り、glTF（`.glb`）で書き出して画面に出す。今のやり方（`profiles/holo/ships.json` と `plan/`・`fit/` から `site/js/holo-geom.js` が組む）と並べて、品質と使用量を比べるための土台。`.glb` のある艦級だけが `.glb` を使い、無い艦級・読み込みに失敗した艦級は今の組み立てのまま（決まりは `profiles/README.md` の「艦級の立体を .glb で持つ」）。

Blender 本体も `bpy` もリポジトリの依存には入れない（`package.json` は `three` と `ajv` のまま）。作業場で入れる：

```
pip install --break-system-packages bpy     # Python 3.13 用の 5.3 系
python3 profiles/tools/blender/export_glb.py --demo --out /tmp/demo.glb                                  # 動作確認（箱の艦）
python3 profiles/tools/blender/export_glb.py --blend 作業.blend --out profiles/glb/<艦級>.glb            # 書き出し
```

書き出したら、横の JSON（出典・確度）を `profiles/glb/<艦級>.json` に書いて `npm test` を回す（全長・全幅・面の数・大きさ・部分ごとの出典と確度を確かめる）。

## 座標の決まり

艦級のデータ（`plan/`）と同じ向きで作る。Blender の 1 単位は 1 m（Scene > Units の Unit Scale は 1）。

| 向き | Blender | .glb の中（glTF、+Y が上） | 画面・plan |
| --- | --- | --- | --- |
| 艦尾 → 艦首 | +X（艦尾の端が 0） | +X | x：艦尾からの m |
| 高さ | +Z（水線が 0、水線より下は負） | +Y | y：水線 0 の高さ |
| 右舷 | −Y（左舷が +Y） | +Z | z：右舷が + |

書き出しの設定（`export_yup=True`）が Blender の (X, Y, Z) を glTF の (X, Z, −Y) に直すので、Blender で「X が艦尾から、Z が上、右舷が −Y」に作れば、`.glb` の中は画面とそのまま同じ向きになる。画面は x を艦の中央に寄せて置く（`.glb` の艦尾の端は x = 0 にしておく。試験が全長の 1% までで見る）。

## 作るときの決まり

- 節（オブジェクト）には名前を付け、重ねない。名前が横の JSON の `parts[].node` と結ばれる（船体は `kind: hull`、上部構造は `superstructure`、砲・発射機・アンテナなどは `equipment`）。面のある節は、どれかの部分（自分か祖先の節）に入れる
- 全長（X の幅）・全幅（Y の幅）はデータの諸元（`data/classes.json`、`profiles/holo/ships.json` の `L`・`B`）と 5% 以内。高さは水線 0 から上、水線より下は喫水の 1.3 倍＋0.5 m まで
- 三角形にして 60000 枚まで、`.glb` は 1 MiB まで。位置だけを書き出す（法線・UV・材質・画像・カメラ・光・動きは入れない。画面が面の色・光・稜線・輪切りの線を自分で付ける）。modifier は書き出しのときに掛かる（`export_apply`）
- 画像（テクスチャ）・Draco などの圧縮・拡張・動き・骨組みは使えない（読み込みの道具に入れていない。確かめが止める）
- 出典は「最後にその形を決めた材料 1 つ」を艦級全体と部分ごとに `src` で指す。確度は A（材料の線がはっきり）・B（一部推定）・C（推定・流用）
