# Architecture Decision Records

Format: context → decision → consequences. Append new ADRs; mark replaced ones as *Superseded by ADR-N*.

---

## ADR-001: Single repo, Angular at root, Electron in `electron/`
**Date:** 2026-12-09 · **Status:** Accepted
**Context:** Need a simple layout that the Angular CLI and electron-builder both handle without custom builders.
**Decision:** Angular CLI project at the root; Electron main/preload in `electron/`, compiled by plain `tsc`
(`tsconfig.electron.json`, CommonJS) to `dist-electron/`; shared types in `shared/`.
**Consequences:** Standard `ng` commands work unchanged. No webpack for main. Electron changes need an app restart in dev.

## ADR-002: SQLite via built-in `node:sqlite` instead of `better-sqlite3`
**Date:** 2026-12-09 · **Status:** Accepted
**Context:** `better-sqlite3` is a native module. On this machine (Node 26, no Visual Studio C++ Build Tools) it failed to
compile for Node, and `@electron/rebuild` found no prebuilt binary for Electron 45 either. Electron 45 bundles Node 24.23,
which includes `node:sqlite` (`DatabaseSync`), and we verified it works inside Electron.
**Decision:** Use `node:sqlite` in the main process.
**Consequences:**
+ No native build, no electron-rebuild, simpler CI and packaging, smaller installer.
+ Synchronous API similar to better-sqlite3.
− Node marks it experimental (prints an ExperimentalWarning); the API may change across Electron/Node majors. Re-test when upgrading Electron.
− Electron must stay at a version whose Node includes `node:sqlite` (Node ≥ 22.5).
**Revisit if:** we need SQLite extensions (FTS5 is compiled in; others may not be), or the API changes.

## ADR-003: Bootstrap limited to grid + utilities
**Date:** 2026-12-09 · **Status:** Accepted
**Context:** Material and full Bootstrap both style base elements and components, so they conflict.
**Decision:** Load only `bootstrap-grid.min.css` and `bootstrap-utilities.min.css`. Material provides all components.
**Consequences:** No reboot/normalize from Bootstrap (box-sizing is set in `styles.scss`). No Bootstrap JS.

## ADR-004: Hash routing and relative base href
**Date:** 2026-12-09 · **Status:** Accepted
**Context:** The packaged app loads `index.html` via `file://`; path-based routes break on reload and absolute asset URLs fail.
**Decision:** `withHashLocation()` and `baseHref: "./index.html"`.
**Update (0.3.0):** was `"./"`. Angular writes relative hash URLs (`#/notes`) that the browser resolves against
`<base>`; with `./` that became `…/browser/#/notes` (no `index.html`) and **a reload showed a blank page**.
`./index.html` keeps every relative asset URL in the same folder and keeps `index.html` in the address. E2E checks it.
**Consequences:** URLs look like `#/notes`. Do not change without switching to a custom protocol (`protocol.handle`).

## ADR-005: Signal-based stores, no NgRx
**Date:** 2026-12-09 · **Status:** Accepted
**Context:** Small app; Angular 17 signals cover local and global state well.
**Decision:** Injectable stores with `signal`/`computed` in `core/services/`.
**Consequences:** Less boilerplate. Revisit if state becomes complex (undo, sync, many cross-feature effects).

## ADR-006: Browser mock for `window.api`
**Date:** 2026-12-09 · **Status:** Accepted
**Decision:** `ElectronApiService` falls back to a localStorage implementation when not running in Electron.
**Consequences:** UI can be built and tested in a normal browser. The mock must be kept in sync with the contract (TypeScript enforces the shape).

## ADR-007: Turn off Angular critical-CSS inlining (CSP)
**Date:** 2026-12-09 · **Status:** Accepted
**Context:** In production builds, Angular inlines critical CSS and loads `styles.css` with
`<link media="print" onload="this.media='all'">`. Our CSP (`script-src 'self'`) blocks inline event handlers,
so the global stylesheet **never applied** in packaged builds. This affected v0.1.0: icons showed as text and dialogs weren't laid out.
Dev mode didn't show the problem.
**Decision:** `optimization.styles.inlineCritical = false` in the production configuration. Keep the strict CSP.
**Consequences:** Plain `<link rel="stylesheet">`. The e2e test fails if global styles don't load or if a CSP
violation is logged.

