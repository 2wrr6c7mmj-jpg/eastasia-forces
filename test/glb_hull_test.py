"""Blender の .glb の船体の断面（profiles/tools/blender/hull_sections.py）の試験。標準ライブラリだけ（bpy は使わない）。

艦首の甲板の舷の壁（ブルワーク）の内の面が、同じ高さの外板より外へ出ないこと（はみ出しが 0 以下）を、
入力（profiles/tools/blender/input/*.json）のすべての断面で、壁の点とその間を細かく見て確かめる。
"""
import glob, json, os, sys, unittest

ROOT = os.path.realpath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, os.path.join(ROOT, 'profiles', 'tools', 'blender'))
import hull_sections as hs  # noqa: E402


def wall_overhang(H, L):
    """壁の内の面の、同じ高さの外板の半幅からのはみ出し（m）の一番大きい値と、その x・高さ"""
    worst = (-1e9, None, None)
    nw = H.get('n_wall', 6)
    for x in hs.stations(H, L):
        pts, y_out, tw, zi, zt = hs.section(H, L, x)
        wall = pts[-(nw + 1):]
        for (ya, za), (yb, zb) in zip(wall, wall[1:]):
            for k in range(11):  # 点と点の間も見る（外板は曲がっている）
                u = k / 10
                y, z = ya + (yb - ya) * u, za + (zb - za) * u
                over = y - y_out(z)
                if over > worst[0]:
                    worst = (over, x, z)
    return worst


class HullWallTest(unittest.TestCase):
    def inputs(self):
        fs = sorted(glob.glob(os.path.join(ROOT, 'profiles/tools/blender/input/*.json')))
        self.assertTrue(fs, '入力が無い')
        return [json.load(open(f, encoding='utf-8')) for f in fs]

    def test_wall_inside_hull(self):
        for inp in self.inputs():
            H, L = inp['hull'], inp['length_m']
            over, x, z = wall_overhang(H, L)
            self.assertLessEqual(over, 1e-6, f'{inp["class"]}：舷の壁の内の面が外板の外へ {over:.3f} m 出る（x {x} m・高さ {z:.2f} m）')

    def test_same_point_count(self):
        for inp in self.inputs():
            H, L = inp['hull'], inp['length_m']
            n = {len(r) for r in hs.rows(H, L)}
            self.assertEqual(len(n), 1, f'{inp["class"]}：断面の点の数がそろわない（{n}）')

    def test_detects_vertical_wall(self):
        """壁の内の面を縁の幅のまま垂直に下ろす（直す前の組み方）と、艦首で外へ出ることを見つける（舷の壁 deck_inner を持つ入力で見る。名前の順で最初の入力に壁が無いこともある）"""
        withwall = [i for i in self.inputs() if i['hull'].get('deck_inner')]
        self.assertTrue(withwall, '舷の壁（deck_inner）を持つ入力が無い')
        inp = withwall[0]
        H, L = inp['hull'], inp['length_m']
        orig = hs.section

        def vertical(H, L, x):
            pts, y_out, tw, zi, zt = orig(H, L, x)
            nw = H.get('n_wall', 6)
            yi = max(0.0, y_out(zt) - tw)
            return pts[:-(nw + 1)] + [(yi, zt + (zi - zt) * j / nw) for j in range(nw + 1)], y_out, tw, zi, zt
        hs.section = vertical
        try:
            over, x, z = wall_overhang(H, L)
        finally:
            hs.section = orig
        self.assertGreater(over, 0.1, '垂直の壁のはみ出しを見つけられない')


if __name__ == '__main__':
    unittest.main()
