// 装備の名前から艦級を引く索引。
// 性能まで調べた装備（data/equipment.json の行）のほかに、艦級の武装・搭載機器に名前だけが載る装備も引けるようにする。
// 艦級の側の書き方は出典で揺れる（「ファランクス CIWS」「ファランクス 20 mm」）ので、括弧の補足・役目の語・細かい型の違いを落とした
// 「まとめ名」で束ねる。まとめ名は引くためだけの物で、画面には艦級ごとに元の書き方を添える。データは変えない。
import { firstValue } from './claims.js';
import { EQ_GROUPS, COUNTRY_CODES } from './labels.js';

/** 艦級の行の、装備の載る項目：[鍵, claim の取り出し方] */
const FIELDS = [
  ['armament', (c) => c.armament],
  ['radar', (c) => c.sensors?.radar],
  ['fire_control', (c) => c.sensors?.fire_control],
  ['sonar', (c) => c.sensors?.sonar],
  ['ew', (c) => c.sensors?.ew],
];

/** 同じ装備の書き方の違い：[形, まとめ名]。別の装備を 1 つにしないよう、名の分かる物だけを書く */
const ALIASES = [
  [/ファランクス/, 'ファランクス CIWS'],
  [/^(?:[RU]GM-84[A-Z]* ?)?(?:サブ・)?ハープーン(?!・)|^魚叉$/, 'ハープーン'],
  [/^トマホーク(?!・)/, 'トマホーク'],
  [/^ESSM/, 'ESSM'],
  [/^(?:RUM-139 )?VL-ASROC$|^アスロック/, 'アスロック（ASROC）'],
  [/^SeaRAM/, 'SeaRAM'],
  [/^(?:RIM-116 )?RAM(?: |$)/, 'RAM（RIM-116）'],
  [/^(?:RGM-184A )?NSM$/, 'NSM'],
  [/シースパロー発射機$/, 'シースパロー発射機'],
  [/^SM-2/, 'SM-2'],
  [/^SM-3/, 'SM-3'],
  [/^SM-6/, 'SM-6'],
  [/^(?:オート・メラーラ|OTO ?メラーラ|OTO Melara|Otobreda).*76 ?mm/, 'オート・メラーラ 76 mm 砲'],
  [/^(?:オート・メラーラ|OTO ?メラーラ).*127 ?mm|^127 mm\/54 オート・メラーラ/, 'オート・メラーラ 127 mm 砲'],
  [/Mk 45(?: |$)/, 'Mk 45 127 mm 砲'],
  [/^Mk 38(?: |$)/, 'Mk 38 機関砲'],
  [/^Mk 41(?: |$)/, 'Mk 41 VLS'],
  [/^Mk 32 .*魚雷発射/, 'Mk 32 魚雷発射管'],
  [/^Mk 48 (?:Mod ?6 AT )?魚雷$/, 'Mk 48 魚雷'],
  [/^SSM-700K/, 'SSM-700K 海星'],
  [/^雄風三型/, '雄風三型'],
  [/^海劍/, '海劍'],
  [/^T-?75(?: |$)/, 'T-75 20 mm 機関砲'],
  [/^T-?74(?: |$)/, 'T-74 機関銃'],
  [/ゴールキーパー/, 'ゴールキーパー CIWS'],
  [/^(?:ブレダ|S&T 大宇|ハンファ).*40 ?mm|^40L70K/, null], // メーカーの違う 40 mm 砲は束ねない
  [/^12\.7 mm|^(?:M2|M2HB|K6)(?: 12\.7 mm)? 機関銃$/, '12.7 mm 機関銃'],
  [/^AK-630/, 'AK-630'],
  [/^AK-230/, 'AK-230'],
  [/^A-190(?: |$)/, 'A-190 100 mm'],
  [/^RBU[- ]1200(?: mines)?$/, 'RBU-1200'],
  [/^P-15 Termit|^SS-N-2 Styx/, 'P-15（SS-N-2 Styx）'],
  [/^Kh-35$|^3M24$|^SS-N-25/, 'Kh-35（SS-N-25）'],
  [/^HOS-30\d/, 'HOS-301〜303 324 mm 魚雷発射管'],
  [/^(?:AN\/)?(SPS-49|BPS-15|SLQ-32|SLQ-25)(?!\d|K)/, (m) => `AN/${m[1]}`],
  [/^(?:AN\/)?(SPS-95K)$/, 'SPS-95K'],
  [/^(?:AN\/)?(SPY-\d)(?!\d)/, (m) => `AN/${m[1]}`],
  [/^AN\/([A-Z]{3}-\d+)/, (m) => `AN/${m[1]}`],
  [/^((?:OPS|OQS|OQQ|OQR|ZPS|ZQQ|ZQS|NOLQ|NOLR|FCS)-\d+)(?!\/|\d)/, (m) => m[1]],
  [/^((?:SLQ-2|SQS-2)\d+)/, (m) => `${m[1]}K`],
  [/^STIR/, 'STIR'],
  [/^(?:9K32 )?Strela[- ]2$/, 'Strela-2'],
  [/^SA-N-8/, 'SA-N-8'],
  [/^Don[- ]2/, 'Don-2'],
  [/^(\d+[A-Z]*型) ?(?:レーダー|Pot Head|Square Tie)$/, (m) => m[1]],
  [/^CAS /, 'CAS'],
  [/^S-10(?: |$)/, 'S-10 水中航走式機雷掃討具'],
  [/^MW ?08$/, 'MW08'],
  [/^ST-?1802$/, 'ST-1802'],
  [/^(?:Mk 36(?: |$)|SRBOC$|Mk 137(?: |$))/, 'Mk 36 SRBOC'],
  [/^(?:Mk 53 )?Nulka$/, 'Mk 53 Nulka'],
];
/** 型番の後ろに付く役目の語 */
const ROLE_TAIL = / (?:艦首(?:ソナー)?|球形艦首ソナー|曳航(?:ソナー|アレイ)?|船体装備|可変深度ソナー|吊下|対水上(?:捜索|・航海)?|対空(?:捜索|・対水上捜索)?|\d ?次元(?:対空)?|航海(?:レーダー)?|捜索|多機能|目標捕捉|(?:砲|ミサイル|水中)?射撃管制|デコイ発射機|ESM|PESA|AESA)$/;

