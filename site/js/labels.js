// 記号 → 画面の日本語。

export const CONF_JA = { high: '高', medium: '中', low: '低' };

/** 艦種の区分（語彙の category）。並びもこの順 */
export const CATEGORY_JA = { combatant: '戦闘艦艇', auxiliary: '補助艦艇', coast_guard: '海警', militia: '海上民兵', government: '公船' };

export const STATUS_JA = {
  planned: '計画',
  building: '建造中',
  fitting_out: '艤装中',
  trials: '試験中',
  active: '就役中',
  reserve: '予備役',
  retired: '退役',
  transferred: '移管',
};
/** 絞り込みに出す順 */
export const STATUS_ORDER = ['active', 'trials', 'fitting_out', 'building', 'planned', 'reserve', 'retired', 'transferred'];

export const SERVICE_JA = {
  navy: '海軍', army: '陸軍', air: '空軍', rocket: 'ロケット軍', marines: '海兵隊',
  joint: '統合', coast_guard: '沿岸警備隊', militia: '海上民兵', government: '公船', other: 'その他',
};

export const PLACE_KIND_JA = {
  naval_base: '海軍基地', port: '港', shipyard: '造船所', air_base: '航空基地', army_base: '陸軍基地', other: 'その他',
};

export const EQ_KIND_JA = {
  sam: '艦対空ミサイル',
  asm: '対艦・対地ミサイル',
  ballistic: '弾道ミサイル',
  asw_weapon: '対潜ミサイル・ロケット',
  torpedo: '魚雷',
  gun: '砲',
  ciws: '近接防御火器',
  vls: 'VLS',
  launcher: '発射機',
  radar_search: '捜索レーダー',
  radar_fc: '射撃管制レーダー',
  radar_nav: '航海レーダー',
  sonar: 'ソナー',
  ew: '電子戦',
  decoy: 'デコイ',
  mine: '機雷',
  mcm: '掃海具・機雷掃討具',
  laser: 'レーザー兵器',
  eo: '光学・赤外線',
  fcs: '射撃管制装置',
  other: 'そのほか',
};
/** 装備の種類のまとまり（「装備から」探す画面。kinds は性能まで調べた装備の種類） */
export const EQ_GROUPS = [
  { key: 'missile', label: 'ミサイル・ロケット', kinds: ['sam', 'asm', 'ballistic'] },
  { key: 'torpedo', label: '魚雷・発射管', kinds: ['torpedo'] },
  { key: 'asw', label: '対潜ロケット・爆雷', kinds: ['asw_weapon'] },
  { key: 'gun', label: '砲・近接防御', kinds: ['gun', 'ciws'] },
  { key: 'launcher', label: 'VLS・発射機', kinds: ['vls', 'launcher'] },
  { key: 'radar', label: 'レーダー・射撃管制', kinds: ['radar_search', 'radar_fc', 'radar_nav', 'eo', 'fcs'] },
  { key: 'sonar', label: 'ソナー', kinds: ['sonar'] },
  { key: 'ew', label: '電子戦・デコイ', kinds: ['ew', 'decoy'] },
  { key: 'mine', label: '機雷・掃海具', kinds: ['mine', 'mcm'] },
  { key: 'other', label: 'そのほか', kinds: ['laser', 'other'] },
];

export const NAME_KIND_JA = {
  chinese: '中国名', export: '輸出名', nato: 'NATO 名', us: '米国の名', russian: 'ロシア名', former: '旧名',
  designation: '型式', variant: '派生', land_based: '陸上型の名', origin: '元の装備', other: '別名',
};

