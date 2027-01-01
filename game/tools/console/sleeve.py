# 作業服の袖：長めの布を前腕に縮めて着せ、布の計算でしわを作る。手首が原点、ひじが -Y の向き。sleeve.blend に保存
import sys; from paths import CIC,SRC,EA
from blib import *; import numpy as np
reset(); sc=bpy.context.scene
with bpy.data.libraries.load(CIC+'/hand_R.blend',link=False) as (a,b): b.objects=['hand']
h=b.objects[0]; link(h); [h.modifiers.remove(m) for m in h.modifiers if m.type=='ARMATURE']; h.modifiers[0].levels=1
V=np.array([v.co[:] for v in h.data.vertices]); 
def sec(y):   # 前腕の断面の中心と半径
    y=max(y,-.215); P=V[np.abs(V[:,1]-y)<.016]; c=(P.min(0)+P.max(0))/2; return c[0],c[2],(P[:,0].max()-P[:,0].min())/2,(P[:,2].max()-P[:,2].min())/2
S0=10.   # 布の計算は 10 倍の大きさで
# 当たる相手：前腕のなめらかな筒
NU,NV=64,110; y0,y1=-.012,-.46
def tube(nu,nv,ya,yb,pad,amp=0,stretch=1):
    v=[];f=[]
    for j in range(nv+1):
        t=j/nv; y=ya+(yb-ya)*t; cx,cz,rx_,rz_=sec(y); e=max(0,-y-.215); rx_+=e*.10; rz_+=e*.10; p=pad(t)
        for i in range(nu): a=2*math.pi*i/nu; v.append(((cx+(rx_+p)*math.cos(a))*S0,y*S0*stretch,(cz+(rz_+p)*math.sin(a))*S0))
    for j in range(nv):
        for i in range(nu): k=(i+1)%nu; f.append((j*nu+i,j*nu+k,(j+1)*nu+k,(j+1)*nu+i))
    return v,f
v,f=tube(48,60,.02,-.50,lambda t:.0015); me=bpy.data.meshes.new('arm'); me.from_pydata(v,[],f); arm=obj('arm',me); arm.modifiers.new('c','COLLISION'); arm.collision.thickness_outer=.03; arm.collision.cloth_friction=18
pad=lambda t:.0075+.012*min(1,t*3.2)+.002*math.sin(t*9); v,f=tube(NU,NV,y0,y1,pad); me=bpy.data.meshes.new('sleeve'); me.from_pydata(v,[],f); o=obj('sleeve',me); random.seed(3)
for q in me.vertices: q.co+=Vector([random.gauss(0,.010) for _ in range(3)])
o.shape_key_add(name='Basis'); k=o.shape_key_add(name='rest')
for q in k.data: q.co.y*=1.30; q.co.x*=1.03; q.co.z*=1.03
g=o.vertex_groups.new(name='pin'); g.add([i for i in range(NU)]+[i for i in range(NU,NU*3)]+[(NV-1)*NU+i for i in range(NU*2)],1.,'REPLACE')
m=o.modifiers.new('cloth','CLOTH'); s=m.settings; s.quality=8; s.mass=.25; s.tension_stiffness=s.compression_stiffness=25; s.shear_stiffness=12; s.bending_stiffness=.9; s.air_damping=3; s.vertex_group_mass='pin'; s.rest_shape_key=k; m.collision_settings.use_collision=True; m.collision_settings.distance_min=.02; m.collision_settings.use_self_collision=True; m.collision_settings.self_distance_min=.02; s.effector_weights.gravity=.8
sc.frame_start=1; sc.frame_end=45; m.point_cache.frame_end=45; t0=__import__('time').time()
for fr in range(1,46): sc.frame_set(fr)
dg=bpy.context.evaluated_depsgraph_get(); e=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); print('布',round(__import__('time').time()-t0,1),'秒',len(e.vertices))
for q in e.vertices: q.co/=S0
r=bpy.data.objects.new('sleeve_done',e); link(r); uv=e.uv_layers.new(name='UVMap')
for p in e.polygons:
    for li,vi in zip(p.loop_indices,p.vertices): i,j=vi%NU,vi//NU; uv.data[li].uv=((i if not (i==0 and max(x%NU for x in p.vertices)==NU-1) else NU)/NU*.30,j/NV*.45)
# 袖口：折り返して縫った帯と、ボタン
cv,cf=tube(NU,8,.004,-.050,lambda t:.0098+.0010*math.sin(t*3.1)); cv=[tuple(x/S0 for x in q) for q in cv]; cm=bpy.data.meshes.new('cuff'); cm.from_pydata(cv,[],cf); c=obj('cuff_done',cm)
for q in (r,c): smooth(q.data); w=q.modifiers.new('s','SOLIDIFY'); w.thickness=.0016 if q is r else .0030; w.offset=1; u=q.modifiers.new('u','SUBSURF'); u.levels=1; u.render_levels=2
bpy.data.libraries.write(CIC+'/sleeve.blend',{r,c}); print('済み')
