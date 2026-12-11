"""Build-time only: converts a .blend or .fbx download to GLB with Blender, ready for build-model.mjs.

    blender -b -P blend2glb.py -- <in.blend|in.fbx> <out.glb>

Exports what is visible in the source scene, with modifiers applied (subdivision included, which
build-model.mjs then reduces) and the rest pose (no animation). Prints each material so the page's
`paint:` maps can name them.
"""
import sys

import bpy

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
if src.lower().endswith('.fbx'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=src)
else:
    bpy.ops.wm.open_mainfile(filepath=src)

for ob in bpy.context.scene.objects:          # rest pose: the page never animates
    if ob.type == 'ARMATURE':
        ob.data.pose_position = 'REST'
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
