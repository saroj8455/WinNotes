# Changelog

Format: newest first. Use the `package.json` version.

## 0.2.0 — 2026-12-09
### Added
- **Branding & theme:** "paper desk" look (cream paper, ruled lines, red margin, paperclips, handwritten
  headings) with a warm terracotta palette. Light and dark themes. App logo and icon (`build/icon.png`).
- **Typography & accessibility (WCAG 2.1 AA):** Inter body text at 16px/1.6, Caveat display, all text pairs ≥ 4.5:1,
  visible focus rings, reduced-motion support, ARIA on icon buttons, dialogs, and the loader. See docs/branding.md.
- **Material dialogs:** success/error dialogs with OK; confirmation before delete, before discarding unsaved
  edits, and before leaving the Notes page with unsaved edits.
- **Blocking loader:** central circular spinner overlay; the page is `inert` while saving, deleting, creating, or loading.
- **Close confirmation:** closing the window asks "Close WinNotes?" (Yes/No) and warns about unsaved changes.
- **Rich-text editor:** self-hosted TinyMCE 8 (GPL) on a lined-paper sheet; headings, lists, quotes, links,
  tables, colours, find/replace; Ctrl+S saves.
- **Code highlighting:** code samples in 18 languages with Prism (Tomorrow theme).
- **Settings:** dark theme and "handwritten note text" (Patrick Hand) toggles with a preview.
- DB **v2** migration: `content_text` plain-text column for search and list previews.
- IPC: `app:confirm-close`, event `app:close-requested`; stricter input validation in handlers.
- Tests: unit tests for `LoadingService` and `toUserMessage`; `npm run e2e` Electron end-to-end smoke test.

### Fixed
- **Packaged builds rendered without global styles** (CSP blocked Angular's inline `onload` for critical CSS). See ADR-007.
- Note list title and date overlapped (replaced `mat-selection-list` with paper-card buttons).

### Changed
- `package.json` license set to `GPL-2.0-or-later` (required by TinyMCE's GPL option, ADR-008).
- Roboto replaced by Inter; favicon is now the SVG logo.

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
