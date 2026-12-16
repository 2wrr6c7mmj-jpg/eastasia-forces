"""船体の断面（片舷）を入力の数から組む（bpy を使わない。build_ship.py と試験 test/glb_hull_test.py が使う）。

座標は入力と同じ（x：艦尾からの m、y：中心線からの半幅、z：水線からの高さ）。
1 つの断面は、中心線の船底 → 水線 → 舷の縁 → 舷の壁の内の面 → 中の甲板の端、の順の点の列。どの断面も点の数は同じ。
"""
import math


def interp(table, x):
    """[[x, v], ...] を x で線形に引く（端の外は端の値）"""
    if x <= table[0][0]:
        return table[0][1]
    for (x0, v0), (x1, v1) in zip(table, table[1:]):
        if x <= x1:
            t = 0 if x1 == x0 else (x - x0) / (x1 - x0)
            return v0 + (v1 - v0) * t
    return table[-1][1]


def section(H, L, x):
    """断面 1 つ。返り値：(点の列 [(y, z)], 外板の半幅の関数 y_out(z)、壁の厚さ t、中の甲板の高さ zi、舷の縁の高さ zt)"""
    deck = H['deck_half']; form = H['form']
    x_wl_aft, x_wl_fwd = H['wl_ends']
    nu, na = H.get('n_under', 8), H.get('n_above', 6)
    nwall = H.get('n_wall', 6)
    bd = interp(deck, x)
    zt = interp(H['sheer'], x)
    zb = interp(H['bottom'], x)
    t = min(1, max(0, (x - x_wl_aft) / (x_wl_fwd - x_wl_aft)))
    fl = math.radians(interp(form['flare'], t))
    n = interp(form['n'], t)
    bowc = interp(form['bow'], t)
    bw = max(0.0, bd - zt * math.tan(fl))
    bw *= interp(form['wl_taper'], x)  # 艦首の材に近づくと水線の幅を 0 へ
    pts = []
    if zb < 0:
        # 水面下：超楕円（中心線の船底 → 水線の幅）
        for j in range(nu + 1):
            th = (math.pi / 2) * j / nu
            c, s = math.cos(th), math.sin(th)
            pts.append((bw * (s ** (2 / n) if s > 0 else 0), zb * (c ** (2 / n) if c > 0 else 0)))
        z0, y0 = 0.0, bw
    elif x < x_wl_aft + 1e-9:
        # 艦尾の端（トランサム）：船底の中心から舷へ平らに、そこから上へ
        pts += [(bd * j / nu, zb) for j in range(nu + 1)]
        z0, y0 = zb, bd
    else:
        # 艦首の材の前：水面下は無く、材の線から上へ開く
        pts += [(0.0, zb)] * (nu + 1)
        z0, y0 = zb, 0.0

    def y_out(z):
        """水線（か材・艦尾の端）から舷の縁までの外板の半幅（高さ z）"""
        if zt - z0 <= 1e-9:
            return bd
        s = min(1.0, max(0.0, (z - z0) / (zt - z0)))
        return y0 + (bd - y0) * (s ** bowc)

    for j in range(1, na + 1):
        z = z0 + (zt - z0) * j / na
        pts.append((y_out(z), z))
    # 舷の壁（ブルワーク）の内の面：高さごとに「その高さの外板の半幅 − 壁の厚さ」。舷の縁から中の甲板まで nwall 段で下ろす
    # （外板が上へ開く艦首で、内の面を縁の幅のまま垂直に下ろすと外板の外へ出るため）
    bi = H.get('deck_inner')
    tw = bi['t'] if bi else 0.0
    zi = min(zt, interp(bi['h'], x)) if bi and bi['h'][0][0] <= x <= bi['h'][-1][0] else zt
    for j in range(nwall + 1):
        z = zt + (zi - zt) * j / nwall
        pts.append((max(0.0, y_out(z) - tw), z))
    return pts, y_out, tw, zi, zt


def stations(H, L):
    return sorted(set([round(x, 3) for x in H['stations']] + [0.0, L]))


def rows(H, L):
    """全部の断面の点の列（x, y, z）"""
    return [[(x, y, z) for (y, z) in section(H, L, x)[0]] for x in stations(H, L)]
