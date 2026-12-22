"""側面図（svg/）と諸元（data/classes.json）から、立体表示用のデータ holo/ships.json を作る。

使い方: python3 profiles/tools/holo_data.py
- 座標は m。原点は艦の中央・水線、x は艦首が +、y は上が +
- 外形は間引く（Shipbucket の画素の段差や写真の切り出しのぎざぎざを落とす）
- 全長が無い艦級は geom/ の測った全長（Shipbucket の縮尺）、それも無ければ粗い外形の行（holo_rough.json）の全長を使い、est に「全長」を記す
- 全幅・喫水が無い艦級は、粗い外形の行に書いた測った値、無ければ派生の元の艦級（variant_of）の値、それも無ければ全長から推定し、est に記す（dims）
- plan/<艦級>.json（主甲板より上の平面と幅。衛星画像・写真で測った値）があれば、その艦級に plan として付ける
"""
import json, math, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
PROF = os.path.join(ROOT, 'profiles')
C = {c['id']: c for c in json.load(open(os.path.join(ROOT, 'data', 'classes.json'), encoding='utf-8'))}
IDX = json.load(open(os.path.join(PROF, 'index.json'), encoding='utf-8'))
PAD, W_INNER = 12, 976  # render.py：左右 12px の余白、全長が 976px


CONF = {'high': 3, 'medium': 2, 'low': 1}


def v(x):
    """出典つきの値の並びから、確度の一番高い値（同じ確度なら最初）を取る。範囲なら大きい方。
    出典の値が割れた艦級（喫水の欄に深さが書かれた一覧など）で、確度の低い値を使わないため"""
    if isinstance(x, list):
        x = max(x, key=lambda q: CONF.get(q.get('conf'), 0))['v'] if x else None
    if isinstance(x, dict):
        x = x.get('max') or x.get('min') or x.get('value')
    return x


RANKS = {'士官', '上級下士官', '下士官', '兵', '下士官・兵'}


def crew(x):
    """乗員。全体の数（階級の role の無い値）があればそれ、階級ごとの内訳だけなら同じ出典の内訳を足す
    （先頭の値を取ると士官だけの数になる）。範囲は大きい方を足す"""
    x = x or []
    whole = [q for q in x if q.get('role') not in RANKS]
    if whole or not x:
        return v(whole)
    parts = {}
    for q in x:
        if q['src'] == x[0]['src']:
            parts.setdefault(q['role'], []).append(q)
    return sum(v(p) for p in parts.values())


def nums(s):
    return [float(t) for t in re.findall(r'-?\d+(?:\.\d+)?', s)]


def rdp(pts, eps):
    """Ramer–Douglas–Peucker で折れ線を間引く。"""
    if len(pts) < 3:
        return pts
    (x0, y0), (x1, y1) = pts[0], pts[-1]
    dx, dy = x1 - x0, y1 - y0
    n = math.hypot(dx, dy) or 1e-9
    dmax, imax = 0, 0
    for i in range(1, len(pts) - 1):
        d = abs(dy * (pts[i][0] - x0) - dx * (pts[i][1] - y0)) / n
        if d > dmax:
            dmax, imax = d, i
    if dmax > eps:
        return rdp(pts[:imax + 1], eps)[:-1] + rdp(pts[imax:], eps)
    return [pts[0], pts[-1]]


def simplify_ring(pts, eps):
    if len(pts) < 4:
        return pts
    # 一番左の点から始めて、閉じた輪を 2 本の折れ線として間引く
    i0 = min(range(len(pts)), key=lambda i: (pts[i][0], pts[i][1]))
    ring = pts[i0:] + pts[:i0]
    j = max(range(len(ring)), key=lambda i: ring[i][0])
    a = rdp(ring[:j + 1], eps)
    b = rdp(ring[j:] + [ring[0]], eps)
    return a[:-1] + b[:-1]


def area(p):
    return 0.5 * sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))


def parse_path(d):
    pts = []
    for cmd, args in re.findall(r'([MLZ])([^MLZ]*)', d):
        a = nums(args)
        for k in range(0, len(a) - 1, 2):
            pts.append((a[k], a[k + 1]))
    return pts


