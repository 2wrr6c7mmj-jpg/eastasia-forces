# 書体を、ゲームで使う字だけに切り出す。画面に新しい字を足したら回す（足し忘れは game.test.mjs が見つける）
#   npm i --prefix <置き場> @expo-google-fonts/noto-sans-jp @expo-google-fonts/barlow-semi-condensed @expo-google-fonts/barlow-condensed
#   pip install fonttools brotli
#   python3 game/tools/fonts.py <置き場>/node_modules/@expo-google-fonts
# j4・j5 日本語（標準・中太）、l4〜l6 英数字、n4・n5 計器用に数字を等幅の字形へ差し替えた物（canvas でも桁がそろう）、c6 題字と評定
import glob, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont

S = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', '')
F = os.path.join(sys.argv[1], '')
T = set()
for p in glob.glob(S + '*.js') + glob.glob(S + '*.html') + glob.glob(S + '*.css') + [S + 'm/index.json', S + 'm/gear.json'] + glob.glob(S + '*.webmanifest'):
    if p.endswith('three.min.js') or p.endswith('models.html'):
        continue
    T |= set(open(p, encoding='utf8').read())
# 艦の名前を付ける時などに使いそうな字も足す（かな全部、英数字、記号）。無い漢字は端末の書体で出る
T |= set(map(chr, range(0x3041, 0x3097))) | set(map(chr, range(0x30A1, 0x30FD))) | set(map(chr, range(0x20, 0x7f)))
T |= set('　、。・「」『』（）！？ー〜…―−×÷±°′″→←↑↓▲▼◀▶■□●○◎△▽／％＋－＝：；')
T = {c for c in T if ord(c) >= 32}


def cut(src, out, text, tnum=False, feats=()):
    f = TTFont(src, recalcTimestamp=False)
    if tnum:
        g = f['GSUB'].table
        m = {}
        for r in g.FeatureList.FeatureRecord:
            if r.FeatureTag == 'tnum':
                for i in r.Feature.LookupListIndex:
                    for st in g.LookupList.Lookup[i].SubTable:
                        st = getattr(st, 'ExtSubTable', st)
                        if hasattr(st, 'mapping'):
                            m.update(st.mapping)
        for t in f['cmap'].tables:
            if t.isUnicode():
                for c in range(0x30, 0x3a):
                    if t.cmap.get(c) in m:
                        t.cmap[c] = m[t.cmap[c]]
    o = subset.Options()
    o.layout_features = list(feats)
    o.hinting = False
    o.flavor = 'woff2'
    o.name_IDs = [0, 1, 2, 13, 14]
    o.notdef_outline = True
    o.drop_tables += ['GSUB', 'GPOS'] if not feats else []
    s = subset.Subsetter(o)
    s.populate(text=''.join(sorted(text)))
    s.subset(f)
    subset.save_font(f, out, o)
    have = set(f.getBestCmap())
    miss = [c for c in text if ord(c) not in have]
    print(os.path.basename(out), os.path.getsize(out) // 1024, 'KB', len(have), '字　無い字', ''.join(miss)[:60])


A = set(map(chr, range(0x20, 0x7f))) | set('°′″−–×±·•→←↑↓')
N, O, B = F + 'noto-sans-jp/', S + 'font/', F + 'barlow-semi-condensed/'
cut(N + '400Regular/NotoSansJP_400Regular.ttf', O + 'j4.woff2', T)
cut(N + '500Medium/NotoSansJP_500Medium.ttf', O + 'j5.woff2', T)
for w, d in ((4, '400Regular/BarlowSemiCondensed_400Regular'), (5, '500Medium/BarlowSemiCondensed_500Medium'), (6, '600SemiBold/BarlowSemiCondensed_600SemiBold')):
    cut(B + d + '.ttf', O + f'l{w}.woff2', A, False, ('kern', 'tnum'))
    if w < 6:
        cut(B + d + '.ttf', O + f'n{w}.woff2', set('0123456789.,:%'), True)
cut(F + 'barlow-condensed/600SemiBold/BarlowCondensed_600SemiBold.ttf', O + 'c6.woff2', A, False, ('kern',))
