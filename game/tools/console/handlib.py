# 手の読み込みと、指の曲げ（度）。flex は手のひら側へ、abd は小指側へが正
from paths import CIC,SRC,EA
import bpy, math, numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion
def load(path=CIC+'/hand_R.blend', name='R'):
    with bpy.data.libraries.load(path, link=False) as (a,b): b.objects=['hand','rig']
    h,r=b.objects
    for o in (h,r): bpy.context.scene.collection.objects.link(o)
    h.name='hand_'+name; r.name='rig_'+name; return h,r
F=('index','middle','ring','pinky')
REST=dict(index=(8,-3,18,10),middle=(12,0,22,12),ring=(16,2,26,14),pinky=(20,8,28,16),thumb=(0,0,0,8,12),wrist=(0,0,0))
def rx(d): return Quaternion((1,0,0),math.radians(d))
def rz(d): return Quaternion((0,0,1),math.radians(d))
def ry(d): return Quaternion((0,1,0),math.radians(d))
def pose(r,P,f=None):
    b=r.pose.bones; P={**REST,**P}
    for n in F:
        a,ab,c,d=P[n]; qs=(rz(-ab)@rx(-a),rx(-c),rx(-d))
        for i,q in enumerate(qs): p=b[n+str(i+1)]; p.rotation_mode='QUATERNION'; p.rotation_quaternion=q; f is not None and p.keyframe_insert('rotation_quaternion',frame=f)
    fl,ab,tw,c,d=P['thumb']; qs=(ry(tw)@rz(-ab)@rx(-fl),rx(-c),rx(-d))
    for i,q in enumerate(qs): p=b['thumb'+str(i+1)]; p.rotation_mode='QUATERNION'; p.rotation_quaternion=q; f is not None and p.keyframe_insert('rotation_quaternion',frame=f)
    fl,dv,tw=P['wrist']; p=b['hand']; p.rotation_mode='QUATERNION'; p.rotation_quaternion=ry(tw)@rz(-dv)@rx(-fl); f is not None and p.keyframe_insert('rotation_quaternion',frame=f)
