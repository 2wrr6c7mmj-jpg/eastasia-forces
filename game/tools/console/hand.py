# 手：肌と爪の質感、袖、置き方
from paths import CIC,SRC,EA
from blib import *; import numpy as np, handlib
from handlib import pose,F
I=np.load(CIC+'/hand_info.npz'); AXZ=np.array([-.62,-.15,.77])
def skin():
    if 'skin' in __import__('blib')._m: return __import__('blib')._m['skin']
    k=N('skin'); at=k.n('Attribute',attribute_name='rest_position'); P=at.outputs['Vector']
    def near(c,r0,r1): d=k.n('VectorMath',operation='DISTANCE'); k.l(P,d.inputs[0]); d.inputs[1].default_value=tuple(c); return k.ramp(d.outputs['Value'],r0,r1,1,0)
    def mx(L):
        a=L[0]
        for b in L[1:]: a=k.math('MAXIMUM',a,b)
        return a
    nail=[];kn=[];tip=[]
    for n in ('thumb','index','middle','ring','pinky'):
        m,p,d,t=I[n]; u=(t-d)/np.linalg.norm(t-d); z=AXZ if n=='thumb' else np.array([0,0,1.]); z=z-u*(z@u); z/=np.linalg.norm(z); R_={'thumb':.0088,'pinky':.0058}.get(n,.0068); nail.append(near(d+(t-d)*.80+z*R_*1.05,R_*.86,R_*1.0)); kn+= [near(p+z*.008,.004,.013)]+([near(m+z*.010,.005,.018),near(d+z*.006,.003,.010)] if n!='thumb' else []); tip.append(near(t,.004,.017))
    nail=mx(nail); kn=mx(kn); tip=mx(tip); big=k.noise(38,4,.6,P); fine=k.noise(420,3,.6,P)
    b=k.mix(k.ramp(big,.35,.7),(.36,.205,.145,1),(.47,.29,.215,1)); b=k.mix(k.math('MULTIPLY',k.ramp(fine,.45,.7),.22),b,(.27,.13,.09,1)); b=k.mix(k.math('MULTIPLY',kn,.42),b,(.44,.17,.12,1)); b=k.mix(k.math('MULTIPLY',tip,.35),b,(.50,.21,.16,1)); b=k.mix(k.math('MULTIPLY',nail,.75),b,(.58,.36,.30,1))
    v=k.n('TexVoronoi',feature='DISTANCE_TO_EDGE'); k.set(v,Scale=850.); k.l(P,v.inputs['Vector']); cell=k.ramp(v.outputs[0],0,.16); w=k.n('TexWave',wave_type='BANDS',bands_direction='Y'); k.set(w,Scale=130.,Distortion=5.,Detail=3.,Detail_Scale=1.5); k.l(P,w.inputs['Vector'])
    nb=k.math('SUBTRACT',1.,nail); n1=k.bump(k.math('MULTIPLY',cell,nb),.00011,.8); n2=k.bump(k.math('MULTIPLY',k.math('MULTIPLY',w.outputs[1],kn),nb),.00055,.8,n1); n3=k.bump(k.math('MULTIPLY',k.noise(95,3,.6,P),nb),.0007,.7,n2)
    ro=k.mix(nail,(.50,.50,.50,1),(.26,.26,.26,1)); k.set(k.p,Base_Color=b,Roughness=ro,Normal=n3,Subsurface_Weight=.28,Subsurface_Scale=.005,Specular_IOR_Level=.42); k.p.inputs['Subsurface Radius'].default_value=(1,.34,.18); __import__('blib')._m['skin']=k.m; return k.m
def suit():
    if 'suitc' in __import__('blib')._m: return __import__('blib')._m['suitc']
    k=N('suitc'); uv=k.coord('UV'); w=k.n('TexWave',wave_type='BANDS',bands_direction='DIAGONAL'); k.set(w,Scale=420.,Distortion=.6); k.l(uv,w.inputs['Vector']); co=k.coord(); b=k.mix(k.ramp(k.noise(26,5,.65,co),.35,.7),(.011,.015,.034,1),(.024,.031,.062,1)); k.set(k.p,Base_Color=b,Roughness=.82,Normal=k.bump(w.outputs[1],.00028,.7,k.bump(k.noise(240,3,.6,co),.0005,.5)),Sheen_Weight=.35,Sheen_Roughness=.5); k.p.inputs['Sheen Tint'].default_value=(.35,.45,.8,1); __import__('blib')._m['suitc']=k.m; return k.m
def add(name='R'):   # 左手（L）は右手の鏡像。動かすのは親の ctl
    h,r=handlib.load(name=name); bpy.context.view_layer.update(); h.parent=r; h.matrix_parent_inverse=r.matrix_world.inverted(); h.add_rest_position_attribute=True; h.data.materials.clear(); h.data.materials.append(skin()); m=h.modifiers['Multires']; m.levels=2; m.render_levels=3; smooth(h.data)
    with bpy.data.libraries.load(CIC+'/sleeve.blend',link=False) as (a,b): b.objects=['sleeve_done','cuff_done']
    for o in b.objects: link(o); o.data.materials.clear(); o.data.materials.append(suit()); o.parent=r
    bt=simple('button',(.02,.022,.03),.35); q=lathe('cbtn',[(0,.0022),(.004,.0022),(.0056,.0030),(.0062,.0018),(.006,0)],bt,None,20); q.parent=r; q.matrix_local=T(-.030,-.026,.0245)@R('Y',-38); r.hide_render=True; r['name']=name; e=bpy.data.objects.new('ctl_'+name,None); link(e); r.parent=e; r.matrix_parent_inverse=Matrix.Identity(4); r.scale=(-1 if name=='L' else 1,1,1); return h,r,e
PAD=Vector((0,-.003,-.0068))   # 指の腹：先の骨の端から
def tip(r,bone='index3',pad=PAD):
    bpy.context.view_layer.update(); b=r.pose.bones[bone]; return b.matrix@(Vector((0,b.length,0))+pad)
def frame(fwd,up): y=Vector(fwd).normalized(); x=y.cross(Vector(up)).normalized(); z=x.cross(y); return Matrix((x,y,z)).transposed().to_4x4()
def place(r,target,fwd,up,bone='index3',pad=PAD): M=frame(fwd,up); t=tip(r,bone,pad); r.matrix_world=Matrix.Translation(Vector(target)-M.to_3x3()@t)@M; return r.matrix_world
