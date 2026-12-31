// 30 作戦の話。台詞・作戦説明・戦況は st1〜st5.js、戦いの中身は mi01〜mi30.js に書き、ここで 1 つに合わせる
const Story = (() => {
  const T = {}, WHO = { B: '艦内放送', X: '艦長', L: '砲雷長', T: '連邦駆逐艦', U: '敵駆逐隊司令', Y: '当直士官', Z: '艦長代理', C: '機関長', S: 'あきさめ 艦長', A: 'モナーク 21', P: '群司令', H: 'ファルク大佐', N: 'ヴィンター大将', V: 'うすづき 艦長', I: 'CIC', G: '砲術士', K: '操舵員', M: '見張員', D: '応急指揮所', E: '電子戦員', Q: 'ソーナー', J: 'パイク 11', F: 'バロン 11', R: 'ウィロー 71' };
  const me = o => ({ m: 'me', c: 'ac', n: 'いしづち', d: g => `${W.IDX[S.id]?.n || ''}　全長 ${Math.round(W.IDX[S.id]?.l || g.L)} m`, ...o });
  const write = f => Object.assign(T, f({ ...WHO, me }));
  const fill = (t, v) => t.replace(/\{(\w+)\}/g, (_, a) => v && v[a] != null ? v[a] : '');
  // 台詞を取り出す。'off.2' は off の 3 つ目。{名前} は値で埋める
  const say = (id, k, v) => { const [a, b] = k.split('.'), l = T[id].say[a], q = b == null ? l : l && l[b]; if (!q) throw Error(`台詞がない：作戦 ${id} の ${k}`); return q.map(([w, t]) => [w, fill(t, v)]); };
  // 作戦を 1 つ登録する。f(K, Q, t) の t は台本：run 無線に流す、talk 場面で話す、at 秒数を待って流す
  // run と at は、ほかの無線が続いて 15 秒たっても始まらなければ捨てる（起きた事の知らせが、終わった後に流れないように）。keep を 1 にすると、遅れても必ず流す
  const add = (id, f) => Op(id, (K, Q) => {
    const s = T[id]; if (!s) throw Error('台本がない：' + id); const one = (k, v) => say(id, k, typeof v === 'function' ? v() : v), t = { s, say: one, run: (k, v, keep) => K.lines(one(k, v), keep ? 0 : 15), talk: (k, end, v) => K.talk(one(k, v), end), at: (sec, k, v, keep) => Q.at(sec, () => K.lines(one(k, v), keep ? 0 : 15)) };
    return { n: s.n, code: `作戦 ${id}`, no: s.no, date: s.date, ob: s.ob, sit: s.sit, brf: s.brf, bf: 0, sea: { at: s.at, way: s.way, foe: s.foe, news: s.news, mid: s.mid, after: (s.after || []).map(x => typeof x === 'string' && /\{/.test(x) ? b => fill(x, b.my) : x), lead: s.lead }, who: s.who, ...f(K, Q, t) };
  });
  return { T, WHO, write, say, add };
})();
