// Paint patterns baked into a model's base texture at build time (models.json: "pattern": "<name>").
// Each takes a point on the model in metres (feet on y = 0, facing +z, centred on x) and returns
// { c: [r, g, b] (0..255), a: 0..1 } to tint that spot, or null to leave it. The texture's own shading
// is kept: only the colour changes.

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);

const RED = [184, 34, 24], DEEP = [110, 18, 14], ORANGE = [255, 118, 18], YELLOW = [255, 214, 40];

export const PATTERNS = {
  // Mark XXII Hot Rod (Hall of Armor): chrome, forearms and thighs fading to red, flames up the shins.
  hotrod([x, y, z]) {
    const ax = Math.abs(x);
    if (ax > 0.27 && y > 0.7 && y < 1.3) {                          // forearms and hands
      const t = smooth(1.28, 1.1, y);
      return t ? { c: mix(DEEP, RED, t), a: 0.9 * t } : null;
    }
    if (ax > 0.27 || y > 0.98) return null;
    const legX = Math.sign(x) * 0.11, th = Math.atan2(z, x - legX);
    // flame tongues rise from the top of the boot and narrow towards their tips, curling round the shin
    const rise = (y - 0.12) / 0.4, wave = 0.5 + 0.5 * Math.cos(6 * th + 9 * y);
    if (rise > 0 && rise < 1 && Math.pow(wave, 1.6) > rise * 0.9 + 0.08) {
      const edge = Math.pow(wave, 1.6) - (rise * 0.9 + 0.08);     // distance inside the tongue
      return { c: edge < 0.12 ? ORANGE : YELLOW, a: 1 };
    }
    const t = smooth(0.95, 0.58, y);                                 // chrome thigh fading to a red shin
    return { c: mix(DEEP, RED, t), a: 0.25 + 0.7 * t };
  },
};

// Rasterise every triangle into texture space and tint each texel by the pattern at its 3D position.
export function bakePattern(raw, S, mesh, fn) {
  const { pos, uv, idx } = mesh, wrap = v => v - Math.floor(v);
  for (let f = 0; f < idx.length; f += 3) {
    const k = [idx[f], idx[f + 1], idx[f + 2]];
    // keep a triangle's UVs together when they straddle a tile edge
    const u0 = Math.floor(uv[k[0] * 2]), v0 = Math.floor(uv[k[0] * 2 + 1]);
    const U = k.map(i => (uv[i * 2] - u0) * S), V = k.map(i => (uv[i * 2 + 1] - v0) * S);
    const d = (V[1] - V[2]) * (U[0] - U[2]) + (U[2] - U[1]) * (V[0] - V[2]);
    if (Math.abs(d) < 1e-9) continue;
    const x0 = Math.floor(Math.min(...U)) - 1, x1 = Math.ceil(Math.max(...U)) + 1;
    const y0 = Math.floor(Math.min(...V)) - 1, y1 = Math.ceil(Math.max(...V)) + 1;
    for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
      const cx = px + 0.5, cy = py + 0.5;
      const b0 = ((V[1] - V[2]) * (cx - U[2]) + (U[2] - U[1]) * (cy - V[2])) / d;
      const b1 = ((V[2] - V[0]) * (cx - U[2]) + (U[0] - U[2]) * (cy - V[2])) / d, b2 = 1 - b0 - b1;
      if (b0 < -0.03 || b1 < -0.03 || b2 < -0.03) continue;     // a little bleed over seams
      const p = [0, 1, 2].map(a => b0 * pos[k[0] * 3 + a] + b1 * pos[k[1] * 3 + a] + b2 * pos[k[2] * 3 + a]);
      const hit = fn(p);
      if (!hit || !hit.a) continue;
      const tx = Math.floor(wrap((px + 0.5) / S) * S), ty = Math.floor(wrap((py + 0.5) / S) * S), o = (ty * S + tx) * 4;
      const lum = (0.3 * raw[o] + 0.59 * raw[o + 1] + 0.11 * raw[o + 2]) / 255;
      for (let ch = 0; ch < 3; ch++) {
        const tinted = Math.min(255, hit.c[ch] * (0.55 + 0.55 * lum));   // keep panel shading, even out plate colours
        raw[o + ch] = Math.round(raw[o + ch] + (tinted - raw[o + ch]) * hit.a);
      }
    }
  }
}
