# Pending: manual steps for Julian

- [x] **Connect Workers Builds**: done 2026-12-10. `main` auto-deploys, PR previews off.
- [ ] **Repair or re-clone the Drive copy** (`D:\My Drive\TheBooleanJulian_GD\stark-db`). Its `.git/refs` contains a `desktop.ini`, so `git fetch` fails, and it still points at the old repo name. Easiest fix: delete the folder and clone `stark-armoury` fresh.
- [ ] **Rename the local dev clone** `C:\Users\Temp\dev\stark-db` → `stark-armoury` (it was locked by an open program when I tried).
