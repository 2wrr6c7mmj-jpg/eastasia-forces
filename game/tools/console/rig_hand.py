# 全身の元形から右手と前腕を切り出し、手首を原点・指先を +Y・甲を +Z にそろえ、骨を入れて hand_R.blend に保存する
from paths import CIC,SRC,EA
import bpy, bmesh, numpy as np
from mathutils import Vector, Matrix
B=SRC+'/hbm/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend'
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(B, link=False) as (a,b): b.objects=['GEO-body_male_realistic']
o=b.objects[0]; sc=bpy.context.scene; sc.collection.objects.link(o); o.location=(0,0,0); o.name='hand'; me=o.data
keep={10,11}|set(range(84,104))
bm=bmesh.new(); bm.from_mesh(me); L=bm.faces.layers.int.get('.sculpt_face_set')
print('faces',len(bm.faces),'multires layer',len(bm.loops.layers.float_vector) if hasattr(bm.loops.layers,'float_vector') else '-')
# 右手側だけ
dead=[f for f in bm.faces if not (f[L] in keep and f.calc_center_median().x<-.28 and f.calc_center_median().z<1.12)]
bmesh.ops.delete(bm,geom=dead,context='FACES'); bm.verts.ensure_lookup_table()
fs=np.array([f[L] for f in bm.faces]); bm.to_mesh(me); bm.free(); me.update()
V=np.array([v.co[:] for v in me.vertices]); F=[list(p.vertices) for p in me.polygons]; print('切り出し',len(V),len(F))
def ring(s,t):
    from collections import defaultdict
    E=defaultdict(set)
    for f,k in zip(F,fs):
        for a,b in zip(f,f[1:]+f[:1]): E[tuple(sorted((a,b)))].add(int(k))
    q=set()
    for e,k in E.items():
        if k=={s,t}: q|=set(e)
    return V[list(q)].mean(0)
W=ring(10,11); root={n:ring(10,s) for n,s in (('index',88),('middle',92),('ring',96),('pinky',100))}
Y=root['middle']-W; Y/=np.linalg.norm(Y); ax=root['pinky']-root['index']; X=ax-Y*(ax@Y); X/=np.linalg.norm(X); Z=np.cross(X,Y)
M=np.eye(4); M[:3,:3]=np.array([X,Y,Z]); M[:3,3]=-M[:3,:3]@W
me.transform(Matrix(M.tolist())); V=V@M[:3,:3].T+M[:3,3]
W=np.zeros(3); J={}
for n,s in (('index',88),('middle',92),('ring',96),('pinky',100)):
    r=ring(10,s); p=ring(s,s+1); d=ring(s+1,s+2); t=V[list({i for f,k in zip(F,fs) if k==s+3 for i in f})].mean(0)
    u=(p-r)/np.linalg.norm(p-r); back=.021 if n!='pinky' else .018
    m=r-u*back*.75; m=m+(W-r)/np.linalg.norm(W-r)*back*.25; J[n]=[m,p,d,t]
t1,t2,t3=ring(84,85),ring(85,86),V[list({i for f,k in zip(F,fs) if k==87 for i in f})].mean(0); cmc=np.array([t1[0]*.42,t1[1]*.28+.004,t1[2]*.55]); J['thumb']=[cmc,t1,t2,t3]
fa=V[[i for i in range(len(V)) if V[i][1]<V[:,1].min()+.03]].mean(0); print('前腕の端',fa.round(3)); [print(k,[q.round(4).tolist() for q in v]) for k,v in J.items()]
ad=bpy.data.armatures.new('rig'); ar=bpy.data.objects.new('rig',ad); sc.collection.objects.link(ar); bpy.context.view_layer.objects.active=ar; bpy.ops.object.mode_set(mode='EDIT')
def bone(n,a,b,par=None,zax=(0,0,1),con=False):
    e=ad.edit_bones.new(n); e.head=Vector(a); e.tail=Vector(b); e.align_roll(Vector(zax)); e.parent=ad.edit_bones[par] if par else None; e.use_connect=con; return e
bone('fore',fa,W); bone('hand',W,J['middle'][0],'fore')
for n in ('index','middle','ring','pinky'):
    j=J[n]; z=np.cross([1,0,0],j[1]-j[0]); z=(0,0,1)
    bone(n+'1',j[0],j[1],'hand',z); bone(n+'2',j[1],j[2],n+'1',z,True); bone(n+'3',j[2],j[3],n+'2',z,True)
j=J['thumb']; d=j[3]-j[0]; d/=np.linalg.norm(d)
# 親指は、爪の向き（甲側より少し外）を +Z にする
zt=np.array([-.62,-.15,.77]); bone('thumb1',j[0],j[1],'hand',zt); bone('thumb2',j[1],j[2],'thumb1',zt,True); bone('thumb3',j[2],j[3],'thumb2',zt,True)
bpy.ops.object.mode_set(mode='OBJECT')
# 重み：Blender の自動（熱の伝わり）を、10 倍の大きさで計算してから戻す
mr=o.modifiers[0]; mr.show_viewport=False; 
for q in (o,ar): q.scale=(10,10,10)
bpy.context.view_layer.update(); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); ar.select_set(True); bpy.context.view_layer.objects.active=ar
bpy.ops.object.parent_set(type='ARMATURE_AUTO'); 
for q in (ar,o): q.scale=(1,1,1)
bpy.context.view_layer.update(); print('mods',[(m.name,m.type) for m in o.modifiers],'groups',[g.name for g in o.vertex_groups], 'parent',o.parent, o.matrix_world)
w=np.zeros((len(V),len(o.vertex_groups)))
for v in me.vertices:
    for g in v.groups: w[v.index,g.group]=g.weight
print('重みの無い点',int((w.sum(1)<.01).sum()),'和',w.sum(1).min().round(3),w.sum(1).max().round(3))
np.savez('hand_info.npz',V=V,fs=fs,**{k:np.array(v) for k,v in J.items()})
bpy.ops.wm.save_as_mainfile(filepath=CIC+'/hand_R.blend')
