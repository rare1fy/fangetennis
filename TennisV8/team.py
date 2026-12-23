"""Build the editable lineup from the glTF skins used in play.

blender --background --python-exit-code 1 --python team.py
blender --background --python-exit-code 1 --python team.py -- --models DIR --out FILE.blend
"""

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


BASE = Path(__file__).resolve().parent
PLAYERS = [
    ('Ember', '赤焰'),
    ('Volt', '雷影'),
    ('Frost', '霜月'),
    ('Mint', '风铃'),
    ('Vesper', '夜瞳'),
    ('Nova', '星璃'),
]
CLIPS = (
    'Portrait', 'Sprint', 'Shuffle', 'Retreat', 'Drive', 'Backhand', 'Serve',
    'Volley', 'Ready', 'SplitStep', 'Brake', 'Smash', 'Lob', 'Slice', 'Dive',
    'Recover', 'Stagger', 'Power', 'Victory', 'Defeat', 'Block', 'Jump', 'Land',
)
BONES = {'Base', 'Pelvis', 'Spine', 'Chest', 'Head', 'Tail', 'TailMid', 'TailTip', 'Racket'}
BONES.update(part + side for part in ('Eye', 'Ear', 'EarTip', 'Arm', 'Elbow', 'Wrist', 'Hip', 'Knee', 'Shoe')
             for side in ('L', 'R'))
PITCH, RISER = 4.1, 5.3

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--models', type=Path, default=BASE / 'models')
parser.add_argument('--out', type=Path, default=BASE / 'TennisTeam.blend')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.context.preferences.filepaths.file_preview_type = 'NONE'
scene = bpy.context.scene
scene.render.fps = 30
scene.render.resolution_x = 3000
scene.render.resolution_y = 1040
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Coast')
scene.world.color = (.024, .047, .091)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 10
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 2


def add(name, data, collection):
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    return obj


def sequence(armature, name):
    # The native importer stashes one Action in each muted NLA track and
    # leaves a copy of the first action active. Use each action exactly once.
    anim = armature.animation_data
    actions = {track.name: track.strips[0].action for track in reversed(list(anim.nla_tracks))}
    if set(actions) != set(CLIPS) or len(anim.nla_tracks) != len(CLIPS):
        raise RuntimeError(f'{name}: expected {len(CLIPS)} motion clips, found {list(actions)}')
    anim.action = None
    for track in list(anim.nla_tracks):
        anim.nla_tracks.remove(track)
    timeline = anim.nla_tracks.new()
    timeline.name = 'Court'
    at = 1
    markers = []
    for clip in CLIPS:
        action = actions[clip]
        if not action or action.frame_range[0] >= action.frame_range[1]:
            raise RuntimeError(f'{name}: invalid animation {clip}')
        action.name = f'AN_{name}_{clip}'
        strip = timeline.strips.new(clip, at, action)
        strip.name = clip
        strip.extrapolation = 'HOLD_FORWARD'
        strip.blend_type = 'REPLACE'
        markers.append((clip, at))
        at = round(strip.frame_end) + 1
    return markers, at - 1


def validate_skin(name, arm, player, bat, textured, coloured):
    bones = set(arm.data.bones.keys())
    expected = BONES | {'DeltoidR', 'DeltoidL'} if name.endswith('Human') else BONES
    if bones != expected:
        raise RuntimeError(f'{name}: rig mismatch {bones ^ expected}')
    groups = {g.index for g in player.vertex_groups if g.name in bones}
    mixed = 0
    for v in player.data.vertices:
        weights = [g.weight for g in v.groups if g.group in groups and g.weight > 0]
        if not math.isclose(sum(weights), 1., abs_tol=1e-4):
            raise RuntimeError(f'{name}: invalid skin weights at vertex {v.index}')
        mixed += len(weights) > 1
    if not mixed:
        raise RuntimeError(f'{name}: missing blended skin weights')
    if not bat.data.color_attributes or (coloured and not player.data.color_attributes):
        raise RuntimeError(f'{name}: missing vertex colours')
    if textured:
        uv = player.data.uv_layers.active
        if not uv or len(uv.data) != len(player.data.loops):
            raise RuntimeError(f'{name}: missing UV coordinates')
        images = [n.image for n in player.active_material.node_tree.nodes
                  if n.type == 'TEX_IMAGE' and n.image and n.outputs['Color'].is_linked]
        if not images:
            raise RuntimeError(f'{name}: missing albedo texture')
        for image in images:
            if not all(image.size):
                raise RuntimeError(f'{name}: unreadable texture')
            if not image.packed_file:
                image.pack()
            image.name = name + '_Albedo'
    print(name, len(player.data.vertices), 'vertices,', mixed, 'blended,',
          len(bones), 'bones,', 'UV' if textured else '', 'colour' if coloured else '')


