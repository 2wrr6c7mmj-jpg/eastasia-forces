#!/usr/bin/env python3
"""部品の浮きを探す（作業場だけ。bpy が要る）：最初の部品（胴体）から、触れているか 5 cm 以内の部品をたどり、たどり着けない部品があれば落ちる。

使い方: python3 profiles/tools/aircraft/check_touch.py profiles/aircraft/input/<機種>.json
"""
import json
import sys

import bpy  # noqa: F401  mathutils を使えるようにする
from mathutils.bvhtree import BVHTree

import build_aircraft as B

GAP = 0.05
m = B.build(json.load(open(sys.argv[1], encoding='utf-8')))
tree = {n: BVHTree.FromPolygons(v.tolist(), [[int(q) for q in t] for t in f]) for n, _, v, f in m}
verts = {n: v.tolist() for n, _, v, _ in m}


def near(a, b):
    if tree[a].overlap(tree[b]):
        return True
    return any(tree[y].find_nearest(p, GAP)[0] is not None for x, y in ((a, b), (b, a)) for p in verts[x])


seen, todo = {m[0][0]}, [m[0][0]]
while todo:
    a = todo.pop()
    for b in tree:
        if b not in seen and near(a, b):
            seen.add(b)
            todo.append(b)
off = [n for n in tree if n not in seen]
print('浮いている部品：' + '・'.join(off) if off else f'浮いている部品なし（{len(tree)} 個）')
sys.exit(1 if off else 0)
