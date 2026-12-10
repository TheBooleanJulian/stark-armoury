/* Stark Armoury: forge.js
   A small WebGL renderer plus the procedural models for the suits and the lab robots.
   Every model is built here from primitives (superquadrics and lofted tubes). There are
   no film assets and no dependencies. Exposes window.Forge. */
(function (global) {
'use strict';

// ---------------------------------------------------------------
//  Vector helpers
// ---------------------------------------------------------------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const spow = (x, e) => Math.sign(x) * Math.pow(Math.abs(x), e);

function rot3(rx = 0, ry = 0, rz = 0) {            // rows of Rz * Ry * Rx
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  return [
    [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
    [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
    [-sy, cy * sx, cy * cx],
  ];
}
const app3 = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
function tone(hex, f) {                               // f > 0 lightens, f < 0 darkens
  const c = rgb(hex), t = f < 0 ? 0 : 1, a = Math.abs(f);
  return '#' + c.map(x => Math.round((x + (t - x) * a) * 255).toString(16).padStart(2, '0')).join('');
}
// material: colour, metalness, gloss, emissive
const MAT = (hex, metal = 0.6, gloss = 0.85, emit = 0) => ({ c: rgb(hex), metal, gloss, emit });

// ---------------------------------------------------------------
//  Mesh: indexed grids of vertices (position, normal, colour, material)
// ---------------------------------------------------------------
class Mesh {
  constructor() { this.v = []; this.idx = []; this.skip = []; this.count = 0; this.anchors = {}; }

  grid(P, N, mat) {
    const rows = P.length, cols = P[0].length, base = this.count;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const p = P[i][j], n = N[i][j];
      this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], mat.c[0], mat.c[1], mat.c[2], mat.metal, mat.gloss, mat.emit);
    }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) {
      const a = base + i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      this.idx.push(a, c, b, b, c, d);
      this.skip.push(0, 2);                           // which corner faces the quad's diagonal
    }
    this.count += rows * cols;
  }

  bounds() {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    let rh = 0;
    for (let i = 0; i < this.v.length; i += 12) {
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], this.v[i + k]); hi[k] = Math.max(hi[k], this.v[i + k]); }
      rh = Math.max(rh, Math.hypot(this.v[i], this.v[i + 2]));
    }
    return { lo, hi, rh };
  }
}

// Superquadric (rounded box ... ellipsoid). r = radii, e1/e2 = squareness (1 = round, 0.2 = boxy)
function superq(m, { c, r, e1 = 1, e2 = 1, rot = null, mat, nu = 26, nv = 14 }) {
  const R = rot ? rot3(...rot) : null, P = [], N = [];
  for (let i = 0; i <= nv; i++) {
    const v = -Math.PI / 2 + Math.PI * i / nv, cv = Math.cos(v), sv = Math.sin(v);
    const pr = [], nr = [];
    for (let j = 0; j <= nu; j++) {
      const u = 2 * Math.PI * (j % nu) / nu, cu = Math.cos(u), su = Math.sin(u);
      let p = [r[0] * spow(cv, e1) * spow(cu, e2), r[1] * spow(sv, e1), r[2] * spow(cv, e1) * spow(su, e2)];
      let n = [spow(cv, 2 - e1) * spow(cu, 2 - e2) / r[0], spow(sv, 2 - e1) / r[1], spow(cv, 2 - e1) * spow(su, 2 - e2) / r[2]];
      if (i === 0) n = [0, -1, 0]; else if (i === nv) n = [0, 1, 0];
      if (R) { p = app3(R, p); n = app3(R, n); }
      pr.push(add(p, c)); nr.push(norm(n));
    }
    P.push(pr); N.push(nr);
  }
  m.grid(P, N, mat);
}

// Lofted tube through rings {c, rx, rz} with a superellipse cross-section (sq 2 = ellipse, 4 = squarish).
// ax / az are the cross-section axes, ay runs along the tube.
function loft(m, rings, mat, { ax = [1, 0, 0], az = [0, 0, 1], ay = [0, 1, 0], sq = 2, nu = 26, caps = true } = {}) {
  let rs = rings;
  if (caps) {
    const a = rs[0], b = rs[rs.length - 1];
    const dome = (r, dir) => [
      { ...r, c: add(r.c, mul(dir, Math.min(r.rx, r.rz) * 0.35)), rx: r.rx * 0.72, rz: r.rz * 0.72 },
      { ...r, c: add(r.c, mul(dir, Math.min(r.rx, r.rz) * 0.5)), rx: r.rx * 0.02, rz: r.rz * 0.02 },
    ];
    rs = [...dome(a, mul(a.ay || ay, -1)).reverse(), ...rs, ...dome(b, b.ay || ay)];
  }
  const s = 2 / sq, P = rs.map(r => {
    const row = [];
    for (let j = 0; j <= nu; j++) {
      const u = 2 * Math.PI * (j % nu) / nu;
      row.push(add(r.c, add(mul(r.ax || ax, r.rx * spow(Math.cos(u), s)), mul(r.az || az, r.rz * spow(Math.sin(u), s)))));
    }
    return row;
  });
  const N = P.map((row, i) => row.map((p, j) => {
    const jl = (j - 1 + nu) % nu, jr = (j + 1) % nu;
    const du = sub(row[jr], row[jl]);
    const dv = sub(P[Math.min(i + 1, P.length - 1)][j], P[Math.max(i - 1, 0)][j]);
    let n = cross(du, dv);
    const ry = rs[i].ay || ay, end = i < P.length / 2 ? mul(ry, -1) : ry;
    if (len(n) < 1e-9) n = end;
    const out = sub(p, rs[i].c);
    if (len(out) > 1e-6 ? dot(n, out) < 0 : dot(n, end) < 0) n = mul(n, -1);
    return norm(n);
  }));
  m.grid(P, N, mat);
}

// orthonormal frame for a segment running a -> b, with az kept as close to world +z (front) as possible
function frame(a, b) {
  const ay = norm(sub(b, a));
  let az = sub([0, 0, 1], mul(ay, ay[2]));
  if (len(az) < 1e-3) az = sub([1, 0, 0], mul(ay, ay[0]));
  az = norm(az);
  return { ay, az, ax: cross(ay, az) };
}

// limb segment a -> b; prof rows are [t, rx, rz, dz (push along az)]
function limb(m, a, b, prof, mat, o = {}) {
  const f = frame(a, b), d = sub(b, a);
  const rings = prof.map(([t, rx, rz, dz = 0]) => ({ c: add(add(a, mul(d, t)), mul(f.az, dz)), rx, rz }));
  loft(m, rings, mat, { ...f, ...o });
}

// straight cylinder a -> b with flat-ish ends
function cyl(m, a, b, r, mat, o = {}) {
  const f = frame(a, b), rz = o.rz || r;
  if (o.flip) r = -r;                                   // mirror the section (points a triangle down)
  const rings = [
    { c: a, rx: r * 0.03, rz: rz * 0.03 }, { c: a, rx: r * 0.92, rz: rz * 0.92 },
    { c: add(a, mul(f.ay, 0.004)), rx: r, rz },
    { c: sub(b, mul(f.ay, 0.004)), rx: r, rz },
    { c: b, rx: r * 0.92, rz: rz * 0.92 }, { c: b, rx: r * 0.03, rz: rz * 0.03 },
  ];
  loft(m, rings, mat, { ...f, caps: false, sq: o.sq || 2, nu: o.nu || 26 });
}

