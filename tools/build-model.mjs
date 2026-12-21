// Build-time only: turns a downloaded or generated suit model into a web-ready GLB in /models.
//   npm run model -- <name>          (settings for each model are in models.json)
// Steps: read OBJ or GLB -> metres, feet on y = 0, facing +z -> smooth normals -> simplify ->
// textures shrunk to WebP (AO + roughness + metalness packed into one map) -> quantise + meshopt.
import sharp from 'sharp';            // first: loading it after gltf-transform breaks libvips on Windows
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { Document, NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { simplify, weld, unweld, quantize, meshopt, dedup, prune, flatten, transformMesh, getBounds, join } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { PATTERNS, bakePattern } from './patterns.mjs';

const name = process.argv[2];
const all = JSON.parse(readFileSync('models.json', 'utf8'));
const cfg = all[name];
if (!cfg) { console.error('Unknown model. Known:', Object.keys(all).join(', ')); process.exit(1); }
const out = `../models/${name}.glb`;
sharp.cache(false);

// ---------- read the source mesh into flat arrays ----------
function readObj(path) {
  const text = readFileSync(path, 'utf8');
  const V = [], T = [], key = new Map(), pos = [], uv = [], vid = [], idx = [], tmat = [];
  let skip = false, skipMtl = false, mtl = '';   // inside a group in cfg.drop (e.g. an effect plane) / a material in cfg.dropMtl
  for (const line of text.split('\n')) {
    if (line.startsWith('v ')) { const p = line.split(/\s+/); V.push(+p[1], +p[2], +p[3]); }
    else if (line.startsWith('vt ')) { const p = line.split(/\s+/); T.push(+p[1], +p[2]); }
    else if (line.startsWith('g ')) skip = (cfg.drop || []).includes(line.slice(2).trim());
    else if (line.startsWith('usemtl ')) { mtl = line.slice(7).trim(); skipMtl = (cfg.dropMtl || []).includes(mtl); }
    else if (line.startsWith('f ') && !skip && !skipMtl) {
      const corners = line.trim().split(/\s+/).slice(1).map(c => {
        const [a, b] = c.split('/');
        const vi = (+a < 0 ? V.length / 3 + +a : +a - 1), ti = b ? (+b < 0 ? T.length / 2 + +b : +b - 1) : -1;
        const k = vi * 1048576 + (ti + 1);
        let n = key.get(k);
        if (n === undefined) {
          n = vid.length; key.set(k, n); vid.push(vi);
          pos.push(V[vi * 3], V[vi * 3 + 1], V[vi * 3 + 2]);
          uv.push(ti >= 0 ? T[ti * 2] : 0, ti >= 0 ? 1 - T[ti * 2 + 1] : 0);   // glTF UVs start top-left
        }
        return n;
      });
      for (let i = 1; i + 1 < corners.length; i++) { idx.push(corners[0], corners[i], corners[i + 1]); tmat.push(mtl); }
    }
  }
  return { pos: new Float32Array(pos), uv: new Float32Array(uv), idx: new Uint32Array(idx), vid, tmat };
}

// The MTL beside an OBJ: material name -> { kd: [r, g, b], map: texture file }
function readMtl(objPath) {
  const lib = readFileSync(objPath, 'utf8').match(/^mtllib (.+)$/m);
  const out = {};
  if (!lib) return out;
  let cur;
  for (const line of readFileSync(objPath.replace(/[^/\\]+$/, '') + lib[1].trim(), 'utf8').split('\n')) {
    const [k, ...v] = line.trim().split(/\s+/);
    if (k === 'newmtl') out[cur = v.join(' ')] = {};
    else if (k === 'Kd') out[cur].kd = v.map(Number);
    else if (k === 'map_Kd') out[cur].map = v.join(' ');
  }
  return out;
}

// smooth normals, shared across UV seams (vertices that came from the same source position)
function normals(m) {
  const nv = m.pos.length / 3, groups = m.vid || Array.from({ length: nv }, (_, i) => i);
  const acc = new Float64Array((groups.reduce((a, b) => Math.max(a, b), 0) + 1) * 3);
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], P = i => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
    const pa = P(a), pb = P(b), pc = P(c);
    const u = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], v = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];   // area-weighted
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) acc[groups[i] * 3 + k] += n[k];
  }
  const N = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    const g = groups[i] * 3, l = Math.hypot(acc[g], acc[g + 1], acc[g + 2]) || 1;
    N[i * 3] = acc[g] / l; N[i * 3 + 1] = acc[g + 1] / l; N[i * 3 + 2] = acc[g + 2] / l;
  }
  return N;
}

