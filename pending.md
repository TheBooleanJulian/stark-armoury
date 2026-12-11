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
- [ ] **Mark V by wonderstark** (suitcase suit):
      https://sketchfab.com/3d-models/iron-man-mark-v-rig-low-poly-ea6f480ebb0f42d58b34ea1913c457e0
- [ ] **Igor (XXXVIII) by JorelPaul**:
      https://sketchfab.com/3d-models/iron-mans-mk-38-armour-igor-blender-283-ea7d93f269aa42f090d0f3fb42d98b68
- [ ] Compare on dev before anything goes to `main`.
