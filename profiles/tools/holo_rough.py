"""立体の行の無い艦級に、粗い外形（側面）を作る。

使い方: python3 profiles/tools/holo_rough.py   （続けて python3 profiles/tools/holo_data.py）

入力は profiles/tools/holo_rough.json の classes（艦級 → 作り方）。作り方は 5 つ：
- drawing：模型の説明書の側面の図から読んだ数（艦尾からの m・水線からの m の外形。潜水艦は艇底を 0）。
  図そのものは持たず、読んだ数だけを持つ（Blender の立体の入力と同じ扱い）。出典は説明書の名と作り手
- photo：写真・衛星画像・識別図から読んだ数（外形の書き方は drawing と同じ）。写真・図そのものは持たない。出典は写真の名と作者
- borrow：同じ系統の艦級（from）の側面図を全長の比で伸ばして使う（流用）。出典は元の図のまま、文に「流用」を足す
- estimate：図も写真も無い艦級に、艦種の型（TEMPLATES）を全長・全幅に合わせた外形（運営の推定）
- length：側面図（profiles/svg）はあるが寸法の足りない艦級に、寸法だけを足す（外形は作らない）。
  全長は元の艦級（from）の全長か、測った全長（length_m）を推定の全長として使う。全長がデータか geom/ にあれば要らない
length のほかは profiles/holo/hand/<艦級>.svg と hand/index.json の行を書く（立体にだけ使い、側面図としては出さない）。
全長の無い艦級は length_m か from の艦級の全長を使い、立体の est に「全長」が付く。borrow・estimate は est に「外形」が付く。
どの作り方にも beam_m・draft_m（衛星画像などで測った推定の全幅・喫水）を書ける。使うのはデータに値が無いときだけで、est に「全幅」「喫水」が付く
（holo_data.py の dims。派生の艦級は、自分の値が無ければ元の艦級の値を継ぐ。測り方は note に書く）。
"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
PROF = os.path.join(ROOT, 'profiles')
HAND = os.path.join(PROF, 'holo', 'hand')
SPEC = json.load(open(os.path.join(HERE, 'holo_rough.json'), encoding='utf-8'))
C = {c['id']: c for c in json.load(open(os.path.join(ROOT, 'data', 'classes.json'), encoding='utf-8'))}
IDX = json.load(open(os.path.join(PROF, 'index.json'), encoding='utf-8'))
PAD, W_INNER = 12, 976  # holo_data.py・render.py と同じ（左右 12px、全長 976px）
KINDS = {'drawing', 'photo', 'borrow', 'estimate', 'length'}
# 読んだ数で外形を起こす作り方（図・写真は持たない）の、出典の利用条件と文。文は scripts/profiles.mjs・holo_data.py と同じ
READ = {
    'drawing': ('model-manual', '側面図の元：{author} の模型の説明書（{name}）の側面の図から読んだ数で起こした粗い外形（図は持たない）'),
    'photo': ('photo-read', '側面図の元：{author} の写真・図（{name}）から読んだ数で起こした粗い外形（写真・図は持たない）'),
}

# 艦種の型：x は艦尾からの全長の割合、h は高さ。unit が B なら全幅の倍、L なら全長の倍。潜水艦（sub）は艇底が 0
TEMPLATES = {
    'combatant': {'unit': 'B', 'pts': [[0, 0], [0, .42], [.3, .42], [.3, .75], [.38, .75], [.4, 1.0], [.47, 1.0], [.49, 1.6], [.51, 1.6], [.53, 1.0],
                                        [.62, 1.0], [.64, .6], [.8, .55], [1, .62], [.97, 0]]},
    'aux_aft': {'unit': 'B', 'pts': [[0, 0], [0, .5], [.08, .5], [.1, .95], [.3, .95], [.32, 1.25], [.36, 1.25], [.37, 1.6], [.39, 1.6], [.4, 1.25],
                                      [.42, .95], [.45, .55], [.98, .55], [1, .62], [.96, 0]]},
    'aux_fwd': {'unit': 'B', 'pts': [[0, 0], [0, .45], [.35, .45], [.37, .7], [.55, .7], [.57, 1.0], [.66, 1.0], [.68, 1.5], [.7, 1.5], [.72, 1.0],
                                      [.76, .7], [.8, .52], [1, .58], [.96, 0]]},
    'carrier': {'unit': 'L', 'pts': [[.005, 0], [0, .065], [.38, .065], [.39, .11], [.42, .12], [.45, .165], [.46, .165], [.47, .12], [.53, .12],
                                      [.55, .065], [1, .065], [.97, 0]]},
    'sub': {'unit': 'B', 'pts': [[0, .35], [0, .9], [.04, .9], [.06, .75], [.2, .95], [.62, 1.0], [.63, 1.75], [.73, 1.75], [.74, 1.0],
                                  [.95, .92], [.99, .75], [1, .5], [.98, .22], [.93, .03], [.5, 0], [.12, .05], [.04, .3]]},
    'lcac': {'unit': 'B', 'pts': [[0, 0], [0, .1], [.03, .14], [.08, .14], [.08, .45], [.2, .45], [.2, .22], [.55, .22], [.55, .32], [.82, .32],
                                   [.83, .38], [.88, .38], [.89, .3], [.95, .22], [1, .1], [1, 0]]},
    'landing_craft': {'unit': 'B', 'pts': [[0, 0], [0, .3], [.04, .3], [.05, .75], [.18, .75], [.19, .3], [.9, .3], [1, .36], [.96, 0]]},
}


TEMPLATE_JA = {'combatant': '水上戦闘艦', 'aux_aft': '艦橋が後ろの支援艦', 'aux_fwd': '艦橋が前の支援艦', 'carrier': '全通甲板の艦',
               'sub': '潜水艦', 'lcac': 'エアクッション艇', 'landing_craft': '揚陸艇'}


def v(x):
    if isinstance(x, list):
        x = x[0]['v'] if x else None
    if isinstance(x, dict):
        x = x.get('max') or x.get('min') or x.get('value')
    return x


def label(cid):
    c = C[cid]
    return v(c.get('name_ja')) or v(c.get('name_local')) or cid


def geom_length(cid):
    """geom/ の全長（Shipbucket の縮尺で図から測った値）。無ければ None"""
    p = os.path.join(PROF, 'geom', cid + '.json')
    return json.load(open(p, encoding='utf-8')).get('length_m') if os.path.exists(p) else None


def length(cid, e):
    """全長と、推定か。classes.json ＞ geom/ ＞ 行の length_m ＞ from の艦級の全長（holo_data.py と同じ順）"""
    L = v((C[cid].get('specs') or {}).get('length_m'))
    if L:
        return L, False
    L = geom_length(cid)
    if L:
        return L, True
    if e.get('length_m'):
        return e['length_m'], True
    fr = e.get('from')
    if fr:
        L = v((C[fr].get('specs') or {}).get('length_m'))
        if L:
            return L, True
    raise SystemExit(f'{cid}：全長が無い（length_m か、全長のある from が要る）')


def is_sub(cid):
    return any(str(t.get('v')).startswith('SS') for t in (C[cid].get('type') or []))


def write_svg(cid, pts, L, credit=None):
    """外形（m）を holo_data.py の読む形の svg に書く。水線は x=0〜1000 の line"""
    k = W_INNER / L
    hmax = max(p[1] for p in pts)
    H = max(80, round(hmax * k + 40))
    wl = H - 24
    poly = ' '.join(f'{PAD + x * k:.1f},{wl - h * k:.1f}' for x, h in pts)
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 {H}" width="1000" height="{H}" font-family="JetBrains Mono, monospace">',
         f'<rect width="1000" height="{H}" fill="#061219"/>',
         '<g transform="translate(0 0) scale(1)">',
         f'<polygon points="{poly}" fill="rgba(63,208,224,.07)" stroke="#5fe3f2" stroke-width="1.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>',
         '</g>',
         f'<line x1="0" y1="{wl}" x2="1000" y2="{wl}" stroke="#1f4250" stroke-dasharray="4 3"/>']
    if credit:
        s.append(f'<text x="8" y="10" font-size="8" fill="#6f8791">{credit}</text>')
    s.append('</svg>')
    open(os.path.join(HAND, cid + '.svg'), 'w', encoding='utf-8').write('\n'.join(s) + '\n')


def template_pts(cid, e, L):
    t = TEMPLATES[e['template']]
    B = v((C[cid].get('specs') or {}).get('beam_m')) or e.get('beam_m') or round(L * (.1 if is_sub(cid) else .12), 1)  # holo_data.py と同じ推定
    u = min(B, L * .2) if t['unit'] == 'B' else L  # 幅の広い艦（双胴など）は全長の 2 割まで
    return [[round(x * L, 2), round(h * u, 2)] for x, h in t['pts']]


def read_outline(cid, e, L):
    """読んだ数の外形（drawing・photo）と、出典。長さ・出典の書き方を確かめる"""
    pts, src = e['outline'], e['source']
    xs = [p[0] for p in pts]
    if abs(max(xs) - min(xs) - L) > L * .02:
        raise SystemExit(f'{cid}：外形の長さ {max(xs) - min(xs)} が全長 {L} と合わない')
    for k in ('author', 'name'):
        t = src.get(k)
        if not t or re.search(r'[<>&"]|https?:|\.(?:png|jpe?g|webp|pdf)\b', t, re.I | re.A):  # re.A：直後に日本語が続いても語の切れ目と見る
            raise SystemExit(f'{cid}：出典の {k} が無いか、< > & "・URL・画像のファイル名が入っている')
    lic, text = READ[e['kind']]
    return pts, {'kind': e['kind'], 'name': src['name'], 'author': src['author'], 'license': lic}, text.format(**src)


def borrow_svg(cid, fr, hi):
    """元の艦級の側面図（手描き・粗い外形 ＞ svg/）の写しと、元の行。流用の流用はしない"""
    rows = {r['class']: r for r in IDX['drawn']}
    if fr in hi:
        if hi[fr].get('rough') == 'borrow':
            raise SystemExit(f'{cid}：流用元 {fr} も流用している')
        return open(os.path.join(HAND, fr + '.svg'), encoding='utf-8').read(), hi[fr]
    if fr in rows:
        return open(os.path.join(PROF, 'svg', fr + '.svg'), encoding='utf-8').read(), rows[fr]
    raise SystemExit(f'{cid}：流用元 {fr} の側面図が無い（流用の流用はしない）')


def main():
    hidx_path = os.path.join(HAND, 'index.json')
    hidx = json.load(open(hidx_path, encoding='utf-8'))
    keep = [r for r in hidx['drawn'] if r['class'] not in SPEC['classes']]
    made = []
    order = sorted(SPEC['classes'].items(), key=lambda kv: (kv[1].get('kind') == 'borrow', kv[0]))
    for cid, e in order:
        if cid not in C:
            raise SystemExit(f'{cid}：classes.json に無い')
        kind = e.get('kind')
        if kind not in KINDS:
            raise SystemExit(f'{cid}：作り方 {kind} が無い')
        if kind == 'length':
            length(cid, e)
            continue
        L, L_est = length(cid, e)
        row = {'class': cid, 'method': 'hand', 'rough': kind, 'side': 'starboard'}
        if L_est:
            row['length_m'] = L
        if kind in READ:
            pts, row['source'], text = read_outline(cid, e, L)
            write_svg(cid, pts, L, text)
        elif kind == 'estimate':
            write_svg(cid, template_pts(cid, e, L), L, f"側面図の元：運営の推定（図も写真も無いので、艦種の型「{TEMPLATE_JA[e['template']]}」を全長・全幅に合わせた粗い外形）")
            row['source'] = {'kind': 'estimate', 'template': e['template'], 'author': '運営', 'license': 'ops-estimate'}
        else:  # borrow
            fr = e['from']
            svg, base = borrow_svg(cid, fr, {r['class']: r for r in keep + made})
            src = dict(base['source'])
            src['borrowed_from'] = fr
            hit = re.search(r'(<text x="8" y="[0-9.]+"[^>]*>)([^<]+)(</text>)', svg)
            if hit:
                svg = svg[:hit.start()] + hit.group(1) + f'{hit.group(2)}（{label(fr)}の図を流用）' + hit.group(3) + svg[hit.end():]
            open(os.path.join(HAND, cid + '.svg'), 'w', encoding='utf-8').write(svg)
            row['source'] = src
            row['bow'] = base.get('bow')
            row['side'] = base.get('side', 'starboard')
            if not row['bow']:
                del row['bow']
        row['note'] = e['note']
        made.append(row)
    hidx['drawn'] = keep + sorted(made, key=lambda r: r['class'])
    with open(hidx_path, 'w', encoding='utf-8') as f:
        json.dump(hidx, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(len(made), 'rough rows')


if __name__ == '__main__':
    main()
