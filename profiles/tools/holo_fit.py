"""艦級の立体（旧：平面なし・新：profiles/plan/<艦級>.json あり）が写真と合っているかを数で確かめる（npm test とは別）。

写真の向きは、立体に依らない点（側面図の上の点・衛星画像で測った点）を写真の上で 6 点以上とり、PnP で決める。
影絵の重なりが良くなる向きを探す方式は、向きが形の誤りを打ち消す方へずれるので使わない（設計 §5.1）。

使い方（リポジトリの直下で）:
  python3 profiles/tools/holo_fit.py mask <写真.jpg> <影絵.png>
      写真から艦の影絵を切り出す（rembg の isnet-general-use。一番大きい塊だけ残す）。もやや隣の艦で崩れたら手で直す
  python3 profiles/tools/holo_fit.py points <艦級>
      向きを決める点の候補（艦尾からの m・高さ・右舷が + の z）を出す
  python3 profiles/tools/holo_fit.py yscale <艦級> --photos <写真の置き場>
      写真ごとに向きと一緒に側面図の高さの倍率を解く。profile の上の点（写真から読んだ実際の高さ）には倍率を掛けず、解にも使わない
  python3 profiles/tools/holo_fit.py check <艦級> --photos <写真の置き場> [--out <絵の置き場>] [--no-parts] [--write]
      plan の checks の各写真について、点から向きを決め、旧・新の立体の影絵を同じ向きで写真の影絵と比べる。
      写真は <置き場>/<艦級>/<出典の id>.jpg、影絵は同じ名の _mask.png（写真・影絵はリポジトリに入れない）。
      --write で plan の checks の数（iou・upper_iou・old_iou・old_upper_iou・reproj_px）を書き直す。
      --out（リポジトリの外。中なら止まる）に、写真・旧・新を同じ向きで重ねた絵（cmp_*.jpg）、大きい重ね絵（big_*.jpg。上に読んだ点と立体の点の写り）、
      食い違いの絵（diff_*.jpg。立体だけの所が赤、写真だけの所が青。上が旧、下が新）を置く。
      数は画面と同じ形（部品込み）で測る。--no-parts は部品を外した形で測る（数が下がった理由が上部構造の形か部品の位置かを切り分ける。--write とは併せない）
      部品を置いた艦級は、置いた部品 1 つずつの輪郭と線を写真に写した絵（parts_*.jpg。全体と前後 3 分けの拡大、番号は配置の順）も置く。
      確かめの点が形の面から 0.5 m を超えて離れていれば知らせる（精密にした艦級は組み立てが止まる）
  python3 profiles/tools/holo_fit.py grid <艦級> --photo <出典の id> --photos <写真の置き場> --out <絵の置き場> [--z 0] [--ymax 45]
      写真に、艦尾からの m（5 m ごとに濃い線）と水線からの高さの目盛を重ねた絵（grid_*.jpg。全体と前後 3 分けの拡大）。上部構造の段の前後と高さを読む。
      plan の checks にその写真の点が 4 個以上あれば、点から解いた向きで目盛を写す（目盛は --z の面。手前の舷の壁を読むなら半幅を入れる）。
      点がまだ無ければ --stern u,v --bow u,v [--bow-x m]（水線の上の 2 点の画素と、艦首側の点の艦尾からの m。既定は全長）でまっすぐな目盛を引く
  python3 profiles/tools/holo_fit.py sat <艦級> --lat <緯度> --lon <経度> --out <絵の置き場> [--version 20512] [--stern x,y --bow x,y] [--crop a,b] [--ppm n]
      衛星画像（Esri World Imagery Wayback）のタイル 5×5 枚を取って並べる。--stern・--bow が無ければ画素の目盛を付けて書く（艦尾と艦首の先を読む）。
      あれば艦の向きに回し、艦尾からの m と中心線からの m（右舷が +）の目盛を付けた平面図を書く（--crop で前後の範囲を拡大）。測った全長も出す。
      取ったタイルと絵は --out に残る（リポジトリの中なら止まる）。画像は公開しない・リポジトリに入れない（使うのは、なぞった値と出典の表示だけ）

  python3 profiles/tools/holo_fit.py fetch <艦級> --photos <置き場> [--sat <置き場>] [--only P1,S2] [--pdf-dir <PDF の置き場>]
      資料の表（profiles/tools/holo_sources.json）のとおりに写真を取り、<置き場>/<艦級>/<id>.jpg と影絵（_mask.png）を置く。既にあって大きさが表と同じなら取らない。
      大きさが表と違えば何も置かずに止める。Commons は 1 枚ごとに 20 秒あけ、429 なら止める。--sat があれば衛星画像の行を sat と同じ絵（sat_<艦級>_<id>*.jpg）にする
  python3 profiles/tools/holo_fit.py fetch <艦級> --photos <置き場> --prepare：写真・影絵・衛星画像を一度にそろえる（--sat の既定は <置き場の親>/sat。429 の行は飛ばして最後に報告）
  python3 profiles/tools/holo_fit.py leftovers <艦級>：段にした艦級の、側面図の押し出しの名残りの柱（艦尾からの m・高さ・幅）を一覧にする（止めない）
  python3 profiles/tools/holo_fit.py notes [<艦級>…]：plan・fit の note に残った「置いていない」「置かない」「作らない」を一覧にする（止めない）
  check は標準エラーに、屋根と部品の根元の食い違い（0.3 m 超）・側面図の名残り・注の言い回し・ブロックごとの重なり（旧→新）を出す（どれも止めない）。
  check --out は parts_table_<艦級>.json・.tsv（部品ごとの写した原点と輪郭 px）と pr_<艦級>.md（PR に貼る表）も書く。grid・check --out の --per-block は、ブロック 1 つずつを長辺 800 px ほどで切り出す
  grid・check --out の --span a,b [--ymin m] [--ymax m]：艦尾からの m の範囲と高さの範囲だけを、長辺 1600 px 以内で書く（grid_*_span.jpg・parts_*_span.jpg・diff_*_span.jpg）。丸ごとの絵は今のまま
  check は置いた部品ごとの out_frac（写した輪郭のうち写真の影絵の外に出る面積の割合）も標準エラーに表で出す。0.25 を超えたら知らせる（知らせるだけ）

数:
  iou       水面より上の影絵の重なり（写真の影絵と立体の影絵の 交わり÷合わせ）
  upper_iou 甲板の線（中心線の甲板の高さを写真に写した線）より上だけの重なり。上部構造の形を見る
  contour_m 甲板の線より上で、写真の影絵の輪郭と立体の影絵の輪郭がどれだけ離れているか（m、両方向の平均）。重なりより細部に効く
  reproj_px 点の写り（PnP の結果）と写真の上の点のずれの平均（画素）。大きければ点の取り違えを疑う
"""
import argparse, json, math, os, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
import holo_sources as hs
import holo_checks as hc

import cv2
import numpy as np
from scipy.optimize import least_squares

HERE = os.path.dirname(os.path.realpath(__file__))
ROOT = os.path.realpath(os.path.join(HERE, '..', '..'))
WORK = 1000  # 比べる解像度（写真の艦の切り出しの幅を 1000 px にそろえる）


# ---------- 立体を組む（node） ----------

def export(cid, which, parts=True):
    with tempfile.NamedTemporaryFile(suffix='.json', delete=False) as f:
        path = f.name
    subprocess.run(['node', os.path.join(HERE, 'holo_export.mjs'), cid, which, path], check=True, cwd=ROOT, stdout=subprocess.DEVNULL,
                   env={**os.environ, 'HOLO_PARTS': '1' if parts else '0'})
    d = json.load(open(path)); os.unlink(path)
    d['T'] = np.array(d.pop('tris'), float).reshape(-1, 3, 3)
    return d


def clip_water(T):
    """水面より下（y<0）を切る（写真には写らない）"""
    out = []
    for tri in T:
        ins = tri[:, 1] >= 0
        if ins.all():
            out.append(tri); continue
        if not ins.any():
            continue
        poly = []
        for i in range(3):
            a, b = tri[i], tri[(i + 1) % 3]
            if a[1] >= 0: poly.append(a)
            if (a[1] >= 0) != (b[1] >= 0):
                u = a[1] / (a[1] - b[1]); poly.append(a + (b - a) * u)
        for k in range(1, len(poly) - 1):
            out.append(np.array([poly[0], poly[k], poly[k + 1]]))
    return np.array(out)


def plan_to_model(d, p):
    """平面の座標（艦尾からの m・y・z）→ 立体の座標"""
    x, y, z = p
    Lm = d.get('length_m') or (d['xb'] - d['xa'])
    return [d['xa'] + x * (d['xb'] - d['xa']) / Lm, y, z]


def model_to_plan(d, p):
    x, y, z = p
    Lm = d.get('length_m') or (d['xb'] - d['xa'])
    return [(x - d['xa']) * Lm / (d['xb'] - d['xa']), y, z]


# ---------- カメラ ----------

def project(P, K, rvec, tvec):
    uv, _ = cv2.projectPoints(np.asarray(P, float).reshape(-1, 1, 3), rvec, tvec, K, None)
    return uv.reshape(-1, 2)


def look_at(eye, target):
    f = np.asarray(target, float) - eye; f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r)
    u = np.cross(r, f)
    R = np.stack([r, -u, f])  # カメラの x 右・y 下・z 前
    return cv2.Rodrigues(R)[0].ravel(), -R @ eye


#: 写真の水平の画角の幅（度）。3° より狭い望遠はほぼ平行投影で区別が付かず、60° より広い写真は使わない
#: （ヘリから近くで撮った写真は 45〜57° ある。上限に張り付くときは点の読み違いを疑う）
#: 下限を 1° に下げて試した（2026-12-16）：遠くからの望遠の写真（051C・052DL・054A・055・056・ひゅうが）は、点のずれが 3°→1° で
#: 0〜0.4 px しか下がらず（点の読みの揺れ 2〜8 px よりずっと小さい）、解は新しい下限の近く（1.0〜1.4°）にまた張り付き、
#: 方位・仰角は 1.2° 以内、重なりは 0.012 以内しか動かない。画角は点から決まらないので、下限は 3° のままにする
FOV_DEG = (3.0, 60.0)
#: 向きを決める点の最少の数
MIN_KEYPOINTS = 8
#: 新−旧の差の幅を見るときに焦点距離に掛ける倍率
SENS_F = (0.8, 0.9, 1.1, 1.25)


def f_range(width):
    """写真の幅（画素）と画角の幅から、焦点距離（画素）の下限・上限"""
    lo = width / (2 * math.tan(math.radians(FOV_DEG[1]) / 2))
    hi = width / (2 * math.tan(math.radians(FOV_DEG[0]) / 2))
    return lo, hi


def solve_pose(obj, img, center, frange, hint=None):
    """点の組（立体の座標・写真の画素）から、回転・位置・焦点距離を決める。
    center は主点（写真の元の大きさの中央を、切り出しの座標に写したもの）、frange は焦点距離の下限・上限（画素）。
    焦点距離は幅の中だけで探す（幅が無いと、点の誤差を吸って画角 115° や 0.0001° に潰れる）。
    hint（{az_deg, el_deg}：写真を見て分かるおおよその向き）があれば、そこから解き始め、
    仰角が負（水面の下から見る）・方位が hint から 60° を超えて離れる解を捨てる（点が片舷だけのときの鏡の解を除く）"""
    cx, cy = center
    flo, fhi = frange
    obj = np.asarray(obj, float); img = np.asarray(img, float)
    span = np.ptp(obj[:, 0]) or 1
    px = np.ptp(img[:, 0]) or 1
    Kf = lambda f: np.array([[f, 0, cx], [0, f, cy], [0, 0, 1.]])
    bad = lambda rv, tv: hint is not None and (lambda a, e: e < 0 or abs((a - hint['az_deg'] + 180) % 360 - 180) > 60)(*view_of(np.ravel(rv), np.ravel(tv)))

    def res(q):
        return (project(obj, Kf(math.exp(q[6])), q[:3], q[3:6]) - img).ravel()

    lb = [-np.inf] * 6 + [math.log(flo)]
    ub = [np.inf] * 6 + [math.log(fhi)]
    best = None
    for f in np.geomspace(flo, fhi, 24):
        K = Kf(f)
        starts = []
        ok, rv, tv = cv2.solvePnP(obj, img, K, None, flags=cv2.SOLVEPNP_SQPNP)
        if ok:
            starts.append((rv, tv))
        if hint:
            az, el = math.radians(hint['az_deg']), math.radians(hint['el_deg'])
            c = obj.mean(0)
            eye = c + f * span / px * np.array([math.cos(el) * math.cos(az), math.sin(el), math.cos(el) * math.sin(az)])
            rv0, tv0 = look_at(eye, c)
            starts.append((rv0.reshape(3, 1).copy(), tv0.reshape(3, 1).copy()))
        for rv, tv in starts:
            ok, rv, tv = cv2.solvePnP(obj, img, K, None, rv, tv, True, flags=cv2.SOLVEPNP_ITERATIVE)
            if not ok or tv[2] <= 0 or bad(rv, tv):
                continue
            q0 = np.r_[rv.ravel(), tv.ravel(), math.log(f)]
            q = least_squares(res, q0, bounds=(lb, ub), method='trf').x
            if q[5] <= 0 or bad(q[:3], q[3:6]):
                q = q0
            err = float(np.linalg.norm(res(q).reshape(-1, 2), axis=1).mean())
            if best is None or err < best[0]:
                best = (err, q)
    if best is None:
        raise RuntimeError('向きが決まらない（点の数か取り方、hint を見直す）')
    err, q = best
    return Kf(math.exp(q[6])), q[:3], q[3:6], err


def view_of(rvec, tvec):
    """カメラの方位（艦首から右舷へ回る角、0=艦首の正面・90=右舷の真横）と仰角"""
    R, _ = cv2.Rodrigues(rvec)
    eye = -R.T @ tvec
    az = math.degrees(math.atan2(eye[2], eye[0])) % 360
    el = math.degrees(math.atan2(eye[1], math.hypot(eye[0], eye[2])))
    return round(az, 1), round(el, 1)


