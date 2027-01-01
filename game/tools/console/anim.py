# 両手の動き：指先や手のひらを盤面の点に付けたまま、形・向き・位置を補間する
# 右手：球で目標 → 発射筒 1〜4 番 → 赤い覆いを跳ね上げる → 手のひらで叩く。左手：キー → 表示切替 → 切り替えスイッチ → つまみ → 卓の縁で踏ん張る
import sys,json,itertools; from paths import CIC,SRC,EA
from cam import *
from hand import PAD,frame
from s_desk import U,A
ALARM,DARK=14.,.80; OFF=.42; SELT=(.72,.86,1.00,1.14); KEYT=(.06,.20,.34); VT=(.58,.72); TGT=(1.00,1.13,1.26); KNT=(1.50,1.72)
KSEQ=[((2,12),'i'),((3,11),'m'),((3,13),'i')]   # 左手で打つキー（行・列）と指
BACK=Vector((0,-.004,.0050)); PALM=Vector((-.018,.026,-.020)); MID=Vector((-.022,.064,-.020)); Z=Vector((0,0,1)); V0=Vector((-.34,.16,1)).normalized()*(TBR+.0003); KINDS='imbpgh'
def sh(*g): return [x for q in g for x in q]   # 人差し指・中指・薬指・小指・親指・手首
R2,P2,TH=(28,3,56,30),(32,8,56,30),(-2,-10,0,10,14)
SH=dict(roll=sh((24,-4,34,18),(21,0,34,18),(24,4,42,24),(28,8,46,26),(6,-12,0,12,18),(-20,8,0)), move=sh((14,-2,28,14),(20,0,36,20),(26,3,44,26),(30,8,46,26),(2,-8,0,12,18),(-10,8,0)),
 t0=sh((8,-2,26,14),(10,0,28,16),R2,P2,TH,(-8,14,0)), ti=sh((24,-2,26,14),(4,0,26,14),R2,P2,TH,(-6,14,0)), tm=sh((2,-2,24,12),(26,0,30,16),R2,P2,TH,(-6,14,0)),
 hook=sh((4,-6,10,5),(44,0,62,34),(54,2,68,38),(58,6,66,36),(10,2,-4,16,22),(-2,-8,0)), lift=sh((-12,-6,4,2),(44,0,62,32),(50,3,64,32),(52,7,62,32),(2,-6,0,10,14),(-24,2,0)),
 open=sh((2,-8,12,6),(0,0,12,6),(2,6,14,8),(4,13,16,8),(-2,-16,0,4,8),(-24,10,0)), slam=sh((-10,-9,14,7),(-9,0,14,7),(-6,7,16,8),(-3,15,18,9),(-10,20,0,6,8),(-41,14,0)),
 slm2=sh((-8,-8,16,8),(-7,0,16,8),(-4,7,18,9),(-1,14,20,10),(-8,20,0,6,8),(-38,14,0)), tog=sh((10,-2,24,12),(30,0,44,24),(36,3,50,28),(40,8,50,28),(2,-6,0,12,16),(-8,14,0)), grip=sh((38,-2,40,22),(60,0,66,32),(70,2,74,36),(74,6,74,36),(26,6,-20,20,26),(-4,20,0)), grp1=sh((38,-2,40,22),(60,0,66,32),(70,2,74,36),(74,6,74,36),(26,6,-20,20,26),(-4,-14,0)), rest=sh((2,-5,16,8),(3,0,18,9),(4,5,20,10),(6,11,22,11),(0,-14,0,8,10),(-20,10,0)))
