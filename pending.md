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
- [ ] **Mark II and the Iron Legion**: nothing hand-made with a usable licence on Sketchfab. Printables and
      Thingiverse have human-made printable suits (e.g. Printables 22892 "Iron Man Mk3 Helmet & Suit"), but those
      sites block automated reading: browse them and send links that fit.
- [ ] More reskins: Iron Legion (VIII to XLI) from the Mark 7 / Mark 85 bases, once the look is approved.
- [ ] Compare on dev before anything goes to `main`.
