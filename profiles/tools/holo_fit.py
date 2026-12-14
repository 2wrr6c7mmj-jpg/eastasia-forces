"""艦級の立体（旧：平面なし・新：profiles/plan/<艦級>.json あり）が写真と合っているかを数で確かめる（npm test とは別）。

写真の向きは、立体に依らない点（側面図の上の点・衛星画像で測った点）を写真の上で 6 点以上とり、PnP で決める。
影絵の重なりが良くなる向きを探す方式は、向きが形の誤りを打ち消す方へずれるので使わない（設計 §5.1）。

使い方（リポジトリの直下で）:
  python3 profiles/tools/holo_fit.py mask <写真.jpg> <影絵.png>
      写真から艦の影絵を切り出す（rembg の isnet-general-use。一番大きい塊だけ残す）。もやや隣の艦で崩れたら手で直す
  python3 profiles/tools/holo_fit.py points <艦級>
      向きを決める点の候補（艦尾からの m・高さ・右舷が + の z）を出す
  python3 profiles/tools/holo_fit.py check <艦級> --photos <写真の置き場> [--out <絵の置き場>] [--write]
      plan の checks の各写真について、点から向きを決め、旧・新の立体の影絵を同じ向きで写真の影絵と比べる。
      写真は <置き場>/<艦級>/<出典の id>.jpg、影絵は同じ名の _mask.png（写真・影絵はリポジトリに入れない）。
      --write で plan の checks の数（iou・upper_iou・old_iou・old_upper_iou・reproj_px）を書き直す。
      --out に、写真・旧・新を同じ向きで重ねた絵（cmp_<艦級>_<出典の id>.jpg）を置く

数:
  iou       水面より上の影絵の重なり（写真の影絵と立体の影絵の 交わり÷合わせ）
  upper_iou 甲板の線（中心線の甲板の高さを写真に写した線）より上だけの重なり。上部構造の形を見る
  reproj_px 点の写り（PnP の結果）と写真の上の点のずれの平均（画素）。大きければ点の取り違えを疑う
"""
import argparse, json, math, os, subprocess, sys, tempfile

import cv2
import numpy as np
from scipy.optimize import least_squares

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
WORK = 1000  # 比べる解像度（写真の艦の切り出しの幅を 1000 px にそろえる）


# ---------- 立体を組む（node） ----------

def export(cid, which):
    with tempfile.NamedTemporaryFile(suffix='.json', delete=False) as f:
        path = f.name
    subprocess.run(['node', os.path.join(HERE, 'holo_export.mjs'), cid, which, path], check=True, cwd=ROOT, stdout=subprocess.DEVNULL)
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


#: 写真の水平の画角の幅（度）。望遠の空撮でも 3° より狭くはならず、40° より広い写真は使わない（歪みが大きい）
FOV_DEG = (3.0, 60.0)
#: 向きを決める点の最少の数
MIN_KEYPOINTS = int(os.environ.get("HOLO_MIN_KP", 8))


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


def cmd_points(a):
    d = export(a.cls, 'new')
    print('側面図の点（艦尾からの m・高さ・z）。z は中心線 0、右舷 +')
    for k, p in d['points'].items():
        print(f'  {k:10s}', [round(v, 2) for v in model_to_plan(d, p)])
    print('上の輪郭（艦尾からの m → 一番高い所の y）:')
    print('  ' + ' '.join(f'{model_to_plan(d, [x, 0, 0])[0]:.0f}:{y:.1f}' for x, y in d['top'][::2]))


def holo_data():
    """plan/ を ships.json に付け直す（export が ships.json の plan で組むため）"""
    subprocess.run([sys.executable, os.path.join(HERE, 'holo_data.py')], check=True, cwd=ROOT, stdout=subprocess.DEVNULL)