S2,S3,S4=((-.40,.88,-.24),(.12,.23,1)),((-.385,.865,-.325),(.12,.315,1)),((-.395,.875,-.285),(.12,.275,1))   # 叩いた後：手首が沈んで、戻って、体重が乗る
RO,M1,TP,HK,LF,S0,S1=((-.32,.95,-.03),(.04,.04,1)),((-.44,.89,-.10),(.08,.10,1)),((-.54,.83,-.13),(.10,.14,1)),((-.56,.81,-.15),(.10,.14,1)),((-.48,.87,-.08),(.10,.08,1)),((-.40,.90,-.14),(.06,.13,1)),((-.38,.86,-.34),(.12,.33,1))
LK,LV,LT,G0,G1,LR=((.40,.91,-.09),(-.06,.10,1)),((.42,.90,-.10),(-.06,.11,1)),((.56,.82,-.13),(-.08,.14,1)),((.54,.82,-.17),(-.10,.18,1)),((.64,.75,-.17),(-.12,.17,1)),((.42,.91,-.02),(-.06,.04,1))
def taps(T,f0='t0',d=None):   # 押す指ごとの形の並び
    o=[]
    for t,w,g in T: o+=[(t-.055,f0,d,w),(t,'ti' if w=='i' else 'tm',d,w),(t+.022,'ti' if w=='i' else 'tm',d,w)]
    return o
FORM=dict(R=[(0,'roll',RO,'i'),(OFF,'roll',RO,'i'),(.57,'move',M1,'i')]+taps([(t,'im'[i%2],0) for i,t in enumerate(SELT)],d=TP)+[(1.32,'hook',HK,'b'),(1.42,'hook',HK,'b'),(1.53,'lift',LF,'b'),(1.68,'open',S0,'p'),(1.85,'open',S0,'p'),(1.955,'slam',S1,'h'),(2.05,'slm2',S2,'h'),(2.19,'slam',S3,'h'),(2.60,'slam',S4,'h')],
 L=taps([(t,w,0) for t,(_,w) in zip(KEYT,KSEQ)],d=LK)+taps([(t,w,0) for t,w in zip(VT,'mi')],d=LV)+[(.93,'tog',LT,'i'),(1.31,'tog',LT,'i'),(1.45,'grip',G0,'g'),(1.50,'grip',G0,'g'),(1.72,'grp1',G1,'g'),(1.94,'rest',LR,'p'),(2.60,'rest',LR,'p')])
