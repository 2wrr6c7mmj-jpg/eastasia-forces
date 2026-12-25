// データの形（スキーマ）と参照の整合を確かめる。
// 使い方：node scripts/check.mjs [データの置き場 ...]（省略時は data と examples）
// 置き場の名が data のものは公開データとして、見本の値の紛れ込みも確かめる。
// GitHub Actions の中では誤りを ::error、注意を ::warning の注釈でも出す。
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative, dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { pinyinToKana, natoToKana, splitPinyin, syllableCount, hanziCount } from './kana.mjs';
import { isPdfUrl, isDirectImageUrl } from './fetch-images.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_DIR = join(ROOT, 'schema');

// データの種類 → ファイル名とスキーマ
export const KINDS = {
  sources: { file: 'sources.json', schema: 'sources.schema.json' },
  shipTypes: { file: 'vocab/ship-types.json', schema: 'ship-types.schema.json' },
  classes: { file: 'classes.json', schema: 'classes.schema.json' },
  ships: { file: 'ships.json', schema: 'ships.schema.json' },
  units: { file: 'units.json', schema: 'units.schema.json' },
  places: { file: 'places.json', schema: 'places.schema.json' },
  events: { file: 'events.json', schema: 'events.schema.json' },
  equipment: { file: 'equipment.json', schema: 'equipment.schema.json' },
  aircraft: { file: 'aircraft.json', schema: 'aircraft.schema.json' },
  media: { file: 'media.json', schema: 'media.schema.json' },
};

/** 艦級の解説：国ごとのファイル（articles/<国>.json）。艦級の ID → 節の並び。装備の解説は articles/equipment.json の 1 つ */
export const ARTICLE_DIR = 'articles';
export const ARTICLE_SCHEMA = 'articles.schema.json';
export const ARTICLE_FILE_RE = /^([A-Z]{2})\.json$/;
/** 解説の 1 節目の名と、長さの上限（文字の数。1 節・1 艦級の全体） */
export const ARTICLE_LEAD = '概要';
/** 装備の解説のファイルの名（.json を除く）。読んだ data では articles.equipment */
export const ARTICLE_EQ = 'equipment';
/** 航空機の解説のファイルの名（.json を除く） */
export const ARTICLE_AC = 'aircraft';
/** 名前の由来の節（あれば 2 節目） */
export const ARTICLE_ORIGIN = '名前の由来';
export const ARTICLE_LIMITS = { section: 600, total: 2500 };
/** 文字の数（サロゲートの組は 1 字） */
export const charCount = (s) => [...String(s)].length;

const ROW_KINDS = ['classes', 'ships', 'units', 'places', 'events', 'equipment', 'aircraft'];

/**
 * 一覧の項目（1 claim が 1 項目。item で同じ項目をまとめる）。
 * ここに無い項目は 1 つの値（履歴の項目は from / to で期間ごとの値）を持つ。
 */
export const LIST_FIELDS = new Set([
  'classes/armament',
  'classes/sensors/radar',
  'classes/sensors/sonar',
  'classes/sensors/ew',
  'classes/sensors/fire_control',
  'classes/aircraft',
  'classes/aviation_facilities',
  'classes/boats',
  'classes/capacity',
  'classes/builders',
  'classes/specs/range',
  'units/mission',
  'equipment/names',
  'equipment/name_reading',
  'aircraft/names',
  'aircraft/operators',
  'aircraft/name_reading',
  'aircraft/armament',
  'aircraft/sensors',
  'aircraft/variants',
]);

/** 履歴の項目（from / to で期間ごとの値） */
export const HISTORY_FIELDS = {
  classes: ['status'],
  ships: ['hull_numbers', 'name_local', 'name_latin', 'name_ja', 'name_ja_kana', 'status', 'unit', 'homeport'],
  units: ['name_ja', 'name_ja_kana', 'name_local', 'name_en', 'parent', 'garrison'],
};

// 参照の項目 → 先の種類
const REF_FIELDS = {
  classes: { variant_of: 'classes', builders: 'places' },
  ships: { class: 'classes', unit: 'units', homeport: 'places', builder: 'places' },
  units: { parent: 'units', garrison: 'places' },
  places: { part_of: 'places' },
  equipment: { variant_of: 'equipment', fire_control_radar: 'equipment' },
};

/** 装備の種類（equipment.json の kind） */
export const WEAPON_KINDS = ['sam', 'asm', 'ballistic', 'asw_weapon', 'torpedo', 'gun', 'ciws', 'vls', 'launcher', 'mine', 'mcm', 'laser', 'decoy', 'other'];
export const SENSOR_KINDS = ['radar_search', 'radar_fc', 'radar_nav', 'sonar', 'ew', 'decoy', 'mcm', 'eo', 'fcs', 'other'];
/** 艦級の claim の側 → 参照してよい装備の種類 */
export const EQUIPMENT_KINDS_FOR = {
  armament: WEAPON_KINDS,
  'sensors.radar': ['radar_search', 'radar_fc', 'radar_nav', 'eo', 'other'],
  'sensors.sonar': ['sonar', 'mcm', 'fcs', 'other'],
  'sensors.ew': ['ew', 'decoy', 'eo', 'other'],
  'sensors.fire_control': ['radar_fc', 'radar_search', 'eo', 'fcs'],
};
/** 艦載型でない数字の札（role に含める語）。札の無い値は艦載型（または型を分けない）の数字と読む */
export const NON_SHIPBORNE_LABELS = ['陸上型', '輸出型', '空中発射型'];
/** 札の語の書き違い（「陸上」「輸出」「空中発射」のあとに「型」が無い） */
export const LABEL_STEM_RE = /(陸上|輸出|空中発射)(?!型)/;
/** 整数でなければならない性能の項目 */
export const INTEGER_PERF = ['barrels', 'per_mount', 'tubes', 'tracks', 'rounds', 'rounds_per_cell', 'cells_per_module', 'elements'];
/** 帯域の記号：NATO の帯（A〜M）と IEEE の帯 */
export const BAND_LETTERS = {
  nato: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M'],
  ieee: ['HF', 'VHF', 'UHF', 'L', 'S', 'C', 'X', 'Ku', 'K', 'Ka', 'V', 'W'],
};

// 順序が決まっている日付（前 ≦ 後）
const SHIP_DATE_ORDER = ['laid_down', 'launched', 'commissioned', 'decommissioned'];

let ajvCache;
function getAjv() {
  if (ajvCache) return ajvCache;
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  for (const f of readdirSync(SCHEMA_DIR).filter((n) => n.endsWith('.schema.json'))) {
    ajv.addSchema(JSON.parse(readFileSync(join(SCHEMA_DIR, f), 'utf8')));
  }
  ajvCache = ajv;
  return ajv;
}

/** データの置き場から全種類を読む。ファイルが無い種類は空の配列。 */
export function loadData(dir) {
  const data = {};
  const files = {};
  const errors = [];
  if (!existsSync(dir)) {
    errors.push({ file: dir, path: '', message: 'データの置き場が無い' });
    return { data, files, errors };
  }
  for (const [kind, { file }] of Object.entries(KINDS)) {
    let path = join(dir, file);
    // 艦種の語彙は全体で 1 つ。置き場に無ければ data/ のものを使う
    if (kind === 'shipTypes' && !existsSync(path)) path = join(ROOT, 'data', file);
    files[kind] = relative(ROOT, path) || path;
    if (!existsSync(path)) {
      data[kind] = [];
      continue;
    }
    try {
      data[kind] = JSON.parse(readFileSync(path, 'utf8'));
    } catch (e) {
      errors.push({ file: files[kind], path: '', message: `JSON として読めない：${e.message}` });
      data[kind] = [];
    }
  }
  // 艦級の解説：articles/ の下の <国>.json をすべて読む（置き場が無ければ解説なし）
  data.articles = {};
  const adir = join(dir, ARTICLE_DIR);
  if (existsSync(adir)) {
    for (const name of readdirSync(adir).sort()) {
      const file = relative(ROOT, join(adir, name)) || join(adir, name);
      const m = name === `${ARTICLE_EQ}.json` ? [name, ARTICLE_EQ] : name === `${ARTICLE_AC}.json` ? [name, ARTICLE_AC] : ARTICLE_FILE_RE.exec(name);
      if (!m) {
        errors.push({ file, path: '', message: `解説のファイル名は <国>.json（例：CN.json）か equipment.json・aircraft.json：${name}` });
        continue;
      }
      try {
        data.articles[m[1]] = JSON.parse(readFileSync(join(adir, name), 'utf8'));
      } catch (e) {
        errors.push({ file, path: '', message: `JSON として読めない：${e.message}` });
      }
    }
  }
  return { data, files, errors };
}

/** 解説のファイルの名（誤りの文に出す）。置き場が分かればそこからの道筋 */
const articleFile = (files, country) => `${files.sources ? dirname(files.sources) : ''}${files.sources ? '/' : ''}${ARTICLE_DIR}/${country}.json`;

// ---- 日付 ----
// 期間は from を含み、to を含まない（to は「当てはまらなくなった時」）。
// 年だけ・年月だけの日付は、その期間のはじめ（2021 → 2021-01-01）として比べる。

const DATE_RE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

/**
 * parent を持たなくてよい最上位の部隊（ID で決める）。中国は中央軍事委員会と海軍、ほかの国は海軍
 * （日本の海上自衛隊・台湾の海軍・韓国の海軍・北朝鮮の海軍・ロシアの海軍・米国の海軍）
 */
export const TOP_UNITS = [
  'CN-unit-cmc',
  'CN-unit-plan',
  'CN-unit-ccg',
  'CN-unit-militia',
  'CN-unit-gov',
  'JP-unit-jmsdf',
  'TW-unit-rocn',
  'KR-unit-rokn',
  'KP-unit-kpn',
  'RU-unit-vmf',
  'US-unit-usn',
];
/** 場所の座標に使える出典（運営の観測） */
export const COORD_SOURCES = ['EST-OBS'];
const CONF_RANK = { low: 0, medium: 1, high: 2 };

/**
 * 諸元の値の上限（単位の書き違いを弾くため。どの艦でもありえない大きさ）。
 * 排水量の項目は displacement で、出力・航続は別に見る
 */
export const SPEC_LIMITS = {
  displacement: 200000,
  length_m: 500,
  beam_m: 100,
  draft_m: 30,
  speed_kn: 100,
  speed_surfaced_kn: 50,
  speed_submerged_kn: 50,
  test_depth_m: 1500,
  crew: 10000,
  crew_air: 10000,
  crew_staff: 10000,
  troops: 10000,
  endurance_days: 365,
};
/**
 * 艦種ごとの速力（speed_kn）の上限（超えれば注意）。LCAC・ミサイル艇は高い。
 * 沿海域戦闘艦（LCS）と、双胴のコルベット（台湾の沱江級 45 kn）も 40 kn を超える
 */
export const TYPE_SPEED_LIMITS = { default: 40, PTG: 60, LCAC: 100, LCS: 50, FFL: 50 };
/** 全長 ÷ 全幅 の範囲（外れれば注意）。LCAC は 2 前後、細長い艦で 10 前後 */
export const LENGTH_BEAM_RATIO = { min: 1.5, max: 15 };
/** 排水量（t）÷ 全長（m）³ の範囲（外れれば注意）。いまの data は 0.0015〜0.0103 */
export const DISPLACEMENT_LENGTH_RATIO = { min: 0.0007, max: 0.015 };
/** 運営の推定の出典（これだけに拠る claim は high にしない）。まとめ（ZH-MISC など）や観測（EST-OBS）は含めない */
export const ESTIMATE_SOURCES = ['EST-OPS', 'OPS-KANA'];
/** 運営の転写（ピンイン準拠）。この出典の読みはピンインから規則どおりに写したものでなければならない */
export const KANA_SOURCE = 'OPS-KANA';
/** 慣用の読みを使ってよい地名（艦名 → 慣用のカタカナ）。ここに無い艦名は規則の形 */
export const CUSTOM_READINGS = {
  '青島': 'チンタオ', '哈爾浜': 'ハルビン', '廈門': 'アモイ', '斉斉哈爾': 'チチハル', '烏魯木斉': 'ウルムチ',
  '呼和浩特': 'フフホト', '拉薩': 'ラサ', '日喀則': 'シガツェ', '鄂爾多斯': 'オルドス', '巴彦淖爾': 'バヤンノール',
};
/** 装備の中国名の系統名（name_reading の of）。名前の頭が「系統名」か「系統名-」の形 */
export const READING_SERIES = ['海紅旗', '紅旗', '鷹撃', '長剣', '巨浪', '魚', '長纓', '金盾', '海之星', '海鷹', '神眼', '海鷗'];
/** これだけに拠る claim を high にしない出典（古い版で、いまの URL からは消えた。控えで読んだ） */
export const NO_HIGH_SOURCES = ['MOD-WP2018'];
/** 出力：MW でこれより大きい値、kW・hp などでこれより小さい値は単位の書き違い */
export const POWER_MW_MAX = 1000;
export const POWER_SMALL_MIN = 100;
/** 航続の上限 */
export const RANGE_LIMITS = { nmi: 50000, km: 100000 };
/** 排水量の順（前 ≦ 後） */
export const DISPLACEMENT_ORDERS = [
  ['displacement_light_t', 'displacement_standard_t', 'displacement_normal_t', 'displacement_full_t'],
  ['displacement_surfaced_t', 'displacement_submerged_t'],
];

