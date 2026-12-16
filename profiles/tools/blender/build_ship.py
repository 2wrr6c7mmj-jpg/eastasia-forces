#!/usr/bin/env python3
"""入力の JSON（profiles/tools/blender/input/<艦級>.json。図面と写真から読んだ数）から、Blender（bpy）で艦級の立体を組み、.glb に書き出す。

使い方（作業場だけ。bpy はリポジトリの依存に入れない）:
    pip install --break-system-packages bpy        # Python 3.13 用の 5.3 系
    python3 profiles/tools/blender/build_ship.py profiles/tools/blender/input/CN-cls-052C.json \
        --glb profiles/glb/CN-cls-052C.glb [--blend /tmp/作業.blend] [--side profiles/glb/CN-cls-052C.json]

座標（README.md の表）：入力の数は plan と同じ「x：艦尾からの m・h：水線からの高さ・z：中心線からの m（右舷が +）」で書き、
Blender では X = x、Y = −z（左舷が +）、Z = h に置く。書き出しは export_glb.py と同じ設定（位置と三角形だけ）。

入力の作り：
- hull：船体。deck_half（甲板の縁の半幅）・sheer（舷の縁の高さ）・bottom（船底の中心線の高さ。艦尾の端と艦首の材で水線より上に上がる）を
  x の列で持ち、断面（水面下は超楕円、水面上は舷の開き）を x ごとに組んで曲面にする。断面の型（flare・n・bow）は表で持つ
- blocks：上部構造。高さごとの半幅の列（levels）を下から上へつなぐ（同じ block の levels は点の数をそろえる）。前後・幅の違う段で、壁の傾きが出る
- parts：装備。箱（box）・筒（cyl。円錐台も）・覆い（dome：筒の上に半球）・球（sphere）を、位置と回転で置く
- 節の名前は node。横の JSON（--side）の parts の node と結ぶ
"""
import argparse, json, math, os, subprocess, sys, tempfile

import bpy  # bmesh は bpy の後に読む
import bmesh
from mathutils import Euler, Matrix, Vector


def interp(table, x):
    """[[x, v], ...] を x で線形に引く（端の外は端の値）"""
    if x <= table[0][0]:
        return table[0][1]
    for (x0, v0), (x1, v1) in zip(table, table[1:]):
        if x <= x1:
            t = 0 if x1 == x0 else (x - x0) / (x1 - x0)
            return v0 + (v1 - v0) * t
    return table[-1][1]


def P(x, z, h):
    """入力の座標（x・右舷が + の z・高さ h）→ Blender の座標"""
    return (x, -z, h)


