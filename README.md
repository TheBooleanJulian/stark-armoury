<p align="center"><img src=".github/assets/hero.png" alt="Stark Armoury: the top of the armoury wall, Marks I to V in lit alcoves" width="100%"></p>

<div align="center">

# Stark Armoury

**Every Iron Man suit Tony Stark built, racked on one tall armoury wall you ride down on a moving platform, plus a searchable suit index and AI archive.**

**Live:** https://stark-armoury.thebooleanjulian.dev

![HTML](https://img.shields.io/badge/-HTML-E34F26?logo=html5&logoColor=white)
![JavaScript](https://img.shields.io/badge/-JavaScript-F7DF1E?logo=javascript&logoColor=black)
![License](https://img.shields.io/badge/license-AGPLv3%20%2B%20Commercial-00D4C8.svg)

</div>

---

> *"Part of the journey is the end."*

## What it does

Stark Armoury is a single-file, zero-dependency web page cataloguing every Iron Man suit and AI system from the MCU films. It opens on the armoury: one tall wall of lit alcoves, five per row, starting with Mark I at the top left. Scroll (or use the platform console) to ride down through every Mark. Click any suit to inspect it, or switch to the Suit Index to search and filter.

## Features

- **50 Iron Man suits** — every Mark from I through LXXXV, with film of first appearance and primary function
- **7 AI systems** — J.A.R.V.I.S., F.R.I.D.A.Y., E.D.I.T.H., K.A.R.E.N., DUM-E, U, and Butterfingers
- Search suits by name, function, or mark number
- Filter by film (Iron Man 1–3, Avengers, Age of Ultron, Civil War, Infinity War, Endgame, Homecoming)
- **3D-rendered suits**: real 3D models (credited fan models, game assets and hand-built SketchUp suits, see `models/CREDITS.md`) for all but one Mark (XLIX Rescue), which is real-time WebGL models built in code from primitives, driven by a per-suit look table (plating colours, frame size, reactor shape, helmet, extras like nanotech or claws). Painted-metal shading, light-strip reflections and glowing eyes, reactor and repulsors. These are original renders, not film assets. Browsers without WebGL get the older flat SVG figures
- **Armoury wall** (landing view): one tall wall in an underground shaft (rock face with parallax, riveted steel pilasters, girders, pipe runs, level plates and beacons, blast doors at the top, a grated workshop floor at the bottom). Five alcoves per row, each with side light strips, a downlight and a holographic placard (Mark, name, specialty) above the helmet line. Large suits (Hulkbuster, Igor) take a 2×2 bay and are drawn to scale against the standard suits. A platform console shows level, depth and era
- **Inspection view**: 3D model you can drag to rotate (it turns slowly on its own), HUD callouts that follow the model, an Armor / Schematic (wireframe) toggle, frame and core specs, and prev/next browsing (arrow keys work too)
- **AI HUD mock-ups**: J.A.R.V.I.S., F.R.I.D.A.Y., E.D.I.T.H. and K.A.R.E.N. each show an original, animated SVG mock-up of their heads-up display
- **Lab robots in 3D**: DUM-E, U and Butterfingers are rotatable 3D models (drag to turn)
- **Background music**: the ♪ BGM button plays a YouTube mix through YouTube's own embedded player, which stays visible while it plays (closing it stops the music). Nothing plays until the visitor clicks
- **Credits**: music, trademark and artwork credits, plus the disclaimer, in the CREDITS dialog and the footer
- Short boot sequence on first visit per session (click to skip; skipped entirely with reduced motion)
- Fully responsive — works on mobile and desktop

## Tech Stack

| Layer | Choice |
|---|---|
| Frontend | Pure HTML, CSS, and vanilla JavaScript — zero dependencies, zero build step |
| 3D | Real models (GLB in `models/`) drawn with three.js r170, vendored in `js/vendor/three` (no build step); every other suit uses the hand-written WebGL renderer in `js/forge.js` |
| Model pipeline | Build-time only, in `tools/`: Node + gltf-transform to slim licensed fan models for the web (see `tools/README.md`) |
| Fonts | Google Fonts: Orbitron, Share Tech Mono, Barlow |
| Structure | `index.html`, scripts in `js/`, models in `models/` |

## Screenshots

_Screenshots coming soon._

## Quick Start

```bash
git clone https://github.com/TheBooleanJulian/stark-armoury
cd stark-armoury
# Open in browser — no server needed
open index.html
```

## Deployment

Hosted on Cloudflare Workers as static assets (no Worker script) at https://stark-armoury.thebooleanjulian.dev. `wrangler.jsonc` holds the config and `.assetsignore` keeps everything except `index.html` from being served.

```bash
# from an up-to-date main
npx wrangler deploy
```

Workers Builds deploys automatically on every push to `main` (no build command; deploy command `npx wrangler deploy`; PR previews off). `npx wrangler deploy` by hand still works if needed.

## Project Structure

```
stark-armoury/
|-- index.html      # Data, styles and app logic
|-- js/forge.js     # WebGL renderer + procedural suit and robot models
|-- js/hud.js       # SVG HUD mock-ups for the AIs
|-- js/real3d.js    # Draws the real models with three.js, same options as forge.js
|-- js/vendor/three # three.js r170 (MIT), copied by tools/vendor-three.mjs
|-- models/         # Web-ready GLB suits + CREDITS.md (licences)
|-- tools/          # Build-time model pipeline (not served)
|-- wrangler.jsonc  # Cloudflare Workers static-assets config
|-- .assetsignore   # Files Cloudflare must not serve
|-- README.md
`-- LICENSE
```

## Data Coverage

| Film | Suits |
|------|-------|
| Iron Man (2008) | Marks I–III |
| Iron Man 2 (2010) | Marks IV–VI |
| The Avengers (2012) | Mark VII |
| Iron Man 3 (2013) | Marks VIII–XLII (Iron Legion) |
| Age of Ultron (2015) | Marks XLIII–XLV incl. Hulkbuster |
| Civil War (2016) | Mark XLVI |
| Homecoming (2017) | Mark XLVII |
| Infinity War (2018) | Mark L (Bleeding Edge) |
| Endgame (2019) | Marks XLIX (Rescue) + LXXXV |

## Status / Roadmap

- [x] Full suit and AI system archive with search and filtering
- [x] Detail modal per suit
- [x] Responsive layout
- [x] Timeline/chronological view across films (the armoury wall descends in order of first appearance)
- [x] Rendered suit visuals

## Changelog

- **2026-12-13**: Rescue (XLIX), still code-built, repainted after a photo of the film suit: royal blue with champagne-gold faceplate and trim, triangular reactor (was blue and purple)
- **2026-12-13**: Marks X and XIII get their models too (Fabio D.), completing the Iron Legion; only XLIX Rescue is still code-built
- **2026-12-13**: The wall opens straight onto the real models (every model starts downloading with the page; the code-built suit now stands in only for Marks without one: X, XIII and XLIX). The game models and Igor are glossier, so every suit shares the same polished-metal look
- **2026-12-13**: The Iron Legion gets real models: 23 of Marks VIII to XLI are hand-built SketchUp suits by Fabio D. (3D Warehouse), some recoloured to match the film's Hall of Armor, with glowing reactors and eyes. Mark II is now bare metallic silver. Red Snapper's and Striker's arms hang clear of the torso
- **2026-12-13**: Marks XLIII and XLV get their own models (3D Warehouse, The Captain) instead of recoloured Mark 85s; no Mark is a recolour any more
- **2026-12-13**: Arc reactor shapes checked against the Hall of Armor: new upright and horizontal rectangular reactors (XIII, XXII, XXIII, XXV, XXVI, XXXV, XXXVI, XXXVIII, XL), triangular for XV, XXXIII and XXXIX, oversized for XVIII, XXIV, XXIX and XXXII. Hot Rod gets its red legs and flames; Red Snapper stands with its arms down
- **2026-12-13**: Marks III, IV and VI get their own models instead of recoloured Mark 7s; XXV Striker gets one too (all from the Iron Man 3 game)
- **2026-12-13**: Real models for nine more Marks: II, XVII Heartbreaker, XXII Hot Rod, XXXIII Silver Centurion, XXXV Red Snapper, XXXVII Hammerhead, XXXIX Gemini and XL Shotgun from *Iron Man 3: The Official Game* (Gameloft, extracted by Balmung), and L Bleeding Edge (game asset uploaded by Shivam.Yadav). Game assets are now used, credited, where no hand-made model exists; the Mark XLII turned out to be one too
- **2026-12-12**: Marks XLVI and XLVII get their own models (Keycon's Mark 46 and a Mark 47 built on it, shared by Gource, CC BY 4.0), posed and painted; empty bays are powered down
- **2026-12-11**: AI HUDs rebuilt from film stills (J.A.R.V.I.S. warm curved panels with weapon readouts, F.R.I.D.A.Y. violet hexagons, E.D.I.T.H. blue glasses panels) and set inside 360° photo scenes (CC0, Poly Haven) you drag to look around; markers stay pinned in the scene and the heading follows the view. Mark XLVI no longer described as nanotech
- **2026-12-11**: Real 3D models for 13 Marks: fan models under CC BY 4.0 (Hulkbuster by grandriley, Mark V by wonderstark, Mark 7 by Gource, Mark 85 by HarlowFX, Mark 42 by Joe Nicolas, Igor by JorelPaul), with Marks III, IV, VI, XLIII, XLV and XLVI as recoloured Mark 7 / Mark 85 bases; drawn with three.js on the wall and in the inspection view. Mark I uses Nathang30's model (CC BY-NC-SA 4.0, re-textured from Marvel Duel). The inspection view now labels only each Mark's distinctive features, shows a film quote (from Wikiquote) where one can be checked, and credits the model's maker
- **2026-12-11**: Suits rebuilt against the in-film armoury displays: anatomical body surfaces with fitted, bevelled plates; head-shaped helmet with a conforming faceplate; per-Mark paint layouts (e.g. Mk III gold face, biceps and thighs) and corrected colours; new Hulkbuster frame, also used for Igor
- **2026-12-11**: Suits remodelled closer to the film armour (dark undersuit with layered plates and seams, classic faceplate, segmented abs, gauntlets, knee and shin guards); AI HUDs shown large, one per row
- **2026-12-11**: 3D-rendered suits and lab robots (WebGL, drag to rotate), AI HUD mock-ups, underground shaft artwork, background music via YouTube's player, credits and disclaimer
- **2026-12-10**: Wall order reversed: Mark I at the top left, the platform descends. Workers Builds connected
- **2026-12-10**: Renamed to Stark Armoury (was stark-db). Armoury wall landing view with to-scale large suits; deployed to Cloudflare Workers
- **2026-12-10**: Suit visuals: SVG figure for every Mark, Hall of Armor tab, inspection view with schematic mode, animated AI cores, boot sequence
- **2026-04-08** — Initial release: full suit/AI archive, search, filtering, and detail modal

<!-- tbj:license:start · managed by tbj-brand — edits inside are overwritten -->
## License

This project is dual licensed.

- **Community Edition** — [GNU Affero General Public License v3 (AGPLv3)](LICENSE). Free to use, modify, and self-host. If you distribute a modified version or run it as a network service, you must make the corresponding source available.
- **Commercial License** — for organisations that want to embed, modify, or distribute this software without AGPLv3's obligations. See [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md).
<!-- tbj:license:end -->

---

<div align="center">
<sub>Built by <a href="https://github.com/TheBooleanJulian">@TheBooleanJulian</a></sub>
</div>
