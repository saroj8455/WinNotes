# CLAUDE.md

Guidance for Claude Code (and any AI assistant) working in this repo.
**Read first:** [memory.md](memory.md) for current state, then [docs/README.md](docs/README.md).
Cross-tool agent rules live in [AGENT.md](AGENT.md). This file adds Claude-specific notes; when they conflict, AGENT.md wins.

## Project in one paragraph
WinNotes is a **Windows desktop app**: Angular 17 (standalone components + signals) with Angular Material for UI,
Bootstrap 5 **grid + utilities only** for layout, Electron 45 as the shell, and a **local SQLite** database via
Node's built-in `node:sqlite` (no native modules). Packaged with electron-builder (NSIS installer + portable exe).

## Commands
| Task | Command |
|---|---|
| Dev (Angular live reload + Electron) | `npm start` |
| UI only in browser (mock data) | `npm run serve` → http://localhost:4200 |
| Production build (Angular + Electron TS) | `npm run build` |
| Run built app locally | `npm run electron:prod` |
| Windows installer + portable | `npm run dist:win` → `release/` |
| Typecheck both sides | `npm run typecheck` |
| Unit tests (Karma) | `npm test` |

## Layout (where things go)
```
electron/            Main process (Node). CommonJS, compiled by tsconfig.electron.json -> dist-electron/
  main.ts            Window, lifecycle, single-instance lock
  preload.ts         contextBridge -> window.api   (sandboxed: may only import 'electron')
  ipc/index.ts       ipcMain.handle(...) for every channel
  db/database.ts     open/close SQLite, DB path
  db/migrations.ts   forward-only migrations (PRAGMA user_version)
  db/*.repository.ts SQL lives ONLY here
shared/contracts.ts  TYPES ONLY shared by main/preload/renderer (IPC channel names + API + models)
src/app/core/        Services: ElectronApiService (bridge + browser mock), stores, ThemeService
src/app/layout/      Shell (toolbar + sidenav)
src/app/features/    One folder per feature, lazy-loaded routes
docs/                All project documentation
```

## Rules that bite if ignored
1. **`shared/contracts.ts` must stay types-only.** The sandboxed preload can't `require` local files. Use string-literal unions, not enums/consts.
2. **Renderer never touches Node/SQLite.** Flow is always: Component → Store/Service → `ElectronApiService` → `window.api` → IPC → repository → SQLite.
3. **Never use `window.api` directly in components**; inject `ElectronApiService`.
4. **Adding an IPC call = 4 edits**: `shared/contracts.ts` (channel + API type), `electron/preload.ts`, `electron/ipc/index.ts`, the repository. Also update the browser mock in `electron-api.service.ts`. See [docs/ipc.md](docs/ipc.md).
5. **Schema changes = append a migration** in `electron/db/migrations.ts`. Never edit a released one. See [docs/database.md](docs/database.md).
6. **Hash routing stays on** (`withHashLocation`) and `baseHref` stays `./`: the packaged app loads over `file://`.
7. **Bootstrap: grid + utilities only.** Do not import full `bootstrap.css`/reboot or Bootstrap JS components; use Material for components.
8. **Offline app:** no CDN fonts/scripts. CSP in `src/index.html` blocks remote resources.
9. **Do not add `better-sqlite3`** or other native modules without reading ADR-002 in [docs/decisions.md](docs/decisions.md).
10. Angular code: standalone components, `inject()`, signals, new control flow (`@if`, `@for`). No NgModules.

## Environment quirks
- Dev machine runs **Node 26**; Angular 17 officially supports Node 18/20 — CLI works but may warn.
- No Visual Studio C++ build tools installed → native npm modules will not compile.
- `node:sqlite` prints an `ExperimentalWarning` in the console; harmless.
- Dev DB and prod DB are the same file: `%APPDATA%\WinNotes\data\winnotes.db`.

## When you finish a task
- Run `npm run typecheck` and `npm run build`.
- Update [memory.md](memory.md) (state/next steps) and the relevant `docs/` page; add a line to [docs/changelog.md](docs/changelog.md).
- Record any non-obvious decision in [docs/decisions.md](docs/decisions.md).
