#!/usr/bin/env python3
"""模型の説明書の塗装図（側面・平面）から、艦の線を数にする道具（Blender の立体の入力を作る。作業場だけで使う）。

図は著作物なので、リポジトリには入れない。リポジトリに持つのは、この道具が図から読んだ数（入力の JSON）だけ。
図の置き場は引数で渡す（既定なし）。絵（--out）はリポジトリの外に書く（中なら止める）。

入力の JSON（profiles/tools/blender/input/<艦級>.json）の drawing.views に、図の 1 つずつ（右舷の側面・左舷の側面・平面）の
枠（box：図の画素の x0, y0, x1, y1）と艦首の向き（bow：left・right）を書いておき、

  python3 read_drawing.py calib <入力.json> --image <図.jpg> [--write]
      側面は水線（赤い船底の上の縁）の直線、平面は中心線（両舷の縁の中点）の直線を当て、その傾きで図を回して水平にする。
      艦尾の端と艦首の先の画素（回した後）から縮尺（m／画素）を全長で決める。--write で views に書く
  python3 read_drawing.py grid <入力.json> --image <図.jpg> --view <名> --span a,b [--hmin m] [--hmax m] [--k 3] --out <絵.png>
      図の一部を拡大し、艦尾からの m（1 m ごと、5 m ごとに濃い線）と、水線からの高さ（側面）・中心線からの m（平面、右舷が +）の目盛を重ねる。
      目で段の角・部品の位置を読むための絵（リポジトリの外に書く）
  python3 read_drawing.py auto <入力.json> --image <図.jpg> [--write]
      船体の線を自動で拾う：平面の甲板の縁の半幅（両舷の縁）、側面の灰色の塗りの上の端（sheer）・影の上の端（top。甲板の上の物も含む）・船底（keel、赤の下の端）。
      0.5 m ごとに並べ、--write で drawing.auto に書く（手で直す値は入力の hull に書き、auto は書き換えない）

座標：x は艦尾の端からの m（艦首が +）、h は水線からの高さ（m）、z は中心線からの m（右舷が +）。
"""
import argparse, json, math, os, re, sys

import cv2
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.realpath(__file__))
ROOT = os.path.realpath(os.path.join(HERE, '..', '..', '..'))


def out_of_repo(path):
    p = os.path.realpath(path)
    if p == ROOT or p.startswith(ROOT + os.sep):
        sys.exit(f'図を写した絵をリポジトリの中（{path}）に書かない')
    return path


def dump(inp, path):
    """入力の JSON を書く（数の並びは 1 行にまとめ、差分を読みやすくする）"""
    s = json.dumps(inp, ensure_ascii=False, indent=1)
    s = re.sub(r'\[[^\[\]{}"]*\]', lambda m: re.sub(r'\s+', ' ', m.group(0)).replace('[ ', '[').replace(' ]', ']'), s)
    open(path, 'w', encoding='utf-8').write(s + '\n')


def load_img(path):
    return np.asarray(Image.open(path).convert('RGB')).astype(np.int32)


def silhouette(im, box, edges=False):
    """枠の中で、紙の地（明るく色の無い所）を枠の 4 隅から塗りつぶし、残りを艦の影とする（線で閉じた白い上部構造は残る）。
    edges（図の flood が edges）なら枠の縁の明るい所すべてから塗る（引き出しの線と枠で囲まれた地を影に数えない）"""
    x0, y0, x1, y1 = box
    a = im[y0:y1, x0:x1]
    mx, mn = a.max(2), a.min(2)
    light = ((mn > 215) & (mx - mn < 30)).astype(np.uint8)
    h, w = light.shape
    m = np.zeros((h + 2, w + 2), np.uint8)
    seeds = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    if edges:
        seeds += [(x, y) for x in range(0, w, 4) for y in (0, h - 1)] + [(x, y) for y in range(0, h, 4) for x in (0, w - 1)]
    for (x, y) in seeds:
        if light[y, x] == 1:
            cv2.floodFill(light, m, (x, y), 2)
    return light != 2


def red_mask(im):
    """船底の赤。明るい赤（052C の図）と暗い赤茶（055 の図、83・10・15 ほど）の両方"""
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    return ((r > 140) & (g < 90) & (b < 90)) | ((r > 60) & (g < 40) & (b < 40) & (r - g > 40))


class View:
    """図の 1 つ。回す角 th（水線・中心線の傾き）、基準の行 c（回した後の水線・中心線の行）、艦尾・艦首の列（回した後）"""
    def __init__(self, v, L):
        self.v = v
        self.th = math.atan(v['line'][0])
        self.cos, self.sin = math.cos(self.th), math.sin(self.th)
        self.c = v['line'][1] * self.cos
        self.us, self.ub = v['stern_u'], v['bow_u']
        self.s = L / abs(self.ub - self.us)
        self.sign = 1 if v['bow'] == 'right' else -1
        self.plan = v['kind'] == 'plan'

    def rot(self, u, v):
        return u * self.cos + v * self.sin, -u * self.sin + v * self.cos

    def unrot(self, u2, v2):
        return u2 * self.cos - v2 * self.sin, u2 * self.sin + v2 * self.cos

    def to_m(self, u, v):
        u2, v2 = self.rot(u, v)
        x = (u2 - self.us) * self.s * self.sign
        h = (self.c - v2) * self.s  # 側面：水線から上が +。平面：図の上が +
        if self.plan and self.v['bow'] == 'right':
            h = -h  # 艦首が右の平面では、図の上は左舷
        return x, h

    def to_px(self, x, h):
        if self.plan and self.v['bow'] == 'right':
            h = -h
        u2 = self.us + x / self.s * self.sign
        v2 = self.c - h / self.s
        return self.unrot(u2, v2)


