# AGENT.md

Tool-agnostic instructions for any AI coding agent (Claude Code, Copilot, Cursor, Qodo, Codex, …).
Claude-specific extras: [CLAUDE.md](CLAUDE.md). Living project state: [memory.md](memory.md). Full docs: [docs/](docs/README.md).

## 1. Stack (pinned majors — do not upgrade without being asked)
| Layer | Tech | Version |
|---|---|---|
| UI framework | Angular (standalone, signals) | 17.3 |
| Components | Angular Material + CDK (M2 theme API) | 17.3 |
| Layout/utility CSS | Bootstrap — `bootstrap-grid` + `bootstrap-utilities` CSS only | 5.3 |
| Desktop shell | Electron | 45 |
| Database | SQLite via built-in `node:sqlite` (`DatabaseSync`) | Node 24 inside Electron |
| Packaging | electron-builder → NSIS + portable (x64) | 26 |
| Language | TypeScript (strict) | 5.4 |

## 2. Workflow for every task
1. Read `memory.md` → know current state and open items.
2. Find the right place using the layout table in `CLAUDE.md` / `docs/architecture.md`.
3. Make the smallest change that solves the task; follow existing patterns.
4. Verify: `npm run typecheck` then `npm run build`. For UI/DB changes also `npm run electron:prod` if possible.
5. Document: update `memory.md`, relevant `docs/*.md`, `docs/changelog.md`; ADR in `docs/decisions.md` for decisions.

## 3. Architecture contract
```
Angular component ──> Store/Service ──> ElectronApiService ──> window.api (preload)
                                                                   │ ipcRenderer.invoke
                                                                   ▼
                                     electron/ipc/index.ts (ipcMain.handle)
                                                                   │
                                     electron/db/*.repository.ts ──> node:sqlite ──> winnotes.db
```
- Security: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. Do not relax these.
- Only the preload exposes APIs; it exposes **typed functions**, never raw `ipcRenderer`.
- All SQL uses **prepared statements with `?` params**. Never string-concatenate user input into SQL.
- Validate inputs in IPC handlers (renderer is untrusted).

## 4. Coding conventions
- Files: `kebab-case.type.ts` (`notes-page.component.ts`, `notes.store.ts`, `notes.repository.ts`).
- Angular: standalone components, `inject()` not constructor DI, signals for state, `@if/@for` control flow,
  reactive forms, lazy routes via `loadComponent`. Import Material modules per component.
- Styles: Bootstrap utility classes for spacing/flex/grid (`d-flex gap-2 p-3 col-lg-6`); Material for every
  interactive component; component styles minimal (budget 4 kB warn).
- Path aliases: `@shared/*` → `shared/*`, `@core/*` → `src/app/core/*`.
- Dates stored as ISO-8601 UTC text; booleans as `INTEGER 0/1`; map snake_case columns → camelCase models in the repository.

## 5. Do / Don't
- ✅ Add migrations by appending. ✅ Keep `shared/contracts.ts` types-only. ✅ Update the browser mock when adding API.
- ❌ No full Bootstrap CSS/JS, no jQuery. ❌ No CDN assets. ❌ No native npm modules (no compiler on dev box).
- ❌ Don't switch to path routing or change `baseHref` from `./`. ❌ Don't commit `release/`, `dist*/`, `*.db`.
- ❌ Don't upgrade Angular/Electron majors unless asked.

## 6. Definition of done
Typecheck + build pass · feature works in `npm start` · docs + memory.md + changelog updated.
