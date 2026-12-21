# Model tools (build-time only, not served)

Turns downloaded suit models into the slim GLB files in `../models/`. Source files and
reference images live in `../refs/`, which is git-ignored because they are copyrighted.

## Setup

```
cd tools
npm install                # gltf-transform, meshoptimizer, sharp, three
npm run vendor-three       # copies three.js into ../js/vendor/three (only when upgrading)
```

`sharp` must stay on the same version as the copy gltf-transform's `ndarray-pixels` uses, or npm installs
two copies and libvips fails with "colourspace: parameter space not set".

## A downloaded model (OBJ or GLB)

Add an entry to `models.json` (source path, height in metres, `rotY` so it faces +z, simplify `ratio`,
texture files), then `npm run model -- <name>`.

For a GLB, the build bakes node transforms, turns the model by `rotY` to face +z, scales it to `height`, and
prints every material's name. Those names are what the page repaints.

Options for OBJ sources (game rips are often unrigged and dark):

- `drop: [group names]` skips OBJ groups (`g` lines), e.g. an effect plane; `dropMtl: [material names]` skips
  faces by material, e.g. the duplicate back faces SketchUp exports.
- `baseLevel: [multiply, add]` brightens the base texture, e.g. `[1.9, 10]` turns the Mark II's grey into bare silver.
  It also works on GLB sources (applied to every material's base-colour texture), e.g. the MFF Rescue's `[1.45, 10]`.
- `armsDown: { deg, x, y, zMin }` lowers T- or A-posed arms without a rig: everything beyond the shoulder at `x`
  (metres, after scaling) turns down `deg` degrees about the shoulder at height `y`, blended across the shoulder.
  `zMin` keeps back-mounted parts, such as wings, in place. `back` (degrees) swings arms that also reach forward
  back to the body's side (Red Snapper).
- `pattern: "<name>"` paints the base texture by 3D position, so it works whatever the UV layout. Patterns live
  in `patterns.mjs` (e.g. `hotrod`: red forearms and legs with flames up the shins).

## Collada (.dae) downloads, e.g. 3D Warehouse

```
python dae2obj.py <in.dae> <out.obj>
```

Standard library only. It walks SketchUp's nested components (which Blender's Collada importer leaves
unplaced), applies their transforms, turns Z-up into Y-up and writes OBJ + MTL. Point `models.json` at the OBJ.

Hand-built SketchUp models (flat colours, dozens of materials, no texture atlas) take `"flat": true` instead of
`tex`: one primitive per material, coloured from the MTL (a textured material becomes its texture's average colour).
The build welds vertices by position, drops SketchUp's duplicate back faces (materials are double-sided), reduces,
then shades with `crease` (degrees, default 40): smooth across gentler angles, sharp panel edges otherwise.
`glow: { "<material>": "#rrggbb" }` makes a material emissive, e.g. the arc reactor; the build prints every
material's colour, family and position to find it (the reactor sits about 1.5 m up, 0.15 m forward).
`recolor: { "red": "#2a2b30", "gold": "#5b5e64" }` repaints a colour family (black, grey, white, red, orange,
gold, green, teal, blue, purple): the family's average becomes the new colour and each part keeps its relative
brightness.

Texture options for OBJ game rips also include `saturation` (0 = grey, e.g. the Mark II's bare metal) and `rough`.

## .blend and .fbx downloads

Convert with Blender first (a portable Blender, kept outside the repo, is enough):

```
blender -b -P blend2glb.py -- <in.blend|in.fbx> <out.glb>
```

It applies modifiers, keeps the rest pose and prints the material names. Then point `models.json` at the
GLB. `drop: [material names]` removes parts such as a display stand before the model is measured.

## Reskins (one base model, many Marks)

In `index.html`, a Mark's `looks` entry points at the base and repaints materials by name:

```js
XLIII: { model: 'models/mk85.glb', paint: { Red: '#9a1c17', Gold: { c: '#c9a23a', metal: 1, rough: 0.3 } } },
```

A value is a colour or `{ c, metal, rough, glow, flat }`. `flat: true` drops a texture so the colour is exact;
otherwise the colour tints the texture. Geometry and textures are downloaded once and shared.
