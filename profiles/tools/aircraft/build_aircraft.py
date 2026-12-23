#!/usr/bin/env python3
"""航空機の立体を、読んだ数（profiles/aircraft/input/<機種>.json）から .glb に組む。

使い方（作業場だけ。numpy が要る。Blender は要らない）:
    python3 profiles/tools/aircraft/build_aircraft.py profiles/aircraft/input/<機種>.json --glb profiles/aircraft/<機種>.glb

座標（m）: x＝機尾の端が 0・機首が +、y＝地面 0 からの高さ（脚を出して置いた姿）、z＝右翼が +。艦級の .glb と同じ向き。
部品（parts）の形（shape）:
    body   胴体。stations＝[x, 上, 下, 胴の半幅, 縁の半幅, 縁の高さ, 縁の厚さ]。胴の楕円と、縁まで延びる薄い板をなめらかにつなぐ（ブレンデッド ウイング ボディ）
    plate  翼・尾翼。outline＝平面の角 [x, 横]（root から先へ 1 周ではなく、前縁 le と後縁 te の点の組）。厚さは翼型の近似
    tube   断面を並べた筒。rings＝[x, 高さ, z, 半幅, 半高, 角ばり]（角ばり 2＝楕円、大きいほど四角）。open で端を開ける
    poly   断面の四角を並べた角筒。rings＝[[x,y,z] ×n]
    box    lo・hi の箱
    wheel  車輪。c＝中心、r＝半径、w＝幅
    rod    a・b を結ぶ丸棒。r＝半径
    rotor  回転翼・プロペラ。c＝中心、r＝半径、blades＝枚数、chord＝翼弦、axis＝回転の軸（y＝主回転翼、x＝プロペラ、z＝尾部回転翼）、angle＝1 枚目の向き（度。主回転翼は 0 で機首の向き、左右がそろう）、t＝厚さ、root＝根元の位置（半径の比）、droop＝先の垂れ（m）
mirror が真なら左にも写す（名前の後ろに -l を付ける）。group は確度と出典を結ぶ部分の名（節の親）。
"""
import argparse
import json
import math
import struct

import numpy as np


def quads(rows, cols, wrap):
    """rows×cols の点の格子の三角形（wrap＝断面を閉じる）"""
    f = []
    for i in range(rows - 1):
        for j in range(cols if wrap else cols - 1):
            a, b = i * cols + j, i * cols + (j + 1) % cols
            c, d = a + cols, b + cols
            f += [(a, b, d), (a, d, c)]
    return f


def cap(ring, center, flip):
    n = len(ring)
    return [((center, ring[(k + 1) % n], ring[k]) if flip else (center, ring[k], ring[(k + 1) % n])) for k in range(n)]


def loft(rings, caps=(True, True)):
    """同じ点数の断面をつなぐ"""
    R = [np.asarray(r, float) for r in rings]
    n = len(R[0])
    v = np.vstack(R)
    f = quads(len(R), n, True)
    for k, (on, ri) in enumerate(zip(caps, (0, len(R) - 1))):
        if on:
            v = np.vstack([v, R[ri].mean(0)])
            f += cap([ri * n + j for j in range(n)], len(v) - 1, k == 0)
    return v, f


def interp(st, step):
    """断面の値を x の細かい刻みに補う（3 次エルミート、行き過ぎない傾き）"""
    st = np.asarray(sorted(st), float)
    x = st[:, 0]
    xs = sorted(set(np.round(np.concatenate([np.linspace(a, b, max(2, int(math.ceil((b - a) / step)) + 1)) for a, b in zip(x[:-1], x[1:])]), 5)))
    out = np.zeros((len(xs), st.shape[1]))
    out[:, 0] = xs
    for c in range(1, st.shape[1]):
        y = st[:, c]
        h = np.diff(x)
        d = np.diff(y) / h
        m = np.zeros(len(x))
        for i in range(1, len(x) - 1):
            if d[i - 1] * d[i] > 0:
                w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
                m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
        m[0], m[-1] = d[0], d[-1]
        for k, q in enumerate(xs):
            i = min(max(np.searchsorted(x, q, 'right') - 1, 0), len(h) - 1)
            t = (q - x[i]) / h[i]
            out[k, c] = ((1 + 2 * t) * (1 - t) ** 2) * y[i] + t * (1 - t) ** 2 * h[i] * m[i] + t * t * (3 - 2 * t) * y[i + 1] + t * t * (t - 1) * h[i] * m[i + 1]
    return out


