"""holo_fit.py の新しい引数・出力の試験（fetch の流れ・--span の絵の大きさ・置いた部品のはみ出し・引数の誤り）。
cv2・numpy・scipy が要る（無い環境では test/holo-tools.test.mjs が飛ばす）。ネットワーク・rembg・node は使わない。"""
import io, json, os, sys, tempfile, unittest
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


class FetchBase(unittest.TestCase):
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


class Fetch(FetchBase):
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


class Prepare(FetchBase):
    """fetch --prepare：写真・影絵・衛星画像を一度にそろえる。429 の行は飛ばして先へ進み、最後に報告する"""

    def setUp(self):
        super().setUp()
        self.table['CN-cls-052D'] = [
            {'id': 'P1', 'get': 'commons', 'file': 'a.jpg', 'width': 64, 'size': [64, 32]},
            {'id': 'P2', 'get': 'commons', 'file': 'b.jpg', 'width': 64, 'size': [64, 32]},
            {'id': 'P3', 'get': 'commons', 'file': 'c.jpg', 'width': 64, 'size': [64, 32]},
            self.table['CN-cls-052D'][2]]
        self.net.commons = jpeg(64, 32)
        self.clock = Clock()

        def mixed(args):
            if args[0] == 'curl' and 'b.jpg' in args[-1]:
                self.net.calls.append(list(args))
                return type('R', (), {'stdout': '429', 'stderr': '', 'returncode': 0})()
            return self.net(args)
        hf.FETCHER = hs.Fetcher(run=mixed, sleep=self.clock.sleep, clock=self.clock.now)

    def test_skips_the_429_row_keeps_going_and_reports(self):
        out, err = run_main('fetch', 'CN-cls-052D', '--photos', self.photos, '--prepare')
        d = os.path.join(self.photos, 'CN-cls-052D')
        self.assertTrue(os.path.exists(os.path.join(d, 'P1.jpg'))); self.assertTrue(os.path.exists(os.path.join(d, 'P3.jpg')))
        self.assertFalse(os.path.exists(os.path.join(d, 'P2.jpg')))
        self.assertEqual(self.masks, [os.path.join(d, 'P1_mask.png'), os.path.join(d, 'P3_mask.png')])  # 飛ばした行の影絵は作らない
        self.assertIn('P2：飛ばした', out); self.assertIn("飛ばした行 ['P2']", out); self.assertIn('--only P2', out)
        self.assertEqual(len([u for u in self.net.urls() if 'commons' in u]), 3)  # 429 の後も残りの行を取る。取り直しはしない
        self.assertTrue(all(w >= hs.COMMONS_GAP_S - 1e-6 for w in self.clock.slept) and len(self.clock.slept) == 2)  # 1 枚ごとに 20 秒あける
        ua = {c[c.index('-A') + 1] for c in self.net.calls if c[0] == 'curl'}
        self.assertEqual(ua, {hs.USER_AGENT})  # 名乗りは変えない

    def test_sat_dir_defaults_next_to_photos_and_both_satellite_kinds_are_made(self):
        run_main('fetch', 'CN-cls-052D', '--photos', self.photos, '--prepare', '--only', 'P1,S3')
        self.assertTrue(os.path.exists(os.path.join(self.sat, 'sat_CN-cls-052D_S3_mosaic.jpg')))

    def test_without_prepare_429_still_stops(self):
        with self.assertRaisesRegex(SystemExit, '429 で止めた'):
            run_main('fetch', 'CN-cls-052D', '--photos', self.photos)
        self.assertEqual(self.masks, [])

    def test_second_prepare_does_not_refetch_kept_rows(self):
        run_main('fetch', 'CN-cls-052D', '--photos', self.photos, '--prepare', '--only', 'P1')
        n = len(self.net.calls)
        out, err = run_main('fetch', 'CN-cls-052D', '--photos', self.photos, '--prepare', '--only', 'P1')
        self.assertEqual(len(self.net.calls), n); self.assertIn('既にある', out)


