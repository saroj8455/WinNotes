# Changelog

Format: newest first. Use the `package.json` version.

## 0.7.0 — 2026-12-21
### Added
- **Android app** (Capacitor 8, [android.md](android.md)): gets notes from and backs up to the user's Google Drive through
  the same Apps Script, compatible with encrypted desktop backups. Branded icon, splash and status bar; phone layout with
  slide-over menu and full-screen editor; Android back button; unsaved text is kept when the app is left.
### Fixed
- Code in notes had a white shadow; TinyMCE's dialogs and dark toolbar now use the WinNotes colours (desktop too).
- Long category names in the list end with "…".
### Changed
- **Notes list is sorted by created date, newest first.** A new note is always on top; pinning or editing an older note
  no longer moves it above newer ones (ADR-017). Cards and rows show the created date; the tooltip shows created + edited.
- Creating a note clears the search and scrolls the list to the top, so the new note is always visible.
- The pin is now only a visual mark (tooltip "Pin note" instead of "Pin note to top").

## 0.6.0 — 2026-12-09
### Added
- **Google Drive backup & restore** through the user's own Google Apps Script (setup guide: [google-sync.md](google-sync.md)):
  - Settings → **Google Drive backup** card: web app URL, secret key (**Generate**), passphrase encryption (on by default),
    automatic backup on close, backups to keep (1–50, default 10), **Save**, **Test connection**, **Back up now**,
    **Restore…**, step-by-step setup and **Copy Apps Script code** (with the saved secret filled in).
  - Header **cloud button** backs up now once set up.
  - **Automatic backup on close** (after "Yes"), only when notes changed; if it fails: "Close anyway / Stay open".
  - **Restore** lists the backups (newest selected), asks a danger confirmation, saves a local **safety copy**
    (`data/backups/before-restore-*.db`, newest 5), then replaces all notes + categories in one transaction.
  - Encryption: gzip + AES-256-GCM, key from scrypt(passphrase). Google only stores ciphertext.
  - `google-apps-script/Code.gs`: Drive folder "WinNotes Backups" (one JSON file per backup, old ones to the bin),
    Sheet tabs "Backups" (log) and "Notes" (titles, unencrypted backups only). Secret checked on every request.
- IPC `sync:get-settings`, `sync:save-settings`, `sync:copy-script`, `sync:test`, `sync:backup`, `sync:list`, `sync:restore`.
- `shared/backup.ts`: backup validation, change signature, URL check. 8 new unit tests (31 total).
- E2E runs the real `Code.gs` against an in-memory fake Google (wrong secret, copy script, plain + encrypted backup,
  restore, wrong passphrase, safety copy, backup on close).

## 0.5.0 — 2026-12-09
### Added
- **Date range filter on the Overview** (one row above every panel):
  - Presets **7 days · 30 days (default) · 90 days · This year · All time**; the last preset is remembered.
  - **Material date range picker** (calendar popup, or type the dates) for a custom range. Future dates are blocked;
    invalid or reversed dates show an error under the field.
  - The range scopes **everything**: KPIs ("Notes created" with the change vs the previous period of the same length,
    Edited, Words, With code, Categories used), the activity chart, "Notes created by category" and "Recently edited".
  - The chart picks its bucket from the range: **per day** up to 92 days, **per week** (Mondays) up to 2 years, then **per month**.
  - Changing the range refreshes inline: panels keep their layout, dimmed, with a thin progress bar (no blocking loader).
- `notes:stats` now takes `StatsQuery {from, to}` (local days, inclusive), validated in main (`checkStatsQuery`).
- Tests: 23 unit tests (period boundaries, previous period, week/month buckets, input validation);
  e2e covers every preset, the calendar range selection and the custom-range state.

### Fixed
- A calendar pick applied the half-finished range after the first click (and rewrote the picker). Ranges picked in the
  calendar now apply when it closes; typed dates apply on change.

## 0.4.0 — 2026-12-09
### Added
- **Overview dashboard** (new landing page, sidebar "Overview"):
  - KPI row: **Total notes** (hero figure, with notes created in the last 7 days vs the 7 days before),
    Edited in 7 days, Words written (≈ per note), Notes with code, Categories in use.
  - **Notes created per day** (last 30 days): column chart with hover tooltips (value first, then the day)
    and a **Show table** view.
  - **Notes by category**: ranked bars, largest first, value at the bar end; a row opens the Notes page filtered to it.
    Also has a table view.
  - **Recently edited** list (opens the note), **New note** and **Refresh** buttons.
- IPC `notes:stats` returns `NoteStats`, aggregated in the main process by `shared/stats.ts` (a pure function shared
  with the browser mock and unit tests). The list query is untouched.
- Charts are small SVG/HTML components (no chart library; CSP-safe). Chart colours are new tokens
  `--wn-chart-mark`, `--wn-chart-mark-hover`, `--wn-chart-grid`, checked with the dataviz palette validator
  (light `#a64d2a`, dark `#d9784f`).
- Sample notes on a **fresh** database get sample dates spread over the last ~6 weeks, so the activity chart has history.
- Tests: 9 more unit tests (stats aggregation, ticks, number/day formatting); e2e adds Overview checks
  (KPIs, 30 day slots, ranked bars, tooltip, table view, bar → filtered notes, 150+ notes, dark theme).

## 0.3.0 — 2026-12-09
### Added
- **Categories:** each note can have one category (Docker, VPS, DevOps, AWS, Collection Framework, Java,
  Spring Boot, Medium Notes, LinkedIn, or your own). Sidebar section with note counts, "All notes",
  "Uncategorized", a **Find category** search box, "New category", and Rename/Delete per category.
  Deleting a category keeps its notes (they move to Uncategorized). Names are unique, case-insensitive.
- **Category picker** on the note sheet: type to search, pick, or choose **Create "…"** to add a category inline.
  Notes created while a category filter is active get that category.
- Category chips on note cards; 8 category colours that meet WCAG AA in light and dark themes.
- Note search now also matches the category name.
- **Sample notes:** 22 notes in 9 categories, seeded once per database (also into existing databases; nothing is changed or removed).
- **Large collections (100+ notes):** the list uses CDK virtual scrolling (only visible rows are in the DOM) and
  loads summaries without HTML. View toggle: Automatic / Paper cards / Compact. Automatic switches to the
  **compact list above 100 notes**; each compact row shows a **Material tooltip** with title, category, date and preview.
- DB **v3** migration: `categories` table, `notes.category_id` (FK, `ON DELETE SET NULL`), `app_meta` table.
- IPC: `categories:list|create|update|delete`; `notes:list` takes a `NoteQuery` and returns `NoteSummary[]`.
- Tests: unit tests for category search and auto-compact; e2e grows to 42 checks (categories, picker,
  inline create, duplicate names, delete category, 150+ notes, virtual scroll, tooltip, reload).

### Fixed
- **Ruled lines stopped after a few lines** in the editor: the lined background now fills the whole sheet.
- **Reloading the window showed a blank page** in the packaged app: hash URLs resolved against `<base href="./">`
  dropped `index.html`. `baseHref` is now `./index.html` (ADR-004 updated).
- Prompt dialog form submit could reload the page (form now bound to a `FormGroup`).
- Native scrollbars follow the dark theme (`color-scheme: dark`).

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
