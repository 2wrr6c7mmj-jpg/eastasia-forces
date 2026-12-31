# 実在艦の形（src/m/a-*.json）で、外板のすぐ内側（0〜14 cm）に隠れた面を消す。numpy が要る
#   python3 game/tools/hidden.py game/src/m/a-055.json          数えるだけ
#   python3 game/tools/hidden.py game/src/m/a-055.json --write  書き直す
# 外板と数 cm しか離れていない面は、遠くから見ると重なって、縞になってちらつく。面を消しても頂点は残し、
# 3 つの角を同じ頂点にして見えなくするので、ファイルの大きさと、面の番号を使うほかの物は変わらない
import base64, json, sys
import numpy as np

F, WRITE = sys.argv[1], '--write' in sys.argv
raw = open(F, encoding='utf-8').read()
ship = next((v for v in json.loads(raw).values() if isinstance(v, dict) and 'va' in (v.get('body') or {})), None)
if not ship: sys.exit('形の入っていないファイル')
b = ship['body']; it = '<u4' if b['v'] > 65535 else '<u2'
def arr(k, t): return np.frombuffer(base64.b64decode(b[k]), t)
p = arr('p', '<i2').reshape(-1, 3).astype(float)      # 頂点（cm）。x 前、y 上、z 右
i = arr('i', it).reshape(-1, 3).copy(); kind = arr('k', 'u1')[i[:, 0].astype(int)]      # 0 が外板
T = p[i.astype(int)]; mid = T.mean(1); A = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
area = np.linalg.norm(A, axis=1) / 2 + 1e-9; nz = A[:, 2] / (2 * area)

hull = np.where((kind == 0) & (np.abs(nz) > .35) & (area > 20))[0]; H = T[hull]; lo = H.min(1) - .5; hi = H.max(1) + .5
D = (H[:, 1, 1] - H[:, 2, 1]) * (H[:, 0, 0] - H[:, 2, 0]) + (H[:, 2, 0] - H[:, 1, 0]) * (H[:, 0, 1] - H[:, 2, 1])
side = np.sign(H[:, :, 2].sum(1))

# 点のすぐ外側に、同じ舷の外板があるか
def covered(x, y, z, sg):
    q = np.where((lo[:, 0] <= x) & (hi[:, 0] >= x) & (lo[:, 1] <= y) & (hi[:, 1] >= y) & (np.abs(D) > 1e-6) & (side == sg))[0]
    if not len(q): return False
    h, d = H[q], D[q]
    a = ((h[:, 1, 1] - h[:, 2, 1]) * (x - h[:, 2, 0]) + (h[:, 2, 0] - h[:, 1, 0]) * (y - h[:, 2, 1])) / d
    e = ((h[:, 2, 1] - h[:, 0, 1]) * (x - h[:, 2, 0]) + (h[:, 0, 0] - h[:, 2, 0]) * (y - h[:, 2, 1])) / d
    g = 1 - a - e; gap = (a * h[:, 0, 2] + e * h[:, 1, 2] + g * h[:, 2, 2] - z) * sg
    return bool(((np.minimum(np.minimum(a, e), g) > -.02) & (gap >= -.4) & (gap <= 14)).any())

n, s = 0, 0
for t in np.where((kind != 0) & (np.abs(nz) > .35) & (np.abs(mid[:, 2]) > 5) & (mid[:, 1] > -300) & (mid[:, 1] < 1000))[0]:
    if all(covered(*q, np.sign(mid[t][2])) for q in (mid[t], *(T[t] * .96 + mid[t] * .04))): i[t] = i[t][0]; n += 1; s += area[t]
print(ship['id'], '隠れた面', n, '枚、', round(s / 1e4), 'm2')
if WRITE and n:
    new = base64.b64encode(i.astype(it).tobytes()).decode(); assert len(new) == len(b['i']) and raw.count(b['i']) == 1
    open(F, 'w', encoding='utf-8').write(raw.replace(b['i'], new))
