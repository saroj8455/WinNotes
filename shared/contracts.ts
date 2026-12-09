/**
 * Shared contract between Electron (main + preload) and Angular (renderer).
 *
 * RULES
 * - TYPES ONLY. No runtime values (no consts, enums, functions).
 *   The sandboxed preload cannot `require()` local files, so anything here
 *   must be erased at compile time. Use string-literal unions instead of enums.
 * - Every new IPC call: add it to `IpcChannel`, `WinNotesApi`, the preload,
 *   and a handler in `electron/ipc/`. See docs/ipc.md.
 */

/** Colour keys for categories. CSS lives in src/styles/_categories.scss (WCAG-checked pairs). */
export type CategoryColor = 'clay' | 'sage' | 'sky' | 'plum' | 'sand' | 'rose' | 'teal' | 'slate';

export interface Category {
  id: number;
  name: string;
  color: CategoryColor;
  noteCount: number;
}

/** Sidebar data: categories with counts + totals. */
export interface CategoryOverview {
  categories: Category[];
  total: number;
  uncategorized: number;
}

export interface CategoryCreate {
  name: string;
  color?: CategoryColor;
}

export interface CategoryUpdate {
  id: number;
  name?: string;
  color?: CategoryColor;
}

/** Lightweight note for lists (no HTML content) — keeps big lists fast. */
export interface NoteSummary {
  id: number;
  title: string;
  /** Plain-text preview (first ~160 chars of the content, tags stripped). */
  excerpt: string;
  pinned: boolean;
  categoryId: number | null;
  createdAt: string; // ISO-8601 (UTC)
  updatedAt: string; // ISO-8601 (UTC)
}

/** Full note (opened in the editor). */
export interface Note extends NoteSummary {
  /** Rich text (HTML produced by the TinyMCE editor). */
  content: string;
}

/**
 * List filter.
 * categoryId: undefined = all notes, null = uncategorized only, number = that category.
 * search matches title, note text and category name.
 */
export interface NoteQuery {
  search?: string;
  categoryId?: number | null;
}

export interface NoteCreate {
  title: string;
  content?: string;
  pinned?: boolean;
  categoryId?: number | null;
}

export interface NoteUpdate {
  id: number;
  title?: string;
  content?: string;
  pinned?: boolean;
  /** null clears the category; undefined keeps it. */
  categoryId?: number | null;
}

export interface AppInfo {
  name: string;
  version: string;
  electron: string;
  node: string;
  chrome: string;
  dbPath: string;
}

/** Request/response channels (renderer -> main, ipcRenderer.invoke). */
/** Notes created on one local calendar day. `date` is YYYY-MM-DD in the user's time zone. */
export interface DayCount {
  date: string;
  count: number;
}

/** One row of "notes by category". `id`/`color` are null for Uncategorized. */
export interface CategoryCount {
  id: number | null;
  name: string;
  color: CategoryColor | null;
  count: number;
}

/** Overview dashboard data. */
export interface NoteStats {
  total: number;
  pinned: number;
  /** Notes containing at least one code block. */
  withCode: number;
  /** Words across all notes (plain text). */
  words: number;
  categories: number;
  uncategorized: number;
  createdLast7: number;
  /** Created 8–14 days ago (baseline for the weekly change). */
  createdPrev7: number;
  editedLast7: number;
  /** Oldest -> newest, one entry per day (zero-filled). */
  createdByDay: DayCount[];
  /** Largest first; every category, plus Uncategorized when it has notes. */
  byCategory: CategoryCount[];
  /** Most recently edited notes. */
  recent: NoteSummary[];
  generatedAt: string;
}

export type IpcChannel =
  | 'app:info'
  | 'app:confirm-close'
  | 'notes:list'
  | 'notes:get'
  | 'notes:create'
  | 'notes:update'
  | 'notes:delete'
  | 'notes:stats'
  | 'categories:list'
  | 'categories:create'
  | 'categories:update'
  | 'categories:delete';

/** Event channels (main -> renderer, webContents.send). */
export type IpcEvent = 'app:close-requested';

/** The API exposed on `window.api` by electron/preload.ts. */
export interface WinNotesApi {
  app: {
    info(): Promise<AppInfo>;
    /** User confirmed the close dialog: main process closes the window. */
    confirmClose(): Promise<void>;
    /** Main process asks the renderer to confirm closing. Returns an unsubscribe fn. */
    onCloseRequested(callback: () => void): () => void;
  };
  notes: {
    list(query?: NoteQuery): Promise<NoteSummary[]>;
    get(id: number): Promise<Note | null>;
    create(input: NoteCreate): Promise<Note>;
    update(input: NoteUpdate): Promise<Note>;
    delete(id: number): Promise<boolean>;
    /** Aggregates for the Overview dashboard (computed by shared/stats.ts). */
    stats(): Promise<NoteStats>;
  };
  categories: {
    list(): Promise<CategoryOverview>;
    create(input: CategoryCreate): Promise<Category>;
    update(input: CategoryUpdate): Promise<Category>;
    /** Notes in the category become uncategorized. */
    delete(id: number): Promise<boolean>;
  };
}
