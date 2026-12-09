/**
 * Google Drive backup + restore through the user's own Apps Script web app.
 * Flow and trust model: docs/google-sync.md, ADR-016.
 */
import { app, clipboard } from 'electron';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  backupFileName,
  checkSyncUrl,
  clampKeep,
  parseBackup,
  snapshotSignature,
} from '../../shared/backup';
import type {
  BackupOptions,
  BackupResult,
  BackupSnapshot,
  RemoteBackup,
  RestoreResult,
  SyncSettings,
  SyncSettingsUpdate,
  SyncTestResult,
} from '../../shared/contracts';
import { BackupRepository } from '../db/backup.repository';
import { callScript } from './client';
import { decryptBackup, encryptBackup, isEncrypted } from './crypto';
import { loadSync, openSecret, saveSync, sealSecret, type StoredSync } from './settings';

const MAX_SECRET = 200;
const MIN_PASSPHRASE = 8;

async function view(s: StoredSync): Promise<SyncSettings> {
  const hasSecret = !!(await openSecret(s.secret));
  const hasPassphrase = !!(await openSecret(s.passphrase));
  return {
    url: s.url,
    hasSecret,
    hasPassphrase,
    encrypt: s.encrypt,
    autoSyncOnClose: s.autoSyncOnClose,
    keep: s.keep,
    configured: !!s.url && hasSecret && (!s.encrypt || hasPassphrase),
    lastBackup: s.lastBackup,
  };
}

/** Settings + decrypted secrets, or a user-facing error explaining what is missing. */
async function ready(): Promise<{ s: StoredSync; secret: string; passphrase: string }> {
  const s = loadSync();
  const secret = await openSecret(s.secret);
  const passphrase = await openSecret(s.passphrase);
  if (!s.url) throw new Error('Add the Apps Script web app URL in Settings → Google Drive backup first.');
  if (!secret) throw new Error('Add the secret key in Settings → Google Drive backup first.');
  if (s.encrypt && !passphrase) throw new Error('Encryption is on: set a passphrase in Settings → Google Drive backup first.');
  return { s, secret, passphrase };
}

function device(): string {
  return os.hostname().slice(0, 60) || 'Windows PC';
}

/** google-apps-script/Code.gs from dist-electron/electron/sync/: project root in dev, app.asar root when packaged. */
function scriptPath(): string {
  return path.join(__dirname, '..', '..', '..', 'google-apps-script', 'Code.gs');
}

