# WinNotes

Paper-style notes for Windows: **Angular 17 + Angular Material + Bootstrap (grid/utilities) + TinyMCE + Electron + local SQLite**.

Lined-paper notes with paperclips and handwritten headings, a rich-text editor with highlighted code blocks,
light and dark themes, WCAG 2.1 AA colours, Material dialogs for every result, and everything stored offline on your PC.

## Features (0.6)
- **Google Drive backup & restore** to your own Google account (encrypted by default, automatic on close): see [docs/google-sync.md](docs/google-sync.md)
- **Overview dashboard** with a **date range filter** (presets + Material calendar): KPI tiles, notes-created chart, notes by category, recently edited
- Notes on lined paper with a rich-text editor (TinyMCE, self-hosted) and code highlighting
- **Categories** (searchable, create/rename/delete, colour chips) with 22 sample notes
- Handles **hundreds of notes**: virtual scrolling, compact list with preview tooltips above 100 notes
- Light/dark theme, WCAG 2.1 AA, local SQLite, close confirmation

## Quick start
```bash
npm install
npm start            # Angular dev server + Electron window with live reload
```

| Command | What it does |
|---|---|
| `npm start` | Dev mode (ng serve on :4200 + Electron) |
| `npm run serve` | Angular only in the browser (uses localStorage mock instead of SQLite) |
| `npm run build` | Production build of Angular (`dist/`) + Electron (`dist-electron/`) |
| `npm run electron:prod` | Build, then run the app like the installed version |
| `npm run dist:win` | Windows installer (NSIS) + portable `.exe` in `release/` |
| `npm run typecheck` | Type-check renderer and main process |
| `npm test` | Unit tests (Karma/Jasmine) |
| `npm run e2e` | Build + Electron end-to-end smoke test (isolated profile) |

Data is stored in `%APPDATA%\WinNotes\data\winnotes.db`.

## License
GPL-2.0-or-later. The bundled TinyMCE editor is used under its GPL option (see docs/decisions.md, ADR-008).

## Docs
- [AGENT.md](AGENT.md): rules for AI agents
- [CLAUDE.md](CLAUDE.md): Claude Code guide
- [memory.md](memory.md): current state and next steps
- [docs/](docs/README.md): architecture, setup, database, IPC, UI, build, decisions, changelog
