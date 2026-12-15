"""艦級の立体を、面の前後を正しく比べて描く（npm test とは別。部分を拡大して、段のつながり・部品の埋まりや浮きを目で見る）。

画面の立体はヘッドレスの Chrome では回らず細部が見えない。深さで並べて塗るだけの絵（holo_fit.py の重ね絵）は、大きい三角形で前後を
間違えて縞や突き出た板に見えることがある。この道具は画素ごとに奥行きを比べる。

使い方（リポジトリの直下で）:
  python3 profiles/tools/holo_view.py <艦級> <絵.jpg> <方位,仰角,x,y,z,幅> [<方位,仰角,x,y,z,幅> …] [--no-parts] [--old]
      方位は艦首の正面が 0・右舷の真横が 90・艦尾が 180・左舷が 270（holo_fit.py の view と同じ）、仰角は上から見下ろす角（度）。
      x・y・z は絵の中心（艦尾からの m・水線からの高さ・右舷が + の z）、幅は絵の横に入る長さ（m）。向きを並べると縦に並べて 1 枚にする。
      --no-parts は部品を外した形、--old は平面を付けない形（前の形）
  例：python3 profiles/tools/holo_view.py CN-cls-055 /tmp/v.jpg 60,20,108,14,0,40 300,25,108,14,0,40
"""
import argparse, math, os, sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import holo_fit as H  # noqa: E402


def render(T, az, el, c, span, W=1200, Hh=800):
    """三角形 T（立体の座標）を、方位 az・仰角 el の向きから平行に写して、奥行きを比べながら描く。c は絵の中心、span は横の長さ（m）"""
    a, e = math.radians(az), math.radians(el)
    dv = np.array([math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)])  # 艦から見たカメラの向き
    r = np.cross(-dv, [0, 1, 0]); r /= np.linalg.norm(r)
    u = np.cross(r, -dv)
    s = W / span
    P = T - np.asarray(c, float)
    X = P @ r * s + W / 2; Y = Hh / 2 - P @ u * s; D = P @ dv
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ln = np.linalg.norm(n, axis=1); ok = ln > 1e-9
    n[ok] /= ln[ok, None]
    L = np.array([0.3, 0.8, 0.5]); L /= np.linalg.norm(L)
    lam = np.abs(n @ dv) * 0.35 + np.abs(n @ L) * 0.55 + 0.12
    zb = np.full((Hh, W), -1e9); img = np.full((Hh, W), 30, np.uint8)
    for i in np.nonzero(ok)[0]:
        x, y, z = X[i], Y[i], D[i]
        x0, x1 = int(max(0, math.floor(x.min()))), int(min(W - 1, math.ceil(x.max())))
        y0, y1 = int(max(0, math.floor(y.min()))), int(min(Hh - 1, math.ceil(y.max())))
        if x0 > x1 or y0 > y1:
            continue
        den = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(den) < 1e-12:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        w0 = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / den
        w1 = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / den
        w2 = 1 - w0 - w1
        zz = w0 * z[0] + w1 * z[1] + w2 * z[2]
        sub = zb[y0:y1 + 1, x0:x1 + 1]
        m = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6) & (zz > sub + 1e-4)
        sub[m] = zz[m]; img[y0:y1 + 1, x0:x1 + 1][m] = int(min(255, 50 + 190 * lam[i]))
    return img


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cls'); ap.add_argument('out'); ap.add_argument('views', nargs='+')
    ap.add_argument('--no-parts', action='store_true'); ap.add_argument('--old', action='store_true')
    a = ap.parse_args()
    H.holo_data()
    d = H.export(a.cls, 'old' if a.old else 'new', parts=not a.no_parts)
    ims = []
    for v in a.views:
        try:
            az, el, x, y, z, span = (float(t) for t in v.split(','))
        except ValueError:
            raise SystemExit(f'向き（{v}）が 方位,仰角,x,y,z,幅 でない')
        if not span > 0:
            raise SystemExit(f'向き（{v}）の幅が正の数でない')
        im = render(d['T'], az, el, H.plan_to_model(d, [x, y, z]), span)
        t = f'az {az:g} el {el:g}  x {x:g} y {y:g} z {z:g}  {span:g} m'
        cv2.putText(im, t, (8, 22), 0, 0.6, 0, 3); cv2.putText(im, t, (8, 22), 0, 0.6, 255, 1)
        ims.append(im)
    cv2.imwrite(a.out, np.vstack(ims), [cv2.IMWRITE_JPEG_QUALITY, 88])
    print(a.out, f'三角形 {len(d["T"])}・{len(ims)} 枚')


if __name__ == '__main__':
    main()
