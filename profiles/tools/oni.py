"""ONI（米海軍情報局）の識別ガイドのシルエットから側面図を作り、写真から写した図と重ねて確かめる。

使い方（ガイドの PDF から画像を出してから。ポスターの名は oni_boxes.json の posters）：
    pdfimages -j ONI_2024_PLAN_Navy_ID_Guide.pdf plan            # plan-000.jpg
    pdfimages -j ONI_Russia_Navy_ID_Guide_2019.pdf ru19           # ru19-000.jpg
    pdfimages -png ONI_Russia_Surface_Combatant_ID_Guide_2021.pdf ru21
    python3 oni.py svg plan2024=plan-000.jpg ru2019=ru19-000.jpg ru2021=ru21-000.png -- CN-cls-022 ...
    python3 oni.py compare plan2024=plan-000.jpg ru2019=ru19-000.jpg -- out.jpg

- 艦の範囲は oni_boxes.json の classes の box_px（そのポスターの画像の中の x, y, 幅, 高さ）。範囲の中の一番大きい黒い塊を艦とする
- ガイドの図は艦首が右。縮尺は艦ごとに違うので、全長は data/classes.json の値で合わせる
- 長さの括弧の細い線は、太さのある部分の横の範囲で切って除く
"""
import json, os, re, sys
import cv2, numpy as np

HERE = os.path.dirname(__file__)
BOXES = json.load(open(os.path.join(HERE, 'oni_boxes.json')))
sys.path.insert(0, HERE)
import render


def mask(imgs, cid):
    c = BOXES['classes'][cid]
    img_gray = imgs[c['poster']]
    x, y, w, h = c['box_px']
    pad = max(40, w // 12)
    H, W = img_gray.shape
    g = img_gray[max(0, y - pad):min(H, y + h + pad), max(0, x - pad):min(W, x + w + pad)]
    m = (g < 140).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    m = (lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8) * 255
    k = max(5, min(13, w // 150))  # 線を消す太さ（小さい図では細く）
    body = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((k, k), np.uint8))
    bys, bxs = np.where(body > 0)
    m[:, :bxs.min()] = 0; m[:, bxs.max() + 1:] = 0; m[bys.max() + 1:, :] = 0
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    m = (lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8) * 255
    ys, xs = np.where(m > 0)
    m = m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    # 水線の高さに続く長さの線（艦首の下に出る細い横線）を除く：下の帯だけ縦に開く
    band = max(12, m.shape[0] // 25)
    # 図の下端の外を 0 として開く（既定の端の扱いでは、下端に接した細い線が残る）
    v = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((max(5, k - 2), 1), np.uint8), borderType=cv2.BORDER_CONSTANT, borderValue=0)
    m[-band:] = np.minimum(m[-band:], v[-band:])
    # 艦首・艦尾の先で、下の帯の中にしか無い列（水線に沿って前後へ伸びる長さの線）を端から除く（054B の艦首で残った）
    above = (m[:-band] > 0).any(0)
    for cols in (range(m.shape[1]), range(m.shape[1] - 1, -1, -1)):
        for x in cols:
            if above[x]:
                break
            m[:, x] = 0
    ys, xs = np.where(m > 0)
    return m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def to_svg(m, cid):
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cs, key=cv2.contourArea)
    L = m.shape[1]
    p = cv2.approxPolyDP(c, max(1.0, L / 2000), True)[:, 0, :]
    hull = ' '.join(f'{x},{y}' for x, y in p)
    return render.svg(hull, [], 0, L - 1, 0, m.shape[0] - 1, render.length(cid))


def ours(cid, side, W):
    """写真から写した図の外形（艦首を右にそろえ、幅 W、水線を y=0 に）"""
    s = open(os.path.join(HERE, '..', 'svg', f'{cid}.svg')).read()
    pts = re.search(r'<polygon points="([^"]+)"', s).group(1)
    P = np.array([[float(v) for v in q.split(',')] for q in pts.split()])
    if side == 'port':
        P[:, 0] = -P[:, 0]
    P -= [P[:, 0].min(), P[:, 1].max()]
    return P * (W / P[:, 0].max())


def compare(imgs, out, W=1400):
    idx = {d['class']: d for d in json.load(open(os.path.join(HERE, '..', 'index.json')))['drawn']}
    rows, iou = [], {}
    for cid in sorted(c for c in set(BOXES['classes']) & set(idx) if BOXES['classes'][c]['poster'] in imgs):
        if idx[cid]['method'] == 'oni':
            continue
        P = ours(cid, idx[cid].get('side'), W)
        m = mask(imgs, cid)
        m = cv2.resize(m, (W, int(m.shape[0] * W / m.shape[1])), interpolation=cv2.INTER_AREA)
        H = int(max(m.shape[0], -P[:, 1].min()) + 30)
        a = np.zeros((H, W + 20), np.uint8); a[H - 10 - m.shape[0]:H - 10, 10:W + 10] = m > 127
        q = (P + [10, H - 10]).astype(np.int32)
        b = np.zeros_like(a); cv2.fillPoly(b, [q], 1)
        iou[cid] = round(float((a & b).sum() / max(1, (a | b).sum())), 3)
        can = np.full((H, W + 20, 3), 255, np.uint8); can[a > 0] = (170, 170, 170)
        cv2.polylines(can, [q], True, (200, 60, 0), 2)
        lab = np.full((24, W + 20, 3), 255, np.uint8)
        cv2.putText(lab, f'{cid}  gray=ONI {BOXES["posters"][BOXES["classes"][cid]["poster"]]["date"][:4]}  blue=photo ({idx[cid]["method"]})  IoU {iou[cid]:.2f}', (4, 17), cv2.FONT_HERSHEY_SIMPLEX, .55, (0, 0, 0), 1)
        rows.append(np.vstack([lab, can]))
    cv2.imwrite(out, np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 85])
    json.dump(iou, open(os.path.join(HERE, 'oni_iou.json'), 'w'), indent=1)
    return iou


if __name__ == '__main__':
    cmd, rest = sys.argv[1], sys.argv[2:]
    cut = rest.index('--')
    imgs = {k: cv2.imread(v, cv2.IMREAD_GRAYSCALE) for k, v in (a.split('=', 1) for a in rest[:cut])}
    args = rest[cut + 1:]
    if cmd == 'svg':
        for cid in args:
            open(os.path.join(HERE, '..', 'svg', f'{cid}.svg'), 'w').write(to_svg(mask(imgs, cid), cid))
    elif cmd == 'compare':
        print(compare(imgs, args[0]))
