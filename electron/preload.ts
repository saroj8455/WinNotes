/**
 * Preload (sandboxed). The ONLY bridge between renderer and main.
 * - Runs with sandbox: true -> may only require 'electron' (no local files).
 * - Imports from ../shared are TYPE-ONLY (erased at compile time).
 */
import { contextBridge, ipcRenderer } from 'electron';
import type { IpcChannel, WinNotesApi } from '../shared/contracts';

const invoke = <T>(channel: IpcChannel, ...args: unknown[]): Promise<T> =>
  ipcRenderer.invoke(channel, ...args) as Promise<T>;

const api: WinNotesApi = {
  app: {
    info: () => invoke('app:info'),
  },
  notes: {
    list: (search) => invoke('notes:list', search),
    get: (id) => invoke('notes:get', id),
    create: (input) => invoke('notes:create', input),
    update: (input) => invoke('notes:update', input),
    delete: (id) => invoke('notes:delete', id),
  },
};

contextBridge.exposeInMainWorld('api', api);
