"""Build-time only: converts a .blend or .fbx download to GLB with Blender, ready for build-model.mjs.

    blender -b -P blend2glb.py -- <in.blend|in.fbx> <out.glb> [arms-down-degrees]

Exports what is visible in the source scene, with modifiers applied (subdivision included, which
build-model.mjs then reduces) and the rest pose (no animation). Prints each material so the page's
`paint:` maps can name them.

A model rigged in a T-pose can be stood like the others by giving arms-down-degrees: the upper-arm
bones (named ...LeftArm / ...RightArm, as Mixamo rigs are) are turned down by that angle.
"""
import math
import sys

import bpy
from mathutils import Matrix

args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[:2]
arms = float(args[2]) if len(args) > 2 else 0
if src.lower().endswith('.fbx'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=src)
else:
    bpy.ops.wm.open_mainfile(filepath=src)

def arms_down(ob, deg):
    """Turn each upper arm down about the front-back axis, pivoting at the shoulder."""
    for pb in ob.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    for pb in ob.pose.bones:
        if not pb.name.endswith(('LeftArm', 'RightArm')):
            continue
        mw = ob.matrix_world @ pb.matrix
        head = ob.matrix_world @ pb.head
        for sign in (1, -1):                      # pick the direction that lowers the hand
            rot = Matrix.Translation(head) @ Matrix.Rotation(math.radians(deg) * sign, 4, 'Y') @ Matrix.Translation(-head)
            tail = rot @ (ob.matrix_world @ pb.tail)
            if tail.z < (ob.matrix_world @ pb.tail).z:
                break
        pb.matrix = ob.matrix_world.inverted() @ rot @ mw
        bpy.context.view_layer.update()
        print('posed', pb.name, sign * deg)


for ob in bpy.context.scene.objects:          # rest pose (the page never animates), or arms down
    if ob.type == 'ARMATURE':
        ob.data.pose_position = 'POSE' if arms else 'REST'
        if arms:
            arms_down(ob, arms)
    if ob.type == 'MESH':
        for m in ob.modifiers:                 # cap viewport subdivision so the export stays manageable
            if m.type == 'SUBSURF':
                m.levels = min(m.levels, 1)

bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_visible=True, export_apply=True,
                          export_animations=False, export_skins=False, export_morph=False,
                          export_cameras=False, export_lights=False, export_yup=True)
mats = {}
for ob in bpy.context.scene.objects:
    if ob.type == 'MESH' and ob.visible_get():
        for s in ob.material_slots:
            if s.material:
                mats[s.material.name] = mats.get(s.material.name, 0) + len(ob.data.polygons)
for name, n in sorted(mats.items(), key=lambda kv: -kv[1]):
    print(f'material "{name}": {n} faces')
print('wrote', out)
