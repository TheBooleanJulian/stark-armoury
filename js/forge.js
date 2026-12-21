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

// ---------------------------------------------------------------
//  Body parts: a smooth surface around an axis, with armour plates fitted onto it
// ---------------------------------------------------------------
const PI = Math.PI, FRONT = PI / 2, BACK = 3 * PI / 2;
const G = (x, s) => Math.exp(-(x * x) / (s * s));

// Catmull-Rom through keyframes [t, a, b, ...]; returns t -> [a, b, ...]
function curve(keys) {
  const n = keys.length;
  return t => {
    let i = 0;
    while (i < n - 2 && t > keys[i + 1][0]) i++;
    const k0 = keys[Math.max(i - 1, 0)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(i + 2, n - 1)];
    const u = Math.max(0, Math.min(1, (t - k1[0]) / ((k2[0] - k1[0]) || 1))), u2 = u * u, u3 = u2 * u, out = [];
    for (let j = 1; j < k1.length; j++) {
      const p0 = k0[j], p1 = k1[j], p2 = k2[j], p3 = k3[j];
      out.push(0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (3 * p1 - p0 - 3 * p2 + p3) * u3));
    }
    return out;
  };
}

// A body part along a -> b. keys rows: [t, side radius, front radius, back radius, squareness].
// th runs round the axis: th = PI/2 faces the front (+az). bump(th, t) swells the surface (pecs, calves).
function part(a, b, keys, o = {}) {
  const f = o.frame || frame(a, b), d = sub(b, a);
  const sec = curve(keys.map(k => (k.length > 4 ? k : [...k, o.sq || 2.2])));
  const C = t => add(a, mul(d, t));
  const P = (th, t) => {
    t = Math.max(0, Math.min(1, t));
    const [rx, rf, rb, sq] = sec(t), e = 2 / sq, cs = Math.cos(th), sn = Math.sin(th);
    const k = 1 + (o.bump ? o.bump(th, t) : 0);
    return add(C(t), add(mul(f.ax, rx * spow(cs, e) * k), mul(f.az, (sn >= 0 ? rf : rb) * spow(sn, e) * k)));
  };
  return { P, C, f, len: len(d), r: t => sec(Math.max(0, Math.min(1, t)))[0] };
}
const scaleKeys = (keys, s, sx = s) => keys.map(([t, a, b, c, q]) => (q ? [t, a * sx, b * s, c * s, q] : [t, a * sx, b * s, c * s]));

// outward surface normal of a part
function sN(S, th, t) {
  const h = 1e-3, p = S.P(th, t), out = sub(p, S.C(t));
  let n = cross(sub(S.P(th + h, t), S.P(th - h, t)), sub(S.P(th, Math.min(1, t + h)), S.P(th, Math.max(0, t - h))));
  if (len(n) < 1e-12) n = out;
  if (dot(n, out) < 0) n = mul(n, -1);
  return norm(n);
}
const on = (S, th, t, lift = 0) => { const n = sN(S, th, t); return { p: add(S.P(th, t), mul(n, lift)), n }; };
const aim = n => [-Math.asin(Math.max(-1, Math.min(1, n[1]))), Math.atan2(n[0], n[2]), 0];   // superq rot: local +z -> n

// A patch of a part's surface, lifted off by `off`, with bevelled edges that drop back to the surface,
// so a plate shows its thickness and the dark undersuit shows as a thin seam between plates.
// u: [u0, u1] or t -> [u0, u1] (omit for a full wrap); t: [t0, t1].
function patch(m, S, mat, o = {}) {
  const [t0, t1] = o.t || [0, 1], off = o.off || 0, full = !o.u;
  const U = typeof o.u === 'function' ? o.u : () => o.u;
  const nu = o.nu || (full ? 32 : 20), nv = o.nv || Math.max(4, Math.ceil((t1 - t0) * S.len * 90));
  const rim = off > 0;
  const ramp = (a, b, e, cnt) => {                    // [param, weight] rows with a bevel at each end
    const r = [];
    if (rim) r.push([a, 0], [a + e, 0.82]);
    const a2 = rim ? a + 2.2 * e : a, b2 = rim ? b - 2.2 * e : b, n = rim ? Math.max(2, Math.round(cnt * (b2 - a2) / (b - a))) : cnt;
    for (let i = 0; i <= n; i++) r.push([a2 + (b2 - a2) * i / n, 1]);
    if (rim) r.push([b - e, 0.82], [b, 0]);
    return r;
  };
  const rows = ramp(t0, t1, Math.min(0.12 * (t1 - t0), 0.0032 / S.len), nv);
  let cols;
  if (full) { cols = []; for (let j = 0; j <= nu; j++) cols.push([j / nu, 1]); }
  else {
    const [a, b] = U((t0 + t1) / 2), arc = Math.abs(b - a) * S.r((t0 + t1) / 2) || 0.01;
    cols = ramp(0, 1, Math.min(0.12, 0.0032 / arc), nu);
  }
  const B = [], Q = rows.map(([t, wt]) => {
    const [u0, u1] = full ? [0, 2 * PI] : U(t), nrow = [];
    const row = cols.map(([s, ws]) => {
      const th = u0 + (u1 - u0) * s, n = sN(S, th, t);
      nrow.push(n);
      return add(S.P(th, t), mul(n, off * Math.min(wt, ws)));
    });
    B.push(nrow);
    return row;
  });
  const nc = cols.length, N = Q.map((row, i) => row.map((q, j) => {
    const jl = full ? (j - 1 + nu) % nu : Math.max(j - 1, 0), jr = full ? (j + 1) % nu : Math.min(j + 1, nc - 1);
    const il = Math.max(i - 1, 0), ir = Math.min(i + 1, Q.length - 1);
    let n = cross(sub(row[jr], row[jl]), sub(Q[ir][j], Q[il][j]));
    if (len(n) < 1e-12) n = B[i][j];
    if (dot(n, B[i][j]) < 0) n = mul(n, -1);
    return norm(n);
  }));
  m.grid(Q, N, mat);
}