FX={k:[f[0] for f in F] for k,F in FORM.items()}; FY={k:[SH[f[1]]+list(f[2][0])+list(f[2][1])+[float(c==f[3]) for c in KINDS] for f in F] for k,F in FORM.items()}
BX=[0,.10,.19,.28,.35,OFF]; BY=[(14,-12),(-10,10),(-16,16),(-4,6),(-8,9),(-8,9)]   # 球の回転（前後・左右）
def ballR(t): a,b=pchip(BX,BY,min(t,OFF)); return R('X',a)@R('Y',b)
def lidang(t): return -138*ss((t-LID[0])/(LID[1]-LID[0]))-(6*math.exp(-(t-LID[1])*15)*math.sin((t-LID[1])*48) if t>LID[1] else 0)
def btnz(t): return -.0070*ss((t-PUSH+.03)/.03)+.0015*ss((t-PUSH-.25)/.15)
def dip(t,t0,d,a=.014): return -d*(ss((t-t0+a)/a)-ss((t-t0-.022)/.04))   # 押して戻る
def knang(t): return -46*ss((t-KNT[0])/(KNT[1]-KNT[0]))
def keyuv(rc): r,c=rc; return KB['u']+(c+.5)*KB['p'],KB['v']+(5-r+.5)*KB['p']
def prep(D,M):   # 元の位置、画面の目標、指先と手のひらの道筋
    global BLUE; BLUE=[(l,l.energy) for l in bpy.data.lights if l.color[2]>.9 and l.color[0]<.6 and l.energy>0]   # 青い室内灯。発射の瞬間に落とす
    global GLOW; GLOW=[l for l in bpy.data.lights if abs(l.color[0]-.72)<.01]   # 正面の画面の照り返し。赤い帯が出たら赤くなる
    B=dict(M=M,lid=D['lid'].matrix_world.copy(),btn=D['btn'].matrix_world.copy(),ball=D['ball'].matrix_world.copy(),sel=[[o.matrix_world.copy() for o in D['fl'][i]] for i in range(4)],tg=[s_desk.MF@T(a,b,.0135) for a,b in TG],kn=D['kn'][0].matrix_world.copy(),keys=[D['keys'][k].matrix_world.copy() for k,_ in KSEQ])
    pt=[((x-.5)*s_mon.SW,(.5-y)*s_mon.SH) for k,x,y in json.load(open(CIC+'/tex/main_pt.json')) if k=='e']; E=[p for p in pt if abs(p[0])<.150 and abs(p[1])<.105 and math.hypot(*p)>.035]
    B['tg4']=sorted(max(itertools.combinations(E,4),key=lambda q:min(math.dist(a,b) for a,b in itertools.combinations(q,2))),key=lambda p:p[0])
    u=lambda *p:U(*p).translation; f=lambda *p:A(*p).translation; nd=s_desk.MD.to_3x3()@Z; nf=s_desk.MF.to_3x3()@Z
    def tap(t,p,n,d,up=.015): return [(t-.055,p+n*up),(t-.014,p),(t,p-n*d),(t+.022,p-n*d),(t+.055,p+n*up*.8)]
    lip=lambda t:B['lid']@R('Y',lidang(t))@Vector((LDW+.0150,0,LDH-.0016)); a,b=FB; top=lambda t:f(a,b-.001,FBT+btnz(t))
    K=[(t,B['ball']@ballR(t)@V0) for t in np.linspace(0,OFF,13)]+[(.50,u(.185,.205,.075)),(.60,u(.090,.245,.080))]
    for t,(x,y) in zip(SELT,SEL): K+=tap(t,f(x,y-.002,.0159),nf,.0022)
    K+=[(1.25,f(.118,.140,.056)),(1.35,f(.130,.084,.056)),(1.405,f(.108,.0765,.0420))]+[(t,lip(t)) for t in (1.42,1.445,1.47,1.495,1.52)]+[(1.60,f(.070,.070,.118)),(1.74,f(a,.052,.158)),(1.85,f(a,.056,.166)),(1.915,f(a,.066,.110))]+[(t,top(t)) for t in (1.952,1.962,1.972,1.98,2.20,2.26,2.32,2.38)]+[(2.60,top(2.60))]
    L=[]
    for t,(k,_) in zip(KEYT,KSEQ): x,y=keyuv(k); L+=tap(t,u(x,y,.0112),nd,.0030,.012)
    L[0]=(-.02,L[0][1])
    for t,i in zip(VT,(7,8)): L+=tap(t,u(VB0+i*VBP,VBV-.001,.0078),nd,.0018)
    L+=[(.86,f(-.098,.140,.066))]
    lev=lambda i,t,dy=0,dz=0:(B['tg'][i]@R('X',togt(i,t))@Vector((0,0,.0205)))+(s_desk.MF.to_3x3()@Vector((0,dy,dz)))
    for n_,i in enumerate((2,1,0)): t=TGT[n_]; L+=[(t-.050,lev(i,0,-.016,.006)),(t,lev(i,0,-.004)),(t+.020,lev(i,t+.0,-.001)),(t+.045,lev(i,9,-.001)),(t+.070,lev(i,9,-.006,.016))]
    kx,ky=KN[0]; L+=[(1.42,f(kx,ky-.012,.060)),(1.50,f(kx,ky,.0295)),(1.72,f(kx,ky,.0295)),(1.82,f(kx-.03,ky-.06,.082)),(1.93,u(-.150,.000,.030)),(1.97,u(-.150,-.004,.0150)),(2.60,u(-.150,-.004,.0150))]
    B['K']=dict(R=K,L=L)
    # 触れている間だけ、肉が面に潜らないように直す：（始め・終わり・触れる所・向き・触れる点）
    B['C']=dict(R=[(-1,OFF,'i',lambda t:(B['ball'].to_3x3()@(ballR(t).to_3x3()@V0)).normalized())]+[(t-.03,t+.03,'im'[i%2],lambda t:nf) for i,t in enumerate(SELT)]+[(1.38,1.51,'b',lambda t:(B['lid']@R('Y',lidang(t))).to_3x3()@-Z),(1.94,9,'q',lambda t:nf)],
     L=[(t-.03,t+.03,w,lambda t:nd) for t,(_,w) in zip(KEYT,KSEQ)]+[(t-.03,t+.03,w,lambda t:nd) for t,w in zip(VT,'mi')]+[(1.93,9,'p',lambda t:nd)])
    return B
