import bpy
from mathutils import Vector
s=bpy.context.scene
s.render.resolution_x=1400;s.render.resolution_y=830
s.cycles.samples=22;s.cycles.use_denoising=True
s.world.use_nodes=True
s.world.node_tree.nodes['Background'].inputs[0].default_value=(.013,.032,.082,1)
s.world.node_tree.nodes['Background'].inputs[1].default_value=.85
s.camera.data.ortho_scale=15.8
s.camera.location=(-.15,-29,5.2)
s.camera.rotation_euler=(Vector((-.15,0,4.25))-s.camera.location).to_track_quat('-Z','Y').to_euler()
for i,name in enumerate(['Ember','Volt','Frost','Mint','Vesper','Nova']):
 arm=bpy.data.objects[name+'_Rig'];s.frame_set([48,17,74,46,76,102][i])
 matrices={b.name:b.matrix_basis.copy() for b in arm.pose.bones}
 arm.animation_data_clear()
 for b in arm.pose.bones:b.matrix_basis=matrices[b.name]
 arm.location=((i%3-1)*4.86,0,4.35 if i<3 else .11)
 arm.rotation_euler.z=[.25,-.42,-.35,.34,-.26,.17][i]
s.render.filepath=bpy.path.abspath('//team-action.png')
bpy.ops.render.render(write_still=True)


