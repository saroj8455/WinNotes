import { Injectable } from '@angular/core';
import type { BackupResult, Category, CategoryColor, Note, NoteSummary, RemoteBackup, SyncSettings, WinNotesApi } from '@shared/contracts';
import { BACKUP_FORMAT, BACKUP_VERSION, backupFileName, checkSyncUrl, clampKeep, parseBackup } from '@shared/backup';
import { computeStats } from '@shared/stats';

/**
 * Single entry point to the Electron bridge (`window.api`).
 * Components/services MUST use this, never `window.api` directly.
 *
 * When the app runs in a plain browser (`npm run serve`), a localStorage-backed
 * mock is used so UI work is possible without Electron. Data is NOT shared with
 * the real SQLite DB, and there are no seeded notes. "Google backup" is simulated in
 * localStorage too (no network, no encryption): it only exercises the UI.
 */
@Injectable({ providedIn: 'root' })
export class ElectronApiService {
  readonly isElectron = !!window.api;
  readonly api: WinNotesApi = window.api ?? createBrowserMock();
}

function toText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

const COLORS: CategoryColor[] = ['clay', 'sage', 'sky', 'plum', 'sand', 'rose', 'teal', 'slate'];

function createBrowserMock(): WinNotesApi {
  const NOTES = 'winnotes.mock.notes';
  const CATS = 'winnotes.mock.categories';
  type StoredCat = Omit<Category, 'noteCount'>;

  const loadNotes = (): Note[] => JSON.parse(localStorage.getItem(NOTES) ?? '[]');
  const saveNotes = (n: Note[]) => localStorage.setItem(NOTES, JSON.stringify(n));
  const loadCats = (): StoredCat[] => JSON.parse(localStorage.getItem(CATS) ?? '[]');
  const saveCats = (c: StoredCat[]) => localStorage.setItem(CATS, JSON.stringify(c));
  const sort = <T extends NoteSummary>(n: T[]) =>
    n.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  const summary = ({ content: _c, ...s }: Note): NoteSummary => s;
  const withCount = (c: StoredCat): Category => ({
    ...c,
    noteCount: loadNotes().filter((n) => n.categoryId === c.id).length,
  });
  const nameTaken = (name: string, exceptId?: number) =>
    loadCats().some((c) => c.name.toLowerCase() === name.toLowerCase() && c.id !== exceptId);

  return {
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
    notes: {
      list: async (query = {}) => {
        const q = query.search?.trim().toLowerCase();
        const cats = loadCats();
        let all = loadNotes();
        if (query.categoryId === null) all = all.filter((n) => n.categoryId === null);
        else if (typeof query.categoryId === 'number') all = all.filter((n) => n.categoryId === query.categoryId);
        if (q) {
          all = all.filter((n) => {
            const cat = cats.find((c) => c.id === n.categoryId)?.name ?? '';
            return `${n.title} ${toText(n.content)} ${cat}`.toLowerCase().includes(q);
          });
        }
        return sort(all.map(summary));
      },
      get: async (id) => loadNotes().find((n) => n.id === id) ?? null,
      create: async (input) => {
        if (!input.title?.trim()) throw new Error('Title is required');
        const all = loadNotes();
        const now = new Date().toISOString();
        const content = input.content ?? '';
        const note: Note = {
          id: Math.max(0, ...all.map((n) => n.id)) + 1,
          title: input.title.trim(),
          content,
          excerpt: toText(content).slice(0, 160),
          pinned: !!input.pinned,
          categoryId: input.categoryId ?? null,
          createdAt: now,
          updatedAt: now,
        };
        saveNotes([...all, note]);
        return note;
      },
      update: async (input) => {
        const all = loadNotes();
        const i = all.findIndex((n) => n.id === input.id);
        if (i < 0) throw new Error('This note no longer exists');
        if (input.title !== undefined && !input.title.trim()) throw new Error('Title is required');
        const next: Note = { ...all[i], ...input, updatedAt: new Date().toISOString() };
        if (input.categoryId === undefined) next.categoryId = all[i].categoryId;
        next.excerpt = toText(next.content).slice(0, 160);
        all[i] = next;
        saveNotes(all);
        return next;
      },
      delete: async (id) => {
        const all = loadNotes();
        saveNotes(all.filter((n) => n.id !== id));
        return all.some((n) => n.id === id);
      },
      stats: async (query) =>
        computeStats(
          loadNotes().map((n) => ({
            id: n.id,
            title: n.title,
            text: toText(n.content),
            hasCode: n.content.includes('<pre'),
            pinned: n.pinned,
            categoryId: n.categoryId,
            createdAt: n.createdAt,
            updatedAt: n.updatedAt,
          })),
          loadCats().map(({ id, name, color }) => ({ id, name, color })),
          query,
        ),
    },
    categories: {
      list: async () => {
        const notes = loadNotes();
        return {
          categories: loadCats()
            .map(withCount)
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
          total: notes.length,
          uncategorized: notes.filter((n) => n.categoryId === null).length,
        };
      },
      create: async (input) => {
        const name = input.name?.replace(/\s+/g, ' ').trim();
        if (!name) throw new Error('Category name is required');
        if (nameTaken(name)) throw new Error(`A category named "${name}" already exists`);
        const cats = loadCats();
        const cat: StoredCat = {
          id: Math.max(0, ...cats.map((c) => c.id)) + 1,
          name,
          color: input.color ?? COLORS[cats.length % COLORS.length],
        };
        saveCats([...cats, cat]);
        return withCount(cat);
      },
      update: async (input) => {
        const cats = loadCats();
        const i = cats.findIndex((c) => c.id === input.id);
        if (i < 0) throw new Error('This category no longer exists');
        const name = input.name?.replace(/\s+/g, ' ').trim() ?? cats[i].name;
        if (nameTaken(name, input.id)) throw new Error(`A category named "${name}" already exists`);
        cats[i] = { ...cats[i], name, color: input.color ?? cats[i].color };
        saveCats(cats);
        return withCount(cats[i]);
      },
      delete: async (id) => {
        const cats = loadCats();
        saveCats(cats.filter((c) => c.id !== id));
        saveNotes(loadNotes().map((n) => (n.categoryId === id ? { ...n, categoryId: null } : n)));
        return cats.some((c) => c.id === id);
      },
    },
    sync: createSyncMock(
      () => ({ notes: loadNotes(), cats: loadCats() }),
      (notes, cats) => {
        saveNotes(notes);
        saveCats(cats);
      },
    ),
  };
}

type MockCat = Omit<Category, 'noteCount'>;

function createSyncMock(read: () => { notes: Note[]; cats: MockCat[] }, write: (n: Note[], c: MockCat[]) => void): WinNotesApi['sync'] {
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
      const { notes, cats } = read();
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
      write(
        snap.notes.map((n) => ({ ...n, excerpt: toText(n.content).slice(0, 160) })),
        snap.categories.map(({ id: cid, name, color }) => ({ id: cid, name, color })),
      );
      return { backupName: file.name, backupCreatedAt: snap.createdAt, noteCount: snap.notes.length, categoryCount: snap.categories.length, safetyCopy: '(browser mock: none)' };
    },
  };
}