// ---------------------------------------------------------------
//  Paint layouts: which colour each armour zone takes.
//  p = primary, s = secondary, d = darker primary, k = undersuit, or a hex colour.
// ---------------------------------------------------------------
const SCHEMES = {
  classic: { face: 's', bicep: 's', thigh: 's', back: 'd', belt: 'd', neck: 'd', pelvis: 'd' },          // Mk III-style: gold face, biceps and thighs
  trim:    { face: 's', knee: 's', cuff: 's', collar: 's', belt: 's', panel: 's', back: 'd', neck: 'd' },
  mono:    { face: 's', back: 'd', belt: 'd', neck: 'd', knee: 's', cuff: 's' },
};

// The helmet: a head-shaped shell with the faceplate fitted over its front. Returns the eye position.
function ironHead(m, c, S, mat) {
  const H = part(add(c, [0, -0.11 * S, 0]), add(c, [0, 0.165 * S, 0]), [
    [0, 0.03, 0.04, 0.03], [0.04, 0.058, 0.084, 0.06], [0.15, 0.076, 0.104, 0.084], [0.32, 0.088, 0.114, 0.1],
    [0.48, 0.095, 0.116, 0.112], [0.62, 0.098, 0.114, 0.12], [0.76, 0.092, 0.103, 0.115], [0.88, 0.074, 0.084, 0.096],
    [0.96, 0.045, 0.05, 0.06], [1, 0.004, 0.005, 0.006],
  ].map(([t, a, b, d]) => [t, a * S, b * S, d * S, 2.35]));
  patch(m, H, mat.cranium, { nv: 30 });
  const hw = curve([[0.03, 0.42], [0.15, 0.74], [0.32, 0.92], [0.5, 1.04], [0.62, 1.0], [0.7, 0.66], [0.8, 0.05]]);
  patch(m, H, mat.face, { t: [0.03, 0.8], u: t => { const w = hw(t)[0]; return [FRONT - w, FRONT + w]; }, off: 0.005 * S, nu: 26, nv: 34 });
  let eye;
  for (const k of [-1, 1]) {
    const e = on(H, FRONT - k * 0.37, 0.485, 0.0075 * S), re = aim(e.n);
    superq(m, { c: e.p, r: [0.026 * S, 0.0052 * S, 0.0042 * S], e1: 0.22, e2: 0.3, mat: mat.glow, rot: [re[0], re[1], k * 0.26] });
    if (k === 1) eye = e.p;
    const q = on(H, FRONT - k * 0.47, 0.28, 0.0062 * S), rq = aim(q.n);              // cheek lines
    superq(m, { c: q.p, r: [0.0018 * S, 0.022 * S, 0.003 * S], e1: 0.3, e2: 0.4, mat: mat.deep, rot: [rq[0], rq[1], -k * 0.2] });
    const a = on(H, k > 0 ? 0 : PI, 0.5, 0.003 * S);                                   // ear discs
    superq(m, { c: a.p, r: [0.006 * S, 0.03 * S, 0.03 * S], e1: 0.9, e2: 0.35, mat: mat.ear, nu: 20, nv: 10 });
  }
  const mo = on(H, FRONT, 0.19, 0.0064 * S);                                              // mouth slit
  superq(m, { c: mo.p, r: [0.026 * S, 0.0024 * S, 0.003 * S], e1: 0.3, e2: 0.4, mat: mat.deep, rot: aim(mo.n) });
  return eye;
}

