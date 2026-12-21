import { makeExcerpt, htmlToText } from '@shared/html-text';
import { computeStats } from '@shared/stats';
import type { Category, CategoryColor, Note, NoteSummary, WinNotesApi } from '@shared/contracts';

export type StoredCategory = Omit<Category, 'noteCount'>;
export interface LocalData {
  notes: Note[];
  categories: StoredCategory[];
}

/** Where notes live without SQLite: IndexedDB on Android, localStorage in the browser preview. */
export interface LocalStore {
  read(): Promise<LocalData>;
  /** Resolves once the data is durably written. */
  write(data: LocalData): Promise<void>;
}

const COLORS: CategoryColor[] = ['clay', 'sage', 'sky', 'plum', 'sand', 'rose', 'teal', 'slate'];
const cleanName = (name: string | undefined) => name?.replace(/\s+/g, ' ').trim();
export const excerptOf = (html: string) => makeExcerpt(htmlToText(html));

/** Notes + categories with the same rules as the SQLite repositories (electron/db). */
export function createLocalApi(store: LocalStore): Pick<WinNotesApi, 'notes' | 'categories'> {
  const texts = new WeakMap<Note, string>(); // plain text per note object, for fast search
  const textOf = (n: Note): string => {
    let t = texts.get(n);
    if (t === undefined) texts.set(n, (t = htmlToText(n.content)));
    return t;
  };

  // Changes run one after another, so two quick saves can never overwrite each other.
  let queue: Promise<unknown> = Promise.resolve();
  const change = <T>(fn: (d: LocalData) => { data: LocalData; result: T }): Promise<T> => {
    const run = queue.then(async () => {
      const { data, result } = fn(await store.read());
      await store.write(data);
      return result;
    });
    queue = run.catch(() => undefined);
    return run;
  };

  const summary = ({ content: _c, ...s }: Note): NoteSummary => s;
  const withCount = (c: StoredCategory, notes: Note[]): Category => ({
    ...c,
    noteCount: notes.filter((n) => n.categoryId === c.id).length,
  });
  const assertFree = (cats: StoredCategory[], name: string, exceptId?: number) => {
    if (cats.some((c) => c.name.toLowerCase() === name.toLowerCase() && c.id !== exceptId))
      throw new Error(`A category named "${name}" already exists`);
  };
  const nextId = (rows: { id: number }[]) => rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;

  return {
    notes: {
      list: async (query = {}) => {
        const { notes, categories } = await store.read();
        const q = query.search?.trim().toLowerCase();
        const names = new Map(categories.map((c) => [c.id, c.name]));
        return notes
          .filter((n) => query.categoryId === undefined || n.categoryId === query.categoryId)
          .filter((n) => !q || `${n.title} ${textOf(n)} ${names.get(n.categoryId ?? -1) ?? ''}`.toLowerCase().includes(q))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id) // newest created first (ADR-017)
          .map(summary);
      },
      get: async (id) => (await store.read()).notes.find((n) => n.id === id) ?? null,
      create: (input) =>
        change((d) => {
          if (!input.title?.trim()) throw new Error('Title is required');
          const now = new Date().toISOString();
          const content = input.content ?? '';
          const note: Note = {
            id: nextId(d.notes),
            title: input.title.trim(),
            content,
            excerpt: excerptOf(content),
            pinned: !!input.pinned,
            categoryId: input.categoryId ?? null,
            createdAt: now,
            updatedAt: now,
          };
          return { data: { ...d, notes: [...d.notes, note] }, result: note };
        }),
      update: (input) =>
        change((d) => {
          const old = d.notes.find((n) => n.id === input.id);
          if (!old) throw new Error('This note no longer exists');
          if (input.title !== undefined && !input.title.trim()) throw new Error('Title is required');
          const content = input.content ?? old.content;
          const note: Note = {
            ...old,
            title: (input.title ?? old.title).trim(),
            content,
            excerpt: excerptOf(content),
            pinned: input.pinned ?? old.pinned,
            categoryId: input.categoryId === undefined ? old.categoryId : input.categoryId,
            updatedAt: new Date().toISOString(),
          };
          return { data: { ...d, notes: d.notes.map((n) => (n.id === note.id ? note : n)) }, result: note };
        }),
      delete: (id) =>
        change((d) => ({
          data: { ...d, notes: d.notes.filter((n) => n.id !== id) },
          result: d.notes.some((n) => n.id === id),
        })),
      stats: async (query) => {
        const { notes, categories } = await store.read();
        return computeStats(
          notes.map((n) => ({
            id: n.id,
            title: n.title,
            text: textOf(n),
            hasCode: n.content.includes('<pre'),
            pinned: n.pinned,
            categoryId: n.categoryId,
            createdAt: n.createdAt,
            updatedAt: n.updatedAt,
          })),
          categories.map(({ id, name, color }) => ({ id, name, color })),
          query,
        );
      },
    },
    categories: {
      list: async () => {
        const { notes, categories } = await store.read();
        return {
          categories: categories
            .map((c) => withCount(c, notes))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
          total: notes.length,
          uncategorized: notes.filter((n) => n.categoryId === null).length,
        };
      },
      create: (input) =>
        change((d) => {
          const name = cleanName(input.name);
          if (!name) throw new Error('Category name is required');
          assertFree(d.categories, name);
          const cat: StoredCategory = {
            id: nextId(d.categories),
            name,
            color: input.color ?? COLORS[d.categories.length % COLORS.length],
          };
          return { data: { ...d, categories: [...d.categories, cat] }, result: withCount(cat, d.notes) };
        }),
      update: (input) =>
        change((d) => {
          const old = d.categories.find((c) => c.id === input.id);
          if (!old) throw new Error('This category no longer exists');
          const name = cleanName(input.name) ?? old.name;
          if (!name) throw new Error('Category name is required');
          assertFree(d.categories, name, input.id);
          const cat = { ...old, name, color: input.color ?? old.color };
          return {
            data: { ...d, categories: d.categories.map((c) => (c.id === cat.id ? cat : c)) },
            result: withCount(cat, d.notes),
          };
        }),
      delete: (id) =>
        change((d) => ({
          data: {
            notes: d.notes.map((n) => (n.categoryId === id ? { ...n, categoryId: null } : n)),
            categories: d.categories.filter((c) => c.id !== id),
          },
          result: d.categories.some((c) => c.id === id),
        })),
    },
  };
}
