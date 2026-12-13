# Shipbucket の図の画面の写し（Claude in Chrome で表示して撮ったもの）から外形を切り出す。写しは公開しない（作業環境の一時ファイル）。
# 使い方：写しのファイル名の末尾・図の番号・艦級・水線の決め方（red・green・dark・bottom・sub）を L に並べ、python3 で動かすと out.json と確かめの画像を書く。
import cv2, numpy as np, json, glob, sys, os
sys.path.insert(0,'/home/claude/eastasia-forces/profiles/tools'); import render
D='/tmp/claude-tool-results/520028ef-a375-5fd4-850d-7fd373e2b6c6/mcp-claude-in-chrome-blob-*'
L=[('21ufjk',1727,'CN-cls-052B','red'),('6qv320',1728,'CN-cls-052C','bottom'),('4smueg',1710,'CN-cls-053H2G','bottom'),('oceojf',10417,'CN-cls-056','red'),
('7htizm',10436,'CN-cls-054A','red'),('75yn6e',1729,'CN-cls-055','red'),('xumem5',4236,'JP-cls-osumi','red'),('jz8j43',372,'KP-cls-najin','green'),
('4xyl41',712,'KR-cls-KDX-II','red'),('mf76wc',713,'KR-cls-KDX-III','red'),('klfmtn',718,'KR-cls-pohang','bottom'),('ypelvk',797,'TW-cls-perry','red'),
('5px177',5034,'RU-cls-12700','red'),('nqz21u',5229,'RU-cls-971','sub'),('1z6b1n',6990,'US-cls-AS39','red'),('fu5pxn',7305,'US-cls-LCS2','dark'),
('d1tkbz',9009,'US-cls-LSD49','red'),('cbeyrk',7120,'US-cls-MCM1','red'),('vpux1u',7162,'US-cls-LCC19','red')]
out={}; prev=[]
for suf,did,cid,wlm in L:
    f=glob.glob(D+suf+'*')[0]; im=cv2.imread(f)
    g=im.min(2); white=(g>235)
    rows=np.where(white.mean(1)>0.5)[0]; cols=np.where(white.mean(0)>0.3)[0]
    y0,y1,x0,x1=rows.min(),rows.max(),cols.min(),cols.max()
    a=im[y0:y1+1,x0:x1+1]; H,W=a.shape[:2]
    m=((255-a.min(2))>45).astype(np.uint8)
    m[:int(H*0.15),:]=0
    m[int(H*0.93):, int(W*0.85):]=0          # 透かし（右下の隅だけ）
    if cid=='US-cls-LCC19': m[:int(H*0.6), int(W*0.85):]=0   # 艦章
    m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((2,2),np.uint8))
    n,lab,st,_=cv2.connectedComponentsWithStats(m); k=1+np.argmax(st[1:,4]); m=(lab==k).astype(np.uint8)
    ys,xs=np.where(m>0)
    b,gg,r=[a[:,:,i].astype(int) for i in range(3)]
    if wlm in ('red','green','dark'):
        if wlm=='red': c=(r>100)&(r-gg>50)&(r-b>40)
        elif wlm=='green': c=(gg>100)&(gg-r>50)&(gg-b>40)
        else: c=(r<90)&(gg<90)&(b<90)&(abs(r-b)<15)
        c&=(m>0)
        frac=c[:,xs.min():xs.max()].sum(1)/(xs.max()-xs.min())
        wl=int(np.argmax(frac>(0.6 if wlm=='dark' else 0.3)))-1
    else: wl=int(ys.max())
    m[wl+1:,:]=0
    n,lab,st,_=cv2.connectedComponentsWithStats(m); k=1+np.argmax(st[1:,4]); m=(lab==k).astype(np.uint8)*255
    cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); c=max(cs,key=cv2.contourArea)
    p=cv2.approxPolyDP(c,0.8,True)[:,0,:]; ys,xs=np.where(m>0)
    out[cid]=dict(id=did,wl=wl,hull=' '.join(f'{x},{y}' for x,y in p),x0=int(xs.min()),x1=int(xs.max()),yt=int(ys.min()))
    v=a.copy(); cv2.polylines(v,[p.reshape(-1,1,2)],True,(255,120,0),1); cv2.line(v,(0,wl),(W,wl),(0,200,0),1)
    v=v[max(0,ys.min()-8):min(H,wl+30), max(0,xs.min()-8):min(W,xs.max()+8)]; s=600/v.shape[1]; v=cv2.resize(v,None,fx=s,fy=s,interpolation=cv2.INTER_NEAREST)
    lb=np.full((16,600,3),255,np.uint8); cv2.putText(lb,f'{cid} wl={wl}',(3,12),cv2.FONT_HERSHEY_SIMPLEX,.4,(0,0,255),1); prev.append(np.vstack([lb,v]))
json.dump(out,open('out.json','w'))
for j in range(0,len(prev),10): cv2.imwrite(f'chk{j//10}.jpg',np.vstack(prev[j:j+10]),[cv2.IMWRITE_JPEG_QUALITY,82])
print(len(out))