// ---------------------------------------------------------------
//  Suit model
// ---------------------------------------------------------------
// armour paint: a touch deeper and less saturated than the flat swatch, so it reads as metal not plastic
function paint(hex) {
  const c = rgb(hex), g = (c[0] + c[1] + c[2]) / 3;
  return '#' + c.map(x => Math.round(Math.max(0, Math.min(1, (g + (x - g) * 0.88) * 0.82)) * 255).toString(16).padStart(2, '0')).join('');
}

const BUILD_W = { slim: 0.9, std: 1, heavy: 1.12, bulk: 1.26 };
const GLOW = '#d8f8ff';

// sweep: a tube through a path of nodes {p, rx, rz, dz}; each ring is turned to follow the path
function sweep(m, path, mat, o = {}) {
  const n = path.length, s = o.s || 1;
  const rings = path.map((q, i) => {
    const f = frame(path[Math.max(i - 1, 0)].p, path[Math.min(i + 1, n - 1)].p);
    return { c: add(q.p, mul(f.az, q.dz || 0)), rx: q.rx * s, rz: q.rz * s, ax: f.ax, az: f.az, ay: f.ay };
  });
  loft(m, rings, mat, { sq: o.sq || 2, caps: o.caps !== false, nu: o.nu || 28 });
}
// point on a path at a fractional node index
function at(path, t) {
  const i = Math.max(0, Math.min(path.length - 2, Math.floor(t))), f = Math.max(0, Math.min(1, t - i));
  const a = path[i], b = path[i + 1], l = (x, y) => x + (y - x) * f;
  return { p: [l(a.p[0], b.p[0]), l(a.p[1], b.p[1]), l(a.p[2], b.p[2])], rx: l(a.rx, b.rx), rz: l(a.rz, b.rz), dz: l(a.dz || 0, b.dz || 0) };
}
// armour shell over part of a path: slightly larger than the undersuit, with a lip turned in at each end,
// so the dark undersuit shows as a seam where plates meet
function shell(m, path, t0, t1, mat, o = {}) {
  const k = Math.max(3, Math.ceil((t1 - t0) * 3)), s = o.s || 1.07, pts = [];
  for (let i = 0; i <= k; i++) pts.push(at(path, t0 + (t1 - t0) * i / k));
  const lip = q => ({ ...q, rx: q.rx * (1 - (s - 1) * 0.5), rz: q.rz * (1 - (s - 1) * 0.5) });
  const sc = q => ({ ...q, rx: q.rx * s, rz: q.rz * s, dz: (q.dz || 0) + (o.dz || 0) });
  sweep(m, [lip(pts[0]), ...pts.map(sc), lip(pts[pts.length - 1])], mat, { caps: false, sq: o.sq || 2.2 });
}
const node = (p, rx, rz, dz = 0) => ({ p, rx, rz, dz });

// The classic helmet: red shell, gold faceplate with a forehead point and narrow chin, slanted eye slits
function helmet(m, c, S, pri, sec, glow, deep) {
  const P = (x, y, z) => add(c, [x * S, y * S, z * S]);
  const ring = (rows, mat, o) => sweep(m, rows.map(([y, rx, rz, dz]) => node(P(0, y, 0), rx * S, rz * S, dz * S)), mat, o);
  ring([[-0.125, 0.062, 0.07, -0.012], [-0.09, 0.09, 0.098, -0.015], [-0.04, 0.102, 0.114, -0.015], [0.01, 0.105, 0.118, -0.016],
        [0.06, 0.102, 0.114, -0.018], [0.1, 0.088, 0.1, -0.02], [0.128, 0.06, 0.072, -0.022], [0.142, 0.02, 0.03, -0.024]], pri);
  ring([[-0.12, 0.03, 0.05, 0.04], [-0.095, 0.056, 0.066, 0.04], [-0.055, 0.078, 0.078, 0.038], [-0.005, 0.09, 0.084, 0.036],
        [0.035, 0.088, 0.084, 0.034], [0.062, 0.07, 0.08, 0.032], [0.08, 0.02, 0.064, 0.03]], sec, { sq: 2.5 });
  // crest ridge over the top
  superq(m, { c: P(0, 0.118, -0.03), r: [0.009 * S, 0.012 * S, 0.085 * S], e1: 0.5, e2: 0.5, mat: pri, rot: [0.3, 0, 0] });
  for (const k of [-1, 1]) {
    superq(m, { c: P(k * 0.036, 0.014, 0.112), r: [0.028 * S, 0.0068 * S, 0.012 * S], e1: 0.2, e2: 0.4, mat: glow, rot: [0, k * 0.4, k * -0.2] });
    superq(m, { c: P(k * 0.056, -0.045, 0.104), r: [0.0025 * S, 0.042 * S, 0.008 * S], e1: 0.4, e2: 0.5, mat: deep, rot: [0, k * 0.5, k * -0.35] });
    superq(m, { c: P(k * 0.1, -0.005, -0.005), r: [0.012 * S, 0.042 * S, 0.042 * S], e1: 0.8, e2: 0.9, mat: pri, rot: [0, 0, 0] });
    superq(m, { c: P(k * 0.106, -0.005, -0.005), r: [0.008 * S, 0.026 * S, 0.026 * S], mat: sec, nu: 18, nv: 8 });
  }
  superq(m, { c: P(0, -0.078, 0.11), r: [0.026 * S, 0.0025 * S, 0.01 * S], e1: 0.3, e2: 0.4, mat: deep });
  superq(m, { c: P(0, -0.03, 0.12), r: [0.003 * S, 0.035 * S, 0.008 * S], e1: 0.4, e2: 0.5, mat: deep });
  return P(0.036, 0.014, 0.124);
}

