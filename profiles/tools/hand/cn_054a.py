import json, os
_o=json.load(open(os.path.join(os.path.dirname(__file__),'cn_054a_outline.json')))
hull=' '.join(f'{x},{y}' for x,y in _o)
def P(*a): return ' '.join(f'{x},{y}' for x,y in a)
L=lambda pts,cls='d': f'<polyline class="{cls}" points="{P(*pts)}"/>'
R=lambda x,y,w,h,cls='d': f'<rect class="{cls}" x="{x}" y="{y}" width="{w}" height="{h}"/>'
C=lambda x,y,r,cls='d': f'<circle class="{cls}" cx="{x}" cy="{y}" r="{r}"/>'
parts=[]
parts.append(L([(45,478),(90,481),(210,492),(330,502),(450,514),(570,525),(810,541),(1050,550),(1770,555),(2250,547),(2490,547),(2648,545)]))
parts.append(L([(180,617),(2640,617)],'f'))
parts.append(L([(60,466),(480,486)],'r')); parts.append(L([(580,490),(840,497)],'r')); parts.append(L([(2245,512),(2650,512)],'r'))
parts.append(f'<path class="k" d="M168 512 L199 543 L168 575 L137 543 Z"/>')
parts.append(L([(380,471),(497,471)],'g'))
parts.append(f'<path class="d" d="M497 500 L497 465 L510 448 L545 446 L560 455 L565 500 Z"/>')
parts.append(C(1528,216,28)); parts.append(f'<path class="d" d="M1508 244 L1548 244 L1553 341 L1503 341 Z"/>')
parts.append(L([(1480,122),(1492,240)],'m'))
for x in (1556,1578,1600,1622,1644): parts.append(R(x,346,14,22,'k'))
for x in (1312,1324,1336): parts.append(L([(x,402),(x,468)],'f'))
for x in (1364,1378,1392): parts.append(L([(x,416),(x,454)],'f'))
