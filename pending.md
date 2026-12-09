# Pending: manual steps for Julian

- [ ] **Optional: connect Workers Builds** so pushes to `main` deploy automatically (Cloudflare dashboard → Workers → `stark-armoury` → Settings → Build → Connect to Git). Use no build command, `npx wrangler deploy` as the deploy command, root `/`, and previews off. Until then, deploy by hand with `npx wrangler deploy` from `main`.
- [ ] **Repair or re-clone the Drive copy** (`D:\My Drive\TheBooleanJulian_GD\stark-db`). Its `.git/refs` contains a `desktop.ini`, so `git fetch` fails, and it still points at the old repo name. Easiest fix: delete the folder and clone `stark-armoury` fresh.
- [ ] **Rename the local dev clone** `C:\Users\Temp\dev\stark-db` → `stark-armoury` (it was locked by an open program when I tried).