def parse_svg(path):
    s = open(path, encoding='utf-8').read()
    W = nums(re.search(r'viewBox="([^"]+)"', s).group(1))[2]
    g = re.search(r'<g transform="translate\(([^)]+)\) scale\(([^)]+)\)">(.*?)</g>', s, re.S)
    tx, ty = nums(g.group(1)); sc = nums(g.group(2))[0]
    body, after = g.group(3), s[g.end():]
    wl = None
    for m in re.finditer(r'<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"', after):
        x1, y1, x2, y2 = map(float, m.groups())
        if x1 == 0 and abs(x2 - W) < 1e-6 and abs(y1 - y2) < 1e-6:
            wl = y1; break
    outline, holes, lines = None, [], []
    for m in re.finditer(r'<(polygon|polyline|rect|circle|path)\b([^>]*)/?>', body):
        tag, at = m.group(1), m.group(2)
        get = lambda k: (re.search(k + r'="([^"]*)"', at) or [None, None])[1]
        fill = get('fill') or ''
        if tag in ('polygon', 'polyline'):
            a = nums(get('points')); pts = list(zip(a[0::2], a[1::2]))
        elif tag == 'rect':
            x, y, w, h = (float(get(k)) for k in ('x', 'y', 'width', 'height'))
            pts = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
        elif tag == 'circle':
            cx, cy, r = (float(get(k)) for k in ('cx', 'cy', 'r'))
            pts = [(cx + r * math.cos(t * math.pi / 6), cy + r * math.sin(t * math.pi / 6)) for t in range(12)]
        else:
            pts = parse_path(get('d'))
        if outline is None and tag == 'polygon':
            outline = pts
        elif fill == '#020a0f':
            holes.append(pts)
        elif fill == 'none' and tag in ('polyline',) and len(pts) >= 2:
            lines.append(pts)
    return dict(tx=tx, ty=ty, sc=sc, wl=wl, outline=outline, holes=holes, lines=lines)


def label(c):
    n = v(c.get('name_ja')) or v(c.get('name_local')) or c['id']
    return n


def credit(e):
    s = e['source']; k = s.get('kind')
    if s.get('borrowed_from'):
        c = credit({**e, 'source': {kk: vv for kk, vv in s.items() if kk != 'borrowed_from'}})
        return {**c, 'text': c['text'] + f"（{label(C[s['borrowed_from']])}の図を流用）"}
    if k == 'drawing':
        return {'text': f"側面図の元：{s.get('author')} の模型の説明書（{s.get('name')}）の側面の図から読んだ数で起こした粗い外形（図は持たない）", 'links': []}
    if k == 'photo':
        return {'text': f"側面図の元：{s.get('author')} の写真・図（{s.get('name')}）から読んだ数で起こした粗い外形（写真・図は持たない）", 'links': []}
    if k == 'estimate':
        return {'text': '側面図の元：運営の推定（図も写真も無いので、艦種の型を全長・全幅に合わせた粗い外形）', 'links': []}
    if k == 'shipbucket':
        return {'text': f"側面図の元：Shipbucket の図（作者 {s.get('authors')}、{s.get('depicts') or ''}）を立体に起こした。CC BY-NC 4.0",
                'links': [[ 'Shipbucket の原図', s.get('drawing')], ['CC BY-NC 4.0', s.get('license_url')]], 'nc': True}
    if k == 'oni_guide':
        return {'text': f"側面図の元：米海軍情報局（ONI）『{s.get('title')}』のシルエット（パブリックドメイン）", 'links': [['ONI', s.get('page')]]}
    if k == 'jso_pdf':
        return {'text': f"側面図の元：防衛省統合幕僚監部の報道発表の写真（{s.get('date')}、PDL1.0）をなぞった図", 'links': [['報道発表', s.get('pdf')]]}
    if k in ('commons', 'commons_source'):
        return {'text': f"側面図の元：写真（{s.get('author') or '作者不明'}、{s.get('license')}）から切り出した図", 'links': [['写真', s.get('page') or s.get('url')]]}
    return {'text': '側面図の元：' + json.dumps(s, ensure_ascii=False), 'links': []}


def arm_lines(c):
    out = []
    for a in c.get('armament') or []:
        x = a.get('v') or {}
        if not isinstance(x, dict):
            continue
        name = x.get('name') or ''
        def rng(q):
            if isinstance(q, dict):
                a, b = q.get('min'), q.get('max')
                return f'{a}〜{b}' if a and b else (a or b)
            return q
        n = rng(x.get('count')); cells = rng(x.get('cells'))
        tail = f' {cells} セル' if cells else (f' ×{n}' if n else '')
        sec = x.get('section') or ''
        line = (f'{sec}　' if sec else '') + name + tail
        if line.strip() and line not in out:
            out.append(line)
    for k, lab in (('radar', 'レーダー'), ('sonar', 'ソナー')):
        for a in ((c.get('sensors') or {}).get(k) or []):
            nm = (a.get('v') or {}).get('name')
            if nm:
                out.append(f'{lab}　{nm}')
    for a in c.get('aircraft') or []:
        x = a.get('v') or {}
        if x.get('name'):
            cnt = x.get('count')
            if isinstance(cnt, dict):
                cnt = f"{cnt.get('min')}〜{cnt.get('max')}"
            out.append('搭載機　' + x['name'] + (f' ×{cnt}' if cnt else ''))
    return out[:14]


