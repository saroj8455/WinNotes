/**
 * Optional end-to-end encryption of backups (docs/google-sync.md → "Encryption").
 * gzip → AES-256-GCM with a key derived from the passphrase by scrypt. Node built-ins only.
 * Google only ever stores the envelope below; without the passphrase it is unreadable.
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';

export const ENC_FORMAT = 'winnotes-backup-enc';

interface Envelope {
  format: typeof ENC_FORMAT;
  version: 1;
  kdf: 'scrypt';
  N: number;
  r: number;
  p: number;
  salt: string;
  iv: string;
  tag: string;
  data: string;
}

const SCRYPT = { N: 2 ** 15, r: 8, p: 1 };
const maxmem = (N: number, r: number) => 256 * N * r; // 2x what scrypt needs

function deriveKey(passphrase: string, salt: Buffer, N: number, r: number, p: number): Buffer {
  return scryptSync(passphrase.normalize('NFC'), salt, 32, { N, r, p, maxmem: maxmem(N, r) });
}

export function encryptBackup(json: string, passphrase: string): string {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = deriveKey(passphrase, salt, SCRYPT.N, SCRYPT.r, SCRYPT.p);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(gzipSync(Buffer.from(json, 'utf8'))), cipher.final()]);
  const env: Envelope = {
    format: ENC_FORMAT,
    version: 1,
    kdf: 'scrypt',
    ...SCRYPT,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: data.toString('base64'),
  };
  return JSON.stringify(env);
}

/** True when the text is an encrypted envelope (cheap check, no parsing of the payload). */
export function isEncrypted(text: string): boolean {
  return text.trimStart().startsWith('{') && text.includes(`"format":"${ENC_FORMAT}"`);
}

export function decryptBackup(text: string, passphrase: string): string {
  let env: Envelope;
  try {
    env = JSON.parse(text) as Envelope;
  } catch {
    throw new Error('This backup file is damaged.');
  }
  if (env.format !== ENC_FORMAT || env.version !== 1 || env.kdf !== 'scrypt') throw new Error('Unknown backup encryption format.');
  // Bounds on the KDF parameters: a tampered file must not make us allocate gigabytes.
  if (!(env.N >= 2 ** 10 && env.N <= 2 ** 20 && env.r >= 1 && env.r <= 16 && env.p >= 1 && env.p <= 4)) {
    throw new Error('Unknown backup encryption settings.');
  }
  try {
    const key = deriveKey(passphrase, Buffer.from(env.salt, 'base64'), env.N, env.r, env.p);
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(env.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(env.tag, 'base64'));
    const gz = Buffer.concat([decipher.update(Buffer.from(env.data, 'base64')), decipher.final()]);
    return gunzipSync(gz).toString('utf8');
  } catch {
    throw new Error('Wrong passphrase, or the backup is damaged. Check the passphrase in Settings → Google Drive backup.');
  }
}
