import type { DatabaseSync } from 'node:sqlite';

/**
 * Forward-only migrations tracked with `PRAGMA user_version`.
 * RULES: never edit or reorder an existing entry once released;
 * always APPEND a new one. Index + 1 = schema version.
 */
const MIGRATIONS: string[] = [
  // v1 — notes table
  `
  CREATE TABLE IF NOT EXISTS notes (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    title      TEXT    NOT NULL,
    content    TEXT    NOT NULL DEFAULT '',
    pinned     INTEGER NOT NULL DEFAULT 0,
    created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    updated_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE INDEX IF NOT EXISTS idx_notes_updated ON notes(updated_at DESC);
  `,
  // v2 — content becomes rich text (HTML). Keep a plain-text copy for search + previews.
  //      v1 content was plain text, so it is copied as-is.
  `
  ALTER TABLE notes ADD COLUMN content_text TEXT NOT NULL DEFAULT '';
  UPDATE notes SET content_text = content;
  `,
];

export function runMigrations(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number };
  const current = row.user_version;

  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw new Error(`Migration to v${v + 1} failed: ${(err as Error).message}`);
    }
  }
}

export const SCHEMA_VERSION = MIGRATIONS.length;