// rotate about y, scale to the target height, stand on y = 0, centre on x/z
function place(pos, nrm, { height, rotY = 0 }) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  for (const A of [pos, nrm]) for (let i = 0; i < A.length; i += 3) {
    const x = A[i], z = A[i + 2]; A[i] = c * x + s * z; A[i + 2] = -s * x + c * z;
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); }
  const sc = height / (hi[1] - lo[1]), cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2;
  for (let i = 0; i < pos.length; i += 3) { pos[i] = (pos[i] - cx) * sc; pos[i + 1] = (pos[i + 1] - lo[1]) * sc; pos[i + 2] = (pos[i + 2] - cz) * sc; }
  return { w: (hi[0] - lo[0]) * sc, d: (hi[2] - lo[2]) * sc };
}

// Lower T- or A-posed arms of an unrigged mesh (in metres, after place): every vertex beyond the shoulder
// turns down about the shoulder pivot, blended across `band` so the shoulder bends rather than tears.
// Below the shoulder, the line between arm and torso slants outward by `slope` per metre, so hips stay put.
// `zMin` leaves back-mounted parts (wings, packs) where they are. `back` (degrees) then swings arms that
// reach forward back to the body's side.
function armsDown(pos, nrm, { deg, x: sx, y: sy, band = 0.06, slope = 0.35, zMin = -Infinity, back = 0 }) {
  const turn = (A, i, a) => { const c = Math.cos(a), s = Math.sin(a), x = A[i], y = A[i + 1]; A[i] = c * x - s * y; A[i + 1] = s * x + c * y; };
  const pitch = (A, i, a) => { const c = Math.cos(a), s = Math.sin(a), y = A[i + 1], z = A[i + 2]; A[i + 1] = c * y - s * z; A[i + 2] = s * y + c * z; };
  for (let i = 0; i < pos.length; i += 3) {
    const edge = sx + Math.max(0, sy - pos[i + 1]) * slope;
    const ax = Math.abs(pos[i]), t = Math.min(1, Math.max(0, (ax - edge + band) / (2 * band)));
    if (!t || pos[i + 2] < zMin) continue;
    const w = t * t * (3 - 2 * t), a = -Math.sign(pos[i]) * deg * Math.PI / 180 * w, px = Math.sign(pos[i]) * sx;
    pos[i] -= px; pos[i + 1] -= sy; turn(pos, i, a); turn(nrm, i, a);
    const b = back * Math.PI / 180 * w;
    if (b) { pitch(pos, i, b); pitch(nrm, i, b); }
    pos[i] += px; pos[i + 1] += sy;
  }
}

