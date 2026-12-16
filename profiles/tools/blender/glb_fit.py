#!/usr/bin/env python3
"""Blender で作った .glb の立体を、写真に同じ向きで重ねて、今の立体（plan・fit の JSON から組む形）・旧（側面図の押し出し）と比べる（npm test とは別。作業場で使う）。

    python3 profiles/tools/blender/glb_fit.py <艦級> --glb profiles/glb/<艦級>.glb --photos <写真の置き場> [--out <絵の置き場>] [--extra <入力.json>] [--span a,b]

- 写真の向きは profiles/tools/holo_fit.py の check と同じ解き方（plan の checks の点から PnP）。3 つの立体を同じ向きで写すので、数はそのまま比べられる。
  入力の JSON（--extra。profiles/tools/blender/input/<艦級>.json）の photo_checks に、plan に無い写真の点（形と同じ書き方）を書けば、その写真も測る
- 数：iou（水面より上の影絵の重なり）・upper_iou（甲板の線より上）・contour_m（甲板の線より上の輪郭のずれ、m）。holo_fit.py の check と同じ定義
- --out（リポジトリの外）に、写真に .glb の面を重ねた絵（glb_<艦級>_<写真>.jpg）と、影絵の食い違い（glbdiff_*：赤が立体だけ、青が写真だけ。上から旧・今・.glb）を書く。
  --span で艦尾からの m の範囲を拡大した絵も書く（艦橋・マスト・煙突のまわりを目で見る）
"""
import argparse, json, os, struct, sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.realpath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
import holo_fit as hf  # noqa: E402