def new_object(name, bm, parent=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if parent is not None:
        ob.parent = parent
    return ob


def grid_mesh(bm, rows, close_rows=False):
    """点の格子（rows[i][j]）を四角の面でつなぐ"""
    vs = [[bm.verts.new(p) for p in r] for r in rows]
    n = len(rows[0])
    for i in range(len(rows) - 1):
        for j in range(n - 1 + (1 if close_rows else 0)):
            j1 = (j + 1) % n
            a, b, c, d = vs[i][j], vs[i][j1], vs[i + 1][j1], vs[i + 1][j]
            quad = [a, b, c, d]
            # 重なる点（艦首の材・段の先で幅 0）は三角に落とす
            uniq = []
            for v in quad:
                if all((v.co - u.co).length > 1e-6 for u in uniq):
                    uniq.append(v)
            if len(uniq) >= 3:
                try:
                    bm.faces.new(uniq)
                except ValueError:
                    pass
    return vs


def cap(bm, ring, reverse=False):
    """閉じた輪（点の列）に蓋をする（重なる点を除いた多角形。三角にするのは書き出し）"""
    uniq = []
    for v in ring:
        if all((v.co - u.co).length > 1e-6 for u in uniq):
            uniq.append(v)
    if len(uniq) >= 3:
        try:
            bm.faces.new(list(reversed(uniq)) if reverse else uniq)
        except ValueError:
            pass


# ---------- 船体 ----------

def hull_mesh(H, L):
    deck = H['deck_half']; sheer = H['sheer']; bottom = H['bottom']
    form = H['form']
    x_wl_aft, x_wl_fwd = H['wl_ends']
    nu, na = H.get('n_under', 8), H.get('n_above', 6)
    xs = sorted(set([round(x, 3) for x in H['stations']] + [0.0, L]))
    rows = []
    for x in xs:
        bd = interp(deck, x)
        zt = interp(sheer, x)
        zb = interp(bottom, x)
        t = min(1, max(0, (x - x_wl_aft) / (x_wl_fwd - x_wl_aft)))
        fl = math.radians(interp(form['flare'], t))
        n = interp(form['n'], t)
        bowc = interp(form['bow'], t)
        bw = max(0.0, bd - zt * math.tan(fl))
        # 艦首の材に近づくと水線の幅を 0 へ（材の前では水線が無い）
        k = interp(form['wl_taper'], x)
        bw *= k
        pts = []
        if zb < 0:
            # 水面下：超楕円（中心線の船底 → 水線の幅）
            for j in range(nu + 1):
                th = (math.pi / 2) * j / nu
                c, s = math.cos(th), math.sin(th)
                y = bw * (s ** (2 / n) if s > 0 else 0)
                z = zb * (c ** (2 / n) if c > 0 else 0)
                pts.append((y, z))
            z0 = 0.0; y0 = bw
        elif x < x_wl_aft + 1e-9:
            # 艦尾の端（トランサム）：船底の中心から舷へ平らに、そこから上へ
            for j in range(nu + 1):
                pts.append((bd * j / nu, zb))
            z0 = zb; y0 = bd
        else:
            # 艦首の材の前：水面下は無く、材の線から上へ開く
            for j in range(nu + 1):
                pts.append((0.0, zb))
            z0 = zb; y0 = 0.0
        for j in range(1, na + 1):
            s = j / na
            z = z0 + (zt - z0) * s
            y = y0 + (bd - y0) * (s ** bowc)
            pts.append((y, z))
        # 舷の壁（ブルワーク）：舷の縁から内へ t、そこから中の甲板へ下りる（中の甲板の無い所は縁の高さのまま）
        bi = H.get('deck_inner')
        t_w = bi['t'] if bi else 0.0
        zi = min(zt, interp(bi['h'], x)) if bi and bi['h'][0][0] <= x <= bi['h'][-1][0] else zt
        yi = max(0.0, bd - t_w)
        pts.append((yi, zt)); pts.append((yi, zi))
        rows.append([(x, y, z) for (y, z) in pts])
    bm = bmesh.new()
    # 片舷の断面を両舷に：右舷（z が +）と左舷を、中心線の船底でつなぐ
    full = []
    for r in rows:
        x = r[0][0]
        port = [P(x, -y, z) for (_, y, z) in reversed(r)]
        stbd = [P(x, y, z) for (_, y, z) in r[1:]]
        full.append(port + stbd)
    vs = grid_mesh(bm, full)
    # 甲板（舷の縁どうしを結ぶ）と、艦尾の端・艦首の端の蓋
    for i in range(len(vs) - 1):
        a, b = vs[i][0], vs[i][-1]
        c, d = vs[i + 1][-1], vs[i + 1][0]
        quad = []
        for v in (a, b, c, d):
            if all((v.co - u.co).length > 1e-6 for u in quad):
                quad.append(v)
        if len(quad) >= 3:
            try:
                bm.faces.new(quad)
            except ValueError:
                pass
    cap(bm, vs[0]); cap(bm, vs[-1], reverse=True)
    return bm


# ---------- 上部構造 ----------

def ring_of(level):
    """半幅の列 [[x, half], ...]（艦尾 → 艦首）から、平面の輪（右舷を艦尾 → 艦首、左舷を艦首 → 艦尾）"""
    h = level['h']
    if 'poly' in level:  # 非対称の形は輪をそのまま（[x, z] の列）
        return [P(x, z, h) for x, z in level['poly']]
    half = level['half']
    stbd = [P(x, w, h) for x, w in half]
    port = [P(x, -w, h) for x, w in reversed(half)]
    return stbd + port


def block_mesh(B):
    rings = [ring_of(l) for l in B['levels']]
    n = len(rings[0])
    if any(len(r) != n for r in rings):
        sys.exit(f'{B["node"]}：levels の点の数がそろわない')
    bm = bmesh.new()
    vs = grid_mesh(bm, rings, close_rows=True)
    cap(bm, vs[0], reverse=True)
    cap(bm, vs[-1])
    return bm


# ---------- 装備 ----------

def prim_mesh(p):
    bm = bmesh.new()
    t = p['type']
    seg = p.get('seg', 16)
    if t == 'box':
        (x0, x1), (z0, z1), (h0, h1) = p['x'], p['z'], p['h']
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(x1 - x0, z1 - z0, h1 - h0), verts=bm.verts)
        bmesh.ops.translate(bm, vec=((x0 + x1) / 2, -(z0 + z1) / 2, (h0 + h1) / 2), verts=bm.verts)
        return bm, None
    if t == 'obox':
        # 向きのある箱：size は（奥行き＝外向きの法線・幅・高さ）、rot（度。Blender の X・Y・Z の順）で回し、中心を at に置く
        d0, w0, h0 = p['size']
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(d0, w0, h0), verts=bm.verts)
        if 'rot' in p:
            bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Euler([math.radians(a) for a in p['rot']], 'XYZ').to_matrix())
        x, z, h = p['at']
        bmesh.ops.translate(bm, vec=P(x, z, h), verts=bm.verts)
        return bm, None
    if t in ('cyl', 'dome'):
        r0 = p['r']; r1 = p.get('r1', r0); ln = p['len']
        bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r0, radius2=r1, depth=ln)
        bmesh.ops.translate(bm, vec=(0, 0, ln / 2), verts=bm.verts)  # 底が原点、+Z へ伸びる
        if t == 'dome':
            sp = bmesh.new()
            bmesh.ops.create_uvsphere(sp, u_segments=seg, v_segments=max(4, seg // 2), radius=r1)
            for v in [v for v in sp.verts if v.co.z < -1e-6]:
                v.co.z = 0.0
            bmesh.ops.translate(sp, vec=(0, 0, ln), verts=sp.verts)
            me = bpy.data.meshes.new('tmp'); sp.to_mesh(me); sp.free()
            bm.from_mesh(me); bpy.data.meshes.remove(me)
    elif t == 'sphere':
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(4, seg // 2), radius=p['r'])
    else:
        sys.exit(f'部品の形 {t} が分からない')
    # 向き：axis（筒の軸。h：上、x：艦首、z：右舷）と、追加の回転 rot（度。Blender の X・Y・Z の順）
    ax = p.get('axis', 'h')
    if ax == 'x':
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'))
    elif ax == 'z':
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'))  # +Z → −Y（右舷）
    if 'rot' in p:
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Euler([math.radians(a) for a in p['rot']], 'XYZ').to_matrix())
    x, z, h = p['at']
    bmesh.ops.translate(bm, vec=P(x, z, h), verts=bm.verts)
    return bm, None


def part_objects(q, parent):
    """部品 1 つ（形の組 shapes。mirror があれば左右に写す）を節にする。shapes が 2 つ以上なら Empty の下にまとめる"""
    shapes = q['shapes']
    mir = q.get('mirror', False)
    allp = []
    for s in shapes:
        allp.append(s)
        if mir:
            m = json.loads(json.dumps(s))
            if m['type'] == 'box':
                m['z'] = [-m['z'][1], -m['z'][0]]
            elif m['type'] == 'obox':
                m['at'] = [m['at'][0], -m['at'][1], m['at'][2]]
                r = m.get('rot', [0, 0, 0]); m['rot'] = [-r[0], r[1], -r[2]]
            else:
                m['at'] = [m['at'][0], -m['at'][1], m['at'][2]]
                if 'rot' in m:
                    m['rot'] = [-m['rot'][0], m['rot'][1], -m['rot'][2]]
                if m.get('axis') == 'z':
                    m['rot'] = m.get('rot', [0, 0, 0]); m['rot'] = [m['rot'][0] + 180, m['rot'][1], m['rot'][2]]
            allp.append(m)
    bm = bmesh.new()
    for s in allp:
        b, _ = prim_mesh(s)
        me = bpy.data.meshes.new('tmp'); b.to_mesh(me); b.free()
        bm.from_mesh(me); bpy.data.meshes.remove(me)
    return new_object(q['node'], bm, parent)


def build(inp):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.scale_length = 1.0
    L = inp['length_m']
    new_object('hull', hull_mesh(inp['hull'], L))
    for B in inp.get('blocks', []):
        new_object(B['node'], block_mesh(B))
    for q in inp.get('parts', []):
        if 'levels' in q:
            new_object(q['node'], block_mesh(q))
        else:
            part_objects(q, None)
    if inp.get('lib'):
        # profiles/parts/ の部品（画面と同じ形）を、node で置いた三角形にしてもらう
        here = os.path.dirname(os.path.realpath(__file__))
        with tempfile.NamedTemporaryFile(suffix='.json', delete=False) as f:
            tmp = f.name
        subprocess.run(['node', os.path.join(here, 'parts_tris.mjs'), ARGS.input, tmp], check=True)
        tris = json.load(open(tmp)); os.unlink(tmp)
        for m in inp['lib']:
            bm = bmesh.new()
            for pos in tris[m['node']]:
                for i in range(0, len(pos), 9):
                    t = [pos[i + k:i + k + 3] for k in (0, 3, 6)]
                    vs = [bm.verts.new(P(x, z, y)) for x, y, z in t]
                    try:
                        bm.faces.new(vs)
                    except ValueError:
                        pass
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            new_object(m['node'], bm)


def export(path):
    sc = bpy.context.scene
    meshes = [o for o in sc.objects if o.type == 'MESH']
    names = [o.name for o in meshes]
    if len(set(names)) != len(names):
        sys.exit('節の名前が重なる')
    for o in sc.objects:
        o.select_set(o.type in ('MESH', 'EMPTY'))
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
        export_normals=False, export_texcoords=False, export_materials='NONE', export_cameras=False, export_lights=False,
        export_animations=False, export_skins=False, export_extras=False, export_draco_mesh_compression_enable=False,
    )


def stats():
    dg = bpy.context.evaluated_depsgraph_get()
    lo = [1e18] * 3; hi = [-1e18] * 3; tris = 0
    for o in bpy.context.scene.objects:
        if o.type != 'MESH':
            continue
        e = o.evaluated_get(dg); m = e.to_mesh()
        m.calc_loop_triangles(); tris += len(m.loop_triangles)
        for v in m.vertices:
            w = o.matrix_world @ v.co
            for k in range(3):
                lo[k] = min(lo[k], w[k]); hi[k] = max(hi[k], w[k])
        e.to_mesh_clear()
    print(f'全長（X）{hi[0] - lo[0]:.2f} m・艦尾の端 X={lo[0]:.2f}・全幅（Y）{hi[1] - lo[1]:.2f} m・高さ（Z）{lo[2]:.2f}〜{hi[2]:.2f} m・三角形 {tris}')


def side_json(inp, path):
    """横の JSON（出典・確度・部分ごとの最後に形を決めた材料）を入力の side から書く"""
    s = dict(inp['side'])
    parts = [{'node': 'hull', 'kind': 'hull', **inp['hull']['meta']}]
    for B in inp.get('blocks', []):
        parts.append({'node': B['node'], 'kind': 'superstructure', 'name': B['name'], 'src': B['src'], 'conf': B['conf'], **({'note': B['note']} if B.get('note') else {})})
    for q in inp.get('parts', []) + inp.get('lib', []):
        parts.append({'node': q['node'], 'kind': 'equipment', 'name': q['name'], 'src': q['src'], 'conf': q['conf'], **({'note': q['note']} if q.get('note') else {})})
    out = {'class': inp['class'], 'sources': s['sources'], 'src': s['src'], 'conf': s['conf'], 'parts': parts, 'note': s['note']}
    open(path, 'w', encoding='utf-8').write(json.dumps(out, ensure_ascii=False, indent=1) + '\n')


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('input'); a.add_argument('--glb'); a.add_argument('--blend'); a.add_argument('--side')
    args = a.parse_args(sys.argv[1:])
    global ARGS
    ARGS = args
    inp = json.load(open(args.input, encoding='utf-8'))
    build(inp)
    stats()
    if args.blend:
        bpy.ops.wm.save_as_mainfile(filepath=args.blend)
    if args.glb:
        export(args.glb)
        print(f'書き出した：{args.glb}')
    if args.side:
        side_json(inp, args.side)
        print(f'横の JSON：{args.side}')


main()
