// 艦級の側面図（profiles/svg/<艦級>.svg、描いた艦級は profiles/index.json の drawn）を公開の出力に入れる。
// - 図の色はサイトの色の段に合わせる：背景は透明（見る人が選んだ背景が透ける）、外形の線と面は currentColor
//   （画面が強調の色を当てる。<use> の中へは color だけが継がれる）、目盛り・稜線・文字は青みの無い灰
// - 出す図の名前には中身の hash を入れ、長く（immutable）キャッシュする。一覧（profiles.json）は毎回確かめさせる
// - 出典の文字（原図・原写真の作者と利用条件）は図の左上に残し、画面では一覧の credit を読める大きさで添える
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

/** 側面図の一覧（公開の出力の置き場の直下。差し替えがすぐ出るよう profiles/ の外に置く） */
export const PROFILE_INDEX = 'profiles.json';
/** 側面図を置く所 */
export const PROFILE_DIR = 'profiles';
/** 画面の <use> が指す、図の根の id */
export const PROFILE_ROOT_ID = 'p';

/** 元の図の色 → 出す図の色。ここに無い色が図にあれば止める（サイトの色の決まりの外の色を出さない） */
export const COLOR_MAP = {
  'fill="#061219"': 'fill="none"', // 背景（透明にする）
  'fill="rgba(63,208,224,.07)"': 'fill="currentColor" fill-opacity=".08"', // 外形の面
  'stroke="#5fe3f2"': 'stroke="currentColor"', // 外形の線
  'stroke="#4f8796"': 'stroke="#6a6a70"', // 稜線・目盛り
  'stroke="#1f4250"': 'stroke="#34343a"', // 水線
  'fill="#020a0f"': 'fill="#000000"', // 暗い開口部
  'fill="#6f8791"': 'fill="#97979c"', // 文字（目盛り・全長・出典）
};
/** 出す図に許す色（上の写し先と none） */
export const ALLOWED_COLORS = new Set(['none', 'currentColor', '#6a6a70', '#34343a', '#000000', '#97979c']);

