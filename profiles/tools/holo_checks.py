"""holo_fit.py の警告・一覧の道具のうち、標準ライブラリだけで書ける物（cv2 の無い環境の試験でも読める）。
どれも知らせるだけで、組み立て・試験・--write の値には使わない。

- 屋根と部品の根元の食い違い（roof_findings・roof_lines）：配置で高さを書いた部品の根元が、真下の形の面より ROOF_TOL を超えて下（埋まり）か上（浮き）
- 側面図の名残り（leftover_rows・leftover_lines）：段（levels）にした艦級で、段にも甲板にも部品にも由来しない、側面図の押し出しの柱
- 注に残った直す前の記述（scan_notes・note_lines）：plan・fit の note の「置いていない」「置かない」「作らない」
- 壁に貼る板の確かめ（wall_panel_lines）：組み立て（scripts/holo.mjs の holoWallPanels）が止める配置を、止めずに知らせる。判定は holo_export.mjs が同じ関数で出した物を使う
- 警告の要約（WarnLog）：check が標準エラーに出した警告を、写真ごと・種類ごとにまとめて最後に出す
- PR の本文に貼る表（md_table）
"""
import json, os, re, sys

#: 部品の根元と真下の面が離れてよい距離（m）。これを超えると埋まり・浮きとして知らせる
ROOF_TOL = 0.3
#: 側面図の柱の上が甲板の線からこれ以内なら、名残りに数えない（甲板の反りの厚み。m）
LEFTOVER_ABOVE_DECK = 0.5
#: 注に残りやすい、直す前の記述の言い回し
STALE_PHRASES = ('置いていない', '置かない', '作らない')


# ---------- 1. 屋根と部品の根元 ----------

def roof_findings(roof, tol=ROOF_TOL):
    """holo_export.mjs の roof（高さを書いた部品の根元 base と、真下の面 surface）から、tol を超えて食い違う物を出す。
    delta は surface − base：正なら根元が面の下（埋まり）、負なら上（浮き）。真下に面が無い（surface が null）物は見ない"""
    out = []
    for r in roof or []:
        if r.get('surface') is None:
            continue
        d = round(r['surface'] - r['base'], 3)
        if abs(d) <= tol:
            continue
        # 別の部品の上にちょうど立つ物（根元が真下の部品の上端から tol 以内）は、浮きと言わない
        op = r.get('on_part')
        if d < 0 and op and abs(r['base'] - op['top']) <= tol:
            continue
        out.append({**r, 'delta': d, 'kind': '埋まり' if d > 0 else '浮き'})
    return out


def mount_lines(fit_path):
    """fit の mounts の何番目の行がファイルの何行目から始まるか（{番号: 行}）。文字列の中の括弧は数えない"""
    if not os.path.exists(fit_path):
        return {}
    with open(fit_path, encoding='utf-8') as fh:
        text = fh.read()
    i = text.find('"mounts"')
    if i < 0:
        return {}
    i = text.find('[', i)
    line = text.count('\n', 0, i) + 1
    depth, k, ins, esc, out = 0, 0, False, False, {}
    for ch in text[i:]:
        if ins:
            if esc: esc = False
            elif ch == '\\': esc = True
            elif ch == '"': ins = False
        elif ch == '"': ins = True
        elif ch in '[{':
            depth += 1
            if ch == '{' and depth == 2:
                out[k] = line; k += 1
        elif ch in ']}':
            depth -= 1
            if depth == 0:
                break
        if ch == '\n':
            line += 1
    return out


def roof_lines(cls, findings, fit_path):
    """警告の文（艦級・部品・行・埋まりの m）"""
    lines = mount_lines(fit_path)
    rel = os.path.relpath(fit_path, os.path.join(os.path.dirname(os.path.realpath(__file__)), '..', '..')) if fit_path else 'fit'
    out = []
    for f in findings:
        at = f'{rel} {lines[f["mount"]]} 行目（mounts[{f["mount"]}]）' if f['mount'] in lines else f'mounts[{f["mount"]}]'
        if f['kind'] == '埋まり':
            how = f'根元 {f["base"]:g} m が真下の面 {f["surface"]:g} m より {f["delta"]:.2f} m 下（{f["delta"]:.2f} m 埋まる）'
        else:
            how = f'根元 {f["base"]:g} m が真下の面 {f["surface"]:g} m より {-f["delta"]:.2f} m 上（{-f["delta"]:.2f} m 浮く）'
        ip, op = f.get('in_part'), f.get('on_part')
        if ip:
            how += f'。根元は部品 {ip["n"]}（{ip["id"]}、{ip["bottom"]:g}〜{ip["top"]:g} m）の中'
        elif op and f['kind'] == '浮き':
            how += f'。真下の部品 {op["n"]}（{op["id"]}）の上端は {op["top"]:g} m'
        out.append(f'{cls}：部品 {f["n"]}（{f["id"]}、艦尾から {f["x_m"]:g} m・z {f["z"]:g}、{at}）：{how}')
    return out