// Normals for an unwelded mesh: each corner averages the faces that share its position and lie within
// `deg` of its own face, so curved plates shade smoothly and panel edges stay sharp.
const creaseNormals = deg => doc => {
  const cos = Math.cos(deg * Math.PI / 180);
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const P = p.getAttribute('POSITION').getArray(), nt = P.length / 9, F = new Float32Array(nt * 3), at = new Map();
    for (let t = 0; t < nt; t++) {
      const o = t * 9, u = [0, 1, 2].map(k => P[o + 3 + k] - P[o + k]), v = [0, 1, 2].map(k => P[o + 6 + k] - P[o + k]);
      F[t * 3] = u[1] * v[2] - u[2] * v[1]; F[t * 3 + 1] = u[2] * v[0] - u[0] * v[2]; F[t * 3 + 2] = u[0] * v[1] - u[1] * v[0];
      for (let c = 0; c < 3; c++) {
        const k = `${Math.round(P[o + c * 3] * 1e4)},${Math.round(P[o + c * 3 + 1] * 1e4)},${Math.round(P[o + c * 3 + 2] * 1e4)}`;
        if (!at.has(k)) at.set(k, []);
        at.get(k).push(t);
      }
    }
    const unit = t => { const l = Math.hypot(F[t * 3], F[t * 3 + 1], F[t * 3 + 2]) || 1; return [F[t * 3] / l, F[t * 3 + 1] / l, F[t * 3 + 2] / l]; };
    const N = new Float32Array(P.length);
    for (let t = 0; t < nt; t++) {
      const me = unit(t);
      for (let c = 0; c < 3; c++) {
        const o = t * 9 + c * 3, k = `${Math.round(P[o] * 1e4)},${Math.round(P[o + 1] * 1e4)},${Math.round(P[o + 2] * 1e4)}`;
        let x = 0, y = 0, z = 0;
        for (const s of at.get(k)) {
          const n = unit(s), d = n[0] * me[0] + n[1] * me[1] + n[2] * me[2];
          if (d >= cos) { x += F[s * 3]; y += F[s * 3 + 1]; z += F[s * 3 + 2]; }
          else if (-d >= cos) { x -= F[s * 3]; y -= F[s * 3 + 1]; z -= F[s * 3 + 2]; }   // same surface, other winding
        }
        const l = Math.hypot(x, y, z) || 1;
        N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l;
      }
    }
    p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(p.getAttribute('POSITION').getBuffer()));
  }
};

// Colour families for `recolor` (SketchUp models): { red: '#2b2d33', white: '#8a8f96', ... }. The family's
// average (over the model's triangles) becomes the target colour; each part keeps its brightness relative to
// that average, so shading variations between plates survive.
function colourClass([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx ? (mx - mn) / mx : 0;
  if (mx < 0.16) return 'black';
  if (s < 0.2) return mx > 0.72 ? 'white' : 'grey';
  const h = (mx === r ? ((g - b) / (mx - mn) + 6) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4) * 60;
  return h < 18 || h >= 330 ? 'red' : h < 38 ? 'orange' : h < 70 ? 'gold' : h < 160 ? 'green' : h < 200 ? 'teal' : h < 260 ? 'blue' : 'purple';
}
function recolor(c, map, mean) {
  const cls = colourClass(c), to = map[cls];
  if (!to) return c;
  const t = [1, 3, 5].map(i => parseInt(to.slice(i, i + 2), 16) / 255);
  const k = Math.min(1.4, Math.max(0.6, Math.max(...c) / mean[cls]));
  return t.map(v => Math.min(1, v * k));
}

// ---------- textures ----------
const tex = f => `${cfg.dir}/${f}`;
async function webp(file, size, q = 86) {
  return sharp(tex(file), { limitInputPixels: false }).resize(size, size).webp({ quality: q }).toBuffer();
}
async function orm(size) {          // glTF reads occlusion from R, roughness from G, metalness from B
  const ch = async (f, fallback) => f
    ? sharp(tex(f), { limitInputPixels: false }).resize(size, size).extractChannel(0).raw().toBuffer()
    : Buffer.alloc(size * size, fallback);
  const [ao, ro, me] = await Promise.all([ch(cfg.tex.ao, 255), ch(cfg.tex.roughness, Math.round((cfg.rough ?? 0.5) * 255)), ch(cfg.tex.metal, Math.round((cfg.metal ?? 1) * 255))]);
  const rgb = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) { rgb[i * 3] = ao[i]; rgb[i * 3 + 1] = ro[i]; rgb[i * 3 + 2] = me[i]; }
  return sharp(rgb, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 90 }).toBuffer();
}