/** 利用条件の記号 → 名前と条文の URL */
export const PROFILE_LICENSES = {
  'CC-BY-NC-4.0': { name: 'CC BY-NC 4.0', url: 'https://creativecommons.org/licenses/by-nc/4.0/' },
  'CC-BY-SA-4.0': { name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' },
  'CC-BY-4.0': { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  'CC-BY-2.0': { name: 'CC BY 2.0', url: 'https://creativecommons.org/licenses/by/2.0/' },
  'PDL-1.0': { name: '公共データ利用規約（第1.0版）（PDL1.0）', url: 'https://www.digital.go.jp/resources/open_data/public_data_license_v1.0' },
  'PD-USGov': { name: 'パブリックドメイン（米国政府の著作物）', url: 'https://www.law.cornell.edu/uscode/text/17/105' },
  // 立体の粗い外形（profiles/holo/hand、tools/holo_rough.py）だけに使う。条文が無いので URL は無い。側面図としては出さない
  'model-manual': { name: '模型の説明書の図から読んだ数値だけを使う（図そのものは持たない）', url: null },
  'photo-read': { name: '写真・図から読んだ数値だけを使う（写真・図そのものは持たない）', url: null },
  'ops-estimate': { name: '運営の推定', url: null },
};

/** 立体の粗い外形だけに使う出典の種類（模型の説明書から読んだ数・写真や識別図から読んだ数・艦種の型の推定）。元の頁・利用条件の条文が無く、側面図としては出さない */
export const ROUGH_KINDS = new Set(['drawing', 'photo', 'estimate']);
const ROUGH_LICENSES = { drawing: 'model-manual', photo: 'photo-read', estimate: 'ops-estimate' };

const PD_TEXT = 'パブリックドメイン（米国政府の職員が職務で作った著作物。17 U.S.C. §105）';

/** 図の左上の出典の文字（x=8 の text）。無ければ null */
export function creditInSvg(svg) {
  const hit = /<text x="8" y="[0-9.]+"[^>]*>([^<]+)<\/text>/.exec(svg);
  return hit ? hit[1].trim() : null;
}

/** 元の図・写真の頁 */
export function sourcePage(src) {
  switch (src.kind) {
    case 'shipbucket': return src.drawing;
    case 'commons': return src.page;
    case 'commons_source': return `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(src.commons_file.replaceAll(' ', '_'))}`;
    case 'jso_pdf': return src.pdf;
    case 'oni_guide': return src.page;
    default: return null;
  }
}

/** 出典の文字。図に書いてあればそれ、無ければ（ONI の図・図に書いていない PD の写真）index.json の出典から組む */
export function profileCredit(row, svg) {
  const inSvg = creditInSvg(svg);
  if (inSvg) return inSvg;
  const s = row.source;
  const lent = s.borrowed_from ? `（${s.borrowed_from} の図を流用）` : '';
  if (s.kind === 'drawing') return `側面図の元：${s.author} の模型の説明書（${s.name}）の側面の図から読んだ数で起こした粗い外形（図は持たない）${lent}`;
  if (s.kind === 'photo') return `側面図の元：${s.author} の写真・図（${s.name}）から読んだ数で起こした粗い外形（写真・図は持たない）${lent}`;
  if (s.kind === 'estimate') return `側面図の元：${s.author}の推定（図も写真も無いので、艦種の型「${s.template}」を全長・全幅に合わせた粗い外形）${lent}`;
  if (s.kind === 'oni_guide') return `原図：${s.author}「${s.title}」（${s.date}、${PD_TEXT}）を元に外形を描いた`;
  if (s.kind === 'commons_source' || s.kind === 'commons') return `原写真：${s.author}（Wikimedia Commons、${PD_TEXT}）を元に外形を描いた`;
  throw new Error(`${row.class}：出典の文字が図に無く、組めない（${s.kind}）`);
}

/** 元の図を出す形に直す（色の置き換え・根の id）。崩れた図・許さない色・スクリプトは止める */
export function transformSvg(svg, cls = '') {
  if (!/^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(svg) || !/<\/svg>\s*$/.test(svg)) throw new Error(`${cls}：svg で始まらない・終わらない`);
  if (/<script|\son[a-z]+=|href=|<foreignObject|style=|<style/i.test(svg)) throw new Error(`${cls}：スクリプト・外への参照・style がある`);
  if (/^<svg[^>]*\sid=/.test(svg)) throw new Error(`${cls}：根に id がある`);
  let out = svg.replace(/^<svg /, `<svg id="${PROFILE_ROOT_ID}" `);
  for (const [from, to] of Object.entries(COLOR_MAP)) out = out.replaceAll(from, to);
  for (const [, c] of out.matchAll(/\s(?:fill|stroke)="([^"]*)"/g)) {
    if (!ALLOWED_COLORS.has(c)) throw new Error(`${cls}：決まりの外の色 ${c}`);
  }
  return out;
}

/** 図の大きさ（viewBox） */
export function svgSize(svg) {
  const hit = /^<svg[^>]*\sviewBox="0 0 ([0-9.]+) ([0-9.]+)"/.exec(svg);
  if (!hit) throw new Error('viewBox が読めない');
  return { w: Number(hit[1]), h: Number(hit[2]) };
}

/** 出す図の道筋（中身の hash の先頭 8 桁を名前に入れる） */
export const profilePath = (cls, buf) => `${PROFILE_DIR}/${cls}.${createHash('sha256').update(buf).digest('hex').slice(0, 8)}.svg`;

/**
 * 図の出典の文・元の頁・利用条件（側面図と立体で同じ形）。名前と URL の分からない利用条件、https でない URL は止める
 */
export function profileMeta(row, svg) {
  const credit = profileCredit(row, svg);
  const code = row.source.license;
  const lic = PROFILE_LICENSES[code];
  if (!lic) throw new Error(`${row.class}：利用条件 ${code} の名前と URL が無い`);
  if (ROUGH_KINDS.has(row.source.kind) || lic.url === null) {
    // 粗い外形：種類と利用条件の組が決まっている。元の頁は無い
    if (ROUGH_LICENSES[row.source.kind] !== code) throw new Error(`${row.class}：出典の種類 ${row.source.kind} に利用条件 ${code} は使えない`);
    if (row.method !== 'hand') throw new Error(`${row.class}：粗い外形（${row.source.kind}）は手描きの図（profiles/holo/hand）にだけ使える`);
    return { credit, page: null, page_label: null, license: { code, ...lic } };
  }
  const page = sourcePage(row.source);
  if (!/^https:\/\/[^\s"<>]+$/.test(page ?? '')) throw new Error(`${row.class}：元の頁の URL が https で始まらない（${page}）`);
  if (!/^https:\/\/[^\s"<>]+$/.test(lic.url)) throw new Error(`${row.class}：利用条件の URL が https で始まらない（${lic.url}）`);
  const pageLabel = ['shipbucket', 'oni_guide'].includes(row.source.kind) ? '原図' : '原写真';
  return { credit, page, page_label: pageLabel, license: { code, ...lic } };
}

/**
 * 公開の出力に入れる側面図と一覧を組む。
 * 返り値：files（{path, buf} の配列）と index（艦級の ID → {svg, w, h, credit, page, page_label, license}）
 */
export function buildProfiles(root, classIds) {
  const { drawn } = JSON.parse(readFileSync(join(root, 'profiles/index.json'), 'utf8'));
  const files = [];
  const index = {};
  for (const row of drawn) {
    if (index[row.class]) throw new Error(`${row.class}：側面図が 2 つある`);
    if (ROUGH_KINDS.has(row.source?.kind)) throw new Error(`${row.class}：粗い外形（${row.source.kind}）は側面図として出さない（立体だけに使う）`);
    if (classIds && !classIds.has(row.class)) throw new Error(`${row.class}：data/classes.json に無い艦級`);
    const raw = readFileSync(join(root, 'profiles/svg', `${row.class}.svg`), 'utf8');
    const meta = profileMeta(row, raw);
    const svg = transformSvg(raw, row.class);
    const buf = Buffer.from(svg);
    const path = profilePath(row.class, buf);
    files.push({ path, buf });
    index[row.class] = { svg: path, ...svgSize(svg), ...meta };
  }
  return { files, index };
}
