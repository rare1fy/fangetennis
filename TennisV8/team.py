import bpy, os, math, json, struct
from mathutils import Vector,Matrix,Quaternion
from pathlib import Path
base=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.fps=30
sc.frame_end=180
sc.render.resolution_x=1900
sc.render.resolution_y=480
sc.render.resolution_percentage=100
sc.view_settings.view_transform='Standard'
sc.world=bpy.data.worlds.new('Coast')
sc.world.color=(.024,.047,.091)
sc.render.engine='CYCLES'
sc.cycles.samples=10
sc.cycles.use_denoising=True
sc.cycles.max_bounces=2
sc.render.image_settings.file_format='PNG'
sc.render.filepath=str(base/'blender-lineup.png')
sc.timeline_markers.new('A Pose',frame=1)
conv=Matrix.Rotation(math.pi/2,4,'X')
colors={}
def material(c):
    key=tuple(c)
    if key not in colors:
        m=bpy.data.materials.new('Court %02d'%len(colors))
        m.diffuse_color=c
        m.use_nodes=True
        bs=m.node_tree.nodes.get('Principled BSDF')
        bs.inputs['Base Color'].default_value=c
        bs.inputs['Roughness'].default_value=.57
        colors[key]=m
    return colors[key]
def add(name,data,col):
    ob=bpy.data.objects.new(name,data)
    col.objects.link(ob)
    return ob
def decode(path):
    raw=path.read_bytes()
    n=struct.unpack_from('<I',raw,12)[0]
    j=json.loads(raw[20:n+20])
    data=memoryview(raw)[n+28:]
    def read(idx):
        a=j['accessors'][idx]
        b=j['bufferViews'][a['bufferView']]
        start=b.get('byteOffset',0)+a.get('byteOffset',0)
        fmt='<'+{'SCALAR':'','VEC3':'3','VEC4':'4'}[a['type']]+{5123:'H',5126:'f',5125:'I',5121:'B'}[a['componentType']]
        return [struct.unpack_from(fmt,data,start+k*b.get('byteStride',struct.calcsize(fmt))) for k in range(a['count'])]
    return j,read
