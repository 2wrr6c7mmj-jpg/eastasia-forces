import json, os, re, sys

C={c['id']:c for c in json.load(open(os.path.join(os.path.dirname(__file__),'../../data/classes.json')))}
def v(x): return x[0]['v'] if isinstance(x,list) and x else x
def length(cid):
    L=v(C[cid].get('specs',{}).get('length_m')) if C[cid].get('specs') else None
    if isinstance(L,dict): L=L.get('max') or L.get('min')
    return L
ATTR={'d':'fill="none" stroke="#5fe3f2" stroke-opacity=".85" stroke-width="1"','f':'fill="none" stroke="#5fe3f2" stroke-opacity=".45" stroke-width=".8"','r':'fill="none" stroke="#3fd0e0" stroke-opacity=".55" stroke-width=".7" stroke-dasharray="2 2"','k':'fill="#020a0f" stroke="#5fe3f2" stroke-opacity=".6" stroke-width=".6"','m':'fill="none" stroke="#5fe3f2" stroke-opacity=".85" stroke-width=".9"','g':'fill="none" stroke="#5fe3f2" stroke-width="2.2"'}
def conv(s): return re.sub(r'class="(\w)"',lambda m:ATTR[m.group(1)]+' vector-effect="non-scaling-stroke"',s)
def svg(hull, parts, x0,x1,ytop,wl, L, W=1000, pad=12, label=None):
    s=(W-2*pad)/(x1-x0); H=int((wl-ytop)*s+2*pad+34)
    tx=pad-x0*s; ty=pad-ytop*s
    g=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family="JetBrains Mono, monospace">',
       f'<rect width="{W}" height="{H}" fill="#061219"/>',
       f'<g transform="translate({tx:.2f} {ty:.2f}) scale({s:.5f})">',
       f'<polygon points="{hull}" fill="rgba(63,208,224,.07)" stroke="#5fe3f2" stroke-width="1.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>']
    g+=[conv(p) for p in parts]; g.append('</g>')
    yw=ty+wl*s; g.append(f'<line x1="0" y1="{yw:.1f}" x2="{W}" y2="{yw:.1f}" stroke="#1f4250"/>')
    if L:
        m=(x1-x0)*s/L; yb=yw+22; xs=pad
        g.append(f'<line x1="{xs}" y1="{yb}" x2="{xs+L*m:.1f}" y2="{yb}" stroke="#4f8796"/>')
        step=10 if L<=200 else 50
        for k in range(0,int(L)+1,step):
            g.append(f'<line x1="{xs+k*m:.1f}" y1="{yb}" x2="{xs+k*m:.1f}" y2="{yb-(5 if k%50==0 else 3)}" stroke="#4f8796"/>')
            if k%50==0: g.append(f'<text x="{xs+k*m:.1f}" y="{yb+11}" font-size="9" fill="#6f8791" text-anchor="middle">{k}</text>')
        g.append(f'<text x="{xs+L*m:.1f}" y="{yb+22}" font-size="9" fill="#6f8791" text-anchor="end">{label or f"全長 {L:g} m"}</text>')
    g.append('</svg>'); return '\n'.join(g)
def from_batch(cid):
    d=f'out2/{cid}'; a=json.load(open(f'{d}/draw.json'))
    hull=' '.join(f'{x},{y}' for x,y in a['outline'])
    parts=[f'<polygon class="k" points="{" ".join(f"{x},{y}" for x,y in h)}"/>' for h in a['holes']]
    parts+=[f'<polyline class="f" points="{" ".join(f"{x},{y}" for x,y in l)}"/>' for l in a['lines']]
    return svg(hull,parts,a['x0'],a['x1'],a['ytop'],a['wl'],length(cid))
def from_module(cid,mod,x0,x1,ytop,wl):
    import importlib; M=importlib.import_module(mod)
    return svg(M.hull,M.parts,x0,x1,ytop,wl,length(cid))
