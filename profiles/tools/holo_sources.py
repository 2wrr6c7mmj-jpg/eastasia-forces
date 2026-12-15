"""艦級の立体を写真と比べるときの、写真・衛星画像の取り方の表（holo_sources.json）と、写真を取る処理。
標準ライブラリだけで書く（cv2 を入れていない環境の試験でも読める）。影絵と衛星画像の絵は holo_fit.py が作る。

表の形（艦級の id → 取り方の並び。id は plan の sources の id と同じ。画像そのものは入れない）：
  {"id": "P1", "get": "mod_pdf", "pdf": "2022/p20220620_01", "image": "i-005", "size": [1468, 790]}
      https://www.mod.go.jp/js/pdf/<pdf>.pdf を取り、pdfimages -j で出した <image>.jpg
  {"id": "P1", "get": "commons", "file": "PLANS_Xiamen_(DDG-154)_20180420.jpg", "width": 1920, "size": [1920, 617]}
      https://commons.wikimedia.org/wiki/Special:FilePath/<file>?width=<width>（1 枚ごとに 20 秒あける。429 なら止める）
  {"id": "S2", "get": "esri", "lat": 18.23075, "lon": 109.67779, "version": 48925, "zoom": 19, "stern": [693.8, 996], "bow": [801.6, 465]}
      Esri World Imagery Wayback。stern・bow（並べた絵の画素）が無ければ、それを読むための画素の目盛の絵を出す（zoom の既定は 19）
どの行にも note（文字）を付けてよい。表に無い鍵・欠けた鍵・型違いは読み込みで止める。
"""
import json, os, re, shutil, subprocess, tempfile, time, urllib.parse

HERE = os.path.dirname(os.path.realpath(__file__))
ROOT = os.path.realpath(os.path.join(HERE, '..', '..'))
TABLE = os.path.join(HERE, 'holo_sources.json')

#: 名乗り（User-Agent）。サイトの URL だけ（scripts/fetch-images.mjs と同じ。運営の身元・連絡先は入れない）
USER_AGENT = 'eastasia-forces-build/1.0 (+https://eastasia-forces.pages.dev/)'
#: Commons への取得の間隔（秒）。続けて取ると 429 で止められる
COMMONS_GAP_S = 20
SAT_ZOOM = 19

KEYS = {
    'mod_pdf': ({'id', 'get', 'pdf', 'image', 'size'}, {'note'}),
    'commons': ({'id', 'get', 'file', 'width', 'size'}, {'note'}),
    'esri': ({'id', 'get', 'lat', 'lon', 'version'}, {'zoom', 'stern', 'bow', 'note'}),
}


class FetchError(Exception):
    """取れない・大きさが合わない・画像でない（取るのを止める）"""


class RateLimited(FetchError):
    """429（取るのを止めて知らせる。待って取り直さない・名乗りを変えない）"""


# ---------- 表 ----------

def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _int(v):
    return isinstance(v, int) and not isinstance(v, bool)


def _pair(v, kind=_num, positive=False):
    return isinstance(v, list) and len(v) == 2 and all(kind(x) and (x > 0 or not positive) for x in v)


