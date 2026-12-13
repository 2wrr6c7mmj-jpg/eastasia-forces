import json, os
_o=json.load(open(os.path.join(os.path.dirname(__file__),'cn_052d_outline.json')))
hull=' '.join(f'{x},{y}' for x,y in _o)
def P(*a): return ' '.join(f'{x},{y}' for x,y in a)
L=lambda pts,cls='d': f'<polyline class="{cls}" points="{P(*pts)}"/>'
R=lambda x,y,w,h,cls='d': f'<rect class="{cls}" x="{x}" y="{y}" width="{w}" height="{h}"/>'
C=lambda x,y,r,cls='d': f'<circle class="{cls}" cx="{x}" cy="{y}" r="{r}"/>'
parts=[]
# 舷側の稜線・甲板の縁・水線の帯
parts.append(L([(55,541),(1500,540),(1623,536),(1743,532),(1863,524),(1983,518),(2103,510),(2223,503),(2343,493),(2463,485),(2583,478),(2650,474)]))
parts.append(L([(398,542),(398,456)],'f'))
parts.append(L([(700,484),(1750,488)],'f'))
parts.append(L([(60,612),(2530,612)],'f'))
# 手すり
parts.append(L([(45,525),(350,525)],'r'))
parts.append(L([(1905,484),(2140,478)],'r')); parts.append(L([(2230,476),(2560,468)],'r'))
# 艦尾・格納庫
parts.append(R(70,569,11,11,'k'))
for x in (163,176,189): parts.append(C(x,553,2.2,'k'))
parts.append(L([(398,456),(696,456)],'f'))
parts.append(R(420,428,18,12,'k')); parts.append(R(508,428,24,14,'k'))
# 中央の甲板室
parts.append(R(866,468,12,14,'k')); parts.append(R(952,468,10,16,'k')); parts.append(R(965,468,10,16,'k'))
# 後部マストの格子アンテナ
parts.append(R(902,300,97,47)); parts.append(L([(902,300),(999,347)])); parts.append(L([(902,347),(999,300)])); parts.append(L([(950,300),(950,347)],'f'))
parts.append(L([(960,323),(960,394)],'m'))
# 煙突
parts.append(f'<path class="k" d="M1212 338 L1269 338 L1269 380 L1212 380 Z"/>')
for x in (1205,1224,1243):
    for y in (395,420): parts.append(R(x,y,15,20,'k'))
parts.append(L([(1130,284),(1130,388)],'m')); parts.append(L([(1209,227),(1209,377)],'m')); parts.append(L([(1216,240),(1216,377)],'m'))
# 主マスト
parts.append(C(1468,154,25)); parts.append(L([(1416,170),(1516,170)]))
parts.append(C(1554,257,13)); parts.append(C(1617,283,21))
# 艦橋と AESA の面
parts.append(R(1670,327,64,14,'k'))
parts.append(f'<path class="d" d="M1652 349 L1735 349 L1749 449 L1664 449 Z"/>')
parts.append(L([(1657,372),(1739,372)],'f')); parts.append(L([(1660,398),(1742,398)],'f')); parts.append(L([(1662,424),(1745,424)],'f'))
parts.append(C(1701,281,14))
# 近接防御（730 型）
parts.append(R(1806,400,32,49)); parts.append(R(1810,384,24,16))
# 130 mm 砲
parts.append(f'<path class="d" d="M2148 489 L2148 440 L2160 428 L2215 427 L2224 437 L2224 489 Z"/>')
parts.append(L([(2224,452),(2338,452)],'g'))
# 舷の開口・錨
for x,y in ((2185,503),(2385,478),(2408,486)): parts.append(C(x,y,4,'k'))
parts.append(f'<path class="k" d="M2585 538 L2620 534 L2618 545 L2588 547 Z"/>')
