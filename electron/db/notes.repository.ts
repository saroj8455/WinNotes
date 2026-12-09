import type { Note, NoteCreate, NoteUpdate } from '../../shared/contracts';
import { getDb } from './database';

interface NoteRow {
  id: number;
  title: string;
  content: string;
  pinned: number;
  created_at: string;
  updated_at: string;
}

const toNote = (r: NoteRow): Note => ({
  id: r.id,
  title: r.title,
  content: r.content,
  pinned: !!r.pinned,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const NotesRepository = {
  list(search?: string): Note[] {
    const db = getDb();
    const order = 'ORDER BY pinned DESC, updated_at DESC';
    if (search?.trim()) {
      const q = `%${search.trim()}%`;
      const rows = db
        .prepare(`SELECT * FROM notes WHERE title LIKE ? OR content LIKE ? ${order}`)
        .all(q, q) as unknown as NoteRow[];
      return rows.map(toNote);
    }
    return (db.prepare(`SELECT * FROM notes ${order}`).all() as unknown as NoteRow[]).map(toNote);
  },

  get(id: number): Note | null {
    const row = getDb().prepare('SELECT * FROM notes WHERE id = ?').get(id) as unknown as
      | NoteRow
      | undefined;
    return row ? toNote(row) : null;
  },

  create(input: NoteCreate): Note {
    const result = getDb()
      .prepare('INSERT INTO notes (title, content, pinned) VALUES (?, ?, ?)')
      .run(input.title, input.content ?? '', input.pinned ? 1 : 0);
    return this.get(Number(result.lastInsertRowid))!;
  },

  update(input: NoteUpdate): Note {
    const existing = this.get(input.id);
    if (!existing) throw new Error(`Note ${input.id} not found`);
    getDb()
      .prepare(
        `UPDATE notes SET title = ?, content = ?, pinned = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
         WHERE id = ?`,
      )
      .run(
        input.title ?? existing.title,
        input.content ?? existing.content,
        (input.pinned ?? existing.pinned) ? 1 : 0,
        input.id,
      );
    return this.get(input.id)!;
  },

  delete(id: number): boolean {
    return Number(getDb().prepare('DELETE FROM notes WHERE id = ?').run(id).changes) > 0;
  },
};
