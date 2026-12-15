"""holo_checks.py（屋根と部品の根元・側面図の名残り・注に残った直す前の記述・PR の表）の試験。標準ライブラリだけ。
test/holo-tools.test.mjs から回す。どれも知らせるだけの一覧なので、境目の両側で試す。"""
import io, json, os, sys, tempfile, unittest

ROOT = os.path.realpath(os.path.join(os.path.dirname(os.path.realpath(__file__)), '..'))
sys.path.insert(0, os.path.join(ROOT, 'profiles', 'tools'))
import holo_checks as hc  # noqa: E402


def w(path, text):
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)


class Roof(unittest.TestCase):
    def row(self, base, surface, **k):
        return {'n': 1, 'id': 'p', 'mount': 0, 'x_m': 10.0, 'z': 0, 'base': base, 'surface': surface, **k}

    def test_boundary_both_sides(self):
        f = lambda b, s: hc.roof_findings([self.row(b, s)])
        self.assertEqual(f(10.0, 10.3), [])           # 0.3 ちょうどは知らせない
        self.assertEqual(f(10.0, 9.7), [])
        self.assertEqual(f(10.0, 10.31)[0]['kind'], '埋まり')
        self.assertEqual(f(10.0, 9.69)[0]['kind'], '浮き')
        self.assertAlmostEqual(f(10.1, 12.0)[0]['delta'], 1.9)  # 審査前の 052DL の HHQ-10（屋根 12 m に 1.9 m 埋まる）

    def test_standing_on_another_part_is_not_floating_but_inside_one_is_noted(self):
        f = lambda b, **k: hc.roof_findings([self.row(b, 10.2, **k)])
        top = {'n': 12, 'id': 'mast', 'bottom': 10.2, 'top': 13.7}
        self.assertEqual(f(13.7, on_part=top), [])                       # 真下の部品の上端にちょうど立つ
        self.assertEqual(f(13.99, on_part=top), [])                      # 上端から 0.3 m 以内
        self.assertEqual(f(14.01, on_part=top)[0]['kind'], '浮き')       # 0.3 m を超えて離れれば浮き
        self.assertEqual(f(13.7, on_part=None)[0]['kind'], '浮き')       # 下に部品が無ければ浮き
        self.assertEqual(f(13.7, on_part={**top, 'top': 13.3})[0]['kind'], '浮き')  # 上端が 0.4 m 下なら浮き
        inside = f(18.0, in_part={'n': 1, 'id': 'ped', 'bottom': 16.3, 'top': 21.75})
        self.assertEqual(len(inside), 1)                                 # 部品の中の根元は、浮きとして残し、注を添える
        self.assertIn('部品 1（ped、16.3〜21.75 m）の中', hc.roof_lines('X', inside, '/nonexistent')[0])
        self.assertIn('真下の部品 12（mast）の上端は 13.7 m', hc.roof_lines('X', f(14.5, on_part=top), '/nonexistent')[0])
        # 埋まりは、真下の部品があっても言う（立つ物の扱いは浮きだけ）
        self.assertEqual(hc.roof_findings([self.row(10.0, 12.0, on_part={'n': 1, 'id': 'm', 'bottom': 1, 'top': 10.0})])[0]['kind'], '埋まり')

    def test_no_surface_is_skipped(self):
        self.assertEqual(hc.roof_findings([self.row(5, None)]), [])
        self.assertEqual(hc.roof_findings(None), [])

    def test_lines_name_class_part_line_and_depth(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'fit.json')
            w(p, '{\n "mounts": [\n  {\n   "part": "a",\n   "note": "括弧 { [ \\" を含む文字"\n  },\n  {\n   "part": "b"\n  }\n ]\n}\n')
            self.assertEqual(hc.mount_lines(p), {0: 3, 1: 7})
            out = hc.roof_lines('CN-cls-X', hc.roof_findings([self.row(10.1, 12.0, mount=1, id='CN-eq-HHQ-10')]), p)
        self.assertEqual(len(out), 1)
        for s in ('CN-cls-X', 'CN-eq-HHQ-10', '7 行目', '1.90 m 埋まる'):
            self.assertIn(s, out[0])