/**
 * 装備などの名前に紛れた数の書き方：×3・x3、8 連装・四連装・6 連、112 セル、7 砲身、48 発、括弧の中だけの数（「（48）」）。
 * 単装は数の語として扱わない（per_mount: 1 と名前の「単装」は両方あってよい）。「発射機」「発射筒」の「発」は数の「発」でない
 */
export const COUNT_IN_NAME_RE = /[×✕]\s*[0-9０-９一二三四五六七八九十]|(?:^|[^A-Za-z0-9/-])[xX]\s*[0-9]|[0-9０-９一二三四五六七八九十]\s*(連装|連|セル|砲身|発(?!射))|[（(]\s*[0-9０-９]+\s*[）)]/;
/** 艦級の装備の一覧の項目（[項目名, claim の配列]）。値は name を持つ */
export function equipmentLists(c) {
  const out = [];
  for (const f of ['armament', 'aircraft', 'aviation_facilities', 'boats', 'capacity']) if (c[f]) out.push([f, c[f]]);
  for (const [k, v] of Object.entries(c.sensors ?? {})) out.push([`sensors.${k}`, v]);
  return out;
}

/**
 * 写真の利用条件の許可リスト（media.json の license.code → 条文の URL の形と、credit に書く名前）。
 * これ以外の利用条件は誤り。CC の版は記号・URL・credit でそろえる
 */
export const MEDIA_LICENSES = {
  'PD-USGov': { url: /^https:\/\/www\.law\.cornell\.edu\/uscode\/text\/17\/105$/, label: 'パブリックドメイン' },
  'PD-self': { url: /^https:\/\/commons\.wikimedia\.org\/wiki\/File:\S+$/, label: 'パブリックドメイン' },
  'CC0-1.0': { url: /^https:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0\/(deed\.[a-z-]+)?$/, label: 'CC0' },
  'PDL-1.0': { url: /^https:\/\/www\.digital\.go\.jp\/resources\/open_data\/public_data_license_v1\.0$/, label: 'PDL1.0' },
  'GSTOU-2.0': { url: /^https:\/\/www\.kantei\.go\.jp\/jp\/singi\/it2\/densi\/kettei\/gl2_betten_1\.pdf$/, label: '政府標準利用規約（第2.0版）' },
  'OGL-UK-3.0': { url: /^https:\/\/www\.nationalarchives\.gov\.uk\/doc\/open-government-licence\/version\/3\/$/, label: 'Open Government Licence v3.0' },
  'OGDL-TW-1.0': { url: /^https:\/\/data\.gov\.tw\/license$/, label: '政府資料開放授權條款－第1版' },
};
for (const v of ['1.0', '2.0', '2.5', '3.0', '4.0']) {
  const re = v.replace('.', '\\.');
  MEDIA_LICENSES[`CC-BY-${v}`] = { url: new RegExp(`^https://creativecommons\\.org/licenses/by/${re}/(deed\\.[a-z-]+)?$`), label: `CC BY ${v}` };
  MEDIA_LICENSES[`CC-BY-SA-${v}`] = { url: new RegExp(`^https://creativecommons\\.org/licenses/by-sa/${re}/(deed\\.[a-z-]+)?$`), label: `CC BY-SA ${v}` };
}
/** Commons のファイルの頁と画像の URL の頭 */
const COMMONS_PAGE = 'https://commons.wikimedia.org/wiki/File:';
const COMMONS_UPLOAD_RE = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/([^/]+)$/;
/** PDF の中の写真（pdf_image）を取りに行ける先：統合幕僚監部の発表の PDF。決まりは取り込み（scripts/fetch-images.mjs の isPdfUrl）と同じ 1 つ */
export const isMediaPdfUrl = isPdfUrl;
/** PDF の中の写真の作者（いまは統幕だけ） */
export const MEDIA_PDF_AUTHOR = '防衛省統合幕僚監部';
/** CC BY・CC BY-SA（作者の名を credit に書く利用条件） */
const CC_BY_RE = /^CC-BY(?:-SA)?-[0-9.]+$/;

/** 名前の項目（name_ja・name_latin など）で使える role */
export const NAME_ROLES = ['旧名'];

/** 年だけ・年月だけの日付も含め、暦として正しいか */
export function isRealDate(s) {
  const m = DATE_RE.exec(s);
  if (!m) return false;
  const [, y, mo, d] = m;
  if (mo && (+mo < 1 || +mo > 12)) return false;
  if (d) {
    const last = new Date(Date.UTC(+y, +mo, 0)).getUTCDate();
    if (+d < 1 || +d > last) return false;
  }
  return true;
}

/** 日付のいちばん早い読み（2021 → 2021-01-01） */
export function lowerBound(s) {
  const [y, mo = '01', d = '01'] = s.split('-');
  return `${y}-${mo}-${d}`;
}
/** 日付のいちばん遅い読み（2021 → 2021-12-31） */
export function upperBound(s) {
  const [y, mo, d] = s.split('-');
  if (d) return s;
  if (mo) return `${y}-${mo}-${String(new Date(Date.UTC(+y, +mo, 0)).getUTCDate()).padStart(2, '0')}`;
  return `${y}-12-31`;
}

/**
 * 日付の claim のありうるいちばん早い日・遅い日。
 * v は日付か幅 {min, max}。qualifier は日付では max＝以前、min＝以後、approx＝頃（前後 1 年に広げる）。
 */
export function dateRange(claim) {
  const v = claim.v;
  let low = lowerBound(typeof v === 'string' ? v : v.min);
  let high = upperBound(typeof v === 'string' ? v : v.max);
  if (claim.qualifier === 'max') low = '0000-01-01';
  if (claim.qualifier === 'min') high = '9999-12-31';
  if (claim.qualifier === 'approx') {
    low = `${String(+low.slice(0, 4) - 1).padStart(4, '0')}${low.slice(4)}`;
    high = `${String(+high.slice(0, 4) + 1).padStart(4, '0')}${high.slice(4)}`;
  }
  return { low, high };
}
/**
 * 期間の端（from / to）のいちばん早い読み lo と遅い読み hi。
 * 日付なら、その期間のはじめ（2021 → 2021-01-01）を lo・hi とする。幅 {min, max} なら min のはじめと max の終わり
 */
export function periodEdge(d, qualifier) {
  if (qualifier === 'approx') {
    // 頃：文字どおり前後 1 年。年だけなら前年 1 月 1 日〜翌年 12 月 31 日、年月だけなら同じ月の前後 1 年
    const [a, b] = typeof d === 'string' ? [d, d] : [d.min, d.max];
    return { lo: shiftYear(lowerBound(a), -1), hi: shiftYear(upperBound(b), 1) };
  }
  const e = typeof d === 'string' ? { lo: lowerBound(d), hi: lowerBound(d) } : { lo: lowerBound(d.min), hi: upperBound(d.max) };
  return withQualifier(e, qualifier);
}
const shiftYear = (s, n) => `${String(+s.slice(0, 4) + n).padStart(4, '0')}${s.slice(4)}`;
/**
 * 端に qualifier を掛ける（日付の順序の確かめ dateRange と同じ扱い）。
 * max（以前）は早い側が分からない、min（以後）は遅い側が分からない（approx は periodEdge で扱う）
 */
function withQualifier(e, qualifier) {
  if (qualifier === 'max') return { lo: '0000-01-01', hi: e.hi };
  if (qualifier === 'min') return { lo: e.lo, hi: '9999-12-31' };
  return e;
}
/** claim の from の端。状態・艦番号などの履歴の claim の qualifier は from に掛かる */
const fromEdge = (c) => periodEdge(c.from, c.qualifier);
/** claim の to の端（qualifier は掛からない） */
const toEdge = (c) => periodEdge(c.to);
/** 日付の claim（進水・就役など）の v の端。qualifier は v に掛かる */
const dateEdge = (c) => periodEdge(c.v, c.qualifier);

// ---- claim のまとまり ----

/**
 * claim の配列を「1 つの値のまとまり」に分ける。
 * - 一覧の項目：item ごと（item が無ければ claim ごとに別の項目）
 * - どの項目も：role・期間（from / to）が違えば別のまとまり（両方正しい値）
 * - 一覧の項目の選択の組（choice）：option が違えば別のまとまり。同じ choice では option ごとに 1 つだけが当てはまる
 *   （choiceOptions で組ごとの積み方を読む）
 * 同じまとまりの中で v が 2 つ以上あれば、出典どうしで値が割れている（split）。
 */
export function claimGroups(claims, { list = false, compatible = (a, b) => a === b } = {}) {
  const groups = new Map();
  claims.forEach((c, i) => {
    const item = list ? (c.item ?? `#${i}`) : '';
    // 選択の組（choice）の中で積み方（option）が違えば、どちらか一方だけが当てはまる別の値（割れではない）
    const key = JSON.stringify([item, c.role ?? '', c.from ?? '', c.to ?? '', c.choice ?? '', c.option ?? '']);
    if (!groups.has(key)) {
      groups.set(key, { item: c.item, role: c.role, from: c.from, to: c.to, choice: c.choice, option: c.option, claims: [] });
    }
    groups.get(key).claims.push(c);
  });
  return [...groups.values()].map((g) => {
    // 合わない値の組（compatible で合うとみなす組は割れにしない。所属なら部隊のツリーの上下）
    const values = [...new Set(g.claims.map((c) => JSON.stringify(c.v)))].map((v) => JSON.parse(v));
    const conflicts = [];
    for (let a = 0; a < values.length; a++) {
      for (let b = a + 1; b < values.length; b++) {
        if (!compatible(values[a], values[b])) conflicts.push([values[a], values[b]]);
      }
    }
    return { ...g, split: conflicts.length > 0, conflicts };
  });
}

/**
 * 一覧の claim の選択の組を読む。choice → option → その積み方の claim の配列。
 * 同じ choice では option のどれか 1 つだけが当てはまる（同じ option の claim は合わせて 1 つの積み方）
 */
export function choiceOptions(claims) {
  const out = new Map();
  for (const c of claims) {
    if (c.choice === undefined) continue;
    if (!out.has(c.choice)) out.set(c.choice, new Map());
    const opts = out.get(c.choice);
    if (!opts.has(c.option)) opts.set(c.option, []);
    opts.get(c.option).push(c);
  }
  return out;
}

/** 部隊の上の部隊をすべて（parent の claim をどれもたどって）集める。自分は含まない */
export function unitAncestors(units, id) {
  const byId = new Map(units.map((u) => [u.id, u]));
  const seen = new Set();
  const stack = [id];
  while (stack.length) {
    const u = byId.get(stack.pop());
    for (const c of u?.parent ?? []) {
      if (!seen.has(c.v) && c.v !== id) { seen.add(c.v); stack.push(c.v); }
    }
  }
  return seen;
}

/**
 * 所属の値どうしが合うか。部隊のツリーの上下にある値（北部戦区海軍と、その下の護衛艦第11支隊）は
 * 細かさが違うだけで、割れではない
 */
export function unitCompatible(units) {
  const cache = new Map();
  const anc = (id) => {
    if (!cache.has(id)) cache.set(id, unitAncestors(units, id));
    return cache.get(id);
  };
  return (a, b) => a === b || anc(a).has(b) || anc(b).has(a);
}

// ---- 走査 ----

/** 値を深さ優先でたどり、(値, JSON ポインタ, 配列の添字を除いた項目の道筋) を渡す */
function walk(node, ptr, field, fn) {
  fn(node, ptr, field);
  if (Array.isArray(node)) node.forEach((x, i) => walk(x, `${ptr}/${i}`, field, fn));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) walk(v, `${ptr}/${k}`, `${field}/${k}`, fn);
  }
}

function isClaim(node) {
  return node && typeof node === 'object' && !Array.isArray(node) && 'v' in node && 'src' in node && 'conf' in node;
}

/** 日本時間（Asia/Tokyo）の今日（YYYY-MM-DD）。UTC だと日本時間 0〜9 時に今日の日付が未来になる */
export function todayInTokyo(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(date);
}

// 見本・架空の値の目印（公開データに入れない）
const EXAMPLE_HOST_RE = /^https?:\/\/([^/]*\.)?(example\.(com|org|net)|[^/]*\.(invalid|example|test))(\/|:|$)/i;

