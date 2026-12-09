import { app, ipcMain, type IpcMainInvokeEvent } from 'electron';
import type { AppInfo, IpcChannel, NoteCreate, NoteUpdate } from '../../shared/contracts';
import { getDbPath } from '../db/database';
import { NotesRepository } from '../db/notes.repository';

/** Typed wrapper so channel names are checked against the shared contract. */
function handle(channel: IpcChannel, fn: (e: IpcMainInvokeEvent, ...args: any[]) => unknown) {
  ipcMain.handle(channel, fn);
}

export function registerIpcHandlers(): void {
  handle('app:info', (): AppInfo => ({
    name: app.getName(),
    version: app.getVersion(),
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
    dbPath: getDbPath(),
  }));

  handle('notes:list', (_e, search?: string) => NotesRepository.list(search));
  handle('notes:get', (_e, id: number) => NotesRepository.get(id));
  handle('notes:create', (_e, input: NoteCreate) => {
    if (!input?.title?.trim()) throw new Error('Title is required');
    return NotesRepository.create(input);
  });
  handle('notes:update', (_e, input: NoteUpdate) => NotesRepository.update(input));
  handle('notes:delete', (_e, id: number) => NotesRepository.delete(id));
}