def build(group, index, name, title, model, sheet, position, *, textured=True, coloured=True):
    # Preserve skin weights, bind matrices, colour attributes, custom normals,
    # eye scale keys and the bone-parented racket using Blender's glTF reader.
    old = set(bpy.data.objects)
    path = args.models / model
    result = bpy.ops.import_scene.gltf(filepath=str(path.resolve()), disable_bone_shape=True)
    if result != {'FINISHED'}:
        raise RuntimeError(f'Unable to import {path}')
    objects = set(bpy.data.objects) - old
    arm, = [o for o in objects if o.type == 'ARMATURE']
    player, = [o for o in objects if o.type == 'MESH' and any(m.type == 'ARMATURE' and m.object == arm for m in o.modifiers)]
    bat, = [o for o in objects if o.parent_type == 'BONE' and o.parent_bone == 'Racket']
    validate_skin(name, arm, player, bat, textured, coloured)

    collection = bpy.data.collections.new(f'{index + 1:02d}  {title}  /  {name}')
    group.children.link(collection)
    anchor = add(name + '_Position', None, collection)
    anchor.empty_display_type = 'PLAIN_AXES'
    anchor.location = position
    for obj in objects:
        for current in list(obj.users_collection):
            current.objects.unlink(obj)
        collection.objects.link(obj)
        if not obj.parent:
            # Offset the lineup outside the animated transform channels.
            obj.parent = anchor
    arm.name = name + '_Rig'
    arm.data.name = name + '_Skeleton'
    arm.data.display_type = 'STICK'
    arm.show_in_front = False
    player.name = name
    player.data.name = name + '_Body'
    bat.name = name + '_Racket'
    bat.data.name = name + '_Strings'
    player.active_material.name = name + '_Court'
    bat.active_material.name = name + '_RacketPaint'
    timing = sequence(arm, name)

    reference = add(name + '_Turnaround', None, collection)
    reference.empty_display_type = 'IMAGE'
    reference.data = bpy.data.images.load(str(BASE / 'art' / sheet))
    reference.data.name = name + '_Turnaround'
    reference.data.pack()
    reference.empty_display_size = 6
    reference.rotation_euler.x = math.pi / 2
    reference.parent = anchor
    reference.location = (0, 1, 2)
    reference.hide_set(True)
    reference.hide_render = True
    return timing


def light(name, xyz, power, size, target):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy = power
    data.shape = 'DISK'
    data.size = size
    obj = add(name, data, scene.collection)
    obj.location = xyz
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def section(title):
    group = bpy.data.collections.new(title)
    scene.collection.children.link(group)
    return group


animals = section('01  动物 / Animals')
chibi = section('02  Q版人形 / Chibi')
schedule = None
first_human = None
for i, (name, title) in enumerate(PLAYERS):
    # Same column per athlete across the two rows. A missing human leaves
    # its slot open until that character has a complete, verified model.
    x = (i - 2.5) * PITCH
    animal = build(animals, i, name, title, f'{name}.glb', f'design/{i}.png', (x, 0, RISER))
    if schedule is None:
        schedule = animal
    if animal != schedule:
        raise RuntimeError(f'{name}: mismatched lineup timing')
    model = name + 'Human'
    if not (args.models / f'{model}.glb').is_file():
        continue
    human = build(chibi, i, model, 'Q版' + title, f'{model}.glb', f'{model}.png',
                  (x, 0, 0), coloured=False)
    if human != schedule:
        raise RuntimeError(f'{model}: mismatched lineup timing')
    first_human = first_human or model
for marker, frame in schedule[0]:
    scene.timeline_markers.new(marker, frame=frame)
scene.frame_end = schedule[1]

# Overlapping soft lights keep both outside columns as readable as the middle.
for tag, x in [('Left', -8), ('Right', 8)]:
    target = (x, 0, 4.5)
    light('Key ' + tag, (x - 3, -8, 12), 1350, 10, target)
    light('Fill ' + tag, (x + 3, -8, 4), 750, 9, target)
    light('Rim ' + tag, (x, 5, 10), 1450, 11, target)
cam = add('Team portrait', bpy.data.cameras.new('Orthographic'), scene.collection)
cam.data.type = 'ORTHO'
# Leave space for the full extension of the outer players' rackets.
cam.data.ortho_scale = 33
cam.location = (.5, -32, 4.45)
cam.rotation_euler = (math.pi / 2, 0, 0)
scene.camera = cam
scene.frame_set(1)
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = bpy.data.objects[(first_human or PLAYERS[0][0]) + '_Rig']
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        space = area.spaces.active
        space.shading.type = 'MATERIAL'
        space.shading.use_scene_lights = False
        space.shading.use_scene_world = False
        space.overlay.show_overlays = False
        space.region_3d.view_distance = 25
        space.region_3d.view_location = (.5, 0, 4.45)
        space.region_3d.view_rotation = cam.rotation_euler.to_quaternion()
        space.region_3d.view_perspective = 'ORTHO'
bpy.ops.wm.save_as_mainfile(filepath=str(args.out.resolve()))

