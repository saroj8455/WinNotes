import { DatePipe } from '@angular/common';
import { Component, DestroyRef, HostListener, NgZone, OnInit, computed, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { EditorModule } from '@tinymce/tinymce-angular';
import { NotesStore } from '@core/services/notes.store';
import { ThemeService } from '@core/services/theme.service';
import { UiActionService } from '@core/services/ui-action.service';
import type { Note } from '@shared/contracts';
import { Subject, debounceTime } from 'rxjs';
import { PaperclipComponent } from '../../shared/components/paperclip.component';
import { DialogService } from '../../shared/dialogs/dialog.service';
import { buildEditorInit } from './editor-config';

/**
 * Notes: paper-card list (left) + lined-paper editor sheet (right).
 * Every user action goes through UiActionService (blocking loader + success/error dialog).
 */
@Component({
  selector: 'app-notes-page',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    EditorModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatTooltipModule,
    PaperclipComponent,
  ],
  templateUrl: './notes-page.component.html',
  styleUrl: './notes-page.component.scss',
})
export class NotesPageComponent implements OnInit {
  readonly store = inject(NotesStore);
  private readonly theme = inject(ThemeService);
  private readonly ui = inject(UiActionService);
  private readonly dialogs = inject(DialogService);
  private readonly fb = inject(FormBuilder);
  private readonly zone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private readonly search$ = new Subject<string>();

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    content: [''],
    pinned: [false],
  });

  /** Re-created when appearance changes (TinyMCE skin/content CSS are init-time only). */
  readonly editorInit = computed(() =>
    buildEditorInit({ dark: this.theme.dark(), handwriting: this.theme.handwriting() }, () =>
      this.zone.run(() => void this.save()),
    ),
  );
  readonly editorKey = computed(() => `${this.theme.dark()}-${this.theme.handwriting()}`);

  constructor() {
    // Load the selected note into the sheet whenever the selection (or saved version) changes.
    effect(() => {
      const note = this.store.selected();
      untracked(() => {
        this.form.reset(note ? { title: note.title, content: note.content, pinned: note.pinned } : undefined);
        this.store.unsavedTitle.set(null);
      });
    });

    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.syncUnsaved());

    this.search$
      .pipe(debounceTime(250), takeUntilDestroyed())
      .subscribe((term) => void this.store.setSearch(term).catch((e) => console.error(e)));

    this.destroyRef.onDestroy(() => this.store.unsavedTitle.set(null));
  }

  ngOnInit(): void {
    void this.ui.run(() => this.store.load(), {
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

  onSearch(term: string): void {
    this.search$.next(term);
  }

  @HostListener('document:keydown.control.s', ['$event'])
  onCtrlS(event: Event): void {
    event.preventDefault();
    void this.save();
  }

  /** Asks before throwing away unsaved edits. Returns true if it's OK to continue. */
  async confirmDiscard(): Promise<boolean> {
    if (!this.form.dirty) return true;
    return this.dialogs.confirm({
      title: 'Discard changes?',
      message: `"${this.form.controls.title.value || 'Untitled note'}" has unsaved changes.`,
      detail: 'If you continue, those changes will be lost.',
      confirmText: 'Discard',
      cancelText: 'Keep editing',
      danger: true,
      icon: 'edit_off',
    });
  }

  /** Used by the route's canDeactivate guard. */
  canLeave(): Promise<boolean> {
    return this.confirmDiscard();
  }

  async open(note: Note): Promise<void> {
    if (note.id === this.store.selected()?.id) return;
    if (await this.confirmDiscard()) this.store.select(note);
  }

  async newNote(): Promise<void> {
    if (!(await this.confirmDiscard())) return;
    await this.ui.run(() => this.store.create({ title: 'Untitled note' }), {
      busy: 'Creating note…',
      success: { title: 'Note created', message: 'A fresh sheet is ready. Give it a title and start writing.' },
      errorTitle: "Couldn't create the note",
    });
  }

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
