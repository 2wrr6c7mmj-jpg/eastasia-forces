// 共有の印・送り先・枠の試験
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareOf, shareTargets, shareHtml, shareMark, shareButton } from '../site/js/share.js';
import { SITE_NAME, SITE_URL } from '../site/js/config.js';
import { readFileSync, readdirSync } from 'node:fs';
import { buildDb, DATA_FILES } from '../site/js/db.js';
import { parseHash } from '../site/js/route.js';
import { sharePage, buildShare } from '../scripts/share-pages.mjs';

const ROOT = new URL('..', import.meta.url).pathname;

test('共有：文は項の名とサイトの名、URL はその項の #。どの送り先にも URL の # までが符号化されて入る', () => {
  const s = shareOf('まや型', '#/book/JP-cls-maya', 'https://example.org/#/book/CN-cls-055');
  assert.deepEqual(s, { text: `まや型｜${SITE_NAME}`, url: 'https://example.org/#/book/JP-cls-maya' });
  assert.equal(shareOf(SITE_NAME, '#/', 'https://example.org/').text, SITE_NAME);
  // ID のある項は共有の頁
  assert.equal(shareOf('まや型', '#/book/JP-cls-maya', 'https://example.org/#/x', 'JP-cls-maya').url, 'https://example.org/s/JP-cls-maya');
  const t = shareTargets(s);
  assert.deepEqual(t.map(([n]) => n), ['X', 'LINE', 'Facebook', 'Bluesky', 'Threads', 'メール']);
  for (const [n, h] of t) {
    assert.match(h, /^(https|mailto):/, n);
    assert.ok(h.includes(encodeURIComponent(s.url)), n);
    assert.ok(!h.includes('#'), n);
  }
});

test('共有：印は link としても働き、名前の < や " を崩さない。枠に「ほかのアプリ」は端末が共有を持つときだけ', () => {
  assert.match(shareMark('#/book/X', 'a"<b>', 'X'), /href="#\/book\/X" data-share="a&quot;&lt;b&gt;"/);
  assert.match(shareButton('左営'), /<button type="button" class="share-b" data-share="左営">/);
  const s = shareOf('<b>', '#/', 'https://example.org/');
  assert.ok(!shareHtml(s, false).includes('<b>') && !shareHtml(s, false).includes('data-more'));
  assert.ok(shareHtml(s, true).includes('data-more') && shareHtml(s, true).includes('data-copy'));
});

test('共有の頁：どの項にもあり、題・絵・行き先が付く。個艦は艦級の絵、絵の無い項は共通の絵', () => {
  const db = buildDb(Object.fromEntries(Object.entries(DATA_FILES).map(([k, f]) => [k, JSON.parse(readFileSync(`${ROOT}data/${f}`, 'utf8'))])));
  const cards = new Set(['site', 'CN-cls-052D']);
  const pageOf = (id) => sharePage(db, db.byId.get(id), cards);
  const ship = pageOf('CN-ship-111');
  assert.match(ship, /og:title" content="DDG 111 信陽（シンヤン）"/);
  assert.ok(ship.includes(`og:image" content="${SITE_URL}/share/CN-cls-052D.jpg"`));
  assert.ok(ship.includes('url=/#/book/CN-ship-111'));
  assert.ok(pageOf('CN-eq-H-PJ-26').includes(`${SITE_URL}/share/site.jpg`));
  const files = buildShare(ROOT, db);
  assert.equal(new Set(files.map((f) => f.path)).size, files.length);
  for (const f of files.filter((x) => x.path.startsWith('s/'))) {
    assert.ok(!/undefined|null/.test(f.buf), f.path);
    const to = parseHash(f.buf.match(/url=\/([^"]+)"/)[1].replaceAll('&amp;', '&'));
    assert.notEqual(to.page, 'notfound', f.path);
  }
});

test('共有の絵：共通の絵があり、どの絵も今ある艦級・機種の物で、1 枚 200 KB まで', () => {
  const ids = new Set([...JSON.parse(readFileSync(`${ROOT}data/classes.json`, 'utf8')), ...JSON.parse(readFileSync(`${ROOT}data/aircraft.json`, 'utf8'))].map((x) => x.id));
  const jpgs = readdirSync(`${ROOT}profiles/share`);
  assert.ok(jpgs.includes('site.jpg'));
  for (const f of jpgs) {
    assert.ok(f === 'site.jpg' || ids.has(f.replace(/\.jpg$/, '')), f);
    assert.ok(readFileSync(`${ROOT}profiles/share/${f}`).length < 200_000, f);
  }
});

test('共有：編隊と大きさ比べのボタンは、いま出している物の URL を渡す', () => {
  const stage = readFileSync(`${ROOT}site/js/stage.js`, 'utf8');
  assert.match(stage, /shareAs\(fleetHref\(cur\)\)/);
  assert.match(stage, /shareAs\(sizeHref\(ids\)\)/);
  assert.match(readFileSync(`${ROOT}site/js/share.js`, 'utf8'), /b\.getAttribute\('href'\) \?\? b\.dataset\.hash \?\? win\.location\.hash/);
});
