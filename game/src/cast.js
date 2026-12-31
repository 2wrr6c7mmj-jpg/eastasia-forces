// 登場人物：人の立体を逆光で写した絵。名のない乗員や敵兵は、名札だけで話す
const Cast = (() => {
  const WHO = {
    '艦長': { r: '「いしづち」艦長', a: 'anvil6', t: n => '1 等海佐。' + (n < 4 ? '' : '10 月 15 日、徳之島沖で艦橋と CIC に被弾し、航海長、砲雷長、船務長とともに戦死した。') },
    '当直士官': { r: '「いしづち」当直士官', t: n => '本人。1 等海尉、26 歳。' + (n < 4 ? '' : '艦長の戦死により、艦の指揮を継承した。') + (n > 16 ? '11 月 9 日、艦長代行に指定された。' : '') + (n > 29 ? '1 月 1 日付で艦長に補された。' : '') },
    '機関長': { r: '「いしづち」機関長', a: 'hauler', t: n => '3 等海佐。艦長とは 11 年、勤務をともにした。' + (n < 4 ? '' : '艦長の戦死後は、当直士官に戦闘の指揮を任せ、機関と応急を受け持つ。') + '艦橋とは艦内電話で連絡する。' },
    'あきさめ 艦長': { r: '「あきさめ」艦長', a: 'hatchet', t: n => `2 等海佐。「いしづち」艦長とは 20 年来の友人${n < 4 ? '' : 'だった'}。` + (n > 23 ? '12 月 6 日、伊江島沖で艦を失い、足を負傷した。' : '') },
    'モナーク 21': { r: '早期警戒機', a: 'sentry', t: n => '早期警戒機の管制員。1 等空尉。目標を探知し、各艦に位置を知らせる。' + (n > 10 ? '戦死した「いしづち」艦長の娘。' : '') },
    '群司令': { r: '第 4 水上戦群司令', a: 'bell', t: '海将補。作戦を立案し、各艦に命令を出す。' },
    'ファルク大佐': { r: '連邦海軍第 3 駆逐隊司令', a: 'hound', x: 1, t: n => n > 27 ? '徳之島沖で「いしづち」艦長を戦死させた。大東島沖で艦を失い、「いしづち」に救助された。' : '司令駆逐艦に乗り、駆逐隊を指揮する。開戦の日から「いしづち」と交戦している。' },
    'ヴィンター大将': { r: '連邦軍司令官', a: 'basalt', x: 1, t: '水没の進む国土から国民を移すため、沖縄と九州への侵攻を命じた。' },
    'カスケード': { r: '連邦の無人ミサイル艦', a: 'wave', x: 1, t: '乗員はいない。戦闘停止の命令を受け付けない。' },
    'うすづき 艦長': { r: '「うすづき」艦長', t: '2 等海佐。' }, 'しまんと 艦長': { r: '「しまんと」艦長' }, 'よぎり 艦長': { r: '「あきさめ」元艦長', a: 'hatchet' }, 'レッドオーク': { r: '米海軍', t: '駆逐艦の呼び出し符号。' }, 'ランタン': { r: '韓国海軍', t: '駆逐艦の呼び出し符号。' },
    'バロン 11': { r: '戦闘機', t: '友軍の上空で敵機を迎撃する。' }, 'バロン 13': { r: '戦闘機' }, 'パイク 11': { r: '攻撃機', t: '対艦誘導弾で敵艦を攻撃する。' }, 'ウィロー 71': { r: '哨戒ヘリコプター', t: 'ソーナーを吊り下げて潜水艦を捜索し、短魚雷で攻撃する。' }, 'ポーター 7': { r: '補給ヘリコプター', t: '戦闘中の艦に弾薬を空輸する。' },
    '敵駆逐隊司令': { r: '連邦海軍第 3 駆逐隊', x: 1 }, '連邦駆逐艦': { r: '連邦海軍', x: 1 },
    ...Object.fromEntries(['CIC', '砲雷長', '砲術士', '射撃員', 'ミサイル', 'ソーナー', '見張員', '操舵員', '操縦室', '応急指揮所', '電子戦', '衛生員', '前直の当直士官', '次直の当直士官'].map(n => [n, { r: '艦内' }]))
  };
  // 作戦の表の who で、役や絵をその作戦だけ替えられる（関数なら、いまの戦闘 B を受け取る）
  const who = (n, at) => {
    const c = WHO[n] || {}, B = typeof Battle !== 'undefined' && Battle.B, id = at ?? (B ? B.id : 0), q = at == null && B && B.M.who && B.M.who[n]; let o = { ...c, ...typeof q === 'function' ? q(B) : q };
    if (n === 'モナーク 21' && id > 15 && id < 26) o = { ...o, r: '「いしづち」CIC', a: 'sable' };
    if (n === '艦長代行') o = { ...o, r: '「いしづち」艦長代行' };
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
