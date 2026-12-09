import { Injectable, inject } from '@angular/core';
import type { Category } from '@shared/contracts';
import { DialogService } from '../../shared/dialogs/dialog.service';
import { CategoriesStore } from './categories.store';
import { NotesStore } from './notes.store';
import { UiActionService } from './ui-action.service';

/**
 * User flows for categories (dialogs + loader), shared by the sidebar and the editor's category picker.
 * Each returns the result, or undefined when cancelled/failed (errors are already shown).
 */
@Injectable({ providedIn: 'root' })
export class CategoryActionsService {
  private readonly categories = inject(CategoriesStore);
  private readonly notes = inject(NotesStore);
  private readonly dialogs = inject(DialogService);
  private readonly ui = inject(UiActionService);

  /** Asks for a name (prefilled with `suggested`), then creates the category. */
  async create(suggested = ''): Promise<Category | undefined> {
    const name =
      suggested.trim() ||
      (await this.dialogs.prompt({
        title: 'New category',
        label: 'Category name',
        hint: 'e.g. Docker, Java, LinkedIn',
        confirmText: 'Create',
        icon: 'create_new_folder',
      }));
    if (!name) return undefined;
    return this.ui.run(() => this.categories.create({ name }), {
      busy: 'Creating category…',
      success: (c) => ({ title: 'Category created', message: `"${c.name}" is ready to use.` }),
      errorTitle: "Couldn't create the category",
    });
  }

  async rename(category: Category): Promise<Category | undefined> {
    const name = await this.dialogs.prompt({
      title: 'Rename category',
      label: 'Category name',
      value: category.name,
      confirmText: 'Rename',
    });
    if (!name || name === category.name) return undefined;
    return this.ui.run(() => this.categories.update({ id: category.id, name }), {
      busy: 'Renaming category…',
      success: (c) => ({ title: 'Category renamed', message: `"${category.name}" is now "${c.name}".` }),
      errorTitle: "Couldn't rename the category",
    });
  }

  async remove(category: Category): Promise<boolean> {
    const ok = await this.dialogs.confirm({
      title: 'Delete category?',
      message: `The category "${category.name}" will be deleted.`,
      detail:
        category.noteCount > 0
          ? `Its ${category.noteCount} note${category.noteCount === 1 ? '' : 's'} will NOT be deleted; they move to "Uncategorized".`
          : undefined,
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return false;
    const done = await this.ui.run(
      async () => {
        await this.categories.remove(category.id);
        if (this.notes.category() === category.id) this.notes.category.set('all');
        await Promise.all([this.notes.load(), this.notes.reloadSelected()]);
        return true;
      },
      {
        busy: 'Deleting category…',
        success: { title: 'Category deleted', message: `"${category.name}" was deleted.` },
        errorTitle: "Couldn't delete the category",
      },
    );
    return !!done;
  }
}