def validate_table(tbl):
    """表の形の誤りの文の並び（無ければ空）"""
    if not isinstance(tbl, dict) or not tbl:
        return ['表が艦級の id → 並び の形でない']
    errs = []
    for cls, rows in tbl.items():
        if not isinstance(rows, list) or not rows:
            errs.append(f'{cls}：行の並びが空か、並びでない'); continue
        seen = set()
        for i, e in enumerate(rows):
            at = f'{cls}[{i}]'
            if not isinstance(e, dict):
                errs.append(f'{at}：行がオブジェクトでない'); continue
            at = f'{cls} {e.get("id", i)}'
            if not isinstance(e.get('id'), str) or not re.fullmatch(r'[A-Z][A-Za-z0-9_-]*', e['id']):
                errs.append(f'{at}：id が plan の sources の id の形でない'); continue
            if e['id'] in seen:
                errs.append(f'{at}：id が重なる')
            seen.add(e['id'])
            kind = e.get('get')
            if kind not in KEYS:
                errs.append(f'{at}：get は {" ・ ".join(KEYS)} のどれか（{kind!r}）'); continue
            need, opt = KEYS[kind]
            miss, extra = need - set(e), set(e) - need - opt
            if miss:
                errs.append(f'{at}：鍵が足りない {sorted(miss)}')
            if extra:
                errs.append(f'{at}：表に無い鍵 {sorted(extra)}')
            if miss:
                continue
            if 'note' in e and not isinstance(e['note'], str):
                errs.append(f'{at}：note が文字でない')
            if kind == 'mod_pdf':
                if not (isinstance(e['pdf'], str) and re.fullmatch(r'20\d\d/p20\d{6}(_\d\d)?', e['pdf']) and e['pdf'][:4] == e['pdf'][6:10]):
                    errs.append(f'{at}：pdf は <年>/p<年月日>_<番号>（例 2022/p20220620_01。番号の無い古い発表は <年>/p<年月日>）で、年が日付と合う（{e["pdf"]!r}）')
                if not (isinstance(e['image'], str) and re.fullmatch(r'i-\d{3,}', e['image'])):
                    errs.append(f'{at}：image は i-<3 桁以上の番号>（pdfimages -j の名前。{e["image"]!r}）')
            if kind == 'commons':
                if not (isinstance(e['file'], str) and e['file'] and not re.search(r'[/\\?#%\s]', e['file']) and re.search(r'\.(jpe?g|png)$', e['file'], re.I)):
                    errs.append(f'{at}：file は空白・/ ・% の無い Commons のファイル名（_ でつなぐ。末尾は .jpg か .png。{e["file"]!r}）')
                if not (_int(e['width']) and 16 <= e['width'] <= 8000):
                    errs.append(f'{at}：width が 16〜8000 の整数でない')
            if kind in ('mod_pdf', 'commons') and not _pair(e['size'], _int, True):
                errs.append(f'{at}：size は [幅, 高さ] の正の整数')
            if kind == 'esri':
                if not (_num(e['lat']) and -85 <= e['lat'] <= 85 and _num(e['lon']) and -180 <= e['lon'] <= 180):
                    errs.append(f'{at}：lat・lon が範囲の外か数でない')
                if not (_int(e['version']) and e['version'] > 0):
                    errs.append(f'{at}：version が正の整数でない')
                if 'zoom' in e and not (_int(e['zoom']) and 1 <= e['zoom'] <= 22):
                    errs.append(f'{at}：zoom が 1〜22 の整数でない')
                if ('stern' in e) != ('bow' in e):
                    errs.append(f'{at}：stern と bow は両方書く')
                for k in ('stern', 'bow'):
                    if k in e and not (_pair(e[k]) and all(x >= 0 for x in e[k])):
                        errs.append(f'{at}：{k} は [x, y]（並べた絵の画素）')
    return errs


def load_table(path=TABLE):
    with open(path, encoding='utf-8') as f:
        tbl = json.load(f)
    errs = validate_table(tbl)
    if errs:
        raise SystemExit('資料の表（holo_sources.json）の形が崩れている：\n  ' + '\n  '.join(errs))
    return tbl


def entries(tbl, cls, only=None):
    """艦級の行（only は id の並び。表に無い id は止める）"""
    if cls not in tbl:
        raise SystemExit(f'{cls}：資料の表（profiles/tools/holo_sources.json）に無い（plan の sources の id と同じ id で、取り方を足す）')
    rows = tbl[cls]
    if only:
        bad = [i for i in only if i not in {e['id'] for e in rows}]
        if bad:
            raise SystemExit(f'{cls}：表に無い id {bad}（ある id：{[e["id"] for e in rows]}）')
        rows = [e for e in rows if e['id'] in only]
    return rows


# ---------- 画像の大きさ ----------

