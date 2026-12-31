// 話と作戦の突き合わせ：30 作戦に台本と中身があり、戦いの中で呼ぶ台詞が台本にあって、台本の台詞が余っていない
import {test} from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync, readdirSync, existsSync} from 'node:fs'; import vm from 'node:vm';
const R = new URL('../src/', import.meta.url), read = f => readFileSync(new URL(f, R), 'utf8'), T = {};
const who = new Proxy({me: () => ({})}, {get: (t, k) => k in t ? t[k] : String(k)});
for (let i = 1; i <= 5; i++) vm.runInNewContext(read(`st${i}.js`), {Story: {write: f => Object.assign(T, f(who))}});
const mi = n => `mi${String(n).padStart(2, '0')}.js`, all = Array.from({length: 30}, (_, i) => i + 1);

test('30 作戦の台本と中身がそろっている', () => {
  for (const n of all) { assert.ok(T[n], `作戦 ${n} の台本が無い`); assert.ok(existsSync(new URL(mi(n), R)), `作戦 ${n} の中身が無い`); for (const k of ['n', 'no', 'date', 'at', 'way', 'ob', 'sit', 'brf', 'news', 'after', 'say']) assert.ok(T[n][k], `作戦 ${n} の台本に ${k} が無い`); }
});
test('作戦が呼ぶ台詞は、台本にある', () => {
  for (const n of all) { const say = T[n].say, miss = [...read(mi(n)).matchAll(/\bt\.(?:run|talk|say|at)\(\s*(?:[\d.]+\s*,\s*)?['"`]([a-zA-Z]\w*)/g)].map(m => m[1]).filter(k => !(k in say)); assert.deepEqual(miss, [], `作戦 ${n}`); }
});
test('台本の台詞は、どれも使われている', () => {
  for (const n of all) { const used = new Set([...read(mi(n)).matchAll(/['"`]([a-zA-Z]\w*)(?:\.(?:\d+|\$\{[^}]*\})?)?['"`]/g)].map(m => m[1])); assert.deepEqual(Object.keys(T[n].say).filter(k => !used.has(k)), [], `作戦 ${n}`); }
});
test('台詞の話し手と長さ', () => {
  for (const n of all) for (const [k, v] of Object.entries(T[n].say)) for (const l of Array.isArray(v[0]?.[0]) ? v : [v]) for (const [w, t] of l) { assert.ok(w && t, `作戦 ${n} の ${k}`); assert.ok(t.length <= 90, `作戦 ${n} の ${k}：長すぎる（${t.length} 字）`); assert.ok(!/釦|超兵器|連合/.test(t), `作戦 ${n} の ${k}`); }
});

// 艦内の号令と報告は日本語で、艦艇と航空機の間の無線だけが符号（所有者、2027-01-01「戦闘時の号令とかのリアリティが足りない」）
const lines = f => { for (const n of all) for (const [k, v] of Object.entries(T[n].say)) for (const l of Array.isArray(v[0]?.[0]) ? v : [v]) for (const [w, t] of l) f(n, k, w, t); };
test('艦内の人は、無線の符号を使わない', () => {
  const IN = /^([BXLCIGKMDEQ]|射管員|射撃員|水雷員|電測員|衛生員|操縦室)$/, CODE = /バンディット|ボギー|スカンク|ホスタイル|ヴァンパイア|リーカー|バーズ|スプラッシュ|ピクチャー|ウェポンズ|グランドスラム|ブルドッグ/;
  lines((n, k, w, t) => { if (IN.test(w) && !t.includes('「いしづち」')) assert.ok(!CODE.test(t), `作戦 ${n} の ${k}：${t}`); });
});
test('どの作戦にも、戦闘に備える号令がある。戦死した艦長と砲雷長は、作戦 5 から後で話さない', () => {
  const has = new Set(); lines((n, k, w, t) => { if (w === 'B' && /戦闘配置につけ|戦闘用意|射撃用意|敷設用意|電波警戒管制とする|非常閉鎖/.test(t)) has.add(n); assert.ok(n < 5 || w !== 'X' && w !== 'L', `作戦 ${n} の ${k}：戦死した人が話している`); });
  assert.deepEqual(all.filter(n => !has.has(n)), []);
});
// 同じ名前だと共通の方が使われて、作戦の映像が出ない（作戦 6 の終わりが止まった。2027-01-01）
test('作戦の映像の名前は、共通の映像と重ならない', () => {
  const keys = (t, i) => { const r = []; for (let d = 1, k = i, s = 1; d && k < t.length; k++) { const c = t[k]; if (d === 1 && s) { const m = /^\s*(?:\/\/.*\n\s*)*(\w+)\s*[(:]/.exec(t.slice(k)); if (m) r.push(m[1]); s = 0; } if ('{(['.includes(c)) d++; else if ('})]'.includes(c)) d--; else if (c === ',' && d === 1) s = 1; } return r; };
  const B = read('battle.js'), com = keys(B, B.indexOf('const CINE = {') + 14); assert.ok(com.includes('cut') && com.includes('in'), com.join());
  for (const f of readdirSync(R).filter(f => /^(mi|bs_|csg).*\.js$/.test(f))) { const t = read(f); for (const m of t.matchAll(/\bCINE\s*[:=]\s*\{/g)) assert.deepEqual(keys(t, m.index + m[0].length).filter(k => com.includes(k)), [], f); }
});

test('日付は作戦の順に進み、ニュースと台詞の日数がそろっている', () => {
  const day = n => { const [, a, b] = T[n].date.match(/(\d+) 月 (\d+) 日/).map(Number); return a === 10 ? b - 13 : a === 11 ? b + 18 : a === 12 ? b + 48 : b + 79; }, min = n => { const [, h, m] = T[n].date.match(/　(\d\d)(\d\d)$/).map(Number); return day(n) * 1440 + h * 60 + m; };
  for (const n of all.slice(1)) assert.ok(min(n) > min(n - 1), `作戦 ${n} の日付が、前の作戦より前`);
  assert.equal(day(18), 30, '援軍の着く日'); assert.equal(day(30), 80);
  assert.ok(T[25].after.some(t => t.includes(`${day(25)} 日間`)), '灯台の日数が、開戦からの日数と違う');
});
// 海図の線が陸を横切ると、船が山を越えて見える。船の道筋だけを見る（航空機と陸の部隊の線は見ない）
test('艦のいる場所と道筋は、海の上にある', () => {
  const j = JSON.parse(read('m/ea.json')), P = j.c.map(c => { let [x, y] = c; const r = [[x / j.q, y / j.q]]; for (let i = 2; i < c.length; i += 2) r.push([(x += c[i]) / j.q, (y += c[i + 1]) / j.q]); return r; });
  const land = (x, y) => P.some(r => { let k = false; for (let i = 0, n = r.length - 1; i < r.length; n = i++) { const [a, b] = r[i], [c, d] = r[n]; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) k = !k; } return k; });
  assert.ok(land(127.72, 26.2) && !land(127.4, 26.5), '海岸線の読み方が違う');
  for (const n of all) { const {at, way} = T[n]; assert.ok(!land(...at), `作戦 ${n} の場所が陸の上`); let L = 0; for (let i = 0; i + 1 < way.length; i++) { const [a, b] = way[i], [c, d] = way[i + 1], m = Math.hypot((c - a) * .88, d - b) * 60, k = Math.ceil(m * 2) || 1; for (let t = 0; t < k; t++) if (land(a + (c - a) * t / k, b + (d - b) * t / k)) L += m / k; } assert.ok(L < 1, `作戦 ${n} の道筋が、陸を ${L.toFixed(1)} 海里通る`); }
});

// 所有者の決まり（2026-12-31）：作戦説明は、項目名と事実の文だけで書く。読点で切って言い切る見出し（「○○して、○○」など）を付けない
test('文章の決まり：作戦説明に言い切りの見出しが無く、前の名前が残っていない', () => {
  const K = ['敵情', '状況', '艦内の態勢', '任務', '方針', '留意事項', '敵兵器', '友軍', '使用武器', '参考情報', '連絡事項'];
  for (const n of all) { const s = T[n]; assert.ok(!/[、。]/.test(s.n), `作戦 ${n} の題`); for (const b of s.brf) { assert.ok(!('h' in b), `作戦 ${n} の作戦説明に見出し h がある`); assert.ok(K.includes(b.k), `作戦 ${n} の作戦説明の項目名「${b.k}」`); assert.ok(b.t.endsWith('。'), `作戦 ${n} の ${b.k}`); } for (const [k] of s.ob) assert.ok(['任務', '失敗条件', '友軍'].includes(k), `作戦 ${n} の ${k}`); }
  const old = /ポラリス|シリウス|アルタイル|リゲル|カペラ|アルゴス|ポセイドン|ハウンド|ガネット|ファルコン|ケストレル|ペリカン 7|カリュブディス|ケートス|ヒュドラ|ユミル|スレイプニル|ベヘモット|バベル|ザラタン|エコー/;
  for (const f of readdirSync(R).filter(f => /\.js$|^index\.html$/.test(f) && f !== 'three.min.js')) { const m = read(f).match(old); assert.ok(!m, `${f} に前の名前「${m}」がある`); }
});

test('作戦に出る連邦の艦は、先に読む形の表（foe.js の USE）にある', () => {
  const foe = read('foe.js'), pick = k => vm.runInNewContext(`(${foe.match(new RegExp(`const ${k} = (\\{.*?\\}|\\{[\\s\\S]*?\\n  \\});`))[1]})`), USE = pick('USE'), ids = Object.keys(pick('FIT')); assert.ok(ids.length > 8);
  for (const n of all) { const t = read(mi(n)).replace(/^\s*\/\/.*$/gm, ''), u = (USE[n] || '').split(' '); assert.deepEqual(ids.filter(id => new RegExp(`['"\`]${id}['"\`]`).test(t) && !u.includes(id)), [], `作戦 ${n}`); }
});

// 無線の片仮名の語は、用語の表（brev.js）か、下の一覧のどちらかにある。新しい語を使ったら、略語なら表に、物の名前なら一覧に足す
test('無線に出る片仮名の略語は、用語の表にある', () => {
  const Brev = vm.runInNewContext(read('brev.js') + ';Brev'), W = Brev.list(1).flatMap(g => g[1]), used = new Set();
  const KNOWN = /レーダー|フェリー|ヘリコプター|ヘリ|マイル|ノット|ソーナー|フリゲート|エンジン|ミサイル|ドック|デコイ|ノズル|フレア|チャフ|タワー|スクリュー|カタパルト|ガス|タンク|ドーム|システム|ワイヤー|ジャンプ|ガスタービン|コンクリート|シーカー|アクティブ|クロス・ベアリング|ターゲット・キル|スタンバイ|エアボーン|コンタクト|ブロー|カバー|ディッピング|オート|ウェポン|ストライク|フライト|ボタン|スティック|ボムズ/g;
  const NAME = /アスロック|スタンダード|トマホーク|ハープーン|シースパロー|モスキート|オート・メラーラ|シチーリ|ヴルカーン|カルデラ|カテドラル|スレッジ|カスケード|ケルマ|モンスーン|マレット|スティープル|クレバス|クレイドル|クレリン|シェード|ファルク|ヴィンター|トカラ|カツオ|マーモット|ラグーン|クロンダ|メインセイル/g;
  const cast = new Set(read('cast.js').match(/[ァ-ヶー]{2,}/g)), miss = {};
  for (const n of all) for (const [k, v] of Object.entries(T[n].say)) for (const l of Array.isArray(v[0]?.[0]) ? v : [v]) for (const [, t0] of l) {
    let t = t0; for (const [k] of Brev.find(t)) used.add(k); for (const q of W) t = t.replace(new RegExp(q[4] || q[1], 'g'), '＿'); for (const x of t.replace(KNOWN, '＿').replace(NAME, '＿').match(/[ァ-ヶー]{2,}/g) || []) if (!cast.has(x)) (miss[x] ??= []).push(`作戦 ${n} の ${k}`);
  }
  assert.deepEqual(miss, {});
  // 使わなくなった語が、表に残っていない
  for (const f of readdirSync(R).filter(f => /\.js$/.test(f) && !/^(brev|three\.min|ui)\./.test(f))) for (const [k] of Brev.find(read(f))) used.add(k);
  assert.equal(W.filter(q => !used.has(q[0])).map(q => q[1]).join('、'), '');
});
