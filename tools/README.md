# Model tools (build-time only, not served)

Turns downloaded or generated suit models into the slim GLB files in `../models/`. Source files and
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

## A generated model (no usable fan model)

Needs a local [Hunyuan3D-2](https://github.com/Tencent/Hunyuan3D-2) checkout in its own Python 3.12 venv
(torch with CUDA, `transformers<5`, `diffusers<0.36`). Runs on an 8 GB card in 1 to 5 minutes. The
model weights download on first use.

1. Crop the suit's front view from a reference image, figure only, to `refs/crops/<name>.png`.
2. Shape: `<venv python> gen-shape.py ../refs/crops/<name>.png ../refs/models/gen/<name>.glb --octree 384 --steps 50`
   (also writes `<name>.cut.png`, the image with its background removed).
3. Paint: `<venv python> paint-front.py <shape.glb> <cut.png> ../refs/models/gen/<name>.painted.glb --height 1.95 --glow x,y,r ... --back-paint x0,y0,x1,y1,#rrggbb`
   - `--glow`: arc reactor and eyes, in cut-image pixels. It prints their 3D positions, which go into the
     page's `anchors`.
   - `--back-paint`: a region whose sides and back differ from its front, e.g. a red helmet behind a gold
     faceplate.
4. Add a `models.json` entry with `src` set to the painted file. `gain` (< 1 darkens the photo paint),
   `metal`, `rough` and `glow` (emissive colour) tune the look. Then run `npm run model -- <name>`.
5. In `index.html`, give the Mark's `looks` entry `model:'models/<name>.glb'` and `anchors`. Credit it in
   `models/CREDITS.md` and in the credits dialog.

Projection paint is accurate from the front and weaker on the sides and back.
