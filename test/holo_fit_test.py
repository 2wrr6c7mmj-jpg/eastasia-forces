"""holo_fit.py の新しい引数・出力の試験（fetch の流れ・--span の絵の大きさ・置いた部品のはみ出し・引数の誤り）。
cv2・numpy・scipy が要る（無い環境では test/holo-tools.test.mjs が飛ばす）。ネットワーク・rembg・node は使わない。"""
import io, os, sys, tempfile, unittest
from contextlib import redirect_stdout, redirect_stderr

HERE = os.path.dirname(os.path.realpath(__file__))
ROOT = os.path.realpath(os.path.join(HERE, '..'))
sys.path.insert(0, os.path.join(ROOT, 'profiles', 'tools'))
sys.path.insert(0, HERE)
import cv2  # noqa: E402
import numpy as np  # noqa: E402
import holo_fit as hf  # noqa: E402
import holo_sources as hs  # noqa: E402
from holo_sources_test import FakeNet, Clock, jpeg, png  # noqa: E402


def run_main(*argv):
    old = sys.argv
    sys.argv = ['holo_fit.py', *argv]
    out, err = io.StringIO(), io.StringIO()
    try:
        with redirect_stdout(out), redirect_stderr(err):
            hf.main()
    finally:
        sys.argv = old
    return out.getvalue(), err.getvalue()


