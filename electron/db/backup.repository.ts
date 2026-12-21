import * as fs from 'node:fs';
import * as path from 'node:path';
import type { BackupSnapshot, CategoryColor } from '../../shared/contracts';
import { getDb, getDbPath } from './database';
import { htmlToText } from '../../shared/html-text';

/** Safety copies made before a restore: userData/data/backups/before-restore-*.db */
const SAFETY_KEEP = 5;

interface CategoryRow {
  id: number;
  name: string;
  color: string;
  created_at: string;
}
interface NoteRow {
  id: number;
  title: string;
  content: string;
  pinned: number;
  category_id: number | null;
  created_at: string;
  updated_at: string;
}

/** SQL for Google backup/restore (docs/google-sync.md). */
export const BackupRepository = {
  /** Everything a backup needs, in a stable order (so the change signature is stable). */
  read(): Pick<BackupSnapshot, 'notes' | 'categories'> {
    const db = getDb();
    const categories = (db.prepare('SELECT id, name, color, created_at FROM categories ORDER BY id').all() as unknown as CategoryRow[]).map(
      (c) => ({ id: c.id, name: c.name, color: c.color as CategoryColor, createdAt: c.created_at }),
    );
    const notes = (
      db
        .prepare('SELECT id, title, content, pinned, category_id, created_at, updated_at FROM notes ORDER BY id')
        .all() as unknown as NoteRow[]
    ).map((n) => ({
      id: n.id,
      title: n.title,
      content: n.content,
      pinned: !!n.pinned,
      categoryId: n.category_id ?? null,
      createdAt: n.created_at,
      updatedAt: n.updated_at,
    }));
    return { categories, notes };
  },

  /** Consistent copy of the live database (VACUUM INTO), keeping the newest SAFETY_KEEP. */
  safetyCopy(): string {
    const dir = path.join(path.dirname(getDbPath()), 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(dir, `before-restore-${stamp}.db`);
    getDb().exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);

    const old = fs
      .readdirSync(dir)
      .filter((f) => /^before-restore-.*\.db$/.test(f))
      .sort()
      .reverse()
      .slice(SAFETY_KEEP);
    for (const f of old) fs.rmSync(path.join(dir, f), { force: true });
    return file;
  },

  /** Replaces all notes + categories in ONE transaction: either the whole backup lands or nothing changes. */
  replaceAll(snapshot: BackupSnapshot): void {
    const db = getDb();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec('DELETE FROM notes; DELETE FROM categories;');
      const insCat = db.prepare('INSERT INTO categories (id, name, color, created_at) VALUES (?, ?, ?, ?)');
      for (const c of snapshot.categories) insCat.run(c.id, c.name, c.color, c.createdAt);
      const insNote = db.prepare(
        `INSERT INTO notes (id, title, content, content_text, pinned, category_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const n of snapshot.notes) {
        insNote.run(n.id, n.title, n.content, htmlToText(n.content), n.pinned ? 1 : 0, n.categoryId, n.createdAt, n.updatedAt);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  },
};
