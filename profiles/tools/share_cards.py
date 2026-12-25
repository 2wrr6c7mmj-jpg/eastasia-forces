#!/usr/bin/env python3
"""共有のカードの絵（1200×630 の JPEG）を、サイトの立体から描いて profiles/share/<ID>.jpg に置く。

使い方：node scripts/build-site.mjs /tmp/dist && python3 profiles/tools/share_cards.py /tmp/dist [ID ...]
- ID を付けなければ、絵の無い物だけを描く（描き直すときは ID を渡すか、先に消す）。site はサイト共通の絵
- 要る物：Python の playwright と Chromium（作業場だけで使う。公開の組み立てと試験では動かさない）
"""
import functools, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'profiles/share'
dist = pathlib.Path(sys.argv[1]).resolve()
index = json.loads((dist / 'holo.json').read_text())
ids = sys.argv[2:] or [i for i in ['site', *index['classes']] if not (OUT / f'{i}.jpg').exists()]

CSS = '''
html, body { margin: 0; background: #050506; overflow: hidden; }
#card { position: fixed; inset: 0; width: 1200px; height: 630px; overflow: hidden; background: #050506; }
#card .holo { position: absolute; inset: 0; margin: 0; border: 0; max-width: none; width: 1200px; }
#card .holo::before, #card .holo::after, #card .holo-open::before, #card .holo-open::after, #card figcaption, #card .prof-zoom { display: none; }
#card .holo-open { width: 1200px; height: 630px; aspect-ratio: auto; border: 0; }
#card .shade { position: absolute; left: 0; right: 0; bottom: 0; height: 250px; background: linear-gradient(0deg, #050506 20%, transparent); }
#card .txt { position: absolute; left: 56px; right: 56px; bottom: 44px; color: #f2f2f4; font-family: var(--jp); }
#card .n { font-size: 62px; font-weight: 700; line-height: 1.2; }
#card .s { margin-top: 10px; font-size: 30px; color: #c9ced4; }
#card .site { position: absolute; left: 56px; top: 40px; font: 600 28px var(--jp); color: #f2f2f4; }
#card[data-id="site"] .site { display: none; }
'''
JS = r'''async (id) => {
  const [db, prof, holo, names, fleet, cfg] = await Promise.all(['db', 'profile', 'holo', 'names', 'fleet', 'config'].map((x) => import(`/js/${x}.js`)));
  const j = (f) => fetch('/' + f).then((r) => r.json());
  if (!window.__db) {
    const raw = Object.fromEntries(await Promise.all(Object.entries(db.DATA_FILES).map(async ([k, f]) => [k, await j('data/' + f)])));
    window.__db = db.buildDb({ ...raw, imgFiles: {}, profiles: await j('profiles.json'), holo: await j('holo.json') });
  }
  const d = window.__db, real = id === 'site' ? 'CN-cls-055' : id;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const r = d.byId.get(real), name = db.nameOf(d, real);
  const type = /-cls-/.test(real) ? d.typeByCode.get(names.primaryType(r))?.name_ja : '';
  const len = fleet.lengthText(d, real).replace('（割れ）', '');
  const t = id === 'site' ? [cfg.SITE_NAME, '艦艇・装備・航空機を、出典と確度つきで引く'] : [name, [type, len && `全長 ${len}`].filter(Boolean).join('　')];
  holo.resetHolo();
  document.body.innerHTML = `<div id="card" data-id="${esc(id)}">${prof.holoHtml(real, d.holo.get(real), name)}<div class="shade"></div><div class="site">${esc(cfg.SITE_NAME)}</div><div class="txt"><div class="n">${esc(t[0])}</div><div class="s">${esc(t[1])}</div></div></div>`;
  const n = document.querySelector('#card .n');
  for (let s = 62; s > 34 && n.scrollHeight > s * 1.3; s -= 4) n.style.fontSize = `${s - 4}px`;
  const root = document.getElementById('card');
  if (!window.__set) { holo.setupHolo({ db: d, nameOf: (x) => db.nameOf(d, x), root: document.body }); window.__set = 1; }
  holo.observeHolos(root);
  for (let i = 0; i < 600; i++) { if (root.querySelector('.holo[data-drawn]')) return true; await new Promise((f) => setTimeout(f, 50)); }
  return false;
}'''

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(dist)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
OUT.mkdir(exist_ok=True)
bad = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = None
    for k, i in enumerate(ids):
        if k % 40 == 0:  # 組んだ立体がたまらないよう、ときどき開き直す
            if pg: pg.close()
            pg = b.new_page(viewport={'width': 1200, 'height': 630}, reduced_motion='reduce')
            pg.goto(f'http://127.0.0.1:{srv.server_port}/favicon.svg')
            pg.goto(f'http://127.0.0.1:{srv.server_port}/404-card', wait_until='commit')
            pg.set_content('<!doctype html><html><head><link rel="stylesheet" href="/css/site.css"></head><body></body></html>')
            pg.add_style_tag(content=CSS)
        if not pg.evaluate(JS, i): bad.append(i); continue
        pg.wait_for_timeout(60)
        pg.screenshot(path=str(OUT / f'{i}.jpg'), type='jpeg', quality=55)
        print(k + 1, '/', len(ids), i, flush=True)
    b.close()
print('描けなかった物：', bad or 'なし')
