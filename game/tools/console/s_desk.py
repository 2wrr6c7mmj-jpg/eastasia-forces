# 操作卓：塗装した板・キーボード・球・発射管制盤・交話盤
from blib import *; from layout import *
MD=T(0,-.24,.735)@R('X',9.7); MF=MD@T(FP[0],FP[1],.004)@R('X',9.5)
def U(u,v,h=0): return MD@T(u,v,h)
def A(a,b,h=0): return MF@T(a,b,h)
def screw(M,r=.0032,mt=None,ang=None):
    o=lathe('screw',[(0,.0012),(r*.55,.0012),(r*.95,.0006),(r,0)],mt or simple('screwm',(.30,.30,.29),.34,1.),M,20); a=random.uniform(0,90) if ang is None else ang
    for q in (0,90): rbox('slot',r*1.25,r*.24,.0006,0,simple('hole',(.004,.004,.004),.8),M@R('Z',a+q)@T(0,0,.00085))
    return o
def rim(name,w,d,t,h,r,mt,M):   # 額縁
    for x,y,a,b in ((0,d/2-t/2,w,t),(0,-d/2+t/2,w,t),(w/2-t/2,0,t,d-2*t+.0004),(-w/2+t/2,0,t,d-2*t+.0004)): rbox(name,a,b,h,r,mt,M@T(x,y,0))
