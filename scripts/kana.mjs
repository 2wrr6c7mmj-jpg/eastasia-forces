// ピンインの音節の切り方と、カタカナへの写し方（運営の転写 OPS-KANA の規則。README の「名前の読み」）
// scripts/check.mjs が、運営の転写のカタカナがピンインから規則どおりに写されているかを確かめるのに使う。

/** 声調記号のある母音 → 声調の無い母音 */
const TONE = {
  'ā': 'a', 'á': 'a', 'ǎ': 'a', 'à': 'a', 'ē': 'e', 'é': 'e', 'ě': 'e', 'è': 'e', 'ī': 'i', 'í': 'i', 'ǐ': 'i', 'ì': 'i',
  'ō': 'o', 'ó': 'o', 'ǒ': 'o', 'ò': 'o', 'ū': 'u', 'ú': 'u', 'ǔ': 'u', 'ù': 'u', 'ǖ': 'ü', 'ǘ': 'ü', 'ǚ': 'ü', 'ǜ': 'ü',
};
const INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's'];
/** 声母ごとの行（鍵の順：a i u e o ya yu yo。- は使わない） */
const ROW = {
  b: 'バ ビ ブ ベ ボ ビャ ビュ ビョ', p: 'パ ピ プ ペ ポ ピャ ピュ ピョ', m: 'マ ミ ム メ モ ミャ ミュ ミョ', f: 'ファ フィ フ フェ フォ - - -',
  d: 'ダ ディ ドゥ デ ド ディア - -', t: 'タ ティ トゥ テ ト ティア - -', n: 'ナ ニ ヌ ネ ノ ニャ ニュ ニョ', l: 'ラ リ ル レ ロ リャ リュ リョ',
  g: 'ガ ギ グ ゲ ゴ - - -', k: 'カ キ ク ケ コ - - -', h: 'ハ ヒ フ ヘ ホ - - -',
  j: '- ジ - - - ジャ ジュ ジョ', q: '- チ - - - チャ チュ チョ', x: '- シ - - - シャ シュ ショ',
  zh: 'ジャ ジ ジュ ジェ ジョ - - -', ch: 'チャ チ チュ チェ チョ - - -', sh: 'シャ シ シュ シェ ショ - - -', r: 'ラ リ ル レ ロ - - -',
  z: 'ザ ズ ズ ゼ ゾ - - -', c: 'ツァ ツ ツ ツェ ツォ - - -', s: 'サ ス ス セ ソ - - -',
};
const KEYS = ['a', 'i', 'u', 'e', 'o', 'ya', 'yu', 'yo'];
/** 韻母 → [行の鍵, 後に付く仮名]。母音 1 つで終わる韻母は長音を付ける */
const FINALS = {
  a: ['a', 'ー'], o: ['o', 'ー'], e: ['o', 'ー'], i: ['i', 'ー'], u: ['u', 'ー'], 'ü': ['yu', 'ー'],
  ai: ['a', 'イ'], ei: ['e', 'イ'], ao: ['a', 'オ'], ou: ['o', 'ウ'],
  an: ['a', 'ン'], ang: ['a', 'ン'], en: ['e', 'ン'], eng: ['o', 'ン'], ong: ['o', 'ン'],
  ia: ['i', 'ア'], iao: ['ya', 'オ'], ie: ['i', 'エ'], iu: ['i', 'ウ'], ian: ['i', 'エン'], in: ['i', 'ン'], ing: ['i', 'ン'],
  iang: ['ya', 'ン'], iong: ['i', 'オン'],
  ua: ['u', 'ア'], uo: ['u', 'オ'], uai: ['u', 'アイ'], ui: ['u', 'イ'], uan: ['u', 'アン'], un: ['u', 'ン'], uang: ['u', 'アン'],
  'üan': ['yu', 'エン'], 'ün': ['yu', 'ン'], 'üe': ['yu', 'エ'],
};
/** 声母の無い音節（y・w で書くものを含む） */
const ZERO = {
  a: 'アー', o: 'オー', e: 'オー', ai: 'アイ', ei: 'エイ', ao: 'アオ', ou: 'オウ', an: 'アン', en: 'エン', ang: 'アン', eng: 'オン', er: 'アル',
  yi: 'イー', ya: 'ヤー', yo: 'ヨー', yao: 'ヤオ', ye: 'イエ', you: 'ヨウ', yan: 'イエン', yin: 'イン', ying: 'イン', yang: 'ヤン', yong: 'ヨン',
  yu: 'ユー', yue: 'ユエ', yuan: 'ユエン', yun: 'ユン',
  wu: 'ウー', wa: 'ワー', wo: 'ウォー', wai: 'ワイ', wei: 'ウェイ', wan: 'ワン', wen: 'ウェン', wang: 'ワン', weng: 'ウォン',
};
const PALATAL = new Set(['j', 'q', 'x']);

/** ピンインにある音節の一覧（声調なし。ü は lü・lüe・nü・nüe だけ書き、ju・qu・xu・yu は u で書く） */
export const SYLLABLES = new Set(`
a ai an ang ao
ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu
ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou chu chua chuai chuan chuang chui chun chuo
ci cong cou cu cuan cui cun cuo
da dai dan dang dao de dei den deng di dia dian diao die ding diu dong dou du duan dui dun duo
e ei en eng er
fa fan fang fei fen feng fo fou fu
ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo
ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo
ji jia jian jiang jiao jie jin jing jiong jiu ju juan jue jun
ka kai kan kang kao ke kei ken keng kong kou ku kua kuai kuan kuang kui kun kuo
la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lü lüe
ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu
na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nuo nü nüe
o ou
pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu
qi qia qian qiang qiao qie qin qing qiong qiu qu quan que qun
ran rang rao re ren reng ri rong rou ru rua ruan rui run ruo
sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou shu shua shuai shuan shuang shui shun shuo
si song sou su suan sui sun suo
ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo
wa wai wan wang wei wen weng wo wu
xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun
ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun
za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhei zhen zheng zhi zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo
zi zong zou zu zuan zui zun zuo
`.trim().split(/\s+/));
const NO_MEDIAL_I = new Set(['zh', 'ch', 'sh', 'r', 'z', 'c', 's', 'g', 'k', 'h', 'f']);

