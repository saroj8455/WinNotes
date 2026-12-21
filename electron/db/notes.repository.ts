import type { Note, NoteCreate, NoteQuery, NoteStats, NoteSummary, NoteUpdate, StatsQuery } from '../../shared/contracts';
import { computeStats, type StatsCategory } from '../../shared/stats';
import { getDb } from './database';
import { htmlToText, makeExcerpt } from '../../shared/html-text';

interface NoteRow {
  id: number;
  title: string;
  content?: string;
  content_text: string;
  pinned: number;
  category_id: number | null;
  created_at: string;
  updated_at: string;
}

const toSummary = (r: NoteRow): NoteSummary => ({
  id: r.id,
  title: r.title,
  excerpt: makeExcerpt(r.content_text),
  pinned: !!r.pinned,
  categoryId: r.category_id ?? null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const toNote = (r: NoteRow): Note => ({ ...toSummary(r), content: r.content ?? '' });

/** Newest created first, always: neither a pin nor an edit moves an older note above a newer one (ADR-017). */
const ORDER = 'ORDER BY n.created_at DESC, n.id DESC';
/** List columns: no HTML, and only the start of the text (enough for the excerpt). */
const SUMMARY_COLUMNS = `n.id, n.title, substr(n.content_text, 1, 400) AS content_text, n.pinned,
  n.category_id, n.created_at, n.updated_at`;

function assertCategory(categoryId: number | null | undefined): void {
  if (categoryId === undefined || categoryId === null) return;
  const exists = getDb().prepare('SELECT 1 FROM categories WHERE id = ?').get(categoryId);
  if (!exists) throw new Error('The selected category no longer exists');
}

export const NotesRepository = {
  /** Overview dashboard aggregates. Reads plain text only (plus a code-block flag), never the HTML. */
  stats(query: StatsQuery): NoteStats {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, title, content_text, pinned, category_id, created_at, updated_at,
                instr(content, '<pre') > 0 AS has_code
         FROM notes`,
      )
      .all() as unknown as (NoteRow & { has_code: number })[];
    const categories = db
      .prepare('SELECT id, name, color FROM categories ORDER BY name COLLATE NOCASE')
      .all() as unknown as StatsCategory[];
    return computeStats(
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        text: r.content_text,
        hasCode: !!r.has_code,
        pinned: !!r.pinned,
        categoryId: r.category_id ?? null,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
      categories,
      query,
    );
  },

  /** Summaries only. Search matches title, plain text and category name. */
  list(query: NoteQuery = {}): NoteSummary[] {
    const where: string[] = [];
    const params: (string | number)[] = [];

    if (query.categoryId === null) where.push('n.category_id IS NULL');
    else if (typeof query.categoryId === 'number') {
      where.push('n.category_id = ?');
      params.push(query.categoryId);
    }

    const term = query.search?.trim();
    if (term) {
      const like = `%${term}%`;
      where.push('(n.title LIKE ? OR n.content_text LIKE ? OR c.name LIKE ?)');
      params.push(like, like, like);
    }

    const sql = `SELECT ${SUMMARY_COLUMNS}
      FROM notes n LEFT JOIN categories c ON c.id = n.category_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ${ORDER}`;
    return (getDb().prepare(sql).all(...params) as unknown as NoteRow[]).map(toSummary);
  },

  get(id: number): Note | null {
    const row = getDb().prepare('SELECT * FROM notes WHERE id = ?').get(id) as unknown as NoteRow | undefined;
    return row ? toNote(row) : null;
  },

  create(input: NoteCreate): Note {
    assertCategory(input.categoryId);
    const content = input.content ?? '';
    const result = getDb()
      .prepare('INSERT INTO notes (title, content, content_text, pinned, category_id) VALUES (?, ?, ?, ?, ?)')
      .run(input.title.trim(), content, htmlToText(content), input.pinned ? 1 : 0, input.categoryId ?? null);
    return this.get(Number(result.lastInsertRowid))!;
  },

  update(input: NoteUpdate): Note {
    const existing = this.get(input.id);
    if (!existing) throw new Error('This note no longer exists');
    assertCategory(input.categoryId);
    const content = input.content ?? existing.content;
    getDb()
      .prepare(
        `UPDATE notes SET title = ?, content = ?, content_text = ?, pinned = ?, category_id = ?,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
         WHERE id = ?`,
      )
      .run(
        (input.title ?? existing.title).trim(),
        content,
        htmlToText(content),
        (input.pinned ?? existing.pinned) ? 1 : 0,
        input.categoryId === undefined ? existing.categoryId : input.categoryId,
        input.id,
      );
    return this.get(input.id)!;
  },

  delete(id: number): boolean {
    return Number(getDb().prepare('DELETE FROM notes WHERE id = ?').run(id).changes) > 0;
  },
};
