# CLAUDE.md

Guidance for Claude Code (and any AI assistant) working in this repo.
**Read first:** [memory.md](memory.md) for current state, then [docs/README.md](docs/README.md).
Cross-tool agent rules live in [AGENT.md](AGENT.md). This file adds Claude-specific notes; when they conflict, AGENT.md wins.

## Project in one paragraph
WinNotes is a **Windows desktop notes app** with a "paper on a desk" look (lined paper, paperclips, handwritten
headings, warm terracotta brand, WCAG 2.1 AA). Angular 17 (standalone + signals) with Angular Material for UI,
Bootstrap 5 **grid + utilities only** for layout, **TinyMCE 8 self-hosted (GPL)** for rich text with **Prism**
code highlighting, Electron 45 as the shell, and **local SQLite** via Node's built-in `node:sqlite`.
Packaged with electron-builder (NSIS installer + portable exe).

## Commands
| Task | Command |
|---|---|
| Dev (Angular live reload + Electron) | `npm start` |
| UI only in browser (mock data) | `npm run serve` → http://localhost:4200 |
| Production build (Angular + Electron TS) | `npm run build` |
| Run built app locally | `npm run electron:prod` |
| Windows installer + portable | `npm run dist:win` → `release/` |
| Typecheck both sides | `npm run typecheck` |
| Unit tests | `npx ng test --watch=false --browsers=ChromeHeadless` |
| **End-to-end (real Electron, isolated DB, screenshots)** | `npm run e2e` (or `e2e:only` after a build) |
| Android debug APK / install on phone (JDK 21) | `npm run android:build` / `npm run android:install` |
| Re-render app icon from SVG | `npm run icon` |

## Layout (where things go)
```
electron/            Main process (Node). CommonJS, compiled by tsconfig.electron.json -> dist-electron/
  main.ts            Window, lifecycle, single-instance lock, CLOSE CONFIRMATION handshake
  preload.ts         contextBridge -> window.api (sandboxed: may only import 'electron')
  ipc/index.ts       ipcMain.handle(...) for every channel + input validation
  db/database.ts     open/close SQLite, DB path
  db/migrations.ts   forward-only migrations (PRAGMA user_version) — currently v3
  db/seed.ts         sample categories + notes, once per DB (app_meta seed.v1)
  db/*.repository.ts SQL lives ONLY here
  sync/              Google Drive backup: SyncService, Apps Script client, crypto, sync.json settings
shared/contracts.ts  TYPES ONLY: IpcChannel, IpcEvent, WinNotesApi, models
shared/stats.ts      pure Overview aggregation (main + mock + tests; never imported by preload)
shared/backup.ts     pure backup validation/signature/URL check (same rule as stats.ts)
shared/html-text.ts  HTML -> plain text (search + excerpts) · shared/apps-script.ts  Apps Script answers (desktop + Android)
android/             Capacitor project (native plugin, icon, splash) — docs/android.md
src/app/core/mobile/ Android implementation of WinNotesApi, back button, status bar
google-apps-script/  Code.gs the user deploys in their Google account (docs/google-sync.md)
src/styles/          _tokens (CSS vars, light/dark) · _theme (Material) · _paper · _tinymce · _categories
src/assets/editor/   CSS inside the TinyMCE iframe (lined paper)
src/app/core/        ElectronApiService (bridge + browser mock), NotesStore, CategoriesStore, CategoryActionsService, ThemeService,
                     LoadingService (blocking loader), UiActionService (loader + dialogs), utils/errors
src/app/shared/      dialogs/ (Alert, Confirm, DialogService) · components/ (paperclip, logo, loading overlay)
src/app/layout/      Shell (branded header + sidenav)
src/app/features/    dashboard/ (Overview = landing page) · notes/ (page, editor-config.ts) · settings/
tools/e2e/           Electron end-to-end smoke test
docs/                All project documentation
```

## Rules that bite if ignored
1. **`shared/contracts.ts` must stay types-only.** The sandboxed preload can't `require` local files.
   `shared/stats.ts` is the one runtime module in `shared/`: fine for main/renderer, never import it in the preload.
2. **Renderer never touches Node/SQLite.** Flow: Component → Store → `ElectronApiService` → `window.api` → IPC → repository.
3. **Every user action uses `UiActionService.run()`** (blocking loader, then a success/error **Material dialog with OK**).
   Confirmations use `DialogService.confirm()` (`danger: true` for destructive). No snackbars, `alert()`, or `confirm()`.
4. **Colours/fonts only via `var(--wn-*)` tokens.** Check contrast (≥ 4.5:1) for any new text colour; see docs/branding.md.
5. **CSP is strict** (`script-src 'self'`). Keep `inlineCritical: false` in angular.json (ADR-007). Never add inline handlers.
6. **Adding an IPC call = 4 edits** + browser mock. Main→renderer events go in `IpcEvent`; wrap callbacks in `NgZone.run`.
7. **Schema changes = append a migration.** Never edit a released one.
8. **Hash routing + `baseHref ./index.html`** stay (file://; `./` broke window reloads, ADR-004). TinyMCE paths are relative (`tinymce/...`).
9. **Bootstrap: grid + utilities only.** `list-unstyled` and similar "content" classes are NOT available.
10. **TinyMCE is GPL** (ADR-008); `package.json` license is GPL-2.0-or-later. Flag licensing if asked to change editors or close the source.
11. **Do not add native modules** (no C++ toolchain; ADR-002).
12. Angular: standalone, `inject()`, signals, `@if/@for`. No NgModules.
13. **Notes list is virtual-scrolled with fixed row heights** (`CARD_ROW_PX`/`COMPACT_ROW_PX` = SCSS). Change both together.
15. **Charts follow docs/ui-guidelines.md → "Overview dashboard & charts"** (dataviz rules, validated `--wn-chart-*` tokens, table view).
17. **Phone layout = `.handset`** (ViewportService). Bootstrap `d-*` is `!important`; anything on `<body>` must respect `--wn-safe-*`.
16. **Network only from `electron/sync/`** (main process), or native `CapacitorHttp` in `core/mobile/` on Android. Never widen the renderer CSP; secrets never go to the renderer (Android has no main process: ADR-018).
14. **A `<form>` needs `[formGroup]`** (or ngForm); a bare form with `(ngSubmit)` does a native submit and reloads the page.

## Environment quirks
- Node 26 on the dev box; Angular 17 officially wants 18/20 — works, may warn.
- No Visual Studio C++ build tools → native npm modules will not compile.
- `node:sqlite` prints an `ExperimentalWarning`; harmless.
- Dev DB and prod DB are the same file: `%APPDATA%\WinNotes\data\winnotes.db`. E2E uses `%TEMP%\winnotes-e2e`.
- **Dev mode hides production-only bugs** (CSS inlining/CSP). Always finish with `npm run e2e`.
- When verifying UI visually, read the PNGs from `%TEMP%\winnotes-e2e\shots\`.

## When you finish a task
- `npm run typecheck`, unit tests, `npm run e2e` (add steps for new flows).
- Update [memory.md](memory.md), the relevant `docs/` page, [docs/changelog.md](docs/changelog.md);
  record decisions in [docs/decisions.md](docs/decisions.md).
