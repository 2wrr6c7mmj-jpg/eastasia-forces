"""資料の表（profiles/tools/holo_sources.json）と写真の取得（profiles/tools/holo_sources.py）の試験。標準ライブラリだけ。
ネットワークも pdfimages も使わない（取得は差し替えた run で試す）。test/holo-tools.test.mjs から回す。"""
import copy, os, sys, tempfile, types, unittest

ROOT = os.path.realpath(os.path.join(os.path.dirname(os.path.realpath(__file__)), '..'))
sys.path.insert(0, os.path.join(ROOT, 'profiles', 'tools'))
import holo_sources as hs  # noqa: E402


def rd(path):
    with open(path, 'rb') as f:
        return f.read()


def wr(path, data):
    with open(path, 'wb') as f:
        f.write(data)


def jpeg(w, h):
    """大きさだけ読める最小の JPEG の頭"""
    sof = bytes([8]) + h.to_bytes(2, 'big') + w.to_bytes(2, 'big') + bytes([3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1])
    return b'\xff\xd8\xff\xe0\x00\x04ab' + b'\xff\xc0' + (len(sof) + 2).to_bytes(2, 'big') + sof + b'\xff\xd9'


def png(w, h):
    return b'\x89PNG\r\n\x1a\n' + (13).to_bytes(4, 'big') + b'IHDR' + w.to_bytes(4, 'big') + h.to_bytes(4, 'big') + b'\x08\x02\x00\x00\x00'


class FakeNet:
    """curl・pdfimages の代わり。呼ばれた物を calls に残す。pdf_images は {画像の名前: bytes}、commons は bytes か HTTP の番号"""

    def __init__(self, pdf_images=None, commons=None, pdf_code='200'):
        self.calls, self.pdf_images, self.commons, self.pdf_code = [], pdf_images or {}, commons, pdf_code

    def __call__(self, args):
        self.calls.append(list(args))
        if args[0] == 'curl':
            out, url = args[args.index('-o') + 1], args[-1]
            code = self.pdf_code if 'mod.go.jp' in url else ('200' if isinstance(self.commons, bytes) else str(self.commons))
            if code == '200':
                wr(out, b'%PDF-1.4 fake' if 'mod.go.jp' in url else self.commons)
            return types.SimpleNamespace(returncode=0, stdout=code, stderr='')
        if args[0] == 'pdfimages':
            for name, data in self.pdf_images.items():
                wr(f'{args[-1]}-{name}.jpg', data)
            return types.SimpleNamespace(returncode=0, stdout='', stderr='')
        raise AssertionError(args)

    def urls(self):
        return [c[-1] for c in self.calls if c[0] == 'curl']


class Clock:
    def __init__(self): self.t, self.slept = 1000.0, []
    def now(self): return self.t
    def sleep(self, s): self.slept.append(s); self.t += s


def table():
    return {'X-cls-1': [
        {'id': 'P1', 'get': 'mod_pdf', 'pdf': '2022/p20220620_01', 'image': '005', 'size': [100, 50]},
        {'id': 'P2', 'get': 'commons', 'file': 'A_(DDG-1)_20180420.jpg', 'width': 120, 'size': [120, 60]},
        {'id': 'P3', 'get': 'commons', 'file': 'B_2.png', 'width': 80, 'size': [80, 40]},
        {'id': 'S1', 'get': 'esri', 'lat': 18.2, 'lon': 109.6, 'version': 48925, 'zoom': 19, 'stern': [1, 2], 'bow': [3.5, 4]}]}


def fixed(t):
    # pdfimages -j は <接頭辞>-<番号>.jpg を出す。表の image は i-005（接頭辞 i）
    t = copy.deepcopy(t)
    t['X-cls-1'][0]['image'] = 'i-005'
    return t