class Leftovers(unittest.TestCase):
    PLAN = {'blocks': [{'name': 'b', 'levels': [{'y': 5}]}]}

    def ex(self, auto, deck=None):
        return {'xa': -50.0, 'xb': 50.0, 'length_m': 100.0, 'auto': auto, 'deck': deck or [[-50, 5.0], [50, 5.0]]}

    def test_only_for_levels(self):
        self.assertIsNone(hc.leftover_rows(self.ex([]), {'blocks': [{'name': 'b'}]}))
        self.assertIn('名残りは見ない', hc.leftover_lines('X', None)[0])
        self.assertEqual(hc.leftover_rows(self.ex([]), self.PLAN), [])

    def test_row_in_ship_metres_and_deck_filter_both_sides(self):
        a = lambda y1: {'ra': -30.0, 'rb': -28.0, 'y0': 4.0, 'y1': y1, 'width': 2.33}
        self.assertEqual(hc.leftover_rows(self.ex([a(5.5)]), self.PLAN), [])             # 甲板の線から 0.5 m 以内（反りの厚み）は数えない
        r = hc.leftover_rows(self.ex([a(5.51)]), self.PLAN)
        self.assertEqual(r, [{'x_m': [20.0, 22.0], 'y': [4.0, 5.51], 'width_m': 2.33}])  # 艦尾（xa）から 20〜22 m
        self.assertIn('艦尾から 20〜22 m', hc.leftover_lines('X', r)[1])
        self.assertIn('幅 2.33 m', hc.leftover_lines('X', r)[1])