# TGT は右の照射から左へ。スイッチの番号（0〜2 は左から）に直す
def togt(i,t): return 24-48*ss((t-TGT[2-i])/.045)
def strength(m,v): bpy.data.materials[m].node_tree.nodes['st0'].inputs[1].default_value=v
def emis(m): return bpy.data.materials[m].node_tree.nodes['Principled BSDF'].inputs
def parts(D,B,t):   # 盤面と画面の中の動く物
    D['lid'].matrix_world=B['lid']@R('Y',lidang(t)); D['btn'].matrix_world=B['btn']@T(0,0,btnz(t)); D['ball'].matrix_world=B['ball']@ballR(t); D['kn'][0].matrix_world=B['kn']@R('Z',knang(t))
    for i in range(4):
        for o,m in zip(D['fl'][i],B['sel'][i]): o.matrix_world=m@T(0,0,dip(t,SELT[i],.0022))
    for i in range(3): D['tg'][i].matrix_world=B['tg'][i]@R('X',togt(i,t)); D['keys'][KSEQ[i][0]].matrix_world=B['keys'][i]@T(0,0,dip(t,KEYT[i],.0030))
    m=B['M']; P=m['P']; H_=P@T(0,0,-.03); a,b=pchip(BX,BY,min(t,OFF)); x,y=B['tg4'][0][0]+(b-BY[-1][1])*.0044,B['tg4'][0][1]-(a-BY[-1][0])*.0034
    m['sweep'].matrix_world=P@R('Z',40-t*130); m['curv'].matrix_world=P@T(x,0,.0002); m['curh'].matrix_world=P@T(0,y,.0002); m['curb'].matrix_world=P@T(x,y,.0003); k=ss((t-PUSH)/.62)
    for i,(x,y) in enumerate(B['tg4']): m['trk'][i].matrix_world=P@T(x,y,.0005) if t>=SELT[i]-.01 else H_; m['lin'][i].matrix_world=P@T(0,0,.0004)@R('Z',math.degrees(math.atan2(y,x))) if t>=PUSH else H_; m['mis'][i].matrix_world=P@T(x*k,y*k,.0007)@R('Z',45) if t>=PUSH else H_
    m['band'].matrix_world=P@T(0,-.098,.0009) if t>=PUSH+.02 else H_
    lamps(B,t)
def lamps(B,t):   # 灯りと、大きさの変わる印。コマごとに置く
    q=ss((t-PUSH-.01)/.08); bpy.context.scene.view_settings.exposure=.75-DARK*q
    for l,e in BLUE: l.energy=e*(1-.85*q)
    for l in GLOW: l.color=(.72+.28*q,1-.72*q,.96-.74*q)
    k=ss((t-PUSH)/.04); strength('fire_lamp',.12+1.5*k); bpy.data.lights['firelight'].energy=.45*k; bpy.data.lights['alarm'].energy=ALARM*ss((t-PUSH-.01)/.07)*(.86+.14*math.cos((t-PUSH)*9)); strength('ind1',.9 if t>=SELT[0] else .04); strength('ind5',1. if t>=KNT[1]-.02 else .04); m=B['M']
    for i in range(4):
        on=t>=SELT[i]; strength('sel%d'%i,1.15 if on else .5); emis('sel%d'%i)['Emission Color'].default_value=(1,.34,.03,1) if on else (.10,1,.28,1); s=1+1.9*(1-ss((t-SELT[i])/.13)); m['trk'][i].scale=(s,s,s); x,y=B['tg4'][i]; m['lin'][i].scale=(max(.001,math.hypot(x,y)*ss((t-PUSH)/.62)) if t>=PUSH else .001,1,1)
    for o in m['mis']: s=.25+.75*ss((t-PUSH)/.30); o.scale=(s,s,s)
    q=emis('curbox'); q['Emission Color'].default_value=(1,.12,.06,1) if t>=.36 else (.9,1,.95,1); q['Emission Strength'].default_value=7. if t>=.36 else 5.; emis('band')['Emission Strength'].default_value=1.6 if .17<t-PUSH<.23 else 4.   # 点滅は 1 度だけ（赤い速い点滅は目によくない）