class SatProbe(unittest.TestCase):
    """sat：5×5 枚を取り始める前に、中心の 1 枚で版・ズームのタイルの有無を見る（ネットワークは使わず、subprocess.run を差し替える）"""
    LAT, LON = 30.009, 122.064  # 舟山・定海。版 48925 はズーム 18 まで

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.out = os.path.join(self.tmp.name, 'sat')
        self.saved = hf.subprocess.run
        self.addCleanup(lambda: setattr(hf.subprocess, 'run', self.saved))
        self.calls, self.max_zoom, self.code_other, self.codes = [], 18, '404', {}
        hf.subprocess.run = self.fake

    def fake(self, args, **kw):
        url, out = args[-1], args[args.index('-o') + 1]
        z = int(url.split('/tile/')[1].split('/')[1]); self.calls.append(z)
        if self.code_other == '000':
            return type('R', (), {'stdout': '000', 'stderr': 'Could not resolve host', 'returncode': 6})()
        if z in self.codes:  # このズームだけ決まった番号を返す（403・429・500 など）
            return type('R', (), {'stdout': self.codes[z], 'stderr': '', 'returncode': 0})()
        ok = z <= self.max_zoom
        if ok:
            cv2.imwrite(out, np.random.default_rng(len(self.calls)).integers(0, 255, (256, 256, 3), dtype=np.uint8))
        return type('R', (), {'stdout': '200' if ok else self.code_other, 'stderr': '', 'returncode': 0})()

    def sat(self, zoom='19', version='48925'):
        return run_main('sat', 'CN-cls-052D', '--lat', str(self.LAT), '--lon', str(self.LON), '--version', version, '--zoom', zoom, '--out', self.out)

    def test_missing_zoom_stops_after_one_tile_and_names_the_best_zoom(self):
        with self.assertRaises(SystemExit) as c: self.sat('19')
        msg = str(c.exception)
        self.assertIn('この版・ズームではタイルが無い', msg); self.assertIn('版 48925・ズーム 19', msg); self.assertIn('HTTP 404', msg)
        self.assertIn('取れる最大のズームの見込みは 18', msg); self.assertIn('--zoom 18', msg)
        self.assertEqual(self.calls, [19, 18])  # 25 枚を取らない。中心の 1 枚と、1 つ下のズームの 1 枚だけ
        self.assertFalse(os.path.exists(os.path.join(self.out, 'sat_CN-cls-052D_mosaic.jpg')))
        self.assertEqual([f for f in os.listdir(os.path.join(self.out, 'tiles')) if f.startswith('48925_19_')], [])  # 取れなかったタイルを残さない

    def test_steps_down_one_zoom_at_a_time(self):
        self.max_zoom = 16
        with self.assertRaises(SystemExit) as c: self.sat('19')
        self.assertIn('見込みは 16', str(c.exception)); self.assertEqual(self.calls, [19, 18, 17, 16])

    def test_no_zoom_works_down_to_the_floor_and_says_so(self):
        self.max_zoom = 3
        with self.assertRaises(SystemExit) as c: self.sat('19')
        self.assertIn(f'ズーム 18〜{hf.SAT_ZOOM_FLOOR} も取れない', str(c.exception)); self.assertEqual(self.calls, list(range(19, hf.SAT_ZOOM_FLOOR - 1, -1)))

    def test_network_failure_is_not_reported_as_missing_tiles(self):
        self.code_other = '000'
        with self.assertRaises(SystemExit) as c: self.sat('19')
        self.assertNotIn('タイルが無い', str(c.exception)); self.assertIn('通信', str(c.exception)); self.assertEqual(self.calls, [19])

    def test_http_errors_other_than_404_are_network_failures(self):
        for code in ('403', '429', '500', '503'):
            with self.subTest(code=code):
                self.calls.clear(); self.codes = {19: code}
                with self.assertRaises(SystemExit) as c: self.sat('19')
                msg = str(c.exception)
                self.assertNotIn('タイルが無い', msg); self.assertIn('通信の失敗', msg); self.assertIn(f'HTTP {code}', msg)
                self.assertNotIn('見込み', msg); self.assertEqual(self.calls, [19])  # ズームを下げて調べない

    def test_404_still_steps_down_beside_other_codes(self):
        self.codes = {19: '404'}  # 404 は「タイルが無い」。番号を見分けても下げて調べる
        with self.assertRaises(SystemExit) as c: self.sat('19')
        self.assertIn('この版・ズームではタイルが無い', str(c.exception)); self.assertIn('見込みは 18', str(c.exception)); self.assertEqual(self.calls, [19, 18])

    def test_network_failure_while_stepping_down_stops_without_a_guess(self):
        self.max_zoom = 15; self.codes = {17: '429'}
        with self.assertRaises(SystemExit) as c: self.sat('19')
        msg = str(c.exception)
        self.assertIn('ズーム 17 で通信の失敗', msg); self.assertIn('HTTP 429', msg); self.assertNotIn('見込みは', msg); self.assertNotIn('も取れない', msg)
        self.assertEqual(self.calls, [19, 18, 17])  # 16・15 は調べない

    def test_zoom_at_the_floor_does_not_step_below_it(self):
        self.max_zoom = 3
        with self.assertRaises(SystemExit) as c: self.sat(str(hf.SAT_ZOOM_FLOOR))
        msg = str(c.exception)
        self.assertIn(f'下限（{hf.SAT_ZOOM_FLOOR}）以下なので、下げて調べない', msg); self.assertNotIn('も取れない', msg)
        self.assertEqual(self.calls, [hf.SAT_ZOOM_FLOOR])
        self.calls.clear()
        with self.assertRaises(SystemExit) as c: self.sat(str(hf.SAT_ZOOM_FLOOR + 1))  # 境目の上：下限の 1 枚だけ調べる
        msg = str(c.exception)
        self.assertIn(f'ズーム {hf.SAT_ZOOM_FLOOR} も取れない（{hf.SAT_ZOOM_FLOOR}:404）', msg); self.assertNotIn('〜', msg)  # 1 枚だけ調べたので「15〜15」と書かない
        self.assertEqual(self.calls, [hf.SAT_ZOOM_FLOOR + 1, hf.SAT_ZOOM_FLOOR])
        self.calls.clear()
        with self.assertRaises(SystemExit) as c: self.sat(str(hf.SAT_ZOOM_FLOOR + 2))  # 2 枚調べたときは範囲で書く
        self.assertIn(f'ズーム {hf.SAT_ZOOM_FLOOR + 1}〜{hf.SAT_ZOOM_FLOOR} も取れない', str(c.exception))

    def test_available_zoom_fetches_25_tiles_once_and_keeps_the_probe_tile(self):
        out, err = self.sat('18')
        self.assertEqual(len(self.calls), 25)  # 中心の 1 枚は確かめで取り、並べるときに取り直さない
        self.assertTrue(os.path.exists(os.path.join(self.out, 'sat_CN-cls-052D_mosaic.jpg')))
        n = len(self.calls); self.sat('18'); self.assertEqual(len(self.calls), n)  # 取ったタイルは取り直さない（確かめも取らない）

    def test_cached_tiles_are_not_probed_or_fetched_again(self):
        self.sat('18')
        self.max_zoom = 0; self.calls.clear()  # 取り直せば 404 になる状態でも、残っているタイルで進む
        self.sat('18')
        self.assertEqual(self.calls, [])