/**
 * 全種類のデータを確かめ、誤り（errors）と注意（warnings）を返す。
 * options.today：未来の日付を確かめる基準の日（YYYY-MM-DD。既定は日本時間の今日）
 * options.publish：公開データとして、見本の値の紛れ込みも確かめる
 */
export function checkData(data, files = {}, options = {}) {
  const now = options.today ?? todayInTokyo();
  const errors = [];
  const warnings = [];
  const fileOf = (kind) => files[kind] ?? KINDS[kind].file;
  const err = (kind, path, message) => errors.push({ file: fileOf(kind), path, message });
  const warn = (kind, path, message) => warnings.push({ file: fileOf(kind), path, message });

  data = { aircraft: [], ...data }; // 航空機の無い置き場・試験の組でも動く

  // 1. 形（スキーマ）。形が崩れていたら参照の確かめはしない
  const ajv = getAjv();
  for (const [kind, { schema }] of Object.entries(KINDS)) {
    const validate = ajv.getSchema(schema);
    if (!validate(data[kind])) {
      for (const e of validate.errors) {
        const extra = e.params?.additionalProperty ?? e.params?.unevaluatedProperty ?? e.params?.missingProperty;
        err(kind, e.instancePath, `形が違う：${e.message}${extra ? `（${extra}）` : ''}`);
      }
    }
  }
  const articles = data.articles ?? {};
  const validateArticles = ajv.getSchema(ARTICLE_SCHEMA);
  for (const [country, a] of Object.entries(articles)) {
    if (!validateArticles(a)) {
      for (const e of validateArticles.errors) {
        const extra = e.params?.additionalProperty ?? e.params?.missingProperty ?? e.params?.propertyName;
        errors.push({ file: articleFile(files, country), path: e.instancePath, message: `形が違う：${e.message}${extra ? `（${extra}）` : ''}` });
      }
    }
  }
  if (errors.length) return { errors, warnings };

  // 2. 出典：記号が重ならない、取得日が暦としてありえて未来でない
  const sourceIds = new Set();
  data.sources.forEach((s, i) => {
    if (sourceIds.has(s.id)) err('sources', `/${i}/id`, `出典の記号が重なる：${s.id}`);
    sourceIds.add(s.id);
    if (!isRealDate(s.retrieved)) err('sources', `/${i}/retrieved`, `ありえない日付：${s.retrieved}`);
    else if (s.retrieved > now) err('sources', `/${i}/retrieved`, `未来の日付：${s.retrieved}`);
  });

  // 3. 艦種の記号が重ならない。区分は戦闘艦艇（combatant）→ 補助艦艇（auxiliary）→ 海警（coast_guard）→ 海上民兵（militia）→ 公船（government）の順
  const typeCodes = new Set();
  const CATS = [['combatant', '戦闘艦艇'], ['auxiliary', '補助艦艇'], ['coast_guard', '海警'], ['militia', '海上民兵'], ['government', '公船']];
  const firstOf = new Map();
  data.shipTypes.forEach((t, i) => {
    if (typeCodes.has(t.code)) err('shipTypes', `/${i}/code`, `艦種の記号が重なる：${t.code}`);
    typeCodes.add(t.code);
    const at = CATS.findIndex(([k]) => k === t.category);
    const later = CATS.slice(at + 1).find(([k]) => firstOf.has(k));
    if (later) err('shipTypes', `/${i}/category`, `${CATS[at][1]}の ${t.code} が${later[1]}（${firstOf.get(later[0])} から）の後にある`);
    if (!firstOf.has(t.category)) firstOf.set(t.category, t.code);
  });
  // 海警・海上民兵・公船の艦種は同じ名の軍種の艦級だけが、ほかの艦種はそのどれでもない艦級だけが使う
  const OWN = ['coast_guard', 'militia', 'government'];
  const own = (s) => (OWN.includes(s) ? s : '');
  const catOf = new Map(data.shipTypes.map((t) => [t.code, t.category]));
  data.classes.forEach((c, i) => {
    (c.type ?? []).forEach((t, j) => {
      if (catOf.has(t.v) && own(catOf.get(t.v)) !== own(c.service)) err('classes', `/${i}/type/${j}/v`, `艦種 ${t.v} の区分と軍種（${c.service}）が合わない：${c.id}`);
    });
  });

  // 4. ID が全体で重ならず、接頭辞の国が country と合う
  const ids = new Map(); // id → kind
  const rowsById = new Map();
  for (const kind of ROW_KINDS) {
    data[kind].forEach((row, i) => {
      if (ids.has(row.id)) err(kind, `/${i}/id`, `ID が重なる：${row.id}`);
      ids.set(row.id, kind);
      rowsById.set(row.id, row);
      const prefix = row.id.split('-')[0];
      if (prefix !== row.country) err(kind, `/${i}/id`, `ID の国（${prefix}）が country（${row.country}）と違う`);
    });
  }

  const usedSources = new Set();

  // 5〜10. 全部の行をたどる
  for (const kind of ROW_KINDS) {
    data[kind].forEach((row, i) => {
      walk(row, `/${i}`, kind, (node, ptr, field) => {
        // 5. 出典の記号が出典の表にある
        if (node && typeof node === 'object' && Array.isArray(node.src)) {
          for (const s of node.src) {
            usedSources.add(s);
            if (!sourceIds.has(s)) err(kind, `${ptr}/src`, `出典の表に無い記号：${s}`);
          }
        }
        // 6. 幅のある値は min ≦ max
        if (node && typeof node === 'object' && typeof node.min === 'number' && typeof node.max === 'number') {
          if (node.min > node.max) err(kind, ptr, `幅の min（${node.min}）が max（${node.max}）より大きい`);
        }
        if (node && typeof node === 'object' && typeof node.min === 'string' && typeof node.max === 'string'
          && DATE_RE.test(node.min) && DATE_RE.test(node.max) && lowerBound(node.min) > lowerBound(node.max)) {
          err(kind, ptr, `日付の幅の min（${node.min}）が max（${node.max}）より後`);
        }
        if (isClaim(node)) {
          // 7. from ≦ to（from は含み、to は含まない）
          if (node.from && node.to && fromEdge(node).lo > toEdge(node).hi) {
            err(kind, ptr, `from（${JSON.stringify(node.from)}）が to（${JSON.stringify(node.to)}）より後`);
          }
          // 7b. from・to の幅 {min, max} と qualifier を併せて使わない（どちらで幅を表すかが決まらない）
          if (node.qualifier && [node.from, node.to].some((d) => d && typeof d === 'object')) {
            err(kind, `${ptr}/qualifier`, 'from・to の幅 {min, max} と qualifier を併せて使わない');
          }
          // 7b'. 日付の項目の v でも、幅 {min, max} と qualifier を併せて使わない
          if (node.qualifier && node.v && typeof node.v === 'object' && typeof node.v.min === 'string' && DATE_RE.test(node.v.min)) {
            err(kind, `${ptr}/qualifier`, '日付の幅 {min, max} と qualifier を併せて使わない');
          }
          const isNameField = /\/name_[a-z_]+$/.test(field);
          // 7d. 名前の項目で使える role は決まった語だけ
          if (isNameField && node.role !== undefined && !NAME_ROLES.includes(node.role)) {
            err(kind, `${ptr}/role`, `名前の項目で使える role は ${NAME_ROLES.map((r) => `"${r}"`).join('・')} だけ：${JSON.stringify(node.role)}`);
          }
          // 7e. note が「旧名」で始まるのに role が無ければ、付け忘れかもしれないので注意（旧名の判定は role でする）
          if (isNameField && node.note?.startsWith('旧名') && node.role !== '旧名') {
            warn(kind, `${ptr}`, `note は旧名なのに role: "旧名" が無い（付け忘れなら role を足す）：${JSON.stringify(node.v)}`);
          }
          // 7c. role: "旧名" は名前の項目（name_ja・name_latin など）でだけ使う
          if (node.role === '旧名' && !isNameField) {
            err(kind, `${ptr}/role`, `role: "旧名" は名前の項目でだけ使う（${field.split('/').slice(1).join('.')}）`);
          }
          // 8. item は一覧の項目だけで使う
          if (node.item !== undefined && !LIST_FIELDS.has(field)) {
            err(kind, `${ptr}/item`,
              `item は一覧の項目だけで使う（${field.split('/').slice(1).join('.')} は 1 つの値の項目。両方正しい値は role で分ける）`);
          }
          // 8b. choice・option（「A または B」の選択の組）は一覧の項目だけで使う
          if (node.choice !== undefined && !LIST_FIELDS.has(field)) {
            err(kind, `${ptr}/choice`, `choice・option は一覧の項目だけで使う（${field.split('/').slice(1).join('.')}）`);
          }
          // 9. 参照（〇〇-cls- など）の先がある
          if (typeof node.v === 'string' && /^[A-Z]{2}-(cls|ship|unit|place|evt|eq)-/.test(node.v)) {
            if (!ids.has(node.v)) err(kind, `${ptr}/v`, `参照の先が無い：${node.v}`);
          }
        }
        // 10. 暦として正しい日付（2 月 30 日などを弾く）。asof は未来でない
        if (typeof node === 'string' && DATE_RE.test(node) && /\/(v|asof|from|to|date|date_end|(v|from|to)\/(min|max))$/.test(ptr)) {
          if (!isRealDate(node)) err(kind, ptr, `ありえない日付：${node}`);
          else if (ptr.endsWith('/asof') && lowerBound(node) > now) err(kind, ptr, `asof が未来の日付：${node}`);
        }
      });
    });
  }

  // 11. 艦種の記号が語彙にある
  data.classes.forEach((c, i) => {
    c.type.forEach((t, j) => {
      if (!typeCodes.has(t.v)) err('classes', `/${i}/type/${j}/v`, `艦種の語彙に無い記号：${t.v}`);
    });
  });

  // 12. 活動の参照の先がある
  data.events.forEach((e, i) => {
    for (const key of ['ships', 'units', 'places']) {
      (e[key] ?? []).forEach((id, j) => {
        if (!ids.has(id)) err('events', `/${i}/${key}/${j}`, `参照の先が無い：${id}`);
      });
    }
    if (e.date_end && lowerBound(e.date) > lowerBound(e.date_end)) {
      err('events', `/${i}`, `date（${e.date}）が date_end（${e.date_end}）より後`);
    }
  });

  // 13. 参照の種類が合う（形で縛っているが、ID の種類でも確かめる）。建造所は造船所を指す
  for (const [kind, fields] of Object.entries(REF_FIELDS)) {
    data[kind].forEach((row, i) => {
      for (const [key, want] of Object.entries(fields)) {
        (row[key] ?? []).forEach((c, j) => {
          if (!ids.has(c.v)) return;
          const got = ids.get(c.v);
          if (got !== want) err(kind, `/${i}/${key}/${j}/v`, `参照の種類が違う：${c.v} は ${got}`);
          if (key === 'variant_of' && c.v === row.id) err(kind, `/${i}/${key}/${j}/v`, `自分自身を元の${kind === 'equipment' ? '装備' : '艦級'}にしている`);
          if ((key === 'builder' || key === 'builders') && got === 'places') {
            const place = rowsById.get(c.v);
            if (!place.kind) {
              warn(kind, `/${i}/${key}/${j}/v`, `建造所が kind の無い場所を指す（kind: shipyard を付ける）：${c.v}`);
            } else if (!place.kind.some((k) => k.v === 'shipyard')) {
              warn(kind, `/${i}/${key}/${j}/v`, `建造所が造船所（kind: shipyard）でない場所を指す：${c.v}`);
            }
          }
        });
      }
    });
  }

  // 13b. 個艦の所属（unit）の部隊は同じ国で、軍種が個艦と同じか統合（joint）。母港は同じ国の場所。
  //      部隊の上の部隊（parent）は同じ国で、自分自身を指さない。最上位（TOP_UNITS）でない部隊は parent を持つ
  data.ships.forEach((s, i) => {
    (s.unit ?? []).forEach((c, j) => {
      const u = rowsById.get(c.v);
      if (!u || ids.get(c.v) !== 'units') return;
      if (u.country !== s.country) err('ships', `/${i}/unit/${j}/v`, `所属の部隊が別の国：${c.v}（${u.country}）、個艦は ${s.country}`);
      if (u.service !== s.service && u.service !== 'joint') {
        err('ships', `/${i}/unit/${j}/v`, `所属の部隊が別の軍種：${c.v}（${u.service}）、個艦は ${s.service}`);
      }
    });
    (s.homeport ?? []).forEach((c, j) => {
      const p = rowsById.get(c.v);
      if (!p || ids.get(c.v) !== 'places') return;
      if (p.country !== s.country) err('ships', `/${i}/homeport/${j}/v`, `母港が別の国の場所：${c.v}（${p.country}）、個艦は ${s.country}`);
    });
    // 所属の確度は、出典を共にする母港の claim の確度を超えない（出典が 1 つでも重なれば比べる）
    for (const [j, u] of (s.unit ?? []).entries()) {
      for (const p of s.homeport ?? []) {
        const shared = u.src.filter((x) => p.src.includes(x));
        if (shared.length && CONF_RANK[u.conf] > CONF_RANK[p.conf]) {
          err('ships', `/${i}/unit/${j}/conf`, `所属の確度（${u.conf}）が同じ出典（${shared.join('・')}）の母港の確度（${p.conf}）を超える：${u.v}`);
        }
      }
    }
  });
  data.units.forEach((u, i) => {
    (u.parent ?? []).forEach((c, j) => {
      if (c.v === u.id) { err('units', `/${i}/parent/${j}/v`, '上の部隊が自分自身を指している'); return; }
      const p = rowsById.get(c.v);
      if (!p || ids.get(c.v) !== 'units') return;
      if (p.country !== u.country) err('units', `/${i}/parent/${j}/v`, `上の部隊が別の国：${c.v}（${p.country}）、部隊は ${u.country}`);
    });
    if (!u.parent?.length && !TOP_UNITS.includes(u.id)) {
      err('units', `/${i}`, `上の部隊（parent）が無い：${u.id}（最上位の部隊 ${TOP_UNITS.join('・')} のほかは parent を持つ）`);
    }
  });
  data.places.forEach((p, i) => {
    (p.part_of ?? []).forEach((c, j) => {
      if (c.v === p.id) { err('places', `/${i}/part_of/${j}/v`, '含む場所が自分自身を指している'); return; }
      const q = rowsById.get(c.v);
      if (q && ids.get(c.v) === 'places' && q.country !== p.country) {
        err('places', `/${i}/part_of/${j}/v`, `含む場所が別の国：${c.v}（${q.country}）、場所は ${p.country}`);
      }
    });
  });

  // 13c. 所属の部隊（上をたどる）の戦区と、母港を駐屯地にする部隊の戦区が違えば注意（同じ出典の claim どうし）。
  //      戦区は、階層名に「戦区」を含む部隊（自分か上の部隊）
  const theatersOf = (id) => new Set([id, ...unitAncestors(data.units, id)]
    .filter((x) => rowsById.get(x)?.echelon?.some((e) => e.v.includes('戦区'))));
  // 場所の戦区：その場所・含む場所（part_of の上）・含まれる場所（下）を駐屯地にする部隊の戦区。
  // 「三亜」のような集約の地名は、中の楡林・亜龍湾・龍坡から戦区をたどる
  const garrisonTheaters = new Map();
  for (const u of data.units) {
    for (const g of u.garrison ?? []) {
      if (!garrisonTheaters.has(g.v)) garrisonTheaters.set(g.v, new Set());
      for (const t of theatersOf(u.id)) garrisonTheaters.get(g.v).add(t);
    }
  }
  const placeUp = new Map(data.places.map((p) => [p.id, (p.part_of ?? []).map((c) => c.v)]));
  const placeDown = new Map();
  for (const [id, ups] of placeUp) for (const up of ups) placeDown.set(up, [...(placeDown.get(up) ?? []), id]);
  const reach = (id, next) => {
    const seen = new Set([id]);
    const stack = [id];
    while (stack.length) for (const n of next.get(stack.pop()) ?? []) if (!seen.has(n)) { seen.add(n); stack.push(n); }
    return seen;
  };
  const placeTheaters = new Map();
  for (const p of data.places) {
    const ts = new Set();
    for (const x of [...reach(p.id, placeUp), ...reach(p.id, placeDown)]) for (const t of garrisonTheaters.get(x) ?? []) ts.add(t);
    placeTheaters.set(p.id, ts);
  }
  data.ships.forEach((s, i) => {
    for (const [j, u] of (s.unit ?? []).entries()) {
      const ut = theatersOf(u.v);
      for (const p of s.homeport ?? []) {
        const pt = placeTheaters.get(p.v) ?? new Set();
        if (!ut.size || !pt.size || !u.src.some((x) => p.src.includes(x))) continue;
        if (![...ut].some((t) => pt.has(t))) {
          warn('ships', `/${i}/unit/${j}`, `所属 ${u.v} の戦区（${[...ut].join('・')}）と母港 ${p.v} の戦区（${[...pt].join('・')}）が違う`);
        }
      }
    }
  });

  // 13d. 場所の座標の出典は運営の観測（COORD_SOURCES）
  const sourceKind = new Map(data.sources.map((x) => [x.id, x.kind]));
  data.places.forEach((p, i) => {
    (p.coords ?? []).forEach((c, j) => {
      for (const x of c.src) {
        if (!COORD_SOURCES.includes(x)) {
          err('places', `/${i}/coords/${j}/src`, `座標の出典は運営の観測（${COORD_SOURCES.join('・')}）にする：${x}${sourceKind.has(x) ? `（${sourceKind.get(x)}）` : ''}`);
        }
      }
    });
  });

  // 14. 上下関係（部隊の parent、艦級の variant_of）が輪にならない
  const findCycles = (kind, key, label) => {
    const next = new Map(data[kind].map((r) => [r.id, (r[key] ?? []).map((p) => p.v)]));
    const state = new Map(); // 1 = たどり中, 2 = 済み
    const visit = (id, stack) => {
      if (state.get(id) === 2) return;
      if (state.get(id) === 1) {
        const idx = data[kind].findIndex((r) => r.id === id);
        err(kind, `/${idx}/${key}`, `${label}が輪になる：${[...stack.slice(stack.indexOf(id)), id].join(' → ')}`);
        return;
      }
      state.set(id, 1);
      for (const p of next.get(id) ?? []) if (next.has(p) && p !== id) visit(p, [...stack, id]);
      state.set(id, 2);
    };
    for (const id of next.keys()) visit(id, []);
  };
  findCycles('units', 'parent', '部隊の上下関係');
  findCycles('classes', 'variant_of', '艦級の派生の関係');
  findCycles('places', 'part_of', '場所の含む関係');
  findCycles('equipment', 'variant_of', '装備の派生の関係');

  // 15. 個艦：起工 ≦ 進水 ≦ 就役 ≦ 退役。移管と移管先がそろう
  data.ships.forEach((s, i) => {
    for (let a = 0; a < SHIP_DATE_ORDER.length; a++) {
      for (let b = a + 1; b < SHIP_DATE_ORDER.length; b++) {
        const ka = SHIP_DATE_ORDER[a];
        const kb = SHIP_DATE_ORDER[b];
        const ca = s[ka] ?? [];
        const cb = s[kb] ?? [];
        if (!ca.length || !cb.length) continue;
        // どの組み合わせでも順序が逆
        const earliestA = ca.map((c) => dateRange(c).low).sort()[0];
        const latestB = cb.map((c) => dateRange(c).high).sort().at(-1);
        if (latestB < earliestA) {
          err('ships', `/${i}/${kb}`, `${kb} が ${ka} より前`);
          continue;
        }
        // 同じ出典の中で順序が逆
        for (const x of ca) {
          for (const y of cb) {
            if (x.src.some((src) => y.src.includes(src)) && dateRange(y).high < dateRange(x).low) {
              err('ships', `/${i}/${kb}`, `同じ出典で ${kb}（${JSON.stringify(y.v)}）が ${ka}（${JSON.stringify(x.v)}）より前`);
            }
          }
        }
      }
    }
    const transferred = (s.status ?? []).some((c) => c.v === 'transferred');
    if (transferred && !s.transferred_to) err('ships', `/${i}`, 'status が transferred なのに transferred_to（移管先）が無い');
    if (!transferred && s.transferred_to) err('ships', `/${i}/transferred_to`, 'transferred_to があるのに status に transferred が無い');
  });

  // 15a. 名前の項目で、role: "旧名" の claim が 2 つ以上あり、どちらも期間が無く値が違えば注意（どちらが先か読めない）
  for (const kind of ROW_KINDS) {
    data[kind].forEach((r, i) => {
      for (const [key, cs] of Object.entries(r)) {
        if (!key.startsWith('name_') || !Array.isArray(cs)) continue;
        const olds = cs.map((c, j) => ({ c, j })).filter(({ c }) => c.role === '旧名' && !c.from && !c.to);
        if (new Set(olds.map(({ c }) => JSON.stringify(c.v))).size > 1) {
          warn(kind, `/${i}/${key}/${olds[1].j}`,
            `旧名が 2 つ以上あり、期間が無いので順が読めない：${olds.map(({ c }) => JSON.stringify(c.v)).join('・')}（from / to を足す）`);
        }
      }
    });
  }

  // 15b. 艦級の status と個艦のいまの状態が食い違わない。
  //      いまの状態は to の無い claim の値。退役・移管の印がある艦は数えない（期間の端が分からないことがある）。
  //      誤り：
  //      - 就役中の個艦がいるのに、艦級のいまの status に active が無い（building・trials・retired など）
  //      - 建造中・艤装中・試験中の個艦がいるのに、艦級のいまの status が planned だけ
  //      注意：
  //      - 状態のある個艦がいるのに、艦級に status が無い
  //      - 建造中・艤装中・試験中の個艦がいるのに、艦級のいまの status に建造・試験・就役のどれも無い（retired だけなど）
  //      - 艦級のいまの status が active なのに、状態のある個艦のどれも就役していない
  //      個艦の艦級が出典で割れていれば、どの候補とも食い違うときだけ誤り・注意にする
  const STATUS_JA = { planned: '計画', building: '建造中', fitting_out: '艤装中', trials: '試験中', active: '就役', reserve: '予備役', retired: '退役', transferred: '移管' };
  const nowValues = (claims) => new Set((claims ?? []).filter((c) => !c.to).map((c) => c.v));
  const BUILDING = ['building', 'fitting_out', 'trials'];
  const shipNow = (s) => {
    const cs = s.status ?? [];
    const gone = cs.some((c) => c.v === 'retired' || c.v === 'transferred');
    const now = nowValues(cs);
    return { gone, active: !gone && now.has('active'), building: gone ? undefined : BUILDING.find((v) => now.has(v)) };
  };
  const label = (id, set) => `${id}（${[...set].join('・')}）`;
  const shipsOfClass = new Map(); // 艦級 → 状態のある個艦の いまの状態
  data.ships.forEach((s, i) => {
    const st = shipNow(s);
    if ((s.status ?? []).length) {
      for (const c of s.class ?? []) {
        if (!shipsOfClass.has(c.v)) shipsOfClass.set(c.v, []);
        shipsOfClass.get(c.v).push(st);
      }
    }
    if (!st.active && !st.building) return;
    const what = st.active ? STATUS_JA.active : STATUS_JA[st.building];
    const errs = [];
    const warns = [];
    let ok = false;
    for (const c of s.class ?? []) {
      const cls = rowsById.get(c.v);
      if (!cls) { ok = true; continue; } // 参照の先が無いことは別に弾く
      const clsNow = nowValues(cls.status);
      if (!clsNow.size) { warns.push(`${c.v}（status が無い）`); continue; }
      if (st.active && !clsNow.has('active')) errs.push(label(c.v, clsNow));
      else if (!st.active && [...clsNow].every((v) => v === 'planned')) errs.push(label(c.v, clsNow));
      else if (!st.active && ![...clsNow].some((v) => ['planned', ...BUILDING, 'active'].includes(v))) warns.push(label(c.v, clsNow));
      else ok = true;
    }
    if (ok) return;
    if (errs.length && !warns.length) {
      err('ships', `/${i}/status`, `艦級の status と食い違う：${s.id} は${what}なのに、艦級 ${errs.join('、')}の status が合わない`);
    } else if (errs.length || warns.length) {
      warn('ships', `/${i}/status`, `艦級の status と合わないかもしれない：${s.id} は${what}なのに、艦級 ${[...errs, ...warns].join('、')}`);
    }
  });
  data.classes.forEach((c, i) => {
    const list = shipsOfClass.get(c.id);
    if (!list || !list.length) return;
    if (nowValues(c.status).has('active') && !list.some((st) => st.active)) {
      warn('classes', `/${i}/status`, `艦級の status が active なのに、状態のある個艦のどれも就役していない：${c.id}`);
    }
  });

  // 16. 同じ国で同じ艦番号を別の艦が同じ時期に使っていない。
  //     hull_numbers は古い順。番号の期間が無ければ次のように端を補う：
  //     - 始まり：最初の番号は艦の進水・就役・状態の from。2 つ目からは前の番号の to（無ければ分からない）
  //     - 終わり：最後でない番号は次の番号の from（無ければ分からない）。最後の番号は艦の退役・移管の日。
  //       退役・移管の印が無い艦の最後の番号は、いまも使っている（終わりは無い）
  //     端が分からないまま重なりうるときは注意に留める。ただし、いまも使っている 2 隻なら誤り
  const FOREVER = '9999-12-31';
  // 端は { lo, hi }（いちばん早い読みと遅い読み）で持つ。日付なら lo = hi、幅 {min, max} なら幅の両端
  const minOf = (xs) => (xs.length ? xs.reduce((a, b) => (a < b ? a : b)) : null);
  const edge = (list) => (list.length ? { lo: minOf(list.map((x) => x.lo)), hi: minOf(list.map((x) => x.hi)) } : null);
  const shipSpan = (s) => {
    const start = edge([
      ...(s.status ?? []).filter((c) => c.from).map(fromEdge),
      ...(s.launched ?? []).map(dateEdge),
      ...(s.commissioned ?? []).map(dateEdge),
    ]);
    const end = edge([
      ...(s.decommissioned ?? []).map(dateEdge),
      ...(s.status ?? []).filter((c) => (c.v === 'retired' || c.v === 'transferred') && c.from).map(fromEdge),
    ]);
    const gone = (s.decommissioned ?? []).length > 0 || (s.status ?? []).some((c) => c.v === 'retired' || c.v === 'transferred');
    return { start, end: end ?? (gone ? null : { lo: FOREVER, hi: FOREVER }), gone };
  };
  const hulls = new Map(); // [国, 接頭辞, 番号] → [{ ship, i, j, start, end, current, conflicts }]
  data.ships.forEach((s, i) => {
    const span = shipSpan(s);
    const hs = s.hull_numbers ?? [];
    hs.forEach((h, j) => {
      const first = j === 0;
      const last = j === hs.length - 1;
      let start;
      if (h.from) start = fromEdge(h);
      else if (first) start = span.start;
      else start = hs[j - 1].to ? toEdge(hs[j - 1]) : null;
      let end;
      if (h.to) end = toEdge(h);
      else if (!last) end = hs[j + 1].from ? fromEdge(hs[j + 1]) : null;
      else end = span.end;
      const current = last && !h.to && !span.gone;
      const key = JSON.stringify([s.country, h.prefix ?? '', h.v]); // 接頭辞（北救 など）と番号の組で見る
      if (!hulls.has(key)) hulls.set(key, []);
      hulls.get(key).push({ ship: s.id, i, j, start, end, current, conflicts: h.conflicts_with ?? [], src: h.src });
      // 古い順に並んでいる
      if (!first && h.from && hs[j - 1].from && fromEdge(h).hi < fromEdge(hs[j - 1]).lo) {
        err('ships', `/${i}/hull_numbers/${j}`, '艦番号は古い順に並べる（from が前の番号より前）');
      }
      // conflicts_with の先は別の個艦
      (h.conflicts_with ?? []).forEach((id, k) => {
        if (id === s.id) err('ships', `/${i}/hull_numbers/${j}/conflicts_with/${k}`, 'conflicts_with が自分自身を指している');
        else if (ids.get(id) !== 'ships') err('ships', `/${i}/hull_numbers/${j}/conflicts_with/${k}`, `conflicts_with の先が個艦に無い：${id}`);
      });
    });
  });
  // conflicts_with の先は、同じ艦番号（接頭辞を含む）を持つ個艦
  for (const [key, list] of hulls) {
    for (const x of list) {
      x.conflicts.forEach((id, k) => {
        if (ids.get(id) === 'ships' && id !== x.ship && !list.some((y) => y.ship === id)) {
          const [, prefix, number] = JSON.parse(key);
          err('ships', `/${x.i}/hull_numbers/${x.j}/conflicts_with/${k}`, `conflicts_with の先が同じ艦番号 ${prefix}${number} を持たない：${id}`);
        }
      });
    }
  }
  const before = (a, b) => (a === null || b === null ? true : a < b); // 端が分からなければ重なりうる
  for (const [key, list] of hulls) {
    for (let a = 0; a < list.length; a++) {
      for (let b = a + 1; b < list.length; b++) {
        const x = list[a];
        const y = list[b];
        if (x.ship === y.ship) continue;
        // 重なりうる：いちばん早い始まりが、相手のいちばん遅い終わりより前
        if (!(before(x.start?.lo ?? null, y.end?.hi ?? null) && before(y.start?.lo ?? null, x.end?.hi ?? null))) continue;
        // 必ず重なる：端がすべて分かっていて、いちばん遅い始まりが、相手のいちばん早い終わりより前
        const known = [x.start, x.end, y.start, y.end].every((d) => d !== null)
          && x.start.hi < y.end.lo && y.start.hi < x.end.lo;
        const [, prefix, number] = JSON.parse(key);
        const msg = `艦番号 ${prefix}${number} を ${x.ship} と ${y.ship} が同じ時期に使っている`;
        if (x.current && y.current) {
          // 出典どうしで同じ番号を当てていると明示した組（互いに conflicts_with で指す）だけ注意に下げる
          const mutual = x.conflicts.includes(y.ship) && y.conflicts.includes(x.ship);
          const sharedSrc = x.src.some((s) => y.src.includes(s));
          if (mutual && !sharedSrc) {
            warn('ships', `/${y.i}/hull_numbers/${y.j}`, `${msg}（どちらも現役。conflicts_with で示した出典どうしの割れ）`);
          } else if (mutual) {
            err('ships', `/${y.i}/hull_numbers/${y.j}`, `${msg}（どちらも現役。同じ出典の中の重なりは conflicts_with があっても誤り）`);
          } else {
            err('ships', `/${y.i}/hull_numbers/${y.j}`, `${msg}（どちらも現役）`);
          }
        } else if (known) err('ships', `/${y.i}/hull_numbers/${y.j}`, `${msg}（期間が重なる）`);
        else warn('ships', `/${y.i}/hull_numbers/${y.j}`,
          `${msg}かもしれない（期間の端が分からない。改番・退役・移管の日か from / to が分かれば足す）`);
      }
    }
  }

  const sameUnit = unitCompatible(data.units);
  // 16b. 履歴の項目で、値の違う claim の期間が重なれば注意（割れなら意図どおりでよい）
  for (const [kind, fields] of Object.entries(HISTORY_FIELDS)) {
    data[kind].forEach((r, i) => {
      for (const key of fields) {
        const cs = r[key] ?? [];
        for (let a = 0; a < cs.length; a++) {
          for (let b = a + 1; b < cs.length; b++) {
            const x = cs[a];
            const y = cs[b];
            if (!(x.from || x.to) || !(y.from || y.to)) continue; // 期間の無い claim は割れとして読む
            if (JSON.stringify(x.v) === JSON.stringify(y.v) || (x.role ?? '') !== (y.role ?? '')) continue;
            if (kind === 'ships' && key === 'unit' && sameUnit(x.v, y.v)) continue; // ツリーの上下は細かさの違い
            // 同じ端で受け渡していれば（x の to と y の from が同じ値。幅 {min, max} でも）入れ替わりとして通す
            const same = (a, b) => {
              if (a === undefined || b === undefined) return false;
              if (typeof a === 'string' || typeof b === 'string') return a === b;
              return a.min === b.min && a.max === b.max;
            };
            if (same(x.to, y.from) || same(y.to, x.from)) continue;
            const xs = x.from ? fromEdge(x).lo : null;
            const xe = x.to ? toEdge(x).hi : null;
            const ys = y.from ? fromEdge(y).lo : null;
            const ye = y.to ? toEdge(y).hi : null;
            if (before(xs, ye) && before(ys, xe)) {
              warn(kind, `/${i}/${key}/${b}`,
                `${key} の期間が重なる：${JSON.stringify(x.v)} と ${JSON.stringify(y.v)}（割れでなければ from / to を直す）`);
            }
          }
        }
      }
    });
  }

  // 17. 公開データに見本の値が紛れ込んでいない
  if (options.publish) {
    data.sources.forEach((s, i) => {
      if (/^EX-/i.test(s.id)) err('sources', `/${i}/id`, `公開データに見本の出典がある：${s.id}`);
      if (s.url && EXAMPLE_HOST_RE.test(s.url)) err('sources', `/${i}/url`, `公開データに見本の URL がある：${s.url}`);
    });
    for (const kind of ROW_KINDS) {
      data[kind].forEach((row, i) => {
        if (/(^|-)example(-|$)/i.test(row.id)) err(kind, `/${i}/id`, `公開データに見本の ID がある：${row.id}`);
      });
    }
  }

  // 18. 艦級の諸元：単位の書き違い（ありえない大きさ）、全幅 ＞ 全長、排水量の順の逆
  const qMax = (q) => (typeof q === 'number' ? q : q.max);
  const qMin = (q) => (typeof q === 'number' ? q : q.min);
  const shareSrc = (a, b) => a.src.some((x) => b.src.includes(x));
  const claimLow = (c) => (c.qualifier === 'max' ? 0 : qMin(c.v));
  const claimHigh = (c) => (c.qualifier === 'min' ? Infinity : qMax(c.v));
  data.classes.forEach((c, i) => {
    const specs = c.specs ?? {};
    for (const [key, claims] of Object.entries(specs)) {
      claims.forEach((cl, j) => {
        const ptr = `/${i}/specs/${key}/${j}/v`;
        const limit = SPEC_LIMITS[key] ?? (key.startsWith('displacement') ? SPEC_LIMITS.displacement : undefined);
        if (limit !== undefined && qMax(cl.v) > limit) {
          err('classes', ptr, `諸元の値がありえない大きさ（単位の書き違いか。${key} は ${limit} まで）：${JSON.stringify(cl.v)}`);
        }
        if (key === 'power') {
          const { value, unit } = cl.v;
          if (unit === 'MW' && qMax(value) > POWER_MW_MAX) {
            err('classes', ptr, `出力の値が MW としては大きすぎる（kW や hp の値を MW と書いたか）：${JSON.stringify(cl.v)}`);
          }
          if (unit !== 'MW' && qMin(value) < POWER_SMALL_MIN) {
            err('classes', ptr, `出力の値が ${unit} としては小さすぎる（MW の値を ${unit} と書いたか）：${JSON.stringify(cl.v)}`);
          }
        }
        if (key === 'range') {
          if (cl.v.nmi !== undefined && qMax(cl.v.nmi) > RANGE_LIMITS.nmi) err('classes', ptr, `航続がありえない大きさ（単位の書き違いか）：${JSON.stringify(cl.v)}`);
          if (cl.v.km !== undefined && qMax(cl.v.km) > RANGE_LIMITS.km) err('classes', ptr, `航続がありえない大きさ（単位の書き違いか）：${JSON.stringify(cl.v)}`);
          if (cl.v.at_kn !== undefined && qMax(cl.v.at_kn) > SPEC_LIMITS.speed_kn) err('classes', ptr, `航続の速力がありえない大きさ（単位の書き違いか）：${JSON.stringify(cl.v)}`);
        }
      });
    }
    // 全幅が全長より大きい（同じ出典の、役目の無い claim どうし）
    for (const [j, b] of (specs.beam_m ?? []).entries()) {
      for (const l of specs.length_m ?? []) {
        if (b.role || l.role || b.qualifier || l.qualifier || !shareSrc(b, l)) continue;
        if (qMin(b.v) > qMax(l.v)) {
          err('classes', `/${i}/specs/beam_m/${j}/v`, `全幅（${JSON.stringify(b.v)}）が同じ出典の全長（${JSON.stringify(l.v)}）より大きい`);
        }
      }
    }
    // 排水量の順：軽荷 ≦ 基準 ≦ 常備 ≦ 満載、水上 ≦ 水中（同じ出典の、役目の無い claim どうし）。
    // qualifier の付いた値は幅の端として比べる（min＝以上は上が開き、max＝最大・以下は下が開く）
    for (const order of DISPLACEMENT_ORDERS) {
      for (let a = 0; a < order.length; a++) {
        for (let b = a + 1; b < order.length; b++) {
          for (const [j, x] of (specs[order[a]] ?? []).entries()) {
            for (const y of specs[order[b]] ?? []) {
              if (x.role || y.role || !shareSrc(x, y)) continue;
              if (claimLow(x) > claimHigh(y)) {
                err('classes', `/${i}/specs/${order[a]}/${j}/v`,
                  `排水量の順が逆：${order[a]}（${JSON.stringify(x.v)}）が同じ出典の ${order[b]}（${JSON.stringify(y.v)}）より大きい`);
              }
            }
          }
        }
      }
    }
  });

  // 18b. 艦級の諸元：釣り合いの外れた値（注意）。艦種ごとの速力の上限、全長と全幅の比、全長と排水量の釣り合い
  data.classes.forEach((c, i) => {
    const specs = c.specs ?? {};
    const speedLimit = Math.max(...c.type.map((t) => TYPE_SPEED_LIMITS[t.v] ?? TYPE_SPEED_LIMITS.default));
    (specs.speed_kn ?? []).forEach((x, j) => {
      if (qMax(x.v) > speedLimit) {
        warn('classes', `/${i}/specs/speed_kn/${j}/v`, `速力が艦種（${c.type.map((t) => t.v).join('・')}）の上限 ${speedLimit} kn を超える（単位の書き違いか）：${JSON.stringify(x.v)}`);
      }
    });
    for (const [j, l] of (specs.length_m ?? []).entries()) {
      for (const b of specs.beam_m ?? []) {
        if (!shareSrc(l, b)) continue;
        const lo = qMin(l.v) / qMax(b.v);
        const hi = qMax(l.v) / qMin(b.v);
        if (hi < LENGTH_BEAM_RATIO.min || lo > LENGTH_BEAM_RATIO.max) {
          warn('classes', `/${i}/specs/length_m/${j}/v`,
            `全長と全幅の比がありえない（${LENGTH_BEAM_RATIO.min}〜${LENGTH_BEAM_RATIO.max} の外。単位の書き違いか）：全長 ${JSON.stringify(l.v)}、全幅 ${JSON.stringify(b.v)}`);
        }
      }
    }
    for (const [key, claims] of Object.entries(specs)) {
      if (!key.startsWith('displacement')) continue;
      for (const [j, d] of claims.entries()) {
        for (const l of specs.length_m ?? []) {
          if (!shareSrc(d, l)) continue;
          const lo = qMin(d.v) / qMax(l.v) ** 3;
          const hi = qMax(d.v) / qMin(l.v) ** 3;
          if (hi < DISPLACEMENT_LENGTH_RATIO.min || lo > DISPLACEMENT_LENGTH_RATIO.max) {
            warn('classes', `/${i}/specs/${key}/${j}/v`,
              `排水量と全長の釣り合いが大きく外れる（排水量 ÷ 全長³ が ${DISPLACEMENT_LENGTH_RATIO.min}〜${DISPLACEMENT_LENGTH_RATIO.max} の外。単位や桁の書き違いか）：排水量 ${JSON.stringify(d.v)}、全長 ${JSON.stringify(l.v)}`);
          }
        }
      }
    }
  });

  // 18c. 艦級の武装・搭載機器・搭載機・発艦・舟艇・搭載力：数は名前と分ける。qualifier は数に掛かる
  data.classes.forEach((c, i) => {
    for (const [field, claims] of equipmentLists(c)) {
      claims.forEach((cl, j) => {
        const ptr = `/${i}/${field.replace('.', '/')}/${j}`;
        const m = COUNT_IN_NAME_RE.exec(cl.v.name);
        if (m) {
          err('classes', `${ptr}/v/name`, `数を名前に書いている（「${m[0]}」。×N は count、N 連装は per_mount、N セルは cells、N 砲身は barrels、N 発は rounds に分ける）：${cl.v.name}`);
        }
        if (cl.qualifier && cl.v.count === undefined && cl.v.tonnage_t === undefined) {
          err('classes', `${ptr}/qualifier`, `qualifier は数（count・tonnage_t）に掛かるのに、数が無い：${cl.v.name}`);
        }
        // 数どうしの矛盾（注意）：弾数が発射口（連装数またはセル数 × 基数）より少ない。
        // 多いのは再装填の弾庫（052B の Shtil-1 単装 ×2・48 発）としてありうるので比べない
        const { per_mount: pm, cells, count: n, rounds } = cl.v;
        const per = pm ?? cells;
        if (typeof rounds === 'number' && typeof per === 'number' && typeof n === 'number' && rounds < per * n) {
          warn('classes', `${ptr}/v/rounds`, `弾数（${rounds} 発）が発射口（${per} × ${n} = ${per * n}）より少ない：${cl.v.name}`);
        }
      });
      // 同じ item の claim で武装の種類（kind）が違えば注意（種類の付け違いか、別の装備を item でまとめたか）
      const kindsByItem = new Map();
      claims.forEach((cl, j) => {
        if (cl.item === undefined || cl.v.kind === undefined) return;
        if (!kindsByItem.has(cl.item)) kindsByItem.set(cl.item, new Map());
        kindsByItem.get(cl.item).set(cl.v.kind, j);
      });
      for (const [item, kinds] of kindsByItem) {
        if (kinds.size > 1) {
          warn('classes', `/${i}/${field.replace('.', '/')}/${[...kinds.values()][1]}/v/kind`,
            `同じ item「${item}」の claim で種類（kind）が違う：${[...kinds.keys()].join('・')}`);
        }
      }
      // 選択の組：積み方（option）が 2 つ以上ある
      for (const [choice, opts] of choiceOptions(claims)) {
        if (opts.size < 2) {
          const j = claims.findIndex((x) => x.choice === choice);
          err('classes', `/${i}/${field.replace('.', '/')}/${j}/choice`, `選択の組「${choice}」に積み方（option）が 1 つしかない（「A または B」の両方を option に分ける）`);
        }
      }
    }
  });

  // 18d. 装備の表：派生は 1 段だけ。性能の値は負にならない。帯域の記号が NATO・IEEE の別と合う
  data.equipment.forEach((e, i) => {
    (e.variant_of ?? []).forEach((c, j) => {
      const base = rowsById.get(c.v);
      if (base && ids.get(c.v) === 'equipment' && c.v !== e.id && base.variant_of?.length) {
        err('equipment', `/${i}/variant_of/${j}/v`,
          `variant_of は派生でない元の装備を指す（1 段だけ）：${c.v} は ${base.variant_of.map((x) => x.v).join('・')} の派生`);
      }
      // 元と派生の種類が合う（どれか 1 つが同じ）
      if (base && ids.get(c.v) === 'equipment' && c.v !== e.id) {
        const mine = e.kind.map((k) => k.v);
        const theirs = base.kind.map((k) => k.v);
        if (!mine.some((k) => theirs.includes(k))) {
          err('equipment', `/${i}/variant_of/${j}/v`, `派生の種類（${mine.join('・')}）が元の装備 ${c.v} の種類（${theirs.join('・')}）と合わない`);
        }
      }
    });
    // 組む射撃管制レーダーは射撃管制レーダー（radar_fc）を指す
    (e.fire_control_radar ?? []).forEach((c, j) => {
      const fc = rowsById.get(c.v);
      if (!fc || ids.get(c.v) !== 'equipment') return;
      if (c.v === e.id) { err('equipment', `/${i}/fire_control_radar/${j}/v`, '組む射撃管制レーダーが自分自身を指している'); return; }
      if (!fc.kind.some((k) => k.v === 'radar_fc')) {
        err('equipment', `/${i}/fire_control_radar/${j}/v`, `組む射撃管制レーダーの種類が radar_fc でない：${c.v}（${fc.kind.map((k) => k.v).join('・')}）`);
      }
    });
    for (const [key, claims] of Object.entries(e.perf ?? {})) {
      claims.forEach((cl, j) => {
        const ptr = `/${i}/perf/${key}/${j}/v`;
        const num = cl.v && typeof cl.v === 'object' && 'value' in cl.v ? cl.v.value : cl.v;
        const nums = typeof num === 'number' ? [num] : num && typeof num === 'object' && typeof num.min === 'number' ? [num.min, num.max] : [];
        if (nums.some((x) => x < 0)) err('equipment', ptr, `性能の値が負（${key}）：${JSON.stringify(num)}`);
        if (INTEGER_PERF.includes(key) && nums.some((x) => !Number.isInteger(x))) {
          err('equipment', ptr, `性能の値が整数でない（${key}）：${JSON.stringify(num)}`);
        }
        if (key === 'probability' && nums.some((x) => x > 1)) {
          err('equipment', ptr, `確率が 0〜1 の外：${JSON.stringify(num)}`);
        }
        // 艦載型でない数字の札は「陸上型」「輸出型」「空中発射型」の形で書く
        if (cl.role !== undefined && LABEL_STEM_RE.test(cl.role)) {
          err('equipment', `/${i}/perf/${key}/${j}/role`,
            `艦載型でない数字の札は ${NON_SHIPBORNE_LABELS.map((x) => `「${x}」`).join('')} の形で書く（「型」が無い）：${cl.role}`);
        }
        if (cl.v?.target?.rcs_m2 !== undefined && cl.v.target.rcs_m2 <= 0) {
          err('equipment', `${ptr}/target/rcs_m2`, `目標の RCS が 0 以下：${cl.v.target.rcs_m2}`);
        }
        if (key === 'band') {
          const bad = cl.v.band.split('/').filter((b) => !BAND_LETTERS[cl.v.system].includes(b));
          if (bad.length) {
            err('equipment', `${ptr}/band`, `帯域の記号が ${cl.v.system === 'nato' ? 'NATO の帯（A〜M）' : 'IEEE の帯'}に無い：${bad.join('・')}（system を確かめる）`);
          }
        }
      });
    }
  });

  // 18e. 艦級の武装・搭載機器の claim の equipment（装備の表の ID）：参照の先があり、種類が claim の側と合う
  const eqKinds = (id) => (rowsById.get(id)?.kind ?? []).map((k) => k.v);
  data.classes.forEach((c, i) => {
    for (const [field, claims] of equipmentLists(c)) {
      const allowed = EQUIPMENT_KINDS_FOR[field];
      claims.forEach((cl, j) => {
        (cl.equipment ?? []).forEach((id, k) => {
          const ptr = `/${i}/${field.replace('.', '/')}/${j}/equipment/${k}`;
          if (!ids.has(id)) { err('classes', ptr, `装備の参照の先が無い：${id}`); return; }
          if (ids.get(id) !== 'equipment') { err('classes', ptr, `装備の参照の種類が違う：${id} は ${ids.get(id)}`); return; }
          if (!allowed) { err('classes', ptr, `equipment は武装・搭載機器の claim でだけ使う（${field}）`); return; }
          const ks = eqKinds(id);
          if (!ks.some((x) => allowed.includes(x))) {
            err('classes', ptr, `装備の種類（${ks.join('・')}）が claim の側（${field}）と合わない：${id}`);
          }
        });
      });
    }
  });

  // 19. 確度の盛り過ぎ：運営の推定（ESTIMATE_SOURCES）だけに拠る claim は high にしない。
  //     note に「推定」とある claim が high なら注意（出典の推定は確度を元データより上げない）
  for (const kind of ROW_KINDS) {
    data[kind].forEach((row, i) => {
      walk(row, `/${i}`, kind, (node, ptr) => {
        if (!isClaim(node) || node.conf !== 'high') return;
        if (node.src.every((x) => NO_HIGH_SOURCES.includes(x))) {
          err(kind, `${ptr}/conf`, `控えでしか読めない出典（${node.src.join('・')}）だけに拠る claim を high にしている`);
        } else if (node.src.every((x) => ESTIMATE_SOURCES.includes(x))) {
          err(kind, `${ptr}/conf`, `運営の推定（${node.src.join('・')}）だけに拠る claim を high にしている（推定は元データの確度のまま）`);
        } else if (node.note?.includes('推定')) {
          warn(kind, `${ptr}/conf`, `note に「推定」とあるのに確度が high（元データの確度より上げていないか）：${JSON.stringify(node.v)}`);
        }
      });
    });
  }

  // 19b. 名前の読み（README の「名前の読み」）
  checkReadings(data, err, warn);

  // 20. 参考写真（media.json）
  checkMedia(data, ids, rowsById, now, options, err, warn);

  // 22. 航空機：武装の equipment の先が装備の表にあり、読みはピンインを規則で写した形で、読む部分が名の頭にある
  data.aircraft.forEach((a, i) => {
    (a.armament ?? []).forEach((c, j) => (c.equipment ?? []).forEach((e, k) => {
      if (ids.get(e) !== 'equipment') err('aircraft', `/${i}/armament/${j}/equipment/${k}`, `装備の表に無い ID：${e}`);
    }));
    const names = [...a.name_ja.map((c) => c.v), ...a.names.map((c) => c.v.name)];
    (a.name_reading ?? []).forEach((c, j) => {
      const p = `/${i}/name_reading/${j}`;
      if (!names.some((n) => n.startsWith(c.v.of))) err('aircraft', p, `読む部分「${c.v.of}」が、どの名の頭にも無い`);
      const rule = pinyinToKana(c.v.pinyin);
      if (rule !== c.v.kana) err('aircraft', p, `読みが、ピンイン ${JSON.stringify(c.v.pinyin)} を規則で写した「${rule}」と違う：「${c.v.kana}」`);
    });
  });

  // 21. 艦級の解説（articles/<国>.json）：艦級がその国にあり、出典が出典の表にあり、1 節目が「概要」で、
  //     節の名が重ならず、本文が長すぎず、書いた日が暦としてありえて未来でない
  for (const [country, a] of Object.entries(articles)) {
    const aerr = (path, message) => errors.push({ file: articleFile(files, country), path, message });
    for (const [id, secs] of Object.entries(a)) {
      const p = `/${id}`;
      const row = rowsById.get(id);
      if (country === ARTICLE_EQ) {
        if (ids.get(id) !== 'equipment') aerr(p, `装備の表に無い ID：${id}`);
      } else if (country === ARTICLE_AC) {
        if (ids.get(id) !== 'aircraft') aerr(p, `航空機の表に無い ID：${id}`);
      } else if (ids.get(id) !== 'classes') aerr(p, `艦級の表に無い ID：${id}`);
      else if (row.country !== country) aerr(p, `艦級の国（${row.country}）がファイルの国（${country}）と違う：${id}`);
      if (secs[0].role !== ARTICLE_LEAD) aerr(`${p}/0/role`, `1 節目は「${ARTICLE_LEAD}」：${JSON.stringify(secs[0].role)}`);
      const roles = new Set();
      let total = 0;
      secs.forEach((c, i) => {
        if (roles.has(c.role)) aerr(`${p}/${i}/role`, `節の名が重なる：${c.role}`);
        if (c.role === ARTICLE_ORIGIN && i !== 1) aerr(`${p}/${i}/role`, `「${ARTICLE_ORIGIN}」は 2 節目に置く`);
        roles.add(c.role);
        const n = charCount(c.v);
        total += n;
        if (n > ARTICLE_LIMITS.section) aerr(`${p}/${i}/v`, `1 節が長すぎる：${n} 字（上限 ${ARTICLE_LIMITS.section} 字）`);
        for (const s of c.src) {
          usedSources.add(s);
          if (!sourceIds.has(s)) aerr(`${p}/${i}/src`, `出典の表に無い記号：${s}`);
        }
        if (!isRealDate(c.asof)) aerr(`${p}/${i}/asof`, `ありえない日付：${c.asof}`);
        else if (c.asof > now) aerr(`${p}/${i}/asof`, `未来の日付：${c.asof}`);
      });
      if (total > ARTICLE_LIMITS.total) aerr(p, `解説が長すぎる：${total} 字（上限 ${ARTICLE_LIMITS.total} 字）`);
    }
  }

  // 注意：使われていない出典
  data.sources.forEach((s, i) => {
    if (!usedSources.has(s.id)) warn('sources', `/${i}`, `どこからも使われていない出典：${s.id}`);
  });

  return { errors, warnings };
}

