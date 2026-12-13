import json, re, os, subprocess, sys, time, glob
import json as _j
from PIL import Image
M=json.load(open('../../data/media.json')); C=json.load(open('../../data/classes.json'))
OUT='work/cand'; os.makedirs(OUT,exist_ok=True); os.makedirs('work/pdf',exist_ok=True)
def curl(url,dst,ua=None):
    a=['curl','-sS','-L','-m','60','-o',dst,'-w','%{http_code}',url]
    return subprocess.run(a,capture_output=True,text=True).stdout
def get_pdf(name):
    yr=name[1:5]; dst=f'work/pdf/{name}.pdf'
    if os.path.exists(dst): return dst if open(dst,'rb').read(4)==b'%PDF' else None
    for url in (f'https://www.mod.go.jp/js/pdf/{yr}/{name}.pdf', f'https://www.mod.go.jp/js/Press/press{yr}/press_pdf/{name}.pdf'):
        if curl(url,dst)=='200' and open(dst,'rb').read(4)==b'%PDF': return dst
    open(dst,'wb').write(b'NO'); return None
def photos(pdf):
    tmp=pdf+'_x'; os.makedirs(tmp,exist_ok=True)
    if not glob.glob(tmp+'/i-*'): subprocess.run(['pdfimages','-all',pdf,tmp+'/i'])
    lst=subprocess.run(['pdfimages','-list',pdf],capture_output=True,text=True).stdout.splitlines()[2:]
    files=sorted(glob.glob(tmp+'/i-*'))
    rows=[(f,int(l.split()[3]),int(l.split()[4]),l.split()[2]) for f,l in zip(files,lst)]
    groups=[];cur=[]
    for r in rows:
        if r[3]!='image' or r[1]<900 or r[2]<20:
            if cur: groups.append(cur); cur=[]
            continue
        if cur and cur[-1][1]!=r[1]: groups.append(cur); cur=[]
        cur.append(r)
    if cur: groups.append(cur)
    out=[]
    for g in groups:
        H=sum(r[2] for r in g); W=g[0][1]
        if H<200 or W/H<1.3: continue
        ims=[Image.open(r[0]).convert('RGB') for r in g]; c=Image.new('RGB',(W,H)); y=0
        for x in ims: c.paste(x,(0,y)); y+=x.height
        out.append(c)
    return out
res=json.load(open('fetch2.json')) if os.path.exists('fetch2.json') else {}
for c in C:
    cid=c['id']
    if cid in res: continue
    ms=[m for m in M if cid in m.get('depicts',[])]
    dates=set()
    for m in ms:
        if '統合幕僚監部' in (m.get('author') or ''):
            if m.get('date'): dates.add(m['date'].replace('-',''))
            mm=re.search(r'(20\d{6})',m.get('commons_file') or '')
            if mm: dates.add(mm.group(1))
    got=[]
    for d in sorted(dates):
        miss=0
        for k in range(1,10):
            p=get_pdf(f'p{d}_0{k}')
            if not p:
                miss+=1
                if miss>=2 and k>=3: break
                continue
            for i,im in enumerate(photos(p)):
                fn=f'{OUT}/{cid}__p{d}_0{k}_{i}.jpg'; im.save(fn,quality=92); got.append(os.path.basename(fn))
    res[cid]={'n':len(got),'files':got,'dates':sorted(dates),'nonjso':[m.get('commons_file') for m in ms if '統合幕僚監部' not in (m.get('author') or '')]}
    print(cid,len(got),flush=True)
    json.dump(res,open('fetch2.json','w'),ensure_ascii=False)
