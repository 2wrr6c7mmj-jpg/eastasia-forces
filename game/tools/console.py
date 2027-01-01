# 戦闘指揮所のコンソールの映像（描き出した連番の PNG）を、ゲームが読む 1 つずつのファイルにまとめる：
#   python3 game/tools/console.py <横長のコマの置き場> <縦長のコマの置き場> [画質]
# コマは 000.png から続く番号。出す先は src/m/con-l.bin・con-p.bin。中身の形は src/console.js の頭の説明
import glob
import io
import os
import struct
import sys

from PIL import Image

M = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'm')


def pack(src, out, quality):
    frames = sorted(glob.glob(os.path.join(src, '[0-9][0-9][0-9].png')))
    if not frames or [int(os.path.basename(p)[:3]) for p in frames] != list(range(len(frames))):
        sys.exit(f'{src}：コマの番号が 000 から続いていない')
    body = []
    for p in frames:
        b = io.BytesIO()
        Image.open(p).convert('RGB').save(b, 'WEBP', quality=quality, method=6)
        body.append(b.getvalue())
    with open(out, 'wb') as f:
        f.write(struct.pack(f'<{len(body) + 1}I', len(body), *map(len, body)) + b''.join(body))
    print(f'{os.path.basename(out)}：{len(body)} コマ、{os.path.getsize(out) / 1048576:.2f} MB')


if __name__ == '__main__':
    q = int(sys.argv[3]) if len(sys.argv) > 3 else 82
    for name, src in zip(('con-l.bin', 'con-p.bin'), sys.argv[1:3]):
        pack(src, os.path.join(M, name), q)
