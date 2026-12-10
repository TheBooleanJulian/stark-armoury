"""Build-time only: colours an untextured generated mesh by projecting its front reference image onto it.

    <hy3d venv python> paint-front.py <shape.glb> <cut.png> <out.glb> --height 1.95 [--glow x,y,r ...]

The mesh is assumed to face +z with y up (Hunyuan3D's output). Each vertex takes the colour of the image
pixel straight in front of it; surfaces facing away take the same pixel with highlights and glow removed,
so the back reads as painted metal rather than a mirror of the chest. --glow circles (in image pixels)
mark the arc reactor, eyes and palms: faces inside them go into a separate 'glow' mesh, which
build-model.mjs makes emissive. Output: metres, feet on y = 0, centred on x/z, colours in sRGB.
"""
import argparse

import numpy as np
import trimesh
from PIL import Image, ImageFilter

ap = argparse.ArgumentParser()
ap.add_argument('shape')
ap.add_argument('cut')
ap.add_argument('out')
ap.add_argument('--height', type=float, required=True)
ap.add_argument('--glow', action='append', default=[], help='x,y,r in cut-image pixels')
ap.add_argument('--back', type=float, default=0.8, help='brightness of surfaces facing away')
ap.add_argument('--back-paint', action='append', default=[], help='x0,y0,x1,y1,#rrggbb: colour of sides/back in that image box')
ap.add_argument('--erode', type=int, default=3, help='pixels of dark outline to drop')
ap.add_argument('--inset', type=float, default=7, help='how far inside the part sideways surfaces sample, px')
a = ap.parse_args()

mesh = trimesh.load(a.shape, force='mesh')
img = np.asarray(Image.open(a.cut).convert('RGBA')).astype(np.float32) / 255
H, W = img.shape[:2]
alpha = img[..., 3] > 0.5
ys, xs = np.nonzero(alpha)
ax0, ax1, ay0, ay1 = xs.min(), xs.max(), ys.min(), ys.max()


def fill(rgb, mask, rounds=64):
    """Spread the colours of the figure outwards, so vertices just off the silhouette still find paint."""
    rgb, mask = rgb.copy(), mask.copy()
    for _ in range(rounds):
        if mask.all():
            break
        acc, cnt = np.zeros_like(rgb), np.zeros(mask.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            m = np.roll(mask, (dy, dx), (0, 1))
            acc += np.roll(rgb, (dy, dx), (0, 1)) * m[..., None]
            cnt += m
        grow = ~mask & (cnt > 0)
        rgb[grow] = acc[grow] / cnt[grow][:, None]
        mask |= grow
    return rgb


circles = [tuple(map(float, g.split(','))) for g in a.glow]
yy, xx = np.mgrid[0:H, 0:W]
in_glow = np.zeros((H, W), bool)
for gx, gy, gr in circles:
    in_glow |= (xx - gx) ** 2 + (yy - gy) ** 2 < (gr * 1.4) ** 2
# the photo's silhouette edge is a dark rim: drop a few pixels of it and let the fill replace them
core = np.asarray(Image.fromarray(alpha.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(2 * a.erode + 1))) > 127
front = fill(img[..., :3], core)
# back: the same paint without glowing parts or specular streaks: glow inpainted, wide median, darker
back = fill(img[..., :3], core & ~in_glow, rounds=96)
back = np.asarray(Image.fromarray((back * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(15))).astype(np.float32) / 255
lum = back.max(-1)
back = np.where((lum > 0.75)[..., None], back / np.maximum(lum, 1e-3)[..., None] * 0.75, back) * a.back

# project: image height matches the mesh height, centred on the silhouette
v = mesh.vertices
lo, hi = v.min(0), v.max(0)
s = (ay1 - ay0) / (hi[1] - lo[1])
cx_img, cx_mesh = (ax0 + ax1) / 2, (lo[0] + hi[0]) / 2
px = np.clip(cx_img + (v[:, 0] - cx_mesh) * s, 0, W - 1)
py = np.clip(ay1 - (v[:, 1] - lo[1]) * s, 0, H - 1)


def sample(im, x, y):
    x, y = np.clip(x, 0, W - 1), np.clip(y, 0, H - 1)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    x1, y1 = np.minimum(x0 + 1, W - 1), np.minimum(y0 + 1, H - 1)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    return (im[y0, x0] * (1 - fx) * (1 - fy) + im[y0, x1] * fx * (1 - fy)
            + im[y1, x0] * (1 - fx) * fy + im[y1, x1] * fx * fy)


n = mesh.vertex_normals
# surfaces turned sideways take paint from slightly inside the part, not from its outline
sx, sy = px - n[:, 0] * a.inset, py + n[:, 1] * a.inset
w = np.clip((n[:, 2] + 0.25) / 0.5, 0, 1)[:, None]      # smooth hand-over from back to front around the sides
col = sample(front, sx, sy) * w + sample(back, sx, sy) * (1 - w)
nz = n[:, 2]
# regions whose sides and back differ from their front (a red helmet behind a gold faceplate)
for r in a.back_paint:
    x0, y0, x1, y1, hexcol = r.split(',')
    rgb = np.array([int(hexcol[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    inside = ((px >= float(x0)) & (px <= float(x1)) & (py >= float(y0)) & (py <= float(y1)))[:, None]
    k = np.clip((0.55 - nz) / 0.35, 0, 1)[:, None] * inside
    col = col * (1 - k) + rgb * k
# glow: faces whose centre lies in a glow circle, on the front-facing side
glow_v = np.zeros(len(v), bool)
for gx, gy, gr in circles:
    glow_v |= ((px - gx) ** 2 + (py - gy) ** 2 < gr ** 2) & (nz > 0.2)
glow_f = glow_v[mesh.faces].all(1)
# a dark housing ring around each glow keeps it readable against pale paint
for gx, gy, gr in circles:
    d2 = (px - gx) ** 2 + (py - gy) ** 2
    ring = (d2 >= gr ** 2) & (d2 < (gr * 1.3) ** 2) & (nz > 0.2)
    col[ring] *= 0.35

# place: metres, feet on the floor, centred
sc = a.height / (hi[1] - lo[1])
v = (v - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) * sc
rgba = np.concatenate([np.clip(col, 0, 1), np.ones((len(v), 1))], 1)
rgba = (rgba * 255).round().astype(np.uint8)

scene = trimesh.Scene()
for name, faces in (('body', ~glow_f), ('glow', glow_f)):
    if not faces.any():
        continue
    part = trimesh.Trimesh(v, mesh.faces[faces], vertex_colors=rgba, process=False)
    part.remove_unreferenced_vertices()
    scene.add_geometry(part, geom_name=name, node_name=name)
with open(a.out, "wb") as f:
    f.write(trimesh.exchange.gltf.export_glb(scene, include_normals=True))
for gx, gy, gr in circles:          # 3D centre of each glow spot, for the page's callout anchors
    m = ((px - gx) ** 2 + (py - gy) ** 2 < gr ** 2) & (nz > 0.2)
    if m.any():
        print(f'glow {gx:.0f},{gy:.0f}: [{", ".join(f"{c:.3f}" for c in v[m].mean(0) + [0, 0, 0.01])}]')
print(f'wrote {a.out}: {len(mesh.faces)} faces, {glow_f.sum()} glowing; {np.ptp(v, 0).round(2)} m')
