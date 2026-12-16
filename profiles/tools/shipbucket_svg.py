"""Shipbucket の元の図（sources/shipbucket/<番号>.png|gif）から側面図の SVG と、立体用の外形（geom/<艦級>.json）を作る。

    python3 shipbucket_svg.py            # shipbucket.json の全艦級
    python3 shipbucket_svg.py CN-cls-055 # 1 艦級だけ
    python3 shipbucket_svg.py --preview out.jpg   # 元の図に外形と水線を重ねた確かめの画像だけ

shipbucket.json：艦級 → {"id": 図の番号, "length": data に全長が無い艦級の推定の全長 {"m", "from"（geom の length_from）, "label"（側面図の文字）}（省略可）, "wl": 水線の決め方（省略で自動）, "flags": 旗を消さないなら false（既定は消す）, "thin": 張り線を落とすなら true, "mask": [[x0,y0,x1,y1], ...]（図の割合で消す範囲。艦章など）}
- 地の白（3 色とも 245 以上。透明は白とみなす）でない画素の一番大きい塊を艦とする。図の上 15%（縮尺・題）は捨てる
- 水線（wl）：red＝赤い船底の上端、green＝緑の船底、dark＝濃い灰の船底、bottom＝図の下端、sub＝潜水艦（艇体の全体）。
  省略すると、潜水艦は sub、ほかは赤・緑の船底を探し、無ければ下端
- 外形の内側のすき間（クレーンの腕と甲板の間、マストの格子など）は、中の 8 割以上が地の白（3 色とも 250 以上）で面積 150 画素以上なら穴として抜く
  （白や淡い灰の塗装、艦番号の文字は抜かない）。図の右下の透かしは艦と離れた塊なので、一番大きい塊を取るときに落ちる
- 艦首・艦尾の外に出た旗や旗竿は、船体（水面上の下 3 割）の前後端より外を切る。マストの旗は、外に突き出したあざやかな赤・青の小さい塊として消す（flags、既定で全艦級）（mask は艦章など任意の範囲を消す）
- geom/<艦級>.json：艦尾を x=0、水線を z=0 とした実寸（m）の外形。水面上（above）・穴（holes）・水面下（below、潜水艦は無し）。
  縮尺は data/classes.json の全長を、水面上の外形の長さに合わせた値。全長が無い艦級は Shipbucket の縮尺（2 画素＝1 フィート）で測る
  （全長のある艦級で確かめると、縮尺で測った長さは全長と 5% 以内で合う）。立体を作るときの元にする
"""
import json, os, sys
import cv2, numpy as np
from PIL import Image

HERE = os.path.dirname(__file__)
sys.path.insert(0, HERE)
import render

SRC = os.path.join(HERE, '..', 'sources', 'shipbucket')
SB_M_PER_PX = 0.1524   # Shipbucket の縮尺：2 画素＝1 フィート
CONF = json.load(open(os.path.join(HERE, 'shipbucket.json')))
META = {d['id']: d for d in json.load(open(os.path.join(SRC, 'index.json')))['drawings']}
SUB = {c['id'] for c in json.load(open(os.path.join(HERE, '..', '..', 'data', 'classes.json')))
       if any(str(t.get('v', '')).startswith('SS') for t in c.get('type', []))}


def load(i):
    f = [x for x in os.listdir(SRC) if x.split('.')[0] == str(i)][0]
    im = Image.open(os.path.join(SRC, f)).convert('RGBA')
    bg = Image.new('RGBA', im.size, (255, 255, 255, 255))
    return np.array(Image.alpha_composite(bg, im).convert('RGB'))[:, :, ::-1].copy()


def biggest(m):
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    if n < 2:
        return m
    return (lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8)