/** 航空機の種類（一覧の並びの順） */
export const AC_KIND_JA = {
  fighter: '戦闘機', attack: '攻撃機・戦闘爆撃機', bomber: '爆撃機', asw: '対潜哨戒機', aew: '早期警戒機', recon: '偵察・情報収集機', ew: '電子戦機',
  tanker: '空中給油機', transport: '輸送機', helicopter: 'ヘリコプター', sar: '救難・飛行艇', uav: '無人機', trainer: '練習機', other: 'その他',
};
export const AC_NAME_KIND_JA = { designation: '型式', nickname: '愛称', nato: 'NATO 名', variant: '派生' };
/** 航空機の諸元：[鍵, 名, 単位] */
export const AC_SPEC_FIELDS = [
  ['crew', '乗員', '名'], ['length_m', '全長', 'm'], ['span_m', '全幅', 'm'], ['rotor_diameter_m', '主回転翼の直径', 'm'], ['height_m', '全高', 'm'], ['wing_area_m2', '翼面積', 'm²'],
  ['weight_empty_kg', '空虚重量', 'kg'], ['weight_normal_to_kg', '通常の離陸重量', 'kg'], ['weight_max_to_kg', '最大離陸重量', 'kg'], ['fuel_internal_kg', '機内燃料', 'kg'],
  ['engine', 'エンジン', ''], ['thrust_kn', '推力', 'kN'], ['power_kw', '出力', 'kW'], ['speed_mach', '最大速度（マッハ）', ''], ['speed_kmh', '最大速度', 'km/h'],
  ['ceiling_m', '実用上昇限度', 'm'], ['climb_ms', '上昇率', 'm/s'], ['g_limit', '荷重制限', 'G'],
  ['range_km', '航続距離', 'km'], ['combat_radius_km', '戦闘行動半径', 'km'], ['endurance_h', '滞空時間', '時間'], ['payload_kg', '最大の搭載量', 'kg'], ['hardpoints', '外部の搭載箇所', 'か所'],
];

export const CAPACITY_KIND_JA = { load: '搭載', replenishment: '補給' };

export const SOURCE_KIND_JA = { web: 'web', print: '刊行物', analysis: '推定・まとめ' };

/** 艦級の諸元：[鍵, 名, 単位]（単位の無いものは値の形で決まる） */
export const SPEC_FIELDS = [
  ['displacement_t', '排水量', 't'],
  ['displacement_light_t', '軽荷排水量', 't'],
  ['displacement_standard_t', '基準排水量', 't'],
  ['displacement_normal_t', '常備排水量', 't'],
  ['displacement_full_t', '満載排水量', 't'],
  ['displacement_surfaced_t', '水上排水量', 't'],
  ['displacement_submerged_t', '水中排水量', 't'],
  ['length_m', '全長', 'm'],
  ['beam_m', '全幅', 'm'],
  ['draft_m', '喫水', 'm'],
  ['propulsion', '機関', null],
  ['power', '出力', null],
  ['speed_kn', '速力', 'kn'],
  ['speed_surfaced_kn', '水上速力', 'kn'],
  ['speed_submerged_kn', '水中速力', 'kn'],
  ['range', '航続', null],
  ['test_depth_m', '潜航深度', 'm'],
  ['crew', '乗員', '名'],
  ['crew_air', '航空要員', '名'],
  ['crew_staff', '幕僚', '名'],
  ['troops', '兵員', '名'],
  ['endurance_days', '自持', '日'],
];