def views_of(inp):
    L = inp['length_m']
    return {k: View(v, L) for k, v in inp['drawing']['views'].items() if 'line' in v}


def fit_line(pts):
    X = np.asarray(pts, float)
    a, b = np.polyfit(X[:, 0], X[:, 1], 1)
    r = X[:, 1] - (a * X[:, 0] + b)
    keep = np.abs(r) < max(2.0, 2.5 * r.std())
    a, b = np.polyfit(X[keep, 0], X[keep, 1], 1)
    return float(a), float(b)


def cmd_calib(a):
    inp = json.load(open(a.input, encoding='utf-8'))
    im = load_img(a.image)
    red = red_mask(im)
    L = inp['length_m']
    for name, v in inp['drawing']['views'].items():
        x0, y0, x1, y1 = v['box']
        sil = silhouette(im, v['box'], v.get('flood') == 'edges')
        if v['kind'] == 'side':
            pts = []
            for u in range(x0 + (x1 - x0) // 6, x1 - (x1 - x0) // 6, 10):
                ys = np.where(red[y0:y1, u])[0]
                if len(ys):
                    pts.append((u, ys.min() + y0))
            line = fit_line(pts)
        else:
            pts = []
            for u in range(x0 + (x1 - x0) // 6, x1 - (x1 - x0) // 8, 10):
                if 'fit_cols' in v and not any(c0 <= u < c1 for c0, c1 in v['fit_cols']):
                    continue  # 引き出しの線・枠で縁が切れる列を除く
                c = np.where(sil[:, u - x0])[0]
                if not len(c):
                    continue
                runs = np.split(c, np.where(np.diff(c) > 1)[0] + 1)
                r = max(runs, key=len)
                pts.append((u, (r[0] + r[-1]) / 2 + y0))
            line = fit_line(pts)
        th = math.atan(line[0])
        # 回した後の列で、艦の影の一番前と一番後ろ（艦首の先・艦尾の端）。行の範囲（ends_rows）だけを見る（旗竿・引き出しの線を避ける）
        def ends(rows):
            r0, r1 = rows
            ys, xs = np.where(sil[r0 - y0:r1 - y0])
            u2 = (xs + x0) * math.cos(th) + (ys + r0) * math.sin(th)
            return float(u2.min()), float(u2.max())
        er = v['ends_rows']  # [艦尾の側の行の範囲, 艦首の側の行の範囲]（旗竿・引き出しの線を避ける）
        st, bw = ends(er[0]), ends(er[1])
        lo, hi = (st[0], bw[1]) if v['bow'] == 'right' else (bw[0], st[1])
        v['line'] = [round(line[0], 7), round(line[1], 2)]
        if v['bow'] == 'right':
            v['stern_u'], v['bow_u'] = round(lo, 1), round(hi, 1)
        else:
            v['stern_u'], v['bow_u'] = round(hi, 1), round(lo, 1)
        s = L / abs(v['bow_u'] - v['stern_u'])
        print(f'{name}：傾き {math.degrees(th):.3f}°・艦尾 {v["stern_u"]}・艦首 {v["bow_u"]}（回した後の列）・縮尺 {s:.5f} m／画素（{abs(v["bow_u"] - v["stern_u"]):.1f} 画素＝全長 {L} m）')
    if a.write:
        dump(inp, a.input)


def cmd_grid(a):
    inp = json.load(open(a.input, encoding='utf-8'))
    V = views_of(inp)[a.view]
    im = Image.open(a.image).convert('RGB')
    x0, x1 = (float(t) for t in a.span.split(','))
    plan = V.plan
    hmin = a.hmin if a.hmin is not None else (-9.5 if plan else -6)
    hmax = a.hmax if a.hmax is not None else (9.5 if plan else 45)
    corners = [V.to_px(x, h) for x in (x0, x1) for h in (hmin, hmax)]
    us = [c[0] for c in corners]; vs = [c[1] for c in corners]
    bx = (int(min(us)) - 5, int(min(vs)) - 5, int(max(us)) + 6, int(max(vs)) + 6)
    k = a.k
    crop = im.crop(bx).resize(((bx[2] - bx[0]) * k, (bx[3] - bx[1]) * k), Image.LANCZOS)
    d = ImageDraw.Draw(crop)
    P = lambda x, h: ((V.to_px(x, h)[0] - bx[0]) * k, (V.to_px(x, h)[1] - bx[1]) * k)
    step = a.step
    xs = np.arange(math.ceil(x0 / step) * step, x1 + 1e-6, step)
    for x in xs:
        major = abs(x / 5 - round(x / 5)) < 1e-6
        d.line([P(x, hmin), P(x, hmax)], fill=(0, 120, 255) if major else (120, 190, 255), width=2 if major else 1)
        if major:
            d.text((P(x, hmax)[0] + 2, P(x, hmax)[1] + 2), f'{x:g}', fill=(0, 0, 200))
    hs = np.arange(math.ceil(hmin / step) * step, hmax + 1e-6, step)
    for h in hs:
        major = abs(h / 5 - round(h / 5)) < 1e-6 or abs(h) < 1e-6
        d.line([P(x0, h), P(x1, h)], fill=(255, 60, 0) if major else (255, 180, 140), width=2 if major else 1)
        if major or k >= 4:
            d.text((P(x0, h)[0] + 2, P(x0, h)[1] - 11), f'{h:g}', fill=(200, 0, 0))
    crop.save(out_of_repo(a.out))
    print(f'{a.out}：{a.view} の {x0}〜{x1} m、{hmin}〜{hmax} m（{k} 倍、目盛 {step} m）')


def cmd_auto(a):
    inp = json.load(open(a.input, encoding='utf-8'))
    VV = views_of(inp)
    im = load_img(a.image)
    red = red_mask(im)
    L = inp['length_m']
    auto = {}
    # 平面の半幅：列ごとに影の一番長い続きの上の縁・下の縁を取り、中心線からの距離を両舷で出す
    for name, v in inp['drawing']['views'].items():
        V = VV[name]
        x0, y0, x1, y1 = v['box']
        sil = silhouette(im, v['box'], v.get('flood') == 'edges')
        if v['kind'] == 'plan':
            rows = []
            for xm in np.arange(0, L + 1e-6, 0.5):
                u, vc = V.to_px(xm, 0)
                u = int(round(u))
                if not (x0 <= u < x1):
                    continue
                c = np.where(sil[:, u - x0])[0]
                if not len(c):
                    continue
                runs = np.split(c, np.where(np.diff(c) > 1)[0] + 1)
                r = [r for r in runs if r[0] + y0 <= vc <= r[-1] + y0]
                if not r:
                    continue
                r = r[0]
                _, zt = V.to_m(u, r[0] + y0 - 0.5)
                _, zb = V.to_m(u, r[-1] + y0 + 0.5)
                rows.append([round(float(xm), 2), round(float(zt), 2), round(float(-zb), 2)])
            auto[name + '_half'] = rows
        else:
            sheer, keel, top = [], [], []
            for xm in np.arange(0, L + 1e-6, 0.5):
                u, vw = V.to_px(xm, 0)
                u = int(round(u))
                if not (x0 <= u < x1):
                    continue
                c = np.where(sil[:, u - x0])[0]
                runs = np.split(c, np.where(np.diff(c) > 1)[0] + 1) if len(c) else []
                rr = [r for r in runs if r[0] + y0 <= vw <= r[-1] + y0 + 2]
                if rr:  # 影の上の端（水線を含む続きの一番上。甲板の上の物も含む）
                    top.append([round(float(xm), 2), round(float(V.to_m(u, rr[0][0] + y0 - 0.5)[1]), 2)])
                ys = np.where(red[y0:y1, u])[0]
                if len(ys):
                    top_red = ys.min() + y0
                    keel.append([round(float(xm), 2), round(float(V.to_m(u, ys.max() + y0 + 0.5)[1]), 2)])
                    # 舷の上の縁：赤の上から上へ、白い所（上部構造・紙の地）に当たるまで
                    yy = top_red - 3
                    while yy > y0 and im[yy, u].min() < 228:
                        yy -= 1
                    sheer.append([round(float(xm), 2), round(float(V.to_m(u, yy + 0.5)[1]), 2)])
            auto[name + '_sheer'] = sheer
            auto[name + '_keel'] = keel
            auto[name + '_top'] = top
    for k, rows in auto.items():
        print(k, len(rows), rows[:: max(1, len(rows) // 12)])
    if a.write:
        inp['drawing']['auto'] = auto
        dump(inp, a.input)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    c = sub.add_parser('calib'); c.add_argument('input'); c.add_argument('--image', required=True); c.add_argument('--write', action='store_true'); c.set_defaults(fn=cmd_calib)
    g = sub.add_parser('grid'); g.add_argument('input'); g.add_argument('--image', required=True); g.add_argument('--view', required=True)
    g.add_argument('--span', required=True); g.add_argument('--hmin', type=float); g.add_argument('--hmax', type=float); g.add_argument('--k', type=int, default=3)
    g.add_argument('--step', type=float, default=1.0); g.add_argument('--out', required=True); g.set_defaults(fn=cmd_grid)
    au = sub.add_parser('auto'); au.add_argument('input'); au.add_argument('--image', required=True); au.add_argument('--write', action='store_true'); au.set_defaults(fn=cmd_auto)
    a = ap.parse_args()
    a.fn(a)


main()
