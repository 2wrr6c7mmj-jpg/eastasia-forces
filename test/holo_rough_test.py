"""立体の粗い外形の道具（profiles/tools/holo_rough.py・holo_data.py）の試験。標準ライブラリだけ。
写真から読んだ数の外形（photo）の書き方の確かめと、全幅・喫水をどの値から決めるかを見る。"""
import os, sys, unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'profiles', 'tools'))
import holo_data  # noqa: E402
import holo_rough  # noqa: E402

SQUARE = [[0, 0], [0, 5], [100, 6], [98, 0]]


def entry(**kw):
    return {'kind': 'photo', 'outline': SQUARE, 'source': {'author': '防衛省統合幕僚監部', 'name': '報道発表 2022-07-28 の写真'}, 'note': '試験用', **kw}


class ReadOutline(unittest.TestCase):
    def test_photo_row(self):
        pts, src, text = holo_rough.read_outline('X', entry(), 100)
        self.assertEqual(pts, SQUARE)
        self.assertEqual(src, {'kind': 'photo', 'name': '報道発表 2022-07-28 の写真', 'author': '防衛省統合幕僚監部', 'license': 'photo-read'})
        self.assertEqual(text, '側面図の元：防衛省統合幕僚監部 の写真・図（報道発表 2022-07-28 の写真）から読んだ数で起こした粗い外形（写真・図は持たない）')
        # 立体の一覧（ships.json）の出典の文と同じ
        self.assertEqual(holo_data.credit({'source': src})['text'], text)

    def test_kinds(self):
        self.assertEqual(set(holo_rough.READ), {'drawing', 'photo'})
        self.assertEqual(holo_rough.KINDS, {'drawing', 'photo', 'borrow', 'estimate', 'length'})

    def test_drawing_row_is_kept(self):
        _, src, text = holo_rough.read_outline('X', entry(kind='drawing'), 100)
        self.assertEqual(src['license'], 'model-manual')
        self.assertEqual(holo_data.credit({'source': src})['text'], text)

    def test_length_must_match(self):
        holo_rough.read_outline('X', entry(), 101.9)
        holo_rough.read_outline('X', entry(), 98.1)
        for L in (102.2, 97.9):
            with self.assertRaisesRegex(SystemExit, '全長'):
                holo_rough.read_outline('X', entry(), L)

    def test_source_must_be_plain_text(self):
        for bad in ({'author': 'A'}, {'author': '', 'name': 'B'}, {'author': 'A', 'name': 'x.jpg の写真'}, {'author': 'A', 'name': 'x.jpgの写真'}, {'author': 'p1.webpの作者', 'name': 'B'}, {'author': 'A', 'name': 'https://example.com/ の写真'},
                    {'author': 'A & B', 'name': 'C'}, {'author': 'A', 'name': '<b>'}):
            with self.assertRaisesRegex(SystemExit, '出典'):
                holo_rough.read_outline('X', entry(source=bad), 100)


class Length(unittest.TestCase):
    def setUp(self):
        self.keep = holo_rough.C, holo_rough.geom_length
        c = lambda x=None: {'specs': {'length_m': [{'v': x}]} if x else {}}
        holo_rough.C = {'DATA': c(100), 'GEOM': c(), 'NONE': c()}
        holo_rough.geom_length = lambda cid: 90 if cid in ('GEOM', 'DATA') else None

    def tearDown(self):
        holo_rough.C, holo_rough.geom_length = self.keep

    def test_order_of_sources(self):
        self.assertEqual(holo_rough.length('DATA', {'length_m': 80}), (100, False))
        self.assertEqual(holo_rough.length('GEOM', {'length_m': 80, 'from': 'DATA'}), (90, True))
        self.assertEqual(holo_rough.length('NONE', {'length_m': 80, 'from': 'DATA'}), (80, True))
        self.assertEqual(holo_rough.length('NONE', {'from': 'DATA'}), (100, True))
        with self.assertRaisesRegex(SystemExit, '全長が無い'):
            holo_rough.length('NONE', {'beam_m': 9})


class ValueOf(unittest.TestCase):
    """値が割れた艦級では、確度の高い値を使う（同じ確度なら最初）"""
    def test_pick(self):
        c = lambda *a: [{'v': x, 'conf': k} for x, k in a]
        self.assertEqual(holo_data.v(c((14, 'low'), (5.4, 'medium'))), 5.4)
        self.assertEqual(holo_data.v(c((15.9, 'low'), (8.1, 'medium'), (8.2, 'medium'))), 8.1)
        self.assertEqual(holo_data.v(c((3, 'high'), (4, 'medium'))), 3)
        self.assertEqual(holo_data.v(c(({'min': 5, 'max': 6}, 'low'))), 6)
        self.assertEqual(holo_data.v([{'v': 7}]), 7)
        self.assertIsNone(holo_data.v([]))
        self.assertIsNone(holo_data.v(None))
        self.assertIs(holo_rough.v, holo_data.v)


class Dims(unittest.TestCase):
    def claim(self, x):
        return [{'v': x, 'src': ['S'], 'conf': 'low'}]

    def test_order_of_sources(self):
        data = {'beam_m': self.claim(17), 'draft_m': self.claim(6)}
        parent = {'beam_m': self.claim(16), 'draft_m': self.claim(5)}
        row, prow = {'beam_m': 15.5, 'draft_m': 4.5}, {'beam_m': 15, 'draft_m': 4}
        est = ['全幅', '喫水']
        self.assertEqual(holo_data.dims(100, False, data, parent, row, prow), (17, 6, []))
        self.assertEqual(holo_data.dims(100, False, {}, parent, row, prow), (15.5, 4.5, est))
        self.assertEqual(holo_data.dims(100, False, {}, parent, {}, prow), (16, 5, est))
        self.assertEqual(holo_data.dims(100, False, {}, {}, {}, prow), (15, 4, est))
        self.assertEqual(holo_data.dims(100, False, {}, {}, {}, {}), (12.0, 3.5, est))
        self.assertEqual(holo_data.dims(100, True, {}, {}, {}, {}), (10.0, 8.0, est))

    def test_one_side_only(self):
        self.assertEqual(holo_data.dims(100, False, {'beam_m': self.claim(17)}, {}, {'beam_m': 15.5, 'draft_m': 4.5}, {}), (17, 4.5, ['喫水']))


class Template(unittest.TestCase):
    """艦種の型の高さは全幅の倍で書いてあるので、行に書いた全幅も効く"""
    def setUp(self):
        self.keep = holo_rough.C
        holo_rough.C = {'NONE': {'specs': {}}, 'DATA': {'specs': {'beam_m': [{'v': 20}]}}}

    def tearDown(self):
        holo_rough.C = self.keep

    def test_beam_of_the_row(self):
        top = lambda cid, e: max(h for _, h in holo_rough.template_pts(cid, {'template': 'combatant', **e}, 200))
        self.assertAlmostEqual(top('NONE', {'beam_m': 15}), 15 * 1.6)
        self.assertAlmostEqual(top('NONE', {}), 24 * 1.6)
        self.assertAlmostEqual(top('DATA', {'beam_m': 15}), 20 * 1.6)


if __name__ == '__main__':
    unittest.main()
