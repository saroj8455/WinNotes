/**
 * Same encrypted envelope as electron/sync/crypto.ts (gzip → AES-256-GCM, scrypt key), built with
 * Web Crypto so a backup made on the PC opens on the phone and the other way round.
 * backup-crypto.spec.ts checks it against a backup produced by the desktop code.
 */
import { scryptAsync } from '@noble/hashes/scrypt';

const FORMAT = 'winnotes-backup-enc';
const SCRYPT = { N: 2 ** 15, r: 8, p: 1 };
const TAG_BYTES = 16;

const fromB64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const pipe = async (bytes: Uint8Array, through: GenericTransformStream): Promise<Uint8Array> =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer());

async function aesKey(passphrase: string, salt: Uint8Array, p: { N: number; r: number; p: number }): Promise<CryptoKey> {
  const raw = await scryptAsync(new TextEncoder().encode(passphrase.normalize('NFC')), salt, { ...p, dkLen: 32 });
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export const isEncrypted = (text: string): boolean => text.includes(`"format":"${FORMAT}"`) && text.trimStart().startsWith('{');

export async function encryptBackup(json: string, passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await aesKey(passphrase, salt, SCRYPT);
  const gz = await pipe(new TextEncoder().encode(json), new CompressionStream('gzip'));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, gz)); // data + tag
  return JSON.stringify({
    format: FORMAT,
    version: 1,
    kdf: 'scrypt',
    ...SCRYPT,
    salt: toB64(salt),
    iv: toB64(iv),
    tag: toB64(sealed.subarray(sealed.length - TAG_BYTES)),
    data: toB64(sealed.subarray(0, sealed.length - TAG_BYTES)),
  });
}

export async function decryptBackup(text: string, passphrase: string): Promise<string> {
  let env: Record<string, unknown>;
  try {
    env = JSON.parse(text);
  } catch {
    throw new Error('This backup file is damaged.');
  }
  if (env['format'] !== FORMAT || env['version'] !== 1 || env['kdf'] !== 'scrypt') throw new Error('Unknown backup encryption format.');
  const N = Number(env['N']);
  const r = Number(env['r']);
  const p = Number(env['p']);
  // Bounds: a tampered file must not make the phone allocate gigabytes.
  if (!(N >= 2 ** 10 && N <= 2 ** 18 && r >= 1 && r <= 16 && p >= 1 && p <= 4)) throw new Error('Unknown backup encryption settings.');
  try {
    const key = await aesKey(passphrase, fromB64(String(env['salt'])), { N, r, p });
    const data = fromB64(String(env['data']));
    const tag = fromB64(String(env['tag']));
    if (tag.length !== TAG_BYTES) throw new Error('bad tag');
    const sealed = new Uint8Array(data.length + tag.length);
    sealed.set(data);
    sealed.set(tag, data.length);
    const gz = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(String(env['iv'])) }, key, sealed);
    return new TextDecoder().decode(await pipe(new Uint8Array(gz), new DecompressionStream('gzip')));
  } catch {
    throw new Error('Wrong passphrase, or the backup is damaged. Check the passphrase in Settings → Google Drive backup.');
  }
}
