"""ONI（米海軍情報局）の識別ガイド・ポスターを取る。頁から /Portals/ の PDF・画像の URL を拾い、out/ に置く"""
import json, os, re, time, urllib.request, urllib.parse

UA = 'eastasia-forces-profiles/1.0 (+https://github.com/2wrr6c7mmj-jpg/eastasia-forces)'
PAGES = [
    'https://www.oni.navy.mil/ONI-Reports/Foreign-Naval-Capabilities/China',
    'https://www.oni.navy.mil/ONI-Reports/Foreign-Naval-Capabilities/Russia',
    'https://www.oni.navy.mil/ONI-Reports/Threat-Recce-Posters/',
]

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.status, r.read()

os.makedirs('out', exist_ok=True)
rows, seen = [], set()
for page in PAGES:
    try:
        st, body = get(page)
    except Exception as e:
        print(f'::warning::頁を取れない：{page}（{e}）')
        rows.append({'page': page, 'error': str(e)})
        continue
    html = body.decode('utf-8', 'replace')
    open(os.path.join('out', 'page-' + re.sub(r'\W+', '_', page)[-60:] + '.html'), 'w').write(html)
    for href in re.findall(r'(?:href|src)="([^"]+)"', html):
        u = urllib.parse.urljoin(page, href.replace('&amp;', '&'))
        if '/Portals/' not in u or not re.search(r'\.(pdf|jpe?g|png)(\?|$)', u, re.I):
            continue
        if u in seen:
            continue
        seen.add(u)
        time.sleep(2)
        try:
            st, data = get(u)
        except Exception as e:
            rows.append({'page': page, 'url': u, 'error': str(e)})
            print(f'::warning::取れない：{u}（{e}）')
            continue
        fn = re.sub(r'[^\w.-]+', '_', urllib.parse.unquote(u.split('/Portals/')[1].split('?')[0]))[-120:]
        open(os.path.join('out', fn), 'wb').write(data)
        rows.append({'page': page, 'url': u, 'file': fn, 'bytes': len(data)})
json.dump(rows, open('out/manifest.json', 'w'), indent=1)
print(f"::notice::ONI 取れたファイル {sum(1 for r in rows if 'file' in r)}")