def body(p):
    rings = []
    n = p.get('n', 15)
    k0 = p.get('blend', 0.12)
    for x, top, bot, wf, W, he, te in interp(p['stations'], p.get('step', 0.4)):
        W = max(W, wf)
        g = min(1.0, max(0.0, (W - wf) / 0.25))
        hm = he * g + (top + bot) / 2 * (1 - g)
        hm = min(max(hm, bot + 1e-3), top - 1e-3)
        zs = W * np.sin(np.linspace(0, math.pi / 2, 400))
        a = np.clip(zs / max(wf, 1e-4), 0, 1)
        r = np.sqrt(1 - a * a)
        k = k0 * min(1.0, max(0.0, (W - wf) / 0.5)) + 1e-6
        edge = te / 2 + (p.get('crown', 0.12)) * (1 - zs / max(W, 1e-6)) * min(1, (W - wf))
        smax = lambda u, v: np.log(np.exp((u - np.maximum(u, v)) / k) + np.exp((v - np.maximum(u, v)) / k)) * k + np.maximum(u, v)
        if W > wf + 0.02:
            up = smax(hm + (top - hm) * r, hm + edge)
            up += (top - up[0]) * np.exp(-(zs / max(wf, .1)) ** 2 * 3)
            lo = -smax(-(hm - (hm - bot) * r), -(hm - edge * 0.7))
            lo += (bot - lo[0]) * np.exp(-(zs / max(wf, .1)) ** 2 * 3)
        else:
            up, lo = hm + (top - hm) * r, hm - (hm - bot) * r
        # 断面の線の長さで等分する（隣の断面と同じ所に点が並び、つなぎ目に皺が出ない）
        def even(h):
            s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(zs), np.diff(h)))])
            q = np.linspace(0, s[-1], n)
            return [(x, b, c) for b, c in zip(np.interp(q, s, h), np.interp(q, s, zs))]
        right_up, right_lo = even(up), even(lo)
        ring = right_up + right_lo[::-1]                       # 上の中心 → 右の縁 → 下の中心
        ring += [(x, y, -z) for x, y, z in right_lo[1:]] + [(x, y, -z) for x, y, z in right_up[::-1][:-1]]
        rings.append(ring)
    return loft(rings)


def plate(p):
    """le・te：[x, 横] の点（同じ横の位置の組）。h0・h1：付け根と先の高さ（upright なら横＝高さ、z0・z1 が左右の位置）。t0・t1：厚さの比（弦に対する）"""
    le, te = p['le'], p['te']
    prof = [(0, 0), (.04, .55), (.15, .92), (.35, 1), (.65, .72), (1, .06)]
    if p.get('blunt'):
        prof = [(0, p['blunt']), (.3, .8), (1, .06)]
    s0, s1 = le[0][1], le[-1][1]
    rings = []
    for (xl, s), (xt, _) in zip(le, te):
        f = (s - s0) / (s1 - s0) if s1 != s0 else 0
        c = xl - xt
        half = (p['t0'] + (p['t1'] - p['t0']) * f) / 2
        off = p['h0'] + (p['h1'] - p['h0']) * f
        pts = [(xl - c * u, half * w) for u, w in prof] + [(xl - c * u, -half * w) for u, w in prof[::-1]]
        if p.get('upright'):
            rings.append([(x, s, off + d) for x, d in pts])
        else:
            rings.append([(x, off + d, s) for x, d in pts])
    return loft(rings)


def tube(p):
    n = p.get('n', 24)
    rings = []
    for x, y, z, a, b, e in p['rings']:
        r = []
        for k in range(n):
            t = 2 * math.pi * k / n
            c, s = math.cos(t), math.sin(t)
            r.append((x, y + b * math.copysign(abs(s) ** (2 / e), s), z + a * math.copysign(abs(c) ** (2 / e), c)))
        rings.append(r)
    o = p.get('open', [False, False])
    return loft(rings, (not o[0], not o[1]))


def box(p):
    (x0, y0, z0), (x1, y1, z1) = p['lo'], p['hi']
    return loft([[(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)] for x in (x0, x1)])


def rod(p):
    a, b = np.array(p['a'], float), np.array(p['b'], float)
    d = (b - a) / np.linalg.norm(b - a)
    u = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0))
    u /= np.linalg.norm(u)
    w = np.cross(d, u)
    n = p.get('n', 8)
    r0, r1 = p['r'], p.get('r1', p['r'])
    return loft([[q + r * (math.cos(2 * math.pi * k / n) * u + math.sin(2 * math.pi * k / n) * w) for k in range(n)] for q, r in ((a, r0), (b, r1))])


def wheel(p):
    x, y, z = p['c']
    n = p.get('n', 24)
    r, w = p['r'], p['w'] / 2
    rings = [[(x + q * math.cos(2 * math.pi * k / n), y + q * math.sin(2 * math.pi * k / n), z + s) for k in range(n)]
             for s, q in ((-w * .7, r * .5), (-w, r * .56), (-w, r * .82), (-w * .55, r), (w * .55, r), (w, r * .82), (w, r * .56), (w * .7, r * .5))]
    return loft(rings)


