"""Build-time only: image -> untextured suit mesh with Hunyuan3D-2mini, run locally.

    <hy3d venv python> gen-shape.py <front.png> <out.glb> [--steps 30] [--octree 256] [--seed 7]

Needs a Hunyuan3D-2 checkout installed into its own venv (see tools/README.md). Writes the cut-out
image next to the output (<out>.cut.png) so the texture projection step can reuse the same mask.
"""
import argparse
import time

import torch
from PIL import Image

from hy3dgen.rembg import BackgroundRemover
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline, FaceReducer, FloaterRemover, DegenerateFaceRemover

ap = argparse.ArgumentParser()
ap.add_argument('image')
ap.add_argument('out')
ap.add_argument('--steps', type=int, default=30)
ap.add_argument('--octree', type=int, default=256)
ap.add_argument('--seed', type=int, default=7)
ap.add_argument('--faces', type=int, default=120000)
a = ap.parse_args()

t0 = time.time()
img = Image.open(a.image).convert('RGB')
cut = BackgroundRemover()(img)                     # RGBA, background removed
cut.save(a.out.rsplit('.', 1)[0] + '.cut.png')
print(f'background removed ({time.time() - t0:.0f}s)')

pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
    'tencent/Hunyuan3D-2mini', subfolder='hunyuan3d-dit-v2-mini', use_safetensors=True)
print(f'model loaded ({time.time() - t0:.0f}s)')

mesh = pipe(image=cut, num_inference_steps=a.steps, octree_resolution=a.octree, num_chunks=20000,
            generator=torch.manual_seed(a.seed), output_type='trimesh')[0]
print(f'shape done: {len(mesh.faces)} faces ({time.time() - t0:.0f}s)')
mesh = FloaterRemover()(mesh)
mesh = DegenerateFaceRemover()(mesh)
mesh = FaceReducer()(mesh, max_facenum=a.faces)
mesh.export(a.out)
print(f'wrote {a.out}: {len(mesh.faces)} faces ({time.time() - t0:.0f}s)')
