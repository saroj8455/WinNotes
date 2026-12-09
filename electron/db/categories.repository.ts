import type { Category, CategoryColor, CategoryCreate, CategoryOverview, CategoryUpdate } from '../../shared/contracts';
import { getDb } from './database';

/** Runtime copy of the CategoryColor union (shared/contracts.ts is types-only). */
export const CATEGORY_COLORS: CategoryColor[] = ['clay', 'sage', 'sky', 'plum', 'sand', 'rose', 'teal', 'slate'];
export const MAX_CATEGORY_NAME = 40;

interface CategoryRow {
  id: number;
  name: string;
  color: string;
  note_count: number;
}

const toCategory = (r: CategoryRow): Category => ({
  id: r.id,
  name: r.name,
  color: (CATEGORY_COLORS as string[]).includes(r.color) ? (r.color as CategoryColor) : 'slate',
  noteCount: Number(r.note_count ?? 0),
});

const SELECT_WITH_COUNT = `
  SELECT c.id, c.name, c.color, COUNT(n.id) AS note_count
  FROM categories c LEFT JOIN notes n ON n.category_id = c.id`;

export function normalizeCategoryName(name: unknown): string {
  if (typeof name !== 'string') throw new Error('Category name is required');
  const clean = name.replace(/\s+/g, ' ').trim();
  if (!clean) throw new Error('Category name is required');
  if (clean.length > MAX_CATEGORY_NAME) throw new Error(`Category name must be ${MAX_CATEGORY_NAME} characters or fewer`);
  return clean;
}

export const CategoriesRepository = {
  overview(): CategoryOverview {
    const db = getDb();
    const categories = (
      db.prepare(`${SELECT_WITH_COUNT} GROUP BY c.id ORDER BY c.name COLLATE NOCASE`).all() as unknown as CategoryRow[]
    ).map(toCategory);
    const totals = db
      .prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN category_id IS NULL THEN 1 ELSE 0 END) AS uncategorized FROM notes`)
      .get() as { total: number; uncategorized: number | null };
    return { categories, total: Number(totals.total), uncategorized: Number(totals.uncategorized ?? 0) };
  },

  get(id: number): Category | null {
    const row = getDb().prepare(`${SELECT_WITH_COUNT} WHERE c.id = ? GROUP BY c.id`).get(id) as unknown as
      | CategoryRow
      | undefined;
    return row ? toCategory(row) : null;
  },

  findByName(name: string): Category | null {
    const row = getDb().prepare(`${SELECT_WITH_COUNT} WHERE c.name = ? GROUP BY c.id`).get(name) as unknown as
      | CategoryRow
      | undefined;
    return row ? toCategory(row) : null;
  },

  create(input: CategoryCreate): Category {
    const name = normalizeCategoryName(input?.name);
    if (this.findByName(name)) throw new Error(`A category named "${name}" already exists`);
    const db = getDb();
    // Spread colours: next colour in the palette after the current number of categories.
    const { n } = db.prepare('SELECT COUNT(*) AS n FROM categories').get() as { n: number };
    const color = input.color && CATEGORY_COLORS.includes(input.color) ? input.color : CATEGORY_COLORS[Number(n) % CATEGORY_COLORS.length];
    const result = db.prepare('INSERT INTO categories (name, color) VALUES (?, ?)').run(name, color);
    return this.get(Number(result.lastInsertRowid))!;
  },

  update(input: CategoryUpdate): Category {
    const existing = this.get(input.id);
    if (!existing) throw new Error('This category no longer exists');
    const name = input.name !== undefined ? normalizeCategoryName(input.name) : existing.name;
    const clash = this.findByName(name);
    if (clash && clash.id !== existing.id) throw new Error(`A category named "${name}" already exists`);
    const color = input.color && CATEGORY_COLORS.includes(input.color) ? input.color : existing.color;
    getDb().prepare('UPDATE categories SET name = ?, color = ? WHERE id = ?').run(name, color, existing.id);
    return this.get(existing.id)!;
  },

  /** ON DELETE SET NULL moves the notes to "Uncategorized". */
  delete(id: number): boolean {
    return Number(getDb().prepare('DELETE FROM categories WHERE id = ?').run(id).changes) > 0;
  },
};
