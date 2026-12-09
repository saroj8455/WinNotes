# Architecture

## Processes
| Process | Code | Runtime | Can do |
|---|---|---|---|
| **Main** | `electron/main.ts`, `electron/ipc/`, `electron/db/` | Node 24 (inside Electron) | Windows, filesystem, SQLite |
| **Preload** | `electron/preload.ts` | Sandboxed, only `electron` module | Expose a typed `window.api` via `contextBridge` |
| **Renderer** | `src/` (Angular) | Chromium, no Node | UI only; talks to main through `window.api` |

## Data flow (example: save a note)
```
NotesPageComponent.save()
  → NotesStore.update()                       src/app/core/services/notes.store.ts
  → ElectronApiService.api.notes.update()     src/app/core/services/electron-api.service.ts
  → window.api.notes.update()                 electron/preload.ts
  → ipcRenderer.invoke('notes:update', …)
  → ipcMain.handle('notes:update')            electron/ipc/index.ts
  → NotesRepository.update()                  electron/db/notes.repository.ts
  → node:sqlite DatabaseSync                  electron/db/database.ts
  → %APPDATA%\WinNotes\data\winnotes.db
```
Results come back the same way as Promises. The store reloads the list, and signals update the UI.

## User actions: loader + dialogs (UiActionService)
Every user-triggered operation (create, save, delete, initial load) goes through
`UiActionService.run(work, { busy, success?, errorTitle })`:
1. `LoadingService` shows the **central circular overlay** (`<app-loading-overlay>`), and the app root gets the
   `inert` attribute, so nothing can be clicked or focused. It stays visible for at least 400 ms so it doesn't flicker.
2. On success, a Material **AlertDialog** with an **OK** button (`DialogService.success`).
3. On failure, an error AlertDialog with the cleaned IPC message (`toUserMessage`).

Confirmations use `DialogService.confirm()` → `ConfirmDialog` (true/false). Destructive confirmations start
with focus on Cancel. Used for: delete note, discard unsaved edits (switching note, new note, leaving the
route through `canDeactivate`), and closing the app.

Search-as-you-type does **not** use the blocking loader; it shows a thin inline progress bar instead.

## Close confirmation
```
user clicks X ──> BrowserWindow 'close' (main.ts) ──preventDefault──> webContents.send('app:close-requested')
                                                                         │
AppComponent.confirmClose() <── preload api.app.onCloseRequested ───────┘
   waits for LoadingService idle → ConfirmDialog "Close WinNotes?" (Yes/No; warns about unsaved edits)
   Yes → SyncService.beforeClose(): Google backup if set up + changed (failure: "Close anyway?")
       → api.app.confirmClose() ──invoke('app:confirm-close')──> main sets allowClose=true → win.close()
   No  → nothing happens
```
Safety valves in `main.ts` (the user must never be trapped): close goes through directly if the renderer has
crashed or is still loading, if the window becomes unresponsive, or if Windows is ending the session
(`query-session-end` / `session-end`).

## Folder structure
```
WinNotes/
├─ electron/                 main process (CommonJS via tsconfig.electron.json)
│  ├─ main.ts
│  ├─ preload.ts
│  ├─ ipc/index.ts
│  ├─ db/ database.ts · migrations.ts · *.repository.ts (incl. backup) · html-text.ts · seed.ts
│  └─ sync/ index.ts (SyncService) · client.ts (Apps Script HTTP) · crypto.ts · settings.ts (sync.json)
├─ google-apps-script/Code.gs  backup endpoint the user deploys in their Google account (docs/google-sync.md)
├─ shared/contracts.ts       types shared by all processes (types only!)
├─ shared/stats.ts          pure stats aggregation (main + browser mock + tests; NOT the preload)
├─ shared/backup.ts         backup validation, change signature, URL check (same rules as stats.ts)
├─ src/
│  ├─ index.html             CSP, body classes
│  ├─ styles.scss            entry: imports src/styles/* (tokens, theme, paper, tinymce)
│  ├─ styles/                design tokens, Material theme, paper look, TinyMCE chrome
│  ├─ assets/editor/         CSS inside the TinyMCE iframe (lined paper)
│  ├─ assets/brand/          logo.svg
│  ├─ types/window.d.ts      window.api typing
│  └─ app/
│     ├─ app.config.ts       router (hash), animations
│     ├─ app.routes.ts       shell + lazy feature routes
│     ├─ core/services/      ElectronApiService, NotesStore, ThemeService, LoadingService, UiActionService
│     ├─ core/utils/         errors.ts (IPC error -> user text)
│     ├─ shared/components/  paperclip, app-logo, loading-overlay
│     ├─ shared/dialogs/     alert-dialog, confirm-dialog, DialogService
│     ├─ layout/shell/       branded header + sidenav
│     └─ features/           dashboard/ (Overview, landing page), notes/ (page + editor-config.ts), settings/
├─ tools/e2e/                end-to-end smoke test (npm run e2e)
├─ docs/
├─ build/                    electron-builder resources (icon.png = app icon)
├─ angular.json · tsconfig*.json · package.json (also holds electron-builder "build" config)
└─ AGENT.md · CLAUDE.md · memory.md
```

## Build outputs
- `ng build` → `dist/win-notes/browser/`
- `tsc -p tsconfig.electron.json` → `dist-electron/electron/` and `dist-electron/shared/`
- `package.json` `"main"` = `dist-electron/electron/main.js`
- In production `main.js` loads `../../dist/win-notes/browser/index.html`.

## Security model
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- Preload exposes specific functions, never `ipcRenderer` itself.
- IPC handlers treat renderer input as untrusted (validate, then use parameterized SQL).
- `setWindowOpenHandler` denies new windows and opens http(s) links in the default browser.
- CSP meta tag: only `'self'` scripts; no remote resources. Because of this, Angular's **critical-CSS inlining is
  turned off** in production (it injects an inline `onload` handler, which the CSP blocks, so styles would never apply).
- Single-instance lock prevents two processes writing the same DB.
- **Only outbound network use:** Google backup (`electron/sync/`, main process), to the user's own Apps Script
  URL (validated), with a secret; backups optionally encrypted. Secrets sealed with `safeStorage`, never sent to
  the renderer. Downloaded backups are validated before touching the DB. See [google-sync.md](google-sync.md).

## State management (renderer)
Signal-based stores in `core/services/`: `NotesStore` (summaries list, open note, search, category filter,
list view) and `CategoriesStore` (categories + counts, search). `CategoryActionsService` holds the category
dialogs (create/rename/delete) shared by the sidebar and the editor picker.
Stores: `signal()` for state, `computed()` for derived state,
async methods call the API and refresh. No NgRx: add it only if complexity demands it (record an ADR).
