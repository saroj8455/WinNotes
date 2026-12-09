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
The installer includes TinyMCE (~11 MB of static files under `tinymce/`), which is GPL (ADR-008).

All Angular/Electron packages are devDependencies and get bundled at build time, so `node_modules` is not shipped
(small installer). If you add a **runtime** dependency used by the main process, put it in `dependencies`.

## App icon
`build/icon.png` (512×512) is rendered from `src/assets/brand/logo.svg`. electron-builder converts it into the
exe/installer icon, and the dev window uses it too. The favicon is the SVG itself.
After editing the SVG, re-render with `npm run icon` (`tools/render-icon.js`, Electron offscreen capture).

## Versioning
Bump `version` in `package.json` (semver). The installer name and `app.getVersion()` use it.
Add an entry to [changelog.md](changelog.md).

## Code signing (not configured)
Unsigned installers show a SmartScreen warning. For distribution, get a code-signing certificate and set
`CSC_LINK` / `CSC_KEY_PASSWORD` env vars (or `win.certificateFile`). See electron-builder docs.

## Auto-update (not configured)
Possible later with `electron-updater` plus a publish target (GitHub Releases or a generic server).
