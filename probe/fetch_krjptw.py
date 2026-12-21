"""写真の候補を目で見るために、Commons を探し（検索・カテゴリ）、利用条件などの記載と縮小（幅 640px）を out/ に置く（probe 枝だけ。main には入れない）。
間を空けて取り、429・503 は Retry-After に従って取り直す。結果は out/manifest.json。"""
import json, os, re, time, urllib.request, urllib.error, urllib.parse
UA = 'photo-survey-script/0.1'
API = 'https://commons.wikimedia.org/w/api.php'
def get(url):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60) as r:
                return 200, r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and attempt < 4:
                w = e.headers.get('Retry-After')
                time.sleep(min(int(w) if w and w.isdigit() else 15 * (attempt + 1), 120)); continue
            return e.code, None
        except Exception as e:
            if attempt < 4: time.sleep(10); continue
            return f'network: {e}', None
    return 'retry', None
def api(**p):
    p.update(format='json', formatversion='2')
    host = p.pop('host', None); url = (f'https://{host}/w/api.php' if host else API) + '?' + urllib.parse.urlencode(p)
    for attempt in range(3):
        s, b = get(url); time.sleep(1.5)
        try: j = json.loads(b) if b else {'_status': s}
        except Exception: j = {'_status': 'json'}
        if j.get('error', {}).get('code') == 'cirrussearch-too-busy-error': time.sleep(6 + 4 * attempt); continue
        return j
    return j
strip = lambda h: re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', h or '')).strip()[:400]
os.makedirs('out', exist_ok=True)
Q = json.load(open('probe/queries-krjptw.json')); out = {}
MAXDL = int(os.environ.get('MAXDL', '16'))
for item, spec in Q.items():
    titles, log = [], []
    for c in spec.get('cat', []):
        j = api(action='query', list='categorymembers', cmtitle='Category:' + c, cmtype='file|subcat', cmlimit='60')
        ms = j.get('query', {}).get('categorymembers', [])
        log.append({'cat': c, 'n': len(ms), 'sub': [m['title'] for m in ms if m['title'].startswith('Category:')]})
        titles += [m['title'] for m in ms if m['title'].startswith('File:')]
        for sub in [m['title'] for m in ms if m['title'].startswith('Category:')][:6]:
            j2 = api(action='query', list='categorymembers', cmtitle=sub, cmtype='file', cmlimit='40')
            titles += [m['title'] for m in j2.get('query', {}).get('categorymembers', [])]
    for pre in spec.get('pre', []):
        j = api(action='query', list='allcategories', acprefix=pre, aclimit='30')
        cs = [c['category'] for c in j.get('query', {}).get('allcategories', [])]
        log.append({'acprefix': pre, 'n': len(cs), 'cats': cs})
        for c in cs[:8]:
            j2 = api(action='query', list='categorymembers', cmtitle='Category:' + c, cmtype='file', cmlimit='40')
            titles += [m['title'] for m in j2.get('query', {}).get('categorymembers', [])]
        j = api(action='query', list='allimages', aiprefix=pre, ailimit='40')
        ims = ['File:' + i['name'].replace('_', ' ') for i in j.get('query', {}).get('allimages', [])]
        log.append({'aiprefix': pre, 'n': len(ims)}); titles += ims
    for host, page in spec.get('wp', []):
        j = api(host=host, action='query', titles=page, redirects='1', prop='images', imlimit='100')
        ims = [i['title'] for p in j.get('query', {}).get('pages', []) for i in p.get('images', [])]
        ims = ['File:' + t.split(':', 1)[1] for t in ims]
        log.append({'wp': host + ' ' + page, 'n': len(ims)}); titles += ims
    for q in spec.get('q', []):
        j = api(action='query', list='search', srsearch=q, srnamespace='6', srlimit='15')
        rs = j.get('query', {}).get('search', [])
        log.append({'q': q, 'n': len(rs), 'err': j.get('error', {}).get('code') or j.get('_status')})
        titles += [r['title'] for r in rs]
    seen = []; [seen.append(t) for t in titles if t not in seen and re.search(r'\.(jpe?g|png|tiff?|webp)$', t, re.I)]
    rows = []
    for i in range(0, len(seen), 40):
        j = api(action='query', titles='|'.join(seen[i:i+40]), prop='imageinfo', iiprop='url|size|user|extmetadata', iiurlwidth='640')
        for p in j.get('query', {}).get('pages', []):
            ii = (p.get('imageinfo') or [{}])[0]; em = ii.get('extmetadata', {}); g = lambda k: strip(em.get(k, {}).get('value'))
            rows.append({'title': p.get('title'), 'w': ii.get('width'), 'h': ii.get('height'), 'url': ii.get('url'), 'thumb': ii.get('thumburl'), 'page': ii.get('descriptionurl'),
                         'uploader': ii.get('user'), 'artist': g('Artist'), 'credit': g('Credit'), 'date': g('DateTimeOriginal'), 'lic': g('LicenseShortName'), 'licurl': g('LicenseUrl'),
                         'desc': g('ImageDescription'), 'cats': g('Categories'), 'restr': g('Restrictions')})
    rows.sort(key=lambda r: seen.index(r['title']) if r['title'] in seen else 999)
    for n, r in enumerate(rows[:MAXDL]):
        if not r.get('thumb'): continue
        s, b = get(r['thumb']); time.sleep(2)
        if b:
            ext = 'png' if b[:4] == b'\x89PNG' else 'jpg'
            r['file'] = f'{item}__{n:02d}.{ext}'; open('out/' + r['file'], 'wb').write(b)
        else:
            r['dl'] = s; print(f'::warning::取れない：{item} {n}（{s}）')
    out[item] = {'log': log, 'rows': rows}
    json.dump(out, open('out/manifest.json', 'w'), ensure_ascii=False, indent=1)
    print(f'::notice::{item}: 候補 {len(rows)}・縮小 {sum(1 for r in rows if r.get("file"))}')
json.dump(out, open('out/manifest.json', 'w'), ensure_ascii=False, indent=1)
