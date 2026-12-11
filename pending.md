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
- [x] Mark 85 base: Mark LXXXV, plus reskins for XLIII, XLV, XLVI (XLV and XLVI look alike: same shape).
- [ ] **Mark I**: the Nathang30 model turned out to be ripped from Marvel Duel (NetEase), per its LICENSE
      file, and its terms also ask for permission first. Decide: keep the procedural Mark I, or ask Nathang30
      and accept a game-derived asset (takedown risk).
- [ ] More reskins: Iron Legion (VIII to XLI) from the Mark 7 / Mark 85 bases, once the look is approved.
- [ ] Compare on dev before anything goes to `main`.