// ---------- assemble ----------
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
let doc;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
if (cfg.flat) {
  // hand-built SketchUp models (3D Warehouse via dae2obj.py): flat colours, one primitive per material.
  // A textured material becomes the texture's average colour. Material names are kept for `paint:`.
  const m = readObj(tex(cfg.src)), lib = readMtl(tex(cfg.src));
  // SketchUp splits vertices at every hard edge, which leaves the simplifier nothing but borders:
  // weld by position (no UVs to keep apart), so the mesh can be reduced
  const canon = new Map(), at = new Uint32Array(m.pos.length / 3);
  for (let i = 0; i < at.length; i++) {
    const k = `${Math.round(m.pos[i * 3] * 1e4)},${Math.round(m.pos[i * 3 + 1] * 1e4)},${Math.round(m.pos[i * 3 + 2] * 1e4)}`;
    if (!canon.has(k)) canon.set(k, i);
    at[i] = canon.get(k);
  }
  for (let i = 0; i < m.idx.length; i++) m.idx[i] = at[m.idx[i]];
  // SketchUp also exports every face twice (front and back): keep one, the materials are double-sided
  const seen = new Set(), keep = [], kmat = [];
  for (let t = 0; t < m.idx.length; t += 3) {
    const tri = [m.idx[t], m.idx[t + 1], m.idx[t + 2]];
    const k = [...tri].sort((a, b) => a - b).join(',');
    if (tri[0] === tri[1] || tri[1] === tri[2] || tri[0] === tri[2] || seen.has(k)) continue;
    seen.add(k); keep.push(...tri); kmat.push(m.tmat[t / 3]);
  }
  m.idx = new Uint32Array(keep); m.tmat = kmat;
  const nrm = new Float32Array(m.pos.length);   // placeholder: flat normals are computed after simplifying
  const size = place(m.pos, nrm, cfg);
  if (cfg.armsDown) armsDown(m.pos, nrm, cfg.armsDown);
  console.log(`read ${m.idx.length / 3} triangles; ${size.w.toFixed(2)} x ${cfg.height} x ${size.d.toFixed(2)} m`);
  doc = new Document();
  const buf = doc.createBuffer();
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  const byMat = new Map();
  for (let t = 0; t < m.tmat.length; t++) {
    if (!byMat.has(m.tmat[t])) byMat.set(m.tmat[t], []);
    byMat.get(m.tmat[t]).push(m.idx[t * 3], m.idx[t * 3 + 1], m.idx[t * 3 + 2]);
  }
  const mesh = doc.createMesh(name), lin = v => Math.pow(v, 2.2);   // MTL colours are sRGB, glTF factors linear
  const SRC = new Map(), sum = {}, cnt = {};
  for (const [mn, ids] of byMat) {
    const info = lib[mn] || {};
    let c = info.kd || [0.7, 0.7, 0.7];
    if (info.map) c = (await sharp(tex(info.map)).stats()).channels.slice(0, 3).map(ch => ch.mean / 255);
    SRC.set(mn, c);
    const cls = colourClass(c);
    sum[cls] = (sum[cls] || 0) + Math.max(...c) * ids.length; cnt[cls] = (cnt[cls] || 0) + ids.length;
  }
  const mean = Object.fromEntries(Object.keys(sum).map(k => [k, sum[k] / cnt[k]]));
  for (const [mn, ids] of byMat) {
    const src = SRC.get(mn);
    const c = cfg.recolor ? recolor(src, cfg.recolor, mean) : src;
    const remap = new Map(), P = [], I = [];   // compact: each primitive gets only its own vertices
    for (const v of ids) {
      let n = remap.get(v);
      if (n === undefined) { n = remap.size; remap.set(v, n); P.push(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]); }
      I.push(n);
    }
    const mat = doc.createMaterial(mn).setBaseColorFactor([...c.map(lin), 1])
      .setMetallicFactor(cfg.metal ?? 0.5).setRoughnessFactor(cfg.rough ?? 0.4);
    const g = (cfg.glow || {})[mn];   // e.g. the arc reactor: { "ID2897": "#cfefff" }
    if (g) mat.setEmissiveFactor([1, 3, 5].map(i => lin(parseInt(g.slice(i, i + 2), 16) / 255)));
    mesh.addPrimitive(doc.createPrimitive().setMaterial(mat)
      .setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setIndices(acc('SCALAR', new Uint32Array(I))));
    mat.setDoubleSided(true);
    const lo = [9, 9, 9], hi = [-9, -9, -9];
    for (const v of ids) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], m.pos[v * 3 + k]); hi[k] = Math.max(hi[k], m.pos[v * 3 + k]); }
    const hex = a => '#' + a.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
    console.log(`material "${mn}" ${hex(src)} ${colourClass(src).padEnd(6)}${c !== src ? ' -> ' + hex(c) : ''} ${ids.length / 3} tris, ` +
      `centre ${lo.map((v, k) => ((v + hi[k]) / 2).toFixed(2))} size ${lo.map((v, k) => (hi[k] - v).toFixed(2))}`);
  }
  doc.createScene().addChild(doc.createNode(name).setMesh(mesh));
} else if (cfg.src.endsWith('.obj')) {
  // textures first: the 8K source images need the memory before the mesh is loaded
  const S = cfg.texSize || 2048, T = {};
  if (cfg.tex.base) T.base = cfg.baseLevel || cfg.saturation !== undefined
    // baseLevel [multiply, add] lifts a too-dark game texture; saturation (0 = grey) takes out a colour cast
    ? await sharp(tex(cfg.tex.base)).resize(S, S).linear(...(cfg.baseLevel || [1, 0])).modulate({ saturation: cfg.saturation ?? 1 }).webp({ quality: 86 }).toBuffer()
    : await webp(cfg.tex.base, S);
  if (cfg.tex.normal) T.normal = await webp(cfg.tex.normal, S, 92);
  T.orm = await orm(S);
  if (cfg.tex.emissive) T.emissive = await webp(cfg.tex.emissive, S / 2);
  console.log('textures ready');
  const m = readObj(tex(cfg.src));
  const nrm = normals(m);
  const size = place(m.pos, nrm, cfg);
  if (cfg.armsDown) armsDown(m.pos, nrm, cfg.armsDown);
  if (cfg.pattern) {   // paint baked in by 3D position (patterns.mjs), e.g. Hot Rod's flames
    const { data } = await sharp(tex(cfg.tex.base)).resize(S, S).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    bakePattern(data, S, m, PATTERNS[cfg.pattern]);
    T.base = await sharp(data, { raw: { width: S, height: S, channels: 4 } }).webp({ quality: 86 }).toBuffer();
  }
  console.log(`read ${m.idx.length / 3} triangles; ${size.w.toFixed(2)} x ${cfg.height} x ${size.d.toFixed(2)} m`);
  doc = new Document();
  const buf = doc.createBuffer();
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', acc('VEC3', m.pos)).setAttribute('NORMAL', acc('VEC3', nrm))
    .setAttribute('TEXCOORD_0', acc('VEC2', m.uv)).setIndices(acc('SCALAR', m.idx));
  const mat = doc.createMaterial(name).setMetallicFactor(1).setRoughnessFactor(1);
  const img = (b) => doc.createTexture().setImage(b).setMimeType('image/webp');
  if (T.base) mat.setBaseColorTexture(img(T.base));
  if (T.normal) mat.setNormalTexture(img(T.normal));
  const ormTex = img(T.orm);
  mat.setMetallicRoughnessTexture(ormTex);
  if (cfg.tex.ao) mat.setOcclusionTexture(ormTex);
  if (T.emissive) mat.setEmissiveTexture(img(T.emissive)).setEmissiveFactor([1, 1, 1]);
  prim.setMaterial(mat);
  doc.createScene().addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  doc.createExtension(EXTTextureWebP).setRequired(true);
} else {
  // a downloaded GLB: bake every node's transform into its mesh, then face +z, scale to the height,
  // feet on y = 0, centred on x/z. Materials keep their names: the page repaints them per Mark.
  doc = await io.read(tex(cfg.src));
  // rigged downloads: drop the rig and keep the rest pose (the page never animates)
  for (const node of doc.getRoot().listNodes()) node.setSkin(null);
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives())
    for (const sem of p.listSemantics()) if (/^(JOINTS|WEIGHTS)_/.test(sem)) p.setAttribute(sem, null);
  for (const a of doc.getRoot().listAnimations()) a.dispose();
  for (const sk of doc.getRoot().listSkins()) sk.dispose();
  await doc.transform(flatten());
  const done = new Set();
  for (const node of doc.getRoot().listNodes()) {
    let mesh = node.getMesh();
    if (!mesh) continue;
    if (done.has(mesh)) { mesh = mesh.clone(); node.setMesh(mesh); }   // shared mesh: give each node its own
    transformMesh(mesh, node.getWorldMatrix());
    done.add(mesh);
    node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }
  for (const node of doc.getRoot().listNodes()) node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives())   // e.g. a display stand
    if ((cfg.drop || []).includes(p.getMaterial()?.getName())) p.dispose();
  await doc.transform(prune());
  const scene = doc.getRoot().listScenes()[0], { min, max } = getBounds(scene);
  const sc = cfg.height / (max[1] - min[1]), c = Math.cos(cfg.rotY || 0), s = Math.sin(cfg.rotY || 0);
  const cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2;
  const M = [sc * c, 0, -sc * s, 0, 0, sc, 0, 0, sc * s, 0, sc * c, 0,
    sc * (-c * cx - s * cz), -sc * min[1], sc * (s * cx - c * cz), 1];
  for (const mesh of doc.getRoot().listMeshes()) transformMesh(mesh, M);
  await doc.transform(join({ keepNamed: false }));        // one draw per material instead of one per part
  const baseTex = new Set(doc.getRoot().listMaterials().map(m => m.getBaseColorTexture()).filter(Boolean));
  for (const t of doc.getRoot().listTextures()) {          // textures: WebP, capped at texSize
    const img = t.getImage();
    if (!img) continue;
    const S = cfg.texSize || 2048;
    let pipe = sharp(Buffer.from(img)).resize(S, S, { fit: 'inside', withoutEnlargement: true });
    if (baseTex.has(t) && (cfg.baseLevel || cfg.saturation !== undefined))
      pipe = pipe.linear(...(cfg.baseLevel || [1, 0])).modulate({ saturation: cfg.saturation ?? 1 });
    t.setImage(await pipe.webp({ quality: 88 }).toBuffer()).setMimeType('image/webp');
  }
  if (doc.getRoot().listTextures().length) doc.createExtension(EXTTextureWebP).setRequired(true);
  for (const m of doc.getRoot().listMaterials()) console.log(`material "${m.getName()}" base ${m.getBaseColorFactor().map(v => v.toFixed(2))} metal ${m.getMetallicFactor()} rough ${m.getRoughnessFactor()}${m.getBaseColorTexture() ? ' +texture' : ''}`);
}

await doc.transform(
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: cfg.ratio ?? 0.25, error: cfg.error ?? 0.0008 }),
  ...(cfg.flat ? [unweld(), creaseNormals(cfg.crease ?? 40), weld()] : []),
  dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }), prune(),   // keep materials: the page repaints them by name
  quantize(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
let tris = 0;
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) tris += (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3;
await io.write(out, doc);
const kb = Math.round(readFileSync(out).length / 1024);
console.log(`${out}: ${tris} triangles, ${kb} KB`);
if (!existsSync('../models/CREDITS.md')) console.warn('Remember to credit the source in models/CREDITS.md');