const periodKey = (c) => JSON.stringify([c.role ?? null, c.from ?? null, c.to ?? null]);

/**
 * 名前の読み：
 * - 個艦の name_ja_kana・name_pinyin は name_ja と同じ数・同じ順・同じ role と期間で並ぶ
 * - ピンインが音節に分けられ、音節の数が艦名の漢字の数と合う
 * - 運営の転写（OPS-KANA）の読みは、ピンインから規則どおりに写した形。慣用の形にするときは note を「慣用」で始め、規則の形を「」で書く
 * - 装備の name_reading は、読む部分（of）が name_ja か names の名の頭にあり、カタカナとピンインが合う
 * - 艦級の name_nato_ja があるのに name_nato が無ければ注意
 */
function checkReadings(data, err, warn) {
  const RANK = { low: 0, medium: 1, high: 2 };
  // 読みの出典は運営の転写だけ。確度は元の名前の確度を超えない
  const checkMeta = (kind, ptr, c, nameConf, name) => {
    if (c.src.some((x) => x !== KANA_SOURCE)) err(kind, `${ptr}/src`, `読みの出典は運営の転写（${KANA_SOURCE}）だけ：${c.src.join('・')}`);
    if (nameConf && RANK[c.conf] > RANK[nameConf]) err(kind, `${ptr}/conf`, `読みの確度（${c.conf}）が名前「${name}」の確度（${nameConf}）を超える`);
  };
  const checkKana = (kind, ptr, kana, pinyin, claimNote, name) => {
    const rule = pinyinToKana(pinyin);
    if (rule === null) return;
    const custom = CUSTOM_READINGS[name];
    if (custom !== undefined) {
      if (kana !== custom) err(kind, ptr, `「${name}」は慣用の読みの表で「${custom}」：「${kana}」`);
      else if (!(claimNote?.startsWith('慣用') && claimNote.includes(`「${rule}」`))) err(kind, ptr, `慣用の読み「${custom}」の note は「慣用」で始め、規則の形「${rule}」を書く`);
      return;
    }
    if (kana === rule) return;
    err(kind, ptr, claimNote?.startsWith('慣用')
      ? `「${name}」は慣用の読みの表（CUSTOM_READINGS）に無いので、規則の形「${rule}」にする：「${kana}」`
      : `運営の転写の読みが、ピンイン ${JSON.stringify(pinyin)} を規則で写した「${rule}」と違う：「${kana}」`);
  };
  const checkPinyin = (kind, ptr, pinyin, name) => {
    if (!splitPinyin(pinyin)) {
      err(kind, ptr, `ピンインを音節に分けられない：${JSON.stringify(pinyin)}（声調記号は 1 音節に 1 つ。母音で始まる 2 つ目からの音節の前にアポストロフィ）`);
      return false;
    }
    const n = syllableCount(pinyin);
    const h = hanziCount(name);
    if (n !== h) {
      err(kind, ptr, `ピンイン ${JSON.stringify(pinyin)} の音節の数（${n}）が「${name}」の漢字の数（${h}）と合わない`);
      return false;
    }
    return true;
  };
  data.ships.forEach((s, i) => {
    const names = s.name_ja ?? [];
    for (const key of ['name_ja_kana', 'name_pinyin']) {
      const cs = s[key];
      if (!cs) {
        // 読みの規則（ピンインからの転写）はいまは中国の艦名だけ。台湾・韓国・北朝鮮の漢字の艦名の読みは後で足す
        if (names.length && s.country === 'CN') warn('ships', `/${i}`, `艦名（name_ja）があるのに ${key} が無い`);
        continue;
      }
      if (!names.length) {
        err('ships', `/${i}/${key}`, `艦名（name_ja）が無いのに ${key} がある`);
        continue;
      }
      if (cs.length !== names.length) {
        err('ships', `/${i}/${key}`, `${key} の claim の数（${cs.length}）が name_ja の数（${names.length}）と違う（同じ順・同じ role と期間で並べる）`);
        continue;
      }
      cs.forEach((c, j) => {
        checkMeta('ships', `/${i}/${key}/${j}`, c, names[j].conf, names[j].v);
        if (periodKey(c) !== periodKey(names[j])) {
          err('ships', `/${i}/${key}/${j}`, `${key} の role・期間が name_ja の ${j} 番目（${JSON.stringify(names[j].v)}）と違う`);
        }
      });
    }
    const kana = s.name_ja_kana;
    const pin = s.name_pinyin;
    if (!pin || pin.length !== names.length) return;
    pin.forEach((p, j) => {
      const ok = checkPinyin('ships', `/${i}/name_pinyin/${j}/v`, p.v, names[j].v);
      if (ok && kana?.length === names.length) {
        const k = kana[j];
        checkKana('ships', `/${i}/name_ja_kana/${j}/v`, k.v, p.v, k.note, names[j].v);
      }
    });
  });
  data.equipment.forEach((e, i) => {
    const labels = [...(e.name_ja ?? []).map((c) => [c.v, c.conf]), ...(e.names ?? []).map((c) => [c.v.name, c.conf])];
    (e.name_reading ?? []).forEach((c, j) => {
      const { of, kana, pinyin } = c.v;
      const ptr = `/${i}/name_reading/${j}/v`;
      if (!READING_SERIES.includes(of)) {
        err('equipment', `${ptr}/of`, `読む部分「${of}」が系統名の表（READING_SERIES）に無い`);
      }
      const hits = labels.filter(([l]) => l === of || l.startsWith(`${of}-`));
      if (!hits.length) {
        err('equipment', `${ptr}/of`, `読む部分「${of}」が name_ja・names のどの名の頭の系統名（「${of}」か「${of}-…」）にも無い`);
      } else {
        const best = hits.map(([, cf]) => cf).sort((a, b) => RANK[b] - RANK[a])[0];
        checkMeta('equipment', `/${i}/name_reading/${j}`, c, best, of);
      }
      if (checkPinyin('equipment', `${ptr}/pinyin`, pinyin, of)) {
        checkKana('equipment', `${ptr}/kana`, kana, pinyin, c.note, of);
      }
    });
  });
  data.classes.forEach((c, i) => {
    if (c.name_nato_ja && !c.name_nato) warn('classes', `/${i}/name_nato_ja`, 'NATO 名のカタカナがあるのに name_nato（ラテン文字）が無い');
    (c.name_nato_ja ?? []).forEach((k, j) => {
      const ptr = `/${i}/name_nato_ja/${j}`;
      // 統幕・白書の表記を high にするのは出典が 2 つ以上のとき（1 件だけ・白書だけは medium）
      if (k.conf === 'high' && k.src.length < 2) err('classes', `${ptr}/conf`, `NATO 名のカタカナを high にするのは出典が 2 つ以上のとき（1 件だけなら medium）：${k.src.join('・')}`);
      // 運営の転写は NATO 名を規則で写した形。統幕の形に倣った形は note を「倣った形」で始め、規則の形を書く
      if (!k.src.every((x) => x === KANA_SOURCE)) return;
      const rules = (c.name_nato ?? []).map((n) => natoToKana(n.v));
      if (!rules.length || rules.includes(null)) {
        err('classes', `${ptr}/v`, `運営の転写の NATO 名のカタカナに、規則で写せる name_nato が無い`);
        return;
      }
      if (rules.includes(k.v)) return;
      if (k.note?.startsWith('倣った形') && rules.some((r) => k.note.includes(`「${r}」`))) return;
      err('classes', `${ptr}/v`, `運営の転写の NATO 名のカタカナが、規則で写した「${rules.join('」「')}」と違う：「${k.v}」（統幕の形に倣ったなら note を「倣った形」で始め、規則の形を書く）`);
    });
  });
}

