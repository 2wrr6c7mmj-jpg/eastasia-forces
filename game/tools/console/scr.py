# 脇の画面・奥の大画面・正面の画面（照り返しの光に使う）の絵
import json,math,random,sys; from paths import CIC,SRC,EA
from tex import text,font,JP,R,RN; from PIL import Image,ImageDraw,ImageFilter,ImageChops
PT=[]   # 描いた目標の種類と位置
J=json.load(open(EA)); CO=[]
for a in J['c']:
    x,y=a[0],a[1]; P=[(x/500,y/500)]
    for i in range(2,len(a)-1,2): x+=a[i]; y+=a[i+1]; P.append((x/500,y/500))
    CO.append(P)
def chart(w,h,c,span,col,bg,ln,seed=1,n=40,lab=True,z=1):
    im=Image.new('RGB',(w,h),bg); d=ImageDraw.Draw(im); random.seed(seed); k=w/span; q=math.cos(math.radians(c[1])); f=lambda lo,la:(w/2+(lo-c[0])*k,h/2-(la-c[1])*k/q)
    for i in range(-20,21): d.line([f(c[0]+i,c[1]-30),f(c[0]+i,c[1]+30)],fill=ln); d.line([f(c[0]-40,c[1]+i),f(c[0]+40,c[1]+i)],fill=ln)
    for P in CO:
        p=[f(*z) for z in P]
        if any(-300<x<w+300 and -300<y<h+300 for x,y in p): d.line(p,fill=col[0],width=max(1,w//700))
    for r in (1,2,3,4): d.ellipse((w/2-r*w*.11,h/2-r*w*.11,w/2+r*w*.11,h/2+r*w*.11),outline=ln)
    for a in range(0,360,10): x,y=math.sin(math.radians(a)),-math.cos(math.radians(a)); d.line((w/2+x*w*.44,h/2+y*w*.44,w/2+x*w*(.45 if a%30 else .46),h/2+y*w*(.45 if a%30 else .46)),fill=col[0])
    s=w/128*z
    for i in range(n):
        x,y=random.gauss(w/2,w*.2),random.gauss(h/2,h*.2); t=random.choice('ffuuuee'); cc={'f':col[1],'u':col[2],'e':col[3]}[t]; a=random.uniform(0,6.28); L=random.uniform(1,4)*s; d.line((x,y,x+math.cos(a)*L,y+math.sin(a)*L),fill=cc,width=max(1,round(w/900*z)))
        PT.append((t,x/w,y/h))
        if t=='f': d.arc((x-s,y-s,x+s,y+s),0,360,fill=cc,width=max(1,w//700))
        elif t=='u': d.rectangle((x-s*.8,y-s*.8,x+s*.8,y+s*.8),outline=cc,width=max(1,round(z*1.5)))
        else: d.polygon([(x,y-s*1.2),(x+s*1.2,y),(x,y+s*1.2),(x-s*1.2,y)],outline=cc,width=max(1,round(z*1.5)))
        if lab: text(d,x+s*1.6,y-s,str(random.randint(1000,7799)),s*1.25,cc)
    return im,d
def table(d,x,y,w,rows,cols,s,c,hd):
    for i,t in enumerate(hd): text(d,x+cols[i]*w,y,t,s*.9,c[1])
    d.line((x,y+s,x+w,y+s),fill=c[1])
    for r in range(rows):
        for i in range(len(hd)): text(d,x+cols[i]*w,y+s*(2+r*1.5),[str(4100+r*13%97),random.choice(['水上','経空','水中']),'%03d'%random.randint(0,359),'%.1f'%random.uniform(3,88),random.choice(['監視','追尾','割当'])][i],s,c[2] if r in(1,2) else c[0])
if __name__=='__main__':
    T=CIC+'/tex/'; G=[(70,150,140),(110,200,225),(220,190,110),(255,90,70)]; AM=[(190,120,40),(250,190,90),(255,215,140),(255,110,50)]
    im,d=chart(1280,1024,(127.2,26.3),5,[(46,104,100),*G[1:]],(3,10,13),(14,34,38),3,0); w,h=im.size; random.seed(5)
    for t,x,y in (('e',-.31,-.25),('e',.03,-.335),('e',.285,-.27),('e',.315,.045),('o',0,0),('f',-.10,.11),('f',.11,.14),('f',-.18,-.03),('u',-.37,.06),('u',-.28,.27),('u',.24,.31),('u',-.04,.36),('u',-.42,-.40),('u',.17,-.10)):
        cc,s,q={'e':(G[3],36,8),'o':((230,245,255),26,7),'f':(G[1],24,7),'u':(G[2],17,5)}[t]; X,Y=w*(.5+x),h*(.5+y); a=random.uniform(0,6.28); L=s*2.3; PT.append((t,.5+x,.5+y))
        if t=='e': d.polygon([(X,Y-s*1.2),(X+s*1.2,Y),(X,Y+s*1.2),(X-s*1.2,Y)],outline=cc,width=q); a=math.atan2(-Y+h/2,-X+w/2)
        elif t=='u': d.rectangle((X-s,Y-s,X+s,Y+s),outline=cc,width=q)
        else: d.ellipse((X-s,Y-s,X+s,Y+s),outline=cc,width=q)
        if t=='o': d.ellipse((X-6,Y-6,X+6,Y+6),fill=cc); continue
        d.line((X+math.cos(a)*s*1.1,Y+math.sin(a)*s*1.1,X+math.cos(a)*L,Y+math.sin(a)*L),fill=cc,width=q); text(d,X+s*1.7,Y+s*.9,str(random.randint(1000,7799)),38 if t=='e' else 30,cc)
    im.save(T+'main.png'); json.dump(PT,open(T+'main_pt.json','w'))
    im,d=chart(1000,800,(126,27),9,AM,(22,11,2),(60,34,8),5,30); d.rectangle((640,0,1000,800),fill=(18,9,1)); d.line((640,0,640,800),fill=(190,120,40)); text(d,660,30,'航跡一覧',26,(255,215,140)); table(d,660,80,325,21,(0,.2,.42,.62,.82),20,((235,165,70),(190,120,40),(255,110,50)),('番号','種別','方位','距離','処置')); im.save(T+'left.png')
    im=Image.new('RGB',(1000,800),(2,12,8)); d=ImageDraw.Draw(im); g=(110,235,150); text(d,24,32,'兵装状態',30,(190,255,210)); d.line((20,62,980,62),fill=g)
    for i,t in enumerate(('前部発射機','後部発射機','対艦 1','対艦 2','主砲','近接 1','近接 2','短魚雷 左','短魚雷 右','照射 1','照射 2','電波妨害')):
        y=100+i*38; c=(255,180,70) if i in(2,3) else g; text(d,30,y,t,23,c); text(d,260,y,'準備完' if i in(2,3) else '良',23,c); d.rectangle((380,y-11,640,y+11),outline=(40,110,70)); d.rectangle((380,y-11,380+260*random.uniform(.5,1),y+11),fill=tuple(v//2 for v in c)); text(d,700,y,'%02d'%random.randint(4,64),23,c)
    for i in range(24): x=40+i%12*78; y=590+i//12*84; d.rectangle((x,y,x+62,y+66),outline=g,fill=(20,80,45) if random.random()<.7 else (2,12,8)); text(d,x+31,y+33,str(i+1),20,g,'c')
    im.save(T+'right.png')
    B=[(70,130,220),(120,210,255),(230,200,120),(255,100,80)]; chart(1600,1000,(127,28),13,B,(3,8,26),(18,34,76),8,60)[0].save(T+'lsd1.png'); chart(1600,1000,(131,31),9,AM,(20,10,3),(58,34,10),11,40)[0].save(T+'lsd2.png')
    im=Image.new('RGB',(600,160),0); d=ImageDraw.Draw(im)
    def seg(x,n,c=(255,30,14)):
        S={'0':'abcdef','1':'bc','2':'abged','3':'abgcd','4':'fgbc','5':'afgcd','6':'afgedc','7':'abc','8':'abcdefg','9':'abcfgd'}[n]; w,h,q=62,54,9; P={'a':(0,0,w,0),'b':(w,0,w,h),'c':(w,h,w,2*h),'d':(0,2*h,w,2*h),'e':(0,h,0,2*h),'f':(0,0,0,h),'g':(0,h,w,h)}
        for k,(a,b,e,f) in P.items(): d.line((x+a+b/9,26+b,x+e-(b-f)/9 if a==e else x+e,26+f),fill=c if k in S else (26,4,3),width=q)
    for x,n in zip((20,110,220,310,420,510),'062341'): seg(x,n)
    for x in (200,400): d.ellipse((x-5,55,x+5,65),fill=(255,30,14)); d.ellipse((x-5,100,x+5,110),fill=(255,30,14))
    im.save(T+'clock.png')
    im=Image.new('RGB',(1080,170),(150,6,3)); d=ImageDraw.Draw(im); d.rectangle((6,6,1073,163),outline=(255,150,130),width=6); text(d,540,86,'一 斉 発 射',104,(255,236,228),'c'); im.save(T+'band.png')
    import numpy as np; q=np.linspace(-1,1,512); X,Y=np.meshgrid(q,-q); a=np.degrees(np.arctan2(X,Y))%360; g=np.clip(1-((360-a)%360)/70,0,1)**1.6*.5; g=np.where((a<.8)|(a>359.2),.95,g)*(np.hypot(X,Y)<.98); Image.fromarray((g*255).astype('uint8')).save(T+'sweep.png')   # 掃引
