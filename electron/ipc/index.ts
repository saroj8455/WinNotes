import { app, ipcMain, type IpcMainInvokeEvent } from 'electron';
import type { AppInfo, IpcChannel, NoteCreate, NoteUpdate } from '../../shared/contracts';
import { getDbPath } from '../db/database';
import { NotesRepository } from '../db/notes.repository';

/** Typed wrapper so channel names are checked against the shared contract. */
function handle(channel: IpcChannel, fn: (e: IpcMainInvokeEvent, ...args: any[]) => unknown) {
  ipcMain.handle(channel, fn);
}

const MAX_TITLE = 200;

function assertId(id: unknown): asserts id is number {
  if (!Number.isInteger(id) || (id as number) < 1) throw new Error('Invalid note id');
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

  handle('notes:list', (_e, search?: string) =>
    NotesRepository.list(typeof search === 'string' ? search : undefined),
  );
  handle('notes:get', (_e, id: number) => {
    assertId(id);
    return NotesRepository.get(id);
  });
  handle('notes:create', (_e, input: NoteCreate) => {
    assertTitle(input?.title);
    return NotesRepository.create(input);
  });
  handle('notes:update', (_e, input: NoteUpdate) => {
    assertId(input?.id);
    if (input.title !== undefined) assertTitle(input.title);
    return NotesRepository.update(input);
  });
  handle('notes:delete', (_e, id: number) => {
    assertId(id);
    return NotesRepository.delete(id);
  });
}
