import { App } from '@capacitor/app';
import { CapacitorHttp, registerPlugin } from '@capacitor/core';
import { SCRIPT_TIMEOUT_MS, readScriptAnswer, toRemoteBackups } from '@shared/apps-script';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  KEEP_DEFAULT,
  backupFileName,
  checkSyncUrl,
  clampKeep,
  parseBackup,
} from '@shared/backup';
import type { BackupResult, BackupSnapshot, SyncSettings, WinNotesApi } from '@shared/contracts';
import { createLocalApi, excerptOf } from '../services/local-api';
import { IdbNotesStore, KeyValueDb } from './idb-store';

/** android/app/src/main/java/com/winnotes/app/WinNotesNativePlugin.java */
export interface WinNotesNative {
  /** Values are sealed with a key in the Android Keystore. '' removes the entry. */
  setSecret(o: { key: string; value: string }): Promise<void>;
  getSecret(o: { key: string }): Promise<{ value: string }>;
  deviceName(): Promise<{ name: string }>;
  /** Makes the next launch (splash screen) match the app theme. */
  setDark(o: { dark: boolean }): Promise<void>;
}
export const Native = registerPlugin<WinNotesNative>('WinNotesNative');

type Stored = Pick<SyncSettings, 'url' | 'encrypt' | 'keep' | 'lastBackup'>;
const DEFAULTS: Stored = { url: '', encrypt: true, keep: KEEP_DEFAULT, lastBackup: null };