HAND_DIR = os.path.join(PROF, 'holo', 'hand')
PLAN_DIR = os.path.join(PROF, 'plan')
ROUGH = json.load(open(os.path.join(HERE, 'holo_rough.json'), encoding='utf-8'))['classes']
CONF_DOWN = {'A': 'B', 'B': 'C', 'C': 'C'}


def dims(L, sub, sp, psp, rg, prg):
    """全幅・喫水と、推定の印。データの値 ＞ 粗い外形の行（holo_rough.json）に書いた測った値 ＞ 派生の元の艦級の値（データ ＞ 行） ＞ 全長からの推定"""
    B, T, est = v(sp.get('beam_m')), v(sp.get('draft_m')), []
    if not B:
        B = rg.get('beam_m') or v(psp.get('beam_m')) or prg.get('beam_m') or round(L * (.1 if sub else .12), 1)
        est.append('全幅')
    if not T:
        T = rg.get('draft_m') or v(psp.get('draft_m')) or prg.get('draft_m') or round(L * (.08 if sub else .035), 1)
        est.append('喫水')
    return B, T, est


def load_plan(cid, L):
    """艦級の平面のデータ（plan/<艦級>.json）を読む。無ければ None。
    from（{class, scale: "length"}）があれば、その艦級の平面を全長の比で伸ばして使い、確度を 1 段下げる。
    自分の側に書いた sources・checks・note はそのまま残す（流用でも写真での確かめは自分の艦級の写真で行う）"""
    path = os.path.join(PLAN_DIR, cid + '.json')
    if not os.path.exists(path):
        return None
    plan = json.load(open(path, encoding='utf-8'))
    fr = plan.get('from')
    if fr:
        base = json.load(open(os.path.join(PLAN_DIR, fr['class'] + '.json'), encoding='utf-8'))
        if base.get('from'):
            raise SystemExit(f'{cid}：流用元 {fr["class"]} も流用（from）している。元の平面を指す')
        k = (plan.get('length_m') or L) / base['length_m']

        def sx(o):
            o = json.loads(json.dumps(o))
            for key in ('half', 'port', 'stbd'):
                if key in o:
                    o[key] = [[round(x * k, 2), z] for x, z in o[key]]
            for key in ('x', 'tip'):
                if key in o:
                    o[key] = [round(v * k, 2) for v in o[key]]
            if 'profile' in o:
                o['profile'] = [[round(x * k, 2), y] for x, y in o['profile']]
            if 'profile_dx' in o:
                o['profile_dx'] = round(o['profile_dx'] * k, 2)
            c = o.get('conf')
            if isinstance(c, str):
                o['conf'] = CONF_DOWN[c]
            elif isinstance(c, dict):
                o['conf'] = {kk: CONF_DOWN[v] for kk, v in c.items()}
            return o
        hull = sx(base['hull'])
        for w in ('deck', 'wl'):
            if w in hull:
                hull[w] = sx(hull[w])
        own = {r['id'] for r in plan.get('sources', [])}
        srcs = plan.get('sources', []) + [r for r in base['sources'] if r['id'] not in own and r['kind'] != 'photo']
        plan = {**{kk: v for kk, v in base.items() if kk not in ('checks', 'sources', 'note')},
                'class': cid, 'length_m': plan.get('length_m') or round(base['length_m'] * k, 2),
                'hull': hull, 'decks': [sx(d) for d in base.get('decks', [])], 'blocks': [sx(b) for b in base.get('blocks', [])],
                **{key: [sx(o) for o in base[key]] for key in ('fins', 'clear') if key in base},
                'sources': srcs, 'checks': plan.get('checks', []), 'from': fr, **({'note': plan['note']} if 'note' in plan else {})}
    if plan.get('class') != cid:
        raise SystemExit(f'{path}：class が {cid} でない')
    return plan


