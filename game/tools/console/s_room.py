# 部屋：青い蛍光灯の並ぶ低い天井、配管、前の列の席と人、奥の大画面、赤い時計。ぼけて見える所なので形は粗くてよい
from paths import CIC,SRC,EA
from blib import *; from s_mon import screen
B=SRC+'/hbm/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend'
def em(name,c,s):
    if name in blib_m: return blib_m[name]
    k=N(name); k.set(k.p,Base_Color=(.02,.02,.02,1),Emission_Color=c4(c),Emission_Strength=s); blib_m[name]=k.m; return k.m
import blib; blib_m=blib._m
def build(people=True):
    DK=paint('dark',(.035,.038,.042),(.38,.62),wear=.0012); G=paint(); BL=simple('black',(.012,.013,.015),.6); W=simple('wall',(.10,.11,.12),.6,0,(200,.0004)); random.seed(7)
    plane('floor',9,11,simple('floorm',(.05,.055,.06),.35),T(0,3.4,0)); plane('ceil',9,11,BL,T(0,3.4,2.42)@R('X',180)); plane('back',9,2.6,W,T(0,8.4,1.2)@R('X',90)); [plane('sidew',11,2.6,W,T(s*3.6,3.4,1.2)@R('Z',-s*90)@R('X',90)) for s in (-1,1)]; plane('behind',9,2.6,BL,T(0,-2.,1.2)@R('X',-90))
    F=em('tube',(.045,.13,1.),30.); FB=em('tube2',(.10,.22,1.),9.)
    for y in (-.75,.95,2.3,3.65,5.0,6.4):
        for x in (-2.1,-.72,.72,2.1): rbox('fix',.80,.15,.07,.01,BL,T(x,y,2.13)); plane('tb',.74,.10,F if random.random()<.8 else FB,T(x,y,2.128)@R('X',180))
    for x,r in ((-1.45,.055),(-1.3,.03),(-.05,.075),(.14,.035),(1.38,.05),(1.5,.03),(2.7,.09)): cable('pipe',[(x,-1.9,2.3),(x,3,2.3),(x,8.3,2.3)],r,DK if r>.05 else G)
    for y,r in ((.35,.045),(1.6,.03),(1.7,.06),(3.0,.04),(4.35,.06),(5.7,.04)): cable('pipeb',[(-3.5,y,2.22),(0,y,2.22),(3.5,y,2.22)],r,DK)
    for x in (-1.0,1.05): rbox('tray',.30,10,.05,.004,DK,T(x,3.2,2.20)); [cable('tc',[(x+random.uniform(-.1,.1),y,2.20) for y in (-1.5,0,1.5,3,5,8)],.014,BL) for _ in range(5)]
    for x in (-2.5,2.5): rbox('pill',.16,.16,2.4,.01,G,T(x,1.9,0)); rbox('pill',.16,.16,2.4,.01,G,T(x,4.9,0))
    # 奥の大画面と時計
    for x,im,s in ((-1.02,'lsd1.png',5.),(1.02,'lsd2.png',4.)): rbox('lsdf',1.92,.08,1.26,.02,BL,T(x,8.34,.98)); screen('lsd%d'%(x>0),im,s,1.80,1.13,T(x,8.28,1.62)@R('X',90))
    rbox('clk',.60,.08,.20,.01,BL,T(.02,2.9,1.90)); screen('clock','clock.png',10.,.54,.144,T(.02,2.855,2.00)@R('X',90))
    # 前の 2 列：画面はこちら向き、手前に座る人の後ろ姿
    def row(y,z,X,img):
        for i,x in enumerate(X):
            rbox('fc',1.15,.55,1.02+z,.02,G,T(x,y+.55,0)); 
            for dx,w in ((-.27,.42),(.27,.42)): rbox('fm',w+.05,.05,.36,.012,BL,T(x+dx,y+.62,1.04+z)@R('X',-8)); screen('f%d%d%d'%(y*10,i,dx>0),img[(i+(dx>0))%len(img)],random.uniform(2.4,4.2),w,.31,T(x+dx,y+.590,1.215+z)@R('X',82))
    row(2.0,.10,(-1.75,-.45,1.25),('left.png','right.png','lsd1.png')); row(4.1,.22,(-1.9,-.6,.7,2.0),('lsd1.png','left.png','right.png'))
    if people:
        with bpy.data.libraries.load(B,link=False) as (a,b): b.objects=['GEO-body_male_realistic']
        o=b.objects[0]; link(o); o.location=(0,0,0); md=o.modifiers[0]; md.levels=1; md.render_levels=1
        k=N('suit'); g=k.n('TexCoord'); sp=k.n('SeparateXYZ'); k.l(g.outputs['Object'],sp.inputs[0]); z=sp.outputs['Z']; k.set(k.p,Base_Color=k.mix(k.ramp(z,1.440,1.452),(.010,.014,.034,1),(.20,.11,.075,1)),Roughness=.7); k.l(k.bump(k.noise(14,4),.02),k.p.inputs['Normal']); o.data.materials.clear(); o.data.materials.append(k.m)
        cap=simple('cap',(.012,.016,.035),.8); ear=simple('ear',(.03,.03,.03),.4)
        def man(x,y,dz,rz,s=1.):
            M=T(x,y,dz)@R('Z',rz)@S(s); q=o.copy(); link(q); q.matrix_world=M
            lathe('capd',[(0,.112),(.05,.104),(.085,.072),(.100,.025),(.102,-.01)],cap,M@T(0,.012,1.598),24); rbox('bill',.13,.10,.008,.003,cap,M@T(0,-.115,1.592)@R('X',12))
            cable('hb',[(-.092,.01,1.56),(-.100,.01,1.66),(0,.01,1.735),(.100,.01,1.66),(.092,.01,1.56)],.008,ear,M); [lathe('ec',[(0,.03),(.036,.028),(.040,.0)],ear,M@T(sx*.072,.01,1.555)@R('Y',sx*90),20) for sx in (-1,1)]
        for x,y,dz,rz in ((-1.50,1.62,-.37,172),(-.20,1.66,-.36,186),(1.30,1.60,-.35,178),(-1.6,3.7,-.28,175),(.72,3.72,-.25,190),(1.95,3.7,-.26,178)): man(x,y,dz,rz)
        man(-.86,2.95,.0,200); o.hide_render=True
