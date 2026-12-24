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
  - 潜水艦は、全幅を艇体（`kind: hull` の節とその子孫）の幅で見る。潜舵・横舵は図面どおりの幅で、艇体とは別の節（`equipment`）に置く（先を詰めたり延ばしたりしてデータの全幅に合わせない）。`.glb` 全体の幅はデータの全幅の 2 倍まで。094 型とアクラ級だけは、データの全幅と図面の艇体の幅が食い違うので、今までどおり全体の幅で見る（`profiles/README.md` の「確かめ」）
  - 横帆の帆船（2630 型）も、全幅を船体の幅で見る。マストの横の桁は縮めず `equipment` の節に置く（`profiles/README.md` の「確かめ」）
- 三角形にして 60000 枚まで、`.glb` は 1 MiB まで。位置だけを書き出す（法線・UV・材質・画像・カメラ・光・動きは入れない。画面が面の色・光・稜線・輪切りの線を自分で付ける）。modifier は書き出しのときに掛かる（`export_apply`）
- 画像（テクスチャ）・Draco などの圧縮・拡張・動き・骨組みは使えない（読み込みの道具に入れていない。確かめが止める）
- 出典は「最後にその形を決めた材料 1 つ」を艦級全体と部分ごとに `src` で指す。確度は A（材料の線がはっきり）・B（一部推定）・C（推定・流用）

## 図面から作る（052C 型の試作、build_ship.py）

模型の説明書の塗装図（側面・平面）を材料に、艦級の立体を Blender で組む道具。形は図面の値を正とし、写真は確かめにだけ使う（図面で読めない幅・高さだけ今の plan の値を使い、その部分の出典を写真にする）。図は著作物なので、リポジトリには入れない（作業場にだけ置く）。リポジトリに持つのは、図から読んだ数と、写真で直した数（`input/<艦級>.json`）だけで、同じ形をいつでも作り直せる。

```
# 1. 図の向きと縮尺（水線・中心線の傾きと、艦尾の端・艦首の先の画素から全長で縮尺）
python3 profiles/tools/blender/read_drawing.py calib profiles/tools/blender/input/<艦級>.json --image <図.jpg> --write
# 2. 船体の線を自動で拾う（平面の半幅・側面の舷の縁・船底・影の上の端）→ input の drawing.auto
python3 profiles/tools/blender/read_drawing.py auto  profiles/tools/blender/input/<艦級>.json --image <図.jpg> --write
# 3. 段の角・部品の位置を目で読む絵（艦尾からの m と高さ・中心線からの m の目盛。リポジトリの外に書く）
python3 profiles/tools/blender/read_drawing.py grid  profiles/tools/blender/input/<艦級>.json --image <図.jpg> --view plan --span 80,110 --out /tmp/g.png
# 4. 組んで書き出す（.blend は作業場に。リポジトリには入れない：入力と道具から同じ形が出る）
python3 profiles/tools/blender/build_ship.py profiles/tools/blender/input/<艦級>.json --glb profiles/glb/<艦級>.glb --side profiles/glb/<艦級>.json [--blend /tmp/<艦級>.blend]
# 5. 写真に重ねて、今の立体（plan・fit）・旧と比べる（holo_fit.py check と同じ向きの解き方・同じ数）
python3 profiles/tools/blender/glb_fit.py <艦級> --glb profiles/glb/<艦級>.glb --photos /tmp/holo/photos --extra profiles/tools/blender/input/<艦級>.json --out /tmp/glbfit [--span 40,92] [--drop 節の名前]
```

入力（`input/<艦級>.json`）の中身：

- `drawing`：図の名前と、図ごとの枠・艦首の向き・`calib` が書いた傾き（`line`）と艦尾・艦首の列。`auto` は道具が拾った線（手で直さない）。引き出しの線が枠の縁まで届いて紙の地を囲む図は、図ごとに `"flood": "edges"` を書く（枠の縁の明るい所すべてから地を塗る。055 型の図）。船底の赤は明るい赤（052C 型の図）と暗い赤茶（055 型の図）の両方を拾う
- `hull`：船体。`deck_half`（甲板の縁の半幅）・`sheer`（舷の縁の高さ）・`bottom`（中心線の船底。艦尾の端と艦首の材で水線より上へ上がる）・`deck_inner`（舷の壁の内の甲板）を x の列で持ち、断面（水面下は超楕円、水面上は舷の開き）を `stations` の x ごとに組んで曲面にする。`form` は断面の型（`site/js/holo-geom.js` の `HULL_FORMS` の destroyer と同じ値、推定）。`meta` は横の JSON の船体の出典・確度
- `blocks`：上部構造。高さごとの半幅の列（`levels`。同じ block では点の数をそろえる）を下から上へつなぐ。段ごとに前後・幅が違えば、壁の傾きになる
- `lib`：`profiles/parts/` の部品を置く行（画面の部品と同じ形を `parts_tris.mjs` が組む。線 `wire` は三角形でないので .glb には入らない）
- `parts`：図面から起こした部品（箱 `box`・筒 `cyl`・覆い `dome`・球 `sphere`、`mirror` で両舷）。`levels` を持てば block と同じ組み方
- `wl_shift`：水線のずらし（m。無ければ 0 で、今までと同じ）。組んだ後に、全部の節（船体・上部構造・部品）を同じ量だけ上下にずらす（負で沈める）。潜水艦の図面は艇体の軸を高さ 0 として読むので、入力の数と注（「軸の上 15.0 m」など）は図面の読みのまま残し、この鍵で艇底を −喫水（`profiles/holo/ships.json` の `T`）に置く。船体の断面は高さ 0 で上下を分けて組む（水面下は艇底から水線へ広がる超楕円）ので、一番広い所が水線より下に来る円い艇体は、高さの数を書き換えるだけでは組めない。鍵を書いた入力では、`hull`・`blocks`・`parts` の高さは「ずらす前」の高さ（潜水艦なら軸からの高さ）
- `side`：横の JSON の出典と艦級全体の確度。`photo_checks`：plan に無い写真の点（`glb_fit.py --extra` が読む）

同じ入力から組むと形（三角形の位置）は同じになる（.glb のバイトは書き出しの順で変わることがある）。
