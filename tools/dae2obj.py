"""Convert a Collada (.dae) file, e.g. a 3D Warehouse / SketchUp download, to OBJ + MTL.

    python dae2obj.py <in.dae> <out.obj>

Blender's Collada importer cannot place SketchUp's nested components (instance_node), so this walks the
scene graph itself, applies every node matrix, turns Z-up into Y-up and writes one OBJ group per
geometry instance, with `usemtl` per material and the texture file (or the flat colour, `Kd`) in the MTL.
Standard library only.
"""
import os
import sys
import xml.etree.ElementTree as ET

src, out = sys.argv[1:3]
root = ET.parse(src).getroot()
NS = root.tag[:root.tag.index('}') + 1] if root.tag.startswith('{') else ''
q = lambda tag: NS + tag
byid = {e.get('id'): e for e in root.iter() if e.get('id')}
ref = lambda url: byid.get(url.lstrip('#'))
floats = lambda e: [float(x) for x in e.text.split()] if e is not None and e.text else []


def matmul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def node_matrix(node):
    m = [[1.0 if i == j else 0.0 for j in range(4)] for i in range(4)]
    for child in node:
        if child.tag == q('matrix'):
            v = floats(child)
            m = matmul(m, [v[0:4], v[4:8], v[8:12], v[12:16]])
        elif child.tag == q('translate'):
            x, y, z = floats(child)
            m = matmul(m, [[1, 0, 0, x], [0, 1, 0, y], [0, 0, 1, z], [0, 0, 0, 1]])
        elif child.tag == q('scale'):
            x, y, z = floats(child)
            m = matmul(m, [[x, 0, 0, 0], [0, y, 0, 0], [0, 0, z, 0], [0, 0, 0, 1]])
    return m


def texture_of(material_id):
    """Image file behind a material (material -> effect -> sampler -> surface -> image), or None."""
    mat = byid.get(material_id)
    if mat is None:
        return None
    effect = ref(mat.find(q('instance_effect')).get('url'))
    tex = effect.find('.//' + q('texture')) if effect is not None else None
    if tex is None:
        return None
    sid = tex.get('texture')
    for newparam in effect.iter(q('newparam')):
        if newparam.get('sid') == sid and newparam.find('.//' + q('source')) is not None:
            surf_sid = newparam.find('.//' + q('source')).text
            for np2 in effect.iter(q('newparam')):
                if np2.get('sid') == surf_sid:
                    sid = np2.find('.//' + q('init_from')).text
    img = byid.get(sid)
    return img.find(q('init_from')).text if img is not None else None


def colour_of(material_id):
    """Diffuse colour (r, g, b) of an untextured material, or None."""
    mat = byid.get(material_id)
    effect = ref(mat.find(q('instance_effect')).get('url')) if mat is not None else None
    col = effect.find('.//' + q('diffuse') + '/' + q('color')) if effect is not None else None
    return tuple(floats(col)[:3]) if col is not None else None


V, T, faces = [], [], []          # faces: (group, material, [(vi, ti), ...])
up_z = (root.find('.//' + q('up_axis')) is not None and root.find('.//' + q('up_axis')).text == 'Z_UP')


def emit_geometry(geom, m, bindings, group):
    mesh = geom.find(q('mesh'))
    if mesh is None:
        return
    sources = {s.get('id'): s for s in mesh.findall(q('source'))}
    verts = {v.get('id'): v for v in mesh.findall(q('vertices'))}
    for tris in mesh.findall(q('triangles')):
        inputs = tris.findall(q('input'))
        stride = max(int(i.get('offset')) for i in inputs) + 1
        pos_src = uv_src = None
        pos_off = uv_off = None
        for i in inputs:
            sem, off, s = i.get('semantic'), int(i.get('offset')), i.get('source').lstrip('#')
            if sem == 'VERTEX':
                pos_src, pos_off = sources[verts[s].find(q('input')).get('source').lstrip('#')], off
            elif sem == 'TEXCOORD' and uv_src is None:
                uv_src, uv_off = sources[s], off
        P = floats(pos_src.find(q('float_array')))
        UV = floats(uv_src.find(q('float_array'))) if uv_src is not None else []
        uv_stride = int(uv_src.find('.//' + q('accessor')).get('stride', 2)) if uv_src is not None else 2
        p = [int(x) for x in tris.find(q('p')).text.split()] if tris.find(q('p')) is not None else []
        mat = bindings.get(tris.get('material'), tris.get('material'))
        base_v, base_t = len(V), len(T)
        for k in range(len(P) // 3):
            x, y, z = P[k * 3:k * 3 + 3]
            w = [m[r][0] * x + m[r][1] * y + m[r][2] * z + m[r][3] for r in range(3)]
            V.append((w[0], w[2], -w[1]) if up_z else tuple(w))
        for k in range(len(UV) // uv_stride):
            T.append((UV[k * uv_stride], UV[k * uv_stride + 1]))
        for f in range(0, len(p), stride * 3):
            corner = lambda c: (base_v + p[f + c * stride + pos_off],
                                base_t + p[f + c * stride + uv_off] if uv_off is not None else None)
            faces.append((group, mat, [corner(0), corner(1), corner(2)]))


def walk(node, m, depth=0):
    m = matmul(m, node_matrix(node))
    for g in node.findall(q('instance_geometry')):
        bindings = {im.get('symbol'): im.get('target').lstrip('#') for im in g.iter(q('instance_material'))}
        geom = ref(g.get('url'))
        emit_geometry(geom, m, bindings, f"{geom.get('id')}_{len(faces)}")
    for inst in node.findall(q('instance_node')):
        target = ref(inst.get('url'))
        if target is not None and depth < 32:
            walk(target, m, depth + 1)
    for child in node.findall(q('node')):
        walk(child, m, depth + 1)


ident = [[1.0 if i == j else 0.0 for j in range(4)] for i in range(4)]
scene = ref(root.find('.//' + q('instance_visual_scene')).get('url'))
for n in scene.findall(q('node')):
    walk(n, ident)

mats = sorted({f[1] for f in faces if f[1]})
mtl = os.path.splitext(out)[0] + '.mtl'
with open(mtl, 'w', encoding='utf-8') as fh:
    for name in mats:
        fh.write(f'newmtl {name}\n')
        img = texture_of(name)
        if img:
            fh.write(f'map_Kd {img}\n')
        elif colour_of(name):
            fh.write('Kd %.4f %.4f %.4f\n' % colour_of(name))
with open(out, 'w', encoding='utf-8') as fh:
    fh.write(f'mtllib {os.path.basename(mtl)}\n')
    for v in V:
        fh.write('v %.6f %.6f %.6f\n' % v)
    for t in T:
        fh.write('vt %.6f %.6f\n' % t)
    group = mat = None
    for g, mt, corners in faces:
        if g != group:
            fh.write(f'g {g}\n'); group = g
        if mt != mat:
            fh.write(f'usemtl {mt}\n'); mat = mt
        fh.write('f ' + ' '.join(f'{vi + 1}/{ti + 1}' if ti is not None else f'{vi + 1}' for vi, ti in corners) + '\n')
print(f'{len(faces)} triangles, {len(V)} vertices; materials:', ', '.join(f'{n} -> {texture_of(n)}' for n in mats))
