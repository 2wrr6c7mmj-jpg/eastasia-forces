// 本物のブラウザ（Chrome）で遊び始めて、戦闘の画面が最後まで動くかを見る。
// node game/test/play.mjs [--dist 組み立て済みの置き場 | --url 公開中のアドレス] [場面の名前の一部]
// 場面ごとに、保存の無いまっさらなページを開く。前の場面で作られた部品が残っていると、「無い部品を読みに行って止まる」誤りを見逃す（2026-12-30、#465）。
import {spawn} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, rmSync, statSync} from 'node:fs';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {extname, join, normalize} from 'node:path';

const arg = process.argv.slice(2), opt = k => { const i = arg.indexOf(k); return i < 0 ? '' : arg.splice(i, 2)[1]; }, given = opt('--dist'), live = opt('--url'), only = arg[0] || '';
const work = mkdtempSync(join(tmpdir(), 'play-')), dist = given || join(work, 'dist'), wait = ms => new Promise(r => setTimeout(r, ms));
if (!given && !live) (await import('../build.mjs')).build(dist);

// ───── 公開と同じ見出し（CSP など）を付けて配る
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8'};
const head = live ? {} : Object.fromEntries(readFileSync(join(dist, '_headers'), 'utf8').split('\n\n')[0].split('\n').slice(1).filter(Boolean).map(l => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
const server = createServer((q, s) => {
  const f = join(dist, normalize(decodeURIComponent(q.url.split('?')[0]))), p = existsSync(f) && statSync(f).isDirectory() ? join(f, 'index.html') : f;
  if (!existsSync(p)) return s.writeHead(404).end();
  s.writeHead(200, {...head, 'Content-Type': MIME[extname(p)] || 'application/octet-stream'}).end(readFileSync(p));
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const URL0 = live || `http://127.0.0.1:${server.address().port}/`;

// ───── Chrome を起こして、開発者用の口（CDP）で動かす
const bin = [process.env.CHROME_BIN, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => p && existsSync(p));
if (!bin) throw new Error('Chrome が見つからない（CHROME_BIN に場所を渡す）');
const chrome = spawn(bin, ['--headless=new', '--no-sandbox', '--no-first-run', '--mute-audio', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--remote-debugging-port=0', `--user-data-dir=${join(work, 'prof')}`, 'about:blank'], {stdio: ['ignore', 'ignore', 'pipe']});
const wsUrl = await new Promise((ok, ng) => { let t = ''; chrome.stderr.on('data', d => { t += d; const m = t.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]); }); chrome.once('exit', c => ng(new Error(`Chrome が起動しない（${c}）${t.slice(-400)}`))); setTimeout(() => ng(new Error('Chrome が 60 秒で起動しない')), 6e4).unref(); });
const ws = new WebSocket(wsUrl), calls = new Map(), hear = new Set(); let seq = 0;
await new Promise((ok, ng) => { ws.onopen = ok; ws.onerror = () => ng(new Error('Chrome につながらない')); });
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const c = calls.get(m.id); calls.delete(m.id); m.error ? c[1](new Error(m.error.message)) : c[0](m.result); } else for (const f of hear) f(m); };
const send = (method, params = {}, sessionId) => new Promise((ok, ng) => { calls.set(++seq, [ok, ng]); ws.send(JSON.stringify({id: seq, method, params, sessionId})); });

// ───── ページ 1 枚。誤り（例外と console.error）を集める
async function open(w, h, save) {
  const {browserContextId} = await send('Target.createBrowserContext'), {targetId} = await send('Target.createTarget', {url: 'about:blank', browserContextId}), {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
  const cmd = (m, p) => send(m, p, sessionId), bad = [];
  const on = m => { if (m.sessionId !== sessionId) return; if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; bad.push((d.exception?.description || d.text).split('\n').slice(0, 3).join(' ')); } if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') bad.push('console.error ' + m.params.args.map(a => a.description || a.value).join(' ').split('\n').slice(0, 3).join(' ')); };
  hear.add(on); await cmd('Runtime.enable'); await cmd('Page.enable');
  await cmd('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: true}); await cmd('Emulation.setTouchEmulationEnabled', {enabled: true});
  await cmd('Page.addScriptToEvaluateOnNewDocument', {source: `window.__pano=512;${save ? `if(!localStorage.getItem('ashen.g'))localStorage.setItem('ashen.g',${JSON.stringify(JSON.stringify({v: 3, ok: [], bs: {}, sb: {}, ...save}))});` : ''}`});
  const ev = async x => { const r = await cmd('Runtime.evaluate', {expression: x, returnByValue: true, awaitPromise: true}); if (r.exceptionDetails) throw new Error(`${x.slice(0, 80)} → ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`); return r.result.value; };
  const until = async (x, what, sec = 120) => { for (const t0 = Date.now(); ;) { if (await ev(`!!(${x})`)) return; if (Date.now() - t0 > sec * 1e3) throw new Error(`${what}：${sec} 秒待っても来ない${bad.length ? '　' + bad[0] : ''}`); await wait(150); } };
  await cmd('Page.navigate', {url: URL0}); await until('typeof UI!=="undefined"&&UI.ready', '表題');
  return {ev, until, bad, cmd, close: async () => { hear.delete(on); await send('Target.disposeBrowserContext', {browserContextId}); }};
}

// 演出を飛ばし、甲板にいる機は発艦させて、操作できる所まで進める。その後は、画面の 1 コマ（tick）をそのまま回す
const FIGHT = n => `(async()=>{const B=()=>Battle.B;UI.stopLoop();let r0=0;if(!W._n){W._n=1;const f=W.render;W.render=(...a)=>{W._n++;return f(...a)}}for(let i=0;i<4000&&B()&&B().cine;i++){if(B().cine.talk)document.getElementById('sk2').click();else Battle.skip();Battle.step(.05);UI.hud(.05)}for(let i=0;i<400&&document.getElementById('hud').classList.contains('gnd');i++){const a=Flight.me;if(a&&a.st==='deck'&&a.t0>.6)CSG.ctx();Battle.step(.05);UI.hud(.05)}r0=W._n;for(let i=0;i<${n};i++)UI.tick(.05);return W._n-r0})()`;
// 右手のボタンが画面の中にあって、押した所に別の物がかぶっていないか。絵の大きさが画面に合っているか
const LOOK = ids => `(()=>{const out=[];for(const id of ${JSON.stringify(ids)}){const b=document.getElementById(id);if(!b){out.push(id+' が無い');continue}const r=b.getBoundingClientRect();if(r.width<34||r.height<34||r.left<-3||r.top<0||r.right>innerWidth+3||r.bottom>innerHeight+3){out.push(id+' が画面に出ていない '+[r.left,r.top,r.width,r.height].map(Math.round));continue}const t=b.querySelector('.tx').getBoundingClientRect(),e=document.elementFromPoint((t.left+t.right)/2,(t.top+t.bottom)/2);if(!e||e.closest('.fb')!==b)out.push(id+' の上に '+(e?e.id||e.className||e.tagName:'何も無い'))}const c=document.getElementById('gl'),k=c.width/c.height/(View.w/View.h);if(Math.abs(k-1)>.02)out.push('絵の縦横が画面と合わない '+k.toFixed(2));return out})()`;
async function battle(p, ids, what, ok = '') {
  const wrong = () => p.bad.filter(t => !ok || !t.includes(ok))[0];
  await p.until("UI.mode==='hud'&&Battle.B", `${what}：戦闘の画面`); const n = await p.ev(FIGHT(12)); if (n < 12) throw new Error(`${what}：絵が進まない（12 コマのうち ${n} コマ）${wrong() ? '　' + wrong() : ''}`);
  const ng = await p.ev(LOOK(ids)); if (ng.length) throw new Error(`${what}：${ng.join('、')}`); if (wrong()) throw new Error(`${what}：${wrong()}`);
}
const SHIP = ['fG', 'fM', 'fN', 'fD'], CV = ['fG', 'fM', 'fN', 'fD', 'fJ'], GROUP = ['zA', 'zC', 'zV', 'zD'], JET = ['yG', 'yM', 'yA', 'yF'];

const PLAY = {
  '初めて来た人が作戦 1 を始める': async () => {
    const p = await open(390, 675); await p.ev("document.getElementById('bCamp').click()"); await p.until("UI.mode==='chart'", '作戦を選ぶ画面'); await p.ev('UI.sortie(1,1),0'); await battle(p, SHIP, '作戦 1');
    const shot = await p.ev(`(()=>{const b=document.getElementById('fG'),a=Battle.B.shot;b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:7}));for(let i=0;i<60;i++)Battle.step(.05);b.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:7}));return Battle.B.shot-a})()`); if (!shot) throw new Error('主砲のボタンを押しても弾が出ない'); return p;
  },
  '作戦を終えて、次の作戦に出る': async () => {
    const p = await open(390, 675, {tut: 1}); await p.ev('UI.sortie(1,1),0'); await battle(p, SHIP, '作戦 1'); await p.ev('Battle.K.win(4),0');
    await p.ev("(()=>{const q=id=>document.getElementById(id);for(let i=0;i<900&&q('rep').hidden;i++){if(!q('sk2').hidden)q('sk2').click();Battle.step(.05);if(Battle.B)UI.hud(.05);if(i%20===0)UI.tick(.05)}})()"); await p.until("!document.getElementById('rep').hidden", '結果の画面', 30);
    await p.ev("[...document.querySelectorAll('#rep button')].find(b=>b.textContent.trim()==='次の作戦').click()"); await p.until("UI.mode==='chart'", '作戦を選ぶ画面'); if (await p.ev('UI.mid') !== 2) throw new Error('次の作戦が選ばれていない'); await p.ev('UI.sortie(1,2),0'); await p.until("Battle.B&&Battle.B.id===2", '作戦 2'); await battle(p, SHIP, '作戦 2'); return p;
  },
  '設計室で造った艦で出る': async () => {
    const p = await open(390, 675, {tut: 1}); const ok = await p.ev("(async()=>{let r=Yard.blankRec(0);r.h='JP-cls-mogami';r=await Yard.auto(r);await Yard.need0(Yard.needOf(r));Yard.seal(r);Yard.slots()[0]=r;Yard.reg();save();return r.q.ok})()"); if (!ok) throw new Error('設計が出撃できる形にならない'); await p.ev('S.id=Yard.id(0),UI.sortie(1,2),0'); await battle(p, SHIP, '設計室の艦'); return p;
  },
  '横画面で始めて、縦画面に戻す': async () => {
    const p = await open(390, 675, {land: 1, tut: 1}); await p.ev('UI.sortie(1,1),0'); await battle(p, SHIP, '横画面'); await p.ev("document.getElementById('bPause').click()"); await p.ev("[...document.querySelectorAll('#dbox button')].find(b=>b.textContent==='縦画面にする').click()"); await battle(p, SHIP, '縦画面'); return p;
  },
  '計器の 1 つが壊れても、絵とボタンは動く': async () => {
    const p = await open(390, 675, {tut: 1}); await p.ev("Pad.goal=()=>{throw new Error('わざと起こした誤り')},UI.sortie(1,1),0"); await battle(p, SHIP, '作戦 1', 'わざと');
    if (!await p.ev('UI.bad.size') || !p.bad.length) throw new Error('誤りが記録に残っていない'); p.bad.length = 0; return p;
  },
  '空母で出た後に、普通の艦で出る': async () => {
    const p = await open(390, 675, {tut: 1, all: 1, cvt: 1}); await p.ev("S.id='US-cls-CVN68',UI.sortie(1,2),0"); await battle(p, CV, '空母'); await p.ev("S.id='JP-cls-maya',UI.sortie(1,2),0"); await p.until("UI.mode==='hud'&&Battle.B&&!CSG.nm", '艦の入れ替え'); await battle(p, SHIP, '普通の艦'); return p;
  },
  '30 作戦を、1 つずつまっさらなページで始める': async () => {
    const ng = [];
    for (let m = 1; m <= 30; m++) { const p = await open(390, 675, {tut: 1, all: 1}); try { await p.ev(`UI.sortie(1,${m}),0`); await battle(p, SHIP, `作戦 ${m}`); } catch (e) { ng.push(e.message); } await p.close(); }
    if (ng.length) throw new Error(`${ng.length} 作戦で止まる　${ng.slice(0, 3).join(' ／ ')}`); return null;
  },
  '空母打撃群で出る': async () => {
    const p = await open(390, 675, {tut: 1}); await p.ev('S.csg.tut=1,CSG.open(),0'); await p.until("UI.mode==='csg'||!document.getElementById('csg').hidden", '編成の画面'); await p.ev('CSG.start(),0'); await p.until("UI.mode==='hud'&&Battle.B&&CSG.on", '打撃群'); await battle(p, await p.ev("CSG.ctl==='jet'") ? JET : GROUP, '打撃群'); return p;
  },
};

let fail = 0;
for (const [name, f] of Object.entries(PLAY)) {
  if (!name.includes(only)) continue; const t0 = Date.now(); let p;
  try { p = await f(); if (p?.bad.length) throw new Error(p.bad[0]); console.log(`○ ${name}（${((Date.now() - t0) / 1e3).toFixed(0)} 秒）`); await p?.close(); }
  catch (e) { fail++; console.log(`× ${name}：${e.message}`); if (process.env.GITHUB_ACTIONS) console.log(`::error::${name}：${e.message.replace(/\n/g, ' ')}`); }
}
ws.close(); chrome.kill(); server.close(); await wait(500); try { rmSync(work, {recursive: true, force: true}); } catch { }
process.exit(fail ? 1 : 0);