def image_size(data):
    """JPEG・PNG の先頭から (幅, 高さ, 種類)。読めなければ None"""
    if data[:8] == b'\x89PNG\r\n\x1a\n' and len(data) >= 24:
        return int.from_bytes(data[16:20], 'big'), int.from_bytes(data[20:24], 'big'), 'png'
    if data[:3] == b'\xff\xd8\xff':
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                i += 1; continue
            m = data[i + 1]
            if m in (0xD8, 0x01) or 0xD0 <= m <= 0xD7 or m == 0xFF:
                i += 1 if m == 0xFF else 2; continue
            n = int.from_bytes(data[i + 2:i + 4], 'big')
            if m in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                return int.from_bytes(data[i + 7:i + 9], 'big'), int.from_bytes(data[i + 5:i + 7], 'big'), 'jpeg'
            i += 2 + n
    return None


# ---------- リポジトリの外か ----------

def out_of_repo(path, root=ROOT):
    """写真・衛星画像・それを写した絵はリポジトリに入れない。置き場がリポジトリの中なら止める。外なら作って、実際の道筋を返す"""
    full = os.path.realpath(path)
    if full == root or full.startswith(root + os.sep):
        raise SystemExit(f'絵の置き場（{path}）がリポジトリの中（写真・衛星画像はリポジトリに入れない。/tmp などにする）')
    os.makedirs(full, exist_ok=True)
    return full


# ---------- 取得 ----------

def _read(path, n=-1):
    with open(path, 'rb') as f:
        return f.read(n)


def _run(args):
    return subprocess.run(args, capture_output=True, text=True)


class Fetcher:
    """取得の道具（試験では run・sleep・clock を差し替える。run は subprocess.run と同じ形で、curl・pdfimages を呼ぶ）"""

    def __init__(self, run=_run, sleep=time.sleep, clock=time.monotonic):
        self.run, self.sleep, self.clock = run, sleep, clock
        self.last_commons = None

    def pdf(self, pdf, pdf_dir):
        """統幕の PDF の道筋（pdf_dir に <名前>.pdf があればそれを使い、無ければ取る）"""
        path = os.path.join(pdf_dir, os.path.basename(pdf) + '.pdf')
        if os.path.exists(path) and _read(path, 4) == b'%PDF':
            return path
        os.makedirs(pdf_dir, exist_ok=True)
        tmp = path + '.part'
        r = self.run(['curl', '-sS', '-L', '-m', '120', '-A', USER_AGENT, '-o', tmp, '-w', '%{http_code}', f'https://www.mod.go.jp/js/pdf/{pdf}.pdf'])
        code = (r.stdout or '').strip()
        if r.returncode != 0 or code != '200' or not os.path.exists(tmp) or _read(tmp, 4) != b'%PDF':
            if os.path.exists(tmp): os.remove(tmp)
            if code == '429':
                raise RateLimited(f'{pdf}：統幕のサイトが 429 を返した（止める）')
            raise FetchError(f'{pdf}：統幕の PDF が取れない（HTTP {code or "なし"} {(r.stderr or "").strip()}）')
        os.replace(tmp, path)
        return path

    def mod_pdf(self, e, pdf_dir):
        path = self.pdf(e['pdf'], pdf_dir)
        with tempfile.TemporaryDirectory() as td:
            try:
                r = self.run(['pdfimages', '-j', path, os.path.join(td, 'i')])
            except FileNotFoundError:
                raise FetchError('pdfimages が無い（poppler-utils を入れる）')
            if r.returncode != 0:
                raise FetchError(f'{e["pdf"]}：pdfimages が失敗した（{(r.stderr or "").strip()}）')
            f = os.path.join(td, e['image'] + '.jpg')
            if not os.path.exists(f):
                raise FetchError(f'{e["pdf"]} から {e["image"]}.jpg が出ない（番号が違うか、JPEG でない画像）')
            return _read(f)

    def commons(self, e):
        if self.last_commons is not None:
            wait = COMMONS_GAP_S - (self.clock() - self.last_commons)
            if wait > 0:
                self.sleep(wait)
        url = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + urllib.parse.quote(e['file'], safe="()_,'-.") + f'?width={e["width"]}'
        with tempfile.TemporaryDirectory() as td:
            f = os.path.join(td, 'img')
            self.last_commons = self.clock()
            r = self.run(['curl', '-sS', '-L', '-m', '90', '-A', USER_AGENT, '-o', f, '-w', '%{http_code}', url])
            code = (r.stdout or '').strip()
            if code == '429':
                raise RateLimited(f'{e["file"]}：Commons が 429 を返した（止める。待って取り直す・名乗りを変えることはしない。間をあけてから）')
            if r.returncode != 0 or code != '200' or not os.path.exists(f):
                raise FetchError(f'{e["file"]}：Commons から取れない（HTTP {code or "なし"} {(r.stderr or "").strip()}）')
            return _read(f)