function suitModel(L) {
  if (L.build === 'hulk') return hulkbuster(L);
  const m = new Mesh();
  const W = BUILD_W[L.build] || 1, T = L.skel ? 0.7 : 1;
  const rough = L.helm === 'box';
  const pri = MAT(paint(L.p), rough ? 0.85 : 0.7, rough ? 0.3 : 0.9);
  const sec = MAT(paint(L.s), rough ? 0.85 : 0.85, rough ? 0.3 : 0.92);
  const priD = MAT(tone(paint(L.p), -0.22), pri.metal, pri.gloss);
  const under = MAT('#24262c', 0.85, 0.55), deep = MAT('#101115', 0.6, 0.4), chrome = MAT('#b8bec6', 1, 0.95);
  const glow = MAT(L.v || GLOW, 0, 0, 1), nanoGlow = MAT(tone(L.v || GLOW, -0.35), 0, 0, 1);
  const X = x => x * W;

  // ---- torso: undersuit, then plates ----
  const torso = [
    [0.86, 0.095, 0.07, 0], [0.92, 0.14, 0.095, 0], [1.0, 0.152, 0.1, 0], [1.06, 0.138, 0.094, 0.002], [1.14, 0.127, 0.092, 0.006],
    [1.24, 0.136, 0.1, 0.01], [1.34, 0.168, 0.115, 0.012], [1.42, 0.202, 0.128, 0.012], [1.5, 0.216, 0.13, 0.008],
    [1.57, 0.21, 0.12, 0], [1.62, 0.16, 0.095, -0.005], [1.665, 0.065, 0.058, -0.008],
  ].map(([y, rx, rz, dz]) => node([0, y, 0], X(rx), rz, dz));
  sweep(m, torso, under, { sq: 2.3 });
  shell(m, torso, 0, 3.1, pri, { s: 1.06, sq: 2.4 });                     // pelvis + hips
  shell(m, torso, 3.1, 3.5, sec, { s: 1.08, sq: 2.4 });                   // belt
  if (L.skel) {
    for (let t = 4.2; t < 10; t += 0.7) shell(m, torso, t, t + 0.25, pri, { s: 1.05, sq: 2.4 });
  } else {
    shell(m, torso, 5.4, 10.45, pri, { s: 1.06, sq: 2.4 });              // chest + back plate
    for (const k of [-1, 1]) {
      superq(m, { c: [k * X(0.084), 1.47, 0.066], r: [X(0.096), 0.07, 0.078], e1: 0.55, e2: 0.6, mat: pri, rot: [0.1, k * 0.18, k * -0.08] });
      superq(m, { c: [k * X(0.112), 1.185, 0.012], r: [X(0.05), 0.105, 0.088], e1: 0.45, e2: 0.6, mat: pri, rot: [0, k * 0.35, k * 0.1] });  // obliques
      for (let r = 0; r < 3; r++)                                             // six-pack ab plates
        superq(m, { c: [k * 0.044, 1.1 + r * 0.068, 0.084 + r * 0.004], r: [0.042, 0.031, 0.034], e1: 0.32, e2: 0.4, mat: sec, rot: [-0.08, k * 0.32, 0] });
    }
    superq(m, { c: [0, 0.915, 0.075], r: [X(0.05), 0.055, 0.035], e1: 0.45, e2: 0.6, mat: priD, rot: [-0.3, 0, 0] });
  }
  superq(m, { c: [0, 1.43, -0.11], r: [X(0.12), 0.12, 0.05], e1: 0.35, e2: 0.5, mat: priD });       // back pack
  for (const k of [-1, 1]) superq(m, { c: [k * X(0.06), 1.37, -0.155], r: [0.026, 0.055, 0.018], e1: 0.4, e2: 0.6, mat: under });

  // ---- arc reactor ----
  const cz = 0.148, cy = 1.465;
  if (L.core === 'tri') {
    cyl(m, [0, cy, cz - 0.03], [0, cy, cz], 0.058, chrome, { nu: 3, flip: true });
    cyl(m, [0, cy, cz - 0.01], [0, cy, cz + 0.005], 0.042, glow, { nu: 3, flip: true });
  } else if (L.core === 'hex') {
    cyl(m, [0, cy, cz - 0.03], [0, cy, cz], 0.05, chrome, { nu: 6 });
    cyl(m, [0, cy, cz - 0.01], [0, cy, cz + 0.005], 0.036, glow, { nu: 6 });
  } else {
    const r = L.core === 'big' ? 0.075 : 0.04;
    cyl(m, [0, cy, cz - 0.03], [0, cy, cz], r + 0.016, chrome, { nu: 32 });
    cyl(m, [0, cy, cz - 0.02], [0, cy, cz + 0.002], r + 0.006, deep, { nu: 32 });
    cyl(m, [0, cy, cz - 0.01], [0, cy, cz + 0.005], r, glow, { nu: 32 });
  }
  m.anchors.core = [0, cy, cz + 0.005];

  // ---- neck, collar, helmet ----
  sweep(m, [node([0, 1.6, -0.01], 0.055, 0.055), node([0, 1.71, 0], 0.046, 0.05)], under);
  for (const k of [-1, 1]) superq(m, { c: [k * X(0.1), 1.615, -0.01], r: [X(0.075), 0.03, 0.078], e1: 0.55, e2: 0.7, mat: pri, rot: [0, 0, k * -0.3] });
  if (L.helm === 'box') {
    superq(m, { c: [0, 1.785, 0], r: [0.112, 0.15, 0.128], e1: 0.22, e2: 0.28, mat: pri });
    superq(m, { c: [0, 1.805, 0.122], r: [0.05, 0.008, 0.012], e1: 0.3, e2: 0.4, mat: MAT('#ffe9b0', 0, 0, 1) });
    for (const k of [-1, 1]) for (const y of [1.7, 1.86]) superq(m, { c: [k * 0.085, y, 0.124], r: [0.008, 0.008, 0.008], mat: under, nu: 10, nv: 6 });
    for (let i = 0; i < 3; i++) superq(m, { c: [0, 1.7 + i * 0.022, 0.127], r: [0.05, 0.004, 0.006], e1: 0.3, e2: 0.5, mat: deep });
    m.anchors.eye = [0.03, 1.805, 0.135];
  } else {
    m.anchors.eye = helmet(m, [0, 1.785, 0], 1, pri, sec, glow, deep);
  }

  // ---- arms: undersuit sleeve, shoulder caps, bicep and gauntlet plates ----
  for (const k of [-1, 1]) {
    const arm = [
      node([k * X(0.2), 1.56, -0.005], 0.058, 0.062), node([k * X(0.245), 1.505, -0.01], 0.061 * T, 0.066 * T),
      node([k * X(0.258), 1.4, -0.016], 0.057 * T, 0.061 * T), node([k * X(0.266), 1.3, -0.02], 0.049 * T, 0.052 * T),
      node([k * X(0.27), 1.245, -0.02], 0.043, 0.045), node([k * X(0.276), 1.19, -0.006], 0.046 * T, 0.049 * T),
      node([k * X(0.282), 1.11, 0.01], 0.053 * T, 0.055 * T), node([k * X(0.288), 1.03, 0.024], 0.043 * T, 0.045 * T),
      node([k * X(0.29), 0.985, 0.03], 0.035, 0.039),
    ];
    sweep(m, arm, under);
    const fx = L.skel ? 0.78 : 1;
    superq(m, { c: [k * X(0.232), 1.575, 0], r: [X(0.082) * fx, 0.058, 0.092 * fx], e1: 0.75, e2: 0.8, mat: pri, rot: [0, 0, k * -0.42] });
    superq(m, { c: [k * X(0.258), 1.515, 0], r: [X(0.07) * fx, 0.052, 0.082 * fx], e1: 0.7, e2: 0.8, mat: pri, rot: [0, 0, k * -0.2] });
    if (!L.skel) {
      shell(m, arm, 1.5, 3.55, pri, { s: 1.08 });
      shell(m, arm, 4.55, 7.6, pri, { s: 1.09 });
      shell(m, arm, 7.6, 8.0, sec, { s: 1.1 });                                    // wrist cuff
      superq(m, { c: add(at(arm, 3.9).p, [0, 0, -0.035]), r: [0.035, 0.04, 0.022], e1: 0.5, e2: 0.6, mat: sec });  // elbow guard
      superq(m, { c: add(at(arm, 6.2).p, [k * -0.045, 0, 0.012]), r: [0.012, 0.06, 0.03], e1: 0.4, e2: 0.6, mat: sec, rot: [0, 0, k * 0.05] });  // inner forearm panel
    }
    const wr = arm[8].p, palm = add(wr, [k * 0.002, -0.062, 0.008]);
    superq(m, { c: palm, r: [X(0.024), 0.04, 0.04], e1: 0.45, e2: 0.55, mat: pri });
    superq(m, { c: add(palm, [0, -0.054, 0.012]), r: [X(0.022), 0.038, 0.034], e1: 0.5, e2: 0.5, mat: under, rot: [0.3, 0, 0] });
    for (let f = 0; f < 3; f++) superq(m, { c: add(palm, [0, -0.04 - f * 0.018, 0.028 + f * 0.004]), r: [X(0.023), 0.006, 0.014], e1: 0.5, e2: 0.5, mat: pri });
    superq(m, { c: add(palm, [k * -0.018, -0.014, 0.034]), r: [0.011, 0.026, 0.012], e1: 0.5, e2: 0.6, mat: pri, rot: [0.2, 0, k * 0.4] });
    superq(m, { c: add(palm, [k * X(-0.025), 0.002, 0.008]), r: [0.004, 0.016, 0.016], mat: glow, rot: [0, k * 0.45, 0], nu: 18, nv: 10 });
    if (k === 1) m.anchors.palm = add(palm, [-0.03 * W, 0, 0.012]);
    if (L.claws) for (let i = -1; i <= 1; i++) {
      const base = add(palm, [i * 0.016, -0.09, 0.01]);
      limb(m, base, add(base, [k * 0.02 + i * 0.012, -0.3, 0.06]), [[0, 0.008, 0.012], [0.7, 0.006, 0.009], [1, 0.001, 0.002]], sec, { caps: false });
    }
    if (L.nano) shell(m, arm, 5.9, 6.0, nanoGlow, { s: 1.12 });
  }

  // ---- legs: undersuit, thigh and shin plates, knee and shin guards, boots ----
  for (const k of [-1, 1]) {
    const leg = [
      node([k * X(0.088), 0.97, 0], 0.086, 0.09), node([k * X(0.098), 0.88, 0.006], 0.096 * T, 0.102 * T),
      node([k * X(0.104), 0.75, 0.012], 0.086 * T, 0.09 * T), node([k * X(0.108), 0.62, 0.01], 0.068 * T, 0.072 * T),
      node([k * X(0.11), 0.53, 0.012], 0.055, 0.059), node([k * X(0.113), 0.45, -0.006], 0.06 * T, 0.068 * T),
      node([k * X(0.115), 0.36, -0.012], 0.062 * T, 0.072 * T), node([k * X(0.118), 0.24, -0.006], 0.05 * T, 0.055 * T),
      node([k * X(0.12), 0.13, -0.005], 0.042, 0.046),
    ];
    sweep(m, leg, under);
    if (!L.skel) {
      shell(m, leg, 0.3, 3.55, pri, { s: 1.07 });
      shell(m, leg, 4.5, 7.7, pri, { s: 1.08 });
      superq(m, { c: add(at(leg, 5.9).p, [0, 0, 0.062]), r: [X(0.034), 0.11, 0.022], e1: 0.4, e2: 0.6, mat: sec, rot: [-0.05, 0, 0] });                   // shin guard
    }
    superq(m, { c: add(leg[4].p, [0, 0.01, 0.054]), r: [X(0.048), 0.058, 0.03], e1: 0.55, e2: 0.6, mat: sec });                                            // knee cap
    const ank = leg[8].p, x = ank[0];
    sweep(m, [node([x, 0.075, -0.05], 0.062, X(0.05)), node([x, 0.07, 0.03], 0.062, X(0.056)), node([x, 0.055, 0.11], 0.046, X(0.05)), node([x, 0.04, 0.165], 0.028, X(0.032))], pri, { sq: 2.6 });   // boot (runs front-to-back, so radii are height, width)
    superq(m, { c: [x, 0.012, 0.05], r: [X(0.058), 0.012, 0.14], e1: 0.3, e2: 0.6, mat: under });
    superq(m, { c: [x, 0.004, -0.02], r: [0.028, 0.004, 0.036], mat: glow, nu: 18, nv: 8 });
    if (k === -1) m.anchors.foot = [x, 0.03, 0.17];
    if (L.nano) shell(m, leg, 6.4, 6.5, nanoGlow, { s: 1.12 });
  }
  if (L.nano) shell(m, torso, 4.6, 4.7, nanoGlow, { s: 1.12, sq: 2.4 });
  return m;
}

