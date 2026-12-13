import cv2, numpy as np, json, math, sys, os
def gc(img, rect, bow, bgs=(), fgs=()):
    H,W=img.shape[:2]; P=lambda v:int(v*W/100)
    x0,y0,x1,y1=P(rect[0]),P(rect[1]),P(rect[2]),min(H-1,P(rect[3]))
    s=min(1.0,1800/W); im=cv2.resize(img,None,fx=s,fy=s) if s<1 else img; S=lambda v:int(v*s)
    m=np.zeros(im.shape[:2],np.uint8); bg=np.zeros((1,65)); fg=np.zeros((1,65))
    cv2.grabCut(im,m,(S(x0),S(y0),S(x1-x0),S(y1-y0)),bg,fg,5,cv2.GC_INIT_WITH_RECT)
    if bgs or fgs:
        for (cx,cy,r) in fgs: cv2.circle(m,(S(P(cx)),S(P(cy))),max(2,S(P(r))),cv2.GC_FGD,-1)
        for b in bgs: m[S(P(b[1])):S(P(b[3])),S(P(b[0])):S(P(b[2]))]=cv2.GC_BGD
        cv2.grabCut(im,m,None,bg,fg,3,cv2.GC_EVAL)
    f=np.where((m==1)|(m==3),1,0).astype(np.uint8)
    n,lab,st,_=cv2.connectedComponentsWithStats(f); i=1+np.argmax(st[1:,4]); f=(lab==i).astype(np.uint8)
    # waterline from bottom profile
    cols=np.where(f.max(0)>0)[0]; a,b=cols.min(),cols.max(); xs=[];ys=[]
    for x in range(int(a+(b-a)*.15),int(a+(b-a)*.85),max(1,(b-a)//150)):
        c=np.where(f[:,x]>0)[0]
        if len(c): xs.append(x); ys.append(c.max())
    xs=np.array(xs);ys=np.array(ys); p=np.polyfit(xs,ys,1); k=np.abs(ys-np.polyval(p,xs))<max(3,(b-a)*.006); p=np.polyfit(xs[k],ys[k],1)
    # band
    L=b-a; aa=a+int(L*(.006 if bow=='right' else .07)); bb=b-int(L*(.07 if bow=='right' else .006))
    for x in range(aa,bb):
        yw=int(np.polyval(p,x)); m[max(0,yw-int(.010*im.shape[1])):yw+1,x]=cv2.GC_FGD
        m[yw+3:,x]=cv2.GC_BGD
    cv2.grabCut(im,m,None,bg,fg,3,cv2.GC_EVAL)
    f=np.where((m==1)|(m==3),255,0).astype(np.uint8)
    if s<1: f=cv2.resize(f,(W,H),interpolation=cv2.INTER_NEAREST); p=p.copy(); p[1]/=s
    n,lab,st,_=cv2.connectedComponentsWithStats(f); i=1+np.argmax(st[1:,4]); f=((lab==i)*255).astype(np.uint8)
    return f,p
def run(src,out,rect,bow,meta,bgs=(),dark=False,fgs=()):
    img=cv2.imread(src); H,W=img.shape[:2]
    f,p=gc(img,rect,bow,bgs,fgs)
    if dark:
        v=cv2.cvtColor(img,cv2.COLOR_BGR2HSV)[:,:,2]; P=lambda q:int(q*W/100)
        med=np.median(v[f>0]); d=((v<med*0.38)).astype(np.uint8)*255
        box=np.zeros_like(d); box[P(rect[1]):P(rect[3]),P(rect[0]):P(rect[2])]=255; d&=box
        u=cv2.bitwise_or(f,d); n,lab,st,_=cv2.connectedComponentsWithStats(u)
        i=lab[np.where(f>0)[0][0],np.where(f>0)[1][0]]; f=((lab==i)*255).astype(np.uint8)
        f=cv2.morphologyEx(f,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    ang=math.degrees(math.atan(p[0]))
    sc=2700/W if W<2000 else 1.0
    R=cv2.getRotationMatrix2D((W/2,H/2),ang,1)
    imr=cv2.warpAffine(img,R,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
    fr=cv2.warpAffine(f,R,(W,H),flags=cv2.INTER_NEAREST)
    if sc!=1: imr=cv2.resize(imr,None,fx=sc,fy=sc,interpolation=cv2.INTER_CUBIC); fr=cv2.resize(fr,None,fx=sc,fy=sc,interpolation=cv2.INTER_NEAREST)
    H2,W2=fr.shape
    cols=np.where(fr.max(0)>0)[0]; x0,x1=cols.min(),cols.max(); xs=[];ys=[]
    for x in range(int(x0+(x1-x0)*.15),int(x0+(x1-x0)*.85),max(1,(x1-x0)//200)):
        c=np.where(fr[:,x]>0)[0]
        if len(c): xs.append(x); ys.append(c.max())
    wl=int(np.median(ys)); fr[wl+1:]=0
    os.makedirs(out,exist_ok=True)
    cv2.imwrite(f'{out}/bigr.jpg',imr,[cv2.IMWRITE_JPEG_QUALITY,90]); cv2.imwrite(f'{out}/mask.png',fr)
    json.dump(dict(meta,rect=rect,bow=bow,wl=wl,W=W2,H=H2,ang=ang,sc=sc),open(f'{out}/meta.json','w'),ensure_ascii=False)
    return wl
if __name__=='__main__':
    pass