def fetch_photos(cls, photos, *, table=None, only=None, pdf_dir=None, fetcher=None, convert=None, root=ROOT, log=print, skip_rate_limited=False):
    """表のとおりに写真を取り、<photos>/<cls>/<id>.jpg に置く（衛星画像の行は飛ばす。holo_fit.py が絵にする）。
    既にあって大きさが表と同じなら取らない。取った物の大きさが表と違えば何も置かずに止める。
    convert(bytes)→JPEG の bytes は PNG を JPEG にする関数（無ければ PNG は止める）。
    skip_rate_limited なら、429 を返された行は飛ばして先へ進む（止めない。名乗りは変えない・取り直さない）。飛ばした行は status 'skipped'（reason に文）で返す。
    返り値：[{'id', 'path', 'status': 'fetched'|'kept'|'skipped', 'size'}]。置き場がリポジトリの中なら何も取らずに止める"""
    tbl = table if table is not None else load_table()
    rows = [e for e in entries(tbl, cls, only) if e['get'] != 'esri']
    out = out_of_repo(photos, root)
    pdf_dir = out_of_repo(pdf_dir or os.path.join(photos, '_pdf'), root)
    dest_dir = os.path.join(out, cls)
    fetcher = fetcher or Fetcher()
    res = []
    for e in rows:
        dest = os.path.join(dest_dir, e['id'] + '.jpg')
        want = tuple(e['size'])
        if os.path.exists(dest):
            have = image_size(_read(dest))
            if have and have[:2] == want:
                log(f'{e["id"]}：既にある（{want[0]}x{want[1]}）。取らない')
                res.append({'id': e['id'], 'path': dest, 'status': 'kept', 'size': list(want)}); continue
            log(f'{e["id"]}：{dest} は大きさが表と違う（{have[:2] if have else "画像でない"}、表は {list(want)}）。取り直す')
        try:
            data = fetcher.mod_pdf(e, pdf_dir) if e['get'] == 'mod_pdf' else fetcher.commons(e)
        except RateLimited as ex:
            if not skip_rate_limited:
                raise
            log(f'{e["id"]}：429 なので飛ばした（{ex}）')
            res.append({'id': e['id'], 'path': dest, 'status': 'skipped', 'size': list(want), 'reason': str(ex)}); continue
        sz = image_size(data)
        if sz is None:
            raise FetchError(f'{e["id"]}：取った物が JPEG・PNG でない')
        if sz[:2] != want:
            raise FetchError(f'{e["id"]}：取った画像の大きさ {sz[0]}x{sz[1]} が表の size {want[0]}x{want[1]} と違う（表か番号・幅を見直す。何も置かない）')
        if sz[2] != 'jpeg':
            if convert is None:
                raise FetchError(f'{e["id"]}：PNG を JPEG にする関数が無い')
            data = convert(data)
        os.makedirs(dest_dir, exist_ok=True)
        tmp = dest + '.part'
        with open(tmp, 'wb') as f:
            f.write(data)
        os.replace(tmp, dest)
        log(f'{e["id"]}：取って置いた {dest}（{want[0]}x{want[1]}）')
        res.append({'id': e['id'], 'path': dest, 'status': 'fetched', 'size': list(want)})
    return res