function suitModel(L) {
  if (L.build === 'hulk' || L.build === 'bulk') return hulkbuster(L);
  const m = new Mesh();
  const rough = L.helm === 'box', OFF = rough ? 1.6 : 1;    // Mk I: thick, crude plating
  const W = BUILD_W[L.build] || 1, WL = (0.5 + 0.5 * W) * (rough ? 1.12 : 1);   // W widens the frame, WL thickens the limbs
  const pri = MAT(paint(L.p), rough ? 0.85 : 0.72, rough ? 0.3 : 0.9);
  const sec = MAT(paint(L.s), 0.85, rough ? 0.3 : 0.92);
  const priD = MAT(tone(paint(L.p), -0.25), pri.metal, pri.gloss);
  const under = MAT('#1d1f24', 0.85, 0.5), deep = MAT('#0c0d10', 0.6, 0.4), chrome = MAT('#b8bec6', 1, 0.95);
  const glow = MAT(L.v || GLOW, 0, 0, 1), nanoGlow = MAT(tone(L.v || GLOW, -0.35), 0, 0, 1);
  const scheme = SCHEMES[L.scheme || 'classic'], zm = {};
  const Z = zone => {
    if (zm[zone]) return zm[zone];
    const v = (L.z && L.z[zone]) || scheme[zone] || 'p';
    return (zm[zone] = v === 'p' ? pri : v === 's' ? sec : v === 'd' ? priD : v === 'k' ? under
      : MAT(paint(v), 0.85, rough ? 0.3 : 0.92));
  };
  // a plate in a zone; the Bones suit keeps only thin ribs of each plate
  const plate = (S, zone, o) => {
    o = { ...o, off: (o.off || 0.008) * OFF };
    if (!L.skel) return patch(m, S, Z(zone), o);
    const [a, b] = o.t || [0, 1], n = Math.max(1, Math.round((b - a) * S.len / 0.055));
    for (let i = 0; i < n; i++) { const s = a + (b - a) * i / n; patch(m, S, Z(zone), { ...o, t: [s, s + (b - a) / n * 0.38] }); }
  };

  // ---- torso ----
  const y0 = 0.8, yL = 0.88, ty = y => (y - y0) / yL;
  const TO = part([0, y0, 0], [0, y0 + yL, 0], scaleKeys([
    [ty(0.8), 0.03, 0.03, 0.03], [ty(0.84), 0.1, 0.075, 0.085], [ty(0.9), 0.152, 0.094, 0.11], [ty(0.98), 0.158, 0.097, 0.106],
    [ty(1.05), 0.142, 0.097, 0.094], [ty(1.12), 0.13, 0.099, 0.089], [ty(1.2), 0.138, 0.106, 0.091], [ty(1.28), 0.16, 0.12, 0.096],
    [ty(1.36), 0.188, 0.133, 0.102], [ty(1.44), 0.204, 0.138, 0.107], [ty(1.51), 0.208, 0.131, 0.108], [ty(1.57), 0.196, 0.11, 0.104],
    [ty(1.62), 0.168, 0.094, 0.096], [ty(1.665), 0.112, 0.082, 0.084], [ty(1.69), 0.04, 0.04, 0.04],
  ], 1, W), {
    sq: 2.35,
    bump: (th, t) => {
      const y = y0 + t * yL;
      return 0.08 * (G(th - (FRONT + 0.5), 0.42) + G(th - (FRONT - 0.5), 0.42)) * G(y - 1.45, 0.075)    // pecs
        - 0.03 * G(th - FRONT, 0.14) * G(y - 1.42, 0.11)                                                // sternum line
        + 0.05 * (G(th - (BACK + 0.5), 0.4) + G(th - (BACK - 0.5), 0.4)) * G(y - 1.47, 0.08);          // shoulder blades
    },
  });
  patch(m, TO, under, { nv: 70 });
  const span = (y1, y2) => [ty(y1), ty(y2)];
  const fr = (a, b) => [FRONT + a, FRONT + b];
  const chestW = curve([[ty(1.3), 1.32], [ty(1.45), 1.45], [ty(1.56), 1.32], [ty(1.61), 0.92]]);
  if (L.skel) {
    plate(TO, 'chest', { t: span(1.3, 1.61), u: t => { const w = chestW(t)[0]; return [FRONT - w, FRONT + w]; } });
  } else {
    plate(TO, 'chest', { t: span(1.3, 1.61), u: t => { const w = chestW(t)[0]; return [FRONT - w, FRONT + w]; }, nu: 40 });
  }
  plate(TO, 'back', { t: span(1.27, 1.62), u: [BACK - 1.42, BACK + 1.42], nu: 30 });
  for (const k of [-1, 1]) {
    plate(TO, 'back', { t: span(1.36, 1.56), u: k > 0 ? [BACK + 0.14, BACK + 0.68] : [BACK - 0.68, BACK - 0.14], off: 0.017 });  // flight flaps
    plate(TO, 'side', { t: span(1.075, 1.295), u: k > 0 ? fr(0.95, 1.78) : fr(-1.78, -0.95) });
    plate(TO, 'hip', { t: span(0.875, 0.99), u: k > 0 ? fr(0.62, 1.9) : fr(-1.9, -0.62) });
  }
  // abdomen: horizontal bands, each a little narrower going down
  plate(TO, 'abs', { t: span(1.232, 1.3), u: fr(-0.9, 0.9), nu: 26 });
  plate(TO, 'abs', { t: span(1.164, 1.226), u: fr(-0.84, 0.84), nu: 26 });
  plate(TO, 'abs', { t: span(1.096, 1.158), u: fr(-0.78, 0.78), nu: 26 });
  plate(TO, 'back', { t: span(1.075, 1.26), u: [BACK - 1.32, BACK + 1.32] });
  plate(TO, 'belt', { t: span(1.0, 1.068), off: 0.009 });
  plate(TO, 'pelvis', { t: span(0.82, 0.99), u: fr(-0.56, 0.56) });
  plate(TO, 'pelvis', { t: span(0.84, 0.99), u: [BACK - 1.05, BACK + 1.05] });
  plate(TO, 'collar', { t: span(1.615, 1.68), off: 0.006 });

  // ---- arc reactor, set into the chest plate ----
  const cy = 1.455, rc = on(TO, FRONT, ty(cy), 0.008 * OFF), cz = rc.p[2];
  if (L.core === 'tri') {
    cyl(m, [0, cy, cz - 0.03], [0, cy, cz + 0.002], 0.06, chrome, { nu: 3, flip: true });
    cyl(m, [0, cy, cz - 0.01], [0, cy, cz + 0.006], 0.044, glow, { nu: 3, flip: true });
  } else if (L.core === 'rect' || L.core === 'bar') {     // upright or horizontal rectangle
    const [w, h] = L.core === 'rect' ? [0.026, 0.05] : [0.06, 0.024];
    cyl(m, [0, cy, cz - 0.03], [0, cy, cz + 0.002], w + 0.012, chrome, { rz: h + 0.012, sq: 8 });
    cyl(m, [0, cy, cz - 0.01], [0, cy, cz + 0.006], w, glow, { rz: h, sq: 8 });
  } else if (L.core === 'hex' || L.core === 'heart') {
    cyl(m, [0, cy, cz - 0.03], [0, cy, cz + 0.002], 0.05, chrome, { nu: 6 });
    cyl(m, [0, cy, cz - 0.01], [0, cy, cz + 0.006], 0.036, glow, { nu: 6 });
  } else if (L.core === 'pent') {
    cyl(m, [0, cy, cz - 0.03], [0, cy, cz + 0.002], 0.052, chrome, { nu: 5, flip: true });
    cyl(m, [0, cy, cz - 0.01], [0, cy, cz + 0.006], 0.038, glow, { nu: 5, flip: true });
  } else {
    const r = L.core === 'big' ? 0.07 : 0.04;
    cyl(m, [0, cy, cz - 0.03], [0, cy, cz + 0.003], r + 0.014, chrome, { nu: 32 });
    cyl(m, [0, cy, cz - 0.02], [0, cy, cz + 0.004], r + 0.005, deep, { nu: 32 });
    cyl(m, [0, cy, cz - 0.01], [0, cy, cz + 0.006], r, glow, { nu: 32 });
  }
  m.anchors.core = [0, cy, cz + 0.006];

  // ---- neck and helmet ----
  const NK = part([0, 1.6, -0.014], [0, 1.705, 0.0], [[0, 0.075, 0.075, 0.075], [0.5, 0.064, 0.066, 0.066], [1, 0.062, 0.064, 0.062]]);
  patch(m, NK, under);
  plate(NK, 'neck', { t: [0.42, 0.58], off: 0.005 }); plate(NK, 'neck', { t: [0.64, 0.8], off: 0.005 });
  if (rough) {
    const hc = [0, 1.815, 0.0];
    superq(m, { c: hc, r: [0.112, 0.148, 0.128], e1: 0.22, e2: 0.28, mat: pri });
    superq(m, { c: add(hc, [0, 0.02, 0.122]), r: [0.05, 0.008, 0.012], e1: 0.3, e2: 0.4, mat: MAT('#ffe9b0', 0, 0, 1) });
    for (const k of [-1, 1]) for (const y of [-0.085, 0.075]) superq(m, { c: add(hc, [k * 0.085, y, 0.124]), r: [0.008, 0.008, 0.008], mat: under, nu: 10, nv: 6 });
    for (let i = 0; i < 3; i++) superq(m, { c: add(hc, [0, -0.085 + i * 0.022, 0.127]), r: [0.05, 0.004, 0.006], e1: 0.3, e2: 0.5, mat: deep });
    m.anchors.eye = add(hc, [0.03, 0.02, 0.135]);
  } else {
    m.anchors.eye = ironHead(m, [0, 1.781, 0.018], L.build === 'slim' ? 1.06 : 1.1, { cranium: Z('cranium'), face: Z('face'), ear: Z('ear'), glow, deep });
  }

  // ---- arms (relaxed A-pose) ----
  for (const k of [-1, 1]) {
    const X = x => k * x * W, outer = k > 0 ? PI : 0;   // the limb frames put th = 0 towards -x
    const Sh = [X(0.205), 1.535, -0.012], El = [X(0.274), 1.218, -0.03], Wr = [X(0.326), 0.952, 0.012];
    const big = L.arms === 'hammer' || (L.arms === 'left' && k > 0), fa = big ? 1.8 : 1;
    const UA = part(add(Sh, [0, 0.04, 0]), El, scaleKeys([[0, 0.062, 0.064, 0.064], [0.2, 0.064, 0.067, 0.064], [0.55, 0.057, 0.063, 0.057], [0.85, 0.05, 0.052, 0.05], [1, 0.046, 0.047, 0.046]], WL));
    patch(m, UA, under);
    plate(UA, 'bicep', { t: [0.18, 0.84], off: 0.007 });
    superq(m, { c: El, r: [0.047 * WL, 0.047 * WL, 0.047 * WL], mat: under });
    const D = part([X(0.16), 1.63, -0.012], [X(0.292), 1.44, -0.012], scaleKeys([[0, 0.02, 0.02, 0.02], [0.12, 0.058, 0.068, 0.068], [0.36, 0.083, 0.095, 0.093], [0.66, 0.081, 0.091, 0.089], [0.9, 0.063, 0.07, 0.068], [1, 0.035, 0.04, 0.04]], WL));
    patch(m, D, under);
    plate(D, 'shoulder', { t: [0.05, 0.42], off: 0.006 });
    plate(D, 'shoulder', { t: [0.44, 0.7], off: 0.01 });
    plate(D, 'shoulder', { t: [0.72, 0.97], off: 0.013 });
    const FA = part(El, Wr, scaleKeys([[0, 0.048, 0.05, 0.05], [0.15, 0.058, 0.06, 0.062], [0.45, 0.056, 0.058, 0.058], [0.8, 0.05, 0.05, 0.05], [1, 0.045, 0.045, 0.045]], WL * fa), { sq: big ? 3 : 2.4 });
    patch(m, FA, under);
    plate(FA, 'forearm', { t: [0.07, 0.84], off: 0.008 });
    plate(FA, 'cuff', { t: [0.86, 0.995], off: 0.011 });
    plate(FA, 'panel', { t: [0.22, 0.72], u: [outer - 0.55, outer + 0.55], off: 0.015 });
    const eg = on(UA, BACK, 0.97, 0.012);                                                     // elbow guard
    superq(m, { c: eg.p, r: [0.034 * WL, 0.04, 0.016], e1: 0.5, e2: 0.6, mat: Z('forearm'), rot: aim(eg.n) });
    // hand: palm, curled fingers, thumb, repulsor
    const down = norm(add(norm(sub(Wr, El)), [0, -1, 0])), Hb = add(Wr, mul(down, 0.11)), inward = [-k, 0, 0];
    const PA = part(Wr, Hb, scaleKeys([[0, 0.03, 0.04, 0.04], [0.45, 0.027, 0.048, 0.046], [1, 0.022, 0.044, 0.042]], WL * 1.12 * Math.sqrt(fa)), { sq: 3 });
    patch(m, PA, Z('glove'));
    for (let i = 0; i < 4; i++) {
      const b0 = add(Hb, [0, 0.008, 0.034 - i * 0.0225]);
      const b1 = add(b0, add(mul(down, 0.05), mul(inward, 0.01)));
      const b2 = add(b1, add(mul(down, 0.037 - i * 0.003), mul(inward, 0.022)));
      limb(m, b0, b1, [[0, 0.012, 0.011], [1, 0.011, 0.0105]], Z('glove'));
      limb(m, b1, b2, [[0, 0.0105, 0.01], [1, 0.0085, 0.008]], Z('glove'));
    }
    const t0 = add(Wr, add(mul(down, 0.034), [0, 0, 0.042]));
    limb(m, t0, add(t0, [-k * 0.014, -0.046, 0.018]), [[0, 0.013, 0.012], [1, 0.009, 0.009]], Z('glove'));
    const pg = add(add(Wr, mul(down, 0.058)), mul(inward, 0.027 * WL));
    superq(m, { c: pg, r: [0.004, 0.018, 0.018], mat: glow, nu: 18, nv: 10 });
    if (k === 1) m.anchors.palm = pg;
    if (L.claws) for (let i = -1; i <= 1; i++) {
      const base = add(Hb, [0, 0, i * 0.018]);
      limb(m, base, add(base, [k * 0.02, -0.3, 0.06 + i * 0.03]), [[0, 0.008, 0.012], [0.7, 0.006, 0.009], [1, 0.001, 0.002]], sec, { caps: false });
    }
    if (L.nano) patch(m, FA, nanoGlow, { t: [0.5, 0.51], off: 0.0115 });
  }

  // ---- legs ----
  for (const k of [-1, 1]) {
    const X = x => k * x * W, outer = k > 0 ? PI : 0, os = k > 0 ? 1 : -1;
    const H0 = [X(0.096), 0.975, 0], K = [X(0.108), 0.535, 0.012], A = [X(0.118), 0.108, -0.014];
    const TH = part(H0, K, scaleKeys([[0, 0.104, 0.106, 0.112], [0.15, 0.108, 0.112, 0.11], [0.45, 0.097, 0.103, 0.096], [0.8, 0.074, 0.08, 0.07], [1, 0.061, 0.067, 0.06]], WL));
    patch(m, TH, under);
    const tu = os > 0 ? [FRONT - 0.85, FRONT + 1.95] : [FRONT - 1.95, FRONT + 0.85];       // front and outer thigh
    plate(TH, 'thigh', { t: [0.05, 0.3], u: tu, nu: 24 });
    plate(TH, 'thigh', { t: [0.32, 0.86], u: tu, nu: 24 });
    plate(TH, 'thighBack', { t: [0.08, 0.86], u: os > 0 ? [FRONT + 2.01, FRONT + 2 * PI - 0.91] : [FRONT + 0.91, FRONT + 2 * PI - 2.01] });
    superq(m, { c: K, r: [0.058 * WL, 0.058 * WL, 0.058 * WL], mat: under });
    superq(m, { c: add(K, [0, -0.004, 0.063 * WL + 0.01 * OFF]), r: [0.042 * WL, 0.05, 0.022], e1: 0.85, e2: 0.8, mat: Z('knee'), rot: [-0.12, 0, 0] });
    const SH = part(add(K, [0, 0.02, 0]), A, scaleKeys([[0, 0.064, 0.068, 0.066], [0.15, 0.066, 0.065, 0.078], [0.32, 0.072, 0.066, 0.094], [0.52, 0.066, 0.061, 0.079], [0.78, 0.053, 0.054, 0.057], [1, 0.045, 0.048, 0.048]], WL));
    patch(m, SH, under);
    plate(SH, 'shin', { t: [0.1, 0.9], u: [FRONT - 1.45, FRONT + 1.45], nu: 24 });
    plate(SH, 'calf', { t: [0.1, 0.84], u: [FRONT + 1.52, FRONT + 2 * PI - 1.52] });
    plate(SH, 'boot', { t: [0.9, 1], off: 0.01 });
    const fx = A[0];
    const FT = part([fx, 0.05, -0.085], [fx, 0.045, 0.205], scaleKeys([[0, 0.03, 0.035, 0.045, 2.6], [0.1, 0.046, 0.062, 0.05, 3.4], [0.35, 0.05, 0.072, 0.05, 3.4], [0.6, 0.05, 0.05, 0.05, 3.4], [0.85, 0.043, 0.032, 0.045, 3], [0.96, 0.024, 0.016, 0.04, 2.6], [1, 0.004, 0.003, 0.012, 2.2]], 1, WL),
      { frame: { ax: [1, 0, 0], ay: [0, 0, 1], az: [0, 1, 0] } });
    patch(m, FT, under);
    plate(FT, 'boot', { t: [0.05, 0.53], u: [-0.3, PI + 0.3] });
    plate(FT, 'boot', { t: [0.56, 0.99], u: [-0.3, PI + 0.3] });
    superq(m, { c: [fx, 0.002, -0.02], r: [0.026, 0.004, 0.034], mat: glow, nu: 18, nv: 8 });
    if (k === -1) m.anchors.foot = [fx, 0.03, 0.2];
    if (L.nano) { patch(m, SH, nanoGlow, { t: [0.5, 0.51], off: 0.0115 }); patch(m, TH, nanoGlow, { t: [0.55, 0.56], off: 0.0115 }); }
  }
  if (L.nano) patch(m, TO, nanoGlow, { t: span(1.31, 1.316), off: 0.0125 });
  return m;
}

