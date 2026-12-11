/* Stark Armoury: hudsphere.js
   Puts each AI's HUD (js/hud.js) inside a 360° photo you can drag to look around, as if wearing the suit.
   The photo is mapped on the inside of a sphere with three.js; one shared WebGL renderer draws every view
   (as js/real3d.js does), and each view only animates while it is on screen. The HUD overlay stays fixed
   to the helmet; its heading tape and pitch ladder follow the view, and markers stay pinned to places in
   the photo. Without WebGL the photo is shown flat behind the HUD. */
import * as THREE from 'three';

let renderer = null;
function gl() {
  if (renderer) return renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch (e) { return null; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

const loader = new THREE.TextureLoader();
const D2R = Math.PI / 180;

// direction of a point (u across, v down) of an equirectangular photo on the sphere below
const dirUV = (u, v) => new THREE.Vector3(
  Math.cos(2 * Math.PI * u) * Math.sin(Math.PI * v), Math.cos(Math.PI * v), Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * v));

function markHTML(m) {
  const box = m.kind === 'hostile' ? 'M2,10 V2 H10 M30,2 H38 V10 M38,30 V38 H30 M10,38 H2 V30'
    : m.kind === 'drone' ? 'M20,4 L36,20 L20,36 L4,20 Z' : 'M20,2 A18,18 0 1 1 19.9,2 M20,10 V0 M20,30 V40 M10,20 H0 M30,20 H40';
  return `<div class="hud-mark ${m.kind}"><svg viewBox="0 0 40 40"><path d="${box}"/></svg>
    <span><b>${m.label}</b>${m.sub ? `<i>${m.sub}</i>` : ''}</span></div>`;
}

function mount(el) {
  const id = el.dataset.hud, pano = HUD.pano(id);
  if (!pano) return;
  const r = gl();
  if (!r) { el.style.backgroundImage = `url(${pano.src})`; el.classList.add('flat'); return; }

  const cv = el.querySelector('.pano-cv'), ctx = cv.getContext('2d');
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 100);
  cam.rotation.order = 'YXZ';
  const geo = new THREE.SphereGeometry(50, 64, 32); geo.scale(-1, 1, 1);   // seen from inside
  const mat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  scene.add(new THREE.Mesh(geo, mat));
  let ready = false;
  loader.load(pano.src, tex => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; mat.map = tex; mat.color.set(0xffffff); mat.needsUpdate = true; ready = true; el.dataset.ready = '1'; draw(); });

  // start facing u = pano.u: the camera looks down -z, turned by yaw about y
  const start = dirUV(pano.u, 0.5);
  const st = { yaw: Math.atan2(-start.x, -start.z), pitch: 0, drag: null, last: 0, idle: 0, on: false };

  const marksEl = el.querySelector('.hud-marks');
  const marks = HUD.marks(id).map(m => {
    marksEl.insertAdjacentHTML('beforeend', markHTML(m));
    return { dir: dirUV(m.u, m.v).multiplyScalar(40), el: marksEl.lastElementChild };
  });
  const tapes = el.querySelectorAll('.tape'), hdgs = el.querySelectorAll('.hdg'), pitches = el.querySelectorAll('.pitch');

  function draw() {
    const w = Math.round(cv.clientWidth * Math.min(devicePixelRatio, 2)), h = Math.round(cv.clientHeight * Math.min(devicePixelRatio, 2));
    if (!w || !h) return;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cam.aspect = w / h; cam.fov = w / h < 1.2 ? 85 : 70; cam.updateProjectionMatrix();
    cam.rotation.set(st.pitch, st.yaw, 0);
    cam.updateMatrixWorld();
    r.setPixelRatio(1); r.setSize(w, h, false);
    r.render(scene, cam);
    ctx.drawImage(r.domElement, 0, 0);
    // helmet instruments
    const hdg = ((-st.yaw / D2R) % 360 + 360) % 360;
    hdgs.forEach(e => { e.textContent = String(Math.round(hdg) % 360).padStart(3, '0'); });
    tapes.forEach(e => e.setAttribute('transform', `translate(${(-(hdg % 10) / 5 * 3).toFixed(2)} 0)`));
    pitches.forEach(e => e.setAttribute('transform', `translate(0 ${(st.pitch / D2R * 1.2).toFixed(2)})`));
    // pinned markers
    const W = cv.clientWidth, H = cv.clientHeight;
    for (const m of marks) {
      const p = m.dir.clone().project(cam);
      const show = p.z < 1 && Math.abs(p.x) < 1.2 && Math.abs(p.y) < 1.2;
      m.el.style.display = show ? '' : 'none';
      if (show) m.el.style.transform = `translate(${((p.x + 1) / 2 * W).toFixed(1)}px, ${((1 - p.y) / 2 * H).toFixed(1)}px)`;
    }
  }

  // drag to look around; with no input the view drifts slowly
  el.addEventListener('pointerdown', e => {
    st.drag = { x: e.clientX, y: e.clientY, yaw: st.yaw, pitch: st.pitch };
    el.setPointerCapture(e.pointerId); el.classList.add('grabbing');
  });
  el.addEventListener('pointermove', e => {
    if (!st.drag) return;
    const k = (cam.fov * D2R) / el.clientHeight;
    st.yaw = st.drag.yaw + (e.clientX - st.drag.x) * k;
    st.pitch = Math.max(-1.2, Math.min(1.2, st.drag.pitch + (e.clientY - st.drag.y) * k));
    st.idle = 0;
    if (!st.on) draw();
  });
  const end = () => { st.drag = null; el.classList.remove('grabbing'); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('keydown', e => {
    const step = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
    if (!step) return;
    e.preventDefault(); st.yaw += step[0]; st.pitch = Math.max(-1.2, Math.min(1.2, st.pitch + step[1])); st.idle = 0; draw();
  });

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function loop(now) {
    if (!st.on) return;
    const dt = Math.min(0.1, (now - (st.last || now)) / 1000); st.last = now;
    st.idle += dt;
    if (!st.drag && st.idle > 3 && !still) st.yaw -= dt * 0.05;
    if (ready) draw();
    requestAnimationFrame(loop);
  }
  new IntersectionObserver(([en]) => {
    st.on = en.isIntersecting;
    if (st.on) { st.last = 0; if (ready) draw(); requestAnimationFrame(loop); }
  }).observe(el);
  addEventListener('resize', () => ready && draw());
}

function mountAll(root = document) { root.querySelectorAll('.ai-visual.hud-sphere:not([data-on])').forEach(el => { el.dataset.on = '1'; mount(el); }); }
window.HUDSphere = { mountAll };
window.dispatchEvent(new Event('hudsphere-ready'));