def build(i,name,title):
    gl,read=decode(base/'models'/(name+'.glb'))
    nodes=gl['nodes']
    col=bpy.data.collections.new('%02d  %s  /  %s'%(i+1,title,name))
    sc.collection.children.link(col)
    parents={ch:k for k,n in enumerate(nodes) for ch in n.get('children',[])}
    root=gl['scenes'][0]['nodes'][0]
    joints=[k for k,n in enumerate(nodes) if 'mesh' not in n]
    def depth(k):
        return 0 if k==root else depth(parents[k])+1
    joints.sort(key=depth)
    def label(k):
        return 'Root' if k==root else nodes[k]['name']
    def matrices(channels):
        out={}
        def calc(k):
            if k in out:return out[k]
            n=nodes[k];x,y,z,w=channels.get((k,'rotation'),n.get('rotation',[0,0,0,1]))
            m=Matrix.LocRotScale(Vector(channels.get((k,'translation'),n.get('translation',[0,0,0]))),Quaternion((w,x,y,z)),Vector(n.get('scale',[1,1,1])))
            out[k]=(conv if k==root else calc(parents[k]))@m
            return out[k]
        for k in joints:calc(k)
        return out,calc
    mat,calc=matrices({})
    offset=(i-2.5)*3.87
    arm=add(name+'_Rig',bpy.data.armatures.new(name+'_Skeleton'),col)
    arm.location.x=offset
    arm.data.display_type='STICK'
    arm.show_in_front=False
    bpy.context.view_layer.objects.active=arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bones={}
    for k in joints:
        b=arm.data.edit_bones.new(label(k))
        b.head=mat[k].translation
        key=label(k)
        nextKey=next((v for v in nodes[k].get('children',[]) if v in joints and label(v).startswith(('Elbow','Knee','Shoe'))),None)
        if nextKey!=None:b.tail=mat[nextKey].translation
        elif key.startswith('Elbow'):b.tail=mat[k]@Vector((0,-.50,0))
        elif key.startswith('Shoe'):b.tail=mat[k]@Vector((0,0,.29))
        elif key=='Racket':b.tail=mat[k]@Vector((0,-1.0,0))
        else:b.tail=b.head+Vector((0,0,.63 if key=='Spine' else .34))
        if k!=root:b.parent=bones[parents[k]]
        bones[k]=b
    bpy.ops.object.mode_set(mode='OBJECT')
    arm.select_set(False)
    verts=[];faces=[];mats=[];groups={};normals=[]
    for k,n in enumerate(nodes):
        if 'mesh' not in n:continue
        transform=calc(k)
        normal=transform.to_3x3().inverted().transposed()
        for part in gl['meshes'][n['mesh']]['primitives']:
            pts=read(part['attributes']['POSITION'])
            start=len(verts)
            verts.extend(transform@Vector(v) for v in pts)
            normals.extend((normal@Vector(v)).normalized() for v in read(part['attributes']['NORMAL']))
            groups.setdefault(label(parents[k]),[]).extend(range(start,len(verts)))
            idx=[a[0]+start for a in read(part['indices'])] if 'indices' in part else list(range(start,len(verts)))
            for l in range(0,len(idx),3):
                tri=idx[l:l+3]
                if (verts[tri[1]]-verts[tri[0]]).cross(verts[tri[2]]-verts[tri[0]]).length<1e-9:continue
                faces.append(tri);mats.append(part['material'])
    mesh=bpy.data.meshes.new(name+'_Body')
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    for m in gl['materials']:mesh.materials.append(material(m['pbrMetallicRoughness'].get('baseColorFactor',[1,1,1,1])))
    for p,index in zip(mesh.polygons,mats):p.material_index=index;p.use_smooth=True
    mesh.normals_split_custom_set_from_vertices(normals)
    ob=add(name,mesh,col)
    ob.parent=arm
    for key,ids in groups.items():ob.vertex_groups.new(name=key).add(ids,1.0,'REPLACE')
    ob.modifiers.new('Segment binding','ARMATURE').object=arm
    rest={k:arm.data.bones[label(k)].matrix_local.copy() for k in joints}
    def keyframe(frame,channels):
        posed,_=matrices(channels)
        for k in joints:
            pose=arm.pose.bones[label(k)]
            local=posed[k]@mat[k].inverted()@rest[k]
            if k!=root:
                parent=parents[k]
                par_pose=posed[parent]@mat[parent].inverted()@rest[parent]
                local=rest[k].inverted()@rest[parent]@par_pose.inverted()@local
            else:local=rest[k].inverted()@local
            pose.location=local.translation
            pose.keyframe_insert(data_path='location',frame=frame,group=pose.name)
            pose.rotation_mode='QUATERNION'
            pose.rotation_quaternion=local.to_quaternion()
            pose.keyframe_insert(data_path='rotation_quaternion',frame=frame,group=pose.name)
    keyframe(1,{})
    at=10
    for clip in gl['animations']:
        if i==0:sc.timeline_markers.new(clip['name'],frame=at)
        sample={}
        for ch in clip['channels']:
            sp=clip['samplers'][ch['sampler']]
            sample[ch['target']['node'],ch['target']['path']]=read(sp['output'])
            times=read(sp['input'])
        for t,(sec,) in enumerate(times):
            keyframe(at+round(30*sec),{k:track[t] for k,track in sample.items()})
        at+=round(30*times[-1][0])+6
    keyframe(at,{})
    sc.frame_end=at
    action=arm.animation_data.action
    action.name='AN_'+name+'_Court'
    for curve in action.fcurves:
        for point in curve.keyframe_points:
            point.handle_left_type=point.handle_right_type='AUTO_CLAMPED'
    ref=add(name+'_Turnaround',None,col)
    ref.empty_display_type='IMAGE'
    ref.data=bpy.data.images.load(str(base/'art'/(str(i)+'.png')))
    ref.data.pack()
    ref.empty_display_size=6
    ref.rotation_euler.x=math.pi/2
    ref.location=(offset,1,2)
    ref.hide_set(True)
    ref.hide_render=True
    print(name,len(mesh.vertices),'vertices',len(mesh.polygons),'tris',len(joints),'bones')
for i,(name,title) in enumerate(zip(['Ember','Volt','Frost','Mint','Vesper','Nova'],['赤焰','雷影','霜月','风铃','夜瞳','星璃'])):
    build(i,name,title)
def light(name,xyz,power,size):
    l=bpy.data.lights.new(name,'AREA');l.energy=power;l.shape='DISK';l.size=size
    obj=add(name,l,sc.collection);obj.location=xyz
    obj.rotation_euler=(Vector((0,0,1.7))-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
light('Softbox',(-5,-7,10),1850,9)
light('Fill',(7,-6,5),1320,8)
light('Edge',(0,4,8),2600,10)
cam=add('Team portrait',bpy.data.cameras.new('Orthographic'),sc.collection)
cam.data.type='ORTHO';cam.data.ortho_scale=24.2
cam.location=(-.46,-27,3.25)
cam.rotation_euler=(Vector((-.46,0,1.94))-cam.location).to_track_quat('-Z','Y').to_euler()
sc.camera=cam
sc.frame_set(1)
bpy.context.preferences.filepaths.save_version=0
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.shading.color_type='MATERIAL'
        space.overlay.show_overlays=False
        space.region_3d.view_distance=18
        space.region_3d.view_location=(0,0,2)
        space.region_3d.view_rotation=cam.rotation_euler.to_quaternion()
        space.region_3d.view_perspective='ORTHO'
bpy.ops.wm.save_as_mainfile(filepath=str(base/'TennisTeam.blend'))
bpy.ops.render.render(write_still=True)