class Details(unittest.TestCase):
    """細部ごとの重なり・ブロックごとの絵・部品の写り・警告の一覧"""
    PLAN = {'length_m': 100.0, 'blocks': [{'name': 'a', 'x': [10, 20], 'levels': [{'y': 5.0}, {'y': 9.0}]}, {'name': 'b', 'x': [40, 50]}]}

    def test_block_rows(self):
        r = hf.block_rows(self.PLAN, 20.0)
        self.assertEqual([(b['i'], b['name'], b['x'], b['ymin'], b['ymax']) for b in r], [(0, 'a', [10, 20], 5.0, 9.0), (1, 'b', [40, 50], 0.0, 20.0)])

    def test_block_region_cuts_by_x_and_iou_is_none_when_empty(self):
        new = {'xa': -50.0, 'xb': 50.0, 'length_m': 100.0}
        K = np.array([[1000.0, 0, 500], [0, 1000.0, 300], [0, 0, 1.0]])
        rv = np.zeros(3); tv = np.array([0.0, 0.0, 120.0])  # 正面から見る（x 方向が画面の横）
        a = hf.block_region(new, K, rv, tv, (1000, 600), [10, 20], 0.01)
        b = hf.block_region(new, K, rv, tv, (1000, 600), [40, 50], 0.01)
        self.assertTrue(a.any() and b.any()); self.assertFalse((a & b).any())  # x の範囲の違う帯は重ならない
        cols = np.where(a.any(0))[0]
        self.assertAlmostEqual(cols.min(), 500 + 1000 * (-50 + 10) / 120, delta=3)  # 艦尾から 10 m = 立体の x -40（奥行き 120 m）
        self.assertIsNone(hf.iou_or_none(np.zeros((4, 4), bool), np.zeros((4, 4), bool)))
        self.assertEqual(hf.iou_or_none(a, a), 1.0)

    def test_block_overlaps_only_count_inside_the_blocks_x_range(self):
        new = {'xa': -50.0, 'xb': 50.0, 'length_m': 100.0, 'B': 0.02, 'H': 10.0}
        K = np.array([[1000.0, 0, 500], [0, 1000.0, 300], [0, 0, 1.0]]); rv = np.zeros(3); tv = np.array([0.0, 0.0, 120.0])
        size = (1000, 600); up = np.ones((600, 1000), bool)
        Mc = np.zeros((600, 1000), bool); Mc[200:400, 100:900] = True
        mn = Mc.copy(); mn[:, 170:260] = False
        mo = Mc.copy()
        blocks = hf.block_rows({'blocks': [{'name': 'a', 'x': [10, 20]}, {'name': 'b', 'x': [60, 70]}]}, 10.0)
        rows = hf.block_overlaps(blocks, new, K, rv, tv, size, up, Mc, mo, mn)
        self.assertEqual(rows[0]['old'], 1.0); self.assertLess(rows[0]['new'], 0.9)  # 欠けた所を含むブロックだけ数が下がる
        self.assertEqual((rows[1]['old'], rows[1]['new']), (1.0, 1.0))                # 欠けと関わらないブロックは変わらない（全体の数に薄まらない）
        self.assertLess(hf.iou(mn & up, Mc & up), 1.0)

    def test_block_picture_long_side_is_800(self):
        img = np.zeros((3000, 4000, 3), np.uint8)
        to_px = lambda x, y: np.array([100 + x * 20.0, 2000 - y * 20.0])
        for n in (1, 2):
            for sp in ((9.5, 20.5), (39.5, 50.5), (0, 150)):
                big, box, k = hf.span_view(img, to_px, sp, 3.0, 11.0, n=n, max_px=hf.BLOCK_MAX)
                h, w = big.shape[:2]
                self.assertLessEqual(max(w, h * n), 800, (sp, n)); self.assertGreater(max(w, h * n), 700, (sp, n))  # 決まった大きさ（長辺 800 ほど）

    def test_per_block_needs_out(self):
        hf.holo_data, saved = (lambda: None), hf.holo_data
        try:
            with tempfile.TemporaryDirectory() as d:
                with self.assertRaisesRegex(SystemExit, '--out と一緒'):
                    run_main('check', 'CN-cls-052D', '--photos', d, '--per-block')
        finally:
            hf.holo_data = saved

    def test_parts_table_origin_and_bbox(self):
        K = np.array([[1000.0, 0, 500], [0, 1000.0, 300], [0, 0, 1.0]]); rv = np.zeros(3); tv = np.array([0.0, 0.0, 100.0])
        tri = [[-1, 0, 0], [1, 0, 0], [0, 2, 0]]
        parts = [{'n': 3, 'id': 'p', 'at': [0, 0, 0], 'tris': [c for v in tri for c in v], 'wires': []},
                 {'n': 4, 'id': 'w', 'at': [5, 0, 0], 'tris': [], 'wires': [5, 0, 0, 5, 4, 0]}]
        rows = hf.parts_table(parts, K, rv, tv, (1000, 600), [{'n': 3, 'area_px': 20, 'out_frac': 0.5}])
        self.assertEqual(rows[0]['origin_px'], [500.0, 300.0])
        bb = rows[0]['bbox_px']; self.assertAlmostEqual(bb[2] - bb[0], 20, delta=2); self.assertAlmostEqual(bb[3] - bb[1], 20, delta=2)  # 2 m = 20 px
        self.assertEqual((rows[0]['out_frac'], rows[1]['out_frac'], rows[1]['contours_px']), (0.5, None, []))
        self.assertEqual(rows[1]['bbox_px'], [550.0, 300.0, 550.0, 340.0])

    def test_tables_are_written_for_pr(self):
        pr = {'photos': {'P1': {'size': [64, 32], 'parts': [{'n': 0, 'id': 'a|b', 'origin_px': [1.0, 2.0], 'bbox_px': [0.0, 0.0, 4.0, 6.0], 'contours_px': [[[0, 0], [4, 0], [4, 6]]], 'area_px': 12, 'out_frac': None}]}},
              'blocks': {'P1': [{'i': 0, 'name': 'a', 'x': [1, 2], 'old': 0.8, 'new': 0.7}]}}
        with tempfile.TemporaryDirectory() as d:
            hf.write_tables(d, 'X', pr, {'lines': ['警告の文']}, [{'i': 0, 'name': 'a', 'x': [1, 2]}])
            import json as J
            j = J.load(open(os.path.join(d, 'parts_table_X.json'), encoding='utf-8'))
            tsv = open(os.path.join(d, 'parts_table_X.tsv'), encoding='utf-8').read().splitlines()
            md = open(os.path.join(d, 'pr_X.md'), encoding='utf-8').read()
        self.assertEqual(j['photos']['P1']['parts'][0]['origin_px'], [1.0, 2.0])
        self.assertEqual(tsv[1].split('\t')[:6], ['P1', '0', 'a|b', '1.0', '2.0', '0.0'])
        self.assertIn('0.800→0.700 ←', md); self.assertIn('a\\|b', md); self.assertIn('警告の文', md)

    def test_collect_warnings_lists_roof_leftovers_and_stays_quiet_otherwise(self):
        new = {'xa': -50.0, 'xb': 50.0, 'length_m': 100.0, 'deck': [[-50, 5.0], [50, 5.0]],
               'roof': [{'n': 1, 'id': 'H', 'mount': 0, 'x_m': 3.0, 'z': 0, 'base': 10.1, 'surface': 12.0}],
               'auto': [{'ra': -30.0, 'rb': -28.0, 'y0': 4.0, 'y1': 11.0, 'width': 2.0}]}
        w = hf.collect_warnings('NOPE', self.PLAN, new)
        txt = '\n'.join(w['lines'])
        self.assertIn('1.90 m 埋まる', txt); self.assertIn('艦尾から 20〜22 m', txt)
        self.assertEqual(len(w['roof']), 1); self.assertEqual(len(w['leftovers']), 1)
        quiet = hf.collect_warnings('NOPE', {'blocks': [{'name': 'a'}]}, {**new, 'roof': [], 'auto': []})
        self.assertEqual([l for l in quiet['lines'] if '埋まる' in l or '名残り' in l and '個' in l], [])

    def test_collect_warnings_items_and_wall_panels(self):
        new = {'xa': -50.0, 'xb': 50.0, 'length_m': 100.0, 'deck': [[-50, 5.0], [50, 5.0]], 'roof': [], 'auto': [],
               'wall_panels': {'n': 2, 'problems': ['壁に貼る板 A の表の点が、壁の面から 0.40 m（0.02〜0.35 m の間に置く）']}}
        w = hf.collect_warnings('NOPE', self.PLAN, new)
        self.assertEqual([i[0] for i in w['items']], [hf.KIND_WALL])
        self.assertIn('壁に貼る板の確かめ：壁に貼る板 A', '\n'.join(w['lines']))
        quiet = hf.collect_warnings('NOPE', {'blocks': [{'name': 'a'}]}, {**new, 'wall_panels': {'n': 4, 'problems': []}})
        self.assertEqual([i for i in quiet['items'] if i[0] == hf.KIND_WALL], [])
        self.assertEqual(hf.collect_warnings('NOPE', {'blocks': [{'name': 'a'}]}, {**new, 'wall_panels': None})['wall'], [])

    def test_out_fracs_and_block_rows_return_their_warnings_for_the_summary(self):
        rows = [{'n': 1, 'id': 'b', 'x_m': 2.0, 'area_px': 1000, 'out_px': 251, 'out_frac': 0.251}]
        self.assertEqual(len(hf.print_out_fracs('P9', rows, io.StringIO())), 1)
        self.assertEqual(hf.print_out_fracs('P9', [{**rows[0], 'out_frac': 0.25}], io.StringIO()), [])
        with redirect_stderr(io.StringIO()):
            worse = hf.print_block_rows('P9', [{'i': 0, 'name': 'a', 'x': [1, 2], 'old': 0.9, 'new': 0.8}, {'i': 1, 'name': 'b', 'x': [3, 4], 'old': 0.8, 'new': 0.9}])
        self.assertEqual(len(worse), 1); self.assertAlmostEqual(worse[0][0], 0.1); self.assertIn('ブロック 0', worse[0][1])

    def test_check_ends_with_a_summary_of_the_warnings(self):
        # 実物の plan と fit で check を回す代わりに、cmd_check の入口を差し替えて、最後に要約が出ることを見る（写真が無ければ警告は艦級ぜんたいのだけ）
        saved = (hf.export, hf.holo_data, hf.ships_plan, hf.y_scale_of)
        hf.holo_data = lambda: None
        roof = [{'n': 1, 'id': 'H', 'mount': 0, 'x_m': 3.0, 'z': 0, 'base': 10.1, 'surface': 12.0}]
        hf.export = lambda cid, which, parts=True: {'xa': -50.0, 'xb': 50.0, 'length_m': 100.0, 'H': 20.0, 'B': 10.0, 'deck': [[-50, 5.0], [50, 5.0]], 'roof': roof,
                                                    'auto': [{'ra': -30.0, 'rb': -28.0, 'y0': 4.0, 'y1': 11.0, 'width': 2.0}], 'kp': [],
                                                    'wall_panels': {'n': 1, 'problems': ['壁に貼る板 A が形の内側にある']}, 'T': np.zeros((0, 3, 3)), 'tris': [], 'parts': []}
        hf.ships_plan = lambda c: None; hf.y_scale_of = lambda c: 1.0
        plan_path = os.path.join(ROOT, 'profiles/plan/CN-cls-052DL.json')
        self.assertTrue(os.path.exists(plan_path))
        try:
            out, err = run_main('check', 'CN-cls-052DL', '--photos', '/nonexistent')
        finally:
            hf.export, hf.holo_data, hf.ships_plan, hf.y_scale_of = saved
        tail = err[err.index('警告の要約'):]
        self.assertTrue(err.rstrip().endswith(tail.rstrip()))  # 要約は出力の最後
        self.assertIn('[全体] 屋根と部品の根元の食い違い 1 件', tail); self.assertIn('[全体] 壁に貼る板の配置 1 件', tail)
        self.assertIn('壁に貼る板の確かめ：壁に貼る板 A が形の内側にある', tail)

    def test_leftovers_and_notes_subcommands(self):
        saved = (hf.export, hf.holo_data)
        hf.holo_data = lambda: None
        hf.export = lambda cid, which, parts=True: {'xa': -50.0, 'xb': 50.0, 'length_m': 100.0, 'deck': [[-50, 5.0], [50, 5.0]], 'auto': [{'ra': -30.0, 'rb': -28.0, 'y0': 4.0, 'y1': 11.0, 'width': 2.0}]}
        try:
            out, err = run_main('leftovers', 'CN-cls-052DL')
            self.assertIn('側面図の名残り 1 個', out); self.assertIn('艦尾から 20〜22 m', out)
        finally:
            hf.export, hf.holo_data = saved
        # 注の一覧は作り物の置き場で試す（実物の注に頼らない）
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, 'profiles/plan'))
            with open(os.path.join(d, 'profiles/plan/Z.json'), 'w', encoding='utf-8') as f:
                f.write('{\n "blocks": [\n  {"name": "a", "note": "ここは作らない"}\n ]\n}\n')
            root, hf.ROOT = hf.ROOT, d
            try:
                out, err = run_main('notes', 'Z')
            finally:
                hf.ROOT = root
        self.assertIn('直す前の記述かもしれない', out); self.assertIn('Z.json:3', out); self.assertIn('「作らない」', out)


