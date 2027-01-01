# 全コマの描き出し：python3 render.py <l|p> <出す先> <倍率> <点数> <all|コマ,コマ,…> [1＝正面の画面を黒く]。済んだコマは飛ばす
import sys,os,time; from paths import CIC,SRC,EA
from anim import *
O,OUT,K,SP,FR=sys.argv[1],sys.argv[2],float(sys.argv[3]),int(sys.argv[4]),sys.argv[5]; HIDE=len(sys.argv)>6 and sys.argv[6]=='1'
FPS=24; NF=int(round(END*FPS))+1; os.makedirs(OUT,exist_ok=True)
sc,co,D,M,HS=setup(O,K,SP,HIDE)
for h,_,_ in HS: h.modifiers['Multires'].levels=1; h.modifiers['Multires'].render_levels=2
bpy.context.view_layer.update(); B=prep(D,M)
OB=[HS[0][2],HS[1][2],co,D['lid'],D['btn'],D['ball'],D['kn'][0],*D['tg'],*[o for q in D['fl'][:4] for o in q],*[D['keys'][k] for k,_ in KSEQ],*[M[k] for k in ('sweep','curv','curh','curb','band')],*M['trk'],*M['lin'],*M['mis']]; BN=[(r.name,b) for _,r,_ in HS for b in r.pose.bones]; q0={}; REC=[]
for o in OB: o.rotation_mode='QUATERNION'
def same(n,q):   # 向きの符号を前のコマにそろえる
    q=q.copy()
    if n in q0 and q.dot(q0[n])<0: q.negate()
    q0[n]=q; return q
t0=time.time()
for f in range(-1,NF+1):   # 先に全コマを計算し、後でまとめてキーを打つ
    t=min(END,max(0,f/FPS)); parts(D,B,t); hand_at(HS[0],'R',B,t,0); hand_at(HS[1],'L',B,t,2.3); camera(co,O,t)
    REC.append((f,[(o.location.copy(),same(o.name,o.rotation_quaternion)) for o in OB],[same(n+b.name,b.rotation_quaternion) for n,b in BN],co.data.lens,co.data.dof.focus_distance))
bpy.context.preferences.edit.keyframe_new_interpolation_type='LINEAR'
for f,a,q,ln,fd in REC:
    for o,(l,w) in zip(OB,a): o.location=l; o.rotation_quaternion=w; o.keyframe_insert('location',frame=f); o.keyframe_insert('rotation_quaternion',frame=f)
    for (_,b),w in zip(BN,q): b.rotation_quaternion=w; b.keyframe_insert('rotation_quaternion',frame=f)
    co.data.lens=ln; co.data.keyframe_insert('lens',frame=f); co.data.dof.focus_distance=fd; co.data.dof.keyframe_insert('focus_distance',frame=f)
print('動きの計算',round(time.time()-t0,1),'秒',NF,'コマ',flush=True)
sc.render.use_motion_blur=True; sc.render.motion_blur_shutter=.45; sc.render.use_persistent_data=True
for i in (range(NF) if FR=='all' else [int(x) for x in FR.split(',')]):
    p=f'{OUT}/{i:03d}.png'
    if os.path.exists(p): continue
    t0=time.time(); sc.frame_set(i); lamps(B,i/FPS); sc.render.filepath=f'{OUT}/tmp_{i:03d}.png'; bpy.ops.render.render(write_still=True); os.replace(sc.render.filepath,p); print('描画',i,round(time.time()-t0,1),'秒',sc.render.resolution_x,sc.render.resolution_y,flush=True)
