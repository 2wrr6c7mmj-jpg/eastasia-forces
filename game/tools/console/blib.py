# 形と質感の道具
from paths import CIC,SRC,EA
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
TEX=CIC+'/tex/'
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); _m.clear()
def T(x,y,z): return Matrix.Translation((x,y,z))
def R(ax,d): return Matrix.Rotation(math.radians(d),4,ax)
def S(x,y=None,z=None): return Matrix.Diagonal((x,y if y is not None else x,z if z is not None else x,1))
def link(o): bpy.context.scene.collection.objects.link(o); return o
def obj(name,me,mt=None,M=None,wn=False):
    o=bpy.data.objects.new(name,me); link(o)
    if mt: me.materials.clear(); [me.materials.append(x) for x in (mt if isinstance(mt,(list,tuple)) else [mt])]
    if M is not None: o.matrix_world=M
    if wn: m=o.modifiers.new('wn','WEIGHTED_NORMAL'); m.weight=100; m.keep_sharp=False
    return o
def smooth(me,on=True): me.polygons.foreach_set('use_smooth',[on]*len(me.polygons)); me.update()
def rbox(name,w,d,h,r,mt,M=None,seg=3,taper=None,base=0):   # 角を丸めた箱。底が h=0、中心が原点。taper＝上面の縮み
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts:
        t=taper if (taper and v.co.z>0) else (1,1); v.co=Vector((v.co.x*w*t[0],v.co.y*d*t[1],(v.co.z+.5)*h+base))
    if r>0: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=r,segments=seg,profile=.5,affect='EDGES',clamp_overlap=True)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); smooth(me); return obj(name,me,mt,M,True)
def lathe(name,prof,mt,M=None,n=40,cap=True):   # (半径, 高さ) の線を回す
    bm=bmesh.new(); rings=[]
    for r,z in prof: rings.append([bm.verts.new((r*math.cos(2*math.pi*i/n),r*math.sin(2*math.pi*i/n),z)) for i in range(n)] if r>1e-6 else [bm.verts.new((0,0,z))])
    for a,b in zip(rings,rings[1:]):
        for i in range(n):
            j=(i+1)%n
            if len(a)==1 and len(b)==1: continue
            f=[a[0],b[i],b[j]] if len(a)==1 else [a[i],a[j],b[0]] if len(b)==1 else [a[i],a[j],b[j],b[i]]
            bm.faces.new(f)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); smooth(me); o=obj(name,me,mt,M); sharp(me,35); return o
def sharp(me,ang): me.set_sharp_from_angle(angle=math.radians(ang))
def plane(name,w,d,mt,M=None,uv=(0,0,1,1)):   # 中心が原点。uv は左下・右上
    me=bpy.data.meshes.new(name); me.from_pydata([(-w/2,-d/2,0),(w/2,-d/2,0),(w/2,d/2,0),(-w/2,d/2,0)],[],[(0,1,2,3)]); l=me.uv_layers.new(name='UVMap')
    for i,q in enumerate(((uv[0],uv[1]),(uv[2],uv[1]),(uv[2],uv[3]),(uv[0],uv[3]))): l.data[i].uv=q
    return obj(name,me,mt,M)
def cable(name,P,r,mt,M=None,res=8,cyc=False):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=3; c.resolution_u=res; s=c.splines.new('NURBS' if not cyc else 'POLY'); s.points.add(len(P)-1); s.order_u=4; s.use_endpoint_u=True
    for p,q in zip(s.points,P): p.co=(*q,1)
    o=bpy.data.objects.new(name,c); link(o); c.materials.append(mt); 
    if M is not None: o.matrix_world=M
    return o
def coil(name,P0,P1,turns,rad,r,mt,M=None,sag=.0):   # 巻いた線
    A,B=Vector(P0),Vector(P1); d=(B-A); z=d.normalized(); x=z.orthogonal().normalized(); y=z.cross(x); N=turns*10; P=[]
    for i in range(N+1): t=i/N; a=2*math.pi*turns*t; P.append(A+d*t+x*math.cos(a)*rad+y*math.sin(a)*rad+Vector((0,0,-sag*4*t*(1-t))))
    return cable(name,P,r,mt,M,res=2)
def copies(o,Ms):
    for M in Ms: q=o.copy(); link(q); q.matrix_world=M
    return o
