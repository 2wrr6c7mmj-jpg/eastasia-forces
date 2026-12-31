// 本物のブラウザ（Chrome）で遊び始めて、戦闘の画面が最後まで動くかを見る。
//   node game/test/play.mjs [--dist 組み立て済みの置き場 | --url 公開中のアドレス] [場面の名前の一部]
// 場面ごとに、保存の無いまっさらなページを開く。前の場面で作られた部品が残っていると、
// 「無い部品を読みに行って止まる」誤りを見逃す（2026-12-30、#465）。
import {spawn} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, rmSync, statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {extname, join, normalize} from 'node:path';

const arg = process.argv.slice(2);
const opt = k => { const i = arg.indexOf(k); return i < 0 ? '' : arg.splice(i, 2)[1]; };
const given = opt('--dist'), live = opt('--url'), only = arg[0] || '';
const wait = ms => new Promise(r => setTimeout(r, ms));
const work = mkdtempSync(join(tmpdir(), 'play-')), dist = given || join(work, 'dist');
if (!given && !live) (await import('../build.mjs')).build(dist);

// ───── 公開と同じ見出し（CSP など）を付けて配る
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8'};
const heads = () => Object.fromEntries(readFileSync(join(dist, '_headers'), 'utf8').split('\n\n')[0].split('\n').slice(1).filter(Boolean).map(l => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const head = live ? {} : heads();
let cut = 0; // 1 にすると、電波が切れたのと同じになる
const over = new Map(); // 住所 → 代わりに返す中身。null なら、そこだけ電波が切れる。404 なら、まだ無い
const server = createServer((q, s) => {
  const name = q.url.split('?')[0].replace(/^\/$/, '/index.html');
  if (cut || over.get(name) === null) return q.socket.destroy();
  if (over.get(name) === 404) return s.writeHead(404, {'Cache-Control': 'no-store'}).end();
  if (over.has(name)) return s.writeHead(200, {...head, 'Content-Type': MIME[extname(name)] || 'application/octet-stream'}).end(over.get(name));
  const f = join(dist, normalize(decodeURIComponent(q.url.split('?')[0])));
  const p = existsSync(f) && statSync(f).isDirectory() ? join(f, 'index.html') : f;
  if (!existsSync(p)) return s.writeHead(404).end();
  s.writeHead(200, {...head, 'Content-Type': MIME[extname(p)] || 'application/octet-stream'}).end(readFileSync(p));
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const HOME = live || `http://127.0.0.1:${server.address().port}/`;

// ───── Chrome を起こして、開発者用の口（CDP）で動かす
const bin = [process.env.CHROME_BIN, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => p && existsSync(p));
if (!bin) throw new Error('Chrome が見つからない（CHROME_BIN に場所を渡す）');
const chrome = spawn(bin, ['--headless=new', '--no-sandbox', '--no-first-run', '--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--remote-debugging-port=0', `--user-data-dir=${join(work, 'prof')}`, 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
const wsUrl = await new Promise((ok, ng) => {
  let t = '';
  chrome.stderr.on('data', d => { t += d; const m = t.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]); });
  chrome.once('exit', c => ng(new Error(`Chrome が起動しない（${c}）${t.slice(-400)}`)));
  setTimeout(() => ng(new Error('Chrome が 60 秒で起動しない')), 6e4).unref();
});
const ws = new WebSocket(wsUrl), calls = new Map(), hear = new Set();
let seq = 0, dead = '';
await new Promise((ok, ng) => { ws.onopen = ok; ws.onerror = () => ng(new Error('Chrome につながらない')); });
ws.onclose = () => { dead = 'Chrome が落ちた'; for (const c of calls.values()) c.ng(new Error(dead)); calls.clear(); };
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (!m.id) { for (const f of hear) f(m); return; }
  const c = calls.get(m.id); if (!c) return;
  calls.delete(m.id); clearTimeout(c.t); if (m.error) c.ng(new Error(m.error.message)); else c.ok(m.result);
};
const send = (method, params = {}, sessionId) => new Promise((ok, ng) => {
  if (dead) return ng(new Error(dead)); const id = ++seq;
  const t = setTimeout(() => { calls.delete(id); ng(new Error(`90 秒たっても返事が無い（${method}）。ページが落ちたか、処理が終わらない`)); }, 9e4);
  calls.set(id, {ok, ng, t}); ws.send(JSON.stringify({id, method, params, sessionId}));
});

const pages = new Set(); // 開いているページ。失敗した場面の分も、場面の終わりに閉じる
// ───── ページ 1 枚。誤り（例外、console.error、読めないファイル、CSP で止められた物）を集める
async function open(w, h, save, touch = 0, keep = 0) {
  const {browserContextId} = await send('Target.createBrowserContext');
  const {targetId} = await send('Target.createTarget', {url: 'about:blank', browserContextId});
  const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
  const cmd = (m, p) => send(m, p, sessionId), bad = [], top = t => String(t).split('\n').slice(0, 3).join(' ');
  const on = m => {
    if (m.sessionId !== sessionId) return; const q = m.params;
    if (m.method === 'Runtime.exceptionThrown') bad.push(top(q.exceptionDetails.exception?.description || q.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && q.type === 'error') bad.push('console.error ' + top(q.args.map(a => a.description || a.value).join(' ')));
    if (m.method === 'Log.entryAdded' && q.entry.level === 'error' && !q.entry.text.includes('navigator.vibrate')) bad.push(`${q.entry.text} ${q.entry.url || ''}`);
  };
  const close = async () => { pages.delete(close); hear.delete(on); await send('Target.disposeBrowserContext', {browserContextId}); };
  pages.add(close); hear.add(on);
  for (const d of ['Runtime', 'Page', 'Log', 'Network']) await cmd(d + '.enable');
  // 端末に残す仕組み（sw.js）は、それを見る場面（keep）だけで動かす。動いていると、hold で通信を止められない
  if (!keep) await cmd('Network.setBypassServiceWorker', {bypass: true});
  await cmd('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: true});
  await cmd('Emulation.setTouchEmulationEnabled', {enabled: true});
  const mem = save && JSON.stringify(JSON.stringify({v: 4, ok: [], bs: {}, sb: {}, ...save})), key = save?.v === 3 ? 'ashen.g' : 'ashen.g4'; // 前の版（3）は、保存の場所が違う
  await cmd('Page.addScriptToEvaluateOnNewDocument', {source: `window.__pano=512;${mem ? `if(!localStorage.getItem('${key}'))localStorage.setItem('${key}',${mem});` : ''}`});
  const ev = async x => {
    const r = await cmd('Runtime.evaluate', {expression: x, returnByValue: true, awaitPromise: true});
    if (r.exceptionDetails) throw new Error(`${x.slice(0, 80)} → ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  };
  const until = async (x, what, sec = 120) => {
    for (const t0 = Date.now(); ;) {
      // ページが開き直す最中の問い合わせは、答えが返らない。次の回で聞き直す
      if (await ev(`!!(${x})`).catch(e => { if (/navigated or closed|context was destroyed|Cannot find context/.test(e.message)) return 0; throw e; })) return;
      if (Date.now() - t0 > sec * 1e3) throw new Error(`${what}：${sec} 秒待っても来ない${bad.length ? '　' + bad[0] : ''}`);
      await wait(150);
    }
  };
  // 画面のボタンを、id か、窓の中の文字で押す。出るまで待つ
  const tap = async (q, text) => { const e = text ? `[...document.querySelectorAll('${q} button')].find(b=>b.offsetParent&&b.textContent.trim()==='${text}')` : `document.querySelector('${q}')`; await until(e, `押す物（${q} ${text || ''}）`, 60); await ev(`${e}.click()`); };
  await cmd('Page.navigate', {url: HOME});
  await until('typeof UI!=="undefined"&&UI.ready', '表題');
  await ev('(()=>{window.__r=0;const f=W.render;W.render=(...a)=>{window.__r++;return f(...a)}})()'); // 絵を描いた回数
  if (touch) { await cmd('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: w / 2, y: 120}]}); await cmd('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); } // 画面に触れて、音も始める
  // 名前に part を含むファイルを、返す関数を呼ぶまで届けない（通信が止まった時の場面）
  const hold = async part => {
    const q = [], f = m => { if (m.sessionId === sessionId && m.method === 'Fetch.requestPaused') q.push(m.params.requestId); }; hear.add(f); await cmd('Fetch.enable', {patterns: [{urlPattern: `*${part}*`}]});
    return async () => { for (const requestId of q) await cmd('Fetch.continueRequest', {requestId}); hear.delete(f); await cmd('Fetch.disable'); return q.length; };
  };
  const go = url => cmd('Page.navigate', {url});
  return {ev, until, tap, hold, go, bad, close};
}

// 演出を飛ばし、甲板にいる機は発艦させて、操作できる所まで進める
const SKIP = `(()=>{const $=id=>document.getElementById(id);
  for(let i=0;i<4000&&Battle.B&&Battle.B.cine;i++){if(Battle.B.cine.talk)$('sk2').click();else Battle.skip();Battle.step(.05);UI.hud(.05)}
  for(let i=0;i<400&&$('hud').classList.contains('gnd');i++){const a=Flight.me;if(a&&a.st==='deck'&&a.t0>.6)CSG.ctx();Battle.step(.05);UI.hud(.05)}})()`;
// 描いた直後の絵を小さく写して、明るさの幅を見る（真っ黒や 1 色は 2 以下、30 作戦はどれも 70 以上）
const INK = `(()=>{UI.tick(.03);const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d');x.drawImage(document.getElementById('gl'),0,0,32,32);
  const d=x.getImageData(0,0,32,32).data;let a=255,b=0;for(let i=0;i<d.length;i+=4){const v=(d[i]+d[i+1]+d[i+2])/3;a=Math.min(a,v);b=Math.max(b,v)}return Math.round(b-a)})()`;
// 右手のボタンが画面の中にあって、押す所に別の物がかぶっていないか。絵の縦横が画面と合っているか
const LOOK = ids => `(()=>{const out=[];for(const id of ${JSON.stringify(ids)}){const b=document.getElementById(id);if(!b){out.push(id+' が無い');continue}
  const r=b.getBoundingClientRect();if(r.width<34||r.height<34||r.left<-3||r.top<0||r.right>innerWidth+3||r.bottom>innerHeight+3){out.push(id+' が画面に出ていない '+[r.left,r.top,r.width,r.height].map(Math.round));continue}
  const t=b.querySelector('.tx').getBoundingClientRect(),e=document.elementFromPoint((t.left+t.right)/2,(t.top+t.bottom)/2);if(!e||e.closest('.fb')!==b)out.push(id+' の上に '+(e?e.id||e.className||e.tagName:'何も無い'))}
  const c=document.getElementById('gl'),k=c.width/c.height/(View.w/View.h);if(Math.abs(k-1)>.02)out.push('絵の縦横が画面と合わない '+k.toFixed(2));return out})()`;

// 戦闘の画面を見る。real：ゲーム自身のループを回したまま見る。ok：わざと起こした誤りの文
async function battle(p, ids, what, {real = 0, ok = ''} = {}) {
  const wrong = () => p.bad.find(t => !ok || !t.includes(ok)) || '', ng = t => new Error(`${what}：${t}${wrong() ? '　' + wrong() : ''}`);
  await p.until("UI.mode==='hud'&&Battle.B", `${what}：戦闘の画面`); await p.ev(SKIP);
  if (real) { const a = await p.ev('__r'); await p.until(`__r>=${a + 3}`, `${what}：ゲームのループで絵が 3 コマ進む`, 60); } // 1 コマに 1 秒かかる機械もある
  else { await p.ev('UI.stopLoop()'); // 12 コマは描く手前まで進めて数え、本当に描くのは下の INK の 1 回だけ（描画の遅い機械では 1 コマに 1 秒かかる）
    const n = await p.ev('(()=>{const f=W.render;let n=0;W.render=()=>{n++};try{for(let i=0;i<12;i++)UI.tick(.05)}finally{W.render=f}return n})()'); if (n < 12) throw ng(`絵が進まない（12 コマのうち ${n} コマ）`); }
  const ink = await p.ev(INK); if (ink < 20) throw ng(`絵が真っ黒か 1 色（明るさの幅 ${ink}）`);
  const miss = await p.ev(LOOK(ids)); if (miss.length) throw ng(miss.join('、'));
  if (wrong()) throw ng('誤りが出た');
}
// ボタンを押したまま n コマ進める
const press = (p, id, n) => p.ev(`(()=>{const b=document.getElementById('${id}'),f=t=>b.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:7}));f('pointerdown');for(let i=0;i<${n};i++)Battle.step(.05);f('pointerup')})()`);
const SHIP = ['fG', 'fM', 'fN', 'fD'], CV = ['fG', 'fM', 'fN', 'fD', 'fJ'], GROUP = ['zA', 'zC', 'zV', 'zD'], JET = ['yG', 'yM', 'yA', 'yF'];

const PLAY = {
  '初めて来た人が作戦 1 を始める': async () => {
    const p = await open(390, 675, null, 1); await p.tap('#bCamp'); await p.until("UI.mode==='chart'&&document.querySelector('#ord .act .plate.pri')", '作戦を選ぶ画面');
    await p.tap('#ord .act .plate.pri'); await p.until("document.querySelector('#bf .sk')", '作戦説明'); await p.tap('#bf .sk'); await p.until("document.querySelector('#bf .go .red')", '作戦説明の終わり'); await p.tap('#bf .go .red');
    await battle(p, SHIP, '作戦 1', {real: 1});
    // 艦橋の会話と被弾の場面を抜け、敵が出て誘導弾が届く所まで進めてから、右手のボタンを順に押す
    if (!await p.ev('(()=>{for(let i=0;i<1600&&!(Battle.B.lock&&Battle.B.mok);i++){Battle.step(.05);UI.hud(.05)}return Battle.B.lock&&Battle.B.mok?1:0})()')) throw new Error('敵が射程に入らない');
    for (const [id, name, x, n] of [['fG', '主砲', 'Battle.B.shot', 60], ['fM', '誘導弾', 'Battle.P.ml', 40], ['fD', '囮', 'Battle.P.chn', 6]]) { const a = await p.ev(x); await press(p, id, n); if (await p.ev(x) === a) throw new Error(`${name}のボタンを押しても働かない`); }
    const was = await p.ev("(()=>{window.__l=Battle.B.lock;return Battle.B.tg.length})()"); await p.tap('#fN'); if (was > 1 && await p.ev('Battle.B.lock===__l')) throw new Error('目標のボタンを押しても切り替わらない');
    return p;
  },
  '画面を順に開く': async () => {
    const p = await open(390, 675, {tut: 1, ok: [1, 2]}, 1), shut = () => p.until("document.getElementById('dlg').hidden", '窓を閉じる', 60), dlg = () => p.until("!document.getElementById('dlg').hidden", '窓', 60);
    for (const [id, end] of [['#bCast', '戻る'], ['#bInfo', '戻る'], ['#bSnd', '閉じる']]) { await p.tap(id); await dlg(); await p.tap('#dbox', end); await shut(); }
    await p.tap('#bInfo'); await dlg(); await p.tap('#dbox', '用語と戦い方の出典'); await p.until("document.querySelector('#dbox .dh')", '用語の一覧'); await p.tap('#dbox', '戻る'); await p.until("!document.querySelector('#dbox .dh')", '出典の窓'); await p.tap('#dbox', '戻る'); await shut();
    await p.tap('#bShip'); await p.until('UI.shipReady()', '艦を選ぶ画面'); await p.tap('#dk .dl button:nth-child(4)'); await p.until('UI.shipReady()', '艦の入れ替え'); await p.tap('#dk .plate'); await p.until("UI.mode==='chart'", '作戦を選ぶ画面'); if (await p.ev('S.id') !== 'JP-cls-akizuki') throw new Error('選んだ艦にならない');
    await p.ev('UI.sortie(1,1),0'); await battle(p, SHIP, '作戦 1', {real: 1});
    await p.tap('#bPause'); await dlg(); await p.tap('#dbox', '操作'); await p.tap('#dbox', '戻る'); await shut(); await p.tap('#bPause'); await dlg(); await p.tap('#dbox', '再開'); await shut();
    await p.ev("(()=>{Battle.K.fail('試し');for(let i=0;i<400&&document.getElementById('rep').hidden;i++){Battle.step(.05);if(Battle.B)UI.hud(.05)}})()"); await p.until("!document.getElementById('rep').hidden", '負けた結果の画面', 60);
    await p.tap('#rep', '作戦を選ぶ'); await p.until("UI.mode==='chart'", '作戦を選ぶ画面'); await p.tap('#chp .tx'); await p.until("UI.mode==='title'", '表題');
    await p.tap('#bYard'); await p.until("document.querySelector('#yard .yl button')", '設計室'); await p.tap('#yard .yh .yt'); await p.until("UI.mode==='title'", '表題'); return p;
  },
  '作戦を終えて、次の作戦に出る': async () => {
    // 遊ぶ人と同じに、端末に残す仕組みを動かしたまま回す
    const p = await open(390, 675, {tut: 1}, 0, 1); await p.ev('UI.sortie(1,1),0'); await battle(p, SHIP, '作戦 1'); await p.ev('Battle.K.win(4),0');
    await p.ev("(()=>{const $=id=>document.getElementById(id);for(let i=0;i<900&&$('rep').hidden;i++){if(!$('sk2').hidden)$('sk2').click();Battle.step(.05);if(Battle.B)UI.hud(.05);if(i%20===0)UI.tick(.05)}})()"); await p.until("!document.getElementById('rep').hidden", '結果の画面', 60);
    await p.tap('#rep', '次の作戦'); await p.until("UI.mode==='chart'", '作戦を選ぶ画面'); if (await p.ev('UI.mid') !== 2) throw new Error('次の作戦が選ばれていない');
    await p.ev('UI.sortie(1,2),0'); await p.until('Battle.B&&Battle.B.id===2', '作戦 2'); await battle(p, SHIP, '作戦 2'); return p;
  },
  '前の版の進み具合を引き継ぎ、前の版に消されない': async () => {
    // 前の版で 12 作戦を終え、電磁砲と 28 cm 砲塔の艦を造った人。図面の番号が入れ替わっても、使えたままにする。設計は、前の版（2026-12-31 に公開していた物）が保存した形のまま
    const yd = {"n":"電磁砲","h":"JP-cls-maya","e":"gt","ep":1,"a":0,"p":[["maya-b",20.5,0,0,0],["rail",58.5,0,0,0],["maya-f",-4,0,0,0],["maya-h",-34,0,0,0],["vls64",47,0,0,0],["phal",34.5,0,0,0],["t90",2,8,1,1],["sram",-44,0,0,0],["tt",-9.5,8,0,1],["dec",13.5,8.5,0,1],["vls32",-58,0,0,0],["g280",0,0,0,0]],"q":{"ok":true,"y":[[5.4,null,1.02,0,0],[7.89,null,1,"ffffffff10ffffffff",0],[5.39,null,0.98,0,0],[5.37,null,0.98,0,0],[7.33,null,1,0,0],[13,null,1,"fffffff00008ffffff",0],[9.14,9.14,1,0,0],[14.07,null,1,"cffffffffffffffff7",0],[12.29,11.54,1,0,0],[12.2,12.2,1,0,0],[5.36,null,1,0,0]],"ml":116,"hp":1436,"kn":30.4,"d":8320,"li":0.05,"arm":0,"td":0.01,"rad":3.6,"tp":6,"chn":2,"cw":2,"hel":1,"gn":1,"gp":1,"st":0,"tube":8,"cell":96,"in":{"r":[["mag",250,370,0],["mag",-390,-295,0],["eng",-280,-150,0],["gen",-145,-90,0],["eng",-85,50,0],["gen",55,105,0],["fuel",110,245,0],["fuel",-450,-395,0],["crew",-395,-295,1],["dc",-180,-120,1],["cic",50,105,1],["crew",105,370,1]],"h":[-450,-395,-295,-150,-90,50,105,245,370],"mg":[1,1,1,1,1,1,1,1,1,1,1],"bh":0.86,"fuel":600,"cr":1,"dc":1,"n":2,"own":0}}};
    const p = await open(390, 675, {v: 3, tut: 1, ok: Array.from({length: 12}, (_, i) => i + 1), bs: {1: [5000, 'A']}, yd: [yd]});
    await p.until("document.querySelector('#dbox').textContent.includes('全面改訂')", '作戦が新しくなった知らせ', 60); await p.tap('#dbox', '閉じる');
    if (!await p.ev('S.v===4&&!S.ok.length&&S.old.ok.length===12')) throw new Error('前の版の進み具合の移り方が違う');
    const no = await p.ev("(async()=>{const r=S.yd[0];await Yard.need0(Yard.needOf(r));return Yard.calc(Yard.solve(r)).errs.filter(t=>t.includes('未解放'))})()"); if (no.length) throw new Error('前の版で使えた部品が使えない：' + no[0]);
    // 新しい版で 1 つ終えた後に、残っていた前の版のタブが、古い中身を書く
    await p.ev("S.ok.push(1),save(),localStorage.setItem('ashen.g',JSON.stringify({v:3,ok:[],bs:{}})),window.__was=1"); await p.go(HOME); await p.until('typeof UI!=="undefined"&&!window.__was&&UI.ready', '開き直した表題');
    if (!await p.ev('S.ok.length===1&&S.old&&S.old.ok.length===12')) throw new Error('前の版のタブが書いた中身で、進み具合が消えた'); return p;
  },
  '機雷を敷く作戦を、どの艦でも始められる': async () => {
    // 主砲が船体と一体の艦、まだ立体を読んでいない艦、囮の発射機を積んでいない設計の艦。開いてすぐの出撃で、機雷が 8 個ある
    const ids = ['US-cls-DDG1000', 'JP-cls-asagiri', '']; let last;
    for (const id of ids) {
      if (last) await last.close(); const p = last = await open(390, 675, {tut: 1, all: 1, cvn: 1}), n = id || '設計の艦'; if (id) await p.ev(`S.id='${id}',0`);
      if (!id && !await p.ev("(async()=>{let r=Yard.blankRec(0);r.h='JP-cls-hayabusa';r=await Yard.auto(r);r.p=r.p.filter(q=>q[0]!=='dec');await Yard.need0(Yard.needOf(r));Yard.seal(r);Yard.slots()[0]=r;Yard.reg();save();S.id=Yard.id(0);return r.q.ok})()")) throw new Error('設計が出撃できる形にならない');
      await p.ev('UI.sortie(1,8),0'); await battle(p, SHIP, `作戦 8（${n}）`); const c = await p.ev('Battle.P.chn'); if (c !== 8) throw new Error(`${n}：機雷が ${c} 個しか無い`);
    }
    return last;
  },
  '設計室で造った艦で出る': async () => {
    const p = await open(390, 675, {tut: 1});
    if (!await p.ev("(async()=>{let r=Yard.blankRec(0);r.h='JP-cls-mogami';r=await Yard.auto(r);await Yard.need0(Yard.needOf(r));Yard.seal(r);Yard.slots()[0]=r;Yard.reg();save();return r.q.ok})()")) throw new Error('設計が出撃できる形にならない');
    await p.ev('S.id=Yard.id(0),UI.sortie(1,2),0'); await battle(p, SHIP, '設計室の艦');
    // まだ使えない部品の札に、書き損じ（undefined）が出ない
    const q = await open(390, 675, {tut: 1, yt: 2}); await q.tap('#bYard'); await q.until('Yard.R&&Yard.Q&&Yard.O', '設計室'); for (const t of ['船体', '艦内', '上部', '武装', '装甲', '塗装']) { await q.tap('#yard .yb', t); await wait(300); const m = (await q.ev("document.querySelector('#yard').textContent")).match(/.{0,12}(undefined|NaN).{0,12}/); if (m) throw new Error(`${t}の画面に「${m[0]}」と出る`); }
    if (q.bad.length) throw new Error(q.bad[0]); return p;
  },
  '設計室で、6 つの画面を使う': async () => {
    // 図の上を、指と同じ出来事で引く。座標は図の中の位置（px）
    const DRAG = `window.__drag=async(a,b,n=6)=>{const c=document.querySelector('#yard canvas'),r=c.getBoundingClientRect(),e=(t,[x,y])=>c.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:7,pointerType:'touch',isPrimary:true,clientX:r.left+x,clientY:r.top+y}));e('pointerdown',a);for(let i=1;i<=n;i++){e('pointermove',[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n]);await new Promise(r=>requestAnimationFrame(r))}e('pointerup',b);await new Promise(r=>setTimeout(r,260))},0`;
    // 1 本目の指で a から b へ引いている途中で、2 本目の指が触れる。引いた物は元に戻り、保存も元のままになる
    const PINCH = `window.__pinch=async(a,b)=>{const c=document.querySelector('#yard canvas'),r=c.getBoundingClientRect(),e=(t,i,[x,y])=>c.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:i,pointerType:'touch',isPrimary:i===7,clientX:r.left+x,clientY:r.top+y})),f=()=>new Promise(r=>requestAnimationFrame(r));e('pointerdown',7,a);for(let i=1;i<=6;i++){e('pointermove',7,[a[0]+(b[0]-a[0])*i/6,a[1]+(b[1]-a[1])*i/6]);await f()}const o=[a[0]-120,a[1]+50];e('pointerdown',8,o);await f();e('pointermove',8,[o[0]-20,o[1]+10]);await f();e('pointerup',7,b);e('pointerup',8,o);await new Promise(r=>setTimeout(r,260));UI.yd.save()},0`;
    const KEEP = `JSON.stringify([Yard.R,Yard.slots()[0],JSON.parse(localStorage.getItem('ashen.g4')).yd[0]].map(r=>JSON.stringify([r.h,r.p,r.i,r.ar])))`;
    // 棚の字が枠からはみ出したり、下の 3 つのボタンが隠れたりしていないか
    const FIT = `(()=>{const out=[],W0=innerWidth;for(const b of document.querySelectorAll('#yard .yb button,#yard .yf button,#yard .yl button,#yard .yl p,#yard .yl h3')){const r=b.getBoundingClientRect();if(!r.width||b.closest('.ykr,.ysb'))continue;if(r.right>W0+1||r.left<-1)out.push('画面の外「'+b.textContent.slice(0,14)+'」');const g=document.createRange();g.selectNodeContents(b);const t=g.getBoundingClientRect();if(t.width&&t.right>r.right+2)out.push('はみ出す「'+b.textContent.slice(0,14)+'」')}for(const b of document.querySelectorAll('#yard .yf button')){const r=b.getBoundingClientRect();if(r.bottom>innerHeight+1||r.height<34)out.push('下のボタンが見えない')}return out})()`;
    let last; for (const [w, h] of [[390, 675], [360, 640], [667, 375]]) {
      if (last) await last.close(); const p = last = await open(w, h, {tut: 1, all: 1}), fail = m => { throw new Error(`${w}×${h}：${m}`); }, tab = async n => { await p.tap('#yard .yb', n); await wait(350); const f = await p.ev(FIT); if (f.length) fail(`${n}の画面　${f.slice(0, 2).join('、')}`); if (p.bad.length) fail(`${n}の画面　${p.bad[0]}`); };
      await p.tap('#bYard'); await p.tap('#dlg', '始める'); await p.until('Yard.R&&Yard.Q&&Yard.O', '設計室'); await p.ev(DRAG); await p.ev(PINCH);
      // 2 本の指：船体のつまみ、艦内の部屋、装甲。その後に足した部品が、次に引いた時に消えない
      const pinch = async (n, at) => { await tab(n); await p.ev('UI.yd.save(),0'); const a = await p.ev(KEEP); await p.ev(at); const b = await p.ev(KEEP); if (a !== b) fail(`${n}で引いている途中に 2 本目の指が触れると、設計が元に戻らない`); };
      if (w === 390) { await pinch('船体', "(()=>{const q=Yard._.grips().find(q=>q.id==='L');return __pinch([q.x,q.y],[q.x-50,q.y])})()"); await pinch('装甲', '(()=>{const L=Yard.lay2();return __pinch([L.cx+40,L.ys-3],[L.cx-40,L.ys-3])})()'); await pinch('艦内', "(()=>{const i=Yard.O.in.I.r.findIndex(r=>r[0]==='eng'&&r[1]>-120),q=Yard._.inAt(i);return __pinch(q,[q[0]-60,q[1]])})()"); await tab('上部'); const c0 = await p.ev('Yard.R.p.length'); await p.tap('#yard .yl', 'マスト'); await wait(300); await tab('船体'); await p.ev("(()=>{const q=Yard._.grips().find(q=>q.id==='B')||Yard._.grips()[0];return __drag([q.x,q.y],[q.x+2,q.y+2])})()"); if (await p.ev('Yard.R.p.length') !== c0 + 1) fail('2 本の指の後に足した部品が、船体を引いた時に消える'); }
      // 船体：全長のつまみを内側へ引くと、短くなる
      await tab('船体'); const L0 = await p.ev('Yard.O.d.L'); await p.ev("(()=>{const q=Yard._.grips().find(q=>q.id==='L');return __drag([q.x,q.y],[q.x-40,q.y])})()"); const L1 = await p.ev('Yard.O.d.L'); if (!(L1 < L0 - 5)) fail(`全長のつまみを引いても変わらない（${L0} → ${L1}）`);
      // 艦内：部屋を引くと動き、発射筒と砲の装填が変わる
      await tab('艦内'); const i0 = await p.ev('JSON.stringify(Yard.O.in.I.r)'); await p.ev("(()=>{const i=Yard.O.in.I.r.findIndex(r=>r[0]==='eng'&&r[1]>-120),q=Yard._.inAt(i);return __drag(q,[q[0]-70,q[1]])})()"); if (await p.ev('JSON.stringify(Yard.O.in.I.r)') === i0) fail('部屋を引いても動かない'); await p.tap('#yard .yl', '弾薬庫'); await tab('艦内');
      // 上部：階を足す。武装：砲塔を作る
      await tab('上部'); const n0 = await p.ev('Yard.R.p.length'); await p.tap('#yard .yl', 'マスト'); await wait(300); if (await p.ev('Yard.R.p.length') !== n0 + 1) fail('マストを足せない'); await tab('武装');
      // 装甲：なぞった所だけ厚くなる
      await tab('装甲'); await p.ev("(()=>{const L=Yard.lay2();return __drag([L.cx-30,L.ys-3],[L.cx+40,L.ys-3])})()"); const s = await p.ev('Yard.R.ar&&Yard.R.ar.s'); if (!s || !/[1-6]/.test(s) || !/0/.test(s)) fail(`装甲を塗れない（${s}）`);
      // 塗装：実物の絵が出る（真っ黒や 1 色でない）
      await tab('塗装'); await wait(1500); await p.ev('Yard._.paint()'); const ink = await p.ev("(()=>{const c=document.createElement('canvas');c.width=c.height=24;const x=c.getContext('2d');x.drawImage(document.querySelector('#yard canvas'),0,0,24,24);const d=x.getImageData(0,0,24,24).data;let a=255,b=0;for(let i=0;i<d.length;i+=4){const v=(d[i]+d[i+1]+d[i+2])/3;a=Math.min(a,v);b=Math.max(b,v)}return Math.round(b-a)})()"); if (ink < 40) fail(`塗装の画面に艦の絵が出ない（明るさの幅 ${ink}）`);
      const PIC = "(()=>{Yard._.paint();const c=document.createElement('canvas');c.width=c.height=24;const x=c.getContext('2d');x.drawImage(document.querySelector('#yard canvas'),0,0,24,24);return [...x.getImageData(0,0,24,24).data]})()", c1 = await p.ev(PIC); await p.ev("document.querySelectorAll('#yard .ycl button')[10].click(),0"); await wait(1200); const c2 = await p.ev(PIC), df = c1.reduce((q, v, i) => q + Math.abs(v - c2[i]), 0) / c1.length; if (df < .4) fail(`色を替えても、艦の絵が変わらない（差 ${df.toFixed(2)}）`);
      // 設計コード：渡して、同じ物が造れる。壊れた文字は受け付けない
      if (!await p.ev("(async()=>{const c=await Yard.pack(Yard.R),N=await Yard.unpack('これ '+c),k=r=>JSON.stringify([r.n,r.h,r.p,r.i,r.ar]);return k(N)===k(Yard.R)&&!await Yard.unpack(c.slice(0,40))&&!await Yard.unpack('違う')})()")) fail('設計コードで同じ艦が造れない');
    }
    return last;
  },
  '設計した艦を、海で試してから使う': async () => {
    const p = await open(390, 675, {tut: 1, all: 1}); await p.tap('#bYard'); await p.tap('#dlg', '始める'); await p.until('Yard.R&&Yard.Q&&Yard.O', '設計室'); await p.tap('#yard .yb', '艦内'); await wait(300); await p.tap('#yard .yl', '弾薬庫'); await wait(400); await p.tap('#yard .yf', '海で試す'); await p.until('window.Trial&&Trial.on', '海で試す画面'); const go = s => p.ev(`(()=>{const f=W.render;W.render=()=>{};try{for(let i=0;i<${s * 20};i++)UI.tick(.05)}finally{W.render=f}UI.tick(.01);return document.querySelector('#tri h3').textContent+'／'+document.querySelector('#tri .tp p').textContent})()`), out = [];
    for (const [t, s, re] of [['全速', 25, /ノットまで/], ['面舵', 12, /一周 \d/], ['斉射', 8, /斉射.*基が向く/], ['被弾', 1, /被弾.*−\d/]]) { if (t === '被弾') await p.ev("window.__d=Battle.SY.demo,Battle.SY.demo=()=>'',0"); await p.tap('#tri .ta', t); const r = await go(s); out.push(r.replace('／', '　')); if (!re.test(r)) throw new Error(`${t}：結果が出ない（${r}）`); if (p.bad.length) throw new Error(`${t}：${p.bad[0]}`); if (t === '全速' && !await p.ev('Battle.P.dm.fu<Battle.P.s.d.yd.q.in.fuel-5')) throw new Error('部屋を並べた艦で、全速で走っても燃料が減らない'); }
    const hp = await p.ev('Battle.P.hp/Battle.P.max'); if (!(hp < .99)) throw new Error('被弾しても船体が減らない'); await p.ev('Battle.SY.demo=__d,0'); await p.tap('#tri .ta', '全部直す'); if (await p.ev('Battle.P.hp<Battle.P.max')) throw new Error('全部直らない');
    await p.tap('#tri .th', '設計に戻る'); await p.until('Yard.on&&!Trial.on&&Yard.R&&Yard.Q', '設計室に戻る'); await p.tap('#yard .yf', 'この艦を使う'); await p.until("UI.mode==='chart'&&S.id.startsWith('Y-')", '作戦を選ぶ画面'); await p.ev('UI.sortie(1,2),0'); await battle(p, SHIP, '設計した艦'); console.log('　' + out.join('　／　')); return p;
  },
  '「海で試す」の読み込みをやめても、設計室に残る': async () => {
    const p = await open(390, 675, {tut: 1, all: 1, yt: 2}); await p.tap('#bYard'); await p.until('Yard.R&&Yard.Q&&Yard.O', '設計室'); const free = await p.hold('/m/'); await p.tap('#yard .yf', '海で試す'); await p.until("!document.getElementById('quit').hidden", '「やめる」', 40); await p.tap('#quit'); await p.until('Yard.on&&Yard.R&&Yard.Q', '設計室に戻る');
    if (!await free()) throw new Error('読み込みを止められていない'); await wait(1800); if (await p.ev("Trial.on||!Yard.on||document.getElementById('yard').hidden||document.getElementById('yard').inert")) throw new Error('やめた後に届いた読み込みで、設計室が消えた');
    await p.tap('#yard .yf', '海で試す'); await p.until('window.Trial&&Trial.on', 'もう一度、海で試す'); return p;
  },
  '横画面で始めて、縦画面に戻す': async () => {
    const p = await open(390, 675, {land: 1, tut: 1}, 1); await p.ev('UI.sortie(1,1),0'); await battle(p, SHIP, '横画面', {real: 1});
    await p.tap('#bPause'); await p.tap('#dbox', '縦画面にする'); await battle(p, SHIP, '縦画面', {real: 1}); return p;
  },
  '画面の一部が壊れても、残りは動く': async () => {
    // 左上の表示、計器の途中、戦闘の処理。どれが壊れても、絵とボタンは続き、勝てば結果まで進める
    for (const [what, x] of [['左上の表示', 'Pad.goal=E'], ['計器の途中', 'Battle.M.marks=E'], ['戦闘の処理', 'Battle.M.tick=E']]) {
      const p = await open(390, 675, {tut: 1}); await p.ev('UI.sortie(1,1),0'); await p.until("UI.mode==='hud'&&Battle.B", '戦闘の画面'); await p.ev(SKIP);
      await p.ev(`(()=>{const E=()=>{throw new Error('わざと起こした誤り')};${x}})()`);
      await battle(p, SHIP, what, {ok: 'わざと'}); if (!p.bad.length) throw new Error(`${what}：誤りが記録に残っていない`);
      await p.ev("(()=>{const $=id=>document.getElementById(id);Battle.K.win(4);const f=W.render;W.render=()=>{};for(let i=0;i<900&&$('rep').hidden;i++){if(!$('sk2').hidden)$('sk2').click();UI.tick(.05)}W.render=f})()"); await p.until("!document.getElementById('rep').hidden", `${what}：勝った後の結果`, 30);
      const other = p.bad.find(t => !t.includes('わざと')); if (other) throw new Error(`${what}：${other}`); await p.close();
    }
  },
  '空母で出た後に、普通の艦で出る': async () => {
    const p = await open(390, 675, {tut: 1, all: 1, cvt: 1}); await p.ev("S.id='US-cls-CVN68',UI.sortie(1,2),0"); await battle(p, CV, '空母');
    await p.ev("S.id='JP-cls-maya',UI.sortie(1,2),0"); await p.until("UI.mode==='hud'&&Battle.B&&!CSG.nm", '艦の入れ替え'); await battle(p, SHIP, '普通の艦'); return p;
  },
  '空母打撃群で出る': async () => {
    const p = await open(390, 675, {tut: 1}); await p.ev('S.csg.tut=1,CSG.open(),0'); await p.until("!document.getElementById('csg').hidden", '編成の画面');
    await p.ev('CSG.start(),0'); await p.until("UI.mode==='hud'&&Battle.B&&CSG.on", '打撃群'); await battle(p, await p.ev("CSG.ctl==='jet'") ? JET : GROUP, '打撃群'); return p;
  },
  '僚艦の弾が、艦から出る': async () => {
    const p = await open(390, 675, {tut: 1, all: 1}); await p.ev('UI.sortie(1,2),0'); await battle(p, SHIP, '作戦 2');
    // 敵の誘導弾を何度か来させ、シリウスが撃った迎撃弾が現れた所を、シリウスの真ん中から測る
    const r = await p.ev(`(()=>{const K=Battle.K,A=K.A,got=new Map();for(let i=0;i<1200&&got.size<6&&Battle.B&&!Battle.B.over;i++){if(i%160===0){K.P.hp=K.P.max;K.raid(6,.4,2300,{just:1,at:K.P})}Battle.step(.05);for(const s of K.sam)if(s.a===A&&!got.has(s))got.set(s,Math.hypot(s.x-A.x,s.z-A.z))}
      return {n:got.size,far:Math.round(Math.max(0,...got.values())),half:Math.round(A.L/2)}})()`);
    if (r.n < 3) throw new Error(`シリウスが迎撃弾を撃たない（${r.n} 発）`); if (r.far > r.half + 12) throw new Error(`シリウスの弾が、艦の真ん中から ${r.far} m の所に出る（艦首まで ${r.half} m）`); return p;
  },
  '特殊攻撃（TOT・AW AUTO・HATS）を使う': async () => {
    // 押してから終わるまで進めて、映像（ins）、結果の帯（res）、終わった後のボタンを見る。描くのは最後の 1 回だけ
    const use = async (p, k, film, go) => {
      const r = await p.ev(`(()=>{const $=id=>document.getElementById(id),f=W.render,o={ins:0,res:'',i:0};W.render=()=>{};try{S.spm=${film};Battle.B.co=2;const P=Battle.P;P.hp=P.max;${go}
        for(;o.i<700&&Battle.B&&!Battle.B.over;o.i++){const B=Battle.B;P.hp=P.max;if(o.i&&!B.SP&&!B.ins&&$('spr').hidden)break;UI.tick(.05);if(B.ins)o.ins++;if(!$('spr').hidden)o.res=$('spr').innerText.replace(/\\s+/g,' ')}
        o.k=!!Battle.B?.SP;o.co=Battle.B?.co}finally{W.render=f}return o})()`);
      if (r.no) throw new Error(`${k}：始まらない（${r.no}）`); if (r.k) throw new Error(`${k}：終わらない`); if (!!r.ins !== !!film) throw new Error(`${k}：${film ? '映像が出ない' : '切ったのに映像が出る'}`); if (!r.res) throw new Error(`${k}：結果の帯が出ない`);
      await battle(p, [...SHIP, 'fS'], k); return r.res;
    }, run = k => `if(!Coop.run('${k}'))return {no:Coop.KIND.${k}.why()||'理由なし'};`;
    const near = "(()=>{for(let i=0;i<1600&&Coop.best()!=='tot';i++){Battle.P.hp=Battle.P.max;Battle.step(.05)}return Coop.best()})()", out = [];
    let p = await open(390, 675, {tut: 1, all: 1}); await p.ev('UI.sortie(2,30),0'); await battle(p, SHIP, '作戦 30'); if (await p.ev(near) !== 'tot') throw new Error('TOT を使う相手が来ない');
    // ボタンを 1 回押すと始まり、映像は画面に触れると終わる
    await p.ev('UI.tick(.05);Battle.B.co=2,0'); await press(p, 'fS', 1); if (await p.ev("Battle.B.SP&&Battle.B.SP.k") !== 'tot') throw new Error('TOT のボタンを押しても始まらない');
    if (!await p.ev("(()=>{for(let i=0;i<60&&!Battle.B.ins;i++)Battle.step(.05);for(let i=0;i<8;i++)Battle.step(.05);const a=!!Battle.B.ins;document.getElementById('gl').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));return a&&!Battle.B.ins})()")) throw new Error('映像が、画面に触れても終わらない');
    out.push(await use(p, 'tot', 1, "for(let i=0;i<500&&(Battle.B.SP||Battle.B.ins||Coop.best()!=='tot');i++){P.hp=P.max;Battle.step(.05)}Battle.B.co=2;" + run('tot')));
    for (const film of [1, 0]) out.push(await use(p, 'aaw', film, `Battle.K.vampire(8,.35,2600,{sp:1.1,gap:.22});for(let i=0;i<60;i++)Battle.step(.05);Battle.B.co=2;${run('aaw')}`));
    if (p.bad.length) throw new Error(p.bad[0]); await p.close();
    p = await open(390, 675, {tut: 1, all: 1}); await p.ev('UI.sortie(1,10),0'); await battle(p, SHIP, '作戦 10');
    out.push(await use(p, 'hat', 1, `for(let i=0;i<900&&!Battle.E.some(e=>e.k==='u'&&!e.dead);i++)Battle.step(.05);const u=Battle.E.find(e=>e.k==='u'&&!e.dead);if(!u)return {no:'潜水艦が来ない'};Object.assign(u,{det:1.25,hold:60,ex:u.x,ez:u.z});Battle.step(.05);Battle.B.M.quiet=0;${run('hat')}`));
    console.log('　' + out.join('　／　')); return p;
  },
  '特殊攻撃の説明と結果が、ほかの表示に重ならない': async () => {
    // 説明の 1 行（spx）・結果の帯（spr）・故障の一覧（dmg）・ヒント（tip）が重なる所と、帯からはみ出す字を集める
    const MEET = `(()=>{const $=id=>document.getElementById(id),see=e=>{if(!e||e.hidden||!e.textContent.trim())return null;const s=getComputedStyle(e),b=e.getBoundingClientRect();return s.display==='none'||s.visibility==='hidden'||+s.opacity<.05||!b.width?null:b};
      window.__meet=(sec,o)=>{const f=W.render;W.render=()=>{};try{for(let i=0;i<sec*10&&Battle.B&&!Battle.B.over;i++){Battle.P.hp=Battle.P.max;UI.tick(.1);const q=['spx','spr','dmg','tip'].map(k=>[k,see($(k))]).filter(a=>a[1]);for(const[k]of q)o.seen[k]=1;q.forEach(([k,a],n)=>q.slice(n+1).forEach(([l,b])=>{if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)o.bad[k+' と '+l]=1}));const r=see($('spr'));if(r)for(const e of $('spr').querySelectorAll('w-p,b,small,p')){const g=document.createRange();g.selectNodeContents(e);if(g.getBoundingClientRect().right>r.right-1)o.bad['帯からはみ出す「'+e.textContent+'」']=1}}}finally{W.render=f}return o}})(),0`;
    let last; const seen = {}; for (const [w, h] of [[390, 844], [360, 640], [667, 375]]) {
      if (last) await last.close(); const p = last = await open(w, h), o = async (n, js) => { const r = await p.ev(js); Object.assign(seen, r.seen); const b = Object.keys(r.bad); if (b.length) throw new Error(`${w}×${h} の${n}：${b.slice(0, 3).join('、')}`); };
      await p.ev('UI.sortie(1,1),0'); await battle(p, SHIP, '作戦 1'); await p.ev(MEET); await o('作戦 1 の初め', '(Object.assign(Battle.P.dm,{gun:9,rdr:13,eng:15}),__meet(45,{seen:{},bad:{}}))');
      await p.ev('Battle.stop(),S.all=1,UI.sortie(1,2),0'); await battle(p, SHIP, '作戦 2'); await o('TOT', "(()=>{const o={seen:{},bad:{}};for(let i=0;i<80&&Coop.best()!=='tot';i++)__meet(1,o);Battle.B.co=3;if(!Coop.run('tot'))o.bad['TOT が始まらない']=1;return __meet(16,o)})()");
      for (const a of ["{k:'tot'},10,12,'ドラスト級フリゲート','撃沈','合わせ撃ち　威力 1.5 倍'", "{k:'aaw'},24,36,'AW AUTO','12 発に抜けられた','敵機 6 機も撃墜　残り 12 発'"]) await o('結果の帯', `(Battle.B.co=0,__meet(.6,{seen:{},bad:{}}),Coop.strip(${a}),__meet(.3,{seen:{},bad:{}}))`);
    }
    for (const k of ['spx', 'spr', 'dmg', 'tip']) if (!seen[k]) throw new Error(`#${k} が一度も出ない（この試験が何も見ていない）`); return last;
  },
  '公開の切り替えで js がまだ無い時は、届いてから自分で始まる': async () => {
    if (live) return; // 公開中のページでは、js を消せない
    const p = await open(390, 675), up = '(()=>{try{return UI.ready}catch{return 0}})()'; // three が無いと、UI は名前だけできて、触ると例外になる
    for (const f of ['/' + readFileSync(join(dist, 'index.html'), 'utf8').match(/game\.[0-9a-f]+\.js/)[0], '/three.min.js']) {
      over.set(f, 404);
      try {
        await p.go(HOME); await p.until("document.querySelector('#lt')?.textContent.includes('まだ読み込めていません')", `${f} が無いと知らせる`, 20);
        await wait(4000); if (await p.ev(up)) throw new Error(`${f} が無いのに始まった`);
      } finally { over.delete(f); }
      await p.until(up, `${f} が届いた後に始まる`, 40);
    }
    // よその js（SNS のアプリの中のブラウザなどが差し込む物）が読めないだけで、遊んでいる途中に開き直さないこと
    await p.ev("(()=>{window.__same=1;const s=document.createElement('script');s.src='https://example.com/x.js';document.head.append(s)})()"); await wait(8000); if (!await p.ev('window.__same')) throw new Error('よその js が読めないだけで、開き直した');
    p.bad.length = 0; // 届かない間に、読みに行って失敗した分
    await p.tap('#bCamp'); await p.until("UI.mode==='chart'", '作戦を選ぶ画面'); return p;
  },
  '電波が無くても遊べて、進み具合を移せる': async () => {
    if (live) return; // 公開中のページは、電波を切った形を作れない
    const box = '#dbox', busy = async (p, x, what) => p.until(x, what, 90), done = Array.from({length: 22}, (_, i) => i + 1), p = await open(390, 675, {ok: done, bs: {1: [5000, 'S']}, tut: 1}, 0, 1);
    const again = async what => { await p.go(HOME); await busy(p, 'typeof UI!=="undefined"&&UI.ready', what); }, keeps = u => p.ev(`caches.open('fib').then(c=>c.match('${u}')).then(r=>!!r)`);
    await busy(p, 'navigator.serviceWorker.controller', '残す仕組みが動き始める'); await again('2 回目に開く');
    await p.tap('#bSnd'); await p.tap(box, 'アプリのように使う'); await p.tap(box, '全部入れる'); await busy(p, "document.querySelector('#dbox').textContent.includes('入っている。電波の無い所でも')", '全部入れる');
    if (await p.ev('App.left().then(l=>l.length)')) throw new Error('入れ終わったのに、残りがある');
    // 22 作戦を終えた人の建造費でしか造れない艦を、1 隻造っておく
    if (!await p.ev(`(async()=>{const R=await Yard.auto({...Yard.blankRec(0),h:'o:/192/21.5/7/0/14/3/0/0/4/0'});await Yard.need0(Yard.needOf(R));Yard.seal(R);S.yd=[R];save();return R.q.ok})()`)) throw new Error('大きい艦を造れない');
    await p.tap(box, '書き出す'); await busy(p, "/^FIBS[01]-/.test(document.querySelector('#dbox textarea').value)", '進み具合のコード'); const code = await p.ev("document.querySelector('#dbox textarea').value");
    // 中身が 1 つ変わり、ファイルが 1 つ増えた、次の版を作る
    const file = f => readFileSync(join(dist, f), 'utf8'), sha = t => createHash('sha256').update(t).digest('hex'), F = 'm/parts.json', html = file('index.html'), A = html.match(/game\.[0-9a-f]+\.js/)[0], body = file(F) + ' ', mark = sha(body).slice(0, 8), add = '{"new":1}', mark2 = sha(add).slice(0, 8);
    const js = file(A).replace(new RegExp(`("${F}":\\[")[0-9a-f]{8}`), `$1${mark}`).replace('asset.v = {', `asset.v = {"m/zz.json":["${mark2}",1],`), B = `game.${sha(js).slice(0, 12)}.js`, runs = async (g, what) => { await again(what); if (!await p.ev(`[...document.scripts].some(s=>s.src.endsWith('${g}'))`)) throw new Error(`${what}：違う版が開いた`); };
    const news = {'/index.html': html.replace(A, B), [`/${B}`]: js, [`/${F}`]: body, '/m/zz.json': add}, give = o => { over.clear(); for (const [k, v] of Object.entries(o)) over.set(k, v); };
    try {
      // 新しい版のページと js だけが届いて、残りの途中で電波が切れた：前の版の一式で開ける
      give({...news, [`/${F}`]: null}); await p.go(HOME); await wait(4000); cut = 1; await runs(A, '新しい版の途中で電波が切れた後'); if (await p.ev('S.ok.length') !== 22) throw new Error('進み具合が残っていない');
      await p.ev('UI.sortie(1,2),0'); await battle(p, SHIP, '電波が切れた後の作戦 2', {ok: '127.0.0.1'});
      const miss = await p.ev(`Promise.all(Object.keys(asset.v).map(k=>fetch(asset(k)).then(r=>r.ok?0:k,()=>k))).then(l=>l.filter(Boolean).slice(0,3))`); if (miss.length) throw new Error('残っていないファイル：' + miss.join('、'));
      // 公開の切り替えの最中：新しい住所で古い中身が返った。それは残さず、切り替えが済めば、新しい版の一式がそろう
      cut = 0; give({...news, [`/${F}`]: file(F)}); await p.go(HOME); await wait(4000); if (await keeps(`${F}?${mark}`)) throw new Error('印と違う中身を残した');
      give(news); await runs(B, '新しい版'); await busy(p, `caches.open('fib').then(c=>c.match('./')).then(r=>r.text()).then(t=>t.includes('${B}'))`, '新しい版が残る'); if (!await keeps(`${F}?${mark}`)) throw new Error('変わったファイルが残っていない'); if (!await keeps(`m/zz.json?${mark2}`)) throw new Error('全部入れた端末に、増えたファイルが入っていない');
      cut = 1; await runs(B, '新しい版を、電波が無い所で開く');
    } finally { cut = 0; over.clear(); }
    p.bad.length = 0; // 電波が切れている間に、読みに行って失敗した分
    // 別の端末：途中で切れたコードは受け取らず、正しいコードは、前後に字が付いていても読む。読む前に戻せる
    const q = await open(390, 675); await q.tap('#bSnd'); await q.tap(box, 'アプリのように使う'); await q.tap(box, '読み込む'); const put = t => q.ev(`document.querySelector('#dbox textarea').value=${JSON.stringify(t)}`);
    await put(code.slice(0, 120)); await q.tap(box, '読み込む'); await busy(q, "document.querySelector('#dbox').textContent.includes('読めない')", '途中で切れたコードを断る'); if (await q.ev('S.ok.length')) throw new Error('途中で切れたコードを読んだ');
    const odd = await q.ev(`(()=>{const c=App.clean({v:S.v,ok:[1,1,-3,'2',7],id:'toString',yd:[{h:'x'},{h:'constructor'}],csg:{cv:'toString'},bs:{__proto__x:1,1:[1e99,'<b>'],2:'x'},evil:{a:1},df:9});return JSON.stringify([c.id,c.ok,c.yd,c.csg||0,c.evil||0,c.df,App.clean({v:99,ok:[1]}),App.clean([])])})()`);
    if (odd !== JSON.stringify(['JP-cls-maya', [1, 7], [null, null], 0, 0, 1, null, null])) throw new Error('形の違うコードの扱いが違う：' + odd);
    await q.ev('window.__was=1'); await put(`送ります　${code} です`); await q.tap(box, '読み込む'); await busy(q, 'typeof UI!=="undefined"&&!window.__was&&UI.ready&&S.ok.length===22&&S.bs[1][0]===5000', '読み込んだ進み具合で始まる');
    if (!await q.ev(`!!(S.yd[0]&&S.yd[0].q.ok&&W.IDX['Y-0'])`)) throw new Error('造った艦が、移した先で使えない');
    // 読み込んだ後に作戦を 1 つ進めてから戻し、もう一度押すと、進めた所へ返る
    await q.ev('S.ok.push(23);save();window.__was=1'); const back = async (n, what) => { await q.tap('#bSnd'); await q.tap(box, 'アプリのように使う'); await q.tap(box, '読み込む前に戻す'); await busy(q, `typeof UI!=="undefined"&&!window.__was&&UI.ready&&S.ok.length===${n}`, what); await q.ev('window.__was=1'); };
    await back(0, '読み込む前に戻る'); await back(23, 'もう一度押して、進めた所へ返る'); return q;
  },
  '30 作戦を、1 つずつまっさらなページで始める': async () => {
    const ng = [];
    for (let m = 1; m <= 30; m++) { const p = await open(390, 675, {tut: 1, all: 1}); try { await p.ev(`UI.sortie(1,${m}),0`); await battle(p, SHIP, `作戦 ${m}`);
      // 作戦の ap() は、自動操縦の試験で使う行き先。ねらいや引き金を書き換える物があるので、遊んでいる間に呼ばない
      await p.ev(`(()=>{const M=Battle.B.M,f=M.ap;M.ap=()=>{throw new Error('作戦 ${m}：遊んでいる間に ap() を呼んだ')};try{for(let i=0;i<70&&Battle.B;i++)Battle.step(.05)}finally{M.ap=f}})()`); } catch (e) { ng.push(e.message); } await p.close(); }
    if (ng.length) throw new Error(`${ng.length} 作戦で止まる　${ng.slice(0, 3).join(' ／ ')}`);
  },
};

