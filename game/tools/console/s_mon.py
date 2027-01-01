# 正面：大きい画面と左右の画面、筐体、取っ手、銘板、配線
from blib import *
SW,SH=.376,.300; MM=T(0,.285,1.035)@R('X',78)
def screen(name,img,st,w,h,M,ro=.16,hide=False):   # hide＝カメラからは黒く見せ、周りだけを照らす（中身はゲームの中で重ねる）
    k=N('scr_'+name); t=k.img(img,k.coord('UV'),'sRGB'); k.set(k.p,Base_Color=(.004,.005,.006,1),Roughness=ro,Specular_IOR_Level=.5); k.l(t.outputs[0],k.p.inputs['Emission Color']); sm=k.ramp(k.noise(55,5,.7),.35,.7,ro*.75,ro*1.7); k.l(sm,k.p.inputs['Roughness'])
    if hide: lp=k.n('LightPath'); k.l(k.math('MULTIPLY',k.math('SUBTRACT',1.,lp.outputs['Is Camera Ray']),st),k.p.inputs['Emission Strength'])
    else: k.p.inputs['Emission Strength'].default_value=st
    return plane('screen_'+name,w,h,k.m,M)
def monitor(name,img,st,w,h,M,G,BZ,BK,hide=False,keys=0):
    b=.021; o=screen(name,img,st,w,h,M@T(0,0,-.004),hide=hide); rim=[(0,h/2+b/2,w+2*b,b),(0,-h/2-b/2,w+2*b,b),(w/2+b/2,0,b,h+.0004),(-w/2-b/2,0,b,h+.0004)]
    for x,y,a,c in rim: rbox('bez',a,c,.017,.0028,BZ,M@T(x,y,-.007),4)
    rbox('monbody',w+2*b+.03,h+2*b+.03,.07,.006,G,M@T(0,0,-.078)); 
    from s_desk import screw
    [screw(M@T(x,y,.0100),.0026) for x in (-w/2-b*.55,w/2+b*.55) for y in (-h/2-b*.55,h/2+b*.55,0)]
    for i in range(keys): x=-w/2+(i+.5)*w/keys; rbox('fk',w/keys-.012,.0095,.0042,.0014,BK,M@T(x,-h/2-b*.52,.0094),3)
    plane('pw',.004,.004,simple('pwled',(.02,.02,.02),.4,emit=((.1,1,.35),9)),M@T(w/2+b*.5,-h/2-b*.9,.0102)); return o
