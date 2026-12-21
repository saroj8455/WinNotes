import { Injectable, computed, inject, signal } from '@angular/core';
import type { Note, NoteCreate, NoteQuery, NoteSummary, NoteUpdate } from '@shared/contracts';
import { CategoriesStore } from './categories.store';
import { ElectronApiService } from './electron-api.service';

/** 'all' = every note, 'none' = uncategorized, number = category id. */
export type CategoryFilter = 'all' | 'none' | number;
/** How the list is drawn. 'auto' = cards up to AUTO_COMPACT_ABOVE notes, compact beyond. */
export type ListView = 'auto' | 'cards' | 'compact';

const VIEW_KEY = 'winnotes.listView';

/**
 * Signal-based state for notes.
 * - `notes` holds lightweight summaries (no HTML) so lists of thousands stay fast.
 * - `selected` is the full note open in the editor, loaded on demand; it stays open
 *   even when a search or category filter hides it from the list.
 * Methods throw on failure — callers wrap them in UiActionService.run().
 */
@Injectable({ providedIn: 'root' })
export class NotesStore {
  static readonly AUTO_COMPACT_ABOVE = 100;

  private readonly api = inject(ElectronApiService).api;
  private readonly categories = inject(CategoriesStore);

  readonly notes = signal<NoteSummary[]>([]);
  readonly selected = signal<Note | null>(null);
  readonly search = signal('');
  readonly category = signal<CategoryFilter>('all');
  /** Inline (non-blocking) list loading, e.g. while searching. */
  readonly listLoading = signal(false);
  /** Set by the editor; read by the close-app confirmation. */
  readonly unsavedTitle = signal<string | null>(null);

  readonly viewPref = signal<ListView>((localStorage.getItem(VIEW_KEY) as ListView) || 'auto');
  /** Effective view: auto switches to compact when the whole collection is large. */
  readonly compact = computed(() => {
    const pref = this.viewPref();
    if (pref !== 'auto') return pref === 'compact';
    return this.categories.overview().total > NotesStore.AUTO_COMPACT_ABOVE;
  });

  setView(view: ListView): void {
    this.viewPref.set(view);
    localStorage.setItem(VIEW_KEY, view);
  }

  private query(): NoteQuery {
    const c = this.category();
    return {
      search: this.search() || undefined,
      categoryId: c === 'all' ? undefined : c === 'none' ? null : c,
    };
  }

  async load(): Promise<void> {
    this.listLoading.set(true);
    try {
      this.notes.set(await this.api.notes.list(this.query()));
    } finally {
      this.listLoading.set(false);
    }
  }

  /** Reload list + sidebar counts (after anything that changes notes). */
  async refresh(): Promise<void> {
    await Promise.all([this.load(), this.categories.load()]);
  }

  async setSearch(term: string): Promise<void> {
    this.search.set(term);
    await this.load();
  }

  async setCategory(filter: CategoryFilter): Promise<void> {
    this.category.set(filter);
    await this.load();
  }

  /** Loads the full note (with HTML) and opens it. */
  async open(id: number): Promise<void> {
    const note = await this.api.notes.get(id);
    if (!note) throw new Error('This note no longer exists.');
    this.selected.set(note);
  }

  close(): void {
    this.selected.set(null);
  }

  async create(input: NoteCreate): Promise<Note> {
    const note = await this.api.notes.create(input);
    this.selected.set(note);
    this.search.set(''); // an old search would hide the new note
    await this.refresh();
    return note;
  }

  async update(input: NoteUpdate): Promise<Note> {
    const note = await this.api.notes.update(input);
    this.selected.set(note);
    await this.refresh();
    return note;
  }

  /** Writes edits without touching the open editor or showing anything (app going to the background). */
  async saveQuietly(input: NoteUpdate): Promise<void> {
    await this.api.notes.update(input);
  }

  async remove(id: number): Promise<void> {
    const ok = await this.api.notes.delete(id);
    if (!ok) throw new Error('The note no longer exists.');
    if (this.selected()?.id === id) this.selected.set(null);
    await this.refresh();
  }

  /** After a category is deleted/renamed the open note may reference it. */
  async reloadSelected(): Promise<void> {
    const current = this.selected();
    if (current) this.selected.set(await this.api.notes.get(current.id));
  }
}
