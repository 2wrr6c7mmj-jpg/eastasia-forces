"""北朝鮮の艦級の写真の候補を Commons で探し（検索・カテゴリ）、縮小（幅 960px）を out/ に置く（probe 枝だけ）。
probe/kp_queries.json：{ 項目: { "q": [検索語], "cat": [カテゴリ], "file": [ファイル名] } }。結果は out/manifest.json"""
import json, os, re, time, urllib.request, urllib.parse, urllib.error
UA = 'photo-survey-script/0.1'
API = 'https://commons.wikimedia.org/w/api.php'
Q = json.load(open('probe/kp_queries.json'))
MAXN = 14
T0 = time.time(); BUDGET = 30 * 60
def get(url, tries=3):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and k < tries - 1:
                w = e.headers.get('Retry-After'); time.sleep(min(int(w) if w and w.isdigit() else 20 * (k + 1), 120)); continue
            raise
        except Exception:
            if k < tries - 1: time.sleep(10); continue
            raise
def api(**p):
    p.update(format='json', formatversion='2')
    return json.loads(get(API + '?' + urllib.parse.urlencode(p)))
def strip(s): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', s or '')).strip()
II = dict(prop='imageinfo', iiprop='url|size|mime|extmetadata', iiurlwidth=960)
def pages(kind, v):
    try:
        if kind == 'q':
            r = api(action='query', generator='search', gsrsearch=v + ' filetype:bitmap', gsrnamespace=6, gsrlimit=15, **II)
        elif kind == 'cat':
            r = api(action='query', generator='categorymembers', gcmtitle='Category:' + v, gcmtype='file', gcmlimit=60, **II)
        else:
            r = api(action='query', titles='File:' + v, **II)
    except Exception as e:
        print(f'::warning::失敗 {kind} {v} {e}'); return []
    time.sleep(1.2)
    return sorted(r.get('query', {}).get('pages', []), key=lambda x: x.get('index', 0))
def subcats(v):
    try:
        r = api(action='query', list='categorymembers', cmtitle='Category:' + v, cmtype='subcat', cmlimit=50)
        time.sleep(1); return [x['title'][9:] for x in r['query']['categorymembers']]
    except Exception as e:
        return []
os.makedirs('out', exist_ok=True); rows = []; catlog = {}
for cid, spec in Q.items():
    n = 0; seen = set()
    cats = list(spec.get('cat', []))
    for c in list(cats):
        sc = subcats(c); catlog[c] = sc
        if spec.get('deep'): cats += sc
    jobs = [('file', v) for v in spec.get('file', [])] + [('cat', v) for v in cats] + [('q', v) for v in spec.get('q', [])]
    for kind, v in jobs:
        for pg in pages(kind, v):
            t = pg['title']
            if t in seen or 'imageinfo' not in pg: continue
            ii = pg['imageinfo'][0]
            if not ii.get('mime', '').startswith('image/') or 'svg' in ii.get('mime', ''): continue
            md = ii.get('extmetadata', {})
            lic = strip(md.get('LicenseShortName', {}).get('value'))
            seen.add(t)
            row = dict(cls=cid, via=f'{kind}:{v}', title=t, page=ii.get('descriptionurl'), image_url=ii['url'], width=ii.get('width'), height=ii.get('height'),
                       license=lic, license_url=strip(md.get('LicenseUrl', {}).get('value')), usage=strip(md.get('UsageTerms', {}).get('value')),
                       author=strip(md.get('Artist', {}).get('value'))[:200], credit=strip(md.get('Credit', {}).get('value'))[:300],
                       date=strip(md.get('DateTimeOriginal', {}).get('value'))[:60], desc=strip(md.get('ImageDescription', {}).get('value'))[:600],
                       cats=strip(md.get('Categories', {}).get('value'))[:400])
            if n < MAXN and time.time() - T0 < BUDGET and not re.search(r'\bNC\b|\bND\b|fair use', lic, re.I):
                try:
                    body = get((ii.get('thumburl') or ii['url']).split('?')[0]); time.sleep(1.5)
                    fn = f'{cid}__{n:02d}.jpg'; n += 1
                    open(os.path.join('out', fn), 'wb').write(body); row['file'] = fn
                except Exception as e:
                    print(f'::warning::取得の失敗 {t} {e}')
            rows.append(row)
json.dump(rows, open('out/manifest.json', 'w'), ensure_ascii=False, indent=1)
json.dump(catlog, open('out/subcats.json', 'w'), ensure_ascii=False, indent=1)
print(f'::notice::候補 {len(rows)} 行、画像 {sum(1 for r in rows if r.get("file"))} 枚')
