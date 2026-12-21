import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import type { BackupResult, RemoteBackup, SyncSettings, WinNotesApi } from '@shared/contracts';
import { BACKUP_FORMAT, BACKUP_VERSION, backupFileName, checkSyncUrl, clampKeep, parseBackup } from '@shared/backup';
import { createMobileApi } from '../mobile/mobile-api';
import { createLocalApi, excerptOf, type LocalStore } from './local-api';

/**
 * Single entry point to the platform: Electron bridge (`window.api`), Android app, or browser preview.
 * Components/services MUST use this, never `window.api` or Capacitor directly.
 *
 * In a plain browser (`npm run serve`) notes live in localStorage, and "Google backup" is simulated
 * there too (no network, no encryption): it only exercises the UI.
 */
@Injectable({ providedIn: 'root' })
export class ElectronApiService {
  readonly isElectron = !!window.api;
  /** Running as the Android app (Capacitor). */
  readonly isMobile = !window.api && Capacitor.isNativePlatform();
  readonly api: WinNotesApi = window.api ?? (this.isMobile ? createMobileApi() : createBrowserMock());
}

function createBrowserMock(): WinNotesApi {
  const NOTES = 'winnotes.mock.notes';
  const CATS = 'winnotes.mock.categories';
  const store: LocalStore = {
    read: async () => ({
      notes: JSON.parse(localStorage.getItem(NOTES) ?? '[]'),
      categories: JSON.parse(localStorage.getItem(CATS) ?? '[]'),
    }),
    write: async (d) => {
      localStorage.setItem(NOTES, JSON.stringify(d.notes));
      localStorage.setItem(CATS, JSON.stringify(d.categories));
    },
  };
  return {
    ...createLocalApi(store),
    app: {
      info: async () => ({
        name: 'WinNotes (browser mock)',
        version: 'dev',
        electron: '-',
        node: '-',
        chrome: navigator.userAgent,
        dbPath: `localStorage:${NOTES}`,
      }),
      confirmClose: async () => window.close(),
      onCloseRequested: () => () => undefined,
    },
    sync: createSyncMock(store),
  };
}

function createSyncMock(store: LocalStore): WinNotesApi['sync'] {
  const SETTINGS = 'winnotes.mock.sync';
  const CLOUD = 'winnotes.mock.cloud';
  type Stored = Omit<SyncSettings, 'configured' | 'hasSecret' | 'hasPassphrase'> & { secret: string; passphrase: string };
  type CloudFile = RemoteBackup & { data: string };
  const load = (): Stored => ({
    url: '', secret: '', passphrase: '', encrypt: true, autoSyncOnClose: true, keep: 10, lastBackup: null,
    ...JSON.parse(localStorage.getItem(SETTINGS) ?? '{}'),
  });
  const view = (s: Stored): SyncSettings => ({
    url: s.url, encrypt: s.encrypt, autoSyncOnClose: s.autoSyncOnClose, keep: s.keep, lastBackup: s.lastBackup,
    hasSecret: !!s.secret, hasPassphrase: !!s.passphrase,
    configured: !!s.url && !!s.secret && (!s.encrypt || !!s.passphrase),
  });
  const cloud = (): CloudFile[] => JSON.parse(localStorage.getItem(CLOUD) ?? '[]');
  const ready = () => {
    const s = load();
    if (!view(s).configured) throw new Error('Finish the Google Drive backup settings first.');
    return s;
  };
  return {
    getSettings: async () => view(load()),
    saveSettings: async (u) => {
      const s = load();
      if (u.url !== undefined) s.url = checkSyncUrl(u.url);
      if (u.secret !== undefined) s.secret = u.secret.trim();
      if (u.passphrase !== undefined) s.passphrase = u.passphrase;
      if (u.encrypt !== undefined) s.encrypt = u.encrypt;
      if (u.autoSyncOnClose !== undefined) s.autoSyncOnClose = u.autoSyncOnClose;
      if (u.keep !== undefined) s.keep = clampKeep(u.keep);
      localStorage.setItem(SETTINGS, JSON.stringify(s));
      return view(s);
    },
    copyScript: async () => ({ secretIncluded: !!load().secret }),
    test: async () => (ready(), { folderUrl: 'about:blank', sheetUrl: 'about:blank', backups: cloud().length }),
    backup: async () => {
      const s = ready();
      const { notes, categories: cats } = await store.read();
      const now = new Date();
      const data = JSON.stringify({
        format: BACKUP_FORMAT, version: BACKUP_VERSION, appVersion: 'dev', createdAt: now.toISOString(), device: 'browser',
        categories: cats.map((c) => ({ ...c, createdAt: now.toISOString() })),
        notes: notes.map(({ excerpt: _e, ...n }) => n),
      });
      const result: BackupResult = {
        at: now.toISOString(), fileName: backupFileName(now, s.encrypt), noteCount: notes.length,
        categoryCount: cats.length, encrypted: s.encrypt, sizeBytes: data.length,
      };
      const file: CloudFile = {
        id: String(now.getTime()), name: result.fileName, createdAt: result.at, sizeBytes: data.length,
        encrypted: s.encrypt, noteCount: notes.length, device: 'browser', data,
      };
      localStorage.setItem(CLOUD, JSON.stringify([file, ...cloud()].slice(0, s.keep)));
      localStorage.setItem(SETTINGS, JSON.stringify({ ...s, lastBackup: result }));
      return result;
    },
    list: async () => (ready(), cloud().map(({ data: _d, ...b }) => b)),
    restore: async (id) => {
      ready();
      const file = id ? cloud().find((f) => f.id === id) : cloud()[0];
      if (!file) throw new Error('There are no backups yet.');
      const snap = parseBackup(file.data);
      await store.write({
        notes: snap.notes.map((n) => ({ ...n, excerpt: excerptOf(n.content) })),
        categories: snap.categories.map(({ id: cid, name, color }) => ({ id: cid, name, color })),
      });
      return { backupName: file.name, backupCreatedAt: snap.createdAt, noteCount: snap.notes.length, categoryCount: snap.categories.length, safetyCopy: '(browser mock: none)' };
    },
  };
}
