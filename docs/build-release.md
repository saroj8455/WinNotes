# Build & release (Windows)

## Build
```bash
npm run dist:win
```
1. `ng build` (production) → `dist/win-notes/browser/`
2. `tsc -p tsconfig.electron.json` → `dist-electron/`
3. `electron-builder --win` → `release/`

## Outputs (`release/`)
| File | What |
|---|---|
| `WinNotes Setup <version>.exe` | NSIS installer (per-user, choose directory, desktop shortcut) |
| `WinNotes <version>.exe` | Portable single exe, no install |
| `win-unpacked/` | Unpacked app folder (quick testing: run `WinNotes.exe`) |

## Configuration
In `package.json` → `"build"`:
```json
{
  "appId": "com.winnotes.app",
  "productName": "WinNotes",
  "directories": { "output": "release", "buildResources": "build" },
  "files": ["dist/win-notes/browser/**/*", "dist-electron/**/*", "package.json"],
  "win": { "target": [ { "target": "nsis", "arch": ["x64"] }, { "target": "portable", "arch": ["x64"] } ] },
  "nsis": { "oneClick": false, "allowToChangeInstallationDirectory": true, "perMachine": false, "createDesktopShortcut": true }
}
```
All Angular/Electron packages are devDependencies and get bundled at build time, so `node_modules` is not shipped
(small installer). If you add a **runtime** dependency used by the main process, put it in `dependencies`.

## App icon
Place a 256×256 `build/icon.ico`. electron-builder uses it automatically; without it, the default Electron icon is used.
Also replace `src/favicon.ico`.

## Versioning
Bump `version` in `package.json` (semver). The installer name and `app.getVersion()` use it.
Add an entry to [changelog.md](changelog.md).

## Code signing (not configured)
Unsigned installers show a SmartScreen warning. For distribution, get a code-signing certificate and set
`CSC_LINK` / `CSC_KEY_PASSWORD` env vars (or `win.certificateFile`). See electron-builder docs.

## Auto-update (not configured)
Possible later with `electron-updater` plus a publish target (GitHub Releases or a generic server).