/** 名前 → まとめ名 */
export function gearKey(name) {
  const s = String(name ?? '').replace(/（[^（）]*）/g, '').replace(/\s+/g, ' ').trim() || String(name ?? '').trim();
  for (const [re, to] of ALIASES) {
    const m = re.exec(s);
    if (m && to !== null) return typeof to === 'function' ? to(m) : to;
    if (m) return s;
  }
  const t = s.replace(ROLE_TAIL, '');
  return /[A-Za-z0-9]/.test(t) ? t : s;
}

/** 型の書かれていない総称（「533 mm 魚雷発射管」「航海レーダー」）か。一覧の後ろに回し、link も付けない */
const GENERIC_WORDS = /[\d.]+|mm|in(?=\s|$)|インチ|VLS|CIWS|AESA|ESM|SIGINT|RWR|[SXI] 帯|バンド|砲塔|機関砲|機関銃|機銃|ガトリング|有人|自動|遠隔操作|重|連装|単装|口径|礼|砲|短魚雷|対魚雷|魚雷|機雷|爆雷|小型|大型|簡易|敷設|投下軌条|投射機|発射(?:機|管|筒|口|の)?|外装|兵装|対潜|対艦|対空|潜水艦|自走|水中|固定|誘導|巡航|弾道|ミサイル|ロケット|汎用|用|レーダー|フェーズドアレイ|航海|射撃管制|光学|ソナー|ソーナー|艦首|船体|装備|曳航|側面|舷側|多線列|受動|探知|可変深度|高周波|アレイ|大開口|球形|下部|海底走査|探索|攻撃|回避|機械式|感応式|掃海具|サイドスキャン|デコイ|チャフ|傍受|電波方向|各種|感応式|機械式|の|面回転|面|[\s・／/、～〜×-]/g;
export const isGeneric = (key) => !/\d式/.test(key) && key.replace(GENERIC_WORDS, '') === '';

