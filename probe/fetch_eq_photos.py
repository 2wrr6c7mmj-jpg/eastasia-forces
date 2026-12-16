"""装備の写真の候補を目で見るために、Commons の縮小画像（幅 800px）を取り、out/ に置く（probe 枝だけ。main には入れない）。
1 枚ずつ間を空けて取り、429・503 は Retry-After に従って取り直す。結果は out/manifest.json。"""
import json, os, time, urllib.request, urllib.error
UA = 'photo-survey-script/0.1'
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
os.makedirs('out', exist_ok=True); rows = []
for line in open('probe/eq-photo-urls.txt'):
    if not line.strip(): continue
    key, url = line.rstrip('\n').split('\t')
    status, body = get(url); row = {'key': key, 'url': url, 'status': status}
    if body:
        ext = 'png' if body[:4] == b'\x89PNG' else 'gif' if body[:3] == b'GIF' else 'jpg'
        open(f'out/{key}.{ext}', 'wb').write(body); row['file'] = f'{key}.{ext}'
    else:
        print(f'::warning::取れない：{key}（{status}）')
    rows.append(row); time.sleep(2)
json.dump(rows, open('out/manifest.json', 'w'), ensure_ascii=False, indent=1)
print(f'::notice::取れた {sum(1 for r in rows if r.get("file"))} / {len(rows)}')
