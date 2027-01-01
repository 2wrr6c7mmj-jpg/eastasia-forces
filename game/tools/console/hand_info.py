from paths import CIC,SRC,EA
import bpy, numpy as np
B=SRC+'/hbm/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend'
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(B, link=False) as (a,b): b.objects=['GEO-body_male_realistic']
o=b.objects[0]; bpy.context.scene.collection.objects.link(o); me=o.data
V=np.array([v.co[:] for v in me.vertices]); fs=np.array([d.value for d in me.attributes['.sculpt_face_set'].data]); F=[list(p.vertices) for p in me.polygons]; C=np.array([V[f].mean(0) for f in F])
# 右手（-X 側）の低い所
sel=[i for i in range(len(F)) if C[i][0]<-.28 and C[i][2]<1.12]
from collections import defaultdict
S=defaultdict(list)
for i in sel: S[fs[i]].append(i)
for k,v in sorted(S.items(), key=lambda q:-np.mean(C[q[1]][:,2])):
    c=C[v]; print('set',k,'面',len(v),'中心',c.mean(0).round(3),'z',c[:,2].min().round(3),c[:,2].max().round(3))
# 区分どうしの境の環の中心
E=defaultdict(set)
for i in sel:
    f=F[i]
    for a,b2 in zip(f,f[1:]+f[:1]): E[tuple(sorted((a,b2)))].add(fs[i])
R=defaultdict(set)
for e,s in E.items():
    if len(s)==2: R[tuple(sorted(s))]|=set(e)
for k,v in R.items(): p=V[list(v)]; print('境',k,'点',len(v),p.mean(0).round(4),'径',np.linalg.norm(p-p.mean(0),axis=1).mean().round(4))
