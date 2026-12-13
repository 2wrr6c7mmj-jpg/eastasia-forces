"""側面図の作業用に、Commons の写真を幅 1920px（元が小さければ元）で取り、out/ に置く。
- 1 枚ずつ、間を空けて取る。429・503 は Retry-After に従って取り直す
- 結果は out/manifest.json（写真の ID・URL・HTTP の番号・バイト数）"""
import json, os, re, sys, time, urllib.request, urllib.error

UA = 'eastasia-forces-profiles/1.0 (+https://github.com/2wrr6c7mmj-jpg/eastasia-forces)'
WIDTH = 1920
RE = re.compile(r'^https://upload\.wikimedia\.org/wikipedia/commons/([0-9a-f]/[0-9a-f]{2})/([^/]+)$')

def url_for(m):
    hit = RE.match(m.get('image_url', ''))
    if not hit:
        return None
    if (m.get('width') or 0) <= WIDTH:
        return m['image_url']
    name = hit.group(2)
    # Wikimedia の縮小は PNG・GIF 以外 jpg のまま。tif などは jpg に変わる
    suffix = '' if name.lower().endswith(('.jpg', '.jpeg', '.png', '.gif')) else '.jpg'
    return f'https://upload.wikimedia.org/wikipedia/commons/thumb/{hit.group(1)}/{name}/{WIDTH}px-{name}{suffix}'

def get(url):
    for attempt in range(5):
        req = urllib.request.Request(url, headers={'User-Agent': UA})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return 200, r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and attempt < 4:
                wait = e.headers.get('Retry-After')
                time.sleep(min(int(wait) if wait and wait.isdigit() else 15 * (attempt + 1), 120))
                continue
            return e.code, None
        except Exception as e:
            if attempt < 4:
                time.sleep(10)
                continue
            return f'network: {e}', None
    return 'retry', None

def main():
    ids = [l.strip() for l in open('probe/photo-ids.txt') if l.strip()]
    media = {m['id']: m for m in json.load(open('data/media.json'))}
    os.makedirs('out', exist_ok=True)
    rows, ok = [], 0
    for i in ids:
        m = media.get(i)
        url = url_for(m) if m else None
        if not url:
            rows.append({'id': i, 'status': 'no-url'})
            continue
        status, body = get(url)
        row = {'id': i, 'depicts': m['depicts'], 'url': url, 'status': status}
        if body:
            ext = 'png' if body[:4] == b'\x89PNG' else 'gif' if body[:3] == b'GIF' else 'jpg'
            fn = f'{i}.{ext}'
            open(os.path.join('out', fn), 'wb').write(body)
            row.update(file=fn, bytes=len(body))
            ok += 1
        else:
            print(f'::warning::取れない：{i}（{status}）')
        rows.append(row)
        time.sleep(2)
    json.dump(rows, open('out/manifest.json', 'w'), ensure_ascii=False, indent=1)
    print(f'::notice::取れた写真 {ok}／{len(ids)}')

if __name__ == '__main__':
    main()