/** Commons の URL の名（%xx を戻し、_ を空白にする） */
function commonsName(s) {
  try {
    return decodeURIComponent(s).replace(/_/g, ' ');
  } catch {
    return null;
  }
}

/**
 * 20. 参考写真（出典と同じ扱いの行。id と country だけを求め、service は持たない。ROW_KINDS に入れない）：ID・depicts の参照・個艦と艦級の組・利用条件の許可リストと版・credit・
 *     Commons の名と URL・PDF の中の写真（統幕の PDF・頁と番号・発表の日・切り出し）・重なり・日付・目視の未確認と確度
 */
function checkMedia(data, ids, rowsById, now, options, err) {
  const seenPage = new Map();
  const seenFile = new Map();
  const seenPdf = new Map();
  data.media.forEach((m, i) => {
    // ID は全体で重ならず、頭の国が country と合う
    if (ids.has(m.id)) err('media', `/${i}/id`, `ID が重なる：${m.id}`);
    ids.set(m.id, 'media');
    const prefix = m.id.split('-')[0];
    if (prefix !== m.country) err('media', `/${i}/id`, `ID の国（${prefix}）が country（${m.country}）と違う`);
    if (options.publish && /(^|-)example(-|$)/i.test(m.id)) err('media', `/${i}/id`, `公開データに見本の ID がある：${m.id}`);

    // depicts：参照の先がある（艦級・装備・個艦のどれかであることは形の ID の頭で縛る）。国はどれかと合う
    const kinds = [];
    m.depicts.forEach((id, j) => {
      if (!ids.has(id)) { err('media', `/${i}/depicts/${j}`, `写っている物の参照の先が無い：${id}`); return; }
      kinds.push([id, ids.get(id)]);
    });
    if (kinds.length && !kinds.some(([id]) => rowsById.get(id).country === m.country)) {
      err('media', `/${i}/country`, `country（${m.country}）が写っている物のどの国とも合わない`);
    }
    // 艦級と個艦を両方指すなら、個艦の艦級（claim のどれか）が指した艦級のどれかと合う
    const classes = kinds.filter(([, k]) => k === 'classes').map(([id]) => id);
    if (classes.length) {
      kinds.filter(([, k]) => k === 'ships').forEach(([id]) => {
        const own = (rowsById.get(id).class ?? []).map((c) => c.v);
        if (!own.some((c) => classes.includes(c))) {
          err('media', `/${i}/depicts/${m.depicts.indexOf(id)}`, `個艦 ${id} の艦級（${own.join('・') || 'なし'}）が写真の艦級（${classes.join('・')}）と合わない`);
        }
      });
    }
    // 個艦は写真で艦番号を読み、ships.json と合うときだけ：depicts の個艦と hull_numbers_read の艦がそろい、
    // 読んだ番号がその艦の艦番号のどれか。目で見ていない写真には個艦を入れない
    const shipIds = m.depicts.filter((id) => ids.get(id) === 'ships');
    const read = m.hull_numbers_read ?? [];
    for (const id of shipIds) {
      if (!read.some((h) => h.ship === id)) {
        err('media', `/${i}/depicts/${m.depicts.indexOf(id)}`, `個艦 ${id} を写っている物にしているのに、写真で読んだ艦番号（hull_numbers_read）が無い`);
      }
    }
    read.forEach((h, j) => {
      if (!shipIds.includes(h.ship)) { err('media', `/${i}/hull_numbers_read/${j}/ship`, `艦番号を読んだ艦 ${h.ship} が depicts に無い`); return; }
      const nums = (rowsById.get(h.ship).hull_numbers ?? []).map((c) => c.v);
      if (!nums.includes(h.number)) {
        err('media', `/${i}/hull_numbers_read/${j}/number`, `写真で読んだ艦番号 ${h.number} が ${h.ship} の艦番号（${nums.join('・') || 'なし'}）に無い`);
      }
    });
    if (!m.visually_checked && shipIds.length) {
      err('media', `/${i}/depicts`, `目で見ていない写真（visually_checked: false）に個艦を入れている：${shipIds.join('・')}`);
    }

    // 利用条件：許可リストにあり、条文の URL が記号（版）と合う。credit に利用条件の名前（版を含む）がある
    const lic = MEDIA_LICENSES[m.license.code];
    if (!lic) {
      err('media', `/${i}/license/code`, `許可リストに無い利用条件：${m.license.code}（許可：${Object.keys(MEDIA_LICENSES).join('・')}）`);
    } else {
      if (!lic.url.test(m.license.url)) err('media', `/${i}/license/url`, `利用条件の URL が ${m.license.code} の条文と合わない：${m.license.url}`);
      if (!m.credit.includes(lic.label)) err('media', `/${i}/credit`, `credit に利用条件の名前（${lic.label}）が無い`);
      const ver = /^CC-BY(?:-SA)?-([0-9.]+)$/.exec(m.license.code)?.[1];
      if (ver) {
        if (!m.license.name.includes(lic.label)) err('media', `/${i}/license/name`, `利用条件の名前が記号の版と合わない：${m.license.name}（${lic.label}）`);
        for (const x of m.credit.matchAll(/CC BY(-SA)? ([0-9.]+)/g)) {
          if (x[0] !== lic.label) err('media', `/${i}/credit`, `credit の利用条件の版が記号と合わない：${x[0]}（${lic.label}）`);
        }
      }
      // CC BY・BY-SA は作者の名を credit に書く
      if (CC_BY_RE.test(m.license.code) && !m.credit.includes(m.author)) {
        err('media', `/${i}/credit`, `credit に作者の名（${m.author}）が無い`);
      }
      if (m.license.code === 'PD-self' && m.license.url !== m.page_url) {
        err('media', `/${i}/license/url`, 'PD-self の利用条件の URL は、PD の表示のある写真の頁（page_url）にする');
      }
      // 公共データ利用規約：元の頁（統幕の PDF など）の URL と規約の URL を credit に書く
      if (m.license.code === 'PDL-1.0') {
        if (!m.origin_url) err('media', `/${i}`, 'PDL1.0 の写真に元の出典の URL（origin_url）が無い');
        else {
          const head = `出典：`;
          const tail = `（${m.origin_url}）、PDL1.0（${m.license.url}）`;
          const name = m.credit.startsWith(head) && m.credit.endsWith(tail) ? m.credit.slice(head.length, -tail.length) : null;
          if (!name || !/^\S+$/.test(name) || /[（）]/.test(name)) {
            err('media', `/${i}/credit`, 'PDL1.0 の credit は「出典：〇〇ウェブサイト（元の URL）、PDL1.0（規約の URL）」の形にする（出典名を書く）');
          } else if (m.author === '防衛省統合幕僚監部' && name !== '防衛省統合幕僚監部ウェブサイト') {
            err('media', `/${i}/credit`, `統幕の写真の出典名は「防衛省統合幕僚監部ウェブサイト」にする：${name}`);
          } else if (m.author === '海上保安庁' && name !== '海上保安庁ホームページ') {
            err('media', `/${i}/credit`, `海上保安庁の写真の出典名は「海上保安庁ホームページ」にする：${name}`);
          }
        }
      }
      // 台湾の政府資料開放授權條款：提供した機関・年・題・元の頁と、条款の名と URL を credit に書く（条款の第 1 版が求める表示）
      if (m.license.code === 'OGDL-TW-1.0') {
        if (!m.origin_url) err('media', `/${i}`, '政府資料開放授權條款の写真に元の出典の URL（origin_url）が無い');
        else {
          const head = `出典：${m.author}（`;
          const tail = `」（${m.origin_url}）、政府資料開放授權條款－第1版（${m.license.url}）`;
          const mid = m.credit.startsWith(head) && m.credit.endsWith(tail) ? m.credit.slice(head.length, -tail.length) : null;
          if (!mid || !/^\d{4}）「\S/.test(mid)) err('media', `/${i}/credit`, '政府資料開放授權條款の credit は「出典：機関（年）「題」（元の URL）、政府資料開放授權條款－第1版（条款の URL）」の形にする');
        }
      }
    }

    // Commons：ファイルの頁と画像の URL がファイル名と合う
    if (m.commons_file !== undefined) {
      if (!m.page_url.startsWith(COMMONS_PAGE) || commonsName(m.page_url.slice(COMMONS_PAGE.length)) !== m.commons_file) {
        err('media', `/${i}/page_url`, `Commons の頁の URL がファイル名と合わない：${m.commons_file}`);
      }
      const up = COMMONS_UPLOAD_RE.exec(m.image_url);
      if (!up || commonsName(up[1]) !== m.commons_file) err('media', `/${i}/image_url`, `Commons の画像の URL がファイル名と合わない：${m.commons_file}`);
      if (seenFile.has(m.commons_file)) err('media', `/${i}/commons_file`, `同じ写真の行が重なる：${m.commons_file}（${seenFile.get(m.commons_file)} と 1 行にまとめ、depicts に並べる）`);
      seenFile.set(m.commons_file, m.id);
    }
    // PDF の中の写真：統幕の発表の PDF の、頁と画像の番号で 1 枚が決まる
    const pdf = m.pdf_image;
    if (pdf !== undefined) {
      if (m.image_url !== undefined) err('media', `/${i}/image_url`, 'PDF の中の写真（pdf_image）に画像の URL（image_url）を置いている');
      if (m.commons_file !== undefined) err('media', `/${i}/commons_file`, 'PDF の中の写真（pdf_image）に Commons のファイル名を置いている');
      if (m.license.code !== 'PDL-1.0') err('media', `/${i}/license/code`, `PDF の中の写真の利用条件は PDL-1.0 にする：${m.license.code}`);
      if (m.author !== MEDIA_PDF_AUTHOR) err('media', `/${i}/author`, `PDF の中の写真の作者は「${MEDIA_PDF_AUTHOR}」にする：${m.author}`);
      if (m.origin_url !== undefined) {
        const okUrl = isMediaPdfUrl(m.origin_url) || (!options.publish && EXAMPLE_HOST_RE.test(m.origin_url) && /\.pdf$/.test(m.origin_url));
        if (!okUrl) err('media', `/${i}/origin_url`, `PDF の中の写真の元の URL が統幕の発表の PDF（https://www.mod.go.jp/js/….pdf。「..」・重なった「/」・「%」は使えない）でない：${m.origin_url}`);
        if (m.page_url !== m.origin_url) err('media', `/${i}/page_url`, 'PDF の中の写真の頁（page_url）は発表の PDF（origin_url）と同じにする');
        // 発表の日：暦として正しく、未来でなく、PDF の名の日付（p20230418_04.pdf）と合う
        if (!isRealDate(pdf.released)) err('media', `/${i}/pdf_image/released`, `ありえない日付：${pdf.released}`);
        else {
          if (pdf.released > now) err('media', `/${i}/pdf_image/released`, `発表の日が未来：${pdf.released}`);
          const named = /\/p(\d{4})(\d{2})(\d{2})[^/]*\.pdf$/.exec(m.origin_url);
          if (named && `${named[1]}-${named[2]}-${named[3]}` !== pdf.released) {
            err('media', `/${i}/pdf_image/released`, `発表の日（${pdf.released}）が PDF の名の日付（${named[1]}-${named[2]}-${named[3]}）と合わない`);
          }
          if (m.date !== undefined && isRealDate(m.date) && lowerBound(m.date) > pdf.released) {
            err('media', `/${i}/date`, `撮影日（${m.date}）が発表の日（${pdf.released}）より後`);
          }
        }
        const c = pdf.crop;
        if (c && m.width && m.height) {
          if (c.x + c.w > m.width || c.y + c.h > m.height) err('media', `/${i}/pdf_image/crop`, `切り出す範囲が画像（${m.width}×${m.height}）をはみ出す`);
          else if (c.w === m.width && c.h === m.height) err('media', `/${i}/pdf_image/crop`, '切り出す範囲が画像の全体（切り出さないなら crop を置かない）');
        }
        const key = `${m.origin_url}#${pdf.page}/${pdf.index}/${c ? [c.x, c.y, c.w, c.h].join(',') : ''}`;
        if (seenPdf.has(key)) err('media', `/${i}/pdf_image`, `同じ写真の行が重なる：${m.origin_url} の ${pdf.page} 頁 ${pdf.index} 番（${seenPdf.get(key)} と 1 行にまとめ、depicts に並べる）`);
        seenPdf.set(key, m.id);
      }
    } else {
      if (m.image_url === undefined) err('media', `/${i}`, '画像の URL（image_url）も PDF の中の画像（pdf_image）も無い');
      // 公開のときに取り込めるのは、Commons と、許した置き場（fetch-images.mjs の DIRECT_IMAGE_RES）の画像だけ
      const direct = isDirectImageUrl(m.image_url);
      if (options.publish && m.image_url !== undefined && !direct && !COMMONS_UPLOAD_RE.test(m.image_url)) {
        err('media', `/${i}/image_url`, `取り込める置き場の画像でない：${m.image_url}`);
      }
      // 1 つの PDF・1 つの頁に写真が何枚もある（統幕の PDF・海上保安レポート）ので、頁の重なりは Commons などの行でだけ見る。許した置き場の写真は画像の URL の重なりを見る
      const page = direct ? m.image_url : m.page_url;
      if (seenPage.has(page)) err('media', `/${i}/${direct ? 'image_url' : 'page_url'}`, `同じ${direct ? '画像' : '頁の写真'}の行が重なる：${page}（${seenPage.get(page)}）`);
      seenPage.set(page, m.id);
    }
    if (options.publish) {
      for (const key of ['page_url', 'image_url', 'origin_url']) {
        if (m[key] && EXAMPLE_HOST_RE.test(m[key])) err('media', `/${i}/${key}`, `公開データに見本の URL がある：${m[key]}`);
      }
    }

    // 日付：暦として正しく、未来でない
    if (m.date !== undefined) {
      if (!isRealDate(m.date)) err('media', `/${i}/date`, `ありえない日付：${m.date}`);
      else if (lowerBound(m.date) > now) err('media', `/${i}/date`, `撮影日が未来：${m.date}`);
    }
    if (!isRealDate(m.retrieved)) err('media', `/${i}/retrieved`, `ありえない日付：${m.retrieved}`);
    else if (m.retrieved > now) err('media', `/${i}/retrieved`, `未来の日付：${m.retrieved}`);

    // 目で見ていない写真（visually_checked: false）を high にしない（1 段下げるか low）
    if (!m.visually_checked && m.conf === 'high') {
      err('media', `/${i}/conf`, '目視は未確認（visually_checked: false）の写真を high にしている（1 段下げるか low にする）');
    }
    // 透かしのある写真は、改変の条件に透かしを消さないことを書く
    if ([m.basis, m.note].some((t) => t?.includes('透かし')) && !m.modification.includes('透かし')) {
      err('media', `/${i}/modification`, '透かしのある写真の改変の条件に、透かしを消さないことが無い');
    }
  });
}

