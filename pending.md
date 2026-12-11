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

- [x] **Hulkbuster** (XLIV), grandriley: done, live in PR #14.
- [ ] **Mark 7 by Gource**, base for the classic suits (III, IV, VI, VII, and the Iron Legion reskins):
      https://sketchfab.com/3d-models/iron-man-mark-7-0217589c832a4384b2531c0eb69f7ba5 (867k faces, 8 plain materials: ideal for reskins)
- [ ] **Mark 85 by HarlowFX**, base for the late, sleeker suits (XLII-era onwards, L, LXXXV). Use this upload,
      the author's own; LLIypuk's copy is a re-upload:
      https://sketchfab.com/3d-models/iron-man-mark-85-3d93663855244a378de31657264d6c93
- [x] **Mark V by wonderstark** (suitcase suit): built and on the wall.
      https://sketchfab.com/3d-models/iron-man-mark-v-rig-low-poly-ea6f480ebb0f42d58b34ea1913c457e0
- [ ] **Igor (XXXVIII) by JorelPaul**:
      https://sketchfab.com/3d-models/iron-mans-mk-38-armour-igor-blender-283-ea7d93f269aa42f090d0f3fb42d98b68
- [ ] **Convert Mark 7, Mark 85 and Igor.** They came as `.blend` / `.fbx` source files. Either allow Claude to
      run portable Blender (unzipped into `C:\Users\Temp\dev\_tools`, checksum verified), or download those
      three again in the **glTF** format.
- [ ] **Mark I by Nathang30**: hand-made and fully textured, so no game rip is needed. CC BY-NC-SA
      (non-commercial, fan art only; read the LICENSE file in the download). Download as **glTF**:
      https://sketchfab.com/3d-models/iron-man-mark-1-57b18282c1a84c5899fcc7f67762a386
- [ ] **Mark 42 by thesilent33** (Joe Nicolas): low poly (5k faces), CC BY. His is the earliest of the
      identical uploads, so it's the original, but whether he modelled it himself is unclear. Download as
      **glTF** so it can be judged against a reskin:
      https://sketchfab.com/3d-models/iron-man-mark-42-f09740d979074ada96753d797140d891
- [ ] Compare on dev before anything goes to `main`.