## ADR-008: TinyMCE 8 self-hosted under GPL for rich text
**Date:** 2026-12-09 · **Status:** Accepted
**Context:** Need a free, open-source, self-hosted WYSIWYG editor with code blocks. Options considered:
TinyMCE (GPLv2+ when self-hosted, mature, `codesample` + Prism built in, official Angular wrapper),
CKEditor 5 (GPL too), Quill 2 (BSD, but weaker tables/code UX), Tiptap (MIT, headless, much more UI to build).
**Decision:** TinyMCE 8 + `@tinymce/tinymce-angular` 9, served from local files, `license_key: 'gpl'`.
**Consequences:**
+ Works offline, no API key, rich toolbar, code samples highlighted by Prism.
− **GPL obligations:** distributing WinNotes with TinyMCE under the GPL means distributing WinNotes under a
  GPL-compatible license with source available. `package.json` declares `GPL-2.0-or-later`, and the repo is public.
  For closed-source distribution, buy a TinyMCE commercial license or switch editors (Quill/Tiptap).
− About 11 MB of editor files in the app bundle.

## ADR-009: Modal dialogs for every success/error + blocking loader
**Date:** 2026-12-09 · **Status:** Accepted
**Context:** Product requirement: Material dialogs with OK for success and errors, confirmation before delete and
before closing, and a central loader that blocks interaction during operations.
**Decision:** `UiActionService` (loader → success/error dialog), `DialogService` (alert/confirm),
`LoadingService` + `inert` on the app root, and a close handshake between main and renderer (see architecture.md).
**Consequences:** Consistent, accessible feedback. Success dialogs add a click to every save. If that gets tedious,
`success` can be omitted per action, and save could move to a snackbar.

## ADR-010: Fonts and brand assets bundled locally
**Date:** 2026-12-09 · **Status:** Accepted
**Decision:** Inter, Caveat, Patrick Hand, and JetBrains Mono come from `@fontsource/*` (OFL); Material Icons and
Prism come from npm. Fonts are copied to `assets/fonts` for the TinyMCE iframe. Logo is an original SVG.
**Consequences:** Fully offline, and the CSP stays `'self'`.

## ADR-011: One category per note (not tags)
**Context:** Owner wants notes grouped by topic (Docker, Java, …), searchable, user-extendable.
**Decision:** `categories` table + nullable `notes.category_id` (`ON DELETE SET NULL`). Names unique (`COLLATE NOCASE`),
max 40 chars, colour from a fixed 8-colour palette (round-robin). Deleting a category never deletes notes.
**Why not tags:** many-to-many adds UI and query complexity the owner didn't ask for; a later `note_tags` table can coexist.

## ADR-012: Seed sample notes once per database
**Decision:** `electron/db/seed.ts` runs after migrations; inserts 9 categories + 22 notes in one transaction and
records `app_meta['seed.v1']`, so deleted samples never come back. It only inserts (`INSERT OR IGNORE` for categories);
it never edits user data. Existing databases also receive the samples once (owner request).

