import { Injectable, computed, inject, signal } from '@angular/core';
import type { Category, CategoryCreate, CategoryOverview, CategoryUpdate } from '@shared/contracts';
import { ElectronApiService } from './electron-api.service';

/**
 * Categories + counts for the sidebar, the editor picker and note cards.
 * Methods throw on failure — callers wrap them in UiActionService.run().
 */
@Injectable({ providedIn: 'root' })
export class CategoriesStore {
  private readonly api = inject(ElectronApiService).api;

  readonly overview = signal<CategoryOverview>({ categories: [], total: 0, uncategorized: 0 });
  readonly categories = computed(() => this.overview().categories);
  readonly byId = computed(() => new Map(this.categories().map((c) => [c.id, c])));

  get(id: number | null | undefined): Category | undefined {
    return id == null ? undefined : this.byId().get(id);
  }

  /** Case-insensitive "contains" filter used by the sidebar search and the editor picker. */
  filter(term: string): Category[] {
    const q = term.trim().toLowerCase();
    return q ? this.categories().filter((c) => c.name.toLowerCase().includes(q)) : this.categories();
  }

  findExact(name: string): Category | undefined {
    const q = name.trim().toLowerCase();
    return this.categories().find((c) => c.name.toLowerCase() === q);
  }

  async load(): Promise<void> {
    this.overview.set(await this.api.categories.list());
  }

  async create(input: CategoryCreate): Promise<Category> {
    const created = await this.api.categories.create(input);
    await this.load();
    return created;
  }

  async update(input: CategoryUpdate): Promise<Category> {
    const updated = await this.api.categories.update(input);
    await this.load();
    return updated;
  }

  async remove(id: number): Promise<void> {
    const ok = await this.api.categories.delete(id);
    if (!ok) throw new Error('This category no longer exists.');
    await this.load();
  }
}
