# Changelog

Format: newest first. Use the `package.json` version.

## 0.1.0 — 2026-12-09
### Added
- Project scaffold: Angular 17.3 (standalone, signals), Angular Material 17 (light/dark theme), Bootstrap 5.3 grid + utilities.
- Electron 45 main process with secure defaults, sandboxed preload exposing typed `window.api`, single-instance lock.
- Local SQLite via `node:sqlite`, WAL mode, migration runner (`PRAGMA user_version`), schema v1 `notes`.
- IPC channels: `app:info`, `notes:list|get|create|update|delete`.
- Sample UI: Shell (toolbar + sidenav), Notes page (search, create, edit, pin, delete), Settings page (versions + DB path).
- Browser mock for `npm run serve`.
- electron-builder Windows targets: NSIS installer + portable (x64).
- Docs: AGENT.md, CLAUDE.md, memory.md, docs/*.
