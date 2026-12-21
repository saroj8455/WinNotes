import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import { DatePipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  HostListener,
  NgZone,
  OnInit,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatAutocompleteModule, type MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { EditorModule } from '@tinymce/tinymce-angular';
import { MobileShellService } from '@core/mobile/mobile-shell.service';
import { CategoriesStore } from '@core/services/categories.store';
import { CategoryActionsService } from '@core/services/category-actions.service';
import { NotesStore, type ListView } from '@core/services/notes.store';
import { ThemeService } from '@core/services/theme.service';
import { ElectronApiService } from '@core/services/electron-api.service';
import { SyncService } from '@core/services/sync.service';
import { ViewportService } from '@core/services/viewport.service';
import { UiActionService } from '@core/services/ui-action.service';
import { toUserMessage } from '@core/utils/errors';
import type { NoteSummary } from '@shared/contracts';
import { Subject, debounceTime } from 'rxjs';
import { PaperclipComponent } from '../../shared/components/paperclip.component';
import { DialogService } from '../../shared/dialogs/dialog.service';
import { buildEditorInit } from './editor-config';

/** Value of an option in the category picker. */
type CategoryPick = number | null | { create: string };

/** Row heights for the virtual-scroll list (must match notes-page.component.scss). */
export const CARD_ROW_PX = 156;
export const COMPACT_ROW_PX = 44;

/**
 * Notes: virtualised list (paper cards, or compact rows with tooltips) + lined-paper editor sheet.
 * Every user action goes through UiActionService (blocking loader + success/error dialog).
 */
@Component({
  selector: 'app-notes-page',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    ScrollingModule,
    EditorModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatTooltipModule,
    PaperclipComponent,
    RouterLink,
  ],
  templateUrl: './notes-page.component.html',
  styleUrl: './notes-page.component.scss',
})
export class NotesPageComponent implements OnInit {
  readonly store = inject(NotesStore);
  readonly vp = inject(ViewportService);
  readonly sync = inject(SyncService);
  readonly isMobile = inject(ElectronApiService).isMobile;
  /** Unsaved edits were written in the background; "Discard" must put the old text back. */
  private draftSaved = false;
  readonly categories = inject(CategoriesStore);
  private readonly catActions = inject(CategoryActionsService);
  private readonly theme = inject(ThemeService);
  private readonly ui = inject(UiActionService);
  private readonly dialogs = inject(DialogService);
  private readonly fb = inject(FormBuilder);
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private readonly search$ = new Subject<string>();

  @ViewChild(CdkVirtualScrollViewport) private viewport?: CdkVirtualScrollViewport;

