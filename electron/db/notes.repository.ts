import type { Note, NoteCreate, NoteUpdate } from '../../shared/contracts';
import { getDb } from './database';
import { htmlToText, makeExcerpt } from './html-text';

interface NoteRow {
  id: number;
  title: string;
  content: string;
  content_text: string;
  pinned: number;
  created_at: string;
  updated_at: string;
}

const toNote = (r: NoteRow): Note => ({
  id: r.id,
  title: r.title,
  content: r.content,
  excerpt: makeExcerpt(r.content_text),
  pinned: !!r.pinned,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const ORDER = 'ORDER BY pinned DESC, updated_at DESC';

export const NotesRepository = {
  /** Search matches the title and the plain-text copy (not HTML tags). */
  list(search?: string): Note[] {
    const db = getDb();
    const term = search?.trim();
    const rows = term
      ? db
          .prepare(`SELECT * FROM notes WHERE title LIKE ? OR content_text LIKE ? ${ORDER}`)
          .all(`%${term}%`, `%${term}%`)
      : db.prepare(`SELECT * FROM notes ${ORDER}`).all();
    return (rows as unknown as NoteRow[]).map(toNote);
  },

  get(id: number): Note | null {
    const row = getDb().prepare('SELECT * FROM notes WHERE id = ?').get(id) as unknown as
      | NoteRow
      | undefined;
    return row ? toNote(row) : null;
  },

  create(input: NoteCreate): Note {
    const content = input.content ?? '';
    const result = getDb()
      .prepare('INSERT INTO notes (title, content, content_text, pinned) VALUES (?, ?, ?, ?)')
      .run(input.title.trim(), content, htmlToText(content), input.pinned ? 1 : 0);
    return this.get(Number(result.lastInsertRowid))!;
  },

  update(input: NoteUpdate): Note {
    const existing = this.get(input.id);
    if (!existing) throw new Error(`Note ${input.id} not found`);
    const content = input.content ?? existing.content;
    getDb()
      .prepare(
        `UPDATE notes SET title = ?, content = ?, content_text = ?, pinned = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
         WHERE id = ?`,
      )
      .run(
        (input.title ?? existing.title).trim(),
        content,
        htmlToText(content),
        (input.pinned ?? existing.pinned) ? 1 : 0,
        input.id,
      );
    return this.get(input.id)!;
  },

  delete(id: number): boolean {
    return Number(getDb().prepare('DELETE FROM notes WHERE id = ?').run(id).changes) > 0;
  },
};
