# Pending: manual steps for Julian

- [x] **Connect Workers Builds**: done 2026-12-10. `main` auto-deploys, PR previews off.
- [x] **Repair the Drive copy**: done 2026-12-11. The broken `stark-db` folder was replaced by a fresh `stark-armoury` clone.
- [x] **Rename the local dev clone**: done 2026-12-11 (`C:\Users\Temp\dev\stark-armoury`).

## Real 3D models (decided 2026-12-11)

Quality bar = the Hulkbuster: hand-made fan models only, credited; no AI-generated shapes (tried for Mk III /
XLII, rejected: fine from the front, bad once rotated); no game rips. Where a Mark has no model of its own, it
is a **reskin** of a base armour: the page recolours the base's materials per Mark (`paint:` in `looks`).

Download each as **glTF / GLB** (Sketchfab needs your login) into `refs/models/<name>/`. All four were checked:
uploaded by the person who made them, CC BY.

- [x] Hulkbuster (XLIV), Mark V, Igor (XXXVIII), Mark 42: own models, built.
- [x] Mark 7 base: Mark VII, plus reskins for III, IV, VI.
- [x] Mark 85 base: Mark LXXXV, plus reskins for XLIII, XLV, XLVI (XLVI now has its own model).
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
- [ ] **Decide on the Mark 42** (`models/xlii.glb`, thesilent33). It has exactly 4,982 faces, the same as two uploads from
      2014 by F12berlinetta and beholdmidia, made two years before thesilent33's. That suggests a common source (likely a game),
      even though its description says "Maya work". Keep it, or drop it back to the procedural suit?
- [ ] More reskins: Iron Legion (VIII to XLI) from the Mark 7 / Mark 85 bases, once the look is approved.
- [ ] Compare on dev before anything goes to `main`.
