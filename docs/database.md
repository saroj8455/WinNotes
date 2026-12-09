# Database (local SQLite)

## Engine
- **`node:sqlite`** (`DatabaseSync`): SQLite built into Node 24, which ships inside Electron 45.
- Synchronous API, used only in the main process. Fast for a local single-user DB.
- No native compilation and no `electron-rebuild`. See ADR-002 in [decisions.md](decisions.md).
- Pragmas on open: `journal_mode = WAL`, `foreign_keys = ON`.

## Location
`app.getPath('userData')/data/winnotes.db` → `C:\Users\<you>\AppData\Roaming\WinNotes\data\winnotes.db`.
Dev and production use the same file. To reset, close the app and delete the folder.

## Schema (current: v2)
```sql
CREATE TABLE notes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT    NOT NULL,
  content    TEXT    NOT NULL DEFAULT '',
  pinned     INTEGER NOT NULL DEFAULT 0,          -- boolean 0/1
  created_at TEXT    NOT NULL DEFAULT (ISO-8601 UTC now),
  updated_at TEXT    NOT NULL DEFAULT (ISO-8601 UTC now),
  content_text TEXT  NOT NULL DEFAULT ''           -- v2: plain-text copy of content
);
CREATE INDEX idx_notes_updated ON notes(updated_at DESC);
```
| Version | Change |
|---|---|
| v1 | `notes` table (content = plain text) |
| v2 | `content` becomes HTML from the rich-text editor; adds `content_text` (plain text for search + previews). Existing rows are backfilled with `content_text = content`. |

`content_text` is computed in the repository on every create/update by `htmlToText()` (`electron/db/html-text.ts`).
It is a small regex-based converter for editor output, not a general HTML parser. Search (`LIKE`) runs on `title` and
`content_text`, so HTML tags never match.

## Migrations
File: `electron/db/migrations.ts`. Array of SQL strings; **index + 1 = version** stored in `PRAGMA user_version`.
On startup `runMigrations()` applies every migration above the current version, each in a transaction.

**Add a migration:**
1. Append a new SQL string to `MIGRATIONS` (never edit or reorder old ones once released).
2. Update the repository + `shared/contracts.ts` models.
3. Update the schema section above and add a changelog entry.

Example (a future v3):
```ts
// v3 — tags
`
CREATE TABLE tags (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE);
CREATE TABLE note_tags (
  note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  tag_id  INTEGER NOT NULL REFERENCES tags(id)  ON DELETE CASCADE,
  PRIMARY KEY (note_id, tag_id)
);
`,
```

## Repository pattern
- One `*.repository.ts` per aggregate in `electron/db/`. **All SQL lives there.**
- Row types are snake_case (`NoteRow`); map them to camelCase models (`Note`) from `shared/contracts.ts`.
- Always use prepared statements with `?` parameters.
- Booleans: `INTEGER 0/1` ↔ `boolean`. Dates: ISO text ↔ `string`.
- `node:sqlite` returns `lastInsertRowid`/`changes` as `number | bigint`: wrap them in `Number()`.

## Inspecting the DB
Any SQLite tool works (DB Browser for SQLite, VS Code "SQLite Viewer"). Close the app first, or open read-only (WAL mode).
Quick CLI check with Node 22+:
```bash
node -e "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.argv[1],{readOnly:true});console.log(d.prepare('select * from notes').all())" "%APPDATA%\WinNotes\data\winnotes.db"
```

## Backups (future)
SQLite supports `VACUUM INTO 'path'` for a consistent copy, which could back an "Export / Backup" IPC call.
