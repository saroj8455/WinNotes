import { Injectable, computed, inject, signal } from '@angular/core';
import type { Note, NoteCreate, NoteUpdate } from '@shared/contracts';
import { ElectronApiService } from './electron-api.service';

/** Signal-based state for notes. UI reads signals; mutations go through here. */
@Injectable({ providedIn: 'root' })
export class NotesStore {
  private readonly api = inject(ElectronApiService).api;

  readonly notes = signal<Note[]>([]);
  readonly selectedId = signal<number | null>(null);
  readonly search = signal('');
  readonly loading = signal(false);

  readonly selected = computed(() => this.notes().find((n) => n.id === this.selectedId()) ?? null);

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.notes.set(await this.api.notes.list(this.search()));
    } finally {
      this.loading.set(false);
    }
  }

  async setSearch(term: string): Promise<void> {
    this.search.set(term);
    await this.load();
  }

  select(id: number | null): void {
    this.selectedId.set(id);
  }

  async create(input: NoteCreate): Promise<Note> {
    const note = await this.api.notes.create(input);
    await this.load();
    this.select(note.id);
    return note;
  }

  async update(input: NoteUpdate): Promise<Note> {
    const note = await this.api.notes.update(input);
    await this.load();
    return note;
  }

  async remove(id: number): Promise<void> {
    await this.api.notes.delete(id);
    if (this.selectedId() === id) this.select(null);
    await this.load();
  }
}
