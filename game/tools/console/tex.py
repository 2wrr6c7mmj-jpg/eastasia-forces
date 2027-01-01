# 刻印・キーの字・照光ボタンの面の絵を作る
import sys; from paths import CIC,SRC,EA
from layout import *; from PIL import Image,ImageDraw,ImageFont,ImageFilter; import random,math
R=SRC+'/routed/dist/ttf/routed-gothic.ttf'; RN=SRC+'/routed/dist/ttf/routed-gothic-narrow.ttf'; RW=SRC+'/routed/dist/ttf/routed-gothic-wide.ttf'; JP=SRC+'/fonts/KosugiMaru.ttf'; T=CIC+'/tex/'
_f={}
def font(p,s): s=max(4,int(round(s))); return _f.setdefault((p,s),ImageFont.truetype(p,s))
def cjk(c): return ord(c)>0x2e80
def runs(t):
    o=[]
    for c in t:
        k=cjk(c)
        if o and o[-1][0]==k: o[-1][1]+=c
        else: o.append([k,c])
    return o
def size(d,t,s,lat=R): return sum(d.textlength(x,font=font(JP if k else lat,s*(.92 if k else 1.22))) for k,x in runs(t))
def text(d,x,y,t,s,fill=255,a='l',lat=R):   # y＝字の高さの中央
    w=size(d,t,s,lat); x-={'l':0,'c':w/2,'r':w}[a]
    for k,q in runs(t): f=font(JP if k else lat,s*(.92 if k else 1.22)); d.text((x,y),q,font=f,fill=fill,anchor='lm'); x+=d.textlength(q,font=f)
    return w
class Board:
    def __init__(s,w,h,ppm): s.w,s.h,s.p=w,h,ppm; s.m=Image.new('L',(round(w*ppm),round(h*ppm)),0); s.g=Image.new('L',s.m.size,0); s.d=ImageDraw.Draw(s.m); s.e=ImageDraw.Draw(s.g)
    def xy(s,u,v): return u*s.p,(s.h-v)*s.p      # 左手前が原点
    def t(s,u,v,t,mm=2.4,a='c',lat=R,f=235): text(s.d,*s.xy(u,v),t,mm/1000*s.p,f,a,lat)
    def line(s,P,mm=.35,f=225): s.d.line([s.xy(*p) for p in P],fill=f,width=max(1,round(mm/1000*s.p)),joint='curve')
    def frame(s,u0,v0,u1,v1,t=None,mm=.35,ts=2.2,r=.003):
        x0,y1=s.xy(u0,v0); x1,y0=s.xy(u1,v1); s.d.rounded_rectangle((x0,y0,x1,y1),r*s.p,outline=225,width=max(1,round(mm/1000*s.p)))
        if t: w=size(s.d,t,ts/1000*s.p); cx=(x0+x1)/2; s.d.rectangle((cx-w/2-1.2/1000*s.p,y0-3,cx+w/2+1.2/1000*s.p,y0+4),fill=0); text(s.d,cx,y0+1,t,ts/1000*s.p,235,'c')
    def seam(s,P,mm=.9): s.e.line([s.xy(*p) for p in P],fill=255,width=max(1,round(mm/1000*s.p)))
    def box(s,u0,v0,u1,v1,mm=.9): s.seam([(u0,v0),(u1,v0),(u1,v1),(u0,v1),(u0,v0)],mm)
    def save(s,n): Image.merge('RGB',(s.m.filter(ImageFilter.GaussianBlur(.6)),s.g.filter(ImageFilter.GaussianBlur(.5)),Image.new('L',s.m.size,0))).save(T+n); print(n,s.m.size)
