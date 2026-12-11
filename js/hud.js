/* Stark Armoury: hud.js
   Original SVG overlays of each AI's heads-up display, drawn from simple shapes to follow the look of the
   films (J.A.R.V.I.S.: warm white-and-red curved panels; F.R.I.D.A.Y.: violet glass with hexagon icons;
   E.D.I.T.H.: blue rounded panels in the glasses; K.A.R.E.N.: the mask's lenses). They are not copies of
   film footage. The overlay is transparent: js/hudsphere.js puts a 360° photo behind it, turns the
   heading tape (.tape, .hdg) and pitch ladder (.pitch) as you look around, and pins HUD.marks() to
   places in the photo. Exposes window.HUD. */
(function (global) {
'use strict';

const t = (x, y, s, txt, o = '') => `<text x="${x}" y="${y}" font-size="${s}" ${o}>${txt}</text>`;
const brackets = (x, y, w, h, l = 5) =>
  `<path d="M${x},${y + l} V${y} H${x + l} M${x + w - l},${y} H${x + w} V${y + l} M${x + w},${y + h - l} V${y + h} H${x + w - l} M${x + l},${y + h} H${x} V${y + h - l}"/>`;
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
const hex = (cx, cy, r, rot = 0) => {
  let d = '';
  for (let i = 0; i < 6; i++) {
    const a = (60 * i + rot) * Math.PI / 180;
    d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)} `;
  }
  return d + 'Z';
};

// heading tape: ticks every 5°, 3 units apart, wider than the window so .tape can slide by up to 10°
function tape(cx, y, half, colour) {
  let d = '';
  for (let i = -half - 4; i <= half + 4; i++) d += `M${cx + i * 3},${y} V${y + (i % 2 ? 2 : 3.6)} `;
  return `<clipPath id="tclip-${cx}-${y}"><rect x="${cx - half * 3}" y="${y - 2}" width="${half * 6}" height="8"/></clipPath>
    <g clip-path="url(#tclip-${cx}-${y})"><g class="tape"><path d="${d}" stroke="${colour}" fill="none" stroke-width=".5"/></g></g>`;
}

// vignette (inside of a helmet or glasses), scanlines and a soft glow on the drawn lines
function frame(id, inner, c, opts = {}) {
  return `<svg class="hud" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Mock-up of the ${id.toUpperCase()} heads-up display" style="color:${c}">
  <defs>
    <radialGradient id="vig-${id}" cx="50%" cy="50%" r="${opts.vig || 72}%"><stop offset="50%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="${opts.dark || 0.9}"/></radialGradient>
    <pattern id="scan-${id}" width="4" height="1.2" patternUnits="userSpaceOnUse"><rect width="4" height=".4" fill="#000" opacity=".12"/></pattern>
    <filter id="glow-${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".9" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  ${opts.under || ''}
  <rect width="320" height="180" fill="url(#vig-${id})"/>
  <g filter="url(#glow-${id})">${inner}</g>
  <rect width="320" height="180" fill="url(#scan-${id})"/></svg>`;
}

// ---------------------------------------------------------------
//  J.A.R.V.I.S. (Iron Man, Iron Man 2): warm white and red panels wrapping round the face.
//  Eye-tracking reticle, weapon readouts ("ROCKETS 97% FULL"), "GUIDED MICRO-PROJECTILES"
//  with its rack of rounds, an altitude ladder, and Iron Man 2's wireframe body with DAMAGE.
// ---------------------------------------------------------------
function jarvis() {
  const W = '#ffe6d2', R = '#ff4a2e', A = '#ff9a5a';
  const rows = [70, 86, 102].map((y, i) => `
    <g transform="translate(222 ${y}) skewY(-4)">
      ${t(0, 0, 3.4, 'ROCKETS', `fill="${W}" opacity=".75"`)}${t(0, 4, 2.6, 'MICRO-MUNITIONS', `fill="${W}" opacity=".5"`)}
      ${t(46, 3, 8, '97', `fill="${W}" font-family="Share Tech Mono"`)}${t(56, 0, 2.8, 'FULL', `fill="${W}"`)}${t(56, 3.6, 3.4, '%', `fill="${W}"`)}
      <path d="M0,6.5 H62" stroke="${W}" stroke-width=".5" opacity=".6"/>
      <g fill="${R}">${Array.from({ length: 9 }, (_, k) => `<rect x="${24 + k * 2.2}" y="-4" width="1.4" height="7" opacity="${k < 8 - i ? 0.95 : 0.25}"/>`).join('')}</g>
    </g>`).join('');
  let ladder = '', nums = '';
  for (let i = -12; i <= 12; i++) {
    const y = 90 + i * 6;
    ladder += `M300,${y} H${i % 2 ? 303 : 306} `;
    if (i % 2 === 0) nums += t(308, y + 1.2, 3, String(12000 - i * 250), `fill="${W}" opacity=".7"`);
  }
  let rounds = '';
  for (let r = 0; r < 2; r++) for (let k = 0; k < 9; k++)
    rounds += `<circle cx="${92 + k * 7 + (r ? 3.5 : 0)}" cy="${147 + r * 6}" r="2.6"/><circle cx="${92 + k * 7 + (r ? 3.5 : 0)}" cy="${147 + r * 6}" r="1" fill="${R}" opacity="${(r * 9 + k) % 5 ? 0.9 : 0.2}"/>`;
  const inner = `
    <g fill="none" stroke="${W}" stroke-width=".6">
      <!-- curved helmet rim, top and bottom -->
      <path d="M-10,10 Q160,-16 330,10 M-10,172 Q160,196 330,172" stroke="#000" stroke-width="12" opacity=".8"/>
      <!-- heading tape -->
      <path d="M128,10 H192" opacity=".5"/><path d="M160,15.5 l-2,2.6 h4 Z" fill="${W}"/>
      <!-- centre pip -->
      <path d="M160,86 V88 M160,92 V94 M156,90 H158 M162,90 H164" opacity=".8"/><circle cx="160" cy="90" r="9" opacity=".25"/>
      <!-- pitch ladder, moves with the view -->
      <g class="pitch" opacity=".45">${[-40, -20, 20, 40].map(d => `<path d="M140,${90 + d} H150 M170,${90 + d} H180"/>`).join('')}</g>
      <!-- left: scanning reticle -->
      <g transform="translate(46 62)">
        <circle r="24" opacity=".5"/><circle r="18" stroke="${R}" stroke-dasharray="2 2.4" opacity=".85"/>
        <circle r="9" opacity=".7"/><circle r="3" fill="${A}" stroke="none" opacity=".8"/>
        ${ticks(0, 0, 25, 28, 36)}
        <g class="spin c"><circle r="21" stroke="none"/><path d="${arc(0, 0, 21, 30, 140)} ${arc(0, 0, 21, 210, 320)}" stroke-width="1.4"/></g>
        <g class="spin rev c"><circle r="13" stroke="none"/><path d="${arc(0, 0, 13, 0, 70)} ${arc(0, 0, 13, 180, 250)}" stroke="${R}" stroke-width="1.1"/></g>
      </g>
      <path d="M70,62 H82 L88,56" opacity=".6"/>
      <!-- left: micro-missile meter -->
      <g fill="${R}" stroke="none">${Array.from({ length: 12 }, (_, k) => `<rect x="94" y="${46 + k * 4.4}" width="7" height="2.6" opacity="${k > 2 ? 0.9 : 0.25}"/>`).join('')}</g>
      <rect x="92" y="44" width="11" height="55" rx="1.2" opacity=".6"/>
      <!-- right: eye-tracking reticle with triangle markers -->
      <g transform="translate(224 40)">
        <path d="${arc(0, 0, 20, -60, 210)}" stroke-width="1.6" opacity=".9"/><path d="${arc(0, 0, 24, 20, 100)}" opacity=".6"/>
        <circle r="7" stroke="${R}"/><circle r="2" fill="${A}" stroke="none"/>
        ${[[-14, -6], [12, -10], [6, 13]].map(([x, y]) => `<path d="M${x},${y - 2} l2,3.4 h-4 Z" fill="none"/>`).join('')}
        <g class="spin c"><circle r="16" stroke="none"/><path d="${arc(0, 0, 16, 0, 40)}" stroke="${R}" stroke-width="2"/></g>
      </g>
      <rect x="250" y="18" width="16" height="7" rx="3.5" opacity=".8"/><rect x="254" y="46" width="14" height="7" rx="3.5" opacity=".8"/>
      <path d="M244,30 L250,22 M242,48 L254,50" opacity=".5"/>
      <!-- right: altitude ladder -->
      <clipPath id="ladclip"><rect x="296" y="34" width="30" height="112"/></clipPath>
      <g clip-path="url(#ladclip)"><g class="pitch"><path d="${ladder}"/></g></g>
      <path d="M298,34 V146" opacity=".5"/><path d="M294,90 l4,-2.4 v4.8 Z" fill="${R}" stroke="none"/>
      <!-- left: wireframe body, damage report (Iron Man 2) -->
      <g transform="translate(26 104)" opacity=".85" stroke-width=".45">
        <circle cx="0" cy="0" r="3"/><path d="M-5,4 H5 L6,20 H-6 Z M-5,5 L-9,18 M5,5 L9,18 M-4,20 L-5,38 M4,20 L5,38 M0,4 V20"/>
        <path d="M-5,5 L-9,18" stroke="${R}" stroke-width="1"/>
      </g>
      <path d="M36,112 H52 M36,126 L44,120 H52" opacity=".5"/>
      <!-- bottom: rack of micro-projectiles -->
      <g stroke-width=".45">${rounds}</g>
      <rect x="86" y="141" width="70" height="18" rx="2" opacity=".5"/>
      <!-- bottom: row of system icons -->
      ${[0, 1, 2, 3, 4].map(k => `<circle cx="${188 + k * 11}" cy="164" r="3.6" opacity=".7"/>`).join('')}
      <path d="M186.5,164 h3 M199,162 v4 M208,164 l3,-2 v4 Z M221,162 h3 v4 h-3 Z M232,164 a1.4,1.4 0 1 0 0.1,0" opacity=".9"/>
      <!-- bottom right: arc reactor -->
      <g transform="translate(274 154)"><path d="${arc(0, 0, 10, -135, 135)}" opacity=".3" stroke-width="2"/><path d="${arc(0, 0, 10, -135, 90)}" stroke-width="2" stroke="${A}"/></g>
    </g>
    ${tape(160, 6, 10, W)}
    <g fill="${W}">
      ${t(160, 24, 4.6, '000', 'class="hdg" text-anchor="middle" font-family="Share Tech Mono"')}
      ${t(16, 22, 6.5, 'J.A.R.V.I.S.', 'font-family="Orbitron" font-weight="700"')}
      ${t(16, 29, 3.6, 'MARK III · ALL SYSTEMS NOMINAL<tspan class="blink">_</tspan>')}
      ${t(106, 58, 4.6, '18', 'font-family="Share Tech Mono"')}${t(106, 88, 4.6, '15', 'font-family="Share Tech Mono"')}
      ${t(99, 104, 3, 'MICRO-MISSILES', 'transform="rotate(-90 99 104)" opacity=".75"')}
      ${t(254, 23.3, 3.4, '6×', 'font-family="Share Tech Mono"')}${t(256, 51.3, 3.2, 'AIM', 'font-family="Share Tech Mono"')}
      ${t(54, 110, 3.4, 'DAMAGE', `fill="${R}" font-family="Orbitron" font-weight="700"`)}${t(54, 124, 3, 'L ARM SERVO 12%')}
      ${t(86, 138, 4.4, 'GUIDED MICRO-PROJECTILES', 'font-family="Orbitron" letter-spacing=".4"')}
      ${t(274, 157, 4.2, '86%', 'text-anchor="middle"')}${t(274, 172, 3.2, 'ARC REACTOR', 'text-anchor="middle"')}
      ${t(300, 30, 3, 'ALT', '')}
    </g>`;
  // the helmet's tinted visor: darker and warmer than the sky outside
  const visor = `<rect width="320" height="180" fill="#140602" opacity=".45"/>`;
  return frame('jarvis', inner, W, { under: visor });
}

// ---------------------------------------------------------------
//  F.R.I.D.A.Y. (Age of Ultron to Endgame): a violet cast over everything, a tilted text panel with a
//  red vulnerability header, a cluster of hexagon system icons, a nested-hexagon target frame and a
//  holographic suit at the edge.
// ---------------------------------------------------------------
function friday() {
  const V = '#d7b8ff', P = '#ff5adf', R = '#ff3b5c', C = '#8fd9ff';
  const icons = [[42, 132, 'HELMET'], [62, 132, 'REPULSOR'], [82, 132, 'MISSILE'], [52, 150, 'SHIELD'], [72, 150, 'THRUST']];
  const glyph = [
    'M-3,2 V-1 Q0,-5 3,-1 V2 Z M-2,0 H2',
    'M0,0 m-3,0 a3,3 0 1 0 6,0 a3,3 0 1 0 -6,0 M0,-1 v2',
    'M-3,3 L3,-3 M1,-3 H3 V-1',
    'M0,-3.5 L3,-2 V1 Q3,3 0,4 Q-3,3 -3,1 V-2 Z',
    'M-2,-3 L0,3 L2,-3 M-3,-1 H3',
  ];
  const inner = `
    <g fill="none" stroke="${V}" stroke-width=".6">
      ${tape(160, 8, 12, V)}
      <path d="M160,17.5 l-2,2.6 h4 Z" fill="${V}"/>
      <!-- left: tilted info panel -->
      <g transform="translate(14 58) skewY(5)">
        <rect width="84" height="46" fill="rgba(40,10,70,.35)" stroke-opacity=".5"/>
        <path d="M0,10 H84" stroke-opacity=".4"/>
        ${[16, 21, 26, 31, 36].map((y, i) => `<path d="M4,${y} H${30 + (i * 13) % 40}" stroke-width="1.3" opacity="${0.25 + (i % 3) * 0.2}"/>`).join('')}
      </g>
      <!-- bottom left: hexagon system icons -->
      ${icons.map(([x, y], i) => `<path d="${hex(x, y, 9, 30)}" ${i === 2 ? `fill="rgba(255,90,223,.25)" stroke="${P}"` : 'opacity=".8"'}/><path transform="translate(${x} ${y})" d="${glyph[i]}" ${i === 2 ? `stroke="${P}"` : ''}/>`).join('')}
      <!-- right: nested hexagon target frame -->
      <g transform="translate(244 78)">
        <path d="${hex(0, 0, 26, 0)}" opacity=".35"/><path d="${hex(0, 0, 20, 0)}" stroke-dasharray="3 2"/>
        <path d="${hex(0, 0, 13, 0)}" stroke="${R}" stroke-width="1.2"/><path d="${hex(0, 0, 7, 0)}" fill="rgba(255,59,92,.35)" stroke="${R}"/>
        <g class="spin c"><circle r="30" stroke="none"/><path d="${arc(0, 0, 30, 20, 80)} ${arc(0, 0, 30, 200, 260)}" stroke="${P}" stroke-width="1.2"/></g>
      </g>
      <path d="M244,112 V124 H212" opacity=".6"/>
      <!-- far right: holographic suit -->
      <g transform="translate(298 92)" stroke="${C}" stroke-width=".5" opacity=".8">
        <path d="M-3,-30 h6 v6 h-6 Z M-7,-22 H7 L6,-4 H-6 Z M-7,-21 L-11,-6 M7,-21 L11,-6 M-5,-4 L-6,18 M5,-4 L6,18"/>
        <circle cx="0" cy="-16" r="1.6" fill="${C}"/>
      </g>
      <!-- centre -->
      <path d="${hex(160, 90, 8, 30)}" opacity=".7"/><path d="M160,78 v-4 M160,102 v4 M148,90 h-4 M172,90 h4"/>
      <!-- bottom: biometrics -->
      <path class="ecg" d="M200,160 h8 l2,-5 l3,11 l3,-16 l3,10 h10 l2,-4 l3,10 l3,-15 l3,8 h10" stroke="${P}" stroke-width=".8"/>
    </g>
    <g fill="${V}">
      ${t(160, 27, 4.6, '000', 'class="hdg" text-anchor="middle" font-family="Share Tech Mono"')}
      ${t(16, 22, 6.5, 'F.R.I.D.A.Y.', 'font-family="Orbitron" font-weight="700"')}
      ${t(16, 29, 3.6, 'COMBAT ASSIST · 3 HOSTILES TRACKED')}
      <g transform="translate(14 58) skewY(5)">${t(4, 7, 4, 'TARGET VULNERABILITY', `fill="${R}" font-family="Orbitron" font-weight="700"`)}${t(4, 43, 3, 'REAR SERVO · 2 WEAK POINTS', `fill="${V}"`)}</g>
      ${icons.map(([x, y, l]) => t(x, y + 13.5, 2.4, l, 'text-anchor="middle" opacity=".8"')).join('')}
      ${t(244, 116, 3.6, 'LOCKED', `fill="${R}" text-anchor="middle" class="blink"`)}
      ${t(298, 116, 3, 'SUIT 87%', `fill="${C}" text-anchor="middle"`)}
      ${t(200, 172, 3.2, 'HR 112 · O2 97%')}
    </g>`;
  const wash = `<rect width="320" height="180" fill="#6b1fb0" opacity=".22" style="mix-blend-mode:screen"/>
    <rect width="320" height="180" fill="#2a0a45" opacity=".25"/>`;
  return frame('friday', inner, V, { under: wash });
}

// ---------------------------------------------------------------
//  E.D.I.T.H. (Far From Home): seen through the glasses, a row of blue rounded panels (retina scan,
//  ID detail with a face mesh and DNA, a reconstruction globe), red corner accents, hex-grid trim.
// ---------------------------------------------------------------
function edith() {
  const B = '#7cc8ff', R = '#ff4a5a';
  const panel = (x, w, title) => `
    <rect x="${x}" y="96" width="${w}" height="56" rx="6" fill="rgba(10,40,90,.45)" stroke="${B}" stroke-width=".7"/>
    <path d="M${x + 6},96 H${x + 18} M${x + w - 18},152 H${x + w - 6}" stroke="${B}" stroke-width="1.8"/>
    <path d="M${x + w - 7},99 h4 v4" stroke="${R}" stroke-width=".7" fill="none"/>
    ${t(x + 5, 103, 2.8, title, `fill="${B}" stroke="none"`)}`;
  let helix = '';
  for (let k = 0; k <= 16; k++) {
    const x = 142 + k * 2.3, y1 = 146 + 2.6 * Math.sin(k * 0.8), y2 = 146 - 2.6 * Math.sin(k * 0.8);
    helix += `<path d="M${x.toFixed(1)},${y1.toFixed(1)} V${y2.toFixed(1)}" opacity=".6"/><circle cx="${x.toFixed(1)}" cy="${y1.toFixed(1)}" r=".5" fill="${B}"/><circle cx="${x.toFixed(1)}" cy="${y2.toFixed(1)}" r=".5" fill="${k % 4 ? B : R}"/>`;
  }
  let hexes = '';
  for (let k = 0; k < 7; k++) hexes += `<path d="${hex(70 + k * 5.2, 158 + (k % 2) * 3, 2.8, 30)}"/><path d="${hex(220 + k * 5.2, 158 + (k % 2) * 3, 2.8, 30)}"/>`;
  const lens = 'M18,40 Q16,18 46,16 H274 Q304,18 302,40 L296,150 Q292,172 262,172 H58 Q28,172 24,150 Z';
  const inner = `
    <g fill="none" stroke="${B}" stroke-width=".6">
      <path d="${lens}" opacity=".35" stroke-width="1.2"/>
      ${panel(80, 58, 'IRIS · RETINA SCAN')}${panel(140, 42, 'ID · DETAIL')}${panel(184, 58, 'RECONSTRUCTION')}
      <!-- retina -->
      <g transform="translate(106 126)"><circle r="14" opacity=".4"/><circle r="10" stroke-width="1.6" stroke-dasharray="1 1"/><circle r="4" fill="rgba(124,200,255,.3)"/>${ticks(0, 0, 15, 17, 30)}</g>
      <rect x="120" y="106" width="12" height="9" stroke="${R}"/><path d="M120,115 L114,120" stroke="${R}"/>
      <!-- face mesh -->
      <g transform="translate(161 124)" stroke-width=".4"><ellipse rx="9" ry="12" fill="rgba(80,150,255,.35)"/>
        <path d="M-9,-4 Q0,-1 9,-4 M-9,3 Q0,6 9,3 M-5,-11 Q-7,0 -5,11 M5,-11 Q7,0 5,11 M0,-12 V12"/>
        <path d="M-4,-2 h2 M2,-2 h2 M-2,5 h4" stroke-width=".8"/></g>
      ${helix}
      <!-- globe -->
      <g transform="translate(213 126)"><circle r="16" opacity=".8"/><ellipse rx="7" ry="16" opacity=".5"/><ellipse rx="13" ry="16" opacity=".35"/>
        <path d="M-16,0 H16 M-14,-8 H14 M-14,8 H14" opacity=".5"/><circle cx="5" cy="-4" r="1.8" fill="#4cff9a" stroke="none"/>
        <g class="spin c"><circle r="19" stroke="none"/><path d="${arc(0, 0, 19, 0, 50)}" stroke="${R}" stroke-width="1.4"/></g></g>
      <g opacity=".55">${hexes}</g>
      <rect x="196" y="40" width="88" height="12" fill="rgba(0,0,0,.4)"/>
      <rect class="blink" x="244" y="42" width="18" height="8" fill="${B}" opacity=".3"/><rect x="266" y="42" width="14" height="8"/>
    </g>
    <g fill="${B}">
      ${t(34, 34, 6.5, 'E.D.I.T.H.', 'font-family="Orbitron" font-weight="700"')}
      ${t(34, 41, 3.6, 'EVEN DEAD, I’M THE HERO')}
      ${t(34, 54, 3.6, 'STARK SATELLITE NET · 37 ONLINE')}${t(34, 60, 3.6, 'HEADING <tspan class="hdg">000</tspan>')}
      ${t(200, 48.5, 4, 'DRONE STRIKE?')}${t(247, 48.6, 3.8, 'YES')}${t(268, 48.6, 3.8, 'NO')}
      ${t(104, 147, 2.8, 'MATCH 99.2%', 'text-anchor="middle"')}${t(213, 147, 2.8, 'LOCATING…', 'text-anchor="middle"')}
    </g>`;
  // the frames of the glasses: dark outside the lens
  const rim = `<path fill="#05070b" opacity=".78" fill-rule="evenodd" d="M-20,-20 H340 V200 H-20 Z ${lens}"/>`;
  return frame('edith', inner + rim, B, { vig: 80, dark: 0.6 });
}

// ---------------------------------------------------------------
//  K.A.R.E.N. (Homecoming): the suit's HUD seen through the mask's two lenses at night
// ---------------------------------------------------------------
function karen(c) {
  const eyeL = 'M150,96 Q118,108 76,128 Q40,140 30,110 Q24,72 60,52 Q100,34 136,62 Q150,76 150,96 Z';
  const eyeR = 'M170,96 Q202,108 244,128 Q280,140 290,110 Q296,72 260,52 Q220,34 184,62 Q170,76 170,96 Z';
  const sel = ticks(84, 100, 17, 21, 12);
  const inner = `
    <g fill="none" stroke="currentColor" stroke-width=".7">
      <path d="${eyeL} ${eyeR}" opacity=".5" stroke-width="1.2"/>
      <circle cx="84" cy="100" r="15" opacity=".5"/>${sel}
      <path class="spin" style="transform-origin:84px 100px" d="${arc(84, 100, 19, -15, 15)}" stroke-width="3"/>
    </g>
    <g fill="currentColor">
      ${t(60, 70, 6.5, 'K.A.R.E.N.', 'font-family="Orbitron" font-weight="700"')}
      ${t(60, 78, 4.2, 'GOOD EVENING, PETER')}
      ${t(66, 126, 4.2, 'RICOCHET WEB')}${t(52, 132, 3.8, '1 OF 576 COMBINATIONS')}
      ${t(200, 116, 4.2, 'INSTANT KILL · OFF', 'fill="#ff7a90"')}
      ${t(196, 124, 3.8, 'HEART RATE ELEVATED<tspan class="blink"> ●</tspan>')}
      ${t(206, 64, 3.8, 'HEADING <tspan class="hdg">000</tspan>')}
    </g>
`;
  const lenses = `<rect width="320" height="180" fill="#05040c" opacity=".35"/>
    <path fill="#0a0a10" opacity=".94" fill-rule="evenodd" d="M-20,-20 H340 V200 H-20 Z ${eyeL} ${eyeR}"/>
    <path d="${eyeL} ${eyeR}" fill="none" stroke="#2a2a36" stroke-width="3"/>`;
  return frame('karen', inner, c, { dark: 0.5, under: lenses });
}

// Things pinned to places in each 360° photo: u, v are fractions across and down the equirectangular image
const MARKS = {
  jarvis: [{ u: 0.47, v: 0.44, label: 'BOGEY · F-22 RAPTOR', sub: 'TRACKING · 3.4 KM', kind: 'lock' }],
  friday: [
    { u: 0.415, v: 0.37, label: 'HOSTILE 01', sub: 'THREAT 94%', kind: 'hostile' },
    { u: 0.6, v: 0.4, label: 'HOSTILE 02', sub: 'THREAT 88%', kind: 'hostile' },
    { u: 0.86, v: 0.43, label: 'HOSTILE 03', sub: 'THREAT 71%', kind: 'hostile' },
  ],
  edith: [
    { u: 0.39, v: 0.38, label: 'SCANNING', sub: 'ID: CIVILIAN · LOW', kind: 'scan' },
    { u: 0.55, v: 0.24, label: 'DRONE 02', sub: 'STARK SAT LINK', kind: 'drone' },
  ],
  karen: [
    { u: 0.07, v: 0.33, label: 'UNKNOWN FLYER', sub: '140 M · WINGED', kind: 'lock' },
    { u: 0.16, v: 0.42, label: 'RECON DRONE', sub: 'DEPLOYED', kind: 'drone' },
  ],
};
// Where each view starts (u across the photo) and which photo (CC0, Poly Haven)
const PANO = {
  jarvis: { src: 'pano/jarvis.jpg', u: 0.52, credit: 'Qwantani Dusk 2 (pure sky)' },
  friday: { src: 'pano/friday.jpg', u: 0.45, credit: 'Roofless Ruins' },
  edith:  { src: 'pano/edith.jpg',  u: 0.4,  credit: 'Cobblestone Parish Road' },
  karen:  { src: 'pano/karen.jpg',  u: 0.1,  credit: 'Modern Buildings Night' },
};
const COLOUR = { jarvis: '#ffe6d2', friday: '#d7b8ff', edith: '#7cc8ff' };

const DESIGNS = { jarvis, friday, edith, karen };
global.HUD = {
  svg: (id, colour) => (DESIGNS[id] ? DESIGNS[id](colour) : ''),
  marks: id => MARKS[id] || [],
  pano: id => PANO[id] || null,
  colour: (id, fallback) => COLOUR[id] || fallback,
};
})(window);
