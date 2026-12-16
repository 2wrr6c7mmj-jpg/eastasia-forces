#!/usr/bin/env python3
"""Blender（bpy）で作った艦級の形を、画面が読む .glb に書き出す最小の道具。

使い方（作業場だけ。bpy はリポジトリの依存に入れない）:
    pip install --break-system-packages bpy        # Python 3.13 用の 5.3 系
    python3 profiles/tools/blender/export_glb.py --blend <作業の .blend> --out profiles/glb/<艦級>.glb
    python3 profiles/tools/blender/export_glb.py --demo --out /tmp/demo.glb   # 箱だけの試し（道具の動作確認）

座標の決まり（README.md の表）: Blender の 1 単位は 1 m。
    X = 艦尾から艦首への m（艦尾の端が 0、艦首が +）
    Y = 左舷が +（右舷が −）
    Z = 水線 0 から上への高さ（水線より下は −）
書き出しの glTF は +Y が上の決まりで (X, Z, −Y) に直るので、.glb の中は「x: 艦尾からの m、y: 水線 0 の高さ、z: 右舷が +」になり、
profiles/plan/ と同じ向き（画面が .glb をそのまま置ける）。

書き出す物: 見える mesh だけ。位置と三角形のみ（法線・UV・材質・画像・カメラ・光・動きは入れない）。
節（オブジェクト）の名前が、横の JSON（profiles/glb/<艦級>.json）の parts の node と結ばれる。
"""
import argparse
import sys

import bpy


def parse():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--blend', help='作業の .blend（無ければ今の空の場面。--demo と併せない）')
    a.add_argument('--out', required=True, help='書き出す .glb')
    a.add_argument('--demo', action='store_true', help='箱だけの艦（船体・上部構造・装備）を作って書き出す')
    return a.parse_args(sys.argv[1:])


def demo():
    """動作確認用：長さ 100 m・幅 12 m の箱の艦（座標の決まりのとおり）"""
    def box(name, x0, x1, y0, y1, z0, z1, parent=None):
        bpy.ops.mesh.primitive_cube_add()
        o = bpy.context.active_object
        o.name = name
        o.scale = ((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2)
        o.location = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
        if parent:
            o.parent = parent
            o.matrix_parent_inverse = parent.matrix_world.inverted()
        return o
    bpy.ops.wm.read_factory_settings(use_empty=True)
    box('hull', 0, 100, -6, 6, -4, 6)
    sup = box('superstructure', 40, 60, -3, 3, 6, 18)
    box('eq-gun', 70, 74, -1, 1, 6, 9)
    # Empty でまとめた親子（装備の組）。書き出しで親が消えないことの確かめ
    bpy.ops.object.empty_add(location=(0, 0, 0))
    grp = bpy.context.active_object
    grp.name = 'equipment-group'
    for n, x in (('eq-a', 20), ('eq-b', 30)):
        o = box(n, x, x + 2, -1, 1, 6, 8)
        o.parent = grp
    return sup


def main():
    args = parse()
    if args.demo:
        demo()
    elif args.blend:
        bpy.ops.wm.open_mainfile(filepath=args.blend)
    sc = bpy.context.scene
    if abs(sc.unit_settings.scale_length - 1.0) > 1e-9:
        sys.exit('単位の倍率（Scene > Units > Unit Scale）が 1 でない。1 単位 = 1 m にする')
    meshes = [o for o in sc.objects if o.type == 'MESH' and o.visible_get()]
    if not meshes:
        sys.exit('書き出す mesh（見えるもの）が無い')
    names = [o.name for o in meshes]
    if len(set(names)) != len(names):
        sys.exit('mesh の名前が重なる')
    # 世界座標の範囲（modifier を掛けた後）で、決まりを書き出す前に見る
    dg = bpy.context.evaluated_depsgraph_get()
    lo = [1e18] * 3
    hi = [-1e18] * 3
    for o in meshes:
        e = o.evaluated_get(dg)
        for v in e.to_mesh().vertices:
            w = o.matrix_world @ v.co
            for k in range(3):
                lo[k] = min(lo[k], w[k])
                hi[k] = max(hi[k], w[k])
        e.to_mesh_clear()
    print(f'全長（X）{hi[0] - lo[0]:.2f} m・艦尾の端 X={lo[0]:.2f}・全幅（Y）{hi[1] - lo[1]:.2f} m・高さ（Z）{lo[2]:.2f}〜{hi[2]:.2f} m')
    if abs(lo[0]) > 0.5:
        print('注意：艦尾の端が X=0 から離れている（X は艦尾からの m）', file=sys.stderr)
    # mesh と、見える Empty（親子をまとめる節。README の「面のある節は自分か祖先の節で部分に入れる」）を選ぶ
    keep = set(meshes) | {o for o in sc.objects if o.type == 'EMPTY' and o.visible_get()}
    for o in sc.objects:
        o.select_set(o in keep)
    bpy.ops.export_scene.gltf(
        filepath=args.out, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
        export_normals=False, export_texcoords=False, export_materials='NONE', export_cameras=False, export_lights=False,
        export_animations=False, export_skins=False, export_extras=False, export_draco_mesh_compression_enable=False,
    )
    print(f'書き出した：{args.out}（節 {len(keep)} 個。画面に出す前に npm test で全長・全幅・出典・確度を確かめる）')


main()
