import cv2, numpy as np, json, sys
from scipy.signal import medfilt
def build(d):
    m=json.load(open(f'{d}/meta.json')); mr=cv2.imread(f'{d}/mask.png',0); im=cv2.imread(f'{d}/bigr.jpg')
    wl=m['wl']; cols=np.where(mr.max(0)>0)[0]; x0,x1=int(cols.min()),int(cols.max()); L=x1-x0
    rows=np.where(mr.max(1)>0)[0]; ytop=int(rows.min())
    mm=cv2.morphologyEx(mr,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
    cs,_=cv2.findContours(mm,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); c=max(cs,key=cv2.contourArea)
    eps=max(1.2,L/1700); p=cv2.approxPolyDP(c,eps,True)[:,0,:].astype(float); p[:,1]=np.minimum(p[:,1],wl)
    gray=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)
    inner=cv2.erode(mr,np.ones((7,7),np.uint8)); vals=gray[inner>0]; med=np.median(vals); sd=vals.std()
    dark=((gray<med-2.1*sd)&(inner>0)).astype(np.uint8)*255
    dark=cv2.morphologyEx(dark,cv2.MORPH_OPEN,np.ones((2,2),np.uint8))
    n,lab,st,_=cv2.connectedComponentsWithStats(dark); holes=[]
    hs=np.median([wl-np.where(mr[:,x]>0)[0].min() for x in range(x0+L//10,x1-L//10,max(1,L//100)) if mr[:,x].max()>0])
    amin=(L/500)**2*2; amax=(L/35)**2
    for k in range(1,n):
        x,y,w,h,a=st[k]
        if amin<=a<=amax and w<L/12 and h<hs/3:
            cc,_=cv2.findContours(((lab==k)*255).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
            q=cv2.approxPolyDP(cc[0],max(1,eps*.8),True)[:,0,:]
            if len(q)>=3: holes.append(q.tolist())
    g=cv2.GaussianBlur(gray.astype(float),(1,9),0); gy=np.diff(g,axis=0); lines=[]
    top=int(wl-0.6*hs); xsamp=list(range(x0+int(L*.03),x1-int(L*.03),max(4,L//150)))
    for sign in (-1,1):
        pts=[]
        for x in xsamp:
            if mr[min(wl-2,top),x]==0: continue
            col=gy[top:wl-int(.08*hs),max(0,x-2):x+3].mean(1)*sign
            if len(col)==0: continue
            j=int(np.argmax(col))
            if col[j]>5: pts.append((x,top+j))
        if len(pts)>25:
            ys=np.array([q[1] for q in pts]); ysm=medfilt(ys,11); ok=np.abs(ys-ysm)<max(2,hs*.015)
            run=[(int(pts[i][0]),int(ysm[i])) for i in range(len(pts)) if ok[i]]
            seg=[]
            for q in run:
                if seg and (abs(q[1]-seg[-1][1])>max(3,hs*.02) or q[0]-seg[-1][0]>L*.05):
                    if len(seg)>8: lines.append(seg)
                    seg=[]
                seg.append(q)
            if len(seg)>8: lines.append(seg)
    res=dict(outline=[[round(x,1),round(y,1)] for x,y in p],holes=holes,lines=lines,x0=x0,x1=x1,ytop=ytop,wl=wl,hs=float(hs))
    json.dump(res,open(f'{d}/draw.json','w')); return res
def preview(d,width=900):
    a=json.load(open(f'{d}/draw.json')); im=cv2.imread(f'{d}/bigr.jpg'); t=max(2,im.shape[1]//800)
    cv2.polylines(im,[np.array(a['outline'],np.int32)],True,(255,255,0),t)
    for h in a['holes']: cv2.polylines(im,[np.array(h,np.int32)],True,(60,60,255),t)
    for l in a['lines']: cv2.polylines(im,[np.array(l,np.int32)],False,(0,0,255),t)
    y0=max(0,a['ytop']-15); y1=min(im.shape[0],a['wl']+15); x0=max(0,a['x0']-15); x1=min(im.shape[1],a['x1']+15)
    im=im[y0:y1,x0:x1]; s=width/im.shape[1]; return cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA)
