import { Injectable } from '@angular/core';
import type { Note, WinNotesApi } from '@shared/contracts';

/**
 * Single entry point to the Electron bridge (`window.api`).
 * Components/services MUST use this, never `window.api` directly.
 *
 * When the app runs in a plain browser (`npm run serve`), a localStorage-backed
 * mock is used so UI work is possible without Electron. Data is NOT shared with
 * the real SQLite DB.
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

function createBrowserMock(): WinNotesApi {
  const KEY = 'winnotes.mock.notes';
  const load = (): Note[] => JSON.parse(localStorage.getItem(KEY) ?? '[]');
  const save = (n: Note[]) => localStorage.setItem(KEY, JSON.stringify(n));
  const sort = (n: Note[]) =>
    n.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  const excerpt = (html: string) => toText(html).slice(0, 160);

  return {
    app: {
      info: async () => ({
        name: 'WinNotes (browser mock)',
        version: 'dev',
        electron: '-',
        node: '-',
        chrome: navigator.userAgent,
        dbPath: `localStorage:${KEY}`,
      }),
      confirmClose: async () => window.close(),
      onCloseRequested: () => () => undefined,
    },
    notes: {
      list: async (search) => {
        const q = search?.trim().toLowerCase();
        const all = load();
        return sort(q ? all.filter((n) => (n.title + ' ' + toText(n.content)).toLowerCase().includes(q)) : all);
      },
      get: async (id) => load().find((n) => n.id === id) ?? null,
      create: async (input) => {
        if (!input.title?.trim()) throw new Error('Title is required');
        const all = load();
        const now = new Date().toISOString();
        const content = input.content ?? '';
        const note: Note = {
          id: Math.max(0, ...all.map((n) => n.id)) + 1,
          title: input.title.trim(),
          content,
          excerpt: excerpt(content),
          pinned: !!input.pinned,
          createdAt: now,
          updatedAt: now,
        };
        save([...all, note]);
        return note;
      },
      update: async (input) => {
        const all = load();
        const i = all.findIndex((n) => n.id === input.id);
        if (i < 0) throw new Error(`Note ${input.id} not found`);
        if (input.title !== undefined && !input.title.trim()) throw new Error('Title is required');
        const next = { ...all[i], ...input, updatedAt: new Date().toISOString() };
        next.excerpt = excerpt(next.content);
        all[i] = next;
        save(all);
        return next;
      },
      delete: async (id) => {
        const all = load();
        save(all.filter((n) => n.id !== id));
        return all.some((n) => n.id === id);
      },
    },
  };
}