/** 種類のまとまり（EQ_GROUPS の鍵） */
export function gearGroup(field, v, key) {
  if (/掃討具/.test(key)) return 'mine';
  if (field === 'radar' || field === 'fire_control') return 'radar';
  if (field === 'sonar' || field === 'ew') return field;
  if (/HELIOS|ODIN|Coyote|^21KM$|^81式$|礼砲|魚雷・ミサイル|各種/.test(key)) return 'other';
  if (/機雷|掃海|掃討/.test(key) || v.kind === 'mine' || v.kind === 'minesweeping') return 'mine';
  if (/デコイ/.test(key)) return 'ew';
  if (/魚雷発射管|魚雷$|魚雷システム/.test(key) || v.kind === 'torpedo') return 'torpedo';
  if (/ASROC|投射ロケット|RBU|爆雷|対潜|Otvet|オトヴェト|RPK-|SS-N-14|長纓/.test(key)) return 'asw';
  if (/(?:^| )(?:324|533|650|533 mm・650) mm|K-731|フトリャル|ポセイドン/.test(key)) return 'torpedo';
  if (/VLS|発射口|ペイロード|^VPM$|GMLS|^Mk (?:13|26|48|141)(?: |$)|弾道ミサイル発射筒/.test(key)) return 'launcher';
  if (/Grad|ロケット/.test(key)) return 'missile';
  if (/ mm|砲|インチ|機関銃|CIWS|SeaRAM|^AK-|^エリコン/.test(key) || v.kind === 'close_in' || v.kind === 'gun') return 'gun';
  return 'missile';
}

/** 性能まで調べた装備の種類 → まとまり */
export const groupOfKind = (kind) => EQ_GROUPS.find((g) => g.kinds.includes(kind))?.key ?? 'other';

/**
 * 名前の中に書かれたほかの装備：「Mk 41 VLS（SM-2 Block IIIB/IV・SM-6）」の SM-2 と SM-6、「トマホーク・ハープーン・Mk 48」の 3 つ。
 * 部分一致では引かない（「RAM」が SeaRAM に、「Mk 46」が 30 mm 砲に当たる）。区切って、1 つずつまとめ名にする
 */
const INNER_ALIASES = { 海竜: '海竜 戦術対地ミサイル', 'SQS-53C': 'AN/SQS-53', 'SPQ-9B': 'AN/SPQ-9', 'JM61R-MS': 'JM61R-MS 20 mm', 'Mk 141': 'Mk 141 ハープーン発射機' };
const innerKey = (x) => {
  const t = x.trim().replace(/^(?:後に|現在は|\d+ 番艇以降は) ?/, '');
  // 名前の中の「Mk 46・Mk 48」は魚雷（発射機の Mk 48 は、名前の頭にだけ書かれる）
  return INNER_ALIASES[t] ?? gearKey(t.replace(/^(Mk (?:46|48))(?: Mod ?\d+)?(?: 魚雷)?$/, '$1 魚雷'));
};
export function innerKeys(name) {
  const s = String(name ?? '');
  const inner = [...s.matchAll(/（([^（）]*)）/g)].flatMap((m) => m[1].split(/[・、／]/));
  const outer = s.replace(/（[^（）]*）/g, '');
  const parts = /・/.test(outer) ? outer.split('・') : [];
  // 「Mk 48 用 21 in 魚雷発射管」「Mk 141 ハープーン発射機」
  const m = /^(Mk \d+) 用 .*魚雷発射管/.exec(outer);
  if (m) parts.push(m[1]);
  if (/ハープーン発射機/.test(outer)) parts.push('ハープーン');
  return [...new Set([...inner, ...parts].map(innerKey))].filter((k) => k && k !== gearKey(s));
}

/**
 * 名前だけの装備の索引：まとめ名 → { key, group, generic, uses: [{ cls, claim }], inside: [{ cls, claim }] }。
 * inside は、発射機などほかの装備の名前の中に書かれている分。
 * 性能の頁へ結んだ claim（equipment のある物）は、装備の行で引けるので入れない
 */