export const SyncService = {
  async getSettings(): Promise<SyncSettings> {
    return view(loadSync());
  },

  async saveSettings(update: SyncSettingsUpdate): Promise<SyncSettings> {
    const s = loadSync();
    const u = (update ?? {}) as SyncSettingsUpdate;
    if (u.url !== undefined) s.url = checkSyncUrl(u.url);
    if (u.secret !== undefined) {
      const secret = String(u.secret).trim();
      if (secret && secret.length < 16) throw new Error('The secret key must be at least 16 characters. Use "Generate".');
      if (secret.length > MAX_SECRET) throw new Error(`The secret key must be ${MAX_SECRET} characters or fewer.`);
      // Goes into the script source as a '…' string: letters, digits, - and _ only.
      if (!/^[\w-]*$/.test(secret)) throw new Error('The secret key may only contain letters, digits, - and _. Use "Generate".');
      s.secret = await sealSecret(secret);
    }
    if (u.passphrase !== undefined) {
      const pass = String(u.passphrase);
      if (pass && pass.length < MIN_PASSPHRASE) throw new Error(`The passphrase must be at least ${MIN_PASSPHRASE} characters.`);
      s.passphrase = await sealSecret(pass);
      s.lastSignature = ''; // next backup is encrypted differently: don't skip it
    }
    if (u.encrypt !== undefined) {
      if (s.encrypt !== !!u.encrypt) s.lastSignature = '';
      s.encrypt = !!u.encrypt;
    }
    if (u.autoSyncOnClose !== undefined) s.autoSyncOnClose = !!u.autoSyncOnClose;
    if (u.keep !== undefined) s.keep = clampKeep(u.keep);
    if (u.url !== undefined || u.secret !== undefined) s.lastSignature = ''; // new destination
    saveSync(s);
    return view(s);
  },

  async copyScript(): Promise<{ secretIncluded: boolean }> {
    let code = fs.readFileSync(scriptPath(), 'utf8');
    const secret = await openSecret(loadSync().secret);
    if (secret) code = code.replace(/const SYNC_SECRET = '[^']*';/, `const SYNC_SECRET = '${secret}';`);
    clipboard.writeText(code);
    return { secretIncluded: !!secret };
  },

  async test(): Promise<SyncTestResult> {
    const { s, secret } = await ready();
    const r = await callScript<SyncTestResult>(s.url, secret, { action: 'ping' });
    return { folderUrl: String(r.folderUrl ?? ''), sheetUrl: String(r.sheetUrl ?? ''), backups: Number(r.backups ?? 0) };
  },

  async backup(options: BackupOptions = {}): Promise<BackupResult> {
    const { s, secret, passphrase } = await ready();
    const data = BackupRepository.read();
    const signature = snapshotSignature(data);
    if (options.onlyIfChanged && signature === s.lastSignature && s.lastBackup) {
      return { ...s.lastBackup, skipped: true };
    }

    const now = new Date();
    const snapshot: BackupSnapshot = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      appVersion: app.getVersion(),
      createdAt: now.toISOString(),
      device: device(),
      ...data,
    };
    const json = JSON.stringify(snapshot);
    const body = s.encrypt ? encryptBackup(json, passphrase) : json;
    const name = backupFileName(now, s.encrypt);
    const meta = {
      device: snapshot.device,
      noteCount: data.notes.length,
      categoryCount: data.categories.length,
      encrypted: s.encrypt,
      appVersion: snapshot.appVersion,
    };
    const r = await callScript<{ sizeBytes?: number }>(s.url, secret, { action: 'backup', name, data: body, keep: s.keep, meta });

    const result: BackupResult = {
      at: now.toISOString(),
      fileName: name,
      noteCount: meta.noteCount,
      categoryCount: meta.categoryCount,
      encrypted: s.encrypt,
      sizeBytes: Number(r.sizeBytes ?? Buffer.byteLength(body)),
    };
    // Re-read: settings may have been saved while the upload was running.
    saveSync({ ...loadSync(), lastBackup: result, lastSignature: signature });
    return result;
  },

  async list(): Promise<RemoteBackup[]> {
    const { s, secret } = await ready();
    const r = await callScript<{ backups?: unknown[] }>(s.url, secret, { action: 'list' });
    return (r.backups ?? []).map((raw) => {
      const b = raw as Record<string, unknown>;
      const meta = (b['meta'] ?? {}) as Record<string, unknown>;
      const name = String(b['name'] ?? '');
      return {
        id: String(b['id'] ?? ''),
        name,
        createdAt: String(b['createdAt'] ?? ''),
        sizeBytes: Number(b['sizeBytes'] ?? 0),
        encrypted: meta['encrypted'] === true || name.includes('.enc.'),
        noteCount: typeof meta['noteCount'] === 'number' ? meta['noteCount'] : null,
        device: typeof meta['device'] === 'string' ? meta['device'] : null,
      };
    });
  },

  async restore(fileId?: string): Promise<RestoreResult> {
    const s = loadSync();
    const secret = await openSecret(s.secret);
    if (!s.url || !secret) await ready(); // throws the right message
    if (fileId !== undefined && (typeof fileId !== 'string' || !/^[\w-]{1,200}$/.test(fileId))) throw new Error('Invalid backup id');

    const r = await callScript<{ name?: string; createdAt?: string; data?: string }>(s.url, secret, {
      action: 'restore',
      id: fileId,
    });
    if (typeof r.data !== 'string' || !r.data) throw new Error('The backup file is empty.');

    let json = r.data;
    if (isEncrypted(json)) {
      const passphrase = await openSecret(s.passphrase);
      if (!passphrase) throw new Error('This backup is encrypted. Enter its passphrase in Settings → Google Drive backup, save, and try again.');
      json = decryptBackup(json, passphrase);
    }
    const snapshot = parseBackup(json); // validate everything BEFORE touching the database

    const safetyCopy = BackupRepository.safetyCopy();
    BackupRepository.replaceAll(snapshot);
    // The local data now equals this backup: no need to upload it again on close.
    saveSync({ ...loadSync(), lastSignature: snapshotSignature(BackupRepository.read()) });

    return {
      backupName: String(r.name ?? ''),
      backupCreatedAt: snapshot.createdAt,
      noteCount: snapshot.notes.length,
      categoryCount: snapshot.categories.length,
      safetyCopy,
    };
  },
};
