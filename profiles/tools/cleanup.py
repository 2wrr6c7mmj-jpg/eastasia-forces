"""側面図から、艦の一部でないもの（甲板上の乗員・艦載機・ヘリコプター）を除く。

    python3 cleanup.py            # cleanup.json に書いた艦級を直す（svg/ を書き換える）
    python3 cleanup.py --preview out.jpg   # 直す前後を重ねた確認の画像だけを書く

cleanup.json の各艦級：
- "crew": [[x0, x1], ...] … 写真から描いた図で、その範囲（全長に対する割合、図の左端 0・右端 1）の甲板に立つ乗員を除く。外形を太さ crew_m（既定 2.2 m）の正方形で開き、
  開いて消えた細い部分のうち、列ごとに、甲板（開いた外形の上端）のすぐ上に続く高さが crew_h_m（既定 2.5 m）より低いものを除く
  （乗員の列・手すり・低い旗竿が消える。マストのように高いものは残る）
- "deck": [[x0, x1], ...] … ヘリコプター・航空機（または甲板に並ぶ乗員・旗）の載っている範囲だけ（全長に対する割合）を書き、甲板より上を切る。
  甲板の高さは、範囲のすぐ外の両側の外形の上端（低い方）。範囲に "z", 高さ（m）を添えると水線からその高さを甲板とし、"low" を添えると、範囲の中の外形の上端の低い方から 4 分の 1 の高さ（乗員の間から見える甲板）。艦橋・マスト・クレーンなど艦の一部は範囲に入れない
- "drop_parts": [[x0, x1, z0, z1], ...] … 全長の割合 x0〜x1、水線からの高さ z0〜z1 m に収まり、幅・高さとも part_m（既定 3 m）未満の小さい細部の線を消す（外形の内側に写った乗員の姿など。甲板の縁や窓の列のような長い線は残る）
- "crew" の範囲に砲を入れない（砲塔の斜めの前面が細く低い部分と見なされ、砲身が切り離されて捨てられる）
範囲は図を 5% ごとの目盛りで見て、機体・乗員の端を読んで決めた。艦の一部を削っていないかは --preview で確かめる
"""
import json, os, re, sys
import cv2, numpy as np

HERE = os.path.dirname(__file__)
sys.path.insert(0, HERE)
import render

CONF = json.load(open(os.path.join(HERE, 'cleanup.json')))


def load(cid):
    s = open(os.path.join(HERE, '..', 'svg', f'{cid}.svg')).read()
    hull = re.search(r'<polygon points="([^"]+)"', s).group(1)
    P = np.array([[float(v) for v in q.split(',')] for q in hull.split()])
    parts = re.findall(r'<(?:polygon|polyline) [^>]*vector-effect="non-scaling-stroke" points="[^"]+"/>', s)
    parts = [re.sub(r'fill="none" stroke="#5fe3f2" stroke-opacity="\.45" stroke-width="\.8" vector-effect="non-scaling-stroke"', 'class="f"', p) for p in parts]
    parts = [re.sub(r'fill="#020a0f" stroke="#5fe3f2" stroke-opacity="\.6" stroke-width="\.6" vector-effect="non-scaling-stroke"', 'class="k"', p) for p in parts]
    credit = re.findall(r'<text x="8" y="10"[^\n]*</text>', s)
    return s, P, parts, credit


def to_mask(P, pad=4):
    off = P.min(0) - pad
    Q = np.round((P - off)).astype(np.int32)
    H, W = Q[:, 1].max() + pad + 1, Q[:, 0].max() + pad + 1
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [Q], 255)
    return m, off


