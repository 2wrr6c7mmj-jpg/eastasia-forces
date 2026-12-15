// 艦級の立体を写真と比べる道具のうち、資料の表（profiles/tools/holo_sources.json）と取得・範囲を切った絵・部品のはみ出しの試験。
// 表は plan（profiles/plan/<艦級>.json）の出典・確かめの大きさと突き合わせる。取得はネットワークを使わず、差し替えた関数で試す（python3 の試験）。
// 取得の試験（test/holo_sources_test.py）は標準ライブラリだけ、道具の試験（test/holo_fit_test.py）は cv2・numpy・scipy が要る（無い環境では飛ばす）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const table = readJson('profiles/tools/holo_sources.json');

test('資料の表：艦級・出典の id・大きさ・取り方が plan と合う', () => {
  assert.ok(['CN-cls-052D', 'CN-cls-055', 'CN-cls-054A'].every((c) => table[c]), '052D・055・054A が表にある');
  for (const [cls, rows] of Object.entries(table)) {
    const pp = `profiles/plan/${cls}.json`;
    assert.ok(existsSync(join(ROOT, pp)), `${cls}：plan が無い`);
    const plan = readJson(pp);
    const src = Object.fromEntries(plan.sources.map((s) => [s.id, s]));
    const chk = Object.fromEntries((plan.checks ?? []).map((c) => [c.photo, c]));
    const ids = new Set();
    for (const e of rows) {
      const at = `${cls} ${e.id}`;
      assert.ok(!ids.has(e.id), `${at}：id が重なる`); ids.add(e.id);
      const s = src[e.id];
      assert.ok(s, `${at}：plan の sources に無い id`);
      assert.equal(s.kind, e.get === 'esri' ? 'satellite' : 'photo', `${at}：出典の種類と取り方が合わない`);
      if (e.get !== 'esri') {
        if (chk[e.id]?.size) assert.deepEqual(e.size, chk[e.id].size, `${at}：表の size が plan の checks の size と違う`);
        const date = (s.url ?? '').match(/(20\d{6})/)?.[1];
        if (e.get === 'mod_pdf') {
          const m = (s.url ?? '').match(/mod\.go\.jp\/js\/pdf\/(.+)\.pdf$/);
          if (m) assert.equal(e.pdf, m[1], `${at}：pdf が plan の url と違う`);
          else if (date) assert.equal(e.pdf.split('/')[1].slice(1, 9), date, `${at}：pdf の日付が plan の写真（Commons の名前の日付）と違う`);
        } else {
          const m = (s.url ?? '').match(/commons\.wikimedia\.org\/wiki\/File:(.+)$/);
          assert.ok(m, `${at}：Commons の行なのに plan の url が Commons の File: でない`);
          assert.equal(e.file, decodeURIComponent(m[1]), `${at}：file が plan の url と違う`);
          assert.equal(e.width, e.size[0], `${at}：width は size の幅（元の大きさ以外は、確かな値が無ければ書かない）`);
        }
      } else {
        const v = s.name.match(/版 (\d+)/)?.[1];
        if (v) assert.equal(String(e.version), v, `${at}：版が plan の出典の名前と違う`);
        // 1 画素の m（緯度とズームで決まる）が plan の gsd_m と合う
        const gsd = (156543.03392804097 * Math.cos((e.lat * Math.PI) / 180)) / 2 ** (e.zoom ?? 19);
        if (s.gsd_m) assert.ok(Math.abs(gsd - s.gsd_m) < 0.002, `${at}：緯度・ズームから出した 1 画素 ${gsd.toFixed(3)} m が plan の gsd_m ${s.gsd_m} と違う`);
      }
    }
  }
});

test('資料の表：分かっている値（仕様）', () => {
  const by = (c) => Object.fromEntries(table[c].map((e) => [e.id, e]));
  const a = by('CN-cls-055');
  assert.deepEqual([a.P1.pdf, a.P1.image, a.P1.size], ['2022/p20220620_01', 'i-005', [1468, 790]]);
  assert.deepEqual([a.P2.image, a.P2.size], ['i-007', [1024, 548]]);
  assert.deepEqual([a.P3.pdf, a.P3.image, a.P3.size], ['2025/p20251212_08', 'i-005', [1386, 363]]);
  assert.deepEqual([a.P4.pdf, a.P4.image, a.P4.size], ['2026/p20260622_03', 'i-005', [1891, 534]]);
  assert.deepEqual([a.S1.lat, a.S1.lon, a.S1.version, a.S1.stern], [31.3402, 121.7438, 20512, undefined]); // 艦尾・艦首の画素は未記録
  const b = by('CN-cls-052D');
  assert.deepEqual([b.P1.file, b.P1.width, b.P1.size], ['PLANS_Xiamen_(DDG-154)_20180420.jpg', 1920, [1920, 617]]);
  assert.deepEqual([b.P2.file, b.P2.size], ['PLANS_Guiyang_(DDG-119)_20200428.jpg', [1920, 608]]);
  assert.deepEqual([b.P3.pdf, b.P3.image, b.P3.size], ['2021/p20211021_03', 'i-646', [1204, 451]]);
  assert.deepEqual([b.P4.pdf, b.P4.image, b.P4.size], ['2021/p20210427_01', 'i-007', [1493, 487]]);
  assert.deepEqual([b.S1.lat, b.S1.lon, b.S1.version, b.S1.stern, b.S1.bow], [31.34645, 121.7454, 20512, [886, 356], [433, 785]]);
  assert.deepEqual([b.S2.lat, b.S2.lon, b.S2.version, b.S2.zoom, b.S2.stern, b.S2.bow], [18.23075, 109.67779, 48925, 19, [693.8, 996], [801.6, 465]]);
  const c = by('CN-cls-054A');
  assert.deepEqual([c.P1.pdf, c.P1.image, c.P1.size], ['2026/p20260727_02', 'i-004', [1024, 288]]);
  assert.deepEqual([c.P2.pdf, c.P2.image, c.P2.size], ['2021/p20210427_01', 'i-008', [1488, 424]]);
  assert.deepEqual([c.P3.file, c.P3.width, c.P3.size], ['538_Yantai_.jpg', 1920, [1920, 1080]]);
});