def extract(cid):
    c = CONF[cid]
    a = load(c['id'])
    if c.get('flip'):
        a = a[:, ::-1].copy()   # 艦首が左の図は左右を返す（艦首を右にそろえる）
    H, W = a.shape[:2]
    m = (a.min(2) < 245).astype(np.uint8)   # 地の白（255）以外を艦とする（淡い灰の船体も入れる）
    m[:int(H * 0.15), :] = 0
    for x0, y0, x1, y1 in c.get('mask', []):
        m[int(H * y0):int(H * y1), int(W * x0):int(W * x1)] = 0
    if c.get('flags', True):
        # 旗：あざやかな赤・青の小さい塊のうち、まわりの 4 割以上が外の地（図の縁とつながる白）に接して突き出しているものだけを、その画素ごと消す
        # （救命浮環・窓・台座のように艦の中にある色は残る）
        hsv = cv2.cvtColor(a, cv2.COLOR_BGR2HSV)
        hh, ss, vv = hsv[..., 0].astype(int), hsv[..., 1].astype(int), hsv[..., 2].astype(int)
        col = (((hh < 8) | (hh > 170) | ((hh > 100) & (hh < 130))) & (ss > 120) & (vv > 80)).astype(np.uint8)
        col = cv2.morphologyEx(col, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
        bg = (m == 0).astype(np.uint8)
        nb, lb, _, _ = cv2.connectedComponentsWithStats(bg)
        edge = set(np.unique(np.concatenate([lb[0], lb[-1], lb[:, 0], lb[:, -1]])))
        outside = np.isin(lb, list(edge)) & (bg > 0)
        n, lab, st, _ = cv2.connectedComponentsWithStats(col)
        for j in range(1, n):
            x, y, w, h, ar = st[j]
            if w * h > 600 or w < 4 or h < 3:
                continue
            cm = (lab == j).astype(np.uint8)
            ring = cv2.dilate(cm, np.ones((3, 3), np.uint8)) - cm
            if ring.sum() and outside[ring > 0].mean() >= 0.4:
                m[cv2.dilate(cm, np.ones((3, 3), np.uint8)) > 0] = 0
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((2, 2), np.uint8))
    if c.get('thin'):
        # 張り線（1 画素の空中線）を落とす
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    m = biggest(m)
    ys, xs = np.where(m > 0)
    b, g, r = [a[:, :, i].astype(int) for i in range(3)]
    mode = c.get('wl') or ('sub' if cid in SUB else None)
    span = max(1, xs.max() - xs.min())
    def first(cond, thr=0.3):
        frac = (cond & (m > 0))[:, xs.min():xs.max()].sum(1) / span
        k = np.where(frac > thr)[0]
        return int(k[0]) - 1 if len(k) else None
    red = (r > 100) & (r - g > 50) & (r - b > 40)
    green = (g > 100) & (g - r > 50) & (g - b > 40)
    dark = (r < 90) & (g < 90) & (b < 90) & (abs(r - b) < 15)
    if mode is None:
        wl = first(red)
        mode = 'red'
        if wl is None:
            wl, mode = first(green), 'green'
        if wl is None:
            wl, mode = int(ys.max()), 'bottom'
    elif mode == 'red':
        wl = first(red)
    elif mode == 'green':
        wl = first(green)
    elif mode == 'dark':
        wl = first(dark, 0.6)   # 船底が赤でない図、水線に黒い帯のある図
    else:
        wl = int(ys.max())
    full = m.copy()
    m[wl + 1:, :] = 0
    m = biggest(m)
    ys2, _ = np.where(m > 0)
    band = m[wl - max(2, int((wl - ys2.min()) * 0.3)):wl + 1]
    hx = np.where(band.any(0))[0]
    m[:, :hx.min()] = 0; m[:, hx.max() + 1:] = 0     # 艦首・艦尾の外の旗・旗竿
    m = biggest(m)
    cs, hier = cv2.findContours(m * 255, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    k = max(range(len(cs)), key=lambda i: cv2.contourArea(cs[i]) if hier[0][i][3] < 0 else -1)
    outer = cv2.approxPolyDP(cs[k], 0.8, True)[:, 0, :]
    white = (a.min(2) >= 250)
    holes = []
    for i in range(len(cs)):
        if hier[0][i][3] != k or cv2.contourArea(cs[i]) < 150:
            continue
        hm = np.zeros(m.shape, np.uint8); cv2.drawContours(hm, cs, i, 1, -1)
        inner = (hm > 0) & (m == 0)
        if inner.sum() and white[inner].mean() > 0.8:   # 地の白だけ（白や淡い灰の塗装、艦番号の文字は抜かない）
            holes.append(cv2.approxPolyDP(cs[i], 0.8, True)[:, 0, :])
    below = None
    if mode != 'sub':
        bm = full.copy(); bm[:wl + 1, :] = 0
        if bm.any():
            bm = biggest(bm)
            bc, _ = cv2.findContours(bm * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            below = cv2.approxPolyDP(max(bc, key=cv2.contourArea), 0.8, True)[:, 0, :]
    ys, xs = np.where(m > 0)
    return dict(a=a, m=m, wl=wl, mode=mode, outer=outer, holes=holes, below=below,
                x0=int(xs.min()), x1=int(xs.max()), yt=int(ys.min()))


def credit(cid):
    d = META[CONF[cid]['id']]
    return f'<text x="8" y="10" font-size="8" fill="#6f8791">原図：{d["authors"]}（Shipbucket.com、CC BY-NC 4.0）を元に外形を描いた</text>'


def write(cid, e):
    pts = lambda p: ' '.join(f'{x},{y}' for x, y in p)
    parts = [f'<polygon class="k" points="{pts(h)}"/>' for h in e['holes']]
    L = render.length(cid)
    est = None if L else CONF[cid].get('length')   # data に全長が無い艦級の推定の全長（{m, from, label}）
    if est:
        L = est['m']
    svg = render.svg(pts(e['outer']), parts, e['x0'], e['x1'], e['yt'], e['wl'], L, label=est and est['label'])
    svg = svg.replace('</svg>', credit(cid) + '\n</svg>')
    open(os.path.join(HERE, '..', 'svg', f'{cid}.svg'), 'w').write(svg)
    # 全長が無い艦級は、Shipbucket の決まった縮尺（2 画素＝1 フィート＝0.3048 m、1 画素 0.1524 m）で測る
    s = (L / (e['x1'] - e['x0'])) if L else SB_M_PER_PX
    if s:
        tm = lambda p: [[round((x - e['x0']) * s, 2), round((e['wl'] - y) * s, 2)] for x, y in p]
        d = META[CONF[cid]['id']]
        g = dict(cls=cid, px_origin=[e['x0'], e['wl']], length_m=L or round((e['x1'] - e['x0']) * s, 1), length_from=(est['from'] if est else 'data/classes.json') if L else 'Shipbucket の縮尺（1 画素 0.1524 m）で図から測った値', m_per_px=round(s, 5), bow='+x', waterline_mode=e['mode'],
                 above=tm(e['outer']), holes=[tm(h) for h in e['holes']],
                 below=tm(e['below']) if e['below'] is not None else None,
                 source=dict(kind='shipbucket', drawing=d['page'], authors=d['authors'], depicts=d['ship'], year=d['year'],
                             license='CC-BY-NC-4.0'))
        os.makedirs(os.path.join(HERE, '..', 'geom'), exist_ok=True)
        json.dump(g, open(os.path.join(HERE, '..', 'geom', f'{cid}.json'), 'w'), ensure_ascii=False, separators=(',', ':'))


def main():
    args = [x for x in sys.argv[1:] if not x.startswith('--')]
    prev = '--preview' in sys.argv
    if prev:
        out = sys.argv[sys.argv.index('--preview') + 1]
        args = [x for x in args if x != out]
    tiles = []
    for cid in (args or CONF):
        if META[CONF[cid]['id']].get('corrupted'):
            sys.exit(f'{cid}: 作者が使わないでと書いた図（corrupted）')
        e = extract(cid)
        if prev:
            v = e['a'].copy()
            cv2.polylines(v, [e['outer'].reshape(-1, 1, 2)], True, (255, 120, 0), 1)
            for h in e['holes']:
                cv2.polylines(v, [h.reshape(-1, 1, 2)], True, (0, 160, 255), 1)
            if e['below'] is not None:
                cv2.polylines(v, [e['below'].reshape(-1, 1, 2)], True, (180, 0, 180), 1)
            cv2.line(v, (0, e['wl']), (v.shape[1], e['wl']), (0, 200, 0), 1)
            ys, xs = np.where(e['m'] > 0)
            v = v[max(0, ys.min() - 8):min(v.shape[0], e['wl'] + 40), max(0, xs.min() - 8):min(v.shape[1], xs.max() + 8)]
            v = cv2.resize(v, (900, max(1, int(v.shape[0] * 900 / v.shape[1]))), interpolation=cv2.INTER_AREA)
            lb = np.full((16, 900, 3), 255, np.uint8)
            cv2.putText(lb, f'{cid} #{CONF[cid]["id"]} wl={e["mode"]}', (3, 12), cv2.FONT_HERSHEY_SIMPLEX, .4, (0, 0, 255), 1)
            tiles.append(np.vstack([lb, v]))
        else:
            write(cid, e)
    if prev:
        cv2.imwrite(out, np.vstack(tiles), [cv2.IMWRITE_JPEG_QUALITY, 82])


if __name__ == '__main__':
    main()
