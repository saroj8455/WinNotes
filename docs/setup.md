# Setup

## Prerequisites
- Windows 10/11 x64
- Node.js 18.19+ or 20.x recommended for Angular 17 (current dev box: Node 26, which works with warnings)
- npm 9+
- **No** C++ build tools are needed (the project has no native modules)

## Install
```bash
npm install
```
`npm install` downloads the Electron binary (~100 MB) on first run.

## Run
| Mode | Command | Notes |
|---|---|---|
| Desktop dev | `npm start` | Runs `ng serve`, waits for port 4200, compiles `electron/`, launches Electron with `ELECTRON_DEV=1` (loads http://localhost:4200, opens DevTools). Angular changes hot-reload; **Electron changes need a restart** (Ctrl+C, `npm start`). |
| Browser only | `npm run serve` | UI work without Electron. `window.api` is missing → `ElectronApiService` uses a localStorage mock. Toolbar shows "(browser mock)". |
| Prod-like | `npm run electron:prod` | Builds everything, loads `dist/win-notes/browser/index.html` via `file://`. |

## Scripts reference
| Script | Runs |
|---|---|
| `serve` | `ng serve` |
| `electron:compile` | `tsc -p tsconfig.electron.json` → `dist-electron/` |
| `electron:dev` | `wait-on tcp:4200 && electron:compile && electron .` (with `ELECTRON_DEV=1`) |
| `build` | `ng build && electron:compile` |
| `dist:win` | `build && electron-builder --win` |
| `typecheck` | `tsc --noEmit` for app and electron configs |
| `e2e` / `e2e:only` | Build and run the Electron end-to-end smoke test / run it without building ([testing.md](testing.md)) |

## Where things are on disk
| What | Path |
|---|---|
| Database | `%APPDATA%\WinNotes\data\winnotes.db` (+ `-wal`, `-shm`) |
| Angular build | `dist/win-notes/browser/` |
| Electron build | `dist-electron/electron/*.js` |
| Installers | `release/` |

## Troubleshooting
| Symptom | Fix |
|---|---|
| `Node.js version vXX detected... not supported` from Angular CLI | Warning only. Use Node 20 LTS (e.g. via nvm-windows) if something breaks. |
| `npm install` fails on a native module (node-gyp) | Someone added a native dep. See ADR-002; remove it or install VS Build Tools. |
| Blank window in prod | Check `baseHref` is `./index.html` and hash routing is on; open DevTools with Ctrl+Shift+I (dev) or temporarily add `openDevTools()`. |
| `window.api is undefined` in Electron | Preload failed. It probably imports a runtime value from `shared/` (must be types only). Check the main-process console. |
| `ExperimentalWarning: SQLite is an experimental feature` | Expected; harmless. |
| App doesn't open a second window | Single-instance lock: the existing window is focused instead. |
| Reset all data | Close app, delete `%APPDATA%\WinNotes\data\`. |
| Packaged app has no styles / icons show as words | A CSP violation is blocking CSS. Keep `inlineCritical: false` (ADR-007); run `npm run e2e`. |
| Editor area is blank | `tinymce/` assets are missing from the build output. Check `angular.json` assets and `TINYMCE_SCRIPT_SRC`. |
| Note shows "Unsaved changes" right after opening | Regression of the TinyMCE normalisation fix (`onEditorReady`). See docs/editor.md. |
| Can't close the window | The renderer must answer `app:close-requested`. If it is frozen, `unresponsive` lets the close through. |