/** 1 音節（声調の無い小文字。ü は ü）→ カタカナ。ピンインの音節でなければ null */
export function syllableKana(s) {
  if (!SYLLABLES.has(s)) return null;
  if (ZERO[s]) return ZERO[s];
  const ini = INITIALS.find((i) => s.startsWith(i));
  if (!ini) return null;
  let fin = s.slice(ini.length);
  if (PALATAL.has(ini)) fin = fin.replace(/^u/, 'ü'); // ju・qu・xu の u は ü
  if (!FINALS[fin]) return null;
  if (PALATAL.has(ini) && !/^[iü]/.test(fin)) return null;
  if (!PALATAL.has(ini) && fin.startsWith('ü') && !(['n', 'l'].includes(ini) && ['ü', 'üe'].includes(fin))) return null;
  if (NO_MEDIAL_I.has(ini) && /^i./.test(fin)) return null;
  // h の ua 系はホア（華＝ホア、黄＝ホアン）
  if (ini === 'h' && ['ua', 'uai', 'uan', 'uang'].includes(fin)) return `ホ${FINALS[fin][1]}`;
  const [key, rest] = FINALS[fin];
  const head = ROW[ini].split(' ')[KEYS.indexOf(key)];
  return head && head !== '-' ? head + rest : null;
}

const VOWEL_START = /^[aoeāáǎàōóǒòēéěè]/;

/** 1 語（頭は大文字でもよい。声調記号つき）を音節に分ける。分けられなければ null。母音で始まる音節の前はアポストロフィで区切る */
export function splitPinyinWord(word) {
  const out = [];
  const parts = word.split("'");
  for (let p = 0; p < parts.length; p++) {
    const run = [...parts[p].toLowerCase()];
    if (!run.length) return null;
    if (p > 0 && !VOWEL_START.test(run[0])) return null; // アポストロフィの後は母音で始まる
    const n = run.length;
    const dp = Array(n + 1).fill(null);
    dp[0] = [];
    for (let i = 0; i < n; i++) {
      if (!dp[i]) continue;
      for (let j = i + 1; j <= Math.min(n, i + 6); j++) {
        const chars = run.slice(i, j);
        if (chars.filter((c) => TONE[c]).length > 1) continue; // 1 音節に声調記号は 1 つまで
        const syl = chars.map((c) => TONE[c] ?? c).join('');
        if (!syllableKana(syl)) continue;
        if (j < n && VOWEL_START.test(run[j])) continue; // 母音で始まる音節はアポストロフィで区切る
        if (!dp[j] || dp[j].length > dp[i].length + 1) dp[j] = [...dp[i], syl];
      }
    }
    if (!dp[n]) return null;
    out.push(...dp[n]);
  }
  return out;
}

/** ピンイン（語は空白で区切る。数字はそのまま）を音節に分ける。数字は 1 つの塊。分けられなければ null */
export function splitPinyin(pinyin) {
  const out = [];
  for (const t of pinyin.split(' ')) {
    if (/^[0-9]+$/.test(t)) { out.push({ digits: t }); continue; }
    const syl = splitPinyinWord(t);
    if (!syl) return null;
    out.push({ word: syl });
  }
  return out;
}

/** ピンインの音節の数（数字は数えない）。分けられなければ null */
export function syllableCount(pinyin) {
  const t = splitPinyin(pinyin);
  return t ? t.reduce((a, x) => a + (x.word ? x.word.length : 0), 0) : null;
}

/** 漢字の数（数字・かななどは数えない） */
export function hanziCount(s) {
  return [...s].filter((ch) => /\p{Script=Han}/u.test(ch)).length;
}

/**
 * ピンイン → カタカナ（運営の転写の規則）。読めなければ null。
 * 語と語の間（人名の姓と名）は中黒「・」、数字はそのまま前後に続ける（長征9号＝チャンジョン9ハオ）。
 */
export function pinyinToKana(pinyin) {
  const tokens = splitPinyin(pinyin);
  if (!tokens) return null;
  let out = '';
  let prevWord = false;
  for (const t of tokens) {
    if (t.digits) { out += t.digits; prevWord = false; continue; }
    if (prevWord) out += '・';
    out += t.word.map(syllableKana).join('');
    prevWord = true;
  }
  return out;
}

const ROMAN = { I: 'Ⅰ', II: 'Ⅱ', III: 'Ⅲ', IV: 'Ⅳ', V: 'Ⅴ' };

/**
 * NATO 名（声調の無いピンインのつづり。例：Jiangkai III・Wuhu-B・Dahua-II）→ カタカナ（「級」は付けない）。
 * ローマ数字は 1 文字のローマ数字（Ⅰ・Ⅱ・Ⅲ）、終わりの英大文字 1 字はそのまま。読めなければ null
 */
export function natoToKana(nato) {
  let out = '';
  for (const t of nato.split(/[ -]/)) {
    if (ROMAN[t]) { out += ROMAN[t]; continue; }
    if (/^[A-Z]$/.test(t)) { out += t; continue; }
    const syl = splitPinyinWord(t);
    if (!syl) return null;
    out += syl.map(syllableKana).join('');
  }
  return out;
}
