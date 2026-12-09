# memory.md — Project memory / current state

> Living notes for humans and AI agents. **Update at the end of every working session.**
> Keep it short: state, decisions in flight, next steps. Long-form goes to `docs/`.

_Last updated: 2026-12-09_

## Current state
- ✅ Quick-start scaffold complete (v0.1.0).
- ✅ Angular 17 + Material (indigo/amber, light + dark toggle) + Bootstrap grid/utilities.
- ✅ Electron 45 shell, secure defaults (contextIsolation, sandbox, no nodeIntegration), single-instance lock.
- ✅ SQLite via built-in `node:sqlite`; DB at `%APPDATA%\WinNotes\data\winnotes.db`; migrations at schema v1 (`notes`).
- ✅ Sample feature: Notes CRUD + search + pin (UI → IPC → SQLite), Settings page with app/DB info.
- ✅ Browser mock (localStorage) so `npm run serve` works without Electron.
- ✅ Verified: `npm run build` passes; app launches; DB created and migrated to v1.
- ✅ `npm run dist:win` verified: `release/WinNotes Setup 0.1.0.exe` (~117 MB) + portable `WinNotes 0.1.0.exe`; packaged app launches.
- ℹ️ All npm packages are devDependencies on purpose (Angular is bundled; nothing ships in node_modules).

## Key decisions (details in docs/decisions.md)
- ADR-001 Single repo: Angular at root, Electron in `electron/`, shared types in `shared/`.
- ADR-002 `node:sqlite` instead of `better-sqlite3` (no C++ toolchain on this machine, no Electron 45 prebuilds).
- ADR-003 Bootstrap grid+utilities only; Material owns components.
- ADR-004 Hash routing + `baseHref ./` for `file://` loading.

## Environment facts
- Windows 11, Node 26.13, npm 9.8. Angular 17 officially wants Node 18/20 → works, may warn.
- No Visual Studio Build Tools → avoid native modules.
- Git: public repo https://github.com/saroj8455/WinNotes (branch main).

## Next steps / ideas (waiting for product direction from owner)
- [ ] Decide real app features (owner will specify).
- [ ] App icon: put `build/icon.ico` (256×256) — electron-builder picks it up.
- [x] `git init` + first commit + pushed to GitHub (public).
- [ ] Optional: auto-save, rich text/markdown editor, tags/categories, export/import, backup of DB.
- [ ] Optional: auto-update (electron-updater), code signing for installer.
- [ ] Optional: e2e tests (Playwright for Electron).

## Gotchas learned
- Sass can't `@use` plain `.css` with numeric names (`@fontsource/roboto/300.css`) → fonts are listed in `angular.json` `styles` instead.
- electron-builder `EBUSY` on `release/` = an earlier build (7za/NSIS) still running or the app is open. Close it, delete `release/`, rebuild.
- Preload is sandboxed: importing runtime values from `shared/` breaks it at runtime (compiles fine!). Types only.