/** WinNotesApi for the Android app: notes in IndexedDB, backups through the same Apps Script as the PC. */
export function createMobileApi(): WinNotesApi {
  const db = new KeyValueDb();
  const store = new IdbNotesStore(db);
  void navigator.storage?.persist?.().catch(() => false);

  const settings = async (): Promise<Stored> => ({ ...DEFAULTS, ...(await db.get<Partial<Stored>>('sync')) });
  const secret = async (key: 'secret' | 'passphrase') => (await Native.getSecret({ key })).value;
  const view = async (s: Stored): Promise<SyncSettings> => {
    const hasSecret = !!(await secret('secret'));
    const hasPassphrase = !!(await secret('passphrase'));
    return { ...s, autoSyncOnClose: false, hasSecret, hasPassphrase, configured: !!s.url && hasSecret && (!s.encrypt || hasPassphrase) };
  };

  async function call<T>(request: Record<string, unknown> & { action: string }): Promise<T> {
    const { url } = await settings();
    const key = await secret('secret');
    if (!url || !key) throw new Error('Add the web app URL and the secret key in Settings → Google Drive backup first.');
    // Native HTTP: the page's CSP keeps blocking all other network access.
    const res = await CapacitorHttp.post({
      url,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      data: JSON.stringify({ ...request, secret: key }),
      connectTimeout: SCRIPT_TIMEOUT_MS,
      readTimeout: SCRIPT_TIMEOUT_MS,
    }).catch((e: Error) => {
      throw new Error(`Couldn't reach the Apps Script web app. Check your internet connection. (${e.message})`);
    });
    return readScriptAnswer<T>(res.status, res.data);
  }

  return {
    ...createLocalApi(store),
    app: {
      info: async () => {
        const i = await App.getInfo();
        return { name: i.name, version: i.version, electron: '-', node: '-', chrome: /Chrome\/(\S+)/.exec(navigator.userAgent)?.[1] ?? '-', dbPath: 'On this phone (private app storage)' };
      },
      confirmClose: () => App.exitApp(),
      onCloseRequested: () => () => undefined,
    },
    sync: {
      getSettings: async () => view(await settings()),
      saveSettings: async (u) => {
        const s = await settings();
        if (u.url !== undefined) s.url = checkSyncUrl(u.url);
        const newSecret = u.secret?.trim();
        if (newSecret && !/^[\w-]{16,200}$/.test(newSecret)) {
          throw new Error('That is not a valid secret key. Copy the text between the quotes after SYNC_SECRET in your Apps Script.');
        }
        if (u.passphrase && u.passphrase.length < 8) throw new Error('The passphrase must be at least 8 characters.');
        if (u.encrypt !== undefined) s.encrypt = u.encrypt;
        if (u.keep !== undefined) s.keep = clampKeep(u.keep);
        if (newSecret !== undefined) await Native.setSecret({ key: 'secret', value: newSecret });
        if (u.passphrase !== undefined) await Native.setSecret({ key: 'passphrase', value: u.passphrase });
        await db.set('sync', s);
        return view(s);
      },
      copyScript: async () => {
        throw new Error('Set up the Apps Script on your computer, then connect this phone to it.');
      },
      test: async () => {
        const r = await call<{ folderUrl?: string; sheetUrl?: string; backups?: number }>({ action: 'ping' });
        return { folderUrl: r.folderUrl ?? '', sheetUrl: r.sheetUrl ?? '', backups: Number(r.backups ?? 0) };
      },
      backup: async () => {
        const s = await settings();
        const { notes, categories } = await store.read();
        // An empty phone must never push the real backups out of the "keep N" list.
        if (!notes.length) throw new Error('There are no notes on this phone yet, so there is nothing to back up. Use "Get notes" first.');
        const passphrase = await secret('passphrase');
        if (s.encrypt && !passphrase) throw new Error('Encryption is on: set the passphrase in Settings → Google Drive backup first.');
        const now = new Date();
        const snapshot: BackupSnapshot = {
          format: BACKUP_FORMAT,
          version: BACKUP_VERSION,
          appVersion: (await App.getInfo()).version,
          createdAt: now.toISOString(),
          device: (await Native.deviceName()).name.slice(0, 60),
          categories: categories.map((c) => ({ ...c, createdAt: (c as { createdAt?: string }).createdAt ?? now.toISOString() })),
          notes: [...notes].sort((a, b) => a.id - b.id).map(({ excerpt: _e, ...n }) => n),
        };
        const json = JSON.stringify(snapshot);
        const body = s.encrypt ? await (await import('./backup-crypto')).encryptBackup(json, passphrase) : json;
        const name = backupFileName(now, s.encrypt);
        const meta = {
          device: snapshot.device,
          noteCount: notes.length,
          categoryCount: categories.length,
          encrypted: s.encrypt,
          appVersion: snapshot.appVersion,
        };
        const r = await call<{ sizeBytes?: number }>({ action: 'backup', name, data: body, keep: s.keep, meta });
        const result: BackupResult = {
          at: now.toISOString(),
          fileName: name,
          noteCount: meta.noteCount,
          categoryCount: meta.categoryCount,
          encrypted: s.encrypt,
          sizeBytes: Number(r.sizeBytes ?? body.length),
        };
        await db.set('sync', { ...(await settings()), lastBackup: result });
        return result;
      },
      list: async () => toRemoteBackups((await call<{ backups?: unknown[] }>({ action: 'list' })).backups),
      restore: async (id) => {
        const r = await call<{ name?: string; data?: string }>({ action: 'restore', id });
        if (typeof r.data !== 'string' || !r.data) throw new Error('The backup file is empty.');
        let json = r.data;
        const { isEncrypted, decryptBackup } = await import('./backup-crypto');
        if (isEncrypted(json)) {
          const passphrase = await secret('passphrase');
          if (!passphrase) throw new Error('This backup is encrypted. Enter its passphrase in Settings → Google Drive backup, save, and try again.');
          json = await decryptBackup(json, passphrase);
        }
        const snap = parseBackup(json); // validate everything BEFORE replacing the notes
        await store.write({
          notes: snap.notes.map((n) => ({ ...n, excerpt: excerptOf(n.content) })),
          categories: snap.categories,
        });
        return {
          backupName: String(r.name ?? ''),
          backupCreatedAt: snap.createdAt,
          noteCount: snap.notes.length,
          categoryCount: snap.categories.length,
          safetyCopy: '',
        };
      },
    },
  };
}