class TableShape(unittest.TestCase):
    def test_actual_table_is_valid(self):
        tbl = hs.load_table()
        self.assertTrue({'CN-cls-052D', 'CN-cls-055', 'CN-cls-054A'} <= set(tbl))

    def errs(self, edit):
        t = fixed(table()); edit(t['X-cls-1']); return hs.validate_table(t)

    def test_good_table_has_no_errors(self):
        self.assertEqual(hs.validate_table(fixed(table())), [])

    def test_pdf_without_number_is_accepted(self):
        # 2012 年ごろの統幕の発表は名前に _<番号> が無い（2012/p20121023）
        self.assertEqual(self.errs(lambda r: r[0].update(pdf='2012/p20121023')), [])
        self.assertTrue(self.errs(lambda r: r[0].update(pdf='2012/p20121023_1')))
        self.assertTrue(self.errs(lambda r: r[0].update(pdf='2013/p20121023')))

    def test_broken_tables_are_rejected(self):
        def img_bad(r): r[0]['image'] = '005'
        def no_size(r): del r[1]['size']
        def extra(r): r[1]['url'] = 'x'
        def kind(r): r[0]['get'] = 'ftp'
        def dup(r): r[1]['id'] = 'P1'
        def size_neg(r): r[1]['size'] = [120, -1]
        def size_str(r): r[1]['size'] = ['120', 60]
        def pdf_year(r): r[0]['pdf'] = '2021/p20220620_01'
        def pdf_form(r): r[0]['pdf'] = 'p20220620_01'
        def file_slash(r): r[1]['file'] = 'a/b.jpg'
        def file_ext(r): r[1]['file'] = 'a.gif'
        def width_float(r): r[1]['width'] = 1920.5
        def stern_only(r): del r[3]['bow']
        def lat(r): r[3]['lat'] = 99
        def zoom(r): r[3]['zoom'] = 0
        def version(r): r[3]['version'] = '48925'
        def idform(r): r[0]['id'] = 'p1'
        for f in (img_bad, no_size, extra, kind, dup, size_neg, size_str, pdf_year, pdf_form, file_slash, file_ext, width_float, stern_only, lat, zoom, version, idform):
            self.assertTrue(self.errs(f), f.__name__)
        for bad in ({}, {'X': []}, {'X': 'a'}, {'X': ['a']}, []):
            self.assertTrue(hs.validate_table(bad), repr(bad))

    def test_load_table_stops_on_broken_file(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 't.json'); wr(p, b'{"X": [{"id": "P1", "get": "mod_pdf"}]}')
            with self.assertRaises(SystemExit) as c: hs.load_table(p)
            self.assertIn('形が崩れている', str(c.exception))

    def test_unknown_class_and_id(self):
        t = fixed(table())
        with self.assertRaises(SystemExit): hs.entries(t, 'Y-cls-2')
        with self.assertRaises(SystemExit): hs.entries(t, 'X-cls-1', ['P9'])
        self.assertEqual([e['id'] for e in hs.entries(t, 'X-cls-1', ['P2'])], ['P2'])


class ImageSize(unittest.TestCase):
    def test_sizes(self):
        self.assertEqual(hs.image_size(jpeg(1468, 790)), (1468, 790, 'jpeg'))
        self.assertEqual(hs.image_size(png(1920, 617)), (1920, 617, 'png'))
        self.assertIsNone(hs.image_size(b'<html>'))
        self.assertIsNone(hs.image_size(b''))