  readonly cardRowPx = CARD_ROW_PX;
  readonly compactRowPx = COMPACT_ROW_PX;

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    content: [''],
    pinned: [false],
    categoryId: this.fb.control<number | null>(null),
  });

  /** Text in the category picker (search term while typing, otherwise the chosen name). */
  readonly catText = signal('');
  readonly catOpen = signal(false);
  readonly catOptions = computed(() => {
    const t = this.catText().trim();
    // When the box just shows the current category's name, list everything.
    const current = this.categories.get(this.currentCategoryId());
    return t && t !== current?.name ? this.categories.filter(t) : this.categories.categories();
  });
  readonly canCreateCat = computed(() => {
    const t = this.catText().trim();
    return !!t && !this.categories.findExact(t);
  });
  private readonly currentCategoryId = signal<number | null>(null);

  readonly filterLabel = computed(() => {
    const f = this.store.category();
    if (f === 'all') return 'All notes';
    if (f === 'none') return 'Uncategorized';
    return this.categories.get(f)?.name ?? 'Category';
  });

  /** Re-created when appearance changes (TinyMCE skin/content CSS are init-time only). */
  readonly editorInit = computed(() =>
    buildEditorInit({ dark: this.theme.dark(), handwriting: this.theme.handwriting(), handset: this.vp.handset() }, () =>
      this.zone.run(() => void this.save()),
    ),
  );
  readonly editorKey = computed(() => `${this.theme.dark()}-${this.theme.handwriting()}-${this.vp.handset()}`);

  readonly categoryLabel = (pick: CategoryPick): string =>
    pick === null ? '' : typeof pick === 'number' ? (this.categories.get(pick)?.name ?? '') : pick.create;

  constructor() {
    // Load the selected note into the sheet whenever the selection (or saved version) changes.
    effect(() => {
      const note = this.store.selected();
      untracked(() => {
        this.draftSaved = false;
        this.form.reset(
          note
            ? { title: note.title, content: note.content, pinned: note.pinned, categoryId: note.categoryId }
            : undefined,
        );
        this.store.unsavedTitle.set(null);
        this.syncCatText();
      });
    });
    // A renamed category should show its new name in the picker.
    effect(() => {
      this.categories.byId();
      untracked(() => this.syncCatText());
    });

    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.syncUnsaved());

    this.search$
      .pipe(debounceTime(250), takeUntilDestroyed())
      .subscribe((term) => void this.store.setSearch(term).catch((e) => console.error(e)));

    this.destroyRef.onDestroy(() => this.store.unsavedTitle.set(null));

    const mobile = inject(MobileShellService);
    this.destroyRef.onDestroy(
      mobile.onBack(() => {
        if (!this.vp.handset() || !this.store.selected()) return false;
        void this.closeEditor();
        return true;
      }),
    );
    this.destroyRef.onDestroy(mobile.onPause(() => void this.saveDraft()));
  }

  ngOnInit(): void {
    void this.ui.run(() => this.store.refresh(), {
      busy: 'Opening your notes…',
      errorTitle: "Couldn't load notes",
    });
  }

  /**
   * TinyMCE normalises the initial HTML (e.g. plain text -> <p>text</p>) and tinymce-angular
   * reports that as a change, which would mark a just-opened note "unsaved".
   * If the user hasn't edited anything yet (no undo levels), that change is not real.
   */
  onEditorReady({ editor }: { editor: { undoManager: { hasUndo(): boolean } } }): void {
    setTimeout(() => {
      const content = this.form.controls.content;
      if (content.dirty && !editor.undoManager.hasUndo()) {
        content.markAsPristine();
        this.syncUnsaved();
      }
    });
  }

  private syncUnsaved(): void {
    this.store.unsavedTitle.set(this.form.dirty ? this.form.controls.title.value || 'Untitled note' : null);
  }

  /** Phone: back from the full-screen editor to the list. */
  async closeEditor(): Promise<void> {
    if (!(await this.confirmDiscard())) return;
    this.store.close();
  }

  private async saveDraft(): Promise<void> {
    const note = this.store.selected();
    if (!note || !this.form.dirty || this.form.invalid) return;
    try {
      await this.store.saveQuietly({ id: note.id, ...this.form.getRawValue() });
      this.draftSaved = true;
    } catch (err) {
      console.error(err);
    }
  }

  // ── List ────────────────────────────────

  onSearch(term: string): void {
    this.search$.next(term);
  }

  setView(view: ListView): void {
    this.store.setView(view);
  }

  trackNote = (_: number, n: NoteSummary) => n.id;

  /** Multi-line Material tooltip for compact rows (tooltip class keeps the line breaks). */
  tooltipFor(n: NoteSummary): string {
    const cat = this.categories.get(n.categoryId)?.name ?? 'Uncategorized';
    const fmt = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    const excerpt = n.excerpt.length > 220 ? n.excerpt.slice(0, 219).trimEnd() + '…' : n.excerpt;
    return `${n.title}\n${n.pinned ? 'Pinned · ' : ''}${cat}\nCreated ${fmt(n.createdAt)} · edited ${fmt(n.updatedAt)}${excerpt ? '\n\n' + excerpt : ''}`;
  }

  @HostListener('document:keydown.control.s', ['$event'])
  onCtrlS(event: Event): void {
    event.preventDefault();
    void this.save();
  }

  /** Asks before throwing away unsaved edits. Returns true if it's OK to continue. */
  async confirmDiscard(): Promise<boolean> {
    if (!this.form.dirty) return true;
    const discard = await this.dialogs.confirm({
      title: 'Discard changes?',
      message: `"${this.form.controls.title.value || 'Untitled note'}" has unsaved changes.`,
      detail: 'If you continue, those changes will be lost.',
      confirmText: 'Discard',
      cancelText: 'Keep editing',
      danger: true,
      icon: 'edit_off',
    });
    const original = this.store.selected();
    if (discard && this.draftSaved && original) {
      this.draftSaved = false;
      const { id, title, content, pinned, categoryId } = original;
      await this.store.saveQuietly({ id, title, content, pinned, categoryId }).catch((e) => console.error(e));
      await this.store.refresh().catch((e) => console.error(e));
    }
    return discard;
  }

  /** Used by the route's canDeactivate guard. */
  canLeave(): Promise<boolean> {
    return this.confirmDiscard();
  }

  /** Opening is a quick read, so it uses no blocking loader; failures still get a dialog. */
  async open(id: number): Promise<void> {
    if (id === this.store.selected()?.id) return;
    if (!(await this.confirmDiscard())) return;
    try {
      await this.store.open(id);
    } catch (err) {
      await this.dialogs.error("Couldn't open the note", toUserMessage(err));
      await this.store.load().catch(() => undefined);
    }
  }

  async newNote(): Promise<void> {
    if (!(await this.confirmDiscard())) return;
    const f = this.store.category();
    const categoryId = typeof f === 'number' ? f : null;
    const create = async () => {
      const note = await this.store.create({ title: 'Untitled note', categoryId });
      this.viewport?.scrollToOffset(0); // newest is first: show it
      return note;
    };
    await this.ui.run(create, {
      busy: 'Creating note…',
      success: { title: 'Note created', message: 'A fresh sheet is ready. Give it a title and start writing.' },
      errorTitle: "Couldn't create the note",
    });
  }

  // ── Category picker ─────────────────────

  private syncCatText(): void {
    const id = this.form.controls.categoryId.value;
    this.currentCategoryId.set(id);
    this.catText.set(this.categories.get(id)?.name ?? '');
  }

  private setNoteCategory(id: number | null): void {
    const c = this.form.controls.categoryId;
    if (c.value !== id) {
      c.setValue(id);
      c.markAsDirty();
      this.form.updateValueAndValidity();
    }
    this.syncCatText();
  }

  /** Ready to type a new search. Phones: empty the field, because selected text brings up Android's copy bubble over the list. */
  onCategoryFocus(input: HTMLInputElement): void {
    this.catOpen.set(true);
    if (this.vp.handset()) this.catText.set('');
    else input.select();
  }

  async onCategoryPicked(event: MatAutocompleteSelectedEvent): Promise<void> {
    const pick = event.option.value as CategoryPick;
    if (pick === null || typeof pick === 'number') {
      this.setNoteCategory(pick);
      return;
    }
    const created = await this.catActions.create(pick.create);
    if (created) this.setNoteCategory(created.id);
    else this.syncCatText();
  }

  /** Panel closed without a pick: show the current category again. */
  onCategoryPanelClosed(): void {
    this.catOpen.set(false);
    setTimeout(() => this.syncCatText());
  }

  // ── Editor actions ──────────────────────

  togglePinned(): void {
    const c = this.form.controls.pinned;
    c.setValue(!c.value);
    c.markAsDirty();
    this.form.updateValueAndValidity();
  }

  async save(): Promise<void> {
    const note = this.store.selected();
    if (!note || !this.form.dirty) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      await this.dialogs.error(
        "Can't save yet",
        this.form.controls.title.hasError('required')
          ? 'Please give the note a title.'
          : 'The title must be 200 characters or fewer.',
      );
      return;
    }
    await this.ui.run(() => this.store.update({ id: note.id, ...this.form.getRawValue() }), {
      busy: 'Saving note…',
      success: (saved) => ({ title: 'Saved', message: `"${saved.title}" was saved.` }),
      errorTitle: "Couldn't save the note",
    });
  }

  async remove(): Promise<void> {
    const note = this.store.selected();
    if (!note) return;
    const ok = await this.dialogs.confirm({
      title: 'Delete note?',
      message: `"${note.title}" will be permanently deleted.`,
      detail: "This can't be undone.",
      confirmText: 'Delete',
      cancelText: 'Cancel',
      danger: true,
    });
    if (!ok) return;
    await this.ui.run(() => this.store.remove(note.id), {
      busy: 'Deleting note…',
      success: { title: 'Note deleted', message: `"${note.title}" was deleted.` },
      errorTitle: "Couldn't delete the note",
    });
  }
}