# ---------- 2. 側面図の名残り ----------

def has_levels(plan):
    return any(b.get('levels') for b in (plan or {}).get('blocks', []))


def leftover_rows(export, plan):
    """段にした艦級の、側面図の押し出しの柱（export の auto）を、艦尾からの m・高さ・底の幅の行にする。
    auto は、段のブロック・甲板・船体・置いた部品の囲み・clear のどれにも覆われずに残った側面図の区間（段を書いた艦級では、これが名残り）。
    段を書かない艦級は柱が形そのものなので、名残りと言えない（None）"""
    if not has_levels(plan):
        return None
    xa, xb = export['xa'], export['xb']
    Lm = export.get('length_m') or (xb - xa)
    m = lambda x: (x - xa) * Lm / (xb - xa)
    deck = export.get('deck') or []

    def deck_max(a, b):
        # 甲板の線（中心線の上の線）の、範囲 a〜b での一番高い所（端は補間）
        if not deck:
            return None
        interp = lambda x: next((d0[1] + (d1[1] - d0[1]) * (x - d0[0]) / ((d1[0] - d0[0]) or 1) for d0, d1 in zip(deck, deck[1:]) if d0[0] <= x <= d1[0]), deck[0][1] if x < deck[0][0] else deck[-1][1])
        return max([interp(a), interp(b)] + [d[1] for d in deck if a <= d[0] <= b])

    rows = []
    for a in export.get('auto', []):
        dm = deck_max(a['ra'], a['rb'])
        # 柱の上が甲板の線から LEFTOVER_ABOVE_DECK 以内なら、甲板（舷の反り上がり）の厚みで、名残りに数えない
        if dm is not None and a['y1'] <= dm + LEFTOVER_ABOVE_DECK:
            continue
        rows.append({'x_m': [round(m(a['ra']), 2), round(m(a['rb']), 2)], 'y': [round(a['y0'], 2), round(a['y1'], 2)], 'width_m': a.get('width')})
    rows.sort(key=lambda r: (r['x_m'][0], r['y'][0]))
    return rows


def leftover_lines(cls, rows):
    if rows is None:
        return [f'{cls}：段（levels）を書いたブロックが無い（側面図の柱が形そのものなので、名残りは見ない）']
    if not rows:
        return [f'{cls}：側面図の名残りは無い']
    out = [f'{cls}：側面図の名残り {len(rows)} 個（段にも甲板にも部品にも由来せず、clear に掛からず残った柱。艦尾から m・高さ m・底の幅 m）']
    for r in rows:
        w = '?' if r['width_m'] is None else f'{r["width_m"]:g}'
        out.append(f'  艦尾から {r["x_m"][0]:g}〜{r["x_m"][1]:g} m（長さ {r["x_m"][1] - r["x_m"][0]:.2f}）・高さ {r["y"][0]:g}〜{r["y"][1]:g} m・幅 {w} m')
    return out


# ---------- 4. 注に残った直す前の記述 ----------

def _walk(v, path):
    if isinstance(v, dict):
        for k, x in v.items():
            if k == 'note' and isinstance(x, str):
                yield path + [k], x
            else:
                yield from _walk(x, path + [k])
    elif isinstance(v, list):
        for i, x in enumerate(v):
            yield from _walk(x, path + [i])


def scan_notes(root, cls, phrases=STALE_PHRASES):
    """plan・fit の note（どの階層の note も）から、phrases のどれかを含む物を出す。
    返り値：[{'file', 'path', 'line', 'phrase', 'excerpt'}]。1 つの note に複数あれば、言い回しごとに 1 行"""
    out = []
    for kind in ('plan', 'fit'):
        f = os.path.join(root, 'profiles', kind, f'{cls}.json')
        if not os.path.exists(f):
            continue
        with open(f, encoding='utf-8') as fh:
            text = fh.read()
        lines = text.split('\n')
        used = {}
        for path, note in _walk(json.loads(text), []):
            # 同じ注が複数あれば、行は先頭から順に当てる（注ごとに 1 つ進める）
            inner = json.dumps(note, ensure_ascii=False)[1:-1]
            hits = [n + 1 for n, l in enumerate(lines) if inner in l]
            k = used.get(inner, 0); used[inner] = k + 1
            ln = hits[min(k, len(hits) - 1)] if hits else None
            for ph in phrases:
                i = note.find(ph)
                if i < 0:
                    continue
                out.append({'file': f'profiles/{kind}/{cls}.json', 'path': '.'.join(str(p) for p in path), 'line': ln, 'phrase': ph,
                            'excerpt': note[max(0, i - 24): i + len(ph) + 24].replace('\n', ' ')})
    return out


