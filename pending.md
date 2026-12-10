# Pending: manual steps for Julian

- [x] **Connect Workers Builds**: done 2026-12-10. `main` auto-deploys, PR previews off.
- [x] **Repair the Drive copy**: done 2026-12-11. The broken `stark-db` folder was replaced by a fresh `stark-armoury` clone.
- [x] **Rename the local dev clone**: done 2026-12-11 (`C:\Users\Temp\dev\stark-armoury`).

## Real 3D models: pilot (Mk III, Mk XLII, Hulkbuster)

Source decided 2026-12-11: existing fan models whose licence allows reuse, credited, with AI image-to-3D for gaps.
No game rips. Sketchfab downloads need a logged-in account, so these steps are yours. Save the files into `refs/models/`,
which is git-ignored; I convert and slim them before anything is published.

- [x] **Hulkbuster**: download the glTF/GLB of [Hulkbuster by grandriley](https://sketchfab.com/3d-models/hulkbuster-df5cb1a239f24919b6e62a82beabecf7) (CC BY, film-accurate, 538k faces).
- [ ] **Optional, Mk VII**: [Iron Man Mark-7 (Subsurf) by benjamin.borromeo](https://sketchfab.com/3d-models/iron-man-mark-7subsurf-a13c067e70814dc7b2ebc3f0ace10961) (CC BY, made by the uploader). Not in the pilot, but the best standard suit found.
- [x] **Mk III and Mk XLII**: no usable original fan model was found (candidates were game rips or re-uploads), so these were generated locally with Hunyuan3D-2mini (see `tools/README.md`).
- [ ] **Compare the pilot** on the dev branch (wall + inspection view) before it goes to `main`, and decide: keep going suit by suit, change approach, or drop it. Side and back views of the generated suits are the weak spot (paint is projected from the front photo).
