/**
 * SQLite access using Node's built-in `node:sqlite` (bundled with Electron's Node 24).
 * No native module to compile -> no Visual Studio Build Tools / electron-rebuild needed.
 * See docs/database.md and docs/decisions.md (ADR-002).
 */
import { app } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { runMigrations } from './migrations';
import { runSeed } from './seed';

let db: DatabaseSync | null = null;

export function getDbPath(): string {
  // %APPDATA%\WinNotes\data\winnotes.db on Windows
  return path.join(app.getPath('userData'), 'data', 'winnotes.db');
}

export function openDatabase(): DatabaseSync {
  if (db) return db;
  const file = getDbPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });

  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  runMigrations(db);
  runSeed(db); // sample notes, once per database (docs/database.md)
  return db;
}

export function getDb(): DatabaseSync {
  if (!db) throw new Error('Database not opened. Call openDatabase() first.');
  return db;
}

export function closeDatabase(): void {
  db?.close();
  db = null;
}