// Hulkbuster: a separate frame, much taller and wider, with a small hunched head
function hulkbuster(L) {
  const m = new Mesh();
  const pri = MAT(paint(L.p), 0.7, 0.88), sec = MAT(paint(L.s), 0.85, 0.9), priD = MAT(tone(paint(L.p), -0.3), 0.7, 0.85);
  const joint = MAT('#2a2c31', 0.9, 0.55), deep = MAT('#111216', 0.6, 0.4), glow = MAT(GLOW, 0, 0, 1);

  loft(m, [[1.12, 0.26, 0.2], [1.2, 0.33, 0.24], [1.3, 0.36, 0.26]].map(([y, rx, rz]) => ({ c: [0, y, 0], rx, rz })), priD, { sq: 2.6 });
  for (let i = 0; i < 3; i++) superq(m, { c: [0, 1.36 + i * 0.1, 0.05], r: [0.3 + i * 0.02, 0.045, 0.2], e1: 0.3, e2: 0.6, mat: sec });
  loft(m, [[1.3, 0.3, 0.22], [1.62, 0.34, 0.24]].map(([y, rx, rz]) => ({ c: [0, y, -0.01], rx, rz })), joint);
  const chest = [[1.6, 0.42, 0.28], [1.75, 0.5, 0.32], [1.92, 0.54, 0.33], [2.08, 0.55, 0.32], [2.2, 0.48, 0.28], [2.28, 0.3, 0.2]];
  loft(m, chest.map(([y, rx, rz]) => ({ c: [0, y, -0.02], rx, rz: rz * 0.88 })), pri, { sq: 4 });
  for (const k of [-1, 1]) superq(m, { c: [k * 0.2, 1.93, 0.12], r: [0.22, 0.16, 0.2], e1: 0.4, e2: 0.5, mat: pri, rot: [0.08, 0, k * -0.1] });
  superq(m, { c: [0, 1.95, -0.25], r: [0.4, 0.3, 0.12], e1: 0.3, e2: 0.5, mat: priD });
  cyl(m, [0, 1.94, 0.3], [0, 1.94, 0.345], 0.1, deep);
  cyl(m, [0, 1.94, 0.32], [0, 1.94, 0.352], 0.078, glow);
  m.anchors.core = [0, 1.94, 0.352];

  // hunched head between the shoulders
  superq(m, { c: [0, 2.28, 0.06], r: [0.26, 0.1, 0.24], e1: 0.35, e2: 0.6, mat: priD });              // collar the head sits in
  m.anchors.eye = helmet(m, [0, 2.47, 0.16], 1.55, pri, sec, glow, MAT('#101115', 0.6, 0.4));

  for (const k of [-1, 1]) {
    superq(m, { c: [k * 0.62, 2.18, 0], r: [0.26, 0.22, 0.28], e1: 0.45, e2: 0.6, mat: pri, rot: [0, 0, k * -0.2] });
    superq(m, { c: [k * 0.66, 2.05, 0], r: [0.22, 0.05, 0.25], e1: 0.35, e2: 0.6, mat: sec, rot: [0, 0, k * -0.2] });
    const sh = [k * 0.68, 2.02, 0], el = [k * 0.78, 1.5, 0.04], wr = [k * 0.8, 0.98, 0.13];
    limb(m, sh, el, [[0, 0.14, 0.15], [0.5, 0.15, 0.16], [1, 0.12, 0.13]], joint);
    superq(m, { c: add(sh, [k * 0.04, -0.24, 0]), r: [0.14, 0.18, 0.16], e1: 0.45, e2: 0.6, mat: sec });
    superq(m, { c: el, r: [0.12, 0.12, 0.13], mat: joint });
    limb(m, el, wr, [[0, 0.16, 0.17], [0.4, 0.21, 0.21], [0.85, 0.19, 0.19], [1, 0.16, 0.16]], pri);
    limb(m, add(el, mul(sub(wr, el), 0.55)), add(el, mul(sub(wr, el), 0.7)), [[0, 0.215, 0.215], [1, 0.205, 0.205]], sec, { caps: false });
    const fist = add(wr, [0, -0.16, 0.02]);
    superq(m, { c: fist, r: [0.15, 0.17, 0.16], e1: 0.4, e2: 0.5, mat: priD });
    for (let i = 0; i < 4; i++) superq(m, { c: add(fist, [k * -0.02, -0.1 + i * 0.05, 0.14]), r: [0.12, 0.022, 0.04], e1: 0.4, e2: 0.6, mat: joint });
    superq(m, { c: add(fist, [k * -0.15, 0, 0.02]), r: [0.006, 0.06, 0.06], mat: glow, nu: 18, nv: 10 });
    if (k === 1) m.anchors.palm = add(fist, [-0.15, 0, 0.04]);
  }
  for (const k of [-1, 1]) {
    const hip = [k * 0.24, 1.15, 0], knee = [k * 0.3, 0.64, 0.04], ank = [k * 0.32, 0.17, -0.02];
    superq(m, { c: hip, r: [0.2, 0.16, 0.22], mat: pri });
    limb(m, hip, knee, [[0, 0.19, 0.21], [0.4, 0.2, 0.21], [1, 0.15, 0.16]], pri);
    superq(m, { c: knee, r: [0.13, 0.12, 0.14], mat: joint });
    superq(m, { c: add(knee, [0, 0, 0.12]), r: [0.12, 0.13, 0.06], e1: 0.4, e2: 0.6, mat: sec });
    limb(m, knee, ank, [[0, 0.15, 0.16], [0.3, 0.17, 0.18, -0.02], [1, 0.13, 0.14]], pri);
    superq(m, { c: add(add(knee, mul(sub(ank, knee), 0.5)), [0, 0, 0.13]), r: [0.1, 0.2, 0.05], e1: 0.35, e2: 0.6, mat: sec });
    const toe = [ank[0], 0.09, ank[2] + 0.08];
    superq(m, { c: toe, r: [0.15, 0.1, 0.27], e1: 0.4, e2: 0.55, mat: priD });
    superq(m, { c: [toe[0], 0.018, toe[2]], r: [0.16, 0.02, 0.28], e1: 0.3, e2: 0.6, mat: joint });
    if (k === -1) m.anchors.foot = [ank[0], 0.05, toe[2] + 0.2];
  }
  return m;
}

