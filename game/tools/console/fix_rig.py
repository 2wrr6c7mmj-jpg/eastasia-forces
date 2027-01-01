from paths import CIC,SRC,EA
import bpy
from mathutils import Matrix
bpy.ops.wm.open_mainfile(filepath=CIC+'/hand_R.blend')
o=bpy.data.objects['hand']; r=bpy.data.objects['rig']
o.parent=None; o.matrix_parent_inverse=Matrix.Identity(4); o.matrix_world=Matrix.Identity(4); o.scale=(1,1,1); r.matrix_world=Matrix.Identity(4)
bpy.context.view_layer.objects.active=o; o.select_set(True)
for m in o.modifiers: m.show_viewport=True
bpy.ops.object.modifier_move_to_index(modifier='Armature',index=0); o.modifiers['Armature'].use_deform_preserve_volume=True
m=o.modifiers['Multires']; m.levels=2; m.render_levels=3; m.sculpt_levels=0; print([(x.name,x.type) for x in o.modifiers], m.total_levels)
bpy.ops.wm.save_as_mainfile(filepath=CIC+'/hand_R.blend')
