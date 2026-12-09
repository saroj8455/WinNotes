import { app, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { checkStatsQuery } from '../../shared/stats';
import type { AppInfo, BackupOptions, CategoryCreate, CategoryUpdate, IpcChannel, NoteCreate, NoteQuery, NoteUpdate, StatsQuery, SyncSettingsUpdate } from '../../shared/contracts';
import { CategoriesRepository } from '../db/categories.repository';
import { getDbPath } from '../db/database';
import { NotesRepository } from '../db/notes.repository';
import { SyncService } from '../sync';

/** Typed wrapper so channel names are checked against the shared contract. */
function handle(channel: IpcChannel, fn: (e: IpcMainInvokeEvent, ...args: any[]) => unknown) {
  ipcMain.handle(channel, fn);
}

const MAX_TITLE = 200;

function assertId(id: unknown): asserts id is number {
  if (!Number.isInteger(id) || (id as number) < 1) throw new Error('Invalid id');
}

function assertCategoryRef(categoryId: unknown): void {
  if (categoryId === undefined || categoryId === null) return;
  assertId(categoryId);
}

function toQuery(raw: unknown): NoteQuery {
  const q = (raw ?? {}) as NoteQuery;
  return {
    search: typeof q.search === 'string' ? q.search.slice(0, 200) : undefined,
    categoryId: q.categoryId === null ? null : Number.isInteger(q.categoryId) ? q.categoryId : undefined,
  };
}

function assertTitle(title: unknown): void {
  if (typeof title !== 'string' || !title.trim()) throw new Error('Title is required');
  if (title.length > MAX_TITLE) throw new Error(`Title must be ${MAX_TITLE} characters or fewer`);
}

export interface IpcHooks {
  /** Called when the renderer confirmed the "close application" dialog. */
  confirmClose(): void;
}

export function registerIpcHandlers(hooks: IpcHooks): void {
  handle('app:info', (): AppInfo => ({
    name: app.getName(),
    version: app.getVersion(),
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
    dbPath: getDbPath(),
  }));
  handle('app:confirm-close', () => hooks.confirmClose());

  handle('notes:list', (_e, query?: NoteQuery) => NotesRepository.list(toQuery(query)));
  handle('notes:stats', (_e, query: StatsQuery) => NotesRepository.stats(checkStatsQuery(query)));
  handle('notes:get', (_e, id: number) => {
    assertId(id);
    return NotesRepository.get(id);
  });
  handle('notes:create', (_e, input: NoteCreate) => {
    assertTitle(input?.title);
    assertCategoryRef(input.categoryId);
    return NotesRepository.create(input);
  });
  handle('notes:update', (_e, input: NoteUpdate) => {
    assertId(input?.id);
    if (input.title !== undefined) assertTitle(input.title);
    assertCategoryRef(input.categoryId);
    return NotesRepository.update(input);
  });
  handle('notes:delete', (_e, id: number) => {
    assertId(id);
    return NotesRepository.delete(id);
  });

  handle('categories:list', () => CategoriesRepository.overview());
  handle('categories:create', (_e, input: CategoryCreate) => CategoriesRepository.create(input));
  handle('categories:update', (_e, input: CategoryUpdate) => {
    assertId(input?.id);
    return CategoriesRepository.update(input);
  });
  handle('categories:delete', (_e, id: number) => {
    assertId(id);
    return CategoriesRepository.delete(id);
  });

  // Google Drive backup (docs/google-sync.md). Validation lives in SyncService.
  handle('sync:get-settings', () => SyncService.getSettings());
  handle('sync:save-settings', (_e, update: SyncSettingsUpdate) => SyncService.saveSettings(update));
  handle('sync:copy-script', () => SyncService.copyScript());
  handle('sync:test', () => SyncService.test());
  handle('sync:backup', (_e, options?: BackupOptions) => SyncService.backup({ onlyIfChanged: options?.onlyIfChanged === true }));
  handle('sync:list', () => SyncService.list());
  handle('sync:restore', (_e, fileId?: string) => SyncService.restore(fileId ?? undefined));
}