class CheckWiring(unittest.TestCase):
    """cmd_check の配線：引数（--photo・--no-parts・--out・--per-block・--span・--write）が、各部の処理（export・写真の選別・絵・表・書き込み）へつながること。
    node・実物の plan・向きの解き方は使わず、箱の艦と決まった向きの作り物で通す（数そのものは見ない。どの引数でどの出力が出るか・出ないか）"""
    L = 100.0

    def box(self, x0, x1, y0, y1, z):
        c = [[x, y, zz] for x in (x0, x1) for y in (y0, y1) for zz in (-z, z)]
        idx = [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)]
        return np.array([[c[i] for i in tri] for tri in idx], float)

    def setUp(self):
        self.root = tempfile.TemporaryDirectory(); self.photos = tempfile.TemporaryDirectory(); self.out = tempfile.TemporaryDirectory()
        os.makedirs(os.path.join(self.root.name, 'profiles/plan'))
        self.rv, self.tv = hf.look_at(np.array([0.0, 6.0, 140.0]), [0.0, 6.0, 0.0])
        self.K = np.array([[500.0, 0, 200], [0, 500.0, 150], [0, 0, 1.0]])
        T = self.box(-50, 50, 0, 10, 5)
        # 部品 1 つ（三角形と線）。艦尾から 60 m（立体の x=10）、高さ 10 m の上
        tri = self.box(9, 11, 10, 13, 1)
        self.new = {'xa': -50.0, 'xb': 50.0, 'length_m': self.L, 'H': 13.0, 'B': 10.0, 'deck': [[-50, 10.0], [50, 10.0]], 'roof': [], 'auto': [], 'kp': [],
                    'wall_panels': None, 'T': T, 'shape': 'sha', 'parts': [{'n': 0, 'id': 'P-A', 'at': [10.0, 10.0, 0.0], 'tris': tri.reshape(-1).tolist(), 'wires': [10.0, 13.0, 0.0, 10.0, 15.0, 0.0]}]}
        self.old = {**self.new, 'parts': [], 'roof': []}
        m = hf.render_mask(hf.clip_water(T), self.K, self.rv, self.tv, (400, 300))
        for pid in ('P1', 'P2'):
            os.makedirs(os.path.join(self.photos.name, 'X'), exist_ok=True)
            if pid == 'P2':
                continue  # P2 は写真も影絵も置かない（無い写真は飛ばして警告）
            cv2.imwrite(os.path.join(self.photos.name, 'X', f'{pid}.jpg'), np.full((300, 400, 3), 90, np.uint8))
            cv2.imwrite(os.path.join(self.photos.name, 'X', f'{pid}_mask.png'), m.astype(np.uint8) * 255)
        kps = [{'what': f'点{i}', 'at': [10 + 10 * i, 5.0, 0.0], 'px': [0, 0]} for i in range(8)]
        self.plan = {'length_m': self.L, 'sources': [{'id': 'P1'}, {'id': 'P2'}], 'blocks': [{'name': 'ブロック', 'x': [55, 65], 'y': [10, 13]}],
                     'checks': [{'photo': 'P1', 'keypoints': kps}, {'photo': 'P2', 'keypoints': kps}]}
        self.plan_path = os.path.join(self.root.name, 'profiles/plan/X.json')
        with open(self.plan_path, 'w', encoding='utf-8') as f:
            f.write(hf.dump_plan(self.plan))
        self.calls = {'export': [], 'holo_data': 0}
        self.saved = (hf.ROOT, hf.export, hf.holo_data, hf.ships_plan, hf.y_scale_of, hf.solve_check, hf.solve_pose)
        hf.ROOT = self.root.name
        def export(cid, which, parts=True):
            self.calls['export'].append((cid, which, parts))
            return dict(self.new if which == 'new' else self.old, **({} if parts or which == 'old' else {'parts': []}))
        def holo_data(): self.calls['holo_data'] += 1
        def solve_check(ck, new, sp, ysc, size, M=None):
            obj = [[x, 5.0, 0.0] for x in range(-40, 41, 10)][:8]
            pixc = hf.project(obj, self.K, self.rv, self.tv)
            return dict(K=self.K, rv=self.rv, tv=self.tv, err=1.0, obj=obj, pixc=pixc.tolist(), x0=0, y0=0, x1=400, y1=300, sc=1.0, Wc=400, Hc=300, flo=100.0, fhi=2000.0)
        def no_pose(*a, **k): raise RuntimeError('向きを解かない')
        hf.export, hf.holo_data, hf.ships_plan, hf.y_scale_of, hf.solve_check, hf.solve_pose = export, holo_data, (lambda c: None), (lambda c: 1.0), solve_check, no_pose

    def tearDown(self):
        hf.ROOT, hf.export, hf.holo_data, hf.ships_plan, hf.y_scale_of, hf.solve_check, hf.solve_pose = self.saved
        for d in (self.root, self.photos, self.out): d.cleanup()

    def run_check(self, *extra):
        return run_main('check', 'X', '--photos', self.photos.name, *extra)

    def files(self):
        return sorted(os.listdir(self.out.name))

    def test_photo_selects_one_photo_and_without_it_a_missing_photo_is_reported(self):
        out, err = self.run_check()
        rows = [l for l in out.splitlines() if l.startswith('{"photo"')]
        self.assertEqual(len(rows), 1)                                   # P1 だけ測れる。P2 は写真が無いので飛ばす
        self.assertIn('P2：写真か影絵が無い', err[err.index('警告の要約'):])  # 飛ばしたことは要約に出る
        self.assertEqual(self.files(), [])                               # --out が無ければ何も書かない
        self.assertIn('"photos": 1', out)                                # 艦級ぜんたいの平均の行
        out, err = self.run_check('--photo', 'P1')
        self.assertNotIn('P2', err)                                      # --photo P1 なら P2 は調べない
        self.assertEqual(len([l for l in out.splitlines() if l.startswith('{"photo"')]), 1)
        out, err = self.run_check('--photo', 'P2')
        self.assertEqual([l for l in out.splitlines() if l.startswith('{"photo"')], [])

    def test_no_parts_passes_parts_false_to_the_new_export_and_skips_part_output(self):
        self.run_check('--out', self.out.name)
        self.assertEqual(self.calls['export'], [('X', 'old', True), ('X', 'new', True)])
        with_parts = self.files()
        self.assertIn('parts_X_P1.jpg', with_parts)
        self.calls['export'].clear()
        for f in with_parts: os.unlink(os.path.join(self.out.name, f))
        self.run_check('--out', self.out.name, '--no-parts')
        self.assertEqual(self.calls['export'], [('X', 'old', True), ('X', 'new', False)])
        self.assertNotIn('parts_X_P1.jpg', self.files())               # 部品が無ければ部品の絵を書かない
        self.assertIn('cmp_X_P1.jpg', self.files())

    def test_out_writes_pictures_and_tables_per_option(self):
        out, err = self.run_check('--out', self.out.name)
        got = set(self.files())
        self.assertTrue({'cmp_X_P1.jpg', 'big_X_P1.jpg', 'diff_X_P1.jpg', 'parts_table_X.json', 'parts_table_X.tsv', 'pr_X.md'} <= got, got)
        self.assertFalse([f for f in got if '_blk' in f or '_span' in f], got)   # --per-block・--span が無ければ出ない
        self.assertIn('部品の番号', err)
        # --per-block：ブロックごとの絵と、ブロックごとの重なりの表
        self.run_check('--out', self.out.name, '--per-block')
        got = set(self.files())
        self.assertIn('diff_X_P1_blk00.jpg', got); self.assertIn('parts_X_P1_blk00.jpg', got)
        self.assertFalse([f for f in got if '_span' in f], got)
        md = open(os.path.join(self.out.name, 'pr_X.md'), encoding='utf-8').read()
        self.assertIn('ブロック', md)
        # --span：範囲を切った絵
        self.run_check('--out', self.out.name, '--span', '50,70')
        got = set(self.files())
        self.assertIn('diff_X_P1_span.jpg', got); self.assertIn('parts_X_P1_span.jpg', got)

    def test_per_block_rows_and_part_numbers_reach_stderr_and_the_pr_table_gets_the_warnings(self):
        self.new['roof'] = [{'n': 0, 'id': 'P-A', 'mount': 0, 'x_m': 60.0, 'z': 0.0, 'base': 10.1, 'surface': 12.0}]
        out, err = self.run_check('--out', self.out.name)
        self.assertIn('1.90 m 埋まる', err[:err.index('警告の要約')])        # 警告は要約の前（途中）にも標準エラーに出る
        self.assertIn('[全体] 屋根と部品の根元の食い違い 1 件', err[err.index('警告の要約'):])
        md = open(os.path.join(self.out.name, 'pr_X.md'), encoding='utf-8').read()
        self.assertIn('1.90 m 埋まる', md)                                 # PR に貼る表にも同じ警告が入る
        tsv = open(os.path.join(self.out.name, 'parts_table_X.tsv'), encoding='utf-8').read().splitlines()
        self.assertTrue(any(l.startswith('P1\t0\tP-A') for l in tsv), tsv)  # 写真ごとの部品の表

    def test_write_updates_the_plan_and_regenerates_the_data_only_with_write(self):
        self.run_check()
        self.assertEqual(self.calls['holo_data'], 1)                      # 入口の 1 回だけ
        before = open(self.plan_path, encoding='utf-8').read()
        self.assertEqual(before, hf.dump_plan(self.plan))                 # --write が無ければ plan は変わらない
        self.run_check('--photo', 'P1', '--write')
        self.assertEqual(self.calls['holo_data'], 3)                      # 入口 + 書いた後の作り直し
        written = json.load(open(self.plan_path, encoding='utf-8'))
        ck = {c['photo']: c for c in written['checks']}
        self.assertIn('iou', ck['P1']); self.assertEqual(ck['P1']['shape'], 'sha'); self.assertEqual(ck['P1']['pose'], 'keypoints')
        self.assertNotIn('iou', ck['P2'])                                 # --photo P1 なら P2 には書かない
        self.assertIn('az_deg', [s for s in written['sources'] if s['id'] == 'P1'][0]['view'])

    def test_option_conflicts_stop_before_anything_is_exported_or_written(self):
        for argv, msg in ((('--no-parts', '--write'), '併せて使わない'), (('--per-block',), '--out と一緒'), (('--span', '50,70'), '--out と一緒'), (('--ymin', '1', '--out', self.out.name), '--span と一緒')):
            with self.assertRaisesRegex(SystemExit, msg):
                self.run_check(*argv)
        self.assertEqual(self.calls['export'], [])
        self.assertEqual(self.files(), [])
        with self.assertRaises(SystemExit):                                  # リポジトリの中へは絵を書かない
            self.run_check('--out', os.path.join(self.root.name, 'pics'))
        self.assertEqual(self.calls['export'], [])


