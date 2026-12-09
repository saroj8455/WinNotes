/**
 * Preload (sandboxed). The ONLY bridge between renderer and main.
 * - Runs with sandbox: true -> may only require 'electron' (no local files).
 * - Imports from ../shared are TYPE-ONLY (erased at compile time).
 */
import { contextBridge, ipcRenderer } from 'electron';
import type { IpcChannel, IpcEvent, WinNotesApi } from '../shared/contracts';

const invoke = <T>(channel: IpcChannel, ...args: unknown[]): Promise<T> =>
  ipcRenderer.invoke(channel, ...args) as Promise<T>;

/** Subscribe to a main -> renderer event; returns an unsubscribe function. */
const on = (event: IpcEvent, callback: () => void): (() => void) => {
  const listener = () => callback();
  ipcRenderer.on(event, listener);
  return () => ipcRenderer.removeListener(event, listener);
};

const api: WinNotesApi = {
  app: {
    info: () => invoke('app:info'),
    confirmClose: () => invoke('app:confirm-close'),
    onCloseRequested: (callback) => on('app:close-requested', callback),
  },
  notes: {
    list: (query) => invoke('notes:list', query),
    get: (id) => invoke('notes:get', id),
    create: (input) => invoke('notes:create', input),
    update: (input) => invoke('notes:update', input),
    delete: (id) => invoke('notes:delete', id),
    stats: (query) => invoke('notes:stats', query),
  },
  categories: {
    list: () => invoke('categories:list'),
    create: (input) => invoke('categories:create', input),
    update: (input) => invoke('categories:update', input),
    delete: (id) => invoke('categories:delete', id),
  },
  sync: {
    getSettings: () => invoke('sync:get-settings'),
    saveSettings: (update) => invoke('sync:save-settings', update),
    copyScript: () => invoke('sync:copy-script'),
    test: () => invoke('sync:test'),
    backup: (options) => invoke('sync:backup', options),
    list: () => invoke('sync:list'),
    restore: (fileId) => invoke('sync:restore', fileId),
  },
};

contextBridge.exposeInMainWorld('api', api);
