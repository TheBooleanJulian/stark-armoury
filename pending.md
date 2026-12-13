# Pending: manual steps for Julian

- [x] **Connect Workers Builds**: done 2026-12-10. `main` auto-deploys, PR previews off.
- [x] **Repair the Drive copy**: done 2026-12-11. The broken `stark-db` folder was replaced by a fresh `stark-armoury` clone.
- [x] **Rename the local dev clone**: done 2026-12-11 (`C:\Users\Temp\dev\stark-armoury`).

## Real 3D models (decided 2026-12-11, loosened 2026-12-13)

**Rule since 2026-12-13:** game rips are allowed when no hand-made model exists. Their credit names the game, its publisher and
the uploader, plus "game asset, fan use only" (as for Mark I). AI-generated models stay banned. A hand-made model replaces a
rip whenever one turns up.

- [x] **Game rips built 2026-12-13**: Balmung's Iron Man 3 (Gameloft) pack from TheRPF gives Marks II, XVII, XXII,
      XXXIII, XXXV, XXXVII, XXXIX and XL; Shivam.Yadav's Bleeding Edge gives Mark L. Not used: Risingprime250's Nightclub
      (Julian: too slim, unlike the film suit), the PS3 Mark 2 (T-pose; lowering its arms bent them into the chest),
      lunchbox7985's Mark 33 and 3D WORLD's Shotgun (Balmung's originals used instead) and the pack's Igor (JorelPaul's
      hand-made one stays). Also from the pack: Marks III, IV and VI (replacing the Mark 7 reskins, whose shapes were
      the Mark 7's) and XXV Striker (the game's "Thumper"). Marks V and VII keep their hand-made models.
- [x] **Mark XLIII and XLV from 3D Warehouse**: built 2026-12-13 (Collada via `tools/dae2obj.py`); the Mark 85
      recolours are gone. `refs/incoming/` cleared; sources kept in `refs/models/` (`im3-gameloft`, `bleeding-edge`,
      `w3d-immark43`, `w3d-immark46`):
      - Mark 43: https://3dwarehouse.sketchup.com/model/u060eb09f-836b-454c-8447-c22d44a53bbc
      - Mark 45: https://3dwarehouse.sketchup.com/model/u45389ecb-c17f-4484-977c-6de1a085f8e7
- [ ] **Hall of Armor wiki page** (https://ironman.fandom.com/wiki/Hall_of_Armor): fandom blocks automated reads, so
      save it as a PDF or screenshots into `refs/imgs/` if the code names and types should be checked against it.
      Arc reactor shapes were checked 2026-12-13 against `hall-grid-I-XLVII-complete.png` instead.
- [ ] **Still without a model**: XLIX Rescue. Rescue searched again 2026-12-13 (Sketchfab, 3D Warehouse, web):
      - "Rescue MFF" by 20062020year (Sketchfab, CC BY, from Marvel Future Fight; original by sidgara,
        https://www.deviantart.com/sidgara/art/Rescue-MFF01-887792212): the white-and-gold comic design. Downloaded
        2026-12-13 into `refs/models/mff-rescue/rescue_mff.glb` (9,574 triangles, three textured materials
        `hero_rescue02_01/02/03`; `_02` also has a glow map). Not on the site.
      - [ ] **Julian: recolour it yourself** (white plates to blue, keep the gold), if you want it:
            1. Blender: delete the cube, File → Import → glTF 2.0 → `rescue_mff.glb`. Save the .blend, then
               File → External Data → Unpack Resources → "Write files to current directory" (PNGs in `textures/`).
            2. Per PNG in GIMP / Photopea: duplicate the layer; select the white plates (GIMP Select → By Color,
               threshold ~40; Photopea Select → Color Range; shift-click more shades); Select → Grow 1–2 px; fill
               a new layer with the colour in **Multiply** mode (or Color / Overlay, or lower opacity); flatten and
               export as PNG with the same name and size.
            3. Blender Shading tab: Image → Reload on each texture; touch up in Texture Paint mode, Image → Save.
            4. File → Export → glTF 2.0, glTF Binary (.glb), defaults, e.g. `rescue_mff_tbj.glb`, into `refs/incoming/`.
      - Lead: a GTA V player mod, "Rescue Armor (Pepper Potts)", https://ro.gta5-mods.com/player/rescue-armor-avengers-endgame-pepper-potts-iron-man
        (GTA formats; origin unknown). Paid: RenderHub "Rescue Low Poly" (IP-restricted licence).
      - Julian found a front photo of the Hot Toys figure (2026-12-13, `refs/imgs/rescue-hottoys-xxmcufan2020xx.png`): used
        to repaint the code-built suit; a picture only, so no model from it (image-to-3D would be AI-made).
- [ ] **Veronica** (the Hulkbuster's satellite and drop pod), searched 2026-12-13: no free model. Sketchfab and 3D Warehouse
      have none; paid listings ([TurboSquid, editorial only](https://www.turbosquid.com/3d-models/hulkbuster-iron-man-mk-44-veronica-922586),
      [CGTrader](https://cgtrader.com/3d-models/character/sci-fi/hulkbuster-marvel-avengers-ironman-mk-44-veronica-hulk-3d))
      are the Hulkbuster itself under the name Veronica, not the satellite. Julian's call: buy one, or have the page build
      a simple Veronica pod in code beside the Hulkbuster.
- [x] **Fabio D.'s Iron Legion series on 3D Warehouse**: all 25 built 2026-12-13 (X and XIII last), (found 2026-12-13): one hand-built SketchUp model per Mark,
      VIII to XLI, 2013–14, 50–100k polygons, flat colours (no textures), arms down. A step below the game models in
      polish (faceted, flat paint), but hand-made. Decide whether that bar is acceptable; if so, start with a pilot
      of three, compare on the wall, then do the rest. Download **GLB** if offered (else the Collada .zip) into
      `refs/incoming/`; search "IRON MAN MARK <n>" by Fabio D. on 3dwarehouse.sketchup.com.
      - Colours match the Hall of Armor: VIII, IX, X, XI, XIV, XVIII, XIX Tiger, XX, XXI Midas, XXVI Gamma, XXIX,
        XXX Blue Steel, XXXIV Southpaw, XXXVI Peacemaker, XLI Bones. Pilot XIX, XXVI, XXXVI built 2026-12-13 (`flat` builds, see tools/README.md); the rest await Julian's go-ahead and downloads.
      - Off and would need repainting on the page: XII, XIII, XV (white/gold, not gunmetal), XVI (red, titled
        "stealth"; Nightclub is dark), XXIII (camouflage; Shades is silver), XXIV (Tank should be brown),
        XXVII, XXVIII, XXXI ("Typhon", dark green), XXXII (red/gold; Romeo is black).
      - Rejected: mitchellgarcia1009's Legion on Sketchfab (~600 faces each), ZeTime's Mark 11 (first Blender model,
        blocky), an untextured 2025 "Mark 14" by Pink (no provenance), Максим Б.'s 3D Warehouse uploads (same
        Gameloft rips we already have). No Rescue (XLIX) found on Sketchfab or 3D Warehouse.
- Original download list (done):
      - Mark II: uzzi47, "Iron Man Mark 2 (Iron Man 2 - PS3)" (ripped from Iron Man 2, PS3, © Marvel & SEGA 2010; the
        description credits BigChillGhost's QuickBMS script): https://sketchfab.com/models/f14ceb54e3ef4fff9b50b4da4bfc5d96
      - Mark XVI Nightclub: Risingprime250 (no description; the same mesh as beholdmidia's 2016 set, probably from Iron Man 3 by
        Gameloft): https://sketchfab.com/models/ceb19809310847ad84a3cafd87745701
      - Mark XXXIII Silver Centurion: lunchbox7985 ("not made by me"; source: a 3D Warehouse upload from the Iron Man 3 game):
        https://sketchfab.com/models/626afb79391a43188ee86c1bc72d494f
      - Mark XL Shotgun: 3D WORLD (same set as Nightclub): https://sketchfab.com/models/cb8878daebde4509b15528d0e2c2c16d
      - Mark L Bleeding Edge: Rein2610, "Marvels Future Fight - Iron Man Infinity War" (from Marvel Future Fight, Netmarble):
        https://sketchfab.com/models/46984cdf6b64483f8379033646ac8f92
- [x] **TheRPF thread "[Iron Man 3 armors] 3D models release"**: downloaded 2026-12-13 (IM3 armor.rar, IM armor.rar).
      Later pages may hold more suits (posters asked for War Machine and Iron Patriot):
      https://www.therpf.com/forums/threads/iron-man-3-armors-3d-models-release-for-reference-or-foundation.183705/

Quality bar = the Hulkbuster: hand-made fan models only, credited; no AI-generated shapes (tried for Mk III /
XLII, rejected: fine from the front, bad once rotated); no game rips. Where a Mark has no model of its own, it
is a **reskin** of a base armour: the page recolours the base's materials per Mark (`paint:` in `looks`).

Download each as **glTF / GLB** (Sketchfab needs your login) into `refs/models/<name>/`. All four were checked:
uploaded by the person who made them, CC BY.

- [x] Hulkbuster (XLIV), Mark V, Igor (XXXVIII), Mark 42: own models, built.
- [x] Mark 7 base: Mark VII (the III, IV and VI reskins were replaced by their own models 2026-12-13).
- [x] Mark 85 base: Mark LXXXV (the XLIII, XLV and XLVI reskins were replaced by their own models).
- [x] **Mark I**: kept, decided 2026-12-11. It is Nathang30's re-texture of a Marvel Duel (NetEase) model,
      credited in full on the page, in the modal and in `models/CREDITS.md`.
- [ ] **Send the permission message to Nathang30** (draft: `docs/nathang30-message.md`), via Sketchfab or
      Instagram @dolgasstudio. If they say no, delete `models/i.glb` and its `looks` entry (Mark I falls back
      to the procedural suit).
- [x] **Mark 46 and Mark 47**: built 2026-12-12 (arms lowered in Blender, painted on the page). The 46 is Keycon's file
      re-shared by Gource and the 47 shares its rig; Keycon calls it a "blender port", so where they came from first is unknown.
- [ ] **Mark II and the Iron Legion** (searched again 2026-12-12; every downloadable Sketchfab hit is a game rip,
      AI-made or a ~500-face toy). Leads to act on:
      - [ ] **grandriley's "Iron Man"** (CC BY-NC, downloadable; Mark VII style, same artist as the Hulkbuster):
            https://sketchfab.com/3d-models/iron-man-69dde1ad49e94852984e3d83928efd65. Check it is full-body; if so,
            download it as a better base for the Iron Legion reskins.
      - [ ] **Ask Aurélien Leroy (aurel91)** for the Mark II (hand-made, not downloadable, no licence):
            https://sketchfab.com/3d-models/iron-man-mark-ii-742bbb39bd3145688a799650ec63af6a
      - [ ] **Printables "Iron Man Mark II (2)" by ShaggyDawg** (CC, STL figure): https://www.printables.com/model/1867790-iron-man-mark-ii-2.
            Check it's a full suit and human-made, then download the STL.
      - [x] Run `docs/model-search-prompt.md` through ChatGPT (2026-12-13). It found no new usable model. Its Sketchfab
            "collection" leads for the Legion suits are all beholdmidia's 2016 low-poly batch (no licence, not downloadable, probably a game rip): rejected.
            New permission candidates (not downloadable, no licence):
            - Alex Lysenko, Mark IX: https://sketchfab.com/3d-models/iron-man-mark-ix-c1bd7937b7c147dba179ce8815259333
            - SoMuch3D, Mark XLIII: https://www.artstation.com/artwork/3GmvD
            - Josh Herman, Mark 45: https://droidsforsale.artstation.com/projects/yD4WJ
            - Jackson Omlid, Mark 50: https://jomlid.artstation.com/projects/nYWxB6
            - Nicholas Pleasant, Mark 2 & 3 (unfinished): https://nap3d.artstation.com/projects/bZakn
      - [ ] Run the prompt through Gemini / Perplexity too (optional).
- [x] **Mark 42** (`models/xlii.glb`, thesilent33): kept, decided 2026-12-13. It has exactly 4,982 faces, the same as two
      uploads from 2014, so it may come from a game, even though its description says "Maya work".
- [ ] Iron Legion (VIII to XLI) still without models: Julian prefers each Mark's own model over a recolour, so
      keep searching rather than reskinning.
- [ ] Compare on dev before anything goes to `main`.
