# WinNotes

Windows desktop starter: **Angular 17 + Angular Material + Bootstrap (grid/utilities) + Electron + local SQLite**.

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

Data is stored in `%APPDATA%\WinNotes\data\winnotes.db`.

## Docs
- [AGENT.md](AGENT.md): rules for AI agents
- [CLAUDE.md](CLAUDE.md): Claude Code guide
- [memory.md](memory.md): current state and next steps
- [docs/](docs/README.md): architecture, setup, database, IPC, UI, build, decisions, changelog