// Hulkbuster (and Igor, build 'bulk'): a separate frame, much taller and wider, with huge rounded
// shoulders, a small head set low between them, long arms with massive forearms, and thick legs
function hulkbuster(L) {
  const m = new Mesh(), igor = L.build === 'bulk';
  const pri = MAT(paint(L.p), 0.72, 0.88), sec = MAT(paint(L.s), 0.85, 0.9), priD = MAT(tone(paint(L.p), -0.28), 0.72, 0.85);
  const joint = MAT('#202227', 0.9, 0.5), deep = MAT('#0e0f12', 0.6, 0.4), glow = MAT(L.v || GLOW, 0, 0, 1);
  const pl = (S, mat, o) => patch(m, S, mat, { off: 0.014, ...o });

  // torso
  const y0 = 1.02, yL = 1.36, ty = y => (y - y0) / yL;
  const TO = part([0, y0, 0], [0, y0 + yL, 0], [
    [ty(1.02), 0.12, 0.1, 0.1], [ty(1.08), 0.3, 0.22, 0.24], [ty(1.2), 0.33, 0.25, 0.25], [ty(1.32), 0.31, 0.25, 0.23],
    [ty(1.48), 0.36, 0.29, 0.25], [ty(1.66), 0.46, 0.34, 0.28], [ty(1.86), 0.53, 0.37, 0.31], [ty(2.04), 0.54, 0.36, 0.32],
    [ty(2.2), 0.48, 0.3, 0.3], [ty(2.3), 0.34, 0.22, 0.24], [ty(2.38), 0.06, 0.06, 0.06],
  ], {
    sq: 2.7,
    bump: (th, t) => {
      const y = y0 + t * yL;
      return 0.09 * (G(th - (FRONT + 0.55), 0.45) + G(th - (FRONT - 0.55), 0.45)) * G(y - 1.9, 0.14)
        - 0.04 * G(th - FRONT, 0.16) * G(y - 1.85, 0.2);
    },
  });
  patch(m, TO, joint, { nv: 70 });
  const sp = (a, b) => [ty(a), ty(b)];
  pl(TO, pri, { t: sp(1.68, 2.26), u: [FRONT - 1.45, FRONT + 1.45], nu: 40 });            // chest
  pl(TO, priD, { t: sp(1.64, 2.3), u: [BACK - 1.6, BACK + 1.6], nu: 30 });                   // back
  for (let i = 0; i < 3; i++) pl(TO, i === 1 ? sec : pri, { t: sp(1.3 + i * 0.12, 1.41 + i * 0.12), u: [FRONT - 1.3, FRONT + 1.3], off: 0.016 + i * 0.004 });  // abdomen bands
  pl(TO, priD, { t: sp(1.1, 1.29), off: 0.018 });                                            // waist / pelvis
  pl(TO, sec, { t: sp(1.08, 1.12), off: 0.024 });
  const cy = 1.9, rc = on(TO, FRONT, ty(cy), 0.014), cz = rc.p[2];
  cyl(m, [0, cy, cz - 0.04], [0, cy, cz + 0.006], 0.11, deep, { nu: 32 });
  cyl(m, [0, cy, cz - 0.02], [0, cy, cz + 0.012], 0.078, glow, { nu: 32 });
  m.anchors.core = [0, cy, cz + 0.012];

  // head set low and forward in a collar
  const CL = part([0, 2.2, 0.05], [0, 2.36, 0.08], [[0, 0.3, 0.26, 0.26], [0.6, 0.26, 0.24, 0.24], [1, 0.2, 0.2, 0.2]], { sq: 2.6 });
  pl(CL, priD, { t: [0.05, 0.95], off: 0.01 });
  m.anchors.eye = ironHead(m, [0, 2.4, 0.15], 1.45, { cranium: pri, face: sec, ear: priD, glow, deep });

  for (const k of [-1, 1]) {
    const X = x => k * x;
    // shoulders: layered domes that rise above the head line
    const D = part([X(0.3), 2.5, -0.02], [X(0.86), 1.98, -0.02], [[0, 0.05, 0.05, 0.05], [0.12, 0.2, 0.24, 0.24], [0.36, 0.27, 0.31, 0.3], [0.66, 0.26, 0.3, 0.29], [0.9, 0.2, 0.23, 0.22], [1, 0.1, 0.1, 0.1]], { sq: 2.4 });
    patch(m, D, joint);
    pl(D, pri, { t: [0.04, 0.44], off: 0.012 });
    pl(D, igor ? sec : pri, { t: [0.46, 0.72], off: 0.024 });
    pl(D, sec, { t: [0.74, 0.97], off: 0.034 });
    // arms reach to the knees
    const Sh = [X(0.72), 2.0, -0.02], El = [X(0.84), 1.46, 0.02], Wr = [X(0.88), 0.92, 0.14];
    const UA = part(Sh, El, [[0, 0.16, 0.17, 0.17], [0.5, 0.15, 0.16, 0.15], [1, 0.13, 0.13, 0.13]]);
    patch(m, UA, joint);
    pl(UA, pri, { t: [0.1, 0.8], off: 0.016 });
    superq(m, { c: El, r: [0.13, 0.13, 0.13], mat: joint });
    const fw = igor ? 1.15 : 1;
    const FA = part(El, Wr, [[0, 0.17, 0.18, 0.18], [0.3, 0.23, 0.24, 0.24], [0.7, 0.22, 0.23, 0.23], [1, 0.19, 0.2, 0.2]].map(([t, a, b, c]) => [t, a * fw, b * fw, c * fw]), { sq: 2.6 });
    patch(m, FA, joint);
    pl(FA, pri, { t: [0.04, 0.5], off: 0.016 });
    pl(FA, sec, { t: [0.52, 0.62], off: 0.022 });
    pl(FA, pri, { t: [0.64, 0.97], off: 0.016 });
    if (igor) for (let i = 0; i < 4; i++) pl(FA, sec, { t: [0.12 + i * 0.09, 0.16 + i * 0.09], u: [FRONT - 1.1, FRONT + 1.1], off: 0.022 });
    const fist = add(Wr, [0, -0.17, 0.02]);
    superq(m, { c: fist, r: [0.16 * fw, 0.18, 0.17 * fw], e1: 0.45, e2: 0.55, mat: priD });
    for (let i = 0; i < 4; i++) superq(m, { c: add(fist, [k * -0.02, -0.11 + i * 0.055, 0.15 * fw]), r: [0.13 * fw, 0.024, 0.045], e1: 0.4, e2: 0.6, mat: joint });
    superq(m, { c: add(fist, [k * -0.16 * fw, 0, 0.02]), r: [0.006, 0.065, 0.065], mat: glow, nu: 18, nv: 10 });
    if (k === 1) m.anchors.palm = add(fist, [-0.16 * fw, 0, 0.04]);
    // legs
    const Hp = [X(0.25), 1.2, 0], K = [X(0.3), 0.66, 0.05], A = [X(0.32), 0.19, -0.02];
    const TH = part(Hp, K, [[0, 0.22, 0.23, 0.24], [0.4, 0.21, 0.22, 0.21], [1, 0.16, 0.17, 0.16]]);
    patch(m, TH, joint);
    pl(TH, pri, { t: [0.08, 0.86], u: [FRONT - 1.7, FRONT + 1.7] });
    pl(TH, priD, { t: [0.12, 0.86], u: [FRONT + 1.76, FRONT + 2 * PI - 1.76] });
    superq(m, { c: K, r: [0.15, 0.14, 0.15], mat: joint });
    superq(m, { c: add(K, [0, 0, 0.15]), r: [0.13, 0.14, 0.06], e1: 0.45, e2: 0.6, mat: sec, rot: [-0.1, 0, 0] });
    const SH = part(add(K, [0, 0.03, 0]), A, [[0, 0.16, 0.17, 0.17], [0.3, 0.18, 0.17, 0.21], [0.7, 0.16, 0.16, 0.17], [1, 0.13, 0.14, 0.13]]);
    patch(m, SH, joint);
    pl(SH, pri, { t: [0.08, 0.92], u: [FRONT - 1.5, FRONT + 1.5] });
    pl(SH, priD, { t: [0.1, 0.86], u: [FRONT + 1.56, FRONT + 2 * PI - 1.56] });
    pl(SH, sec, { t: [0.3, 0.6], u: [FRONT - 0.5, FRONT + 0.5], off: 0.028 });
    const FT = part([A[0], 0.12, -0.18], [A[0], 0.1, 0.36], [[0, 0.1, 0.08, 0.1, 2.6], [0.15, 0.16, 0.14, 0.11, 3.4], [0.5, 0.17, 0.13, 0.11, 3.4], [0.85, 0.15, 0.07, 0.1, 3], [0.96, 0.08, 0.035, 0.09, 2.6], [1, 0.01, 0.008, 0.02, 2.2]],
      { frame: { ax: [1, 0, 0], ay: [0, 0, 1], az: [0, 1, 0] } });
    patch(m, FT, joint);
    pl(FT, priD, { t: [0.05, 0.99], u: [-0.3, PI + 0.3] });
    if (k === -1) m.anchors.foot = [A[0], 0.06, 0.38];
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
   Returns a project(point) function in canvas pixels, for callouts.
   viewer() takes o.drawFn to draw something else the same way (js/real3d.js models). */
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
    const project = (o.drawFn || draw)(canvas, mesh, { ...o.draw, yaw: st.yaw, pitch: st.pitch, wire: !!(o.wire && o.wire()) });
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