def refs(r):   # 触れる所の位置（骨の座標）
    p=r.pose.bones; e=lambda n,d:p[n].matrix@(Vector((0,p[n].length,0))+d); hb=p['hand']; return dict(i=e('index3',PAD),m=e('middle3',PAD),b=e('index3',BACK),p=hb.matrix@hb.bone.matrix_local.inverted()@PALM,h=hb.matrix@hb.bone.matrix_local.inverted()@MID,g=(e('index3',PAD)+e('thumb3',Vector((0,-.004,-.004))))/2)
def verts(o,dg):
    e=o.evaluated_get(dg); m=e.to_mesh(); a=np.empty(len(m.vertices)*3); m.vertices.foreach_get('co',a); M=np.array(e.matrix_world); e.to_mesh_clear(); return a.reshape(-1,3)@M[:3,:3].T+M[:3,3]
def hand_at(W,side,B,t,i0):
    h,r,e=W; v=pchip(FX[side],FY[side],t); w=v[:24]+np.array([.8*math.sin(2*math.pi*(.7+.13*(i%5))*t+i*1.7+i0) for i in range(24)]); pose(r,dict(index=w[0:4],middle=w[4:8],ring=w[8:12],pinky=w[12:16],thumb=w[16:21],wrist=w[21:24])); bpy.context.view_layer.update()
    S_=r.matrix_local.copy(); q=refs(r); c=Vector((0,0,0))
    for k,a in zip(KINDS,v[30:36]): c+=q[k]*float(a)
    M=frame(v[24:27],v[27:30]); K=B['K'][side]; X=Vector(pchip([k[0] for k in K],[tuple(k[1]) for k in K],t)); e.matrix_world=Matrix.Translation(X-M.to_3x3()@(S_@c))@M
    act=[(ss((t-a+.05)/.05)*(1-ss((t-b)/.06)),k,nf) for a,b,k,nf in B['C'][side]]; act=[q for q in act if q[0]>0]
    if act:
        bpy.context.view_layer.update(); V=verts(h,bpy.context.evaluated_depsgraph_get()); Mw=r.matrix_world; d=np.zeros(3); sw=sum(q[0] for q in act); x=np.array(X)
        for g,k,nf in act:
            m=np.array(nf(t))
            if k=='q': I=np.array(s_desk.MF.inverted()); L_=V@I[:3,:3].T+I[:3,3]; P=V[(abs(L_[:,0]-FB[0])<FBS/2-.001)&(abs(L_[:,1]-FB[1])<FBS/2-.001)]
            elif k=='p': c=np.array(Mw@refs(r)['p']); P=V[np.linalg.norm(V-c,axis=1)<.036]
            else: bn=r.pose.bones['middle3' if k=='m' else 'index3']; a,c=np.array(Mw@bn.head),np.array(Mw@bn.tail); z=c-a; s=np.clip((V-a)@z/(z@z),.2,1.); P=V[np.linalg.norm(V-a-s[:,None]*z,axis=1)<.0105]
            if len(P): d+=g/max(1,sw)*(x@m-np.min(P@m))*m
        e.matrix_world=Matrix.Translation(Vector(d))@e.matrix_world

def top(a,b,B,t):   # 発射盤の上の高さ（盤の座標）
    h=np.where((abs(a)<FW/2)&(b>0)&(b<FD),.0061,-1.); up=lambda m,z:np.maximum(h,np.where(m,z,-1.)); box=lambda x,y,w,d:(abs(a-x)<w/2)&(abs(b-y)<d/2)
    for x,y in IND: h=up(box(x,y,INW+.0046,INH+.0046),.0076)
    for i,(x,y) in enumerate(SEL): h=up(box(x,y,FLS,FLS),.0159+(dip(t,SELT[i],.0022) if i<4 else 0))
    for x,y in KN: h=up(np.hypot(a-x,b-y)<.0125,.0165)
    h=up(box(TG[0][0]-.0145,TG[0][1],.0018,.028)|box(TG[2][0]+.0145,TG[0][1],.0018,.028),.0200)
    h=up(box(*FB,LDW+.006,LDD+.006),.0148); h=up(box(*FB,FBS-.004,FBS-.004),FBT+btnz(t))
    if lidang(t)>-1: h=up(box(FB[0],FB[1],LDW,LDD),LDZ+LDH)
    return h