def rotor(p):
    c, r, n = np.array(p['c'], float), p['r'], p['blades']
    ax = {'x': ((0, 1, 0), (0, 0, 1), (1, 0, 0)), 'y': ((1, 0, 0), (0, 0, 1), (0, 1, 0)), 'z': ((1, 0, 0), (0, 1, 0), (0, 0, 1))}[p.get('axis', 'y')]
    e1, e2, k = (np.array(q, float) for q in ax)
    ch, t, root, droop, tw = p['chord'], p.get('t', p['chord'] * .1), p.get('root', .12), p.get('droop', 0), math.radians(p.get('pitch', 0))
    V, F = [], []
    for b in range(n):
        a = math.radians(p.get('angle', 0)) + 2 * math.pi * b / n
        d = math.cos(a) * e1 + math.sin(a) * e2
        q = -math.sin(a) * e1 + math.cos(a) * e2
        u, w = math.cos(tw) * q + math.sin(tw) * k, -math.sin(tw) * q + math.cos(tw) * k
        rings = []
        for f, s in ((root, .55), (root + .1, 1), (.6, 1), (.95, 1), (1, p.get('tip', .7))):
            o = c + d * r * f - k * droop * f * f
            rings.append([o - u * ch * s / 2, o - w * t / 2, o + u * ch * s / 2, o + w * t / 2])
        v, fs = loft(rings)
        F += [tuple(i + len(V) for i in q3) for q3 in outward(v, fs)]
        V += list(v)
    return np.array(V), F


SHAPES = {'rotor': rotor, 'body': body, 'plate': plate, 'tube': tube, 'poly': lambda p: loft(p['rings']), 'box': box, 'rod': rod, 'wheel': wheel}


def outward(v, f):
    """面の向きを外にそろえる（囲む体積の符号で決める）"""
    t = v[np.asarray(f)]
    vol = np.einsum('ij,ij->i', t[:, 0], np.cross(t[:, 1], t[:, 2])).sum()
    return [(a, c, b) for a, b, c in f] if vol < 0 else f


def write_glb(meshes, path):
    nodes, jm, acc, bv, blob = [], [], [], [], b''
    groups = {}
    for name, group, v, f in meshes:
        v32 = np.asarray(v, '<f4')
        idx = np.asarray(f, '<u2' if len(v32) < 65536 else '<u4').ravel()
        for raw, target in ((v32.tobytes(), 34962), (idx.tobytes(), 34963)):
            bv.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(raw), 'target': target})
            blob += raw + b'\0' * (-len(raw) % 4)
        acc.append({'bufferView': len(bv) - 2, 'componentType': 5126, 'count': len(v32), 'type': 'VEC3', 'min': [float(q) for q in v32.min(0)], 'max': [float(q) for q in v32.max(0)]})
        acc.append({'bufferView': len(bv) - 1, 'componentType': 5123 if idx.dtype == np.dtype('<u2') else 5125, 'count': int(idx.size), 'type': 'SCALAR'})
        jm.append({'name': name, 'primitives': [{'attributes': {'POSITION': len(acc) - 2}, 'indices': len(acc) - 1, 'mode': 4}]})
        nodes.append({'name': name, 'mesh': len(jm) - 1})
        groups.setdefault(group, []).append(len(nodes) - 1)
    roots = []
    for g, ch in groups.items():
        nodes.append({'name': g, 'children': ch})
        roots.append(len(nodes) - 1)
    j = json.dumps({'asset': {'version': '2.0', 'generator': 'eastasia-forces build_aircraft'}, 'scene': 0, 'scenes': [{'nodes': roots}], 'nodes': nodes, 'meshes': jm, 'accessors': acc, 'bufferViews': bv, 'buffers': [{'byteLength': len(blob)}]}, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as o:
        o.write(struct.pack('<III', 0x46546c67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4e4f534a) + j + struct.pack('<II', len(blob), 0x004e4942) + blob)


def build(spec):
    out = []
    sx = spec.get('x_scale', 1)
    for p in spec['parts']:
        v, f = SHAPES[p['shape']](p)
        v = np.array(v, float)
        f = outward(v, f)
        v[:, 0] *= sx
        out.append((p['name'], p['group'], v, f))
        if p.get('mirror'):
            out.append((p['name'] + '-l', p['group'], v * (1, 1, -1), [(a, c, b) for a, b, c in f]))
    return out


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('input')
    a.add_argument('--glb', required=True)
    args = a.parse_args()
    m = build(json.load(open(args.input, encoding='utf-8')))
    names = [n for n, *_ in m]
    if len(set(names)) != len(names):
        raise SystemExit('部品の名前が重なる')
    write_glb(m, args.glb)
    V = np.vstack([v for *_, v, _ in m])
    lo, hi = V.min(0), V.max(0)
    print(f'全長 {hi[0] - lo[0]:.2f} m・全幅 {hi[2] - lo[2]:.2f} m・全高 {hi[1]:.2f} m（下の端 {lo[1]:.2f}）・三角形 {sum(len(f) for *_, f in m)}')


if __name__ == '__main__':
    main()