def entries():
    """立体に使う側面図を選ぶ。手描き ＞ Shipbucket ＞ 写真の切り出し ＞ ONI（2026-12-14 に決めた順）。
    profiles/svg では Shipbucket に替えた艦級でも、手描きの図が holo/hand/ にあれば立体はそちらを使う。"""
    hand = {}
    hi = os.path.join(HAND_DIR, 'index.json')
    if os.path.exists(hi):
        for e in json.load(open(hi, encoding='utf-8'))['drawn']:
            hand[e['class']] = (e, os.path.join(HAND_DIR, e['class'] + '.svg'))
    for e in IDX['drawn']:
        if e['class'] in hand and e['method'] != 'hand':
            yield hand.pop(e['class'])
        else:
            yield e, os.path.join(PROF, 'svg', e['class'] + '.svg')
    yield from hand.values()


def main():
    ships, skipped = [], []
    for e, svg_path in entries():
        cid = e['class']; c = C.get(cid)
        if not c:
            skipped.append([cid, 'classes.json に無い']); continue
        sp = c.get('specs') or {}
        L = v(sp.get('length_m'))
        L_est = False
        gp = os.path.join(PROF, 'geom', cid + '.json')
        if not L and os.path.exists(gp):
            L = json.load(open(gp, encoding='utf-8')).get('length_m')   # Shipbucket の縮尺で図から測った全長
            L_est = bool(L)
        if not L and e.get('length_m'):
            L, L_est = e['length_m'], True   # holo_rough.py の粗い外形：派生の元の艦級の全長など（推定）
        rg = ROUGH.get(cid) or {}
        if not L and rg.get('kind') == 'length':
            fr = rg.get('length_m') or v((C[rg['from']].get('specs') or {}).get('length_m'))
            L, L_est = fr, bool(fr)
        if not L:
            skipped.append([cid, '全長が無く縮尺が決まらない']); continue
        d = parse_svg(svg_path)
        if d['wl'] is None or not d['outline']:
            skipped.append([cid, '水線か外形が読めない']); continue
        k = L / W_INNER
        bow_left = (e.get('side') == 'port') or (e.get('bow') == 'left')

        def m(p):
            X = d['tx'] + p[0] * d['sc']; Yd = d['ty'] + p[1] * d['sc']
            xm = (X - PAD) * k; ym = (d['wl'] - Yd) * k
            if bow_left:
                xm = L - xm
            return [round(xm - L / 2, 2), round(ym, 2)]

        types = [t.get('v') for t in (c.get('type') or [])]
        sub = any(str(t).startswith('SS') for t in types)
        eps = max(.1, L * .0018)
        out = [m(p) for p in d['outline']]
        out = simplify_ring(out, eps)
        if area(out) < 0:
            out.reverse()
        holes = []
        for h in d['holes']:
            hp = [m(p) for p in h]
            xs = [p[0] for p in hp]; ys = [p[1] for p in hp]
            if (max(xs) - min(xs)) * (max(ys) - min(ys)) < .04:
                continue
            holes.append(simplify_ring(hp, eps * .5) if len(hp) > 8 else hp)
        lines = [rdp([m(p) for p in ln], eps * .5) for ln in d['lines']]
        est = ['全長'] if L_est else []
        if e.get('rough') in ('borrow', 'estimate'):
            est.append('外形')
        pv = c.get('variant_of')
        pv = v(pv) if isinstance(pv, list) else pv
        psp = (C.get(pv) or {}).get('specs') or {}
        B, T, e2 = dims(L, sub, sp, psp, rg, ROUGH.get(pv) or {})
        est += e2
        ships.append({
            'id': cid, 'country': c['country'], 'name': label(c),
            'nato': v(c.get('name_nato_ja')) or v(c.get('name_nato')) or '',
            'type': types[0] if types else '', 'sub': sub, 'method': e['method'],
            'L': L, 'B': B, 'T': T, 'est': est,
            'disp': v(sp.get('displacement_full_t')) or v(sp.get('displacement_standard_t')),
            'speed': v(sp.get('speed_kn')), 'crew': crew(sp.get('crew')),
            'outline': out, 'holes': holes[:160], 'lines': lines[:80],
            'arm': arm_lines(c), 'credit': credit(e), 'note': e.get('note', ''),
        })
        plan = load_plan(cid, L)
        if plan:
            ships[-1]['plan'] = plan
    order = {'CN': 0, 'RU': 1, 'KP': 2, 'JP': 3, 'US': 4, 'KR': 5, 'TW': 6}
    ships.sort(key=lambda s: (order.get(s['country'], 9), s['id']))
    os.makedirs(os.path.join(PROF, 'holo'), exist_ok=True)
    with open(os.path.join(PROF, 'holo', 'ships.json'), 'w', encoding='utf-8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(s, ensure_ascii=False, separators=(',', ':')) for s in ships) + '\n]\n')
    print(len(ships), 'ships;', 'skipped:', skipped)


if __name__ == '__main__':
    main()
