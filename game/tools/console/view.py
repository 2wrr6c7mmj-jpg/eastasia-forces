# 好きな時刻を、好きな向きから 1 枚ずつ：python3 view.py <出す先の頭> <倍率> <点数> "時刻,l|p|目x,目y,目z,見x,見y,見z,画角" …（動きのぼけ無し）
import sys,time; from anim import *
from bpy_extras.object_utils import world_to_camera_view as wv
OUT,K,SP=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]); sc,co,D,M,HS=setup('l',K,SP); bpy.context.view_layer.update(); B=prep(D,M); sc.render.use_persistent_data=True
def corners(O):   # 正面の画面の四隅が、全コマで入っているか（0〜1 の外に出た分）
    sc.render.resolution_x,sc.render.resolution_y=RES[O]; w=0
    for f in range(0,int(END*24)+1):
        camera(co,O,f/24); bpy.context.view_layer.update()
        for x in (-1,1):
            for y in (-1,1): q=wv(sc,co,(M['P']@Vector((x*s_mon.SW/2,y*s_mon.SH/2,0)))); w=max(w,-q.x,q.x-1,-q.y,q.y-1)
    return round(w,3)
print('画面の四隅のはみ出し','横',corners('l'),'縦',corners('p'))
for i,a in enumerate(sys.argv[4:]):
    v=a.split(','); t=float(v[0]); t0=time.time(); parts(D,B,t); hand_at(HS[0],'R',B,t,0); hand_at(HS[1],'L',B,t,2.3)
    if len(v)==2: O=v[1]; r_=RES[O]; camera(co,O,t)
    else: r_=(1100,760); q=[float(x) for x in v[1:]]; look(co,tuple(q[:3]),tuple(q[3:6]),q[6],tuple(q[3:6]))
    sc.render.resolution_x,sc.render.resolution_y=int(r_[0]*K),int(r_[1]*K); sc.render.resolution_percentage=100; sc.render.filepath=f'{OUT}{i}.png'; bpy.ops.render.render(write_still=True); print('描画',i,a,round(time.time()-t0,1),'秒',flush=True)