# ---------- 影絵 ----------

def render_mask(T, K, rvec, tvec, size, ss=2):
    W, H = size
    R, _ = cv2.Rodrigues(rvec)
    P = T.reshape(-1, 3) @ R.T + tvec
    z = P[:, 2].reshape(-1, 3)
    uv = (P @ K.T)[:, :2] / np.maximum(P[:, 2:3], 1e-6)
    uv = uv.reshape(-1, 3, 2)
    good = (z > 0.1).all(1)
    m = np.zeros((H * ss, W * ss), np.uint8)
    for tri in np.round(uv[good] * ss).astype(np.int32):  # 1 つずつ塗る（まとめて塗ると重なりが打ち消し合う）
        cv2.fillConvexPoly(m, tri, 255)
    return cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA) > 127


def shade(T, K, rvec, tvec, img, color):
    R, _ = cv2.Rodrigues(rvec)
    P = T.reshape(-1, 3) @ R.T + tvec
    uv = ((P @ K.T)[:, :2] / np.maximum(P[:, 2:3], 1e-6)).reshape(-1, 3, 2)
    z = P[:, 2].reshape(-1, 3)
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); nl = np.linalg.norm(n, axis=1); ok = nl > 1e-9
    n[ok] /= nl[ok, None]
    L = np.array([0.3, 0.8, 0.5]); L /= np.linalg.norm(L)
    s = 0.35 + 0.65 * np.abs(n @ L)
    out = img.copy()
    for i in np.argsort(-z.mean(1)):
        if not ok[i] or (z[i] <= 0.1).any():
            continue
        cv2.fillPoly(out, [np.round(uv[i]).astype(np.int32)], tuple(int(c * s[i]) for c in color), lineType=cv2.LINE_AA)
    return out


def iou(a, b):
    return float((a & b).sum() / max(1, (a | b).sum()))


def contour_gap(a, b, region):
    """影絵 a・b の輪郭どうしの平均の距離（画素。region の中の輪郭だけ、a→b と b→a の平均）。影絵の重なりより細部に効く"""
    k = np.ones((3, 3), np.uint8)
    edge = lambda m: m & ~(cv2.erode(m.astype(np.uint8), k) > 0)
    ea, eb = edge(a), edge(b)
    if not (ea & region).any() or not (eb & region).any():
        return None
    da = cv2.distanceTransform((~ea).astype(np.uint8), cv2.DIST_L2, 3)
    db = cv2.distanceTransform((~eb).astype(np.uint8), cv2.DIST_L2, 3)
    return float((db[ea & region].mean() + da[eb & region].mean()) / 2)


def deck_rows(d, K, rvec, tvec, W):
    """中心線の甲板の高さを写真に写した線（列ごとの行）。線より上を「上部」とする"""
    pts = [[x, y, 0] for x, y in d['deck']]
    uv = project(pts, K, rvec, tvec)
    o = np.argsort(uv[:, 0])
    return np.interp(np.arange(W), uv[o, 0], uv[o, 1])


def largest(m):
    n, lb, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8))
    if n <= 1:
        return m
    return lb == (1 + np.argmax(st[1:, 4]))


# ---------- 指令 ----------

def cmd_mask(a):
    from rembg import new_session, remove
    from PIL import Image
    sess = new_session('isnet-general-use')
    out = remove(Image.open(a.photo).convert('RGB'), session=sess, only_mask=True)
    m = largest(np.array(out) > 127)
    cv2.imwrite(a.mask, (m * 255).astype(np.uint8))
    print(a.mask, int(m.sum()), '画素')


