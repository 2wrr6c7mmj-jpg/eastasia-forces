# カメラ・覆い・ボタンの動き。手を写さない試し描き：python3 cam.py <出す先の頭> [倍率] [点数]
import sys,time; from paths import CIC,SRC,EA
import numpy as np
from scene import *; from layout import *
END=2.60; LID=(1.42,1.58); PUSH=1.98   # 秒。ゲームの音の時刻はこれに合わせる
# 時刻・目の位置・見る所・画角・焦点。正面の画面が、いつも入っている構図
KEY=dict(l=[(0,(.030,-.585,1.215),(.040,.100,.905),51,(.06,.0,.85)),(1.15,(.036,-.572,1.206),(.046,.088,.898),51,(.07,-.05,.80)),(1.98,(.046,-.552,1.192),(.054,.080,.894),50.5,(.09,-.10,.79)),(2.60,(.047,-.548,1.189),(.055,.078,.893),50.3,(.09,-.10,.79))],
 p=[(0,(.026,-.800,1.325),(.030,.062,.942),64,(.06,.0,.85)),(.70,(.031,-.652,1.264),(.039,.055,.930),61.8,(.065,-.03,.825)),(1.15,(.032,-.645,1.258),(.042,.052,.924),61.5,(.07,-.05,.80)),(1.98,(.040,-.622,1.240),(.050,.044,.918),61,(.09,-.10,.79)),(2.60,(.041,-.618,1.237),(.051,.042,.917),60.8,(.09,-.10,.79))])
def ss(x): x=min(1,max(0,x)); return x*x*(3-2*x)
def pchip(x,Y,t):   # 行き過ぎの無い補間
    x=np.asarray(x,float); Y=np.asarray(Y,float); h=np.diff(x); D=np.diff(Y,axis=0)/h[:,None]; d=np.zeros_like(Y)
    for i in range(1,len(x)-1):
        a,b=D[i-1],D[i]; w1,w2=2*h[i]+h[i-1],h[i]+2*h[i-1]; m=a*b>0; q=np.where(m,a,1.); s=np.where(m,b,1.); d[i]=np.where(m,(w1+w2)/(w1/q+w2/s),0)
    i=min(len(x)-2,max(0,int(np.searchsorted(x,t,side='right'))-1)); g=h[i]; s=min(1,max(0,(t-x[i])/g))
    return (2*s**3-3*s*s+1)*Y[i]+(s**3-2*s*s+s)*g*d[i]+(3*s*s-2*s**3)*Y[i+1]+(s**3-s*s)*g*d[i+1]
def curve(O,t): K_=KEY[O]; return pchip([k[0] for k in K_],[[*k[1],*k[2],k[3],*k[4]] for k in K_],t)   # キーの間をなめらかにつなぐ
def n(t,a,f,q): return a*math.sin(2*math.pi*f*t+q)
def camera(co,O,t):   # 体の揺れと、押した瞬間の小さな衝撃を足す
    v=curve(O,t); k=math.exp(-(t-PUSH)*10)*math.sin((t-PUSH)*62)*.0050 if t>PUSH else 0
    p=v[0:3]+np.array([n(t,.0022,.9,0)+n(t,.0010,2.3,1),n(t,.0012,.7,2),n(t,.0020,1.1,.5)+n(t,.0008,2.9,2)+k]); q=v[3:6]+np.array([n(t,.0020,.8,1.4),0,n(t,.0016,1.3,.2)+k])
    look(co,tuple(p),tuple(q),float(v[6]),tuple(v[7:10]),n(t,.35,.6,.8)+k*190)
