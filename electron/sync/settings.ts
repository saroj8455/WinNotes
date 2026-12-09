/**
 * Backup settings in userData/sync.json (not in SQLite: a restore must never overwrite them).
 * The secret key and the passphrase are encrypted with Electron safeStorage
 * (Windows DPAPI: only this Windows user on this computer can read them).
 */
import { app, safeStorage } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { KEEP_DEFAULT } from '../../shared/backup';
import type { BackupResult } from '../../shared/contracts';

export interface StoredSync {
  url: string;
  /** "enc:<base64>" (safeStorage) or "plain:<text>" when OS encryption is unavailable. */
  secret: string;
  passphrase: string;
  encrypt: boolean;
  autoSyncOnClose: boolean;
  keep: number;
  lastBackup: BackupResult | null;
  /** snapshotSignature() of the data in the last backup (skip unchanged auto backups). */
  lastSignature: string;
}

const DEFAULTS: StoredSync = {
  url: '',
  secret: '',
  passphrase: '',
  encrypt: true,
  autoSyncOnClose: true,
  keep: KEEP_DEFAULT,
  lastBackup: null,
  lastSignature: '',
};

const file = () => path.join(app.getPath('userData'), 'sync.json');

export function loadSync(): StoredSync {
  try {
    return { ...DEFAULTS, ...(JSON.parse(fs.readFileSync(file(), 'utf8')) as Partial<StoredSync>) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSync(s: StoredSync): void {
  const target = file();
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = `${target}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2), 'utf8');
  fs.renameSync(tmp, target); // atomic replace: a crash never leaves half a file
}

export async function sealSecret(value: string): Promise<string> {
  if (!value) return '';
  return (await safeStorage.isAsyncEncryptionAvailable())
    ? `enc:${(await safeStorage.encryptStringAsync(value)).toString('base64')}`
    : `plain:${value}`;
}

export async function openSecret(sealed: string): Promise<string> {
  if (!sealed) return '';
  if (sealed.startsWith('plain:')) return sealed.slice(6);
  if (sealed.startsWith('enc:')) {
    try {
      return (await safeStorage.decryptStringAsync(Buffer.from(sealed.slice(4), 'base64'))).result;
    } catch {
      return ''; // copied from another PC/user: treat as not set
    }
  }
  return '';
}