/** 装備の性能：[鍵, 名, 単位, 形]。形：num（数）・text・range（射程・探知距離）・band・date */
export const PERF_FIELDS = [
  ['category', '種類', null, 'text'],
  ['function', '役目', null, 'text'],
  ['range_km', '射程', 'km', 'range'],
  ['range_nmi', '射程', 'nmi', 'range'],
  ['range_m', '射程', 'm', 'range'],
  ['detection_range_km', '探知距離', 'km', 'range'],
  ['tracking_range_km', '追尾距離', 'km', 'range'],
  ['altitude_km', '射高・高度', 'km', 'num'],
  ['altitude_m', '射高・高度', 'm', 'num'],
  ['depth_m', '深度', 'm', 'num'],
  ['speed_mach', '速度', 'マッハ', 'num'],
  ['speed_kn', '速度', 'kn', 'num'],
  ['guidance', '誘導', null, 'text'],
  ['flight_profile', '飛び方', null, 'text'],
  ['propulsion', '動力', null, 'text'],
  ['launch', '発射', null, 'text'],
  ['warhead', '弾頭', null, 'text'],
  ['warhead_kg', '弾頭重量', 'kg', 'num'],
  ['throw_weight_kg', '投射重量', 'kg', 'num'],
  ['cep_m', 'CEP', 'm', 'num'],
  ['probability', '確率', null, 'num'],
  ['caliber_mm', '口径', 'mm', 'num'],
  ['barrels', '砲身', null, 'num'],
  ['rate_rpm', '発射速度', '発/分', 'num'],
  ['muzzle_velocity_ms', '初速', 'm/s', 'num'],
  ['ammunition', '弾', null, 'text'],
  ['rounds', '弾数', '発', 'num'],
  ['rounds_per_cell', '1 セルの弾数', '発', 'num'],
  ['per_mount', '連装数', null, 'num'],
  ['tubes', '発射筒', null, 'num'],
  ['cell_size_mm', 'セルの大きさ', 'mm', 'num'],
  ['cell_depth_m', 'セルの深さ', 'm', 'num'],
  ['cells_per_module', '1 モジュールのセル', null, 'num'],
  ['length_m', '全長', 'm', 'num'],
  ['length_mm', '全長', 'mm', 'num'],
  ['diameter_mm', '直径', 'mm', 'num'],
  ['diameter_m', '直径', 'm', 'num'],
  ['mass_kg', '重量', 'kg', 'num'],
  ['mass_t', '重量', 't', 'num'],
  ['band', '帯域', null, 'band'],
  ['freq_ghz', '周波数', 'GHz', 'num'],
  ['freq_mhz', '周波数', 'MHz', 'num'],
  ['wavelength_cm', '波長', 'cm', 'num'],
  ['peak_power_kw', '尖頭出力', 'kW', 'num'],
  ['power_kw', '出力', 'kW', 'num'],
  ['antenna', 'アンテナ', null, 'text'],
  ['antenna_diameter_m', 'アンテナ径', 'm', 'num'],
  ['elements', '素子数', null, 'num'],
  ['beamwidth_deg', 'ビーム幅', '°', 'num'],
  ['rotation_rpm', '回転', 'rpm', 'num'],
  ['tracks', '同時追尾', null, 'num'],
  ['reaction_s', '反応時間', '秒', 'num'],
  ['mode', '方式', null, 'text'],
  ['fire_control', '組む射撃管制', null, 'text'],
  ['ioc', '配備', null, 'date'],
  ['developer', '開発', null, 'text'],
];

/**
 * 国（README の「国と範囲」の表の順）。name は国の名、title は頁の見出しの上に出す範囲の名
 * 国を選ぶまでは中国（DEFAULT_COUNTRY）。中国の URL には country を付けない
 */
export const COUNTRIES = [
  { code: 'CN', name: '中国', title: '中国海軍・海警・海上民兵・公船' },
  { code: 'JP', name: '日本', title: '海上自衛隊' },
  { code: 'TW', name: '台湾', title: '中華民国海軍' },
  { code: 'KR', name: '韓国', title: '大韓民国海軍' },
  { code: 'KP', name: '北朝鮮', title: '朝鮮人民軍海軍' },
  { code: 'RU', name: 'ロシア', title: 'ロシア太平洋艦隊' },
  { code: 'US', name: '米国', title: '米太平洋艦隊' },
];
export const COUNTRY_CODES = COUNTRIES.map((c) => c.code);
export const DEFAULT_COUNTRY = 'CN';
export const countryInfo = (code) => COUNTRIES.find((c) => c.code === code) ?? COUNTRIES[0];
