"""写真の候補を目で見るために、Commons のカテゴリをたどり（roots.txt から下へ）、語でも探し（queries.txt）、利用条件などの情報と縮小画像を out/ に置く（probe 枝だけ。main には入れない）。
1 件ずつ間を空けて取り、429・503 は Retry-After に従って取り直す。結果は out/manifest.json。"""
import json, os, re, time, urllib.request, urllib.error, urllib.parse
UA = 'photo-survey-script/0.1'
API = 'https://commons.wikimedia.org/w/api.php?'
HERE = os.path.dirname(__file__)
def get(url):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60) as r:
                return 200, r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and attempt < 5:
                w = e.headers.get('Retry-After')
                time.sleep(min(int(w) if w and w.isdigit() else 15 * (attempt + 1), 120)); continue
            return e.code, None
        except Exception as e:
            if attempt < 5: time.sleep(10); continue
            return f'network: {e}', None
    return 'retry', None
def api(p, base=API):
    for attempt in range(5):
        status, body = get(base + urllib.parse.urlencode(dict(p, action='query', format='json')))
        d = json.loads(body) if body else {}
        time.sleep(1.5)
        if (d.get('error') or {}).get('code') != 'cirrussearch-too-busy-error': break
        time.sleep(20 * (attempt + 1))
    return status, d
def strip(s): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', s or '')).strip()
def lines(n):
    p = os.path.join(HERE, n)
    return [l.rstrip('\n') for l in open(p, encoding='utf-8') if l.strip() and not l.startswith('#')] if os.path.exists(p) else []
WIDTH = int(lines('width.txt')[0]); MAXDEPTH = 4
II = {'prop': 'imageinfo', 'iiprop': 'url|size|mime|extmetadata', 'iiurlwidth': str(WIDTH),
      'iiextmetadatafilter': 'LicenseShortName|LicenseUrl|Artist|DateTimeOriginal|Credit|ImageDescription|UsageTerms|Permission'}
os.makedirs('out', exist_ok=True); files = {}; log = []; cats = {}
def take(d, key):
    n = 0
    for pg in ((d.get('query') or {}).get('pages') or {}).values():
        ii = (pg.get('imageinfo') or [None])[0]
        if not ii or ii.get('mime') not in ('image/jpeg', 'image/png'): continue
        n += 1; t = pg['title']
        if t in files: files[t]['keys'].append(key); continue
        em = {k: strip(v.get('value')) for k, v in (ii.get('extmetadata') or {}).items()}
        if 'ImageDescription' in em: em['ImageDescription'] = em['ImageDescription'][:600]
        files[t] = {'keys': [key], 'title': t, 'url': ii['url'], 'thumb': ii.get('thumburl'), 'w': ii['width'], 'h': ii['height'], 'page': ii.get('descriptionurl'), 'meta': em}
    return n
skip = re.compile('|'.join(lines('skip.txt')) or '^$')
queue = [(c, 0) for c in lines('roots.txt')]
while queue:
    c, depth = queue.pop(0)
    if c in cats or len(cats) > 400: continue
    st, d = api({'list': 'categorymembers', 'cmtitle': 'Category:' + c, 'cmtype': 'subcat', 'cmlimit': '200'})
    subs = [m['title'][9:] for m in (d.get('query') or {}).get('categorymembers', [])]
    st2, d2 = api(dict(II, generator='categorymembers', gcmtitle='Category:' + c, gcmtype='file', gcmlimit='80'))
    cats[c] = {'depth': depth, 'subs': subs, 'n': take(d2, 'cat:' + c), 'status': [st, st2], 'err': d.get('error') or d2.get('error')}
    if depth < MAXDEPTH: queue += [(s, depth + 1) for s in subs if not skip.search(s)]
for line in lines('queries.txt'):
    kind, term = line.split('\t')
    if kind == 'catsearch':
        st, d = api({'list': 'search', 'srsearch': term, 'srnamespace': '14', 'srlimit': '30'})
        log.append({'kind': kind, 'term': term, 'status': st, 'err': d.get('error'), 'hits': [m['title'] for m in (d.get('query') or {}).get('search', [])]})
    elif kind == 'search':
        st, d = api(dict(II, generator='search', gsrsearch=term, gsrnamespace='6', gsrlimit='30'))
        log.append({'kind': kind, 'term': term, 'status': st, 'err': d.get('error'), 'n': take(d, 'q:' + term)})
    elif kind.startswith('wiki:'):
        st, d = api(dict(II, generator='images', titles=term, redirects='1', gimlimit='100'), f'https://{kind[5:]}.wikipedia.org/w/api.php?')
        log.append({'kind': kind, 'term': term, 'status': st, 'err': d.get('error'), 'n': take(d, 'w:' + kind[5:] + ':' + term)})
    else:
        st, d = api(dict(II, titles='File:' + term)); log.append({'kind': kind, 'term': term, 'status': st, 'n': take(d, 'f:' + term)})
for i, f in enumerate(files.values()):
    if i >= 700: break
    if f['w'] < 300 or re.search(r'(?i)flag|icon|logo|symbol|emblem|ensign|commons-|wiki|\.svg|map|jack of|question|edit-|ambox|crystal|folder|portal|padlock|nuvola|stub', f['title']): continue
    status, body = get(f['thumb'] or f['url']); f['status'] = status
    if body:
        ext = 'png' if body[:4] == b'\x89PNG' else 'jpg'
        f['file'] = f'{i:04d}.{ext}'; open('out/' + f['file'], 'wb').write(body)
    else: print(f'::warning::取れない：{f["title"]}（{status}）')
    time.sleep(1.0)
json.dump({'cats': cats, 'queries': log, 'files': list(files.values())}, open('out/manifest.json', 'w'), ensure_ascii=False, indent=1)
print(f'::notice::カテゴリ {len(cats)}、取れた {sum(1 for f in files.values() if f.get("file"))} / {len(files)}')
