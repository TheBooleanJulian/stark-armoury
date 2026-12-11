/* Stark Armoury: real3d.js
   Draws real 3D models (GLB files in /models) with three.js, using the same options as Forge.draw
   (fixed pixels-per-metre or fit, yaw / pitch, 'bay' / 'studio' light, glow, wire), so the wall and the
   modal treat both kinds of suit alike. Exposes window.Real3D and fires 'real3d-ready' once loaded. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

let renderer = null, envTex = null;
const DIST = 9;

function init() {
  if (renderer) return true;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch (e) { console.warn('Real3D: WebGL unavailable', e); return false; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);
  const pm = new THREE.PMREMGenerator(renderer);
  envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return true;
}

// light rigs matching Forge's: 'bay' is the armoury cell (cool overhead strips), 'studio' the modal
const LIGHTS = {
  bay: { exposure: 0.95, env: 0.55, key: [0xdfeeff, 2.4, [1.5, 4, 3]], fill: [0x6fa8d8, 0.7, [-3, 1.5, 2]], rim: [0xffffff, 2.2, [0, 3, -4]] },
  studio: { exposure: 1.05, env: 0.8, key: [0xfff4e6, 2.6, [2.5, 3.5, 4]], fill: [0x88aadd, 0.8, [-3, 1, 2]], rim: [0xbfe6ff, 2.4, [-1, 3, -4]] },
};

// ---------------------------------------------------------------- loading
const models = new Map();    // url (+ paint) -> model | Promise
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const mats = new WeakMap();  // mesh -> { lit, glow }: kept out of userData, which clone() serialises

function prepare(root) {
  const emit = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.emissiveMap || (m.emissive && m.emissive.getHex())) emit.push(o);
    // emissive-only twin for the glow pass
    const glow = new THREE.MeshBasicMaterial({ map: m.emissiveMap || null, color: m.emissive ? m.emissive.clone() : 0x000000 });
    mats.set(o, { lit: m, glow });
  });
  return emit;
}

// Reskin: one base model serves several Marks. paint maps a material name to a colour ('#rrggbb') or to
// { c, metal, rough, glow } ; the geometry and textures are shared, only the named materials are cloned.
function repaint(base, paint, key) {
  const root = base.root.clone();
  root.traverse(o => {
    if (!o.isMesh) return;
    const p = paint[o.material.name];
    if (!p) return;
    const q = typeof p === 'string' ? { c: p } : p, m = o.material.clone();
    if (q.c) { m.color.set(q.c); if (q.flat) m.map = null; }
    if (q.metal != null) m.metalness = q.metal;
    if (q.rough != null) m.roughness = q.rough;
    if (q.glow) { m.emissive.set(q.glow); m.emissiveIntensity = 1; }
    o.material = m;
  });
  const model = { ...base, key, root, emit: prepare(root) };
  models.set(key, model);
  return model;
}

const keyOf = (url, paint) => (paint ? url + '#' + JSON.stringify(paint) : url);

function load(url, anchors = {}, paint = null) {
  const key = keyOf(url, paint);
  if (models.has(key)) return Promise.resolve(models.get(key));
  if (paint) return load(url, anchors).then(base => models.get(key) || repaint(base, paint, key));
  const p = loader.loadAsync(url).then(g => {
    const root = g.scene, emit = prepare(root);
    const box = new THREE.Box3().setFromObject(root);
    let rh = 0;
    root.traverse(o => {
      if (!o.isMesh) return;
      const pos = o.geometry.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i += 7) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); rh = Math.max(rh, Math.hypot(v.x, v.z)); }
    });
    const model = { kind: 'real', url, root, emit, anchors, box: { lo: box.min.toArray(), hi: box.max.toArray(), rh } };
    models.set(url, model);
    return model;
  });
  models.set(url, p);
  p.catch(e => { console.warn('Real3D: could not load', url, e); models.delete(url); });
  return p;
}
const get = (url, paint = null) => { const m = models.get(keyOf(url, paint)); return m && !(m instanceof Promise) ? m : null; };

// ---------------------------------------------------------------- drawing
const wireMat = new THREE.MeshBasicMaterial({ color: 0xf0b820, wireframe: true, transparent: true, opacity: 0.55 });

function draw(canvas, model, o = {}) {
  if (!init() || !model) return null;
  const w = canvas.width, h = canvas.height;
  if (!w || !h) return null;
  const b = model.box, height = b.hi[1] - b.lo[1];
  let ppm, camY;
  if (o.ppm) { ppm = o.ppm; camY = (h / 2 - (o.footPx || 0)) / ppm + b.lo[1]; }
  else {
    const fit = o.fit || 0.82;
    ppm = Math.min(h * fit / height, w * fit / (2 * b.rh));
    camY = b.lo[1] + height / 2 + (o.lift || 0) * height;
  }
  const L = LIGHTS[o.light || 'bay'];
  const scene = new THREE.Scene();
  const pivot = new THREE.Group(), inner = new THREE.Group();
  const midY = b.lo[1] + height / 2;
  pivot.position.set(0, midY, 0);
  pivot.rotation.order = 'XYZ'; pivot.rotation.set(o.pitch || 0, o.yaw || 0, 0);   // Rx(pitch) * Ry(yaw), as in Forge
  inner.position.set(0, -midY, 0);
  inner.add(model.root); pivot.add(inner); scene.add(pivot);
  scene.environment = envTex; scene.environmentIntensity = L.env;
  for (const [col, k, p] of [L.key, L.fill, L.rim]) {
    const d = new THREE.DirectionalLight(col, k); d.position.set(...p); scene.add(d);
  }
  const cam = new THREE.PerspectiveCamera(2 * Math.atan(h / 2 / (ppm * DIST)) * 180 / Math.PI, w / h, 0.1, 60);
  cam.position.set(0, camY, DIST); cam.lookAt(0, camY, 0);
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  renderer.toneMappingExposure = L.exposure;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  scene.updateMatrixWorld(true);
  const project = p => {
    const v = new THREE.Vector3(...p).applyMatrix4(inner.matrixWorld), depth = cam.position.distanceTo(v);
    v.project(cam);
    return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h, depth];
  };

  if (o.shadow !== false && !o.wire) {               // contact shadow, as in Forge
    const f = project([0, b.lo[1], 0]), rx = (b.hi[0] - b.lo[0]) * ppm * 0.62;
    const g = ctx.createRadialGradient(f[0], f[1], 0, f[0], f[1], rx);
    g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.translate(f[0], f[1]); ctx.scale(1, 0.16); ctx.translate(-f[0], -f[1]);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f[0], f[1], rx, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  scene.overrideMaterial = o.wire ? wireMat : null;
  renderer.render(scene, cam);
  ctx.drawImage(renderer.domElement, 0, 0);

  if (o.glow && !o.wire && model.emit.length) {      // bloom: emissive-only pass, blurred and added
    scene.environment = null;
    model.root.traverse(m => { if (m.isMesh) m.material = mats.get(m).glow; });
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.render(scene, cam);
    model.root.traverse(m => { if (m.isMesh) m.material = mats.get(m).lit; });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    if ('filter' in ctx) {
      ctx.filter = `blur(${o.glow}px)`; ctx.drawImage(renderer.domElement, 0, 0);
      ctx.filter = `blur(${o.glow * 3}px)`; ctx.globalAlpha = 0.8; ctx.drawImage(renderer.domElement, 0, 0);
    }
    ctx.restore();
  }
  pivot.remove(inner); inner.remove(model.root);    // the model is shared between draws
  return project;
}

window.Real3D = { available: init, load, get, draw };
window.dispatchEvent(new Event('real3d-ready'));
