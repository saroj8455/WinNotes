import { Injectable, inject, signal } from '@angular/core';
import type { Note, NoteCreate, NoteUpdate } from '@shared/contracts';
import { ElectronApiService } from './electron-api.service';

/**
 * Signal-based state for notes. UI reads signals; mutations go through here.
 * `selected` is kept separately from `notes` so the open note stays open even when
 * a search filters it out of the list.
 * Methods throw on failure — callers wrap them in UiActionService.run().
 */
@Injectable({ providedIn: 'root' })
export class NotesStore {
  private readonly api = inject(ElectronApiService).api;

  readonly notes = signal<Note[]>([]);
  readonly selected = signal<Note | null>(null);
  readonly search = signal('');
  /** Inline (non-blocking) list loading, e.g. while searching. */
  readonly listLoading = signal(false);
  /** Set by the editor; read by the close-app confirmation. */
  readonly unsavedTitle = signal<string | null>(null);

  async load(): Promise<void> {
    this.listLoading.set(true);
    try {
      this.notes.set(await this.api.notes.list(this.search()));
    } finally {
      this.listLoading.set(false);
    }
  }

  async setSearch(term: string): Promise<void> {
    this.search.set(term);
    await this.load();
  }

  select(note: Note | null): void {
    this.selected.set(note);
  }

  async create(input: NoteCreate): Promise<Note> {
    const note = await this.api.notes.create(input);
    this.selected.set(note);
    await this.load();
    return note;
  }

  async update(input: NoteUpdate): Promise<Note> {
    const note = await this.api.notes.update(input);
    this.selected.set(note);
    await this.load();
    return note;
  }

  async remove(id: number): Promise<void> {
    const ok = await this.api.notes.delete(id);
    if (!ok) throw new Error('The note no longer exists.');
    if (this.selected()?.id === id) this.selected.set(null);
    await this.load();
  }
}
