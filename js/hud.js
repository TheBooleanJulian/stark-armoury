/* Stark Armoury: hud.js
   Original SVG mockups of each AI's heads-up display, built from simple shapes.
   They are not copies of film footage. Exposes window.HUD.svg(id, colour). */
(function (global) {
'use strict';

// deterministic pseudo-random, so every visit draws the same skyline
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function skyline(seed, base, minH, maxH, fill, windows) {
  const r = rng(seed);
  let x = -4, d = `M-4,${base}`, lit = '';
  while (x < 324) {
    const w = 10 + r() * 22, h = minH + r() * (maxH - minH);
    d += ` L${x.toFixed(1)},${(base - h).toFixed(1)} L${(x + w).toFixed(1)},${(base - h).toFixed(1)}`;
    if (windows) for (let wy = base - h + 4; wy < base - 3; wy += 5) for (let wx = x + 2; wx < x + w - 2; wx += 4)
      if (r() < windows) lit += `<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="1.6" height="1.8"/>`;
    x += w + r() * 2;
  }
  d += ` L324,${base} L324,180 L-4,180 Z`;
  return `<path d="${d}" fill="${fill}"/>` + (lit ? `<g fill="#ffd690" opacity=".55">${lit}</g>` : '');
}

const t = (x, y, s, txt, o = '') => `<text x="${x}" y="${y}" font-size="${s}" ${o}>${txt}</text>`;
const brackets = (x, y, w, h, l = 5) =>
  `<path d="M${x},${y + l} V${y} H${x + l} M${x + w - l},${y} H${x + w} V${y + l} M${x + w},${y + h - l} V${y + h} H${x + w - l} M${x + l},${y + h} H${x} V${y + h - l}"/>`;

// pieces every HUD shares: vignette, scanlines and a clip so nothing spills out
function frame(id, inner, c) {
  return `<svg class="hud" viewBox="0 0 320 180" role="img" aria-label="Mock-up of the ${id.toUpperCase()} heads-up display" style="color:${c}">
  <defs>
    <radialGradient id="vig-${id}" cx="50%" cy="50%" r="70%"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".85"/></radialGradient>
    <pattern id="scan-${id}" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#000" opacity=".22"/></pattern>
    <clipPath id="clip-${id}"><rect width="320" height="180"/></clipPath>
  </defs>
  <g clip-path="url(#clip-${id})">${inner}
    <rect width="320" height="180" fill="url(#vig-${id})" pointer-events="none"/>
    <rect width="320" height="180" fill="url(#scan-${id})" pointer-events="none"/>
  </g></svg>`;
}

const ticks = (cx, cy, r1, r2, n, from = 0, to = 360) => {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = (from + (to - from) * i / n - 90) * Math.PI / 180;
    d += `M${(cx + r1 * Math.cos(a)).toFixed(1)},${(cy + r1 * Math.sin(a)).toFixed(1)} L${(cx + r2 * Math.cos(a)).toFixed(1)},${(cy + r2 * Math.sin(a)).toFixed(1)} `;
  }
  return `<path d="${d}"/>`;
};
const arc = (cx, cy, r, a0, a1) => {
  const p = a => [(cx + r * Math.cos((a - 90) * Math.PI / 180)).toFixed(2), (cy + r * Math.sin((a - 90) * Math.PI / 180)).toFixed(2)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${x0},${y0} A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1},${y1}`;
};

// ---------------------------------------------------------------
//  J.A.R.V.I.S.: in-helmet flight HUD over a city at dusk
// ---------------------------------------------------------------
function jarvis(c) {
  let tape = '';
  for (let i = -7; i <= 7; i++) tape += `M${160 + i * 9},18 V${i % 2 ? 21 : 23} `;
  const hdg = [-6, -2, 2, 6].map(i => t(160 + i * 9, 29, 4.5, String((360 + 350 + i * 5) % 360).padStart(3, '0'), 'text-anchor="middle"')).join('');
  let ladder = '';
  for (let i = 0; i <= 10; i++) ladder += `M44,${40 + i * 10} H${i % 2 ? 48 : 52} `;
  let speed = '';
  for (let i = 0; i <= 10; i++) speed += `M276,${40 + i * 10} H${i % 2 ? 272 : 268} `;
  const wave = [3, 7, 11, 6, 9, 4, 8, 12, 5, 7, 3].map((h, i) =>
    `<rect class="hw" style="animation-delay:${(i * 0.09).toFixed(2)}s" x="${139 + i * 4}" y="${160 - h / 2}" width="2" height="${h}"/>`).join('');
  const inner = `
    <defs><linearGradient id="sky-j" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050b18"/><stop offset=".55" stop-color="#1a3556"/><stop offset=".8" stop-color="#7a5a4a"/><stop offset="1" stop-color="#2a2430"/></linearGradient></defs>
    <rect width="320" height="180" fill="url(#sky-j)"/>
    <ellipse cx="80" cy="70" rx="70" ry="6" fill="#9ab" opacity=".08"/><ellipse cx="250" cy="52" rx="60" ry="5" fill="#9ab" opacity=".07"/>
    ${skyline(7, 180, 14, 44, '#0a0f1a', 0.12)}
    <path d="M214,58 l6,2 l-6,2 l1.5,-2 Z" fill="#cfd8e6" opacity=".8"/>
    <g fill="none" stroke="currentColor" stroke-width=".7">
      <path d="${tape}"/>
      <path d="M160,14 l-2.5,-3 h5 Z" fill="currentColor"/>
      <path d="${ladder}"/><path d="${speed}"/>
      <rect x="52" y="84" width="34" height="11" fill="rgba(0,0,0,.35)"/>
      <rect x="234" y="84" width="34" height="11" fill="rgba(0,0,0,.35)"/>
      <g class="spin" style="transform-origin:160px 90px"><circle cx="160" cy="90" r="30" stroke-dasharray="4 5" opacity=".75"/></g>
      <g class="spin rev" style="transform-origin:160px 90px"><path d="${arc(160, 90, 24, 20, 120)} ${arc(160, 90, 24, 200, 300)}" stroke-width="1.4"/></g>
      <circle cx="160" cy="90" r="16" opacity=".45"/>
      ${ticks(160, 90, 34, 38, 24)}
      <path d="M160,80 V86 M160,94 V100 M150,90 H156 M164,90 H170"/>
      ${brackets(206, 50, 22, 16, 4)}
      <path d="M228,50 L246,40 H290" opacity=".7"/>
      <g transform="translate(270 146)"><path d="${arc(0, 0, 15, -135, 135)}" opacity=".3" stroke-width="2.4"/><path d="${arc(0, 0, 15, -135, 97)}" stroke-width="2.4"/></g>
      <path d="M24,128 h6 v4 h-6 z M27,132 v14 M21,135 h12 M27,146 l-4,10 M27,146 l4,10" opacity=".9"/>
      <path d="M0,12 Q160,-14 320,12 M0,168 Q160,192 320,168" stroke="#000" stroke-width="10" opacity=".7"/>
    </g>
    <g fill="currentColor">
      ${hdg}
      ${t(14, 16, 7.5, 'J.A.R.V.I.S.', 'font-family="Orbitron" font-weight="700"')}
      ${t(14, 24, 4.5, 'ALL SYSTEMS NOMINAL<tspan class="blink">_</tspan>')}
      ${t(54, 92, 5.5, '12,480')}${t(54, 80, 4, 'ALT FT')}
      ${t(236, 92, 5.5, 'M 0.84')}${t(236, 80, 4, 'AIRSPEED')}
      ${t(248, 38, 4.5, 'TRACK 02 · 3.4 KM')}
      ${t(160, 130, 4.5, 'TARGET LOCK', 'text-anchor="middle" class="blink"')}
      ${t(16, 166, 4.5, 'SUIT INTEGRITY 97%')}
      ${t(270, 149, 5, '86%', 'text-anchor="middle"')}${t(270, 170, 4, 'ARC REACTOR', 'text-anchor="middle"')}
      ${wave}
    </g>`;
  return frame('jarvis', inner, c);
}

// ---------------------------------------------------------------
//  F.R.I.D.A.Y.: combat HUD with threat tags, biometrics and a weak-point scan
// ---------------------------------------------------------------
function friday(c) {
  const hostile = (x, y, s, n, p) => `
    <path d="M${x},${y} l${-4 * s},${3 * s} l${-6 * s},${-1 * s} l${-2 * s},${3 * s} l${12 * s},${2 * s} l${12 * s},${-2 * s} l${-2 * s},${-3 * s} l${-6 * s},${1 * s} Z" fill="#141010"/>
    <g fill="none" stroke="currentColor" stroke-width=".7">${brackets(x - 15 * s, y - 6 * s, 30 * s, 16 * s, 3)}</g>
    <g fill="currentColor">${t(x - 15 * s, y - 8 * s, 4, `HOSTILE ${n} · ${p}%`)}</g>`;
  const ecg = 'M18,118 h8 l2,-6 l3,14 l3,-20 l3,12 h10 l2,-5 l3,12 l3,-18 l3,10 h10';
  const inner = `
    <defs><linearGradient id="sky-f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140a06"/><stop offset=".6" stop-color="#3d2010"/><stop offset="1" stop-color="#1a0f0a"/></linearGradient></defs>
    <rect width="320" height="180" fill="url(#sky-f)"/>
    <ellipse cx="120" cy="120" rx="140" ry="30" fill="#ff7a20" opacity=".08"/><ellipse cx="240" cy="80" rx="90" ry="22" fill="#000" opacity=".25"/>
    ${skyline(23, 180, 8, 52, '#0d0907', 0)}
    <path d="M60,180 L72,118 L80,124 L86,104 L96,180 Z M230,180 L238,130 L250,138 L256,112 L270,180 Z" fill="#090605"/>
    ${hostile(130, 62, 1.3, '01', 94)}${hostile(196, 44, 1, '02', 88)}${hostile(246, 74, 0.9, '03', 71)}
    <g fill="none" stroke="currentColor" stroke-width=".7">
      <path d="M152,86 l8,-5 l8,5 v10 l-8,5 l-8,-5 Z" opacity=".8"/>
      <path d="M160,76 v-4 M160,106 v4 M148,91 h-4 M172,91 h4"/>
      <rect x="12" y="96" width="70" height="44" fill="rgba(0,0,0,.4)" opacity=".9"/>
      <path class="ecg" d="${ecg}" stroke-width="1"/>
      <rect x="234" y="104" width="76" height="56" fill="rgba(0,0,0,.4)"/>
      <g transform="translate(272 132)" opacity=".9"><path d="M-14,-8 L0,-14 L14,-8 L14,8 L0,14 L-14,8 Z M-14,-8 L0,0 L14,-8 M0,0 V14" stroke-width=".6"/></g>
      <path d="M12,150 h60 M12,158 h60 M12,166 h60" stroke-width="3" opacity=".25"/>
      <path d="M12,150 h48 M12,158 h34" stroke-width="3"/><path class="charge" d="M12,166 h60" stroke-width="3"/>
    </g>
    <circle class="blink" cx="282" cy="140" r="3" fill="#ff4a3a"/>
    <g fill="currentColor">
      ${t(160, 16, 7, 'F.R.I.D.A.Y.', 'font-family="Orbitron" font-weight="700" text-anchor="middle"')}
      ${t(160, 24, 4.5, 'COMBAT ASSIST · 3 HOSTILES TRACKED', 'text-anchor="middle"')}
      ${t(16, 104, 4.5, 'BIOMETRICS')}${t(16, 136, 4.5, 'HR 112 · O2 97% · BP 128/84')}
      ${t(238, 112, 4.5, 'STRUCTURAL SCAN')}${t(238, 156, 4, 'WEAK POINT · REAR SERVO', 'fill="#ff6a5a"')}
      ${t(76, 152, 4, 'REPULSORS')}${t(76, 160, 4, 'MISSILES 12')}${t(76, 168, 4, 'UNIBEAM')}
    </g>`;
  return frame('friday', inner, c);
}

// ---------------------------------------------------------------
//  E.D.I.T.H.: augmented-reality view through a pair of glasses
// ---------------------------------------------------------------
function edith(c) {
  const lens = (cx) => `M${cx - 66},44 Q${cx - 68},30 ${cx - 52},28 H${cx + 54} Q${cx + 68},28 ${cx + 66},46 L${cx + 60},120 Q${cx + 56},140 ${cx + 36},140 H${cx - 38} Q${cx - 60},140 ${cx - 62},118 Z`;
  const inner = `
    <defs><linearGradient id="sky-e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d7088"/><stop offset=".7" stop-color="#a9b4bf"/><stop offset="1" stop-color="#6e7377"/></linearGradient></defs>
    <rect width="320" height="180" fill="url(#sky-e)"/>
    ${skyline(41, 160, 20, 70, '#3a434e', 0)}
    ${skyline(5, 180, 10, 34, '#232a33', 0)}
    <rect y="156" width="320" height="24" fill="#2b2f35"/>
    <g fill="#1a1d22"><circle cx="226" cy="98" r="7"/><path d="M216,108 Q226,102 236,108 L240,150 H212 Z"/></g>
    <g fill="#14161a"><path d="M70,52 l5,-2 l5,2 l-5,1.5 Z M98,40 l4,-1.6 l4,1.6 l-4,1.2 Z M262,46 l4,-1.6 l4,1.6 l-4,1.2 Z"/></g>
    <path fill="#06070a" opacity=".93" fill-rule="evenodd" d="M0,0 H320 V180 H0 Z ${lens(88)} ${lens(232)}"/>
    <path d="M154,46 Q160,38 166,46" stroke="#06070a" stroke-width="8" fill="none"/>
    <g fill="none" stroke="currentColor" stroke-width=".7">
      <path d="${lens(88)} ${lens(232)}" opacity=".35"/>
      ${brackets(212, 86, 28, 30, 5)}
      <path d="M240,92 L256,80 H290" opacity=".8"/>
      <path d="M66,52 l-4,-6 h8 Z M94,40 l-3,-5 h6 Z M258,44 l-3,-5 h6 Z" fill="currentColor" stroke="none"/>
      <path d="${arc(80, 128, 34, -70, 70)}" opacity=".6"/>
      <g class="spin" style="transform-origin:80px 128px"><circle cx="80" cy="94" r="1.6" fill="currentColor"/><circle cx="112" cy="116" r="1.6" fill="currentColor"/><circle cx="50" cy="112" r="1.6" fill="currentColor"/></g>
      <rect x="188" y="122" width="88" height="12" fill="rgba(0,0,0,.45)"/>
      <rect class="blink" x="236" y="124" width="18" height="8" fill="currentColor" opacity=".3"/>
      <rect x="258" y="124" width="14" height="8"/>
    </g>
    <g fill="currentColor">
      ${t(34, 44, 6.5, 'E.D.I.T.H.', 'font-family="Orbitron" font-weight="700"')}
      ${t(34, 52, 4, 'EVEN DEAD, I’M THE HERO')}
      ${t(34, 66, 4.2, 'STARK SATELLITE NET')}${t(34, 72, 4.2, '37 ONLINE · 3 DRONES AIRBORNE')}
      ${t(258, 78, 4.2, 'SCANNING')}${t(258, 86, 4, 'ID: CIVILIAN · LOW')}
      ${t(192, 130, 4.4, 'DRONE STRIKE?')}${t(239, 130.5, 4.2, 'YES')}${t(260, 130.5, 4.2, 'NO')}
      ${t(196, 44, 4.2, 'ACCESS · AUTHORISED USER')}
    </g>`;
  return frame('edith', inner, c);
}

// ---------------------------------------------------------------
//  K.A.R.E.N.: suit HUD seen through the mask lenses at night
// ---------------------------------------------------------------
function karen(c) {
  const eyeL = 'M150,96 Q118,108 76,128 Q40,140 30,110 Q24,72 60,52 Q100,34 136,62 Q150,76 150,96 Z';
  const eyeR = 'M170,96 Q202,108 244,128 Q280,140 290,110 Q296,72 260,52 Q220,34 184,62 Q170,76 170,96 Z';
  let web = '';
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; web += `M160,90 L${(160 + 220 * Math.cos(a)).toFixed(0)},${(90 + 220 * Math.sin(a)).toFixed(0)} `; }
  const sel = ticks(84, 100, 17, 21, 12);
  const inner = `
    <defs><linearGradient id="sky-k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05040f"/><stop offset=".7" stop-color="#1c1436"/><stop offset="1" stop-color="#2a1a3a"/></linearGradient></defs>
    <rect width="320" height="180" fill="url(#sky-k)"/>
    <circle cx="250" cy="40" r="10" fill="#e8e2ff" opacity=".7"/>
    ${skyline(77, 180, 30, 96, '#0c0a18', 0.18)}
    <path d="M208,64 l10,-4 l8,3 l8,-3 l10,4 l-10,2 l-8,4 l-8,-4 Z" fill="#05040a"/>
    <path fill="#0a0a10" opacity=".95" fill-rule="evenodd" d="M0,0 H320 V180 H0 Z ${eyeL} ${eyeR}"/>
    <g fill="none" stroke="#fff" stroke-width=".4" opacity=".08"><path d="${web}"/><circle cx="160" cy="90" r="40"/><circle cx="160" cy="90" r="80"/><circle cx="160" cy="90" r="120"/></g>
    <g fill="none" stroke="currentColor" stroke-width=".7">
      <path d="${eyeL} ${eyeR}" opacity=".5" stroke-width="1.2"/>
      <circle cx="84" cy="100" r="15" opacity=".5"/>${sel}
      <path class="spin" style="transform-origin:84px 100px" d="${arc(84, 100, 19, -15, 15)}" stroke-width="3"/>
      ${brackets(202, 56, 46, 18, 4)}
      <path d="M226,74 V84 H262" opacity=".7"/>
    </g>
    <g fill="currentColor">
      ${t(60, 70, 6.5, 'K.A.R.E.N.', 'font-family="Orbitron" font-weight="700"')}
      ${t(60, 78, 4.2, 'GOOD EVENING, PETER')}
      ${t(66, 126, 4.2, 'RICOCHET WEB')}${t(52, 132, 3.8, '1 OF 576 COMBINATIONS')}
      ${t(214, 92, 4.2, 'UNKNOWN FLYER · 140 M')}
      ${t(198, 108, 4.2, 'RECON DRONE · DEPLOYED')}
      ${t(198, 116, 4.2, 'INSTANT KILL · LOCKED', 'fill="#ff7a90"')}
      ${t(202, 124, 3.8, 'HEART RATE ELEVATED<tspan class="blink"> ●</tspan>')}
    </g>`;
  return frame('karen', inner, c);
}

const DESIGNS = { jarvis, friday, edith, karen };
global.HUD = { svg: (id, colour) => (DESIGNS[id] ? DESIGNS[id](colour) : '') };
})(window);
