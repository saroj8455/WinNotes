/**
 * Pure backup helpers shared by the main process, the browser mock and unit tests.
 * Runtime module (like shared/stats.ts): never import it in the sandboxed preload.
 * See docs/google-sync.md.
 */
import type { BackupSnapshot, CategoryColor } from './contracts';

export const BACKUP_FORMAT = 'winnotes-backup';
export const BACKUP_VERSION = 1;
export const KEEP_MIN = 1;
export const KEEP_MAX = 50;
export const KEEP_DEFAULT = 10;

const COLORS: CategoryColor[] = ['clay', 'sage', 'sky', 'plum', 'sand', 'rose', 'teal', 'slate'];
const MAX_NOTES = 100_000;
const MAX_TITLE = 200;
const MAX_CATEGORY_NAME = 40;

function fail(why: string): never {
  throw new Error(`This backup file is not valid (${why}).`);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isIso = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;

/**
 * Validates untrusted backup JSON (it comes back from the internet) and returns a clean copy.
 * Throws a user-facing error when anything is wrong, so a bad file never reaches the database.
 */
export function parseBackup(raw: unknown): BackupSnapshot {
  const data = typeof raw === 'string' ? safeJson(raw) : raw;
  if (!isObj(data) || data['format'] !== BACKUP_FORMAT) fail('not a WinNotes backup');
  if (data['version'] !== BACKUP_VERSION) fail(`unsupported version ${String(data['version'])}`);
  if (!Array.isArray(data['categories']) || !Array.isArray(data['notes'])) fail('missing notes or categories');
  if ((data['notes'] as unknown[]).length > MAX_NOTES) fail('too many notes');

  const catIds = new Set<number>();
  const catNames = new Set<string>();
  const categories = (data['categories'] as unknown[]).map((c, i) => {
    if (!isObj(c) || !isId(c['id'])) fail(`category ${i + 1} has no id`);
    const name = typeof c['name'] === 'string' ? c['name'].replace(/\s+/g, ' ').trim() : '';
    if (!name || name.length > MAX_CATEGORY_NAME) fail(`category ${i + 1} has a bad name`);
    const key = name.toLowerCase();
    if (catIds.has(c['id']) || catNames.has(key)) fail(`category "${name}" appears twice`);
    catIds.add(c['id']);
    catNames.add(key);
    return {
      id: c['id'],
      name,
      color: (COLORS as unknown[]).includes(c['color']) ? (c['color'] as CategoryColor) : 'slate',
      createdAt: isIso(c['createdAt']) ? c['createdAt'] : new Date(0).toISOString(),
    };
  });

  const noteIds = new Set<number>();
  const notes = (data['notes'] as unknown[]).map((n, i) => {
    if (!isObj(n) || !isId(n['id'])) fail(`note ${i + 1} has no id`);
    if (noteIds.has(n['id'])) fail(`note id ${n['id']} appears twice`);
    noteIds.add(n['id']);
    const title = typeof n['title'] === 'string' ? n['title'].trim() : '';
    if (!title || title.length > MAX_TITLE) fail(`note ${i + 1} has a bad title`);
    if (typeof n['content'] !== 'string') fail(`note "${title}" has no content`);
    if (!isIso(n['createdAt']) || !isIso(n['updatedAt'])) fail(`note "${title}" has bad dates`);
    const categoryId = n['categoryId'] ?? null;
    if (categoryId !== null && !(isId(categoryId) && catIds.has(categoryId))) fail(`note "${title}" points to a missing category`);
    return {
      id: n['id'],
      title,
      content: n['content'],
      pinned: n['pinned'] === true,
      categoryId: categoryId as number | null,
      createdAt: n['createdAt'],
      updatedAt: n['updatedAt'],
    };
  });

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    appVersion: typeof data['appVersion'] === 'string' ? data['appVersion'] : 'unknown',
    createdAt: isIso(data['createdAt']) ? data['createdAt'] : new Date(0).toISOString(),
    device: typeof data['device'] === 'string' ? data['device'].slice(0, 100) : '',
    categories,
    notes,
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return fail('not JSON');
  }
}

/**
 * Fingerprint of the notes + categories (not of when/where the backup was made).
 * Used to skip the automatic backup on close when nothing changed. Not a security hash.
 */
export function snapshotSignature(s: Pick<BackupSnapshot, 'notes' | 'categories'>): string {
  const text = JSON.stringify([s.categories, s.notes]);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
  }
  return `${text.length.toString(36)}-${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}`;
}

/**
 * Only the user's Apps Script web app (https://script.google.com/macros/s/…/exec, also the
 * Workspace form …/a/macros/<domain>/s/…/exec). http://localhost / 127.0.0.1 is allowed for tests.
 * Returns the trimmed URL, or throws a user-facing error.
 */
export function checkSyncUrl(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return '';
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new Error('The web app URL is not a valid address.');
  }
  const local = url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  const google =
    url.protocol === 'https:' &&
    url.hostname === 'script.google.com' &&
    /^\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/.test(url.pathname);
  if (!local && !google) {
    throw new Error('Use the Apps Script web app URL: it starts with https://script.google.com/macros/s/ and ends with /exec.');
  }
  return text;
}

export function clampKeep(v: unknown): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(KEEP_MAX, Math.max(KEEP_MIN, n)) : KEEP_DEFAULT;
}

/** e.g. winnotes-backup-2026-12-09_14-03-21.json (local time, sortable). */
export function backupFileName(at: Date, encrypted: boolean): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}_${p(at.getHours())}-${p(at.getMinutes())}-${p(at.getSeconds())}`;
  return `winnotes-backup-${stamp}${encrypted ? '.enc' : ''}.json`;
}