## ADR-013: Large lists: summaries + virtual scroll + auto-compact
**Context:** With hundreds of notes, rendering every card (and shipping every note's HTML) gets slow.
**Decision:** `notes:list` returns `NoteSummary` (no HTML; excerpt ≤ 400 chars of plain text); the full note loads on open.
The list uses `cdk-virtual-scroll-viewport` with fixed row heights (cards 156px, compact 44px, kept in sync between
`notes-page.component.ts` and `.scss`). View preference (Automatic / Cards / Compact) is stored in localStorage;
Automatic turns compact above **100** notes. Compact rows show details in a `matTooltip` (`wn-note-tooltip`, multi-line).
Card tilt uses index parity (not `:nth-child`, which breaks with recycled DOM).

## ADR-014: Overview dashboard with hand-made SVG charts
**Context:** Owner asked for a landing dashboard with KPIs and charts.
**Decision:** Overview is the default route. Data comes from one `notes:stats` call; aggregation is a pure function in
`shared/stats.ts` (shared by main, browser mock and unit tests; never imported by the preload). Charts are two small
components (column chart in SVG, ranked bars in HTML) instead of a chart library: tiny bundle, strict CSP, styled by
our tokens, full control over accessibility (table view, value-first tooltips, labelled rows).
Chart forms follow the dataviz rules: one hero number; single-series columns in one hue (no legend); ranked bars
largest first in one hue (category identity shown by the existing colour dot, not the bar colour); hairline grid;
≤ 24px bars with 4px rounded ends; y-axis reaches at least 4; non-zero columns at least 2px tall.
**Why not Chart.js / ngx-charts:** extra 60–200 KB, canvas output is harder to theme and to make accessible, and two
simple charts don't need it. Revisit if we add many chart types.

## ADR-015: Overview date range semantics
**Decision:** A range is two local calendar days, inclusive. "In the period" means **created** in the range for counts,
words, code and categories; **Edited** and **Recently edited** use the last edit time (`updated_at`), because that is
the only edit time we store. The hero compares with the period of the same length just before. "All time" starts at
the oldest note and hides the comparison. Bucket size follows the range length (day ≤ 92 days, week ≤ 731, else month)
to keep columns readable. Presets come first and the custom range uses Material's `mat-date-range-picker`
(`provideNativeDateAdapter`, no extra date library). Range changes refresh inline (dataviz: "refetch keeps the frame").

## ADR-016: Backup to the user's own Google Apps Script (not live sync)
**Decision:** Backup + restore of whole snapshots, sent to an Apps Script web app that each user deploys in their own
Google account. Files go to a Drive folder (newest N kept), the Sheet is a log/index. Encryption with a passphrase is
on by default (gzip + AES-256-GCM, scrypt). Restore replaces all local data in one transaction after validating the
file and taking a `VACUUM INTO` safety copy. Settings live in `sync.json` (secrets sealed with `safeStorage`), not in
SQLite, so a restore never overwrites them. Network calls run in the main process (renderer CSP unchanged).
**Why:** No server or OAuth client of ours to run, verify or pay for; each user's data stays in their own account.
Snapshot restore is simple and predictable; two-way merge (conflicts, deletions, clocks) is not worth it for a
single-user notes app. Cells (50,000-char limit) are a poor fit for HTML notes, so files hold the data.
**Trade-offs:** The web app is reachable by URL ("Anyone"), guarded by the secret; a restore discards local changes
made after the backup (mitigated by the safety copy and the confirmation). Integer ids are kept as-is, which is
fine for full replace but not for merging; add UUIDs if merge/sync is ever needed.

## ADR-017: Notes list ordered by created date
**Decision:** `ORDER BY created_at DESC, id DESC` for every list (all, category, search). Pins and edits don't affect it.
**Why:** Owner request: a newly created note must always be first, date-wise. The old order (pinned, then last edited)
put pinned sample notes above today's note.
**Trade-off:** Pinning no longer lifts a note; it is a visual mark. The Overview still has "Recently edited".

## ADR-018: Android app with Capacitor, same UI, snapshots only
**Decision:** Package the Angular app with Capacitor 8. `createMobileApi()` implements the same `WinNotesApi` on IndexedDB,
native HTTP and the Android Keystore. Data moves only as whole backups through the existing Apps Script (ADR-016).
**Why:** One UI and one backup format; no server and no change to the user's deployed script.
**Trade-offs:** No merge between phone and computer: a restore replaces everything. Android has no main process, so the
web code briefly holds the secret and passphrase while it encrypts and sends; at rest they are sealed by the Keystore.
Restoring on the phone makes no safety copy (the confirmation says so).
