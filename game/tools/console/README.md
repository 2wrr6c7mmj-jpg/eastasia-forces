# コンソールの映像の作り方（Blender）

協同攻撃の 1 枚目（両手で操作し、赤い覆いを跳ね上げて、手のひらで発射ボタンを叩く。2.6 秒、63 コマ）を描き出す道具。再生と音は `../../src/console.js`、コマを 1 つのファイルにまとめるのは `../console.py`。

## 決まった見せ方（所有者、2027-01-01〜02）
- 手が途切れずに動く。レーダー画面は、初めから終わりまで見せる
- 左手はキー・表示切替・スイッチ・つまみ。右手は球 → 発射筒 1〜4 番 → 赤い覆い → 発射ボタン。覆いは右手でパッと跳ね上げ、最後は指先でなく手のひらで叩く
- 発射ボタンは機械らしく：赤い金属の跳ね上げ覆い、黄と黒の縞、厚い角形のボタン
- 画面：番号を押すたびに目標へ赤い枠、叩いた瞬間に「一斉発射」の帯と 4 本の線。同時に部屋の赤い灯りが点く。速い点滅は使わない
- 形・刻印と、画面に出る目標や数字は架空。実在の装置を写さない

## 使う物
- Python 3.13 に `pip install bpy==5.3.1`（Blender の描画。CPU だけで動く。メモリ 4.5 GB）、Pillow、numpy。2 コアで 1 コマ 40 秒前後、縦横 126 コマで 1 時間半ほど
- 素材は `src/` に置く（git には入れない。別の所に置くなら `CONSOLE_SRC` で指す）
  - 手と人影の元の形：Human Base Meshes v1.4.1（CC0、https://www.blender.org/download/demo-files/ ）→ `src/hbm/human-base-meshes-bundle-v1.4.1/`
  - 刻印の書体：Routed Gothic（OFL 1.1、https://webonastick.com/ ）→ `src/routed/dist/ttf/`、Kosugi Maru（Apache-2.0、https://github.com/googlefonts/kosugi-maru ）→ `src/fonts/KosugiMaru.ttf`

## 順番
1. 手：`rig_hand.py` → `fix_rig.py` → `hand_info.py`。左手は右手の鏡像（`hand.add('L')`）
2. 袖：`sleeve.py`（布の計算）
3. 刻印と画面の絵：`tex.py`・`scr.py`（`tex/` にできる。先に `mkdir -p tex out`）
4. 動きを数値で確かめる：`python3 anim.py .0417`（手や袖が盤面に潜っていれば mm で出る。`{}` なら良い）
5. 好きな時刻の静止画：`python3 view.py out/x_ .55 12 2.10,p 0.86,l`（p は縦長、l は横長。正面の画面の四隅が全コマで入っているかも出る）
6. 何コマか試す：`python3 render.py p out/t .5 8 6,29,48`（続けて 倍率・点数・コマの番号。動きのぼけが付く）
7. 全部：`flock -n /tmp/console.lock bash all.sh`（済んだコマは飛ばす。6 コマおきに描いて埋めていくので、早いうちに全体を見られる）
8. まとめる：`python3 ../console.py out/gl out/gp`（横長、縦長の順）
9. 音を付けて見る：`python3 mix.py cues 2.6 out/con.wav` と ffmpeg

## 直す時の要点
- 時刻は `cam.py` の `LID`・`PUSH`・`END` と、`anim.py` の `KEYT`（キー）・`VT`（表示切替）・`SELT`（発射筒）・`TGT`（スイッチ）・`KNT`（つまみ）・`OFF`（球を離す）。変えたら `console.js` の `LID`・`PUSH`・`KEY`・`VIEW`・`SEL`・`SW`・`DIAL`・`PICK` も合わせる
- 手の動きは `anim.py`。`SH` が指の形、`FORM` が時刻ごとの形と前腕の向き、`prep` の `K` が指先の通り道、`C` が面に触れている間の補正。前腕は、ひじを外へ開いてほぼ水平にする（立てると、袖が目の前をふさぐ）
- 叩く時は、手のひらの真ん中（`MID`）をボタンに合わせる。手首に近い所（`PALM`）で合わせると、ボタンの上に袖口が来て、叩いたように見えない
- 覆いの軸は、側面の中ほどの高さ（`layout.py` の `LDZ`）。盤に近づけると、よく開かず手のひらに当たる
- 手の立体は骨の子にする（`hand.py` の `add`）。外すと、手だけ別の所に残る
- 灯り：手元の暖色の灯りと明るさは `scene.py`、ボタンの灯りと、発射の瞬間の赤い灯り（`ALARM`・`DARK`）は `anim.py` の `lamps`
- 目標の位置は `scr.py` に手で置いてあり、`tex/main_pt.json` に書き出す。枠と線は `s_mon.py` と、`anim.py` の `parts`