// 画面・設計室・特殊攻撃を作り直した（2027-01-01）。前の画面に合わせてある場面は、書き直しが済むまで飛ばす。空母は凍結中
const LATER = /^画面を順に開く|設計室|設計した艦|海で試す|^空母|^特殊攻撃|^電波が無くても/, later = [];
let ran = 0, fail = 0; const took = [];
for (const [name, f] of Object.entries(PLAY)) {
  if (!name.includes(only)) continue;
  if (LATER.test(name)) { ran++; later.push(name); console.log(`－ ${name}：書き直し中なので飛ばす`); continue; }
  const t0 = Date.now(), max = name.startsWith('30') ? 600 : 240, sec = () => Math.round((Date.now() - t0) / 1e3); ran++; let clock;
  try {
    const p = await Promise.race([f(), new Promise((_, ng) => { clock = setTimeout(() => ng(new Error(`${max} 秒たっても終わらない`)), max * 1e3); })]);
    if (p?.bad.length) throw new Error(p.bad[0]); console.log(`○ ${name}（${sec()} 秒）`);
  } catch (e) { fail++; console.log(`× ${name}（${sec()} 秒）：${e.message}`); if (process.env.GITHUB_ACTIONS) console.log(`::error::${name}：${e.message.replace(/\n/g, ' ')}`); }
  clearTimeout(clock); took.push(`${name.slice(0, 6)}… ${sec()}`); for (const close of [...pages]) await close().catch(() => {});
  if (dead) { fail++; break; }
}
if (process.env.GITHUB_ACTIONS) console.log(`::notice::場面ごとの秒　${took.join('、')}`); // ログの本文は外から読めないので、注釈に出す
if (later.length && process.env.GITHUB_ACTIONS) console.log(`::notice::書き直し中で飛ばした場面　${later.join('、')}`);
if (!ran) { fail = 1; console.log(`「${only}」に当たる場面が無い`); }
ws.close(); chrome.kill(); server.close(); await wait(500);
try { rmSync(work, {recursive: true, force: true, maxRetries: 8, retryDelay: 250}); } catch { }
process.exit(fail ? 1 : 0);