# ---- 質感
_m={}
class N:   # ノードの組み立てを短く書く
    def __init__(s,name): s.m=bpy.data.materials.new(name); s.m.use_nodes=True; s.t=s.m.node_tree; s.p=s.t.nodes['Principled BSDF']; s.o=s.t.nodes['Material Output']
    def n(s,k,**a):
        q=s.t.nodes.new('ShaderNode'+k)
        for x,v in a.items(): setattr(q,x,v)
        return q
    def l(s,a,b): s.t.links.new(a,b)
    def set(s,q,**a):
        for x,v in a.items():
            i=q.inputs[x.replace('_',' ')]
            if hasattr(v,'links') or hasattr(v,'is_output'): s.l(v,i)
            else: i.default_value=v
        return q
    def coord(s,k='Object'): return s.n('TexCoord').outputs[k]
    def noise(s,sc,det=2,rough=.5,vec=None,dim=None): q=s.n('TexNoise'); s.set(q,Scale=sc,Detail=det,Roughness=rough); s.l(vec or s.coord(),q.inputs['Vector']); return q.outputs[0]
    def ramp(s,f,a,b,ca=0.,cb=1.): q=s.n('MapRange'); s.set(q,Value=f,From_Min=a,From_Max=b,To_Min=ca,To_Max=cb); q.clamp=True; return q.outputs[0]
    def math(s,op,a,b=None):
        q=s.n('Math',operation=op)
        for i,v in enumerate((a,b)):
            if v is None: continue
            if hasattr(v,'is_output'): s.l(v,q.inputs[i])
            else: q.inputs[i].default_value=v
        return q.outputs[0]
    def mix(s,f,a,b,mode='MIX'):
        q=s.n('Mix',data_type='RGBA',blend_type=mode); I=q.inputs
        for i,v in ((I[0],f),(I[6],a),(I[7],b)):
            if hasattr(v,'is_output'): s.l(v,i)
            else: i.default_value=v
        return q.outputs[2]
    def img(s,f,uv=None,cs='Non-Color'):
        q=s.n('TexImage'); q.image=bpy.data.images.load(TEX+f,check_existing=True); q.image.colorspace_settings.name=cs; q.extension='EXTEND'
        if uv: s.l(uv,q.inputs[0])
        return q
    def bump(s,h,dist,st=1.,nrm=None): q=s.n('Bump'); s.set(q,Height=h,Distance=dist,Strength=st); nrm and s.l(nrm,q.inputs['Normal']); return q.outputs[0]
def c4(c): return (*c,1)
def paint(name='paint',col=(.25,.275,.285),ro=(.34,.6),mark=None,wear=.0015,grain=.00006,dirt=.45,ink=(.78,.8,.76)):
    if name in _m: return _m[name]
    k=N(name); co=k.coord(); big=k.noise(7,4,.6,co); base=k.mix(k.ramp(big,.38,.7),c4([x*(1-dirt) for x in col]),c4(col)); h=k.noise(1500,2,.6,co)
    sc=k.noise(40,6,.72,co); r=k.ramp(k.noise(16,5,.65,co),.3,.72,*ro); nrm=k.bump(h,grain,1)
    if mark:
        t=k.img(mark,k.coord('UV')); q=k.n('SeparateColor'); k.l(t.outputs[0],q.inputs[0]); worn=k.math('MULTIPLY',q.outputs[0],k.ramp(sc,.33,.43)); base=k.mix(q.outputs[1],base,(.006,.007,.008,1)); base=k.mix(worn,base,c4(ink)); nrm=k.bump(k.math('SUBTRACT',1.,q.outputs[1]),.0011,1,nrm)
    if wear:
        bv=k.n('Bevel'); bv.samples=3; bv.inputs[0].default_value=wear; g=k.n('NewGeometry'); d=k.n('VectorMath',operation='DOT_PRODUCT'); k.l(bv.outputs[0],d.inputs[0]); k.l(g.outputs['Normal'],d.inputs[1]); e=k.ramp(k.math('ADD',k.math('SUBTRACT',1.,d.outputs['Value']),k.ramp(sc,.45,.75,-.06,.10)),.07,.11)
        base=k.mix(e,base,(.33,.335,.34,1)); k.l(k.math('MULTIPLY',e,.85),k.p.inputs['Metallic']); r=k.math('SUBTRACT',r,k.math('MULTIPLY',e,.16))
    k.set(k.p,Base_Color=base,Roughness=r,Normal=nrm); _m[name]=k.m; return k.m
def simple(name,col,ro=.5,metal=0.,bump=None,emit=None,coat=0.,spec=.5,var=.12,sheen=0.):
    if name in _m: return _m[name]
    k=N(name); k.set(k.p,Base_Color=c4(col),Metallic=metal,Coat_Weight=coat,Specular_IOR_Level=spec,Sheen_Weight=sheen); k.l(k.ramp(k.noise(30,4,.65),.3,.7,ro-var,ro+var),k.p.inputs['Roughness'])
    if bump: k.l(k.bump(k.noise(bump[0],2),bump[1]),k.p.inputs['Normal'])
    if emit: k.set(k.p,Emission_Color=c4(emit[0]),Emission_Strength=emit[1])
    _m[name]=k.m; return k.m
def lampface(name,cell,col,strength,dark=.02,f='lamps.png',nx=4,ny=4):   # 照光ボタンの面：字は黒く、地が内側から光る。中央が明るい
    if name in _m: return _m[name]
    k=N(name); uv=k.coord('UV'); mp=k.n('Mapping'); k.l(uv,mp.inputs[0]); mp.inputs['Location'].default_value=((cell%nx)/nx,1-(cell//nx+1)/ny,0); mp.inputs['Scale'].default_value=(1/nx,1/ny,1); t=k.img(f,mp.outputs[0]); d=k.n('VectorMath',operation='DISTANCE'); k.l(uv,d.inputs[0]); d.inputs[1].default_value=(.5,.5,0); fall=k.ramp(d.outputs['Value'],0,.72,1,.32)
    k.set(k.p,Base_Color=k.mix(t.outputs[0],(.004,.004,.004,1),c4([dark+x*.35 for x in col])),Roughness=.55,Emission_Color=c4(col)); st=k.math('MULTIPLY',k.math('MULTIPLY',t.outputs[0],fall),strength); k.l(st,k.p.inputs['Emission Strength']); k.m['st']=1; _m[name]=k.m; st.node.name='st0'; return k.m
def glass(name='glass',col=(.9,.95,.95),ro=.03,ior=1.49):
    if name in _m: return _m[name]
    k=N(name); k.set(k.p,Base_Color=c4(col),Roughness=ro,IOR=ior,Transmission_Weight=1.); _m[name]=k.m; return k.m
