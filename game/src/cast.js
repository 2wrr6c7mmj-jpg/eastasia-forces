// 登場人物：人の立体を逆光で写した絵。名のない乗員や敵兵は、名札だけで話す
const Cast = (() => {
  const WHO = {
    'ポラリス 6': { r: '艦長', a: 'anvil6', k: '北極星のこと。船乗りが方角を知るために使う星。', t: n => n < 1 ? '護衛艦ポラリスの艦長。' : '護衛艦ポラリスの艦長。開戦の朝、士官室にいた幹部と一緒に戦死した。' },
    'ポラリス 3': { r: '当直士官', t: n => n < 1 ? 'あなた。護衛艦ポラリスの当直士官。' : 'あなた。開戦の朝、艦橋の当直に立っていて助かった。戦死した艦長の代わりに、艦の指揮を執っている。' + (n > 16 ? '27 日目から、指揮官の番号「6」で呼ばれる。' : '') },
    'ポラリス 4': { r: '機関長', a: 'hauler', t: '開戦の朝は機関室にいて助かった。艦長とは 11 年一緒に働いた。機関を離れられないので、艦橋とは艦内電話で話す。' },
    'シリウス 6': { r: '僚艦の艦長', a: 'hatchet', k: 'おおいぬ座の星。太陽を除くと、空でいちばん明るく見える恒星。', t: n => `護衛艦シリウスの艦長。ポラリスの艦長とは 20 年来の友人${n < 1 ? 'だ' : 'だった'}。` },
    'アルゴス 21': { r: '早期警戒機', a: 'sentry', k: 'ギリシャ神話に出てくる、百の目を持つ見張りの巨人。', t: n => '高い空を飛ぶ早期警戒機の管制員。敵の数と位置を調べて、各艦に知らせる。' + (n > 10 ? 'ポラリスの艦長の娘。' : '') },
    'ポセイドン': { r: '護衛隊群の司令', a: 'bell', k: 'ギリシャ神話の海の神。司令部の符号は、海の神の名前でそろえている。', t: '作戦を決めて、各艦に命令を出す。出撃前の作戦説明も担当する。' },
    'ハウンド 1': { r: '連邦の駆逐隊長', a: 'hound', x: 1, k: '猟犬のこと。組になって追ってくるので、こちらの情報部が付けた。', t: n => n > 27 ? '開戦の朝、ポラリスを撃った駆逐艦の隊長。艦は沈み、ポラリスに助けられた。' : '開戦の朝、ポラリスを撃った駆逐艦に乗っている。' },
    'ノア': { r: '連邦の司令官', a: 'basalt', x: 1, k: '旧約聖書で、洪水から逃れる箱舟を造った人物。国ごと海を渡ってきたので、こちらの情報部が付けた。', t: '沈みかけた国から国民を移すために、沖縄と九州を攻めた。' },
    'エコー': { r: '連邦の無人艦', a: 'wave', x: 1, k: 'こだまのこと。連邦が付けた名前を、そのまま使っている。', t: '乗員がいない。停戦の命令を受け付けず、撃ち続けている。' },
    'ガネット 1': { r: '攻撃機', k: '海鳥のカツオドリのこと。対艦誘導弾で敵艦を攻撃する。' }, 'ファルコン 1': { r: '戦闘機', k: 'ハヤブサのこと。敵機を上空で迎え撃つ。' }, 'ファルコン 3': { r: '戦闘機' }, 'ケストレル 71': { r: '哨戒ヘリコプター', k: 'ハヤブサの仲間のチョウゲンボウのこと。空中に止まってソーナーを下ろし、潜水艦を探す。' }, 'ペリカン 7': { r: '補給ヘリコプター', k: '水鳥のペリカンのこと。弾薬を吊って、戦闘中の艦まで運ぶ。' },
    'ベガ 6': { r: '護衛艦', k: 'こと座の星。七夕の織姫星のこと。' }, 'アルタイル 6': { r: '米国の駆逐艦', k: 'わし座の星。七夕の彦星のこと。' }, 'カペラ 6': { r: '護衛艦' }, 'リゲル 6': { r: '韓国の駆逐艦', k: 'オリオン座の左足にあたる、青白い星。' },
    ...Object.fromEntries(['CIC', '砲術士', '射撃員', 'ミサイル', 'ソーナー', '見張り', '操舵員', '操縦室', '応急指揮所', '電子戦', '衛生員', '前の当直士官', '次の当直士官'].map(n => [n, { r: '艦内' }]))
  };
  // 作戦の表の who で、役や絵をその作戦だけ替えられる（関数なら、いまの戦闘 B を受け取る）
  const who = (n, at) => {
    const c = WHO[n] || {}, B = typeof Battle !== 'undefined' && Battle.B, id = at ?? (B ? B.id : 0), q = at == null && B && B.M.who && B.M.who[n]; let o = { ...c, ...typeof q === 'function' ? q(B) : q };
    if (n === 'アルゴス 21' && id > 15 && id < 26) o = { ...o, r: 'ポラリスの管制員', a: 'sable' };
    if (n === 'ポラリス 6' && id > 16) o = { ...o, r: '', a: null };
    return o;
  };
  function face(n) {
    const a = who(n).a; if (!a) return null; if (a !== 'wave') { const i = new Image(); i.src = asset(`who/${a}.webp`); i.alt = ''; i.className = 'fc'; return i; }
    const d = document.createElement('div'); d.className = 'fc wv'; for (let i = 0; i < 17; i++) { const b = document.createElement('i'); b.style.cssText = `height:${12 + 66 * Math.abs(Math.sin(i * 1.9) * Math.cos(i * .7 + .4))}%;animation-delay:${-(i * .17 % 1)}s`; d.append(b); } return d;
  }
  // 艦橋の場面：窓だけ透けた写真を手前に置き、外は 3D の海をそのまま見せる
  let el = null, name = '', t = 0; const load = n => { for (const k of n) new Image().src = asset(`who/${k}-${VW() > VH() ? 'l' : 'p'}.webp`); };
  function stage(host, n) { name = n || ''; host.replaceChildren(); el = null; if (!n) return; el = document.createElement('div'); el.className = 'shot'; el.style.backgroundImage = `url(${asset(`who/${n}-${VW() > VH() ? 'l' : 'p'}.webp`)})`; host.append(el); step(0, 0); }
  function step(dt, roll) { if (!el) return; t += dt; el.style.transform = `translate(${(Math.sin(t * .5) * 2.4 - roll * 90).toFixed(2)}px,${(Math.sin(t * .83 + 1) * 1.9).toFixed(2)}px) rotate(${(roll * 9 + Math.sin(t * .37) * .12).toFixed(3)}deg) scale(1.05)`; }
  return { WHO, who, face, stage, step, load, get on() { return name; } };
})();