class Span(unittest.TestCase):
    def test_parse_span(self):
        self.assertEqual(hf.parse_span('60,110.5'), (60.0, 110.5))
        for bad in ('60', '110,60', '5,5', 'a,b', '1,2,3', ''):
            with self.assertRaises(SystemExit, msg=bad): hf.parse_span(bad)

    def test_span_view_long_side_is_within_1600(self):
        img = np.zeros((3000, 4000, 3), np.uint8)
        to_px = lambda x, y: np.array([100 + x * 20.0, 2000 - y * 20.0])
        for span, n in (((0, 150), 1), ((0, 150), 2), ((60, 110), 1), ((60, 110), 2), ((100, 103), 1), ((20, 40), 2)):
            big, box, k = hf.span_view(img, to_px, span, -2.0, 30.0, n=n)
            h, w = big.shape[:2]
            self.assertLessEqual(max(w, h * n), 1600, (span, n, big.shape))
            self.assertLessEqual(k, hf.SPAN_KMAX)
        # 狭い範囲は拡大の上限で止まる（長辺が 1600 に届かなくてよい）
        big, box, k = hf.span_view(img, to_px, (100, 103), -2.0, 3.0)
        self.assertEqual(k, hf.SPAN_KMAX)
        # 切り出しは範囲の外へ大きくはみ出さない（範囲 60〜110 m の幅 = 1000 px ＋ 余白）
        big, box, k = hf.span_view(img, to_px, (60, 110), 0.0, 30.0)
        self.assertLess(box[2] - box[0], 1000 * 1.1 + 20)
        self.assertGreater(box[2] - box[0], 1000)

    def test_span_view_stops_when_outside_photo_or_bad_heights(self):
        img = np.zeros((300, 400, 3), np.uint8)
        with self.assertRaises(SystemExit): hf.span_view(img, lambda x, y: np.array([5000.0 + x, 5000.0 - y]), (0, 10), 0, 5)
        with self.assertRaises(SystemExit): hf.span_view(img, lambda x, y: np.array([x, 100.0 - y]), (0, 10), 5, 5)

    def test_grid_span_label_columns_follow_the_span(self):
        big = np.zeros((400, 600, 3), np.uint8)
        f = lambda x, y: (10 + (x - 100) * 5.0, 380 - y * 10.0)
        a = hf.draw_scale(big, f, 150, 30, fine=True)
        b = hf.draw_scale(big, f, 150, 30, fine=True, xspan=(100, 120))
        self.assertTrue((a != b).any())  # 範囲を書くと高さの数字の列が増える
        self.assertTrue((hf.draw_scale(big, f, 150, 30, fine=True, xspan=None) == a).all())  # 書かなければ今のまま

    def test_options_need_each_other(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaisesRegex(SystemExit, '--span と一緒'):
                run_main('grid', 'CN-cls-052D', '--photo', 'P1', '--photos', d, '--out', d, '--ymin', '3')
            with self.assertRaisesRegex(SystemExit, 'a,b'):
                run_main('grid', 'CN-cls-052D', '--photo', 'P1', '--photos', d, '--out', d, '--span', '9')
            hf.holo_data, saved = (lambda: None), hf.holo_data
            try:
                with self.assertRaisesRegex(SystemExit, '--out と一緒'):
                    run_main('check', 'CN-cls-052D', '--photos', d, '--span', '60,110')
                with self.assertRaisesRegex(SystemExit, '--span と一緒'):
                    run_main('check', 'CN-cls-052D', '--photos', d, '--out', d, '--ymax', '30')
            finally:
                hf.holo_data = saved


class OutFrac(unittest.TestCase):
    K = np.array([[100.0, 0, 50], [0, 100.0, 50], [0, 0, 1]])
    rv, tv = np.zeros(3), np.array([0.0, 0.0, 10.0])

    def quad(self, x0, x1, y0=-1.0, y1=1.0):
        a, b, c, d = [x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]
        return a + b + c + a + c + d

    def test_fractions(self):
        Mc = np.zeros((100, 100), bool); Mc[:, :50] = True  # 画素 0〜49 が写真の影絵
        parts = [{'n': 0, 'id': 'in', 'at': [0, 0, 0], 'tris': self.quad(-3, -1), 'wires': []},     # 画素 20〜40：全部内
                 {'n': 1, 'id': 'half', 'at': [0, 0, 0], 'tris': self.quad(-1, 1), 'wires': []},    # 画素 40〜60：半分外
                 {'n': 2, 'id': 'out', 'at': [0, 0, 0], 'tris': self.quad(2, 4), 'wires': []},      # 画素 70〜90：全部外
                 {'n': 3, 'id': 'wire', 'at': [0, 0, 0], 'tris': [], 'wires': [0, 0, 0, 1, 1, 0]},  # 線だけ：測らない
                 {'n': 4, 'id': 'tiny', 'at': [0, 0, 0], 'tris': self.quad(0, 0.05, 0, 0.05), 'wires': []}]
        rows = hf.part_out_fracs(parts, self.K, self.rv, self.tv, Mc, (100, 100), lambda at: at[0] + 7.0)
        fr = {r['id']: r['out_frac'] for r in rows}
        self.assertEqual(fr['in'], 0.0)
        self.assertAlmostEqual(fr['half'], 0.5, delta=0.03)
        self.assertEqual(fr['out'], 1.0)
        self.assertIsNone(fr['wire']); self.assertIsNone(fr['tiny'])
        self.assertEqual(rows[0]['x_m'], 7.0)
        self.assertGreater(rows[1]['area_px'], 300)

    def test_warning_threshold_is_above_0_25(self):
        self.assertEqual(hf.OUT_FRAC_WARN, 0.25)
        rows = [{'n': 0, 'id': 'a', 'x_m': 1.0, 'area_px': 100, 'out_px': 25, 'out_frac': 0.25},
                {'n': 1, 'id': 'b', 'x_m': 2.0, 'area_px': 1000, 'out_px': 251, 'out_frac': 0.251},
                {'n': 2, 'id': 'c', 'x_m': 3.0, 'area_px': 0, 'out_px': 0, 'out_frac': None}]
        buf = io.StringIO(); hf.print_out_fracs('P9', rows, buf)
        lines = [l for l in buf.getvalue().splitlines() if l.startswith('P9：部品 ')]
        self.assertEqual(len(lines), 1); self.assertIn('部品 1（b）', lines[0])
        self.assertIn('証拠にならない', buf.getvalue())


class Fetch(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.photos = os.path.join(self.tmp.name, 'photos'); self.sat = os.path.join(self.tmp.name, 'sat')
        self.saved = (hs.load_table, hf.FETCHER, hf.cmd_mask, hf.subprocess.run)
        self.addCleanup(lambda: (setattr(hs, 'load_table', self.saved[0]), setattr(hf, 'FETCHER', self.saved[1]), setattr(hf, 'cmd_mask', self.saved[2]), setattr(hf.subprocess, 'run', self.saved[3])))
        self.table = {'CN-cls-052D': [
            {'id': 'P1', 'get': 'commons', 'file': 'a.png', 'width': 64, 'size': [64, 32]},
            {'id': 'S2', 'get': 'esri', 'lat': 18.23075, 'lon': 109.67779, 'version': 48925, 'zoom': 19, 'stern': [693.8, 996], 'bow': [801.6, 465]},
            {'id': 'S3', 'get': 'esri', 'lat': 31.3402, 'lon': 121.7438, 'version': 20512}]}
        hs.load_table = lambda path=hs.TABLE: self.table
        clock = Clock()
        self.masks = []
        hf.cmd_mask = lambda a: (self.masks.append(a.mask), open(a.mask, 'wb').close())
        self.tiles = []

        def fake_tile(args, **kw):  # タイルの curl だけ差し替える（乱数の絵を置く）
            out = args[args.index('-o') + 1]
            self.tiles.append(args[-1])
            cv2.imwrite(out, np.random.default_rng(len(self.tiles)).integers(0, 255, (256, 256, 3), dtype=np.uint8))
            return type('R', (), {'stdout': '200', 'stderr': '', 'returncode': 0})()
        hf.subprocess.run = fake_tile
        self.net = FakeNet(commons=png(64, 32))
        hf.FETCHER = hs.Fetcher(run=self.net, sleep=clock.sleep, clock=clock.now)

    def test_fetch_places_photo_makes_mask_and_both_kinds_of_satellite_pictures(self):
        # PNG の中身は大きさの頭だけなので、変換は読めない。変換を差し替えず、JPEG を返す形で流れを見る
        self.net.commons = jpeg(64, 32)
        out, err = run_main('fetch', 'CN-cls-052D', '--photos', self.photos, '--sat', self.sat)
        self.assertTrue(os.path.exists(os.path.join(self.photos, 'CN-cls-052D', 'P1.jpg')))
        self.assertEqual(self.masks, [os.path.join(self.photos, 'CN-cls-052D', 'P1_mask.png')])
        self.assertTrue(os.path.exists(os.path.join(self.sat, 'sat_CN-cls-052D_S2.jpg')))        # 艦尾・艦首の画素がある行：平面図
        self.assertTrue(os.path.exists(os.path.join(self.sat, 'sat_CN-cls-052D_S3_mosaic.jpg')))  # 無い行：画素の目盛の絵
        self.assertEqual(len(self.tiles), 50)  # 場所と版の違う 2 行で 25 枚ずつ

    def test_second_run_does_not_refetch(self):
        self.net.commons = jpeg(64, 32)
        run_main('fetch', 'CN-cls-052D', '--photos', self.photos, '--only', 'P1')
        n = len(self.net.calls)
        out, err = run_main('fetch', 'CN-cls-052D', '--photos', self.photos, '--only', 'P1')
        self.assertEqual(len(self.net.calls), n); self.assertIn('取らない', out)
        self.assertEqual(len(self.masks), 1)  # 影絵もある

    def test_satellite_is_skipped_without_sat_dir(self):
        self.net.commons = jpeg(64, 32)
        out, err = run_main('fetch', 'CN-cls-052D', '--photos', self.photos)
        self.assertIn('--sat', err); self.assertEqual(self.tiles, [])

    def test_size_mismatch_and_429_stop_with_message(self):
        self.net.commons = jpeg(65, 32)
        with self.assertRaisesRegex(SystemExit, '取るのを止めた'): run_main('fetch', 'CN-cls-052D', '--photos', self.photos, '--only', 'P1')
        self.assertFalse(os.path.exists(os.path.join(self.photos, 'CN-cls-052D', 'P1.jpg')))
        self.net.commons = '429'
        with self.assertRaisesRegex(SystemExit, '429 で止めた'): run_main('fetch', 'CN-cls-052D', '--photos', self.photos, '--only', 'P1')

    def test_places_inside_repo_stop(self):
        inside = os.path.join(ROOT, 'profiles', 'tools', '_no_such_dir_for_test')
        for args in (('--photos', inside), ('--photos', self.photos, '--sat', inside)):
            with self.assertRaisesRegex(SystemExit, 'リポジトリの中'): run_main('fetch', 'CN-cls-052D', *args)
        self.assertFalse(os.path.exists(inside)); self.assertEqual(self.net.calls, [])

    def test_existing_sat_command_names_are_unchanged(self):
        out, err = run_main('sat', 'CN-cls-052D', '--lat', '18.23075', '--lon', '109.67779', '--version', '48925', '--out', self.sat)
        self.assertTrue(os.path.exists(os.path.join(self.sat, 'sat_CN-cls-052D_mosaic.jpg')))


if __name__ == '__main__':
    unittest.main()
