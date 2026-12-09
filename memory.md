# memory.md — Project memory / current state

> Living notes for humans and AI agents. **Update at the end of every working session.**
> Keep it short: state, decisions in flight, next steps. Long-form goes to `docs/`.

_Last updated: 2026-12-09 (v0.2.0)_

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
- ✅ DB schema **v2** (`content` = HTML, `content_text` = plain text). Migration tested on a real v1 DB copy.
- ✅ Tests: 7 unit tests pass; `npm run e2e` (17 checks, real Electron, isolated profile) passes.
- ✅ Fixed v0.1 bug: packaged build had **no global CSS** (CSP blocked Angular's critical-CSS `onload`) → ADR-007.

## Key decisions (details in docs/decisions.md)
- ADR-002 `node:sqlite` (no native modules) · ADR-003 Bootstrap grid+utilities only · ADR-004 hash routing + `./`
- ADR-007 `inlineCritical: false` (strict CSP) · ADR-008 TinyMCE GPL → project license GPL-2.0-or-later
- ADR-009 dialogs for every success/error + blocking loader · ADR-010 fonts/assets bundled locally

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
- [ ] Owner to review v0.2.0 and give next requirements.
- [ ] Optional: auto-save, tags, export/import (HTML/Markdown/PDF), DB backup (`VACUUM INTO`), note colours.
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
