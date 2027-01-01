# 場面の組み立てと描き方の設定（shot.py・anim.py が使う）
import sys; from paths import CIC,SRC,EA
from blib import *; import s_desk,s_mon,s_room,hand
from handlib import pose
RES=dict(p=(720,1376),l=(1376,656))
def setup(O,K=1.,SP=48,hide=False,people=True):
    reset(); sc=bpy.context.scene; D=s_desk.build(); M=s_mon.build(hide); s_room.build(people); H=[hand.add('R'),hand.add('L')]
    sc.render.engine='CYCLES'; c=sc.cycles; c.samples=SP; c.use_adaptive_sampling=True; c.adaptive_threshold=.03; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.max_bounces=6; c.diffuse_bounces=2; c.glossy_bounces=3; c.transmission_bounces=6; c.transparent_max_bounces=12; c.sample_clamp_indirect=3; c.caustics_reflective=False; c.caustics_refractive=False; c.use_light_tree=True
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(0,0,0,1)
    # 正面の画面から手元へ落ちる光と、頭の上の弱い灯り
    def area(loc,tgt,sx,sy,e,col):
        l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.energy=e; l.color=col; o=bpy.data.objects.new('a',l); o.location=loc; o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); link(o); o.visible_camera=False; o.visible_glossy=False; return o
    area((0,.262,1.03),(.06,-.2,.80),.36,.28,.62,(.72,1,.96)); area((-.42,.20,1.0),(0,-.15,.8),.28,.22,.30,(1,.62,.25)); area((.55,-.35,1.95),(.1,-.05,.8),.25,.25,.9,(.55,.70,1))
    l=bpy.data.lights.new('desklamp','SPOT'); l.energy=5.5; l.color=(1,.70,.40); l.spot_size=math.radians(58); l.spot_blend=.9; l.shadow_soft_size=.018; o=bpy.data.objects.new('desklamp',l); o.location=(.50,.13,1.30); o.rotation_euler=(Vector((.08,-.10,.78))-Vector(o.location)).to_track_quat('-Z','Y').to_euler(); link(o); o.visible_camera=False   # 暖色の手元灯
    l=bpy.data.lights.new('firelight','POINT'); l.energy=0; l.color=(1,.05,.02); l.shadow_soft_size=.010; o=bpy.data.objects.new('firelight',l); o.location=D['MF']@Vector((.0495,.070,.050)); link(o); o.visible_camera=False; o.visible_glossy=False   # 押した後に指先を照らす赤
    l=bpy.data.lights.new('alarm','AREA'); l.shape='RECTANGLE'; l.size=.9; l.size_y=.05; l.energy=0; l.color=(1,.045,.010); o=bpy.data.objects.new('alarm',l); o.location=(0,.20,1.34); o.rotation_euler=(Vector((.05,-.12,.78))-Vector(o.location)).to_track_quat('-Z','Y').to_euler(); link(o); o.visible_camera=False   # 発射の瞬間に点く、室内の赤い灯り
    cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); link(co); sc.camera=co; cam.sensor_fit='VERTICAL'; cam.clip_start=.02; cam.dof.use_dof=True; cam.dof.aperture_fstop=2.8; cam.dof.aperture_blades=7
    sc.render.resolution_x=round(RES[O][0]*K); sc.render.resolution_y=round(RES[O][1]*K); sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=.75; sc.render.image_settings.file_format='PNG'
    return sc,co,D,M,H
def look(co,p,t,fov,f,roll=0):
    co.location=p; q=(Vector(t)-Vector(p)).to_track_quat('-Z','Y')@__import__('mathutils').Quaternion((0,0,1),math.radians(roll)); co.rotation_mode='QUATERNION'; co.rotation_quaternion=q; co.data.angle=math.radians(fov); co.data.dof.focus_distance=(Vector(f)-Vector(p)).length
