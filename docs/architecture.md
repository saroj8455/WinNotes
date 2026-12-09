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

## Folder structure
```
WinNotes/
├─ electron/                 main process (CommonJS via tsconfig.electron.json)
│  ├─ main.ts
│  ├─ preload.ts
│  ├─ ipc/index.ts
│  └─ db/ database.ts · migrations.ts · notes.repository.ts
├─ shared/contracts.ts       types shared by all processes (types only!)
├─ src/
│  ├─ index.html             CSP, body classes
│  ├─ styles.scss            Material theme (light + .dark-theme)
│  ├─ types/window.d.ts      window.api typing
│  └─ app/
│     ├─ app.config.ts       router (hash), animations
│     ├─ app.routes.ts       shell + lazy feature routes
│     ├─ core/services/      ElectronApiService, NotesStore, ThemeService
│     ├─ layout/shell/       toolbar + sidenav
│     └─ features/           notes/, settings/
├─ docs/
├─ build/                    electron-builder resources (put icon.ico here)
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
- CSP meta tag: only `'self'` scripts; no remote resources.
- Single-instance lock prevents two processes writing the same DB.

## State management (renderer)
Signal-based stores in `core/services/` (`NotesStore`): `signal()` for state, `computed()` for derived state,
async methods call the API and refresh. No NgRx: add it only if complexity demands it (record an ADR).