def glb_tris(path, drop=()):
    """.glb の三角形（世界座標、glTF の向き：x 艦尾から・y 上・z 右舷）を (n, 3, 3) で返す"""
    b = open(path, 'rb').read()
    o = 12; js = None; bin_ = b''
    while o < len(b):
        ln, ty = struct.unpack_from('<II', b, o)
        body = b[o + 8:o + 8 + ln]
        if ty == 0x4E4F534A:
            js = json.loads(body.decode('utf-8').rstrip(' \0'))
        elif ty == 0x004E4942:
            bin_ = body
        o += 8 + ln

    def acc(i):
        a = js['accessors'][i]; bv = js['bufferViews'][a['bufferView']]
        n = {'SCALAR': 1, 'VEC3': 3}[a['type']]
        dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a['componentType']]
        st = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        arr = np.frombuffer(bin_, dt, a['count'] * n, st)
        return arr.reshape(-1, n) if n > 1 else arr

    def local(nd):
        if 'matrix' in nd:
            return np.array(nd['matrix'], float).reshape(4, 4).T
        qx, qy, qz, qw = nd.get('rotation', [0, 0, 0, 1])
        sx, sy, sz = nd.get('scale', [1, 1, 1])
        tx, ty, tz = nd.get('translation', [0, 0, 0])
        R = np.array([[1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw)],
                      [2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw)],
                      [2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)]])
        M = np.eye(4); M[:3, :3] = R * [sx, sy, sz]; M[:3, 3] = [tx, ty, tz]
        return M

    out = []
    nodes = js['nodes']
    roots = js['scenes'][js.get('scene', 0)]['nodes']
    stack = [(i, np.eye(4)) for i in roots]
    while stack:
        i, Mp = stack.pop()
        nd = nodes[i]; M = Mp @ local(nd)
        if 'mesh' in nd and nd.get('name') not in drop:
            for pr in js['meshes'][nd['mesh']]['primitives']:
                pos = acc(pr['attributes']['POSITION']).astype(float)
                idx = acc(pr['indices']).astype(int) if 'indices' in pr else np.arange(len(pos))
                w = pos @ M[:3, :3].T + M[:3, 3]
                out.append(w[idx.reshape(-1, 3)])
        for c in nd.get('children', []):
            stack.append((c, M))
    return np.concatenate(out)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cls'); ap.add_argument('--glb', required=True); ap.add_argument('--photos', required=True)
    ap.add_argument('--out'); ap.add_argument('--extra'); ap.add_argument('--span'); ap.add_argument('--only')
    ap.add_argument('--drop', help='外して測る節の名前（, で区切る）。置いた物が写真で確かめられるかを切り分ける')
    a = ap.parse_args()
    if a.out:
        a.out = hf.out_of_repo(a.out)
        os.makedirs(a.out, exist_ok=True)
    hf.holo_data()
    plan = json.load(open(os.path.join(hf.ROOT, 'profiles/plan', f'{a.cls}.json'), encoding='utf-8'))
    old, new = hf.export(a.cls, 'old'), hf.export(a.cls, 'new')
    Lm = new.get('length_m') or (new['xb'] - new['xa'])
    G = glb_tris(a.glb, tuple((a.drop or '').split(',')))
    G[:, :, 0] = new['xa'] + G[:, :, 0] * (new['xb'] - new['xa']) / Lm  # .glb の x（艦尾から）→ 今の立体の座標
    To, Tn, Tg = hf.clip_water(old['T']), hf.clip_water(new['T']), hf.clip_water(G)
    sp = hf.ships_plan(a.cls); ysc = hf.y_scale_of(a.cls)
    checks = [dict(c, origin='plan') for c in plan.get('checks', [])]
    if a.extra:
        checks += [dict(c, origin='extra') for c in json.load(open(a.extra, encoding='utf-8')).get('photo_checks', [])]
    rows = []
    for ck in checks:
        pid = ck['photo']
        if a.only and pid not in a.only.split(','):
            continue
        img = cv2.imread(os.path.join(a.photos, a.cls, f'{pid}.jpg'))
        M = cv2.imread(os.path.join(a.photos, a.cls, f'{pid}_mask.png'), 0)
        if img is None or M is None:
            print(f'{pid}：写真か影絵が無い', file=sys.stderr); continue
        M = hf.largest(M > 127)
        H0, W0 = M.shape
        fr = hf.solve_check(ck, new, sp, ysc, (W0, H0), M)
        K, rv, tv = fr['K'], fr['rv'], fr['tv']
        x0, y0, x1, y1, Wc, Hc, sc = fr['x0'], fr['y0'], fr['x1'], fr['y1'], fr['Wc'], fr['Hc'], fr['sc']
        Mc = cv2.resize(M[y0:y1, x0:x1].astype(np.uint8), (Wc, Hc), interpolation=cv2.INTER_NEAREST) > 0
        dr = hf.deck_rows(new, K, rv, tv, Wc)
        up = np.arange(Hc)[:, None] < (dr[None, :] - 2)
        ends = hf.project([[new['xa'], 0, 0], [new['xb'], 0, 0]], K, rv, tv)
        ppm = float(np.linalg.norm(ends[1] - ends[0])) / (new['xb'] - new['xa'])
        r = {'photo': pid, 'shape_from': bool(ck.get('shape_from')), 'origin': ck['origin'], 'reproj_px': round(fr['err'] / sc, 1), 'view': hf.view_of(rv, tv)}
        masks = {}
        for name, T in (('old', To), ('new', Tn), ('glb', Tg)):
            m = hf.render_mask(T, K, rv, tv, (Wc, Hc)); masks[name] = m
            g = hf.contour_gap(m, Mc, up)
            r[name] = {'iou': round(hf.iou(m, Mc), 3), 'upper_iou': round(hf.iou(m & up, Mc & up), 3), **({'contour_m': round(g / ppm, 2)} if g is not None else {})}
        rows.append(r)
        print(json.dumps(r, ensure_ascii=False))
        if not a.out:
            continue
        base = cv2.resize(img[y0:y1, x0:x1], (Wc, Hc))
        cs, _ = cv2.findContours(Mc.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        panels = []
        for name, T, col in (('new', Tn, (90, 200, 255)), ('glb', Tg, (80, 255, 120))):
            sh = hf.shade(T, K, rv, tv, base, col)
            mix = cv2.addWeighted(base, 0.45, sh, 0.55, 0)
            cv2.drawContours(mix, cs, -1, (255, 255, 255), 1, cv2.LINE_AA)
            t = f"{pid} {name}: IoU {r[name]['iou']:.3f} / upper {r[name]['upper_iou']:.3f}"
            cv2.putText(mix, t, (8, 26), 0, .8, (0, 0, 0), 4); cv2.putText(mix, t, (8, 26), 0, .8, (255, 255, 255), 1)
            panels.append(mix)
        cv2.imwrite(os.path.join(a.out, f'glb_{a.cls}_{pid}.jpg'), np.vstack([base] + panels), [cv2.IMWRITE_JPEG_QUALITY, 88])
        diffs = []
        for name in ('old', 'new', 'glb'):
            d = (base * 0.5).astype(np.uint8)
            d[masks[name] & ~Mc] = (0, 0, 255); d[Mc & ~masks[name]] = (255, 80, 0)
            cv2.putText(d, f'{pid} {name}', (8, 26), 0, .8, (255, 255, 255), 2)
            diffs.append(d)
        cv2.imwrite(os.path.join(a.out, f'glbdiff_{a.cls}_{pid}.jpg'), np.vstack(diffs), [cv2.IMWRITE_JPEG_QUALITY, 88])
        if a.span:
            s0, s1 = (float(t) for t in a.span.split(','))
            q = hf.project([hf.plan_to_model(new, [s0, 0, 0]), hf.plan_to_model(new, [s1, 0, 0]), hf.plan_to_model(new, [s0, 32, 0]), hf.plan_to_model(new, [s1, 32, 0])], K, rv, tv)
            u0, u1 = int(max(0, q[:, 0].min() - 10)), int(min(Wc, q[:, 0].max() + 10))
            v0, v1 = int(max(0, q[:, 1].min() - 10)), int(min(Hc, q[:, 1].max() + 30))
            k = min(4.0, 1600 / max(1, u1 - u0))
            big = [cv2.resize(p[v0:v1, u0:u1], None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC) for p in [base] + panels[:2] + diffs[1:]]
            cv2.imwrite(os.path.join(a.out, f'glbspan_{a.cls}_{pid}.jpg'), np.vstack(big), [cv2.IMWRITE_JPEG_QUALITY, 88])
    if rows:
        print('| 写真 | 今の立体での扱い | 旧 IoU・上部 | 今 IoU・上部・輪郭 m | .glb IoU・上部・輪郭 m |')
        print('|---|---|---|---|---|')
        f = lambda d: f"{d['iou']:.3f}・{d['upper_iou']:.3f}" + (f"・{d['contour_m']:.2f}" if 'contour_m' in d else '')
        for r in rows:
            # 扱いは今の立体（plan）での扱い。.glb の形を直すのに見たかは、ここでは分からない（PR に書く）
            kind = '今の立体の形を読んだ写真' if r['shape_from'] else ('今の立体の確かめの写真' if r['origin'] == 'plan' else 'plan の外の写真')
            print(f"| {r['photo']} | {kind} | {f(r['old'])} | {f(r['new'])} | {f(r['glb'])} |")


if __name__ == '__main__':
    main()
