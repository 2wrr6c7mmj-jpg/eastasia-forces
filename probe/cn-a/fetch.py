"""写真の候補を目で見るために、Commons を検索して（カテゴリ・語）、利用条件などの情報と縮小画像を out/ に置く（probe 枝だけ。main には入れない）。
probe/cn-a/queries.txt：1 行に「鍵<TAB>cat または search または file<TAB>語」。probe/cn-a/width.txt：縮小の幅。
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
def strip(s): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', s or '')).strip()
WIDTH = int(open(os.path.join(HERE, 'width.txt')).read().strip())
os.makedirs('out', exist_ok=True); files = {}; log = []
for line in open(os.path.join(HERE, 'queries.txt'), encoding='utf-8'):
    if not line.strip() or line.startswith('#'): continue
    key, kind, term = line.rstrip('\n').split('\t')
    p = {'action': 'query', 'format': 'json', 'prop': 'imageinfo', 'iiprop': 'url|size|mime|extmetadata', 'iiurlwidth': str(WIDTH),
         'iiextmetadatafilter': 'LicenseShortName|LicenseUrl|Artist|DateTimeOriginal|Credit|ImageDescription|UsageTerms|ObjectName|Permission'}
    if kind == 'cat': p.update(generator='categorymembers', gcmtitle='Category:' + term, gcmtype='file', gcmlimit='60')
    elif kind == 'search': p.update(generator='search', gsrsearch=term, gsrnamespace='6', gsrlimit='40')
    else: p.update(titles='File:' + term)
    status, body = get(API + urllib.parse.urlencode(p)); n = 0
    if body:
        for pg in (json.loads(body).get('query', {}).get('pages', {}) or {}).values():
            ii = (pg.get('imageinfo') or [None])[0]
            if not ii or ii.get('mime') not in ('image/jpeg', 'image/png'): continue
            n += 1; t = pg['title']
            if t in files: files[t]['keys'].append(key); continue
            em = {k: strip(v.get('value')) for k, v in (ii.get('extmetadata') or {}).items()}
            if 'ImageDescription' in em: em['ImageDescription'] = em['ImageDescription'][:600]
            files[t] = {'keys': [key], 'title': t, 'url': ii['url'], 'thumb': ii.get('thumburl'), 'w': ii['width'], 'h': ii['height'],
                        'page': ii.get('descriptionurl'), 'meta': em}
    log.append({'key': key, 'kind': kind, 'term': term, 'status': status, 'n': n}); time.sleep(1.5)
for i, f in enumerate(files.values()):
    status, body = get(f['thumb'] or f['url']); f['status'] = status
    if body:
        ext = 'png' if body[:4] == b'\x89PNG' else 'jpg'
        f['file'] = f'{i:04d}.{ext}'; open('out/' + f['file'], 'wb').write(body)
    else: print(f'::warning::取れない：{f["title"]}（{status}）')
    time.sleep(1.2)
json.dump({'queries': log, 'files': list(files.values())}, open('out/manifest.json', 'w'), ensure_ascii=False, indent=1)
print(f'::notice::取れた {sum(1 for f in files.values() if f.get("file"))} / {len(files)}')