def build(hide=False):
    G=paint(); DK=paint('dark',(.035,.038,.042),(.38,.62),wear=.0012); BK=simple('plastic',(.012,.0125,.014),.42,0,(1100,.00005)); BZ=simple('bezel',(.017,.018,.020),.46,0,(900,.00006)); ST=simple('steel',(.55,.55,.54),.26,1.,(220,.00002)); RB=simple('rubber',(.010,.010,.011),.72,0,(700,.0001))
    s=monitor('main','main.png',3.4,SW,SH,MM,G,BZ,BK,hide,8)
    for sd,img,st in ((-1,'left.png',2.6),(1,'right.png',2.2)): monitor('l' if sd<0 else 'r',img,st,.300,.240,T(sd*.452,.222,1.012)@R('Z',-sd*30)@R('X',79),G,BZ,BK,False,6)
    # 画面の下の棚：操作卓とのつなぎ。換気の穴と、貼った札
    rbox('shelf',1.44,.035,.115,.004,G,T(0,.205,.776)@R('X',6)); HOLE=simple('hole',(.004,.004,.004),.8)
    for c in (-.30,.30): [rbox('vent',.0035,.004,.042,.001,HOLE,T(c+(i-9)*.0078,.1865,.818)@R('X',6)) for i in range(19)]
    tp=simple('tape',(.60,.57,.44),.7,0,(600,.00008)); [rbox('tp',w,.0012,.012,.0004,tp,T(x,.1862,.868)@R('X',6)@R('Y',a)) for x,w,a in ((-.12,.06,1.2),(.03,.085,-.8),(.155,.045,.6))]
    # 取っ手
    for x in (-.245,.245): cable('grab',[(x,.262,.93),(x,.215,.935),(x,.207,.95),(x,.226,1.10),(x,.243,1.115),(x,.292,1.108)],.0062,ST)
    # 上の縁：警報の灯りの並びと、電線の管
    rbox('cap',1.5,.10,.020,.005,DK,T(0,.345,1.206)); 
    for i in range(14): c=[(1,.16,.06),(1,.5,.06),(.1,1,.35),(.9,.95,1)][(i*5)%4]; on=i in(2,5,9); rbox('al',.030,.004,.012,.0012,simple('al%d%d'%((i*5)%4,on),tuple(v*.25+.02 for v in c),.35,emit=(c,7. if on else .03)),T(-.27+i*.0415,.2935,1.210))
    for x,r,z in ((-.33,.010,1.20),(-.305,.007,1.20),(.34,.011,1.20)): cable('cb',[(x,.33,z-.3),(x-.01,.30,z-.12),(x+.015,.315,z),(x+.03,.36,z+.05),(x+.10,.60,z+.04),(x+.2,.9,z-.2)],r,RB)
    # 正面の画面の中で動く物：掃引と、球で動かす十字の線と枠
    P=MM@T(0,0,-.0036); k=N('sweep'); t=k.img('sweep.png',k.coord('UV')); k.set(k.p,Base_Color=(0,0,0,1),Specular_IOR_Level=0.,Roughness=1.,Emission_Color=(.12,1,.62,1),Emission_Strength=.32); k.l(t.outputs[0],k.p.inputs['Alpha']); sw=plane('sweep',SH*.96,SH*.96,k.m,P)
    ln=simple('curline',(0,0,0),1.,emit=((.35,1,.8),.22)); bx=simple('curbox',(0,0,0),1.,emit=((.9,1,.95),5.)); cv=plane('curv',.0008,SH,ln,P@T(0,0,.0002)); ch=plane('curh',SW,.0008,ln,P@T(0,0,.0002)); cb=plane('curb',.0001,.0001,bx,P@T(0,0,.0003))
    for sx in (-1,1):
        for sy in (-1,1):
            for w,d,x,y in ((.0060,.0016,sx*.0080,sy*.0102),(.0016,.0060,sx*.0102,sy*.0080)): q=plane('cbl',w,d,bx); q.parent=cb; q.location=(x,y,0)
    # 目標に付く赤い枠 4 つ、中央から目標へ伸びる線と弾の印、発射の帯。出る時までは画面の裏に隠す
    H_=P@T(0,0,-.03); trk=[];lin=[];mis=[]; lm=simple('linem',(0,0,0),1.,emit=((1,.16,.08),5.)); wm=simple('mism',(0,0,0),1.,emit=((1,.95,.85),9.))
    for i in range(4):
        m=simple('trk%d'%i,(0,0,0),1.,emit=((1,.10,.05),7.)); o=plane('trk%d'%i,.0001,.0001,m,H_)
        for sx in (-1,1):
            for sy in (-1,1):
                for w,d,x,y in ((.0100,.0030,sx*.0135,sy*.0170),(.0030,.0100,sx*.0170,sy*.0135)): q=plane('trl',w,d,m); q.parent=o; q.location=(x,y,0)
        l=plane('lin%d'%i,1.,.0034,lm,H_)
        for v in l.data.vertices: v.co.x+=.5
        l.scale=(.001,1,1)
        trk.append(o); lin.append(l); mis.append(plane('mis%d'%i,.0100,.0100,wm,H_))
    k=N('band'); t=k.img('band.png',k.coord('UV'),'sRGB'); k.set(k.p,Base_Color=(0,0,0,1),Specular_IOR_Level=0.,Emission_Strength=4.); k.l(t.outputs[0],k.p.inputs['Emission Color']); band=plane('band',SW*.86,SW*.86*170/1080,k.m,H_)
    return dict(screen=s,MM=MM,P=P,sweep=sw,curv=cv,curh=ch,curb=cb,trk=trk,lin=lin,mis=mis,band=band)