export function gearIndex(db) {
  if (db._gear) return db._gear;
  const out = new Map();
  for (const cls of db.classes) {
    if (!COUNTRY_CODES.includes(cls.country)) continue; // 表に無い国の艦級は、どの国の画面にも出ない
    for (const [field, get] of FIELDS) {
      for (const claim of get(cls) ?? []) {
        if (claim.equipment?.length || !claim.v?.name) continue;
        const key = gearKey(claim.v.name);
        if (!out.has(key)) out.set(key, { key, group: gearGroup(field, claim.v, key), generic: isGeneric(key), uses: [], inside: [] });
        out.get(key).uses.push({ cls, claim });
      }
    }
  }
  for (const g of [...out.values()]) {
    for (const u of g.uses) {
      for (const k of innerKeys(u.claim.v.name)) {
        const to = out.get(k);
        if (to && !to.generic && !to.uses.some((x) => x.cls === u.cls)) to.inside.push(u);
      }
    }
  }
  db._gear = out;
  return out;
}

/**
 * まとめ名 → 性能まで調べた装備の行。艦級の側でその名の claim がどれも指している装備が、ちょうど 1 つのとき。
 * 別名の一致では結ばない（「Band Stand」は型の違うレーダーにも使われ、「344型」「362型」は出典の書き方が混ざっている）
 */
export function gearEquipment(db, key) {
  // どの装備とも決めなかった claim が同じ名に残っていれば、結ばない（同じ「EOTS」でも型の分からない艦級がある）
  if (gearIndex(db).has(key)) return null;
  if (!db._gearEq) {
    db._gearEq = new Map();
    for (const cls of db.classes) for (const [, get] of FIELDS) for (const claim of get(cls) ?? []) {
      if (!claim.equipment?.length || !claim.v?.name) continue;
      const k = gearKey(claim.v.name);
      const have = db._gearEq.get(k);
      db._gearEq.set(k, have ? have.filter((id) => claim.equipment.includes(id)) : claim.equipment);
    }
  }
  const ids = db._gearEq.get(key) ?? [];
  return ids.length === 1 && !isGeneric(key) ? db.byId.get(ids[0]) ?? null : null;
}

/** 性能の値があるか（名前・役目・開発元・配備の年だけの行は「性能あり」にしない） */
const NOT_PERF = new Set(['function', 'developer', 'category', 'ioc', 'launch', 'mode']);
export const hasPerf = (e) => Object.keys(e.perf ?? {}).some((k) => !NOT_PERF.has(k));

/** 国の装備の一覧：[{ group, label, items: [{ id | key, name, n（艦級の数）, generic }] }]。型の分かる物・艦級の多い順 */
export function gearList(db, country, equipmentOf, labelOf, collator) {
  const items = [];
  for (const e of equipmentOf) items.push({ id: e.id, perf: hasPerf(e), name: labelOf(e), group: groupOfKind(firstValue(e.kind)), n: new Set((db.eqUsedBy.get(e.id) ?? []).filter((u) => u.cls.country === country).map((u) => u.cls.id)).size, generic: false });
  for (const g of gearIndex(db).values()) {
    const n = new Set([...g.uses, ...g.inside].filter((u) => u.cls.country === country).map((u) => u.cls.id)).size;
    if (n) items.push({ key: g.key, name: g.key, group: g.group, n, generic: g.generic });
  }
  items.sort((a, b) => a.generic - b.generic || b.n - a.n || collator.compare(a.name, b.name));
  return EQ_GROUPS.map((g) => ({ group: g.key, label: g.label, items: items.filter((x) => x.group === g.key) })).filter((g) => g.items.length);
}

/** 装備の名前の探す文字：書き方の揺れ（空白・ハイフン・中黒）を落とした形も添える */
export const gearText = (g) => {
  const t = [g.key, ...g.uses.flatMap((u) => [u.claim.v.name, u.claim.v.designation ?? ''])].join(' ').normalize('NFKC').toLowerCase();
  return `${t} ${t.replace(/[-・]|(?<=[a-z]) (?=\d)/g, '')}`;
};