def clean(cid, P):
    c = CONF[cid]
    m, off = to_mask(P)
    ys, xs = np.where(m > 0)
    x0, x1, wl = xs.min(), xs.max(), ys.max()
    L = render.length(cid) or 100
    ppm = (x1 - x0) / L
    out = m.copy()
    cuts = []  # (xa, xb, 切った高さ) … 範囲の中で、切った線のすぐ下にある細部の線も除くため
    for r in c.get('deck', []):
        a, b = r[0], r[1]
        xa, xb = int(x0 + a * (x1 - x0)), int(x0 + b * (x1 - x0))
        # 甲板の高さは、範囲のすぐ外（両側、全長の 1.5% の幅）の外形の上端の中央値。両側があれば低い方
        w = max(2, int(0.015 * (x1 - x0)))
        side = []
        for lo, hi in ((xa - w, xa - 1), (xb + 1, xb + w)):
            t = [np.where(m[:, x] > 0)[0].min() for x in range(max(x0, lo), min(x1, hi) + 1) if m[:, x].max() > 0]
            if t:
                side.append(int(np.median(t)))
        if len(r) > 3 and r[2] == 'z':
            # 甲板の高さを水線からの m で決める（範囲の端に甲板が見えない所）
            side = [int(wl - r[3] * ppm)]
        elif len(r) > 2 and r[2] == 'low':
            # 乗員の間から甲板が見えている範囲：範囲の中の外形の上端の低い方から 4 分の 1 の高さを甲板とする
            side = [int(np.percentile([np.where(m[:, x] > 0)[0].min() for x in range(xa, xb + 1) if m[:, x].max() > 0], 75))]
        if not side:
            continue
        deck = max(side)
        out[:max(0, deck - int(ppm * 0.4)), xa:xb + 1] = 0
        cuts.append((xa, xb, deck))
    if c.get('crew'):
        k = max(3, int(round(c.get('crew_m', 2.2) * ppm)))
        opened = cv2.morphologyEx(out, cv2.MORPH_OPEN, np.ones((k, k), np.uint8))
        diff = cv2.subtract(out, opened)
        hmax = int(c.get('crew_h_m', 2.5) * ppm)
        # 列ごとに、甲板（開いた外形の上端）のすぐ上に乗る細い部分の高さを見て、低ければ除く（高いマストは残る）
        xr = [(int(x0 + a * (x1 - x0)), int(x0 + b * (x1 - x0))) for a, b in c['crew']]
        for x in range(out.shape[1]):
            if not any(lo <= x <= hi for lo, hi in xr):
                continue
            col = opened[:, x]
            if col.max() == 0:
                continue
            top = np.where(col > 0)[0].min()
            y = top - 1
            while y >= 0 and diff[y, x] > 0:
                y -= 1
            run = top - 1 - y
            if 0 < run < hmax:
                out[y + 1:top, x] = 0
    n, lab, st, _ = cv2.connectedComponentsWithStats(out)
    out = ((lab == 1 + np.argmax(st[1:, 4])) * 255).astype(np.uint8)
    cs, _ = cv2.findContours(out, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cc = max(cs, key=cv2.contourArea)
    Q = cv2.approxPolyDP(cc, max(0.8, (x1 - x0) / 1700), True)[:, 0, :].astype(float) + off
    clean.cuts, clean.ppm = cuts, ppm
    return m, out, Q


def main():
    prev = '--preview' in sys.argv
    tiles = []
    for cid in CONF:
        s, P, parts, credit = load(cid)
        if 'data-cleaned' in s and not prev:
            continue  # すでに除いた図（2 度掛けると甲板を削り過ぎる）
        m, out, Q = clean(cid, P)
        if prev:
            v = cv2.cvtColor(m // 3, cv2.COLOR_GRAY2BGR); v[out > 0] = (200, 200, 200)
            v = cv2.resize(v, (900, max(1, int(v.shape[0] * 900 / v.shape[1]))), interpolation=cv2.INTER_AREA)
            lb = np.full((18, 900, 3), 255, np.uint8); cv2.putText(lb, cid + '  (dark = removed)', (3, 13), cv2.FONT_HERSHEY_SIMPLEX, .45, (0, 0, 255), 1)
            tiles.append(np.vstack([lb, v]))
            continue
        def inside(p):
            pts = [[float(v) for v in q.split(',')] for q in re.search(r'points="([^"]+)"', p).group(1).split()]
            ok = [0 <= int(y - off[1]) < out.shape[0] and 0 <= int(x - off[0]) < out.shape[1] and out[int(y - off[1]), int(x - off[0])] > 0 for x, y in pts]
            if np.mean(ok) < 0.5:
                return False
            xs_ = np.array([x - off[0] for x, y in pts]); ys_ = np.array([y - off[1] for x, y in pts])
            # 切った範囲の中で、切った線より上に掛かる細部の線（機体・乗員の輪郭の残り）は除く。線より下の線（舷側の窓など）は残す
            for xa, xb, deck in clean.cuts:
                if np.mean((xs_ >= xa) & (xs_ <= xb)) >= 0.5 and ys_.min() < deck - int(clean.ppm * 0.4):
                    return False
            # drop_parts の範囲で、水線からの高さ z0〜z1 m に収まり、幅も高さも part_m（既定 3 m）未満の小さい細部（外形の中に写った乗員の姿など）は除く
            pm = CONF[cid].get('part_m', 3.0) * clean.ppm
            for a, b, z0, z1 in CONF[cid].get('drop_parts', []):
                xa = off_x0 + a * (off_x1 - off_x0); xb = off_x0 + b * (off_x1 - off_x0)
                ztop, zbot = (off_wl - ys_.min()) / clean.ppm, (off_wl - ys_.max()) / clean.ppm
                small = (xs_.max() - xs_.min()) < pm and (ys_.max() - ys_.min()) < pm
                if small and np.mean((xs_ >= xa) & (xs_ <= xb)) >= 0.5 and zbot >= z0 and ztop <= z1:
                    return False
            return True
        _, off = to_mask(P)
        ys0, xs0 = np.where(m > 0); off_x0, off_x1, off_wl = xs0.min(), xs0.max(), ys0.max()
        parts = [p for p in parts if inside(p)]
        hull = ' '.join(f'{x:g},{y:g}' for x, y in Q)
        x0, x1, yt, wl = Q[:, 0].min(), Q[:, 0].max(), Q[:, 1].min(), Q[:, 1].max()
        svg = render.svg(hull, parts, x0, x1, yt, wl, render.length(cid))
        if credit:
            svg = svg.replace('</svg>', credit[0] + '\n</svg>')
        svg = svg.replace('<svg ', '<svg data-cleaned="1" ', 1)
        open(os.path.join(HERE, '..', 'svg', f'{cid}.svg'), 'w').write(svg)
        # 立体用の外形（geom/）も同じ除き方に合わせる
        gp = os.path.join(HERE, '..', 'geom', f'{cid}.json')
        if os.path.exists(gp):
            g = json.load(open(gp))
            if g.get('px_origin'):
                gx, gw, sc = g['px_origin'][0], g['px_origin'][1], g['m_per_px']
                tm = lambda pts: [[round((x - gx) * sc, 2), round((gw - y) * sc, 2)] for x, y in pts]
                g['above'] = tm(Q)
                g['holes'] = [tm([[float(v) for v in q.split(',')] for q in re.search(r'points="([^"]+)"', p).group(1).split()])
                              for p in parts if 'class="k"' in p]
                g['cleaned'] = '甲板上のヘリコプター・航空機・乗員を除いた（tools/cleanup.py）'
                json.dump(g, open(gp, 'w'), ensure_ascii=False, separators=(',', ':'))
    if prev:
        cv2.imwrite(sys.argv[sys.argv.index('--preview') + 1], np.vstack(tiles), [cv2.IMWRITE_JPEG_QUALITY, 85])


if __name__ == '__main__':
    main()