// ---------------------------------------------------------------
//  Lab robots (DUM-E, U, Butterfingers): one arm design, three poses / tools
// ---------------------------------------------------------------
function robotModel(id, accent) {
  const m = new Mesh();
  const body = MAT('#4a4e57', 0.75, 0.7), dark = MAT('#1d1e23', 0.85, 0.5), acc = MAT(accent, 0.45, 0.85);
  const chrome = MAT('#d4d7dd', 1, 0.95), rubber = MAT('#121214', 0.1, 0.2), lamp = MAT(tone(accent, 0.35), 0, 0, 1);
  const pose = {
    dume:          { sh: [0, 0.42, 0], el: [0, 1.12, -0.05], wr: [0, 1.02, 0.55], yaw: 0, tool: 'extinguisher' },
    u:             { sh: [0, 0.42, 0], el: [0, 1.2, 0.18], wr: [0, 0.82, 0.6], yaw: 0, tool: 'grip' },
    butterfingers: { sh: [0, 0.42, 0], el: [0, 1.05, -0.2], wr: [0, 1.22, 0.35], yaw: 0, tool: 'open' },
  }[id] || { sh: [0, 0.42, 0], el: [0, 1.1, 0], wr: [0, 0.9, 0.5], tool: 'grip' };

  // base + turret
  cyl(m, [0, 0, 0], [0, 0.05, 0], 0.36, dark, { nu: 40 });
  cyl(m, [0, 0.05, 0], [0, 0.13, 0], 0.31, body, { nu: 40 });
  cyl(m, [0, 0.13, 0], [0, 0.145, 0], 0.315, acc, { nu: 40 });
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; superq(m, { c: [Math.cos(a) * 0.335, 0.04, Math.sin(a) * 0.335], r: [0.014, 0.014, 0.014], mat: chrome, nu: 10, nv: 6 }); }
  cyl(m, [0, 0.145, 0], [0, 0.24, 0], 0.21, dark, { nu: 36 });
  superq(m, { c: [0, 0.36, 0], r: [0.17, 0.15, 0.19], e1: 0.35, e2: 0.4, mat: acc });
  superq(m, { c: [0, 0.36, 0.165], r: [0.11, 0.08, 0.04], e1: 0.3, e2: 0.4, mat: dark });
  superq(m, { c: [0.08, 0.4, 0.19], r: [0.012, 0.012, 0.012], mat: lamp, nu: 12, nv: 8 });
  cyl(m, [-0.19, pose.sh[1], pose.sh[2]], [0.19, pose.sh[1], pose.sh[2]], 0.085, dark, { nu: 30 });
  for (const k of [-1, 1]) cyl(m, [k * 0.19, pose.sh[1], pose.sh[2]], [k * 0.205, pose.sh[1], pose.sh[2]], 0.06, chrome, { nu: 30 });

  // upper arm: twin beams + piston
  const { sh, el, wr } = pose, f1 = frame(sh, el);
  for (const k of [-1, 1]) {
    const o = mul(f1.ax, k * 0.075);
    limb(m, add(sh, o), add(el, o), [[0, 0.03, 0.075], [0.5, 0.028, 0.065], [1, 0.03, 0.06]], body, { sq: 5 });
  }
  const pa = add(add(sh, mul(f1.az, -0.13)), [0, 0.02, 0]), pb = add(sh, mul(sub(el, sh), 0.62));
  cyl(m, pa, add(pa, mul(sub(pb, pa), 0.55)), 0.03, acc);
  cyl(m, add(pa, mul(sub(pb, pa), 0.5)), pb, 0.016, chrome);
  cyl(m, sub(el, [0.14, 0, 0]), add(el, [0.14, 0, 0]), 0.065, dark, { nu: 28 });
  for (const k of [-1, 1]) cyl(m, add(el, [k * 0.14, 0, 0]), add(el, [k * 0.155, 0, 0]), 0.045, acc, { nu: 28 });

  // forearm, wrist, cables
  limb(m, el, wr, [[0, 0.06, 0.06], [0.15, 0.055, 0.055], [1, 0.042, 0.042]], acc, { sq: 3.2 });
  limb(m, add(el, mul(sub(wr, el), 0.2)), add(el, mul(sub(wr, el), 0.7)), [[0, 0.062, 0.062], [1, 0.05, 0.05]], dark, { sq: 3.2, caps: false });
  superq(m, { c: wr, r: [0.055, 0.055, 0.055], mat: dark });
  const cableA = add(sh, [0.11, -0.05, -0.12]), cableB = add(el, [0.1, 0.02, -0.06]);
  limb(m, cableA, add(cableA, mul(sub(cableB, cableA), 0.5)), [[0, 0.012, 0.012], [1, 0.012, 0.012]], rubber, { caps: false });
  limb(m, add(cableA, mul(sub(cableB, cableA), 0.5)), cableB, [[0, 0.012, 0.012], [1, 0.012, 0.012]], rubber, { caps: false });

  // tool: the end effector points along the forearm, bent slightly down
  const dir = norm(add(norm(sub(wr, el)), [0, -0.55, 0])), ft = frame(wr, add(wr, dir));
  const palm = add(wr, mul(dir, 0.08));
  cyl(m, wr, palm, 0.05, body, { nu: 24 });
  cyl(m, palm, add(palm, mul(dir, 0.03)), 0.06, acc, { nu: 24 });
  const tip = add(palm, mul(dir, 0.03));
  const open = pose.tool === 'open' ? 0.05 : 0.02;
  for (const k of [-1, 1]) {
    const a = add(tip, mul(ft.ax, k * open)), b = add(a, add(mul(dir, 0.11), mul(ft.ax, k * (pose.tool === 'open' ? 0.03 : -0.006))));
    limb(m, a, b, [[0, 0.016, 0.03], [1, 0.01, 0.022]], dark, { sq: 4 });
  }
  if (pose.tool === 'extinguisher') {
    const top = add(tip, mul(dir, 0.08)), bot = add(top, [0, -0.38, 0]);
    cyl(m, add(top, [0, -0.04, 0]), bot, 0.07, MAT('#c0221c', 0.35, 0.9), { nu: 30 });
    superq(m, { c: add(top, [0, -0.045, 0]), r: [0.07, 0.03, 0.07], mat: MAT('#c0221c', 0.35, 0.9) });
    cyl(m, add(top, [0, -0.02, 0]), add(top, [0, 0.03, 0]), 0.022, chrome);
    limb(m, add(top, [0, 0.03, 0]), add(top, [0, 0.03, 0.12]), [[0, 0.01, 0.01], [1, 0.008, 0.008]], rubber, { caps: false });
    limb(m, add(top, [0, 0.03, 0.12]), add(top, [0.02, -0.16, 0.17]), [[0, 0.008, 0.008], [1, 0.012, 0.012]], rubber);
  }
  if (id === 'butterfingers') {                       // the wrench it dropped
    const w0 = [0.17, 0.152, 0.12], w1 = [-0.05, 0.152, 0.2];
    limb(m, w0, w1, [[0, 0.01, 0.022], [1, 0.01, 0.022]], chrome, { sq: 4 });
    superq(m, { c: add(w0, [0.03, 0, -0.01]), r: [0.04, 0.012, 0.035], e1: 0.4, e2: 0.6, mat: chrome });
  }
  return m;
}

