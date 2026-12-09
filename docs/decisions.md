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
**Decision:** `withHashLocation()` and `baseHref: "./"`.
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
