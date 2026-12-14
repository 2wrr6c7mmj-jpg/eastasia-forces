"""艦級ごとに Commons を検索し、横長で大きい写真の候補を幅 1600px で取り、out/ に置く（側面図の作業用）。
結果は out/manifest.json（艦級・ファイル名・作者・ライセンス・元の大きさ・頁）"""
import json, os, re, time, urllib.request, urllib.parse
UA = 'eastasia-forces-profiles/1.0 (+https://github.com/2wrr6c7mmj-jpg/eastasia-forces)'
API = 'https://commons.wikimedia.org/w/api.php'
Q = json.load(open('probe/search_queries.json'))

def get(url, tries=5):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and k < tries - 1:
                time.sleep(int(e.headers.get('Retry-After') or 20)); continue
            raise
    return None

def api(**p):
    p.update(format='json', formatversion='2')
    return json.loads(get(API + '?' + urllib.parse.urlencode(p)))

def strip(s):
    return re.sub(r'<[^>]+>', '', s or '').strip()

os.makedirs('out', exist_ok=True)
rows, seen = [], set()
for cid, queries in Q.items():
    n = 0
    for q in queries:
        try:
            r = api(action='query', generator='search', gsrsearch=q + ' filetype:bitmap', gsrnamespace=6, gsrlimit=20,
                    prop='imageinfo', iiprop='url|size|extmetadata', iiurlwidth=1600)
        except Exception as e:
            print(f'::warning::検索の失敗 {cid} {q} {e}'); continue
        time.sleep(1)
        for pg in sorted(r.get('query', {}).get('pages', []), key=lambda x: x.get('index', 99)):
            t = pg['title']
            if t in seen or 'imageinfo' not in pg: continue
            ii = pg['imageinfo'][0]
            w, h = ii.get('width', 0), ii.get('height', 0)
            if w < 1200 or w < h * 1.25: continue
            md = ii.get('extmetadata', {})
            lic = strip(md.get('LicenseShortName', {}).get('value'))
            if not re.search(r'public domain|CC BY|CC0|PD', lic, re.I) or re.search(r'NC|ND', lic): continue
            seen.add(t)
            try:
                body = get(ii.get('thumburl') or ii['url'])
            except Exception as e:
                print(f'::warning::取得の失敗 {t} {e}'); continue
            time.sleep(1.5)
            fn = f'{cid}__{n:02d}.jpg'; n += 1
            open(os.path.join('out', fn), 'wb').write(body)
            rows.append(dict(cls=cid, file=fn, title=t, page=ii.get('descriptionurl'), image_url=ii['url'], width=w, height=h,
                             license=lic, license_url=strip(md.get('LicenseUrl', {}).get('value')),
                             author=strip(md.get('Artist', {}).get('value'))[:200], date=strip(md.get('DateTimeOriginal', {}).get('value'))[:40],
                             desc=strip(md.get('ImageDescription', {}).get('value'))[:300]))
            if n >= 15: break
        if n >= 15: break
json.dump(rows, open('out/manifest.json', 'w'), ensure_ascii=False, indent=1)
print(f'::notice::候補 {len(rows)} 枚')
