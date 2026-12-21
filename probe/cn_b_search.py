"""写真の無い艦級の候補を Commons で検索し、縮小（幅 800px）を out/ に置く（probe 枝だけ。main には入れない）。
probe/cn_b_queries.json：{ 項目: { "q": [検索語], "cat": [カテゴリ名], "file": [ファイル名] } }。結果は out/manifest.json。"""
import json, os, re, time, urllib.request, urllib.parse, urllib.error
UA = 'photo-survey-script/0.1'
API = 'https://commons.wikimedia.org/w/api.php'
Q = json.load(open('probe/cn_b_queries.json'))
MAXN = int(os.environ.get('MAXN', '0'))
PICK = json.load(open('probe/cn_b_pick.json')) if os.path.exists('probe/cn_b_pick.json') else None
def get(url, tries=5):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and k < tries - 1:
                w = e.headers.get('Retry-After'); w = min(int(w) if w and w.isdigit() else 20, 60); print(f'wait {e.code} {w}s {url[:90]}', flush=True); time.sleep(w); continue
            raise
        except Exception:
            if k < tries - 1: time.sleep(10); continue
            raise
def api(**p):
    p.update(format='json', formatversion='2')
    return json.loads(get(API + '?' + urllib.parse.urlencode(p)))
def strip(s): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', s or '')).strip()
II = dict(prop='imageinfo', iiprop='url|size|extmetadata|mime', iiurlwidth=800)
os.makedirs('out', exist_ok=True)
rows, cats, seen = [], {}, set()
T0 = time.time(); BUDGET = 80 * 60
def dump():
    json.dump(rows, open('out/manifest.json', 'w'), ensure_ascii=False, indent=1)
    json.dump(cats, open('out/categories.json', 'w'), ensure_ascii=False, indent=1)
for cid, spec in Q.items():
    print('==', cid, int(time.time() - T0), flush=True)
    n = 0; pages = []
    for q in spec.get('q', []):
        try:
            r = api(action='query', list='search', srsearch=q, srnamespace=14, srlimit=10)
            cats.setdefault(cid, []).extend(x['title'] for x in r.get('query', {}).get('search', []))
            time.sleep(1)
            r = api(action='query', generator='search', gsrsearch=q + ' filetype:bitmap', gsrnamespace=6, gsrlimit=20, **II)
            pages += [(q, p) for p in sorted(r.get('query', {}).get('pages', []), key=lambda x: x.get('index', 99))]
        except Exception as e:
            print(f'::warning::検索の失敗 {cid} {q} {e}')
        time.sleep(1)
    for c in spec.get('cat', []):
        try:
            r = api(action='query', generator='categorymembers', gcmtitle='Category:' + c, gcmtype='file', gcmlimit=40, **II)
            pages += [('cat:' + c, p) for p in r.get('query', {}).get('pages', [])]
            r = api(action='query', list='categorymembers', cmtitle='Category:' + c, cmtype='subcat', cmlimit=50)
            cats.setdefault(cid, []).extend('sub of ' + c + ': ' + x['title'] for x in r.get('query', {}).get('categorymembers', []))
        except Exception as e:
            print(f'::warning::カテゴリの失敗 {cid} {c} {e}')
        time.sleep(1)
    if spec.get('file'):
        try:
            r = api(action='query', titles='|'.join('File:' + f for f in spec['file']), **II)
            pages = [('file', p) for p in r.get('query', {}).get('pages', [])] + pages
        except Exception as e:
            print(f'::warning::ファイルの失敗 {cid} {e}')
    for q, pg in pages:
        t = pg.get('title')
        if not t or (cid, t) in seen or 'imageinfo' not in pg: continue
        ii = pg['imageinfo'][0]
        if not (ii.get('mime') or '').startswith('image/') or 'svg' in ii.get('mime', ''): continue
        md = ii.get('extmetadata', {})
        lic = strip(md.get('LicenseShortName', {}).get('value'))
        seen.add((cid, t))
        row = dict(cls=cid, q=q, title=t, page=ii.get('descriptionurl'), image_url=ii['url'], width=ii.get('width'), height=ii.get('height'),
                   license=lic, license_url=strip(md.get('LicenseUrl', {}).get('value')),
                   author=strip(md.get('Artist', {}).get('value'))[:200], credit=strip(md.get('Credit', {}).get('value'))[:200],
                   date=strip(md.get('DateTimeOriginal', {}).get('value'))[:40], desc=strip(md.get('ImageDescription', {}).get('value'))[:400],
                   categories=strip(md.get('Categories', {}).get('value'))[:300])
        if not re.search(r'public domain|CC BY|CC0|PD|OGL', lic, re.I) or re.search(r'NC|ND', lic): row['skip'] = 'license'
        elif n >= MAXN and q != 'file': row['skip'] = 'over'
        elif time.time() - T0 > BUDGET: row['skip'] = 'time'
        else:
            try:
                body = get(ii.get('thumburl') or ii['url'])
                ext = 'png' if body[:4] == b'\x89PNG' else 'gif' if body[:3] == b'GIF' else 'jpg'
                fn = f'{cid}__{n:02d}.{ext}'; n += 1
                open(os.path.join('out', fn), 'wb').write(body); row['file'] = fn
            except Exception as e:
                row['skip'] = f'fetch {e}'
            time.sleep(1.5)
        rows.append(row)
    dump()
json.dump(rows, open('out/manifest.json', 'w'), ensure_ascii=False, indent=1)
json.dump(cats, open('out/categories.json', 'w'), ensure_ascii=False, indent=1)
print(f'::notice::候補 {sum(1 for r in rows if r.get("file"))} 枚／{len(rows)} 件')
