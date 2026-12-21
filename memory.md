# memory.md — Project memory / current state

> Living notes for humans and AI agents. **Update at the end of every working session.**
> Keep it short: state, decisions in flight, next steps. Long-form goes to `docs/`.

_Last updated: 2026-12-21 (v0.7.0 in progress)_

## Current state
- ✅ v0.1.0 scaffold: Angular 17 + Material + Bootstrap grid/utilities + Electron 45 + `node:sqlite`. Pushed to GitHub.
- ✅ v0.2.0 (owner's 7 requirements), all implemented and verified end-to-end:
  1. Branding/theme/typography: "paper desk" brand, terracotta palette, Inter/Caveat, **WCAG 2.1 AA** (contrast table in docs/branding.md). Logo + app icon.
  2. Material dialogs: success/error with OK; confirm before delete (and before discarding unsaved edits).
  3. Central circular loader overlay that blocks the page (`inert`) during create/save/delete/load.
  4. Claude-style paper UI: lined sheets, red margin, paperclips, handwritten headings, tilted note cards; optional handwritten body font.
  5. Code highlighting: TinyMCE `codesample` + Prism (18 languages).
  6. Editor: **TinyMCE 8 self-hosted, GPL** (`license_key: 'gpl'`), offline.
  7. Close confirmation (Yes/No) via main↔renderer handshake; warns about unsaved changes.
- ✅ v0.3.0 (owner request: categories, seed, 100+ notes):
  - Categories (one per note), searchable sidebar with counts, create/rename/delete, picker with inline create.
  - Seed: 22 notes / 9 categories once per DB (`app_meta seed.v1`), also into existing DBs.
  - 100+ notes: summaries-only list, CDK virtual scroll, Automatic/Cards/Compact view, compact rows with Material tooltip.
  - Fixed: ruled lines ended early; blank page on window reload (`baseHref ./index.html`); prompt form native submit.
- ✅ v0.4.0: **Overview dashboard** is the landing page (KPI tiles + hero total, notes-created-per-day columns,
  ranked notes-by-category bars, recently edited). IPC `notes:stats`, pure aggregation in `shared/stats.ts`.
  Charts are hand-made SVG/HTML following the dataviz skill; chart tokens validated (dark mark `#d9784f`).
- ✅ v0.5.0: **Overview date range filter** — presets (7/30/90 days, This year, All time) + Material
  `mat-date-range-picker`; scopes every panel; day/week/month buckets by range length (ADR-015).
- ✅ v0.6.0: **Google Drive backup & restore** via the user's own Apps Script (`google-apps-script/Code.gs`):
  Settings card, header cloud button, auto-backup on close (if changed), encrypted by default, restore with
  safety copy (ADR-016, docs/google-sync.md). Owner still has to deploy the script and paste the /exec URL.
- 🚧 Unreleased: notes list is newest **created** first; pins/edits don't reorder (ADR-017). Owner reviewing in dev, then release.
- 🚧 v0.7.0: **Android app** (Capacitor 8, docs/android.md, ADR-018). Built, checked and approved on the owner's Pixel 6a.
  Debug build only: no release signing key yet.
- ✅ DB schema **v3** (categories, `notes.category_id`, `app_meta`). (v0.6 added no migration.)
- ✅ Tests: 31 unit tests pass; `npm run e2e` (82 checks incl. Overview date ranges, 150+ notes and Google backup against
  a fake Google running the real Code.gs) passes on an idle machine.
- ✅ Fixed v0.1 bug: packaged build had **no global CSS** (CSP blocked Angular's critical-CSS `onload`) → ADR-007.

## Key decisions (details in docs/decisions.md)
- ADR-002 `node:sqlite` (no native modules) · ADR-003 Bootstrap grid+utilities only · ADR-004 hash routing + `./`
- ADR-007 `inlineCritical: false` (strict CSP) · ADR-008 TinyMCE GPL → project license GPL-2.0-or-later
- ADR-009 dialogs for every success/error + blocking loader · ADR-010 fonts/assets bundled locally
- ADR-011 one category per note · ADR-012 seed once per DB · ADR-013 summaries + virtual scroll + auto-compact > 100
- ADR-004 updated: `baseHref` is `./index.html` (reload fix) · ADR-014 Overview dashboard with hand-made SVG charts · ADR-015 date range semantics
- ADR-016 Google backup = snapshots to the user's own Apps Script; encrypted; restore replaces all

## Environment facts
- Windows 11, Node 26.13, npm 9.8. Angular 17 officially wants Node 18/20 → works, may warn.
- No Visual Studio Build Tools → avoid native modules.
- Git: public repo https://github.com/saroj8455/WinNotes (branch main).
- Chrome installed → Karma `ChromeHeadless` works.

## Open questions for the owner
- "WSGC standard" was interpreted as **WCAG 2.1 AA**. Confirm, or name the actual standard.
- Success dialog after **every** save/create/delete (as requested) adds a click each time. Keep, or switch saves to a snackbar?
- TinyMCE GPL means the app must stay GPL/open source. OK? (Otherwise: commercial TinyMCE license or switch editor.)

## Next steps / ideas
- [ ] Owner: deploy the Apps Script (docs/google-sync.md), paste the /exec URL, run Test connection + a backup.
- [ ] Optional: merge/two-way sync would need UUIDs + deletion tracking (see ADR-016).
- [ ] Optional dashboard ideas: edit history (needs a `note_events` table: `updated_at` only keeps the LAST edit).
- [ ] Optional: multiple tags per note, category colour picker in the UI, drag a note onto a category.
- [ ] Optional: auto-save, export/import (HTML/Markdown/PDF), note colours.
- [ ] Optional: auto-update (electron-updater), code signing.

## Gotchas learned
- Sass can't `@use` plain `.css` with numeric names → fonts are listed in `angular.json` `styles`.
- **CSP + Angular critical CSS inlining = no styles in prod.** Dev mode hides it; e2e catches it.
- **TinyMCE normalises initial HTML** → tinymce-angular marks the form dirty → fixed in `onEditorReady()` (undo-level check).
- Material M2 dark theme sets `.dark-theme .mat-drawer` greys → our overrides use doubled classes.
- `all: unset` on card buttons wipes global `.wn-paper` styles → re-declared in the component.
- `cdkFocusInitial` can't be bound dynamically → use `MatDialogConfig.autoFocus` with a selector.
- Bootstrap utilities don't include `list-unstyled`.
- electron-builder `EBUSY` on `release/` = an earlier build (7za/NSIS) still running or the app is open.
- Preload is sandboxed: runtime imports from `shared/` break at runtime (compile fine!). Types only.
- Electron e2e: closing the window quits the app → harness blocks `will-quit` until the report is printed.
- **Hash routing + `<base href="./">` breaks reloads** (URL loses `index.html`) → `baseHref: ./index.html`.
- A `<form (ngSubmit)>` without `[formGroup]`/ngForm does a native submit → page reload (blank app).
- CDK virtual scroll's content wrapper grows to the widest row → pin `width: 100%` (global, in styles.scss).
- In e2e, Electron logs rejected IPC calls as console errors → whitelist provoked ones in `EXPECTED_ERRORS`.
- `updated_at` only stores the last edit → "edits per day" history is impossible without an events table; the chart plots **created** per day.
- `new Date('YYYY-MM-DD')` is UTC midnight → shows the previous day west of UTC. Use `parseLocalDay()`.
- matTooltip works on SVG elements; use a full-height transparent `rect` per column as the hit target.
- `mat-date-range-picker`: the start input fires `dateChange` after the FIRST calendar click; applying then (and writing
  the form) breaks the selection. Apply on the picker's `(closed)`, ignore `dateChange` while it is open.
- e2e: `mat-button-toggle` host clicks do nothing; click `.mat-button-toggle-button`. In JS template strings inside
  steps.js, `\s` becomes `s`: avoid regex escapes there.
- Electron 45 deprecates sync `safeStorage` (`encryptString`…) → use the `*Async` versions.
- Apps Script answers POST with a 302 to googleusercontent; Node `fetch` follows it as GET (what Google expects).
- e2e uses fixed waits: running `npm start` at the same time makes early steps flaky.