def note_lines(cls, found):
    if not found:
        return [f'{cls}：注に「{"」「".join(STALE_PHRASES)}」は無い']
    out = [f'{cls}：注に直す前の記述かもしれない言い回し {len(found)} 件（親との違いの説明のこともある。読んで、今の形と合うか見る）']
    for f in found:
        out.append(f'  {f["file"]}{(":" + str(f["line"])) if f["line"] else ""}（{f["path"]}）「{f["phrase"]}」…{f["excerpt"]}…')
    return out


# ---------- 5. 壁に貼る板 ----------

def wall_panel_lines(cls, wall):
    """holo_export.mjs の wall_panels（{n, problems}）から警告の文。組み立て（npm test・公開）はこの配置を止める。wall が None（部品を置かない）なら出さない"""
    if not wall:
        return []
    return [f'{cls}：壁に貼る板の確かめ：{p}（組み立て（npm test）が止める配置）' for p in wall.get('problems', [])]


# ---------- 6. 警告の要約 ----------

#: 要約で、艦級ぜんたいの警告（写真に付かない物）を置く見出し
WHOLE = '全体'


class WarnLog:
    """check が出した警告を、写真ごと・種類ごとに覚えておき、最後に要約する（標準エラーの長い出力に埋もれて見落とさないため）。
    add(kind, photo, text, count, show)：photo は写真の出典の id（艦級ぜんたいなら None）。show なら text をすぐ標準エラーに出す。
    text が複数行（見出しと一覧）なら、要約には最初の 1 行だけ載せ、count に件数を渡す"""

    def __init__(self, file=None, order=()):
        """order：要約で先に出す種類の並び（重い物から。書かない種類は後ろに現れた順）"""
        self.file, self.items, self.order = file, [], list(order)

    def add(self, kind, photo, text, count=1, show=True):
        if show:
            print(text, file=self.file or sys.stderr)
        self.items.append({'kind': kind, 'photo': photo or WHOLE, 'text': text.split('\n')[0].strip(), 'count': count})

    def total(self):
        return sum(i['count'] for i in self.items)

    def summary_lines(self):
        if not self.items:
            return ['警告の要約：なし']
        groups = {}
        rank = lambda k: self.order.index(k) if k in self.order else len(self.order)
        # 艦級ぜんたいを先に、写真は現れた順、同じ写真の中は order の順（sorted は安定なので、同じ順位は現れた順）
        photos = list(dict.fromkeys(i['photo'] for i in self.items if i['photo'] != WHOLE))
        for i in sorted(self.items, key=lambda i: (i['photo'] != WHOLE, photos.index(i['photo']) if i['photo'] != WHOLE else 0, rank(i['kind']))):
            groups.setdefault((i['photo'], i['kind']), []).append(i)
        out = [f'警告の要約：{self.total()} 件（{len(groups)} 組。写真ごと・種類ごと。上の警告を 1 行ずつにまとめた物）']
        for (photo, kind), rows in groups.items():
            out.append(f'  [{photo}] {kind} {sum(r["count"] for r in rows)} 件')
            out += [f'      {r["text"]}' for r in rows]
        return out

    def print_summary(self):
        print('\n'.join(self.summary_lines()), file=self.file or sys.stderr)


# ---------- PR の本文に貼る表 ----------

def md_table(head, rows):
    """Markdown の表（セルの | は \\| にする）"""
    esc = lambda v: str(v).replace('|', '\\|')
    return '\n'.join(['| ' + ' | '.join(head) + ' |', '|' + '---|' * len(head)] + ['| ' + ' | '.join(esc(c) for c in r) + ' |' for r in rows])


if __name__ == '__main__':
    # cv2 の無い環境でも注の言い回しを調べられる：python3 profiles/tools/holo_checks.py notes [<艦級>…]
    import sys
    root = os.path.realpath(os.path.join(os.path.dirname(os.path.realpath(__file__)), '..', '..'))
    if len(sys.argv) < 2 or sys.argv[1] != 'notes':
        raise SystemExit('使い方: python3 profiles/tools/holo_checks.py notes [<艦級>…]')
    cs = sys.argv[2:] or sorted({f[:-5] for k in ('plan', 'fit') for f in os.listdir(os.path.join(root, 'profiles', k)) if f.endswith('.json')})
    for c in cs:
        print('\n'.join(note_lines(c, scan_notes(root, c))))
