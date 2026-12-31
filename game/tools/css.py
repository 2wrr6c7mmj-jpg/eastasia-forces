# css/a.css・b.css・c.css をつなぎ、src/style.css を作る： python3 game/tools/css.py
# 「12.5p」と書いた大きさは、rem に直す（1 rem の大きさは src/view.js が画面に合わせて決める）。px はそのまま残る
import re
from pathlib import Path
G = Path(__file__).resolve().parent.parent
def rem(m):
    v = f'{float(m[1]) / 16:.4f}'.rstrip('0').rstrip('.')
    return (v.replace('0.', '.', 1) if float(m[1]) < 16 else v) + 'rem'
s = ''.join((G / 'css' / f).read_text(encoding='utf-8') for f in ('a.css', 'b.css', 'c.css'))
s = re.sub(r'(?<![\w.#])(?<![a-z]-)(\d*\.?\d+)p\b', rem, s)
(G / 'src' / 'style.css').write_text(s, encoding='utf-8')
print(len(s) // 1024, 'KB')