class OnProfile(unittest.TestCase):
    """y_scale を掛けない点：profile の中か縁から 0.3 m まで、段（levels）のブロックの x と段の高さの範囲の中か外 0.3 m まで（scripts/holo.mjs の onProfile と同じ）"""
    plan = {'blocks': [{'name': '段', 'x': [10, 20], 'levels': [{'y': 5, 'half': [[10, 1], [20, 1]]}, {'y': 9, 'half': [[12, 1], [20, 1]]}]},
                       {'name': '形', 'x': [30, 40], 'y': [5, 9], 'half': [[30, 1], [40, 1]], 'profile': [[30, 5], [40, 5], [40, 9], [30, 9]]}]}

    def test_levels_block_range(self):
        for at in ([15, 7], [10, 5], [20, 9], [9.75, 7], [15, 9.25], [15, 4.75]):
            self.assertTrue(hf.on_profile(self.plan, at), at)
        for at in ([9.65, 7], [20.35, 7], [15, 9.35], [15, 4.65], [25, 7]):
            self.assertFalse(hf.on_profile(self.plan, at), at)

    def test_kp_y_scales_only_outside(self):
        self.assertEqual(hf.kp_y(self.plan, [15, 7, 0], 0.8), 7)
        self.assertAlmostEqual(hf.kp_y(self.plan, [0, 5, 0], 0.8), 4.0)
        self.assertEqual(hf.kp_y(self.plan, [35, 7, 0], 0.8), 7)


if __name__ == '__main__':
    unittest.main()