# 操作卓
b=Board(DW,DD,3200); U=lambda u:u+DW/2
for s in (-.43,-.077,.166,.340,.690,-.690): b.seam([(U(s),0),(U(s),DD)])
b.seam([(0,.028),(DW,.028)]); b.seam([(0,.40),(DW,.40)])
b.t(U(-.242),.262,'入力',3.6); b.t(U(-.392),.262,'KB-1',2.6,'l'); b.t(U(-.092),.262,'英数・かな',2.6,'r')
b.line([(U(-.382),.255),(U(-.10),.255)],.3)
b.frame(U(TBF[0])-.0035,TBF[1]-.0035,U(TBF[2])+.0035,TBF[3]+.0035)
for (u,v),t in zip(TBB,('指示','次','取消')): b.t(U(u),v+.0175,t,3.4)
b.t(U(TB[0]),.090,'カーソル',3.2); b.t(U(TB[0]),.279,'目標指示',4.0)
c0,v0,c1,v1=CP; b.frame(U(c0),v0,U(c1),v1,'交話',ts=4.0)
for i,t in enumerate(('艦内','戦術 1','戦術 2','僚艦','航空','非常')): b.t(U(c0+.03+i*.0455),.213,t,3.0)
b.t(U(c0+.05),.128,'音量',3.0); b.t(U(c0+.115),.128,'回線',3.0)
for i in range(11):
    import math; 
    for c,k in ((c0+.05,1),(c0+.115,1)): an=math.radians(220-i*26); r0,r1=.0165,.0195; b.line([(U(c)+math.cos(an)*r0,.098+math.sin(an)*r0),(U(c)+math.cos(an)*r1,.098+math.sin(an)*r1)],.35)
b.frame(U(-.398),.292,U(-.086),.372,'表示切替',ts=3.4)
for i,t in enumerate(('海図','航跡','水上','対空','対潜','電波','兵装','僚艦','記録','消灯')): b.t(U(VB0+i*VBP),.347,t,3.0)
b.t(U(-.655),.385,'第 3 卓',4.6,'l'); b.t(U(-.655),.372,'射撃指揮',3.2,'l'); b.t(U(.69),.386,'OYC-7  CONSOLE, TACTICAL',1.7,'r',RN); b.save('desk.png')
# 発射管制盤
b=Board(FW,FD,6400); A=lambda a:a+FW/2
b.t(.012,.2585,'誘導弾発射管制',4.3,'l'); b.t(FW-.012,.2585,'MSL LAUNCH CONTROL',2.5,'r',RN); b.line([(.010,.2505),(FW-.010,.2505)],.35)
for (a,c),t in zip(IND,('電源','目標','諸元','射線','安全','許可')): b.t(A(a),c+.0108,t,2.8)
b.line([(.010,.2105),(FW-.010,.2105)],.25)
b.frame(A(SEL[0][0])-.0150,SEL[4][1]-.0155,A(SEL[3][0])+.0150,SEL[0][1]+.0160,'発射筒選択',ts=3.2)
for (a,c),t,L in zip(KN,('目標番号','射法'),(9,5)):
    b.t(A(a),c+.0285,t,3.0)
    for q in range(L): an=math.radians(220-q*260/(L-1)); b.line([(A(a)+math.cos(an)*.0168,c+math.sin(an)*.0168),(A(a)+math.cos(an)*.0200,c+math.sin(an)*.0200)],.4); b.t(A(a)+math.cos(an)*.0232,c+math.sin(an)*.0232,str(q+1),1.9)