class Notes(unittest.TestCase):
    def test_finds_each_phrase_in_plan_and_fit_with_line(self):
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, 'profiles/plan')); os.makedirs(os.path.join(d, 'profiles/fit'))
            plan = {'class': 'X', 'blocks': [{'name': 'a', 'note': 'ここは作らない。'}, {'name': 'b', 'note': '問題なし'}], 'note': 'ふつうの注'}
            w(os.path.join(d, 'profiles/plan/X.json'), '{\n "blocks": [\n' + ',\n'.join('  ' + json.dumps(b, ensure_ascii=False) for b in plan['blocks']) + '\n ]\n}\n')
            w(os.path.join(d, 'profiles/fit/X.json'), json.dumps({'mounts': [{'note': '置いていない'}, {'note': '置かない・置いていない'}]}, ensure_ascii=False, indent=1))
            f = hc.scan_notes(d, 'X')
        self.assertEqual([(x['file'], x['phrase']) for x in f], [('profiles/plan/X.json', '作らない'), ('profiles/fit/X.json', '置いていない'), ('profiles/fit/X.json', '置いていない'), ('profiles/fit/X.json', '置かない')])
        self.assertEqual(f[0]['line'], 3)
        self.assertEqual(f[0]['path'], 'blocks.0.note')
        self.assertIn('作らない', hc.note_lines('X', f)[1])

    def test_same_note_twice_gets_each_its_own_line(self):
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, 'profiles/fit'))
            w(os.path.join(d, 'profiles/fit/X.json'), '{\n "mounts": [\n  {"note": "置いていない"},\n  {"note": "置いていない"}\n ]\n}\n')
            f = hc.scan_notes(d, 'X')
        self.assertEqual([x['line'] for x in f], [3, 4])

    def test_clean_and_missing_files(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(hc.scan_notes(d, 'X'), [])
        self.assertIn('は無い', hc.note_lines('X', [])[0])

    def test_real_repo_is_scanned_without_error(self):
        # 実物の plan・fit が読める（件数は増減してよい。止めない一覧）
        for c in ('CN-cls-052D', 'CN-cls-052DL', 'CN-cls-054A', 'CN-cls-055'):
            self.assertIsInstance(hc.scan_notes(ROOT, c), list)


class Table(unittest.TestCase):
    def test_md_table_escapes_pipe(self):
        t = hc.md_table(['a', 'b'], [['x|y', 1]])
        self.assertEqual(t.split('\n'), ['| a | b |', '|---|---|', '| x\\|y | 1 |'])


class WallPanels(unittest.TestCase):
    def test_lines_come_from_the_export_problems_and_none_means_quiet(self):
        self.assertEqual(hc.wall_panel_lines('X', None), [])                      # 部品を置かない（HOLO_PARTS=0・配置なし）
        self.assertEqual(hc.wall_panel_lines('X', {'n': 4, 'problems': []}), [])  # 問題なし
        ls = hc.wall_panel_lines('X', {'n': 2, 'problems': ['壁に貼る板 A の表の点が、壁の面から 0.40 m（0.02〜0.35 m の間に置く）', '壁に貼る板 B が形の内側にある']})
        self.assertEqual(len(ls), 2)
        self.assertTrue(ls[0].startswith('X：壁に貼る板の確かめ：壁に貼る板 A') and '0.40 m' in ls[0] and 'npm test' in ls[0])

    def test_threshold_in_the_message_is_the_assembly_s(self):
        # 閾値は組み立て（scripts/holo.mjs の WALL_PANEL_GAP）の物。python に写さず、文はその式が作る。ここでは値が変わっていないことだけ固定する
        with open(os.path.join(ROOT, 'scripts', 'holo.mjs'), encoding='utf-8') as f:
            self.assertIn('export const WALL_PANEL_GAP = [0.02, 0.35];', f.read())


class Summary(unittest.TestCase):
    def log(self, **k):
        buf = io.StringIO(); return hc.WarnLog(file=buf, **k), buf

    def test_empty_log_says_none(self):
        lg, _ = self.log()
        self.assertEqual(lg.summary_lines(), ['警告の要約：なし'])

    def test_groups_by_photo_then_kind_with_counts_and_one_line_each(self):
        lg, buf = self.log()
        lg.add('焦点距離が幅の端', 'P1', 'P1：焦点距離が幅の端（画角 60.0°）。点を見直す')
        lg.add('部品のはみ出し', 'P2', 'P2：部品 1（a）の輪郭の 30% が影絵の外')
        lg.add('部品のはみ出し', 'P2', 'P2：部品 3（b）の輪郭の 90% が影絵の外')
        lg.add('側面図の名残り', None, 'X：側面図の名残り 3 個（見出し）\n  艦尾から 1〜2 m', 3, show=False)
        lg.add('焦点距離が幅の端', 'P2', 'P2：焦点距離が幅の端（画角 5.0°）。点を見直す')
        self.assertIn('焦点距離が幅の端（画角 60.0°）', buf.getvalue())        # show なら、すぐ標準エラーにも出る
        self.assertNotIn('側面図の名残り', buf.getvalue())                       # show=False は出さない
        out = lg.summary_lines()
        self.assertEqual(out[0].split('（')[0], '警告の要約：7 件')
        self.assertEqual([l for l in out if l.startswith('  [')],
                         ['  [全体] 側面図の名残り 3 件', '  [P1] 焦点距離が幅の端 1 件', '  [P2] 部品のはみ出し 2 件', '  [P2] 焦点距離が幅の端 1 件'])
        self.assertIn('      X：側面図の名残り 3 個（見出し）', out)              # 複数行の文は見出しの 1 行だけ
        self.assertNotIn('      艦尾から 1〜2 m', out)
        self.assertEqual(sum(1 for l in out if l.startswith('      P2：部品')), 2)  # 1 件ずつ 1 行

    def test_kind_order_puts_heavy_kinds_first_within_a_photo(self):
        lg, _ = self.log(order=['点のずれ', 'ブロック'])
        lg.add('ブロック', 'P1', 'P1：b', show=False); lg.add('そのほか', 'P1', 'P1：o', show=False); lg.add('点のずれ', 'P1', 'P1：p', show=False)
        self.assertEqual([l for l in lg.summary_lines() if l.startswith('  [')], ['  [P1] 点のずれ 1 件', '  [P1] ブロック 1 件', '  [P1] そのほか 1 件'])


if __name__ == '__main__':
    unittest.main()