def build():
    P=paint('desk',mark='desk.png',wear=0); G=paint(); DK=paint('dark',(.035,.038,.042),(.38,.62),wear=.0012,ink=(.7,.7,.66)); BK=simple('plastic',(.012,.0125,.014),.42,0,(1100,.00005)); RB=simple('rubber',(.010,.010,.011),.72,0,(700,.0001)); ST=simple('steel',(.55,.55,.54),.26,1.,(220,.00002)); HOLE=simple('hole',(.004,.004,.004),.8)
    plane('desktop',DW,DD,P,U(0,DD/2)); rbox('deskbody',DW,DD,.03,.002,G,U(0,DD/2,-.0305)); rbox('front',DW,.018,.11,.004,G,U(0,-.006,-.112))
    # 手前の縁：黒い樹脂の当て物と、金属の手すり
    rbox('palm',DW-.06,.052,.016,.0075,RB,U(0,.002,-.002),5)
    cable('rail',[(-.62,-.052,-.045),(-.62,-.075,-.045),(-.60,-.082,-.045),(0,-.082,-.045),(.60,-.082,-.045),(.62,-.075,-.045),(.62,-.052,-.045)],.0115,simple('railm',(.030,.032,.036),.62),MD)
    for u in (-.685,-.56,-.435,-.425,-.24,.161,.171,.335,.345,.52,.685):
        for v in (.0345,.3925): screw(U(u,v))
    for u in (-.435,-.425,.335,.345): [screw(U(u,v)) for v in (.15,.27)]
    # キーボード
    u0,v0,u1,v1=KBF; w,d=u1-u0,v1-v0; c=U((u0+u1)/2,(v0+v1)/2); rbox('kbbed',w-.004,d-.004,.0022,0,HOLE,c@T(0,0,-.0008)); rim('kbrim',w,d,.0065,.0085,.0016,DK,c)
    for x in (-w/2+.0034,w/2-.0034): [screw(c@T(x,y,.0085),.0019) for y in (-d/2+.0034,d/2-.0034,0)]
    km=simple('keycap',(.030,.032,.035),.50,0,(1700,.00003)); kg=simple('keycap2',(.085,.090,.094),.5,0,(1700,.00003)); k=N('legend'); t=k.img('keys.png',k.coord('UV')); k.set(k.p,Base_Color=(.72,.75,.72,1),Roughness=.55,Emission_Color=(.55,.8,1,1)); k.l(t.outputs[0],k.p.inputs['Alpha']); k.p.inputs['Emission Strength'].default_value=.05; lg=k.m; keys={}
    for r,Ls in enumerate(KEYS):
        q=0
        while q<len(Ls):
            n=1
            while q+n<len(Ls) and Ls[q+n]==Ls[q]=='SPC': n+=1
            p=KB['p']; u=KB['u']+(q+n/2)*p; v=KB['v']+(5-r+.5)*p+(.003 if r==0 else 0); tilt=[7,5,2,0,-3,-5][r]; h=[.0105,.0100,.0092,.0088,.0090,.0094][r]; M=U(u,v,.0022)@R('X',tilt); e=(r==0 or q==0 or q>=13 or Ls[q] in('SYM','KNA','ACK'))
            o=rbox('key',n*p-.0011,p-.0011,h,.0017,kg if e else km,M,4,((n*p-.0055)/(n*p-.0011),(p-.0052)/(p-.0011)))
            if Ls[q]!='SPC': l=plane('lg',p-.0056,p-.0056,lg,M@T(0,0,h+.00012),(q/15,1-(r+1)/6,(q+1)/15,1-r/6)); l.parent=o; l.matrix_parent_inverse=o.matrix_world.inverted()
            keys[(r,q)]=o; q+=n
    # 表示切替のボタン：選んでいる 2 つだけが光る
    for i in range(10):
        M=U(VB0+i*VBP,VBV); rim('vbez',.0235,.0235,.0026,.0052,.0009,BK,M); rbox('vcap',.0178,.0178,.0074,.0015,kg,M@T(0,0,.0004),3)
        plane('vled',.0100,.0030,simple('vled1' if i in(0,2) else 'vled0',(.03,.03,.03),.35,emit=((.35,.9,1),5. if i in(0,2) else .0)),M@T(0,.0042,.00792))
    # 球と 3 つのボタン
    cu,cv=TB; rbox('tbplate',TBF[2]-TBF[0],TBF[3]-TBF[1],.0035,.0014,DK,U((TBF[0]+TBF[2])/2,(TBF[1]+TBF[3])/2)); [screw(U(x,y,.0035),.0024) for x in (TBF[0]+.006,TBF[2]-.006) for y in (TBF[1]+.006,TBF[3]-.006)]
    lathe('tbring',[(TBR+.0008,.000),(TBR+.0008,.0085),(TBR+.0022,.0108),(TBR+.0048,.0112),(TBR+.0085,.0085),(TBR+.0100,.0032)],ST,U(cu,cv),64)
    k=N('ballm'); n1=k.noise(260,3,.7); sp=k.ramp(n1,.60,.66); k.set(k.p,Base_Color=k.mix(sp,(.055,.006,.006,1),(.30,.06,.05,1)),Roughness=.13,Coat_Weight=.7,Coat_Roughness=.05); bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=32,radius=TBR); ball=bpy.context.object; ball.name='ball'; smooth(ball.data); ball.data.materials.append(k.m); ball.matrix_world=U(cu,cv,.0062)
    tb=[]
    for i,(u,v) in enumerate(TBB): rbox('tbw',TBBS[0]+.003,TBBS[1]+.003,.0006,0,HOLE,U(u,v,.0034)); tb.append(rbox('tbb%d'%i,*TBBS,.0062,.0024,kg,U(u,v,.0034),4,(.93,.9)))
    # 発射管制盤：表示灯・発射筒の選択・つまみ・切り替えスイッチ・一斉発射
    FM=paint('fire',(.235,.258,.268),mark='fire.png',wear=0); plane('fpface',FW-.002,FD-.002,FM,A(0,FD/2,.0061)); rbox('fpbody',FW,FD,.05,.0022,G,A(0,FD/2,-.0440)); [screw(A(x,y,.0061),.0034) for x in (-FW/2+.0065,FW/2-.0065) for y in (.0065,FD*.47,FD-.0065)]
    GR,AM,RD,WH=(.10,1,.28),(1,.50,.06),(1,.03,.01),(.95,1,.92); WT=simple('wht',(.8,.8,.78),.5)
    for i,((a,b),c,on) in enumerate(zip(IND,(GR,AM,GR,GR,AM,RD),(.8,.04,.8,.8,.9,.04))): rim('ibez',INW+.0046,INH+.0046,.0023,.0034,.0008,BK,A(a,b,.0058)); plane('iface',INW,INH,lampface('ind%d'%i,i,c,on,f='ind.png',nx=6,ny=1),A(a,b,.0074))
    fl=[]
    for i,(a,b) in enumerate(SEL): rim('lbez',FLS+.0052,FLS+.0052,.0026,.0066,.0010,BK,A(a,b,.0058)); m=A(a,b,.0060); q=rbox('lcap',FLS-.0008,FLS-.0008,.0098,.0016,simple('lbody',(.02,.02,.02),.4),m,3); w=plane('lface',FLS-.0030,FLS-.0030,lampface('sel%d'%i,i,GR if i<6 else WH,.50 if i<6 else .10),m@T(0,0,.00992)); fl.append((q,w))
    def kid(p,*q):
        for o in q: o.parent=p; o.matrix_parent_inverse=p.matrix_world.inverted()
    kn=[]; KM=simple('knobm',(.016,.017,.019),.38,0,(900,.00005))
    for a,b in KN: lathe('kbase',[(0,.0030),(.0150,.0030),(.0158,.0022),(.0160,0)],ST,A(a,b,.0060),40); o=lathe('knob',[(0,.0080),(.0118,.0080),(.0130,.0068),(.0138,.0005),(.0138,0)],KM,A(a,b,.0090),40); kid(o,rbox('kbar',.0078,.0272,.0125,.0022,KM,A(a,b,.0165),3,(.86,.97)),rbox('kmk',.0013,.0095,.0005,0,WT,A(a,b+.0078,.0289))); kn.append(o)
    tg=[]
    for a,b in TG:
        lathe('tnut',[(0,.0062),(.0060,.0062),(.0070,.0052),(.0070,0)],ST,A(a,b,.0060),6); lathe('tbush',[(0,.0075),(.0036,.0075),(.0042,.0066),(.0042,0)],ST,A(a,b,.0085),20);
        tg.append(lathe('tlev',[(.0018,0),(.0024,.0110),(.0036,.0200),(.0032,.0230),(0,.0242)],ST,A(a,b,.0135)@R('X',24),18))
    [rbox('tguard',.0018,.0300,.0140,.0006,ST,A(x,TG[0][1],.0130)) for x in (TG[0][0]-.0145,TG[2][0]+.0145)]
    # 一斉発射：黄と黒の縞、黒い台、厚い角形のボタン、赤い金属の跳ね上げ覆い（左側の軸で、右から上へ払う）
    a,b=FB; k=N('stripe'); t=k.img('stripe.png',k.coord('UV'),'sRGB'); k.set(k.p,Base_Color=t.outputs[0],Roughness=.55); rbox('stb',.0890,.0890,.0020,.0008,G,A(a,b,.0060)); plane('stripe',.0876,.0876,k.m,A(a,b,.00812))
    MT=paint('gunm',(.050,.053,.057),(.36,.58),wear=.0011); rbox('fbbase',LDW+.0090,LDD+.0080,.0070,.0016,MT,A(a,b,.0080)); [screw(A(a+x,b+y,.0150),.0025) for x in (-.0302,.0302) for y in (-.0292,.0292)]
    rim('fbrim',FBS+.0100,FBS+.0100,.0046,.0090,.0016,BK,A(a,b,.0148)); btn=rbox('btn',FBS-.0006,FBS-.0006,.0185,.0042,simple('btnbody',(.17,.008,.005),.36),A(a,b,.0145),5); kid(btn,plane('btnface',FBS-.0095,FBS-.0095,lampface('fire_lamp',8,(1,.018,.006),.12,.03),A(a,b,FBT+.0001)))
    RP=paint('redp',(.40,.022,.014),(.30,.56),wear=.0011,dirt=.55); bm=bmesh.new(); W_,D_,H_,t_=LDW,LDD,LDH,.0016
    def bx(x0,x1,y0,y1,z0,z1):
        r=bmesh.ops.create_cube(bm,size=1)
        for v in r['verts']: v.co=Vector((x0+(v.co.x+.5)*(x1-x0),y0+(v.co.y+.5)*(y1-y0),z0+(v.co.z+.5)*(z1-z0)))
    bx(0,W_,-D_/2,D_/2,H_-t_,H_); q_=-LDB_; bx(0,W_,-D_/2,-D_/2+t_,q_,H_-t_+.0001); bx(0,W_,D_/2-t_,D_/2,q_,H_-t_+.0001); bx(W_-t_,W_,-D_/2+t_,D_/2-t_,q_,H_-t_+.0001); bx(W_-.0004,W_+.0160,-.0190,.0190,H_-t_,H_); bx(W_+.0144,W_+.0160,-.0190,.0190,H_-.0003,H_+.0022)
    bmesh.ops.bevel(bm,geom=bm.edges[:],offset=.0005,segments=2,profile=.5,affect='EDGES'); me=bpy.data.meshes.new('lid'); bm.to_mesh(me); bm.free(); smooth(me); lid=obj('lid',me,RP,A(LDA,b,LDZ),True)
    k=N('covermk'); k.set(k.p,Base_Color=(.80,.80,.76,1),Roughness=.5); k.l(k.img('cover.png',k.coord('UV')).outputs[0],k.p.inputs['Alpha']); kid(lid,plane('covermk',LDW-.006,LDD-.006,k.m,A(LDA+LDW/2,b,LDZ+LDH+.00015)))
    lathe('hinge',[(0,-.0335),(.0022,-.0335),(.0022,.0335),(0,.0335)],ST,A(LDA,b,LDZ)@R('X',90),16); coil('spring',(LDA,b-.014,LDZ),(LDA,b+.014,LDZ),12,.0034,.0006,ST,MF); [rbox('ear',.0085,.0022,.0135,.0010,MT,A(LDA,b+s_*.0318,LDZ-.0052)) for s_ in (-1,1)]
    # 注意の札と、許可の鍵
    k=N('label'); k.set(k.p,Base_Color=k.img('label.png',k.coord('UV'),'sRGB').outputs[0],Roughness=.45); plane('label',.0500,.0257,k.m,A(-.0390,.0330,.0064)@R('Z',-1.2)); [lathe('rv',[(0,.0009),(.0011,.0006),(.0013,0)],ST,A(-.0390+x,.0330,.0064)) for x in (-.0228,.0228)]
    a,b=FK; lathe('lock',[(0,.0105),(.0070,.0105),(.0082,.0098),(.0098,.0040),(.0115,.0030),(.0120,0)],ST,A(a,b,.0060),40); kM=A(a,b,.0162)@R('Z',-38); br=simple('brass',(.62,.47,.22),.32,1.,(300,.00003)); rbox('keyb',.0022,.0085,.010,.0004,br,kM); rbox('keyh',.0024,.019,.0160,.0055,br,kM@T(0,0,.009),4); cable('ringk',[(0,.008*math.cos(q*math.pi/8),.008*math.sin(q*math.pi/8)+.028) for q in range(16)],.0006,ST,kM,4,True)
    # 交話盤
    c0,v0,c1,v1=CP; rbox('cpplate',c1-c0-.008,v1-v0-.008,.003,.0014,DK,U((c0+c1)/2,(v0+v1)/2))
    for i in range(6):
        u=c0+.03+i*.0455; lathe('tgb',[(0,.0062),(.0052,.0062),(.0060,.0052),(.0060,0)],ST,U(u,.185,.003),6); M=U(u,.185,.009)@R('X',[-22,22,-22,-22,22,22][i]); lathe('tgl',[(.0016,0),(.0022,.010),(.0028,.0155),(.0022,.0178),(0,.0184)],ST,M,16); plane('led',.005,.005,simple('led%d'%(i%3),(.02,.02,.02),.3,emit=([(.1,1,.3),(1,.45,.05),(.1,1,.3)][i%3],6 if i in(0,1,4) else .05)),U(u,.243,.0036))
    for u in (c0+.05,c0+.115): lathe('knob',[(0,.0165),(.0095,.0165),(.0105,.0155),(.0118,.002),(.0128,0)],BK,U(u,.098,.003),28); rbox('kn',.0012,.008,.0006,0,simple('wht',(.8,.8,.78),.5),U(u,.098,.0194)@R('Z',-35)@T(0,.006,0))
    gr=U(c0+.215,.110,.0031); rbox('grp',.086,.080,.0012,.003,BK,gr); [lathe('gh',[(0,.00135),(.0021,.00135)],HOLE,gr@T(x*.0068,y*.0068,0),10) for x in range(-5,6) for y in range(-5,6) if x*x+y*y<30]
    hs=simple('handset',(.27,.012,.010),.34,0,(900,.00004)); H=U(c0+.145,.315,.010)@R('Z',4); cable('hsb',[(-.085,0,.020),(-.05,0,.034),(0,0,.038),(.05,0,.034),(.085,0,.020)],.0125,hs,H); [lathe('hse',[(0,.026),(.016,.025),(.024,.018),(.026,.008),(.022,0),(0,0)],hs,H@T(x,0,-.006)@R('Y',8*s),32) for x,s in ((-.092,1),(.092,-1))]; coil('curl',(c0+.045,.318,.012),(c0+.02,.05,.010),34,.0062,.0016,hs,MD,.0)
    # 左：書類ばさみと、計算用紙、鉛筆
    M=U(-.545,.205,.001)@R('Z',7); rbox('clip',.215,.300,.003,.002,simple('hb',(.10,.055,.028),.55,0,(500,.0001)),M); pp=N('paper'); pp.set(pp.p,Base_Color=pp.mix(pp.math('MULTIPLY',pp.img('log.png',pp.coord('UV')).outputs[0],1.),(.62,.60,.54,1),(.05,.06,.10,1)),Roughness=.8); plane('sheet',.19,.262,pp.m,M@T(0,-.012,.0036)); rbox('clipm',.10,.022,.010,.003,ST,M@T(0,.137,.003)); cable('pencil',[(-.02,0,0),(.13,0,0)],.0034,simple('penc',(.35,.16,.02),.4),M@T(-.03,-.05,.0072)@R('Z',28))
    return dict(keys=keys,ball=ball,tb=tb,btn=btn,lid=lid,fl=fl,kn=kn,tg=tg,MD=MD,MF=MF)