class Fetch(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.photos = os.path.join(self.tmp.name, 'photos')
        self.clock = Clock(); self.logs = []

    def run_fetch(self, net, only=None, **kw):
        f = hs.Fetcher(run=net, sleep=self.clock.sleep, clock=self.clock.now)
        return hs.fetch_photos('X-cls-1', self.photos, table=fixed(table()), only=only, fetcher=f, convert=kw.pop('convert', lambda b: jpeg(80, 40)), log=self.logs.append, **kw)

    def test_mod_pdf_is_extracted_and_placed(self):
        net = FakeNet(pdf_images={'005': jpeg(100, 50)})
        res = self.run_fetch(net, ['P1'])
        self.assertEqual(res[0]['status'], 'fetched')
        self.assertEqual(hs.image_size(rd(os.path.join(self.photos, 'X-cls-1', 'P1.jpg')))[:2], (100, 50))
        self.assertEqual(net.urls(), ['https://www.mod.go.jp/js/pdf/2022/p20220620_01.pdf'])
        self.assertTrue(any(c[:2] == ['pdfimages', '-j'] for c in net.calls))
        self.assertTrue(os.path.exists(os.path.join(self.photos, '_pdf', 'p20220620_01.pdf')))
        self.assertTrue(all(hs.USER_AGENT in c for c in net.calls if c[0] == 'curl'))
        self.assertNotIn('@', hs.USER_AGENT)

    def test_pdf_dir_is_used_before_downloading(self):
        pdfs = os.path.join(self.tmp.name, 'pdfs'); os.makedirs(pdfs)
        wr(os.path.join(pdfs, 'p20220620_01.pdf'), b'%PDF-1.4 x')
        net = FakeNet(pdf_images={'005': jpeg(100, 50)})
        self.run_fetch(net, ['P1'], pdf_dir=pdfs)
        self.assertEqual(net.urls(), [])

    def test_size_mismatch_stops_and_places_nothing(self):
        net = FakeNet(pdf_images={'005': jpeg(101, 50)})
        with self.assertRaisesRegex(hs.FetchError, '101x50.*100x50'): self.run_fetch(net, ['P1'])
        self.assertFalse(os.path.exists(os.path.join(self.photos, 'X-cls-1', 'P1.jpg')))
        net = FakeNet(commons=jpeg(120, 61))
        with self.assertRaisesRegex(hs.FetchError, '120x61'): self.run_fetch(net, ['P2'])
        self.assertFalse(os.path.exists(os.path.join(self.photos, 'X-cls-1', 'P2.jpg')))

    def test_missing_image_number_stops(self):
        with self.assertRaisesRegex(hs.FetchError, 'i-005'): self.run_fetch(FakeNet(pdf_images={'006': jpeg(100, 50)}), ['P1'])

    def test_pdf_download_failure_stops(self):
        with self.assertRaises(hs.FetchError): self.run_fetch(FakeNet(pdf_code='403'), ['P1'])
        self.assertFalse(os.path.exists(os.path.join(self.photos, '_pdf', 'p20220620_01.pdf.part')))

    def test_existing_photo_with_matching_size_is_kept(self):
        os.makedirs(os.path.join(self.photos, 'X-cls-1'))
        wr(os.path.join(self.photos, 'X-cls-1', 'P2.jpg'), jpeg(120, 60))
        net = FakeNet(commons=jpeg(120, 60))
        res = self.run_fetch(net, ['P2'])
        self.assertEqual(res[0]['status'], 'kept'); self.assertEqual(net.calls, [])

    def test_existing_photo_with_other_size_is_refetched(self):
        os.makedirs(os.path.join(self.photos, 'X-cls-1'))
        wr(os.path.join(self.photos, 'X-cls-1', 'P2.jpg'), jpeg(10, 10))
        res = self.run_fetch(FakeNet(commons=jpeg(120, 60)), ['P2'])
        self.assertEqual(res[0]['status'], 'fetched')
        self.assertEqual(hs.image_size(rd(res[0]['path']))[:2], (120, 60))

    def test_commons_url_and_20_second_gap(self):
        net = FakeNet(commons=jpeg(120, 60))
        t = fixed(table()); t['X-cls-1'].insert(2, dict(t['X-cls-1'][1], id='P2b'))
        f = hs.Fetcher(run=net, sleep=self.clock.sleep, clock=self.clock.now)
        hs.fetch_photos('X-cls-1', self.photos, table=t, only=['P2', 'P2b'], fetcher=f, log=self.logs.append)
        self.assertEqual(net.urls()[0], 'https://commons.wikimedia.org/wiki/Special:FilePath/A_(DDG-1)_20180420.jpg?width=120')
        self.assertEqual(len(net.urls()), 2)
        self.assertEqual(len(self.clock.slept), 1)  # 最初の 1 枚の前は待たない・2 枚目の前に 20 秒
        self.assertAlmostEqual(self.clock.slept[0], hs.COMMONS_GAP_S, delta=0.01)
        self.assertEqual(hs.COMMONS_GAP_S, 20)

    def test_commons_429_stops_without_retry(self):
        net = FakeNet(commons='429')
        with self.assertRaises(hs.RateLimited): self.run_fetch(net, ['P2', 'P3'])
        self.assertEqual(len(net.urls()), 1)  # 取り直さない・次の写真へ進まない
        self.assertEqual(self.clock.slept, [])

    def test_commons_png_is_converted(self):
        res = self.run_fetch(FakeNet(commons=png(80, 40)), ['P3'])
        self.assertEqual(hs.image_size(rd(res[0]['path'])), (80, 40, 'jpeg'))
        with self.assertRaisesRegex(hs.FetchError, 'PNG'):
            f = hs.Fetcher(run=FakeNet(commons=png(80, 40)), sleep=self.clock.sleep, clock=self.clock.now)
            hs.fetch_photos('X-cls-1', os.path.join(self.tmp.name, 'p2'), table=fixed(table()), only=['P3'], fetcher=f, log=self.logs.append)

    def test_non_image_reply_stops(self):
        with self.assertRaisesRegex(hs.FetchError, 'JPEG・PNG でない'): self.run_fetch(FakeNet(commons=b'<html>error</html>'), ['P2'])

    def test_satellite_rows_are_not_fetched_here(self):
        net = FakeNet(); self.assertEqual(self.run_fetch(net, ['S1']), []); self.assertEqual(net.calls, [])

    def test_place_inside_repo_stops_before_any_fetch(self):
        net = FakeNet(commons=jpeg(120, 60))
        inside = os.path.join(ROOT, 'profiles', 'tools', '_no_such_dir_for_test')
        f = hs.Fetcher(run=net, sleep=self.clock.sleep, clock=self.clock.now)
        with self.assertRaisesRegex(SystemExit, 'リポジトリの中'):
            hs.fetch_photos('X-cls-1', inside, table=fixed(table()), fetcher=f, log=self.logs.append)
        self.assertEqual(net.calls, []); self.assertFalse(os.path.exists(inside))
        # 置き場が外でも、PDF の置き場がリポジトリの中なら止まる
        with self.assertRaisesRegex(SystemExit, 'リポジトリの中'):
            hs.fetch_photos('X-cls-1', self.photos, table=fixed(table()), pdf_dir=ROOT, fetcher=f, log=self.logs.append)
        # 内への symlink も止まる
        link = os.path.join(self.tmp.name, 'link'); os.symlink(ROOT, link)
        with self.assertRaisesRegex(SystemExit, 'リポジトリの中'): hs.out_of_repo(link)


if __name__ == '__main__':
    unittest.main()