b.frame(A(TG[0][0])-.0145,TG[0][1]-.0240,A(TG[2][0])+.0145,TG[0][1]+.0265,'系統',ts=3.0)
for (a,c),t in zip(TG,('主','副','照射')): b.t(A(a),c+.0195,t,2.9); b.t(A(a),c-.0185,'断',2.3)
b.t(A(FB[0]),.0205,'一斉発射',4.4); b.t(A(FK[0])+.0215,FK[1]+.004,'許可',2.7); b.t(A(FK[0])+.0215,FK[1]-.002,'断 - 接',2.1)
b.t(.012,.0085,'WCP-3',2.2,'l',RN); b.t(FW-.012,.0085,'製造番号 0417',2.0,'r'); b.save('fire.png')
# 黄と黒の縞、注意書きの札、赤い覆いの字、横長の表示灯
random.seed(5); im=Image.new('RGB',(640,720),(196,150,18)); d=ImageDraw.Draw(im)
for q in range(-800,800,112): d.polygon([(q,720),(q+56,720),(q+56+720,0),(q+720,0)],fill=(16,16,17))
for q in range(260): x,y=random.randint(0,639),random.randint(0,719); d.line((x,y,x+random.randint(-26,26),y+random.randint(-5,5)),fill=random.choice([(70,62,40),(120,116,108),(30,28,24)]),width=random.randint(1,3))
im.filter(ImageFilter.GaussianBlur(.7)).save(T+'stripe.png')
im=Image.new('RGB',(700,360),(205,170,40)); d=ImageDraw.Draw(im); d.rectangle((8,8,691,351),outline=(15,15,15),width=7); d.rectangle((8,8,691,104),fill=(15,15,15)); text(d,350,58,'注 意',66,(215,180,50),'c'); text(d,350,168,'覆いを開ける前に',56,(15,15,15),'c'); text(d,350,258,'射線の安全を確認',56,(15,15,15),'c'); im.save(T+'label.png')
im=Image.new('L',(640,640),0); d=ImageDraw.Draw(im); text(d,320,190,'発射',190,255,'c'); text(d,320,350,'FIRE',86,255,'c',RW); d.line((70,440,570,440),fill=255,width=9); text(d,320,520,'上げて押す',62,255,'c'); im.filter(ImageFilter.GaussianBlur(.8)).save(T+'cover.png')
im=Image.new('L',(360*6,126),255); d=ImageDraw.Draw(im)
for q,t in enumerate(('良','追尾','完','清','解除','可')): text(d,360*q+180,64,t,74,0,'c')
im.filter(ImageFilter.GaussianBlur(.8)).save(T+'ind.png')
# キーの字。1 つ 160 px
K=160; im=Image.new('L',(K*15,K*6),0); d=ImageDraw.Draw(im); N={'LT':'←','RT':'→','UP':'↑','DN':'↓','SPC':'','ENT':'実行','ACK':'確認','TX':'送信','KNA':'かな','CLR':'消去','SYM':'記号'}
kana=dict(zip('1234567890QWERTYUIOPASDFGHJKLZXCVBNM','ぬふあうえおやゆよわたていすかんなにらせちとしはきくまのりつさそひこみも'))
for r,L in enumerate(KEYS):
    for c,t in enumerate(L):
        x,y=c*K,r*K; q=N.get(t,t)
        if len(t)==1 and t in kana: text(d,x+K*.24,y+K*.30,t,K*.30,255,'l'); text(d,x+K*.56,y+K*.70,kana[t],K*.20,170,'l')
        elif q: text(d,x+K*.5 if len(q)>1 else x+K*.24,y+K*(.5 if len(q)>1 else .32),q,K*(.19 if len(q)>2 else .22 if len(q)>1 else .30),255,'c' if len(q)>1 else 'l')
im.filter(ImageFilter.GaussianBlur(.5)).save(T+'keys.png'); print('keys',im.size)
# 照光ボタンの面（4×4）。字は黒く、地が光る。0〜7 は発射筒の番号、8 は発射
B=256; im=Image.new('L',(B*4,B*4),255); d=ImageDraw.Draw(im)
for i in range(8): x,y=(i%4)*B,(i//4)*B; text(d,x+B/2,y+B*.36,str(i+1),B*.40,0,'c',RW); d.line((x+B*.14,y+B*.60,x+B*.86,y+B*.60),fill=0,width=5); text(d,x+B/2,y+B*.77,'準備',B*.22,0,'c')
text(d,B/2,B*2+B*.5,'発射',B*.38,0,'c'); im.filter(ImageFilter.GaussianBlur(.8)).save(T+'lamps.png'); print('lamps',im.size)
# 計算用紙（手書きの当直記録ふう）
im=Image.new('L',(760,1048),0); d=ImageDraw.Draw(im); random.seed(4); text(d,380,44,'射撃指揮所 作業記録',26,210,'c')
for i in range(25): d.line([(40,90+i*36),(720,90+i*36)],fill=120,width=2)
for x in (40,150,330,520,720): d.line([(x,90),(x,954)],fill=120,width=2)
for x,t in ((95,'時刻'),(240,'目標'),(425,'方位・距離'),(620,'処置')): text(d,x,108,t,18,200,'c')
def scrib(x,y,w):
    P=[(x,y)]; q=x
    while q<x+w: q+=random.uniform(3,8); P.append((q,y+random.uniform(-9,7)))
    d.line(P,fill=random.randint(170,240),width=3,joint='curve')
for i in range(17):
    for x,w in ((54,70),(166,120),(346,140),(536,150)):
        if random.random()<.9: scrib(x,144+i*36,w*random.uniform(.5,1))
im.filter(ImageFilter.GaussianBlur(.7)).save(T+'log.png')