/** 置き場 1 つぶんを読んで確かめる */
export function checkDir(dir, options = {}) {
  const { data, files, errors: loadErrors } = loadData(dir);
  if (loadErrors.length) return { errors: loadErrors, warnings: [] };
  return checkData(data, files, options);
}

// ---- コマンドとして動かしたとき ----

function escapeAnnotation(s) {
  return s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ['data', 'examples'];
  const inActions = process.env.GITHUB_ACTIONS === 'true';
  let failed = false;
  for (const d of dirs) {
    const dir = resolve(ROOT, d);
    const { errors, warnings } = checkDir(dir, { publish: basename(dir) === 'data' });
    for (const w of warnings) {
      console.warn(`注意 ${w.file}${w.path}：${w.message}`);
      if (inActions) console.log(`::warning file=${w.file}::${escapeAnnotation(`${w.path} ${w.message}`)}`);
    }
    for (const e of errors) {
      console.error(`誤り ${e.file}${e.path}：${e.message}`);
      if (inActions) console.log(`::error file=${e.file}::${escapeAnnotation(`${e.path} ${e.message}`)}`);
    }
    console.log(`${d}：誤り ${errors.length} 件、注意 ${warnings.length} 件`);
    // 注釈は種類ごとに 10 件で切れるので、件数の要約を notice で 1 行出す
    if (inActions) console.log(`::notice title=${d} の件数::${d}：誤り ${errors.length} 件、注意 ${warnings.length} 件`);
    if (errors.length) failed = true;
  }
  process.exit(failed ? 1 : 0);
}