// ---------------------------------------------------------------
//  WebGL renderer: one hidden context, drawn into any 2D canvas
// ---------------------------------------------------------------
const VS = `
attribute vec3 aP; attribute vec3 aN; attribute vec3 aC; attribute vec3 aM; attribute vec3 aB;
uniform mat4 uMV; uniform mat4 uPr; uniform mat3 uNM;
varying vec3 vN; varying vec3 vC; varying vec3 vM; varying vec3 vB; varying vec3 vV; varying float vY;
void main() {
  vec4 p = uMV * vec4(aP, 1.0);
  vV = p.xyz; vN = uNM * aN; vC = aC; vM = aM; vB = aB; vY = aP.y;
  gl_Position = uPr * p;
}`;
const FS = `
#ifdef GL_OES_standard_derivatives
#extension GL_OES_standard_derivatives : enable
#endif
precision highp float;
varying vec3 vN; varying vec3 vC; varying vec3 vM; varying vec3 vB; varying vec3 vV; varying float vY;
uniform float uWire; uniform float uEmitOnly; uniform float uStrip; uniform float uFloorY;
uniform vec3 uKeyDir; uniform vec3 uKeyCol; uniform vec3 uFillDir; uniform vec3 uFillCol;
uniform vec3 uRimCol; uniform vec3 uAmbTop; uniform vec3 uAmbBot; uniform vec3 uWireCol;

vec3 env(vec3 r) {
  vec3 c = mix(uAmbBot, uAmbTop, smoothstep(-0.35, 0.55, r.y));
  c += vec3(1.0, 0.9, 0.74) * 3.0 * smoothstep(0.86, 0.97, r.y);                            // overhead downlight
  c += vec3(1.0, 0.95, 0.88) * 1.6 * smoothstep(0.86, 0.97, dot(r, normalize(vec3(-0.5, 0.45, 0.74))));  // key softbox
  c += vec3(0.6, 0.66, 0.75) * 0.5 * smoothstep(0.7, 0.95, dot(r, normalize(vec3(0.6, 0.1, 0.8))));      // fill card
  float strip = smoothstep(0.84, 0.96, abs(r.x)) * (1.0 - smoothstep(0.5, 0.85, abs(r.y)));
  c += vec3(0.82, 0.92, 1.0) * 3.2 * uStrip * strip;                                         // bay light strips
  c += vec3(0.07, 0.075, 0.085) * smoothstep(-0.2, 0.8, r.z);                                 // the dim room behind the viewer
  return c;
}

void main() {
  vec3 n = normalize(vN), v = normalize(-vV);
  float metal = vM.x, gloss = vM.y, emit = vM.z;
  if (uWire > 0.5) {
    float e = min(min(vB.x, vB.y), vB.z);
#ifdef GL_OES_standard_derivatives
    float line = 1.0 - smoothstep(0.0, fwidth(e) * 1.5, e);
#else
    float line = 1.0 - smoothstep(0.0, 0.05, e);
#endif
    float f = pow(1.0 - abs(dot(n, v)), 2.0);
    float a = clamp(line * 0.85 + f * 0.4 + 0.05 + emit * 0.8, 0.0, 1.0);
    vec3 col = uWireCol * (line + f * 0.7 + 0.15) + emit * vec3(0.7, 0.95, 1.0);
    gl_FragColor = vec4(min(col, 1.0) * a, a);
    return;
  }
  if (emit > 0.5) { gl_FragColor = vec4(min(vC * 1.05 + 0.08, 1.0), 1.0); return; }
  if (uEmitOnly > 0.5) { gl_FragColor = vec4(0.0); return; }

  vec3 base = pow(vC, vec3(2.2));
  float NoV = max(dot(n, v), 0.0);
  vec3 r = reflect(-v, n);
  float fres = 0.04 + 0.96 * pow(1.0 - NoV, 5.0);
  vec3 L1 = normalize(uKeyDir), L2 = normalize(uFillDir);
  float d1 = max(dot(n, L1), 0.0), d2 = max(dot(n, L2), 0.0);
  vec3 amb = mix(uAmbBot, uAmbTop, 0.5 + 0.5 * n.y);
  float occ = mix(0.55, 1.0, smoothstep(uFloorY, uFloorY + 0.35, vY));                         // darker near the floor
  vec3 diffuse = base * (uKeyCol * d1 + uFillCol * d2 + amb) * occ;
  float shin = mix(10.0, 220.0, gloss * gloss);
  float norm = (shin + 8.0) / 40.0;
  vec3 spec = (uKeyCol * pow(max(dot(n, normalize(L1 + v)), 0.0), shin) + uFillCol * pow(max(dot(n, normalize(L2 + v)), 0.0), shin)) * norm;
  vec3 E = env(r) * occ;
  vec3 metalCol = base * (E * 1.25 + spec * 0.8) + diffuse * 0.35;
  vec3 dielec = diffuse + (E * fres + spec * 0.5) * gloss;
  vec3 col = mix(dielec, metalCol, metal);
  col += (E * fres * 0.55 + spec * 0.18) * gloss * metal;                                      // clear coat
  col += uRimCol * pow(1.0 - NoV, 4.0) * (0.3 + 0.7 * gloss);
  col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);     // ACES tone curve
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;

const LIGHTS = {
  bay: {        // alcove: warm downlight overhead, white strips either side
    uKeyDir: [0.05, 0.85, 0.5], uKeyCol: [1.5, 1.32, 1.08], uFillDir: [0, -0.1, 1], uFillCol: [0.12, 0.13, 0.16],
    uRimCol: [0.6, 0.7, 0.82], uAmbTop: [0.05, 0.05, 0.06], uAmbBot: [0.012, 0.012, 0.015], uStrip: 1,
  },
  studio: {     // inspection stage: warm key, cool fill, cyan rim
    uKeyDir: [-0.55, 0.6, 0.65], uKeyCol: [1.6, 1.42, 1.2], uFillDir: [0.75, 0.15, 0.5], uFillCol: [0.22, 0.3, 0.42],
    uRimCol: [0.35, 0.72, 0.9], uAmbTop: [0.06, 0.06, 0.07], uAmbBot: [0.012, 0.012, 0.015], uStrip: 0.55,
  },
};

let gl = null, prog = null, loc = {}, idx32 = false;

function init() {
  if (gl) return true;
  if (gl === false) return false;
  try {
    const cv = document.createElement('canvas');
    const g = cv.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!g) throw new Error('no webgl');
    g.getExtension('OES_standard_derivatives');
    idx32 = !!g.getExtension('OES_element_index_uint');
    const sh = (type, src) => {
      const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s));
      return s;
    };
    const p = g.createProgram();
    g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
    gl = g; prog = p;
    ['aP', 'aN', 'aC', 'aM', 'aB'].forEach(n => { loc[n] = g.getAttribLocation(p, n); });
    ['uMV', 'uPr', 'uNM', 'uWire', 'uEmitOnly', 'uStrip', 'uFloorY', 'uKeyDir', 'uKeyCol', 'uFillDir', 'uFillCol', 'uRimCol', 'uAmbTop', 'uAmbBot', 'uWireCol']
      .forEach(n => { loc[n] = g.getUniformLocation(p, n); });
    return true;
  } catch (e) {
    console.warn('Forge: WebGL unavailable, using flat figures.', e);
    gl = false;
    return false;
  }
}

// GPU buffers, made on first draw; the wire version expands triangles to carry barycentrics
function upload(mesh, wire) {
  const key = wire ? 'gpuWire' : 'gpu';
  if (mesh[key]) return mesh[key];
  let buf;
  if (!wire) {
    const vbo = gl.createBuffer(), ibo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.v), gl.STATIC_DRAW);
    const big = mesh.count > 65535;
    if (big && !idx32) return null;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big ? new Uint32Array(mesh.idx) : new Uint16Array(mesh.idx), gl.STATIC_DRAW);
    buf = { vbo, ibo, n: mesh.idx.length, type: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, stride: 48 };
  } else {
    const out = new Float32Array(mesh.idx.length * 15), BARY = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (let t = 0; t < mesh.idx.length / 3; t++) {
      const sk = mesh.skip[t];
      for (let k = 0; k < 3; k++) {
        const vi = mesh.idx[t * 3 + k] * 12, o = (t * 3 + k) * 15;
        for (let q = 0; q < 12; q++) out[o + q] = mesh.v[vi + q];
        const b = BARY[k].slice(); b[sk] += 1;           // suppress the quad's diagonal edge
        out[o + 12] = b[0]; out[o + 13] = b[1]; out[o + 14] = b[2];
      }
    }
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, out, gl.STATIC_DRAW);
    buf = { vbo, n: mesh.idx.length, stride: 60 };
  }
  mesh[key] = buf;
  return buf;
}

function release(mesh) {
  if (!gl || !mesh) return;
  for (const key of ['gpu', 'gpuWire']) {
    const b = mesh[key];
    if (!b) continue;
    gl.deleteBuffer(b.vbo); if (b.ibo) gl.deleteBuffer(b.ibo);
    mesh[key] = null;
  }
}

// camera: rotate the model (yaw, pitch) about its pivot, then view from (0, camY, dist) looking down -z
function matrices(o) {
  const cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), cp = Math.cos(o.pitch), sp = Math.sin(o.pitch);
  // R = Rx(pitch) * Ry(yaw)
  const R = [
    [cy, 0, sy],
    [sp * sy, cp, -sp * cy],
    [-cp * sy, sp, cp * cy],
  ];
  // p_view = R * (p - pivot) + pivot - (0, camY, dist)
  const pv = o.pivot;
  const mv = new Float32Array([
    R[0][0], R[1][0], R[2][0], 0,
    R[0][1], R[1][1], R[2][1], 0,
    R[0][2], R[1][2], R[2][2], 0,
    -dot(R[0], pv) + pv[0], -dot(R[1], pv) + pv[1] - o.camY, -dot(R[2], pv) + pv[2] - o.dist, 1,
  ]);
  const nm = new Float32Array([R[0][0], R[1][0], R[2][0], R[0][1], R[1][1], R[2][1], R[0][2], R[1][2], R[2][2]]);
  const f = o.focal, a = o.w / o.h, near = 0.1, far = 60;
  const pr = new Float32Array([f / a, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
  const project = p => {
    const q = [mv[0] * p[0] + mv[4] * p[1] + mv[8] * p[2] + mv[12], mv[1] * p[0] + mv[5] * p[1] + mv[9] * p[2] + mv[13], mv[2] * p[0] + mv[6] * p[1] + mv[10] * p[2] + mv[14]];
    const z = -q[2];
    return [o.w / 2 + (f / a) * q[0] / z * o.w / 2, o.h / 2 - f * q[1] / z * o.h / 2, z];
  };
  return { mv, nm, pr, project };
}

function setVec(name, v) { gl.uniform3f(loc[name], v[0], v[1], v[2]); }

function pass(buf, wire, M, lights, opts) {
  gl.useProgram(prog);
  gl.uniformMatrix4fv(loc.uMV, false, M.mv);
  gl.uniformMatrix4fv(loc.uPr, false, M.pr);
  gl.uniformMatrix3fv(loc.uNM, false, M.nm);
  gl.uniform1f(loc.uWire, wire ? 1 : 0);
  gl.uniform1f(loc.uEmitOnly, opts.emitOnly ? 1 : 0);
  gl.uniform1f(loc.uStrip, lights.uStrip);
  gl.uniform1f(loc.uFloorY, opts.floorY || 0);
  ['uKeyDir', 'uKeyCol', 'uFillDir', 'uFillCol', 'uRimCol', 'uAmbTop', 'uAmbBot'].forEach(k => setVec(k, lights[k]));
  setVec('uWireCol', opts.wireCol || [0.94, 0.72, 0.13]);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf.vbo);
  const attr = (n, size, off) => { gl.enableVertexAttribArray(loc[n]); gl.vertexAttribPointer(loc[n], size, gl.FLOAT, false, buf.stride, off); };
  attr('aP', 3, 0); attr('aN', 3, 12); attr('aC', 3, 24); attr('aM', 3, 36);
  if (wire) attr('aB', 3, 48);
  else { gl.disableVertexAttribArray(loc.aB); gl.vertexAttrib3f(loc.aB, 1, 1, 1); }
  if (wire) gl.drawArrays(gl.TRIANGLES, 0, buf.n);
  else { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.ibo); gl.drawElements(gl.TRIANGLES, buf.n, buf.type, 0); }
}

/* Draw a mesh into a 2D canvas.
   o.ppm      pixels per metre at the pivot (fixed scale, used for the wall so sizes compare)
   o.fit      fraction of the canvas to fill instead of a fixed scale
   o.footPx   distance from the canvas bottom to the feet (fixed-scale mode)
   o.yaw / o.pitch, o.light ('bay' | 'studio'), o.wire, o.glow (px), o.shadow
   Returns a project(point) function in canvas pixels, for callouts. */
function draw(canvas, mesh, o = {}) {
  if (!init()) return null;
  const w = canvas.width, h = canvas.height;
  if (!w || !h) return null;
  const glc = gl.canvas;
  if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; }
  const b = mesh.box || (mesh.box = mesh.bounds());
  const height = b.hi[1] - b.lo[1], dist = 9, wire = !!o.wire;
  let ppm, camY;
  if (o.ppm) {
    ppm = o.ppm;
    camY = (h / 2 - (o.footPx || 0)) / ppm + b.lo[1];
  } else {
    const fit = o.fit || 0.82;
    ppm = Math.min(h * fit / height, w * fit / (2 * b.rh));
    camY = b.lo[1] + height / 2 + (o.lift || 0) * height;
  }
  const focal = 2 * ppm * dist / h;
  const pivot = [0, b.lo[1] + height / 2, 0];
  const M = matrices({ yaw: o.yaw || 0, pitch: o.pitch || 0, pivot, camY, dist, focal, w, h });

  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  gl.disable(gl.CULL_FACE);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const lights = LIGHTS[o.light || 'bay'];
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  if (o.shadow !== false && !wire) {                  // contact shadow under the feet
    const f = M.project([0, b.lo[1], 0]), rx = (b.hi[0] - b.lo[0]) * ppm * 0.62;
    const g = ctx.createRadialGradient(f[0], f[1], 0, f[0], f[1], rx);
    g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.translate(f[0], f[1]); ctx.scale(1, 0.16); ctx.translate(-f[0], -f[1]);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f[0], f[1], rx, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }

  const buf = upload(mesh, wire);
  if (!buf) return null;
  if (wire) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
  pass(buf, wire, M, lights, { floorY: b.lo[1], wireCol: o.wireCol });
  ctx.drawImage(glc, 0, 0);

  if (o.glow && !wire) {                              // bloom: blurred emissive-only pass added on top
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    pass(buf, false, M, lights, { emitOnly: true, floorY: b.lo[1] });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if ('filter' in ctx) {
      ctx.filter = `blur(${o.glow}px)`; ctx.drawImage(glc, 0, 0);
      ctx.filter = `blur(${o.glow * 3}px)`; ctx.globalAlpha = 0.8; ctx.drawImage(glc, 0, 0);
    }
    ctx.restore();
  }
  return M.project;
}

// ---------------------------------------------------------------
//  Public API
// ---------------------------------------------------------------
const meshCache = new Map();
function cached(key, make) {
  if (!meshCache.has(key)) { const m = make(); m.box = m.bounds(); meshCache.set(key, m); }
  return meshCache.get(key);
}

// scale a mesh about the origin (used for the per-suit sc factor)
function scaled(m, s) {
  if (s === 1) return m;
  for (let i = 0; i < m.v.length; i += 12) { m.v[i] *= s; m.v[i + 1] *= s; m.v[i + 2] *= s; }
  for (const k in m.anchors) m.anchors[k] = mul(m.anchors[k], s);
  return m;
}

// Drag-to-rotate viewer for a canvas: auto-turns until the user grabs it.
function viewer(canvas, getMesh, o = {}) {
  const st = { yaw: o.yaw || 0.5, pitch: o.pitch || 0.08, drag: null, idle: 0, alive: true, visible: true, last: 0 };
  const dpr = Math.min(2, global.devicePixelRatio || 1);
  const size = () => {
    const r = canvas.getBoundingClientRect();
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
  };
  const frame = t => {
    if (!st.alive) return;
    requestAnimationFrame(frame);
    if (!st.visible) return;
    const dt = Math.min(0.05, (t - (st.last || t)) / 1000); st.last = t;
    if (!st.drag && t > st.idle && !o.still) st.yaw += dt * (o.spin || 0.35);
    size();
    const mesh = getMesh();
    if (!mesh) return;
    const project = draw(canvas, mesh, { ...o.draw, yaw: st.yaw, pitch: st.pitch, wire: !!(o.wire && o.wire()) });
    if (o.after && project) o.after(canvas.getContext('2d'), project, mesh, dpr);
  };
  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', e => { st.drag = [e.clientX, e.clientY, st.yaw, st.pitch]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!st.drag) return;
    st.yaw = st.drag[2] + (e.clientX - st.drag[0]) * 0.012;
    st.pitch = Math.max(-0.5, Math.min(0.6, st.drag[3] + (e.clientY - st.drag[1]) * 0.006));
  });
  const up = () => { st.drag = null; st.idle = performance.now() + 2500; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  if ('IntersectionObserver' in global) new IntersectionObserver(es => { st.visible = es[0].isIntersecting; }).observe(canvas);
  requestAnimationFrame(frame);
  return { stop() { st.alive = false; }, state: st, nudge(d) { st.yaw += d; st.idle = performance.now() + 2500; } };
}

global.Forge = {
  available: () => init(),
  suit(key, look) { return cached('suit:' + key, () => scaled(suitModel(look), look.sc || 1)); },
  robot(id, accent) { return cached('robot:' + id, () => robotModel(id, accent)); },
  draw, viewer, release,
};
})(window);