def dig(V,B,t):   # 卓・盤に潜った深さ（mm）
    loc=lambda M:(lambda I:(V@I[:3,:3].T+I[:3,3]).T)(np.array(M.inverted())); mx=lambda m,d:round(float(np.max(np.where(m,d,0),initial=0))*1000,1); u,v,g=loc(s_desk.MD); a,b,c=loc(s_desk.MF); on=(abs(a)<FW/2)&(b>0)&(b<FD); rr=np.hypot(u-TB[0],v-TB[1]); x,y,z=loc(B['lid']@R('Y',lidang(t)))
    o={'卓':mx((v>.028)&(v<.42)&(abs(u)<.7)&~on,-g),'当て物':mx((v>-.024)&(v<=.028),.014-g),'キー':mx((u>KBF[0])&(u<KBF[2])&(v>KBF[1])&(v<KBF[3]),.0085-g),'球':mx(True,TBR-np.sqrt(rr**2+(g-.0062)**2)),'盤':mx(on,top(a,b,B,t)-c),'覆い':mx((x>0)&(x<LDW)&(abs(y)<LDD/2)&(z>-LDB_)&(z<LDH),np.minimum(np.minimum(x,LDW-x),np.minimum(LDD/2-abs(y),LDH-z)))}
    return {k:q for k,q in o.items() if q>.6}
def tree(o,dg):   # 立体どうしの交わりを数えるための形
    from mathutils.bvhtree import BVHTree
    e=o.evaluated_get(dg); m=e.to_mesh(); M=e.matrix_world; V=[M@v.co for v in m.vertices]; P=[tuple(p.vertices) for p in m.polygons]; e.to_mesh_clear(); return BVHTree.FromPolygons(V,P)
def who(V,B,t,r):   # 発射盤で一番深い頂点に近い骨と、その場所
    loc=lambda M:(lambda I:(V@I[:3,:3].T+I[:3,3]).T)(np.array(M.inverted())); a,b,c=loc(s_desk.MF); d=np.where((abs(a)<FW/2)&(b>0)&(b<FD),top(a,b,B,t)-c,-1); x,y,z=loc(B['lid']@R('Y',lidang(t))); d=np.maximum(d,np.where((x>0)&(x<LDW)&(abs(y)<LDD/2)&(z>-LDB_)&(z<LDH),.0011,-1)); i=int(np.argmax(d))
    return (min(r.pose.bones,key=lambda b_:(r.matrix_world@((b_.head+b_.tail)/2)-Vector(V[i])).length).name,[round(float(q)*1000) for q in (a[i],b[i],c[i])]) if d[i]>.0006 else ''
if __name__=='__main__':
    sc,co,D,M,HS=setup('l',.35,8)
    for h,_,_ in HS: h.modifiers['Multires'].levels=1
    bpy.context.view_layer.update(); B=prep(D,M); pv={}
    for t in np.arange(0,END+.001,float(sys.argv[1]) if len(sys.argv)>1 else 1/24):
        parts(D,B,t); o=[]
        for W,sd,i0 in ((HS[0],'R',0),(HS[1],'L',2.3)):
            hand_at(W,sd,B,t,i0); bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); sl=np.vstack([verts(q,dg) for q in W[1].children_recursive if q.type=='MESH' and q!=W[0]]); w=W[1].matrix_world.translation.copy(); sp=(w-pv[sd][1]).length/max(1e-6,t-pv[sd][0]) if sd in pv else 0; pv[sd]=(t,w); o.append(f"{'右' if sd=='R' else '左'} {sp:.2f} m/s 手{dig(verts(W[0],dg),B,t)} {who(verts(W[0],dg),B,t,W[1])} 袖{dig(sl,B,t)}")
        x=len(tree(HS[0][0],dg).overlap(tree(D['lid'],dg))) if t>1.55 else 0
        print(f't={t:.2f} コマ{t*24:.0f}','｜'.join(o),f'覆いの板と交わる {x}' if x else '',flush=True)
