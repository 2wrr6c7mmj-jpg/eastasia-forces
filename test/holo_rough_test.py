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
        for bad in ({'author': 'A'}, {'author': '', 'name': 'B'}, {'author': 'A', 'name': 'x.jpg の写真'}, {'author': 'A', 'name': 'https://example.com/ の写真'},
                    {'author': 'A & B', 'name': 'C'}, {'author': 'A', 'name': '<b>'}):
            with self.assertRaisesRegex(SystemExit, '出典'):
                holo_rough.read_outline('X', entry(source=bad), 100)


class Dims(unittest.TestCase):
    def claim(self, x):
        return [{'v': x, 'src': ['S'], 'conf': 'low'}]

    def test_order_of_sources(self):
        data = {'beam_m': self.claim(17), 'draft_m': self.claim(6)}
        parent = {'beam_m': self.claim(16), 'draft_m': self.claim(5)}
        row = {'beam_m': 15.5, 'draft_m': 4.5}
        self.assertEqual(holo_data.dims(100, False, data, parent, row), (17, 6, []))
        self.assertEqual(holo_data.dims(100, False, {}, parent, row), (15.5, 4.5, ['全幅', '喫水']))
        self.assertEqual(holo_data.dims(100, False, {}, parent, {}), (16, 5, ['全幅', '喫水']))
        self.assertEqual(holo_data.dims(100, False, {}, {}, {}), (12.0, 3.5, ['全幅', '喫水']))
        self.assertEqual(holo_data.dims(100, True, {}, {}, {}), (10.0, 8.0, ['全幅', '喫水']))

    def test_one_side_only(self):
        self.assertEqual(holo_data.dims(100, False, {'beam_m': self.claim(17)}, {}, {'beam_m': 15.5, 'draft_m': 4.5}), (17, 4.5, ['喫水']))


if __name__ == '__main__':
    unittest.main()