def cmd_fetch(a):
    """資料の表（holo_sources.json）のとおりに、写真を取って <置き場>/<艦級>/<id>.jpg に置き、影絵（_mask.png）を作る。
    衛星画像の行は --sat の置き場に、sat と同じ絵（sat_<艦級>_<id>*.jpg）にする（艦尾・艦首の画素が表にあれば平面図、無ければ画素の目盛の絵）。
    既にあって大きさが表と同じ写真は取らない。取った画像の大きさが表と違えば、何も置かずに止める。429 でも止める"""
    tbl = hs.load_table()
    only = [v for v in a.only.split(',') if v] if a.only else None
    rows = hs.entries(tbl, a.cls, only)
    photos = out_of_repo(a.photos)
    # --prepare：写真・影絵・衛星画像を一度にそろえる。衛星画像の置き場が無ければ <写真の置き場の親>/sat。429 の行は飛ばして最後に報告する
    sat_arg = a.sat or (os.path.join(os.path.dirname(os.path.realpath(a.photos)), 'sat') if a.prepare else None)
    sat = out_of_repo(sat_arg) if sat_arg else None
    prepare = bool(a.prepare)

    def to_jpeg(data):
        im = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        if im is None:
            raise hs.FetchError('PNG が読めない')
        return cv2.imencode('.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, 95])[1].tobytes()

    try:
        res = hs.fetch_photos(a.cls, photos, table=tbl, only=only, pdf_dir=a.pdf_dir, fetcher=FETCHER, convert=to_jpeg, skip_rate_limited=prepare)
    except hs.RateLimited as e:
        raise SystemExit(f'429 で止めた：{e}')
    except hs.FetchError as e:
        raise SystemExit(f'取るのを止めた：{e}')
    report = []  # (id, 結果)
    for r in res:
        if r['status'] == 'skipped':
            report.append((r['id'], '飛ばした（429。写真も影絵も無い。間をあけて --only で取り直す）')); continue
        mask = os.path.join(photos, a.cls, f'{r["id"]}_mask.png')
        if r['status'] == 'kept' and os.path.exists(mask):
            report.append((r['id'], '写真・影絵とも既にある')); continue
        try:
            cmd_mask(argparse.Namespace(photo=r['path'], mask=mask))
            report.append((r['id'], ('取った' if r['status'] == 'fetched' else '既にある') + '・影絵を作った'))
        except ImportError:
            print(f'{r["id"]}：影絵を作れない（rembg が無い。{mask} を別に用意するか、rembg を入れる）', file=sys.stderr)
            report.append((r['id'], ('取った' if r['status'] == 'fetched' else '既にある') + '・影絵は作れない（rembg が無い）'))
    sats = [e for e in rows if e['get'] == 'esri']
    if sats and not sat:
        print(f'衛星画像 {[e["id"] for e in sats]} は --sat（置き場）が無いので飛ばした', file=sys.stderr)
    for e in sats if sat else []:
        xy = lambda v: f'{v[0]:g},{v[1]:g}'
        print(f'{e["id"]}：衛星画像（版 {e["version"]}）')
        make_sat(a.cls, e['lat'], e['lon'], sat, version=str(e['version']), zoom=str(e.get('zoom', hs.SAT_ZOOM)),
                 stern=xy(e['stern']) if 'stern' in e else None, bow=xy(e['bow']) if 'bow' in e else None, tag=f'_{e["id"]}')
        report.append((e['id'], f'衛星画像の絵を {sat} に置いた'))
    if prepare:
        print(f'{a.cls}：準備の結果（写真 {photos}/{a.cls}、衛星画像 {sat}）')
        for i, s in report:
            print(f'  {i}：{s}')
        skipped = [i for i, s in report if s.startswith('飛ばした')]
        if skipped:
            print(f'飛ばした行 {skipped}（Commons などが 429。名乗りは変えず、間をあけてから `fetch --prepare --only {",".join(skipped)}` で取り直す）')


#: 取得の道具（試験では差し替える）
FETCHER = hs.Fetcher()


def cmd_points(a):
    d = export(a.cls, 'new')
    print('側面図の点（艦尾からの m・高さ・z）。z は中心線 0、右舷 +')
    for k, p in d['points'].items():
        print(f'  {k:10s}', [round(v, 2) for v in model_to_plan(d, p)])
    print('上の輪郭（艦尾からの m → 一番高い所の y）:')
    print('  ' + ' '.join(f'{model_to_plan(d, [x, 0, 0])[0]:.0f}:{y:.1f}' for x, y in d['top'][::2]))


def ships_plan(cls):
    """ships.json の plan（holo_data.py で展開したもの）"""
    ships = json.load(open(os.path.join(ROOT, 'profiles/holo/ships.json'), encoding='utf-8'))
    return next((x.get('plan') for x in ships if x['id'] == cls), None) or {}


def y_scale_of(cls):
    """ships.json の plan の側面図の高さの倍率"""
    return (ships_plan(cls).get('y_scale') or {}).get('v', 1.0)


#: 点が profile の上と見なす距離（m）。scripts/holo.mjs の PLAN_PROFILE_TOL と同じ値
PROFILE_TOL = 0.3
#: 確かめの点が形の面から離れてよい距離（m）。scripts/holo.mjs の PLAN_POINT_TOL と同じ値（精密にした艦級は組み立てが止める）
POINT_TOL = 0.5


def on_profile(plan, at):
    """点（at の x・高さ）が、plan のブロックの profile（写真から読んだ側面の形。実際の高さで書く）の上か中にあるか、
    段（levels）のブロックの x の範囲と段の高さの範囲（どちらも PROFILE_TOL まで外を含む）の中にあるか。
    profile・段の範囲は側面図を使わない（段の高さは実際の高さ）ので、そこの点の高さは実際の高さとして扱い、y_scale を掛けない"""
    for b in plan.get('blocks', []):
        lv = b.get('levels')
        if lv:
            ys = [l['y'] for l in lv]
            if b['x'][0] - PROFILE_TOL <= at[0] <= b['x'][1] + PROFILE_TOL and min(ys) - PROFILE_TOL <= at[1] <= max(ys) + PROFILE_TOL:
                return True
        pr = b.get('profile')
        if pr and cv2.pointPolygonTest(np.array(pr, np.float32).reshape(-1, 1, 2), (float(at[0]), float(at[1])), True) >= -PROFILE_TOL:
            return True
    return False


def kp_y(plan, at, ysc):
    """点の at の高さを実際の高さにする：側面図の点は倍率を掛け、profile の上の点はそのまま"""
    return at[1] if on_profile(plan, at) else at[1] * ysc


def load_check(cls, pid, photos):
    """plan の checks の 1 枚と、写真・影絵の大きさ"""
    plan = json.load(open(os.path.join(ROOT, 'profiles/plan', f'{cls}.json'), encoding='utf-8'))
    ck = next(c for c in plan['checks'] if c['photo'] == pid)
    img = cv2.imread(os.path.join(photos, cls, f'{pid}.jpg'))
    if img is None:
        raise SystemExit(f'{pid}：写真が無い')
    return plan, ck, img


def cmd_yscale(a):
    """写真の点から、側面図の高さの倍率を最小二乗で求める（写真ごとに向き・焦点距離と一緒に解く）。
    点の at の高さは側面図の高さとして扱う。艦の前後の長さは衛星画像と全長で決まっているので、高さだけを伸び縮みさせる"""
    holo_data()
    d = export(a.cls, 'new')
    plan = json.load(open(os.path.join(ROOT, 'profiles/plan', f'{a.cls}.json'), encoding='utf-8'))
    sp = ships_plan(a.cls)
    out = []
    for ck in plan.get('checks', []):
        img = cv2.imread(os.path.join(a.photos, a.cls, f'{ck["photo"]}.jpg'))
        if img is None:
            continue
        H0, W0 = img.shape[:2]
        kp = ck['keypoints']
        # profile の上の点（写真から読んだ実際の高さ）には倍率を掛けない。倍率を解くのは側面図の点だけ
        fixed = np.array([on_profile(sp, p['at']) for p in kp])
        ys = np.array([p['at'][1] for p, f in zip(kp, fixed) if not f], float)
        if ys.size < 2 or np.ptp(ys) < 8:
            print(f'{ck["photo"]}：側面図の点（profile の上の点を除く）の高さの幅が {np.ptp(ys) if ys.size else 0:.1f} m しかなく、倍率が決まらない（マストの先・煙突の上などを足す）', file=sys.stderr)
            continue
        flo, fhi = f_range(W0)
        base = np.array([plan_to_model(d, p['at']) for p in kp])
        pix = np.array([p['px'] for p in kp], float)
        K, rv, tv, _ = solve_pose(base, pix, (W0 / 2, H0 / 2), (flo, fhi), ck.get('hint'))

        def res(q):
            o = base.copy(); o[~fixed, 1] *= q[7]
            Kq = np.array([[math.exp(q[6]), 0, W0 / 2], [0, math.exp(q[6]), H0 / 2], [0, 0, 1.]])
            return (project(o, Kq, q[:3], q[3:6]) - pix).ravel()

        q0 = np.r_[rv, tv, math.log(K[0, 0]), 1.0]
        q = least_squares(res, q0, bounds=([-np.inf] * 6 + [math.log(flo), 0.5], [np.inf] * 6 + [math.log(fhi), 1.6]), method='trf').x
        e0 = float(np.linalg.norm(res(q0).reshape(-1, 2), axis=1).mean()); e1 = float(np.linalg.norm(res(q).reshape(-1, 2), axis=1).mean())
        out.append({'photo': ck['photo'], 'y_scale': round(float(q[7]), 3), 'reproj_px_at_1': round(e0, 1), 'reproj_px': round(e1, 1), 'profile_points': int(fixed.sum())})
        print(json.dumps(out[-1], ensure_ascii=False))
    if out:
        v = [o['y_scale'] for o in out]
        med = float(np.median(v))
        print(json.dumps({'class': a.cls, 'photos': len(v), 'median': round(med, 3), 'spread': round(max(v) - min(v), 3),
                          'advice': ('y_scale を {"v": %.3f} にする候補（写真ごとの値の幅が 0.05 を超えるなら点を見直す）' % med) if abs(med - 1) >= 0.03 else '1 との差が 3% 未満：掛けない'},
                         ensure_ascii=False))


def candidates(cls):
    """点の候補（平面の座標：艦尾からの m・側面図の高さ・z）。側面図の端と一番高い所、甲板の両隅、
    plan のブロックの前後の端（甲板の所と上の所、両舷の面）。名前・座標・確かさ（平面で z が決まるか）"""
    d = export(cls, 'new')
    ships = json.load(open(os.path.join(ROOT, 'profiles/holo/ships.json'), encoding='utf-8'))
    s = next(x for x in ships if x['id'] == cls)
    plan = s.get('plan') or {}
    Lm = plan.get('length_m') or (d['xb'] - d['xa'])
    P = np.array(s['outline'], float)
    X = (P[:, 0] - d['xa']) * Lm / (d['xb'] - d['xa'])
    top = lambda x: max([y for (x0, y0), (x1, y1) in zip(np.c_[X, P[:, 1]], np.roll(np.c_[X, P[:, 1]], -1, 0))
                         if (x0 <= x) != (x1 <= x) for y in [y0 + (y1 - y0) * (x - x0) / (x1 - x0)]] or [0])
    deck = lambda x: float(np.interp(x, [model_to_plan(d, [q[0], 0, 0])[0] for q in d['deck']], [q[1] for q in d['deck']]))
    half = lambda o, x: None
    hd = (plan.get('hull') or {}).get('deck') or {}
    def hull_half(x):
        if 'half' in hd:
            t = np.array(hd['half']); return float(np.interp(x, t[:, 0], t[:, 1]))
        if 'stbd' in hd:
            a_, b_ = np.array(hd['port']), np.array(hd['stbd']); return float((np.interp(x, b_[:, 0], b_[:, 1]) - np.interp(x, a_[:, 0], a_[:, 1])) / 2)
        return d['B'] / 2
    c = []
    bow = model_to_plan(d, d['points']['bow_tip']); hi = model_to_plan(d, d['points']['highest'])
    wl = X[np.abs(P[:, 1]) < 0.05]
    c.append(['艦首の先', [round(bow[0], 1), round(bow[1], 2), 0], 'z=0'])
    if wl.size:
        c.append(['艦首の水線', [round(float(wl.max()), 1), 0, 0], 'z=0'])
        c.append(['艦尾の水線', [round(float(wl.min()), 1), 0, 0], 'z=0（斜め後ろからは舷の角を使う）'])
    for sd, nm in ((1, '右舷'), (-1, '左舷')):
        c.append([f'艦尾の甲板の{nm}の隅', [0.0, round(deck(0.5), 2), round(sd * hull_half(0), 1)], '平面'])
    c.append(['一番高い所（マストの先）', [round(hi[0], 1), round(hi[1], 2), 0], 'z はマストの位置（右舷寄せのアイランドなら center）'])
    for i, b in enumerate(plan.get('blocks', [])):
        if b.get('levels'):
            # 段のブロック：段ごとの前後の端の両舷の角（高さは段の y。段の前後の範囲は表の両端）
            for j, lv in enumerate(b['levels']):
                if 'half' in lv:
                    t = np.array(lv['half'], float); zc = lv.get('center', b.get('center', 0))
                    zs = lambda xx, t=t, zc=zc: [(zc + float(np.interp(xx, t[:, 0], t[:, 1])), '右舷'), (zc - float(np.interp(xx, t[:, 0], t[:, 1])), '左舷')]
                    x0, x1 = float(t[0, 0]), float(t[-1, 0])
                else:
                    sb, pt = np.array(lv['stbd'], float), np.array(lv['port'], float)
                    zs = lambda xx, sb=sb, pt=pt: [(float(np.interp(xx, sb[:, 0], sb[:, 1])), '右舷'), (float(np.interp(xx, pt[:, 0], pt[:, 1])), '左舷')]
                    x0, x1 = float(max(sb[0, 0], pt[0, 0])), float(min(sb[-1, 0], pt[-1, 0]))
                for x, end in ((x0, '後端'), (x1, '前端')):
                    for z, nm in zs(x):
                        c.append([f'{b.get("name", f"ブロック{i}")}の段 {j}（高さ {lv["y"]} m）の{end}の{nm}の角', [round(x, 1), lv['y'], round(z, 1)], '段'])
            continue
        for x in b['x']:
            xx = min(max(x, b['x'][0] + 0.3), b['x'][1] - 0.3)
            if 'half' in b:
                t = np.array(b['half']); h = float(np.interp(xx, t[:, 0], t[:, 1])); zc = b.get('center', 0)
                faces = [(zc + h, '右舷'), (zc - h, '左舷')]
            else:
                faces = [(float(np.interp(xx, np.array(b['stbd'])[:, 0], np.array(b['stbd'])[:, 1])), '右舷'), (float(np.interp(xx, np.array(b['port'])[:, 0], np.array(b['port'])[:, 1])), '左舷')]
            end = '後端' if x == b['x'][0] else '前端'
            if b.get('profile'):
                # profile のあるブロックは側面図でなく profile の上の縁（実際の高さ。点の高さに倍率を掛けない）
                pr = np.array(b['profile'], float)
                yt = max([y0 + (y1 - y0) * (xx - x0) / (x1 - x0) for (x0, y0), (x1, y1) in zip(pr, np.roll(pr, -1, 0)) if (x0 <= xx) != (x1 <= xx)] or [top(xx)])
            else:
                yt = top(xx) if not (b.get('y') and b['y'][1] is not None) else min(top(xx), b['y'][1])
            for z, nm in faces:
                c.append([f'{b.get("name", f"ブロック{i}")}の{end}の上（{nm}の面）', [x, round(yt, 2), round(z, 1)], '平面＋側面図'])
                c.append([f'{b.get("name", f"ブロック{i}")}の{end}の甲板の所（{nm}の面）', [x, round(deck(xx), 2), round(z, 1)], '平面＋側面図'])
    return d, s, c


def guess_pose(obj_bow_stern, M, hint, size):
    """点が 4 個に足りないときの当たり：hint の向きから見て、艦首と艦尾が影絵の左右の端に来るカメラ"""
    W, H = size
    f = W / (2 * math.tan(math.radians(10)))
    ys, xs = np.where(M)
    span = obj_bow_stern[0] - obj_bow_stern[1]
    c = (obj_bow_stern[0] + obj_bow_stern[1]) / 2
    az, el = math.radians(hint['az_deg']), math.radians(hint['el_deg'])
    dirv = np.array([math.cos(el) * math.cos(az), math.sin(el), math.cos(el) * math.sin(az)])
    proj = abs(math.sin(az)) * np.linalg.norm(span) + 1e-6
    D = f * proj / max(1, xs.max() - xs.min())
    rv, tv = look_at(c + dirv * D, c)
    K = np.array([[f, 0, W / 2], [0, f, H / 2], [0, 0, 1.]])
    q = project(np.array([c]), K, rv, tv)[0]
    K[0, 2] += (xs.min() + xs.max()) / 2 - q[0]; K[1, 2] += np.percentile(ys, 70) - q[1]
    return K, rv, tv


def cmd_suggest(a):
    """点の候補を番号付きで描いた下敷き（側面図）と、写真の上に候補の写る所の予想を描く。
    plan の checks にその写真の点が 4 個以上あれば、それで向きを解いて残りの候補を写す（読み取りは「直す」だけになる）。
    4 個に足りなければ hint と影絵の大きさから当たりを付ける（ずれが大きいので、艦首・艦尾・マストの先を先に読む）"""
    holo_data()
    d, s, cand = candidates(a.cls)
    if a.block:
        # --block：名前にその文字を含むブロックの候補だけ（段のブロックは候補が多い）。先頭の艦首・水線・甲板の隅・マストは残す
        cand = [c for c in cand if a.block in c[0] or c[0].startswith(('艦首', '艦尾', '一番高い'))]
    img = cv2.imread(os.path.join(a.photos, a.cls, f'{a.photo}.jpg'))
    M = cv2.imread(os.path.join(a.photos, a.cls, f'{a.photo}_mask.png'), 0)
    if img is None or M is None:
        raise SystemExit('写真か影絵が無い')
    M = largest(M > 127)
    H0, W0 = M.shape
    plan = json.load(open(os.path.join(ROOT, 'profiles/plan', f'{a.cls}.json'), encoding='utf-8'))
    ck = next((c for c in plan.get('checks', []) if c['photo'] == a.photo), {})
    ysc = y_scale_of(a.cls)
    sp = ships_plan(a.cls)
    to3 = lambda at: plan_to_model(d, [at[0], kp_y(sp, at, ysc), at[2]])
    kp = ck.get('keypoints', [])
    hint = ck.get('hint') or {'az_deg': float(a.az), 'el_deg': float(a.el)} if (ck.get('hint') or a.az is not None) else None
    if len(kp) >= 4:
        K, rv, tv, err = solve_pose([to3(p['at']) for p in kp], [p['px'] for p in kp], (W0 / 2, H0 / 2), f_range(W0), hint)
        how = f'読んだ点 {len(kp)} 個から向きを解いた（点のずれ {err:.1f} px）'
    else:
        if not hint:
            raise SystemExit('点が 4 個に足りないときは checks の hint か --az・--el を与える')
        K, rv, tv = guess_pose(np.array([to3(cand[0][1]), to3([0, cand[0][1][1], 0])]), M, hint, (W0, H0))
        how = 'hint と影絵の大きさからの当たり（ずれが大きい。艦首・艦尾・マストの先を先に読んで checks に書き、もう一度）'
    uv = project(np.array([to3(c[1]) for c in cand]), K, rv, tv)
    out = img.copy()
    for x in range(0, W0, 50):
        cv2.line(out, (x, 0), (x, H0), (0, 200, 0) if x % 250 else (0, 255, 255), 1)
        if x % 250 == 0: cv2.putText(out, str(x), (x + 2, 14), 0, .45, (0, 255, 255), 1)
    for y in range(0, H0, 50):
        cv2.line(out, (0, y), (W0, y), (0, 200, 0) if y % 250 else (0, 255, 255), 1)
        if y % 250 == 0: cv2.putText(out, str(y), (2, y - 2), 0, .45, (0, 255, 255), 1)
    for i, (u, v) in enumerate(uv):
        if 0 <= u < W0 and 0 <= v < H0:
            cv2.drawMarker(out, (int(u), int(v)), (0, 0, 255), cv2.MARKER_CROSS, 14, 2)
            cv2.putText(out, str(i), (int(u) + 5, int(v) - 5), 0, .6, (0, 0, 0), 3); cv2.putText(out, str(i), (int(u) + 5, int(v) - 5), 0, .6, (255, 255, 255), 1)
    for p in kp:
        cv2.circle(out, tuple(int(v) for v in p['px']), 6, (0, 255, 255), 2)
    # 下敷き：側面図に候補の番号
    Lm = d.get('length_m') or (d['xb'] - d['xa'])
    sc = W0 / (Lm + 20)
    P = np.array(s['outline'], float); X = (P[:, 0] - d['xa']) * Lm / (d['xb'] - d['xa'])
    Ymax = P[:, 1].max() * ysc
    hh = int((Ymax + 8) * sc) + 20
    sheet = np.full((hh, W0, 3), 255, np.uint8)
    tx = lambda x: int(10 * sc + x * sc); ty = lambda y: int(hh - 10 - (y + 4) * sc)
    cv2.fillPoly(sheet, [np.array([[tx(x), ty(y * ysc)] for x, y in zip(X, P[:, 1])], np.int32)], (210, 210, 210))
    for i, (nm, at, _) in enumerate(cand):
        q = (tx(at[0]), ty(kp_y(sp, at, ysc)))
        cv2.circle(sheet, q, 4, (0, 0, 255) if at[2] >= 0 else (255, 0, 0), -1)
        cv2.putText(sheet, str(i), (q[0] + 4, q[1] - 4), 0, .5, (0, 0, 0), 1)
    os.makedirs(a.out, exist_ok=True)
    path = os.path.join(a.out, f'suggest_{a.cls}_{a.photo}.jpg')
    cv2.imwrite(path, np.vstack([sheet, out]), [cv2.IMWRITE_JPEG_QUALITY, 88])
    print(how)
    print(f'下敷きと予想：{path}（下敷きの赤は右舷・青は左舷の面の点）')
    rows = [{'n': i, 'what': nm, 'at': at, 'px_guess': [int(round(u)), int(round(v))], 'z_from': why}
            for i, ((nm, at, why), (u, v)) in enumerate(zip(cand, uv)) if 0 <= u < W0 and 0 <= v < H0]
    print(json.dumps(rows, ensure_ascii=False, indent=0))


def holo_data():
    """plan/ を ships.json に付け直す（export が ships.json の plan で組むため）"""
    subprocess.run([sys.executable, os.path.join(HERE, 'holo_data.py')], check=True, cwd=ROOT, stdout=subprocess.DEVNULL)


def solve_check(ck, new, sp, ysc, size, M=None):
    """checks の 1 枚の点から写真の向きを解く（check・grid・部品の写りで同じ解き方を使う）。
    影絵 M があれば艦の周りを切り出して WORK 幅にそろえた座標で解き（数はこの枠の中で測る）、無ければ写真の全体を枠にする。
    返り値の K は枠の座標のもの。写真の元の画素へ写すカメラは full_K"""
    W0, H0 = size
    kp = ck['keypoints']
    obj = [plan_to_model(new, [p['at'][0], kp_y(sp, p['at'], ysc), p['at'][2]]) for p in kp]
    pix = [p['px'] for p in kp]
    if M is not None:
        ys, xs = np.where(M)
        pad = 30
        x0, x1 = max(0, xs.min() - pad), min(W0, xs.max() + pad)
        y0, y1 = max(0, ys.min() - pad), min(H0, ys.max() + pad)
    else:
        x0, y0, x1, y1 = 0, 0, W0, H0
    sc = WORK / (x1 - x0)
    Wc, Hc = WORK, int(round((y1 - y0) * sc))
    pixc = [[(u - x0) * sc, (v - y0) * sc] for u, v in pix]
    flo, fhi = f_range(W0)
    K, rv, tv, err = solve_pose(obj, pixc, ((W0 / 2 - x0) * sc, (H0 / 2 - y0) * sc), (flo * sc, fhi * sc), ck.get('hint'))
    return dict(K=K, rv=rv, tv=tv, err=err, obj=obj, pixc=pixc, x0=x0, y0=y0, x1=x1, y1=y1, sc=sc, Wc=Wc, Hc=Hc, flo=flo, fhi=fhi)


def full_K(fr):
    """solve_check の枠の座標のカメラを、写真の元の画素のカメラにする"""
    K = fr['K'].copy()
    K[:2] /= fr['sc']
    K[0, 2] += fr['x0']; K[1, 2] += fr['y0']
    return K


def view_K(K, box, k):
    """カメラ K（写真の元の画素）を、box=(x0, y0, x1, y1) を切り出して k 倍にした絵のカメラにする"""
    Kv = K.copy()
    Kv[0, 2] -= box[0]; Kv[1, 2] -= box[1]
    Kv[:2] *= k
    return Kv


def zoom_views(img, to_px, Lm, ymax, n=3, width=2400, kmax=8.0):
    """写真の全体と、艦を前後に n 分けした拡大（隣と少し重ねる）。to_px(艦尾からの m, 高さ) は写真の元の画素。
    返り値：[(名前の尾, 拡大した絵, 切り出しの箱, 倍率)]。全体の絵も幅 width にそろえる"""
    H0, W0 = img.shape[:2]
    out = []
    spans = [('', -0.04 * Lm, 1.04 * Lm)] + [(f'_{i + 1}', Lm * (i / n - 0.03), Lm * ((i + 1) / n + 0.03)) for i in range(n)]
    for tail, xa_, xb_ in spans:
        q = np.array([to_px(x, y) for x in np.linspace(xa_, xb_, 9) for y in (-2.0, ymax)])
        m = 0.02 * (q[:, 0].max() - q[:, 0].min()) + 6
        x0, x1 = int(max(0, q[:, 0].min() - m)), int(min(W0, q[:, 0].max() + m))
        y0, y1 = int(max(0, q[:, 1].min() - m)), int(min(H0, q[:, 1].max() + m))
        if x1 - x0 < 8 or y1 - y0 < 8:
            continue
        k = min(kmax, width / (x1 - x0))
        big = cv2.resize(img[y0:y1, x0:x1], None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
        out.append((tail, big, (x0, y0, x1, y1), k))
    return out


def put(img, text, org, scale=0.5, color=(0, 255, 255)):
    cv2.putText(img, text, org, 0, scale, (0, 0, 0), 3, cv2.LINE_AA); cv2.putText(img, text, org, 0, scale, color, 1, cv2.LINE_AA)


def draw_parts(pb, parts, Kv, rv, tv, big):
    """置いた部品 1 つずつの輪郭（黄）・線（水色）・番号を絵 pb に描く（parts_* の絵）。big は拡大の絵（番号の字を大きくする）"""
    hh, ww = pb.shape[:2]
    for q in parts:
        T = np.array(q['tris'], float).reshape(-1, 3, 3)
        if len(T):
            cs, _ = cv2.findContours(render_mask(T, Kv, rv, tv, (ww, hh), ss=1).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            cv2.drawContours(pb, cs, -1, (0, 255, 255), 1, cv2.LINE_AA)
        for sg in np.array(q['wires'], float).reshape(-1, 2, 3):
            e = project(sg, Kv, rv, tv)
            cv2.line(pb, tuple(int(round(v)) for v in e[0]), tuple(int(round(v)) for v in e[1]), (255, 255, 0), 1, cv2.LINE_AA)
        u, v = project([q['at']], Kv, rv, tv)[0]
        if 0 <= u < ww and 0 <= v < hh:
            put(pb, str(q['n']), (int(u) + 4, int(v) - 4), 0.5 if big else 0.4, (255, 255, 255))


#: 範囲を切った絵（--span）の長辺の上限（px）と、拡大の倍率の上限
SPAN_MAX = 1600
SPAN_KMAX = 8.0
#: 置いた部品の輪郭が写真の影絵の外に出る面積の割合で、知らせる境（浮き・位置のずれの見当。数は知らせるだけで、試験や組み立ては止めない）
OUT_FRAC_WARN = 0.25
#: 輪郭の面積がこの画素数に満たない部品（細いアンテナなど）は割合を測らない
OUT_FRAC_MIN_PX = 20


def parse_span(text):
    """--span a,b（艦尾からの m）→ (a, b)"""
    try:
        a_, b_ = [float(v) for v in text.split(',')]
    except ValueError:
        raise SystemExit(f'--span {text}：a,b（艦尾からの m の 2 つの数）で書く')
    if not a_ < b_:
        raise SystemExit(f'--span {text}：a は b より小さく')
    return a_, b_


#: ブロック 1 つずつの絵（--per-block）の長辺（px）
BLOCK_MAX = 800
#: ブロックの前後に足す余白（m）
BLOCK_PAD_M = 0.5


def block_rows(plan, H=None):
    """plan のブロックごとの名前・艦尾からの m の範囲・高さの範囲（段なら段の高さの最小〜最大。無ければ 0〜H か 0〜30）"""
    rows = []
    for i, b in enumerate(plan.get('blocks', [])):
        ys = [l['y'] for l in b.get('levels', []) if isinstance(l.get('y'), (int, float))]
        rows.append({'i': i, 'name': b.get('name', f'block{i}'), 'x': list(b['x']), 'ymin': min(ys) if ys else 0.0, 'ymax': max(ys) if ys else float(H or 30)})
    return rows


def block_region(new, K, rv, tv, size, x, half, y=(-2.0, 60.0)):
    """ブロックの x の範囲（艦尾からの m）で切った帯を写真に写した領域（x の範囲 × 高さ y × 左右 ±half の箱の 8 隅の凸包）"""
    pts = [plan_to_model(new, [xx, yy, zz]) for xx in x for yy in y for zz in (-half, half)]
    uv = project(pts, K, rv, tv)
    m = np.zeros((size[1], size[0]), np.uint8)
    cv2.fillConvexPoly(m, cv2.convexHull(np.round(uv).astype(np.int32)), 1)
    return m > 0


def iou_or_none(a, b):
    return None if not (a | b).any() else round(iou(a, b), 3)


def span_view(img, to_px, span, ymin, ymax, n=1, max_px=None):
    """艦尾からの m の範囲 span と高さの範囲 ymin〜ymax だけを写真から切り出し、長辺（n 枚縦に重ねる絵なら重ねた後の長辺）が
    SPAN_MAX px 以内になる倍率で拡大する。to_px(艦尾からの m, 高さ) は写真の元の画素。返り値：(拡大した絵, 切り出しの箱, 倍率)"""
    if not ymin < ymax:
        raise SystemExit(f'--ymin {ymin:g} は --ymax {ymax:g} より小さく')
    H0, W0 = img.shape[:2]
    q = np.array([to_px(x, y) for x in np.linspace(span[0], span[1], 9) for y in (ymin, ymax)])
    m = 0.02 * (q[:, 0].max() - q[:, 0].min()) + 6
    x0, x1 = int(max(0, q[:, 0].min() - m)), int(min(W0, q[:, 0].max() + m))
    y0, y1 = int(max(0, q[:, 1].min() - m)), int(min(H0, q[:, 1].max() + m))
    if x1 - x0 < 8 or y1 - y0 < 8:
        raise SystemExit(f'--span {span[0]:g},{span[1]:g}（高さ {ymin:g}〜{ymax:g}）が写真の外')
    k = min(SPAN_KMAX, (max_px or SPAN_MAX) / max(x1 - x0, (y1 - y0) * n))
    return cv2.resize(img[y0:y1, x0:x1], None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC), (x0, y0, x1, y1), k


def part_out_fracs(parts, K, rv, tv, Mc, size, Lm_of):
    """置いた部品 1 つずつの輪郭を写真に写し、写真の影絵 Mc の外に出る面積の割合（out_frac）を出す。
    枠（size）に入る輪郭だけを数える。面積が OUT_FRAC_MIN_PX に満たない（線だけの部品を含む）物の out_frac は None。
    甲板の上で影の中に入る物は 0 になるので、0 は合っている証拠にならない（浮き・位置のずれを見つける目安）"""
    rows = []
    for q in parts:
        T = np.array(q['tris'], float).reshape(-1, 3, 3)
        area = out = 0
        if len(T):
            m = render_mask(T, K, rv, tv, size)
            area, out = int(m.sum()), int((m & ~Mc).sum())
        rows.append({'n': q['n'], 'id': q['id'], 'x_m': round(Lm_of(q['at']), 1), 'area_px': area, 'out_px': out,
                     'out_frac': round(out / area, 3) if area >= OUT_FRAC_MIN_PX else None})
    return rows


def print_out_fracs(pid, rows, file=None):
    file = file or sys.stderr
    print(f'{pid}：部品のはみ出し（写した輪郭のうち写真の影絵の外に出る面積の割合 out_frac。甲板の上で影の中に入る物は 0 になるので、0 は合っている証拠にならない。'
          f'面積 {OUT_FRAC_MIN_PX} px 未満は測らない）', file=file)
    print('  番号  部品  艦尾から m  面積 px  out_frac', file=file)
    for r in rows:
        v = '-' if r['out_frac'] is None else f'{r["out_frac"]:.3f}' + (' ←' if r['out_frac'] > OUT_FRAC_WARN else '')
        print(f'  {r["n"]:>4}  {r["id"]}  {r["x_m"]:>8.1f}  {r["area_px"]:>7}  {v}', file=file)
    warns = []
    for r in rows:
        if r['out_frac'] is not None and r['out_frac'] > OUT_FRAC_WARN:
            warns.append(f'{pid}：部品 {r["n"]}（{r["id"]}）の輪郭の {r["out_frac"]:.0%} が影絵の外（{OUT_FRAC_WARN} 超え。浮き・位置のずれの見当）')
            print(warns[-1], file=file)
    return warns


def draw_scale(big, to_big, Lm, ymax, fine, xspan=None):
    """艦尾からの m（縦の線）と水線からの高さ（横の線）の目盛を絵に重ねる。to_big(x, y) は絵の画素。
    5 m ごとに濃い線、10 m ごと（高さは 5 m ごと）に数字。fine なら 1 m ごとの薄い線も引く（拡大用）"""
    lay = big.copy()
    P = lambda x, y: tuple(int(round(v)) for v in to_big(x, y))
    xs = np.arange(0, math.floor(Lm) + 1)
    for x in xs:
        five = x % 5 == 0
        if five or fine:
            cv2.line(lay, P(x, 0), P(x, ymax), (0, 255, 255) if five else (0, 200, 0), 1, cv2.LINE_AA)
        else:
            cv2.line(lay, P(x, 0), P(x, 0.8), (0, 200, 0), 1, cv2.LINE_AA)
    for y in range(0, int(ymax) + 1):
        five = y % 5 == 0
        if five or fine:
            pts = np.array([P(x, y) for x in np.linspace(0, Lm, 25)], np.int32)
            cv2.polylines(lay, [pts], False, (255, 255, 0) if five else (200, 120, 0), 1, cv2.LINE_AA)
    out = cv2.addWeighted(big, 0.45, lay, 0.55, 0)
    Hb, Wb = out.shape[:2]
    # 前後の数字：線の上の端と水線の下。高さの数字：10 m ごとの縦の線の右（全体の絵は艦尾・中央・艦首の 3 か所に 5 m ごと）
    for x in xs[::5] if fine else xs[::10]:
        for u, v in (P(x, ymax), P(x, -1.2)):
            if 0 <= u < Wb - 24:
                put(out, str(int(x)), (u + 3, min(Hb - 4, max(14, v + 5))))
    cols = [x for x in xs if x % 10 == 0] if fine else sorted({0, int(round(Lm / 20)) * 10, int(Lm // 10) * 10})
    if fine and xspan:  # 範囲を切った絵：範囲の中の 5 m ごと（長い範囲は 10 m ごと）に高さの数字
        step = 5 if xspan[1] - xspan[0] <= 40 else 10
        cols = [x for x in xs if x % step == 0 and xspan[0] <= x <= xspan[1]] or [int(round((xspan[0] + xspan[1]) / 2))]
    for x in cols:
        for y in range(1 if fine else 5, int(ymax) + 1, 1 if fine else 5):
            u, v = P(x, y)
            if 0 <= u < Wb - 24 and 12 <= v < Hb:
                put(out, str(y), (u + 3, v - 2), 0.5 if y % 5 == 0 else 0.4, (255, 255, 0))
    return out


def out_of_repo(path):
    """写真・衛星画像・それを写した絵はリポジトリに入れない。置き場がリポジトリの中なら止める"""
    return hs.out_of_repo(path, ROOT)


def cmd_grid(a):
    """写真に、艦尾からの m と水線からの高さの目盛を重ねた絵（全体と、前後に 3 分けした拡大）を書く。上部構造の段の前後と高さを読むのに使う。
    plan の checks にその写真の点が 4 個以上あれば、点から解いた向きで目盛を写す（透視も入る。目盛は --z の面に置く）。
    点が無ければ --stern・--bow（水線の上の 2 点の画素）から、まっすぐな目盛を引く（透視を見ないので、艦の端で 1 m ほどずれる）"""
    out = out_of_repo(a.out)
    if a.ymin is not None and not a.span:
        raise SystemExit('--ymin は --span と一緒に使う（--span が無い絵は今までどおり）')
    if a.span:
        parse_span(a.span)
    img = cv2.imread(os.path.join(a.photos, a.cls, f'{a.photo}.jpg'))
    if img is None:
        raise SystemExit(f'{a.photo}：写真が無い')
    H0, W0 = img.shape[:2]
    plan_path = os.path.join(ROOT, 'profiles/plan', f'{a.cls}.json')
    plan = json.load(open(plan_path, encoding='utf-8')) if os.path.exists(plan_path) else {}
    ck = next((c for c in plan.get('checks', []) if c['photo'] == a.photo), None)
    ships = json.load(open(os.path.join(ROOT, 'profiles/holo/ships.json'), encoding='utf-8'))
    ship = next((x for x in ships if x['id'] == a.cls), None)
    if ship is None:
        raise SystemExit(f'{a.cls}：ships.json に無い')
    Lm = plan.get('length_m') or ship['L']
    if a.stern or a.bow:
        if not (a.stern and a.bow):
            raise SystemExit('--stern と --bow は両方書く')
        st = np.array([float(v) for v in a.stern.split(',')]); bw = np.array([float(v) for v in a.bow.split(',')])
        bx = float(a.bow_x) if a.bow_x is not None else Lm
        e = (bw - st) / np.linalg.norm(bw - st); k = np.linalg.norm(bw - st) / bx
        up = np.array([e[1], -e[0]]); up = -up if up[1] > 0 else up
        to_px = lambda x, y: st + e * x * k + up * y * k
        ymax = float(a.ymax) if a.ymax else 45.0
        how = f'--stern・--bow からのまっすぐな目盛（透視を見ない。艦の端で 1 m ほどずれる）。{k:.2f} px/m'
    else:
        if ck is None or len(ck['keypoints']) < 4:
            raise SystemExit(f'{a.photo}：plan の checks に点が 4 個以上無い。--stern u,v --bow u,v（水線の上の 2 点の画素。--bow-x でその点の艦尾からの m）を書く')
        holo_data()
        new = export(a.cls, 'new', parts=False)
        if ck.get('size') and list(ck['size']) != [W0, H0]:
            raise SystemExit(f'{a.photo}：写真の大きさ {W0}x{H0} が checks の size {ck["size"]} と違う')
        M = cv2.imread(os.path.join(a.photos, a.cls, f'{a.photo}_mask.png'), 0)
        fr = solve_check(ck, new, ships_plan(a.cls), y_scale_of(a.cls), (W0, H0), largest(M > 127) if M is not None else None)
        K = full_K(fr); z = float(a.z)
        to_px = lambda x, y: project([plan_to_model(new, [x, y, z])], K, fr['rv'], fr['tv'])[0]
        ymax = float(a.ymax) if a.ymax else math.ceil(new['H']) + 2.0
        az, el = view_of(fr['rv'], fr['tv'])
        how = f'読んだ点 {len(ck["keypoints"])} 個から解いた向き（方位 {az}°・仰角 {el}°、点のずれ {fr["err"] / fr["sc"]:.1f} px）。目盛は z={z:g} m の面'
    print(how)
    for tail, big, box, k in zoom_views(img, to_px, Lm, ymax):
        f = lambda x, y, box=box, k=k: (np.asarray(to_px(x, y)) - [box[0], box[1]]) * k
        path = os.path.join(out, f'grid_{a.cls}_{a.photo}{tail}.jpg')
        cv2.imwrite(path, draw_scale(big, f, Lm, ymax, fine=bool(tail)), [cv2.IMWRITE_JPEG_QUALITY, 88])
        print(path, f'{k:.2f} 倍')
    if a.span:
        sp = parse_span(a.span)
        ymin = float(a.ymin) if a.ymin is not None else -2.0
        big, box, k = span_view(img, to_px, sp, ymin, ymax)
        f = lambda x, y, box=box, k=k: (np.asarray(to_px(x, y)) - [box[0], box[1]]) * k
        path = os.path.join(out, f'grid_{a.cls}_{a.photo}_span.jpg')
        cv2.imwrite(path, draw_scale(big, f, Lm, ymax, fine=True, xspan=sp), [cv2.IMWRITE_JPEG_QUALITY, 88])
        print(path, f'{k:.2f} 倍（艦尾から {sp[0]:g}〜{sp[1]:g} m・高さ {ymin:g}〜{ymax:g} m）')
    if a.per_block:
        for b in block_rows(plan, ymax):
            sp = (max(0.0, b['x'][0] - BLOCK_PAD_M), min(Lm, b['x'][1] + BLOCK_PAD_M))
            ymn, ymx = max(-2.0, b['ymin'] - 1.0), min(ymax, b['ymax'] + 1.5)
            try:
                big, box, k = span_view(img, to_px, sp, ymn, ymx, max_px=BLOCK_MAX)
            except SystemExit as e:
                print(f'ブロック {b["i"]}（{b["name"]}）：写真の外で飛ばした', file=sys.stderr); continue
            f = lambda x, y, box=box, k=k: (np.asarray(to_px(x, y)) - [box[0], box[1]]) * k
            path = os.path.join(out, f'grid_{a.cls}_{a.photo}_blk{b["i"]:02d}.jpg')
            cv2.imwrite(path, draw_scale(big, f, Lm, ymx, fine=True, xspan=sp), [cv2.IMWRITE_JPEG_QUALITY, 88])
            print(path, f'ブロック {b["i"]}（{b["name"]}）艦尾から {b["x"][0]:g}〜{b["x"][1]:g} m・{k:.2f} 倍')


#: Esri World Imagery Wayback のタイルの置き場（版・ズーム・行・列）
SAT_URL = 'https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/{v}/{z}/{y}/{x}'


#: タイルが無い（404）とき、取れる最大のズームを探して下げていく下限。このズームまでは調べ、これより下は調べない（艦の平面図に使える解像度でない）
SAT_ZOOM_FLOOR = 15


def tile_path(tdir, version, z, y, x):
    return os.path.join(tdir, f'{version}_{z}_{y}_{x}.jpg')


def fetch_tile(version, z, y, x, f):
    """タイル 1 枚を f に取る（subprocess.run の curl。試験では subprocess.run を差し替える）。返り値：(HTTP の番号, curl の標準エラー)。200 でなければ f は残さない"""
    r = subprocess.run(['curl', '-sS', '-L', '-m', '40', '-o', f, '-w', '%{http_code}', SAT_URL.format(v=version, z=z, y=y, x=x)], capture_output=True, text=True)
    code = r.stdout.strip()
    if code != '200' and os.path.exists(f):
        os.remove(f)  # エラーの本文を、取れたタイルとして残さない
    return code, r.stderr.strip()


def tile_xy(lat, lon, z):
    N = 2 ** z
    return int((lon + 180) / 360 * N), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N)


def probe_center_tile(tdir, version, lat, lon, z, floor=SAT_ZOOM_FLOOR):
    """取り始める前に、指定の版・ズームで中心のタイル 1 枚が取れるかを確かめる（版によっては場所ごとにズーム 19 などが無く、5×5 枚を取ってから分かって手戻りになるため）。
    取れれば None（中心のタイルは tdir に残り、取り直さない）。HTTP 404 のときだけ「タイルが無い」と扱い、ズームを 1 つずつ下げて（floor まで。floor より下は調べない）同じ場所の中心のタイルを調べ、取れた最大のズームを探す。
    404 でも 200 でもない番号（403・429・500 など）と、番号の無い失敗（curl の 000 など）は通信の失敗として、その時点で調べるのをやめる（タイルが無いのかは分からない）。
    返り値：{'code': 指定のズームの HTTP の番号, 'err': curl の標準エラー, 'tile': 'z/y/x', 'max_zoom': 取れた最大のズーム か None, 'tried': [(ズーム, 番号)…],
    'failed': 下げて調べる途中の通信の失敗 (ズーム, 番号, curl の標準エラー) か None}"""
    x, y = tile_xy(lat, lon, z)
    f = tile_path(tdir, version, z, y, x)
    if os.path.exists(f) and os.path.getsize(f) >= 500:
        return None
    code, err = fetch_tile(version, z, y, x, f)
    if code == '200':
        return None
    res = {'code': code, 'err': err, 'tile': f'{z}/{y}/{x}', 'max_zoom': None, 'tried': [], 'failed': None}
    if code != '404':
        return res  # 通信の失敗（000・403・429・500 など）。タイルが無いのかは分からないので、ズームを下げて調べない
    for zz in range(z - 1, floor - 1, -1):
        xx, yy = tile_xy(lat, lon, zz)
        c, e = fetch_tile(version, zz, yy, xx, tile_path(tdir, version, zz, yy, xx))
        res['tried'].append((zz, c))
        if c == '200':
            res['max_zoom'] = zz
            break
        if c != '404':
            res['failed'] = (zz, c, e)  # 下のズームの有無は分からない。見込みを出さずに止める
            break
    return res


def probe_message(version, z, res, floor=SAT_ZOOM_FLOOR):
    """probe_center_tile が取れなかったときの止める文"""
    if res['code'] != '404':
        how = f'HTTP {res["code"]}' if res['code'].isdigit() and res['code'] != '000' else f'{res["code"]} {res["err"]}'.strip()
        return f'版 {version}・ズーム {z} の中心のタイル {res["tile"]} が取れない（通信の失敗：{how}。タイルの有無は分からない。通信を見直して取り直す）'
    head = f'この版・ズームではタイルが無い：版 {version}・ズーム {z} の中心のタイル {res["tile"]} が取れない（HTTP 404）。'
    if res['max_zoom'] is not None:
        return head + f'取れる最大のズームの見込みは {res["max_zoom"]}（--zoom {res["max_zoom"]}。fetch の資料の表は zoom）。ズームを下げると 1 画素の m は大きくなる'
    if res.get('failed'):
        zz, c, e = res['failed']
        how = f'HTTP {c}' if c.isdigit() and c != '000' else f'{c} {e}'.strip()
        return head + f'ズームを下げて調べる途中、ズーム {zz} で通信の失敗（{how}）。取れる最大のズームは分からない。通信を見直して取り直す'
    if not res['tried']:
        return head + f'ズーム {z} は下げて調べる下限（{floor}）以下なので、下げて調べない。別の版（--version）か場所を試す'
    span = f'{floor}' if z - 1 == floor else f'{z - 1}〜{floor}'  # 下限の 1 つ上から始めたときは 1 枚だけ調べたので「15〜15」と書かない
    return head + f'ズーム {span} も取れない（{"・".join(f"{zz}:{c}" for zz, c in res["tried"])}）。{floor} より下は調べない。別の版（--version）か場所を試す'


def cmd_sat(a):
    """衛星画像（Esri World Imagery Wayback）のタイルを取り、艦の向きに回して、艦尾からの m と中心線からの m の目盛を付けた平面図を書く。
    --stern・--bow（並べた絵の上の画素）を書かなければ、並べた絵に画素の目盛を付けて書く（艦尾と艦首の画素を読むための絵）。
    取ったタイルは置き場の tiles/ に残す（取り直さないため）。置き場はリポジトリの外。画像は公開しない（なぞった値だけを、出典の表示と一緒に使う）"""
    make_sat(a.cls, a.lat, a.lon, a.out, version=a.version, zoom=a.zoom, tiles=a.tiles, stern=a.stern, bow=a.bow, crop=a.crop, ppm=a.ppm)


def make_sat(cls, lat, lon, out, version='20512', zoom='19', tiles='5', stern=None, bow=None, crop=None, ppm=None, tag=''):
    """cmd_sat の本体（fetch からも使う）。tag は絵の名前の cls の後に入れる（同じ艦級の衛星画像が複数あるとき。既定は空で名前は今のまま）"""
    class A: pass
    a = A()
    a.cls, a.lat, a.lon, a.version, a.zoom, a.tiles, a.stern, a.bow, a.crop, a.ppm = cls, lat, lon, version, zoom, tiles, stern, bow, crop, ppm
    out = out_of_repo(out)
    z, n = int(a.zoom), int(a.tiles)
    N = 2 ** z
    tx = (a.lon + 180) / 360 * N
    ty = (1 - math.asinh(math.tan(math.radians(a.lat))) / math.pi) / 2 * N
    cx, cy, h = int(tx), int(ty), n // 2
    tdir = os.path.join(out, 'tiles'); os.makedirs(tdir, exist_ok=True)
    bad = probe_center_tile(tdir, a.version, a.lat, a.lon, z)  # 5×5 枚を取り始める前に、中心の 1 枚で版・ズームのタイルの有無を見る
    if bad:
        raise SystemExit(probe_message(a.version, z, bad))
    mos = np.zeros((n * 256, n * 256, 3), np.uint8)
    for j in range(n):
        for i in range(n):
            x, y = cx - h + i, cy - h + j
            f = tile_path(tdir, a.version, z, y, x)
            if not os.path.exists(f) or os.path.getsize(f) < 500:
                code, err = fetch_tile(a.version, z, y, x, f)
                if code != '200':
                    raise SystemExit(f'タイル {z}/{y}/{x}（版 {a.version}）が取れない（{code} {err}）')
            t = cv2.imread(f)
            if t is None:
                raise SystemExit(f'タイル {f} が画像でない')
            mos[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256] = t
    gsd = 156543.03392804097 * math.cos(math.radians(a.lat)) / N  # 1 画素の m（緯度で縮む）
    px0 = ((tx - (cx - h)) * 256, (ty - (cy - h)) * 256)  # 指定した緯度・経度の画素
    print(f'版 {a.version}・ズーム {z}・{n}×{n} 枚。1 画素 {gsd:.3f} m。指定の点は画素 ({px0[0]:.0f}, {px0[1]:.0f})')
    if not (a.stern and a.bow):
        if a.stern or a.bow:
            raise SystemExit('--stern と --bow は両方書く')
        big = cv2.resize(mos, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
        lay = big.copy()
        for v in range(0, n * 256, 50):
            c = (0, 255, 255) if v % 250 == 0 else (0, 200, 0)
            cv2.line(lay, (v * 2, 0), (v * 2, n * 512), c, 1); cv2.line(lay, (0, v * 2), (n * 512, v * 2), c, 1)
        big = cv2.addWeighted(big, 0.6, lay, 0.4, 0)
        for v in range(0, n * 256, 250):
            for w in range(0, n * 256, 250):
                put(big, f'{v},{w}', (v * 2 + 3, w * 2 + 14), 0.45)
        cv2.drawMarker(big, (int(px0[0] * 2), int(px0[1] * 2)), (0, 0, 255), cv2.MARKER_CROSS, 24, 2)
        path = os.path.join(out, f'sat_{a.cls}{tag}_mosaic.jpg')
        cv2.imwrite(path, big, [cv2.IMWRITE_JPEG_QUALITY, 90])
        print(path, '（目盛は並べた絵の画素。絵は 2 倍。艦尾と艦首の先の画素を読んで --stern x,y --bow x,y を付けてもう一度）')
        return
    ships = json.load(open(os.path.join(ROOT, 'profiles/holo/ships.json'), encoding='utf-8'))
    ship = next((x for x in ships if x['id'] == a.cls), None)
    if ship is None:
        raise SystemExit(f'{a.cls}：ships.json に無い')
    st = np.array([float(v) for v in a.stern.split(',')]); bw = np.array([float(v) for v in a.bow.split(',')])
    Lpx = float(np.linalg.norm(bw - st)); Lmeas = Lpx * gsd
    e = (bw - st) / Lpx; sv = np.array([-e[1], e[0]])  # 艦首の向きと、右舷の向き（絵の上で時計回りに 90°）
    xa_, xb_ = ([float(v) for v in a.crop.split(',')] if a.crop else (-10.0, Lmeas + 10.0))
    ppm = float(a.ppm) if a.ppm else (24.0 if a.crop else 8.0)
    zh = ship['B'] / 2 + 12
    Wo, Ho = int(round((xb_ - xa_) * ppm)), int(round(2 * zh * ppm))
    u0, v0, k = -xa_ * ppm, zh * ppm, 1 / (ppm * gsd)
    Mx = np.array([[e[0] * k, sv[0] * k, st[0] - (e[0] * u0 + sv[0] * v0) * k], [e[1] * k, sv[1] * k, st[1] - (e[1] * u0 + sv[1] * v0) * k]])
    img = cv2.warpAffine(mos, Mx, (Wo, Ho), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderValue=(40, 40, 40))
    lay = img.copy()
    U = lambda x: int(round(u0 + x * ppm)); V = lambda zz: int(round(v0 + zz * ppm))
    for x in range(int(math.ceil(xa_)), int(xb_) + 1):
        if x % 5 == 0:
            cv2.line(lay, (U(x), 0), (U(x), Ho), (0, 255, 255), 1)
        else:
            cv2.line(lay, (U(x), 0), (U(x), 8), (0, 200, 0), 1); cv2.line(lay, (U(x), Ho - 8), (U(x), Ho), (0, 200, 0), 1)
    for zz in range(-int(zh), int(zh) + 1):
        cv2.line(lay, (0, V(zz)), (Wo, V(zz)), (255, 255, 0) if zz % 5 == 0 else (200, 120, 0), 1)
    img = cv2.addWeighted(img, 0.6, lay, 0.4, 0)
    cv2.line(img, (0, V(0)), (Wo, V(0)), (0, 0, 255), 1)
    for x in range(int(math.ceil(xa_ / 10)) * 10, int(xb_) + 1, 10 if ppm < 16 else 5):
        put(img, str(x), (U(x) + 3, 22)); put(img, str(x), (U(x) + 3, Ho - 12))
    for zz in range(-int(zh // 5) * 5, int(zh) + 1, 5 if ppm < 16 else 1):
        for u in (4, Wo // 2, Wo - 34):
            put(img, f'{zz:+d}' if zz else '0', (u, V(zz) - 3), 0.5 if zz % 5 == 0 else 0.4, (255, 255, 0))
    path = os.path.join(out, f'sat_{a.cls}{tag}' + (f'_{xa_:g}-{xb_:g}' if a.crop else '') + '.jpg')
    cv2.imwrite(path, img, [cv2.IMWRITE_JPEG_QUALITY, 90])
    plan_path = os.path.join(ROOT, 'profiles/plan', f'{a.cls}.json')
    Lp = json.load(open(plan_path, encoding='utf-8')).get('length_m') if os.path.exists(plan_path) else None
    print(path, f'（{ppm:g} px/m。横が艦尾からの m、縦が中心線からの m で右舷が +（下）。赤が中心線）')
    print(json.dumps({'class': a.cls, 'gsd_m': round(gsd, 3), 'length_measured_m': round(Lmeas, 1), 'length_data_m': ship['L'], **({'length_plan_m': Lp} if Lp else {}),
                      'note': '高い物は斜めに写る分だけずれる。甲板の面の物と屋根の縁の形に使う'}, ensure_ascii=False))


# 警告の要約（holo_checks.WarnLog）の種類の名前
KIND_ROOF, KIND_WALL, KIND_LEFT, KIND_NOTE = '屋根と部品の根元の食い違い', '壁に貼る板の配置', '側面図の名残り', '注に残った直す前の記述'
KIND_FOCAL, KIND_REPROJ, KIND_POINT, KIND_BLOCK, KIND_OUT, KIND_MISSING = '焦点距離が幅の端', '点のずれが写真の幅の 2% 超', '点が形の面から離れる', 'ブロックの重なりが旧より下がる', '部品のはみ出し', '写真・絵を飛ばした'


#: 警告の要約で、同じ写真の中で先に出す種類の順（組み立てが止める物・形の誤りの見当が先。ブロックの重なりの低下は数が多いので最後）
KIND_ORDER = (KIND_REPROJ, KIND_FOCAL, KIND_POINT, KIND_WALL, KIND_ROOF, KIND_MISSING, KIND_OUT, KIND_LEFT, KIND_NOTE, KIND_BLOCK)


def collect_warnings(cls, plan, new):
    """知らせるだけの一覧（止めない）。返り値：{'lines': 標準エラーに出す文, 'items': 警告の要約に載せる [(種類, 件数, 見出しの 1 行)], 'roof': [...], 'leftovers': [...]|None, 'notes': [...], 'wall': [...]}"""
    items = []
    roof = hc.roof_findings(new.get('roof'))
    lines = hc.roof_lines(cls, roof, os.path.join(ROOT, 'profiles/fit', f'{cls}.json'))
    items += [(KIND_ROOF, 1, l) for l in lines]
    if new.get('roof_error'):
        lines.append(f'{cls}：屋根の確かめを飛ばした（{new["roof_error"]}）')
        items.append((KIND_ROOF, 1, lines[-1]))
    wall = hc.wall_panel_lines(cls, new.get('wall_panels'))
    lines += wall
    items += [(KIND_WALL, 1, l) for l in wall]
    left = hc.leftover_rows(new, plan)
    if left:
        ls = hc.leftover_lines(cls, left); lines += ls
        items.append((KIND_LEFT, len(left), ls[0]))
    notes = hc.scan_notes(ROOT, cls)
    if notes:
        ls = hc.note_lines(cls, notes); lines += ls
        items.append((KIND_NOTE, len(notes), ls[0]))
    return {'lines': lines, 'items': items, 'roof': roof, 'leftovers': left, 'notes': notes, 'wall': wall}


def block_overlaps(blocks, new, K, rv, tv, size, up, Mc, mo, mn):
    """ブロックごとに、そのブロックの x の範囲で切った上部の重なり（旧→新）。up は甲板の線より上、Mc は写真の影絵、mo・mn は旧・新の影絵"""
    half = new['B'] / 2
    rows = []
    for b in blocks:
        reg = block_region(new, K, rv, tv, size, b['x'], half, (-2.0, new['H'] + 3)) & up
        rows.append({'i': b['i'], 'name': b['name'], 'x': b['x'], 'old': iou_or_none(mo & reg, Mc & reg), 'new': iou_or_none(mn & reg, Mc & reg)})
    return rows


def print_block_rows(pid, rows):
    print(f'{pid}：ブロックごとの上部の重なり（そのブロックの x の範囲で切った上部。旧→新。新が旧より悪い所に ←）', file=sys.stderr)
    worse = []
    for r in rows:
        o, n = r['old'], r['new']
        mark = ' ←' if o is not None and n is not None and n < o else ''
        f = lambda v: '-' if v is None else f'{v:.3f}'
        print(f'  {r["i"]:>2}  x {r["x"][0]:g}〜{r["x"][1]:g}  {f(o)}→{f(n)}{mark}  {r["name"]}', file=sys.stderr)
        if mark:
            worse.append((o - n, f'ブロック {r["i"]}（{r["name"]}）が {f(o)}→{f(n)}'))
    return worse


def parts_table(parts, K, rv, tv, size, fracs):
    """置いた部品ごとに、写真の元の画素での原点（根元）と輪郭（面の影を輪郭に取り、線は外接の囲みだけ）"""
    W, H = size
    fr = {f['n']: f for f in fracs}
    out = []
    for q in parts:
        T = np.array(q['tris'], float).reshape(-1, 3, 3)
        u, v = project([q['at']], K, rv, tv)[0]
        pts, cons = [], []
        if len(T):
            m = render_mask(T, K, rv, tv, (W, H), ss=1).astype(np.uint8)
            cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            for c in sorted(cs, key=cv2.contourArea, reverse=True)[:4]:
                ap = cv2.approxPolyDP(c, 1.5, True).reshape(-1, 2)
                cons.append([[int(a), int(b)] for a, b in ap[:48]]); pts += [(int(a), int(b)) for a, b in c.reshape(-1, 2)]
        for sg in np.array(q['wires'], float).reshape(-1, 2, 3):
            pts += [tuple(e) for e in project(sg, K, rv, tv)]
        bb = [round(float(min(p[0] for p in pts)), 1), round(float(min(p[1] for p in pts)), 1), round(float(max(p[0] for p in pts)), 1), round(float(max(p[1] for p in pts)), 1)] if pts else None
        f = fr.get(q['n'], {})
        out.append({'n': q['n'], 'id': q['id'], 'origin_px': [round(float(u), 1), round(float(v), 1)], 'bbox_px': bb, 'contours_px': cons,
                    'area_px': f.get('area_px'), 'out_frac': f.get('out_frac')})
    return out


def write_tables(outdir, cls, pr, warn, blocks):
    """check --out の表：parts_table_<艦級>.json・.tsv（部品ごとの写した原点と輪郭 px）、pr_<艦級>.md（PR の本文に貼る表と警告）"""
    if pr['photos']:
        with open(os.path.join(outdir, f'parts_table_{cls}.json'), 'w', encoding='utf-8') as f:
            json.dump({'class': cls, 'unit': '写真の元の画素', 'photos': pr['photos']}, f, ensure_ascii=False, indent=1)
        rows = ['photo\tn\tid\torigin_u\torigin_v\tbbox_u0\tbbox_v0\tbbox_u1\tbbox_v1\tarea_px\tout_frac\tcontour']
        for pid, d in pr['photos'].items():
            for q in d['parts']:
                bb = q['bbox_px'] or ['', '', '', '']
                rows.append('\t'.join(str(v) for v in [pid, q['n'], q['id'], *q['origin_px'], *bb, q['area_px'] if q['area_px'] is not None else '',
                                                    q['out_frac'] if q['out_frac'] is not None else '', ';'.join(' '.join(f'{u},{v}' for u, v in c) for c in q['contours_px'])]))
        with open(os.path.join(outdir, f'parts_table_{cls}.tsv'), 'w', encoding='utf-8') as f:
            f.write('\n'.join(rows) + '\n')
    md = [f'<!-- check --out が書いた表（{cls}）。PR の本文に貼る -->']
    for pid, d in pr['photos'].items():
        md += ['', f'**{pid}：置いた部品の写り（写真 {d["size"][0]}×{d["size"][1]} px の元の画素。原点は根元、囲みは輪郭の外接）**', '',
               hc.md_table(['番号', '部品', '原点 (u, v)', '囲み (u0, v0)–(u1, v1)', '幅×高さ', 'out_frac'],
                           [[q['n'], q['id'], f'({q["origin_px"][0]:g}, {q["origin_px"][1]:g})',
                             f'({q["bbox_px"][0]:g}, {q["bbox_px"][1]:g})–({q["bbox_px"][2]:g}, {q["bbox_px"][3]:g})' if q['bbox_px'] else '-',
                             f'{q["bbox_px"][2] - q["bbox_px"][0]:.0f}×{q["bbox_px"][3] - q["bbox_px"][1]:.0f}' if q['bbox_px'] else '-',
                             '-' if q['out_frac'] is None else q['out_frac']] for q in d['parts']])]
    if pr['blocks']:
        pids = list(pr['blocks'])
        md += ['', '**ブロックごとの上部の重なり（旧→新。そのブロックの x の範囲で切った上部）**', '',
               hc.md_table(['ブロック', 'x (m)'] + pids, [[f'{b["i"]} {b["name"]}', f'{b["x"][0]:g}〜{b["x"][1]:g}'] + [_cell(pr['blocks'][pid], b['i']) for pid in pids] for b in blocks])]
    if warn['lines']:
        md += ['', '**警告（止めない）**', ''] + ['- ' + l.strip() for l in warn['lines']]
    with open(os.path.join(outdir, f'pr_{cls}.md'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(md) + '\n')
    print(f'表を書いた：{outdir}/pr_{cls}.md・parts_table_{cls}.json・.tsv', file=sys.stderr)


def _cell(rows, i):
    r = next((x for x in rows if x['i'] == i), None)
    if r is None: return '-'
    f = lambda v: '-' if v is None else f'{v:.3f}'
    return f'{f(r["old"])}→{f(r["new"])}' + (' ←' if r['old'] is not None and r['new'] is not None and r['new'] < r['old'] else '')


def cmd_leftovers(a):
    """段にした艦級の、側面図の押し出しの名残り（段・甲板・船体・部品のどれにも由来せず、clear に掛からず残った柱）を一覧にする。知らせるだけ"""
    holo_data()
    plan = json.load(open(os.path.join(ROOT, 'profiles/plan', f'{a.cls}.json'), encoding='utf-8'))
    new = export(a.cls, 'new')
    for l in hc.leftover_lines(a.cls, hc.leftover_rows(new, plan)):
        print(l)


def cmd_notes(a):
    """plan・fit の note に残った直す前の記述（「置いていない」「置かない」「作らない」）を一覧にする。艦級を書かなければ plan・fit のある全艦級。知らせるだけ"""
    classes = a.cls or sorted({f[:-5] for k in ('plan', 'fit') for f in os.listdir(os.path.join(ROOT, 'profiles', k)) if f.endswith('.json')})
    for c in classes:
        for l in hc.note_lines(c, hc.scan_notes(ROOT, c)):
            print(l)


def cmd_check(a):
    holo_data()
    plan_path = os.path.join(ROOT, 'profiles/plan', f'{a.cls}.json')
    plan = json.load(open(plan_path, encoding='utf-8'))
    src = {s['id']: s for s in plan['sources']}
    # 数は画面と同じ形（部品＝装備の形を置いた形）で測る。--no-parts は部品を外した形で測って絵を出す（数が下がったとき、
    # 上部構造の形のせいか、部品の位置のせいかを切り分ける。書き込む数には使わないので --write とは併せない）
    if a.no_parts and a.write:
        raise SystemExit('--no-parts（部品を外した形）と --write（数の書き込み）は併せて使わない')
    if a.out:
        a.out = out_of_repo(a.out)  # 写真を写した絵（cmp・big・diff・parts）をリポジトリの中に書かない
    span = parse_span(a.span) if a.span else None
    if (span or a.ymin is not None or a.ymax is not None) and not a.out:
        raise SystemExit('--span・--ymin・--ymax は絵（--out）の範囲を切る引数なので、--out と一緒に使う')
    if (a.ymin is not None or a.ymax is not None) and not span:
        raise SystemExit('--ymin・--ymax は --span と一緒に使う')
    if a.per_block and not a.out:
        raise SystemExit('--per-block は絵（--out）を切る引数なので、--out と一緒に使う')
    old, new = export(a.cls, 'old'), export(a.cls, 'new', parts=not a.no_parts)
    # 知らせるだけの一覧（止めない）：屋根と部品の根元の食い違い・側面図の名残り・注に残った直す前の記述
    warn = collect_warnings(a.cls, plan, new)
    for l in warn['lines']:
        print(l, file=sys.stderr)
    log = hc.WarnLog(order=KIND_ORDER)  # 最後に警告の要約を出すために、出した警告を覚える（上の文は出し済みなので show=False）
    for kind, count, text in warn['items']:
        log.add(kind, None, text, count, show=False)
    pr = {'photos': {}, 'blocks': {}}
    blocks = block_rows(plan, new['H'])
    # 点の at の高さは側面図の高さ（points の値）。y_scale があれば掛けて実際の高さにする（profile の上の点は実際の高さのまま）
    ysc = y_scale_of(a.cls)
    sp = ships_plan(a.cls)
    To, Tn = clip_water(old['T']), clip_water(new['T'])
    if a.out and new.get('parts'):
        print('部品の番号（parts_* の絵）：' + '、'.join(f'{q["n"]}={q["id"]}（艦尾から {model_to_plan(new, q["at"])[0]:.1f} m・高さ {q["at"][1]:.1f}・z {q["at"][2]:g}）' for q in new['parts']), file=sys.stderr)
    results = []
    for ck in plan.get('checks', []):
        pid = ck['photo']
        if a.photo and pid != a.photo:
            continue
        jpg = os.path.join(a.photos, a.cls, f'{pid}.jpg')
        img = cv2.imread(jpg)
        M = cv2.imread(os.path.join(a.photos, a.cls, f'{pid}_mask.png'), 0)
        if img is None or M is None:
            log.add(KIND_MISSING, pid, f'{pid}：写真か影絵が無い（{jpg}）'); continue
        M = largest(M > 127)
        H0, W0 = M.shape
        if ck.get('size') and list(ck['size']) != [W0, H0]:
            raise SystemExit(f'{pid}：写真の大きさ {W0}x{H0} が checks の size {ck["size"]} と違う（点の画素がずれる）')
        kp = ck['keypoints']
        if len(kp) < MIN_KEYPOINTS:
            raise SystemExit(f'{pid}：点が {len(kp)} 個（{MIN_KEYPOINTS} 個以上要る）')
        fr = solve_check(ck, new, sp, ysc, (W0, H0), M)
        K, rv, tv, err, obj, pixc = fr['K'], fr['rv'], fr['tv'], fr['err'], fr['obj'], fr['pixc']
        x0, y0, x1, y1, sc, Wc, Hc, flo, fhi = fr['x0'], fr['y0'], fr['x1'], fr['y1'], fr['sc'], fr['Wc'], fr['Hc'], fr['flo'], fr['fhi']
        f_px = K[0, 0] / sc
        fov = math.degrees(2 * math.atan(W0 / 2 / f_px))
        at_edge = f_px < flo * 1.01 or f_px > fhi * 0.99
        Mc = cv2.resize(M[y0:y1, x0:x1].astype(np.uint8), (Wc, Hc), interpolation=cv2.INTER_NEAREST) > 0
        rows = deck_rows(new, K, rv, tv, Wc)
        up = np.arange(Hc)[:, None] < (rows[None, :] - 2)
        r = {'photo': pid}
        # 1 m が何画素か（艦首と艦尾の写りの間の長さ ÷ 全長）。輪郭のずれを m にする
        ends = project([[new['xa'], 0, 0], [new['xb'], 0, 0]], K, rv, tv)
        ppm = float(np.linalg.norm(ends[1] - ends[0])) / (new['xb'] - new['xa'])
        for name, T in (('old', To), ('new', Tn)):
            m = render_mask(T, K, rv, tv, (Wc, Hc))
            r[name] = {'iou': round(iou(m, Mc), 3), 'upper_iou': round(iou(m & up, Mc & up), 3)}
            g = contour_gap(m, Mc, up)
            if g is not None:
                r[name]['contour_m'] = round(g / ppm, 2)
        az, el = view_of(rv, tv)
        res_px = np.linalg.norm(project(obj, K, rv, tv) - np.asarray(pixc), axis=1) / sc
        r['worst'] = [[kp[i]['what'], round(float(res_px[i]), 1)] for i in np.argsort(-res_px)[:3]]
        r['max_px'] = round(float(res_px.max()), 1)
        # 焦点距離を変えて（0.8〜1.25 倍、画角の幅の中）向きを解き直し、新−旧の上部の差の幅を見る。
        # 符号が保てない写真（差が焦点の決め方で正にも負にもなる）は、良くなった・悪くなったの判断に使わない
        deltas = []
        for k in SENS_F:
            fk = min(max(K[0, 0] * k, flo * sc * 1.0001), fhi * sc * 0.9999)
            try:
                Kk, rvk, tvk, _ = solve_pose(obj, pixc, ((W0 / 2 - x0) * sc, (H0 / 2 - y0) * sc), (fk * 0.999, fk * 1.001), ck.get('hint'))
            except RuntimeError:
                continue  # この焦点では hint に合う向きが無い
            rk = deck_rows(new, Kk, rvk, tvk, Wc)
            upk = np.arange(Hc)[:, None] < (rk[None, :] - 2)
            mo, mn = render_mask(To, Kk, rvk, tvk, (Wc, Hc)), render_mask(Tn, Kk, rvk, tvk, (Wc, Hc))
            deltas.append(iou(mn & upk, Mc & upk) - iou(mo & upk, Mc & upk))
        deltas.append(r['new']['upper_iou'] - r['old']['upper_iou'])
        lo, hi = round(min(deltas), 3) + 0.0, round(max(deltas), 3) + 0.0  # + 0.0 で -0.0 を 0.0 にする
        r['delta_upper'] = [lo, hi]
        # 符号は書いた（0.001 に丸めた）幅で決める。組み立ての確かめ（scripts/holo.mjs）と同じ。丸めて 0 になる差は符号を持たない
        r['sign_stable'] = bool(lo > 0 or hi < 0)
        if r['max_px'] > W0 * 0.02:
            log.add(KIND_REPROJ, pid, f'{pid}：一番悪い点のずれ {r["max_px"]} px が写真の幅の 2% を超える（組み立てで止まる）。点を読み直す')
        r.update(reproj_px=round(err / sc, 1), view={'az_deg': az, 'el_deg': el}, f_px=round(f_px), fov_deg=round(fov, 1))
        if at_edge:
            log.add(KIND_FOCAL, pid, f'{pid}：焦点距離が幅の端（画角 {fov:.1f}°）。点を見直す')
        # 細部ごとの重なり：ブロックごとに、そのブロックの x の範囲で切った上部の重なり（旧→新）
        brow = block_overlaps(blocks, new, K, rv, tv, (Wc, Hc), up, Mc, render_mask(To, K, rv, tv, (Wc, Hc)), render_mask(Tn, K, rv, tv, (Wc, Hc)))
        pr['blocks'][pid] = brow
        if brow:
            worse = print_block_rows(pid, brow)
            if worse:  # 数が多いので、要約には 1 行（件数と一番下がった物）だけ
                log.add(KIND_BLOCK, pid, f'{pid}：旧より下がったブロック {len(worse)} 個（一番下がった：{max(worse, key=lambda w: w[0])[1]}）。表は上のブロックごとの重なり', len(worse), show=False)
        results.append(r)
        print(json.dumps(r, ensure_ascii=False))
        # 置いた部品のはみ出し（新しい出力。標準エラーへ。上の数・--write の値には入れない）
        if new.get('parts'):
            for t in print_out_fracs(pid, part_out_fracs(new['parts'], K, rv, tv, Mc, (Wc, Hc), lambda at: model_to_plan(new, at)[0])):
                log.add(KIND_OUT, pid, t, show=False)
        if a.write:
            ck.pop('contour_m', None); ck.pop('old_contour_m', None)  # 輪郭が取れなかったときに古い数を残さない
            ck.update(iou=r['new']['iou'], upper_iou=r['new']['upper_iou'], old_iou=r['old']['iou'], old_upper_iou=r['old']['upper_iou'],
                      **({'contour_m': r['new']['contour_m'], 'old_contour_m': r['old']['contour_m']} if 'contour_m' in r['new'] and 'contour_m' in r['old'] else {}),
                      reproj_px=r['reproj_px'], max_px=r['max_px'], delta_upper=r['delta_upper'], sign_stable=r['sign_stable'], f_px=r['f_px'], fov_deg=r['fov_deg'], pose='keypoints', shape=new['shape'])
            src[pid].setdefault('view', {}).update(r['view'])
        if a.out:
            os.makedirs(a.out, exist_ok=True)
            base = cv2.resize(img[y0:y1, x0:x1], (Wc, Hc))
            panels = []
            orig = base.copy()
            for p in pixc:
                cv2.circle(orig, (int(p[0]), int(p[1])), 5, (0, 255, 255), 2)
            for q in project(obj, K, rv, tv):
                cv2.drawMarker(orig, (int(q[0]), int(q[1])), (0, 0, 255), cv2.MARKER_CROSS, 12, 2)
            panels.append(orig)
            for name, T, col in (('old', To, (120, 120, 255)), ('new', Tn, (90, 200, 255))):
                sh = shade(T, K, rv, tv, base, col)
                mix = cv2.addWeighted(base, 0.45, sh, 0.55, 0)
                cs, _ = cv2.findContours(Mc.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
                cv2.drawContours(mix, cs, -1, (255, 255, 255), 2, cv2.LINE_AA)
                pts = np.stack([np.arange(Wc), rows], 1).astype(np.int32)
                cv2.polylines(mix, [pts], False, (0, 255, 255), 1)
                t = f"{name}: IoU {r[name]['iou']:.3f} / upper {r[name]['upper_iou']:.3f}"
                cv2.putText(mix, t, (8, 26), 0, .8, (0, 0, 0), 4); cv2.putText(mix, t, (8, 26), 0, .8, (255, 255, 255), 1)
                panels.append(mix)
            cv2.imwrite(os.path.join(a.out, f'cmp_{a.cls}_{pid}.jpg'), np.vstack(panels), [cv2.IMWRITE_JPEG_QUALITY, 85])
            # 大きい絵（幅 2400）：上は写真、下は写真に新しい立体の面（半透明）と輪郭（黄）、写真の影絵の輪郭（白）を重ねたもの。細部の位置を目で見る
            kb = 2400 / Wc
            Wb, Hb = 2400, int(round(Hc * kb))
            Kb = K.copy(); Kb[:2] *= kb
            bb = cv2.resize(img[y0:y1, x0:x1], (Wb, Hb), interpolation=cv2.INTER_CUBIC)
            mix = cv2.addWeighted(bb, 0.6, shade(Tn, Kb, rv, tv, bb, (90, 200, 255)), 0.4, 0)
            bb = bb.copy()
            for i, (p, q) in enumerate(zip(pixc, project(obj, K, rv, tv))):  # 上の絵に、読んだ点（黄の丸）と立体の点の写り（赤の十字）と番号
                cv2.circle(bb, (int(p[0] * kb), int(p[1] * kb)), 7, (0, 255, 255), 1, cv2.LINE_AA)
                cv2.drawMarker(bb, (int(q[0] * kb), int(q[1] * kb)), (0, 0, 255), cv2.MARKER_CROSS, 14, 1)
                cv2.putText(bb, str(i), (int(p[0] * kb) + 8, int(p[1] * kb) - 8), 0, 0.5, (0, 255, 255), 1)
            mb = render_mask(Tn, Kb, rv, tv, (Wb, Hb)).astype(np.uint8)
            cs, _ = cv2.findContours(mb, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            cv2.drawContours(mix, cs, -1, (0, 255, 255), 1, cv2.LINE_AA)
            cs, _ = cv2.findContours(cv2.resize(Mc.astype(np.uint8), (Wb, Hb), interpolation=cv2.INTER_NEAREST), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            cv2.drawContours(mix, cs, -1, (255, 255, 255), 1, cv2.LINE_AA)
            # 食い違いの絵：立体だけにある所を赤、写真の影絵だけにある所を青（上は旧、下は新）。どこで数を落としているかを見る
            Mb = cv2.resize(Mc.astype(np.uint8), (Wb, Hb), interpolation=cv2.INTER_NEAREST) > 0
            diffs = []
            for T in (To, Tn):
                mm = render_mask(T, Kb, rv, tv, (Wb, Hb))
                dimg = (bb * 0.5).astype(np.uint8)
                dimg[mm & ~Mb] = (60, 60, 255); dimg[Mb & ~mm] = (255, 120, 60)
                diffs.append(dimg)
            # 部品の写りの絵：置いた部品 1 つずつの輪郭（黄）と線（水色）、番号（配置の順）。全体と、前後に 3 分けした拡大。写真の装備と位置が合うかを見る
            if new.get('parts'):
                Kf = full_K(fr); Lmm = plan.get('length_m') or (new['xb'] - new['xa'])
                to_px = lambda x, y: project([plan_to_model(new, [x, y, 0])], Kf, rv, tv)[0]
                for tail, pb, box, kz in zoom_views(img, to_px, Lmm, new['H'] + 2):
                    Kv = view_K(Kf, box, kz); hh, ww = pb.shape[:2]
                    draw_parts(pb, new['parts'], Kv, rv, tv, bool(tail))
                    cv2.imwrite(os.path.join(a.out, f'parts_{a.cls}_{pid}{tail}.jpg'), pb, [cv2.IMWRITE_JPEG_QUALITY, 88])
            # 注に書く px の数：部品ごとの、写した原点と輪郭（写真の元の画素）。表で出す（手で数えて注に書かない）
            if new.get('parts'):
                pr['photos'][pid] = {'size': [W0, H0], 'parts': parts_table(new['parts'], full_K(fr), rv, tv, (W0, H0),
                                                                              part_out_fracs(new['parts'], K, rv, tv, Mc, (Wc, Hc), lambda at: model_to_plan(new, at)[0]))}
            # ブロック 1 つずつの絵（長辺 800 px ほど）：食い違いの絵（旧・新を縦に）と、部品の写り
            if a.per_block:
                Kf = full_K(fr); Lmm = plan.get('length_m') or (new['xb'] - new['xa'])
                to_px = lambda x, y: project([plan_to_model(new, [x, y, 0])], Kf, rv, tv)[0]
                for b in blocks:
                    sp_ = (max(0.0, b['x'][0] - BLOCK_PAD_M), min(Lmm, b['x'][1] + BLOCK_PAD_M))
                    ymn_, ymx_ = max(-2.0, b['ymin'] - 1.0), min(new['H'] + 2, b['ymax'] + 1.5)
                    try:
                        pb, box, kz = span_view(img, to_px, sp_, ymn_, ymx_, n=2, max_px=BLOCK_MAX)
                    except SystemExit:
                        log.add(KIND_MISSING, pid, f'{pid}：ブロック {b["i"]}（{b["name"]}）は写真の外で飛ばした'); continue
                    Kv = view_K(Kf, box, kz); hh, ww = pb.shape[:2]
                    Mv = cv2.resize(M[box[1]:box[3], box[0]:box[2]].astype(np.uint8), (ww, hh), interpolation=cv2.INTER_NEAREST) > 0
                    dd = []
                    for T in (To, Tn):
                        mm = render_mask(T, Kv, rv, tv, (ww, hh))
                        dimg = (pb * 0.5).astype(np.uint8)
                        dimg[mm & ~Mv] = (60, 60, 255); dimg[Mv & ~mm] = (255, 120, 60)
                        dd.append(dimg)
                    cv2.imwrite(os.path.join(a.out, f'diff_{a.cls}_{pid}_blk{b["i"]:02d}.jpg'), np.vstack(dd), [cv2.IMWRITE_JPEG_QUALITY, 85])
                    if new.get('parts'):
                        pb2, box2, kz2 = span_view(img, to_px, sp_, ymn_, ymx_, max_px=BLOCK_MAX)
                        draw_parts(pb2, new['parts'], view_K(Kf, box2, kz2), rv, tv, True)
                        cv2.imwrite(os.path.join(a.out, f'parts_{a.cls}_{pid}_blk{b["i"]:02d}.jpg'), pb2, [cv2.IMWRITE_JPEG_QUALITY, 88])
            cv2.imwrite(os.path.join(a.out, f'big_{a.cls}_{pid}.jpg'), np.vstack([bb, mix]), [cv2.IMWRITE_JPEG_QUALITY, 85])
            cv2.imwrite(os.path.join(a.out, f'diff_{a.cls}_{pid}.jpg'), np.vstack(diffs), [cv2.IMWRITE_JPEG_QUALITY, 85])
            if span:
                # 範囲を切った絵（--span）：その範囲だけを長辺 1600 px 以内で。丸ごとの絵は上のまま
                Kf = full_K(fr); Lmm = plan.get('length_m') or (new['xb'] - new['xa'])
                to_px = lambda x, y: project([plan_to_model(new, [x, y, 0])], Kf, rv, tv)[0]
                ymn = float(a.ymin) if a.ymin is not None else -2.0
                ymx = float(a.ymax) if a.ymax is not None else new['H'] + 2
                if new.get('parts'):
                    pb, box, kz = span_view(img, to_px, span, ymn, ymx)
                    draw_parts(pb, new['parts'], view_K(Kf, box, kz), rv, tv, True)
                    cv2.imwrite(os.path.join(a.out, f'parts_{a.cls}_{pid}_span.jpg'), pb, [cv2.IMWRITE_JPEG_QUALITY, 88])
                pb, box, kz = span_view(img, to_px, span, ymn, ymx, n=2)  # 旧・新の 2 枚を縦に重ねる
                Kv = view_K(Kf, box, kz); hh, ww = pb.shape[:2]
                Mv = cv2.resize(M[box[1]:box[3], box[0]:box[2]].astype(np.uint8), (ww, hh), interpolation=cv2.INTER_NEAREST) > 0
                dd = []
                for T in (To, Tn):
                    mm = render_mask(T, Kv, rv, tv, (ww, hh))
                    dimg = (pb * 0.5).astype(np.uint8)
                    dimg[mm & ~Mv] = (60, 60, 255); dimg[Mv & ~mm] = (255, 120, 60)
                    dd.append(dimg)
                cv2.imwrite(os.path.join(a.out, f'diff_{a.cls}_{pid}_span.jpg'), np.vstack(dd), [cv2.IMWRITE_JPEG_QUALITY, 85])
    # 確かめの点が形の面（部品そのものは数えない）から離れている距離。精密にした艦級は 0.5 m を超えると組み立て（npm test・公開）が止まる
    far = sorted((k for k in new.get('kp', []) if k['gap'] > POINT_TOL and (not a.photo or k['photo'] == a.photo)), key=lambda k: -k['gap'])
    for k in far:
        log.add(KIND_POINT, k['photo'], f'{k["photo"]}：点「{k["what"]}」が形の面から {k["gap"]:.2f} m 離れている（{POINT_TOL} m まで。形の角か縁に取り直す）')
    # 形（profile）を読んだ写真（checks の shape_from）は、その形の確かめの平均から外す
    shape_from = {c['photo'] for c in plan.get('checks', []) if c.get('shape_from')}
    for r in results:
        if r['photo'] in shape_from:
            r['shape_from'] = True
    results = [r for r in results if r['photo'] not in shape_from]
    if results:
        n = len(results)
        mo = sum(r['old']['upper_iou'] for r in results) / n; mn = sum(r['new']['upper_iou'] for r in results) / n
        fo = sum(r['old']['iou'] for r in results) / n; fn = sum(r['new']['iou'] for r in results) / n
        worse = [r['photo'] for r in results if r['new']['upper_iou'] < r['old']['upper_iou'] or r['new']['iou'] < r['old']['iou']]
        print(json.dumps({'class': a.cls, 'photos': n, 'iou_old': round(fo, 3), 'iou_new': round(fn, 3),
                          'upper_old': round(mo, 3), 'upper_new': round(mn, 3), 'worse': worse}, ensure_ascii=False))
    if a.out:
        write_tables(a.out, a.cls, pr, warn, blocks)
    if a.write:
        with open(plan_path, 'w', encoding='utf-8') as f:
            f.write(dump_plan(plan))
        holo_data()
    log.print_summary()  # 警告の要約（長い出力の最後。見落とさないため）


def cmd_at(a):
    """写真の画素と、立体の座標（艦尾からの m・水線からの実際の高さ・z）を行き来する。段の前後と高さを読む・置く物の写る所を先に見るのに使う。
    向きは plan の checks のその写真の点から解く（check と同じ解き方。点が古い・少ないと当てにならないので、先に点を読み直す）。
    --px u,v …：その画素が、z = --z の縦の面（艦の前後に平行な面。右舷が +）の上にあるとして、艦尾からの m と高さを出す。
                手前の舷の壁の上の物は、その壁の z を与える（z を 1 m 違えると、仰角 10° の写真で高さが約 0.18 m ずれる）
    --m x,y,z …：その座標が写る画素を出す"""
    holo_data()
    new = export(a.cls, 'new', parts=False)
    pp = os.path.join(ROOT, 'profiles/plan', f'{a.cls}.json')
    if not os.path.exists(pp) or not any(c['photo'] == a.photo for c in json.load(open(pp, encoding='utf-8')).get('checks', [])):
        raise SystemExit(f'{a.cls}：plan の checks に写真 {a.photo} が無い（向きを解けない）')
    plan, ck, img = load_check(a.cls, a.photo, a.photos)
    if len(ck.get('keypoints', [])) < 4:
        raise SystemExit(f'{a.photo}：checks の点が 4 個に足りない（向きを解けない）')
    M = cv2.imread(os.path.join(a.photos, a.cls, f'{a.photo}_mask.png'), 0)
    fr = solve_check(ck, new, ships_plan(a.cls), y_scale_of(a.cls), (img.shape[1], img.shape[0]), largest(M > 127) if M is not None else None)
    K = full_K(fr)
    pr = lambda q: project([plan_to_model(new, q)], K, fr['rv'], fr['tv'])[0]
    nums = lambda t, n: [float(v) for v in t.split(',')] if len(t.split(',')) == n else (_ for _ in ()).throw(SystemExit(f'{t}：数が {n} 個でない'))
    rows = []
    z = float(a.z)
    Lm = plan.get('length_m') or 100.0
    for t in a.px or []:
        u, v = nums(t, 2)
        r = least_squares(lambda q: pr([q[0], q[1], z]) - np.array([u, v]), [Lm / 2, 8.0])
        rows.append({'px': [u, v], 'z': z, 'x_m': round(float(r.x[0]), 2), 'y_m': round(float(r.x[1]), 2), 'miss_px': round(float(np.hypot(*r.fun)), 2)})
    for t in a.m or []:
        x, y, zz = nums(t, 3)
        u, v = pr([x, y, zz])
        rows.append({'m': [x, y, zz], 'px': [round(float(u), 1), round(float(v), 1)]})
    print(f'向き：点 {len(ck["keypoints"])} 個、点のずれ {fr["err"]:.1f} px（枠の画素）', file=sys.stderr)
    print(json.dumps(rows, ensure_ascii=False, indent=0))


def dump_plan(plan):
    """plan を読みやすく書く（1 段目の鍵ごとに改行、並びは 1 行）"""
    lines = ['{']
    keys = list(plan.keys())
    for i, k in enumerate(keys):
        v = plan[k]
        tail = ',' if i < len(keys) - 1 else ''
        if isinstance(v, list) and v and isinstance(v[0], dict):
            lines.append(f' {json.dumps(k)}: [')
            lines += [f'  {json.dumps(x, ensure_ascii=False)}' + (',' if j < len(v) - 1 else '') for j, x in enumerate(v)]
            lines.append(' ]' + tail)
        else:
            lines.append(f' {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}{tail}')
    lines.append('}')
    return '\n'.join(lines) + '\n'


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    m = sub.add_parser('mask'); m.add_argument('photo'); m.add_argument('mask'); m.set_defaults(fn=cmd_mask)
    p = sub.add_parser('points'); p.add_argument('cls'); p.set_defaults(fn=cmd_points)
    g = sub.add_parser('suggest'); g.add_argument('cls'); g.add_argument('photo'); g.add_argument('--photos', required=True)
    g.add_argument('--out', default='/tmp/holo-suggest'); g.add_argument('--az'); g.add_argument('--el'); g.add_argument('--block'); g.set_defaults(fn=cmd_suggest)
    y = sub.add_parser('yscale'); y.add_argument('cls'); y.add_argument('--photos', required=True); y.set_defaults(fn=cmd_yscale)
    c = sub.add_parser('check'); c.add_argument('cls'); c.add_argument('--photos', required=True); c.add_argument('--photo')
    c.add_argument('--out'); c.add_argument('--no-parts', action='store_true'); c.add_argument('--write', action='store_true')
    c.add_argument('--span'); c.add_argument('--ymin'); c.add_argument('--ymax'); c.add_argument('--per-block', action='store_true'); c.set_defaults(fn=cmd_check)
    gr = sub.add_parser('grid'); gr.add_argument('cls'); gr.add_argument('--photo', required=True); gr.add_argument('--photos', required=True); gr.add_argument('--out', required=True)
    gr.add_argument('--z', default='0'); gr.add_argument('--ymax'); gr.add_argument('--stern'); gr.add_argument('--bow'); gr.add_argument('--bow-x'); gr.add_argument('--span'); gr.add_argument('--ymin'); gr.add_argument('--per-block', action='store_true'); gr.set_defaults(fn=cmd_grid)
    fe = sub.add_parser('fetch'); fe.add_argument('cls'); fe.add_argument('--photos', required=True); fe.add_argument('--sat'); fe.add_argument('--pdf-dir'); fe.add_argument('--only'); fe.add_argument('--prepare', action='store_true'); fe.set_defaults(fn=cmd_fetch)
    st = sub.add_parser('sat'); st.add_argument('cls'); st.add_argument('--lat', type=float, required=True); st.add_argument('--lon', type=float, required=True); st.add_argument('--out', required=True)
    st.add_argument('--version', default='20512'); st.add_argument('--zoom', default='19', help=f'ズーム（既定 19）。指定のズームの中心のタイルが 404 なら、1 つずつ下げて {SAT_ZOOM_FLOOR} まで（{SAT_ZOOM_FLOOR} を含み、それより下は調べない）取れる最大のズームを探す'); st.add_argument('--tiles', default='5'); st.add_argument('--stern'); st.add_argument('--bow')
    st.add_argument('--crop'); st.add_argument('--ppm'); st.set_defaults(fn=cmd_sat)
    lf = sub.add_parser('leftovers'); lf.add_argument('cls'); lf.set_defaults(fn=cmd_leftovers)
    nt = sub.add_parser('notes'); nt.add_argument('cls', nargs='*'); nt.set_defaults(fn=cmd_notes)
    at = sub.add_parser('at'); at.add_argument('cls'); at.add_argument('--photo', required=True); at.add_argument('--photos', required=True)
    at.add_argument('--z', default='0'); at.add_argument('--px', nargs='*'); at.add_argument('--m', nargs='*'); at.set_defaults(fn=cmd_at)
    a = ap.parse_args(); a.fn(a)


if __name__ == '__main__':
    main()
