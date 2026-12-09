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

/** Overview date range: local calendar days, inclusive (YYYY-MM-DD). */
export interface StatsQuery {
  from: string;
  to: string;
}

/** Chart bucket size, chosen from the range length (≤ 92 days: day, ≤ 2 years: week, else month). */
export type StatsGranularity = 'day' | 'week' | 'month';

/** Notes created in one bucket. `start` = first day of the bucket (weeks start on Monday). */
export interface StatsBucket {
  start: string;
  count: number;
}

/** One row of "notes by category". `id`/`color` are null for Uncategorized. */
export interface CategoryCount {
  id: number | null;
  name: string;
  color: CategoryColor | null;
  count: number;
}

/**
 * Overview dashboard data for one date range. "In the period" = created in [from, to],
 * except `edited` / `recent`, which use the last edit time.
 */
export interface NoteStats {
  from: string;
  to: string;
  /** Length of the range in days. */
  days: number;
  /** All notes, any date. */
  totalNotes: number;
  /** Local day of the oldest note (for the "All time" preset), or null when there are no notes. */
  firstNoteDay: string | null;
  created: number;
  /** Created in the period of the same length right before `from`. */
  createdPrev: number;
  /** Notes whose last edit falls in the period. */
  edited: number;
  /** Words in notes created in the period. */
  words: number;
  /** Notes created in the period that contain a code block. */
  withCode: number;
  /** All categories that exist. */
  categories: number;
  /** Categories with at least one note created in the period. */
  categoriesUsed: number;
  granularity: StatsGranularity;
  /** Oldest -> newest, zero-filled, covering [from, to]. */
  createdSeries: StatsBucket[];
  /** Created in the period, largest first; every category, plus Uncategorized when it has notes. */
  byCategory: CategoryCount[];
  /** Last edited in the period, newest first (max 5). */
  recent: NoteSummary[];
  generatedAt: string;
}


// ── Google Drive backup (docs/google-sync.md) ─────────────────────────────

/** What Settings shows. Secrets never leave the main process; only "is it set". */
export interface SyncSettings {
  /** Apps Script web app URL (…/exec). Empty = not set up. */
  url: string;
  hasSecret: boolean;
  hasPassphrase: boolean;
  /** Encrypt backups with the passphrase before they leave this computer. */
  encrypt: boolean;
  /** Back up when the app closes (only when notes changed since the last backup). */
  autoSyncOnClose: boolean;
  /** How many backups to keep in Google Drive (older ones go to the Drive bin). */
  keep: number;
  /** URL + secret (+ passphrase when encrypting) are set. */
  configured: boolean;
  lastBackup: BackupResult | null;
}

/** undefined = keep the stored value; '' clears a secret/passphrase. */
export interface SyncSettingsUpdate {
  url?: string;
  secret?: string;
  passphrase?: string;
  encrypt?: boolean;
  autoSyncOnClose?: boolean;
  keep?: number;
}

export interface SyncTestResult {
  /** Drive folder holding the backups. */
  folderUrl: string;
  /** The Google Sheet with the backup log. */
  sheetUrl: string;
  backups: number;
}

export interface BackupOptions {
  /** Skip (and return skipped: true) when nothing changed since the last backup. */
  onlyIfChanged?: boolean;
}

export interface BackupResult {
  at: string;
  fileName: string;
  noteCount: number;
  categoryCount: number;
  encrypted: boolean;
  sizeBytes: number;
  skipped?: boolean;
}

/** One backup file in Google Drive, newest first in lists. */
export interface RemoteBackup {
  id: string;
  name: string;
  createdAt: string;
  sizeBytes: number;
  encrypted: boolean;
  noteCount: number | null;
  device: string | null;
}

export interface RestoreResult {
  backupName: string;
  backupCreatedAt: string;
  noteCount: number;
  categoryCount: number;
  /** Local copy of the database taken right before the restore. */
  safetyCopy: string;
}

/** Content of a backup file (before optional encryption). Validated by shared/backup.ts. */
export interface BackupSnapshot {
  format: 'winnotes-backup';
  version: 1;
  appVersion: string;
  createdAt: string;
  device: string;
  categories: { id: number; name: string; color: CategoryColor; createdAt: string }[];
  notes: {
    id: number;
    title: string;
    content: string;
    pinned: boolean;
    categoryId: number | null;
    createdAt: string;
    updatedAt: string;
  }[];
}

/** Request/response channels (renderer -> main, ipcRenderer.invoke). */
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
  | 'categories:delete'
  | 'sync:get-settings'
  | 'sync:save-settings'
  | 'sync:copy-script'
  | 'sync:test'
  | 'sync:backup'
  | 'sync:list'
  | 'sync:restore';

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
    stats(query: StatsQuery): Promise<NoteStats>;
  };
  categories: {
    list(): Promise<CategoryOverview>;
    create(input: CategoryCreate): Promise<Category>;
    update(input: CategoryUpdate): Promise<Category>;
    /** Notes in the category become uncategorized. */
    delete(id: number): Promise<boolean>;
  };
  /** Backup + restore through the user's own Google Apps Script (docs/google-sync.md). */
  sync: {
    getSettings(): Promise<SyncSettings>;
    saveSettings(update: SyncSettingsUpdate): Promise<SyncSettings>;
    /** Copies google-apps-script/Code.gs to the clipboard, with the saved secret filled in. */
    copyScript(): Promise<{ secretIncluded: boolean }>;
    test(): Promise<SyncTestResult>;
    backup(options?: BackupOptions): Promise<BackupResult>;
    list(): Promise<RemoteBackup[]>;
    /** Replaces ALL local notes + categories with a backup (latest when no id). */
    restore(fileId?: string): Promise<RestoreResult>;
  };
}