def cmd_check(a):
    holo_data()
    plan_path = os.path.join(ROOT, 'profiles/plan', f'{a.cls}.json')
    plan = json.load(open(plan_path, encoding='utf-8'))
    src = {s['id']: s for s in plan['sources']}
    old, new = export(a.cls, 'old'), export(a.cls, 'new')
    To, Tn = clip_water(old['T']), clip_water(new['T'])
    results = []
    for ck in plan.get('checks', []):
        pid = ck['photo']
        if a.photo and pid != a.photo:
            continue
        jpg = os.path.join(a.photos, a.cls, f'{pid}.jpg')
        img = cv2.imread(jpg)
        M = cv2.imread(os.path.join(a.photos, a.cls, f'{pid}_mask.png'), 0)
        if img is None or M is None:
            print(f'{pid}：写真か影絵が無い（{jpg}）', file=sys.stderr); continue
        M = largest(M > 127)
        H0, W0 = M.shape
        if ck.get('size') and list(ck['size']) != [W0, H0]:
            raise SystemExit(f'{pid}：写真の大きさ {W0}x{H0} が checks の size {ck["size"]} と違う（点の画素がずれる）')
        kp = ck['keypoints']
        if len(kp) < MIN_KEYPOINTS:
            raise SystemExit(f'{pid}：点が {len(kp)} 個（{MIN_KEYPOINTS} 個以上要る）')
        obj = [plan_to_model(new, p['at']) for p in kp]
        pix = [p['px'] for p in kp]
        # 艦の周りを切り出して WORK 幅にそろえる（数は切り出しの中で測る）
        ys, xs = np.where(M)
        pad = 30
        x0, x1 = max(0, xs.min() - pad), min(W0, xs.max() + pad)
        y0, y1 = max(0, ys.min() - pad), min(H0, ys.max() + pad)
        sc = WORK / (x1 - x0)
        Wc, Hc = WORK, int(round((y1 - y0) * sc))
        pixc = [[(u - x0) * sc, (v - y0) * sc] for u, v in pix]
        flo, fhi = f_range(W0)
        K, rv, tv, err = solve_pose(obj, pixc, ((W0 / 2 - x0) * sc, (H0 / 2 - y0) * sc), (flo * sc, fhi * sc), ck.get('hint'))
        f_px = K[0, 0] / sc
        fov = math.degrees(2 * math.atan(W0 / 2 / f_px))
        at_edge = f_px < flo * 1.01 or f_px > fhi * 0.99
        Mc = cv2.resize(M[y0:y1, x0:x1].astype(np.uint8), (Wc, Hc), interpolation=cv2.INTER_NEAREST) > 0
        rows = deck_rows(new, K, rv, tv, Wc)
        up = np.arange(Hc)[:, None] < (rows[None, :] - 2)
        r = {'photo': pid}
        for name, T in (('old', To), ('new', Tn)):
            m = render_mask(T, K, rv, tv, (Wc, Hc))
            r[name] = {'iou': round(iou(m, Mc), 3), 'upper_iou': round(iou(m & up, Mc & up), 3)}
        az, el = view_of(rv, tv)
        res_px = np.linalg.norm(project(obj, K, rv, tv) - np.asarray(pixc), axis=1) / sc
        r['worst'] = [[kp[i]['what'], round(float(res_px[i]), 1)] for i in np.argsort(-res_px)[:3]]
        r.update(reproj_px=round(err / sc, 1), view={'az_deg': az, 'el_deg': el}, f_px=round(f_px), fov_deg=round(fov, 1))
        if at_edge:
            print(f'{pid}：焦点距離が幅の端（画角 {fov:.1f}°）。点を見直す', file=sys.stderr)
        results.append(r)
        print(json.dumps(r, ensure_ascii=False))
        if a.write:
            ck.update(iou=r['new']['iou'], upper_iou=r['new']['upper_iou'], old_iou=r['old']['iou'], old_upper_iou=r['old']['upper_iou'],
                      reproj_px=r['reproj_px'], f_px=r['f_px'], fov_deg=r['fov_deg'], pose='keypoints', shape=new['shape'])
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
    if results:
        n = len(results)
        mo = sum(r['old']['upper_iou'] for r in results) / n; mn = sum(r['new']['upper_iou'] for r in results) / n
        fo = sum(r['old']['iou'] for r in results) / n; fn = sum(r['new']['iou'] for r in results) / n
        worse = [r['photo'] for r in results if r['new']['upper_iou'] < r['old']['upper_iou'] or r['new']['iou'] < r['old']['iou']]
        print(json.dumps({'class': a.cls, 'photos': n, 'iou_old': round(fo, 3), 'iou_new': round(fn, 3),
                          'upper_old': round(mo, 3), 'upper_new': round(mn, 3), 'worse': worse}, ensure_ascii=False))
    if a.write:
        with open(plan_path, 'w', encoding='utf-8') as f:
            f.write(dump_plan(plan))
        holo_data()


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
    c = sub.add_parser('check'); c.add_argument('cls'); c.add_argument('--photos', required=True); c.add_argument('--photo')
    c.add_argument('--out'); c.add_argument('--write', action='store_true'); c.set_defaults(fn=cmd_check)
    a = ap.parse_args(); a.fn(a)


if __name__ == '__main__':
    main()
