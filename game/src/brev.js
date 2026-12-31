// 無線のブレビティ・コード。字幕の下の小さい注釈と、資料の用語集に使う
// 意味は、群ごとの出典（ui.js の DOCS）の定義を短く言い換えた物。無線の文に新しい語を使ったら、ここにも足す
const Brev = (() => {
  // [見出し, [[保存の鍵, 語, 英語, 意味, 探す形（0 なら語そのもの）, 1＝空母打撃群と戦闘機だけで使う語]]]
  const G = [
    ['目標の識別', [
      ['clean', 'ピクチャー・クリーン', 'PICTURE CLEAN', '脅威目標の探知なし', /ピクチャー[・、]クリーン/],
      ['pict', 'ピクチャー', 'PICTURE', '空域の目標の状況'],
      ['group', 'グループ', 'GROUP', '3 海里以内にまとまる航空目標'],
      ['bogey', 'ボギー', 'BOGEY', '識別不明の航空目標'],
      ['bandit', 'バンディット', 'BANDIT', '敵と識別した航空機'],
      ['skunk', 'スカンク', 'SKUNK', '識別不明の水上目標'],
      ['hostile', 'ホスタイル', 'HOSTILE', '交戦を許可された敵目標'],
      ['track', 'トラック', 'TRACK NUMBER', '目標番号', /トラック(?= |を|。)/],
      ['scrub', 'スクラブ', 'SCRUB', '低速の航空目標', 0, 1],
      ['hot', 'ホット', 'HOT', '当方に向首'],
      ['cold', 'コールド', 'COLD', '離隔する針路']]],
    ['対空戦', [
      ['vamp', 'ヴァンパイア', 'VAMPIRE', '敵の対艦誘導弾'],
      ['cover', 'カバー', 'COVER', '対空誘導弾を割り当て、追尾中', /カバー。/],
      ['affirm', 'バーズ・アファーム', 'BIRDS AFFIRM', '対空誘導弾で交戦可能'],
      ['negate', 'バーズ・ネゲート', 'BIRDS NEGATE', '対空誘導弾で交戦不能'],
      ['birds', 'バーズ・アウェイ', 'BIRDS AWAY', '対空誘導弾、発射'],
      ['splash', 'スプラッシュ', 'SPLASH', '命中または撃墜を確認'],
      ['leaker', 'リーカー', 'LEAKER', '防空の層を突破した目標'],
      ['slam', 'グランドスラム', 'GRANDSLAM', '指定した敵目標、全て撃墜'],
      ['free', 'ウェポンズ・フリー', 'WEAPONS FREE', '友軍と識別した目標以外は射撃可'],
      ['tight', 'ウェポンズ・タイト', 'WEAPONS TIGHT', '敵と識別した目標に限り射撃可'],
      ['hold', 'ウェポンズ・ホールド', 'WEAPONS HOLD', '自衛または命令による射撃に限る'],
      ['music', 'ミュージック', 'MUSIC', 'レーダーに対する欺瞞妨害', 0, 1]]],
    ['攻撃', [
      ['bull', 'ブルドッグ', 'BULLDOG', '艦艇の対艦誘導弾、発射'],
      ['brui', 'ブルーザー', 'BRUISER', '航空機の対艦誘導弾、発射'],
      ['away', 'アウェイ', 'AWAY', '武器の発射または投下'],
      ['target', 'ターゲット', 'TARGET', '攻撃目標の割り当て', /ターゲット、/],
      ['commit', 'コミット', 'COMMIT', '目標の迎撃に向かう'],
      ['tally', 'タリー', 'TALLY', '目標を目視'],
      ['engaged', 'エンゲージド', 'ENGAGED', '目視範囲の空中戦に入る'],
      ['fox2', 'フォックス・ツー', 'FOX TWO', '赤外線誘導の空対空誘導弾、発射'],
      ['fox3', 'フォックス・スリー', 'FOX THREE', 'アクティブ・レーダー誘導の空対空誘導弾、発射', 0, 1]]],
    ['飛行', [
      ['onsta', 'オン・ステーション', 'ON STATION', '指定の位置に到着'],
      ['angels', 'エンジェル', 'ANGELS', '友軍機の高度（千フィート）'],
      ['joker', 'ジョーカー', 'JOKER', '離脱を始める燃料。ビンゴの手前'],
      ['bingo', 'ビンゴ', 'BINGO', '帰投に要する燃料'],
      ['winch', 'ウィンチェスター', 'WINCHESTER', '残弾なし'],
      ['rtb', 'RTB', 'RETURN TO BASE', '基地に帰投'],
      ['singer', 'シンガー', 'SINGER', '対空誘導弾の発射を探知', 0, 1],
      ['defend', 'ディフェンディング', 'DEFENDING', '脅威に対し回避機動中'],
      ['break', 'ブレイク', 'BREAK', '直ちに最大の急旋回', 0, 1]]],
    ['対潜戦', [
      ['datum', 'データム', 'DATUM', '潜水艦を最後に探知した位置'],
      ['possub', 'ポッサブ', 'POSSUB', '潜水艦の可能性あり'],
      ['probsub', 'プロブサブ', 'PROBSUB', '潜水艦の公算大'],
      ['diphot', 'ディップ、ホット', 'DIP HOT', '吊下ソーナー、探知あり', /ディップ[・、]ホット/],
      ['dipcold', 'ディップ、コールド', 'DIP COLD', '吊下ソーナー、探知なし', /ディップ[・、]コールド/]]],
    ['艦内の号令と報告', [
      ['cicd', 'CIC 指示の目標', 'CIC DESIGNATED TARGET', 'CIC（戦闘指揮所）が割り当てた目標'],
      ['zebra', '非常閉鎖', 'CONDITION ZEBRA', '艦内の扉とハッチを全て閉鎖'],
      ['aaw', 'AAW オート', 'CIWS AAW AUTO', 'CIWS の対空自動射撃'],
      ['es', 'ES 探知', 'ELECTRONIC SUPPORT', '敵の電波を探知'],
      ['ea', 'EA', 'ELECTRONIC ATTACK', '電波妨害', /EA(?= 攻撃始め|、有効)/],
      ['seek', 'シーカー波', 'SEEKER', '誘導弾が目標の捜索に用いる電波'],
      ['mint', 'マーク・インターセプト', 'MARK INTERCEPT', '対空誘導弾が目標に到達'],
      ['tkill', 'ターゲット・キル', 'TARGET KILL', '目標の撃墜を確認'],
      ['tsurv', 'ターゲット・サバイブ', 'TARGET SURVIVED', '目標は健在'],
      ['bore', '砲中弾なし', 'BORE CLEAR', '砲身に残弾なし'],
      ['plug', '遮防', 'PLUGGING', '破口を塞ぐ応急作業'],
      ['aft', '応急操舵', 'AFTER STEERING', '舵機室で直接操舵'],
      ['sec', '用具収め', 'SECURE', '戦闘配置を解除']]],
    ['着艦', [
      ['rball', 'ラジャー・ボール', 'ROGER BALL', '視認の報告を了解', 0, 1],
      ['ball', 'ボール', 'BALL', '光学着艦装置の灯火を視認', 0, 1]]]];
  // 長い語から先に探して塗りつぶす（「ディップ、ホット」を「ホット」と読まない）
  const L = G.flatMap(g => g[1]).map(q => [q[0], q[2], q[3], q[4] || new RegExp(q[1]), q[1].length]).sort((a, b) => b[4] - a[4]);
  // 文に出てくる語を、出た順に [鍵, 英語, 意味] で返す
  const find = t => { const r = []; for (const [k, e, m, x] of L) { let q; while ((q = x.exec(t))) { if (!r.some(z => z[1][0] === k)) r.push([q.index, [k, e, m]]); t = t.slice(0, q.index) + '＿'.repeat(q[0].length) + t.slice(q.index + q[0].length); } } return r.sort((a, b) => a[0] - b[0]).map(z => z[1]); };
  const list = all => G.map(([h, l]) => [h, l.filter(q => all || !q[5])]).filter(g => g[1].length);
  return { G, list, find };
})();