// 試験のファイルは discover で読む（python 3.12 以前は、パスで渡すと test.<名前> として読み、標準ライブラリの test パッケージと当たって読めない）
function py(args) {
  return spawnSync('python3', args, { cwd: ROOT, encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
}
const hasPython = py(['--version']).status === 0;
const hasCv2 = hasPython && py(['-c', 'import cv2, numpy, scipy']).status === 0;

test('取得・表の形の試験（python3、標準ライブラリだけ。ネットワーク・pdfimages は使わない）', { skip: !hasPython && 'python3 が無い' }, () => {
  const r = py(['-m', 'unittest', 'discover', '-s', 'test', '-p', 'holo_sources_test.py']);
  assert.equal(r.status, 0, r.stderr);
});

test('道具の試験：fetch（--prepare を含む）の流れ・--span・--per-block の絵の大きさ・部品のはみ出し・ブロックごとの重なり・表の書き出し・引数の誤り（python3・cv2・numpy・scipy が要る）', { skip: !hasCv2 && 'cv2・numpy・scipy が無い' }, () => {
  const r = py(['-m', 'unittest', 'discover', '-s', 'test', '-p', 'holo_fit_test.py']);
  assert.equal(r.status, 0, r.stderr);
});

test('警告・一覧の試験：屋根と部品の根元・側面図の名残り・注に残った直す前の記述（python3、標準ライブラリだけ）', { skip: !hasPython && 'python3 が無い' }, () => {
  const r = py(['-m', 'unittest', 'discover', '-s', 'test', '-p', 'holo_checks_test.py']);
  assert.equal(r.status, 0, r.stderr);
});

test('holo_export.mjs：roof（高さを書いた部品の根元と真下の面）・auto（側面図の柱の幅）の値（052DL 型）', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'holo-export-')), 'e.json');
  const run = spawnSync('node', ['profiles/tools/holo_export.mjs', 'CN-cls-052DL', 'new', out], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const d = JSON.parse(readFileSync(out, 'utf8'));
  const fit = readJson('profiles/fit/CN-cls-052DL.json');
  const isPanel = (id) => { const sh = readJson(`profiles/parts/${id}.json`).shapes; return sh.some((s) => s.kind === 'panel') && sh.every((s) => s.kind === 'panel' || s.kind === 'wire'); };
  const per = (m) => (m.grid ? m.grid.n[0] * m.grid.n[1] : 1 + (m.mirror && m.at[2] !== 0 ? 1 : 0));
  // 高さを書いた配置（null でない）のうち、壁に貼る板でない物の数だけ入る（等号。板を入れる・高さ null を入れる壊し方を止める）
  const want = fit.mounts.filter((m) => (m.grid ? m.y != null : m.at[1] !== null) && !isPanel(m.part)).reduce((a, m) => a + per(m), 0);
  const panels = fit.mounts.filter((m) => (m.grid ? m.y != null : m.at[1] !== null) && isPanel(m.part)).length;
  assert.ok(panels > 0, '052DL には壁に貼る板があり、板を除く確かめになる');
  assert.equal(d.roof_error, null);
  assert.equal(d.roof.length, want);
  for (const r of d.roof) {
    const m = fit.mounts[r.mount];
    assert.equal(r.base, m.at[1], `${r.id}：根元は配置の高さ（base と surface を取り違えない）`);
    assert.ok(!isPanel(r.id) && typeof r.surface === 'number');
  }
  const by = (id) => d.roof.find((r) => r.id === id);
  // 面は船体・平面のブロック・張り出す板だけ。部品の上端（13.7）や側面図の柱の上は面に数えない
  assert.equal(by('gen-052dl-aft-array').surface, 10.2);
  assert.equal(by('gen-052dl-aft-array').on_part.top, 13.7, '真下の部品（マスト）の上端が on_part に出る');
  assert.equal(by('gen-052d-vls-fwd').surface, 6.19);
  assert.equal(by('gen-052d-vls-fwd').on_part, null);
  assert.ok(d.auto.length > 0 && d.auto.every((a) => a.width > 0 && a.rb > a.ra && a.y1 > a.y0), '柱の幅が全部の柱に付く');
});
