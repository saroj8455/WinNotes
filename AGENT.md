# AGENT.md

Tool-agnostic instructions for any AI coding agent (Claude Code, Copilot, Cursor, Qodo, Codex, …).
Claude-specific extras: [CLAUDE.md](CLAUDE.md). Living project state: [memory.md](memory.md). Full docs: [docs/](docs/README.md).

## 1. Stack (pinned majors — do not upgrade without being asked)
| Layer | Tech | Version |
|---|---|---|
| UI framework | Angular (standalone, signals) | 17.3 |
| Components | Angular Material + CDK (M2 theme API, custom terracotta palette) | 17.3 |
| Layout/utility CSS | Bootstrap — `bootstrap-grid` + `bootstrap-utilities` CSS only | 5.3 |
| Rich text | TinyMCE, self-hosted, GPL (`license_key: 'gpl'`) + `@tinymce/tinymce-angular` | 8 / 9 |
| Code highlighting | Prism (global script, Tomorrow theme) | 1.30 |
| Fonts | `@fontsource` Inter, Caveat, Patrick Hand, JetBrains Mono; `material-icons` | 5 |
| Desktop shell | Electron | 45 |
| Database | SQLite via built-in `node:sqlite` (`DatabaseSync`) | Node 24 inside Electron |
| Packaging | electron-builder → NSIS + portable (x64) | 26 |
| Language | TypeScript (strict) | 5.4 |

## 2. Workflow for every task
1. Read `memory.md` to learn the current state and open items.
2. Find the right place using the layout in `CLAUDE.md` / `docs/architecture.md`.
3. Make the smallest change that solves the task, following existing patterns.
4. Verify: `npm run typecheck`, `npx ng test --watch=false --browsers=ChromeHeadless`, `npm run e2e`.
5. Document: update `memory.md`, the relevant `docs/*.md`, and `docs/changelog.md`; add an ADR in `docs/decisions.md` for decisions.

## 3. Architecture contract
```
Component ─> UiActionService.run ─> Store ─> ElectronApiService ─> window.api (preload)
   │              │ LoadingService (overlay + inert)                     │ ipcRenderer.invoke
   │              └ DialogService (OK / confirm)                         ▼
   │                                              electron/ipc/index.ts (validate) ─> *.repository.ts ─> node:sqlite
   └─ close: main 'close' ─preventDefault─> 'app:close-requested' ─> ConfirmDialog ─> 'app:confirm-close'
```
- Security: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict CSP. Do not relax these.
- The preload exposes **typed functions** only, never raw `ipcRenderer`.
- All SQL uses **prepared statements with `?` params**. Validate inputs in IPC handlers.
- The close handshake must never trap the user: it bypasses the dialog for crashed, loading, or unresponsive renderers and for OS session end.

## 4. UX rules (product requirements)
- Every success and every error → **Material dialog with OK** (`UiActionService` / `DialogService`).
- Delete, discard edits, and close the app → **Material confirmation**. Destructive ones focus Cancel first.
- Any DB operation the user triggers → **central circular loader overlay**; the page is `inert`.
- Look: paper sheets, ruled lines, paperclips, handwritten (Caveat) display text. Body text stays readable (Inter 16px).
- Accessibility: **WCAG 2.1 AA**. Text contrast ≥ 4.5:1 (see table in docs/branding.md), visible focus, ARIA labels,
  reduced motion.

## 5. Coding conventions
- Files: `kebab-case.type.ts`. Angular: standalone, `inject()`, signals, `@if/@for`, reactive forms, lazy routes.
- Styles: tokens (`var(--wn-*)`), Bootstrap utilities for spacing/flex/grid, Material for interactive components.
  Shared looks go in `src/styles/_paper.scss`. Component SCSS budget: warn 6 kB.
- Path aliases: `@shared/*` → `shared/*`, `@core/*` → `src/app/core/*`.
- DB: ISO-8601 UTC text dates, `INTEGER 0/1` booleans, snake_case columns mapped to camelCase models.
  `content` is HTML, `content_text` is plain text.

## 6. Do / Don't
- ✅ Append migrations. ✅ Keep `shared/contracts.ts` types-only (`shared/stats.ts` and `shared/backup.ts` are pure runtime code: never import them from the preload). ✅ Update the browser mock when adding API.
- ✅ Add e2e steps for new user flows. ✅ Recheck contrast for new colours.
- ❌ No full Bootstrap CSS/JS, no jQuery. ❌ No CDN assets (fonts, scripts, editor). ❌ No native npm modules.
- ❌ No inline scripts or handlers (CSP). Don't re-enable `inlineCritical`.
- ❌ No network calls from the renderer; only `electron/sync/` talks to the internet. Never send stored secrets to the renderer.
- ❌ Don't switch to path routing or change `baseHref` from `./index.html`. ❌ Don't commit `release/`, `dist*/`, `*.db`.
- ❌ Don't upgrade Angular/Electron/TinyMCE majors unless asked.

## 7. Definition of done
Typecheck + unit tests + `npm run e2e` pass · feature works in `npm start` · docs + memory.md + changelog updated.
